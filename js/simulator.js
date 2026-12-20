/* GateCraft (Lite) — double-buffered tick simulation engine.
 *
 * stepSimulation() NEVER recurses through gates. Every component reads only
 * the PREVIOUS tick's committed wire snapshot (currentWireValues), writes its
 * outputs into nextState, then nextWireValues is derived and both buffers are
 * committed together. Feedback (SR latch) therefore settles over ticks and
 * can never overflow the call stack or depend on evaluation order.
 */
(function (global) {
  'use strict';
  var X = 'X';

  function logicAnd(a, b) { if (a === 0 || b === 0) return 0; if (a === 1 && b === 1) return 1; return X; }
  function logicOr(a, b)  { if (a === 1 || b === 1) return 1; if (a === 0 && b === 0) return 0; return X; }
  function logicNot(a)    { return a === X ? X : (a === 1 ? 0 : 1); }
  function logicXor(a, b) { if (a === X || b === X) return X; return a === b ? 0 : 1; }
  function logicNand(a, b) { var v = logicAnd(a, b); return v === X ? X : 1 - v; }
  function logicNor(a, b)  { var v = logicOr(a, b);  return v === X ? X : 1 - v; }

  function resetSimulation(S) {
    S.currentState = {}; S.nextState = {};
    S.currentWireValues = {}; S.nextWireValues = {};
    S.tick = 0;
    S.components.forEach(function (c) {
      var def = global.GCComponents.getDef(c.type);
      var st = { _prevClk: 0 };
      (def ? def.outputs : []).forEach(function (p) { st[p.id] = X; });
      // Flip-flops/latches power up at 0 so feedback circuits start defined.
      if (['SR_LATCH','D_LATCH','D_FF','JK_FF'].indexOf(c.type) >= 0) {
        if (st.Q !== undefined) { st.Q = 0; st.QBAR = 1; }
      }
      S.currentState[c.id] = st;
    });
    S.wires.forEach(function (w) { S.currentWireValues[w.id] = X; });
    // Seed wires from known-constant sources so tick 1 propagates correctly.
    S.components.forEach(function (c) {
      var st = S.currentState[c.id];
      if (c.type === 'TOGGLE' || c.type === 'CONST_HIGH' || c.type === 'CONST_LOW') st.OUT = c.props.value ? 1 : 0;
      if (c.type === 'CLOCK') st.OUT = 0;
    });
    S.wires.forEach(function (w) {
      var src = S.currentState[w.from.comp];
      if (src && src[w.from.pin] !== undefined) S.currentWireValues[w.id] = src[w.from.pin];
    });
  }

  function inputValue(S, snapshot, compId, pinId) {
    for (var i = 0; i < S.wires.length; i++) {
      var w = S.wires[i];
      if (w.to.comp === compId && w.to.pin === pinId) {
        var v = snapshot[w.id];
        return v === undefined ? X : v;
      }
    }
    return X; // floating input: UNKNOWN, never silently LOW
  }

  function evaluateComponent(S, snapshot, prevState, c, tick) {
    var prev = prevState[c.id] || {};
    function inp(p) { return inputValue(S, snapshot, c.id, p); }
    switch (c.type) {
      case 'AND': return { Y: logicAnd(inp('A'), inp('B')) };
      case 'OR':  return { Y: logicOr(inp('A'), inp('B')) };
      case 'NOT': return { Y: logicNot(inp('A')) };
      case 'XOR': return { Y: logicXor(inp('A'), inp('B')) };
      case 'NAND': return { Y: logicNand(inp('A'), inp('B')) };
      case 'NOR':  return { Y: logicNor(inp('A'), inp('B')) };
      case 'TOGGLE': case 'CONST_HIGH': case 'CONST_LOW':
        return { OUT: c.props.value ? 1 : 0 };
      case 'CLOCK': {
        var half = Math.max(1, parseInt(c.props.halfPeriod, 10) || 4);
        return { OUT: (Math.floor(tick / half) % 2 === 0) ? 0 : 1 };
      }
      case 'SR_LATCH': {
        var s = inp('S'), r = inp('R');
        if (s === 1 && r === 0) return { Q: 1, QBAR: 0 };
        if (s === 0 && r === 1) return { Q: 0, QBAR: 1 };
        if (s === 0 && r === 0) return { Q: prev.Q === undefined ? X : prev.Q, QBAR: prev.QBAR === undefined ? X : prev.QBAR };
        if (s === 1 && r === 1) return { Q: 0, QBAR: 0 }; // invalid (NOR latch convention)
        return { Q: X, QBAR: X };
      }
      case 'D_LATCH': {
        var d = inp('D'), en = inp('EN');
        if (en === 1) return { Q: d, QBAR: logicNot(d) };
        if (en === 0) return { Q: prev.Q === undefined ? X : prev.Q, QBAR: prev.QBAR === undefined ? X : prev.QBAR };
        return { Q: X, QBAR: X };
      }
      case 'D_FF': {
        var clk = inp('CLK'), rising = (prev._prevClk === 0 || prev._prevClk === X) && clk === 1;
        var q = rising ? inp('D') : (prev.Q === undefined ? X : prev.Q);
        return { Q: q, QBAR: logicNot(q), _prevClk: clk };
      }
      case 'JK_FF': {
        var j = inp('J'), k = inp('K'), clk2 = inp('CLK');
        var rising2 = (prev._prevClk === 0 || prev._prevClk === X) && clk2 === 1;
        var q2 = prev.Q === undefined ? X : prev.Q;
        if (rising2) {
          if (j === 0 && k === 0) q2 = prev.Q;
          else if (j === 0 && k === 1) q2 = 0;
          else if (j === 1 && k === 0) q2 = 1;
          else if (j === 1 && k === 1) q2 = logicNot(prev.Q);
          else q2 = X;
        }
        return { Q: q2, QBAR: logicNot(q2), _prevClk: clk2 };
      }
      default: return {};
    }
  }

  function stepSimulation(S) {
    var snapshot = S.currentWireValues;            // STEP 1: previous-tick snapshot
    var prevState = S.currentState;
    var nextState = {};
    S.components.forEach(function (c) {            // STEP 2/3: evaluate from snapshot only
      nextState[c.id] = evaluateComponent(S, snapshot, prevState, c, S.tick);
    });
    var nextWireValues = {};                       // STEP 4: derive next wire values
    S.wires.forEach(function (w) {
      var src = nextState[w.from.comp];
      nextWireValues[w.id] = (src && src[w.from.pin] !== undefined) ? src[w.from.pin] : X;
    });
    S.nextState = nextState;                       // STEP 5: atomic commit
    S.currentState = nextState;
    S.nextWireValues = nextWireValues;
    S.currentWireValues = nextWireValues;
    S.tick += 1;                                   // STEP 6
    return S.tick;
  }

  function floatingInputs(S) {
    var out = [];
    var driven = {};
    S.wires.forEach(function (w) { driven[w.to.comp + ':' + w.to.pin] = true; });
    S.components.forEach(function (c) {
      var def = global.GCComponents.getDef(c.type); if (!def) return;
      def.inputs.forEach(function (p) {
        if (!driven[c.id + ':' + p.id]) out.push({ compId: c.id, compName: c.name, pin: p.id });
      });
    });
    return out;
  }

  global.GateCraftSimulator = {
    stepSimulation: stepSimulation, resetSimulation: resetSimulation,
    logicAnd: logicAnd, logicOr: logicOr, logicNot: logicNot, logicXor: logicXor,
    logicNand: logicNand, logicNor: logicNor, floatingInputs: floatingInputs,
    TRUTH_TABLES: {
      AND:  { inputs: [['A','B']], rows: [[0,0,0],[0,1,0],[1,0,0],[1,1,1]] },
      OR:   { inputs: [['A','B']], rows: [[0,0,0],[0,1,1],[1,0,1],[1,1,1]] },
      NOT:  { inputs: [['A']], rows: [[0,1],[1,0]] },
      XOR:  { inputs: [['A','B']], rows: [[0,0,0],[0,1,1],[1,0,1],[1,1,0]] },
      NAND: { inputs: [['A','B']], rows: [[0,0,1],[0,1,1],[1,0,1],[1,1,0]] },
      NOR:  { inputs: [['A','B']], rows: [[0,0,1],[0,1,0],[1,0,0],[1,1,0]] }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
