/* GateCraft (Lite) — component type definitions (pure data, no DOM) */
(function (global) {
  'use strict';
  function pins(inputs, outputs) { return { inputs: inputs, outputs: outputs }; }
  var DEFS = {
    AND:        { type:'AND', name:'AND Gate', category:'Basic Logic Gates', shape:'and', w:96, h:64, ...pins([{id:'A',label:'A'},{id:'B',label:'B'}],[{id:'Y',label:'Y'}]), description:'Output is 1 only when both inputs are 1.' },
    OR:         { type:'OR', name:'OR Gate', category:'Basic Logic Gates', shape:'or', w:96, h:64, ...pins([{id:'A',label:'A'},{id:'B',label:'B'}],[{id:'Y',label:'Y'}]), description:'Output is 1 when at least one input is 1.' },
    NOT:        { type:'NOT', name:'NOT Gate', category:'Basic Logic Gates', shape:'not', w:80, h:56, ...pins([{id:'A',label:'A'}],[{id:'Y',label:'Y'}]), description:'Inverts its single input.' },
    XOR:        { type:'XOR', name:'XOR Gate', category:'Basic Logic Gates', shape:'xor', w:96, h:64, ...pins([{id:'A',label:'A'},{id:'B',label:'B'}],[{id:'Y',label:'Y'}]), description:'Output is 1 when inputs differ.' },
    NAND:       { type:'NAND', name:'NAND Gate', category:'Basic Logic Gates', shape:'nand', w:96, h:64, ...pins([{id:'A',label:'A'},{id:'B',label:'B'}],[{id:'Y',label:'Y'}]), description:'AND followed by NOT.' },
    NOR:        { type:'NOR', name:'NOR Gate', category:'Basic Logic Gates', shape:'nor', w:96, h:64, ...pins([{id:'A',label:'A'},{id:'B',label:'B'}],[{id:'Y',label:'Y'}]), description:'OR followed by NOT.' },
    TOGGLE:     { type:'TOGGLE', name:'Toggle Input', category:'Input Components', shape:'toggle', w:80, h:56, ...pins([],[{id:'OUT',label:'OUT'}]), description:'Click the switch on the workspace to flip 0/1.', props:{value:0} },
    CLOCK:      { type:'CLOCK', name:'Clock Input', category:'Input Components', shape:'clock', w:80, h:56, ...pins([],[{id:'OUT',label:'OUT'}]), description:'Square-wave generator driven by simulation ticks.', props:{halfPeriod:4} },
    CONST_HIGH: { type:'CONST_HIGH', name:'Constant HIGH', category:'Input Components', shape:'const', w:80, h:56, ...pins([],[{id:'OUT',label:'OUT'}]), description:'Always outputs 1.', props:{value:1} },
    CONST_LOW:  { type:'CONST_LOW', name:'Constant LOW', category:'Input Components', shape:'const', w:80, h:56, ...pins([],[{id:'OUT',label:'OUT'}]), description:'Always outputs 0.', props:{value:0} },
    LED:        { type:'LED', name:'LED Output', category:'Output Components', shape:'led', w:72, h:56, ...pins([{id:'IN',label:'IN'}],[]), description:'Lights green on HIGH, dark on LOW, dashed grey on X.' },
    PROBE:      { type:'PROBE', name:'Logic Probe', category:'Output Components', shape:'probe', w:88, h:56, ...pins([{id:'IN',label:'IN'}],[]), description:'Shows the live 0 / 1 / X value of its input.' },
    SR_LATCH:   { type:'SR_LATCH', name:'SR Latch', category:'Sequential Components', shape:'sr', w:112, h:80, ...pins([{id:'S',label:'S'},{id:'R',label:'R'}],[{id:'Q',label:'Q'},{id:'QBAR',label:'Q̄'}]), description:'NOR-style SR latch. S=1 sets, R=1 resets, both 0 holds, both 1 is invalid (Q=Q̄=0).' },
    D_LATCH:    { type:'D_LATCH', name:'D Latch', category:'Sequential Components', shape:'dlatch', w:112, h:80, ...pins([{id:'D',label:'D'},{id:'EN',label:'EN'}],[{id:'Q',label:'Q'},{id:'QBAR',label:'Q̄'}]), description:'Transparent while EN=1, holds while EN=0.' },
    D_FF:       { type:'D_FF', name:'D Flip-Flop', category:'Sequential Components', shape:'dff', w:112, h:80, ...pins([{id:'D',label:'D'},{id:'CLK',label:'CLK'}],[{id:'Q',label:'Q'},{id:'QBAR',label:'Q̄'}]), description:'Captures D on the rising edge of CLK.' },
    JK_FF:      { type:'JK_FF', name:'JK Flip-Flop', category:'Sequential Components', shape:'jkff', w:112, h:96, ...pins([{id:'J',label:'J'},{id:'K',label:'K'},{id:'CLK',label:'CLK'}],[{id:'Q',label:'Q'},{id:'QBAR',label:'Q̄'}]), description:'Rising-edge JK: hold / reset / set / toggle for 00 / 01 / 10 / 11.' }
  };
  var CATEGORIES = ['Basic Logic Gates','Input Components','Output Components','Sequential Components'];
  global.GCComponents = { DEFS: DEFS, CATEGORIES: CATEGORIES, getDef: function (t) { return DEFS[t] || null; } };
})(typeof window !== 'undefined' ? window : globalThis);
