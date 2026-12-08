# #421 — the overlook seat, before and after

One seat, one deal, two renders. Both frames are the raycaster's world pass (before bloom / grade /
grain) at ABATOIR CORE's look-up seat — cell (27,5), the slab's near edge 3.50 m ahead, underside at
z 1.00, pitched 0.25 of a buffer height — which is the seat `node tools/view.js surface` picks and
scores its `LIP` row on for that sector.

| file | what it is |
|---|---|
| `ov-L2-ship.png` | the shipped build: the deck overhead carries its own underside material, joists and a lit near edge |
| `ov-L2-off.png` | the same deal at the same seat with `SLABUND = 0`: the underside fetches the level's own ceiling sheet |

40,692 of 203,138 pixels differ between them. Take the pair with
`SHOT=/tmp/ov node tools/view.js surface`; the census prints the seat, the edge distance, the underside
altitude and the pitch beside the count, and says so when a seat paints no underside at all. These are
probe frames, not screenshots of the deployed build — the front page's photographs live in
`docs/screens/`.
