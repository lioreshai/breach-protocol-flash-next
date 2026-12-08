# #421 — the overlook seat, before and after

One seat, one deal, two renders. Both frames are the raycaster's world pass (before bloom / grade /
grain) at the seat `node tools/view.js surface` looks up from — the deck's near edge ahead of the lens,
the underside filling the top of the frame. The `-ship` file is the shipped build; the `-off` file is
that same deal at the same seat with `SLABUND = 0`, which is the build whose underside fetches the
level's own ceiling sheet, i.e. the picture this issue was filed against.

| pair | sector | the seat the pair is taken from | pixels that differ |
|---|---|---|---|
| `ov-L2-ship.png`, `ov-L2-off.png` | ABATOIR CORE | its own look-up seat: cell (27,5), deck side +y, edge 3.50 m, underside z 1.00, pitch 0.25 BH | 40,692 of 203,138 |
| `ov-L3-ship.png`, `ov-L3-off.png` | THE STACK | **a searched pose**: cell (4,7), deck side +y, edge 3.50 m, underside z 1.25, pitch 0.25 BH | 99,925 of 203,138 |

THE STACK is the sector that needed the search. Its look-up seat — the nearest slab column in the deal,
cell (3,5), where the deck ends at the very next boundary 0.50 m out — paints no underside at all, so
its pair came back byte-identical: a camera pointed at nothing, posted as a before-and-after. For that
sector the capture re-poses once, over every column a body can stand in with somebody's floor over its
head, scored by how much of the frame's height the underside occupies along the bearing it is marched on.

Nothing graded uses that pose. Every `UNDERSIDE` / `ABOVEBLACK` / `IDENTITY` / `LIP` row still votes on
the nearest slab column, so a run without `SHOT` is row-for-row the census it always was — verified by
diffing the two logs at this head: 273 rows, the same single gating failure (`L3 SEAT-PLACE`, a deal
placement record, not this capture) and the same 13 known-issue rows. The capture only ever moves the
lens where the sector's own seat would have drawn an empty frame, and the line says which pose the pair
came from, so a picture and a verdict cannot quietly disagree about where the camera was.

Take the pair with `SHOT=/tmp/ov node tools/view.js surface`; the line names the seat, the deck side,
the edge distance, the underside altitude and the pitch beside the differing-pixel count, and says so
plainly when that count is zero. The other two sectors re-take the same way — ARCHIVE SUBLEVEL 6,611
px and RING TRANSPORT 20,474 px of 203,138, both from their own look-up seats.

These are probe frames, not screenshots of the deployed build — the front page's photographs live in
`docs/screens/`.

## The same pair, at the stage the player is served

The four `ov-*.png` frames above are the raycaster's framebuffer — before bloom, grade and grain, on
purpose, because that is the stage every other figure in the census is taken at. The four frames in
`deployed/` are the **composited canvas** of the running page: `cv` after the post chain, pulled off
the build that is deployed, with the camera put where the same search the census uses puts it.

| pair | sector | the seat | pixels that differ | what the load disagrees about with itself |
|---|---|---|---|---|
| `deployed/l0-ship.png`, `deployed/l0-off.png` | ARCHIVE SUBLEVEL | cell (18,14), deck side -x, edge 5.75 m, underside z 2.00, pitch 0.26 BH | 156,513 of 892,800 | 14,482 |
| `deployed/l3-ship.png`, `deployed/l3-off.png` | THE STACK | cell (4,7), deck side +y, edge 3.50 m, underside z 1.25, pitch 0.25 BH | 210,741 of 892,800 | 14,084 |

`-off` is that same page load with `SLABUND = 0`: the build whose underside fetches the level's own
ceiling sheet, i.e. the picture this issue was filed against. The last column is the control — two
frames of one load, nothing changed between them — because one running page disagrees with itself by
about fourteen thousand pixels (the rig, the dither, the lamp flicker). A pair that beats only that
number is not a pair, and the command says so instead of posting two frames.

Re-take both with `node tools/livecap.js soffit` (`--levels 0,3` for these two). It prints the seat, the
edge distance, the underside altitude and the pitch beside both counts, and exits non-zero when a
sector frames no edge or the pair is weather.
