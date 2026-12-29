# BREACH PROTOCOL — browser FPS, zero dependencies

**Run it:** double-click `index.html`, or drag it into a browser. No server, no build, no internet, no assets —
geometry, textures, sprites and sound are generated at boot.
[Live site](https://lioreshai.github.io/breach-protocol-flash-next/) ·
[issues](https://github.com/lioreshai/breach-protocol-flash-next/issues) · [`docs/`](docs/README.md)

Three generated sectors — ARCHIVE SUBLEVEL, RING TRANSPORT, ABATOIR CORE — and one hand-authored level, THE
STACK. Clear the hostiles, the exit portal opens, find it. Kills drop health and ammo, barrels detonate when
shot, headshots count double-plus, difficulty moves damage, health and count.

| file | what is in it |
|---|---|
| `index.html` | click this |
| `js/00_core.js` | utils, canvas, state, synthesized audio |
| `js/05_paint.js` | software rasteriser, and the noise/SDF kit every asset is painted with |
| `js/10_assets.js` | material baker: albedo → normals → cavity AO → light |
| `js/11_rig.js` | RIG sheets and pose cache — shipping bodies are in `js/13_mesh.js` |
| `js/12_sprites.js` | props and decals, painted per frame |
| `js/13_mesh.js` | enemies and the first-person model |
| `js/20_level.js` | generator, height grid, RGB lightmap, occupancy |
| `js/30_entities.js` | weapons, player, AI, projectiles, particles |
| `js/40_render.js` | raycaster, post FX, HUD |
| `js/50_ui_input.js` | menus, pointer lock, input, main loop |
| `js/90_dev.js` | the `?dev=1` console — inert without the flag |
| `tools/` | `smoke.js` verdict, `view.js` instruments, `recap.js` capture gate, `docs.js` doc budget, `roster.js` CI replay |

## Controls

`W A S D` move · mouse looks (pointer lock; click to grab it) · left click fires · `H` toggles the VK-36 between automatic and semi-auto · right click
aims down sights · `Shift` sprints · `C` crouches under fire · `Space` jumps · `R` reloads · `1 2 3` or wheel
selects · `G` grenades, which chain-detonate barrels · `F` close-range strike (no ammunition) · `Esc` pause · `M` map · `T` sound · `F3` perf · `F4`
quality PERFORMANCE / BALANCED / ULTRA.

## How it looks

Captured from the deployed build, refreshed by any merged PR that changes the picture. Which build drew each
frame, at what seed and by what route, is one row per file in
[`docs/screens/provenance.json`](docs/screens/provenance.json); what changed between recaptures is in the PR that
moved it, because a byte claim written here is false by the next merge. `node tools/recap.js check` decodes the
eight PNGs and fails if any number below disagrees with the bytes. The eight decode to **65.65 / 81.58 / 65.65 / 64.95 / 65.13 / 71.32 / 81.79 / 80.44** mean luma
(`0.2126 R + 0.7152 G + 0.0722 B`, the rule `DEV.lum` uses), in the order they appear, and the deltas to **+5.37 / −0.14 / +5.38 / −4.13 / −0.25 / −1.48 / +14.51 / +16.41** against the frames each one supersedes, recorded per shot
at the pass that superseded it (#668). A dark row is one whose own mean luma is under 24 — the threshold the tool
measures at, whatever a sentence labels.

![the spawn room with a raised band and stairs ahead](docs/screens/level0-spawn.png)
ARCHIVE SUBLEVEL as dealt, at the seat you wake at. **0 of 763 rows average below luminance 24**, **+5.37** on the frame it replaces.

![a long deck and wall run under a slab roof, with lamps along the wall](docs/screens/level0-facing-wall.png)
Turned to a long wall run: a lit deck, lamps, and a ceiling lit by the room. **0 of 763 rows average below luminance 24**, **−0.14** on the frame it replaces.

![the spawn room with one hostile remaining in the HUD; the posed grunt is not clearly visible](docs/screens/level0-enemies.png)
ARCHIVE SUBLEVEL with one hostile remaining; the capture pose does not clearly show the spawned grunt. **0 of 763 rows average below luminance 24**, **+5.38** on the frame it replaces.

![a ceiling and beam crossing the view; the old deck-edge subject is not clearly visible](docs/screens/level0-props.png)
The recorded camera looks across a ceiling and beam rather than the old deck-edge subject; this capture-pose defect is disclosed here. **0 of 763 rows average below luminance 24**, **−4.13** on the frame it replaces.

![the datum deck with crates, a wall run, and the ceiling above](docs/screens/level0-pitfloor.png)
The recorded pose shows the datum deck, crates, wall run, and ceiling; it does not clearly show the old pit-lip subject. **0 of 763 rows average below luminance 24**, **−0.25** on the frame it replaces.

![the authored two-storey level from its own spawn seat, with lamps and a wall run](docs/screens/level3-stack.png)
THE STACK, hand-authored, from its spawn seat after the route's clear. **0 of 763 rows average below luminance 24**, **−1.48** on the frame it replaces.

![ABATOIR CORE close to a wall and green portal; the old wide-room view is not present](docs/screens/level2-abatoir.png)
The current arrival pose is dominated by a nearby wall and green portal, not the old slab-over-room composition; this capture-pose defect is disclosed here. **0 of 763 rows average below luminance 24**, **+14.51** on the frame it replaces.

![the nearby ABATOIR wall and portal with part of the ceiling above](docs/screens/level2-abatoir-ceiling.png)
The tilted pose shows the nearby wall and portal with part of the ceiling, not a clear wide ceiling study; this capture-pose defect is disclosed here. **0 of 763 rows average below luminance 24**, **+16.41** on the frame it replaces.

## How it works

- **Renderer** — a Wolfenstein-style DDA writes an `ImageData`'s `Uint32Array` at ~0.5× resolution, upscaled to the
  window; light, fog and tint are per column, so a pixel costs one texture read, a few multiplies and a clamp.
- **Height** — a quantized per-cell grid (`ZQ = 0.25`), one playable band per column, every new formula collapsing to
  the flat arithmetic bit for bit on a level with no altitude — design:
  [`docs/VERTICALITY.md`](docs/VERTICALITY.md).
- **Billboards** are depth-tested per pixel against the ground and wall passes, so walls and the bodies in
  `js/13_mesh.js` occlude them; a small distance fill light keeps an unlit prop a silhouette.
- **Aiming** — pitch is a screen shear converted to a ray slope, so aiming at legs agrees with the hit test, and recoil
  settles without levelling your aim. Hitscan is analytic, so a shotgun costs almost nothing, and a riser is a drawn
  face, so it reports as a wall hit.
- **Levels** are rooms and L-corridors with flood-fill validation, so a sector cannot become unwinnable;
  `LEVELS[].rooms` is a target — expect 4-6. Enemies are state machines with line of sight, last-known-position
  tracking, wall sliding and separation steering, and cross bands only where a stair, ramp or ladder lets them.
- **Audio** is WebAudio: filtered noise bursts and oscillator sweeps, panned by the angle to the source, over a drone
  that thickens as you take damage.

## Knobs and dev mode

`js/00_core.js` → `cfg` (FOV, eye height, sensitivity) · `js/30_entities.js` → `WEAPONS`, `ETYPE` ·
`js/20_level.js` → `LEVELS` (size, rooms, spawns, `amb`, `lampCol`, `fogCol`) · `js/40_render.js` → `QUAL`.

Append **`?dev=1`** and the game boots itself and publishes one global, `DEV`; without the flag `js/90_dev.js`
returns immediately, so it cannot leak into play. Append **`&seed=<int>`** and the boot is reproducible: the dev
file installs the game's own generator over `Math.random` before the deal, so one URL deals one level per build
(#166). `DEV.help()` prints the rest.

```
DEV.boot(); DEV.cam(x, y[, z, ang, pitch]); DEV.look(dAng[, dPitchPx]); DEV.face([enemy])
DEV.freeze(true); DEV.tick(30)          // pins the clock: two screenshots of "one frame" match
DEV.spawn('brute', 1, 2); DEV.state()   // deterministic fan ahead; state() names seed and layout
DEV.ray(x, y[, z], dx, dy, dz[, maxD])  // the real DDA: distance, cell, face. It wants a VECTOR
DEV.set(name, value); DEV.stats(); DEV.layoutSig()
```

Four traps, each paid for: console aiming needs `mouse.down` too, because the look step is gated on pointer lock;
`DEV.ray(0, 1.2)` starts a DDA at cell (0, 1.2) and will agree with anything; `P.pitch` is in **pixels**, so quote
`pitchTan()` when a number must mean slope; and `DEV.set('rim', false)` is dead — bodies became meshes in #72, so
use `TINT=k` to A/B body shading.

## Judging the picture

`node tools/view.js <mode>` renders headlessly through the same paths, `node tools/smoke.js` (`VERT=1` for the
vertical lane) is the verdict, `node tools/roster.js` replays what CI gates, and
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) says what each mode cannot see. Two caveats on every brightness
figure: a level lays itself out with `Math.random`, so one seeded roll at one pose is a *view class*, not a
property of the level; and a seed names a deal *within one environment*, since browser and node harness consume
different draw counts before generation.

## Notes

Chrome, Safari and Firefox are fine; pointer lock is granted on the first click, which does not also fire. The
renderer caps device pixel ratio at 1.5 and renders at ~34-62% of window height by preset, holding 60 fps on
integrated graphics; boot spends ~1.6 s baking materials once. Crates and barrels are decoration — only walls are
solid. `T` prints AUDIO ON / AUDIO MUTED, which tells a muted game from a broken one: a throwing `AudioNode` call
disables sound and closes the context rather than propagating, because an exception in `frame()` once aborted
before `renderWorld()` and left the simulation stepping behind a still picture.

Working here? [`AGENTS.md`](AGENTS.md) is the working agreement and
[`docs/ENGINEERING.md`](docs/ENGINEERING.md) is what the measurements cost.
