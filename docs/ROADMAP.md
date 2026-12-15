# Direction

Milestones are issues (M2 #13, M3 #14, M4 #15, M5+M6 #16). This is the rubric for choosing what to do next, not a
list of what is done.

**North star:** a browser FPS that looks better than a software raycaster has any right to, at 60 fps, in levels you
climb through rather than across. The probes, budgets and provenance exist to keep those two claims true while the
work is in flight.

## Priority

| | |
|---|---|
| **P0** | a check that cannot fail, a gate green on a defect, or a doc the tree contradicts. Harness truth first — every other measurement inherits it. |
| **P1** | a defect a player sees in the dealt frame, or a milestone exit gate. |
| **P2** | a defect visible only in a pose nobody is dealt, a cost with no player-visible consequence, a residual a wider sweep priced. |
| tie-break | the one provable on the deployed page, then the one unblocking most. |

Whoever measures a defect files it in that session, numbers in the body. An instrument's residual is not
automatically a task: it earns an issue only when the fix is a decision someone can act on.

## Vertical navigation

Design in [`VERTICALITY.md`](VERTICALITY.md); exit gates are milestone issues, and "done" is a verdict a tool prints
(`alt`'s band / link / reachability / climb rows), not a struck-through line here.

## Standing caveats on measurement

- Any brightness figure is a median of seeded rolls, and a seed names a deal *within one environment*: browser and
  node harness consume different draw counts before generation, so one integer deals different rooms. Quote the
  environment beside the seed.
- A verdict is worth only its ability to fail — [`ENGINEERING.md`](ENGINEERING.md).
- A mode taking a level argument can judge a different world than a plain run, because an authored level draws almost
  none before its collision loop.

## Decisions

Height is a quantized grid, not a portal graph, because every index in `js/` and `tools/` is `y*MW+x`. Flat parity is
the compatibility test. Light stays one value per column — per-band light was measured and declined, since an
un-splat in a derived band leaves permanent light. Prose is budgeted (`node tools/docs.js`) after nine files carried
the same rules up to four times and four of those copies were wrong at once.
