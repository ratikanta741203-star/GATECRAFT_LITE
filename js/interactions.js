/* GateCraft (Lite) — pointer interactions: drag/move, pin-to-pin wiring,
   pan/zoom, palette drag, context menu. Simulation timing lives in app.js. */
(function (global) {
  'use strict';
  var U = global.GCUtils;

  function attach(ctx) {
    var S = ctx.S, svg = ctx.svg;
    var drag = null, pan = null, wiring = null, paletteDrag = null;

    function toWorld(ev) {
      var r = svg.getBoundingClientRect();
      return { x: ((ev.clientX - r.left) - S.view.panX) / S.view.scale, y: ((ev.clientY - r.top) - S.view.panY) / S.view.scale, rect: r };
    }
    function setPreview(ev, invalid) {
      if (!wiring) { ctx.render(); return; }
      var p = toWorld(ev);
      ctx.render({ x1: wiring.x, y1: wiring.y, x2: p.x, y2: p.y, invalid: !!invalid });
    }
    function completeWire(targetPin) {
      if (!wiring) return;
      var a = wiring.pin, b = targetPin;
      if (a.comp === b.comp && a.pin === b.pin) { ctx.log('Wiring cancelled: same pin.'); wiring = null; ctx.render(); return; }
      var from = a.dir === 'out' ? a : b, to = a.dir === 'out' ? b : a;
      if (from.dir !== 'out' || to.dir !== 'in') {
        ctx.log('Invalid connection: wires must run output → input.', true);
        ctx.toast('Invalid connection: output pin → input pin only.', true);
        wiring = null; ctx.render(); return;
      }
      var res = global.GCCircuit.createWire(S, { comp: from.comp, pin: from.pin }, { comp: to.comp, pin: to.pin });
      wiring = null;
      if (!res.ok) { ctx.log('Invalid connection: ' + res.reason, true); ctx.toast(res.reason, true); ctx.render(); return; }
      ctx.refreshWires(); // seed the new wire from committed state (no tick advance, no reset)
      ctx.log('Wire connected: ' + nameOf(from.comp) + '.' + from.pin + ' → ' + nameOf(to.comp) + '.' + to.pin);
      ctx.commit('Add wire');
    }
    function nameOf(id) { var c = global.GCCircuit.findComponent(S, id); return c ? c.name : id; }

    svg.addEventListener('pointerdown', function (ev) {
      if (ev.button === 2) return;
      var pinEl = ev.target.closest ? ev.target.closest('.pin') : null;
      if (pinEl) {
        var pin = { comp: pinEl.getAttribute('data-comp'), pin: pinEl.getAttribute('data-pin'), dir: pinEl.getAttribute('data-dir') };
        if (wiring) { completeWire(pin); return; }
        var comp = global.GCCircuit.findComponent(S, pin.comp);
        var pos = global.GCRenderer.pinWorld(comp, pin.dir, pin.pin);
        wiring = { pin: pin, x: pos.x, y: pos.y };
        ctx.log('Wiring from ' + comp.name + '.' + pin.pin + ' — click a destination pin (Esc to cancel).');
        ev.preventDefault(); return;
      }
      var wireEl = ev.target.closest ? ev.target.closest('.wire-hit') : null;
      if (wireEl) {
        S.selection = { kind: 'wire', id: wireEl.getAttribute('data-wire') };
        ctx.log('Wire selected. Press Delete to remove it.');
        ctx.render(); ev.preventDefault(); return;
      }
      var compEl = ev.target.closest ? ev.target.closest('.component') : null;
      if (compEl) {
        var id = compEl.getAttribute('data-comp');
        var c = global.GCCircuit.findComponent(S, id);
        S.selection = { kind: 'component', id: id };
        var p = toWorld(ev);
        drag = { id: id, startX: p.x, startY: p.y, origX: c.x, origY: c.y, moved: false, type: c.type };
        svg.setPointerCapture(ev.pointerId);
        ctx.render(); ev.preventDefault(); return;
      }
      // empty canvas: deselect + pan
      if (wiring) { wiring = null; ctx.log('Wiring cancelled.'); ctx.render(); return; }
      S.selection = { kind: null, id: null };
      pan = { startClientX: ev.clientX, startClientY: ev.clientY, origPanX: S.view.panX, origPanY: S.view.panY };
      svg.setPointerCapture(ev.pointerId);
      ctx.render();
    });

    svg.addEventListener('pointermove', function (ev) {
      if (drag) {
        var p = toWorld(ev);
        var c = global.GCCircuit.findComponent(S, drag.id); if (!c) return;
        var nx = drag.origX + (p.x - drag.startX), ny = drag.origY + (p.y - drag.startY);
        if (S.settings.snap) { nx = U.snap(nx); ny = U.snap(ny); }
        if (nx !== c.x || ny !== c.y) drag.moved = true;
        c.x = Math.round(nx); c.y = Math.round(ny);
        ctx.renderRefresh(); return;
      }
      if (pan) {
        S.view.panX = pan.origPanX + (ev.clientX - pan.startClientX);
        S.view.panY = pan.origPanY + (ev.clientY - pan.startClientY);
        ctx.renderRefresh(); return;
      }
      if (wiring) setPreview(ev, false);
    });

    svg.addEventListener('pointerup', function (ev) {
      if (drag && drag.moved) { ctx.commit('Move component', true); drag = null; return; }
      if (drag && !drag.moved && drag.type === 'TOGGLE') {
        var c = global.GCCircuit.findComponent(S, drag.id);
        if (c) { c.props.value = c.props.value ? 0 : 1; ctx.refreshWires(); ctx.log(c.name + ' set to ' + c.props.value + '.'); ctx.commit('Toggle input', true); }
      }
      drag = null; pan = null;
      ctx.render();
    });
    svg.addEventListener('pointercancel', function () { drag = null; pan = null; });

    svg.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var factor = ev.deltaY < 0 ? 1.1 : 0.9;
      var old = S.view.scale, nv = U.clamp(old * factor, 0.25, 3);
      var r = svg.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
      S.view.panX = mx - (mx - S.view.panX) * (nv / old);
      S.view.panY = my - (my - S.view.panY) * (nv / old);
      S.view.scale = nv; ctx.renderRefresh();
    }, { passive: false });

    svg.addEventListener('dblclick', function (ev) {
      var compEl = ev.target.closest ? ev.target.closest('.component') : null;
      if (compEl) { var inp = document.getElementById('inspector'); if (inp) inp.scrollIntoView({ behavior: 'smooth' }); var name = document.getElementById('rename-input'); if (name) name.focus(); }
    });

    svg.addEventListener('contextmenu', function (ev) {
      ev.preventDefault();
      var compEl = ev.target.closest ? ev.target.closest('.component') : null;
      var wireEl = ev.target.closest ? ev.target.closest('.wire-hit') : null;
      ctx.showContextMenu(ev.clientX, ev.clientY,
        compEl ? { kind: 'component', id: compEl.getAttribute('data-comp') } :
        wireEl ? { kind: 'wire', id: wireEl.getAttribute('data-wire') } : null);
    });

    // ---- Palette: drag onto workspace, or click to place at viewport centre
    document.addEventListener('pointerdown', function (ev) {
      var item = ev.target.closest ? ev.target.closest('.palette-item') : null;
      if (!item) return;
      paletteDrag = { type: item.getAttribute('data-type'), startX: ev.clientX, startY: ev.clientY, ghost: null };
      ev.preventDefault();
    });
    document.addEventListener('pointermove', function (ev) {
      if (!paletteDrag) return;
      if (!paletteDrag.ghost && Math.hypot(ev.clientX - paletteDrag.startX, ev.clientY - paletteDrag.startY) > 6) {
        var g = document.createElement('div'); g.className = 'drag-ghost';
        g.textContent = global.GCComponents.getDef(paletteDrag.type).name;
        document.body.appendChild(g); paletteDrag.ghost = g;
      }
      if (paletteDrag.ghost) { paletteDrag.ghost.style.left = ev.clientX + 'px'; paletteDrag.ghost.style.top = ev.clientY + 'px'; }
    });
    document.addEventListener('pointerup', function (ev) {
      if (!paletteDrag) return;
      var pd = paletteDrag; paletteDrag = null;
      if (pd.ghost) pd.ghost.remove();
      var r = svg.getBoundingClientRect();
      var over = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      var def = global.GCComponents.getDef(pd.type);
      var wx, wy;
      if (over) { wx = ((ev.clientX - r.left) - S.view.panX) / S.view.scale - def.w / 2; wy = ((ev.clientY - r.top) - S.view.panY) / S.view.scale - def.h / 2; }
      else {
        if (Math.hypot(ev.clientX - pd.startX, ev.clientY - pd.startY) > 6) { ctx.log('Placement cancelled (dropped outside workspace).'); return; }
        wx = ((r.width / 2) - S.view.panX) / S.view.scale - def.w / 2 + (S.components.length % 3) * 32;
        wy = ((r.height / 2) - S.view.panY) / S.view.scale - def.h / 2 + (S.components.length % 3) * 32;
      }
      if (S.settings.snap) { wx = U.snap(wx); wy = U.snap(wy); }
      var c = global.GCCircuit.createComponent(pd.type, wx, wy);
      S.components.push(c);
      ctx.initComponentState(c); // seed only the new component; keep running state/tick intact
      S.selection = { kind: 'component', id: c.id };
      ctx.log(c.name + ' placed at (' + c.x + ', ' + c.y + ').');
      ctx.commit('Place ' + c.name);
    });

    return {
      cancelWiring: function () { if (wiring) { wiring = null; ctx.render(); return true; } return false; },
      toWorld: toWorld,
      isWiring: function () { return !!wiring; }
    };
  }
  global.GCInteractions = { attach: attach };
})(typeof window !== 'undefined' ? window : globalThis);
