# Verticality — the design that was chosen

Milestones are issues (M2 #13, M3 #14, M4 #15, M5+M6 #16), struck only by the verdict that proves them — `alt`'s
band / link / reachability / climb rows, in `ci.yml`'s blocking list.

## Representation

A quantized per-cell height grid — stacked slabs, not a sector/portal graph — with **one playable band per column**.
`MAP.fz` floor in quanta (`ZQ = 0.25`, −4 = pit), `MAP.cz` own ceiling above own floor, `MAP.vb` per-boundary flags
packed per side, `MAP.feat` the minimap feature, `MAP.steps` and `MAP.ceilPlane` derived by `linkBoundaries()`.
Portal semantics fall out of it: the opening between two open cells is `[max(fz), min(cz)]`, so stairs, ledges,
atria and pits need no graph. Chosen because `MAP.cell`, `MAP.light`, `DECAL_*`, `bfsDist`, `explored` and every
probe index `y*MW+x`, which is what keeps `smoke.js` meaningful while the work is in flight. It cannot do two
walkable bands in one column, or a floor overhanging the cell above it.

## Kinds

Every boundary stores **one kind** in `MAP.ek` — one byte per *directed* boundary, written only by
`linkBoundaries()` — and WALK / SEE / DRAWN are columns of that kind, not three code paths. `view.js vert` prints
the population per level and fails on a boundary with no kind, two kinds, or a pair the table does not know.

| kind | walk | see | drawn | where |
|---|---|---|---|---|
| `ROOM` | yes | yes | nothing; the deck continues | floor within a room |
| `STEP` | both ways | yes | a riser face with a lit lip | stairs, ladders, ramps, ≤1-quantum steps |
| `DROP` | **yes, you take it** | yes | the lip and the drop below | a rim over a band with a way back out |
| `RAIL` | **no** | yes | guard geometry | a tall step that still has a route back (`tallStep`) |
| `CLIFF` | **no** | yes | the lip, **no guard** | a rise over one quantum with no climb over it |
| `COVERED` | no, walk above | **no** | a floor above and its underside | no generator authors one yet |
| `WALL` | no | no | the solid face the DDA paints | any boundary onto a solid column, or off the map |

- WALK is directional, so a crossing is a *pair*; the one legal asymmetric pair — `DROP` high, `CLIFF` low — **is**
  the one-way descent the generator authors on purpose.
- A drop is legal only where the band below has a way back: `edgeBasins()` is `bfsReach`'s crossing rule read as
  connected components, and `vert` demands zero walkable drops landing in another basin (#633).
- Blocking ⇒ walkable ⇒ drawn is one byte. That was false for 59 commits: an air-to-air step satisfied "blocking"
  without entering the geometry branch, so it stopped the DDA and `tryMove` while painting nothing, and no probe had
  put the player beside a step. `cull` has those rows now, both directions.
- Spans differ by case — a wall face `[max floor, ceilAt(air)]`, an air-to-air boundary the slab side
  `[min floor, max floor]`, a cell's ceiling the underside of the floor above. Reusing the wall span for a riser
  keeps every flat md5 identical while building the riser above the lip, which lets `cull` hide a body in a pit
  completely. Decals and lights clamp absolute z into whichever span is drawn; a strip thinner than the disc is
  centred. A `poke()` relinks and recomputes `MAP.steps`, so force a flag **after** the poke.
- **M3's finding: being in the height grid is not being perceivable.** Coverage (share of columns with tall air —
  `view.js volume`), reach (the mouth ring puts the volume one cell past the wall), and light (a ceiling row takes
  the same per-column value as the floor under it, so a tall room reads short — #413). Only the first is geometry.

## Still open

- A new altitude test usually breaks a row that is right: raising a body a unit can close the opening
  `[max floor, min ceiling]` and seal it off. Ask whether the row's geometry has an opening before touching its
  expectation, and prove a rewrite against unmodified code.
- Nothing compares z where things *move*, beyond what M4 added, so "an explosion downstairs kills upstairs" can ship
  green.
- Spawn altitude has three seats: `resetRun` derives `P.z` from `floorAt`, but `nextLevel`, `retry` and `again` run no
  `resetRun`, so `startLevel` seats all three on every path and `vert`'s spawn-altitude rows are the gate.
- Generation must not add a second lift — `auto-step` exists, gated by `vert`'s over/stop rows — and smoke's VERT lane
  needs a flat 8-cell lane at floor 0, so a staircase landing there breaks the lane, not the generator. The occupancy
  gate is no longer the risk it was: `linkedClimb` counts `VB_RAMP`/`VB_LADDER` crossings and ladder columns, which is
  what stopped the generator shipping its flat fallback box on a layout with a ramp.
