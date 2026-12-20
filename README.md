# GateCraft (Lite) — Digital Logic Simulator

**Design. Connect. Simulate. Understand.**

A fully functional, browser-based digital logic simulator built from scratch with
HTML5, CSS3, vanilla JavaScript (ES6+), SVG and the browser File/LocalStorage APIs.
No frameworks, no libraries, no backend — open `index.html` and it runs.

## 1. Project introduction

GateCraft (Lite) is a desktop-first electronics-lab workspace: drag logic gates and
I/O components onto a fixed 16px SVG grid, wire pin-to-pin with orthogonal routing,
then run a discrete, double-buffered tick simulation. Signals propagate one gate
depth per tick, floating inputs read `X` (unknown), and feedback circuits such as
the cross-coupled NOR SR latch settle safely over multiple ticks — with no recursion
anywhere in the evaluation path.

## 2. Project objectives

- Teach combinational and sequential logic interactively (gates, adders, latches,
  flip-flops, counters, clocks).
- Demonstrate correct simulation architecture: snapshot → evaluate → commit.
- Provide a portable, editable circuit format (JSON) plus browser auto-save.
- Keep the whole app dependency-free so it runs from any static host or `file://`.

## 3. Technology stack

HTML5 · CSS3 (custom properties, grid/flex) · Vanilla JS modules (IIFEs exposing
`GC*` namespaces) · Inline SVG · `localStorage` · File API (`Blob` download,
`File.text()`) · Canvas (timing diagram). Prohibited by design: React/Angular/Vue,
TypeScript, Fabric/Konva/React Flow/D3, any simulation library, any backend.

## 4. Features

- **Workspace:** 16px fixed grid, snapping, drag/move/select/delete, pan (drag empty
  space), zoom (wheel/buttons), Fit, orthogonal wires with live preview, wire
  selection + Delete, right-click context menu.
- **Components (16 types):** AND, OR, NOT, XOR, NAND, NOR · Toggle Input, Clock,
  Constant HIGH/LOW · LED, Logic Probe · SR Latch, D Latch, D Flip-Flop, JK Flip-Flop.
  All are drag-or-click placeable from the categorized library. Click a toggle on the
  board to flip it.
- **Wiring rules enforced:** output→input only, pins must exist, no duplicate wires,
  single driver per input, dangling wires pruned. Invalid attempts show a red preview
  / error toast and are rejected (`GCCircuit.validateConnection`).
- **Simulation:** Play / Pause / Single Step / Reset, 1–20 ticks/sec, tick counter,
  status readout, event log, floating-input (`X`) warnings, timing-diagram waveform.
- **Inspector:** name (editable), ID, type, position, rotation, live pin values,
  connected-wire count, per-type properties (toggle value, clock half-period),
  gate truth tables, rotate/duplicate/copy/delete.
- **Editing:** undo/redo (80 snapshots), duplicate, copy/paste, rotate, rename,
  context menu, keyboard shortcuts (`Del`, `Ctrl+Z/Y/S/D/C/V`, `Space`, `Esc`).
- **Persistence:** debounced LocalStorage auto-save (restored on refresh), manual
  Save/Load, JSON export/import with strict validation, collision-proof ID remapping.
- **Presets (11, all editable components + wires):** Half Adder, Full Adder,
  SR Latch (cross-coupled NOR), Half Subtractor, Full Subtractor, XOR/NAND/NOR
  Demonstrations, D Latch, 2-Bit Counter, Clocked Oscillator.
- **Navigation and accessibility:** responsive Library menu, component/preset search,
  skip-to-workspace link, keyboard-visible focus, reduced-motion support, scroll
  progress, and a back-to-top control on scrollable layouts.
- **Convenience and help:** copy the complete circuit JSON to the clipboard, print
  stylesheet, expandable FAQ, confirmation dialogs, source-file last-updated date,
  and floating email/phone contact links.
- **Browser notice:** a dismissible notice explains that circuits are stored locally;
  no tracking cookies are used. The initial loading indicator and interactive
  hover/focus states respect reduced-motion and keyboard navigation.

## 5. Installation instructions

No build step. Either:

1. Double-click `index.html`, or
2. Serve the folder: `npx serve GateCraft-Lite` / `python -m http.server` inside the
   folder, then open the printed URL.

`file://` works for the app itself; note some browsers restrict `localStorage` on
`file://` per-origin — serving over `http://localhost` is recommended for auto-save.

## 6. Folder structure

```
GateCraft-Lite/
├── index.html
├── css/  style.css · workspace.css · components.css · responsive.css · print.css
├── js/   utils.js · components.js · circuit.js · wiring.js · simulator.js
│         renderer.js · interactions.js · serialization.js · storage.js
│         history.js · presets.js · app.js
├── assets/icons/        (favicon is inline SVG; folder reserved for icon exports)
├── docs/screenshots/    (real captured screenshot + capture instructions below)
└── README.md
```

