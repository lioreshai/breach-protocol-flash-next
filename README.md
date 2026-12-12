# BREACH PROTOCOL — browser FPS, zero dependencies

**Run it:** double-click `index.html` (or drag it into a browser window). No server, no build, no
internet, no assets — geometry, textures, sprites and sound are all generated at boot.
[Live site](https://lioreshai.github.io/breach-protocol-flash-next/) ·
[issues](https://github.com/lioreshai/breach-protocol-flash-next/issues) ·
[`docs/`](docs/README.md)

| file | what is in it |
|---|---|
| `index.html` | click this |
| `js/00_core.js` | utils, canvas, state, synthesized audio |
| `js/05_paint.js` | software rasteriser + the noise/SDF kit every asset is painted with |
| `js/10_assets.js` | material baker: albedo → normals → cavity AO → light, per texture |
| `js/11_rig.js` | the RIG sheets and pose cache — the bodies that ship are in `js/13_mesh.js` |
| `js/12_sprites.js` | props and decals, painted per frame from primitives |
| `js/13_mesh.js` | the bodies that ship: enemies and the first-person model |
| `js/20_level.js` | room/corridor generator, height grid, RGB lightmap, decals, occupancy |
| `js/30_entities.js` | weapons, player, enemy AI, projectiles, particles |
| `js/40_render.js` | software raycaster, post FX, 2D overlay/HUD |
| `js/50_ui_input.js` | menus, pointer lock, input, main loop |
| `js/90_dev.js` | the `?dev=1` console — inert without the flag |
| `tools/` | `smoke.js` pass/fail, `view.js` instruments, `recap.js` capture gate, `png.js` PNG writer |

## Controls
| | |
|---|---|
| `W A S D` / arrows | move |
| mouse | look (pointer lock; click the window to grab the mouse) |
| left click | fire · hold for auto weapons |
| right click | aim down sights (tighter spread, zoom) |
| `Shift` / `C` | sprint / crouch (crouching lowers your profile under incoming fire) |
| `Space` | jump |
| `R` | reload · `1 2 3` or mouse wheel | weapon select |
| `G` | grenade (area damage, chain-detonates barrels) |
| `Esc` | pause · `M` map · `T` sound · `F3` perf readout |
| `F4` | cycle quality: PERFORMANCE / BALANCED / ULTRA (`QUAL` in `js/40_render.js`) |

## The game
Three procedurally generated sectors — ARCHIVE SUBLEVEL, RING TRANSPORT, ABATOIR CORE — and one
hand-authored level, THE STACK. Clear every hostile in a sector, the exit portal opens, then find it.
Kills can drop health/ammo, barrels detonate when shot, headshots count double-plus, and difficulty
moves enemy damage, health and count.

## How it looks

Captured from the deployed build and refreshed by any merged PR that changes the picture. Which build
drew each frame, at what seed and by what route, is one row per file in
[`docs/screens/provenance.json`](docs/screens/provenance.json) — this page does not restate it, because
a byte claim written here is false by the next merge (#395). What *changed* between two recaptures is
in the PR that moved it, not here.

`node tools/recap.js check` decodes the eight PNGs and fails if any number below disagrees with the
bytes, so a caption cannot drift from its frame. The eight frames decode to **60.28 / 81.72 / 60.27 / 69.08 / 65.38 / 72.80 / 67.28 / 64.03** mean luma
(`0.2126 R + 0.7152 G + 0.0722 B`, the rule `DEV.lum` uses), in the order they appear below. A dark
row below means a row whose own mean luma is under 24 — the threshold the tool measures at, whatever
number a sentence labels. The same command subtracts, frame by frame, the mean of the frame each one
replaces — recorded per shot in `docs/screens/provenance.json` at the pass that superseded it — and
fails a caption whose quoted delta is not that difference, so a delta ages the way a mean does and
cannot be left behind by the pass it describes (#668).

This pass (#1036) is the plainest case of that lesson, and this time the picture moved with the bytes. Two shipped blobs had
moved under the bound build since these frames were last taken — `js/13_mesh.js`, whose seam ceiling is now the slope law read
on the face's own period (#983, shipped in v1.4.45), and `js/20_level.js`, whose generated deck now declares its own tile at
0.75 m instead of inheriting the renderer's 1.15 (#952, merged after that release) — and `recap` called it `FRAME-MOVED` with
the arbiter's seats painting differently, which is the verdict that asks for a camera and not a re-key (#910). So the eight
poses were photographed again off the deployed page, one page load each at `?dev=1&seed=60&boot=0`. Six of the eight come back
with 7% to 17% of their pixels changed, and the six are exactly the poses whose lower third is deck: the finer generated tile
re-phases the near field everywhere it is walked, which is the change #952 set out to make and the first front-page re-take in
this set that a player can actually see. THE STACK moves 551 px and ABATOIR CORE's ceiling pose 12,805 because their decks are
authored and were left alone (#1039). The means say almost none of that — the largest is +0.37 and four land within two
hundredths — which is why each caption below also quotes its own kept share. The pass before this one is the other half of the
lesson: a mean can barely move while the picture still does. Six of the twelve blobs
the bind hashes have moved since the frames this page printed last were taken and five of them paint: the twelve-face drum
and the limb tier in `js/13_mesh.js` (#954, #976, #780), the band-limited roof relief and the joints moved onto the slab
line in `js/10_assets.js` (#19, #987), the guard
that answers feet at a deck edge in `js/20_level.js` and `js/30_entities.js` (#421, #974, #953) and the ceiling's far walk,
a storey's far edge, a wall seen edge-on and a slab's joist direction in `js/40_render.js` (#960, #978, #941, #991, #989,
#988); `js/90_dev.js` moved with a priced probe that ships
switched off and carries no pixel.
The arbiter came back `FRAME-MOVED` instead of `FRAME-EQUIV`, so all eight poses were re-run off the deployed page
rather than re-keyed.
Six of the eight come back within two thousandths of a luma of the frame they replace and the two ABATOIR poses within
two hundredths, so nothing in this set is a repaint. One shipped blob moved between the two builds - `js/40_render.js`,
whose deck underside now takes its rib phase from the slab it belongs to (#421) - and it shows as pixels where a frame
carries a large underside rather than as exposure: ABATOIR CORE's roof band, 30,589 px at +1.14 lumas each, and the
tilted seat's roof, 49,604 px at -0.24 each. The six ARCHIVE and STACK poses agree with their predecessors to within
2,331 px each - the held rifle's columns and the load-to-load disagreement #611 names - which is why their deltas read
+0.00 while their kept-pixel counts are not zero.
#421 authors a storey into that plan and #917 leaves the authored deck standing above the hall's own ceiling plane, so
the frame this page printed showed a shallower room than the one the shipped build draws. The five ARCHIVE poses moved
the least: a thin band under the horizon where a storey's far edge used to arrive as a torn black staircase and now
arrives as a surface (#941), and the columns the held rifle occupies, which is the disagreement between two page loads
#611 already names.
A delta is a statement about the exposure a room lands at, not about how much of the picture moved, which is why every
caption below states its kept-pixel percentage beside its mean.
Every row of `provenance.json` carries its own replaced-frame mean so the direction is readable per frame rather than
only in aggregate.

Seven of the eight rows are bound to build `709c934`, the one main ships, off a camera that ran one build behind it: the
page they were shot off was proved twelve blobs for twelve against `ae0dd1d`, `709c934` differs from that build in
`js/20_level.js` alone, and the arbiter painted its own three seats from both trees and got back byte-identical frames —
the verdict that says a record needs a re-key and no second shutter is owed (#910). That verdict did not cover the
eighth row, and review caught it: the arbiter paints the dealt camera-0 seats, and the frame this page prints for THE
STACK is its arrival pose, where those two builds part by 7.41% of the picture. So `level3-stack` was re-shot off the
`709c934` deploy itself — proved twelve blobs for twelve before the shutter — and the seven the arbiter spoke for were
carried. Against the frames on the page
before this one six of the twelve blobs moved and five of them paint, which is the verdict that did ask for a camera. All eight came back with new bytes —
none of them the sha256 the front page carried — and seven came back on the two layout signatures the replaced
rows already name (ARCHIVE 4083630493, ABATOIR 2343219222), so every delta below is a statement about the paint and none
about the dice — with the one exception its own caption names. The two
changes the pass before this one made are still in the picture: standing on a raised band, the strip of picture at the edge of your own deck used to be painted
as a wall face at the boundary's own distance, and it is now the deck up to the lip and whatever honestly stands behind
it (#517) — and the lit crease where that walkable surface stops now keeps a floor under it, so the edge still reads in a
bright room instead of fading with the room's own light (#918). Both live in `js/40_render.js`, one of the twelve the bind
below hashes, and both were already inside the bytes these frames replace — which is why the lip pose came back the same
picture apart from the gun's own columns, and why no ARCHIVE pose here moves because of a deck edge. What a player sees
differently in this set is three other things: a roof that pays for its own room out of its deck (#495, `js/20_level.js`),
a storey's far edge that stops arriving as a torn black staircase (#941, `js/40_render.js`), and a hostile at 6 m who
keeps the surface he has at 8 m (#922, `js/13_mesh.js`). The seven carried poses came back on the same
two seeded signatures the replaced rows name — ARCHIVE 4083630493, ABATOIR 2343219222 — so their deltas are a statement
about paint, not about the dice; the eighth moved with the plan it is drawn from. The pass supersedes the frames this page carries
(`f42f5ce`, re-taken by #914 — the bytes at `b5b8b74` and `d7a0196` are those same bytes), and the shutter proved the
page it looked at off the wire first: `index.html` and
every script that page loads — twelve blobs — sha256-match `git show 3fb2843:<file>` twelve for twelve, so every frame
below is that build's picture, and the record keeps all twelve of its digests as history. Whether that is still today's picture is no longer a sentence
that ages: `node tools/recap.js check` hashes every blob the page serves — `index.html` and every script that build's own
`index.html` loads, twelve for `709c934`, so no file that paints can be left out of the bind (#555) — against the digests
recorded for the bound build in
[`docs/screens/provenance.json`](docs/screens/provenance.json), and prints `SHIP-BIND` when this tree's bytes are
those bytes. When they differ it does not answer a pixel question with a hash: it paints the seats these rows were shot in
from both trees — that build's scripts out of git, this checkout's own, one harness write apart (`JSDIR`) — and prints
`FRAME-EQUIV` when every seat comes back byte-identical (the record needs a re-key and no shutter is owed) or
`FRAME-MOVED`, with the pixel count and the two means, when a seat paints differently (a re-take is owed). Where the
pixels cannot be asked — a shallow CI checkout has no history to read the other tree from — it prints `FRAME-STALE`
naming the blobs and says the render did not run. A pass aged badly once, binding `bd2441a` while two
render commits landed while a pass was in review, and the tool exists so it cannot age quietly again. On the tree that
carries these frames that row reads `SHIP-BIND` for `1894fce`, the deployed page at build `1894fce` these eight frames
are the picture of. The camera looked at the page while it served `dd083a9`; main then moved one shipped blob —
`js/20_level.js`, THE STACK declaring for itself the deck tile #952 had left it inheriting (#1039) — and that declaration
computes the value the inherited default already did, so the record was re-keyed and not re-shot: the arbiter painted
`L0c0`, `L2c0` and `L3c0` out of both trees and got frames back byte-identical, which is the verdict that asks for a
re-key and no second shutter (#910). `index.html` and the eleven scripts that page serves were read back off the wire and
each sha256 equals this checkout's, twelve for twelve, so these eight are this checkout's own picture and no re-take is
owed. #1015, #1036 and the deck tile that landed after v1.4.45 moved that record.
The ABATOIR CORE pair was photographed again off that deploy and came back the frame the page already carries — 10 px
and 0 px of 1,098,720, the means unchanged to four decimals — so the right border of that frame is the masonry and deck
this build draws, not the sheet of body paint the older bytes left there; the six rows the arbiter spoke for were
carried, which is the verdict that asks for a re-key and no second shutter (#910). The pixels of the pass that first
put these eight here were photographed off
that page: `index.html` and the eleven scripts it loads — twelve blobs — sha256-matched
`git show 3fb2843:<file>` twelve for twelve before the shutter. A shutter was owed here rather than a re-key because the
verdict this pass inherited was `FRAME-MOVED`, not `FRAME-EQUIV`: one of the twelve shipped blobs had moved under the
build those rows bound and it paints — `js/40_render.js`, the deck underside's rib phase above (#421) — and the arbiter's
dealt seats came back painted differently, 102,236 of 812,552 px at its worst seat (67.74 to 67.79 mean at its ARCHIVE
seat). The eight poses came back within two hundredths of a luma of those rows, which is what a re-take looks like when
one blob moves and it re-phases a sheet instead of relighting a room. The `de424ff` and `5de3041` digests stay in the file as the record of what the earlier cameras looked
at. That debt has come due five times, and three times
in a row a shipped renderer byte opened it, once in a file the front page had never hashed: #910 settled it for `f42f5ce` after #908 parted the bind without repainting a
seat, #517 parted it over a row that does paint, #918 parted it again one commit later — the same blob, the crease at
that same row — and #930 parted it once more from `js/13_mesh.js`, the character ramp this pass now shows. The arbiter is what tells those cases apart, and its two verdicts are two different
sentences. A `FRAME-MOVED` asks for a camera, and that is what the pass that photographed these eight poses heard — the record it
inherited was bound to `b10dd11`, two shipped blobs had moved under it and three of three seats painted differently — so
it shot the eight poses below off the `de424ff` deploy rather than re-keying three seats. A `FRAME-EQUIV` would have asked
only for the record to move, and this pass checked for one before it armed the camera: the shipped files that differ
between the two builds are the far-edge and held-rig changes above, and they do move the seats. The seats the arbiter hashes are the
dealt camera-0 seats, not the eight poses below, which is why the second verdict can be acted on and the first cannot be
dismissed with it. The
same command also prints a
`CAPTION-VERDICT` row that compares this sentence with the digests, so the page cannot be left a pass behind by the
pass it describes (#653).

What a reader should take from the eight frames is that the rooms held and the paint moved. The two seeded signatures
came back identical to the ones the rows these frames replace name: ARCHIVE SUBLEVEL 4083630493 and ABATOIR CORE
2343219222. THE STACK — hand-authored — came back 3132488476, and that is not a re-cut of the dice: `DEV.state().layout`
is an FNV fold over the height grid and then the floorplan (`js/90_dev.js:471`), so on a level written cell by cell the
number states the plan, and #421 authored a different plan. One instrument term did *not* come back readable: this pass's headless
loads had no audio output device, so `SND.init`'s `AudioContext` constructor returned before setting `SND.ac` and
`sampleRate` was never read off the page. Each row therefore carries the 44100 Hz its replaced row recorded, and says so
in its own note. #404's rule is the control read the other way: that term sets how many draws precede generation, so
had it moved the signatures would have moved with it, and neither of the two did (#404). So this is today's bytes drawing yesterday's room rather than a
new roll: every mean below is a statement about the deal the replaced frame already showed, and a delta below is a
statement about the paint. That is why every row there states its own sample rate, and why a signature is read as this
row's deal rather than as a property of the URL. It is also why no caption below states the
geometry of a deal — which cell holds the pit, how many risers stand in a run — because a sentence like that is true
of one roll and false of the next one. Three of the five ARCHIVE poses are recorded `DEV.cam` coordinates, so what is
held constant under a re-roll is the *camera*, not the sector. This pass re-ran the same url at one page load and one
boot per level, read every pose back out of the page that drew it, and read the seats back where the same deal put them:
the ARCHIVE spawn seat at (10.5, 10.5), ABATOIR CORE at (22.5, 13.5) on the bearing its own deal derives, 2.4228, and
THE STACK at (1.5, 2.5) on the heading its plan derives,
0.8761 - three seats identical to the ones the replaced rows name, which is the control that says the route held and the
deals did too. What is *not* restated
here is the interior the old captions quoted — a cell's `MAP.light`, which 3×3 block held the pit — because those
were re-read from the page that drew this frame, not carried forward (#420).

What moved the picture since the frames these replace is three surfaces and one hand. Walls stopped being one flat
value with noise painted over them: the mottle now comes out of the sheet's own resolution limit, so a face 6-14 m out
keeps its grain instead of being filtered to its mean and re-shuffled per texel (#889). Where a ray marches along a
wall, it now keeps looking past the fourth face, so what stands beyond a pit's lip is drawn rather than the level
stopping at the lip (#829). The end of a slab's underside joins the wall it lands on instead of fading into it (#421).
And at the hip the rifle's fore-end, magazine and knuckles are modelled and the shotgun's pump is no longer hidden
behind the fist gripping it (#780, #892) — nothing about aiming changes, the hand simply stops reading as a plate.
Between the two builds six of the twelve blobs the bind hashes moved and five of them paint — `js/13_mesh.js`,
`js/10_assets.js`, `js/20_level.js`, `js/30_entities.js` and `js/40_render.js`; the sixth, `js/90_dev.js`, is an
instrument term that ships switched off and carries no pixel. Inside `js/40_render.js` what moved is the ceiling's far
walk (#960), a storey's far edge that arrives as a surface instead of a torn black staircase (#941), a wall seen edge-on
whose mip now pays the along-face footprint (#989), a slab underside whose joists run at the deck above (#988) and the
mip crossing that now fades across the seam instead of stepping at it (#19, #982): the
straddle-row
yield (#517) and the crease's six-luma floor (#918) this paragraph used to name are already inside the bytes these
frames replace, so they move nothing between these two builds. The bind now hashes every script the page's own `index.html` loads rather than four
hand-picked files, which is the hole #555 was filed for and the row above closes.
Per frame, in the order the eight appear below, the deltas to **−0.15 / +0.37 / −0.14 / +0.04 / +0.13 / +0.00 / +0.01 / −0.02** mean luma; `recap`
computes each one from the two frames and names the row that disagrees, and a caption below repeats only its own
number. No room was relit — the largest of the eight is two fifths of a luma, and the two authored-deck poses land within
a hundredth of where they were. What a delta cannot say is how much of the picture moved, and that is where this set is
interesting: the deck tile re-phases the near field, so five of the six generated-deck poses come back with 7% to 17% of
their pixels changed while their means move by a twentieth to two fifths of a luma. THE STACK, whose deck is authored and
was deliberately left at 1.15 m (#1039), comes back 551 px — 0.05% — from the frame it replaces, and that contrast is the
figure this pass was worth taking for. A caption below repeats its own two numbers, the mean and the kept share, for
exactly that reason.

The shipped picture those numbers describe is the one the last pass introduced: a roof that is a lit surface
rather than a black sheet, because the ceiling's light term gained a floor (#495); an enemy's base that reads
against the deck it stands on (#18); a stair that draws its own step faces (#515); the face that caps your deck
wearing the room's own stone (#518); a crate with a surface instead of three flat colours (#533); and the line
where a room stops and its roof start drawn rather than implied (#369).
The deck within a couple of metres is fetched by the anisotropic tap pair (#467), so its near field reads as
continuous grain instead of texel steps. Each row of `provenance.json` still names the deal its frame came from, because what a URL deals
ages by build: the generator draws a different count between builds, so a re-take reloads the frame's own url
- one page load, one boot, never a second `DEV.boot()` inside the same load (`js/90_dev.js:21-22`) - and the
capture plan that makes these eight reproducible is written there, not here. Where a caption counts *darkness*
rather than geometry, the count below is the pass before this one's story told once and kept: the pit floor's 122
rows and THE STACK's 114 under the 34 bar became none at all when the roof was given a light floor (#495), and the
stairwell's 173 became 15 with its 79-row run gone (#431). This pass moved one line — the edge of the deck you stand on — and
the softer bar barely moved with it: **none of the eight frames has a row under the 24 bar at all**. At the tool's
other bar one of them has anything to count, and it is the room rather than the HUD: the deck-edge lip **10 rows** in
an 8-row run from row 638. The other seven frames — both ARCHIVE arrival poses, the spawn seat, the posed grunt, the
pit-floor deck, both ABATOIR poses and THE STACK — count nothing at either bar, which is also exactly what the frames
these replace counted: 10 rows in an 8-row run from row 638 at the lip and nothing anywhere else, so the darkness
census is the one figure in this set that did not move.

![the spawn seat on a lit datum floor, a raised band ahead with the edge of its own deck lit](docs/screens/level0-spawn.png)

The spawn seat (10.5, 10.5) on a lit datum floor — the seat this build's own deal puts you in, read off the
page rather than typed — **0 of 763 rows average below luminance 24**, no dark band left to count, mean 60.28, thirds 59.6 / 64.1 / 57.1. It is **−0.15** on the
frame it replaces - and the reason is the paint, not the dice: the layout is **4083630493**, the signature the row these
frames replace already named, and this instrument's audio term is the same 44100 Hz (#404), so this is the same room
drawn by today's bytes. **11.95%** of its pixels differ from the frame it replaces by the kept-pixel rule — 131,264 of them,
24,525 in the middle third and 106,739 in the bottom, none in the top, each of them 0.86 lumas darker while the 967,456
under the threshold come down 0.043 each. That is not an object in the frame and not the rig: it is the deck. The generated
tile came down to 0.75 m (#952), so every near-field fetch along this seat lands on a different point of the same texture, and
the grain that reaches the eye is finer by a third of a metre per tile. The lit roof, the ashlar faces and the raised band's
own edge come back where they were; what re-phased is the surface the feet are on. The room is the one the replaced frame showed: the deck-edge rule this build
ships has no lip to paint from this seat, and neither had #904's stair-face tie-break or #518's floor answer. The rifle's
own pose is the rest of it — one page load refusing to agree with the next about where the gun sits (#611).
What the frame shows is the same room from the same recorded camera: the datum deck under a lit roof, a raised band ahead
wearing the lit edge of its own deck (#669), the plate over that band reading as the underside of a storey with ribs of
its own rather than the roof's joist grid (#421) - and the ashlar faces closing the room on both sides. That lining was
already inside the bytes these frames replace; what this pass establishes is that the frame on the page is now photographed
off the build that draws it, which is the claim the old binding no longer carried.
Those faces are the shipped picture this caption has kept across passes: two visible faces of one wall are no longer
one value — the face-orientation term carries its whole light, ambient
included — and their paint sits at the room's own brightness rather than a near-white card (#371, #476, #491).
At a near-tie azimuth the two faces still land close together and a box reads flatter than it should: the
term is per face, not per prop. The seat reads `floorAt` **0.00**, the same datum band the replaced frame's seat
stood on - the same quantized grid, a different cell, which is #548 writing height in rooms it used to leave at the
default - so this is the
first place the ground pass's per-row ceiling term is allowed to do anything, and it is exactly 0 while a plane
solves within 3.0 of the eye. The deck under the crosshair is the near field #467 changed: at this range the
footprint is 1-2 texels and the fetch is the anisotropic tap pair, which is why the four streak counts
`view.js mip` prints for the sectors fell when that pair landed. Where a lamp or a prop was standing in the replaced
frame is not restated here: prop placement comes out of the deal, and this deal is not the roll those bytes came from (#420, #757).

![a long deck under a slab roof, in air that is dim rather than black](docs/screens/level0-facing-wall.png)

The tread at the end of a run of deck, seen at (1.5, 8.5) - the seat this pass read back, `floorAt` **0.00**,
heading π/2. **0 of 763 rows average below luminance 24**
(mean 81.72, band means 70.7 / 88.6 / 85.9; at the tool's other bar, nothing at all).
This deal puts no risers on this sight line, so the pose gives a long deck under a lit roof: the ashlar faces
closing the left, a brick face running away on the right with its base line lit, and a lamp or two standing mid-frame.
The air over the deck is dim, not empty, and this frame is
**+0.37** on the frame it replaces -
the largest move of the eight, and it is the size of a deck re-phased rather than of a different room: it is the same camera
over ARCHIVE's 4083630493 deal, the deal those bytes already carried, and **16.72%** of its pixels differ from the frame it
replaces by the kept-pixel rule — 183,685 of them, 145,764 in the bottom third and 37,921 in the middle, none in the top,
2.05 lumas brighter each. The bottom third reads 85.9 where the frame it replaces read 84.8, and the top two thirds are
unmoved at 70.7 and 88.6: this is the pose with the most deck in the lens, and it is the pose the finer generated tile shows
best. The faces that are in frame come back at their own values; nothing here is the rig. The faces that are in frame read
because their own faces are lit at different values (#371, #431). There is no dark block left for this caption to count -
173 rows under 34 became 15 with the room-height pass (#431) and this deal's room leaves none at all - and two shipped changes
account for the long fall since the sentence above was written: the ceiling
gained a light floor
(#495) and a stair now draws its own step faces instead of a warped flat deck (#515). Volume is authored room
by room, and a stairwell is not a room: no level has an overlook you can look *up* into yet
(#353, [`docs/VERTICALITY.md`](docs/VERTICALITY.md)).

![one posed grunt, 6 m out, standing on the raised band above the camera's own deck](docs/screens/level0-enemies.png)

One grunt 6 m out — the spawn seat, then `DEV.clear()` and
`DEV.spawn('grunt', 1, 6)` (`kind, n, dist`), which is why the HUD reads **1 LEFT**; the load reads one hostile after
the clear-and-spawn, and the camera pose reads back (10.5, 10.5) on `floorAt` 0.00. The route's own seat search needed
no turn this deal: he stands dead on the view line 6.00 m out, with 255 raster px of him painted — the same seat and the
same coverage the replaced row read, which is what says the pose and the deal are the ones those bytes carried. The
brick face between the eye and his feet is why that is all of him the frame returns — the coverage mask in
`tools/livecap.js` counts the px his own draw took, and the deck he was dealt on stands behind a wall the shipped sight
rule marches past. The light falls off
across him: the side turned toward the lamp reads brighter than the side turned away, because the face term now
covers a body's whole light, ambient included (#371). He is posed with `e.anim` pinned to **0**: rest pose, not
a stride (`view.js anim` gates motion). **0 of 763 rows average below luminance 24** here — and nothing under 34 either — mean 60.27, thirds 59.5 / 64.1 / 57.1, **−0.14** on the frame he replaces, and the same room the spawn seat
above it is about. It is not a re-deal: the layout is **4083630493** again, and **11.83%** of the frame's pixels differ
from the frame it replaces by the kept-pixel rule — 129,982 of them, 105,518 in the bottom band and 24,464 in the middle
band, none in the top, each 0.85 lumas darker — and the deck is all of it, the same 0.75 m re-phase as the seat above. His
own draw took 255 raster px in the frame the replaced row read and a comparable count here, so the body is not what moved;
the change since those bytes on the body path is the seam ceiling in `js/13_mesh.js` (#983), and at this seat he is dead on
the view line, where the law that retires a torn sheet of paint never engages. Bodies are meshes from `js/13_mesh.js`; whether one
reads against the paint behind it at combat range is what `node tools/view.js contrast` prices (#416), and the
wall behind him in this frame is the repainted one.

![the deck edge from the band above it, its own lip lit, with the room falling away beyond it](docs/screens/level0-props.png)

The recorded lip pose — camera **(20.5, 11.5)**, yaw **π/2**, feet on `floorAt` **2.00** — and ARCHIVE
SUBLEVEL dealt from the same signature the row these frames replace names, so this is the same camera over the same
room. **0 of 763 rows average below luminance 24**, and no dark band left at that
bar (mean 69.08, band means 75.3 / 67.2 / 64.7; at the tool's other bar of 34 it counts 10 rows, an 8-row run from row
638 - the deck in the shadow of the edge you are standing on; the frame these replace counts the same 10 rows in the
same 8-row run from that same row). The frame is **+0.04** on the one
it replaces, and one camera over the room it already showed, band means 75.3 / 67.2 / 64.7 against
75.3 / 67.1 / 64.7: **6.99%** of its pixels differ from the frame it replaces by the kept-pixel rule — 76,784 of them, 52,029
in the bottom third, 24,755 in the middle and none in the top, +0.25 lumas each. The bottom third reads 64.7 where the frame
this one replaces read 64.7 too, which is the point of this pose: the deck you stand on re-phases and the deck falling away
beyond the lip does not move a fifth of a luma, so the guard #974 stands over this edge exactly as he did. The deck up to the lip (#517) and the crease that keeps it in a lit room (#918)
were already inside those bytes; what was not is the barrier the feet now stop at (#421). The wall run the lip looks down is the largest surface in this
frame, and it came back the same surface: #889's sheet and #829's longer march were already inside these bytes.
This frame's HUD reads **0 LEFT**
because the capture route clears the room before it poses the camera, so no hostile this deal seats is standing in the
frame; the route is the shipped one (`devRoute` in tools/livecap.js), and every ARCHIVE pose below shares it. The edge
itself is what this pose exists for: the line where the walkable deck ends reads as a lit step (#669) rather than as a
seam you infer, and the room beyond it goes into the air colour. The prop at the right of the frame is the
point the last two passes were making: its two visible faces are no longer the same value, and its paint no longer
out-shines the room behind it (#476, #491).

![standing on the datum deck at a lit wall run with a crate mid-frame and the slab edge's own lip lit on the right](docs/screens/level0-pitfloor.png)

The same pose the replaced row posed - (19.5, 14.5), heading **atan2(2, 1) = 1.11 rad**, feet on the datum slab at `floorAt` **0.00**, every
one of them read back off the load that drew this frame - and on the same deal those bytes sat on, so what those bytes
left as a pier is here a brick run with its own top edge lit (#669) and a crate's flank standing mid-frame. Frame mean
**65.38**; **0 of 763 rows average below luminance 24**, and nothing at all under the tool's softer 34 bar, where the
frame these replace counts nothing either. This frame is **+0.13** on the frame it
replaces - two tenths of a luma over the whole frame and nothing like a repaint of it, and 159,092 px / **14.48%** of the picture clear the kept-pixel threshold at
0.76 lumas brighter each, 18,978 of them in the middle third and 140,114 in the bottom and none in the top - over the same
coordinates and ARCHIVE's 4083630493 deal, the deal those bytes already carried. The deck under the feet is the finer tile
(#952); the wall run and the crate come back at their own values. What
crosses the middle of the frame is the underside of a floor above this one - the dark band with lit deck under it -
which is what the room-height passes (#548, #421) put into the generator's own rooms, and it moves the same way every other pose in this set
moves now that a ray leaving the level past the fog floor is answered with air instead of with nothing. So the surfaces the last two captions here
explained — the floor under the lip answering the plane your ray is over rather than one further along (#518), the row at
the edge of your own deck answering the deck instead of the boundary's wall (#517) with a crease that no longer fades in a
bright room (#918), the underside's own sheet (#886), the shadow band (#879), the joist pitch (#880), the sheet re-key
(#19) and the wall beyond the lip (#829) — are all inside the bytes this frame replaces, and this pass has no pixel to
offer for any of them. Even the held rifle's own columns (#780, #892) came back in the same place, which no other frame in
this set managed; the two frames agree a pixel at a time, counted where
its three channels differ by more than 18 in sum. Its top band reads 69.6
against the middle third's 57.1. The floor under the crosshair comes off the same near-field fetch as the
spawn seat's deck, which is why it falls off across the room instead of stepping texel to texel (#467).

![the authored two-storey level from its own spawn seat](docs/screens/level3-stack.png)

**THE STACK**, the hand-authored level, from its spawn seat: (1.5, 2.5) on the datum, the derived heading 0.8761, the
route's clear leaving the HUD at **0 LEFT**, and **0 of 763 rows average below luminance 24** (mean 72.80, thirds 62.1 / 85.5 / 70.8; at the tool's other bar, no rows under 34 at all). The seat reads back at (1.5, 2.5) on `floorAt` **0.00**,
heading 0.8761, and the plan it sits in is the hand-written one. The heights the replaced caption read off that plan —
the slab over the seat, the opening the heading stops at, the span of the face crossing the middle of the frame — are
not restated here: #421 authored a storey into this plan since those numbers were taken, and this pass read the seat,
the layout and the luma off the page rather than re-solving the plan. What the frame shows is still the shape those
numbers were about: a wall you can shoot at, with a lit floor above its top edge that you cannot, and a barrel and a
crate standing in the room beyond it. That edge is carried by the surfaces themselves rather than by
the light on them — rectified ashlar blockwork with incised joints and tie holes over flagstone and moss
— so a lip reads as a lip at any distance, in bright light or dim, and not only where a lamp happens to
graze it (#428). You can read that in the frame: the blocks and their joints are legible out to the far end of
the wall, and the deck under them is a different stone rather than the same one lit differently. The stepped
glyphs on the minimap are the climb that gets you up there. Hand-authoring removes the seed excuse — this
plan is written cell by cell over a 20 × 20 grid — and it also shows what is still missing:
Whether this seat is genuinely under a second storey is a `tools/view.js volume` claim and this pass did not
re-read it; what the frame shows is a bright band over a lit deck, which is the shape #353 is about. The vault is still
not the darkest large surface, its band runs **62.1** against the deck's 85.5, and there is no dark block left to
count, because #495 gave the ceiling a light floor and this seat's slab top is a lit surface now. The plan is written
cell by cell and the seat is still (1.5, 2.5), and this frame is **+0.00** on the one it replaces, the same mean to two decimals on
the eight, and the one that came back the same picture because its deck is authored. The shipped page reports layout **3132488476** at this seat
the signature the row these frames replace already names, and that number is not a re-cut of the dice: it is an FNV fold over the height
grid and then the floorplan (`js/90_dev.js:471`), so for a hand-written level it states the plan. #421 authored a storey
into this plan and #917 left that deck standing above the hall's own ceiling plane, so the slab over this deck is a
plane of its own and the frame shows the taller room the shipped build draws. **0.05%** of the picture - 551 pixels, 18 in
the middle band and 533 in the bottom, at +1.25 lumas each - is where this load disagrees with the one it replaces, at the
held rifle and the near edge of that slab; the room, the plan and the slab are the ones the replaced frame already showed.
The reason this pose is flat while five ARCHIVE poses are not is that THE STACK's deck is authored and its tile was
measured and deliberately left at 1.15 m (#1039), so the finer generated tile never reached it. What
moved between these bytes and the frame before them is otherwise the same paint as everywhere else in this set - the far
edge of a storey answering with air instead of with nothing (#941), and the wall sheet's own grain at the range the
ashlar faces are actually looked at (#889), over the ashlar family they already wore (#428). The heights the replaced caption read off this plan -
the slab at 1.00 over the seat, the atrium opening at 4.00, where the heading's first face stops - are not restated,
because #548 authors height in the authored cells too and this pass did not re-solve them.

![ABATOIR CORE from its arrival seat: the slab over the room fills the top of the frame](docs/screens/level2-abatoir.png)

**ABATOIR CORE**, the room with the most ceiling in the game, from its own arrival seat (22.5, 13.5)
on the datum, on the bearing its own deal derives - 2.4228, since #859 retired the literal 0.6 every arrival used to be
pinned to - and 0 hostiles left after the route's clear: **0 of 763 rows average below luminance 24** (mean 67.27, thirds 61.0 / 64.5 / 76.4; at the tool's other bar, nothing at all). The top third reads **61.0** and the bottom **76.4**: the slab over the room is still the
largest surface in frame and the shaded underside of it the darkest thing on it, the raised deck mid-room wears the
lit edge of its own lip (#669), and the crates on the deck sit nearer their room's own
value than any frame here showed before (#479, #491). This frame and the next are one
url at two headings - one page load and one boot each, which is the route that re-deals a level rather than advancing
a stream (`js/90_dev.js:21-22`) - because the two rows of one level have to name one deal; and read the seat before the
numbers: this
level's deal is **2343219222**, the signature the row these frames replace already names, so the two frames are an A/B of
the shipped changes since those bytes and not of the dice (#420, #421). The seat, the bearing and the room all held, and
that is what makes this pair readable as one picture rather than two: the delta here is **+0.01** on a frame where
128,073 px — 11.66% — clear the kept-pixel threshold at +0.06 lumas each, 118,960 of them in the bottom third and 9,113 in
the middle. The slab over the room and the light under it are the ones the replaced row photographed; what re-phased is the
deck this arrival seat stands on, and it re-phased for nothing, because a hundredth of a luma is the whole of it. ABATOIR CORE was the one sector whose authored `ceilLead` (#794) moved a still,
and that term was already inside the bytes this pass replaces; what moved since is #495, which lets this room spend luma
on its own roof out of its deck — the kept pixels here come up 0.06 lumas each and the 970,647 under the threshold go 0.01
each the other way. A held room with its light re-budgeted: the same room, a brighter roof. A held room is worth nothing at all in aggregate and a one-hundred-and-seventieth
of it in pixels; the layout field is what says so.
What the middle of this frame answers with is the point for #616: past the draw radius a pixel now reads the material
its own ray crossed, at the mip that footprint spans, so the far half of ABATOIR is stone going into the air colour
rather than one flat value, and the far wall keeps reading as stone as it recedes instead of flattening to one number.
The step-per-row figures the replaced caption quoted came off those bytes; this pass leaves them out rather than
restating them, because a transcribed step cannot be re-checked by the frame or by the tool that prices it. That far
half is still the darker half of the room, and that half of it is #199's. `tools/view.js surface`
prices the ceiling share and the slab-to-deck ratio; the frame itself only shows the split.

![the same seat tilted up at the ceiling it lands on, and the wall band under it](docs/screens/level2-abatoir-ceiling.png)

The same seat on the same deal, held on its own dealt heading and tilted up by a quarter of the raster height (`BH*0.25`,
read back as pitch 89.8): **0 of 763 rows average below luminance 24**, with nothing under 34
either (mean 64.03, thirds 59.6 / 71.9 / 60.6, **−0.02** on the frame it replaces).
**12,805** of its pixels clear the kept-pixel threshold — 1.17%, every one of them in the bottom third, at −1.13 lumas each,
with none in the roof band at all. That is the shape this pose was always going to have: the tilt puts the ceiling in the top
of the lens and only the near deck at the bottom, and the near deck is the one surface this build changed (#952). The roof's
band reads 71.9 and the top third 59.6, both exactly where the replaced row measured them, so #960's ceiling far walk and
#810's angle dimming stand where they stood and this caption offers no pixel for them. The seat reads back at (22.5,
13.5) on `floorAt` **0.00**, and the pose is the same tilt the replaced row took - `DEV.cam(P.x, P.y, undefined, P.ang,
BH*0.25)` - so the two frames stay comparable pose for pose, the heading coming from this build's own deal rather than
from the literal #859 retired. That is also why this caption names no fitting: the solve the
replaced row described put a fitting on the crosshair in a room that deal no longer lands, and on this deal the same
pitch lands on ceiling - two lit slab undersides meeting at a joint, with a band of the room's own wall along the
bottom of the frame and no rod, panel or fitting anywhere in it. The caption two passes back read that rod and panel
off its own deal, and a caption that keeps those words while the deal moves is describing a room nobody is standing
in. A ceiling that near is only drawn from about twice the eye
height in metres out (#413), so the height reads as a gap rather than as three parts of one object you can see
end to end, and it stops being something you discover by walking into it. The underside dims with the angle you read
it at (#810), which is what puts the ceiling bands at 59.3 and 70.8 over a wall band of 60.7.

## How it works
* **Renderer** — software raycaster (Wolfenstein-style DDA) into an `ImageData`'s `Uint32Array` at
  ~0.5× resolution, upscaled to the window. Light, fog and tint are computed once per column, so each
  pixel costs one texture read, a few multiplies and a clamp.
* **Height** — a quantized per-cell grid (`ZQ = 0.25`), one playable band per column. The ground pass
  solves each pixel against the plane of the cell its own ray lands in, and collapses to the flat
  arithmetic bit for bit on a level with no altitude. Design:
  [`docs/VERTICALITY.md`](docs/VERTICALITY.md).
* **Billboards** (props, pickups, projectiles, portal) are depth-tested per pixel against what the
  ground and wall passes wrote, and alpha blended, so they are occluded correctly by walls and by the
  bodies in `js/13_mesh.js`, which write into the same depth. They get a small distance-based fill
  light, so an unlit prop is still a readable silhouette.
* **Pitch** is a screen shear, converted to a ray slope (`aimPx / BH`) for hit maths, so aiming at legs
  or heads agrees with the hit test. Recoil is a separate term that settles on its own and never pulls
  your vertical aim back to level.
* **Hitscan** is analytic (ray vs. enemy cylinder) rather than marched, so a shotgun blast costs almost
  nothing. A riser is a drawn face, not a solid cell, so it reports as a wall hit.
* **Levels** are rooms + L-corridors with flood-fill validation: unreachable space is rejected and
  spawns are nudged onto reachable cells, so a sector cannot become unwinnable.
* **Enemies** are state machines (sleep → chase → windup → melee/ranged) with line of sight,
  last-known-position tracking, wall sliding, side-stepping and separation steering. They cross bands
  where a staircase, ramp or ladder lets them, and not where it does not.
* **Audio** is pure WebAudio: filtered noise bursts and oscillator sweeps, stereo-panned by the angle
  to the source, over an ambient drone bed that thickens as you take damage.

## Tuning knobs
`js/00_core.js` → `cfg` (FOV, eye height, mouse sens), `js/30_entities.js` → `WEAPONS` / `ETYPE`
(damage, fire rate, enemy stats), `js/20_level.js` → `LEVELS` (map size, room count, spawn tables,
`amb`, `lampCol`, `fogCol`). Quality presets are the `QUAL` table in `js/40_render.js`.
`LEVELS[].rooms` is a target, not a promise — the placement loop keeps whatever it fits, so expect 4-6
rooms on any sector.

## Driving the game from a console (dev mode)
Append **`?dev=1`** and the game boots itself — no click, no pointer lock — and publishes one global,
`DEV`. Without the flag `js/90_dev.js` returns immediately: no globals, no wrappers, no behaviour
change, so the flag cannot leak into normal play. `DEV.help()` prints the list.

Append **`&seed=<int>`** too and the boot becomes reproducible (#166): the dev file installs the game's
own `mulberry` generator over `Math.random` before the deal, so one URL deals one level per build. With
no `seed` parameter `Math.random` is not touched at all. `&seed=` and `#seed=` parse the same way.

| Call | What it does |
|---|---|
| `DEV.boot()` | Start the run through the deploy button's own code path. |
| `DEV.cam(x, y[, z, ang, pitch])` | Park camera and player. `ang` is `P.ang` (radians, +x is 0). Rejects NaN; a position inside a solid cell is snapped out. |
| `DEV.look(dAng[, dPitch])` | Rotate in place. Never feeds `mouse.dx`, so it cannot walk the player into the void. `dPitch` is in **pixels**. |
| `DEV.face([enemy])`, `DEV.nearestEnemy()` | Aim at the nearest living enemy, or a given one. |
| `DEV.freeze([bool])` | Stop `update()` and pin the clock; rendering continues, so two screenshots of "the same frame" really match. |
| `DEV.tick([n])` | Exactly `n` update+render frames at `dt = 1/60`, no vsync. |
| `DEV.spawn(kind[, n, dist])`, `DEV.clear()` | Place `grunt\|hound\|brute` in a deterministic fan `dist` metres ahead — a target blocked by a wall steps sideways before it steps nearer, and no two bodies share a cell, so `n` bodies are `n` bodies in the frame. Returns `cells`, `collapsed`, `sep`, `placed[{x,y,cell,d,why}]`. |
| `DEV.set(name, value)` | Runtime overrides of the quality tier (`res, bloom, grade, grain, far, glow, rigH, rast, dmax, scan, vec, min, max`). |
| `DEV.tiers()` / `DEV.stats()` | The `QUAL` table as it stands; frame ms (`n/med/p95/last`), fps, buffer, draw calls, poses rasterised. |
| `DEV.state()` | JSON-safe snapshot: player (heading under `ang`), level, enemies, counts, `S` flags — plus `seed` (the uint32 pinning this deal, `null` if the URL named none) and `layout`. |
| `DEV.layoutSig()` | FNV-1a over `MAP.fz` then `MAP.cell`: the level's identity. Two boots of one seeded URL must agree and two unseeded boots must not. |
| `DEV.ray(x, y[, z], dx, dy, dz[, maxD])` | Step the real DDA and report the first wall: distance, cell, face. |

```
DEV.boot(); DEV.cam(4.5, 4.5, undefined, 0.6); DEV.freeze(true); DEV.tick(30)
DEV.spawn('brute', 1, 2); DEV.face(); JSON.stringify(DEV.stats())
DEV.ray(P.x, P.y, 0.5, Math.cos(P.ang), Math.sin(P.ang))   // is that wall actually there?
```

Four things that each cost a verification pass:

- **Aiming by console needs `mouse.down` too** — `update()`'s look step is gated on
  `S.locked || mouse.down` (`js/30_entities.js:326`) and `?dev=1` never holds pointer lock.
- **`DEV.ray` takes a vector.** `DEV.ray(0, 1.2)` reads as "pitch this ray up" and is a DDA starting
  *at cell (0, 1.2)*: an answer that agrees with whatever `hitscan` says, so it cannot be falsified.
- **`P.pitch` is in pixels**, clamped to `±BH * 0.62` and converted by `pitchTan()` — it reads 222.58
  where the shot's slope is 0.628. Quote `pitchTan()` when a number has to mean slope.
- **`DEV.set('rim', false)` is a dead switch.** Bodies became meshes in #72 and nothing in the draw path
  calls `RIG`, so it moves no pixel. Use `TINT=k` to A/B body shading.

## Judging the picture without a browser
`node tools/view.js <mode>` renders headlessly through the same code paths with no canvas pixel access
(the stub throws on `getImageData`, so assets cannot accidentally depend on one). `node tools/smoke.js`
is the pass/fail harness; `VERT=1` adds the vertical lane. The catalogue, which modes gate and which
only print, and the timing discipline are in
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md). The common ones:

| mode | what it tells you |
|---|---|
| `sheets`, `stats` | every material and sprite in one PNG; per-texture mean, deviation, gradient, coverage, blown pixels |
| `exposure` | mean luminance over levels × seeds × view angles, as **medians of seeded rolls**, with recorded rows |
| `scene <level> [cam]` | one frame as a PNG plus its luminance stats; `WARM=1` turns the camera |
| `alt`, `heights`, `cull`, `sight`, `drop`, `planes`, `decal` | the vertical suite — bands, planes, occlusion, climbs, mark windows |
| `contrast`, `bands`, `mip`, `volume`, `surface` | legibility: silhouette vs background, band contrast, streaking, authored air, value order between surfaces |

One warning that applies to every brightness number: a level lays itself out with `Math.random`, so one
seeded roll at one fixed pose is a *view class*, not a property of the level — measured 21 to 137
composited mean across five spawn frames of one level (#155). Both brightness assertions therefore read
the median of seeded rolls and print the rolls. A seed names a deal *within* one environment: the
browser's seed 12345 folds to 2229721315 and the node harness's to 3367779095, because the two consume
different numbers of draws before generation. Quote the environment beside the seed.

## How work is tracked
Backlog, bugs and milestones are
[GitHub issues](https://github.com/lioreshai/breach-protocol-flash-next/issues), not lines in a markdown
file — an issue can be linked from the commit that closes it and a paragraph cannot.

* A PR body names its issue with `Closes #N` (or `Fixes #N`) **as plain text**. The keyword is required:
  on a squash merge a bare `#13` links the issue and leaves it open forever. `[no-issue]` is the opt-out.
* Feature PRs leave `CHANGELOG.md`, `release.json` and `release-policy.json` at main's contents; the
  product lead writes player-facing notes only in a `release/vX.Y.Z` PR
  ([`docs/RELEASE.md`](docs/RELEASE.md)).
* [`docs/ROADMAP.md`](docs/ROADMAP.md) keeps direction and the priority rubric. Status questions go to
  the tracker.

## Notes
* Chrome/Safari/Firefox all fine. Mouse look needs pointer lock, granted on the first click — that click
  does not also fire your weapon.
* On a hidpi display the renderer caps device pixel ratio at 1.5 and renders at ~34-62% window height
  depending on the preset, which keeps it at 60 fps on integrated graphics.
* Boot spends ~1.6 s baking materials and characters, once, before the menu draws.
* Crates and barrels are decoration, not cover — nothing but walls is solid, so sprites never block
  movement or line of sight.
* `T` toggles sound and prints AUDIO ON / AUDIO MUTED, which is how you tell a muted game from a broken
  one. A throwing `AudioNode` call disables sound and closes the context rather than propagating: an
  exception in `frame()` used to abort before `renderWorld()`, leaving the simulation stepping behind a
  still picture.

## Extending it
* **A material**: add an entry to the material list in `js/10_assets.js` and paint it with the `Surf`
  primitives from `js/05_paint.js`. Levels pick wall textures through `pickWallTex`; floor and ceiling
  variants are indexed by the same ids. Never read canvas pixels.
* **A prop**: paint it into `PROP` in `js/12_sprites.js`. Billboards are drawn, filtered and occluded
  for free.
* **An enemy species**: add an `ETYPE` row (speed, `stride`, `gait`, scale, hitbox height) plus its
  geometry in `js/13_mesh.js`. Rig units are fractions of body height so hitboxes and geometry cannot
  drift apart, and gait phase advances with *distance travelled* so a planted foot never slides.
* **A quality knob**: add the field to every row of `QUAL` and read it once in `setGfx`, or in the shader
  that owns it. Never branch on the preset index inside a pixel loop.
* **Verify** with `node tools/roster.js` — it replays every invocation `ci.yml`'s blocking steps run,
  including the nine modes named by its probe loop, read off that loop —
  and with the live page, which is the source of truth for anything you can see.

Working here? [`AGENTS.md`](AGENTS.md) is the working agreement,
[`docs/ENGINEERING.md`](docs/ENGINEERING.md) is the list of traps already paid for, and
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) says what each probe can and cannot see.
