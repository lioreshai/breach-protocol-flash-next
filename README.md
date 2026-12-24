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
eight PNGs and fails if any number below disagrees with the bytes. The eight decode to **60.28 / 81.72 / 60.27 / 69.08 / 65.38 / 72.80 / 67.28 / 64.03** mean luma
(`0.2126 R + 0.7152 G + 0.0722 B`, the rule `DEV.lum` uses), in the order they appear, and the deltas to **−0.15 / +0.37 / −0.14 / +0.04 / +0.13 / +0.00 / +0.01 / −0.02** against the frames each one supersedes, recorded per shot
at the pass that superseded it (#668). A dark row is one whose own mean luma is under 24 — the threshold the tool
measures at, whatever a sentence labels.

![the spawn seat on a lit datum floor, a raised band ahead with the edge of its own deck lit](docs/screens/level0-spawn.png)
ARCHIVE SUBLEVEL as dealt, at the seat you wake at. **0 of 763 rows average below luminance 24**, **−0.15** on the frame it replaces.

![a long deck under a slab roof, in air that is dim rather than black](docs/screens/level0-facing-wall.png)
Turned to a long wall run: air dim rather than black — a ceiling lit by its room rather than by a lamp under it. **0 of 763 rows average below luminance 24**, **+0.37** on the frame it replaces.

![one posed grunt, 6 m out, standing on the raised band above the camera's own deck](docs/screens/level0-enemies.png)
A hostile at 6 m, mid-stride, on the band above your deck. **0 of 763 rows average below luminance 24** and nothing under 34 either: he separates from the wall by value, not by an outline. **−0.14** on the frame he replaces.

![the deck edge from the band above it, its own lip lit, with the room falling away beyond it](docs/screens/level0-props.png)
On a raised band at its edge: the strip to the lip is deck, and what stands behind it is drawn rather than the level stopping at the lip. **0 of 763 rows average below luminance 24**, **+0.04** on the frame it replaces.

![standing on the datum deck at a lit wall run with a crate mid-frame and the slab edge's own lip lit on the right](docs/screens/level0-pitfloor.png)
The floor you can fall through — a pit lip whose crease is kept, so the edge reads in a bright room instead of fading with it. **0 of 763 rows average below luminance 24**, **+0.13** on the frame it replaces.

![the authored two-storey level from its own spawn seat](docs/screens/level3-stack.png)
THE STACK, hand-authored, from its spawn seat after the route's clear. **0 of 763 rows average below luminance 24**, **+0.00** on the frame it replaces: an authored plan does not move with a seed.

![ABATOIR CORE from its arrival seat: the slab over the room fills the top of the frame](docs/screens/level2-abatoir.png)
ABATOIR CORE's arrival seat, where a storey of air is in the first frame and the slab over the room is a surface rather than more roof. **0 of 763 rows average below luminance 24**, **+0.01** on the frame it replaces.

![the same seat tilted up at the ceiling it lands on, and the wall band under it](docs/screens/level2-abatoir-ceiling.png)
That seat tilted up at the ceiling above it. **0 of 763 rows average below luminance 24**, **−0.02** on the frame it replaces. Streaks in a ceiling seen at a grazing angle are a known cost of a mip sampler with no anisotropy.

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
