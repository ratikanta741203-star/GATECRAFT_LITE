/* GateCraft (Lite) — JSON export/import with strict validation (never eval) */
(function (global) {
  'use strict';
  var VERSION = 1;
  function serializeCircuit(S) {
    return {
      app: 'GateCraft-Lite', version: VERSION, exportedAt: new Date().toISOString(),
      settings: { speed: S.speed, showGrid: S.settings.showGrid, snap: S.settings.snap },
      simulationTick: S.tick,
      components: S.components.map(function (c) {
        return { id: c.id, type: c.type, name: c.name, x: c.x, y: c.y, rotation: c.rotation || 0, props: c.props };
      }),
      wires: S.wires.map(function (w) { return { id: w.id, from: w.from, to: w.to }; }),
      signals: { currentWireValues: S.currentWireValues, currentState: S.currentState }
    };
  }
  /* Validates parsed JSON. Returns {ok, errors} or {ok, data} with payload kept as data only. */
  function validateImport(data) {
    var errors = [];
    if (!data || typeof data !== 'object') return { ok: false, errors: ['File does not contain a JSON object.'] };
    if (data.app && data.app !== 'GateCraft-Lite') errors.push('Not a GateCraft-Lite file (app="' + data.app + '").');
    if (data.version !== VERSION) errors.push('Unsupported circuit version: ' + data.version + ' (expected ' + VERSION + ').');
    if (!Array.isArray(data.components)) errors.push('"components" must be an array.');
    if (!Array.isArray(data.wires)) errors.push('"wires" must be an array.');
    if (errors.length) return { ok: false, errors: errors };

    var compIds = {}, pinIndex = {};
    data.components.forEach(function (c, i) {
      var at = 'components[' + i + ']';
      if (!c || typeof c !== 'object') { errors.push(at + ' is not an object.'); return; }
      if (!c.id || typeof c.id !== 'string') errors.push(at + '.id must be a non-empty string.');
      else if (compIds[c.id]) errors.push('Duplicate component id "' + c.id + '".');
      else compIds[c.id] = true;
      var def = global.GCComponents.getDef(c.type);
      if (!def) errors.push(at + ' has unknown type "' + c.type + '".');
      if (typeof c.x !== 'number' || typeof c.y !== 'number') errors.push(at + ' position must be numeric.');
      if (def && c.id) pinIndex[c.id] = { in: def.inputs.map(function (p) { return p.id; }), out: def.outputs.map(function (p) { return p.id; }) };
    });
    var wireIds = {}, drivers = {};
    data.wires.forEach(function (w, i) {
      var at = 'wires[' + i + ']';
      if (!w || !w.from || !w.to) { errors.push(at + ' must have from/to endpoints.'); return; }
      if (w.id) { if (wireIds[w.id]) errors.push('Duplicate wire id "' + w.id + '".'); wireIds[w.id] = true; }
      if (!compIds[w.from.comp]) errors.push(at + '.from.comp references missing component "' + w.from.comp + '".');
      else if (pinIndex[w.from.comp] && pinIndex[w.from.comp].out.indexOf(w.from.pin) < 0) errors.push(at + '.from.pin "' + w.from.pin + '" is not an output of ' + w.from.comp + '.');
      if (!compIds[w.to.comp]) errors.push(at + '.to.comp references missing component "' + w.to.comp + '".');
      else if (pinIndex[w.to.comp] && pinIndex[w.to.comp].in.indexOf(w.to.pin) < 0) errors.push(at + '.to.pin "' + w.to.pin + '" is not an input of ' + w.to.comp + '.');
      var key = w.to.comp + ':' + w.to.pin;
      if (drivers[key]) errors.push(at + ' drives input ' + key + ' which already has a driver.');
      drivers[key] = true;
    });
    return errors.length ? { ok: false, errors: errors } : { ok: true, data: data };
  }
  /* Remaps every imported id to a freshly generated uid, so imported ids can
     never collide with ids created later (uids are time+counter+random, never
     derived from array length). */
  function remapIds(data) {
    var U = global.GCUtils, idMap = {};
    var components = data.components.map(function (c) {
      var nid = U.uid('c'); idMap[c.id] = nid;
      return { id: nid, type: c.type, name: c.name || c.type, x: c.x, y: c.y, rotation: c.rotation || 0, props: c.props || {} };
    });
    var wires = data.wires.map(function (w) {
      return { id: U.uid('w'), from: { comp: idMap[w.from.comp], pin: w.from.pin }, to: { comp: idMap[w.to.comp], pin: w.to.pin } };
    });
    return { components: components, wires: wires, settings: data.settings || {}, idMap: idMap };
  }
  global.GCSerialization = { VERSION: VERSION, serializeCircuit: serializeCircuit, validateImport: validateImport, remapIds: remapIds };
})(typeof window !== 'undefined' ? window : globalThis);
