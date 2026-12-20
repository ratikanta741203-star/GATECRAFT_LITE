/* GateCraft (Lite) — circuit model: components, wires, validation, deletion */
(function (global) {
  'use strict';
  var U = global.GCUtils, GC = global.GCComponents;

  function createState() {
    return {
      components: [], wires: [],
      currentState: {}, nextState: {}, currentWireValues: {}, nextWireValues: {},
      tick: 0, running: false, speed: 5,
      selection: { kind: null, id: null },
      view: { scale: 1, panX: 0, panY: 0 },
      settings: { showGrid: true, snap: true }
    };
  }
  function findComponent(S, id) {
    for (var i = 0; i < S.components.length; i++) if (S.components[i].id === id) return S.components[i];
    return null;
  }
  function createComponent(type, x, y, opts) {
    opts = opts || {};
    var def = GC.getDef(type); if (!def) throw new Error('Unknown component type: ' + type);
    var props = {};
    Object.keys(def.props || {}).forEach(function (k) { props[k] = def.props[k]; });
    Object.assign(props, opts.props || {});
    return {
      id: opts.id || U.uid('c'), type: type,
      name: opts.name || def.name,
      x: Math.round(x), y: Math.round(y),
      rotation: opts.rotation || 0, props: props
    };
  }
  function pinDef(type, dir, pinId) {
    var def = GC.getDef(type); if (!def) return null;
    var list = dir === 'in' ? def.inputs : def.outputs;
    for (var i = 0; i < list.length; i++) if (list[i].id === pinId) return list[i];
    return null;
  }
  /* Returns {ok:true} or {ok:false, reason}. Enforces: output->input only,
     both pins exist, both components exist, no duplicates, single driver per input. */
  function validateConnection(S, from, to) {
    var fc = findComponent(S, from.comp), tc = findComponent(S, to.comp);
    if (!fc || !tc) return { ok: false, reason: 'A connected component no longer exists.' };
    if (!pinDef(fc.type, 'out', from.pin)) return { ok: false, reason: '"' + fc.name + '" pin ' + from.pin + ' is not an output pin.' };
    if (!pinDef(tc.type, 'in', to.pin)) return { ok: false, reason: '"' + tc.name + '" pin ' + to.pin + ' is not an input pin.' };
    for (var i = 0; i < S.wires.length; i++) {
      var w = S.wires[i];
      if (w.from.comp === from.comp && w.from.pin === from.pin && w.to.comp === to.comp && w.to.pin === to.pin)
        return { ok: false, reason: 'That wire already exists.' };
    }
    for (var j = 0; j < S.wires.length; j++) {
      var w2 = S.wires[j];
      if (w2.to.comp === to.comp && w2.to.pin === to.pin)
        return { ok: false, reason: 'Input ' + to.pin + ' on "' + tc.name + '" already has a driver (single-driver rule).' };
    }
    return { ok: true };
  }
  function createWire(S, from, to) {
    var check = validateConnection(S, from, to);
    if (!check.ok) return { ok: false, reason: check.reason };
    var wire = { id: U.uid('w'), from: { comp: from.comp, pin: from.pin }, to: { comp: to.comp, pin: to.pin } };
    S.wires.push(wire);
    return { ok: true, wire: wire };
  }
  function deleteComponent(S, id) {
    var idx = -1;
    for (var i = 0; i < S.components.length; i++) if (S.components[i].id === id) idx = i;
    if (idx < 0) return false;
    S.components.splice(idx, 1);
    // Clean up every attached wire and its signal entries; other components'
    // committed state (incl. latch/FF memory) is preserved — no full reset.
    S.wires = S.wires.filter(function (w) {
      var dead = w.from.comp === id || w.to.comp === id;
      if (dead) { delete S.currentWireValues[w.id]; delete S.nextWireValues[w.id]; }
      return !dead;
    });
    delete S.currentState[id]; delete S.nextState[id];
    if (S.selection.id === id) S.selection = { kind: null, id: null };
    return true;
  }
  function deleteWire(S, id) {
    var before = S.wires.length;
    S.wires = S.wires.filter(function (w) { return w.id !== id; });
    if (S.selection.id === id) S.selection = { kind: null, id: null };
    if (S.wires.length !== before) { delete S.currentWireValues[id]; delete S.nextWireValues[id]; return true; }
    return false;
  }
  function pruneDangling(S) { // safety net: drop wires referencing missing comps/pins
    S.wires = S.wires.filter(function (w) {
      var fc = findComponent(S, w.from.comp), tc = findComponent(S, w.to.comp);
      return fc && tc && pinDef(fc.type, 'out', w.from.pin) && pinDef(tc.type, 'in', w.to.pin);
    });
  }
  global.GCCircuit = {
    createState: createState, findComponent: findComponent, createComponent: createComponent,
    pinDef: pinDef, validateConnection: validateConnection, createWire: createWire,
    deleteComponent: deleteComponent, deleteWire: deleteWire, pruneDangling: pruneDangling
  };
})(typeof window !== 'undefined' ? window : globalThis);
