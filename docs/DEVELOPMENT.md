# Working the tools

What to run, what each probe cannot see, and how to read a number honestly. Rules: [`AGENTS.md`](../AGENTS.md).
Traps: [`ENGINEERING.md`](ENGINEERING.md).

```
node tools/roster.js              every blocking ci.yml invocation, in ci.yml's order
node tools/roster.js --list       that set + the drift check, running nothing
node tools/roster.js --only <m>   one mode        --env: which env vars make a row exist, with live lines
node tools/smoke.js               verdict. VERT=1 adds the vertical lane — match SMOKE PASSED, not a row count
node tools/view.js <mode>         the instruments
node tools/recap.js check         the README's numbers against docs/screens/*.png
node tools/docs.js                the documentation budget
node tools/wfyaml.js              every workflow parses, no job runs nothing
```

Which modes gate is a fact about `ci.yml`, so it is not written here: `roster.js --list` reads it off the workflow
and fails when its two readings disagree. A `process.exit` added to a reporting probe promotes it into the gate
silently, which is why tiers are derived rather than transcribed.

## What each mode answers

| ask | modes |
|---|---|
| a surface | `sheets` `stats` `diag` |
| brightness and separation | `exposure` (medians of seeded rolls) `contrast` (silhouette vs background at kept pixels) `bands` `decal` |
| geometry | `heights` `planes` `cull` `sight` `drop` `horizon` `alt` `vert` |
| motion | `anim` (shape change via `updateEnemies`) `rig` (raw raster: an upper bound) `viewmodel` |
| authored air | `volume` `surface` `mip` `offlook` |
| one frame to look at | `scene <level> [cam]` (`WARM=1` turns it) `props` (arrival-corridor census) |

All boot the same `js/` files in a stub DOM and hash buffers — deterministic and diffable, but **never the
composited picture**: bloom, grade, grain and the HUD are no-ops there, which is why brightness is gated by a real
browser. Audio is invisible to all of them; `node tools/ci/assert.js audio` is the only thing that can verify it.

## Timing

Load average ~3 inflates unchanged code several-fold, so one run means nothing: read the median *and* the spread,
and quote the roll count beside any median — these distributions are bimodal. A cost a broken cache hides is not
savings. The frame budget is whatever `smoke.js` prints, not a figure here.

## The live page

The deployed page is the source of truth for anything visible. `node tools/livecap.js cap|both|sweep|cost
--url 'https://lioreshai.github.io/breach-protocol-flash-next/?dev=1&seed=60'` drives it over CDP with no
dependencies and measures delivered pixels; a row whose kept mask is under its floor is VACUOUS — a failure, not a
weak result. Before believing a live behaviour probe, read the source the page runs: Pages serves a previous build's
subresources for its `max-age`, and a `fetch(..., {cache:'reload'})` in an async eval serializes as `{}`. The check
that makes it mean something is a function's `toString()` containing a marker **that is code, not prose** —
`toString()` renders comments, so asserting an old string is *gone* can match the comment explaining its removal
(#122). Everything under `docs/` is 404 on the Pages host by design: gate deploy checks on `js` blobs, check the HTTP
code before blaming `max-age`, and verify a docs-only PR against the tree.
