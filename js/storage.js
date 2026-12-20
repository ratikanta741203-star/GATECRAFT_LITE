/* GateCraft (Lite) — LocalStorage auto-save / restore */
(function (global) {
  'use strict';
  var KEY = 'gatecraft-lite-v1';
  var timer = null;
  function saveNow(S) {
    try { global.localStorage.setItem(KEY, JSON.stringify(global.GCSerialization.serializeCircuit(S))); return true; }
    catch (e) { return false; }
  }
  function saveSoon(S) { // debounced auto-save
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { saveNow(S); }, 250);
  }
  function loadSaved() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return null;
      var check = global.GCSerialization.validateImport(JSON.parse(raw));
      return check.ok ? check.data : null;
    } catch (e) { return null; }
  }
  function clearSaved() { try { global.localStorage.removeItem(KEY); } catch (e) {} }
  global.GCStorage = { saveNow: saveNow, saveSoon: saveSoon, loadSaved: loadSaved, clearSaved: clearSaved, KEY: KEY };
})(typeof window !== 'undefined' ? window : globalThis);
