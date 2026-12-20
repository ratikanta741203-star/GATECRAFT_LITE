/* GateCraft (Lite) — utilities */
(function (global) {
  'use strict';
  var counter = 0;
  function uid(prefix) {
    counter += 1;
    var rand = (global.crypto && crypto.getRandomValues)
      ? Array.from(crypto.getRandomValues(new Uint8Array(4))).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('')
      : Math.floor(Math.random() * 0xffffffff).toString(16);
    return prefix + '-' + Date.now().toString(36) + '-' + counter.toString(36) + '-' + rand;
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.from((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function snap(v, grid) { grid = grid || 16; return Math.round(v / grid) * grid; }
  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function valLabel(v) { return v === 1 ? '1' : v === 0 ? '0' : 'X'; }
  global.GCUtils = { uid: uid, $: $, $$: $$, clamp: clamp, snap: snap, deepClone: deepClone, escapeHtml: escapeHtml, valLabel: valLabel };
})(typeof window !== 'undefined' ? window : globalThis);
