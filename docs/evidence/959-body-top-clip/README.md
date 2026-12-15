# A big hostile in a room shorter than himself — before and after

Same deal, same level, same seat, same pinned clock — the only thing that moves is the clip, so the two
files in each pair differ by exactly the pixels the ceiling owns and nothing else.

| pair | what it is | differing px |
|---|---|---|
| `brute-lowroom-*` | ABATOIR CORE, a brute the deal put in the 1.00 m column at 15,25 — 0.52 m taller than the room he stands in — seen from 16.5,24.5 at 1.4 m | 2,455 of 203,138 |
| `brute-crawlspace-*` | THE STACK, a brute seated in the shortest walkable column on the map (1.00 m of air at 1,1), seen from 3.5,8.5 at 7.3 m. The deal seats its hostiles in 4.00-5.00 m rooms, so this population is placed by the census and is labelled FORCED by the row | 306 of 203,138 |

`-off` is the build with the clip's anti-knob `bodyTopClip = false`: the top of the body is painted *across*
the slab that is the roof of his room, in a hard line along the ceiling — a piece of a creature the game's
own rules say is not there, which the player can neither shoot (the hitscan window clips a body's top to the
air of its column, `js/30_entities.js:195`) nor see through (`losZ` refuses a rising ray out of the band).
`-ship` is the same frame with the clip in force: the room's roof owns those pixels, the brute keeps his
height and everything at or under the ceiling line is byte-identical. This is occlusion, not a resize —
the product ruling on #959 was that a big hostile in a low room reads as big, not as short.

Regenerate, from this repo at the head whose `tools/view.js` carries the capture:

```
SHOT=/tmp/959 node tools/view.js vert
```

The command renders one pair per level from the seat the drawn-top census is scored on and prints, for each,
the body, its cell, its top against its own ceiling, the seat and range, the arm of the shot list it came
from, the body pixels above that ceiling with the term absent versus shipped, and how many pixels of the
pair differ. A pair whose differing count is zero says so on its own line: that pose delivers nothing above
the ceiling and is not a before/after, whatever the two files look like.