Responsibilities: `components.js` = pure type/pin definitions; `circuit.js` = model,
validation, deletion cleanup; `simulator.js` = double-buffered tick engine (pure,
Node-testable); `renderer.js` = SVG view only; `interactions.js` = pointer/wiring/pan/
zoom/palette; `serialization.js` = JSON schema + validation + ID remapping;
`storage.js` = LocalStorage; `history.js` = undo/redo; `presets.js` = preset builders;
`app.js` = bootstrap, timer loop, inspector, dialogs, keyboard.

## 7. Simulation architecture

State lives in one object (`GCCircuit.createState()`): `components`, `wires`,
`currentState`, `nextState`, `currentWireValues`, `nextWireValues`, `tick`,
`running`, `speed`, `selection`, `view`, `settings`. The only mutator of signal
state is `stepSimulation(S)` in `js/simulator.js`:

1. `snapshot = S.currentWireValues` (previous tick, committed).
2. Every component is evaluated with `evaluateComponent(S, snapshot, prevState, …)`
   reading **only** the snapshot (`inputValue()` looks up the feeding wire in the
   snapshot; unconnected ⇒ `'X'`).
3. Results go to `nextState`.
4. `nextWireValues` is derived from `nextState`.
5. Both buffers are committed atomically (`currentState = nextState`, etc.).
6. `tick++`. 7. `app.js` re-renders from committed state (`stepOnce`).

Three-valued logic throughout: `0`, `1`, `X`. Gates implement absorbing cases
(e.g. `AND(0,X)=0`, `OR(1,X)=1`) and otherwise propagate `X` — unknown is never
silently treated as LOW. Sequential components read their previous committed output
from `prevState` (hold behaviour) and edge-triggered parts track `_prevClk`.

## 8. Double-buffered tick explanation

Because every gate reads the *same* previous-tick snapshot, evaluation order cannot
affect results, and feedback loops are ordinary data flow across ticks instead of
recursive calls. A signal advances exactly one gate depth per tick, which makes
propagation delay visible: flip a toggle, press Single Step, and watch the HIGH walk
downstream hop by hop. There is no `getOutput() → getOutput()` recursion, so a
cross-coupled latch cannot overflow the stack.

## 9. JSON schema

```json
{
  "app": "GateCraft-Lite", "version": 1, "exportedAt": "ISO-8601",
  "projectName": "…",
  "settings": { "speed": 5, "showGrid": true, "snap": true },
  "simulationTick": 0,
  "components": [ { "id": "c-…", "type": "AND", "name": "…", "x": 240, "y": 64, "rotation": 0, "props": {} } ],
  "wires": [ { "id": "w-…", "from": { "comp": "c-…", "pin": "Y" }, "to": { "comp": "c-…", "pin": "A" } } ],
  "signals": { "currentWireValues": {}, "currentState": {} }
}
```

Import validation (`GCSerialization.validateImport`) checks: JSON parses (data only —
never `eval`), `app`/`version`, every component type exists, IDs unique, positions
numeric, every wire endpoint references an existing component and a real output/input
pin, and no input has two drivers. On success all IDs are remapped to fresh uids
before the circuit replaces the workspace.

## 10. Circuit examples

- **Half Adder** (default on first run): `SUM = A⊕B`, `CARRY = A·B`. Flip A/B, Single
  Step a few ticks (one tick per gate depth) or press Play.
- **SR Latch preset:** two cross-coupled NOR gates seeded at Q=0, Q̄=1. Pulse SET →
  Q=1; release → holds; pulse RESET → Q=0. Both inputs 1 is the invalid state.
- **2-Bit Counter:** clock → JK flip-flop in toggle mode → second JK clocked by Q0;
  counts 00→01→10→11… so edge triggering and state sequencing are visible.
- **Built-in sequential parts:** SR/D latches and D/JK flip-flops are also single
  placeable components with the same tick semantics.

## 11. Testing results

Verified with Node by loading `utils/components/simulator/circuit/presets/
serialization/history` directly (they are DOM-free), plus a headless-Edge render of
the real page. All checks passed:

- AND/OR/NOT/XOR truth tables (incl. `X` propagation: floating input ⇒ `X`).
- Half Adder: all 4 input combinations produce correct SUM/CARRY LED wire values.
- Cross-coupled NOR SR latch: power-up Q=0/Q̄=1, SET, HOLD, RESET, HOLD, then 1,000
  feedback ticks with no stack overflow and stable state.
- Built-in SR latch invalid condition (S=R=1 ⇒ Q=Q̄=0).
- 2-Bit Counter visits exactly the four states `00 01 10 11`.
- Wiring validation: output→output, input→input, duplicate wire, and second driver
  on one input all rejected; valid output→input accepted.
- Deleting a gate with 3 wires removes all 3 wires and the component's state.
- JSON export→validate→remap round-trip; bad version and dangling wire references
  rejected; remapped/new IDs disjoint from existing IDs.
