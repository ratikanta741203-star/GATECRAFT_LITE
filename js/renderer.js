/* GateCraft (Lite) — SVG renderer (pure view; no simulation logic here) */
(function (global) {
  'use strict';
  var U = global.GCUtils;

  function pinLocal(def, dir, pinId) {
    var list = dir === 'in' ? def.inputs : def.outputs;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === pinId) {
        var n = list.length;
        var y = n === 1 ? def.h / 2 : (def.h * (i + 1)) / (n + 1);
        return { x: dir === 'in' ? 0 : def.w, y: y, index: i, count: n, label: list[i].label };
      }
    }
    return null;
  }
  function pinWorld(comp, dir, pinId) {
    var def = global.GCComponents.getDef(comp.type);
    var p = pinLocal(def, dir, pinId); if (!p) return null;
    var cx = comp.x + def.w / 2, cy = comp.y + def.h / 2;
    var dx = (comp.x + p.x) - cx, dy = (comp.y + p.y) - cy;
    var a = ((comp.rotation || 0) * Math.PI) / 180;
    var cos = Math.cos(a), sin = Math.sin(a);
    return { x: Math.round(cx + dx * cos - dy * sin), y: Math.round(cy + dx * sin + dy * cos) };
  }
  function inputValue(S, compId, pinId) {
    for (var i = 0; i < S.wires.length; i++) {
      var w = S.wires[i];
      if (w.to.comp === compId && w.to.pin === pinId) {
        var v = S.currentWireValues[w.id];
        return v === undefined ? 'X' : v;
      }
    }
    return 'X';
  }
  function shapeSvg(comp, def, S) {
    var st = S.currentState[comp.id] || {};
    var w = def.w, h = def.h, mid = h / 2, s = '';
    function txt(x, y, str, cls) { return '<text x="' + x + '" y="' + y + '" class="comp-type ' + (cls || '') + '">' + U.escapeHtml(str) + '</text>'; }
    switch (def.shape) {
      case 'and': case 'nand': {
        var arcX = w * 0.45;
        s = '<path class="gate-body" d="M 0 0 H ' + arcX + ' A ' + mid + ' ' + mid + ' 0 0 1 ' + arcX + ' ' + h + ' H 0 Z"/>';
        if (def.shape === 'nand') s += '<circle class="gate-body" cx="' + (arcX + mid) + '" cy="' + mid + '" r="6"/><path class="gate-body" d="M ' + (arcX + mid + 6) + ' ' + mid + ' H ' + w + '"/>';
        else s += '<path class="gate-body" d="M ' + (arcX + mid) + ' ' + mid + ' H ' + w + '"/>';
        break; }
      case 'or': case 'nor': case 'xor': {
        var tipX = w * 0.82;
        var lead = def.shape === 'xor' ? '<path class="gate-body" d="M 6 2 Q 26 ' + mid + ' 6 ' + (h - 2) + '"/>' : '';
        s = lead + '<path class="gate-body" d="M 16 0 Q ' + (w * 0.5) + ' 4 ' + tipX + ' ' + mid + ' Q ' + (w * 0.5) + ' ' + (h - 4) + ' 16 ' + h + ' Q 34 ' + mid + ' 16 0 Z"/>' +
            '<path class="gate-body" d="M ' + tipX + ' ' + mid + ' H ' + w + '"/>';
        if (def.shape === 'nor') s = lead + '<path class="gate-body" d="M 16 0 Q ' + (w * 0.42) + ' 4 ' + (tipX - 12) + ' ' + mid + ' Q ' + (w * 0.42) + ' ' + (h - 4) + ' 16 ' + h + ' Q 34 ' + mid + ' 16 0 Z"/><circle class="gate-body" cx="' + (tipX - 6) + '" cy="' + mid + '" r="6"/><path class="gate-body" d="M ' + tipX + ' ' + mid + ' H ' + w + '"/>';
        break; }
      case 'not':
        s = '<path class="gate-body" d="M 6 4 L ' + (w - 24) + ' ' + mid + ' L 6 ' + (h - 4) + ' Z"/><circle class="gate-body" cx="' + (w - 18) + '" cy="' + mid + '" r="6"/><path class="gate-body" d="M ' + (w - 12) + ' ' + mid + ' H ' + w + '"/>';
        break;
      case 'toggle': {
        var on = comp.props.value ? 1 : 0;
        s = '<rect class="comp-box" x="2" y="2" width="' + (w - 4) + '" height="' + (h - 4) + '" rx="8"/>' +
            '<rect class="toggle-track ' + (on ? 'on' : 'off') + '" x="' + (w / 2 - 20) + '" y="' + (mid - 10) + '" width="40" height="20" rx="10"/>' +
            '<circle class="toggle-knob" cx="' + (on ? w / 2 + 10 : w / 2 - 10) + '" cy="' + mid + '" r="7"/>' +
            txt(w / 2, mid + 24, on ? 'HIGH 1' : 'LOW 0');
        break; }
      case 'clock':
        s = '<rect class="comp-box" x="2" y="2" width="' + (w - 4) + '" height="' + (h - 4) + '" rx="8"/>' +
            '<path class="clock-wave" d="M ' + (w / 2 - 22) + ' ' + (mid + 6) + ' H ' + (w / 2 - 8) + ' V ' + (mid - 8) + ' H ' + (w / 2 + 8) + ' V ' + (mid + 6) + ' H ' + (w / 2 + 22) + '"/>' +
            txt(w / 2, mid + 24, 'CLK');
        break;
      case 'const':
        s = '<rect class="comp-box" x="2" y="2" width="' + (w - 4) + '" height="' + (h - 4) + '" rx="8"/>' + txt(w / 2, mid + 6, comp.props.value ? 'HIGH' : 'LOW');
        break;
      case 'led': {
        var v = inputValue(S, comp.id, 'IN');
        s = '<rect class="comp-box" x="2" y="2" width="' + (w - 4) + '" height="' + (h - 4) + '" rx="8"/>' +
            '<circle class="led ' + (v === 1 ? 'lit' : v === 0 ? 'dark' : 'unknown') + '" cx="' + (w / 2) + '" cy="' + (mid - 4) + '" r="12"/>' + txt(w / 2, mid + 24, 'LED');
        break; }
      case 'probe': {
        var pv = 'X';
        pv = inputValue(S, comp.id, 'IN');
        s = '<rect class="comp-box" x="2" y="2" width="' + (w - 4) + '" height="' + (h - 4) + '" rx="8"/>' +
            '<text x="' + (w / 2) + '" y="' + (mid + 2) + '" class="probe-val val-' + pv + '">' + U.valLabel(pv) + '</text>' + txt(w / 2, mid + 22, 'PROBE');
        break; }
      default: // sequential boxes: sr, dlatch, dff, jkff
        s = '<rect class="comp-box" x="2" y="2" width="' + (w - 4) + '" height="' + (h - 4) + '" rx="6"/>' +
            txt(w / 2, mid - 2, def.type.replace('_', ' ')) +
            txt(w / 2, mid + 16, 'Q=' + U.valLabel(st.Q));
    }
    return s;
  }
  function componentSvg(S, comp, selected) {
    var def = global.GCComponents.getDef(comp.type);
    var rot = comp.rotation || 0;
    var cx = comp.x + def.w / 2, cy = comp.y + def.h / 2;
    var g = '<g class="component' + (selected ? ' selected' : '') + '" data-comp="' + comp.id + '" transform="translate(' + comp.x + ' ' + comp.y + ')">';
    g += '<g transform="rotate(' + rot + ' ' + def.w / 2 + ' ' + def.h / 2 + ')">';
    g += shapeSvg(comp, def, S);
    function pins(dir, list) {
      var out = '';
      list.forEach(function (p) {
        var lp = pinLocal(def, dir, p.id);
        var val = dir === 'out' ? (S.currentState[comp.id] || {})[p.id] : inputValue(S, comp.id, p.id);
        var showLabel = ['toggle','clock','const'].indexOf(def.shape) < 0;
        out += '<g class="pin-group"><circle class="pin pin-' + dir + ' val-' + (val === undefined ? 'X' : val) + '" data-comp="' + comp.id + '" data-pin="' + p.id + '" data-dir="' + dir + '" cx="' + lp.x + '" cy="' + lp.y + '" r="7"/>' +
               (showLabel ? '<text class="pin-label ' + dir + '" x="' + (dir === 'in' ? 11 : def.w - 11) + '" y="' + (lp.y - 9) + '">' + U.escapeHtml(p.label) + '</text>' : '') + '</g>';
      });
      return out;
    }
    g += pins('in', def.inputs) + pins('out', def.outputs);
    g += '</g>';
    // name label inside the translated group (relative coords), never rotated
    g += '<text class="comp-name" x="' + (def.w / 2) + '" y="-8">' + U.escapeHtml(comp.name) + '</text>';
    g += '</g>';
    return g;
  }
  function wireSvg(S, w, selected) {
    var fc = global.GCCircuit.findComponent(S, w.from.comp), tc = global.GCCircuit.findComponent(S, w.to.comp);
    if (!fc || !tc) return '';
    var a = pinWorld(fc, 'out', w.from.pin), b = pinWorld(tc, 'in', w.to.pin);
    if (!a || !b) return '';
    var v = S.currentWireValues[w.id];
    var cls = v === 1 ? 'high' : v === 0 ? 'low' : 'unknown';
    var d = global.GCWiring.orthogonalPath(a.x, a.y, b.x, b.y);
    return '<path class="wire-hit" data-wire="' + w.id + '" d="' + d + '"/>' +
           '<path class="wire ' + cls + (selected ? ' selected' : '') + '" data-wire="' + w.id + '" d="' + d + '"/>';
  }
  function render(S, opts) {
    opts = opts || {};
    var v = S.view;
    var parts = [];
    parts.push('<defs><pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M 16 0 H 0 V 16" fill="none" class="grid-line"/></pattern></defs>');
    parts.push('<g transform="translate(' + v.panX + ' ' + v.panY + ') scale(' + v.scale + ')">');
    if (S.settings.showGrid) parts.push('<rect class="grid-bg" x="-4000" y="-4000" width="8000" height="8000" fill="url(#grid)"/>');
    S.wires.forEach(function (w) { parts.push(wireSvg(S, w, S.selection.kind === 'wire' && S.selection.id === w.id)); });
    if (opts.preview) {
      var d = global.GCWiring.orthogonalPath(opts.preview.x1, opts.preview.y1, opts.preview.x2, opts.preview.y2);
      parts.push('<path class="wire preview' + (opts.preview.invalid ? ' invalid' : '') + '" d="' + d + '"/>');
    }
    S.components.forEach(function (c) {
      parts.push(componentSvg(S, c, S.selection.kind === 'component' && S.selection.id === c.id));
    });
    parts.push('</g>');
    return parts.join('');
  }
  global.GCRenderer = { render: render, pinWorld: pinWorld, pinLocal: pinLocal, inputValue: inputValue };
})(typeof window !== 'undefined' ? window : globalThis);
