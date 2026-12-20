/* GateCraft (Lite) — application bootstrap, UI wiring, simulation loop.
   Rendering is driven by commit()/render(); the timer only advances ticks. */
(function () {
  'use strict';
  var U = window.GCUtils, Sim = window.GateCraftSimulator, Circ = window.GCCircuit;
  var S = Circ.createState();
  var svg = U.$('#board');
  var history = new window.GCHistory(80);
  var timer = null, toastTimer = null, clipboard = null, confirmResolver = null, confirmTrigger = null;
  var waveform = []; // {tick, v} for the watched signal

  /* ---------------- logging / toast ---------------- */
  function log(msg, isErr) {
    var ul = U.$('#event-log'); if (!ul) return;
    var li = document.createElement('li');
    if (isErr) li.className = 'err';
    li.innerHTML = '<span class="lt">t=' + S.tick + '</span>' + U.escapeHtml(msg);
    ul.insertBefore(li, ul.firstChild);
    while (ul.children.length > 60) ul.removeChild(ul.lastChild);
  }
  function toast(msg, isErr) {
    var t = U.$('#toast'); t.textContent = msg; t.className = isErr ? 'error' : ''; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function showConfirm(message) {
    var modal = U.$('#confirm-modal');
    confirmTrigger = document.activeElement;
    U.$('#confirm-message').textContent = message;
    modal.hidden = false;
    U.$('#btn-confirm-cancel').focus();
    return new Promise(function (resolve) { confirmResolver = resolve; });
  }
  function finishConfirm(accepted) {
    if (!confirmResolver) return;
    var resolve = confirmResolver;
    confirmResolver = null;
    U.$('#confirm-modal').hidden = true;
    if (confirmTrigger && confirmTrigger.focus) confirmTrigger.focus();
    confirmTrigger = null;
    resolve(accepted);
  }
  function updateScrollUi() {
    var doc = document.documentElement;
    var scroller = document.scrollingElement || doc;
    var maxScroll = scroller.scrollHeight - scroller.clientHeight;
    var scrollTop = scroller.scrollTop;
    var progress = maxScroll > 0 ? Math.round((scrollTop / maxScroll) * 100) : 0;
    var bar = U.$('#scroll-progress');
    bar.style.width = progress + '%';
    bar.setAttribute('aria-valuenow', String(progress));
    U.$('#btn-back-top').classList.toggle('visible', scrollTop > 240 && maxScroll > 0);
  }
  function updateLastModified() {
    var updated = new Date(document.lastModified);
    if (isNaN(updated.getTime())) return;
    var el = U.$('#last-updated');
    el.dateTime = updated.toISOString();
    el.textContent = updated.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  /* ---------------- snapshots / history ---------------- */
  function snapshot() {
    return { components: U.deepClone(S.components), wires: U.deepClone(S.wires), speed: S.speed, settings: U.deepClone(S.settings), project: U.$('#project-name').value };
  }
  function restore(snap) {
    S.components = U.deepClone(snap.components); S.wires = U.deepClone(snap.wires);
    S.speed = snap.speed || 5; S.settings = Object.assign({ showGrid: true, snap: true }, snap.settings || {});
    S.selection = { kind: null, id: null };
    Circ.pruneDangling(S); Sim.resetSimulation(S); waveform = [];
    syncSettingInputs(); render(); saveSoon();
  }
  function saveSoon() { window.GCStorage.saveSoon(S); }
  function commit(label, light) { // record history + autosave + re-render after a mutation
    if (label) log(label + '.');
    history.push(snapshot());
    saveSoon();
    render();
  }
  function initComponentState(c) { // seed one component into committed state without resetting the circuit
    var def = window.GCComponents.getDef(c.type);
    var st = { _prevClk: 0 };
    def.outputs.forEach(function (p) { st[p.id] = 'X'; });
    if (['SR_LATCH','D_LATCH','D_FF','JK_FF'].indexOf(c.type) >= 0 && st.Q !== undefined) { st.Q = 0; st.QBAR = 1; }
    if (c.type === 'TOGGLE' || c.type === 'CONST_HIGH' || c.type === 'CONST_LOW') st.OUT = c.props.value ? 1 : 0;
    if (c.type === 'CLOCK') st.OUT = 0;
    S.currentState[c.id] = st;
  }
  function refreshWires() { // recompute committed wire values from currentState (no tick advance)
    S.wires.forEach(function (w) {
      var src = S.currentState[w.from.comp];
      S.currentWireValues[w.id] = (src && src[w.from.pin] !== undefined) ? src[w.from.pin] : 'X';
    });
  }

  /* ---------------- rendering ---------------- */
  function render(preview) {
    svg.innerHTML = window.GCRenderer.render(S, { preview: preview });
    U.$('#tick-readout').textContent = 'Tick ' + S.tick;
    U.$('#counts').textContent = S.components.length + ' components · ' + S.wires.length + ' wires';
    U.$('#zoom-label').textContent = Math.round(S.view.scale * 100) + '%';
    var st = U.$('#sim-status');
    st.textContent = S.running ? '● Running' : '● Paused';
    st.className = 'status ' + (S.running ? 'running' : 'paused');
    U.$('#btn-undo').disabled = !history.canUndo();
    U.$('#btn-redo').disabled = !history.canRedo();
    U.$('#board-empty-hint').hidden = S.components.length > 0;
    var floating = Sim.floatingInputs(S);
    U.$('#warn-badge').textContent = floating.length ? '⚠ ' + floating.length + ' floating input(s) = X' : '';
    var ae = document.activeElement;
    var typingInInspector = ae && ae.tagName === 'INPUT' && U.$('#inspector').contains(ae);
    if (!typingInInspector) renderInspector(floating); // don't steal focus while renaming / editing props
    drawWaveform();
  }
  function renderRefresh() { render(); } // drag path: SVG only, skip inspector rebuild cost via render anyway (cheap circuits)

  /* ---------------- inspector ---------------- */
  function truthTableHtml(type) {
    var tt = Sim.TRUTH_TABLES[type]; if (!tt) return '';
    var head = tt.rows[0].length === 2 ? '<th>A</th><th>OUT</th>' : '<th>A</th><th>B</th><th>OUT</th>';
    var rows = tt.rows.map(function (r) {
      return '<tr>' + r.map(function (v) { return '<td><span class="val-pill val-' + v + '">' + v + '</span></td>'; }).join('') + '</tr>';
    }).join('');
    return '<div class="side-head" style="margin-top:14px">Truth Table</div><table class="truth-table"><tr>' + head + '</tr>' + rows + '</table>';
  }
  function renderInspector(floating) {
    var el = U.$('#inspector');
    var sel = S.selection;
    if (sel.kind === 'wire') {
      var w = null;
      S.wires.forEach(function (x) { if (x.id === sel.id) w = x; });
      if (!w) { el.innerHTML = '<div class="insp-empty">Wire removed.</div>'; return; }
      var fc = Circ.findComponent(S, w.from.comp), tc = Circ.findComponent(S, w.to.comp);
      var v = S.currentWireValues[w.id];
      el.innerHTML = '<div class="insp-type">Wire</div><div class="insp-name">' + U.escapeHtml(fc ? fc.name : '?') + '.' + w.from.pin + ' → ' + U.escapeHtml(tc ? tc.name : '?') + '.' + w.to.pin + '</div>' +
        '<div class="kv"><span class="k">Signal</span><span class="v"><span class="val-pill val-' + v + '">' + U.valLabel(v) + '</span></span></div>' +
        '<div class="kv"><span class="k">Wire ID</span><span class="v">' + U.escapeHtml(w.id) + '</span></div>' +
        '<div class="insp-actions"><button id="insp-del-wire">Delete wire (Del)</button></div>';
      U.$('#insp-del-wire').addEventListener('click', function () { deleteSelected(); });
      return;
    }
    var c = sel.kind === 'component' ? Circ.findComponent(S, sel.id) : null;
    if (!c) {
      var warns = floating && floating.length
        ? '<div class="warn-box"><strong>Floating inputs (X):</strong><br>' + floating.map(function (f) { return U.escapeHtml(f.compName) + ' · ' + f.pin; }).join('<br>') + '</div>' : '';
      el.innerHTML = '<div class="insp-empty">Select a component or wire to inspect it.<br><br>Shortcuts: <b>Del</b> delete · <b>Ctrl+Z/Y</b> undo/redo · <b>Ctrl+D</b> duplicate · <b>Ctrl+C/V</b> copy/paste · <b>Space</b> play/pause · <b>Esc</b> cancel wiring.<br><br>Click a toggle switch on the board to flip it. Scroll to zoom, drag empty space to pan.</div>' + warns +
        '<div class="side-head" style="margin-top:14px">Circuit</div>' +
        '<div class="kv"><span class="k">Components</span><span class="v">' + S.components.length + '</span></div>' +
        '<div class="kv"><span class="k">Wires</span><span class="v">' + S.wires.length + '</span></div>' +
        '<div class="kv"><span class="k">Tick</span><span class="v">' + S.tick + '</span></div>';
      return;
    }
    var def = window.GCComponents.getDef(c.type);
    var st = S.currentState[c.id] || {};
    var pinRows = '';
    def.inputs.forEach(function (p) {
      var v = window.GCRenderer.inputValue(S, c.id, p.id);
      var wired = S.wires.some(function (w) { return w.to.comp === c.id && w.to.pin === p.id; });
      pinRows += '<tr><td>IN · ' + p.label + '</td><td><span class="val-pill val-' + v + '">' + U.valLabel(v) + '</span></td><td>' + (wired ? 'wired' : '<span style="color:#c8a24a">floating</span>') + '</td></tr>';
    });
    def.outputs.forEach(function (p) {
      pinRows += '<tr><td>OUT · ' + p.label + '</td><td><span class="val-pill val-' + st[p.id] + '">' + U.valLabel(st[p.id]) + '</span></td><td>—</td></tr>';
    });
    var conn = S.wires.filter(function (w) { return w.from.comp === c.id || w.to.comp === c.id; }).length;
    var propsHtml = '';
    if (c.type === 'TOGGLE') propsHtml = '<div class="kv"><span class="k">Value</span><span class="v"><span class="val-pill val-' + c.props.value + '">' + c.props.value + '</span></span></div>';
    if (c.type === 'CLOCK') propsHtml = '<label style="font-size:12.5px;color:var(--grey)">Half-period (ticks) <input id="insp-clock" type="number" min="1" max="60" value="' + c.props.halfPeriod + '" style="width:64px"></label>';
    el.innerHTML =
      '<div class="insp-type">' + U.escapeHtml(def.name) + '</div>' +
      '<input id="rename-input" type="text" value="' + U.escapeHtml(c.name) + '" maxlength="40" aria-label="Component name">' +
      '<div class="kv"><span class="k">ID</span><span class="v">' + U.escapeHtml(c.id) + '</span></div>' +
      '<div class="kv"><span class="k">Type</span><span class="v">' + c.type + '</span></div>' +
      '<div class="kv"><span class="k">Position</span><span class="v">' + c.x + ', ' + c.y + '</span></div>' +
      '<div class="kv"><span class="k">Rotation</span><span class="v">' + (c.rotation || 0) + '°</span></div>' +
      '<div class="kv"><span class="k">Connected wires</span><span class="v">' + conn + '</span></div>' + propsHtml +
      '<table class="pin-table"><tr><th>Pin</th><th>Value</th><th></th></tr>' + pinRows + '</table>' +
      '<div class="insp-actions">' +
        (c.type === 'TOGGLE' ? '<button id="insp-flip">Flip switch</button>' : '') +
        '<button id="insp-rotate">Rotate 90°</button><button id="insp-dup">Duplicate</button><button id="insp-copy">Copy</button><button id="insp-del">Delete</button></div>' +
      '<p class="insp-desc">' + U.escapeHtml(def.description) + '</p>' + truthTableHtml(c.type);
    U.$('#rename-input').addEventListener('change', function (ev) {
      var v = ev.target.value.trim(); if (!v) return;
      c.name = v; log('Renamed to "' + v + '".'); commit(null, true);
    });
    var clkEl = U.$('#insp-clock');
    if (clkEl) clkEl.addEventListener('change', function (ev) {
      c.props.halfPeriod = U.clamp(parseInt(ev.target.value, 10) || 4, 1, 60);
      log(c.name + ' half-period set to ' + c.props.halfPeriod + ' ticks.'); commit(null, true);
    });
    var flip = U.$('#insp-flip'); if (flip) flip.addEventListener('click', function () { c.props.value = c.props.value ? 0 : 1; refreshWires(); commit('Flip ' + c.name, true); });
    U.$('#insp-rotate').addEventListener('click', function () { rotateComponent(c); });
    U.$('#insp-dup').addEventListener('click', function () { duplicateComponent(c); });
    U.$('#insp-copy').addEventListener('click', function () { clipboard = U.deepClone(c); log('Copied ' + c.name + '.'); });
    U.$('#insp-del').addEventListener('click', function () { deleteSelected(); });
  }

  /* ---------------- component ops ---------------- */
  function deleteSelected() {
    var sel = S.selection;
    if (sel.kind === 'component') {
      var c = Circ.findComponent(S, sel.id);
      var n = S.wires.filter(function (w) { return w.from.comp === sel.id || w.to.comp === sel.id; }).length;
      Circ.deleteComponent(S, sel.id);
      commit('Deleted ' + (c ? c.name : 'component') + ' and its ' + n + ' wire(s)');
    } else if (sel.kind === 'wire') {
      Circ.deleteWire(S, sel.id); commit('Wire deleted');
    }
  }
  function duplicateComponent(c) {
    var copy = Circ.createComponent(c.type, U.snap(c.x + 48), U.snap(c.y + 48), { props: U.deepClone(c.props), rotation: c.rotation });
    S.components.push(copy); initComponentState(copy); refreshWires();
    S.selection = { kind: 'component', id: copy.id };
    commit('Duplicated as ' + copy.name);
  }
  function rotateComponent(c) {
    c.rotation = ((c.rotation || 0) + 90) % 360;
    commit('Rotated ' + c.name + ' to ' + c.rotation + '°');
  }

  /* ---------------- simulation loop ---------------- */
  function watchedValue() {
    var sel = S.selection;
    if (sel.kind === 'wire') { var v = S.currentWireValues[sel.id]; return { name: 'wire ' + sel.id.slice(-6), v: v === undefined ? 'X' : v }; }
    var out = S.components.find(function (c) { return c.type === 'LED' || c.type === 'PROBE'; });
    if (out) { var w = S.wires.find(function (x) { return x.to.comp === out.id; }); return { name: out.name, v: w ? (S.currentWireValues[w.id] === undefined ? 'X' : S.currentWireValues[w.id]) : 'X' }; }
    return { name: '—', v: 'X' };
  }
  function stepOnce(fromTimer) {
    Sim.stepSimulation(S); // STEP 1–6 in simulator.js; render is STEP 7 below
    var wv = watchedValue();
    waveform.push({ tick: S.tick, v: wv.v });
    if (waveform.length > 240) waveform.shift();
    render(); // STEP 7: update visuals from committed state
    if (!fromTimer) saveSoon();
  }
  function startTimer() {
    stopTimer();
    timer = setInterval(function () { stepOnce(true); }, Math.round(1000 / S.speed));
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function setRunning(r) {
    S.running = r;
    if (r) { startTimer(); log('Simulation running at ' + S.speed + ' ticks/s.'); }
    else { stopTimer(); log('Simulation paused at tick ' + S.tick + '.'); }
    render();
  }

  /* ---------------- timing diagram ---------------- */
  function drawWaveform() {
    var panel = U.$('#timing-panel'); if (panel.hidden) return;
    var cv = U.$('#waveform'), g = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = '#233028'; g.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach(function (f) { g.beginPath(); g.moveTo(0, H * f); g.lineTo(W, H * f); g.stroke(); });
    U.$('#timing-name').textContent = watchedValue().name;
    if (waveform.length < 2) {
      g.fillStyle = '#68756C'; g.font = '12px sans-serif';
      g.fillText('Run or step the simulation — the watched signal will be drawn here.', 12, H / 2);
      return;
    }
    var n = waveform.length, dx = W / 239;
    g.strokeStyle = '#6EE7A0'; g.lineWidth = 2; g.beginPath();
    waveform.forEach(function (p, i) {
      var y = p.v === 1 ? H * 0.25 : p.v === 0 ? H * 0.75 : H * 0.5;
      var x = i * dx;
      if (i === 0) g.moveTo(x, y); else { g.lineTo(x, y); }
    });
    g.stroke();
    g.fillStyle = '#68756C'; g.font = '10px sans-serif';
    g.fillText('1', 6, H * 0.25 + 3); g.fillText('X', 6, H * 0.5 + 3); g.fillText('0', 6, H * 0.75 + 3);
  }

  /* ---------------- presets / import apply (shared) ---------------- */
  function applyCircuitData(data, label, seed) {
    var remapped = window.GCSerialization.remapIds(data);
    var check = window.GCSerialization.validateImport({ app: 'GateCraft-Lite', version: 1, components: remapped.components, wires: remapped.wires });
    if (!check.ok) { log('Validation failed: ' + check.errors.join(' '), true); toast('Invalid circuit: ' + check.errors[0], true); return false; }
    S.components = remapped.components; S.wires = remapped.wires;
    S.selection = { kind: null, id: null };
    Circ.pruneDangling(S); Sim.resetSimulation(S);
    if (seed) { // seed committed outputs (temp-id keyed), then derive wire values from state
      Object.keys(seed).forEach(function (k) {
        var realId = remapped.idMap[k];
        if (realId && S.currentState[realId]) Object.assign(S.currentState[realId], seed[k]);
      });
      refreshWires();
    }
    waveform = [];
    fitView();
    if (remapped.settings && remapped.settings.speed) { S.speed = U.clamp(remapped.settings.speed, 1, 20); syncSettingInputs(); }
    commit(label);
    return true;
  }
  function fitView() {
    if (!S.components.length) { S.view = { scale: 1, panX: 0, panY: 0 }; return; }
    var r = svg.getBoundingClientRect();
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    S.components.forEach(function (c) {
      var def = window.GCComponents.getDef(c.type);
      minX = Math.min(minX, c.x); minY = Math.min(minY, c.y);
      maxX = Math.max(maxX, c.x + def.w); maxY = Math.max(maxY, c.y + def.h);
    });
    var bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    var scale = Math.min((r.width - 80) / bw, (r.height - 80) / bh, 1.25);
    scale = U.clamp(scale, 0.25, 1.25);
    S.view.scale = scale;
    S.view.panX = (r.width - bw * scale) / 2 - minX * scale;
    S.view.panY = (r.height - bh * scale) / 2 - minY * scale + 24;
  }

  /* ---------------- context menu ---------------- */
  var ctxTarget = null;
  function showContextMenu(x, y, target) {
    ctxTarget = target;
    var m = U.$('#context-menu');
    if (!target) { m.hidden = true; return; }
    S.selection = { kind: target.kind, id: target.id };
    var c = target.kind === 'component' ? Circ.findComponent(S, target.id) : null;
    m.innerHTML =
      (c ? '<button data-act="rename">Rename</button><button data-act="rotate">Rotate 90°</button><button data-act="dup">Duplicate</button>' : '') +
      '<button data-act="delete">Delete</button>';
    m.style.left = Math.min(x, window.innerWidth - 190) + 'px';
    m.style.top = Math.min(y, window.innerHeight - 180) + 'px';
    m.hidden = false; render();
    m.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act'); m.hidden = true;
        if (!ctxTarget) return;
        var comp = Circ.findComponent(S, ctxTarget.id);
        if (act === 'delete') deleteSelected();
        else if (act === 'rotate' && comp) rotateComponent(comp);
        else if (act === 'dup' && comp) duplicateComponent(comp);
        else if (act === 'rename') { var n = U.$('#rename-input'); if (n) { n.focus(); n.select(); } }
      });
    });
  }
  document.addEventListener('pointerdown', function (ev) {
    var m = U.$('#context-menu');
    if (!m.hidden && !ev.target.closest('#context-menu')) m.hidden = true;
  });

  /* ---------------- settings ---------------- */
  function syncSettingInputs() {
    U.$('#speed').value = S.speed; U.$('#speed-val').textContent = S.speed;
    U.$('#set-speed').value = S.speed; U.$('#set-speed-val').textContent = S.speed;
    U.$('#set-grid').checked = S.settings.showGrid; U.$('#set-snap').checked = S.settings.snap;
  }

  /* ---------------- build palette + presets ---------------- */
  function buildPalette() {
    var html = '';
    window.GCComponents.CATEGORIES.forEach(function (cat) {
      html += '<div class="cat-title">' + U.escapeHtml(cat) + '</div>';
      Object.keys(window.GCComponents.DEFS).forEach(function (t) {
        var d = window.GCComponents.DEFS[t];
        if (d.category !== cat) return;
        html += '<div class="palette-item" data-type="' + t + '" title="' + U.escapeHtml(d.description) + '"><span><span class="pname">' + U.escapeHtml(d.name) + '</span><br><span class="pdesc">' + U.escapeHtml(d.description) + '</span></span><span class="pdots">' +
          d.inputs.map(function () { return '<span class="dot-in">●</span>'; }).join('') + '→' +
          d.outputs.map(function () { return '<span class="dot-out">●</span>'; }).join('') + '</span></div>';
      });
    });
    U.$('#palette').innerHTML = html;
    U.$('#preset-list').innerHTML = window.GCPresets.map(function (p) {
      return '<button data-preset="' + p.id + '">' + U.escapeHtml(p.name) + '<span class="pdesc">' + U.escapeHtml(p.desc) + '</span></button>';
    }).join('');
    U.$('#preset-list').querySelectorAll('[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = window.GCPresets.find(function (x) { return x.id === b.getAttribute('data-preset'); });
        if (!p) return;
        var built = p.build();
        if (applyCircuitData(built, 'Loaded preset: ' + p.name, built.seed)) { toast('Preset loaded: ' + p.name); if (p.id === 'counter-2bit' || p.id === 'oscillator') setRunning(true); }
      });
    });
    U.$('#site-search').addEventListener('input', function (ev) {
      var query = ev.target.value.trim().toLowerCase();
      U.$$('#palette .palette-item').forEach(function (item) {
        item.hidden = query !== '' && item.textContent.toLowerCase().indexOf(query) === -1;
      });
      U.$$('#palette .cat-title').forEach(function (title) {
        var next = title.nextElementSibling, hasMatch = false;
        while (next && !next.classList.contains('cat-title')) {
          if (next.classList.contains('palette-item') && !next.hidden) hasMatch = true;
          next = next.nextElementSibling;
        }
        title.hidden = query !== '' && !hasMatch;
      });
      U.$$('#preset-list [data-preset]').forEach(function (item) {
        item.hidden = query !== '' && item.textContent.toLowerCase().indexOf(query) === -1;
      });
    });
  }

  /* ---------------- top bar / controls wiring ---------------- */
  function bindUI() {
    U.$('#btn-new').addEventListener('click', function () {
      showConfirm('Start a new empty circuit? Unsaved changes will be lost (export JSON first to keep them).').then(function (accepted) {
        if (!accepted) return;
        S.components = []; S.wires = []; S.selection = { kind: null, id: null };
        Sim.resetSimulation(S); waveform = []; fitView();
        U.$('#project-name').value = 'Untitled Circuit';
        commit('New empty circuit created');
      });
    });
    U.$('#btn-save').addEventListener('click', function () {
      if (window.GCStorage.saveNow(S)) { toast('Saved to browser LocalStorage.'); log('Circuit saved to LocalStorage.'); }
      else toast('Save failed: storage unavailable.', true);
    });
    U.$('#btn-load').addEventListener('click', function () {
      var data = window.GCStorage.loadSaved();
      if (!data) { toast('No saved circuit found in this browser.', true); return; }
      if (applyCircuitData(data, 'Loaded saved circuit')) toast('Saved circuit loaded.');
    });
    U.$('#btn-export').addEventListener('click', function () {
      var payload = window.GCSerialization.serializeCircuit(S);
      payload.projectName = U.$('#project-name').value;
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (U.$('#project-name').value.trim() || 'gatecraft-circuit').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      log('Exported JSON (' + S.components.length + ' components, ' + S.wires.length + ' wires).');
      toast('Circuit exported as JSON.');
    });
    U.$('#btn-copy-json').addEventListener('click', function () {
      var payload = window.GCSerialization.serializeCircuit(S);
      payload.projectName = U.$('#project-name').value;
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        log('Copy failed: clipboard access is unavailable in this browser context.', true);
        toast('Clipboard access unavailable. Use Export JSON instead.', true);
        return;
      }
      navigator.clipboard.writeText(JSON.stringify(payload, null, 2)).then(function () {
        toast('Circuit JSON copied to clipboard.');
        log('Copied circuit JSON to clipboard.');
      }).catch(function () {
        log('Copy failed: clipboard permission was denied.', true);
        toast('Could not access the clipboard. Check browser permissions.', true);
      });
    });
    U.$('#import-file').addEventListener('change', function (ev) {
      var f = ev.target.files[0]; ev.target.value = '';
      if (!f) return;
      f.text().then(function (text) {
        var data;
        try { data = JSON.parse(text); }
        catch (e) { log('Import failed: invalid JSON syntax.', true); toast('Import failed: not valid JSON.', true); return; }
        var check = window.GCSerialization.validateImport(data);
        if (!check.ok) {
          check.errors.slice(0, 6).forEach(function (e) { log('Import error: ' + e, true); });
          toast('Import rejected: ' + check.errors[0], true); return;
        }
        if (applyCircuitData(data, 'Imported circuit from ' + f.name)) {
          if (data.projectName) U.$('#project-name').value = data.projectName;
          toast('Circuit imported successfully.');
        }
      });
    });
    U.$('#btn-undo').addEventListener('click', doUndo);
    U.$('#btn-redo').addEventListener('click', doRedo);
    U.$('#btn-settings').addEventListener('click', function () { U.$('#settings-modal').hidden = false; });
    U.$('#btn-settings-close').addEventListener('click', function () { U.$('#settings-modal').hidden = true; });
    U.$('#btn-help').addEventListener('click', function () { U.$('#help-modal').hidden = false; U.$('#btn-help-close').focus(); });
    U.$('#btn-help-close').addEventListener('click', function () { U.$('#help-modal').hidden = true; U.$('#btn-help').focus(); });
    U.$('#help-modal').addEventListener('click', function (ev) {
      if (ev.target === ev.currentTarget) { ev.currentTarget.hidden = true; U.$('#btn-help').focus(); }
    });
    U.$('#btn-confirm-cancel').addEventListener('click', function () { finishConfirm(false); });
    U.$('#btn-confirm-accept').addEventListener('click', function () { finishConfirm(true); });
    U.$('#confirm-modal').addEventListener('click', function (ev) { if (ev.target === ev.currentTarget) finishConfirm(false); });
    U.$('#btn-mobile-menu').addEventListener('click', function (ev) {
      var open = !U.$('#layout').classList.contains('mobile-sidebar-open');
      U.$('#layout').classList.toggle('mobile-sidebar-open', open);
      ev.currentTarget.setAttribute('aria-expanded', String(open));
      ev.currentTarget.textContent = open ? '✕ Close Library' : '☰ Library';
      if (open && window.matchMedia('(max-width: 820px)').matches) U.$('#sidebar').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    U.$('#btn-cookie-dismiss').addEventListener('click', function () {
      U.$('#cookie-banner').hidden = true;
      try { window.localStorage.setItem('gatecraft-cookie-notice-dismissed', '1'); }
      catch (e) { log('Cookie notice preference could not be saved in this browser.', true); }
    });
    U.$('#btn-back-top').addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    U.$('#set-grid').addEventListener('change', function (ev) { S.settings.showGrid = ev.target.checked; commit(null, true); });
    U.$('#set-snap').addEventListener('change', function (ev) { S.settings.snap = ev.target.checked; commit(null, true); });
    U.$('#btn-clear-storage').addEventListener('click', function () {
      showConfirm('Clear the saved circuit from this browser? The circuit currently open on the board will not be changed.').then(function (accepted) {
        if (!accepted) return;
        window.GCStorage.clearSaved();
        toast('Saved circuit cleared from this browser.');
      });
    });
    U.$('#btn-grid').addEventListener('click', function () { S.settings.showGrid = !S.settings.showGrid; syncSettingInputs(); commit(null, true); });

    function speedChanged(v) {
      S.speed = U.clamp(parseInt(v, 10) || 5, 1, 20);
      U.$('#speed').value = S.speed; U.$('#speed-val').textContent = S.speed;
      U.$('#set-speed').value = S.speed; U.$('#set-speed-val').textContent = S.speed;
      if (S.running) startTimer();
      saveSoon();
    }
    U.$('#speed').addEventListener('input', function (ev) { speedChanged(ev.target.value); });
    U.$('#set-speed').addEventListener('input', function (ev) { speedChanged(ev.target.value); });

    U.$('#btn-play').addEventListener('click', function () { setRunning(true); });
    U.$('#btn-pause').addEventListener('click', function () { setRunning(false); });
    U.$('#btn-step').addEventListener('click', function () { if (S.running) setRunning(false); stepOnce(false); log('Single step → tick ' + S.tick + '.'); });
    U.$('#btn-reset').addEventListener('click', function () {
      if (S.running) setRunning(false);
      Sim.resetSimulation(S); waveform = [];
      log('Simulation reset (tick 0, signals re-seeded from sources).');
      render(); saveSoon();
    });
    U.$('#btn-wave').addEventListener('click', function () {
      var p = U.$('#timing-panel'); p.hidden = !p.hidden; drawWaveform();
    });
    U.$('#btn-wv-close').addEventListener('click', function () { U.$('#timing-panel').hidden = true; });

    U.$('#zoom-in').addEventListener('click', function () { zoomBy(1.2); });
    U.$('#zoom-out').addEventListener('click', function () { zoomBy(1 / 1.2); });
    U.$('#zoom-fit').addEventListener('click', function () { fitView(); render(); });
    function zoomBy(f) {
      var r = svg.getBoundingClientRect(), old = S.view.scale;
      var nv = U.clamp(old * f, 0.25, 3);
      S.view.panX = r.width / 2 - (r.width / 2 - S.view.panX) * (nv / old);
      S.view.panY = r.height / 2 - (r.height / 2 - S.view.panY) * (nv / old);
      S.view.scale = nv; render();
    }
    window.addEventListener('resize', function () { render(); updateScrollUi(); });
    window.addEventListener('scroll', updateScrollUi, { passive: true });
  }
  function doUndo() {
    var prev = history.undo(snapshot());
    if (prev) { restore(prev); log('Undone.'); }
  }
  function doRedo() {
    var next = history.redo(snapshot());
    if (next) { restore(next); log('Redone.'); }
  }

  /* ---------------- keyboard ---------------- */
  document.addEventListener('keydown', function (ev) {
    var tag = (ev.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (ev.key === 'Escape') {
      if (!U.$('#confirm-modal').hidden) { finishConfirm(false); return; }
      if (!U.$('#help-modal').hidden) { U.$('#help-modal').hidden = true; U.$('#btn-help').focus(); return; }
      if (!U.$('#settings-modal').hidden) { U.$('#settings-modal').hidden = true; return; }
      if (interactions && interactions.cancelWiring()) { log('Wiring cancelled.'); return; }
      S.selection = { kind: null, id: null }; render(); return;
    }
    if (typing) return;
    var mod = ev.ctrlKey || ev.metaKey;
    if (mod && ev.key.toLowerCase() === 'z') { ev.preventDefault(); doUndo(); }
    else if (mod && ev.key.toLowerCase() === 'y') { ev.preventDefault(); doRedo(); }
    else if (mod && ev.key.toLowerCase() === 's') { ev.preventDefault(); U.$('#btn-save').click(); }
    else if (mod && ev.key.toLowerCase() === 'd') {
      ev.preventDefault();
      var c = S.selection.kind === 'component' ? Circ.findComponent(S, S.selection.id) : null;
      if (c) duplicateComponent(c);
    } else if (mod && ev.key.toLowerCase() === 'c') {
      var c2 = S.selection.kind === 'component' ? Circ.findComponent(S, S.selection.id) : null;
      if (c2) { clipboard = U.deepClone(c2); log('Copied ' + c2.name + '.'); }
    } else if (mod && ev.key.toLowerCase() === 'v') {
      ev.preventDefault();
      if (!clipboard) return;
      var copy = Circ.createComponent(clipboard.type, U.snap(clipboard.x + 48), U.snap(clipboard.y + 48), { props: U.deepClone(clipboard.props), rotation: clipboard.rotation });
      S.components.push(copy); initComponentState(copy); refreshWires();
      S.selection = { kind: 'component', id: copy.id };
      commit('Pasted ' + copy.name);
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      if (S.selection.kind) { ev.preventDefault(); deleteSelected(); }
    } else if (ev.key === ' ') {
      ev.preventDefault(); setRunning(!S.running);
    }
  });

  /* ---------------- init ---------------- */
  var interactions = null;
  function init() {
    buildPalette(); bindUI(); syncSettingInputs();
    updateLastModified();
    updateScrollUi();
    try {
      U.$('#cookie-banner').hidden = window.localStorage.getItem('gatecraft-cookie-notice-dismissed') === '1';
    } catch (e) {
      U.$('#cookie-banner').hidden = false;
    }
    interactions = window.GCInteractions.attach({
      S: S, svg: svg,
      render: function (preview) { render(preview); },
      renderRefresh: renderRefresh,
      commit: commit, log: log, toast: toast,
      refreshWires: refreshWires,
      initComponentState: initComponentState,
      showContextMenu: showContextMenu
    });
    var saved = window.GCStorage.loadSaved();
    if (saved && saved.components && saved.components.length) {
      var remapped = window.GCSerialization.remapIds(saved);
      S.components = remapped.components; S.wires = remapped.wires;
      if (saved.projectName) U.$('#project-name').value = saved.projectName;
      Sim.resetSimulation(S);
      log('Restored your last circuit from browser storage.');
    } else {
      var ha = window.GCPresets[0].build();
      var r = window.GCSerialization.remapIds(ha);
      S.components = r.components; S.wires = r.wires;
      Sim.resetSimulation(S);
      log('Loaded the Half Adder preset. Press Play, or flip Input A / B and Single Step.');
    }
    history.push(snapshot());
    requestAnimationFrame(function () {
      fitView(); render(); updateScrollUi();
      requestAnimationFrame(function () { U.$('#loading-overlay').classList.add('done'); });
    });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
