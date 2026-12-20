/* GateCraft (Lite) — editable circuit presets (real components + wires, no images).
 * build() returns components/wires keyed by temporary ids plus an optional
 * seed (initial committed state) used legitimately for the cross-coupled
 * latch, whose X,X fixed point needs a defined power-up state. */
(function (global) {
  'use strict';
  function builder() {
    var comps = [], wires = [], n = 0;
    return {
      add: function (type, key, x, y, opts) {
        opts = opts || {};
        var c = global.GCCircuit.createComponent(type, x, y, { id: key, name: opts.name, props: opts.props });
        comps.push(c); return c;
      },
      wire: function (fc, fp, tc, tp) { wires.push({ id: 'wk' + (++n), from: { comp: fc, pin: fp }, to: { comp: tc, pin: tp } }); },
      done: function (seed) { return { components: comps, wires: wires, seed: seed || null }; }
    };
  }
  function toggles(b, ax, ay, spacing) {
    b.add('TOGGLE', 'inA', ax, ay, { name: 'Input A', props: { value: 0 } });
    b.add('TOGGLE', 'inB', ax, ay + spacing, { name: 'Input B', props: { value: 0 } });
  }
  var PRESETS = [
    { id:'half-adder', name:'Half Adder', desc:'Sum = A XOR B, Carry = A AND B.', build: function () {
      var b = builder(); toggles(b, 48, 80, 96);
      b.add('XOR','xor',240,64,{name:'Sum (XOR)'}); b.add('AND','and',240,208,{name:'Carry (AND)'});
      b.add('LED','sum',432,72,{name:'SUM'}); b.add('LED','carry',432,216,{name:'CARRY'});
      b.wire('inA','OUT','xor','A'); b.wire('inB','OUT','xor','B');
      b.wire('inA','OUT','and','A'); b.wire('inB','OUT','and','B');
      b.wire('xor','Y','sum','IN'); b.wire('and','Y','carry','IN');
      return b.done(); } },
    { id:'full-adder', name:'Full Adder', desc:'Two half adders + OR for carry.', build: function () {
      var b = builder();
      b.add('TOGGLE','inA',48,64,{name:'Input A'}); b.add('TOGGLE','inB',48,176,{name:'Input B'}); b.add('TOGGLE','inCin',48,304,{name:'Carry In'});
      b.add('XOR','x1',224,80,{name:'HA1 Sum'}); b.add('AND','a1',224,240,{name:'HA1 Carry'});
      b.add('XOR','x2',400,128,{name:'Sum'}); b.add('AND','a2',400,288,{name:'HA2 Carry'}); b.add('OR','o1',560,224,{name:'Carry Out'});
      b.add('LED','sum',704,136,{name:'SUM'}); b.add('LED','cout',704,232,{name:'CARRY'});
      b.wire('inA','OUT','x1','A'); b.wire('inB','OUT','x1','B');
      b.wire('inA','OUT','a1','A'); b.wire('inB','OUT','a1','B');
      b.wire('x1','Y','x2','A'); b.wire('inCin','OUT','x2','B');
      b.wire('x1','Y','a2','A'); b.wire('inCin','OUT','a2','B');
      b.wire('a1','Y','o1','A'); b.wire('a2','Y','o1','B');
      b.wire('x2','Y','sum','IN'); b.wire('o1','Y','cout','IN');
      return b.done(); } },
    { id:'sr-latch', name:'SR Latch (cross-coupled NOR)', desc:'Feedback latch built from two NOR gates. Seeded Q=0, Q̄=1 at power-up; set/reset with the toggles and watch it hold.', build: function () {
      var b = builder();
      b.add('TOGGLE','set',48,80,{name:'SET (S)',props:{value:0}});
      b.add('TOGGLE','rst',48,224,{name:'RESET (R)',props:{value:0}});
      b.add('NOR','norQ',256,80,{name:'NOR → Q'});      // Q  = NOR(R, Q̄)
      b.add('NOR','norQB',256,224,{name:'NOR → Q̄'});   // Q̄ = NOR(S, Q)
      b.add('LED','ledQ',464,88,{name:'Q'}); b.add('LED','ledQB',464,232,{name:'Q̄'});
      b.wire('rst','OUT','norQ','B'); b.wire('set','OUT','norQB','A');
      b.wire('norQB','Y','norQ','A'); b.wire('norQ','Y','norQB','B');
      b.wire('norQ','Y','ledQ','IN'); b.wire('norQB','Y','ledQB','IN');
      return b.done({ norQ:{Y:0}, norQB:{Y:1} }); } },
    { id:'half-subtractor', name:'Half Subtractor', desc:'Difference = A XOR B, Borrow = (NOT A) AND B.', build: function () {
      var b = builder(); toggles(b, 48, 80, 128);
      b.add('XOR','diff',240,64,{name:'Difference'}); b.add('NOT','na',240,208,{name:'NOT A'}); b.add('AND','bor',400,224,{name:'Borrow'});
      b.add('LED','ledD',416,72,{name:'DIFF'}); b.add('LED','ledB',560,232,{name:'BORROW'});
      b.wire('inA','OUT','diff','A'); b.wire('inB','OUT','diff','B');
      b.wire('inA','OUT','na','A'); b.wire('na','Y','bor','A'); b.wire('inB','OUT','bor','B');
      b.wire('diff','Y','ledD','IN'); b.wire('bor','Y','ledB','IN');
      return b.done(); } },
    { id:'full-subtractor', name:'Full Subtractor', desc:'Diff = A⊕B⊕Bin; Borrow from two half subtractors.', build: function () {
      var b = builder();
      b.add('TOGGLE','inA',48,64,{name:'Input A'}); b.add('TOGGLE','inB',48,176,{name:'Input B'}); b.add('TOGGLE','inBin',48,304,{name:'Borrow In'});
      b.add('XOR','x1',224,80,{name:'A⊕B'}); b.add('XOR','x2',400,128,{name:'Difference'});
      b.add('NOT','na',224,224,{name:'NOT A'}); b.add('AND','b1',400,208,{name:'Borrow1'});
      b.add('NOT','nx',400,272,{name:'NOT (A⊕B)'}); b.add('AND','b2',560,272,{name:'Borrow2'}); b.add('OR','bo',704,240,{name:'Borrow Out'});
      b.add('LED','ledD',560,136,{name:'DIFF'}); b.add('LED','ledB',848,248,{name:'BORROW'});
      b.wire('inA','OUT','x1','A'); b.wire('inB','OUT','x1','B');
      b.wire('x1','Y','x2','A'); b.wire('inBin','OUT','x2','B');
      b.wire('inA','OUT','na','A'); b.wire('na','Y','b1','A'); b.wire('inB','OUT','b1','B');
      b.wire('x1','Y','nx','A'); b.wire('nx','Y','b2','A'); b.wire('inBin','OUT','b2','B');
      b.wire('b1','Y','bo','A'); b.wire('b2','Y','bo','B');
      b.wire('x2','Y','ledD','IN'); b.wire('bo','Y','ledB','IN');
      return b.done(); } },
    { id:'xor-demo', name:'XOR Demonstration', desc:'LED follows A XOR B; probe shows the raw value.', build: function () {
      var b = builder(); toggles(b, 48, 96, 128);
      b.add('XOR','x',256,96,{name:'XOR'}); b.add('LED','led',448,104,{name:'A⊕B'}); b.add('PROBE','pr',448,208,{name:'Probe'});
      b.wire('inA','OUT','x','A'); b.wire('inB','OUT','x','B'); b.wire('x','Y','led','IN'); b.wire('x','Y','pr','IN');
      return b.done(); } },
    { id:'nand-demo', name:'NAND Demonstration', desc:'Universal gate: NAND output lights except when both inputs are 1.', build: function () {
      var b = builder(); toggles(b, 48, 96, 128);
      b.add('NAND','g',256,96,{name:'NAND'}); b.add('LED','led',448,104,{name:'OUT'});
      b.wire('inA','OUT','g','A'); b.wire('inB','OUT','g','B'); b.wire('g','Y','led','IN');
      return b.done(); } },
    { id:'nor-demo', name:'NOR Demonstration', desc:'True only when both inputs are 0.', build: function () {
      var b = builder(); toggles(b, 48, 96, 128);
      b.add('NOR','g',256,96,{name:'NOR'}); b.add('LED','led',448,104,{name:'OUT'});
      b.wire('inA','OUT','g','A'); b.wire('inB','OUT','g','B'); b.wire('g','Y','led','IN');
      return b.done(); } },
    { id:'d-latch', name:'D Latch', desc:'Use the built-in D latch component: raise EN, change D, drop EN to hold.', build: function () {
      var b = builder();
      b.add('TOGGLE','d',48,80,{name:'D'}); b.add('TOGGLE','en',48,224,{name:'EN'});
      b.add('D_LATCH','dl',256,128,{name:'D Latch'});
      b.add('LED','q',464,136,{name:'Q'}); b.add('LED','qb',464,240,{name:'Q̄'});
      b.wire('d','OUT','dl','D'); b.wire('en','OUT','dl','EN');
      b.wire('dl','Q','q','IN'); b.wire('dl','QBAR','qb','IN');
      return b.done(); } },
    { id:'counter-2bit', name:'2-Bit Counter', desc:'Clocked JK flip-flops in toggle mode. Press Play and step through the states.', build: function () {
      var b = builder();
      b.add('CLOCK','clk',48,96,{name:'Clock',props:{halfPeriod:3}});
      b.add('CONST_HIGH','hi1',48,240,{name:'J/K = 1'}); b.add('CONST_HIGH','hi2',48,384,{name:'J/K = 1'});
      b.add('JK_FF','ff0',240,96,{name:'Bit 0'}); b.add('JK_FF','ff1',240,320,{name:'Bit 1'});
      b.add('LED','l0',432,104,{name:'Q0'}); b.add('LED','l1',432,328,{name:'Q1'});
      b.wire('clk','OUT','ff0','CLK'); b.wire('hi1','OUT','ff0','J'); b.wire('hi1','OUT','ff0','K');
      b.wire('hi2','OUT','ff1','J'); b.wire('hi2','OUT','ff1','K'); b.wire('ff0','Q','ff1','CLK');
      b.wire('ff0','Q','l0','IN'); b.wire('ff1','Q','l1','IN');
      return b.done(); } },
    { id:'oscillator', name:'Clocked Oscillator', desc:'Free-running clock driving an LED — the simplest feedback-free timing loop.', build: function () {
      var b = builder();
      b.add('CLOCK','clk',96,128,{name:'Clock',props:{halfPeriod:4}});
      b.add('LED','led',320,136,{name:'Blink'});
      b.add('PROBE','pr',320,256,{name:'Probe'});
      b.wire('clk','OUT','led','IN'); b.wire('clk','OUT','pr','IN');
      return b.done(); } }
  ];
  global.GCPresets = PRESETS;
})(typeof window !== 'undefined' ? window : globalThis);
