# A big hostile in a room shorter than himself, photographed off the deployed build

`brute-lowcell-forced.png` is a crop of one frame off
`https://lioreshai.github.io/breach-protocol-flash-next/?dev=1&seed=60`, ABATOIR CORE, taken with

```
node tools/livecap.js cap --url <that url> --level 2 --lowcell brute --crop
```

which prints, in one line: `FORCED body brute in the 1 m column at 1,1 (floor 0, ceiling 1, top 1.52)
placed by this tool`, the seat `4.50,1.50`, the layout signature `2343219222` and the canvas size.

**FORCED is in the name on purpose.** The shipped placement rule (`seatHostilesToGrid` / `bodyFits`,
`js/20_level.js`) refuses a column shorter than the body, so a build that carries the fix does not deal
a brute into a one-metre room — there is no such hostile in the dealt population to photograph. The
route therefore does what `tools/view.js vert`'s FORCED arm does: pick the lowest walkable column the
kind does not fit, put one body there by hand after the deal, and march the camera outward until the
shipped sight rule says he is visible and his own draw paints a real silhouette. No height, seat, dice
or authored bit moves; the body leaves with the page load. What the frame measures is the DRAW rule on
the population that rule exists for.

The crop box comes from the renderer's own coverage mask for that body (`COV`, `js/00_core.js`) padded
out into the room around him, not from a guess about where he is.

The before/after pair for this same state is in `../959-body-top-clip/`, rendered by `tools/view.js
vert` with `SHOT=` — `bodyTopClip` off paints the body across the slab that is its room's roof; shipped,
the roof owns those pixels and everything at or under the ceiling line is byte-identical.