- Undo/redo snapshot behaviour; all 11 presets build, validate, and simulate 60
  ticks without error. Page renders in headless Edge with 6 components / 6 wires /
  16 palette items / 11 presets and no console errors (see screenshot).

## 12. Screenshots

`docs/screenshots/half-adder.png` is a real capture of the running app (Half Adder
preset at tick 0; wires are dashed/`X` until the first simulation tick — press Play
or Single Step). To capture more: open `index.html` in your browser at ≥1600×1000,
load a preset, run/step the circuit, and save PNGs into `docs/screenshots/` (e.g.
`sr-latch.png`, `counter.png`). A short screen recording of Play + toggling inputs
shows propagation delay well.

## 13. Deployment instructions

Copy the `GateCraft-Lite` folder to any static host (GitHub Pages, Netlify, nginx,
S3). No build, no server code, no environment variables. Keep `index.html` at the
root so relative `css/`/`js/` paths resolve.

---

## QUESTION 01 — Two ticks of the SR latch through `stepSimulation`

Using the cross-coupled NOR preset (`js/presets.js`, id `sr-latch`): `norQ` computes
`Q = NOR(R, Q̄)`, `norQB` computes `Q̄ = NOR(S, Q)`. The preset seeds committed state
`norQ.Y=0`, `norQB.Y=1`, and `applyCircuitData` in `app.js` then calls
`refreshWires()`, so `currentWireValues` starts as `{w_R:0, w_S:0, w_Q:0, w_Q̄:1, …}`.

**Tick 1** — in `stepSimulation(S)` (`js/simulator.js`): `snapshot` aliases that map.
`evaluateComponent` for `norQ` reads R from the snapshot (0) and the Q̄ wire (1) →
`logicNor(0,1)=0` → `nextState[norQ]={Y:0}`. `norQB` reads S (0) and the Q wire
**from the same snapshot** (0, *not* norQ's just-computed value) → `Y=1`. Commit:
`currentState` and `currentWireValues` are replaced together; `tick` becomes 1.
Result identical to the snapshot — HOLD, as it should be with S=R=0.

Now set the SET toggle to 1 (`props.value=1`; `refreshWires()` updates the S wire in
the committed map). **Tick 2:** `norQB` reads S=1, Q=0 → `logicNor(1,0)=0`, so
`nextState[norQB].Y=0`. But `norQ` still reads the *old* Q̄ wire value (1) from the
snapshot → stays 0 this tick. Commit: Q̄ wire is now 0. **Tick 3** (next step):
`norQ` reads Q̄=0, R=0 → Q=1, and the latch has SET across two ticks — exactly the
delay real cross-coupled gates exhibit.

**What breaks with a single buffer:** if `norQB` wrote its new Y directly into the
wire map before `norQ` was evaluated in the same pass, `norQ` would see Q̄=0
immediately and Q=1 in the *same* tick — and reversing the loop order would give a
different answer for the same circuit. Worse, a naive recursive `getOutput()` on the
feedback path (`norQ` reads `norQB` reads `norQ`…) never terminates. The second
buffer (`nextState`/`nextWireValues`, committed atomically) makes every gate observe
one consistent previous-tick world: order-independent, recursion-free, and stable
over the 1,000-tick feedback test above.

## QUESTION 02 — Deleting a gate with three wires; ID collisions after import

**Deletion** (`GCCircuit.deleteComponent` in `js/circuit.js`, called from
`deleteSelected()` in `app.js`): (1) the component is spliced out of
`S.components`; (2) `S.wires` is filtered to drop every wire whose `from.comp` **or**
`to.comp` is that ID — all three attached wires go; (3) for each dropped wire, its
entries are deleted from `currentWireValues` and `nextWireValues` so no stale signal
survives; (4) `currentState[id]`/`nextState[id]` are deleted; (5) if it was the
selection, `S.selection` is cleared. Crucially there is **no** `resetSimulation`:
other components' committed state — including latch/flip-flop memory — and the tick
counter are preserved. Then `commit()` in `app.js` pushes an undo snapshot, schedules
LocalStorage auto-save, re-renders the SVG (wires/components rebuilt from state) and
rebuilds the inspector (which also reports the now-floating inputs of neighbours).
Undo (`history.undo`) restores the pre-delete snapshot wholesale.

**ID collisions after import:** `GCSerialization.remapIds` discards imported IDs and
assigns every component/wire a brand-new `GCUtils.uid()` — timestamp + monotonic
counter + cryptographically random bytes, never derived from array length (`uid()` in
`js/utils.js`). Wire endpoints are rewritten through the old→new `idMap`, then
`validateImport` re-checks the remapped circuit. Because future placements,
duplications and pastes also call `uid()`, and the counter only increases within the
session, a newly placed gate can never reuse an imported (or any existing) ID; this
was unit-tested by asserting disjointness between original, remapped, and freshly
created IDs.
