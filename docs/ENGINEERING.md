# Traps already paid for

One line each — the lesson and the issue that measured it. Rules live in [`AGENTS.md`](../AGENTS.md); the numbers
live in the issues and in git. (The version this replaced had four stale figures transcribed in it.)

## Renderer

- Three ground shadings are welded to the row solver — cell-quantized light (the wall falloff costs a floor 9
  points of exposure), z-blind fog, and a `li > 1` clamp that exists only at row init — so re-keying light onto the
  pixel's own cell turns a quirk into a clamp and dies brightest in lit rooms. `flatparity`'s PARITY/LOCK hold the
  flat spawn frame to a literal.
- `ceilAt` walks four neighbours: in a pixel loop it costs ~5% of the flat frame. `MAP.ceilPlane` is derived once
  per level *by calling it*, and `view.js planes` fails when array and formula disagree — the only thing between a
  forgotten `linkBoundaries()` and last frame's ceilings.
- A gate can be scoring an artefact and still be green: #385's contrast pair read 57% because the far sample was
  off-map floor borrowing a lamp no player can see, so the honest 35% looked like a regression. Attribute luminance
  to a path before editing it; `heights`' `offmap` row counts those pixels outside the A/B switch, so restoring the
  borrow goes RED.
- Row-loop mip/fog/light must stay `const` — writing them per pixel cost +2.5 ms for pixels nothing re-solves.
  Off-plane pixels are queued per row and painted after it, which is why the ground body exists twice.
- Solving the ground per cell is not a drop-in: `node --check` clean and md5-identical at the spawn camera, it moved
  exposure −4 overall and −9 on level 0. The residual is shading, not geometry (#170).
- `zbuf` is a distance in every pixel, not a label: only the horizon row keeps the `Infinity` it is allocated, so a
  probe testing for 0 tests what cannot happen.
- A fixed-point walk in a quantized domain needs a quantum test, not an iteration count. `reSolveBad` stays 0 on the
  pixels that still leak and the `<= ZQ` branch is an exit, not a proof; answering with the nearer plane changed the
  leak not at all and reded `heights`, because depth became a property of which path painted the pixel (#163).
- A module-global typed-array out-param blocks inlining: inlining `texBil`'s fetch halved `castWalls`.
- An OR-ed derived flag can never be removed — 7 stale `VB_BLOCK`s survived flattening and `canEnter` trusted them,
  invisible because every config starts flat and only pokes upward (#55).

## Probes and oracles

- Headless probes rasterize without the scene-light multiply, so `rig` and `contrast` called the characters fine
  while the site showed a rim band too wide to read as anything but a halo — and an average cannot see band *width*
  (#17).
- A mask built from a render difference cannot credit a body-driven change: differencing the world against itself
  contains no shadow. `COV` — who painted each pixel last — found pixels the diff mask structurally could not
  contain, in an 8-neighbourhood, against the same composited frame (#179).
- A `Buffer` is a byte array, so summing frames into one folded every value mod 256 and flipped two of four
  sectors' figure-ground steps while every downstream number stayed self-consistent (#740). Accumulate in a
  `Float64Array`.
- Both arms of an A/B need the same estimator; rendering one seat twice is not a control, because the clock
  advances and the view model sways — 1,018 "differing" pixels that were all rifle.
- Instrumenting a hot loop changes what it costs: a wrapper added ~15 ms to both sides by deoptimizing the call
  site. And a cold sampler cannot share a process with a hashed render — warming the pose cache moved a triple with
  zero bytes of `js/` changed (#226).
- A probe that builds its own geometry cannot fail on a world that has none: the vertical suite poked the band it
  tested and stayed green on flat levels, and `alt` exited 0 from a reporting job. A probe that pokes altitude must
  re-seat after `startLevel` (`genLevel` reassigns `MAP.cz`), and occluders one cell too far let a row pass with no
  ceiling depth at all (#314).
- A probe on the composited frame cannot see the ground pass: the wall pass repaints rows whenever a face's span
  changes, so `heights` renders composite for brightness and re-paints `castGround`-only for geometry.
- A negative control that self-cancels in one frame proves nothing — gravity corrected the sabotage before the
  sample; sampling the landing impulse made it loud. A VERT row can be *absent* while the lane prints green:
  `if (!vsetup(...)) { body }` runs the row only when setup failed. The tells are the lane's gating-row count and a
  control run in a detached worktree.
- A mode argument that chooses the level can choose a different world: `props <li>` changed how many draws `genLevel`
  had taken, so `props 3` judged another level 0 and printed identical text with the opposite verdict. Replaying
  boot's generations is the repair; `seedRng()` re-baselines every world (#314).
- A lights-off control measures a *ratio*, so it tracks how much light there was to remove and fails a
  dark-authored seat against a threshold set on bright ones. A synthesized hanging light must be bounded by its
  room, and a bound that outruns its own literals compares against `undefined` and prints no red row (#163).

## Measurement, deploys, prose

- Quote the spread and the roll count: #143's 15-point "regression" was `REPS=4` against `ROLLS=5`, and #139's
  40-point drop was four confounds — a metric whose meaning changed, a generator that moved ten global draws into a
  private xorshift so one seed photographs different rooms in different eras, and two probes sharing a temp path.
- A rim must be additive, not a multiplier, and stated in body fractions: since the raster is multiplied by scene
  light at composite, an additive rim is weakest where separation is needed most. A contact shadow is the
  light-independent mechanism.
- A lip quiet in a dark room is quiet because shading by fraction is scale-invariant; lighting it made it worse,
  because a datum lamp lit the far side of the pair faster. An absolute luma subtraction, authored per level and
  faded by the deck's own light, is what works.
- `view.js rig` dumps the raw raster: it rejects too-strong and never confirms too-weak.
- A docs PR has no deploy to verify and a 404 body hashes as the empty string — one docs pass watched 14 minutes for
  a condition that could not become true. A closing keyword inside backticks closes nothing while the check greping
  raw text stays green (#145).

## Audio and ports

`exponentialRampToValueAtTime` throws if start **or** target is 0; `AudioContext` starts suspended, so `SND.on()`
resumes and playback is never gated on the mute flag; `try/catch` catches only synchronous throws, so wrap the
method and `ac.resume().catch()`. Porting to a scene graph: copy `uv2 → uv`, no `ShaderMaterial` tonemapping,
`thetaLength` is a delta, instance counts are exact multiples of vertices-per-instance, additive blending cannot read
its destination.
