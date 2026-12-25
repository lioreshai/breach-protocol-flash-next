# Working on this repo

Dependency-free browser FPS: software raycaster, every shipped asset generated in JS at boot. Local image generation is available
for textures, images, and other visual assets; use generated output as a reference or convert it to procedural JS. `js/*.js` load in numeric filename order as plain scripts sharing globals — no build step, dependencies, network, or asset files.
Backlog and milestones are [issues](https://github.com/lioreshai/breach-protocol-flash-next/issues);
[`docs/ROADMAP.md`](docs/ROADMAP.md) is the priority rubric, [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) the
tools, [`docs/ENGINEERING.md`](docs/ENGINEERING.md) the traps already paid for.

## Invariants

- Height is a quantized per-cell grid (`ZQ = 0.25`), **one playable band per column**.
- Anything writing `MAP.fz`/`MAP.cz` calls `linkBoundaries()` afterwards, then reachability is validated. Keep
  authored bits by *masking* (`VB_KEEP`); never stop clearing derived flags — an OR-ed derived flag can never be
  removed.
- **A cell index is one number, so a range check on it is not a bounds check.** Guard `sx` and `sy` separately:
  `gy*MW + gx` with `gx === -1` indexes the row above.
- A wall column has no floor plane and no ceiling, so anything solving a screen row against "the plane of the
  cell the ray is in" skips solid cells.
- Wall faces and air-to-air risers have different spans; decals and lights carry absolute z and clamp into the span
  drawn. Light is **one value per column** with a band term — no second lightmap, because an un-splat landing in a
  derived band leaves permanent light.
- The ground pixel body exists **twice**, `castGround`'s row loop and `groundPixel()`, and both carry the far
  answer past `FARB` (#19). Change one and you have changed the other.
- `'use strict'` cannot go in `js/11_rig.js`. `js/13_mesh.js` ships the bodies; the `RIG` sheets and `rim` toggle
  move no shipped pixel. Trace the live call site, and grep `tools/` before calling a field dead.

## Verify

`node tools/roster.js` replays every blocking `ci.yml` invocation in order — `--list` for the set plus its drift
check, `--only <mode>` for one row, `--env` for which env vars make a row exist. A per-mode run you enjoy is a
subset of the gate: ask which invocations ran, not which word printed. `node tools/docs.js` budgets the docs;
`node tools/wfyaml.js` that every workflow parses and no job runs nothing.

Evidence order: the **live page** (every merge deploys to
`https://lioreshai.github.io/breach-protocol-flash-next/`) → `node tools/view.js <probe>` → `node tools/smoke.js`
(`VERT=1` for the vertical lane). Gate on verdicts — `SMOKE PASSED`, `ASSERT FAIL` — never on a grep for a line;
reference counts come from `node tools/view.js refs`, whose table `flatparity` asserts. Anything observable on the
live page is **verified: never ask a human about pixels.** Ask about feel, aim and difficulty. After any merged PR
that changes the picture, re-capture `docs/screens/` from the deployed build and put a defect a shot shows into its
caption rather than cropping it.

## How a check earns trust

- A probe passing is not a probe being capable of failing — run it against a build without the fix, in the config
  that exercises the mechanism.
- A new `process.exit` in a probe is a gate change wearing a probe's clothes: ship a `KNOWN` row at the measured
  baseline, go red past a measured floor, promote under `STRICT=1`. Vacuity is a FAILURE, never a debt.
- Assert the value, not the placeholder. `COV` for geometry, `TINT=k` for body shading: a mask built from a render
  difference cannot see shading inside it.
- Both sides of an A/B need the same estimator and the same frame — re-seed and re-seat, or you measured the
  rifle. Timing an instrumented hot loop measures the instrumentation; bisect by editing variants (`JSDIR=`, a
  worktree).
- When a bug survives a plausible arithmetic fix, the pixels are not going through that arithmetic. A number that
  moved across a commit boundary is not evidence until the metric has been bisected, and no median goes without
  its roll count. Never report a figure you did not measure.

## Shell and background jobs

A watch that greps for absence reports MET when the command fails: test both terms and count expected rows, and
keep writes and `case`/multiline shell out of a condition, since the harness wraps it on one line. Arm a deploy
watch on a marker grepped out of the merged file, never from memory. `gh` has no `--json` on `pr checks` — use
`gh pr view N --json statusCheckRollup`, count `SUCCESS` rows, pass `--repo` when armed outside a checkout.
Background jobs race your commits and naming a path does not save you: run a long gate in a tree pinned to a commit
nothing is editing. Probes that spin the camera also drive the player — recenter, or they walk into the void where
the DDA never hits.

## Branches, integration, issues

Branch off `main`, never off another PR's branch: `delete_branch_on_merge` deletes the base and GitHub closes the
child. Verify a fix reached `main` by grepping its contents, not by PR bookkeeping. **Author and committer are both
`Liore Shai <liores@gmail.com>`** — no account, role or placeholder identity, no AI attribution;
`tools/check_identity.py` checks the objects and trailers. Integrate the exact reviewed head as a local merge commit
with a normal fast-forward push, old `main` first parent and reviewed head second; if `main` is not an ancestor,
push that canonical merge to the PR branch and let CI and review see the new head. Read `mergeStateStatus` before
merging and resolve a stale or blocked state against current `main` instead of retrying. Platform merges substitute
another committer and fail the identity rule; never admin-bypass a block.

A PR body carries `Closes #N` **as plain text** — a bare `#N` leaves the issue open and a code span links nothing
while the check that greps raw text stays green — and the close is confirmed afterwards. File a measured defect in
the session that measured it. A YAML step `name:` cannot contain `': '` or the workflow fails to parse and nothing
reports. Feature PRs leave `CHANGELOG.md`, `release.json` and `release-policy.json` at main's contents; the product
lead writes notes only in a `release/vX.Y.Z` PR ([`docs/RELEASE.md`](docs/RELEASE.md)).

## Docs

Status lives in the tracker, never in a status table or checklist. `node tools/docs.js` budgets every markdown file
in the tree and fails a `path:line` citation — cite the symbol, since a line number rots the first time the file
grows. Adding a line means cutting one, and a rule has one home: what is copied into three files is correct only by
luck. Evidence for a PR goes in the PR.
