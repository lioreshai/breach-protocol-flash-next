'use strict';
/* ==================================================================
   40_render.js — software raycaster + 2D overlay/HUD
   One shading model everywhere: colour = albedo x RGB light + fog.
   Light comes from a coloured per-cell lightmap (so lamps pool on the
   floor), the wall pass adds face orientation, floors and ceilings are
   texture-mapped with mip selection, and bullet holes/blood are decals
   sampled in world space. Bloom, light glow and film grain run on top.
   ================================================================== */
let planeLen = cfg.plane, dirX = 1, dirY = 0, planeX = 0, planeY = cfg.plane;
let camX = 0, camY = 0, eyeZ = 0.5, horizon = 0, shakeX = 0, shakeY = 0;
let drawCalls = 0, pixFilled = 0, reSolveBad = 0, gndOffMap = 0;   // last two: ground re-solve counters, read by tools/view.js heights
let gndWalkEdge = 0;                                 // deferred pixels the ray march handed to the wall pass: a slab EDGE, no plane of its own
let bloomCv = null, bloomCtx = null, canFilter = false, grainCv = null, grainPat = null, grainSeed = 0;
let FARB = 22, AMB = 0.13, GQ = null;
/* #369: the authored SURFACE VALUE ORDER. Two row constants that sit in the same place AMB lives and
   apply to one surface class each - FLOORB on floor rows, CEILB on ceiling rows - so a level can say
   "walls brightest, floor mid, ceiling lowest" without touching a texture or a lightmap. Both are 0 on
   every level that does not author them, which is every flat level, so their arithmetic costs nothing
   and byte-matches there. See LEVELS floorBias/ceilBias in js/20_level.js. */
let FLOORB = 0, CEILB = 0, WALLB = 0, CEILLD = 0.9;
// samples across one row's fan used to find the light of a far-band row (#197): a row at FARB spans
// ~1.4*FARB world metres, so ONE cell would book a 30 m wide band to one lamp. Lookups per ROW.
const FARFAN = 8;
/* #21: the ground pass's light ceiling. The row-init lookup has always clamped `li` to 1, but the
   lookups reached AFTER a crossing - the cell crossing inside the row loop, the deferred/off-plane
   copy in groundPixel, and the far-band fan - did not, so a cell entered mid-row contributed the raw
   lightmap value, which splatLight accumulates without a ceiling (`lm[i] += amt * w`). Those pixels
   shaded past their lamp's ceiling while the pixels before the crossing did not, which is a seam, not
   a brightness choice: row init (:597), the wall pass (:1170) and the billboard term (:1330) all
   clamp, so ground was the odd one out. `LGCAP` is the ceiling
   and `LGCNT` the opt-in counter - both are read as a const of the pass (see the register rule in the
   row loop) and `LGCNT` is null in play, so shipping cost is the compare alone. `view.js NOCAP=1`
   raises LGCAP to Infinity to reproduce the unclamped behaviour and prove the row can fail.
   LGCNT is an Int32Array(LG_N*3) of families: slots 0.. count LOOKUPS at the site (a site that never
   ran means the pass was restructured, which is vacuity, not green), slots LG_N.. count the ones whose
   lightmap read above LG_CEIL (coverage), slots 2*LG_N.. count the ones still above LG_CEIL when they
   reached the shade - the defect itself, read off what the pass delivered. A run with LGCAP raised to
   Infinity makes the second and third families equal, so a leak count cannot pass by being empty. */
let LGCAP = 1;
let LGCNT = null;                          // Int32Array(LG_N*3) or null; armed by tools/view.js only
const LG_CEIL = 1;                          // the invariant's ceiling: what row init clamps to
const LG_ROW = 0, LG_DEF = 1, LG_FAR = 2, LG_N = 3;
/* #375: two more families, OFF-MAP LIGHT, and they are the same instrument for both copies of the
   ground pixel body. Slots LG_OFFMAP / LG_ROWOFF count the ground pixels whose ray LANDED OFF THE
   LEVEL (run count - a site that ran nothing is vacuity, not green); slots LG_OFFMAX / LG_ROWOFFMAX
   hold, scaled by 1000, the LARGEST light above the ambient base that any of those pixels DELIVERED,
   counted only where every bilinear tap is off the map (see offMapClear). The invariant is the one
   #375's fix is made of: a pixel the level has no lamp for takes ambient, so that maximum is 0.
   It is not 0 on the behaviour before the fix, which handed every off-map pixel the light of the cell
   the row's walk last reached, at any distance. Scaled to an int because LGCNT is an Int32Array. */
const LG_OFFMAP = 9, LG_OFFMAX = 10, LG_ROWOFF = 11, LG_ROWOFFMAX = 12, LG_OFFCEIL = 13, LG_OFFCMAX = 14,
  /* #19 take seventeen: how many of the far band's FAN SAMPLES landed off the level and were therefore
     painted the air colour rather than a material's mean. It is a SAMPLE count, not a pixel count, and it
     is the non-vacuity half of the void row in `heights`: a build that never sends a ray off the level
     cannot claim to have answered one. */
  LG_FARVOID = 15,
  /* #375 THE TWO COPIES OF THE GROUND PIXEL BODY HAVE TO AGREE, and these two slots are what makes that
     assertable rather than claimed. LG_ROWCROSS counts the row copy's OFF-MAP CELL CROSSINGS THAT STILL
     HAVE A LIVE TAP (the collar one cell outside the level's own outline, where the bilinear has an in-map
     neighbour left); LG_ROWWARM counts how many of those actually DELIVERED light above the ambient base.
     Before this increment the row copy's off-map branch paid `lr = lg = lb = base` with no field at all,
     so the pair read (cross > 0, warm = 0) - the signature of a build whose rule lives in only one copy of
     the pixel body, which is exactly how PR #453 shipped and why its census could not say so. A whole cell
     clear of the level is NOT counted here (offMapClear) and stays gated at 0 by LG_OFFMAX/LG_ROWOFFMAX:
     this pair is about the ramp, not about the void. Counted at the crossing, so the shipped cost is one
     compare on a branch the frame reaches at the level's edge. */
  LG_ROWCROSS = 16, LG_ROWWARM = 17,
  /* #375 THE COLLAR PAIR, and it is the row that makes "both copies carry the rule" a measurement. The
     collar is the one-cell band just OUTSIDE the level's outline: off the grid, but with at least one
     bilinear tap still on it (offMapClear false). It is the only place the off-map rule can be seen to
     do anything at all - a whole cell further out every tap reads 0 and both copies must deliver ambient,
     which LG_OFFMAX/LG_ROWOFFMAX already gate. For each copy: N collar sites RUN, and the LARGEST light
     above ambient that copy delivered at one. The assertion is the AGREEMENT between the two maxima, not
     either value: the deferred copy sampling the field while the row copy pays bare ambient is exactly the
     build PR #453 shipped, and it is a frame with the level's outline still drawn in it. */
  LG_DEFCW = 18, LG_DEFCWN = 19, LG_ROWCW = 20, LG_ROWCWN = 21, LG_NTOT = 22;
let G_TRI = false, G_GRIT = 0;                                  // derived from QUAL.rast
/* #164: altitude reached the geometry and no pixels. A seam at the CREASE of every step the render
   ray crosses - the foot darkened, the far lip lifted - is the one cue that survives a dark room, so
   it is a MULTIPLY on composited pixels, not an additive term the AMB floor sinks. World-scaled, so
   it stays SEAMW metres wide at any depth, and narrow, so it is an edge and not a shade. */
let SEAM = 1, SEAMD = 0.62, SEAMU = 0.13, SEAMW = 0.16, SEAMC = 0.22;
/* #466: a level's ONE deliberate accent, painted on the exposed edge of a floor slab. Two numbers, and
   both are geometry of the PAINT, not a look: RISER_ACC_H is how far down the slab's side the paint runs
   (world metres below the lip) and RISER_ACC_F is the fraction of that band which is the feather rather
   than solid colour - the top of the band is the lip itself, which is a hard edge, and its bottom is a
   paint line, which at 16 m is a sub-pixel edge and would sparkle if it were hard too.
   The colour lives on the LEVEL (js/20_level.js `accent`), not here, so `accC` below is null on a level
   that authors none and the term costs a falsy check. Tune the height by looking at `view.js scene 1 0`;
   the dose it must land in is on issue #466.
   #669 THE FOOT OF A WALL. A SLAB LIP IS NOT THE ONLY EDGE A DEALT FRAME CONTAINS. Measured on the pinned
   deal, an authored `accent` painted ZERO pixels at the arrival seat of ARCHIVE SUBLEVEL and ABATOIR CORE
   (A/B of `scene 0 0` / `scene 2 0`, accent vs accent-null, four cameras each, byte-identical): those
   seats look at flat deck meeting a wall, so the riser branch never runs and the level's one deliberate
   accent was invisible exactly where the player forms their first impression of the sector. RING
   TRANSPORT - the sector that reads - moves 26,300 px at its own seat. The edge the ARCHIVE and ABATOIR
   frames DO contain is the deck-to-wall junction, which is the same object as a slab lip in everything
   but geometry: it is where the walkable surface stops. So an accent now also paints a KERB at the foot
   of an ordinary wall face, over the same authored colour and the same albedo path. It is deliberately
   NOT the same shape as a lip: shorter (RISER_ACC_B against RISER_ACC_H) and feathered at its TOP rather
   than at its bottom, because a lip is read from above - the paint sits under the edge you can walk off -
   and a kerb is read from the deck it is painted on. That keeps "slab edge" and "wall base" two different
   looks, which is the legibility #669's acceptance asks for. A level that authors no accent (THE STACK,
   and every MAP with no level) pays one extra falsy test per wall pixel and is byte-identical. */
let RISER_ACC_H = 0.12, RISER_ACC_F = 0.45, RISER_ACC_B = 0.09;
/* #669 TAKE TWO: THE SAME PAINT, ON A SURFACE THE EYE SWEEPS. The lip and the kerb above are both on
   VERTICAL faces - 0.12 m down a slab side, 0.09 m up a wall foot - and reading the four arrival seats
   said what that buys: the mark exists, it is thin, and where a lip turns away the sector has no second
   thought at all (issue #669, the 2026-11-06 and 11-07 notes). The legible sector is THE STACK, whose
   accent is a warm CRATE with a TOP the eye crosses as it scans the deck. So an authored accent now also
   paints the deck's own top face where the walkable surface STOPS: a stripe of ACC_DECK_W metres lying
   flat on the floor against every boundary that ends it - a wall, a cliff, a lip you can walk off - and
   NOT against a step or a ladder you simply climb on, which is where the deck carries on.
   Which boundaries end it is not re-derived here: it is the two bits `linkBoundaries` already writes per
   directed side from the stored kind (#633) - VB_BLOCK (a wall, a rise you cannot climb) and VB_FACE on a
   non-climb (the side of a slab, a drop face). So the mark keys off the same census the walker and the
   riser pass key off, and a flat interior cell pays one byte read and nothing else.
   `DECKACC` is the A/B: 0 is #719's frame, byte for byte. The term is an ALBEDO on the texel, ahead of
   the light multiply (as the riser accent and the soffit material are), so it cannot out-light a room,
   it is fogged like everything else, and it writes no light anywhere. The colour is the level's authored
   `accent` (js/20_level.js): the one accent #466 budgets, spent on one more surface, not a second accent.
   A level that authors none - THE STACK, and every MAP with no level - pays one falsy test per floor
   pixel and is byte-identical. */
let DECKACC = 1, ACC_DECK_W = 0.14, ACC_DECK_K = 0.9;
const ACC_DECK_I = 1 / ACC_DECK_W;
/* #669 TAKE THREE: THE MARK MUST BE A MARK, NOT A SHADE.
   `ACC_DECK_L` used to be 0.97 and sat in a clause that only fired when the blended texel came out
   BRIGHTER than the deck, so the delivered mark was pinned at +3 % of its own surface - the stripe
   disagreed with the deck in HUE and in almost nothing else. Measured at the three generated seats
   with the shipped A/B (`DECKACC` 0 against 1, same tree, `scene <lvl> 0`): 2,152 / 16,712 / 2,460 px
   of mark, delivered luma step against the same pixels unmarked of +0.30 / +1.32 / +4.05. A mark the
   eye can only find by its hue is what #669 calls a shade, and criterion 1 of the remainder asks for
   a STEP off the mean of the surface it is painted on.
   So the renormalise is now a TARGET, not a ceiling: the mark's albedo luma is placed at
   `ACC_DECK_L` x the deck texel's own albedo luma, BELOW it, and the mark keeps the authored hue.
   The direction is the whole decision - darker, never brighter - because criterion 3 says nothing may
   get brighter on the way, and a step DOWN cannot raise a seeded median or a `surface` ORDER row. It
   stays an ALBEDO ahead of the light multiply, so the step is a fraction of the surface's own albedo
   and a dark texel cannot be painted into a light source. `ACC_DECK_MIN` is the floor that keeps that
   true on a texel the light has already left: below it the target stops tracking the texel and holds,
   so the mark never goes to black, which would be grime and not paint (issue #669, 2026-11-07 note,
   criterion 2). THE STACK authors no accent and is byte-identical; `DECKACC = 0` is still the A/B. */
const ACC_DECK_L = 0.80;               // the mark sits 20 % under the deck texel's own albedo luma
const ACC_DECK_MIN = 28;               // albedo-luma floor on the target, so a dark texel is not painted black
/* #421 THE NOISING ON THE EDGE OF A FLOOR ABOVE YOU. The underside of a slab now wears plate, joists and a
   shadow gap (`SLAB_ALB` below, `buildCeilSlab` in js/20_level.js), and a review of the delivered frames
   still found a full-width near-black band under it: the slab's own SIDE, seen from the room beneath it.
   Every multiplier in this pass is helpless there - a riser is denied `WALLB` (the line below that reads
   `riser ? 0 : WALLB`), so in a room with nothing lit the face is ambient-only and the seam and accent
   terms, which are MULTIPLIES, darken black into blacker. The edge that tells you where the deck above
   stops - the thing you need in order to know what you can shoot over - was therefore the darkest line in
   the frame. #353's own body asked for exactly this and never got an issue: "a lamp / lit riser edge on
   the upper band, so the mezzanine reads as a floor rather than a silhouette".
   It is a NOISING, not a lamp: the top LIP_H metres of the face are blended toward the colour a machined
   edge catches, and the blend happens AFTER the light term, so it is light-exempt the way an emissive
   texel is (compare the wall body's own emissive return) and stays fogged like everything else. That is
   the whole design: it cannot be out-lit by a dark room, because it is not lit at all, and it cannot
   out-light the deck over your head either, because it is a 16 cm strip on the vertical face under it and
   adds no light to any cell - `surface`'s ORDER rows, which compare the CEILING band with the FLOOR band,
   cannot see it. #410's cap on the vault lift is untouched and no light field is written.
   WHICH faces, by reading, not by re-deriving: `riser` (the stop is the side of a floor slab, not a wall),
   `rz1 > rzn` (the face's TOP is the far floor and it stands above the floor the ray came from, so it is a
   step UP into a storey - a drop face seen from above has `rz1 === rzn` and keeps its crease, which #517
   rules for), and `!stepFace` - the stored kind (#633) has to not read EK_STEP, so the treads of a flight,
   which #515 gave their own orientation term, are not each crowned with a nosing. A ladder or a ramp link
   makes a climb EK_STEP at both ends (js/20_level.js:384), so those are out too. Flat levels pay one
   `y <= lipY` compare against -1 per wall pixel and draw nothing, exactly like the accent above; a level
   with no raised band never sets `lipY`. `SLABLIP = 0` is the A/B that puts the old picture back. */
let SLABLIP = 1;
const LIP_H = 0.16, LIP_F = 0.5, LIP_K = 0.52, LIP_R = 168, LIP_G = 176, LIP_B = 190;
/* #515 THE STEP FACE IS NOT THE TREAD. A flight that draws every one of its faces can still read as one
   low band with a hard top edge, because the light field is ONE VALUE PER COLUMN taken at a band and it
   says nothing about which way the surface points: a 0.25 m riser and the tread above it are joined by
   the same lamp and delivered the same luma, so the eye gets a kerb with a shadow behind it rather than a
   climb (#515's judgement frame, docs/reviews/515-stair-seat-read.md).
   The term is an ORIENTATION term, not a second light source — the architecture rule (one value per
   column, no lightmap) stays. The field this game delivers comes down from lamps above the floor band, so
   a horizontal up-facing tread catches it and a vertical face standing in it catches less of it. Every
   other face already carries that asymmetry: the `(side === 1 ? 0.78 : 1)` axis term below is the same
   argument applied to a wall's facing. A step face carried nothing, because on a stair the two surfaces
   are 25 cm apart and IN the frame together — a wall's axis bias is a whole-room effect and never shows
   up beside the surface it is being compared to.
   It is paid on the STEP face only — the boundary's stored kind (#633) has to read EK_STEP — so a drop
   face, a cliff face and every wall in the game are byte-identical, and so is every flat level (`
   MAP.steps` is 0, so the step branch runs nowhere). A ladder or an authored ramp link is EK_STEP too but
   carries no VB_FACE, so it has no face to shade and stays where it was.
   STEP_LT is the multiply, and it is small on purpose: the separation is an EDGE between two surfaces 25 cm
   apart, and a big dose turns the flight into a zebra, which is the same defect louder. `DEV.set('stepface',
   0)` is the A/B — it is the same frame with the term off, and `view.js bands`' STEP FACE row is measured
   against that control rather than against a taste threshold. */
let STEP_LT = 0.62;
/* #369 THE CEILING JUNCTION, and it is a BAND, not a bulk value.

   `surface`'s SEAM row measures, per column, the eight ceiling rows just above the row where the
   wall's top edge stops being material - the junction - against the eight rows of face just under
   it. Two sectors fail that measurement on both of the poses that can answer it: ARCHIVE SUBLEVEL
   reads -7.4 (the ROOF is the brighter of the two) and RING TRANSPORT -2.5, i.e. the wall runs up
   and becomes the roof with no edge between them, so the frame cannot say where the room ends.

   The two fixes that would move that number without touching this row are both rejected on
   measurement. A global ceiling multiplier is the knob #495 is moving right now, so the two would
   trade the same luma through one term and the ceiling's BULK value is what made THE STACK's vault
   the loudest region in its frame (#369 as filed). And a level's base light cannot buy it either:
   `exposure` has ARCHIVE and RING pinned at one of its two anchors on every level that has been
   tried there. What is left is locality. The row is a JUNCTION problem, so the term is a band at
   the junction: the ceiling's own side of the wall->ceiling edge is darkened, world-scaled through
   the same `hpx` the face's own shading uses so the band keeps its metres at any depth, fading up
   the ceiling plane to nothing. Away from a wall, and on the face itself, no pixel moves, so the
   roof is still the surface #495 lights and this spends none of that.

   `ds > 0` skips a junction that is off the top of the frame (the band would run into unwritten
   rows); `!riser` skips a slab side, whose top edge is somebody's FLOOR and is already treated by
   the lip creases above; `perp < FARB` skips a junction the far wash has already dissolved, where
   a band would be the hard edge #19 is about rather than an edge in a surface.

   The fourth clause is `MAP.steps`, the same flag #100 puts on the riser branch and #170 on the
   ground step queue, and it is what keeps a FLAT frame byte-identical. A one-unit level has a
   wall->ceiling junction in it too - the face runs up to a ceiling at 1.0 - so without the flag this
   band paints the flat world as well and every flat-parity digest in `flatparity` goes stale for a
   term that is supposed to be about altitude. `surface`'s SEAM row is a VERTICALITY measurement: it
   asks where the room stops and the roof starts, and in a world with one height there is no such
   line to find. Flag at 0 the pass pays one test per drawn column and paints what it painted before. */
/* #369 take thirteen: CSEAMA is the LUMA the corner leaves between the roof and the face it lands on,
   and it is the term's OTHER HALF. CSEAMD is a multiply, and #385 already recorded what that costs:
   "a multiply is scale-invariant", so it takes 34% off a roof that reads 30 luma and 34% off one that
   reads 90 and the STEP it leaves differs by 20 luma between two rooms that are drawn the same way.
   That is why `surface`'s SEAM row is known-failing on the ARCHIVE/RING/STACK poses and green on every
   ABATOIR pose with the identical term: on the failing columns the roof does not merely fail to be dark
   enough, it reads BRIGHTER than the face below it (gap -15 to -25 at the tenth percentile), and a fixed
   percentage cannot cross a signed inversion without a smudge. So the corner now also carries an absolute
   bound: the roof within the band may not out-light the face it lands on by more than CSEAMA luma, and
   where it does the band takes it down to that face's luma minus CSEAMA and stops there. It is not a
   dimmer - it cannot darken a roof that already sits at least CSEAMA below the wall it meets, it cannot
   paint black (floor of 0.3), and it eases out over the same ramp as the crease, so past the corner the
   roof keeps its own light and the vault lift that keeps it off black (#495). Where the roof already
   reads at or below the face, `bnd` is 1 and the column pays byte-identical arithmetic: every camU pose,
   and most of ABATOIR CORE, are in that case and do not move. */
let CSEAM = 1, CSEAMD = 0.34, CSEAMW = 0.6, CSEAMA = 18, CSEAMC = 8;
/* #385: the crease's ABSOLUTE half, and it is AUTHORED content, not a global.

   A multiply is scale-invariant: `kk` takes 84% off a lip row whether the deck it sits on reads 37
   luma or 77, so in luminance the edge is 6 units on one and 13 on the other. That is why THE STACK's
   down-step into its pit is quiet while every generated level's lip reads: the authored level authors
   `lamps: 0` (js/20_level.js), so the deck this lip is scored on is the darkest in the game. Deepening
   SEAMD globally was measured and declined - it hardens the three lips that already read and re-keys
   their recorded frames to buy one authored row (issue #385). What a dark room needs is an edge in
   LUMAS, not another fraction.

   `stepEdge` is that: a per-level absolute subtraction in luma units, applied to the same rows the
   multiply already touches (so the band's WIDTH and its locality are unchanged), and faded by the
   luminance of the DECK the eye stands on at that lip - read off the composited floor pixel just under
   the band, not off the crease row itself, because the crease row is dark by construction on every lip
   and would switch this term on everywhere. Above `SEAMK` deck luma the fade is 0 and the pixel is the
   byte it always was; a level that authors nothing gets 0 and moves nothing.

   The fade keys on the deck and not on the crease pixel on purpose, and `bands`' L3 walk lip (deck 77,
   same level, same renderer, authored value live) is the control that proves it: that lip is byte-for-byte
   what it was while the dark one three cells away is not. */
let SEAMA = 0;
/* #515: the TREAD NOSING, and it is a ground-pass term, not a face term.

   A staircase was in the grid, walkable, counted by the census, and the frame drew no part of it: the wall
   march stops a column at the FIRST boundary whose face covers screen rows, so one riser per column is a
   construction, and every tread behind it is a ground-pixel plane solve with no edge in it. Dose on the
   face term moved nothing at 6.5 m and 9.5 m because there was only ever one face to dose (#515).

   So the edge is painted where the treads are painted. The ground pass already tests one cell crossing per
   pixel, and the stored directed kind at that crossing already says `EK_STEP`; the event is the crossing,
   not a re-derived height test, and a flattened flight has no `EK_STEP` up-crossing to key to, which is the
   control. It fires only where the far floor is HIGHER than the near floor, so a pit's lip and a deck's
   drop keep the crease they already have and no pixel ends up with two dark lines.

   The band is ROW-space, not world-space, and that is the whole design: a step edge perpendicular to the
   view projects to a horizontal line, so a band of fixed WORLD width is ~2 rows at 2 m and a third of a
   row at 9.5 m, and the read would exist only at arm's length. Depth maps to rows by
   `row - hz = (eyeZ - plane) * BH / depth`, so the rows just behind the nosing are the `STEPROW` rows
   above the row it projects to - a band of CONSTANT SCREEN thickness, which is what makes the flight
   countable at 9.5 m as well as at 2 m. `STEPROW` is a global so a probe can A/B it.

   `STEPAMT` is lumas, not a fraction, for #385's reason: a multiply is scale-invariant and a stairwell is
   exactly where these levels author no lamp. It reads the rail that exists for this (`MAP.stepEdge` ->
   `SEAMA`) and falls back to `STEPDEF` on a level that authors nothing, which is every generated level and
   THE STACK - on those the crease term itself is faded out, so this term would be dead on the acceptance
   seats if it inherited a 0. */
let STEPROW = 4, STEPAMT = 0, STEPDEF = 12;
/* #413: which cells have a fitting hung over them, read once a frame alongside the other per-level
   surface terms. null whenever the level was built with the fittings suppressed (LAMPS=off), which is
   what keeps that counterfactual byte-identical - the ceiling pass pays one null test and stops. */
let CF_FIX = null;
const SEAMK = 0.45;                             // deck LIGHT at which the absolute term has faded out
/* #517 (THE MARK'S STRENGTH ON A BRIGHT DECK): the ABSOLUTE half's FLOOR, in lumas, and it is
   light-INDEPENDENT - the one thing `SEAMA`'s fade is not.

   `SEAMA` pays a dark deck what a multiply cannot buy there (#385), and it fades to zero as the deck's
   light reaches `SEAMK`. That fade is the right shape for the room it was bought for and the wrong shape
   for the one #517 left behind: a step DOWN seen from above keeps no face at all, so its lip carries only
   the eye-side crease, whose mark is a multiply on rows the deck owns - and a multiply is scale-free, so
   its CONTRAST is whatever the ramp happens to be at the row the crease reaches, and nothing about it
   grows when the surface it sits on gets brighter. Measured at THE STACK's face lip, 43% against the 45%
   bar, with the mark's own depth unchanged at 19.5 px-lum (`view.js bands`, one tree: main measures 21.8
   at the same lip, so the mark did not thin - the ramp did).

   A floor under the absolute half is the mechanism #385 already ships and #515 already trusted for the
   tread nosing (`STEPAMT` is lumas, not a fraction, "for #385's reason"): an edge in lumas, applied to
   exactly the rows the multiply already touches, so the band's WIDTH, its locality and its far share are
   untouched and only its depth on a bright surface moves. It is a FLOOR and not a dose - `ab` is taken
   from the authored term whenever that term is already deeper, so a dark deck is byte-identical, and it
   runs only where `dir > 0`, i.e. the crease that runs DOWN the deck's own rows at a step seen from
   above; a step UP and a flat level run no new arithmetic at all. */
const SEAMABS = 6;                              // lumas: the crease's absolute floor on a step DOWN seen from above
/* #941: the crease's DARK FLOOR, in lumas, and it is the floor under the OTHER half. `SEAMABS` is a floor
   on how much the crease may TAKE; this is a floor on how much light the crease may LEAVE. A multiply is
   scale-free (#385's own sentence), so on a far face the march already left at rgb 4,8,9 the lip row's 16%
   delivers rgb 0,1,1 - a hole, not a shaded surface - and it does so on the rows anchored to the boundary
   the march stopped at, which is why the shipped picture reads as a staircase of holes along a storey's far
   edge rather than as a dark edge (#941, three deployed seats). It is scoped to the pixels the crease would
   otherwise take below it, so a lip row the term already left at or above the floor is byte-identical, a
   flat column runs no new arithmetic at all, and the frame cannot get brighter: this raises nothing above
   the light the surface arrived with. The value is the generator's own dark floor stated in lumas (a deck
   below `OWN_MIN` is "not a floor that is actually LIT", js/20_level.js:4246) read at the frame's own
   black census (`tools/view.js stats`'s dark bar is luma 6), and it sits below every lit lip that
   `surface`'s SEAM rows and `bands`' seam rows measure, so those rows are measuring the same ink as before. */
const SEAMNK = 8;
/* #178: contact shadow. A rim ADDS to the body, and the rig raster is multiplied by scene light at
   composite, so an additive rim is weakest in the dark rooms that need separation most - AMB 0.19
   floors it. This SUBTRACTS from the world a body occludes instead: a short radial falloff on the
   floor of the body's own BAND, and a band on any face inside the same contact disc. A MULTIPLY on
   lit pixels (the seam's mechanism at seamCrease), so it darkens whatever is there instead of
   competing with a light constant. It paints pixels and NEVER writes zbuf - a shadow is not an
   occluder (#163/#170).

   #18's retune: the first version was a DISC of e.r + 0.30 m plus a band up the whole height of the
   body, and on the coverage-rule oracle that reads as a separation COST, not a cue - a darkened wall
   behind a dark body lowers edge dL (cam 0 50 -> 46, cam 2 29 -> 25) and every darkened world pixel is
   counted as leak. So the term is now a PATCH at the contact line: the radius is pulled 10 cm INSIDE
   the body's own collision radius (so the patch cannot darken a world pixel outside the footprint the
   silhouette already occupies), the falloff exponent is raised so the VISIBLE edge sits at 0.89 R
   rather than 0.95 R (D*t^F falls under 1/255 at t = (1/(255*D))^(1/F) = 0.2106, so the edge is at
   sqrt(1-t) R = 0.888 R: R = 0.32 m for a grunt, visible to 0.28 m, inside its 0.42 m footprint), and
   the face term is confined to a band as tall as the patch
   is wide, zero above it, instead of keeping 75% of the term to the crown.
   #18 again, the BODY half. The prop half shipped at SHADOW_PR +0.18 (#511) and moved a crate's band
   outside its own face; the body's own patch was left as #178 authored it, and a body still floats.
   Widening R was tried and is NOT shippable at this increment: with the ink otherwise unchanged, R -0.10
   -> +0.05 reads a leak census of 453/1103/469 px against the caps 302/851/304 (1.3-1.7x the sanctioned
   area, and the rows go red), because a grounding RING is ground px outside the silhouette by construction
   and that cap is sized by the silhouette - re-deriving it from the caster's own annulus is its own
   increment and is named as the remaining work on #18. What IS shippable is moving the same world
   footprint OUT FROM UNDER THE TORSO and into the annulus the eye can reach: t^3 spends most of its ink
   at the disc's centre, which a body standing on it occludes, and only a remainder survives out at the
   visible edge. t^2 is flatter, so at the same VISIBLE reach (D*t^F falls under the probe's 4-luma
   counting threshold at t = (4/(255 D))^(1/F), so the edge sits at R*sqrt(1-t): 0.816 R = 0.261 m for a
   grunt before, 0.909 R = 0.254 m now - the footprint did NOT grow) the surviving ink is 25-28 % deeper
   on every sector, which is the number that reads as a base. MEASURED depth of the band the census
   counts (mean luminance removed from the ground px outside the silhouette, `contrast`'s own patch rows,
   4 levels x 3 cameras, SEED 12345):
     LVL 0  10.4 / 8.5 / 11.6  ->  13.0 / 10.6 / 14.8      LVL 1   8.8 / 8.0 / 10.7 -> 10.7 / 9.7 / 13.2
     LVL 2  13.5 / -   / 15.8  ->  17.2 / -   / 19.9      LVL 3  16.3 / 14.6 / 15.6 -> 20.8 / 18.6 / 20.2
   and the COST side moved by ~5 % of the sanctioned area, never past it (L0 leak 183/400/184 -> 194/446/
   191 px against caps 302/851/304; no threshold in tools/view.js was touched by this change). R is pulled
   4 cm IN for exactly that reason: flattening F grows the painted area, and pulling R in is what keeps
   the census where it was. A flatter falloff is also what a contact zone looks like - a hard t^3 core
   inside a soft outer skirt reads as a decal with a dark rim, not as weight. F = 2 lands on the term's
   own t*t fast path in both ground copies and the wall loop, so this spends no raster budget.
   #18 THIRD TAKE - the ink moves OUT. The two previous takes both kept the disc inside the caster
   (R -0.10 then -0.14) because the coverage oracle counts a world pixel a body did not paint as LEAK,
   and a grounding RING is ground px outside the silhouette by construction. The census, not the shape,
   was the bind: `contrast` now attributes a leak pixel to the caster whose OWN contact term paints it
   (the pixel's darkness disappears when SHADOW goes to 0 with the bodies still in frame), so the ink
   can live where the eye reaches it. SHADOW_R is therefore +0.16 m OUTSIDE the collision radius - the
   same direction the prop half shipped at +0.18 (#511) - and SHADOW_D is cut 0.52 -> 0.34 so the extra
   area costs less extra black than the disc did: D*pi*R^2/(F+1) per grunt goes 0.043 -> 0.106 while
   the VISIBLE band (D*t^F above the 4-luma counting threshold) moves from 0.254 m, inside a 0.42 m
   footprint the body occludes, to 0.514 m, i.e. 0.09 m of contact zone outside the feet.
   SHADOW_R is metres added to a body's collision radius to get the patch radius (negative = the patch
   stops inside the footprint);
   SHADOW_ZT is how far a floor pixel's plane may be from the body's feet plane and still take the
   term (bands are quantized, so this is a band test, not a soft falloff - it is what stops the patch
   painting a floor the body is not standing on, across a lip or a pit edge);
   SHADOW_F is the falloff exponent in t = 1-(d/R)^2, 1 being a flat-topped disc and 3 a tight core;
   SHADOW_ZF is how much of the term is left at the TOP of that contact band on a face (above it,
   nothing). */
let SHADOW = 1, SHADOW_D = 0.34, SHADOW_R = 0.16, SHADOW_ZT = 0.02, SHADOW_F = 2,
    SHADOW_ZF = 0.25, SHADOW_FAR = 18;
/* #18 FOURTH TAKE - the cue must survive RANGE. The annulus above is authored in METRES, so its screen
   footprint shrinks with the square of range: the 0.09 m of contact zone #569 shipped is ~7 px of deck at
   2.5 m and under 1 px at 12 m, which is why the same term that reads as weight at arm's length reads as
   nothing at the range a fight starts (the issue's own frames: a body 56.6 luma against a wall 55.3, deck
   at the feet flat with the deck everywhere else). SHADOW_RD is the range up to which the authored radius
   is used UNCHANGED - inside it the term is byte-identical to #569, so every pose the harness already
   measures (contrast places bodies at 1.2-3.5 m) measures the same pixels it measured before; SHADOW_RG is
   metres of radius ADDED per metre of range past that, applied linearly and continuously so a body walking
   outward cannot pop. It is a stylisation and it is stated as one: a real contact shadow keeps its world
   size and simply stops being resolvable. What this term has to do is separate a hostile from his
   background, and the geometry says a fixed-metre annulus stops being visible long before the body does.
   The growth is bounded by the coverage census, not by taste: the band-to-silhouette ratio of a
   world-fixed annulus goes as 1/d, so a radius that grows linearly makes that ratio grow as ~d, and
   `contrast`'s BANDCEIL (0.60 x the body's own mask px) permits roughly 1.1 m of patch radius at 12 m and
   1.25 m at 16 m. SHADOW_RG 0.045 puts 0.94 m at 12 m and 1.12 m at 16 m, i.e. ~70 % of the sanctioned
   annulus, and the new far-band rows in that probe are the row that fails if it is spread past that.
   PROPS TAKE THE SAME MECHANISM, sized on their own yardstick (#18 sixth take, then #353 EIGHTH TAKE,
   applied in the prop loop below against the prop's own distance): the acceptance says the cue has to hold
   for a crate as well, and a crate authored in metres collapsed to a pixel or two at exactly the ranges a
   fight starts. `props` still gates a prop's patch on its OWN silhouette ratio, and the near-field patch a
   prop casts inside SHADOW_RD is unchanged by this.
   #353 EIGHTH TAKE - THE GROWTH IS PER CASTER. One constant sized the two casters together, and the two
   censuses that price it are sized differently: a body's far-band row measures his ink against a disc
   ~0.58 m wide, a crate's against a footprint of 0.16-0.27 m, so a growth that keeps a MAN's cue visible at
   16 m spreads a CRATE's over several times its own width and `props`' aimed-not-spread rows call that a
   smudge. ABATOIR CORE's re-dealt seat (this branch) puts the arrival fight out at 16 m on a deck the
   generator raised, and at the shared 0.045 m/m his contact ink there collapses to 6 px of deck against the
   8 px floor `contrast` prices - `main` reads 39 px on a sector whose seat is unchanged. The constant is
   therefore split: SHADOW_RG is the BODY's growth, SHADOW_PRG the PROP's, and the shipped 0.045 is kept for
   the crate, which is the value every prop row was measured at. The body's is 0.07 m/m, which puts 1.51 m of
   disc radius at 16 m against the 1.6x spread bar `contrast` measures it with (it reads x0.68 there, 0 stray
   px) and clears that row's 8 px floor at 17 px. It is still the same linear, continuous, pop-free growth
   and the same single mechanism; only its size is now carried per caster, which is what the two rows' own
   denominators ask for. */
let SHADOW_RD = 4, SHADOW_RG = 0.07, SHADOW_PRG = 0.045;
/* #371 item 3: the same term, on a PROP. A crate's lower edge used to be as bright as its upper edge,
   because nothing said where the crate meets the floor. This is not a new mechanism - it registers the
   prop in the SAME grid #178 built, so both ground copies and the wall loop darkening happens once per
   pixel for a body AND a prop, and a prop that leaves the frame's radius costs the loop nothing.
   The radius differs from a body's on purpose. SHADOW_R pulls a BODY's patch inside its own collision
   radius because a body's collision radius is a circle the silhouette always covers; a prop's footprint
   (`MESH.foot`) is the radius to the CORNER of a box, so a patch pulled inside it would sit under the
   crate's inscribed circle and be hidden by the crate itself at eye height. SHADOW_PR is measured in
   the other direction, and #18 moved it a long way in that direction: the crate's authored box is
   0.375*0.72 = 0.19 m to its FACE against 0.27 m to its corner, so the shipped +0.04 put the patch's
   VISIBLE edge (D*t^F falls under 1/255 at t = 0.2106, so the edge sits at 0.888 R) at 0.888*0.31 =
   0.275 m - flush with the corner, a few centimetres of skirt past a face that is already 8 cm inside
   it. At the engagement ranges that is 1-2 screen px of darkening and the crate reads as a decal on
   the deck: its lower edge is as bright as its top edge. +0.18 puts the visible edge at 0.888*0.45 =
   0.40 m, i.e. 0.21 m of contact band OUTSIDE the face, which is what a contact zone is. The ink
   doubles (D*pi*R^2/(F+1): 0.032 -> 0.067) and it is the same ink spread over an annulus the eye can
   actually see instead of a disc under the crate. MEASURED cost, `props` probe at its two gated seats:
   ground pixels darkened outside the silhouette 137/174 -> 456/559 px, i.e. 1.6-2.6% -> 6.4% of the
   prop's own silhouette px, against the row's own HALOMAX 0.30 - 4.7x of headroom left before the row
   calls it a halo rather than a contact zone. `contrast`'s leak census does not move AT ALL (183/400/
   184 px at cam 0/1/2, byte-identical to main) because that oracle's control render removes BODIES and
   leaves the props in both arms, so a prop's patch cancels in its own diff: the prop half of #18 costs
   the coverage oracle nothing, and the cap is untouched by this increment. The BODY half is what the
   cap binds, and it is the work still open on #18.
   SHADOW_PROP 0 is the A/B the `props` probe's patch row runs against - one assignment, no rebuild.
   THE FALLOFF IS PER CASTER, NOT GLOBAL. #18's body retune started as one edit to the shared
   `t^SHADOW_F * SHADOW_D` expression and that expression grounds PROPS too - both casters are entries
   of the same grid and `shadowFloor` answers one term for both - so flattening it repainted a crate's,
   a barrel's and a lamp's contact band as a side effect. That is a gate failure, not a free bonus:
   `node tools/view.js props` measures a prop's own silhouette from a frame-difference mask, and once
   the deck further below the barrel darkens too the mask contains deck and the row is no longer
   measuring only the prop. So a disc carries its OWN exponent and dwell (SH_FX / SH_FW, written where
   the disc is registered), the body pair is SHADOW_F / SHADOW_D and the prop pair is SHADOW_PF /
   SHADOW_PD, and the prop pair is at main's values (3 / 0.42) so a crate grounds exactly the shadow
   that shipped. The expression is evaluated in the SAME SHAPE as before - `f === 2 ? t*t : pow(t,f)`
   times the entry's dwell - so a prop's pixels are not merely close to main's, they run the identical
   arithmetic. A body on the t*t fast path is cheaper than main was; a prop still pays Math.pow, which
   is what main paid for every entry. */
let SHADOW_PROP = 1, SHADOW_PR = 0.18, SHADOW_PF = 3, SHADOW_PD = 0.42;
/* The wall bilinear fetch is inlined at its one call site below rather than factored into a
   function that writes its result into a scratch array: a module-global typed-array out-param
   blocks V8 inlining and register allocation, and the same code inlined measured 21 -> 12 ms
   near a wall. It is inlined here and nowhere else, so the pass that keeps the registers is this
   one, and any new caller must inline it too rather than reach for a shared helper. */
// viewmodel spring state: sway lag, previous look angle, eject timing
const VM = { vy: 0, ang: 0, lag: 0, now: 0, t: 0 };

/* ---- the room's exposure term (#377) ------------------------------------------
   The bloom pass this branch replaces was doing two jobs: it was a glow, which the bright pass now
   does properly, and it was an EXPOSURE, which nothing else in the pipeline does. With the veil gone
   the composited medians fall to 48.7 / 54.0 / 47.8 / 60.3 against the documented 60-100 window
   (measured on main with the composite call disabled, so it is the room and not the pass), which is
   a frame you cannot see into: at a median of 49 a hostile standing in a lit doorway is a rumour
   until it shoots. This is the light the pass was supplying, put back as one term on the room.

   The term is a SHOULDered BLACK-POINT LIFT: below luma EXPOSE_T it is v' = v*(1 - A/T) + A - a
   black-point lift that moves shadows far more than highlights, the exact opposite of the
   clipped-contrast pass it replaces, which added the same +107 to a lamp core and to the floor under it
   - and at or above EXPOSE_T it is the identity. At A = 22, T = 200 a pixel at 40 gains 19, a pixel at
   150 gains 6, and a pixel at 200 or above gains nothing at all. What it costs, stated: on the lifted
   range it gives up A/T = 11% of the contrast slope, a tenth of what the removed pass was taking off
   the top, and it is flat above 200, so the top of the range stops compressing instead of compressing.

   One constant for all four levels - no per-level table, because applied to the measured pass-off
   medians it predicts 66 / 71 / 65 / 77, all inside the window - and it is weighted toward dark pixels,
   which is where the darkest dealt layouts (#149's tail) actually are. It is NOT a lamp-coverage fix
   and does not close #199.

   Three properties this term must keep, because of how this repo has been bitten:
   - it is TWO COMPOSITED FILLS (`multiply` by flat 255-A, then `lighter` with flat A), so it is the
     same picture on a browser with no `ctx.filter`. A filter-only path would give that browser a game
     two stops darker than every other one - the `canFilter` defect the bright pass just removed.
   - it is a CONSTANT. No per-frame statistic, nothing derived from the frame's own mean: a
     frame-adaptive exposure pumps as the player walks between rooms and breaks the seeded determinism
     every probe in the roster depends on.
   - it is applied to the ROOM, after the grade composite and before the bright pass, the lamp glow,
     the particles and the HUD (renderOverlay). drawBloom reads the raster buffer, not the display
     canvas, so a lift here can never push a floor over the bright pass's knee. That ordering is what
     makes it safe, and it stops being safe if the term moves below the raster.
   DEV.set('expose', 0) is the A/B: the term off, everything else identical. */
const EXPOSE_A = 22;             // the black point: added luma at v = 0, and 0 at v = EXPOSE_T
const EXPOSE_T = 200;            // the shoulder: at or above this luma the term is the identity
/* EXPOSE_TOP is where the term ENDS the delivered range, and it is the same luma as BLOOM_CLIP - the
   clipping line #377 counts, the value above which the frame carries white instead of a level. The two
   are written separately because `const` at file scope cannot forward-reference BLOOM_CLIP (it is declared
   2,200 lines further down, below the raster passes that do not need it); if one moves, move the other.

   WHY THE ROOM NEEDS A TOP AT ALL. The two previous #377 increments bounded the two POST terms - the
   bright pass got a threshold and a headroom slope, this term got a shoulder under the line - and
   THE STACK still delivers 1.85 % of one lamp-seat frame above 224 with the bloom pass switched off
   (2.07 % at ULTRA), because that light is in the ROOM: a lamp pool on a pale deck has nothing above
   EXPOSE_T stopping it, and neither `lighter` nor the grade clamps. The frame is not over-bright,
   it is over the showable range: every one of those pixels is white, and white is why the slab face
   and the floor pool read as one flat sheet. A top on this term folds the 200-255 range into
   200-EXPOSE_TOP, which puts the gradient back in the band the gate counts.

   It is the exact mirror of the lift: the lift is `lighten` (a per-channel MAX) against a line that
   runs ABOVE v below EXPOSE_T, and this is `darken` (a per-channel MIN) against a line that runs
   BELOW v above EXPOSE_T. Both lines cross v at the same luma, so the delivered curve is one
   continuous piece with one pivot: shadows lifted, highlights folded, nothing at all changed within
   a luma of EXPOSE_T. `DEV.set('shoulder', 0)` is the A/B. */
const EXPOSE_TOP = 224;
let SHOULDER = 1;
/* `crisp` is the tier's own statement about THE LAST MILE - how the raster reaches the window - and
   it is #784: 1 = hard texels, drawn small and enlarged with no filter; 0 = the buffer is raised and
   the filter stays. Until #784 the look was not stated anywhere: it was `q.res > 0.4` at
   js/40_render.js:504, so BALANCED (res 0.47, a 2.13x enlargement at a 620-row window) got a bilinear
   average over every edge the raster had just paid for while PERFORMANCE got the crisp path - the
   picture was smeared where it was close and blocky where it was far. ULTRA declares 0 because its
   buffer is already 62 % of the window: enlarging 1.6x with nearest would leave texels that are one
   screen pixel wide beside ones two wide, which crawls while you strafe, and a raised buffer with the
   filter kept is the other half of the same decision (#784's "either/or"). If ULTRA's buffer is ever
   snapped to an exact half of the window, its `crisp` becomes 1 with it. */
/* `sides` (#954) is how many faces a LIMB tube is built with, and it is the silhouette term of this
   table: it decides whether a hostile's thigh reads as one curved outline or as a set of flats. It sits
   here rather than in js/13_mesh.js because the mesh had a constant (`NS = 6`) and one hidden upgrade
   (`NS_HI = 8`, selected only at `S.gfx >= 2`), so the shipped tier drew faceted limbs and a player had
   to hand-pick ULTRA to stop seeing facets. Priced on the shipped tier by editing the constant and
   running the real probe at twelve bodies (`COST=1 ROUNDS=3 FRAMES=40 node tools/view.js anim`, six
   rolls per arm, forward then reverse): whole frame +1.5 % at 8 sides, +2.0 % at 10, +4.4 % at 12 — the
   6/8/10 arms overlap inside their own spread and 12 separates with no overlap. 10 is therefore the
   highest count this engine holds, and ULTRA gets it. 12 is refused on a second, arithmetic ground: the
   machined-ring floor of js/13_mesh.js is `1.5 · ns / (2π · WS_CYC)` in radius, 23.9 mm at 10 and 28.65
   at 12, and at 12 the named rifle parts lose their rings — #780's lesson, that geometry landing on the
   held rig is not a free silhouette change. Props and the view model still read the mesh's own `NS`: a
   prop's face count is also its seam period, and the rig's parts are pinned for the ring floor above. */
const QUAL = [
  { name: 'PERFORMANCE', res: 0.34, crisp: 1, min: 170, max: 430, bloom: false, grade: false, grain: 0, far: 15, dmax: 8, glow: 0, scan: 0.5, vec: 0, rast: 0, rigH: 0, sides: 6, expose: EXPOSE_A },
  { name: 'BALANCED', res: 0.47, crisp: 1, min: 220, max: 760, bloom: true, grade: true, grain: 0.05, far: 22, dmax: 13, glow: 6, scan: 0.18, vec: 1, rast: 2, rigH: 300, sides: 8, expose: EXPOSE_A },
  { name: 'ULTRA', res: 0.62, crisp: 0, min: 260, max: 780, bloom: true, grade: true, grain: 0.04, far: 30, dmax: 19, glow: 9, scan: 0.1, vec: 1, rast: 4, rigH: 216, sides: 10, expose: EXPOSE_A }
];

/* The mesh reads the limb count through this one function instead of carrying its own tier clause, so
   there is one place a side count can be kept honest (a `NS` edit that left `NS_HI` behind once made the
   table print ULTRA drawing FEWER triangles than BALANCED). It is a function declaration in the renderer
   on purpose: js/13_mesh.js loads first, so `typeof limbSides` is the load-order-safe read. */
function limbSides() {
  const q = QUAL[clamp(S.gfx | 0, 0, QUAL.length - 1)];
  return q && q.sides ? q.sides | 0 : 6;
}

/* THE LAST MILE (#784). True = the raster is blitted onto the window with no filter. `q.crisp` is the
   tier's decision above; the factor test is the window's, and BOTH have to say hard pixels, because at
   an enlargement under 2 nearest leaves 1- and 2-pixel texels side by side - the other way this frame
   reads as broken rather than as a look. The softening job belongs to the CRT curtain (`q.scan`) and
   to the bloom, which is a deliberate blur; nothing in the frame is blurred to look period-correct.
   Every raster-to-display blit of GAME pixels asks this one question - the frame blit in renderOverlay
   and both composites in drawExposure - so the crisp path cannot be undone by a pass that forgot it. */
function blitCrisp(q) {
  return !!(q && q.crisp) && DH >= BH * 2;
}

function resize() {
  DPR = Math.min(1.5, window.devicePixelRatio || 1);
  DW = Math.max(320, Math.round(innerWidth * DPR));
  DH = Math.max(200, Math.round(innerHeight * DPR));
  cv.width = DW; cv.height = DH;
  const q = QUAL[clamp(S.gfx | 0, 0, QUAL.length - 1)];
  GQ = q; FARB = q.far;
  G_TRI = q.rast >= 4; G_GRIT = q.rast >= 4 ? 0.85 : (q.rast >= 2 ? 0.5 : 0);
  BH = clamp(Math.round(DH * q.res), q.min, q.max);
  BW = Math.max(160, Math.round(BH * DW / DH));
  bufCv.width = BW; bufCv.height = BH;
  imgBuf = bufCtx.createImageData(BW, BH);
  px = new Uint32Array(imgBuf.data.buffer);
  // zbuf = camera-space perpendicular distance of the nearest occluding surface at that PIXEL
  // (Infinity = draws nothing over it). The ground pass covers every pixel, the wall pass
  // overwrites its face span; readers cull on a strictly-nearer surface.
  // Both halves of the frame carry a distance: the sentinel meant "no surface solved here", not
  // "this is a ceiling", and Infinity on a ceiling row is what let a body on the band above draw
  // through the slab (#163). Only a row with no plane to solve - the horizon row, where dz/0 is
  // Infinity - keeps the sentinel.
  zbuf = new Float32Array(BW * BH).fill(Infinity);
  ctx.imageSmoothingEnabled = !blitCrisp(q);        // #784: the look is `crisp`, not a side effect of res
  ctx.imageSmoothingQuality = 'low';
  const scan = document.getElementById('scan');     // the CRT curtain is a look, not a given
  if (scan) scan.style.opacity = String(q.scan);
  const ql = document.getElementById('qual');
  if (ql) ql.textContent = q.name;
  if (q.bloom && !bloomCv) {
    bloomCv = document.createElement('canvas');
    bloomCtx = bloomCv.getContext('2d');
    canFilter = typeof bloomCtx.filter === 'string';
  }
  if (q.grain > 0 && !grainCv) buildGrain();
}

function buildGrain() {
  grainCv = document.createElement('canvas');
  grainCv.width = 96; grainCv.height = 96;
  const g = grainCv.getContext('2d');
  for (let i = 0; i < 1400; i++) {
    const v = (Math.random() * 255) | 0;
    g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    g.fillRect(Math.random() * 96 | 0, Math.random() * 96 | 0, 1, 1);
  }
  grainPat = ctx.createPattern(grainCv, 'repeat');
}

/* #299 candidate (c): a LIT CEILING SURFACE, no lightmap change. A ceiling plane that solves more
   than CEILHI above the eye is a vault - there is no floor lamp within reach of it, because the
   lightmap is one value per column taken at the column's FLOOR band (splatLight's band term), and a
   4-unit ceiling is 3.5 units above it. The term is a per-ROW and per-(row,plane) constant added to
   the ground pass's `base`, i.e. the same place AMB and the muzzle flash live: it scales the ceiling
   TEXEL (so it cannot blow a white texel any harder than a lamp does) and it is exactly 0 while the
   plane is within CEILHI of the eye, which is every pixel of a one-unit level - so flatparity's
   PARITY/LOCK senses stay byte-identical. Both copies of the pixel body get it: castGround's row
   (dzA, the plane the row paints) and gndBuild (pl, the plane the deferred pixel paints), so a pixel
   does not depend on which path painted it. Above CEILHI the term grows linearly with the height
   above that threshold and saturates at CEILGM. With THESE constants it is exactly 0 in the CZ_TALL
   rooms feature 1 authors: CZ_TALL = 12 quanta is the tallest own-ceiling main has, so a seat under one
   solves plane 3.00 at dzA 2.50 - at most 2.88, since eyeZ is never below floorAt + 0.12 (js/40_render.js
   :156) - and both are under CEILHI. The 0.14 once quoted here was the rejected CEILHI 1.0 tuning's
   number at that same dzA, not this pair's. CZ_SPAWN_TALL = 16 over the spawn room (plane 4.00, dzA 3.50
   -> 0.70) is the first column that clears the threshold from the floor under it, and the key is still
   the PLANE and not a room test: the term can reach main's own bytes at the DEFERRED site, where a
   CZ_TALL column the raised band also lifted has plane 4.00 and a datum eye solves it at 3.50 - measured
   over 8 seeds x 3 levels in 1 pose of 24 (SEED 3 L0: 67 of 189 deferred ceiling runs; the other 23
   frames byte-identical with the term zeroed). */
/* #369: this cap is the most a VAULT may LEAD the floor under it by. It used to be a flat +0.9 with no
   reference to anything, and on THE STACK (amb 0.2, `lamps: 0`, a floor band the lamps do not cover) it
   put a vault's base at 1.10 against the floor's 0.20 - the roof became the brightest large surface in
   a level whose whole idea is a walkway above your head, and the walkable floor the darkest thing in the
   frame. The term is still exactly 0 within CEILHI of the eye, so every flat frame is unchanged, and
   CEILG/CEILHI are unchanged: a vault is still lifted off black, it just cannot out-light the surface
   you stand on.
   WHAT #380 LEFT OPEN, AND WHAT THIS IS. It made the cap a per-level EXCEPTION: a level that authored
   `ceilLead` got it and every other level kept the flat +0.9. Measured on main that is not enough -
   ABATOIR CORE authors a `ceilBias` (-0.12, js/20_level.js:30) and no `ceilLead`, so the +0.70 its
   CZ_SPAWN_TALL spawn room picks up (plane 4.00 at eye ~3.50, js/20_level.js:525) cancelled that -0.12
   twice over: at `view.js surface` cam3 the ceiling band reads 66.3 against a deck of 47.4, the same
   inversion #369 was filed for, in the largest level in the campaign, at the seat the player arrives in.
   So the cap is now a rule the renderer derives from the order a level states, not a number only one
   level chose to write: a level that authors a surface order (either bias, or an explicit lead) gets
   the lift capped where that order ends,

     AMB + CEILB + lift <= AMB + FLOORB   =>   lift <= max(0, FLOORB - CEILB)

   and a level that authors NEITHER keeps the flat 0.9 exactly as before - inventing a bound for a level
   that chose no order would be a shading change dressed as an invariant, and it would move the bytes of
   the two levels that are the census's control. An authored `ceilLead` still wins outright, which is
   what lets `surface`'s CONTROL block reproduce the pre-#369 build by writing CEILGM itself. ABATOIR
   needs no new number: -0.12 is already the cap, 0 - (-0.12). Height is said by the riser seam and the
   minimap band cue (#164), not by light. */
const CEILHI = 3.0, CEILG = 1.4, CEILGM = 0.9;
/* #495: the FLOOR of that term. The ramp said "a roof more than CEILHI above the eye is out of reach of
   the lamps, so lift it", and stopped exactly there - so an ordinary one-storey ceiling, whose plane sits
   0.35 m over a standing eye, was paid 0.0 and got AMB + ceilBias and nothing else: 41-50% of every frame
   arriving at a third to a half of the luma of the deck under it (`surface`'s ORDER rows at the four
   arrival seats, 0.32-0.59x). The reason the ramp gives is not a property of HEIGHT, it is a property of
   OVERHEAD: a light source at floor level is far from a surface above your head at any storey height.
   So the term now has a floor instead of a zero, and it stays inside the SAME min(CEILLD, ...) it had:
     lift = min(CEILLD, CEILFL + CEILG * max(0, dz - CEILHI))
   which is why #369's value order and #380's derived cap cannot break - the cap bounds the WHOLE term,
   floor included, so on a level that states an order `AMB + CEILB + lift <= AMB + FLOORB` still holds
   byte for byte, and on a level that states none the ceiling gains CEILFL of base at most. Where the ramp
   already runs past CEILFL (every vault, on every level) the term is unchanged, which is what keeps
   `flatparity`' tall-room frames and every flat FLOOR pixel exactly as they were: the floor half pays 0
   at all four sites, gated on the plane being ABOVE the eye, never on a room test.
   This is still one value per column with a band term (#369's rule): no lightmap, no per-pixel ceiling
   array, no new source. Height is still said by the riser seam and the minimap band cue (#164), not by
   light - a ceiling's base moved, no plane, no authored bit and no lamp did. Both copies of the pixel body
   carry it (the row loop's dzA, gndBuild's pl) and so does the off-map copy, whose lift must agree with
   the row's or the level's edge draws a dark trapezoid (#375's second charge). */
const CEILFL = 0.10;
/* #421: what a slab's UNDERSIDE is made of.
   A column whose overhead plane is a NEIGHBOUR's walkable floor has a FLOOR above it, and until this
   increment the ceiling pass painted that plane in the level's own ceiling material at the level's own
   grain under the light of the room below - so a mezzanine and a plain ceiling were one picture, and
   the edge you would need in order to know what you can shoot over was one straight line with no depth
   on it (`buildCeilSlab`, js/20_level.js, says which columns those are; it is derived, never authored).
   The answer is a MATERIAL and a SHAPE, not more light, which is what #369/#410 already spent:
     * albedo - a soffit is painted plate over joists, so it sits above the ceiling sheet's albedo by
       SLAB_ALB and carries a joist rib every half metre along the span that runs AT the deck the mask
       names. Both are multipliers on the TEXEL, ahead of the light term, so distance, fog and the room
       below stay in charge of how bright it gets: a soffit in a dark room stays dark and #410's cap on
       the vault lift is untouched.
     * the lip - within SLAB_LIP metres of the side the deck stands on, the plate catches the storey it
       separates (SLAB_LIPA, still a texel multiplier): #353's own note that a mezzanine needs a lit
       riser edge to read as a floor rather than a silhouette, paid on the soffit rather than on a lamp,
       so it costs no light and cannot out-light the deck it is under.
     * the seam - and then the OTHER edge, the one that is in frame when you are already under the deck.
       The underside is a REGION, and bits 5..8 of the mask say which sides it stops at (`buildCeilSlab`'
       second pass). Where it stops against the level's own sheet the two surfaces arrived at the same
       luma - measured at 3.4 and 11.5 luma apart at the two look-up seats this was graded from - so a
       slab's far edge was one straight line with no depth on it, which is the defect this increment is
       the second half of. A shadow gap pays for it: within SLAB_SEAM metres of an end boundary the plate
       is DARKER by SLAB_SEAMK, ramped, a texel multiplier again and a DARKENING. That direction is the
       whole point: it cannot out-light the deck above it (#369's ORDER cap, untouched), it spends none
       of the vault lift #410 capped (the room below is still what decides how bright the plate gets),
       and a shadow gap is what a slab's edge actually is where it meets a ceiling - the crease loses
       the light because of its shape, not because anything was hung there.
   Dead where nothing is overhead: on a flat level `MAP.ceilSlab` is zero everywhere, so `und` is 0 for
   every pixel and neither copy of the ground pixel body runs a line of the term - flatparity's frames
   stay bit-identical. `SLABUND = 0` is the A/B that puts the old picture back in a running page. */
/* #781: the ANGLE the plate is seen at, and it is the term the other three could not be. `surface`'s
   straight-up ORDER rows went red on two generated sectors (ARCHIVE 95.4 over the level sheet's 61.2,
   ABATOIR 81.4 over 57.4) because with the lens pointing up the ceiling in frame is a far sliver and the
   soffit overhead fills the top of the frame. Three passes tried to settle that with constants that scale
   the WHOLE underside band, and proved that band has no feasible value: `ORDER` wants the plate dark,
   `ROOF`/`ABOVEBLACK`/`UNDERSIDE` want the same pixels bright, and a scalar cannot do both. The axis they
   never varied is the plate's own orientation, which the row's distance solve already computes: for a
   horizontal plane dz/d is `absP / BH` in the row loop and `(pl - eyeZ) / gMDS` in the deferred body, a
   monotone stand-in for the viewing cosine (it is tan, not cos, so it is clamped at 1 = 45 degrees).
   Dosing the texel by `1 - SLAB_INC*ci*ci` darkens the plate where it is a SEA overhead and leaves it
   alone where it is the horizon sliver the arrival roof is made of - which is why `ROOF` stops moving
   while `ORDER` goes green. It is still a texel multiplier ahead of the light term like the other three,
   so it spends none of the vault lift #410 capped and adds no light; SLAB_INCF is the floor under it, so
   a soffit in a dark room is still a soffit and never posterises to black. `SLAB_INC = 0` is the A/B back. */
/* #421 TAKE: THE SHADOW GAP IS WIDENED FROM A CREASE INTO A BAND. The gap shipped at 0.09 m, a crease
   one pixel wide at the distances a soffit is seen at: `surface`'s LIP row - the median luma step across
   the underside's near edge, the thing that is supposed to say "this is the end of a floor" - measured
   10.4 / 13.6 / 2.7 luma at the three seats it can score against a 15-luma bar, and its UNDERSIDE row -
   the underside band against the level's own ceiling sheet in the same frame - 7.0 / 3.9 / 2.3. Both
   numbers are a DIFFERENCE between two surfaces, which is why three passes of plate-wide constants
   could not close them: a whole-band dose is bounded above by ORDER and below by ABOVEBLACK, and the
   feasible interval for one scalar is empty (measured: the darken window closes at k <= 0.554 and the
   brighten window opens at k >= 1.443). A BAND that lives at the edge is not bounded the same way. It
   spends its darkness where the slab actually stops, so the step the LIP row solves rises by the full
   dose while the band's mean - which is what ABOVEBLACK and ORDER price - moves only by the edge's
   AREA SHARE. At 0.34 m the gap is a strip a hand wide along the underside's end, which is also what a
   shadow gap under a slab is in the world: the deck's own depth, not a line. Same bytes as before
   (bits 5..8 of `MAP.ceilSlab`, `buildCeilSlab`'s second pass), same ramp, same two copies of the pixel
   body; only the width moved, and `SLABUND = 0` is still the A/B back. */
/* #421 TAKE: THE SHADOW GAP BECOMES A BAND, AND THE PLATE KEEPS ITS MEAN. The gap shipped 0.09 m wide -
   a crease one pixel wide at the distances a soffit is seen at - so a slab's near edge stepped 10.4 /
   13.6 / 2.7 luma at the three seats `surface` can score it against a 15-luma bar, and the issue's
   "you cannot see where the edge of that slab is" is exactly that measurement. Widening the gap is the
   one lever that is not bounded from both sides: three passes proved a WHOLE-BAND constant infeasible
   (the darken window closes at k <= 0.554 while ABOVEBLACK and the brighten window open at k >= 1.443),
   because `UNDERSIDE` grades a DIFFERENCE and `ORDER` / `ABOVEBLACK` price each surface against a floor
   and a ceiling. An EDGE term is priced differently: `LIP` samples the six pixels on each side of the
   underside's own end, so the step it solves rises by the full depth of the crease while the band's
   MEAN - the number the other two rows read - moves only by the crease's AREA SHARE.
   Measured, and this is the part that decided the shape: widening the crease to 0.34 m at 0.82 depth
   put all three `LIP` seats over the bar (10.4 -> 19.4, 13.6 -> 19.1, and ABATOIR's 2.7 -> 25.9) and
   took 13 % off the BAND MEAN, which pushed two rows that were green back into the dead zone (RING
   TRANSPORT's cam3 20.5 -> 8.3, THE STACK's camN 25.2 -> 13.0). A crease that buys an edge by dimming
   the storey is the same trade #706 made and #781 retired, so the darkening is paid for by `SLAB_PAY`
   lifts the texel by the crease's own area share, byte for byte on both copies, which holds the
   underside band's mean where it was and makes this increment a REDISTRIBUTION of the soffit's albedo
   onto its edge rather than a darkening of it. Nothing here is a floor, a window or a light: no lamp
   moves, #410's vault cap is untouched, the two pixel-body copies carry the same three constants, and
   on a flat level `MAP.ceilSlab` is zero so no line of the term runs and `flatparity` stays bit-exact.
   `SLABUND = 0` is still the A/B that puts the old picture back. */
/* #421 THE GRAIN IS THE CHANNEL THE MEAN-PRICED ROWS CANNOT SEE. The soffit has carried its own
   material since PR #461 - plate over joists, at its own albedo - and `surface` still scored the band
   overhead 6-7 luma from the level's ceiling sheet at the four look-up seats, which is the issue's
   criterion 1. That gap is not reachable by a brightness term and the reason is arithmetic, not taste:
   every scorable pose contributes a forbidden interval for a plate-wide scale `k` (its own underside mean
   must land 15 lumas from ITS sheet, and the sheets run 50-78 lumas across poses), and the union of
   those intervals is (0.320, 1.391) - no scalar escapes it - while a per-pixel map of the pixel's own
   luma is excluded outright, because THE STACK's arrival pose needs its underside kept at or over 75.7
   and ABATOIR's needs the same map applied to a 110.2-luma underside taken to 35.3 or below. A monotone
   map cannot do both. What none of those rows prices is the plate's GRAIN: the joist rib is
   mean-preserving by construction (`SLAB_RIBM` is its own area), so contrast bought there moves no
   band mean, no seeded median and no ORDER/ABOVEBLACK/ROOF ratio - which is why #353's fade could ship
   with all eight `exposure` records on their digits.
   So the material half is spent on the grain, and the defect there is measurable: the rib shipped at a
   0.5 m pitch, and #353's footprint filter - correctly - fades a wave the pixel cannot resolve toward
   its mean. A soffit is seen from 1.5-4 m, where one pixel covers a metre or more of plane, so in most
   of every look-up frame the rib had already faded to flat plate and the only difference left between
   a floor's underside and the level's sheet was a 1.42 albedo multiplied away by the same light field.
   The pitch goes to 0.77 m (a joist at a real joist's spacing, and 1.5x further before the filter
   starts), and the shadow line goes narrower and deeper at the SAME area - 0.25 duty at 0.30 depth
   against 0.34 at 0.48 - so `SLAB_RIBM` lands at 0.824 against 0.823 and the plate's average albedo is
   where it was to two decimals. What moves is that a soffit is now a lined plate at the distances a
   second storey is actually looked up at, instead of a sheet with the ceiling's own flatness. Both
   copies of the ground pixel body read the edge constants above, and the joist now lives in the sheet. */
/* #421 THE UNDERSIDE'S OWN SHEET, AND WHICH LEVEL OF IT THIS ROW SOLVES AT. The structure that shipped
   was a procedural square wave at a 0.77 m pitch, and #353's footprint filter - correctly - fades any wave
   the pixel cannot resolve toward its own mean. A soffit is looked at from 1.5-4 m, where one pixel covers
   a metre or more of plane, so over most of every look-up frame the joist had already faded to flat plate
   and the only thing left saying FLOOR ABOVE was an albedo multiplied away by the same light field.
   It is BAKED now (js/10_assets.js CEILS.SOFFIT), which moves the filtering from a per-pixel share to the
   mip chain: `mipCyc` names the joist period and `matCarry` attenuates it per level exactly as #881 does
   for the roof sheets, so the relief survives at range instead of collapsing to its mean. Both copies of
   the ground pixel body fetch it, and `SLABUND = 0` stays the A/B back to the pre-#421 picture. Deleted
   with the wave: `SLAB_RIB*`, `SLABGF` and the `slabgrain` A/B in js/90_dev.js - a switch that gates a
   term no longer in the build hands a probe a green row that cannot fail. */
/* The soffit level whose TEXEL GRID matches the ceiling level this row solved. The underside is fetched
   with the address the ceiling fetch already computed, so matching on WIDTH rather than on mip index is
   what makes that address correct: CEILS.SINEW is a 64-texel sheet and the other four ceilings are 128,
   so the same INDEX would put ABATOIR CORE's underside one level off the grid the rest of the pixel is
   sampled on - and a soffit whose joist spacing differs by 2x between levels is not one material. The
   scan never returns a level NARROWER than `w`, so the ceiling's address is always inside the sheet. */
const SOFFTEX = CEILS.SOFFIT, SOFFNM1 = SOFFTEX.mips.length - 1;
function soffAt(w) { const m = SOFFTEX.mips; let i = 0; while (i < SOFFNM1 && m[i].w > w) i++; return m[i]; }
const SLAB_ALB = 1.42, SLAB_LIP = 0.40, SLAB_LIPA = 1.35,
  SLAB_SEAM = 0.34, SLAB_SEAMK = 0.82, SLAB_INC = 0.85, SLAB_INCF = 0.40;
/* #421: THE CREASE'S AREA SHARE, PAID BACK ONTO THE PLATE IT CUTS. The gap is a BAND now, not a crease
   one pixel wide, and a band takes luma off the underside's MEAN in proportion to its area - which is
   the number `ABOVEBLACK`, `ORDER` and `UNDERSIDE` price, and the reason every whole-band constant has
   failed here: measured at 0.34 m x 0.82 the crease cost 13 % of the band mean and pushed two rows that
   were green back into the dead zone (RING TRANSPORT cam3 20.5 -> 8.3, THE STACK camN 25.2 -> 13.0).
   A crease that buys an edge by dimming the storey is the trade #706 made and #781 retired, so the
   darkness is paid for where it is taken: a cell's crease covers the union of one strip per side the
   underside ENDS at (bits 5..8 of `MAP.ceilSlab`, the same bytes, no new array), whose area is exactly
   `1 - (1-SLAB_SEAM)^k` for k sides, and the ramp's own mean over a strip is `1 - SLAB_SEAMK/3`. Pixels
   OUTSIDE that band carry the payback `1 / (1 - share*SLAB_SEAMK/3)`, so the cell's mean albedo is what
   it was - by construction, not by a tuned constant, and in the same image the strip at the end stays
   dark. This is #353's and #19's mean-preserving shape applied to a term the mip chain never sees: the
   increment is a REDISTRIBUTION of the soffit's albedo onto its edge, which is what `LIP` reads, and
   not a darkening of the storey, which is what `ORDER` and `ABOVEBLACK` read. Table built once at load
   from the two crease constants; a cell with no end boundary indexes entry 0 and pays nothing. Second
   copy: groundPixel. `SLABUND = 0` is still the A/B that puts main's picture back. */
/* #421 THE END OF THE UNDERSIDE IS A JOINT, NOT A FADE. The crease shipped as a ramp: from the slab's end
   inward the plate darkens by `SLAB_SEAMK*(1-ew/SLAB_SEAM)^2`, so over 0.34 m the value rises from 0.18
   of the plate to all of it with no turn in it. A monotone ramp is exactly what the review measured as a
   smear - `UNDERSIDE-SWEEP` scored an overhead in only 2-3 poses per sector and three of six poses score
   NO edge at all, because a gradient has no place in it that the eye can call a line. The fix is the
   SHAPE the same darkness makes when it is folded to one side of a split instead of spread across the
   band: keep the crease ramp exactly as it is (untouched, as the increment requires) and multiply a pair
   of equal-and-opposite steps over it. From the end boundary inward the first `SLAB_JNT` of the band is
   recessed by `SLAB_JNTP` - a shadow gap, which is what the end of a slab IS - and the rest of the band is
   LIFTED by `SLAB_JNTB`, the lit wall of that recess catching the room below. Dark line, then a brighter
   plate, then the sheet: a JOINT with relief, with the highest gradient in the frame sitting exactly at
   the boundary the player needs to aim over.
   It pays for itself, which is the clause the increment is graded on. The pair is mean-preserving against
   the shipped picture by construction, not by a tuned constant: over the band the crease's own integral is
   `A = 1 - SLAB_SEAMK/3`, and the part of it under the recess is `A1(c) = c - (SLAB_SEAMK/3)(1-(1-c)^3)`, so
   the lift that makes the two contributions cancel is `SLAB_JNTP*A1/(A-A1)` - derived from the ramp, below,
   at load. The band's mean is therefore what it was to the arithmetic mean, so `ABOVEBLACK` and `ORDER`
   cannot see this term at all, `SLAB_PAY` needs no new entry and is not widened (the joint is EXEMPT from
   the payback rather than paid by it, the way the lit lip is: the payback still answers the crease alone),
   and no lamp, no `MAP.ceilSlab` bit and no authored height moves. It is the same mean-preserving shape
   #353 and #19 use for grain, applied to an end boundary. Second copy: groundPixel. `SLABUND = 0` is still
   the A/B that puts main's picture back. */
const SLAB_JNT = 0.50, SLAB_JNTP = 0.45;
const SLAB_JNTW = SLAB_JNT * SLAB_SEAM;                       // the recess's width in metres
const SLAB_JNTB = (() => {                                    // the lit wall's lift, derived
  const A = 1 - SLAB_SEAMK / 3;
  const c = SLAB_JNT;
  const A1 = c - (SLAB_SEAMK / 3) * (1 - Math.pow(1 - c, 3));
  return SLAB_JNTP * A1 / (A - A1);
})();
const SLAB_PAY = (() => {
  const t = new Float32Array(16);
  for (let m = 0; m < 16; m++) {
    let k = 0;
    for (let d = 0; d < 4; d++) if (m & (1 << d)) k++;
    const share = k ? 1 - Math.pow(1 - SLAB_SEAM, k) : 0;
    t[m] = 1 / (1 - share * SLAB_SEAMK / 3);
  }
  return t;
})();
/* #353 (the product decision on #421's soffit) - THE JOIST RIB IS FADED BY THE PIXEL'S FOOTPRINT.
   The rib is a WORLD-METRE square wave - a joist every 1/SLAB_RIB = 0.5 m along the span, written from
   the cell-local position at the pixel - and it is not in a texture, so none of the machinery #19 built
   for the FETCH (mips, the walk, the far wash, the magnified share) can reach it. Where the pixel's own
   footprint on the plane is wider than the period, the value the point sample picks is not a sample of
   the rib but a draw between rib and field. That is #19's defect class on a term the mip chain never
   sees, and the fix is the FILTER rather than a constant: past one period the pixel is given a share of
   the rib's OWN area (`SLAB_RIBM`, the square wave's mean), by the same convex share `1 - P/F` the
   fetch's walk and wash use, and it is byte-identical to what shipped while the period is resolved. It
   is mean-preserving by construction, so the plate's average albedo and every lamp pool under it are
   unchanged - which is why all eight `exposure` records come back to the digit with this term on - and
   it spends none of the vault lift #410 caps.
   WHAT IT BUYS ON THE FAN ROW, MEASURED IN ONE TREE AT THIS HEAD, IS ABOUT A POINT AND IT IS NOT THE
   LEVER: L2 32 with the fade, 33 with `SLABGF = 0`, and 32 with the rib's contrast, the lit lip and the
   shadow gap ALL turned off while the albedo stays - so the grain is not what `mip`'s ceiling-fan row
   prices. What it prices is a 3 m plate overhead at grazing incidence: the textureless control rose with
   the deck (22 -> 24) and the fetch-owned excess over it holds at main's 8, while the underside material
   itself is the only arm that reaches the old figure (`SLABUND = 0`, 29, and that is #421's look, not
   this sector's). Read this term as a correctness fix for a grain that was being point-sampled below its
   period - which is why it ships - and NOT as the thing that closed the fan row; `CEIL_ACCEPT` in
   tools/view.js carries that, with the measurement beside it.
   Deliberately NOT filtered: the lit lip (SLAB_LIP, a 0.4 m one-shot band) and the shadow gap
   (SLAB_SEAM, 0.09 m). Both were tried. A one-shot band has no period to average over, so fading it is
   NOT mean-preserving: it moved the seeded medians by 1-2 lumas (L0 76 -> 74, L1 83 -> 81, L2 65 -> 64),
   i.e. the seat goes dimmer to buy a streak metric - and it bought a point of that metric, the same
   point the rib's fade buys for free. The lit edge that makes the deck read as a floor stays #421's.
   `SLABGF` is the A/B: 0 puts the hard-edged point sample back in BOTH copies. `DEV.set('slabgrain', 0)`
   is the same A/B in a running page. Both copies of the pixel body carry the fade, as AGENTS.md charges. */
let SLABUND = 1;
/* #19, THE UNDERSIDE'S OWN FETCH. `SLABUND` puts CEILS.SOFFIT's colour OVER the ceiling fetch, and until
   now it did so with the fetch this plane had before #19 started: ONE bilinear along the axis the ROW
   walks, and nothing along the other. Every filter this issue built - the axial pair (GNDAX), the
   magnified quartet (GNDNB), the coarse share the walk and the wash hand up the chain - ran on the roof's
   colour and was then thrown away by that assignment, on exactly the pixels where a storey is overhead.
   Which is why twenty takes of fetch knobs read FLAT on the ceiling streak while the one arm that removes
   the underside term moves 8-14 points of it: the knob was on a fetch whose answer this plane does not
   keep. A texel of the underside's sheet read by ONE point on a plane seen edge-on is magnified into a
   wedge narrowing at the vanishing point - the fan, on the underside.
   So the underside now takes the SAME two footprint filters the roof takes, at the SAME offsets the
   ceiling body just computed for this pixel: the symmetric pair along the long axis where the footprint
   is longer than a texel (`axOn`), and the completing quartet where it is shorter (`nbOn`, take nine).
   The offsets transfer unchanged because `soffAt` deliberately picks the soffit level whose TEXEL GRID
   equals the ceiling level this row solved - one texel here is one texel there. It is mean-preserving by
   the same argument as the roof's pair: a convex average of taps about the point, so no band, bias or
   lamp moves, and a row whose footprint is one texel or less along both axes (every flat level, every
   near deck) keeps the byte it had. `SLABUND = 0` is still the A/B back to the pre-#421 picture; the
   underside's OWN fetch A/B is `SOFFAX = 0` in a running page, which keeps the sheet and puts the point
   sample back. Both copies of the ground pixel body carry it, as AGENTS.md charges. */
let SOFFAX = 1;
/* #421 THE RIB'S AXIS AND PHASE, AND THE A/B THAT PROVES THEY ARE READ. `SOFFRIB_AXIS = 0` puts the
   world-aligned sheet back on BOTH copies of the ground pixel body - both terms, the transpose AND the
   half-period phase, so the knob-down build is main's byte-for-byte picture and not main's sheet shifted
   half a joist. It is NOT the issue's falsifier - `SLABUND = 0` is, because that is the build where the
   underside fetches the level's ceiling sheet and a material clause must score zero there. This knob
   answers a narrower question: does the axis term move any pixel at all on this deal (it cannot on a flat
   level, and it cannot where every deck in reach lies on a y side). Measured, because a claim about what a
   knob reverts is a claim about bytes: with the knob down at this head `flatparity`, `bands` and
   `exposure` reproduce the recorded values exactly, and with it up the moved rows are the underside
   frames named in PR #988. */
let SOFFRIB_AXIS = 1;
const visAt = d => 1 / (1 + d * d * 0.010) + 0.06 * Math.exp(-d * 0.06);
const fogAt = d => clamp(1 - visAt(d), 0, 1);
const clampi = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;

/* per-cell coloured light: intensity in MAP.light, normalised tint in MAP.lt */
function cellTint(idx) {
  const lt = MAP.lt;
  if (!lt || idx < 0 || idx * 3 + 2 >= lt.length) return TINT_WHITE;
  const k = idx * 3;
  return [lt[k] / 128, lt[k + 1] / 128, lt[k + 2] / 128];
}
const TINT_WHITE = [1, 1, 1];

/* What mesh each pickup type draws as (#76, and #361 for the fourth row). This is the ONLY place a
   pickup `type` becomes geometry, so it is every type the economy can put on the floor: `takePickup`
   (js/30_entities.js) and the kill-drop table own the types, and a type missing HERE is not an
   invisible box - `draw` used to answer an undefined kind with a grunt, and now throws. It sits at file
   scope rather than inside renderWorld so tools/smoke.js can assert the coverage instead of trusting a
   list of types kept by hand next to the one kept here. */
const PKKIND = { health: 'pickupHealth', ammo: 'pickupAmmo', armor: 'pickupArmor', gren: 'pickupGren' };

/* The eye's altitude, in ONE place. renderWorld assigns it to eyeZ, and a probe that has to follow
   the horizon across a scripted walk can call it per frame instead of rendering a frame to get it -
   the difference between a trace that costs sixty renders and one that costs none (#634).

   The eye belongs in the band the player is standing in. The [0.12, 1.4] this used to clamp against
   predates absolute altitude - it guarded a P.z that could only be a crouch offset in [0,1] - and as
   a bound on an absolute eye it is a ceiling on WHERE THE PLAYER MAY STAND: above ~0.9 m the eye froze
   at 1.4 while the floor under their feet was higher than that, and `okA = rawA < eyeZ` in the ground
   pass then rejects that floor and paints datum z=0 instead (#103). Bounding by the band keeps the
   guard doing its job - the eye can never leave the room it is in - at any altitude, and on a flat
   level (floorAt 0, ceilAt 1) it is the same interval.

   eyeGive() is the knee after a landing (#634): the body stops at the floor, the eye arrives over the
   next fifth of a second, and the floor guard is what stops a bent knee from putting the eye through
   the floor it landed on. eyeRise() is the same decoupling pointed the other way (#765): an auto-step
   lifts the body in one frame because it must, and the eye arrives over the next third of a second.

   AND THE CEILING HALF OF THAT BAND IS A RULE ABOUT A BODY AT REST (#894). `ceilAt` is the max of the
   column's own floor+clearance and every NEIGHBOURING floor (js/20_level.js), so the ceiling over a pit
   is the deck's own floor: the frame the XY crosses a lip the upper bound is already half a metre BELOW
   where the body is, and a clamp on a re-derived value moves the eye further in one frame than the body
   can move in any number - measured at a020836 as 0.560 m of eye against 0.000 m of feet, and the eye
   then held at that number for 0.35 s of a 0.45 s fall because the bound is not reached until the body
   has fallen a whole `cfg.eye`. The same term pinned the top of every jump for 9 frames on a deck with
   the shipped CZ_DEF headroom, because the apex puts the eye at ceilAt - 0.036 and the bound is
   ceilAt - 0.06. Neither is a snap the feet take; both are the camera's own arithmetic.
   So while the feet are UNSUPPORTED the eye takes the body's altitude with the FLOOR guard still on -
   a bent knee or a lagged climb cannot put the eye through the floor it is heading for - and the ceiling
   is left alone, because a body in flight is between two bands and no single column's band contains it.
   UNSUPPORTED is the physics' OWN test (`gz < P.z - STEP_Z - STEP_EPS`, js/30_entities.js:668), not
   `P.air`: within a frame the z-solve runs BEFORE tryMove, so on the frame a crossing happens the XY is
   already over the far column while `P.air` is still false - key this on `P.air` and the one frame that
   carries the whole snap is missed (measured: 0.5600 m on frame 8 of a sprinted 4-quantum crossing).
   A descent of one quantum - a tread the feet are walked down, not fallen - is therefore still GROUNDED
   here, exactly as the crossing rules call it a step (#633), and every walked-descent row keeps the
   glide it prices. #103's failure stays impossible: it is a rule about a body AT REST in a room, and a
   body at rest is supported by the column it stands in, so that case is byte-for-byte what it was. */
function eyeAltitude() {
  const pfl = floorAt(P.x, P.y);
  const want = cfg.eye + P.z - P.crouch * 0.19 - eyeGive() - eyeRise();
  const sup = Math.max(pfl, propStand(P.x, P.y, 0, P.z));   // a crate top holds the feet up just as a floor does
  if (P.air || P.z - sup > STEP_Z + STEP_EPS) return Math.max(want, pfl + 0.12);
  return clamp(want, pfl + 0.12, ceilAt(P.x, P.y) - 0.06);
}

/* #695 take five: WHAT IS LOUD WHEN. Two authored rules already spend this frame's salience: the hazard
   paint is written to read "service run" from across a room (js/10_assets.js WFIX.STRIPE) and the figure-
   ground law pays a body away from the FOG WASH (js/13_mesh.js fgPay), which is the frame's average, never
   its loudest thing. So in a room with furniture the eye reads the crate first and the hostile second, and
   nothing anywhere arbitrated between the two. #695's earlier takes arbitrated at DEAL time only - walk an
   occluder off the arrival sight line, or pay the quiet rank when the prop cannot be walked anywhere - which
   is a rule about one frame per level. This is the same rank paid at the moment it is earned: a crate or
   barrel in either depth order of a live body pair - the nearer object is being read against the farther
   one, and the pair occupies the same camera ray. A prop behind the body keeps the hazard paint's quieter
   rank, including its 0.26 light multiply and chevron. A prop that is the NEARER half instead gives up
   60% of its chroma about its own Rec.709 luma and keeps its light: the orange is what outranks the body,
   while the manufactured silhouette, hazard chevron and value remain. Away from a body nothing anywhere
   is dimmer, and the
   rank is a per-frame verdict about a PAIR, not a per-prop attribute: it is `propRankEnabled = false` that
   is the shipped-before behaviour, and that knob is the A/B the census row prices.
   The band is the body's silhouette half-width plus a body's worth of slack, and the EXIT band is wider
   than the ENTER band on purpose: a grunt walking across your sight line must not strobe the crate behind
   him at the seam. `PROPRANK` is the per-frame census of the frame just drawn. */
let propRankEnabled = true;
const RANK_YIELD_FAR = 16;          // metres: past SIGHT_FAR a prop is a detail, not a competitor
const RANK_YIELD_IN = 0.62;         // metres of lateral offset that puts a prop under a body's silhouette
const RANK_YIELD_OUT = 0.95;        // its exit band, wider: hysteresis at the seam, not a strobe
const PROPRANK = { props: 0, yields: 0, bodies: 0, at: [] };

/* #1230: an authored outdoor column has no ceiling sheet. The ground pass still solves the old
   indoor plane so its depth and the two deferred copies stay unchanged; this pass only replaces
   the above-horizon answer when that answer lands in a marked outdoor air cell. Walls and sprites
   are drawn afterwards and keep their normal depth tests. With no outdoor mask the pass is inert. */
function paintOutdoorSky() {
  const outdoor = MAP && MAP.outdoor;
  if (!outdoor) return;
  const N = MAP.w, cellArr = MAP.cell, cz = MAP.cz, hInt = Math.round(horizon);
  for (let y = 0; y < hInt; y++) {
    const sky = clamp((hInt - y) / Math.max(1, hInt), 0, 1);
    const r = clampi(104 + 28 * sky), g = clampi(139 + 30 * sky), b = clampi(174 + 35 * sky);
    for (let x = 0; x < BW; x++) {
      const i = y * BW + x, d = zbuf[i];
      if (!isFinite(d) || d <= 0) continue;
      const cam = x * 2 / BW - 1;
      const wx = camX + (dirX + planeX * cam) * d, wy = camY + (dirY + planeY * cam) * d;
      const gx = Math.floor(wx), gy = Math.floor(wy);
      if (gx < 0 || gy < 0 || gx >= N || gy >= N) continue;
      const ci = gy * N + gx;
      if (!outdoor[ci] || cellArr[ci] || cz[ci] <= CZ_DEF) continue;
      px[i] = pack(r, g, b);
      /* Keep the original ceiling depth.  An infinite value would make every later
         wall face win, including a face behind the open sky; the ground pass already
         answered which surface owns this pixel. */
      if (SURF) SURF[i] = 0;
    }
  }
}

/* #1230: draw the continuous outdoor support surface. The ground pass still
   supplies the flat grid and its depth; this pass only replaces pixels whose
   first ramp intersection is nearer. castWalls afterwards keeps normal occlusion. */
function paintOutdoorRamp() {
  const r = MAP && MAP.ramp;
  if (!r) return;
  const N = MAP.w, hInt = Math.round(horizon), mid = (r.x0 + r.x1) * 0.5;
  const tex = MAP.floorTex || FLOORS.CONCRETE;
  const mm = tex && tex.mips ? tex.mips[0] : tex;
  const tileF = MAP.floorTile || 1.15;
  for (let y = hInt + 1; y < BH; y++) {
    const p = y - hInt;
    for (let x = 0; x < BW; x++) {
      const cam = x * 2 / BW - 1;
      const rx = dirX + planeX * cam, ry = dirY + planeY * cam;
      let best = Infinity, wx = 0, wy = 0, ci = -1;
      for (let s = 0; s < 2; s++) {
        const xa = s === 0 ? r.x0 : mid, xb = s === 0 ? mid : r.x1;
        const ha = s === 0 ? 0 : r.height, hb = s === 0 ? r.height : 0;
        const m = (hb - ha) / (xb - xa);
        const den = p / BH + m * rx;
        if (Math.abs(den) < 1e-9) continue;
        const d = (eyeZ - ha - m * (camX - xa)) / den;
        if (d <= 0 || d >= best) continue;
        const pxw = camX + rx * d, pyw = camY + ry * d;
        if (pxw < xa - 1e-6 || pxw > xb + 1e-6 || pyw < r.y0 || pyw >= r.y1) continue;
        const gx = Math.floor(pxw), gy = Math.floor(pyw);
        if (gx < 0 || gy < 0 || gx >= N || gy >= N) continue;
        const j = gy * N + gx;
        if (MAP.cell[j] || !MAP.outdoor[j]) continue;
        best = d; wx = pxw; wy = pyw; ci = j;
      }
      const i = y * BW + x;
      if (best >= zbuf[i]) continue;
      const fog = fogAt(best), light = MAP.light[ci] || 0;
      const base = clamp(AMB + 0.30 + light * 0.30, 0.25, 1.5);
      let sr = 112, sg = 122, sb = 82;
      if (mm && mm.data && mm.w && mm.h) {
        const tx = ((wx / tileF * mm.w) | 0) % mm.w;
        const ty = ((wy / tileF * mm.h) | 0) % mm.h;
        const v = mm.data[(ty < 0 ? ty + mm.h : ty) * mm.w + (tx < 0 ? tx + mm.w : tx)];
        sr = v & 255; sg = v >> 8 & 255; sb = v >> 16 & 255;
      }
      px[i] = pack(clampi(sr * base * (1 - fog) + FOGC[0] * fog),
        clampi(sg * base * (1 - fog) + FOGC[1] * fog),
        clampi(sb * base * (1 - fog) + FOGC[2] * fog));
      zbuf[i] = best;
      if (SURF) SURF[i] = 1;
    }
  }
}

function renderWorld() {
  // Probes and direct frame captures may render without an update; keep the carried field live.
  if (syncFlashlight() && MAP.tintDirty) buildTint();
  const bobP = P.bob * 1.4 + P.kick * 0.4;
  const flash = S.flash;
  planeLen = cfg.plane * (1 - P.ads * 0.55);
  dirX = Math.cos(P.ang); dirY = Math.sin(P.ang);
  planeX = -dirY * planeLen; planeY = dirX * planeLen;
  camX = playerEyeX(); camY = playerEyeY();
  eyeZ = eyeAltitude();
  AMB = MAP && MAP.amb !== undefined ? MAP.amb : 0.13;
  FLOORB = MAP ? MAP.floorBias || 0 : 0;
  CEILB = MAP ? MAP.ceilBias || 0 : 0;
  CF_FIX = MAP ? MAP.ceilFix || null : null;          // #413 ceiling fitting plates
  CF_PANES = MAP && MAP.ceilPanes ? MAP.ceilPanes : null;   // #413 the hanging ones (#413 part 3)
  WALLB = MAP ? MAP.wallBias || 0 : 0;
  /* #199: the level's own mean delivered light, for the haze the void answer carries (see FARLIT above). Read
     once a frame, straight off MAP.light - it is a few thousand adds beside the 800k pixels it describes, and
     reading it every frame is what keeps it honest when a blast splats the lightmap and when a transient fades
     out: the haze of a level that just went dark goes dark with it. No new array. */
  HAZE_L = 0;
  if (MAP && MAP.light) {
    const hm = MAP.light; let hsum = 0;
    for (let i = 0; i < hm.length; i++) hsum += hm[i];
    HAZE_L = hsum / hm.length;
  }
  SEAMA = MAP ? MAP.stepEdge || 0 : 0;        // #385: an authored absolute crease, 0 on every level that authors none
  STEPAMT = SEAMA > 0 ? SEAMA : STEPDEF;      // #515: a stairwell is where the rail is NOT authored; see STEPDEF
  /* #369: the vault's ceiling. An authored `ceilLead` is the level's own word and wins; otherwise a
     level that authored a floor/ceiling order is capped by that order (see CEILGM), and a level that
     authored nothing keeps the flat CEILGM so its bytes do not move. */
  CEILLD = !MAP ? CEILGM : MAP.ceilLead !== undefined ? MAP.ceilLead
    : FLOORB !== 0 || CEILB !== 0 ? Math.min(CEILGM, Math.max(0, FLOORB - CEILB)) : CEILGM;
  horizon = BH * 0.5 + aimPx() + bobP * (BH / 400) * 3 + shakeY;
  const fcR = FOGC[0], fcG = FOGC[1], fcB = FOGC[2];
  const fcol = pack(FOGC[0], FOGC[1], FOGC[2]);
  px.fill(fcol);

  /* #178: bodies register their contact disc before the world is drawn, so both ground copies and the
     wall loop can darken the world they occlude for the price of one indexed read per pixel. Rebuilt
     every frame - a body moves, a band moves - and allocated with the level. */
  buildShadowGrid();

  castGround(flash, fcR, fcG, fcB);
  paintOutdoorRamp();
  paintOutdoorSky();
  castWalls(flash, fcR, fcG, fcB);
  drawCeilPanes(flash, fcR, fcG, fcB);

  /* ---- sprites: props, pickups, projectiles, the portal ----
     Props, pickups, the orb and the portal are geometry now (#76), on the same `mesh:true` dispatch the
     enemies got in #72. Two conventions carry over unchanged: `scale` is TOTAL world height, and z is
     the FEET, resolved at DRAW time like an enemy's already was (below) - a prop that stores
     generation-time floorAt still sinks when a band changes under it, which is what M3 makes routine.
     What the billboard had and the mesh cannot keep is the texture: each prop was one painted Surf, so
     js/13_mesh.js authors parts for it. The GRENADE YOU THREW stays a billboard - it is a PROJ, not a
     pickup, and no geometry is authored for it - but a grenade BOX on the floor is geometry, which is
     PKKIND's `gren` row (#361). The `glow` field the pickup entries
     carried is gone: drawBillboard never read it, glow comes from LIGHTS in drawLightGlow (#76). */
  const list = [];
  /* #695 TAKE THREE: the quiet rank, delivered. A crate or barrel that stands on the dealt sight line with
     open deck behind it is walked sideways off it by the generator (js/20_level.js `rankLoudProps`); when
     its own deck offers it nowhere to go, that pass marks it `quiet` and it pays the rank the wall's service
     runs already pay - the hazard paint's quieter of two ranks, 0.74x of delivered light, same hue and same
     chevron, so it still reads as a hazard band at 10 m. `dim` is the mesh path's per-instance light
     multiply (js/13_mesh.js DIM), and until now it moved exactly one object's pixels - the shut portal. No
     prop ever read it, so a prop that is not marked carries main's bytes to the pixel; `p.quiet` is written
     by that one pass and by nothing else, props are rebuilt every deal, and an entry from an older save
     reads undefined, which is 0. */
  const PROP_RANK_QUIET = 0.26;
  const PROP_RANK_CHROMA = 0.60;             // near-pair only: hold luma, take the orange out of the rank
  PROPRANK.props = 0; PROPRANK.yields = 0; PROPRANK.at.length = 0;
  PROPRANK.bodies = 0;
  for (const p of PROPS) {
    if (p.dead && p.kind === 'barrel') continue;
    /* A prop the EYE is inside paints the whole frame with its own mesh magnified to the near plane:
       measured at a camera on a barrel's cell centre (props sit at cell centres and `tryMove` gives
       props no collision), 95.8 % of the above-horizon pixels belonged to a prop at 0.00 m and `zbuf`
       read 0.142 there against the geography's 0.997 - a bright frame that looks like a wall while
       every ray finds open ground (#212). The mesh's 0.12 m near plane is not the guard: a face 14 cm
       away is past it. Cull by footprint, not distance - a crate 3 m out is a real occluder. The
       gameplay half (props are not collision, so a player can stand in one) is a movement change and
       is called out in the PR instead of riding along in a render fix. */
    const pf = MESH.foot(p.kind) * (p.scale || 1);
    if (pf > 0 && Math.abs(p.x - camX) < pf && Math.abs(p.y - camY) < pf) continue;
    /* #371: the orientation the generator chose. It rides the entry rather than being derived here so
       that what a probe or the console reads back (PROPS[i].yaw) is what the frame drew, and so a
       save/restore of the entries carries the pose with them. `propYaw` consumes no draw from the
       world's stream (js/20_level.js), which is why adding it moved no other prop, lamp or enemy. */
    /* The rank this frame pays, and why. `p.quiet` is the generator's word (the dealt sight line); the
       second arm is the pair the eye is actually looking at, so it is decided here, where the camera is. */
    let rank = p.quiet ? PROP_RANK_QUIET : 0, rankChroma = 0;
    PROPRANK.props++;
    if (propRankEnabled && !rank && (p.kind === 'crate' || p.kind === 'barrel')) {
      const pd = Math.hypot(p.x - camX, p.y - camY);
      let under = 0, near = 0, nearBodyDist = 0;
      if (pd > 0.5 && pd <= RANK_YIELD_FAR) {
        const band = p.yield ? RANK_YIELD_OUT : RANK_YIELD_IN;
        const px_ = p.x - camX, py_ = p.y - camY;
        for (const e of ENEMIES) {
          if (e.state === 'dead') continue;
          PROPRANK.bodies++;
          const bx = e.x - camX, by = e.y - camY, bd = Math.hypot(bx, by);
          if (bd > RANK_YIELD_FAR || bd < 0.25) continue;
          const propNear = bd > pd + 0.3;
          if (propNear && px_ * bx + py_ * by <= 0) continue; // opposite rays are not a pair in this frame
          const cross = Math.abs(px_ * by - py_ * bx);
          // Measure the miss where the NEAR object is drawn. For the old body-near case this is bd;
          // for a crate in front of a body it is pd, so a distant body cannot hide a lateral miss.
          if (cross / (propNear ? pd : bd) <= band) { under = 1; near = propNear ? 1 : 0; nearBodyDist = bd; break }
        }
      }
      p.yield = under;
      if (under) {
        PROPRANK.yields++;
        if (near) rankChroma = PROP_RANK_CHROMA;
        else rank = PROP_RANK_QUIET;
        if (PROPRANK.at.length < 4) PROPRANK.at.push(p.kind + '@' + p.x.toFixed(1) + ',' + p.y.toFixed(1) +
          (near ? ' in front of a body at ' : ' behind a body at ') +
          (near ? nearBodyDist : pd).toFixed(1) + ' m');
      }
    }
    list.push({ mesh: true, kind: p.kind, x: p.x, y: p.y, z: floorAt(p.x, p.y), scale: p.scale, alpha: p.dead ? 0.35 : 1, yaw: p.yaw || 0, dim: rank, rankChroma, doused: p.doused });
  }
  for (const k of PICKUPS) {
    if (k.dead) continue;
    // the bob rides ON TOP of the floor, so a pickup on a raised band bobs there instead of at z 0.16
    list.push({ mesh: true, kind: PKKIND[k.type], x: k.x, y: k.y, z: floorAt(k.x, k.y) + 0.16 + Math.sin(k.bob) * 0.05, scale: 0.42, alpha: 1 });
  }
  for (const p of PROJ) {
    if (p.kind === 'orb') {
      list.push({ mesh: true, kind: 'orb', x: p.x, y: p.y, z: p.z - p.scale / 2, scale: p.scale, alpha: 1, emis: true });
    } else {
      list.push({ tex: p.tex, x: p.x, y: p.y, z: p.z - p.scale / 2, scale: p.scale, alpha: 1, self: true });
    }
  }
  /* Open, the portal is light-exempt, which is the billboard's self:true said as lighting, and it runs
     alpha-blended because a flat-shaded mesh has no gradient to fade with. Shut it is dimmed and lit by
     the room (the old dim:0.55). Both keep self-occlusion ON: the wall behind it is already painted and
     this list is sorted far to near, so writing depth cannot hide the room - it only makes the near
     jamb hide the far one, which is the whole point of a frame. */
  list.push({
    mesh: true, kind: 'portal', x: exitX, y: exitY, z: floorAt(exitX, exitY) + 0.02, scale: 1.5,
    alpha: S.exitOpen ? 0.85 : 0.42, emis: S.exitOpen, dim: S.exitOpen ? 0 : 0.55,
  });
  /* Bodies are geometry now (js/13_mesh.js, #39): the mesh carries the enemy's real position,
     heading and world height instead of a billboard's distance, an 8-way yaw bucket and the
     flat-world z: 0. enemyFrame still owns what the mesh cannot express - the hit flash - and it no
     longer owns a fade: a body is solid for every frame of its life (#688), and the corpse timeline
     is the CORPSE table in js/30_entities.js rather than three numbers in three files. The four pose signals below are the
     ones the billboard fed js/11_rig.js before #72, so a walking body cycles its gait and a dying
     one topples (#73). For a corpse the yaw carries dieAng because that is the direction it falls:
     the vertex set pitches the body toward its own front, so the yaw aims the topple and the die
     term is how far it has gone. atk is the same progress the shot is timed on in
     js/30_entities.js:417, so the arm is fully extended on the frame the round leaves the muzzle. */
  for (const e of ENEMIES) {
    const dying = e.state === 'dead';
    /* #688: the cull is the body's own clock now, not the end of a fade, and it is 1.55 s after the
       kill instead of 3.8 - a corridor you just cleared stops being occluded by a statue before you
       walk into it. By then the body is under its own deck (the z term below), so this removes
       nothing the player could still see; it does not end a picture, it frees a draw call. */
    if (dying && e.dieT > CORPSE.life) continue;
    const fr = enemyFrame(e);
    if (fr.alpha <= 0.02) continue;
    const heading = dying && e.dieAng !== undefined ? e.dieAng : e.ang;
    const settle = dying ? corpseSettle(e.dieT) : 0;
    list.push({
      /* The settle rides on `z`: a per-DRAW translation, not a pose bucket. Past die bucket 5 the
         vertex set cannot move (js/13_mesh.js PB.die = 6), so this is the one continuous term left -
         the body keeps going DOWN after the topple finishes instead of holding a statue pose, and the
         deck it lies on is what finally hides it, by depth rather than by blending. Exactly 0 for
         dieT <= 0.55, which is where `anim` samples the corpse, so those rows do not move. */
      mesh: true, kind: e.kind, x: e.x, y: e.y,
      /* #830: the altitude is the BODY's, not its column's. A settled body answers floorAt exactly,
         so this is main's number for every body that never leaves a band; a falling one is drawn where
         it actually is, which is also what its depth test against zbuf is against. */
      z: bodyAlt(e) - settle * CORPSE.sink * e.scale,
      /* #959 THE AIR OF THIS BODY'S OWN COLUMN, asked at the record. `ceilAt` is the same governing
         ceiling the hitscan window clips this body's top to (`hi = Math.min(ez + e.scale, ceilAt(...))`,
         js/30_entities.js:195) and that `losZ` refuses to pass a rising ray through (`bandExitT`,
         kind 1); until now it was the only one of the three answers the DRAW did not take, so a brute
         walking through a 1.00 m column painted ~2.9 k px of head and shoulder ACROSS the roof of the
         room it stands inside - a top the player can neither shoot nor see through. `bodyTopClip` is
         the anti-knob (js/20_level.js): off, the record carries no ceiling term and the frame is
         main's. Corpses keep the term for the same reason they keep `z`: it is their body, in air that
         did not grow. */
      zCap: bodyTopClip ? ceilAt(e.x, e.y) : undefined,
      yaw: TAU * 0.25 - heading,                      // body +z is its front: see js/13_mesh.js draw
      scale: e.scale, alpha: fr.alpha, flash: fr.flash ? 1 : 0, tint: e.tint,
      p: e.anim, mv: e.movingAmt || 0,
      atk: dying || e.atkT <= 0 ? 0 : 1 - clamp(e.atkT / e.type.wind, 0, 1),
      die: dying ? clamp(e.dieT / CORPSE.topple, 0, 1) : 0,
      dv: e.dv | 0,                                   // which death this enemy got at spawn (#82)
      body: 1,                                        // coverage stamp for tools/view.js contrast
    });
  }
  /* ground decals first: they lie on the floor and must not paint over feet */
  for (const b of list) { const dx = b.x - camX, dy = b.y - camY; b.d2 = dx * dx + dy * dy; }
  list.sort((a, b) => b.d2 - a.d2);
  if (COV) COV.fill(0);            // opt-in only: null in play, so this is one branch off the hot path
  for (const b of list) { if (b.mesh) MESH.draw(b); else drawBillboard(b); }
  /* #611: every object has now answered its own pixels, so the pixels a body kept are known. The
     figure-ground step is bought HERE, over the silhouette the frame actually delivered - a crate nearer
     than the body draws after him and would otherwise have cancelled part of a correction nobody sees. */
  MESH.endFrame();

  /* The weapon last, and into the same buffer. It is the nearest thing in the frame, and drawing it
     here rather than composited over the finished picture is what makes it part of the picture: bloom,
     grade, grain and the vignette now reach it the way they reach the room it is held in. Its own
     header in this file states the seat, the depth decision and the two light terms. */
  drawViewModel();

  bufCtx.putImageData(imgBuf, 0, 0);
}

/* ------------------------------------------------------------------
   floor & ceiling: perspective-correct texture mapping, solved per CELL.
   A screen row used to be solved against one plane - the eye's own floor below
   the horizon, the eye's own ceiling above it - which stretched that plane over
   every column in the level. Each pixel is now solved against the plane of the
   cell its own ray lands in, so the room two doors away has its own floor
   altitude AND its own ceiling, and the ceiling is drawn here rather than left
   as a gap in the wall pass: floors-only would paint a phantom floor across the
   upper half of a tall room, which is the same lie told from the other side.

   The row keeps its old distance as a PREDICTOR, and a pixel whose cell sits at the eye's altitude
   is painted by the loop this pass always had, with the same loop-invariant mip, fog and light - one
   extra compare per pixel is all the feature costs there (smoke's raster median unchanged, and +0.8 ms
   of a 1202x676 stress frame). A pixel whose cell is NOT on that plane is queued and shaded after the
   row by groundPixel(), which is a second copy of the pixel body and the reason the first one's
   values are allowed to stay const. In a flat level nothing is ever queued, so `d` there is the
   expression this pass has always contained, bit for bit. What deliberately did NOT change,
   because the last attempt changed it and came out 4 points darker overall and 9
   on level 0:
   - light stays CELL-QUANTIZED for floors and ceilings alike (the wall pass samples
     it bilinear with a distance falloff - unifying the two is a shading change, and
     it is not free: bilinear+pulled light off a lamp pool is what shifted exposure),
   - fog stays fogAt(camera-space depth) with no z term, which is what the wall pass
     uses too, so ground and walls keep fading at the same rate,
   - the far band, the mip thresholds and the muzzle-flash term stay row-constants
     for every pixel that did not move.
   Planes come from AIR cells only: a solid column has no air, so its ceilAt is a fiction, and the
   void outside the map is today's flat ground. Both keep the row's plane, which means their pixels
   are not re-solved at all and the wall pass draws over them - reading a plane THROUGH a wall is how
   a room two cells out of sight gets painted across the middle of one, and solving a plane against a
   solid column once filled an entire frame with grey.
   ------------------------------------------------------------------ */
let RX = new Int32Array(0), RP = new Float64Array(0);   // columns of one row that needed re-solving
let RE = new Float32Array(0);                           // #515: the tread-nosing lumas of each queued column


/* Ground mip selection: MIPAR is the anisotropy ratio the footprint may be stretched by before the
   choice stops rewarding it, and MIPAX is the A/B switch (0 = the 1-D selection this shipped with)
   that tools/view.js mip uses as its negative control. Both are read once per row, never per pixel. */
let MIPAX = 1, MIPAR = 4;

/* #19, TAKE TWO: three terms of the ground pass were FUNCTIONS OF THE CELL, and a cell boundary seen
   in perspective is a straight line to the vanishing point - so anything that STEPS at a boundary draws
   a fan of radial spokes over the largest area of the frame, while walls, props and bodies, which have
   no such step, stay clean. Mip SELECTION is not one of them: `mip AR=8/16` moves ceiling streak by one
   point and the picture not at all (issue #19), so mipSel/MIPAX/MIPAR are untouched here.
   Each term is a switch with a value that reproduces what shipped, so an A/B is one assignment in the
   running page (`DEV.set('gndjit', 2)`) and not a worktree:

     GJIT   the per-cell texture-coordinate jitter that "kills the tiling tell". A MIRROR FLIP is a
            DISCONTINUITY OF SCALE - flipping u makes the pattern run backwards inside that cell - so
            every boundary the row walks into folds the pattern, and the fold projects to a spoke. It is
            now DISTANCE-GATED rather than per-cell: the mirror stays where a cell is GJITPX px
            wide or wider, where a fold reads as the edge of a panel (what it was put in for), and is
            dropped where a cell is a handful of px, where the fold IS the spoke and the tile is too
            small to tell anyway. A per-cell PHASE OFFSET was tried first and is the wrong instrument:
            an offset of a repeating tile is still a seam at every boundary and buys no variety, so it
            drew its own, finer fan. 2 = the mirror on every cell as it shipped (the A/B control),
            1 = distance-gated, 0 = never mirrored (the tiling tell comes back, which is what makes
            1 a mechanism rather than a no-op).
     GLRP   the ground's light. The wall pass has always sampled the lightmap at the point its ray
            hits; the ground read ONE cell value per pixel, so the lightmap's own 1 m grid showed up as
            a second family of radial steps - 20 m out a cell is a handful of pixels. The pixel now
            walks its cell's own ramp (see buildLightRamp). 0 = the per-cell value as it shipped
            (bit-identical: the shipped statement stays, the ramp terms are multiplied by zero), 1 = on.
     GNDAX  the fetch. A pixel whose footprint is eight texels long along the view direction took ONE
            texel from it, so every texel was magnified into a wedge narrowing at the vanishing point -
            the spokes on the half of the frame seen most edge-on, which is the CEILING. 1 adds a second
            tap HALF a footprint to each side of the point it already took; 0 = the single tap as it
            shipped. One extra texel load, and only on the rows that are actually undersampled.
     GNDFB  the FAR ANSWER, and the one #19 take five adds. Past FARB the row loop stops fetching and
            fills the row with the material's mip mean; the DEFERRED copy had no such branch and textured
            every pixel out to FARB*4, and on a stepped level its pixels ARE the far field. A pixel whose
            footprint runs hundreds of texels down its own ray cannot average that with three taps, so it
            drew one texel as a strip along the pixel-to-VP line - the fan. 1 gives that copy the answer
            the row already gives at the same distance, taken from the pixel's own solve; 0 = the
            textured far field as it shipped, which is the A/B and brings the wedge's comb back. Not a
            blur: it changes no pixel the row loop would still fetch, and past FARB it is CHEAPER (no mip
            select, no mirror hash, no texel load, no decal).

   All of them are read once per row (the last one once per deferred pixel), never per pixel of a row, and
   none of them adds a THIRD copy of the ground pixel body: a switch shows up as a zero slope, a zero
   offset or one fewer load, not as a new loop. */
let GJIT = 1, GLRP = 1, GNDAX = 1, AXMIN = 1, GLC = null, GNDFT = 1, GNDRO = 1, GNDFB = 1, GNDOF = 1, GNDNB = 1;
/* #989 - THE WALL FACE'S OTHER FOOTPRINT AXIS. `WTAX` carries the ANGLE a face is seen at into the wall
   fetch. Until now `castWalls` chose its mip from the screen scale at the PERPENDICULAR distance only
   (`hpx = BH / perp`), which knows the depth of the hit and nothing about the direction the ray arrived
   from: on a face nearly parallel to the ray one screen column walks many texels ALONG the sheet while
   the selection still reads the pixel as magnified, and the bilinear's four taps cannot average a pattern
   that fine. What the pixel actually covers is two footprints - metres per screen ROW (what `hpx` gives)
   and metres per screen COLUMN measured along the face - and the ground pass has carried that pair since
   #19 take fourteen (`GNDAX`); the wall fetch is this issue's remaining surface.
   `WTAX` = 0 is the selection this shipped with, and it is byte-identical on every face whose along-face
   footprint is NOT the long axis, which is every face-on wall of every flat level: the term is dead
   there by construction, not by a threshold. `DEV.set('wallax', 0)` is the same A/B in a running page.
   `WTAXMIN` is the floor of the ratio: below it the along-face term stops deepening the mip, so a ray
   exactly parallel to a sheet - where the fetch is answering for an infinite strip of it - cannot fall
   through the bottom of the chain into the mean. */
let WTAX = 1, WTAXMIN = 0.06;
/* #1042 THE FETCH HAS TWO AXES AND THE MIP IS CHOSEN ON THE WIDER ONE. `WTAX` prices the along-face
   axis into `spanPx`, and the fetch's tap pair straddles it; measured at ABATOIR CORE's two arrival
   seats that term is LIVE (turning it off moves the bytes) and NOT the carrier of what the eye reads:
   the near faces stay a comb of vertical strings with it gone, and `WTAXMIN` widened 0.06 -> 0.004 is
   byte-identical there. Attributed with two more arms at the same seats: a flat wall texel removes the
   strings entirely (so the wall row loop's fetch writes them, not the grit relief, the accent or the
   seam), and forcing the sheet's deepest mip removes them too. What the ladder is given is the
   perpendicular footprint divided by an ANGLE, `spanPx = hpx * g`; what the fetch needs is the mip
   whose texel is at least as wide as the strip one screen column walks ALONG the sheet, and the
   ladder's own thresholds sit above that requirement everywhere (`spanPx < 0.6 * tex.h` arms mip 1
   where the along axis needs it at `spanPx < tex.h / 2`), so a grazing near face keeps a mip that
   reads one texel per column while the column walks several - one bright or dark string per column,
   constant down the face, because `u` is constant down a column.
   `WTAXW` takes the max of the two axes in the units the fetch works in: with `mh0` the sheet's own
   height, the along-face footprint is `aT = mh0 / (hpx * g)` texels per screen column and the mip
   must be at least `ceil(log2(aT))` deep. Where `aT <= 1` - a face-on wall, and any wall seen from
   further back than the sheet's own scale - the term runs no arithmetic and those columns are main's
   bytes, which is the A/B and the guard, not a threshold tuned to the two seats. A FLAT LEVEL IS NOT
   SUCH A CASE and the record says so: `flatparity`'s PARITY bytes re-key on all four levels, bands
   flattened away or not, because a level with no altitude still has near faces that walk several
   texels of their own sheet per screen column.
   `WTAXW = 0` is the selection main ships, and it combs. */
let WTAXW = 1;
/* #375 the ROW copy's half of the off-map light rule, on its own switch so a probe can build the
   one-copy arm: GNDOF is the rule in both copies, GNDOFR=0 with GNDOF=1 is the build PR #453 shipped -
   groundPixel sampling the field, castGround's off-map crossing branch still paying bare ambient. */
let GNDOFR = 1;
/* #616 - THE FAR BAND WEARS A SURFACE. Take five settled WHAT a far pixel answers with (the material's mip
   mean) and take seventeen settled what it answers when there is NO material; neither gave the band a
   SURFACE, so past the radius the picture is one flat colour with no grain, no seam and no material
   identity, and walking toward it resolves nothing (measured on ABATOIR CORE: a neighbouring-pixel step of
   1.15 luma inside the band against 3.76 on the roof above it and 2.0-2.7 on the deck under it). GNDTX
   brings the fetch back at the price the wash charged for nothing: ONE texel per pixel, from the mip level
   THIS PIXEL's footprint selects by the same `mipSel` the near path calls at the same distance, applied as
   a RATIO over that mip's own mean and only into the LIT share of a pixel that has material under it, so
   the average over any patch of the band is exactly the fill that shipped - this adds STRUCTURE at the
   brightness #199 owns, it is not a relight. FARBLEND is the radius multiple the fetch ramps in across
   (FARB -> FARB*FARBLEND, smoothstepped, the shape the haze and VOIDK already use), which is what keeps a
   surface from appearing all at once where the row crosses the radius. GNDTX 0 is the A/B and puts the
   flat slab back: `DEV.set('gndtex', 0)`. */
let GNDTX = 1, FARBLEND = 1.6;
/* #19 take seventeen - THE FAR ANSWER'S OTHER HALF. Take five settled what a far pixel ANSWERS with
   (the material's mip mean, because a row out there spans more world than the chain holds). It left one
   question unanswered: what a far ray answers with when it has NO MATERIAL to average, because it left
   the level. Both copies gave it the material mean at light 0, which is `mean * baseRow` - a slab of
   ambient-lit stone past the map's own edge, brighter than the air it is supposed to be, cut top and
   bottom by the straight lattice line where the row solve crosses the boundary. A census of the four
   arrival seats (issue #19, 2026-10-20) found the whole flat mid-field sheet at THREE of them is that
   case: every fan sample of every far row solves OUTSIDE the level. A surface that is not there cannot
   be lit by its own ambient, so such a sample now takes the answer the frame already gives a ray with
   nothing in front of it - the air colour, `FOGC` at full fog, the same value the `p === 0` horizon row
   fills (js/40_render.js:1268) and the same value a wall column leaves when it hits nothing. The mix is
   by COVERAGE of the row's own fan: a row whose samples all land in the level is bit-identical to the
   build before this switch, and one whose samples all leave it is exactly the horizon colour.
   FARVOID 0 is the A/B - `DEV.set('farvoid', 0)` puts the slab back in the running page. */
let FARVOID = 1;
/* #616 - THE VOID Wears A SURFACE. `FARVOID` answers a ray that left the authored grid with the AIR
   colour, and the air is one number: the band past the radius is flat (measured on ABATOIR CORE at the
   arrival seat: a neighbouring-pixel step of 1.15 luma inside the band against 3.76 on the roof above it
   and 2.0-2.7 on the deck under it; on ARCHIVE SUBLEVEL 39.9% of the band's pixels sit under 18 luma).
   A ray out there did cross something, though: before it left the level it flew over this level's own
   deck, so the answer it should carry is the MATERIAL of the cell its ray crossed on the way out, at the
   distance of that crossing. `FARCROSS` gives exactly that - one test against the [0,N) square per ray
   (never a march, never a texel past the grid), the mip that footprint selects, read at the crossing
   point as the same RATIO over the mip's own mean the in-map far fetch uses, lit by the row's own base
   plus #199's air light and fogged at the CROSSING distance - mixed onto the shipped void answer by the
   VOIDK share, so the band becomes a surface continuously and no boundary moves when the player walks
   across the radius. It is one texel load for a pixel that was paying a fill, and it reads no lightmap:
   brightness stays the haze's and #199's census of off-map light stays zero. `FARCROSS 0` is the A/B -
   `DEV.set('farcross', 0)` puts the flat slab back in the running page. */
let FARCROSS = 1;
/* #616 - THE DISTANCE THE RAY FLEW. `FARCROSS` hands a void ray the MATERIAL of the point its ray left
   the grid, and it mixes that material into the air by `1 - fogAt(crossing distance)`. Fog cannot carry
   this band: `fogAt` has SATURATED out here (visAt at 88 m is 0.0125, at 25 m 0.15), so past about 60 m
   every column lands on the same air colour whatever it crossed, and a ray that flew 25 m paints the
   same flat pixel as one that flew 90 m - the band is one value and distance says nothing. `FARDK` gives
   the band the one number the cache already computes and nothing read: `xCDst[x]`, the distance column
   x's ray flew before it left the [0,N) square (js/40_render.js:1004-1018). It carries the crossing's
   DEVIATION from its mip's own mean - which is zero over a patch that spans texels, so the band's AVERAGE
   stays exactly the shipped air/fog answer and only its STRUCTURE moves - on a share that decays like
   FARB/(FARB+d) instead of like a fog that has flattened: 0.5 at the radius, 0.2 at the shading cap, and
   still live where fog is 0.99. Same mip as the crossing fetch (the row's own footprint selects it, never
   finer), same one texel, no march, no lightmap, no second field, so the off-map light census stays zero
   and #19's spokes stay impossible. `DEV.set('fardist', 0)` is the A/B: it leaves the fetch and its fog
   exactly as they shipped. */
let FARDST = 1;
/* Where each screen column's ray leaves the authored [0,N) square: distance, the point just inside it,
   and the fog of that distance. A ray's DIRECTION depends only on its column (dir + plane*(x*2/BW-1)),
   so this is a FRAME constant - two divides, one min and one fog per column, rebuilt when gSer moves and
   read per pixel as three loads. Both copies of the ground pixel body index it by screen column. */
let xCSer = -1, xCDst = null, xCX = null, xCY = null, xCFog = null;
function crossCache(N) {
  if (xCSer === gSer) return;
  xCSer = gSer;
  if (!xCX || xCX.length !== BW) { xCDst = new Float32Array(BW); xCX = new Float32Array(BW); xCY = new Float32Array(BW); xCFog = new Float32Array(BW); }
  const sb = 2 / BW, lim = FARB * 4;
  for (let x = 0; x < BW; x++) {
    const c = -1 + sb * x, rx = dirX + planeX * c, ry = dirY + planeY * c;
    const tx = rx > 1e-6 ? (N - camX) / rx : rx < -1e-6 ? -camX / rx : 1e30;
    const ty = ry > 1e-6 ? (N - camY) / ry : ry < -1e-6 ? -camY / ry : 1e30;
    let d = tx < ty ? tx : ty;
    if (!(d > 0)) d = 0;                                   // a camera already off the grid crosses here
    if (d > lim) d = lim;                                  // the same shading cap every other solve uses
    const s = d > 0.5 ? d - 0.5 : 0;                       // a point the ray DID cross, never past the grid
    xCDst[x] = d; xCX[x] = camX + rx * s; xCY[x] = camY + ry * s; xCFog[x] = fogAt(d);
  }
}
/* #199 - AIR THAT IS NOT A HOLE. `FARVOID`'s answer is the air colour AT FULL FOG, and this level's air is
   `FOGC = [9,12,20]` (js/00_core.js:182), a luminance of 11. Where a fan's rays leave the level, the frame
   therefore paints BLACK: measured at the ARCHIVE SUBLEVEL arrival seat a contiguous run of rows 278-325, full
   frame width, 6.7 % of the pixels under luminance 24, and the same band at ABATOIR CORE (7.2 %). It is not
   fog on a surface - the surfaces it surrounds are lit and the wall below it reads at 40-60 - it is the
   ANSWER A RAY GIVES WHEN IT FINDS NOTHING, and a closed building has no such thing: a ray that leaves the
   authored grid has flown across the level's own rooms, through air that holds the light of their fixtures.
   Black air is what makes a hostile standing out there absent from the picture.
   So the void answer keeps the shape `FARVOID` settled (material mean at the light it flew through, mixed to
   the air colour by the row's own coverage and by VOIDK, so no crossing is a step) and gains the one term it
   was missing: the LIGHT of the air it crossed. There is no lightmap out there by construction, so the term
   uses the only light a level can honestly speak for past its own edge - its OWN mean delivered light, read
   from the same `MAP.light` array every other surface reads. One float per frame, no array, no second
   lightmap, nothing to un-splat: a blast that fades a level's light fades the haze with it.
   FARLIT 0 is the A/B and is bit-identical to the build before this term (`JSDIR=` attribution runs it). */
let FARLIT = 0.6, HAZE_L = 0;
/* The ramp it arrives on. A far row's colour is a ROW-CONSTANT fill, and the ray that leaves the level
   does so at a distance the textured side of the boundary has already painted with the material at light
   0 - so switching at FARB puts a step of |mean * base - FOGC| right where the row crosses the radius,
   which `bands` measures as the FARB-boundary step and which measured 17.6-23.9 mean / 67.9 worst against
   its own bound of 8 <= 8 on the first cut. VOIDK is the same shape #616's surface pass uses: the void
   share ramps from 0 at FARB to 1 at FARB*1.6, so the crossing is continuous BY CONSTRUCTION and the
   air answer only owns pixels far enough out that no texel was ever going to be read there anyway. */
const VOIDK = 1 / (22 * 0.6);
/* #19 take nine - THE MAGNIFIED PIXEL. Take three's lerp reads ONE axis: the one the row walks along,
   which is the footprint's SHORT side. That is the right single axis wherever the pair and the graded
   blend run - there the long side is averaged by the pair, so lerping it again would only blur - but in
   the band where the pixel's footprint is ONE TEXEL OR LESS along its long side, neither the pair nor
   the blend runs at all (the pair gates at AXMIN and the blend's weight is 1 - 1/F, both zero at F = 1),
   so a pixel under and just ahead of the player reads ONE texel with a hard edge, and only along one
   axis. Texel boundaries are world-space grid lines, and the family parallel to the view direction
   projects to lines through the vanishing point: the un-lerped axis is the family that draws the fan,
   and on a deck that family is the near field, which is the largest area of the frame and the one band
   every earlier take left alone.
   So a MAGNIFIED pixel - footprint <= 1 texel along its long axis, which is exactly where axOn is 0 and
   fW is 0 - takes the complete bilinear quartet, the fetch every wall, prop and body in the game has
   always used (texBil). Nothing is added to a pixel the pair already averages, so this is not a second
   blur: at a sub-texel footprint bilinear is the correct filter and the hard edge it removes is the
   defect. Cost is two texel loads on the magnified pixels only, and the gate is a ROW constant here
   (`axOn` is decided once per row), so the pixel body pays one branch it can fold away. 0 = the 2-tap
   lerp as it shipped, so `DEV.set('gndbil', 0)` is the A/B; the band is defined by the pair's own gate,
   which is why `DEV.set('gndax', 0)` turns this off with it. */
/* #19 take six - THE GRADED BLEND, and the strength of it. The five takes above change WHERE a pixel
   reads and HOW the texel is fetched; none of them changes WHAT AREA GETS AVERAGED, which is the only
   term issue #19's band table says is still unaccounted for. A pixel's strip on the plane runs about one
   footprint along the ray, and the axial pair spans that strip with TWO taps about one texel apart - so
   for a pixel whose footprint in texels of the level it selected is F, the selected level carries 1 of
   those F and cannot carry the other F-1. The blend hands that share to the next coarser level:

     f = max footprint along either screen axis, in texels of the SELECTED mip
     w = GNDFA * (1 - 1/f)  for f > 1, and 0 for f <= 1.

   So a well-sampled pixel (f <= 1, which is every pixel under the player's feet) blends NOTHING and
   keeps mip 0 - this is not the uniform deep-mip arm, which emptied mip 0 and pushed the chain-end
   census from 44 of 284 to 103. Mip SELECTION is untouched: `view.js mip` reads its histogram out of
   mipSel, so the histogram and the chain-end census cannot move here, and what moves is the fetch.
   Cost is one texel load and three lerps, and only on the pixels whose footprint is already long enough
   that the axial pair is running. 0 = the single-level fetch as it shipped, so `DEV.set('gndfade', 0)`
   is the A/B and the wedge comes back. GNDFA is a MULTIPLIER so an A/B can also sweep the strength.
   The coarser tap contributes COLOUR only: it does not set the 253 flag, because a coarse texel's alpha
   describes an AREA, not this pixel's footprint, and deeper mips go uniformly 253 (#124) - letting it
   decide would take whole bands light-exempt, which is a relight, not a filter.
   TAKE EIGHT: that coarser share is now fetched as a PAIR, at half the axial pair's offset - the same
   symmetric box, in the level it belongs to. It had to be: w = 1 - 1/F means the LONGER the footprint
   the more of the pixel this term decides, and it was one texel of that level magnified along the same
   ray the axial pair two blocks further down exists to unfetch. At F = 8 four fifths of the pixel was a
   stretched point, so the pair's own contribution fell as 1/F just where the fan is worst - the near-
   to-mid DECK, which is textured (the far field is washed flat and never showed it). Cost is one more
   load on the pixels that already blend; `DEV.set('gndfade', 0)` still removes the term entirely. */
let GNDFA = 1;
const GJITPX = 48;      // GJIT 1 keeps the mirror only where a cell is this many px wide or wider

/* #19, TAKE FIFTEEN - THE WALK. The graded blend above hands (1 - 1/F) of a minified pixel to ONE level
   coarser, and take eight made that share a pair instead of a texel. It is still TWO texels of a strip
   that is F texels long: at F = 32 a 2-texel box decides 97 % of the pixel, so 30 of the 32 texels the
   pixel covers are never read, and which two you get depends on the pixel's phase in the strip. Phase
   varying ACROSS a row while staying put DOWN a column is, in perspective, a family of lines through the
   vanishing point - the fan, on the surface seen most edge-on. The picture said this is where the ceiling
   fan lives: a ceiling rendered with its texel taken away and its light and geometry left alone has no
   sunburst at all (issue #19, take fifteen), and mip SELECTION is separately falsified there (an
   anisotropy-ratio sweep moves that streak by one point and the picture not at all).
   So the un-carried share is now walked up the CHAIN instead of parked one level up. Level k+j gets the
   share of the strip its own texel can carry,

     c_j = min(1, 2^j / F)                w_j = c_j - c_{j-1},  c_0 = min(1, 1/F)

   and the DEEPEST level read takes whatever the chain could not reach, so the weights sum to 1. A tap at
   level k+j is a box 2^j texels long, placed at the same world half-span as the fine pair (the offset
   halves per level, which is the same distance in the level it belongs to - take eight's rule, one
   level further). For F <= 2 only ONE level is ever read and the weights are main's exactly, so the near
   field is byte-identical; the walk only runs where the footprint is longer than the level can carry.
   GWALK is the depth knob and the A/B: 1 = the single coarse pair as #498 shipped it (main), 3 = the
   walk. `DEV.set('gndwalk', 1)` is one call, and `DEV.set('gndfade', 0)` still removes the coarse share
   entirely, which this term rides - it is the same blend, read from more of the chain.

   THE WALK MEASURES ZERO ON THE FETCH THAT SHIPS, and the band rows say why - read this before funding a
   twentieth take. With CGWN = 1 (the magnified share, shipped by #645), switching this knob to 3 moves
   NOTHING: the ceiling streak is identical on all four sectors, the near-band streak is identical, the
   frame mean is identical and along-row detail moves by at most one point of the +-3 this metric carries
   across processes. It is not an arm that failed to run - in the same process the isotropic 1-D control
   (MIPAX = 0) drops the ceiling streak by 7-10 points, so pixels move and this walk executes.
   The reason is the walk's own gate: it runs on a MINIFIED footprint (this file's `fLong > 1`), so it can
   only reach a ceiling pixel beyond a few metres, and `mip`'s band row measures that a ceiling's texture
   carries no gradient out there any more - the pixel is already answering its material's mean. All of the
   texture-carried fan sits inside 4 m, where the pixel is MAGNIFIED: that band is CGWN's, not the walk's.
   The two terms are therefore in disjoint bands, which is the whole reason this knob stays at 1 as a
   one-constant A/B rather than becoming a seventeenth filter. The figures are printed, not transcribed:
   `node tools/view.js mip` (its band row and its magnified-share row), and `DEV.set('gndwalk', 3)` is the
   A/B in the running page.

   #952 READ THIS BEFORE RUNNING THAT A/B. Issue #952 attributes a dark deck's comb of 1-2 px strings, at a
   grazing angle, to "the walk shipped at 3 with GWN = 4 levels walked". The shipped constant is 1 (above),
   so the shipped fetch reads the un-carried share from ONE level coarser and never walks the chain; the
   issue's reading came from `DEV.set('gndwalk')` with NO argument, which defaulted to 3 and moved the
   picture while pretending to report it (fixed in js/90_dev.js by this change). Measured on this tree with
   the depth swept through JSDIR variant trees (`node tools/view.js mip`, SEED 12345, floor-side streak per
   sector): depth 1 (ships) 30/33/55/38, depth 2 and 3 both 29/33/53/37, depth 0 35/39/67/45, against a
   1-D-control of 34/40/67/42 and a textureless deck of 17/16/16/18. Two things that row says. The depth is
   NOT the lever - 1 to 3 is one point of streak, inside the +-3 this metric carries, the same null take
   fifteen measured on the ceiling. And 0 is not depth zero: at 0 the loop never runs and `gW0` stays 1, so
   the whole coarse share is gone, which is `GNDFA = 0`'s frame - its four digits are identical to the
   `GNDFA = 0` tree's. So the A/B that issue ran (0 against 3) was the graded blend OFF against the DEEP
   WALK, and the strings it saw belong to the blend's coarse SHARE (take six / take eight), not to walk
   depth; the arm that removes them at that seat is `DEV.set('gndfade', 0)`, and it takes the blend's
   anti-aliasing with it. What remains open on #952 is exactly that trade - the share is doing real work at
   the four seats above (it moves the floor streak 5-12 points DOWN, away from the mush floor) and is still
   named as combing at one dark-deck seat - and it is unfixed here: nothing in the fetch changed. */
let GWALK = 1;
const GWN = 4;                                   // hard cap on levels walked (mips are 5 deep)

/* #19, TAKE TWENTY-TWO - THE CROSSING BLEND, and why the walk's own grading is not enough.
   `mipSel` picks a level by a FLOOR: the answer is continuous in the pixel's footprint right up to the
   moment the footprint reaches two texels of the level it chose, and at that instant the selection jumps
   a whole octave. The walk hands (1 - 1/F) of a minified pixel up the chain, so just BEFORE the jump the
   pixel is half its own level and half the next one, and just AFTER it the pixel is one hundred per cent
   of that same next level - a step of half the pixel's colour from one 5 cm of walking to the next. That
   is the part of #19 a player feels as movement rather than as a streak: walk forward and the roof a
   metre ahead re-paints itself.
   So the share the selected level carries is FADED OUT just before its own flip:

     s = 0                       for F <= sqrt(2)
     s = (F - sqrt(2)) * XBS     for sqrt(2) < F < sqrt(2) + 1/XBS = 2*sqrt(2) - 1 = 1.828...
     s = 1                       for F >= 2*sqrt(2) - 1    (the fade is DONE here)

   WHERE THE RAMP SATURATES, SETTLED BY MEASUREMENT (#19 review). `XBS` is 1/(sqrt(2) - 1) = 1 + sqrt(2)
   = 2.4142, so the fade completes at F = 2*sqrt(2) - 1 = 1.828 - a third of an octave before the flip at
   F = 2 - and the note here previously read "1 / (2 - sqrt(2))", which is 1.7071 and would instead put
   the saturation AT the flip. The two arms differ only over that last 0.13 octave, where the wider ramp
   still hands part of the share to the finer level. Both are continuous, because all continuity needs is
   s = 1 by the time the selector flips. They were A/B'd in `mip` (the shipped constant against the same
   tree with XBS = 1.7071, `JSDIR=`): `MIP ok` either way, and every streak digit moves by AT MOST ONE
   pixel and only on two levels - L1 ceil 62 -> 61 (its control 73 -> 72) and its floor control 37 -> 38,
   L0's floor control 35 -> 34 - with all eight detail digits and both remaining levels byte-for-byte the
   same. So the wider ramp buys nothing this census can see and would cost a second pass over every
   ground-pixel digest for no visible change. Shipped constant kept; the frame digests in `flatparity`,
   `bands` and `cull`'s CZBAND lane are recorded against THIS ramp.

   and `s` times the selected level's share is handed to the level the selection is about to pick. The
   shares still add to ONE, so no pixel brightens or darkens from WHERE it is read; at the flip the
   pixel is already entirely that next level, which is what the flip then makes it officially - the
   crossing is continuous BY CONSTRUCTION, the same shape VOIDK uses at the FARB radius. Cost is three
   flops and NO extra texel load, because the level `s` hands the share to is the one the walk above
   already fetched. The ramp starts at sqrt(2), not at 1, on purpose: a pixel whose footprint is under a
   texel and a half is well-sampled and must keep its own detail (`mip`'s detail-vs-mush row is the
   census that says it does). Second copy: groundPixel. `DEV.set('gndcross', 0)` is the A/B. */
let GNDXB = 1;
const XBH = 1.41421356, XBS = 2.41421356;        // sqrt(2), and 1 / (sqrt(2) - 1) = 1 + sqrt(2):
                                                   // width 1/XBS = 0.414 in F, so s = 1 at F = 2*sqrt(2)-1

/* #952, TAKE TWENTY-ONE - THE COARSE BOX INTERPOLATED, and the falsification it carries. Issue #952
   reports a dark deck seen edge-on combing into 1-2 px dark strings, and PR #969 established that the term
   which owns them is the graded blend's coarse SHARE (take six / take eight), not the walk's depth. The
   shape hypothesis that follows from that is this file's own oldest one: the coarse pair loads TWO WHOLE
   TEXELS at offsets rounded to whole texels of that level, so the pixel's own phase INSIDE the coarse
   texel is thrown away - a nearest-neighbour sample, the same hard edge take three and take nine removed
   from the fine fetch. So the arm is: read each end of the pair as a bilinear quartet in its own level,
   keeping the pair's span, so the box the taps stand for is the same but is no longer snapped to a texel
   boundary. Four loads per end instead of one, and only on a pixel whose footprint is already minified.
   MEASURED, AND IT IS NOT THE LEVER EITHER - by the same instrument that priced take fifteen's walk. The
   grazing seat issue #952 names, rendered once per arm through variant trees (`JSDIR=`, one process per
   arm, SEED 12345, the probe's longest sight line pitched to 0, floor-side streak per sector):
     GCBX 0 (ships)   30 / 37 / 49 / 39
     GCBX 1           29 / 36 / 47 / 37
   One point on all four sectors, the same one point take fifteen's depth produced, inside the +-3 this
   metric carries across processes and in the SAME direction as a small blur - and the mush control under
   it moves too (16 / 17 / 18 / 17 -> 15 / 17 / 18 / 17), which is take eighteen's signature for a filter
   that is quietly averaging rather than a fetch that stopped aliasing. Interpolating the box therefore
   prices the STRIP'S LENGTH as the thing the taps do not cover - which is take twenty's `rep`, already
   falsified as a share of the mean - and not the texel phase. The strings stay.
   GCBX ships at 0: main's picture, pixel for pixel, nothing re-keyed. It stays in the tree as the
   one-constant A/B of that claim, beside `gndwalk` and `gndmean`: `DEV.set('gndbox', 1)` is the arm. */
let GCBX = 0;

/* #952, TAKE TWENTY-THREE - THE STRIP'S OWN MIDDLE, and the mechanism it falsifies.
   Issue #952's dark deck, edge-on, combs into 1-2 px strings, and PR #969 priced them as the graded
   blend's coarse SHARE. Reading that share's tap placement shows what twenty-two takes had never touched:
   at a walked level the pair sits at `+/- fox`, and `fox` is HALF THE FOOTPRINT in the level it is read
   from, so the two taps stand at the STRIP'S TWO ENDS and the texel the pixel is standing in is never
   loaded. That is a two-sample estimate of an F-texel average, and it predicts the fix - so the arm reads
   THREE texels of the strip: both ends at a quarter each and the pixel's OWN texel in that level at a
   half, the midpoint rule, weights still summing to one so no pixel brightens or darkens from WHERE its
   area is read. One extra load, on a pixel whose footprint is already minified. Second copy: groundPixel.

   MEASURED, AND THE PREDICTION IS FALSE - so the mechanism named above is not what the strings are. At
   `mip`'s four grazing seats (SEED 12345, pitch 0, floor-side streak and that row's own deck census), two
   runs of this same checkout differing only in this one constant:
     GNDMD 1 (arm)   31 / 30 / 43 / 39   deck-vs-share-off census 78668 / 69440 / 78992 / 68487 px
     GNDMD 0 (ships) 31 / 31 / 45 / 39   the same census           80992 / 71003 / 80768 / 69671 px
   Two points on one sector and nothing on the other three, inside the +-3 this metric carries across
   processes - the same null take fifteen's walk depth and take twenty-one's interpolated box produced,
   and the pixels really did move (the census shifts by ~2 %), so this is an arm that ran, not one that
   was gated out. A third sample of the strip does not quiet a deck that two samples comb. What that
   leaves is the share's own WEIGHT on a coarse level (take six / take eight) - and take twenty-two
   measured that taking the weight out takes the fetch's anti-aliasing out with it. That trade is what
   #952 still turns on; it is not a tap-count question.

   While measuring it one more instrument fact came out, and it is the reason no threshold is written
   against this row: `GNDFA = 0` - the arm that makes the strings go away - moves the floor STREAK the
   WRONG WAY, +16 % to +30 % ABOVE the shipped figure (36/38/53/46 against 31/31/45/39), because a
   minified pixel read from one texel aliases harder than one read from the chain. So the streak prices
   the share's anti-aliasing, never the comb, and an accepted figure on it can only ever say "no worse
   than the look this was accepted at". A dark-run census (runs of 3+ px sitting 6 luma under the mean of
   their own 9-row column window) was built for this and fails the same way - shipped 1225/559/2356/1866
   runs against `GNDFA = 0`'s 1497/743/2511/2024, i.e. the control carries MORE dark runs than the look -
   so no figure the harness currently computes separates the strings from the aliasing next to them.

   SHIPS AT 0: main's picture, byte for byte, nothing re-keyed - PROVEN, not argued: at 0 both copies take
   the `else` branch, which is main's three lines unchanged, and this tree prints main's digits to the
   point on every `mip` row (grazing floor 31/31/45/39, deck census 80992/71003/80768/69671, ceiling
   31/57/29/17) with `MIP ok` and both smoke lanes green. The A/B stays for the next reader: a no-argument
   `DEV.set('gndmid')` READS it and `DEV.set('gndmid', 1)` is the arm (#969's rule), falsifiable against
   `DEV.set('gndfade', 0)`, which is the control that changes the picture. */
let GNDMD = 0;

/* #19, TAKE TWENTY - THE TAPS' OWN SPAN, and the falsification it carries.
   Take fifteen handed the strip a selected texel cannot carry UP the chain, to a pair one level coarser,
   and measured that walking deeper changes nothing. The obvious next question is the one this term answers
   by being un-shippable: how much of the pixel does the fetch's OWN set of taps actually stand for? Two
   texels of level k+j are 2^(j+1) texels of the selected level k, so the taps represent

     rep = 1 + SUM_j 2^(j+1)          5 texels at GWALK = 1, 13 at 3

   and the share of a strip F texels long that no tap stands for, 1 - rep/F, was the candidate for the
   material's mean - the near-band walk path being the one place take fifteen left un-washed, since its
   gate (`fLong > 1`) is the SAME expression the magnified share's gate (`fC < 1 && !gnw`) excludes.

   MEASURED, AND IT IS FALSIFIED - by the control, not by the streak. Both copies below, run against the
   same tree with the term switched off (`JSDIR=` + `node tools/view.js mip`, one process per arm, this
   head; the shipped arm is ceiling streak per sector, then the 1-D CONTROL the same probe renders):
     GNDMM 0 (ships)   ceil 48 / 76 / 32 / 24      ctl 55 / 93 / 39 / 33    mip ok
     the share scaled 0.25 / 0.5   the same four rows to the digit, control included
     GNDMM 1              ceil 47 / 75 / 32 / 24  ctl 46 / 74 / 35 / 18    mip FAILS
   Two things that row says, and they are the same thing twice. On the SHIPPED arm the gate barely opens:
   `mipSel` selects the level whose texel is the pixel's footprint rounded up to a power of two, so a
   correctly-selected pixel's long-axis F lands in [1, 2) and `fLong > rep` with rep = 5 is false on
   essentially all of them - one point of streak, inside the +-3 this issue records. Where the gate DOES
   open is a pixel whose selected mip is too fine for its footprint, and that is the 1-D control's
   condition, not the shipped look's: its rep stays 5 while its F runs past 30, so its un-represented
   share runs to the mean and its ceiling streak falls from 55 / 93 / 39 / 33 to 46 / 74 / 35 / 18 - the
   control flattening faster than the arm, which is this issue's signature for a blur (take eighteen,
   same shape as `CGW` at 1 and `GNDFA` off) rather than a filter.
   So `rep` does not fix the fault that killed `CGW`; it only moves the gate's threshold along the SAME
   quantity. Both are in texels of the mip the pixel selected, and no quantity of that kind can tell a
   long strip from a wrong selection - which is the arithmetic behind take fifteen's one point, and the
   reason a third area term is not what is left on this issue.
   GNDMM therefore ships at 0 - main's picture, pixel for pixel, nothing re-keyed - and stays in the tree
   as the one-constant A/B of that claim, beside `gndwash` and `gndwalk`: `DEV.set('gndmean', 1)` is the arm
   and NO argument READS it (the rule #969 set for `gndwalk`). THERE IS NO STRENGTH KNOB, and the review
   round of this branch deleted the one it used to carry: `GNDMMS` was declared and reported by the console
   but read by NEITHER copy, so the page was describing arithmetic the build did not run - the same fault
   #969 removed from `DEV.set('gndwalk')`, and on this issue that class of fault is what once pointed the
   diagnosis at the wrong term. A strength is also the wrong SHAPE for this share: it is a FRACTION of one
   pixel's strip, so above 1 `gW0` goes negative, the weights stop being a convex combination and the term
   is no longer a fetch with a mean in it. The arm is one bit.
   The same round deleted take twenty's `rep` accumulator from BOTH copies. It was still incremented once
   per walked level after take twenty-two replaced the quantity it measured with the per-level reach `2^j`,
   so it cost an add and a shift per level in the hottest loop in the frame to produce a value nothing read.

   #952 TAKE TWENTY-TWO RE-ARMED THAT GATE, AND THE SHAPE DOES MOVE THE DECK - AND IT IS STILL NOT
   SHIPPABLE. Issue #952's decision (comment 7257504084) asked for exactly this shape rather than take
   twenty's `rep`: cap each level's step at the strip its OWN box reaches, `2^j` texels of the level it is
   read from, and send what is left of the strip to the mean - the arithmetic the ceiling half already runs.
   Both copies carry it (`cr` beside `cn`). Measured with `JSDIR=`, one process per arm, `mip`'s four grazing
   seats, floor-side streak: arm 1 gives 27 / 35 / 47 / 34 against the shipped 30 / 37 / 49 / 39 - AT OR
   UNDER the recorded figure on all four sectors, which is acceptance point 1, and the textureless control
   barely moves (15 / 17 / 18 / 16 against 16 / 17 / 18 / 17). So the strings are the un-reached step and the
   mean does take them. AND THE PROBE SAYS NO: the same run fails on all four levels with `NOT BETTER THAN
   THE 1-D CONTROL` - the control (`MIPAX = 0`) mis-selects to a much finer mip, so its `fLong` is enormous,
   its un-reached step is most of the pixel, and the mean flattens IT harder than it flattens the shipped
   frame (control ceiling streak 24 / 53 / 24 / 9 against the shipped arm's 31 / 60 / 29 / 23). The clause
   that has guarded #19 since take one - two-axis selection must beat the 1-D fetch on every level - is
   exactly the falsifier the decision named, and it is the one that reddens: a mean is phase-free, so it
   quiets any frame it is handed, and a share graded on an un-reached strip buys smoothness the selection
   then cannot be credited for. Detail holds (17 / 25 / 30 / 21 against a mush floor of 10 / 13 / 12 / 12),
   so the deck is not porridge; what the shape cannot do is stay inside the fetch's own credit.
   Ship at 1 and `mip` exits 1. Ship at 0, as here, and both copies are main's bytes: `cr === cn`, the mean
   share is 0 and `gW0 === 1 - sum`. The A/B stays for the next reader, who owes a share that is graded on
   something the SELECTION is credited for, not on the strip the taps miss. What the mush arm - a ceiling with NO texture at all, which
   measures 27 / 57 / 24 / 23 here - leaves on these four seats is where the rest of the fan lives, and
   `mip`'s own band rows say it is not out in the far field: at 12 m+ the shipped ceiling streak is 49
   against that textureless roof's 50 on level 0 and 111 against 116 on level 1, so by this probe's own
   rule - a band the mush frame reports at the same or a HIGHER proportion is reporting light and slab,
   not a fetch - the fetch buys nothing past 12 m, and the off-map pixels out there are not an open
   question either (#375 closed completed at b655e29, its rule sitting in BOTH copies of this body).
   What those rows single out is the NEAR band: <4 m ceiling streak 123 against a textureless 38 on level 0
   and 143 against 91 on level 1, while the magnified share CGWN already pays for is four of those points
   (its own row: near-band 119 against a 123 control) and the same band's detail row reads 32 against a
   mush floor of 13. A close roof's per-texel speckle is therefore doing both jobs at once - it is what
   makes a nearby ceiling read as material AND what sweeps the spokes - which makes the one live lead on
   this issue a MATERIAL question in js/10_assets.js, where `ceilBlocks` already gives the roof its
   structure one octave coarser than any fetch term reaches, rather than a 21st fetch term or the light.
   THE LIGHT-RAMP BUYBACK was measured and DECLINED, not deferred: at the shipped look all four levels sit
   INSIDE their accepted bars (48/76/32/24 under 49/78/29/25 + 4), so there is no over-budget streak here
   to pay for by flattening the ground's per-cell light ramp - that ramp is what #495, #829 and the
   bilinear light plane are, and smoothing it would spend `exposure.js`'s pinned medians and the lamp
   pools those changes built. The fan is left at the accepted floor and waits on ADDING light high on a
   wall (#860), not on spreading the light that is already there. */
let GNDMM = 0;

/* #19, TAKE SIXTEEN - THE CEILING WASH, and the measurement that decided its shape.
   Take fifteen falsified COVERAGE (reading the whole footprint from the chain moved the ceiling streak by
   one point), and the scope call then funded the other look: fade a ceiling's texel toward its own
   chain's mean "graded by the pixel's own distance, near ceiling keeping its material". The first version
   of this term was exactly that, with the ramp starting at the census's own 4 m band edge, and it moved
   the ceiling streak 25/30/27/8 -> 24/29/25/6: inside the +-3 point cross-process wobble this issue
   records, so not a result. `mip`'s band row says why, and it is the reason the term is now graded the
   way it is:

     L1 ceiling, streak per distance band, shipped / mush frame with NO texture at all
       <4 m   63 / 11        4-12 m  47 / 44        12 m+  58 / 59

   A ceiling's mid and far bands are ALREADY at their no-texture floor: there is nothing left to average
   away out there - what reads at 4-12 m and 12 m+ is the LIGHT and the geometry, and a distance ramp
   spends its whole authority on the two bands that carry five points. Fifty-two of that level's
   sixty-three points of near-band ceiling gradient are texture. So the grade is the pixel's own FOOTPRINT,
   which is what actually says whether a texel can be placed, and the wash is applied to the share the
   selected level cannot carry:

     F  = the pixel's footprint along its long axis, in texels of the level it selected (take eight's F)
     w  = 1 - min(1, 1/F)                         (CEILING rows only)

   F <= 1 - a pixel whose footprint is one texel or less - keeps its texel exactly, so the ceiling under
   the player is main byte for byte and the near ceiling keeps its grain. Past that, the share of the
   strip the level's box cannot cover goes to the material's mean instead of to a coarser TEXEL: the walk
   (#504) spends that share on level k+1's pair, which still has a hard edge at a world-space boundary,
   and in perspective a row of hard edges at a varying phase is a family of lines through the vanishing
   point. A mean has no edge at any scale or phase. On ceiling rows this term therefore REPLACES the walk
   rather than stacking on it, which also makes those rows one to three texel loads cheaper.
   The target is texAvg's meanNE - the mean of the NON-EMISSIVE texels - because an emissive texel has
   already returned on its light-source path above, and meanNE is the average albedo a LIT pixel converges
   to in the far wash too. Floors keep the walk and are not washed: 64-82% of the FLOOR's own gradient sits
   under 4 m, where its texel is 25 px wide and the deck is the thing the player aims over.

   MEASURED, AND IT DOES NOT SHIP ON. `BANDS=1 node tools/view.js mip`, one process per tree:
     main cf308cb   ceil 25 / 30 / 27 / 8   floor 41 / 42 / 52 / 57   detail 22 / 22 / 30 / 21
     this term      ceil 23 / 28 / 24 / 7   floor 41 / 42 / 52 / 57   detail 21 / 21 / 29 / 21
   Two to four points of a gap whose acceptance is 18 / 20 / 18, against the +-3 point cross-process wobble
   this issue already records. The floor rows are byte-identical (the term cannot reach them) and the
   ceiling's own band rows say where the mechanism runs out of road. L0 ceiling, per band - this term,
   shipped, and the mush frame that carries NO texture at all:
     <4 m   67  vs  69 shipped  vs  19 mush     4-12 m  37 vs 40 vs 34     12 m+  12 vs 15 vs 15
   The mid and far bands are ALREADY at their no-texture floor: out there a ceiling row is light and
   geometry, not texel, so a wash aimed at them spends its authority on five points. The gradient is inside
   4 m, where the fetch is MAGNIFIED, and a second arm that washed the magnified pixels too (w = 1 - F
   below F = 1) moved L0's near band 69 -> 67 and its ceiling 25 -> 23: a magnified pixel is not averaging a
   strip, it is standing inside one texel, and what varies across the row is WHICH texel it stands in - no
   area term reaches that. So CGW ships at 0 - main's ceiling, pixel for pixel, no reference re-keyed - and
   the term stays in the tree as the one-constant A/B of what the wash does and does not own, beside the
   `gndwalk` arm #504 left for the same reason. `DEV.set('gndwash', 1)` is the arm. */
let CGW = 0;
/* #19 TAKE EIGHTEEN - THE MAGNIFIED SHARE, the half take sixteen's gate never reached, AND IT DOES NOT
   SHIP ON. Take sixteen gated its wash `fC > 1`, and a CEILING texel in the near band is tens of pixels
   wide: its footprint is a fraction of a texel, which is exactly the range that guard skips. So every
   earlier reading of "washing the magnified pixels does not work" was measured inside an `if` that never
   ran on those rows - this repo's own trap, a check that cannot fail has not been tested.

   The term below is that arm run where it DOES reach: on a ceiling pixel whose long-axis footprint F is
   under one texel, share w = 1 - F of its material's own chain mean replaces the one magnified texel, so
   a pixel at F = 1 is byte-identical to main and a heavily magnified one converges to the mean. It is a
   ROW/PX constant exactly like the wash above, it is disjoint from the walk (whose gate is `fLong > 1` on
   the same expression), and it is gated off on a chain whose selected level IS the chain end - that gate
   exists for the probe: the MUSH control swaps every mip for the last one, and a wash that fired there
   would rewrite the negative control into the frame under test, which is a vacuous pass, not a pass.

   MEASURED, AND IT IS NOT THE NEAR BAND. `node tools/view.js mip`, one process per tree, this term at 1
   against main's js with `JSDIR=`:
     ceiling streak   41 / 54 / 29 / 22  ->  40 / 53 / 25 / 22      (bar is 18 / 20 / 18)
     ceil <4 m        110 / 95 / 108 / 0 ->  107 / 92 / 80 / 0      (the no-texture control is 50/20/29/0)
     along-row detail  26 / 26 / 30 / 23 ->  25 / 26 / 28 / 23      (mush 11 / 8 / 6 / 8 - still 2-4x it)
   So one level comes down four points and the other three by one or nothing, inside the +-3 point
   cross-process wobble this issue already records, and the near band - the band the fan lives in - moves
   3 / 3 / 28 points against the 60 to 80 it would have to move to reach its own no-texture floor. A
   magnified ceiling pixel is not standing inside a texel whose identity is the gradient: at F under 1 the
   fetch is ALREADY the pair plus the second-axis lerp (#19 takes three and nine), and what is left along
   the row is the LIGHT gradient and the slab geometry, which no share of a mean can smooth. That closes
   the magnified fetch as a lever, the same way take sixteen closed the far one, and it is why CGWN ships
   at 0 - main's ceiling, pixel for pixel, no reference re-keyed. `DEV.set('gndmag', 1)` is the arm, beside
   `gndwash` (the far share) and `gndwalk` (the walk) for the same reason: one-constant A/Bs of what the
   fetch does and does not own.

   THE INSTRUMENT IS BUILT NOW: `mip` has an arm row that renders this term and asserts the ground-pass
   digest MOVED, every moved pixel sits above the horizon, and the deck comes back byte-identical - so
   "the term reaches the ceiling" is a verdict that can fail, not a sentence in this comment, and the
   falsification above is what the row measures rather than what it asserts. Delete either copy of the
   term and that row goes red.

   #19 TAKE NINETEEN - IT SHIPS. The ruling on the issue (2026-10-24) funded exactly this reach: "make the
   shipped ceiling wash reachable when the pixel's footprint is one texel or less (F <= 1) in BOTH
   ground-pixel copies, hold the detail figure above the mush margin, and then convert the ceiling-fan row
   to a KNOWN row at whatever the measured baseline turns out to be". Both copies already carried the term
   and the `fC > 1` guard is disjoint from it, so shipping it is one constant. MEASURED at this head with
   `node tools/view.js mip`, one process per arm, ceiling streak / near-band streak / along-row detail
   against that level's own bar and the mush frame's detail:
     term OFF  40 / 64 / 23 / 21      near 83 / 112 / 119 / 0     detail 23 / 28 / 27 / 24
     term ON   39 / 62 / 18 / 21      near 81 / 106 /  78 / 0     detail 23 / 28 / 27 / 24
     bar       18 / 20 / 18 / n-a     mush    11 /  9 /  6 /  9
   Level 2 comes down five points and MEETS its bar (18 <= 18) with its near band 119 -> 78; levels 0 and 1
   give one and two. The kill criterion is `detail` falling toward mush and it did not fire: the shipped
   frame's along-row detail is 27 / 28 / 29 / 24 where main reads 27 / 29 / 30 / 24, against a mush floor
   four to five times lower - one point given up on two levels and nothing on the other two.
   Frame mean moves by <= 0.1 luma (45.5 / 44.9 -> 45.0 / 67.6 -> 67.7), so this is a filter, not a relight.
   `DEV.set('gndmag', 0)` is the A/B and the probe renders that arm as its own control. */
let CGWN = 1;
const gwd = new Array(GWN), gww = new Float64Array(GWN), gws = new Float64Array(GWN),
      gwmw = new Int32Array(GWN), gwox = new Int32Array(GWN), gwoy = new Int32Array(GWN),
      gwmk = new Int32Array(GWN * 2);            // masks, [x,y] per level

/* #19, TAKE THREE - THE FETCH. The two terms above are not what combs a plane, and neither is the mip
   choice. On the row loop's own pixels - the NEAR and MID field - what combs it is that the pass takes
   ONE texel per pixel. A row walks its plane by (wxs,wys) per column, which on a plane of this world is a
   FRACTION of a texel: measured on a ceiling row at the level-0 cam1 seat, the texel index does not change
   at all along most of the row. So the pixel is smaller than the texel it reads, the tile is magnified,
   and every texel of the material is drawn as a hard-edged strip whose long direction is the line from the
   pixel to the vanishing point - the material's own grit becomes a radial comb, floor and ceiling alike,
   at every distance. Walls, props and bodies never wear it because they are fetched with texBil(), which
   has always interpolated. The fix is that interpolation ACROSS the footprint's short side, and it costs
   ONE extra texel load and one lerp; a full bilinear costs three loads and four mults a channel for
   little more than this buys, and most of what it adds is blur. Which axis to lerp is decided per ROW from
   the row's own deltas (the long side is the column delta, so the axis the walk crosses texel boundaries
   along is the one with the larger component), and the deferred copy decides it from its pixel's OWN
   footprint, exactly as the axial pair already does.
   Measured against this same tree with GNDFT 0 (`view.js mip`): ceiling streak 42 -> 38, 52 -> 48,
   84 -> 75, 27 -> 26 and floor 64 -> 58, 92 -> 87, 104 -> 93, 74 -> 66, with the `detail` column held well
   above its mush control - smoothing, not blur. GNDFT 0 = one texel per pixel as this shipped, 1 = the
   lerp, so the A/B is one DEV.set call and the frame visibly changes.

   Two things this does NOT reach, both named rather than cropped. The FAR field is not painted by this
   loop at all: 18,704 pixels of the level-0 cam1 frame go through groundPixel(), 53-64% of every row of
   the bright ceiling wedge, and take four (there) is what fixed that half. And one control that got run
   here is a trap worth naming: swapping the ceiling for a flat grey texture collapses the far-band
   gradient from 13 to 4 - while also lifting that band's mean luminance from 85 to 123, where it clips.
   A render difference can see geometry, never the shading inside it; at a grey that does not clip the same
   swap leaves the far band at -61%, and the term that is left there is the light, not the texel. */

/* The lightmap as a plane each PIXEL walks (#19). Stored per cell as
     value(fx,fy) = V + A*fx + B*fy + D*fx*fy  per channel,
   with V the cell's own colour light (clamped intensity x tint - the product both pixel bodies already
   multiply the texel by), A the slope to the cell to the RIGHT, B the slope to the cell BELOW, D the
   cross term (diagonal - right - below + own). This is not an approximation of a bilinear: it IS the
   bilinear of the four cells around the point, written so a pixel can ADVANCE it, and `cellLightAt`
   (js/20_level.js:254) is the same map sampled at a point that the WALL pass has always used - the
   ground was the only pass that quantized to one cell value, which is why walls never wore the fan.
   The cross term is not a refinement. Drop it and three bad things happen at once, all of them measured
   on the first version of this pass: the patch stops being a CONVEX combination (past fx+fy = 1 a cell
   brighter than both neighbours extrapolates its far corner BELOW zero, which is not dark, it is
   negative light, and it clamps to black fill - `heights`' pit config read 3.13% of the frame that way);
   it becomes DISCONTINUOUS across the fy = 1 edge, and a discontinuity in perspective is a spoke, which
   is the defect this is here to remove; and it DOUBLE-COUNTS the two taps it knows - a dark cell with a
   lamp to its right and below rendered (Vright+Vbelow)/2 over its whole area instead of the four-tap
   mean, which is what put the frame at mean 57.7 with 0.63% blown pixels where main reads 52.4 / 0.00%.
   Along a row the patch is quadratic, so a pixel carries TWO increments (the slope, and the slope's own
   slope) and the whole thing still costs two adds a channel - the reason this is affordable in the
   hottest loop in the game. A tap outside the map is 0, which is exactly what the shipped path gives an
   off-map column: white tint, light 0. The #21 light ceiling is applied PER CELL here, so it stays a
   property of the grid rather than of which path painted the pixel, and because every tap is clamped and
   the four weights sum to 1, a bilinear cannot deliver above it either. */
function buildLightRamp() {
  const N = MAP.w, NN = N * N, lm = MAP.light, lt = MAP.lt, n3 = N * 3, lgc = LGCAP;
  if (!GLC || GLC.length < NN * 12) GLC = new Float64Array(NN * 12);
  const hasL = !!lm && !!lt && NN * 3 <= lt.length;
  for (let y = 0; y < N; y++) {
    const r0 = y * N, hasD = y + 1 < N;
    for (let x = 0; x < N; x++) {
      const i = r0 + x, k = i * 12;
      let vr = 0, vg = 0, vb = 0, ur = 0, ug = 0, ub = 0, wr = 0, wg = 0, wb = 0, dr = 0, dg = 0, db = 0;
      if (hasL) {
        const i3 = i * 3, a = lm[i] > lgc ? lgc : lm[i];
        vr = a * lt[i3] / 128; vg = a * lt[i3 + 1] / 128; vb = a * lt[i3 + 2] / 128;
        if (x + 1 < N) {                            // BOTH axes tested before an index is used: an
          const j3 = i3 + 3, b = lm[i + 1] > lgc ? lgc : lm[i + 1];   // index is one number and an x of
          ur = b * lt[j3] / 128; ug = b * lt[j3 + 1] / 128; ub = b * lt[j3 + 2] / 128;   // -1 is a valid
        }                                          // one for somewhere else in the level (AGENTS.md)
        if (hasD) {
          const j3 = i3 + n3, c = lm[i + N] > lgc ? lgc : lm[i + N];
          wr = c * lt[j3] / 128; wg = c * lt[j3 + 1] / 128; wb = c * lt[j3 + 2] / 128;
          if (x + 1 < N) {                          // the DIAGONAL tap. Without this one the patch is a
            const j32 = j3 + 3, e = lm[i + N + 1] > lgc ? lgc : lm[i + N + 1];   // plane, not a bilinear,
            dr = e * lt[j32] / 128; dg = e * lt[j32 + 1] / 128; db = e * lt[j32 + 2] / 128;  // and a plane
          }                                         // is what drew the spokes in the first place.
        }
      }
      GLC[k] = vr; GLC[k + 1] = vg; GLC[k + 2] = vb;         // V. The pixel bodies take this from their
      GLC[k + 3] = ur - vr; GLC[k + 4] = ug - vg; GLC[k + 5] = ub - vb;   // own shipped `li * tint` and
      GLC[k + 6] = wr - vr; GLC[k + 7] = wg - vg; GLC[k + 8] = wb - vb;   // read only the SLOPES, so V
      GLC[k + 9] = dr - ur - wr + vr; GLC[k + 10] = dg - ug - wg + vg;    // stays exactly what #21
      GLC[k + 11] = db - ub - wb + vb;                                     // clamped at the site.
    }
  }
}

/* #375: does this landing point have NO light tap left? The ground light field is a bilinear whose
   taps are the four cells around the lattice point, and a tap off the map reads 0, so the question is
   answered by the SAME index guard the two tap loops use (`ix >= N`, never `ix > N`): with
   gx = floor(cx) the taps are gx and gx + 1, so an axis has an in-map tap while gx <= N - 1, i.e while
   cx < N - the HIGH side is one cell tighter than the low side, where gx = -1 still leaves the tap at
   cell 0. Getting that asymmetry wrong is not a cosmetic mislabel: it is why the collar census counted
   192 sites at the level-0 cam1 seat that had light nowhere to come from and reported a dark collar,
   which is the observation that made #375's row half look untestable. Every ray that exits this level
   exits through its EAST or SOUTH edge, where a point in [N, N + 1) has no tap at all, so the sites
   that ran were sites the rule cannot light. Both axes are tested on their own because a cell index is
   one number (AGENTS.md). Called only on off-map pixels, never on the in-map path, so the shipped cost
   is the branch that skips it, and no pixel depends on the answer: the four call sites are all inside
   `if (cnt)`, which is why this file's md5 does not move with it. */
function offMapClear(cx, cy, N) {
  return cx <= -1 || cx >= N || cy <= -1 || cy >= N;
}

/* The mip for a ground pixel from the WORLD footprint of one pixel, given the two screen-axis
   deltas in world units: (ax0,ax1) is how far the sampled point moves along a row, (ay0,ay1) how
   far down a column. For a plane the row delta is plane*step*d, which is ALMOST constant in
   length across the frame, while the column delta is raydir*d/|p| and grows as 1/p^2 - so a floor
   seen obliquely covers a long thin strip of world, and selecting from one axis alone takes a mip
   far too small and streaks along the view direction (issue #19). The old form weighted the u
   component of the row delta at 1 and its v component at 0.001, so looking down a corridor axis,
   where planeX is 0, it read a footprint of 0 and held mip 0 over the whole floor.
   The larger axis wins, unless it is more than MIPAR times the other: a footprint elongated past
   that would buy a smaller mip than the well-sampled axis needs, blurring detail nothing occludes,
   because there is no anisotropic filter here to keep the fine axis sharp. Mip k is the level whose
   texel is at least one pixel wide, floor(log2(rho)) - the cascade below is that, in mip-0 texels
   per pixel. */
function mipSel(ax0, ax1, ay0, ay1, sc, tex) {
  const m = tex.mips, n = m.length;
  let k;
  if (!MIPAX) {                                             // the shipped 1-D term, control only
    const t = Math.abs(ax0 * sc) + Math.abs(ax1 * sc) * 0.001;
    k = t >= 0.5 ? (t >= 2 ? (t >= 4 ? 3 : 2) : 1) : 0;
  } else {
    const ws = m[0].w * sc;                                 // mip-0 texels per world unit
    const ax = Math.sqrt(ax0 * ax0 + ax1 * ax1) * ws;
    const ay = Math.sqrt(ay0 * ay0 + ay1 * ay1) * ws;
    const rho = ax >= ay ? ax : ay < ax * MIPAR ? ay : ax * MIPAR;
    k = rho >= 16 ? 4 : rho >= 8 ? 3 : rho >= 4 ? 2 : rho >= 2 ? 1 : 0;
  }
  return k < n ? k : n - 1;
}

/* THE MARCH'S PLANE INVENTORY - what the march costs and why much of it is free.
   A planeAlong answer is always STRICTLY NEARER THAN THE CALLER'S OWN SOLVE: both branches require the
   candidate to be on the far side of the eye AND to solve nearer than `cap`, and `cap` is at most the
   distance at which the caller's plane solves. Both branches also answer a plane the GRID HAS at a cell -
   a floor (`fzs*ZQ`), a boundary's floor, or a ceiling plane (`ceilAt`) - so which altitudes exist at all
   is a property of the LEVEL, not of the ray, and there are only a handful of them.
   So collect them once per frame that marches at all (one O(1) step per cell) and keep the two that
   matter as SCALARS against the frame's eye altitude: the lowest altitude above the eye and the highest
   one below it. Because distance grows monotonically as the candidate moves away from the eye, the FIRST
   candidate on the far side is the only one whose reach decides the answer - so the test is that
   candidate's own predicate, three flops, no loop and no call: if the nearest altitude on this side of
   the eye does not solve inside `cap`, no altitude does, and the walk would run to its cap (up to 40
   crossings on a far row) and hand back the caller's `pl`. Skipping it is therefore not "probably fine":
   it removes no answer, only a walk that could not produce one. The rows #170 exists for - a slab's floor
   between the eye and its own ceiling plane, the 971 px of the L3 stack - hold such an altitude, so they
   still march. Altitudes outside the indexed range disable the test rather than skip on a guess, and a
   plane exactly at `cap` solves no nearer, which is the same answer the branches' comparison gives. */
/* MARCH-SKIP KILL SWITCH — `topUpEnabled`'s idiom (js/20_level.js:1079): a name a probe can reassign
   from outside, so the same process can time the march with the skip and without it. `let`, not `const`,
   for exactly that; `tools/smoke.js`'s pooled raster row flips it batch by batch to A/B the two arms on
   one layout in one context (#170). OFF the skip is a no-op and `planeAlong` walks as it did before this
   file changed; ON is the shipped path. The two arms are pixel-identical — the skip removes a walk that
   cannot answer, it does not change an answer (see buildPlaneInv) — and `view.js flatparity`'s records
   hold with the switch either way, which is what makes the paired timing a measurement of time. */
let marchSkipEnabled = true;
/* #518 KILL SWITCH — the same idiom, for the FLOOR half of the deferred ground pass: ON walks the ray
   with `planeAlong`, OFF runs the fixed point that ADOPTS a lower plane further along. A probe flips it
   batch by batch in one context, so the disagreement census and the paired timing are one measurement
   on one layout rather than two builds. */
let floorWalkEnabled = true;
/* #518 KILL SWITCH, take two — the FAR HALF of the same decision. `floorWalkEnabled` walks the ray up to
   the solve of the plane it was handed; this switch lets the walk keep going PAST that solve on the one
   column shape where the walk has already proved the handed plane is not the surface in the way: the ray
   walked across a boundary into a cell whose own floor is LOWER, so at the cap the ray is still standing
   over open air and the surface it arrives at lies further out. OFF is the shipped behaviour (the queued
   plane's solve, painted as far as the eye can see); ON answers the floor the ray arrives at. Same idiom
   as `floorWalkEnabled` and `marchSkipEnabled` so a probe A/Bs both arms in one process. */
let floorFarWalk = true;
/* #960 THE CEILING HALF OF THE SAME DECISION, and the mirror image of #518's complaint. The floor half
   got the far arm and the ceiling half was withheld from it on purpose: there, a ray that leaves its cell
   ABOVE the neighbour's ceiling has reached a slab edge the wall pass owns (the CZBAND control). But the
   other shape is not a slab edge at all: the ray leaves a LOW ceiling — the underside of a slab it has
   walked out from under — into a cell whose own ceiling is HIGHER, so the surface it arrives at lies
   FURTHER out than the solve of the plane it was handed, and the march's own reach limit refuses to look
   for it. The slab's underside is then painted stretched past its own edge, and which cell supplies the
   answer is re-decided as the eye moves: walk half a metre and the roof overhead changes surface in the
   same part of the frame (issue #960, seats 18.50,8.50 and 18.94,8.68 of the ABATOIR deal).
   ON runs that mirror: at the cap break, standing in an AIR cell whose own ceiling is more than half a
   quantum ABOVE the handed plane, extend the reach once to that ceiling's own solve and let the loop's
   existing arrival test answer it — the same per-cell test, the same riser test, no new answer type.
   OFF is the shipped behaviour. The FLOOR half's expression is untouched, so the floor half cannot move. */
let ceilFarWalk = true;
let gndFloorWalk = 0;      // deferred floor pixels whose PLANE the walk answered (census: view.js cull)
let gndFloorFar = 0;       // deferred floor pixels whose PLANE the FAR arm answered (census: view.js cull)
let gndCeilFar = 0;        // #960 ceiling pixels whose PLANE the mirrored far arm answered (census: view.js cull)
/* #518 THE DISTANCE A MARCH'S RISER ANSWER MEANS. `planeAlong` returns a PLANE and every caller turns it
   into a distance by SOLVING it - d = (plane - eyeZ) * BH / |p| - which is right for the per-cell case
   (the ray reaches that plane while it is still inside the cell that owns it) and wrong for the riser
   case. A ray that slips under a floor can be BELOW that floor already when it crosses the boundary: the
   plane's own solve is then BEHIND the crossing, in a cell the ray passed through earlier and whose floor
   was lower, so painting the crossing's face at the plane's solve paints a surface at a distance the ray
   was in open air. `slabT` already answers such a pixel with the CROSSING (`return tOut`) and that is why
   the #192 deck faces are honest while the march is not; this is the same fact carried out of the march.
   -1 = the plane's own solve places the answer (bit for bit what shipped). >= 0 = the crossing distance
   along (dir + plane*cam) places it, and a caller that stores a depth must store THIS number. Read
   immediately after the call, like any other out-parameter. */
let gWalkT = -1;
/* #518 DID THE MARCH NAME A SURFACE AT ALL. `planeAlong` answers with a PLANE, and "the plane it hands
   back is the plane it was handed" has two completely different meanings: the walk reached the cell that
   carries that plane (an answer), or the walk ended at the void, at a solid column or at its own reach
   without ever arriving at a surface (no answer). Callers cannot tell them apart from the plane alone,
   and the difference is the whole of #516/#517: a deferred floor pixel left on a plane the ray never
   arrived at is painted at that plane's solve - the deck's altitude stretched to the horizon - while
   the honest statement is that the ray has NO surface and the pixel belongs to the far band. So the
   walk sets this to 1 at each of its two answering breaks and 0 everywhere else. Read immediately
   after the call, like `gWalkT`; nothing else between them may march. */
let gWalkHit = 0;
/* #518 THE CAP IS A REACH LIMIT, NOT A SURFACE. Everything below keeps `planeAlong`'s documented contract
   — answer the first surface honestly in the way, or hand the caller's plane back — and the contract's
   reach limit stays the caller's own solve, because `buildPlaneInv`'s skip is written against it. The one
   case the contract gets wrong is the FLOOR half of the deferred ground pass: a pixel queued from a raised
   deck is handed the DECK's plane, its cap is therefore the deck's own solve, and a ray that walks off the
   deck's edge into a lower cell reaches the lower floor beyond a limit nothing in the geometry put there.
   The march then hands the deck's plane back and the deck's altitude is painted stretched past its own
   edge (#516 from the deck, #517's own edge, #515's treads). So one bounded extension is allowed: at the
   cap break, if the cell the walk stopped in is AIR and its own floor is more than half a quantum BELOW
   the handed plane, the walk continues to THAT floor's own solve (clamped to the same FARB * 4 the cap
   uses) and the loop's existing arrival tests decide the answer. Once per march, never on a column that
   crossed no such boundary, and never on the CEILING half — there a ray above the neighbour's ceiling has
   reached a slab edge the wall pass owns, which is what the CZBAND control exists to catch. */
const PV_W = 128;                                    // plane/ZQ indices [-64 .. 63] = altitudes -16 .. 15.75 m
const PV_FLAG = new Uint8Array(PV_W), PV_VAL = new Float64Array(PV_W);
let PV_N = 0, gPVSer = -1, gPVFz = null, gPVCp = null, gPVWide = 0;
let gPVEye = NaN, gPVAbove = Infinity, gPVCbelow = -Infinity, gPVFmin = -Infinity, gPVCmax = Infinity;
function buildPlaneInv() {
  const fzs = MAP.fz, cp = MAP.ceilPlane, n = fzs && cp ? fzs.length : 0;
  PV_FLAG.fill(0); gPVWide = cp && fzs ? 0 : 1;
  let fmin = Infinity, cmax = -Infinity;
  for (let i = 0; i < n; i++) {
    let v = fzs[i] * 4;                              // floors: fz * ZQ, and 4*ZQ is exactly 1
    if (v < fmin) fmin = v;                          // #518: also the LOWEST floor, see the far-aware skip
    v = cp[i] * 4;                                   // #960: and the HIGHEST ceiling, see the same skip
    if (v > cmax) cmax = v;
    if (v >= -64 && v <= 63 && v === (v | 0)) PV_FLAG[v + 64] = 1; else gPVWide = 1;
    v = cp[i] * 4;                                   // ceilAt; a solid column's floor counts too
    if (v >= -64 && v <= 63 && v === (v | 0)) PV_FLAG[v + 64] = 1; else gPVWide = 1;
  }
  PV_N = 0;
  for (let k = -64; k <= 63; k++) if (PV_FLAG[k + 64]) PV_VAL[PV_N++] = k * ZQ;
  /* #518 THE LOWEST FLOOR THE LEVEL HAS, in metres, or -Infinity if the inventory is not usable (a wide
     grid, or no grid at all), which is the value that makes the far test always say "something may be
     down there" - the safe direction, since gPVWide already turns the skip off in that case. */
  gPVFmin = fmin === Infinity ? -Infinity : fmin * ZQ;
  gPVCmax = cmax === -Infinity ? Infinity : cmax * ZQ;   // #960, same safe direction: Infinity = may walk
  gPVSer = gSer; gPVFz = fzs; gPVCp = cp; gPVEye = NaN;      // the split is rebuilt on the first march
}
/* The two altitudes the test needs, as of this eye altitude: ascending values, so two short scans, and
   only when the eye moved - which is once per frame, renderWorld having set eyeZ once. */
function splitPlaneInv() {
  gPVAbove = Infinity; gPVCbelow = -Infinity;
  for (let i = 0; i < PV_N; i++) if (PV_VAL[i] > eyeZ) { gPVAbove = PV_VAL[i]; break; }
  for (let i = PV_N - 1; i >= 0; i--) if (PV_VAL[i] < eyeZ) { gPVCbelow = PV_VAL[i]; break; }
  gPVEye = eyeZ;
}

/* Which plane's own CELL reaches the point this ray arrives at: march the ray from the eye cell and
   take the first surface honestly in the way - the plane of a cell the ray reaches while it is still
   INSIDE that cell, or the floor of a boundary whose slab closes over the ray's altitude. Altitude is
   a property of the ROW and not of the plane: the engine's d is a PARAMETER along (dir + plane*cam),
   whose length varies from 1 at the centre to sqrt(1+plane^2) at the corners, and z = eyeZ -+ d*absP/BH
   is exactly the same expression castGround solves - so the march, the row and the deferred body all
   count the same units and a crossing is a comparison rather than a solve. (Marching EUCLIDEAN
   distances instead - the obvious DDA - reads every boundary ~1.1x further away than the row counts it
   and repaints a low corridor's ceiling with the tall room behind it: measured 2106 CZBAND px in rows
   102..109, plane 2.00 at 7.57 -> 1.00 at 2.52, for a ray that clears the doorway before it rises.)
   This is the rule the per-cell solver was approximating: solving a plane across the whole ray answered
   a ceiling pixel at 10 m when the floor of the cell one boundary out stopped the same ray at 2.5, and
   a prop standing on that floor drew through the slab (#170). Returns `pl` when nothing nearer
   intervenes, so a caller that queued `pl` keeps the answer it had.
   The CEILING side of a closing is deliberately not answered with a plane: a ray that leaves its cell
   ABOVE the neighbour's ceiling has come to the edge of a slab, which is a face the wall pass owns,
   and painting the neighbour's ceiling plane back across that room is the phantom the CZBAND control
   in `view.js cull` exists to catch. Marches that end there are counted in gndWalkEdge, not guessed.
   A flat level answers on the eye's own cell at the row's own distance, which is the shipped
   arithmetic bit for bit, and the row only calls this when a plane differs or the grid has a step. */
function planeAlong(rx, ry, pl, isF, absP, farOK) {
  gWalkT = -1;                                   // #518: unless a riser answers, the plane's solve places it
  gWalkHit = 0;                                  // #518: until a break names one, this ray reached nothing
  const N = MAP.w, cellArr = MAP.cell, fzs = MAP.fz, cp = MAP.ceilPlane;
  const ax = rx > 0 ? rx : -rx, ay = ry > 0 ? ry : -ry;
  const sgn = isF ? -1 : 1;                          // floors below the eye, ceilings above it
  const rise = sgn * absP / BH;                      // world altitude per unit of the ray's PARAMETER
  const invAbsP = BH / absP;
  const dzPl = (pl - eyeZ) * sgn;
  let cap = dzPl > 1e-9 && dzPl * invAbsP < FARB * 4 ? dzPl * invAbsP : FARB * 4;
  let farGo = 0;                                     // #518: the reach may be extended once, ever
  /* the plane-inventory skip, see buildPlaneInv: the nearest altitude this level has on this side of the
     eye does not solve inside this ray's reach, so no altitude does and the walk has no answer to find */
  if (marchSkipEnabled && dzPl > 1e-9) {
    if (gPVSer !== gSer || gPVFz !== fzs || gPVCp !== cp) buildPlaneInv();
    if (gPVEye !== eyeZ) splitPlaneInv();
    if (!gPVWide) {
      const plQ = (isF ? gPVCbelow : gPVAbove);      // nearest altitude this level has on this side
      const dpQ = (plQ - eyeZ) * sgn;
      /* #518 THE SKIP MAY NOT SPEAK ABOUT A PLANE IT NEVER LOOKED FOR. "No altitude solves inside the
         cap" is a proof that the walk finds NOTHING NEARER; it is not a proof that the walk finds
         nothing, because the FAR arm's whole case is a floor further along the ray whose solve lies
         OUTSIDE this cap. A deferred floor pixel queued on a raised deck is handed the deck's plane,
         which is also the highest floor altitude below the eye, so its solve IS the cap, the test below
         is false for the level's own plane, and the skip returned `pl` before the loop - which is why
         every rule written at the cap break was measured inert. The skip may only do that when the
         level holds no floor altitude below the handed plane at all: then no ray can walk off the band
         onto anything lower, the far arm has nothing to answer, and the shipped arithmetic stands bit
         for bit (a flat level: `gPVFmin === pl`, so this is exactly one compare and no march). On the
         CEILING half the far arm never runs (`isF`), so the test is the shipped one unchanged. */
      const farMay = farOK && (isF ? (floorFarWalk && gPVFmin < pl - ZQ * 0.5)
                                   : (ceilFarWalk && gPVCmax > pl + ZQ * 0.5));
      if (!(dpQ > 1e-9 && dpQ * invAbsP < cap) && !farMay) { gWalkHit = 1; return pl; }
    }
  }
  let cx = camX | 0, cy = camY | 0, tIn = 0, g = 0;
  const sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1;
  let tx = ax > 0 ? (rx > 0 ? cx + 1 - camX : camX - cx) / ax : 1e30;
  let ty = ay > 0 ? (ry > 0 ? cy + 1 - camY : camY - cy) / ay : 1e30;
  /* THE CROSSING BUDGET MAY NOT BE SHORTER THAN THE REACH THIS MARCH DECLARES. The walk ends when the
     next boundary passes `cap` (:1124), and a boundary advances the parameter by `1/ax` or `1/ay`, so a
     ray meets `ax + ay` crossings per unit of it: up to `cap * (ax + ay)` crossings to reach its own
     `cap`. A fixed 40 was therefore a SECOND, shorter reach hiding inside the first - any pixel whose
     caller's plane solves further out than 40 bought about 0.58 of a crossing per metre was counted as a
     march that ran out of tries while the march had in fact nothing left to find. Measured on the dealt
     `pit` poke at the level-1 seat (`view.js heights`): a ray 8 px below the horizon, caller's plane
     1.5 m under the eye, `cap` 63.38, and 40 crossings buys it 33 m of walk - so it reported
     not-converged and returned exactly the plane a full walk returns. The budget now follows `cap` and
     this ray's own `ax + ay`, and stays 40 whenever 40 already covers the reach, which is every pixel the
     shipped arithmetic ever walked to a plane: the change is inert on a pixel that used to converge, and
     only ever buys more walk on a pixel that used to run out. `reSolveBad` and the `heights` row are
     UNTOUCHED apart from reading the budget it walks, so a build that walks less than its own reach still
     goes red on this row. */
  let gMax = Math.max(40, Math.ceil(cap * (ax + ay)) + 2);
  for (; g < gMax; g++) {
    const tOut = tx < ty ? tx : ty;
    if (!(tOut < cap)) {                             // nothing between the eye and the point in question
      const ie = cy * N + cx;
      const inAir = cx >= 0 && cy >= 0 && cx < N && cy < N && !cellArr[ie];
      /* #518 REACHING THE CAP IS AN ANSWER ONLY IF THE CELL YOU STOP IN HAS A SURFACE. The loop-entry
         break two lines below already says a void and a solid column have no plane of their own; the cap
         break said "the ray reached the plane it was handed" whether or not the cell it stopped in carries
         one, and the two together are inconsistent for the same cell. It matters because the deferred
         floor body reads gWalkHit as "this ray arrived somewhere": a march that walks off the level at
         its own cap left that flag set, so the pixel kept the LAST AUTHORED plane's solve - a floor
         altitude stretched over ground the level does not have - instead of falling to the band datum the
         row's own far fill and the `slabT`-says-nothing clause already use. Measured at pose C (the band
         edge, 26x26 level, stage 15x7): row 22, cols 132..418 store 23.05 m, the queued deck plane 0.00's
         own solve, where the same ray's band datum answers at 7.68 m and the march names nothing. A march
         that stops IN an air cell at the cap still claims its plane, exactly as before, so a flat or
         wholly on-map level moves no pixel - and on a flat level the plane-inventory skip above returns
         long before this line. */
      gWalkHit = inAir ? 1 : 0;            // #518 an answer needs a surface where the walk ended, not only reach
      let goOn = 0;                                   // #518: 1 only where the block below extends the reach
      if (inAir) {
        const pe = isF ? fzs[ie] * ZQ : cp[ie];      // the march is standing in a cell whose own surface
        /* #518 THE CAP BREAK MAY NOT OUTRANK THE ARRIVAL IN THE CELL IT STOPPED IN. The loop tests the
           cell it is standing in one line LATER (:1630), so a march whose next crossing is at or beyond
           its reach answers nothing from that cell and hands the CALLER's plane back. That is wrong in
           exactly one case, and it is the case #517's seat is made of: the far arm has extended `cap` to
           the solve of the lower floor this ray is over, the march walks up to that solve, the cap test
           fires before the arrival test, and the pixel is painted with the deck it was queued on. Measured
           at pose C's PAST window with an exit census on the march (this cycle): 1316 of 1316 failing px
           end at THIS break, standing in an air cell whose own floor is `0.00`, while the same ray handed
           a plane below every floor answers `0.00` at 4.53 m and the queued `1.00` solves at 1.50 m. The
           far arm was already running for these pixels and still returned the queued plane, which is why
           every rule written at the extension itself measured inert.
           So apply the loop's OWN arrival test here, with `cap` in place of the crossing's `tOut`: the
           surface of the cell the march stopped in answers this pixel if its solve lies inside the span
           the march actually travelled. Nothing new is invented - the plane is the one the ray is standing
           over and the distance is its own solve, which cannot exceed the reach. A march that crossed no
           height boundary cannot satisfy it (`pe === pl` on a flat level, and any `pe` nearer the eye than
           `pl` was answered by the cell test on an earlier iteration), so a flat level costs two compares
           and moves no byte, and the CEILING half is excluded by `isF` as everywhere else in this block. */
        if ((pe - eyeZ) * sgn > 1e-9 && Math.abs(pe - pl) > ZQ * 0.5) {
          gndWalkEdge++;                             // is not the answer: a slab edge
          /* #518 THE EDGE IS NOT THE END OF THE RAY. `pe` is the floor of the cell the march is standing
             in and it is LOWER than the plane it was handed, so the ray has crossed off the band the
             pixel was queued on and is still in the air over the drop: the surface it arrives at is
             `pe`'s own plane, at (eyeZ - pe) * BH / |p|, which the cap has been refusing to look for.
             Extend the reach to that solve and let the loop go on answering the way it already does —
             the SAME per-cell arrival test and the SAME riser test, no new arithmetic, no new answer
             type. The ceiling half is excluded by `isF` (a slab edge, stated above); a floor whose cell
             carries the plane the march was handed fails the half-quantum test and never gets here, so
             a flat level, and every column that crossed no height boundary, costs one compare. */
          const farShape = farOK && (isF ? (floorFarWalk && (pe - pl) < -ZQ * 0.5)
                               : (ceilFarWalk && (pe - pl) > ZQ * 0.5));   // #960: the mirror, a HIGHER ceiling
          if (!farGo && farShape) {
            farGo = 1;
            const tPe = (pe - eyeZ) * sgn * invAbsP;
            if (tPe > cap) {
              /* PAST THE NEXT BOUNDARY, NOT JUST PAST THE FLOOR'S SOLVE. The cap test sits at the top of
                 the loop, BEFORE the per-cell arrival test, so a new cap that still sits at or short of
                 this cell's own exit would break again on the next iteration without ever letting the
                 body answer the cell it is standing in — the extension would buy nothing but a compare.
                 Pushing the reach one epsilon past `tOut` is what gives the existing arrival test its
                 chance; where the floor's own solve is further out, `tPe` is the reach. */
              let capFar = tPe < FARB * 4 ? tPe : FARB * 4;
              if (!(capFar > tOut)) capFar = tOut + 1e-9;
              const gFar = g + Math.ceil((capFar - tIn) * (ax + ay)) + 2;   // crossings to reach its own cap
              cap = capFar;
              if (gFar > gMax) gMax = gFar;           // never end short of the reach this march declares
              goOn = 1;
              /* #960: the two halves are counted separately. `gndFloorFar` was the shared bump, so the
                 ceiling half of this decision — the one this line now carries — was invisible in every
                 census while its own counter sat declared and dead. A counter write moves no pixel. */
              if (isF) gndFloorFar++; else gndCeilFar++;
            }
          }
        }
      }
      const peCap = inAir && isF ? fzs[cy * N + cx] * ZQ : pl;   // the cell the march stopped in, floors only
      if (!goOn && inAir && isF && (peCap - pl) < -ZQ * 0.5) {
        /* #518 THE ARRIVAL TEST, CLIPPED AT THE CAP. The loop applies its per-cell arrival test one line
           later (:1630), so a march that runs out of reach never gets to ask the question about the cell
           it stops in, and hands the CALLER's plane back. That is the shape of #517's seat: the ray walks
           off the deck, the reach ends over the lower floor, and the pixel is painted with the deck it was
           queued on. Measured this cycle with an exit census on the march, over pose C's PAST window:
           **1316 of 1316 failing px end at this cap break**, standing in an air cell whose own floor is
           `0.00`, while the same ray handed a plane below every floor answers `0.00` at 4.53 m and the
           queued `1.00` solves at 1.50 m. It is also why the far arm's extension measured inert: the rule
           was written at the extension, and these pixels never arrive at an extension.
           So ask the loop's own question with `cap` in place of the crossing's `tOut`: does THIS cell's
           floor answer inside the span the march actually travelled? `tze <= cap <= tOut` and `tze >= tIn`
           is exactly the per-cell test clipped to the reach, so it is an arrival, not an invention - a
           pixel can never be placed farther than the ray's own solve of a plane it is standing over. It
           runs only where no extension was made this iteration, so the march still prefers to keep walking
           and find whatever is nearer. A column that crossed no height boundary has `pe === pl` and fails
           the half-quantum test (a flat level: two compares, no byte moved), and the ceiling half is
           excluded by `isF` as everywhere else in this block. */
        const tze = (peCap - eyeZ) * sgn > 1e-9 ? (peCap - eyeZ) * sgn * invAbsP : -1;
        if (tze >= tIn && tze <= cap) { pl = peCap; gWalkHit = 1; break; }
      }
      if (!goOn) break;
      continue;
    }
    const i = cy * N + cx;
    // The void and a solid column have no plane of their own, and the caller's plane stands: a wall
    // there is drawn by the wall pass, which repaints this pixel and its depth either way.
    if (cx < 0 || cy < 0 || cx >= N || cy >= N || cellArr[i]) break;
    const pz = isF ? fzs[i] * ZQ : cp[i];            // this cell's own surface
    const tz = (pz - eyeZ) * sgn > 1e-9 ? (pz - eyeZ) * sgn * invAbsP : -1;
    if (tz >= tIn && tz <= tOut) { pl = pz; gWalkHit = 1; break; } // hit inside the cell that owns it
    /* The cell across the boundary the ray reaches first - ONLY that axis moves. Stepping both
       components (the obvious `cx+sx, cy+sy`) walks a diagonal that the ray never travels, so a
       straight-ahead ray reads the floor of the row above the corridor and the closing test below
       answers nothing (this is how the first version of #170 left 232 of 438 px leaking). */
    const stepX = tx < ty, nx = cx + (stepX ? sx : 0), ny = cy + (stepX ? 0 : sy);
    const fHere = fzs[i] * ZQ;
    const fThere = nx < 0 || ny < 0 || nx >= N || ny >= N ? 0 : fzs[ny * N + nx] * ZQ;
    const lo = fHere > fThere ? fHere : fThere;      // the bottom of the opening at that boundary
    if (eyeZ + tOut * rise < lo) {                   // the ray slips UNDER a floor, so it hits that floor
      const dlo = (lo - eyeZ) * sgn;                 // a floor at or beyond the candidate's own solve is
      if (dlo > 1e-9 && dlo * invAbsP < cap) {       // the riser case, and the wall pass's
        pl = lo;
        /* #518: the riser is a PLACE, not a plane solve. dSolve <= tOut always holds here (the ray is
           below `lo` at tOut, so it crossed that altitude at or before the crossing), and dSolve >= tIn
           means it crossed it INSIDE this crossing - the solve and the face are the same distance and the
           shipped arithmetic is exact. dSolve < tIn means the ray was under that slab before it got here:
           the face it stops at is THIS boundary, at tOut, and solving `lo` would put the pixel a cell or
           ten back in open air - which is the phantom #515/#516/#517 all three describe (the far deck's
           plane painted across a pit at the deck's own distance, the bottom landing's plane painted over
           the first treads of a stair). */
        const dSolve = dlo * invAbsP;
        gWalkHit = 1;                            // the slab's SIDE is a surface: this ray arrived somewhere
        if (dSolve < tIn) gWalkT = tOut;
        break;
      }
    }
    tIn = tOut; cx = nx; cy = ny;
    if (stepX) tx += 1 / ax; else ty += 1 / ay;
  }
  if (g >= gMax) reSolveBad++;                       // a march that ran out of crossings: heights' row
  return pl;
}

/* One linked list per cell, in typed arrays grown with the level and reused every frame: no allocation
   per frame, and a pixel whose cell holds no body costs one read. A body enters every cell its contact
   disc touches (at most 9), so the ring of floor AND the face behind it both find it. SH_Z is the FEET
   - floorAt at the body's own cell - so the band test a floor pixel applies is a comparison against it
   and a body on the band above cannot darken the band you are on (#152 makes that reachable). */
const SH_CAP = 96;
let SH_HEAD = null, SH_NEXT = new Int32Array(SH_CAP), SH_N = 0;
const SH_X = new Float64Array(SH_CAP), SH_Y = new Float64Array(SH_CAP), SH_Z = new Float64Array(SH_CAP);
const SH_I = new Float64Array(SH_CAP), SH_H = new Float64Array(SH_CAP);
/* the falloff a DISC applies, carried by the disc: exponent (2 = a body's flattened contact band, 3 =
   main's tight core) and dwell. Two casts share one grid, so the term cannot be one global pair - see
   the SHADOW_PF note above. Read in the same place the disc's own 1/r^2 is read. */
const SH_FX = new Uint8Array(SH_CAP), SH_FW = new Float64Array(SH_CAP);
function buildShadowGrid() {
  const N = MAP.w, nn = N * N;
  if (!SH_HEAD || SH_HEAD.length !== nn) SH_HEAD = new Int32Array(nn);
  const head = SH_HEAD; head.fill(-1);
  SH_N = 0;
  if (!SHADOW) return;
  const far2 = SHADOW_FAR * SHADOW_FAR;
  for (let q = 0; q < ENEMIES.length && SH_N < SH_CAP; q++) {
    const e = ENEMIES[q];
    // #688: the shadow goes on the body's own clock (CORPSE.life), not on the end of a fade
    if (e.state === 'dead' && e.dieT > CORPSE.life) continue;
    const ex = e.x - camX, ey = e.y - camY, d2 = ex * ex + ey * ey;
    if (d2 > far2) continue;
    // #18 fourth take: metres of annulus past the dead range, so the screen footprint stops collapsing
    const grow = d2 > SHADOW_RD * SHADOW_RD ? SHADOW_RG * (Math.sqrt(d2) - SHADOW_RD) : 0;
    /* #830: the disc rides at the body's FEET, which is what SH_Z means here (see shadowFloor's
       `plane - SH_Z` band): a settled body answers its own band's floor exactly as before, and one in
       mid-air no longer grounds itself on the slab it fell past. */
    const n = SH_N, r = SHADOW_R + e.r + grow, fz = bodyAlt(e);
    SH_X[n] = e.x; SH_Y[n] = e.y; SH_Z[n] = fz; SH_I[n] = 1 / (r * r); SH_H[n] = r;
    SH_FX[n] = SHADOW_F; SH_FW[n] = SHADOW_D;
    const x0 = (e.x - r) | 0, x1 = (e.x + r) | 0, y0 = (e.y - r) | 0, y1 = (e.y + r) | 0;
    for (let cy = y0; cy <= y1; cy++) {
      if (cy < 0 || cy >= N) continue;
      for (let cx = x0; cx <= x1; cx++) {
        if (cx < 0 || cx >= N) continue;
        SH_NEXT[n] = head[cy * N + cx]; head[cy * N + cx] = n;
      }
    }
    SH_N++;
  }
  /* #371: props join the same grid. Static per level, so the distance cull is what makes this cheap -
     a level's ~30 props cost one hypot-free dot each, and only the few near the eye reach the cells. */
  if (SHADOW_PROP) {
    for (let q = 0; q < PROPS.length && SH_N < SH_CAP; q++) {
      const p = PROPS[q];
      if (p.dead && p.kind === 'barrel') continue;      // drawn as rubble, grounds no patch either
      const px = p.x - camX, py = p.y - camY, pd2 = px * px + py * py;
      if (pd2 > far2) continue;
      /* #18 SIXTH TAKE - the range growth is handed to the CRATE too. SHADOW_RG lived in the body loop
         only, so a crate past SHADOW_RD grounded the deck with a patch authored in metres and its screen
         footprint had collapsed to a pixel or two while a body at the same range stood on a pool a metre
         wide. The acceptance says "the same holds for a crate", so the same linear annulus is added here,
         against the prop's own distance to the eye and with no new constant: a prop has no collision radius
         to grow, `MESH.foot` * scale + SHADOW_PR is its authored radius. It was safe to ship only once the
         far-band census attributed by CASTER - grown discs of both casters overlap on the same deck and
         `shadowFloor` answers a shared pixel with the darkest disc, so before #648 a crate-at-range row
         could not be written without the body's own row collapsing (measured 14 px -> 1 px). */
      const pgrow = pd2 > SHADOW_RD * SHADOW_RD ? SHADOW_PRG * (Math.sqrt(pd2) - SHADOW_RD) : 0;
      const n = SH_N, r = MESH.foot(p.kind) * (p.scale || 1) + SHADOW_PR + pgrow;
      if (r <= 0) continue;                             // a kind with no authored footprint grounds nothing
      SH_X[n] = p.x; SH_Y[n] = p.y; SH_Z[n] = floorAt(p.x, p.y); SH_I[n] = 1 / (r * r); SH_H[n] = r;
      SH_FX[n] = SHADOW_PF; SH_FW[n] = SHADOW_PD;
      const x0 = (p.x - r) | 0, x1 = (p.x + r) | 0, y0 = (p.y - r) | 0, y1 = (p.y + r) | 0;
      for (let cy = y0; cy <= y1; cy++) {
        if (cy < 0 || cy >= N) continue;
        for (let cx = x0; cx <= x1; cx++) {
          if (cx < 0 || cx >= N) continue;
          SH_NEXT[n] = head[cy * N + cx]; head[cy * N + cx] = n;
        }
      }
      SH_N++;
    }
  }
}

/* t^SHADOW_F at a world point on a FLOOR, 0 outside every disc in the cell. Bands are compared by the
   quantum: a body one slab up answers nothing at any distance, which is the rule `heights` and `cull`
   gate. Returns the fraction to remove from the lit pixel, before the caller multiplies. */
function shadowFloor(wx, wy, plane, k) {
  /* EVERY disc covering the pixel, added and clamped, not the first one registered (#18 fifth take).
     The FLOOR used to return on the first hit while the FACE loop below keeps the max over the same
     chain, and because the grid head-inserts props AFTER bodies the first hit is always the prop: a
     crate standing beside an enemy deleted his grounding on the deck they share. That was invisible
     while both discs were only a few px wide; a body's disc now grows past its dead range (#638) and
     a crate's grows with it, so overlap stopped being rare. Two casters over one patch of deck really
     does occlude at least as much light as either alone, so the floor now takes the DARKEST disc, which
     is what the face loop already answered and what the two copies of this rule agree on. */
  let best = 0;
  for (; k >= 0; k = SH_NEXT[k]) {
    const dz = plane - SH_Z[k];
    if (dz > SHADOW_ZT || dz < -SHADOW_ZT) continue;
    const dx = wx - SH_X[k], dy = wy - SH_Y[k];
    const t = 1 - (dx * dx + dy * dy) * SH_I[k];
    if (t <= 0) continue;
    const fx = SH_FX[k];
    const tt = (fx === 2 ? t * t : Math.pow(t, fx)) * SH_FW[k];
    if (tt > best) best = tt;
  }
  return best;
}

/* The average of one mip, split the way the PIXEL shades it: emissive texels carry their own value and
   no light, lit texels are a colour the light multiplies. Computed once per mip and cached on it, and
   SHARED by the two far answers of the ground pass - castGround's row fill and groundPixel's deferred
   far band (#19) - because a material's mean is one fact and two copies of it would drift the same way
   the light ramp drifted when it lived twice. The split is not refinement: without it a material that is
   mostly emissive at the coarsest mip (level 2's floor: 52 of 64 texels) overstates the band by +28. */
function texAvg(mm) {
  if (mm.meanNE) return mm;
  let sr = 0, sg = 0, sb = 0, er = 0, eg = 0, eb = 0, nLit = 0, nEm = 0;
  for (let i = 0; i < mm.data.length; i++) {
    const v = mm.data[i];
    if ((v >>> 24) === 253) { er += v & 255; eg += (v >> 8) & 255; eb += (v >> 16) & 255; nEm++; }
    else { sr += v & 255; sg += v >> 8 & 255; sb += v >> 16 & 255; nLit++; }
  }
  const n = mm.data.length || 1;
  mm.meanNE = nLit ? [sr / nLit, sg / nLit, sb / nLit] : [sr / n, sg / n, sb / n];
  mm.meanEM = nEm ? [er / nEm, eg / nEm, eb / nEm] : mm.meanNE;
  mm.emFrac = nEm / n;
  /* #616: the mean over EVERY texel, emissive rule included. This is the denominator the far fetch is
     divided by, so a texel brighter than the mip brightens that pixel and a darker one darkens it, and the
     AVERAGE over a band that spans many texels of this level is exactly the fill that shipped. */
  mm.meanALL = [(sr + er) / n, (sg + eg) / n, (sb + eb) / n];
  return mm;
}

function castGround(flash, fcR, fcG, fcB) {
  gSer++;                                  // invalidates the deferred-pixel constant memo
  const hInt = Math.round(horizon);
  const stepBase = 2 / BW;
  const cellArr = MAP.cell, N = MAP.w, lm = MAP.light, fzs = MAP.fz, cp = MAP.ceilPlane;
  const csk = SLABUND ? MAP.ceilSlab : null;          // #421: which columns have a floor over their head
  const floorTex = MAP.floorTex || FLOORS.CONCRETE, ceilTex = MAP.ceilTex || CEILS.CONCRETE;
  const tileF = MAP.floorTile || 1.15, tileC = MAP.ceilTile || 0.9;
  const dMasks = DECAL_MASK, dGrid = DECAL_GRID;
  const shm = SHADOW ? SH_HEAD : null;                     // #178, hoisted so the pixel loop reads a local
  const lgc = LGCAP, cnt = LGCNT;                     // #21, consts of the pass for the same reason
  const amb = AMB, fl = flash;
  if (GLRP) buildLightRamp();       // #19: nine floats a cell, once a frame - this is the only write
  const gndSteps = MAP.tallStep ? 1 : 0;              // #170, and #517: the CROSSING census, not the draw
  /* #669 take two: the level's accent and the boundary bits of the deck-edge mark, once per frame. */
  const accG = DECKACC ? MAP.accent || null : null;
  const vbs = MAP.vb;
  const ekArr = MAP.ek, stepDraw = MAP.steps ? 1 : 0;  // #515: the stored crossing kind; 0 on a flat level
  //                                      flag - 0 on a flat level AND on a level of pure one-quantum
  //                                      treads, either of which keeps a flat frame free of planeAlong
  //                                      and thus md5-clean. The pulls below write a distance they did
  //                                      not solve, and only a slab taller than a step entitles them to.
  /* Scratch for the columns of one row that had to be re-solved off the row's plane. Sized to a
     row because a row is all a frame can ever queue; in a flat level nothing is ever written. */
  if (RX.length < BW) { RX = new Int32Array(BW); RP = new Float64Array(BW); RE = new Float32Array(BW); }
  for (let y = 0; y < BH; y++) {
    const p = y - hInt;
    // the one row with no distance to report: dz * BH / 0 is Infinity for every plane, because a
    // horizontal ray never reaches one, so this pixel genuinely has no surface in front of it
    if (p === 0) { px.fill(0xFF000000 | fcB << 16 | fcG << 8 | fcR, y * BW, y * BW + BW); zbuf.fill(Infinity, y * BW, y * BW + BW); if (SURF) SURF.fill(0, y * BW, y * BW + BW); continue; }
    const isF = p > 0, absP = p > 0 ? p : -p;
    /* #546: the SURFACE id of this whole row. The class is a row constant here - `isF` is the same
       test that picks `tex` between floorTex and ceilTex two lines below and the same test that adds
       `FLOORB` or `CEILB` to `baseRow` - so one fill per row stamps every pixel of it, including the
       far-band rows and the columns the deferred copy re-solves later in this same row. Stamped
       BEFORE the pixel body so a later pass that wins a pixel overwrites it (last writer wins, the
       same rule COV carries); null in play, so the shipped frame pays one branch per row. */
    if (SURF) SURF.fill(isF ? 1 : 2, y * BW, y * BW + BW);
    /* planeA is the band the eye is in: floorAt below the horizon, ceilAt above it, and in
       the flat world exactly 0 and exactly 1 - which is what makes dRow the old d. It doubles
       as the predictor for every pixel of the row. A floor above the eye and a ceiling below
       it are not surfaces these rows can reach, so neither is allowed to be the predictor. */
    const cAx = camX | 0, cAy = camY | 0, cAir = cAx >= 0 && cAy >= 0 && cAx < N && cAy < N && !cellArr[cAy * N + cAx];
    const rawA = cAir ? (isF ? fzs[cAy * N + cAx] * ZQ : cp[cAy * N + cAx]) : eyeZ;   // no air of its own -> okA false -> sentinel
    const okA = isF ? rawA < eyeZ : rawA > eyeZ;
    const planeA = okA ? rawA : (isF ? Math.min(0, eyeZ - ZQ) : Math.max(1, eyeZ + ZQ));
    const dzA = isF ? eyeZ - planeA : planeA - eyeZ;
    const dRaw = dzA * BH / absP;
    const dfadeRow = 0.4 + 0.6 * Math.exp(-dRaw * 0.02);   // row-constant: was one exp per pixel per decal
    const dRow = dRaw > FARB * 4 ? FARB * 4 : dRaw;
    const fogRow = fogAt(dRow);
    const invRow = 1 - fogRow, fRRow = fcR * fogRow, fGRow = fcG * fogRow, fBRow = fcB * fogRow;
    const flashRow = fl * Math.exp(-dRow * 0.30);
    const baseRow = amb + flashRow * 0.9 + (isF ? FLOORB : CEILB) +
      (isF ? 0 : Math.min(CEILLD, CEILFL + CEILG * Math.max(0, dzA - CEILHI)));
    let tex, sc;
    if (isF) { tex = floorTex; sc = 1 / tileF; } else { tex = ceilTex; sc = 1 / tileC; }
    if (dRow > FARB || !(tex && tex.mips)) {                     // far band: light-tinted fog, no texture
      /* #197: SOURCE. The light and tint of this wash come from the cells the row's own plane solve
         LANDS IN, not from the cell the camera stands in. Both used to be cellIdx(camX, camY), which
         made the far half of the frame the camera's lamp luck: stand in a lit cell and every far row
         glowed, stand in a dark one and a lit room 30 m away went black - measured on the deployed
         build as a frame mean of 22.7 with 63.6% of pixels under 24 where the camera column's lightmap
         value alone predicted the fill. Sampled FARFAN times across the row's fan at the row's own
         solve distance and averaged: ONE LOOKUP PER SAMPLE, on the row, never per pixel, because a row
         at FARB spans ~1.4*FARB metres and one cell would book all of it to one lamp. A sample that
         leaves the map gets what the textured path gives an off-map column (white tint, light 0) - the
         grey the same ray paints one metre inside FARB - and indices are guarded on BOTH axes, since
         an index is one number and gx === -1 is a valid index for the far side of the level.
       * MAGNITUDE. The old (18 + light * 26) was a texture mean in disguise: this band is what the
         textured row would have averaged, and that row averages to texelMean * (base + light * tint),
         so 18 ~ texelMean * AMB and 26 ~ texelMean. Measured 2026-09-30 against the row ADJACENT to
         the band (same frame, same columns, ~1 m apart in distance, ground pass alone, 12 poses x 4
         yaws per level) the mean step was 18.9 on main, 8.8 with only the source fixed at (18, 26),
         and NO pair of literals closes it - its optimum is (19,26) on one level's floors and (70,7)
         on another's ceilings, because the floor materials' mip4 mean measures 89..131 and the
         ceilings' 44..79, so one pair is wrong by that ratio. Taking the mean from the mip the band
         stands in instead of guessing it gives 4.9 mean step and <= 8.9 on every level and half.
         Emissive texels are averaged with their OWN rule (light-exempt, times 1 - fog), which is how
         the pixel body shades them: without the split a material that is mostly emissive at the
         coarsest mip (level 2's floor: 52 of 64 texels) overstates the band by +28, which is the
         bright haze this row used to be instead of the room behind it. */
      const lta = MAP.lt, inv128 = 1 / 128, fstep = 2 / FARFAN, fcam = -1 + fstep * 0.5;

      const mm = tex && tex.mips ? tex.mips[tex.mips.length - 1] : tex;
      texAvg(mm);
      const dcN = mm.meanNE, dcE = mm.meanEM, wEm = mm.emFrac, wLit = (1 - mm.emFrac) * (1 / FARFAN);
      let ar = wEm * dcE[0] * invRow, ag = wEm * dcE[1] * invRow, ab = wEm * dcE[2] * invRow, offN = 0;
      /* #616: the same light sum WITHOUT the material mean carried into it - the share of this row a
         surface can be laid onto. Only IN-MAP samples count: a ray that left the level has no surface to
         wear, and #19 take seventeen's void answer is not multiplied by anything. */
      let surR = 0, surG = 0, surB = 0;
      for (let s = 0; s < FARFAN; s++) {
        const cm = fcam + fstep * s;
        const sx = (camX + (dirX + planeX * cm) * dRaw) | 0, sy = (camY + (dirY + planeY * cm) * dRaw) | 0;
        const inMap = !!lta && sx >= 0 && sy >= 0 && sx < N && sy < N;
        const ci = inMap ? sy * N + sx : 0;
        let li = inMap && lm ? lm[ci] : 0;                    // off-map -> light 0
        if (cnt) { cnt[LG_FAR]++; if (li > LG_CEIL) cnt[LG_FAR + LG_N]++; }   // site run / lookup above 1.0
        if (li > lgc) li = lgc;                                      // #21, these cells are not the camera's
        if (cnt && li > LG_CEIL) cnt[LG_FAR + 2 * LG_N]++;              // delivered above 1.0 = the defect
        if (inMap || !FARVOID) {                                      // #19 take seventeen: off-map samples
          ar += wLit * dcN[0] * (baseRow + li * (inMap ? lta[ci * 3] * inv128 : 1));   // buy no material
          ag += wLit * dcN[1] * (baseRow + li * (inMap ? lta[ci * 3 + 1] * inv128 : 1));
          ab += wLit * dcN[2] * (baseRow + li * (inMap ? lta[ci * 3 + 2] * inv128 : 1));
          if (inMap) {                                // #616: the surface rides the in-map share only
            surR += wLit * (baseRow + li * lta[ci * 3] * inv128);
            surG += wLit * (baseRow + li * lta[ci * 3 + 1] * inv128);
            surB += wLit * (baseRow + li * lta[ci * 3 + 2] * inv128);
          }
        }
        if (!inMap) offN++;
      }
      /* #19 take seventeen, the coverage correction. Each sample that left the level replaces its share
         of the material - LIT mean AND emissive mean, since a void carries neither - with the air colour
         at this row's own fog. Weighted by offN/FARFAN, so a row with nothing off-map pays zero here and
         a row entirely off-map lands on `fc * invRow`, which plus the row's own `fc * fogRow` add below
         is `fc` exactly: the horizon colour, one number, no slab, no seam at the boundary. */
      let vr = 0;                                            // VOIDK share, hoisted: #616's void surface reads it
      if (FARVOID && offN) {
        vr = (dRaw - FARB) * VOIDK;                           // VOIDK: 0 at the radius, 1 at 1.6x it
        if (vr > 1) vr = 1; else if (vr < 0) vr = 0;
        const oS = offN * (1 / FARFAN), iv = 1 - vr;
        ar += offN * wLit * dcN[0] * baseRow * iv + oS * vr * (fcR * invRow - wEm * dcE[0] * invRow);
        ag += offN * wLit * dcN[1] * baseRow * iv + oS * vr * (fcG * invRow - wEm * dcE[1] * invRow);
        ab += offN * wLit * dcN[2] * baseRow * iv + oS * vr * (fcB * invRow - wEm * dcE[2] * invRow);
        /* #199: the air's own light, on the SAME coverage x VOIDK share the air colour is mixed in on, so a
           row that never leaves the level pays nothing and the crossing stays continuous by construction. */
        if (FARLIT && HAZE_L > 0) {
          const hk = wLit * dcN[0], hg2 = wLit * dcN[1], hb2 = wLit * dcN[2], hv = FARLIT * HAZE_L * oS * vr;
          ar += hk * hv; ag += hg2 * hv; ab += hb2 * hv;
        }
        if (cnt) cnt[LG_FARVOID] += offN;
      }
      /* DEPTH of the far band, ceiling rows of a stepped grid: the fill's COLOUR says "everything past
         FARB", and on a flat level that is true of every column of the row. It is not true under a
         multi-quantum riser, where the row's own ceiling plane is 10-28 m out while a slab one band up
         closes the same rays at 1-4 m - and `occ < z` in js/13_mesh.js:524 then lets a prop standing on
         that slab draw through it (measured #170: 312 of the 971 leaking px of the L3 stack are these
         rows, and no per-pixel rule can reach them, because this branch never runs one). Ask the march
         once per row on the row's own centre ray - the same row-constant answer the fill is built from,
         so the fill stays a fill - and take the nearer solve. The wash itself stays: this row is about
         depth, and repainting these rows textured is the far-band look change the `bands`/`exposure`
         gates have not been re-based for. gndSteps is 0 on every flat level, so no flat frame runs it. */
      let dBand = dRaw;
      /* #616 - A SURFACE FOR THE FAR BAND, and it lands AFTER the void coverage correction above, which
         owns the share of this row that has no material at all (the re-author note on PR #618). The fill
         stays a fill for every pixel the fetch cannot prove: the mip level is chosen ONCE PER ROW by the
         same `mipSel` the near path calls at this distance, and the fetch is one texel load, four integer
         compares (the same BOTH-axes bounds test the fan above uses - an index is one number) and three
         multiply-adds. `fB` is the flat answer with the in-map lit share removed; `fQ` is that share per
         unit of texel, so a patch of the band that spans many texels of this level averages back to the
         shipped fill, texel by texel. FARBLEND ramps the share in from FARB to FARB*FARBLEND so no surface
         boundary moves when the player walks across the radius. */
      let fpx = 0, fams = 0, famw = 1, mFh = 1, famd = null, fwx = 0, fwy = 0, fdx = 0, fdy = 0,
        fBr = 0, fBg = 0, fBb = 0, fQr = 0, fQg = 0, fQb = 0, xpx = 0, xxs = 0, xxw = 1, xxh = 1, xxd = null,
        xAr = 0, xAg = 0, xAb = 0, xPr = 0, xPg = 0, xPb = 0, xQr = 0, xQg = 0, xQb = 0, xSr = 0, xSg = 0, xSb = 0,
        xMr = 0, xMg = 0, xMb = 0, xAr0 = 1, xAg0 = 1, xAb0 = 1, xFr = 0, xFg = 0, xFb = 0;
      if (tex && tex.mips && ((GNDTX && (surR | surG | surB) !== 0) || (FARCROSS && FARVOID && offN && vr > 0))) {
        const cfF = dRow / absP, wxr = planeX * stepBase * dRow, wyr = planeY * stepBase * dRow;
        const mF = tex.mips[Math.min(mipSel(wxr, wyr, dirX * cfF, dirY * cfF, sc, tex), tex.mips.length - 1)];
        texAvg(mF);
        const blF = (dRow - FARB) / (FARB * (FARBLEND - 1));
        const shF = blF <= 0 ? 0 : blF >= 1 ? 1 : blF * blF * (3 - 2 * blF);
        const alF = mF.meanALL;
        fwx = camX + (dirX - planeX) * dRow; fwy = camY + (dirY - planeY) * dRow;   // the loop's own walker
        fdx = wxr; fdy = wyr;                                                        // is a row constant
        if (shF > 0 && alF[0] > 0 && alF[1] > 0 && alF[2] > 0) {
          if (GNDTX && (surR | surG | surB) !== 0) {
            fpx = 1; fams = sc * mF.w; famw = mF.w; mFh = mF.h; famd = mF.data;
            fBr = ar - surR * shF * dcN[0]; fBg = ag - surG * shF * dcN[1]; fBb = ab - surB * shF * dcN[2];
            fQr = surR * shF * dcN[0] / alF[0]; fQg = surG * shF * dcN[1] / alF[1]; fQb = surB * shF * dcN[2] / alF[2];
          }
          /* #616 - THE VOID WEARS A SURFACE, ROW COPY. A column of this row whose ray left the authored
             grid has no material AT THAT DISTANCE, but it crossed material on the way out, and the cache
             says where: `xCX/xCY[x]` is the point column x's ray left the [0,N) square and `xCFog[x]` the
             fog of that crossing distance. The fetch is the same ONE texel of the same mip the in-map arm
             just chose (the crossing is never FARTHER than this row's solve, so that level is never finer
             than the footprint spans - no alias, no march, no texel read past the grid), applied as the
             same RATIO over the mip's own mean, and lit by `baseRow` plus #199's air light and NOTHING
             ELSE: no lightmap read, so `heights`' off-map light census stays at zero and the brightness
             stays the haze's. It arrives on the VOIDK share `vr` - the share the air colour already rides
             - by taking that share away from the shipped fill, so an all-in-map row is bit-identical and
             no surface boundary moves when the player walks across the radius. `DEV.set('farcross', 0)`
             restores the flat slab, and it is the SECOND copy in gndBuild/groundPixel that carries the
             same rule for the deferred columns (AGENTS.md: change one copy, change the other). */
          if (FARCROSS && offN && vr > 0) {
            crossCache(N);
            const xb = baseRow + (FARLIT && HAZE_L > 0 ? FARLIT * HAZE_L : 0), ivr = 1 - vr;
            xpx = 1; xxs = sc * mF.w; xxw = mF.w; xxh = mF.h; xxd = mF.data;
            xAr = (ar + fRRow) * ivr; xAg = (ag + fGRow) * ivr; xAb = (ab + fBRow) * ivr;
            /* #941 - THE ANSWER THIS ARM REPLACES, kept as a FLOOR. `xAr..xAb` take the VOIDK share of the
               row's own solved fill away and pay it back as material lit by `base + haze` with NO lightmap
               read. Past the radius that payback is DARKER than what it removed - measured at ABATOIR CORE
               seed 63 seat 9.50,10.50 at 13-23 lumas delivered against 25-92 for the answer replaced - and
               the removal happens on a per-CELL predicate, so the top of the frame became a torn black
               staircase (#941). The arm is monotone now: it may add the light of the surface a ray crossed,
               it may never deliver less than the far answer the row already solved for that pixel. Row
               constants, so the cost is one compare per channel; the second copy takes the same floor on
               its own per-pixel answer (AGENTS.md: the ground pixel body exists twice). */
            xFr = ar + fRRow; xFg = ag + fGRow; xFb = ab + fBRow;
            xPr = vr * xb * (1 - wEm) * dcN[0] / alF[0]; xPg = vr * xb * (1 - wEm) * dcN[1] / alF[1];
            xPb = vr * xb * (1 - wEm) * dcN[2] / alF[2];
            xQr = vr * wEm * dcE[0]; xQg = vr * wEm * dcE[1]; xQb = vr * wEm * dcE[2];
            xSr = vr * fcR; xSg = vr * fcG; xSb = vr * fcB;
            /* #616: the mean part, which KEEPS the fog weight, and the deviation coefficient, which takes
               the distance share instead. xPr * alF cancels to vr*xb*(1-wEm)*dcN - a row constant. */
            xMr = vr * xb * (1 - wEm) * dcN[0]; xMg = vr * xb * (1 - wEm) * dcN[1]; xMb = vr * xb * (1 - wEm) * dcN[2];
            xAr0 = alF[0]; xAg0 = alF[1]; xAb0 = alF[2];
          }
        }
      }
      if (fpx || xpx) {
        const rowF = y * BW;
        for (let x = 0; x < BW; x++, fwx += fdx, fwy += fdy) {
          const sx = fwx | 0, sy = fwy | 0;
          if (sx < 0 || sy < 0 || sx >= N || sy >= N) {   // no level here: the void answer, now a surface
            if (xpx) {
              const fg = xCFog[x], iv = 1 - fg;
              const ux = xCX[x] * xxs, uy = xCY[x] * xxs;
              let tx = ux | 0, ty = uy | 0;
              if (ux < 0) tx--;                            // floor, not truncate - the guard both copies use
              if (uy < 0) ty--;
              const cF = xxd[(ty & (xxh - 1)) * xxw + (tx & (xxw - 1))];
              /* #616 - THE DISTANCE, SECOND HALF OF THE ROW COPY (AGENTS.md: the ground pixel body exists
                 twice; the other copy is gndBuild/groundPixel). The mean of the fetched crossing keeps the
                 fog weight it shipped with, so this pixel's AVERAGE is the frame that shipped; the fetch's
                 DEVIATION from the mip mean is re-weighted from `iv` (a fog that has saturated to 0.99 out
                 here, so no column's material survives) onto `dk`, the share of a surface a ray that flew
                 d metres still shows. dk is monotone in the one distance the cache holds, so a column that
                 left the grid at 25 m wears its deck and one that left at 90 m washes out - grain, then
                 none, in the direction the player is looking, and continuously as they walk. Zero-mean by
                 construction, so no room is relit and no crossing boundary moves: `dk` rides `vr`. */
              let cAr, cAg, cAb;
              if (FARDST) {
                const dk = FARB / (FARB + xCDst[x]);
                cAr = xAr + iv * (xPr * (cF >> 16 & 255) + xQr) + fg * xSr + dk * xPr * ((cF >> 16 & 255) - xAr0);
                cAg = xAg + iv * (xPg * (cF >> 8 & 255) + xQg) + fg * xSg + dk * xPg * ((cF >> 8 & 255) - xAg0);
                cAb = xAb + iv * (xPb * (cF & 255) + xQb) + fg * xSb + dk * xPb * ((cF & 255) - xAb0);
              } else {
                cAr = xAr + iv * (xPr * (cF >> 16 & 255) + xQr) + fg * xSr;
                cAg = xAg + iv * (xPg * (cF >> 8 & 255) + xQg) + fg * xSg;
                cAb = xAb + iv * (xPb * (cF & 255) + xQb) + fg * xSb;
              }
              /* #941: the floor. A far edge is a surface, not a hole, so the worst this arm can answer is
                 the wash the row solved for the same pixel. */
              if (cAr < xFr) cAr = xFr;
              if (cAg < xFg) cAg = xFg;
              if (cAb < xFb) cAb = xFb;
              px[rowF + x] = 0xFF000000 | clampi(cAr) << 16 | clampi(cAg) << 8 | clampi(cAb);
              continue;
            }
            px[rowF + x] = 0xFF000000 | clampi(ar + fRRow) << 16 | clampi(ag + fGRow) << 8 | clampi(ab + fBRow);
            continue;
          }
          if (!fpx) {                                    // armed for the void surface only: the fill stands
            px[rowF + x] = 0xFF000000 | clampi(ar + fRRow) << 16 | clampi(ag + fGRow) << 8 | clampi(ab + fBRow);
            continue;
          }
          const ux = fwx * fams, uy = fwy * fams;
          let tx = ux | 0, ty = uy | 0;
          if (ux < 0) tx--;                              // floor, not truncate - the guard both copies use
          if (uy < 0) ty--;
          const cF = famd[(ty & (mFh - 1)) * famw + (tx & (famw - 1))];
          px[rowF + x] = 0xFF000000 | clampi(fBb + fQb * (cF >> 16 & 255) + fBRow) << 16 |
            clampi(fBg + fQg * (cF >> 8 & 255) + fGRow) << 8 | clampi(fBr + fQr * (cF & 255) + fRRow);
        }
      } else {
        px.fill(pack(clampi(ar + fRRow), clampi(ag + fGRow), clampi(ab + fBRow)), y * BW, y * BW + BW);
      }
      zbuf.fill(dBand, y * BW, y * BW + BW);              // depth = the row's own solve, unclamped
      if (!isF && gndSteps) {
        /* A whole-row fill cannot carry a per-ray answer, and the slab that closes these rays covers only
           part of the fan - one answer for the row is either too near at the edges (hides props an edge
           ray sees) or too far in the middle (the leak). So sweep the row in GOCCS-column slices, ask the
           march once per slice on that slice's own ray, and pull that slice nearer. Colour stays the wash:
           #170 is an occlusion defect, and the cost is rows x BW/GOCCS marches per frame - measured
           against the raster budget in the commit, not assumed. A slice whose ray says "nothing nearer"
           keeps the fill above, so this can hide no more than the ray in the middle of it honestly sees,
           and every column of the row still carries a depth (the fill runs first). */
        const GOCCS = 8;
        for (let x = 0; x < BW; x += GOCCS) {
          const cam0 = (x + (GOCCS >> 1)) * stepBase - 1;
          const plS = planeAlong(dirX + planeX * cam0, dirY + planeY * cam0, planeA, isF, absP, 1);
          const dzS = plS - eyeZ;
          if (plS === planeA || dzS <= 1e-9) continue;
          const dS = dzS * BH / absP;
          if (dS >= dRaw) continue;
          zbuf.fill(dS, y * BW + x, y * BW + Math.min(x + GOCCS, BW));
        }
      }
      continue;
    }
    /* row ray span: column x has cam offset (x*stepBase-1) */
    const c0 = -1;
    let wx = camX + (dirX + planeX * c0) * dRow, wy = camY + (dirY + planeY * c0) * dRow;
    const wxs = planeX * stepBase * dRow, wys = planeY * stepBase * dRow;
    /* mip from the footprint of one pixel. The row delta is (wxs,wys); the column delta is the ray
       direction times d/|p|, evaluated at the frame CENTRE column - |ray| reaches sqrt(1+plane^2)
       = 1.23 at the corners, which is a third of a mip and stays inside the ratio clamp. */
    const cfRow = dRow / absP;
    const kRow = mipSel(wxs, wys, dirX * cfRow, dirY * cfRow, sc, tex);
    const mRow = tex.mips[Math.min(kRow, tex.mips.length - 1)];
    // ms is texels per world unit at THIS mip: the tile is tileF world units wide, so a
    // 128-texel tile must advance mw/tileF per unit. Dividing by the mip width instead
    // (sc * mw/tex.w) made every tile span ~147 world units, so all floor material was
    // magnified ~128x into a flat gradient and pxTex never exceeded 0.071 - the mip
    // chain, the grit, the plank and tile patterns were all unreachable by construction.
    const row = y * BW;
    /* One fill instead of one store per pixel: writing a loop-invariant inside the pixel loop cost
       +2.5 ms of a 1202x676 frame. dRaw is deliberately the distance BEFORE the FARB*4 shading
       clamp - occlusion wants the real distance, and the clamp only exists to stop a texel being
       dragged in from 300 m. The same number is the depth of BOTH halves: a ceiling row's plane is
       the slab the cell above stands on, so its solve is the distance to that slab and `occ < z`
       (#13_mesh.js:524) can finally hide a body standing on the band above (issue #163). Where the
       row has no plane of its own, planeA is the +-ZQ fallback and this is its distance, which is
       what the floor half has always written.
       Columns this row cannot solve are queued below and get their own depth in groundPixel(). */
    zbuf.fill(dRaw, row, row + BW);
    /* mirOn: does THIS row mirror at all? A 1 m cell at distance d is BH/d px across, so the test is one
       divide per row: wide enough that a fold reads as a panel edge -> keep the shipped mirror; a cell
       only a handful of px wide -> the fold is the spoke, and there is no repetition left to tell.
       GJIT 2 answers 1 without looking (the shipped behaviour, the A/B control); 0 answers 0. */
    const mirOn = GJIT === 2 ? 1 : (GJIT === 1 && BH / dRow >= GJITPX ? 1 : 0);
    const cskOn = !isF && csk ? 1 : 0;                // #421, a row constant: floor rows have no soffit
    let pxi = wx | 0, pyi = wy | 0, cIdx = pyi * N + pxi, mir = 0,
      ldr = 0, ldg = 0, ldb = 0, lhr = 0, lhg = 0, lhb = 0;
    let inMap = pxi >= 0 && pyi >= 0 && pxi < N && pyi < N;
    let lt = inMap ? cellTint(cIdx) : TINT_WHITE, li = inMap && lm ? lm[cIdx] : 0;
    if (li > 1) li = 1;
    let lr = baseRow + li * lt[0], lg = baseRow + li * lt[1], lb = baseRow + li * lt[2];
    let und = cskOn && inMap ? csk[cIdx] : 0;         // #421: seeded like mir and the light, see below
    /* The row's FIRST pixel is seeded here because the crossing branch below cannot see it. These are
       the same expressions that branch runs and they must move with it, exactly as the pixel body in
       castGround and the one in groundPixel() must move together. */
    /* #515: the seed cell of the row carries the run's nosing state, because on an axial view the row's
       walk NEVER enters a taller cell - the sweep is lateral at a fixed depth, so a tread boundary is
       crossed in DEPTH (row to row), not across columns. Seed it here and refresh it at every crossing. */
    let edgeL = stepDraw && isF && inMap ? stepEdgeLum(pxi, pyi, wx, wy, dRow, absP, planeA) : 0;
    if (inMap) {
      if (GLRP) {
        const k12 = cIdx * 12, fx = (wx - pxi) * GLRP, fy = (wy - pyi) * GLRP;
        lr += (GLC[k12 + 3] + GLC[k12 + 9] * fy) * fx + GLC[k12 + 6] * fy;
        lg += (GLC[k12 + 4] + GLC[k12 + 10] * fy) * fx + GLC[k12 + 7] * fy;
        lb += (GLC[k12 + 5] + GLC[k12 + 11] * fy) * fx + GLC[k12 + 8] * fy;
        ldr = (GLC[k12 + 3] * wxs + GLC[k12 + 6] * wys + GLC[k12 + 9] * (wxs * fy + wys * fx + wxs * wys)) * GLRP;
        ldg = (GLC[k12 + 4] * wxs + GLC[k12 + 7] * wys + GLC[k12 + 10] * (wxs * fy + wys * fx + wxs * wys)) * GLRP;
        ldb = (GLC[k12 + 5] * wxs + GLC[k12 + 8] * wys + GLC[k12 + 11] * (wxs * fy + wys * fx + wxs * wys)) * GLRP;
        lhr = 2 * GLC[k12 + 9] * wxs * wys * GLRP; lhg = 2 * GLC[k12 + 10] * wxs * wys * GLRP;
        lhb = 2 * GLC[k12 + 11] * wxs * wys * GLRP;
      }
      if (mirOn) mir = (hash2(pxi, pyi) * 4) | 0;
    }
    /* One cell-crossing test per pixel, as the pass has always had it. pxi/pyi is that walk and,
       when nothing is being re-solved, it is also the walk of the plane - the cell being shaded and
       the cell whose plane the row solved for only part company at a pixel that gets queued below,
       and those never write a pixel here. planeC is the plane of the cell the walk is standing in,
       or planeA when that column has no plane of its own or a plane these rows cannot reach. */
    let planeC = planeA;
    /* #170, the row path's own occluder (the rule and its evidence are on the march below): the run of
       columns about to be painted carries occluder depth occD for [-occX0 .. this crossing]. Row scope,
       because the flush after the pixel loop has to see it. */
    let occX0 = 0, occD = -1;
    if (pxi >= 0 && pyi >= 0 && pxi < N && pyi < N && !cellArr[cIdx]) {
      const pl0 = isF ? fzs[cIdx] * ZQ : cp[cIdx];
      planeC = (isF ? pl0 < eyeZ : pl0 > eyeZ) ? pl0 : planeA;
      // the first column's ray is the row's left edge, dir - plane. Ceiling rows only, see below.
      if (!isF && planeC !== planeA) planeC = planeAlong(dirX - planeX, dirY - planeY, planeC, isF, absP, 1);
      /* #170, the row path's own occluder. The march above answers the pixel the row will PAINT
         DIFFERENTLY; it never runs when the walk's cell carries the row's own plane, and that is exactly
         where the leak lives: on a multi-quantum stack the row's ceiling plane can be 10-28 m out while
         a slab one band up closes the same rays at 1-4 m (measured: 971 px of L3 silhouette, 0 of them
         deferred, and the march asked on each pixel's OWN ray answered 1.00 on all 971). So ask the march
         for the DEPTH of the run the row is about to paint, and write the nearer solve into zbuf - the
         colour of the run stays the row's, because #170 is an occlusion defect and repainting these rows
         is the ceiling look change the CZBAND/`bands` gates have not been re-based for. gndSteps is
         MAP.tallStep, which is 1 only where a boundary differs by more than one quantum: a flat level
         (and a level of pure single-quantum steps, where the slab's underside IS the eye's own ceiling
         plane) runs no line of this and stays bit for bit what it was (#517 - reading MAP.steps here was
         the wrong census, because that flag now answers "is there a FACE to draw", which one-quantum
         treads answer yes to). */
      if (!isF && gndSteps && planeC === planeA) {
        const plO = planeAlong(dirX - planeX, dirY - planeY, planeA, isF, absP, 1);
        const dzO = plO - eyeZ;
        if (plO !== planeA && dzO > 1e-9) { const dO = dzO * BH / absP; if (dO < dRaw) occD = dO; }
      }
    }
    /* Everything the pixel body reads is a const of this row, and that is not style: the day these
       became per-pixel `let`s, a 1202x676 frame cost 2.5 ms more for pixels nothing re-solves,
       because V8 can only keep a value in a register while nothing writes it inside the loop. So a
       pixel that needs its own distance, fog, mip and light is queued and shaded after the row by
       groundPixel(), and the flat case - every pixel of every level shipped - never touches one. */
    const dfade = dfadeRow, fog = fogRow, inv = invRow, fR = fRRow, fG = fGRow, fB = fBRow, base = baseRow;
    const mw = mRow.w, mh = mRow.h, ms = sc * mRow.w, td = mRow.data, mask = mw - 1, maskH = mh - 1;
    /* #421, ROW COPY: the underside's sheet at the matching grid (soffAt). A row with no soffit in it - any
       floor row, and every row of a flat level, where MAP.ceilSlab is all zero - takes null and runs no
       line of the term below. Second copy: groundPixel. */
    const sRow = cskOn ? soffAt(mw) : null;
    const sTd = sRow ? sRow.data : null, sW = sRow ? sRow.w : 1, sWm = sW - 1, sMh = sRow ? sRow.h - 1 : 0;
    const sPh = sRow ? (sW / (2 * SOFFJOIST_CYC)) | 0 : 0;   // #421: HALF a joist period, in this level's
    //  texels - the rib's PHASE offset. See SOFFRIB_AXIS at its use in the row body and in groundPixel.
    /* Which texture axis the ROW walks, in texels: ms scales both terms equally, so comparing the world
       deltas compares the texel deltas. The fetch lerps along this one (#19 take three). */
    const ftV = Math.abs(wys) >= Math.abs(wxs) ? 1 : 0;
    /* #19: the axial fetch's tap offset - HALF THE FOOTPRINT, along whichever axis of this pixel's
       footprint is the long one, and the fetch takes one tap on EITHER side of the point it already
       sampled. That geometry matters more than the filter itself: the pixel's strip on the plane runs
       from d(row-0.5) to d(row+0.5), i.e. about half a footprint each side of the point the row solved,
       so a pair at +-colT/2 is the box over the strip the pixel actually covers (its response is
       cos(pi*f*colT), which nulls exactly at the aliasing frequency the undersampled fetch creates),
       while a tap at ONE footprint - which is what the first version here did - estimates a mean
       centred half a footprint PAST the sample point and its response has a null at half that frequency,
       so it blurred detail and left the streak. The row loop already loads one texel a pixel, so the
       filter costs one more load, and only on the rows whose footprint is genuinely long.
       In world units the row delta is (wxs,wys) per column and the column delta is the ray times cfRow,
       so in TEXELS of this row's mip they are rowT and colT; colT > AXMIN means a pixel covers more
       world than one texel along its long axis and a single tap magnifies that texel into a radial
       wedge. The column axis is the long one on every row that was measured (the ratio reaches ~50 near
       the horizon), and the column ray is LINEAR in x - cam advances by stepBase per pixel, so rx
       advances by planeX*stepBase - which is why the offset can ride the same update clause as wx and
       cost two adds per pixel instead of a ray build. The row-long branch leaves the offset constant,
       which the loop already handles.
       GATE ON THE MAGNITUDE, OFFSET BY THE SIGNED VALUE: cfRow is negative when the column delta points
       back along the ray, and a squared comparison would read a long negative footprint as a short one
       and silently drop the filter the geometry is asking for. The offset keeps the sign; the pair is
       +-ox either way, so the filter stays symmetric whichever way that ray points. */
    const colT = cfRow * ms * 0.5, colA = colT < 0 ? -colT : colT, rowT2 = (wxs * wxs + wys * wys) * ms * ms;
    /* #353, the ROW copy of the soffit-grain fade: the three shares are ROW constants for the same
       reason the walk's and the wash's are - the row's plane distance, its column delta and its mip all
       are. The footprint is the same long-axis number the walk gates on, in WORLD METRES: the branch test
       is identical to `colA*colA*4 >= rowT2` with `ms` cancelled out of both sides, so the filter and the
       fetch agree about which axis is the long one and about how wide the pixel is. Second copy:
       gndBuild/groundPixel. `cskOn` already says `!isF`, so a floor row - and a flat level, where
       MAP.ceilSlab is all zero - runs no line of this. */
    let axOn = 0, ox = 0, oy = 0, oxs = 0, oys = 0;
    if (GNDAX) {
      if (colA * colA * 4 >= rowT2) {
        if (colA * 2 > AXMIN) { axOn = 1; ox = (dirX - planeX) * colT; oy = (dirY - planeY) * colT; oxs = planeX * stepBase * colT; oys = planeY * stepBase * colT; }
      } else {
        const rowT = Math.sqrt(rowT2);
        if (rowT > AXMIN) { axOn = 1; ox = wxs * ms * 0.5; oy = wys * ms * 0.5; }
      }
      /* ROUND, DO NOT TRUNCATE. Both taps are whole texels, so this is the only place the pair's REACH
         is decided - and truncating toward zero makes a footprint of half a texel to a whole one read as
         an offset of ZERO, which is the pair reading the SAME texel three times: two loads that average
         nothing, and the pixel keeps the point fetch's radial wedge. That is the 1-2 texel band, which on
         the DECK is the near field - the largest area of the frame - and it was the one band the graded
         blend hands off at (its weight is 1 - 1/F, zero at F = 1). The offset advances by oxs per column,
         which for a near-axis sight line is a few thousandths of a texel, so a truncated START is the
         offset for the whole row: this is why the pair ran on those rows and did nothing. The deferred
         copy has always rounded at its fetch (the line below it in groundPixel); the two copies of the
         body now carry the same expression, as AGENTS.md requires. */
      ox = (ox + 0.5) | 0; oy = (oy + 0.5) | 0;
    }
    /* #19 take nine, the ROW copy: the magnified band is a ROW constant here, because the footprint that
       decides it (axOn) is one. It is gated on GNDAX on purpose - the band is the pair's own gate, so
       `DEV.set('gndax', 0)` answers with the pre-pair picture and this term cannot silently half-apply
       when the pair's footprint arithmetic is not running. */
    const nbOn = (GNDNB && GNDAX && !axOn) ? 1 : 0;
    /* #19 take six, the ROW copy: F is a row constant here, because the row's mip, its texel scale and
       its column delta all are - so the blend is graded per ROW in this copy and per PIXEL in the other
       one, which is the same grading at the resolution each copy resolves its mip at. */
    /* The walk, once per ROW: F, the chain levels above this row's mip, their weights, scales and mask
       are all row constants here (the deferred copy reads the same rule from the pixel's own footprint).
       Weights are built so they sum to 1 by construction: c starts at the share level kRow carries and
       each level takes the strip it can cover, the last one taking the remainder. */
    let gnw = 0, gW0 = 1, cgW = 0, cgR = 0, cgG = 0, cgB = 0, gMw = 0, gMr = 0, gMg = 0, gMb = 0;
    /* #19 take sixteen, the ROW copy. F, the share and the mean are all row constants here, so the ceiling
       pixel body pays ONE test and three fused mults and loads NO texel for its un-carried share - the
       wash is cheaper on a ceiling row than the walk it replaces. Past FARB the row is filled by the far
       branch above, which already paints this same mean, so the two cannot disagree at the boundary. */
    if (CGW && !isF) {
      const fC = colA * colA * 4 >= rowT2 ? colA * 2 : Math.sqrt(rowT2);
      if (fC > 1) {
        const mmC = tex.mips[tex.mips.length - 1];
        texAvg(mmC);
        gW0 = 1 / fC; cgW = 1 - gW0;
        cgR = mmC.meanNE[0]; cgG = mmC.meanNE[1]; cgB = mmC.meanNE[2];
      }
    } else if (GNDFA && kRow + 1 < tex.mips.length) {
      const fLong = colA * colA * 4 >= rowT2 ? colA * 2 : Math.sqrt(rowT2);
      if (fLong > 1) {
        let c = 1 / fLong, j = 1, sum = 0;
        for (; j <= GWALK && kRow + j < tex.mips.length; j++) {
          const last = j === GWALK || kRow + j + 1 >= tex.mips.length;
          const cn = last || (1 << j) >= fLong ? 1 : (1 << j) / fLong;
          /* #952 TAKE TWENTY-TWO, ROW copy - THE PAIR'S OWN REACH. The last level read is forced to carry
             the whole rest of the strip (`cn = 1`), and at GWALK = 1 that is ONE level whose box covers
             2^j texels of THIS level: past 2^j the pair is standing for texels it never reads, and which
             two it does read depends on the pixel's phase in the strip - a family of lines through the
             vanishing point, which is the 1-2 px comb a dark deck wears at a grazing angle. So the pair is
             capped at its reach and the part of the strip it cannot stand for goes to the material's mean,
             graded by the same footprint number the ceiling's wash uses (take sixteen) - a mean has no edge
             at any phase. The step is SPLIT, not moved: the weights still add to one, `gW0` comes back to
             `1 - sum - gMw` (which is main's `1 - sum` while the arm is off), and every pixel that lands
             inside 2^j texels is byte-identical. meanALL, as take twenty chose, because this share folds in
             BEFORE the emissive return and a far lamp must not darken by the share this term moves. */
          const cr = GNDMM && (1 << j) < fLong ? (1 << j) / fLong : cn;
          const mu = tex.mips[kRow + j];
          gwd[j - 1] = mu.data; gwmw[j - 1] = mu.w; gwmk[(j - 1) * 2] = mu.w - 1; gwmk[(j - 1) * 2 + 1] = mu.h - 1;
          gws[j - 1] = sc * mu.w; gwox[j - 1] = j - 1; gww[j - 1] = GNDFA * (cr > c ? cr - c : 0);
          sum += gww[j - 1]; gMw += GNDFA * (cn > cr ? cn - cr : 0);    // the mean takes the step past the reach
          c = cn; gnw = j;
          if (c >= 1) break;
        }
        gW0 = 1 - sum - gMw;                  // the selected level keeps the share its texel carries
        /* #19 THE CROSSING BLEND, ROW copy - a ROW constant here because F is one. The share the SELECTED
           level carries is faded out over the last half-octave before the selector flips a whole octave up,
           and handed to the level the walk above already fetched, so the pixel does not re-paint itself at
           the flip. It sits on `gW0` alone and moves share between two levels that are already in the fetch,
           so the weights still add to one and no texel load is added - which is why it composes with main's
           reach split above in either order and why, with `GNDMM = 0` shipped (so `gMw` is 0 and this
           `gW0` is main's `1 - sum` to the bit), it changes nothing else in either arm. */
        if (GNDXB && fLong > XBH && gW0 > 0) {
          let s = (fLong - XBH) * XBS; if (s > 1) s = 1;
          const x = gW0 * s; gW0 -= x; gww[0] += x;
        }
        /* #19 take twenty / #952 take twenty-two, ROW copy: the share no tap stands for goes to the
           material's mean and the weights still add to one. Ships off (GNDMM = 0): see the measurement
           above. meanALL, not the wash's meanNE, because this share is folded in BEFORE the emissive
           return and a far lamp must not darken by the share this term moves. */
        if (GNDMM && gMw > 0) {
          const mmW = tex.mips[tex.mips.length - 1];
          texAvg(mmW);
          gMr = mmW.meanALL[0] * gMw; gMg = mmW.meanALL[1] * gMw; gMb = mmW.meanALL[2] * gMw;
        }
      }
    }
    /* #19 take eighteen, the ROW copy: the MAGNIFIED share, ceiling rows only, and a ROW constant here for
       the same reason the wash above is one - the row's mip, its texel scale and its column delta all are.
       It runs AFTER that chain and its gate is DISJOINT from both of them: the walk's gate and the far
       wash's gate are both `fLong > 1` on this identical expression, so wherever `fC < 1` the walk ran no
       arithmetic on this row and `gW0` is still the 1 it was declared with - one share of one fetch, never
       two. A magnified ceiling pixel therefore costs NO extra texel load. Second copy: groundPixel. */
    if (CGWN && !isF && !cgW && !gnw) {
      const fC = colA * colA * 4 >= rowT2 ? colA * 2 : Math.sqrt(rowT2);
      const mmN = tex.mips[tex.mips.length - 1];
      if (fC < 1 && mRow !== mmN) {
        texAvg(mmN);
        gW0 = fC; cgW = 1 - fC;
        cgR = mmN.meanNE[0]; cgG = mmN.meanNE[1]; cgB = mmN.meanNE[2];
      }
    }
    let nm = 0;
    for (let x = 0; x < BW; x++, wx += wxs, wy += wys, lr += ldr, lg += ldg, lb += ldb,
      ldr += lhr, ldg += lhg, ldb += lhb, ox += oxs, oy += oys) {
      /* The bilinear is a CONVEX combination of four non-negative taps, so it cannot fall below the
         row's own base - EXCEPT where fx or fy is negative, which is the map's own left/top edge:
         gx = wx|0 truncates toward zero, so a wx of -0.5 indexes cell 0 (inMap TRUE, so this is the
         shipped light cell) with fx = -0.5, and the patch then extrapolates away from a bright cell at
         x = 0 into negative light - which is not dark, it is black fill. Three compares against the
         row's own floor; `heights`' pit config is the case that fills 3.13% of a frame with it. */
      if (lr < base) lr = base;
      if (lg < base) lg = base;
      if (lb < base) lb = base;
      const gx = wx | 0, gy = wy | 0;
      if (gx !== pxi || gy !== pyi) {                          // crossed into another cell
        const pxi0 = pxi, pyi0 = pyi;                          // #515: the cell the crossing LEFT, before it moves
        pxi = gx; pyi = gy; cIdx = gy * N + gx;
        inMap = gx >= 0 && gy >= 0 && gx < N && gy < N;
        if (inMap) {
          und = cskOn ? csk[cIdx] : 0;                // #421: the slab classification rides the crossing
          lt = cellTint(cIdx); li = lm ? lm[cIdx] : 0.4;
          // #21: the row's own pixels are clamped at row init; a crossing re-lookup must clamp too,
          // or the same lamp renders twice at two different ceilings inside one row.
          if (cnt) { cnt[LG_ROW]++; if (li > LG_CEIL) cnt[LG_ROW + LG_N]++; }   // site run / lookup above 1.0
          if (li > lgc) li = lgc;                                    // #21, the clamp this issue is about
          if (cnt && li > LG_CEIL) cnt[LG_ROW + 2 * LG_N]++;              // delivered above 1.0 = the defect
          lr = base + li * lt[0]; lg = base + li * lt[1]; lb = base + li * lt[2];
          /* #19: the cell's own value above stays EXACTLY the shipped one - buildLightRamp clamps per
             cell with the same LGCAP, so the ramp's V and this `li * tint` agree and all that is added is
             the in-cell ramp (zero at fx = fy = 0, and zero outright when GLRP is 0). The census just ran
             on the lookup this site performs, which is what keeps #21's rows about this pass rather than
             about the ramp that now carries its answer. */
          if (GLRP) {
            const k12 = cIdx * 12, fx = (wx - gx) * GLRP, fy = (wy - gy) * GLRP;
            lr += (GLC[k12 + 3] + GLC[k12 + 9] * fy) * fx + GLC[k12 + 6] * fy;
            lg += (GLC[k12 + 4] + GLC[k12 + 10] * fy) * fx + GLC[k12 + 7] * fy;
            lb += (GLC[k12 + 5] + GLC[k12 + 11] * fy) * fx + GLC[k12 + 8] * fy;
            ldr = (GLC[k12 + 3] * wxs + GLC[k12 + 6] * wys + GLC[k12 + 9] * (wxs * fy + wys * fx + wxs * wys)) * GLRP;
            ldg = (GLC[k12 + 4] * wxs + GLC[k12 + 7] * wys + GLC[k12 + 10] * (wxs * fy + wys * fx + wxs * wys)) * GLRP;
            ldb = (GLC[k12 + 5] * wxs + GLC[k12 + 8] * wys + GLC[k12 + 11] * (wxs * fy + wys * fx + wxs * wys)) * GLRP;
            lhr = 2 * GLC[k12 + 9] * wxs * wys * GLRP; lhg = 2 * GLC[k12 + 10] * wxs * wys * GLRP;
            lhb = 2 * GLC[k12 + 11] * wxs * wys * GLRP;
          } else ldr = ldg = ldb = lhr = lhg = lhb = 0;
          /* per-cell PHASE offset of the same tile, amplitude faded with the cell's on-screen width, in
             place of the per-cell MIRROR: a flip reverses the pattern inside the cell, so every boundary
             folds it, and a fold in perspective is a spoke (#19). GJIT 2 keeps the mirror for the A/B. */
          mir = mirOn ? (hash2(gx, gy) * 4) | 0 : 0;    // per-cell mirror, dropped in the far field
        } else {
          gndOffMap++; und = 0; lt = TINT_WHITE; li = 0; lr = lg = lb = base; ldr = ldg = ldb = lhr = lhg = lhb = 0; mir = 0;
          /* #375 THE ROW COPY OF THE OFF-MAP LIGHT RULE, and the reason the two copies of this body had
             to change together. The deferred half got the rule in #392 (`if (!own && GNDOF)`, below in
             groundPixel): an off-map pixel evaluates the light field at the point its own ray landed on,
             as the four lattice taps around it with every tap outside the map reading 0. This branch kept
             paying ZERO light plus zero deltas, so the same ray was painted one way by the row and another
             way by the deferred copy, and the set of rays that leave the footprint is bounded by the map's
             own side edges - straight lines through the vanishing point. Whichever copy is wrong, that set
             draws as the level's footprint: a flat region with a one-pixel straight edge at any distance.
             The rule here is the SAME field, evaluated the same way, at the landing point of the column
             that crossed out: `wx`/`wy` are that point, Math.floor is the lattice point (NOT `|0`, which
             truncates toward zero and would call world -0.5 cell 0 and extrapolate away from the edge,
             the #19 trap), and a tap outside the map reads 0, so the field is exactly 0 one whole cell
             clear of the level - which is what `heights`' LG_ROWOFFMAX census asserts, and asserts in
             BOTH arms of `GNDOF` because the census below sits outside this gate.
             It is evaluated ONCE PER OFF-MAP CELL CROSSING, like everything else in this branch, so the
             cost is four index guards on a branch the shipped frame reaches at the level's edge; the run
             it starts carries that value flat (the deltas stay 0), which makes the light a staircase that
             reaches 0 within a cell or two of the boundary instead of a step AT the boundary - the ramp
             the issue asks for. `GNDOF` is one switch for both copies on purpose: the rule is one rule,
             and an arm that fixes only one copy has to be visible as a frame that still has the edge.
             Light only: no texture, no mip, no depth, no `CEILG`/`CEILGM` lift and no new term past the
             boundary, so `AMB`, every lamp and the exposure window are untouched (#375's own limits). */
          if (GNDOF && GNDOFR) {
            const lta = MAP.lt;
            if (lta) {
              const gxO = Math.floor(wx), gyO = Math.floor(wy), ux = wx - gxO, uy = wy - gyO;
              for (let q = 0; q < 4; q++) {
                const ix = gxO + (q & 1), iy = gyO + (q >> 1);
                if (ix < 0 || iy < 0 || ix >= N || iy >= N) continue;      // a tap off the map reads 0
                const w = (q & 1 ? ux : 1 - ux) * (q >> 1 ? uy : 1 - uy);
                if (w <= 0) continue;
                const j = iy * N + ix, j3 = j * 3;
                if (j3 + 2 >= lta.length) continue;
                let ql = lm ? lm[j] : 0.4;
                if (ql > lgc) ql = lgc;                                    // #21, per tap, as the ramp does
                lr += w * ql * lta[j3] / 128; lg += w * ql * lta[j3 + 1] / 128; lb += w * ql * lta[j3 + 2] / 128;
              }
            }
          }
          /* #375 census, ROW COPY. Read at the crossing, once, not per pixel: this branch zeroes the
             light AND its three deltas, so every pixel until the next crossing keeps exactly this value
             - which makes the site representative of the run of off-map pixels it starts, and that run
             is what the wedge would be. The limitation is stated, not glossed: a future edit that left
             this site at ambient and put light back in the DELTAS would not move the counter (the row's
             ramp terms are covered by mip's gradient rows and by #21's census). */
          if (cnt && !inMap && !offMapClear(wx, wy, N)) {
            cnt[LG_ROWCROSS]++;
            if (Math.max(lr, lg, lb) > base + 0.0005) cnt[LG_ROWWARM]++;
            cnt[LG_ROWCWN]++;
            const cw = Math.max(lr, lg, lb) - base;
            const ci2 = cw > 0 ? (cw * 1000 + 0.5) | 0 : 0;
            if (ci2 > cnt[LG_ROWCW]) cnt[LG_ROWCW] = ci2;
          }
          if (cnt && !inMap && offMapClear(wx, wy, N)) {
            cnt[LG_ROWOFF]++;
            const om = Math.max(lr, lg, lb) - base;
            const oi = om > 0 ? (om * 1000 + 0.5) | 0 : 0;
            if (oi > cnt[LG_ROWOFFMAX]) cnt[LG_ROWOFFMAX] = oi;
          }
        }
        /* Only AIR columns have a floor and a ceiling: a solid column has no air, so its ceilAt is a
           fiction, and the void outside the map is today's flat ground - both mean "no plane of your
           own". Both axes are tested here even though inMap tested the index, because the index is
           one-dimensional and gx === -1 with gy > 0 is a valid index for a cell on the far side of
           the level: reading a plane THROUGH a wall is how a room two cells out of sight gets painted
           across the middle of one, and it once filled an entire frame with grey. */
        let pl = planeA;
        if (gx >= 0 && gy >= 0 && gx < N && gy < N && !cellArr[cIdx]) pl = isF ? fzs[cIdx] * ZQ : cp[cIdx];
        /* A FLOOR above the eye used to be refused here exactly like a ceiling below it, which threw away
           the one fact the pixel carries: the cell it landed in is AIR and its floor is OVER its head, so
           the ray has walked INTO that column's slab and the row's own plane does not reach it (#192).
           Refusing let the pixel be painted by the row at the row's distance, which is the far floor behind
           the deck: a deck was see-through in exactly the cases where the raise is not CZ_DEF, because when
           the raise equals the ceiling height the slab's underside is the eye's own ceiling plane and the
           CEILING half answers it honestly through ceilAt. Queue the pixel with the deck's own plane and
           let the deferred copy answer the crossing it slipped under - groundPixel's `t < eyeZ` refusal
           still cannot solve a plane above the eye (d goes negative), and does not have to: the honest
           distance is the slab's SIDE, the same number the wall pass writes for that boundary's face, so
           the two passes now agree instead of disagreeing by the depth of the deck. A flat level's floor is
           never above the eye, so no flat pixel is queued and the flat row stays bit-identical. */
        planeC = (isF ? (pl < eyeZ || (gx >= 0 && gy >= 0 && gx < N && gy < N && !cellArr[cIdx] && pl >= eyeZ))
          : pl > eyeZ) ? pl : planeA;                          // a ceiling below the eye reaches nothing
        /* #515 THE TREAD NOSING, row copy. Set at the crossing and read by every pixel of the run it
           starts, so it is ONE test per cell crossing and none per pixel. It is dead on a flat level
           (`stepDraw` is `MAP.steps`, 0 wherever no boundary has a height difference), dead on a drop, a
           cliff, a wall, a ladder and a ramp (the stored kind must be exactly EK_STEP and the far floor
           must be HIGHER), and dead on a flight that has been flattened - which is the control row.
           The boundary plane is the edge between the two cells' indices on the axis that changed, so its
           distance along the view axis is that plane's offset divided by the column's ray component; the
           row it projects to follows from the row<->depth mapping above, and the band is the `STEPROW`
           rows immediately ABOVE it, i.e. the pixels just behind the nosing. */
        edgeL = stepDraw && isF ? stepEdgeLum(gx, gy, wx, wy, dRow, absP, planeA) : 0;
        /* ONE MARCH PER (ROW, CELL), on the ray of the column that crossed into the cell, instead of one
           per queued pixel of the run (#170's mechanism, #15's arrival half). This is the row loop's own
           predictor applied to the deferred half: the answer is a property of the CELL SEQUENCE the ray
           walks, and a run's rays differ only by the fan of the frustum. Measured per pixel, both answers
           computed in one process from the same state: they agree on 100% of the queued ceiling pixels of
           25 configs (queue nonempty in 20, up to 74,833 px in a frame, runs up to 314 columns), and the
           compare is seen to fire - against the UNMARCHED cell plane it reads 100%, and a deliberate
           0.05 rad (30-column) ray swap reads 1.03% on the far-ceiling poke, so the predictor is stable at
           a column step and not at thirty of them. CEILING ROWS ONLY, for the reason the block above
           states: the FLOOR half's fixed point ADOPTS a lower plane further along the ray, so walking that
           half is a look change with its own gate. Cells come from the march's own DDA, the quantum test
           is an exit and not a convergence proof, and both axes are bounds-tested inside planeAlong; this
           changes how often the march runs, not what it does.
           What it is worth and what it costs, measured on GROUND-PASS dumps because the wall pass repaints
           rows and a composited md5 cannot see this half: 156 marches a frame at the Lv1 SEED 12345 spawn
           seat instead of 4,571 (642 against 51,938 at the flatparity DEALT camera), 1.5 ms of a 15 ms
           frame and 22 ms of an 85 ms one. zbuf is BIT-IDENTICAL on all 48 configs measured - arrivals on
           three levels x two seeds, the three DEALT seats, turn sweeps and the poked stepped bands - so no
           occlusion test can flip, and the mover silhouette and MESH's drawn-pixel count are identical on
           the 36 configs that draw one; cull/heights/bands/planes/sight and the PARITY/LOCK/DEALT and
           CZBAND locks print the same text either side. On the two DEALT-seat frames 264 and 696 ceiling
           ground pixels (rows 54..59) do change colour by up to 7.1 luminance: their march answers the
           ROW's plane, so they stop going through the deferred body at all, and the two copies of the
           pixel body pick slightly different mips at the same distance. Every one of those pixels is
           repainted by the wall pass, so the composited frame is identical in all 48 configs. */
        if (!isF && (planeC !== planeA)) {
          const cam0 = x * stepBase - 1;
          planeC = planeAlong(dirX + planeX * cam0, dirY + planeY * cam0, planeC, isF, absP, 1);
        }
        /* The run that just ENDED carried the occluder decided at its own crossing: give its columns the
           nearer depth, then decide the new run's on this column's ray (one march per (row, cell), the
           same coalescing and the same fan claim the block above documents). Queued columns are skipped
           here - groundPixel() writes their depth after the row, from the plane the row marched for them,
           so depth stays a property of the geometry rather than of which path painted the pixel. */
        if (!isF && gndSteps) {
          if (occD >= 0) zbuf.fill(occD, row + occX0, row + x);
          occD = -1; occX0 = x;
          if (planeC === planeA) {
            const cam0 = x * stepBase - 1;
            const plO = planeAlong(dirX + planeX * cam0, dirY + planeY * cam0, planeA, isF, absP, 1);
            const dzO = plO - eyeZ;
            if (plO !== planeA && dzO > 1e-9) { const dO = dzO * BH / absP; if (dO < dRaw) occD = dO; }
          }
        }
      }
      /* A plane is only honest if the cell carrying it reaches the point this column's ray arrives at,
         so ask the march, not the cell the row's WALK happened to enter: a raised floor one boundary
         out closes the ray under itself and the pixel belongs to the row, not to a solve ten metres
         away (#170). Guarded by the plane differing or a step in the grid, so a flat level never pays
         for it and never runs arithmetic the row did not already run.
         CEILING ROWS ONLY. The same walk on FLOOR rows is correct too and changes the picture: main's
         fixed point there ADOPTS a lower plane it finds further along the ray, so down a staircase a
         step-down lip paints the bottom floor's plane at 18 m where the honest hit is the first step's
         at 9.4 m. Walking that half moves 11,850 px of the `bands` probe's L0 walk-lip frame (5.8% of
         it) and drops its mean |dL| across the lip from 45.4 to 27.1 (want >= 30) - the lip's
         legibility is bought with the phantom. That half is a separate change with a look gate to
         re-base first; the #170 defect is entirely in the ceiling half (measured: 0 px of the leak is
         row-painted, and nodefer answers every one of the 438). */
      /* No march here: a 40-step DDA per cell crossing is the documented one-indirection cliff (it
         measured 38.2 ms against main's 9.2 on a flat frame). The row defers with the plane its own
         walk reached, and groundPixel() marches that pixel - which is where all 438/401/398 leaking
         pixels are (measured: 0 px row-painted), so the row copy needs no rule of its own. */
      if (planeC !== planeA) { RX[nm] = x; RP[nm] = planeC; RE[nm] = edgeL; nm++; continue; }
      const ux = wx * ms, uy = wy * ms;
      let tx = ux | 0, ty = uy | 0, ufx = ux - tx, ufy = uy - ty;
      /* floor, not truncate: |0 rounds toward zero, so a coordinate in (-1,0) would index texel 0 with a
         NEGATIVE fraction and the lerp would extrapolate outside the tile it is reading. The point is in
         the texel below, and that is the pair the lerp takes. */
      if (ufx < 0) { tx--; ufx++; }
      if (ufy < 0) { ty--; ufy++; }
      tx &= mask; ty &= maskH;
      /* A mirror flips the pattern, so the texel the walk enters NEXT is the one at the LOWER index: same
         mask-as-mirror the point fetch does, one texel earlier, with the fraction read backwards. At
         ufraction 0 this is bit for bit the texel that shipped. */
      if (mir & 1) { tx = (mask - tx - 1) & mask; ufx = 1 - ufx; }
      if (mir & 2) { ty = (maskH - ty - 1) & maskH; ufy = 1 - ufy; }
      const c = td[ty * mw + tx];
      const i = row + x;
      let cr = c & 255, cg = c >> 8 & 255, cb = c >> 16 & 255, em = c >>> 24;
      if (GNDFT) {                              // the filtered half: one texel across the sub-texel side
        const c1 = ftV ? td[((ty + 1) & maskH) * mw + tx] : td[ty * mw + ((tx + 1) & mask)];
        const wf = ftV ? ufy : ufx;
        cr += ((c1 & 255) - cr) * wf;
        cg += ((c1 >> 8 & 255) - cg) * wf;
        cb += ((c1 >> 16 & 255) - cb) * wf;
        if ((c1 >>> 24) === 253) em = 253;      // 253 is a FLAG, not a coverage value (#20)
        /* THE SECOND AXIS (#19 take nine): the axis take three left hard, on the pixels the pair and the
           blend both decline - footprint <= 1 texel, i.e. MAGNIFIED. Completing the lerp into the bilinear
           quartet removes the hard edge of the family of texel boundaries that runs along the view
           direction, which is the family that projects to a spoke; the first tap above is the family that
           projects to a horizontal band. Two more loads, and none of them on a pixel the pair averages.
           The diagonal tap's term is multiplied by BOTH fractions, so at ufx or ufy = 0 this is bit for
           bit the texel that shipped - the same property the mirror clause above depends on. */
        if (nbOn) {
          const c2 = ftV ? td[ty * mw + ((tx + 1) & mask)] : td[((ty + 1) & maskH) * mw + tx];
          const c3 = td[((ty + 1) & maskH) * mw + ((tx + 1) & mask)];
          const wg = ftV ? ufx : ufy;
          cr += (((c2 & 255) - (c & 255)) + (((c3 & 255) - (c2 & 255)) - ((c1 & 255) - (c & 255))) * wf) * wg;
          cg += (((c2 >> 8 & 255) - (c >> 8 & 255)) + (((c3 >> 8 & 255) - (c2 >> 8 & 255)) - ((c1 >> 8 & 255) - (c >> 8 & 255))) * wf) * wg;
          cb += (((c2 >> 16 & 255) - (c >> 16 & 255)) + (((c3 >> 16 & 255) - (c2 >> 16 & 255)) - ((c1 >> 16 & 255) - (c >> 16 & 255))) * wf) * wg;
          if ((c2 >>> 24) === 253 || (c3 >>> 24) === 253) em = 253;   // the FLAG rule, same as above
        }
      }
      let oxi = 0, oyi = 0;                      // hoisted: the graded blend below taps at HALF this
      if (axOn) {                                // the anisotropic HALF of anisotropic filtering: one
        oxi = (ox + 0.5) | 0; oyi = (oy + 0.5) | 0;          // tap on each side of the point, so the
        const c1 = td[((ty - oyi) & maskH) * mw + ((tx - oxi) & mask)];   // pair is the box over the
        const c2 = td[((ty + oyi) & maskH) * mw + ((tx + oxi) & mask)];   // strip this pixel covers
        cr = cr * 0.5 + (c1 & 255) * 0.25 + (c2 & 255) * 0.25;
        cg = cg * 0.5 + (c1 >> 8 & 255) * 0.25 + (c2 >> 8 & 255) * 0.25;
        cb = cb * 0.5 + (c1 >> 16 & 255) * 0.25 + (c2 >> 16 & 255) * 0.25;
        /* 253 is a FLAG, not a coverage value (#20), so a mean of alpha bytes is not it and the pixel
           would silently lose its light-exempt path - which on level 2's ceiling, where mip 4 is 52 of
           64 texels flagged, is most of the far field. A footprint that touches an emissive texel
           emits, exactly as the wall pass decides it for a bilinear quartet (js/40_render.js:1568). */
        if ((c1 >>> 24) === 253 || (c2 >>> 24) === 253) em = 253;
      }
      if (gnw) {                              // the walk's weighted sum; the shares add to ONE, so no
        let ar = gMr, ag = gMg, ab = gMb;     // pixel gets brighter or darker from WHERE its area is read
        for (let q = 0; q < gnw; q++) {
          const fd = gwd[q], fmx = gwmk[q * 2], fmy = gwmk[q * 2 + 1], fmw = gwmw[q];
          const vx = wx * gws[q], vy = wy * gws[q];
          const sq = gww[q];
          if (sq <= 0) continue;
          let t2 = vx | 0, t3 = vy | 0;
          if (vx < 0) t2--;
          if (vy < 0) t3--;                  // floor, not truncate - the same guard as the point fetch
          t2 &= fmx; t3 &= fmy;
          if (mir & 1) t2 = (fmx - t2 - 1) & fmx;
          if (mir & 2) t3 = (fmy - t3 - 1) & fmy;
          /* THE COARSE SHARE IS AN AREA, NOT A TEXEL (#19 take eight, generalized by take fifteen). The
             pair spans the strip at the scale of the level it is read from: a coarse texel is two fine
             texels, so HALF the fine offset is the same world distance one level up, a quarter of it two
             levels up - the shift is the level's index. A symmetric pair does not care about sign, and the
             offset is a MAGNITUDE on purpose: the shipped rounding of ox is round-half-UP, and halving the
             rounded value directly would make the filter depend on which way the ray points. */
          const sh = gwox[q], fox = (oxi < 0 ? 1 - oxi : oxi + 1) >> (sh + 1), foy = (oyi < 0 ? 1 - oyi : oyi + 1) >> (sh + 1);
          if (GCBX) {
            /* #952 take twenty-one, ROW copy: the same two ends of the same box, each read as a bilinear
               quartet in the level it belongs to. The fraction is the pixel's OWN phase inside a coarse
               texel, flipped when the cell is mirrored exactly as the fine fetch flips ufx/ufy. */
            let qfx = vx - Math.floor(vx), qfy = vy - Math.floor(vy);
            if (mir & 1) qfx = 1 - qfx;
            if (mir & 2) qfy = 1 - qfy;
            const qwx = 1 - qfx, qwy = 1 - qfy;
            let bxr = 0, bxg = 0, bxb = 0;
            for (let qs = -1; qs <= 1; qs += 2) {
              const ix = (t2 + qs * fox) & fmx, iy = (t3 + qs * foy) & fmy;
              const p0 = fd[iy * fmw + ix], p1 = fd[iy * fmw + ((ix + 1) & fmx)],
                    p2 = fd[((iy + 1) & fmy) * fmw + ix], p3 = fd[((iy + 1) & fmy) * fmw + ((ix + 1) & fmx)];
              bxr += (((p0 & 255) * qwx + (p1 & 255) * qfx) * qwy + ((p2 & 255) * qwx + (p3 & 255) * qfx) * qfy) * 0.5;
              bxg += ((((p0 >> 8 & 255) * qwx + (p1 >> 8 & 255) * qfx) * qwy + ((p2 >> 8 & 255) * qwx + (p3 >> 8 & 255) * qfx) * qfy)) * 0.5;
              bxb += ((((p0 >> 16 & 255) * qwx + (p1 >> 16 & 255) * qfx) * qwy + ((p2 >> 16 & 255) * qwx + (p3 >> 16 & 255) * qfx) * qfy)) * 0.5;
            }
            ar += bxr * sq; ag += bxg * sq; ab += bxb * sq;
            continue;                       // colour only, exactly as the pair it replaces
          }
          const cA = fd[((t3 - foy) & fmy) * fmw + ((t2 - fox) & fmx)];
          const cB = fd[((t3 + foy) & fmy) * fmw + ((t2 + fox) & fmx)];
          if (GNDMD) {
            /* #952 take twenty-three, ROW copy: the strip's middle, which is this pixel's OWN texel in the
               level being read - `t2,t3` before the end offsets are added. Second copy: groundPixel. */
            const cM = fd[t3 * fmw + t2];
            ar += ((cA & 255) * 0.25 + (cB & 255) * 0.25 + (cM & 255) * 0.5) * sq;
            ag += (((cA >> 8 & 255) + (cB >> 8 & 255)) * 0.25 + (cM >> 8 & 255) * 0.5) * sq;
            ab += (((cA >> 16 & 255) + (cB >> 16 & 255)) * 0.25 + (cM >> 16 & 255) * 0.5) * sq;
          } else {
            ar += ((cA & 255) + (cB & 255)) * 0.5 * sq;
            ag += (((cA >> 8 & 255) + (cB >> 8 & 255)) * 0.5) * sq;
            ab += (((cA >> 16 & 255) + (cB >> 16 & 255)) * 0.5) * sq;
          }
          /* Colour only, as the single coarse tap was: a coarse texel's alpha describes an AREA, not this
             pixel's footprint, and deeper mips go uniformly 253 (#124). */
        }
        cr = cr * gW0 + ar; cg = cg * gW0 + ag; cb = cb * gW0 + ab;
      }
      if (em === 253) { px[i] = 0xFF000000 | clampi(cb * inv + fB) << 16 | clampi(cg * inv + fG) << 8 | clampi(cr * inv + fR); continue; }
      /* #19 take sixteen, ROW COPY: the wash is an albedo mix, so it happens BEFORE the light multiply and
         after the emissive early return - a light source is not a surface to average, and a ceiling lamp
         20 m out is still a lamp. An emissive texel has already left by the line above. */
      /* #421, ROW COPY: the underside wears its OWN sheet, fetched with the address the ceiling body above
         already computed - see CEILS.SOFFIT and soffAt for why one load is enough. It sits BEFORE the wash
         mix on purpose: past the mip chain a ground pixel is the material's mean (AGENTS.md, #19), and a
         soffit that answered a far pixel with one point-sampled texel would draw that fan on the underside.
         With the joist in the sheet, the wash and the chain filter it the way they filter the roof.
         Second copy: groundPixel. */
      if (sTd !== null && und) {
        /* #421 THE RIB RUNS AT THE DECK, NOT AT THE WORLD AXES (the product decision on this issue).
           The sheet's joists are lines of constant texel-u, and the address above is world-aligned, so
           every underside in every frame carried ribs running along the same world axis at the same
           phase as the roof's own structure - "the ceiling's pattern, somewhere else", which is the
           complaint the issue was filed from, and the reason the two straight-up poses separated by only
           12.6 and 2.7 luma. So the sheet is read TRANSPOSED where the mask says the deck that owns this
           plane stands on an x side (bits 1|3 of `MAP.ceilSlab`, the same bytes the lit lip and the
           census's look-up heading already read), and PHASED by half a joist period where it stands on
           the negative side of the axis the ribs run along. Two slabs whose decks lie on opposite sides
           of a room are then lined differently, which is the cue that says WHERE the storey is.
           Both terms are a PERMUTATION of the same texels - a transpose is a relabelling of the grid and
           a half-period shift is a cyclic one - so the pattern's mean, its mip carry and every band
           mean, seeded median and ORDER/ABOVEBLACK ratio are exactly what they were. Only which texel
           each underside pixel reads moves. `und` is zero on a flat level and for every floor pixel, so
           a flat frame runs no line of this and `flatparity` stays bit-exact.
           `SOFFRIB_AXIS = 0` is the A/B back to the world-aligned sheet, in BOTH copies (AGENTS.md: the
           duplication is the price of the row loop's registers - change one copy and you have changed
           the other). The falsifier the issue asks for stays `SLABUND = 0`, which is the pre-#421
           picture, and the sheet itself stays `soffAt`'s grid-matched level so the fetch filters
           transfer unchanged. */
        const qS = SOFFRIB_AXIS && (und & 10) ? 1 : 0;        // 10 = bits 1|3: the deck lies on +-x
        const qP = SOFFRIB_AXIS && (und & (qS ? 8 : 20)) ? sPh : 0;  // the half-period offset, on the SAME
        //  knob: knob down must be main's address, not main's sheet shifted. -x when transposed, else +-y
        const qU = ((qS ? ty : tx) + qP) & sWm;
        const qV = qS ? tx : ty, qA = qS ? 1 - ftV : ftV;     // which texel axis the ROW walks
        const s0 = sTd[qV * sW + qU];
        const s1 = qA ? sTd[((qV + 1) & sMh) * sW + qU] : sTd[qV * sW + ((qU + 1) & sWm)];
        const sf = ftV ? ufy : ufx;   // the stepped axis's own fraction: it swaps with the axis, so it
        //  reads the same either way (swapping BOTH the axis and its fraction is a no-op on the lerp).
        cr = (s0 & 255) + ((s1 & 255) - (s0 & 255)) * sf;
        cg = (s0 >> 8 & 255) + ((s1 >> 8 & 255) - (s0 >> 8 & 255)) * sf;
        cb = (s0 >> 16 & 255) + ((s1 >> 16 & 255) - (s0 >> 16 & 255)) * sf;
        /* #19, ROW COPY: the underside's sheet read over the strip THIS pixel covers rather than at one
           point - the pair on a minified footprint, the quartet on a magnified one, both from the same
           row constants the roof's fetch uses and at the same offsets (see SOFFAX at its definition for
           why the texel offsets transfer between the two sheets, and why this is a filter and not a
           second blur). Cost is two loads on an underside pixel that is undersampled in the first place,
           and nothing at all on a flat level, where `und` is zero for every pixel. Second copy:
           groundPixel. */
        if (SOFFAX) {
          if (axOn) {
            const qX = qS ? oyi : oxi, qY = qS ? oxi : oyi;   // the footprint's long axis, in sheet axes
            const sA = sTd[((qV - qY) & sMh) * sW + ((qU - qX) & sWm)];
            const sB = sTd[((qV + qY) & sMh) * sW + ((qU + qX) & sWm)];
            cr = cr * 0.5 + (sA & 255) * 0.25 + (sB & 255) * 0.25;
            cg = cg * 0.5 + (sA >> 8 & 255) * 0.25 + (sB >> 8 & 255) * 0.25;
            cb = cb * 0.5 + (sA >> 16 & 255) * 0.25 + (sB >> 16 & 255) * 0.25;
          } else if (nbOn) {
            const s2 = qA ? sTd[qV * sW + ((qU + 1) & sWm)] : sTd[((qV + 1) & sMh) * sW + qU];
            const s3 = sTd[((qV + 1) & sMh) * sW + ((qU + 1) & sWm)];
            const sg = ftV ? ufx : ufy;
            cr += (((s2 & 255) - (s0 & 255)) + (((s3 & 255) - (s2 & 255)) - ((s1 & 255) - (s0 & 255))) * sf) * sg;
            cg += (((s2 >> 8 & 255) - (s0 >> 8 & 255)) + (((s3 >> 8 & 255) - (s2 >> 8 & 255)) - ((s1 >> 8 & 255) - (s0 >> 8 & 255))) * sf) * sg;
            cb += (((s2 >> 16 & 255) - (s0 >> 16 & 255)) + (((s3 >> 16 & 255) - (s2 >> 16 & 255)) - ((s1 >> 16 & 255) - (s0 >> 16 & 255))) * sf) * sg;
          }
        }
      }
      if (cgW) { cr = cr * gW0 + cgR * cgW; cg = cg * gW0 + cgG * cgW; cb = cb * gW0 + cgB * cgW; }
      /* #421, ROW COPY: the plane this pixel lies on is a FLOOR seen from below - a neighbour column's
         walkable deck, whose altitude `ceilAt` handed to this column's ceiling plane. Put the soffit's
         own material on the TEXEL, ahead of the light term, so the room below still decides how bright
         it gets and #410's cap on the vault lift stays the only brightness term on this plane. An
         emissive texel has already returned above: a light source is not a surface to re-materialise.
         `und` bit 0 says soffit, bits 1..4 say which side(s) the deck stands on - the rib runs along
         that axis and the lit lip hugs that boundary, so the grain and the edge both point at the storey
         overhead. The distances are cell-local fractions: the classification is a property of the CELL,
         and both axes are bounds-tested by the crossing that read the byte (#375's rule - an index is
         one number, so `und` is 0 whenever the walk is off the map). */
      if (und) {
        const fxu = wx - gx, fyu = wy - gy;
        let ku = 1;                                  // #421: the joist is in the SHEET; ku carries edges now
        /* #353's footprint fade on the procedural rib is gone with the rib: the baked sheet is filtered by
           the mip chain and the wash instead, in both copies, which is what #881 did for the roof sheets. */
        if (und & 30) {
          let lw = 4;
          if ((und & 2) && 1 - fxu < lw) lw = 1 - fxu;
          if ((und & 8) && fxu < lw) lw = fxu;
          if ((und & 4) && 1 - fyu < lw) lw = 1 - fyu;
          if ((und & 16) && fyu < lw) lw = fyu;
          if (lw < SLAB_LIP) ku += SLAB_LIPA * (1 - lw / SLAB_LIP);
        }
        if (und & 480) {                               // bits 5..8: the sides the UNDERSIDE stops at
          let ew = 4;
          if ((und & 32) && 1 - fxu < ew) ew = 1 - fxu;
          if ((und & 128) && fxu < ew) ew = fxu;
          if ((und & 64) && 1 - fyu < ew) ew = 1 - fyu;
          if ((und & 256) && fyu < ew) ew = fyu;
          if (ew < SLAB_SEAM) {
            const sv = 1 - ew / SLAB_SEAM; ku *= 1 - SLAB_SEAMK * sv * sv;
            /* #421, ROW COPY: the joint's pair over the ramp - recess at the boundary, lit wall inside it. */
            ku *= ew < SLAB_JNTW ? 1 - SLAB_JNTP : 1 + SLAB_JNTB;
          } else ku *= SLAB_PAY[(und >> 5) & 15];       // #421, row copy: the crease's share, paid back
        }
        /* #781, ROW COPY: dose by the plane's own decline - see SLAB_INC at its definition. `absP/BH` is
           this row's dz/d, so the term is one multiply per underside pixel and no new sampler. */
        if (SLAB_INC) {
          let ci = absP / BH;
          if (ci > 1) ci = 1;
          ku *= 1 - SLAB_INC * ci * ci;
          if (ku < SLAB_INCF) ku = SLAB_INCF;
        }
        const ka = SLAB_ALB * ku;
        cr = cr * ka * 0.97; cg = cg * ka; cb = cb * ka * 1.06;
      }
      /* #669 take two, FIRST COPY: the deck's edge, painted on the deck - see DECKACC at the top of this
         file. An albedo, ahead of the light term; `edgeL` is NOT involved, so a level whose steps are all
         climbs, and a level with no step at all, still carry the mark. */
      if (isF && accG) {
        const dfx = wx - pxi, dfy = wy - pyi;
        const dpx = dfx < 0.5 ? dfx : 1 - dfx, dpy = dfy < 0.5 ? dfy : 1 - dfy;
        const dd = dpx < dpy ? dpx : dpy;
        if (dd < ACC_DECK_W) {
          const dbs = dpx < dpy ? (dfx < 0.5 ? 2 : 0) : (dfy < 0.5 ? 3 : 1);
          if (inMap && (vbs[cIdx] & ((VB_BLOCK | VB_FACE) << (dbs << 2)))) {
            const adw = (1 - dd * ACC_DECK_I) * ACC_DECK_K;
            const dl0 = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;
            cr += (accG[0] - cr) * adw; cg += (accG[1] - cg) * adw; cb += (accG[2] - cb) * adw;
            const dl1 = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;
            const dlt = dl0 * ACC_DECK_L > ACC_DECK_MIN ? dl0 * ACC_DECK_L : ACC_DECK_MIN;
            if (dl1 > dlt) { const dks = dlt / dl1; cr *= dks; cg *= dks; cb *= dks; }
          }
        }
      }
      let r = cr * lr + fR, g = cg * lg + fG, b = cb * lb + fB;
      /* #413: a FITTING on the ceiling of this cell, ceiling rows only. One byte per cell decides it,
         so the cost on the 99 % of cells with no fitting overhead is that read. The plate is shaded by
         THIS column's light and fog - the same terms the sheet behind it used a line above - and the
         source it houses is what put that light here, so the object and its pool always agree. */
      if (!isF && inMap && CF_FIX !== null && CF_FIX[cIdx] !== 0 && ceilFixAt(wx, wy, CF_FIX[cIdx] === 2)) {
        r += (CF_R * lr + fR - r) * CF_A; g += (CF_G * lg + fG - g) * CF_A; b += (CF_B * lb + fB - b) * CF_A;
      }
      const dl = isF && inMap && dMasks ? dMasks[cIdx] : 0;
      if (dl !== 0) {                                          // blood/scorch in world space, floor only
        const gl = dGrid[cIdx];
        for (let q = 0; q < gl.length; q++) {
          const dc = gl[q], al = decalAlpha(dc, wx, wy, dfade);
          if (al <= 0.01) continue;
          const dt = dc.tex, du = (((wx - dc.x) * dc.inv + 0.5) * dt.w) | 0, dv = (((wy - dc.y) * dc.inv + 0.5) * dt.h) | 0;
          if (du < 0 || dv < 0 || du >= dt.w || dv >= dt.h) continue;
          const s = dt.data[dv * dt.w + du], sa = (s >>> 24) / 255 * al;
          if (sa < 0.01) continue;
          r += ((s & 255) - r) * sa; g += ((s >> 8 & 255) - g) * sa; b += ((s >> 16 & 255) - b) * sa;
        }
      }
      /* #178 contact shadow: the world the body occludes, darkened. Floor rows only, and only on the
         band the body stands on. Both axes are tested before the index, because cIdx is one number and
         gx === -1 with gy > 0 is a valid index into a cell on the far side of the level. A MULTIPLY on
         the lit pixel, so the AMB floor that sinks an additive rim cannot sink this; no zbuf write. */
      if (shm && isF && inMap) {
        const sk = shm[cIdx];
        if (sk >= 0) { const kk = 1 - shadowFloor(wx, wy, planeC, sk); r *= kk; g *= kk; b *= kk; }
      }
      if (edgeL) { r -= edgeL; g -= edgeL; b -= edgeL; }        // #515: the nosing, in lumas, last word
      px[i] = 0xFF000000 | clampi(b) << 16 | clampi(g) << 8 | clampi(r);
    }
    /* second pass over the columns this row could not solve, in column order; each writes its own
       pixel so the order within the row cannot change the image, and the wall pass has not run yet */
    if (occD >= 0) zbuf.fill(occD, row + occX0, row + BW);   // the last run of the row, #170
    /* #prototype: a ceiling run of contiguous columns shares one plane, so it takes ONE call. Floors keep one call per column because their plane is solved per column. */
    for (let q = 0; q < nm; ) {
      const x0 = RX[q], plq = RP[q];
      let e = q + 1;
      if (!isF) while (e < nm && RP[e] === plq && RX[e] === RX[e - 1] + 1) e++;
      groundPixel(x0, RX[e - 1] + 1, plq, row, isF, absP, tex, sc, fcR, fcG, fcB, fl, amb, dRow, planeA, RE[q]);
      q = e;
    }
  }
}

/* One pixel whose cell is not on the row's plane. The CEILING half asks which cell's slab reaches the
   point this column's ray arrives at - the same helper the row loop uses, so both copies of this pixel
   answer the same question the same way. That is where #170's leak lives: a pixel queued at a raised
   band's CEILING plane 10 m out was never offered the FLOOR one boundary out that stops the same ray at
   2.5, and the prop standing on that floor drew through it.
   The FLOOR half keeps the three-try fixed point below, verbatim from before #170. That iteration is an
   approximation of the same question: it settles a two-cycle between two planes by the quantum rule
   (measured: 33,656 of a frame's re-solves on `eyeUp`), and on floors it also ADOPTS a lower plane it
   finds further along the ray - down a staircase that paints the bottom floor's plane at 18 m where
   walking the ray answers the first step's plane at 9.4 m. Walking the floor half is more correct and
   moves 11,850 px of the `bands` probe's L0 walk-lip frame (5.8% of it), taking its mean |dL| across
   the lip from 45.4 to 27.1 (want >= 30) and its signed value from -11.2 to +7.0, because that lip's
   legibility is bought with the phantom. It needs its own change and its own look gate, not a quiet
   edit to that threshold.
   d is clamped to the row's reach before it is USED, exactly as the row clamps its
   own, so a plane two units up cannot drag a texel from 300 metres away.
   The shading below is the SECOND copy of the ground pixel body: it must change with the loop in
   castGround, not instead of it. The split is what lets that loop hold its mip, fog and light in
   registers - measured at 2.5 ms of a 1202x676 frame - and this function runs on no pixel of a
   flat level, which is why `scene` md5s and `heights` both have to stay green to trust either. */
/* A deferred pixel's shading constants are a function of (ROW, PLANE) and nothing else: the engine's d
   is a PARAMETER along (dir + plane*cam), so d = |plane - eyeZ| * BH / |p| is the same number for every
   column of a row that shares a plane - and the decal fade, the fog, the flash term and the world step
   per column follow from that one number. Solving them per call is what made the deferred copy the hot
   loop once a generated level carried a second plane over part of the frame (measured on the raised
   quadrant: 26,106 deferred px of 203k, 12.9% of the frame, 57 ms/frame against 13 ms for the same
   geometry painted by the row loop). So the constants are built once per (row, plane) and rebuilt only
   when a pixel's honest plane differs from the one its run was queued with - which is also the rule the
   floor half's fixed point already reached after one try on 94% of its pixels. A flat level never gets
   here at all, so this path cannot move a pixel of one. */
let gSer = 0, gMSer = -1, gMRow = -1, gMPl = 0, gMDS = 0, gMDfa = 0, gMFog = 0, gMInv = 0, gMFR = 0,
  gMFG = 0, gMFB = 0, gMBase = 0, gMCx0 = 0, gMCy0 = 0, gMCxs = 0, gMCys = 0,
  gMCf = 0, gMAx = 0, gMWs = 0, gMAn = 1, gMAr = 4, gMN = 0, gMDist = -1, gMMirOn = 0,
  gMFar = 0, gMVoid = 0, gMWnR = 0, gMWnG = 0, gMWnB = 0, gMWErr = 0, gMWEg = 0, gMWEm = 0, gMLift = 0,
  gMTx = 0, gMTxS = 0, gMTxW = 1, gMTxH = 1, gMTxD = null,
  gMTxA = 0, gMTxB = 0, gMTxC = 0, gMTxD0 = 0, gMTxD1 = 0, gMTxD2 = 0,
  gMXx = 0, gMXS = 0, gMXW = 1, gMXH = 1, gMXD = null, gMXA = 0, gMXB = 0, gMXC = 0, gMXE0 = 0, gMXE1 = 0, gMXE2 = 0, gMXF0 = 0, gMXF1 = 0, gMXF2 = 0,
  gMXM0 = 0, gMXM1 = 0, gMXM2 = 0, gMXL0 = 1, gMXL1 = 1, gMXL2 = 1,
  gLSer = -1, gLSX = 0, gLSY = 0, gML0 = 0, gML1 = 0, gML2 = 0, gMMir = 0,
  gMA0 = 0, gMA1 = 0, gMA2 = 0, gMB0 = 0, gMB1 = 0, gMB2 = 0, gMD0 = 0, gMD1 = 0, gMD2 = 0;

function gndBuild(row, isF, absP, pl, tex, sc, fcR, fcG, fcB, fl, amb, dOv) {
  /* dOv >= 0 replaces the PLANE SOLVE with a distance the caller already knows - the only caller that
     passes it is the under-a-slab case below, where the surface stopping the ray is a crossing rather
     than a plane and the plane it was queued with has no solve. The memo carries it (gMDist) because a
     run of pixels can share a plane and differ in where they slip under: keying on the plane alone would
     hand one column's fog and mip to the next. */
  const dS = dOv >= 0 ? dOv : (isF ? eyeZ - pl : pl - eyeZ) * BH / absP;
  const dc = dS > FARB * 4 ? FARB * 4 : dS;
  const fog = fogAt(dc);
  gMSer = gSer; gMRow = row; gMPl = pl; gMDS = dc; gMDist = dOv === undefined ? -1 : dOv;
  gMDfa = 0.4 + 0.6 * Math.exp(-dc * 0.02);
  gMFog = fog; gMInv = 1 - fog; gMFR = fcR * fog; gMFG = fcG * fog; gMFB = fcB * fog;
  gMLift = !isF ? Math.min(CEILLD, CEILFL + CEILG * Math.max(0, pl - eyeZ - CEILHI)) : 0;
  gMBase = amb + fl * Math.exp(-dc * 0.30) * 0.9 + (isF ? FLOORB : CEILB) + gMLift;
  /* the sampled point is LINEAR in the column: camX + (dirX + planeX*(x*stepBase-1))*dS, so a pixel
     of this run needs two multiplies, not a ray build. Same algebra the row uses for its own wx/wys. */
  const sb = 2 / BW;
  gMCxs = sb * planeX * dc; gMCys = sb * planeY * dc;
  gMCx0 = camX + (dirX - planeX) * dc; gMCy0 = camY + (dirY - planeY) * dc;
  /* mip selection, per (row, plane): mipSel's ROW axis is the same number for every column of the run,
     and only its column axis moves - by |ray|, which is what the pixel's own cam offset says. Same
     expressions and the same evaluation order as the call, so the chosen level is the same texel-for-
     texel; the anisotropy switch stays honoured because `view.js mip` A/Bs it as a control. */
  const ax0 = planeX * sb * dc, ax1 = planeY * sb * dc, ws = tex.mips[0].w * sc;
  gMAx = Math.sqrt(ax0 * ax0 + ax1 * ax1) * ws; gMCf = dc / absP; gMN = tex.mips.length;
  gMAn = MIPAX; gMAr = MIPAR; gMWs = ws;
  /* #19: the mirror gate again from THIS run's own distance - a deferred pixel is a different plane and
     so a different distance - same test, same constant, one divide. */
  gMMirOn = GJIT === 2 ? 1 : (GJIT === 1 && BH / dc >= GJITPX ? 1 : 0);
  /* #19 take five - THE FAR ANSWER. Past FARB the ROW loop stops fetching: it fills the row with the
     material's own mip mean, tinted by the row's light and fog, because a row out there spans more
     world than the mip chain holds (the chain ends at 8x8; the census in issue #19 measured a far
     ceiling pixel whose ideal mip was 11). The DEFERRED copy had no such branch - it textured every
     pixel out to FARB*4, and its pixels are the far field of a stepped level (18,704 of the level-0
     cam1 frame, 53-64% of every row of the bright ceiling wedge). One fetch per pixel of a footprint
     that long is a single texel stretched into a strip whose long axis is the pixel-to-VP line: the
     fan of spokes, and the reason forcing that copy's texel to flat grey is the control that makes the
     spokes go away. So the far field now answers the SAME QUESTION the same way in both copies of this
     body: same threshold (the pixel's own solve against FARB, not the row's), same mip mean, same
     emissive split, that pixel's own light. It is not a blur - nothing is averaged that the row loop
     would still fetch, and past FARB it is CHEAPER than the path it replaces (no mip select, no
     mirror hash, three texel loads become none). GNDFB 0 puts the textured far field back, which is
     the A/B: `DEV.set('gndfar', 0)` brings the wedge's comb back in the running page. */
  if (GNDFB && dc > FARB) {
    const mm = tex.mips ? tex.mips[gMN - 1] : tex;
    texAvg(mm);
    const wLit = 1 - mm.emFrac, wEm = mm.emFrac * gMInv;
    gMFar = 1;
    gMWnR = mm.meanNE[0] * wLit; gMWnG = mm.meanNE[1] * wLit; gMWnB = mm.meanNE[2] * wLit;
    gMWErr = mm.meanEM[0] * wEm; gMWEg = mm.meanEM[1] * wEm; gMWEm = mm.meanEM[2] * wEm;
    let vR = (dc - FARB) * VOIDK;                              // the SAME ramp as the row copy, this
    gMVoid = FARVOID ? (vR > 1 ? 1 : vR < 0 ? 0 : vR) : 0;     // pixel's OWN solve, not the row's
    /* #616 - THE SECOND COPY of the far fetch (AGENTS.md: change one copy and you have changed the
       other). Same rule as castGround's far branch, same ONE lookup per pixel: the mip level THIS
       pixel's footprint selects by the same `mipSel` the row calls at the same distance, read at this
       pixel's own landing point and mixed in as a RATIO over that mip's own mean, so the band keeps the
       brightness it had and gains only the material's structure. `gMTxA/B/C` is the mean-only answer the
       fetch has NOT replaced and `gMTxD0/1/2` the texel's share, so a patch that spans many texels of
       this level averages back to the fill that shipped. The share ramps in from FARB to FARB*FARBLEND,
       so a pixel that crossed the radius on the way here crossed no surface boundary. It rides the
       pixel's OWN coverage: a pixel with no material under it (`!own`, the #19 take-seventeen void) pays
       the air answer below, unmodulated. `DEV.set('gndtex', 0)` and a material with no mip chain both
       give exactly what shipped. */
    gMTx = 0;
    gMXx = 0;
    if ((GNDTX || (FARCROSS && FARVOID && gMVoid > 0)) && tex.mips) {
      const sbF = 2 / BW, cfF = dc / absP;
      const mF = tex.mips[Math.min(mipSel(planeX * sbF * dc, planeY * sbF * dc, dirX * cfF, dirY * cfF, sc, tex),
        gMN - 1)];
      texAvg(mF);
      const blF = (dc - FARB) / (FARB * (FARBLEND - 1));
      const shF = blF <= 0 ? 0 : blF >= 1 ? 1 : blF * blF * (3 - 2 * blF);
      const alF = mF.meanALL;
      if (shF > 0 && alF[0] > 0 && alF[1] > 0 && alF[2] > 0) {
        gMTx = 1; gMTxS = sc * mF.w; gMTxW = mF.w; gMTxH = mF.h; gMTxD = mF.data;
        gMTxA = gMWnR * (1 - shF); gMTxB = gMWnG * (1 - shF); gMTxC = gMWnB * (1 - shF);
        gMTxD0 = gMWnR * shF / alF[0]; gMTxD1 = gMWnG * shF / alF[1]; gMTxD2 = gMWnB * shF / alF[2];
      }
      /* #616 - the SECOND COPY of the void's surface (AGENTS.md: change one copy, change the other), and
         the same rule as castGround's far branch at this pixel's OWN solve: the point column x's ray left
         the authored [0,N) square, the mip this run's footprint selects, the material as a RATIO over that
         mip's own mean, lit by base + #199's air light with NO lightmap read, fogged at the CROSSING
         distance, arriving on this pixel's own void share `vV` so the radius crossing is continuous. It
         arms only for a run that has a void share at all, and it reads no lightmap, so the off-map light
         census this copy carries (`heights`, OFFMAPFLOOR) stays at zero. `DEV.set('farcross', 0)` puts the
         flat air slab back in both copies with one call. */
      if (FARCROSS && FARVOID && gMVoid > 0 && alF[0] > 0 && alF[1] > 0 && alF[2] > 0) {
        crossCache(MAP.w);
        const xb = gMBase + (FARLIT && HAZE_L > 0 ? FARLIT * HAZE_L : 0), ve = mm.emFrac;
        gMXx = 1; gMXS = sc * mF.w; gMXW = mF.w; gMXH = mF.h; gMXD = mF.data;
        gMXA = gMVoid * xb * (1 - ve) * mm.meanNE[0] / alF[0];
        gMXB = gMVoid * xb * (1 - ve) * mm.meanNE[1] / alF[1];
        gMXC = gMVoid * xb * (1 - ve) * mm.meanNE[2] / alF[2];
        gMXE0 = gMVoid * ve * mm.meanEM[0]; gMXE1 = gMVoid * ve * mm.meanEM[1]; gMXE2 = gMVoid * ve * mm.meanEM[2];
        /* #941 - THE AIR COLOUR THIS COPY NEVER PAID. The three `gMXF` scalars are declared with the rest of
           the arm (js/40_render.js:3079) and READ by both writes of this arm (`+ fg * gMXF0`, below), and they
           were never assigned: every armed run carried them at their 0. The row copy assigns its mirror
           unconditionally - `xSr = vr * fcR` - and its write is `+ fg * xSr`, so the fog-weighted AIR colour
           exists in one copy of this body and not the other, which is exactly the invariant AGENTS.md prices
           ("the ground pixel body exists twice"). Why that is a hole rather than a dimming: this copy weights
           its terms by `1 - vV` (the shipped fill, and `vV` is the VOIDK share, which reaches 1 at
           FARB * 1.6 = 35.2 m) and by `1 - fog(crossing)`, and out where the void share saturates the fog has
           saturated too (~0.99). Past that radius every term this copy carries is multiplied by ~0 and the one
           that should survive is the missing one, so a ray that left the level past 35 m delivers rgb 3,0,0 -
           no surface, no light - while the row copy answers the same ray with the air colour at ~21 lumas.
           The queued columns come in runs of one cell crossing, so the shortfall is a step per cell along the
           far edge of a storey: the torn black staircase #941 reports at its shipped seats (477 px under luma
           1.5 in the top 45 % at ABATOIR CORE `seed 63` seat 9.50,10.50, and 277 at THE STACK `seed 60` seat
           1.50,2.50, both on the byte this fix replaces). Attributed by arm, not by argument: `GNDFB`,
           `FARVOID` and `FARCROSS` each take the census to 0 while `GNDTX` and `CGW` leave it at 477, and
           `castGround` alone on a cleared buffer produces the band while `castWalls` alone produces none.
           Restoring the assignment costs no test and no constant: the arm is already gated, `gMVoid` and the
           fog colour are already in scope, and inside FARB*1.6 the share `fg` there is multiplied by is
           already what the row copy pays - so the pixels that move are the ones that were answering nothing. */
        gMXF0 = gMVoid * fcR; gMXF1 = gMVoid * fcG; gMXF2 = gMVoid * fcB;
        /* #616, SECOND COPY of the distance term: the mean keeps the fog weight, the deviation takes the
           distance share (AGENTS.md: change one copy, change the other). xPr * alF cancels, so the mean is
           a run constant. */
        gMXM0 = gMVoid * xb * (1 - ve) * mm.meanNE[0]; gMXM1 = gMVoid * xb * (1 - ve) * mm.meanNE[1]; gMXM2 = gMVoid * xb * (1 - ve) * mm.meanNE[2];
        gMXL0 = alF[0]; gMXL1 = alF[1]; gMXL2 = alF[2];
      }
    }
  } else { gMFar = 0; gMVoid = 0; gMTx = 0; gMXx = 0; }
}

/* Where a DESCENDING ray goes under a slab, as the crossing's own distance along (dir + plane*cam) - or
   -1 when nothing closes over it. A FLOOR at or above the eye cannot be solved by a floor row (the engine's
   d = (eyeZ - plane) * BH / |p| is negative there), so the honest answer for a pixel whose ray walked into
   such a column is not a plane at all: it is the boundary the ray slipped under, which is also the distance
   the wall pass writes for that boundary's riser face (#192), so the two passes hold one depth. Marched
   rather than solved because a DESCENDING ray meets a slab SIDE before it meets any plane. One axis per
   crossing, for the reason planeAlong states: stepping both walks a diagonal the ray never travels. A
   column's side and the void are answered -1 - the wall pass paints a column either way, and the void is
   today's flat ground. Runs from groundPixel's floor half only, on the pixels whose cell floor is at or
   above the eye: the row loop must never call this (a march per cell crossing is the documented cliff). */
function slabT(rx, ry, absP) {
  const N = MAP.w, cellArr = MAP.cell, fzs = MAP.fz, rise = absP / BH;
  const ax = rx > 0 ? rx : -rx, ay = ry > 0 ? ry : -ry;
  const sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1;
  let cx = camX | 0, cy = camY | 0, g = 0;
  let tx = ax > 0 ? (rx > 0 ? cx + 1 - camX : camX - cx) / ax : 1e30;
  let ty = ay > 0 ? (ry > 0 ? cy + 1 - camY : camY - cy) / ay : 1e30;
  for (; g < 40; g++) {
    const tOut = tx < ty ? tx : ty;
    if (!(tOut < FARB * 4)) return -1;                        // nothing closes over it inside reach
    const stepX = tx < ty, nx = cx + (stepX ? sx : 0), ny = cy + (stepX ? 0 : sy);
    if (nx < 0 || ny < 0 || nx >= N || ny >= N) return -1;    // the void is not a slab
    const j = ny * N + nx;
    if (cellArr[j]) return -1;                                // a column: the wall pass owns this pixel
    if (fzs[j] * ZQ >= eyeZ) return tOut;                     // under that column's floor: its side stops us
    const i = cy * N + cx;                     // the floor of the cell being left stops the ray first, and
    if (cx >= 0 && cy >= 0 && cx < N && cy < N && !cellArr[i]) {  // then the crossing behind it is a solve,
      const fl = fzs[i] * ZQ;                                  // not a slab: the row's answer was honest
      if (fl < eyeZ && (eyeZ - fl) / rise <= tOut) return -1;
    }
    cx = nx; cy = ny;
    if (stepX) tx += 1 / ax; else ty += 1 / ay;
  }
  return -1;
}

/* The OFF arm of the #518 switch, kept verbatim as the A/B: the shipped fixed point. Solve the plane the
   pixel was queued with, look at the cell the solve lands in, take that cell's floor, repeat up to three
   times; agreement within one quantum is convergence. It has no notion of what is IN THE WAY, which is
   the defect #518 is about, and it is named here so `cull` can ask the same question both ways in one
   process. Also read by that row as the disagreement census. */
function floorFixedPoint(rx, ry, pl, absP, ax, ay) {
  const N = MAP.w, cellArr = MAP.cell, fzs = MAP.fz;
  let cur = pl, aq = ax, aqq = ay, settled = false;
  for (let g = 0; g < 3; g++) {
    const d0 = (eyeZ - cur) * BH / absP, dc = d0 > FARB * 4 ? FARB * 4 : d0;
    const qx = (camX + rx * dc) | 0, qy = (camY + ry * dc) | 0;
    const mx = (qx + aq) >> 1, my = (qy + aqq) >> 1;
    // a plane may only come from a column within two cells on BOTH axes with no solid column between
    let plN = cur;
    if (qx >= 0 && qy >= 0 && qx < N && qy < N && Math.abs(qx - aq) <= 2 && Math.abs(qy - aqq) <= 2 &&
      mx >= 0 && my >= 0 && mx < N && my < N && !cellArr[my * N + mx]) {
      const ii = qy * N + qx;
      if (!cellArr[ii]) { const t = fzs[ii] * ZQ; if (t < eyeZ) plN = t; }
    }
    aq = qx; aqq = qy;
    // planes are quantized to ZQ, so agreement within one quantum is convergence: a pixel on the
    // seam between two cells whose planes differ by a quantum has no fixed point and alternates
    // forever (measured: 33,656 of a frame's re-solves on eyeUp, all a 1 <-> 1.25 two-cycle)
    if (Math.abs(plN - cur) <= ZQ) { settled = true; break; }
    cur = plN;
  }
  // an exhausted loop used to leave dS from the PREVIOUS plane; the plane finally used places the
  // pixel, so it is counted here and solved like every other one
  if (!settled) reSolveBad++;
  return cur;
}

/* #515: does this RUN of this floor row owe a tread nosing, and how many lumas?

   Asked once per row (its seed cell) and once per cell crossing, never per pixel, and it returns a run
   constant because the band it tests is a row test: at a fixed row every pixel of the row sits at the same
   distance ALONG THE VIEW AXIS (`point . dir = dRow` for every column, which is exactly why the row is one
   row), so a tread face is crossed in DEPTH - from row to row - and not across the columns.

   Four tests, all cheap, all dead on a flat level (`stepDraw` is `MAP.steps`):
   1. the cell the pixels land in is AIR and its floor is HIGHER than the plane this row paints - i.e. the
      pixel being painted is inside that column's slab, which is the phantom the report describes;
   2. the neighbour BEHIND that cell along the view axis is lower, so crossing into it is a step UP (a pit's
      lip and a deck's drop keep the crease they already have, and no pixel gets two dark lines);
   3. the stored directed kind at that face is exactly EK_STEP, so a cliff, a drop, a wall, a ladder and a
      ramp cannot grow one, and a flight whose treads have been flattened has no EK_STEP face to key to;
   4. the pixel is just BEHIND that face: `dp`, the view-axis distance past it, is under `STEPROW * dRow /
      absP`, which is the world depth whose projected height is STEPROW rows at this row's own distance
      (rows and depth trade as `row - hz = (eyeZ - plane) * BH / depth`). That is what makes the band a
      constant SCREEN thickness instead of a constant world width, which would be ~2 rows at 2 m and a third
      of a row at 9.5 m - the read would exist only at arm's length.

   The face's own view-axis position is projected from the crossing point's lateral coordinate, so on a view
   exactly along a grid axis it is exact and on a diagonal one it is out by at most (1-|dir|), under a row
   of the band. */
/* #518 THE DOWN SIDE: the mark on a deck's own last rows before it ends.

   The UP side above marks the tread you have just climbed. Its mirror is the edge you are standing at:
   on a step DOWN seen from above, every row under the lip belongs to the deck the eye is on (#517), the
   slab's own side is sub-pixel, and before this the only pixel of the drop the frame ever carried was the
   one straddle row the wall pass borrowed (#518). That row is a surface no ray reaches - honest to walk
   the ray and it is not there - so it is yielded below and the edge is drawn where the deck's own solve
   ends, by this pass, on the rows the player is standing on.

   It is the same mechanism as the up side and the same cost: ONE test per cell crossing, keyed on the
   stored directed kind, never a re-derived height test and never a march. Three tests: the cell the run
   lands in is AIR and the row's plane REACHES it (this is deck, not somebody's slab); the neighbour AHEAD
   along the view axis is AIR and LOWER, at a crossing the level authored as a face you can fall off -
   EK_STEP for a one-quantum tread, which js/20_level.js authors at BOTH ends, or EK_DROP for a taller
   drop; and the run's depth is within `STEPROW` rows of that face, the same constant-screen band, read on
   the NEAR side of the boundary instead of the far one. A flat level runs none of it (`stepDraw` is 0),
   and a wall, a cliff, a ramp and a ladder have no EK_STEP/EK_DROP down-crossing to key to. */
function stepEdgeDownLum(gx, gy, dRow, absP) {
  const N = MAP.w, cell = MAP.cell, fzs = MAP.fz, ek = MAP.ek;
  if (!ek || gx < 0 || gy < 0 || gx >= N || gy >= N) return 0;
  const i = gy * N + gx;
  if (cell[i]) return 0;
  const axX = Math.abs(dirX) >= Math.abs(dirY);
  const dv = axX ? dirX : dirY;
  if (Math.abs(dv) < 1e-6) return 0;
  const s = dv > 0 ? 1 : -1;
  const nx = axX ? gx + s : gx, ny = axX ? gy : gy + s;    // the neighbour AHEAD along the view axis
  if (nx < 0 || ny < 0 || nx >= N || ny >= N) return 0;
  const j = ny * N + nx;
  if (cell[j] || fzs[j] >= fzs[i]) return 0;               // not a step DOWN
  const kind = ek[(i << 2) + (axX ? (s > 0 ? 0 : 2) : (s > 0 ? 1 : 3))];
  /* #421: EK_RAIL belongs in this list with EK_STEP and EK_DROP, and it is a MEMBERSHIP test, not a
     height test - so leaving a guard kind out would silently switch off the deck's own nosing on every
     edge that just became a guard (41 / 45 / 63 / 16 edges on the four dealt sectors at this head). The
     lip the player stands at is the same lip whether or not something stops them crossing it; what the
     guard changes is the feet, and the feet answer lives in canEnter, not in this mark. A wall, a cliff,
     a ramp and a ladder still have no EK_STEP/EK_DROP/EK_RAIL down-crossing to key to. */
  if (kind !== EK_STEP && kind !== EK_DROP && kind !== EK_RAIL) return 0;   // wall, cliff, ramp, ladder: no edge here
  const kx = axX ? (s > 0 ? gx + 1 : gx) : gx, ky = axX ? gy : (s > 0 ? gy + 1 : gy);
  const dp = ((kx - camX) * dirX + (ky - camY) * dirY) - dRow;
  if (dp < 0 || dp > STEPROW * dRow / absP) return 0;
  return STEPAMT;
}

function stepEdgeLum(gx, gy, wx, wy, dRow, absP, planeA) {
  const N = MAP.w, cell = MAP.cell, fzs = MAP.fz, ek = MAP.ek;
  if (!ek || gx < 0 || gy < 0 || gx >= N || gy >= N) return 0;
  const i = gy * N + gx;
  if (cell[i]) return 0;
  // #518: the row's plane REACHING this cell is not "no edge" - it is the deck the eye stands on, and a
  // deck's own last rows before it ends are the edge #517 says is missing. Both copies of the ground body
  // call through here, so the deferred pixel answers the same question as the row-painted one.
  if (fzs[i] * ZQ <= planeA + 1e-6) return stepEdgeDownLum(gx, gy, dRow, absP);
  const axX = Math.abs(dirX) >= Math.abs(dirY);
  const dv = axX ? dirX : dirY;
  if (Math.abs(dv) < 1e-6) return 0;
  const s = dv > 0 ? 1 : -1;
  const nx = axX ? gx - s : gx, ny = axX ? gy : gy - s;
  if (nx < 0 || ny < 0 || nx >= N || ny >= N) return 0;
  const j = ny * N + nx;
  if (cell[j] || fzs[j] >= fzs[i]) return 0;                // a step DOWN, or no step at all
  if (ek[(j << 2) + (axX ? (s > 0 ? 0 : 2) : (s > 0 ? 1 : 3))] !== EK_STEP) return 0;
  const kx = axX ? (s > 0 ? gx : gx + 1) : gx, ky = axX ? gy : (s > 0 ? gy : gy + 1);
  const dp = dRow - ((kx - camX) * dirX + (ky - camY) * dirY);
  if (dp < 0 || dp > STEPROW * dRow / absP) return 0;
  return STEPAMT;
}

function groundPixel(x0, x1, pl, row, isF, absP, tex, sc, fcR, fcG, fcB, fl, amb, dP, plA, edgeL) {
  const N = MAP.w, cellArr = MAP.cell, lm = MAP.light, fzs = MAP.fz, stepBase = 2 / BW;
  const accG = DECKACC ? MAP.accent || null : null, vbs = MAP.vb;   // #669 take two, second copy
  const csk = !isF && SLABUND ? MAP.ceilSlab : null;   // #421, second copy: same byte, same rule
  const shm = SHADOW ? SH_HEAD : null;                      // #178, second copy of the ground pixel body
  const lgc = LGCAP, cnt = LGCNT;                     // #21, second copy of the light ceiling too
  /* RUN LOOP (#prototype): one call per run of columns that share (row, plane); x1 is exclusive. */
  // #518: which solver places a deferred FLOOR pixel. See the floor half below for what the two arms
  // answer and why ON is the shipped one; `cull`'s WALK row A/Bs them in one process.
  for (let x = x0; x < x1; x++) {
  const cam = x * stepBase - 1, rx = dirX + planeX * cam, ry = dirY + planeY * cam;
  // the cell this pixel's ray reaches at the ROW's distance: the shipped out-of-map fallback cell and
  // the anchor the floor half's settle test measures its two-cell proximity against
  const ax = (camX + rx * dP) | 0, ay = (camY + ry * dP) | 0;
  let dOv = -1;                                    // >= 0 when a crossing, not a plane, places the pixel
  if (isF) {
    /* WHICH PLANE PLACES A DEFERRED FLOOR PIXEL (#518). There are two answers to "what floor is this
       pixel's ray looking at" and they are not the same question.
       The SHIPPED one was a fixed point: solve the queued plane, look at the cell the solve lands in,
       take that cell's floor, repeat. It converges on flat ground and it converges to the same number
       the row would give, but a fixed point has no idea which surface is IN THE WAY: the test that
       admits a candidate is "that cell's floor is below the eye", not "my ray arrives at it", so a
       LOWER plane further along the ray is adopted and painted here. Down a staircase that paints the
       bottom floor's plane at the distance of a solve past the stairs where the first tread's own plane
       already answered the same ray much nearer - the phantom #515/#516/#517 all three point at, and
       the reason the `bands` step-down lip contrast was measuring a borrowed surface.
       The honest one is the march the CEILING half has used since #170: `planeAlong` walks the ray cell
       by cell and takes the first surface that is genuinely in the way - a floor whose own cell reaches
       the arrival point, or the boundary floor a descending ray slips under. It answers STRICTLY
       nearer than the caller's solve or it hands the caller's plane back, so it can remove a phantom
       and cannot invent one, and `buildPlaneInv`'s skip returns it without walking at all wherever the
       level holds no altitude that could answer this ray (bit for bit the shipped answer on a flat
       level, which is why `flatparity`'s four frames do not move).
       `floorWalkEnabled` is `marchSkipEnabled`'s idiom (#170): a name a probe can reassign from
       outside, so ONE process can time and diff both arms on one layout. OFF is the fixed point above,
       kept verbatim as the A/B arm; ON is the shipped path. The cost is one march per deferred floor
       pixel, which is the documented one-indirection cliff, so it is measured and printed by `cull`
       rather than assumed - and the ceiling half still does NOT march per pixel here, because the row
       marched its cell once at the crossing (#15's per-cell decision) and a deferred ceiling pixel
       inherits that answer. */
    let cur = pl, wT = -1;
    if (floorWalkEnabled) {
      cur = planeAlong(rx, ry, pl, true, absP, 1);
      wT = gWalkT;                                  // #518: a riser answer is a CROSSING, not a solve
      gndFloorWalk++;
    } else cur = floorFixedPoint(rx, ry, pl, absP, ax, ay);
    pl = cur;
    /* #518: when the march stopped the ray at a slab SIDE the plane it named cannot place the pixel - its
       own solve sits behind the crossing, in open air - so the pixel is built from the crossing distance,
       exactly the way the #192 case below already builds a pixel from `slabT`. The texture and the light
       still come from the plane the march named, which is the surface the face belongs to. */
    if (wT >= 0) dOv = wT > FARB * 4 ? FARB * 4 : wT;
    /* #192, the deck faces: `t < eyeZ` above refuses a floor that is at or above the eye, so a pixel
       queued from under a deck leaves this loop with the deck's own plane in `pl` and no solve for it.
       What stops a descending ray there is the slab's SIDE at the boundary it slipped under, so ask the
       march for that crossing and build the pixel from its distance. When the march says nothing closes
       over the ray - the pixel's cell was only the row's WALK and a floor in front stopped the ray first -
       the honest answer is the band the eye is in, so the pixel falls back to the predictor rather than to
       a plane it cannot solve. Costs one march per queued pixel of this one case and nothing anywhere
       else: a flat level never queues a pixel, and a below-the-eye pixel never reaches this line. */
    if (pl >= eyeZ) {
      const st = slabT(rx, ry, absP);
      if (st >= 0) { dOv = st; }
      else { pl = plA; dOv = -1; }
    } else if (floorWalkEnabled && !gWalkHit && wT < 0) {
      /* #518 THE BAND DATUM FOR A RAY THAT REACHED NOTHING. The march named no surface on this pixel's
         own ray - it ended at the void, at a solid the wall pass owns, or at its own reach - so there is
         no plane here to solve, and solving the one the row's WALK happened to stand in is exactly the
         phantom #516 and #517 report: from the upper band that plane is the deck's altitude extended to
         the horizon, painted at the deck's distance under the deck cell's light (measured this cycle at
         pose C: 63.38 m stored where the ray's own datum answers at 21.13 m). The honest answer is the
         far band, whose datum is the band the EYE is standing in, solved at this pixel's own row - the
         same fallback the row's far fill and the ceiling half already ship (js/40_render.js:1486, and
         the `slabT`-says-nothing clause just above). The march may only pull that datum NEARER; a plane
         solve farther than it is not an answer, it is an arithmetic about nothing. On a flat level
         `pl === plA` at every pixel of every row, the two solves are the same number, and this clause
         moves no byte - and a flat level queues no deferred pixel at all. */
      pl = plA; dOv = -1;
    }
  } else if (pl === plA && MAP.tallStep) {
    /* The CEILING half needs no march here: the ROW marched this pixel's cell once, at the column that
       crossed into it, and queued the plane that answer produced (#15's per-cell decision). Keeping a
       march in this copy is what made the deferred path cost one 40-step DDA per pixel of a run - the
       same cliff the row loop's own comment refuses. The FLOOR half keeps its fixed point and its
       under-a-slab march per pixel: those are a different question (which plane places this pixel), and
       walking the floor half is a look change the bands gate has not been re-based for.
       EXCEPT, precisely, when the queued plane IS the row's predictor: then no march produced it, this
       copy inherited the row's guess, and the row's guess is what #170 measured wrong (its own occluder
       block answers that question for the pixels the row paints; it cannot reach the ones queued here).
       It reads MAP.tallStep, the SAME census as the row's `gndSteps` (#517): the rule has to live in both
       copies of this body, and a one-quantum tread entitles neither copy to write a distance it did not
       solve - the slab's underside there is the plane the row already answers.
       The queue condition is `planeC !== planeA`, so no shipped frame ever arrives in this branch - one
       compare per deferred pixel, no march, no picture - and `cull`'s deferred-copy control, which forces
       every re-solvable column through here, is what makes the agreement between the two copies of this
       body a row rather than a claim. A future split that queues what the row used to paint therefore
       still hides the prop, because the rule lives in both copies and not in which path ran. */
    const plO = planeAlong(rx, ry, plA, false, absP, 1);
    const dzO = plO - eyeZ;
    if (plO !== plA && dzO > 1e-9) {
      const dO = dzO * BH / absP;
      if (dO < (pl - eyeZ) * BH / absP) dOv = dO;   // the slab's solve places this pixel, not the row's plane
    }
  }
  if (gMRow !== row || gMPl !== pl || gMDist !== dOv || gMSer !== gSer)
    gndBuild(row, isF, absP, pl, tex, sc, fcR, fcG, fcB, fl, amb, dOv);
  const dS = gMDS;
  /* This pixel's cell is NOT on the row's plane, so the row's depth is wrong for it: at the lip of a
     step the row says the distance to the plane the eye is in, while the colour painted here came from
     a plane one quantum (or two units) away - the distance this pixel's plane solves to. */
  zbuf[row + x] = dS;
  const cx = gMCx0 + x * gMCxs, cy = gMCy0 + x * gMCys;
  let sx = cx | 0, sy = cy | 0;
  /* a re-solved pixel that leaves the map falls back to the predictor's cell - the cell the row's own
     walk would have reached - so it shades like a flat pixel at that distance instead of wrapping to a
     cell on the far side of the level. `own` records that the fallback FIRED, which the ramp below
     needs: (cx - sx) stops being a fraction the moment sx is somebody else's cell.
     #19: this is where the far field's fan lived. Measured at the level-0 cam1 seat on THIS tree, with
     the per-pixel light on: 18,704 deferred pixels in one frame, EVERY one of them with |fx| > 1 and the
     worst at 68.37 - a pixel whose ray landed at world (62.2, 44.2) of a 26x26 map fell back to the camera's
     own cell (22, 15) and then interpolated that cell's slopes 40 cells in x and 29 in y. The delivered
     light multiplier reached 136 (11,117 of those pixels sat outside [0.2, 1.5]), so the ceiling
     past the map edge is not shaded, it is multiplied into clipping, and its level sets are straight
     world-aligned lines - which in perspective is a fan of spokes meeting at the vanishing point, brightest
     exactly where the lamp pool is brightest. `main` cannot show this term because its deferred copy has
     no ramp at all (`lr = gMBase + gML0`), so the runaway is take two's regression, not the shipped look.
     The rule the row copy already obeys is restated here: the ramp is an interpolation INSIDE the cell whose
     light it reads, so when the pixel has no cell of its own its fraction is 0 and it takes that cell's
     value whole - which is bit for bit what `main` delivers at the same pixel. GNDRO 0 puts the
     extrapolation back, so the A/B is one DEV.set call and the blown wedge comes back visibly. */
  const own = sx >= 0 && sy >= 0 && sx < N && sy < N;
  if (!own) { gndOffMap++; sx = ax; sy = ay; }
  const inMap = sx >= 0 && sy >= 0 && sx < N && sy < N, cIdx = sy * N + sx;
  let lr, lg, lb, mir;
  /* Light and jitter are functions of the CELL, not of the pixel: the row loop recomputes them at a
     crossing for exactly that reason, and here they are the same three loads plus one hash pair per cell
     change instead of per pixel. Keyed by the frame serial too, because the lightmap fades between
     frames. #19: BOTH were cell-CONSTANT here - one light value and one mirror flip per cell - and that
     is what drew the fan of spokes; see the same two terms in castGround's row. The six ramp SLOPES are
     memoised as scalars rather than read out of GLC per pixel: this copy already costs a march, and nine
     random reads into a 100 KB array per deferred pixel is not the way to spend them. */
  if (gLSer !== gSer || sx !== gLSX || sy !== gLSY) {
    gLSer = gSer; gLSX = sx; gLSY = sy;
    gML0 = gML1 = gML2 = 0; gMA0 = gMA1 = gMA2 = gMB0 = gMB1 = gMB2 = gMD0 = gMD1 = gMD2 = 0; gMMir = 0;
    const lta = MAP.lt, kk = cIdx * 3;
    if (inMap && lta && cIdx >= 0 && kk + 2 < lta.length) {
      /* #21: this is the SECOND copy of the ground pixel body, so it carries the same `li > LGCAP`
         ceiling the row loop's crossing carries. Without it light is a property of WHICH PATH painted
         the pixel, and `heights` is the probe that paints pixels through both. buildLightRamp applies
         the same ceiling per cell, so the ramp this site adds is smooth across a clamped lamp too. */
      let li = lm ? lm[cIdx] : 0.4;
      if (cnt) { cnt[LG_DEF]++; if (li > LG_CEIL) cnt[LG_DEF + LG_N]++; }   // site run / lookup above 1.0
      if (li > lgc) li = lgc;
      if (cnt && li > LG_CEIL) cnt[LG_DEF + 2 * LG_N]++;              // delivered above 1.0 = the defect
      gML0 = li * lta[kk] / 128; gML1 = li * lta[kk + 1] / 128; gML2 = li * lta[kk + 2] / 128;
      if (GLRP) {                                // GLC is null until a frame has run with GLRP on
        const k12 = cIdx * 12;                   // it covers every in-map cell: built from MAP.w
        gMA0 = GLC[k12 + 3]; gMA1 = GLC[k12 + 4]; gMA2 = GLC[k12 + 5];
        gMB0 = GLC[k12 + 6]; gMB1 = GLC[k12 + 7]; gMB2 = GLC[k12 + 8];
        gMD0 = GLC[k12 + 9]; gMD1 = GLC[k12 + 10]; gMD2 = GLC[k12 + 11];
      }
      if (gMMirOn) gMMir = (hash2(sx, sy) * 4) | 0;        // the same gate as the row loop's mirOn
    }
  }
  /* The same patch the row loop walks, and the same floor on it: the four weights sum to 1 and every
     tap is >= 0, so the only way below the ambient base is a NEGATIVE fx or fy - cx can sit in (-1,0)
     and still index cell 0, which is in-map, and the patch then extrapolates off the map's own edge.
     `own` closes the OTHER way out of the patch, the one that reaches 136 rather than below zero: a
     pixel that fell back to the predictor has an (cx - sx) of whole cells, not a fraction (#19). */
  const fx = (own || !GNDRO) ? (cx - sx) * GLRP : 0, fy = (own || !GNDRO) ? (cy - sy) * GLRP : 0;   // GNDRO 0 reproduces the extrapolation for the A/B
  const vr = gMBase + gML0 + (gMA0 + gMD0 * fy) * fx + gMB0 * fy,
    vg = gMBase + gML1 + (gMA1 + gMD1 * fy) * fx + gMB1 * fy,
    vb = gMBase + gML2 + (gMA2 + gMD2 * fy) * fx + gMB2 * fy;
  lr = vr < gMBase ? gMBase : vr; lg = vg < gMBase ? gMBase : vg; lb = vb < gMBase ? gMBase : vb;
  mir = gMMir;
  /* #375: A PIXEL WITH NO CELL STILL HAS A PLACE, and light belongs to the place, not to whichever cell
     the row happened to walk last. `!own` means the ray left the level and met the plane in empty space.
     What it took there was the light of the ANCHOR cell - the cell the row's walk reached at the row's own
     distance - at full strength, with no ramp and no falloff: one lamp then lights the entire off-map half
     of the ceiling plane, and the set of rays that land off-map is bounded by the map's own side edges,
     which along an axis are straight lines through the vanishing point. So the level's footprint is drawn
     on the ceiling as a bright trapezoid with a one-pixel straight edge at any distance - measured at the
     level-0 cam1 seat as the brightest large region of the frame (both arms in one process: frame mean
     52.7 with GNDOF off, 50.6 with it on, 18,035 px differing and every one of them in buffer rows
     109..161; the issue's own control, zeroing this copy's light, removes the outline the same way).
     The fix is not a new rule: it is the SAME field the row loop walks. buildLightRamp's patch is a
     bilinear whose taps are cell light vectors and read 0 off the map, so the field is already 0 by the
     time a ray crosses the boundary lattice line, and the last in-map column already ramps down to it.
     The deferred copy only has to EVALUATE that field at the point it landed on instead of borrowing a
     cell it never reached: the four lattice taps around (cx, cy), out-of-map taps 0, weights a convex
     combination - which is also why this cannot exceed the LGCAP ceiling #21 counts above, since it is a
     weighted mean of taps that are each already clamped. Math.floor, not |0: a lattice point at -1 is
     OFF the map and truncation toward zero would call it cell 0 and extrapolate away from it (#19).
     GNDOF 0 = the anchor's light as this shipped, so the wedge comes back for the A/B with one DEV.set.
     BOTH HALVES (#385). This was the ceiling half only for one increment: applied to the FLOOR half the
     same rule dims the far floor on the authored level - the L3 step-lip pair in `bands` falls from mean
     |dL| 63.4 to 25.2 and the far floor it measures against from 57 to 38 in frame luminance - and that
     step is #203's depth cue, so the halves were left different while the value question was open. It is
     answered: past a level's own footprint there is no floor to walk on, so that pixel belongs to the
     depth cue and not to the room, and a lamp 40 m back has no business lighting it. The step-lip contrast
     is re-baselined from this build rather than held up by the artefact (`bands`' L3 lip rows and the
     CHANGELOG carry the moved numbers). Do not re-light the far floor to recover a contrast figure. */
  if (!own && GNDOF) {
    const lta = MAP.lt;
    /* #375's SECOND charge, found after #392 shipped and the wedge stayed. gMLift is the tall-ceiling
       bounce term (CEILG above CEILHI); it is a property of a PLANE, so a pixel whose ray left the level
       paid it at full strength for a ceiling it never reached, at any distance. Measured at the level-0
       cam1 seat on main 91e07d4 (instrumented JSDIR variant, one frame): 13,444 off-map deferred ceiling
       pixels, mean base 0.866 at a mean plane of 3.97 and a mean distance of 38.5 m, against 0.190 for
       the row copy's own far fill - a flat, textureless trapezoid at 57.0 mean luminance where the
       ceiling overhead reads 40.5 - and DELIVERED LIGHT EQUALS BASE there to the last bit, which is why
       #392's fix could not reach it and why its census still prints 0.0000: the lamp taps are zero, the
       LIFT is not. A ceiling that is not there cannot bounce light at you, for the same reason a lamp
       that is not there cannot light you, so this term now rides the same tap coverage the lamp taps
       already ride: whole on the boundary lattice line, where it is continuous with the in-map side -
       which is what removes the STEP, and never a hole: the term it pays instead is the row's own.
       Both lift terms are ZERO for a FLOOR pixel - `gMLift` is built `!isF && …` (js/40_render.js:1318)
       and `liftRow` needs `plA - eyeZ > CEILHI`, which a floor plane below the eye cannot satisfy - so
       the clause widening this to the floor half (#385) does not change what the floor half pays here:
       it is still exactly `gMBase`, which is what `heights`' offmap row gates at 0.0000.
       GNDOF 0 puts the whole charge back, wedge included, for the A/B. The ROW copy needs no clause: its
       lift is computed from dzA, a per-ROW constant, so it is the same value on both sides of the level's
       edge and cannot draw the footprint's outline - the 0.866/0.190 above is the whole difference. */
    /* WHICH lift an off-map pixel may claim: the one the ROW's own plane carries, which is exactly what
       the row copy pays these same rays (dzA, a per-ROW constant). Zero here would be a hole - measured:
       base 0.130 against the row copy's 0.190 and a frame that reads a dark trapezoid instead of a bright
       one, an edge in the other direction rather than no edge. The plane this pixel's ray never reached
       pays nothing; the space the camera is standing in pays its own, at any distance, which is also what
       makes the two copies agree on the same pixel. */
    const liftRow = plA > eyeZ ? Math.min(CEILLD, CEILFL + CEILG * Math.max(0, plA - eyeZ - CEILHI)) : 0;
    lr = lg = lb = gMBase - gMLift + liftRow;
    let cwTap = 0;
    if (lta) {
      const gx = Math.floor(cx), gy = Math.floor(cy), ux = cx - gx, uy = cy - gy;
      for (let q = 0; q < 4; q++) {
        const ix = gx + (q & 1), iy = gy + (q >> 1);
        if (ix < 0 || iy < 0 || ix >= N || iy >= N) continue;      // a tap off the map reads 0
        const w = (q & 1 ? ux : 1 - ux) * (q >> 1 ? uy : 1 - uy);
        if (w <= 0) continue;
        const j = iy * N + ix, j3 = j * 3;
        if (j3 + 2 >= lta.length) continue;
        let li = lm ? lm[j] : 0.4;
        if (li > lgc) li = lgc;
        lr += w * li * lta[j3] / 128; lg += w * li * lta[j3 + 1] / 128; lb += w * li * lta[j3 + 2] / 128;
        if (cnt && li > cwTap) cwTap = li;
      }
    }
    /* #375 THE COLLAR, deferred copy: off the grid but one tap still on it. Read inside the gate on
       purpose - this is the copy that HAS the rule, so what it delivers at the collar is the reference the
       row copy's own collar maximum gets compared against; an off-map pixel further out contributes to
       neither, and LG_OFFMAX/LG_OFFCEIL keep it at ambient. */
    if (cnt && !offMapClear(cx, cy, N)) {
      cnt[LG_DEFCWN]++;
      const ci3 = (cwTap * 1000 + 0.5) | 0;
      if (ci3 > cnt[LG_DEFCW]) cnt[LG_DEFCW] = ci3;
    }
  }
  /* #375 census, DEFERRED COPY - deliberately OUTSIDE the GNDOF gate above, so the A/B that puts the
     wedge back makes this row go RED instead of measuring the fixed arithmetic either way. Both halves
     are counted and maxed SEPARATELY (#385): the fix is one term for both, but the two halves land on
     different geometry and only this split shows a build that fixes one and not the other.
     No LIFT sub-figure lives here. One did, and it was VACUOUS: measured on the arm with the light
     charge restored it printed 0.0000 on all four levels while that same arm moves cull's L0 lane and
     flatparity's L3 dealt frame to the byte - at these cameras `pl` and `plA` carry the same lift, so
     the difference it counted is 0 by geometry whether or not the term is fixed. Whatever counts this
     term must run where the two lifts differ, which is cull's poked ceiling-step camera or flatparity's
     L3 dealt seat - i.e. the two LOCK rows above are the falsifiable half, and a green census here
     proves nothing about it. What this census DOES count - the lamp field, both halves - is falsifiable
     here, and the same `GNDOF = 0` arm prints FAIL OFFMAP-LIGHT-FLOOR on all four levels. */
  if (cnt && !own && offMapClear(cx, cy, N)) {
    cnt[isF ? LG_OFFMAP : LG_OFFCEIL]++;
    const om = Math.max(lr, lg, lb) - gMBase;
    const oi = om > 0 ? (om * 1000 + 0.5) | 0 : 0;
    const sl = isF ? LG_OFFMAX : LG_OFFCMAX;
    if (oi > cnt[sl]) cnt[sl] = oi;
  }
  /* #19 take five: past FARB this pixel's own solve puts it in the band the ROW loop fills with the
     material's mean, so it is filled the same way here - see the gate in gndBuild. Everything below
     this line is the FETCH, and a far pixel runs none of it: no mip select, no mirror hash, no texel
     load, no decal, no contact shadow (a row-wide fill carries none of those either). The colour is
     that pixel's own light times the mean, plus the wash's emissive share, which takes no light and
     keeps only the fog term, exactly as an emissive texel does one screen nearer in either copy. */
  if (gMFar) {
    /* #616 - the DEFERRED copy of the far surface. Same one lookup, same ratio, THIS pixel's own mip and
       its own landing point; the void arm below is untouched because a pixel with no material has no
       surface to wear (AGENTS.md counts the duplication: change one copy and you have changed the other). */
    if (gMTx && own) {
      const ux = cx * gMTxS, uy = cy * gMTxS;
      let tx = ux | 0, ty = uy | 0;
      if (ux < 0) tx--;                              // floor, not truncate - the guard both copies use
      if (uy < 0) ty--;
      const cF = gMTxD[(ty & (gMTxH - 1)) * gMTxW + (tx & (gMTxW - 1))];
      px[row + x] = 0xFF000000 | clampi((gMTxC + gMTxD2 * (cF >> 16 & 255)) * lb + gMWEm + gMFB) << 16 |
        clampi((gMTxB + gMTxD1 * (cF >> 8 & 255)) * lg + gMWEg + gMFG) << 8 |
        clampi((gMTxA + gMTxD0 * (cF & 255)) * lr + gMWErr + gMFR);
      continue;
    }
    /* #19 take seventeen, the SECOND copy (AGENTS.md counts the duplication as the price of the row
       loop's registers): a far pixel whose ray left the level pays the air colour, the same answer the
       row loop's fan gives its off-map samples and the same colour the `p === 0` horizon row fills. It
       is the identical test the #375 block above already makes - `own`, the landing cell guarded on BOTH
       axes because a cell index is one number - so the two copies cannot disagree about which pixels are
       void, and `cull`'s deferred-copy control stays the row that proves it. FARVOID 0 puts the material
       mean back for both copies with one DEV.set. */
    const vV = gMVoid;
    if (FARVOID && vV > 0 && !own) {
      const iv = 1 - vV;
      /* #199, the SECOND COPY of the air's own light (AGENTS.md: change one copy and you have changed the
         other). The row copy weights the haze by coverage x VOIDK; here coverage is this pixel's own - it is
         off the map or it is not - so the share is vV alone, which is the same ramp the air colour rides on
         the line below. Same FARLIT, same HAZE_L, same material mean. */
      const hv = FARLIT && HAZE_L > 0 ? FARLIT * HAZE_L * vV : 0;
      /* #616 - the SECOND COPY of the void's surface (AGENTS.md: change one copy, change the other). Same
         one texel AT THE CROSSING POINT, same ratio over the mip's own mean, same base + air light with
         NO lightmap read, the fog of the crossing distance, arriving on this pixel's own void share - so
         the air answer keeps the share the crossing cannot prove and no boundary moves at the radius.
         `gMXx` is 0 unless this run armed the fetch, and the arm reads the same per-column cache the row
         copy fills, indexed by the SAME screen column. */
      let vR = (gMWnR * lr + gMWErr) * iv + gMFR + vV * (fcR + gMWnR * hv);
      let vG = (gMWnG * lg + gMWEg) * iv + gMFG + vV * (fcG + gMWnG * hv);
      let vB = (gMWnB * lb + gMWEm) * iv + gMFB + vV * (fcB + gMWnB * hv);
      if (gMXx) {
        const fg = xCFog[x], ivf = 1 - fg;
        /* #941, SECOND COPY (AGENTS.md: the ground pixel body exists twice). The same floor as the row
           copy takes on `xFr/xFg/xFb`: the void answer this run had solved BEFORE the crossing arm is the
           worst this arm may answer. `vR/vG/vB` below are multiplied by `iv` and repaid as material lit by
           `base + haze` with no lightmap, and past the radius `iv` and `ivf` are both ~0.01, so the
           repayment was smaller than what it removed - a step per cell along a storey's far edge. */
        const fR0 = vR, fG0 = vG, fB0 = vB;
        const ux = xCX[x] * gMXS, uy = xCY[x] * gMXS;
        let tx = ux | 0, ty = uy | 0;
        if (ux < 0) tx--;                              // floor, not truncate - the guard both copies use
        if (uy < 0) ty--;
        const cX = gMXD[(ty & (gMXH - 1)) * gMXW + (tx & (gMXW - 1))];
        if (FARDST) {
          /* #616, SECOND COPY: the fetched crossing keeps its shipped AVERAGE - the mean rides `ivf`, the
             fog of the crossing distance, exactly as it did - and its DEVIATION from the mip's own mean
             rides `dk`, the share of a surface a ray that flew xCDst[x] metres still shows. Fog has
             saturated out here, so `ivf` alone answers a 25 m crossing and a 90 m crossing the same pixel;
             `dk` = FARB/(FARB+d) has not, so the band stops being one value and says how far it looked.
             Zero-mean, same mip, same one texel, no lightmap read, `FARB`/`FARLIT`/`HAZE_L`/`VOIDK` and
             the shipped share all untouched. `DEV.set('fardist', 0)` is the A/B in both copies. */
          const dk = FARB / (FARB + xCDst[x]);
          vR = vR * iv + ivf * (gMXA * (cX & 255) + gMXE0) + fg * gMXF0 + dk * gMXA * ((cX & 255) - gMXL0);
          vG = vG * iv + ivf * (gMXB * (cX >> 8 & 255) + gMXE1) + fg * gMXF1 + dk * gMXB * ((cX >> 8 & 255) - gMXL1);
          vB = vB * iv + ivf * (gMXC * (cX >> 16 & 255) + gMXE2) + fg * gMXF2 + dk * gMXC * ((cX >> 16 & 255) - gMXL2);
        } else {
          vR = vR * iv + ivf * (gMXA * (cX & 255) + gMXE0) + fg * gMXF0;
          vG = vG * iv + ivf * (gMXB * (cX >> 8 & 255) + gMXE1) + fg * gMXF1;
          vB = vB * iv + ivf * (gMXC * (cX >> 16 & 255) + gMXE2) + fg * gMXF2;
        }
        if (vR < fR0) vR = fR0;
        if (vG < fG0) vG = fG0;
        if (vB < fB0) vB = fB0;
      }
      px[row + x] = 0xFF000000 | clampi(vB) << 16 | clampi(vG) << 8 | clampi(vR);
      if (cnt) cnt[LG_FARVOID]++;
    } else
      px[row + x] = 0xFF000000 | clampi(gMWnB * lb + gMWEm + gMFB) << 16 |
        clampi(gMWnG * lg + gMWEg + gMFG) << 8 | clampi(gMWnR * lr + gMWErr + gMFR);
    continue;
  }
  /* The mip SELECTION is here rather than with the other per-pixel setup because the band above must
     be able to skip it: it reads the pixel's own footprint and nothing else, so moving it costs the
     pixels it still answers exactly what it cost them before. */
  let k;
  if (gMAn) {
    const cfS = gMCf, qx = rx * cfS, qy = ry * cfS;
    const ay = Math.sqrt(qx * qx + qy * qy) * gMWs;
    const rho = gMAx >= ay ? gMAx : ay < gMAx * gMAr ? ay : gMAx * gMAr;
    k = rho >= 16 ? 4 : rho >= 8 ? 3 : rho >= 4 ? 2 : rho >= 2 ? 1 : 0;
    if (k >= gMN) k = gMN - 1;
  } else k = mipSel(planeX * stepBase * dS, planeY * stepBase * dS, rx * (dS / absP), ry * (dS / absP), sc, tex);
  const m = tex.mips[k];
  const mw = m.w, mh = m.h, ms = sc * m.w, td = m.data, mask = mw - 1, maskH = mh - 1;
  /* #421, DEFERRED COPY (AGENTS.md: change one copy and you have changed the other): the underside's sheet
     at the mip whose TEXEL GRID is this pixel's own, so the address the fetch below already computes reads
     it directly. `csk` is null on every floor row, so a floor pixel and a flat level run no line of it. */
  const sRow = csk !== null ? soffAt(mw) : null;
  const sTd = sRow ? sRow.data : null, sW = sRow ? sRow.w : 1, sWm = sW - 1, sMh = sRow ? sRow.h - 1 : 0;
  const sPh = sRow ? (sW / (2 * SOFFJOIST_CYC)) | 0 : 0;   // #421, second copy: half a joist period
  /* #19 take fifteen, the DEFERRED copy: this pixel's own mip, so its own F and its own walk. Same
     rule, same arithmetic, second copy - AGENTS.md counts the duplication as the price of the row loop's
     registers. Weights sum to 1: level k carries min(1,1/F), level k+j carries the strip its texel can
     cover, and the deepest level read takes the remainder the chain could not reach. */
  let gnw = 0, gW0 = 1, cgW = 0, cgR = 0, cgG = 0, cgB = 0, gMw = 0, gMr = 0, gMg = 0, gMb = 0;
  /* #19 take sixteen, the DEFERRED copy of the ceiling wash: this pixel's OWN mip and OWN footprint, same
     rule and the same convex form as the row copy (AGENTS.md counts the duplication as the price of the
     row loop's registers). Past FARB gMFar answered this pixel above, and it answered it with this same
     mean, so the two copies cannot disagree at the boundary. */
  if (CGW && !isF) {
    const colT2 = gMCf * ms * 0.5, colA2 = colT2 < 0 ? -colT2 : colT2;
    const rowT22 = (gMCxs * gMCxs + gMCys * gMCys) * ms * ms;
    const fC = colA2 * colA2 * 4 >= rowT22 ? colA2 * 2 : Math.sqrt(rowT22);
    if (fC > 1) {
      const mmC = tex.mips[gMN - 1];
      texAvg(mmC);
      gW0 = 1 / fC; cgW = 1 - gW0;
      cgR = mmC.meanNE[0]; cgG = mmC.meanNE[1]; cgB = mmC.meanNE[2];
    }
  } else if (GNDFA && k + 1 < gMN) {
    const colT = gMCf * ms * 0.5, colA = colT < 0 ? -colT : colT, rowT2 = (gMCxs * gMCxs + gMCys * gMCys) * ms * ms;
    const fLong = colA * colA * 4 >= rowT2 ? colA * 2 : Math.sqrt(rowT2);
    if (fLong > 1) {
      let c = 1 / fLong, j = 1, sum = 0;
      for (; j <= GWALK && k + j < gMN; j++) {
        const last = j === GWALK || k + j + 1 >= gMN;
        const cn = last || (1 << j) >= fLong ? 1 : (1 << j) / fLong;
        /* #952 take twenty-two, DEFERRED copy: this pixel's OWN F, OWN levels and OWN reach - the step past
           the pair's reach goes to the material's mean, same arithmetic as the row copy (AGENTS.md counts
           the duplication as the price of the row loop's registers). */
        const cr = GNDMM && (1 << j) < fLong ? (1 << j) / fLong : cn;
        const mu = tex.mips[k + j];
        gwd[j - 1] = mu.data; gwmw[j - 1] = mu.w; gwmk[(j - 1) * 2] = mu.w - 1; gwmk[(j - 1) * 2 + 1] = mu.h - 1;
        gws[j - 1] = sc * mu.w; gwox[j - 1] = j - 1; gww[j - 1] = GNDFA * (cr > c ? cr - c : 0);
        sum += gww[j - 1]; gMw += GNDFA * (cn > cr ? cn - cr : 0);      // the mean, second copy (AGENTS.md)
        c = cn; gnw = j;
        if (c >= 1) break;
      }
      gW0 = 1 - sum - gMw;
      /* #19 THE CROSSING BLEND, DEFERRED copy: same fade from THIS pixel's OWN F, second copy (AGENTS.md
         counts the duplication as the price of the row loop's registers). Same reason it composes here:
         it moves share between two levels already in the fetch, so the weights still sum to one and the
         shipped `GNDMM = 0` leaves this `gW0` equal to main's `1 - sum` to the bit. */
      if (GNDXB && fLong > XBH && gW0 > 0) {
        let s = (fLong - XBH) * XBS; if (s > 1) s = 1;
        const x = gW0 * s; gW0 -= x; gww[0] += x;
      }
      if (GNDMM && gMw > 0) {
        const mmW = tex.mips[gMN - 1];
        texAvg(mmW);
        gMr = mmW.meanALL[0] * gMw; gMg = mmW.meanALL[1] * gMw; gMb = mmW.meanALL[2] * gMw;
      }
    }
  }
  /* #19 take eighteen, the DEFERRED copy of the MAGNIFIED share - same rule, same grading, THIS pixel's own
     mip and OWN footprint, second copy (AGENTS.md counts the duplication as the price of the row loop's
     registers: change one copy and you have changed the other). It runs after that chain and its gate is
     DISJOINT from both arms, whose gates are `fLong > 1` on this same expression, so this is one share of
     one fetch and it costs no extra texel load. Past FARB `gMFar` answered this pixel above with this same
     mean, so the two copies cannot disagree at the boundary. */
  if (CGWN && !isF && !cgW && !gnw) {
    const colTn = gMCf * ms * 0.5, colAn = colTn < 0 ? -colTn : colTn;
    const rowT2n = (gMCxs * gMCxs + gMCys * gMCys) * ms * ms;
    const fCn = colAn * colAn * 4 >= rowT2n ? colAn * 2 : Math.sqrt(rowT2n);
    const mmN = tex.mips[gMN - 1];
    if (fCn < 1 && m !== mmN) {
      texAvg(mmN);
      gW0 = fCn; cgW = 1 - fCn;
      cgR = mmN.meanNE[0]; cgG = mmN.meanNE[1]; cgB = mmN.meanNE[2];
    }
  }
  /* The same two-sample fetch as the row loop, from this pixel's OWN footprint: its row delta is
     (gMCxs,gMCys) world units per column and its column delta is its own ray times gMCf, so the long
     axis in texels of THIS pixel's mip is whichever of the two is longer. No square root on the common
     path - which axis is longer is decided on squared lengths, and the row-long branch, the one the
     measurements never took, is where the root lives. One rule, two copies of the arithmetic, exactly
     like every other term in these two bodies (AGENTS.md). */
  let axOn = 0, ox = 0, oy = 0;
  if (GNDAX) {
    const colT = gMCf * ms * 0.5, colA = colT < 0 ? -colT : colT, rowT2 = (gMCxs * gMCxs + gMCys * gMCys) * ms * ms;
    if (colA * colA * 4 >= rowT2) { if (colA * 2 > AXMIN) { axOn = 1; ox = rx * colT; oy = ry * colT; } }
    else { const rowT = Math.sqrt(rowT2); if (rowT > AXMIN) { axOn = 1; ox = gMCxs * ms * 0.5; oy = gMCys * ms * 0.5; } }
    ox = (ox + 0.5) | 0; oy = (oy + 0.5) | 0;
  }
  const uxp = cx * ms, uyp = cy * ms;
  let tx = uxp | 0, ty = uyp | 0, ufx = uxp - tx, ufy = uyp - ty;
  if (ufx < 0) { tx--; ufx++; }                 // floor, not truncate - same guard as the row copy
  if (ufy < 0) { ty--; ufy++; }
  tx &= mask; ty &= maskH;
  if (mir & 1) { tx = (mask - tx - 1) & mask; ufx = 1 - ufx; }
  if (mir & 2) { ty = (maskH - ty - 1) & maskH; ufy = 1 - ufy; }
  const c = td[ty * mw + tx];
  const i = row + x;
  let cr = c & 255, cg = c >> 8 & 255, cb = c >> 16 & 255, em = c >>> 24;
  if (GNDFT) {                                 // the same lerp as the row copy, across THIS pixel's
    const c0 = Math.abs(gMCys) >= Math.abs(gMCxs) ? 1 : 0;    // short side, decided from its own footprint
    const c1 = c0 ? td[((ty + 1) & maskH) * mw + tx] : td[ty * mw + ((tx + 1) & mask)];
    const wf = c0 ? ufy : ufx;
    cr += ((c1 & 255) - cr) * wf;
    cg += ((c1 >> 8 & 255) - cg) * wf;
    cb += ((c1 >> 16 & 255) - cb) * wf;
    if ((c1 >>> 24) === 253) em = 253;         // the FLAG rule, same as the row copy
    /* The second axis again (#19 take nine), gated on THIS pixel's own footprint being magnified - the
       same rule as the row copy, second copy, as AGENTS.md charges. */
    if (GNDNB && GNDAX && !axOn) {
      const c2 = c0 ? td[ty * mw + ((tx + 1) & mask)] : td[((ty + 1) & maskH) * mw + tx];
      const c3 = td[((ty + 1) & maskH) * mw + ((tx + 1) & mask)];
      const wg = c0 ? ufx : ufy;
      cr += (((c2 & 255) - (c & 255)) + (((c3 & 255) - (c2 & 255)) - ((c1 & 255) - (c & 255))) * wf) * wg;
      cg += (((c2 >> 8 & 255) - (c >> 8 & 255)) + (((c3 >> 8 & 255) - (c2 >> 8 & 255)) - ((c1 >> 8 & 255) - (c >> 8 & 255))) * wf) * wg;
      cb += (((c2 >> 16 & 255) - (c >> 16 & 255)) + (((c3 >> 16 & 255) - (c2 >> 16 & 255)) - ((c1 >> 16 & 255) - (c >> 16 & 255))) * wf) * wg;
      if ((c2 >>> 24) === 253 || (c3 >>> 24) === 253) em = 253;
    }
  }
  if (axOn) {                                  // the same symmetric pair as the row copy, from this
    const c1 = td[((ty - oy) & maskH) * mw + ((tx - ox) & mask)];    // pixel's OWN footprint, which is
    const c2 = td[((ty + oy) & maskH) * mw + ((tx + ox) & mask)];    // what the march above just solved
    cr = cr * 0.5 + (c1 & 255) * 0.25 + (c2 & 255) * 0.25;
    cg = cg * 0.5 + (c1 >> 8 & 255) * 0.25 + (c2 >> 8 & 255) * 0.25;
    cb = cb * 0.5 + (c1 >> 16 & 255) * 0.25 + (c2 >> 16 & 255) * 0.25;
    if ((c1 >>> 24) === 253 || (c2 >>> 24) === 253) em = 253;    // the FLAG rule, same as the row copy
  }
  let gar = gMr, gag = gMg, gab = gMb;        // the mean's share first, then the taps (#19 take twenty)
  for (let q = 0; q < gnw; q++) {            // the same walk as the row copy, from THIS pixel's OWN mip
    const fd = gwd[q], fmx = gwmk[q * 2], fmy = gwmk[q * 2 + 1], fmw = gwmw[q];
    const vx = cx * gws[q], vy = cy * gws[q];         // and footprint, second copy (AGENTS.md)
    const sq = gww[q];
    if (sq <= 0) continue;
    let t2 = vx | 0, t3 = vy | 0;
    if (vx < 0) t2--;
    if (vy < 0) t3--;
    t2 &= fmx; t3 &= fmy;
    if (mir & 1) t2 = (fmx - t2 - 1) & fmx;
    if (mir & 2) t3 = (fmy - t3 - 1) & fmy;
    /* Second copy of the coarse pair, from THIS pixel's own rounded offset, shifted by the level's index
       so each level's pair spans the strip at the scale that level belongs to. Where axOn is off the
       offset is 0 and this degrades to the single coarse fetch it was, which is what `DEV.set('gndax',0)`
       still A/Bs. Colour only: a coarse texel's alpha describes an AREA, not this pixel's footprint. */
    const sh = gwox[q], fox = (ox < 0 ? 1 - ox : ox + 1) >> (sh + 1), foy = (oy < 0 ? 1 - oy : oy + 1) >> (sh + 1);
    if (GCBX) {                               // the arm, DEFERRED copy - second copy (AGENTS.md)
      let qfx = vx - Math.floor(vx), qfy = vy - Math.floor(vy);
      if (mir & 1) qfx = 1 - qfx;
      if (mir & 2) qfy = 1 - qfy;
      const qwx = 1 - qfx, qwy = 1 - qfy;
      let bxr = 0, bxg = 0, bxb = 0;
      for (let qs = -1; qs <= 1; qs += 2) {
        const ix = (t2 + qs * fox) & fmx, iy = (t3 + qs * foy) & fmy;
        const p0 = fd[iy * fmw + ix], p1 = fd[iy * fmw + ((ix + 1) & fmx)],
              p2 = fd[((iy + 1) & fmy) * fmw + ix], p3 = fd[((iy + 1) & fmy) * fmw + ((ix + 1) & fmx)];
        bxr += (((p0 & 255) * qwx + (p1 & 255) * qfx) * qwy + ((p2 & 255) * qwx + (p3 & 255) * qfx) * qfy) * 0.5;
        bxg += ((((p0 >> 8 & 255) * qwx + (p1 >> 8 & 255) * qfx) * qwy + ((p2 >> 8 & 255) * qwx + (p3 >> 8 & 255) * qfx) * qfy)) * 0.5;
        bxb += ((((p0 >> 16 & 255) * qwx + (p1 >> 16 & 255) * qfx) * qwy + ((p2 >> 16 & 255) * qwx + (p3 >> 16 & 255) * qfx) * qfy)) * 0.5;
      }
      gar += bxr * sq; gag += bxg * sq; gab += bxb * sq;
      continue;                               // colour only, second copy
    }
    const cA = fd[((t3 - foy) & fmy) * fmw + ((t2 - fox) & fmx)];
    const cB = fd[((t3 + foy) & fmy) * fmw + ((t2 + fox) & fmx)];
    const wq = sq;
    if (GNDMD) {                              // #952 take twenty-three, DEFERRED copy - second copy
      const cM = fd[t3 * fmw + t2];           // (AGENTS.md): the strip's middle, same weights
      gar += ((cA & 255) * 0.25 + (cB & 255) * 0.25 + (cM & 255) * 0.5) * wq;
      gag += (((cA >> 8 & 255) + (cB >> 8 & 255)) * 0.25 + (cM >> 8 & 255) * 0.5) * wq;
      gab += (((cA >> 16 & 255) + (cB >> 16 & 255)) * 0.25 + (cM >> 16 & 255) * 0.5) * wq;
    } else {
      gar += ((cA & 255) + (cB & 255)) * 0.5 * wq;
      gag += (((cA >> 8 & 255) + (cB >> 8 & 255)) * 0.5) * wq;
      gab += (((cA >> 16 & 255) + (cB >> 16 & 255)) * 0.5) * wq;
    }
  }
  if (gnw) { cr = cr * gW0 + gar; cg = cg * gW0 + gag; cb = cb * gW0 + gab; }
  if (em === 253) { px[i] = 0xFF000000 | clampi(cb * gMInv + gMFB) << 16 | clampi(cg * gMInv + gMFG) << 8 | clampi(cr * gMInv + gMFR); continue; }
  /* #421, DEFERRED COPY of the underside's own sheet - same sheet, same address, same place in the body
     (after the emissive return, before the wash), second copy. Past FARB `gMFar` answered this pixel above
     with the material's mean and never reaches here, so the far field of a stepped level stays the wash in
     both copies (#19) and only the near and mid field is re-materialised. */
  if (sTd !== null && csk !== null && inMap && csk[cIdx]) {
    const sV = Math.abs(gMCys) >= Math.abs(gMCxs) ? 1 : 0;   // this pixel's OWN short axis, second copy
    /* #421, SECOND COPY (AGENTS.md: change one copy and you have changed the other): the rib's AXIS and
       PHASE read the same derived bits as the row body - the side the deck stands on, bits 1-4 of
       `MAP.ceilSlab`. See SOFFRIB_AXIS at its definition for the claim and the A/B. A transpose and a
       cyclic half-period shift are both PERMUTATIONS of the same sheet's texels, so the plate's mean,
       its mip carry and every band mean are exactly what they were; only which texel a pixel reads
       moves. The lerp fractions stay with the world axis being stepped, so they do not move with qS. */
    const qu = csk[cIdx];
    const qS = SOFFRIB_AXIS && (qu & 10) ? 1 : 0;
    const qP = SOFFRIB_AXIS && (qu & (qS ? 8 : 20)) ? sPh : 0;   // second copy: same knob gates both terms
    const qU = ((qS ? ty : tx) + qP) & sWm;
    const qV = qS ? tx : ty, qA = qS ? 1 - sV : sV;
    const s0 = sTd[qV * sW + qU];
    const s1 = qA ? sTd[((qV + 1) & sMh) * sW + qU] : sTd[qV * sW + ((qU + 1) & sWm)];
    const sf = sV ? ufy : ufx;
    cr = (s0 & 255) + ((s1 & 255) - (s0 & 255)) * sf;
    cg = (s0 >> 8 & 255) + ((s1 >> 8 & 255) - (s0 >> 8 & 255)) * sf;
    cb = (s0 >> 16 & 255) + ((s1 >> 16 & 255) - (s0 >> 16 & 255)) * sf;
    /* #19, DEFERRED COPY (AGENTS.md: change one copy and you have changed the other): the same pair or
       quartet as the row loop's, from THIS pixel's own footprint - which is the whole reason this pixel
       is here, and the reason the deferred underside of a stepped level can no longer disagree with the
       raster above it. Second copy. */
    if (SOFFAX) {
      if (axOn) {
        const qX = qS ? oy : ox, qY = qS ? ox : oy;            // #421, second copy: same swap, same rule
        const sA = sTd[((qV - qY) & sMh) * sW + ((qU - qX) & sWm)];
        const sB = sTd[((qV + qY) & sMh) * sW + ((qU + qX) & sWm)];
        cr = cr * 0.5 + (sA & 255) * 0.25 + (sB & 255) * 0.25;
        cg = cg * 0.5 + (sA >> 8 & 255) * 0.25 + (sB >> 8 & 255) * 0.25;
        cb = cb * 0.5 + (sA >> 16 & 255) * 0.25 + (sB >> 16 & 255) * 0.25;
      } else if (GNDNB && GNDAX) {
        const s2 = qA ? sTd[qV * sW + ((qU + 1) & sWm)] : sTd[((qV + 1) & sMh) * sW + qU];
        const s3 = sTd[((qV + 1) & sMh) * sW + ((qU + 1) & sWm)];
        const sg = sV ? ufx : ufy;
        cr += (((s2 & 255) - (s0 & 255)) + (((s3 & 255) - (s2 & 255)) - ((s1 & 255) - (s0 & 255))) * sf) * sg;
        cg += (((s2 >> 8 & 255) - (s0 >> 8 & 255)) + (((s3 >> 8 & 255) - (s2 >> 8 & 255)) - ((s1 >> 8 & 255) - (s0 >> 8 & 255))) * sf) * sg;
        cb += (((s2 >> 16 & 255) - (s0 >> 16 & 255)) + (((s3 >> 16 & 255) - (s2 >> 16 & 255)) - ((s1 >> 16 & 255) - (s0 >> 16 & 255))) * sf) * sg;
      }
    }
  }
  /* #19 take sixteen, DEFERRED COPY of the ceiling wash - same albedo mix, same place in the body (after
     the emissive return, before the light), second copy (AGENTS.md). */
  if (cgW) { cr = cr * gW0 + cgR * cgW; cg = cg * gW0 + cgG * cgW; cb = cb * gW0 + cgB * cgW; }
  /* #421, DEFERRED COPY - the same texel term as the row loop's, on this pixel's OWN cell (the one its
     ray actually reached, which is the whole reason this pixel is here). AGENTS.md counts the
     duplication as the price of the row loop's registers: change one copy and you have changed the
     other, or the deferred far field of a stepped level disagrees with the raster above it.
     A pixel that fell back to the predictor (`!own`) wears no soffit: the byte would be some cell it
     never reached, which is the same fault #375 closed for the light field. */
  if (csk !== null && inMap && csk[cIdx]) {
    const ux = csk[cIdx];
    const fxu = cx - sx, fyu = cy - sy;
    let ku = 1;                                  // #421, second copy: the joist is in the SHEET now
    if (ux & 30) {
      let lw = 4;
      if ((ux & 2) && 1 - fxu < lw) lw = 1 - fxu;
      if ((ux & 8) && fxu < lw) lw = fxu;
      if ((ux & 4) && 1 - fyu < lw) lw = 1 - fyu;
      if ((ux & 16) && fyu < lw) lw = fyu;
      if (lw < SLAB_LIP) ku += SLAB_LIPA * (1 - lw / SLAB_LIP);
    }
    if (ux & 480) {                                    // #421, second copy: same bits, same crease
      let ew = 4;
      if ((ux & 32) && 1 - fxu < ew) ew = 1 - fxu;
      if ((ux & 128) && fxu < ew) ew = fxu;
      if ((ux & 64) && 1 - fyu < ew) ew = 1 - fyu;
      if ((ux & 256) && fyu < ew) ew = fyu;
      if (ew < SLAB_SEAM) {
        const sv = 1 - ew / SLAB_SEAM; ku *= 1 - SLAB_SEAMK * sv * sv;
        /* #421, SECOND COPY (AGENTS.md): the same pair, same two constants. */
        ku *= ew < SLAB_JNTW ? 1 - SLAB_JNTP : 1 + SLAB_JNTB;
      } else ku *= SLAB_PAY[(ux >> 5) & 15];             // #421, second copy: same payback, same table
    }
    /* #781, SECOND COPY (AGENTS.md: change one copy and you have changed the other): the same decline
       dose, solved from this pixel's own plane altitude and distance, so the deferred far field cannot
       disagree with the raster above it. */
    if (SLAB_INC) {
      let ci = gMDS > 0 ? (pl - eyeZ) / gMDS : 1;
      if (ci > 1) ci = 1; else if (ci < 0) ci = 0;
      ku *= 1 - SLAB_INC * ci * ci;
      if (ku < SLAB_INCF) ku = SLAB_INCF;
    }
    const ka = SLAB_ALB * ku;                                      // #421, second copy
    cr = cr * ka * 0.97; cg = cg * ka; cb = cb * ka * 1.06;
  }
  /* #669 take two, SECOND COPY (AGENTS.md: change one copy and you have changed the other): the same
     stripe, on this pixel's own cell and its own footprint, so the deferred far field cannot disagree
     with the raster above it.
     Gated on `own` and not merely `inMap`, for the reason the soffit term above gives: a pixel whose ray
     left the level had `sx`/`sy` replaced by the PREDICTOR's cell, so `cx - sx` is no longer a fraction
     inside the cell the stripe is measured in - it is a whole-cell offset, which can make `dd` negative
     (the band test then passes for a pixel nowhere near an edge) and `adw` exceed 1 (the blend overshoots
     past the accent into its complement). The row-loop copy needs no such clause: it measures `wx - pxi`
     with `pxi = wx | 0`, which is a fraction by construction and is already guarded by its own `inMap`. */
  if (isF && accG && own) {
    const dfx = cx - sx, dfy = cy - sy;
    const dpx = dfx < 0.5 ? dfx : 1 - dfx, dpy = dfy < 0.5 ? dfy : 1 - dfy;
    const dd = dpx < dpy ? dpx : dpy;
    if (dd < ACC_DECK_W) {
      const dbs = dpx < dpy ? (dfx < 0.5 ? 2 : 0) : (dfy < 0.5 ? 3 : 1);
      if (inMap && (vbs[cIdx] & ((VB_BLOCK | VB_FACE) << (dbs << 2)))) {
        const adw = (1 - dd * ACC_DECK_I) * ACC_DECK_K;
        const dl0 = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;
        cr += (accG[0] - cr) * adw; cg += (accG[1] - cg) * adw; cb += (accG[2] - cb) * adw;
        const dl1 = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;   // #669 take three: a TARGET luma below the
        const dlt = dl0 * ACC_DECK_L > ACC_DECK_MIN ? dl0 * ACC_DECK_L : ACC_DECK_MIN;   // deck's own, both copies
        if (dl1 > dlt) { const dks = dlt / dl1; cr *= dks; cg *= dks; cb *= dks; }
      }
    }
  }
  let r = cr * lr + gMFR, g = cg * lg + gMFG, b = cb * lb + gMFB;
  /* #413 ceiling fitting, DEFERRED COPY - same one byte, same helper, same two lines. A plate that
     drew in the row loop and not here would alias at every band boundary the column re-solves. */
  if (!isF && inMap && CF_FIX !== null && CF_FIX[cIdx] !== 0 && ceilFixAt(cx, cy, CF_FIX[cIdx] === 2)) {
    r += (CF_R * lr + gMFR - r) * CF_A; g += (CF_G * lg + gMFG - g) * CF_A; b += (CF_B * lb + gMFB - b) * CF_A;
  }
  const dl = isF && inMap && DECAL_MASK ? DECAL_MASK[cIdx] : 0;
  if (dl !== 0) {
    const gl = DECAL_GRID[cIdx];
    for (let q = 0; q < gl.length; q++) {
      const dc = gl[q], al = decalAlpha(dc, cx, cy, gMDfa);
      if (al <= 0.01) continue;
      const dt = dc.tex, du = (((cx - dc.x) * dc.inv + 0.5) * dt.w) | 0, dv = (((cy - dc.y) * dc.inv + 0.5) * dt.h) | 0;
      if (du < 0 || dv < 0 || du >= dt.w || dv >= dt.h) continue;
      const s = dt.data[dv * dt.w + du], sa = (s >>> 24) / 255 * al;
      if (sa < 0.01) continue;
      r += ((s & 255) - r) * sa; g += ((s >> 8 & 255) - g) * sa; b += ((s >> 16 & 255) - b) * sa;
    }
  }
  /* #178 contact shadow, the DEFERRED copy: same term, same band rule, same plane the ROW copy passes.
     The branch passed `eyeZ - d*absP/BH`, the inverse of the row's plane solve; that expression no
     longer round-trips here, because dS is now the memo's CLAMPED distance (FARB*4) and the under-a-slab
     case carries a crossing's t rather than a plane solve. `pl` is the plane this pixel is painted on -
     the same grid value planeC holds on a row-painted pixel - so the two copies of this body answer
     identically at the same world point, which is what `heights`' deferred-pixel rows depend on. */
  if (shm && isF && inMap) {
    const sk = shm[cIdx];
    if (sk >= 0) {
      const kk = 1 - shadowFloor(cx, cy, pl, sk);
      r *= kk; g *= kk; b *= kk;
    }
  }
  /* #515: the OTHER copy of the pixel body. Past an up-step the floor pixel is queued, not row-painted, so
     on a staircase this is the copy that paints almost every pixel of the flight - the nosing arrives as an
     argument decided once at the crossing, because the band is a ROW test and both copies share the row.
     AGENTS.md: change one copy and you have changed the other. */
  if (edgeL) { r -= edgeL; g -= edgeL; b -= edgeL; }
  px[i] = 0xFF000000 | clampi(b) << 16 | clampi(g) << 8 | clampi(r);
  }
}

function decalAlpha(dc, wx, wy, dfade) {
  const dx = wx - dc.x, dy = wy - dc.y, r2 = dx * dx + dy * dy;
  if (r2 >= dc.r * dc.r) return 0;
  const t = 1 - r2 / (dc.r * dc.r);
  return dc.a * t * dfade;
}

/* #413: the FITTING itself, drawn on the ceiling plane. One byte per cell (MAP.ceilFix, authored by
   placeCeilFixtures) says whether this cell has a source hung over it; the plate is one painted
   texture (js/10_assets.js CFIX.STRIP) addressed in WORLD metres off the cell CENTRE, so a fitting is
   the same size in every room and does not ride the ceiling material's tiling at all. Like the wall
   fixtures (#400) it is ALBEDO and nothing more: this function returns the plate's colour and coverage
   and the CALLER multiplies by that column's own light and fog, which is the only reason a fitting in a
   room with no lamp in it is not a bright square. It is also why a fitting reads bright where it works:
   the source it is the housing for is the brightest light splat on that very column.
   The two ground copies call this ONE function - AGENTS.md counts the duplicated pixel body as a trap,
   and a plate that only appeared in the row-loop copy would be a seam between the deferred and the
   rasterized picture. Sets CF_A to 0 when this pixel is off the plate. */
const CF_PLATE = 1.0;                     // one CELL of ceiling is the fitting: frame at the cell edge,
                                          // diffuser inside it. At 0.68 the plate was 25 px of picture at
                                          // 8 m and read as a bright dot; a flush fitting has to own its
                                          // cell to look like the cause of the pool under it.
const CF_STEM_W = 0.11;                   // metres: the stem's diameter, a conduit, not a cable. #629
                                          // takes it down from 0.14: at 12 m a 0.14 m rod projects ~7 px
                                          // wide for the whole height of the room, and a rod that keeps
                                          // all of its area at every range out-argues the lamp under it.
const CF_STEM_MAX = 1.6;                  // #629 metres: the LONGEST rod this pass draws. The drop used
                                          // to be whatever the room's clearance minus CFIX_TRAY_H came to,
                                          // so #548's taller air turned every fitting into a 3.5 m column
                                          // and the column became the tallest line in the frame. The light
                                          // source stays where js/20_level.js put it (this is the picture,
                                          // not the lighting); the DRAWN body comes up under the slab.
const CF_SHADE_R = 0.46;                  // #629 metres: the reflector's radius AT ITS MOUTH, mouth down
                                          // at the lens plane. The plate this pass draws is a HORIZONTAL
                                          // quad: its projected height is `d = dz * BH / absP` geometry
                                          // and collapses to ~2 px at eye height, so past 8 m the only
                                          // part of a pendant left with any projected area was its stem.
                                          // A bowl's silhouette is VERTICAL - it keeps its area at every
                                          // heading and every range, which is the whole of this fix.
const CF_SHADE_H = 0.34;                  // metres: mouth (lens plane) up to the throat the stem enters
const CF_SHADE_RT = 0.10;                 // metres: radius at the throat, so the silhouette is a
                                          // trapezoid and the stem has something to pass through
const CF_SHADE_A = 0.92;                  // coverage inside the bowl's own silhouette, soft at the rim
const CF_SHADE_GLOW = 0.50;               // the lens's own light carried back onto the bowl: strongest at
                                          // the mouth and on the axis, where the inside face looks at the
                                          // eye. Albedo alone makes the fitting as dark a body as the
                                          // roof behind it - #456 settled the stem at 3-4 m, where the
                                          // plate is still legible; this is the same object at 8 m+.
const CF_LENS_W = 0.72;                   // metres across the DIFFUSER the pane pass maps CFIX.STRIP
                                          // onto: inside the mouth, so the lens is the brightest thing in
                                          // the fitting's own footprint and not a plate wider than its own
                                          // shade. Flush fittings keep CF_PLATE (js/20_level.js byte 1).
const CF_CANOPY_R = 0.20;                 // metres: the MOUNT a hanging stem is bolted to, at the slab.
                                          // Half a fitting's housing, dark, and the only thing the slab
                                          // carries where the lens hangs below it (#456 review). Read
                                          // with the stem's own colour so the two read as one object.
const CF_CANOPY_A = 0.85;                 // coverage at the mount's centre, falling to 0 at its edge,
                                          // so a canopy is a soft dark disc and never a hard square
const CF_SPILL_R2 = 4.0;                  // (radius 0.40 m) the ring OUTSIDE the collar where the lens's
                                          // own light reaches back up onto the slab. A fitting you can
                                          // only see by its lens reads as a floating light; the spill is
                                          // what ties it to the ceiling it is bolted through (#456 review).
const CF_SPILL_A = 0.13;                  // peak coverage at the collar's rim, falling to 0 at CF_SPILL_R2.
                                          // Small on purpose: `surface`'s ORDER row keeps the ceiling under
                                          // the deck and on ABATOIR CORE that gap is 3 luma wide.
let CF_R = 0, CF_G = 0, CF_B = 0, CF_A = 0, CF_PANES = null;

/* #413 part 3: the fittings that HANG, drawn on their own plane.
   The flush plate above is painted by the ground pass on the cell's ceiling plane, which is the whole
   problem in a tall room: a ceiling row is a solve against the slab, so no pixel of that plate appears
   nearer than about twice the headroom from the eye (a 6 m vault draws its nearest ceiling pixel ~9 m
   out), and ABATOIR CORE's `surface` POOL row has been printing n/a for that reason alone - the census
   cannot get a ceiling pixel within 3 m of a fitting on a band whose slab is 4.4 m over the eye, in any
   pose. A fitting in air that tall is therefore let down on a stem to CFIX_TRAY_H above the deck
   (js/20_level.js `hang`), and this pass draws the panel at THAT height by the same one-multiply solve
   the ground pass uses for a ceiling row (`d = dz * BH / absP`), at the plane of the panel rather than
   the plane of the slab. Everything else is deliberately the shipped ground shading: the panel's albedo
   from the same CFIX.STRIP addressed in metres off the cell centre, this fitting's own cell light and
   tint, AMB + CEILB + the vault lift term evaluated at the PANEL's height, and fogAt on the panel's own
   distance - so a pendant in a room with no lamp in it arrives dark exactly like a flush one, and the
   CEILB term is why the census still files these pixels as ceiling rather than as an unknown surface.
   Depth is written only where the texel is opaque, so the panel's soft edge cannot hide a body behind
   it, and every pixel is tested against `zbuf` first, so a wall or a slab nearer than the panel wins.
   The pass costs one loop over this level's 3-8 fittings and, per fitting, the few hundred pixels of its
   bbox; when a level has no hanging fitting (`LAMPS=off` builds no list at all) it returns on a null test,
   which is what keeps flatparity's PARITY sense byte-identical. */
function drawCeilPanes(flash, fcR, fcG, fcB) {
  if (CF_PANES === null || CF_PANES.length === 0) return;
  const N = MAP.w, cellArr = MAP.cell, lm = MAP.light;
  const tex = CFIX.STRIP, uvS = tex.w / CF_LENS_W, uvT = tex.h / CF_LENS_W;
  const hInt = Math.round(horizon), stepBase = 2 / BW;
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  for (let f = 0; f < CF_PANES.length; f++) {
    const F = CF_PANES[f];
    const dx = F.x - camX, dy = F.y - camY;
    if (dx * dx + dy * dy > 900) continue;                 // 30 m: past FARB, and 2 px wide anyway
    const dzp = F.z - eyeZ, dzs = F.top - eyeZ;
    if (dzp < 0.15 || dzs <= dzp + 0.05) continue;         // at the eye, or nothing to hang it from
    const tY = invDet * (-planeY * dx + planeX * dy);
    if (tY < 0.45 || tY > 40) continue;
    /* #629 THE DROP IS CAPPED, and the body is drawn where the light is. Two rules, one object:
       - the DRAWN lens plane never sits more than CF_STEM_MAX below the slab, so a rod is never the
         longest line in its own fitting however tall the room is above it; and
       - a rod column is drawn only where the lens at the end of it survives the depth test, because a
         lamp hidden behind a nearer slab or wall while its rod pokes over the edge is the exact artifact
         this pass was filed for: three sectors' arrival frames showed a dark column out of the roof with
         nothing luminous on the end of it, and LAMPS=off took the whole pass away and with it the column.
       The light itself is untouched - js/20_level.js's LIGHTS entry keeps its own z, so no pool moves. */
    const dzB = Math.max(dzp, dzs - CF_STEM_MAX - CF_SHADE_H);   // the DRAWN lens plane's elevation
    /* bbox only, from the panel's four corners; every pixel inside it is solved exactly below. */
    let bx0 = BW, bx1 = -1, byF = 1e9, byN = -1e9;
    for (let k = 0; k < 4; k++) {
      const ex = F.gx + 0.5 + ((k & 1) ? 0.5 : -0.5) * CF_LENS_W - camX;
      const ey = F.gy + 0.5 + ((k >> 1) ? 0.5 : -0.5) * CF_LENS_W - camY;
      const eT = invDet * (-planeY * ex + planeX * ey);
      if (eT < 0.25) continue;
      const eX = BW * 0.5 * (1 + invDet * (dirY * ex - dirX * ey) / eT);
      const eY = horizon - (BH / eT) * dzB;
      if (eX < bx0) bx0 = eX;
      if (eX > bx1) bx1 = eX;
      if (eY < byF) byF = eY;
      if (eY > byN) byN = eY;
    }
    /* the stem first, so the panel overdraws its foot: a vertical world line projects to a vertical
       screen line, so per column it is one projection of the ray's own reach along the level. */
    const tXc = invDet * (dirY * dx - dirX * dy);
    const scx = BW * 0.5 * (1 + tXc / tY);
    const swid = Math.max(1, Math.round(BW * 0.25 * CF_STEM_W / tY));
    const dzT = Math.min(dzs, dzB + CF_SHADE_H);      // the throat: the rod stops where the bowl starts
    const sx0 = Math.max(0, Math.round(scx) - swid), sx1 = Math.min(BW - 1, Math.round(scx) + swid);
    const ciS = F.gy * N + F.gx;
    const ltS = cellTint(ciS);
    let liS = lm ? lm[ciS] : 0;
    if (liS > 1) liS = 1;
    for (let x = sx0; x <= sx1; x++) {
      const c = x * stepBase - 1;
      const rx = dirX + planeX * c, ry = dirY + planeY * c;
      const dh = (dx * rx + dy * ry) / (rx * rx + ry * ry);  // how far along this column's ray the stem stands
      if (dh < 0.3 || dh > 40) continue;
      /* #629 no orphan rod: if this column cannot see the lens the rod hangs from, it draws no rod. */
      const yV = Math.round(horizon - (BH / dh) * dzB);
      if (yV < 0 || yV >= hInt || !(dh < zbuf[yV * BW + x])) continue;
      const uS = (x - scx) / (swid + 0.5);                    // across the rod: 0 on its axis
      if (uS < -1.2 || uS > 1.2) continue;
      const cyl = 1 - 0.55 * Math.min(1, uS * uS);            // a ROUND section: its silhouette turns away
      const alX = 0.72 * (uS * uS > 0.64 ? 0.55 : 1);         // ...and a soft one, so a 2 px rod at range
      const yT = Math.ceil(horizon - (BH / dh) * dzs), yB = Math.floor(horizon - (BH / dh) * dzT);
      const span = Math.max(1, yB - yT);                      // is not a black comb of alternate pixels
      const fogS = fogAt(dh > FARB * 4 ? FARB * 4 : dh), invS = 1 - fogS;
      const bS = (AMB + CEILB + Math.min(CEILLD, CEILFL + CEILG * Math.max(0, dzB - CEILHI)) + liS * 0.35) * invS;
      for (let y = Math.max(0, yT); y <= Math.min(hInt - 1, yB); y++) {
        const i = y * BW + x;
        if (!(dh < zbuf[i])) continue;
        const o = px[i];
        const tt = (y - yT) / span;                           // 0 at the slab, 1 at the bowl it hangs from
        const al = alX * (0.34 + 0.66 * tt * tt);             // #629 AND IT FADES UP INTO THE ROOF: the end
                                                              // bolted to the slab is a thread, not the dark
                                                              // bar that used to be the tallest line in frame
        const sh = cyl * (0.42 + 1.05 * tt * tt);             // lit by its own lamp at the FOOT, and dark
        const rr = (o & 255) * (1 - al) + 70 * bS * sh, gg = (o >> 8 & 255) * (1 - al) + 66 * bS * sh,
              bb = (o >> 16 & 255) * (1 - al) + 60 * bS * sh; // where no light reaches
        px[i] = 0xFF000000 | clampi(bb) << 16 | clampi(gg) << 8 | clampi(rr);
        if (SURF) SURF[i] = 0;          // #546: a fitting is an object hung IN FRONT of the slab, so the
                                        // rod owns the pixel and the pixel is not a ceiling surface - the
                                        // same rule the billboard and the mesh blitter already follow
      }
    }
    /* #629 THE LUMINAIRE ITSELF, drawn between the rod and the diffuser so the lens lands last.
       A shallow reflector: mouth down at the lens plane, throat up where the stem passes through. Per
       column it is the rod's own one-solve (`dh` is this column's reach to the fitting's axis); per row
       the radius is read off the cone, so the silhouette is a TRAPEZOID and not a horizontal quad whose
       projected height collapses with range. That is the whole of the fix: a vertical body keeps its area
       at 15 m and at any heading, and the plate on the panel plane was keeping two pixels of it. Its own
       lens lights it - a glow term strongest at the mouth and on the axis, where the inside of the bowl
       looks back at the eye - over this fitting's cell light and tint, and it is still ALBEDO and glow
       only: no second light, so a fitting in a room whose lamps are off arrives dark like everything else.
       Depth is written only above the mouth, so the diffuser drawn next keeps its own rows and cannot
       lose a depth TIE to the body it sits in (the rod above writes the same `dh` for its own columns). */
    const liftB = Math.min(CEILLD, CEILFL + CEILG * Math.max(0, dzB - CEILHI));
    const hx0 = Math.max(0, Math.floor(scx - BW * 0.5 * CF_SHADE_R / tY) - 1);
    const hx1 = Math.min(BW - 1, Math.ceil(scx + BW * 0.5 * CF_SHADE_R / tY) + 1);
    for (let x = hx0; x <= hx1; x++) {
      const c = x * stepBase - 1;
      const rx = dirX + planeX * c, ry = dirY + planeY * c;
      const dh = (dx * rx + dy * ry) / (rx * rx + ry * ry);
      if (dh < 0.3 || dh > 40) continue;
      const yT = Math.ceil(horizon - (BH / dh) * dzT), yB = Math.floor(horizon - (BH / dh) * dzB);
      const span = Math.max(1, yB - yT);
      const fogS = fogAt(dh > FARB * 4 ? FARB * 4 : dh), invS = 1 - fogS;
      const bS = (AMB + CEILB + liftB + liS * 0.55) * invS;
      for (let y = Math.max(0, yT); y <= Math.min(hInt - 1, yB); y++) {
        const t = (y - yT) / span;                           // 0 at the throat, 1 at the mouth
        const rw = CF_SHADE_RT + (CF_SHADE_R - CF_SHADE_RT) * t;
        const u = (x - scx) / (BW * 0.5 * rw / dh + 0.5);    // across the cone at THIS height
        if (u < -1 || u > 1) continue;
        const i = y * BW + x;
        if (!(dh < zbuf[i])) continue;
        const a = CF_SHADE_A * (1 - 0.5 * u * u);
        const o = px[i];
        const bowl = 1 - 0.30 * u * u;                       // the inside face turns away at the rim
        const gl = CF_SHADE_GLOW * (0.35 + 0.65 * t * t) * (1 - 0.45 * u * u);
        const kk = a * bowl * bS;
        const rr = (o & 255) * (1 - a) + 200 * kk + 255 * gl * a,
              gg = (o >> 8 & 255) * (1 - a) + 190 * kk + 240 * gl * a,
              bb = (o >> 16 & 255) * (1 - a) + 172 * kk + 214 * gl * a;
        px[i] = 0xFF000000 | clampi(bb) << 16 | clampi(gg) << 8 | clampi(rr);
        if (SURF) SURF[i] = 0;                              // an object in front of the slab, as the rod
        if (t < 0.8) zbuf[i] = dh;                            // body yes, mouth no (see the note above)
      }
    }
    const ci = F.gy * N + F.gx;
    const lt = cellTint(ci);
    let li = lm ? lm[ci] : 0;
    if (li > 1) li = 1;
    const lift = Math.min(CEILLD, CEILFL + CEILG * Math.max(0, dzB - CEILHI));
    const y0 = Math.max(0, Math.ceil(byF)), y1 = Math.min(hInt - 1, Math.floor(byN));
    const x0 = Math.max(0, Math.floor(bx0)), x1 = Math.min(BW - 1, Math.ceil(bx1));
    if (y1 < y0 || x1 < x0) continue;
    for (let y = y0; y <= y1; y++) {
      const absP = hInt - y;
      if (absP < 1) continue;
      const dP = dzB * BH / absP;
      const fog = fogAt(dP > FARB * 4 ? FARB * 4 : dP), inv = 1 - fog;
      const fR = fcR * fog, fG = fcG * fog, fB = fcB * fog;
      const base = (AMB + CEILB + lift + flash * Math.exp(-dP * 0.30) * 0.9) * inv;
      const lr2 = base + li * lt[0] * inv, lg2 = base + li * lt[1] * inv, lb2 = base + li * lt[2] * inv;
      for (let x = x0; x <= x1; x++) {
        const i = y * BW + x;
        if (!(dP < zbuf[i])) continue;                     // a wall, a slab or a body nearer wins
        const wx = camX + (dirX + planeX * (x * stepBase - 1)) * dP;
        const wy = camY + (dirY + planeY * (x * stepBase - 1)) * dP;
        const u = (wx - F.gx - 0.5) * uvS + tex.w * 0.5;
        const v = (wy - F.gy - 0.5) * uvT + tex.h * 0.5;
        if (u < 0 || v < 0 || u >= tex.w || v >= tex.h) continue;
        const s = tex.data[((v | 0) * tex.w + (u | 0)) >>> 0];
        const a = (s >>> 24) / 255;
        if (a < 0.02) continue;
        const o = px[i];
        let r = (o & 255) + ((s & 255) * lr2 + fR - (o & 255)) * a;
        let g = (o >> 8 & 255) + ((s >> 8 & 255) * lg2 + fG - (o >> 8 & 255)) * a;
        let b = (o >> 16 & 255) + ((s >> 16 & 255) * lb2 + fB - (o >> 16 & 255)) * a;
        px[i] = 0xFF000000 | clampi(b) << 16 | clampi(g) << 8 | clampi(r);
        if (a > 0.5) zbuf[i] = dP;                         // the opaque core carries depth; the soft
      }                                                   // edge does not, so no invisible occluder
    }
  }
}

function ceilFixAt(wx, wy, hang) {
  CF_A = 0;
  const t = CFIX.STRIP, uv = t.w / CF_PLATE;
  const ox = wx - Math.floor(wx) - 0.5, oy = wy - Math.floor(wy) - 0.5;
  /* #456 review: a fitting that HANGS has its lens drawn lower down, by drawCeilPendants, on the panel
     plane. Painting the diffuser on the slab as well made one fitting two bright rectangles joined by a
     stem - visible in every tall room, which is the only case this branch arms. So on a hanging cell
     (MAP.ceilFix byte 2) this pass draws the MOUNT the stem bolts to and no lens: a dark disc of radius
     CF_CANOPY_R on the slab, in the stem's own colour, soft-edged so it is a fitting and not a square.
     It keeps the albedo-and-nothing-more rule - the caller still multiplies by this column's light, so a
     canopy in a dark room is dark - and it costs no texture read. In a LOW room (byte 1) nothing here
     changes: the flush plate is byte for byte the picture main draws. */
  if (hang) {
    const r2 = (ox * ox + oy * oy) / (CF_CANOPY_R * CF_CANOPY_R);
    if (r2 >= CF_SPILL_R2) return 0;
    if (r2 < 1) {
      CF_R = 70; CF_G = 66; CF_B = 60;               // the stem's own colour: one object, not two
      CF_A = CF_CANOPY_A * (1 - r2);
      return 1;
    }
    /* The collar is a dark disc on a slab that is often just as dark, which is why the mount vanished
       on every tall-room frame the #456 review looked at. Outside the collar the lens's own spill
       reaches back up onto the slab: a warm ring, faded to nothing at CF_SPILL_R2, carried as an ALBEDO
       so the caller's `lr` still multiplies it and an unlit room keeps it unlit (#400's rule). */
    CF_R = 196; CF_G = 178; CF_B = 128;
    CF_A = CF_SPILL_A * (1 - (r2 - 1) / (CF_SPILL_R2 - 1));
    return CF_A > 0.004 ? 1 : 0;
  }
  const u = ox * uv + t.w * 0.5;
  const v = oy * uv + t.h * 0.5;
  if (u < 0 || v < 0 || u >= t.w || v >= t.h) return 0;
  const s = t.data[((v | 0) * t.w + (u | 0)) >>> 0];
  const a = (s >>> 24) / 255;
  if (a < 0.02) return 0;
  CF_R = s & 255; CF_G = s >> 8 & 255; CF_B = s >> 16 & 255; CF_A = a;
  return 1;
}

/* Paint the seam of one step lip in one column. zA is the floor on the side of the lip the ray is
   standing on and zB the floor beyond, t the perpendicular distance of the boundary; dir is the
   direction the band runs from its anchor row, -1 up the screen and +1 down it. A floor below the eye
   always projects BELOW its own row, so the surface the eye stands on owns every row under yc(zA) -
   but WHICH rows the drawn face occupies depends on which side of the step the eye is on: for a step
   UP the face runs from yc(zA) upward (dir -1), and for a step DOWN the wall pass paints the slab side
   from yc(zA) DOWNWARD (dir +1), because yc(zA) is then the face's top edge, not its foot. Keying the
   band on the lower floor instead of on the eye's own side put the crease on the far side of the face
   whenever the player stood on the high side, so the visible lip carried no edge at all - measured on
   the lips a level offers: 57/77/59% contrast across an UP lip against 17/17/29% across a DOWN one,
   with the band reaching the lip row on 100% of up columns and 0% of down columns (#195). With dir
   derived this way the up case is bit-identical to what it was. Capped to
   half the riser's projected height, so a 1 m face gets a seam at its foot, not a gradient.
   amp < 0 shades a crease, amp > 0 lifts a lip; a multiply either way, so the AMB floor that sinks an
   additive rim in a dark room cannot sink this. */
function seamCrease(x, t, zA, zB, amp, dir, deckLit, yCap, zg) {
  if (!(t > 0.001)) return;
  const hp = BH / t, yA = horizon + (eyeZ - zA) * hp, yB = horizon + (eyeZ - zB) * hp;
  const bw = Math.min(Math.abs(yB - yA) * 0.5, hp * SEAMW);
  if (!(bw > 0.5)) return;
  // the anchor row is the face's own edge row on this side: floor() coming up from below, ceil()
  // coming down from above - the same pair castWalls uses for de and ds
  const y0 = dir > 0 ? Math.ceil(yA) : Math.floor(yA);
  /* #517: `yCap` is the LAST screen row this column's face is drawn, and a band may not paint below
     it. It exists for ONE call - the lower floor's crease on a step DOWN, whose anchor is that floor's
     own solve row at `perp`, i.e. the BOTTOM of the face. #517 gave every row under the lip's own row
     to the deck the player stands on, so on a down lip that anchor and the whole band above it are
     rows the ground pass answers: measured at THE STACK's face-lip frame, anchor row 313 against a
     drawn span of [217, 217], the 16 band rows landing 96 rows below the last pixel the wall pass
     paints. A multiply on flat deck short of the edge is a shade lying on the floor you walk on - the
     same wrong pixel #517 exists to stop, restated in shading - which is what `bands`' L3 face-lip
     far-share row counts (190 of 240 columns here against 16 of 240 on main). Clipping at the face's
     own `de` removes the band there and nowhere else: the anchor is at or below `de` only when the
     face clip fired, and on a step UP this call does not run at all (`rze === rz0`). The ramp is
     clipped from `k` = 0, NOT re-anchored, so a band that does still reach the drawn span keeps the
     falloff its own plane owns. */
  let kAt = 0, kEnd = bw;
  if (yCap !== undefined) {
    if (dir < 0) { const k1 = Math.ceil(y0 - yCap); if (k1 > 0) { if (k1 > bw) return; kAt = k1; } }
    else { const k1 = Math.floor(yCap - y0); if (k1 < 0) return; if (k1 < kEnd) kEnd = k1; }
  }
  /* #385: how much ABSOLUTE edge this lip gets, from the deck the eye is standing on. Rows under the
     lip's own row are that floor either way the step goes, so read one just clear of the band; a row
     that lands off-screen contributes nothing. */
  let ab = 0;
  if (SEAMA > 0 && amp < 0 && deckLit < SEAMK) {
    ab = SEAMA * (1 - deckLit / SEAMK);
    if (ab > SEAMA) ab = SEAMA;
  }
  /* #517: the light-independent floor, and it is scoped to the one crease #517 left holding the edge
     alone - a step DOWN, seen from above, whose face the deck occludes, whose rows the deck owns, and
     whose mark is therefore nothing but this ramp. `dir > 0` is exactly that crease (`rzf > rze ? -1 : 1`
     at both call sites), so a step UP, a flat column and the far floor's own crease are bit-identical. */
  if (SEAMABS > 0 && amp < 0 && dir > 0 && ab < SEAMABS) ab = SEAMABS;
  for (let k = kAt; k <= kEnd; k++) {
    const y = y0 + dir * k;
    if (y < 0) { if (dir < 0) break; continue; }
    if (y >= BH) { if (dir > 0) break; continue; }
    const i = y * BW + x, v = px[i];
    if (zg && zbuf[i] < t) continue;                // #829: a mark on a far face does not cross a nearer surface
    // the lip row itself carries an extra term: where the far surface is already darker than the
    // floor in front of it, a gradient alone passes THROUGH the floor's brightness and the lip
    // vanishes (measured on L1: mean |dL| 25 with the gradient, and the sign of the difference
    // changes across levels, so an unsigned threshold cannot be the whole gate)
    let kk = 1 + amp * (1 - k / bw) - (!k && amp < 0 ? SEAMC : 0);
    let d = ab * (1 - k / bw);
    /* #941: a crease is a DOSE on the light that is there, and where the surface under it carries none
       there is nothing to dose. `kk` takes 84% off the lip row whatever the pixel underneath reads, so a
       far face arriving from the march at rgb 4,8,9 leaves at rgb 0,1,1 - not a shaded surface, a HOLE -
       and because the band is anchored on the boundary the march stopped at, those zeroes run one step
       per cell along a storey's far edge: the torn black staircase #941 reports at three shipped seats.
       So the write is floored at `SEAMNK` lumas measured along the pixel's OWN hue - the whole darkening
       (multiply and absolute term together) is scaled by one `q` until the delivered luma reaches the
       floor, and a pixel carrying less than the floor is left alone entirely, which is the same statement
       the generator makes about a deck at `OWN_MIN`: below the dark floor there is no surface to shade.
       It is a floor and not a dimmer: a pixel the crease already left at or above `SEAMNK` is the byte it
       always was, so a lit lip - and every flat column, which runs no crease at all - is byte-identical,
       and the only pixels that move are the ones the crease was driving to zero. */
    if (SEAMNK > 0 && kk < 1) {
      const Li = 0.2126 * (v & 255) + 0.7152 * (v >> 8 & 255) + 0.0722 * (v >> 16 & 255);
      const fl = Li < SEAMNK ? Li : SEAMNK;
      const Lo = Li * kk - d;
      if (Lo < fl) { const q = (Li - fl) / (Li - Lo); kk = 1 - (1 - kk) * q; d *= q; }
    }
    px[i] = (0xFF000000 | clampi((v >> 16 & 255) * kk - d) << 16 | clampi((v >> 8 & 255) * kk - d) << 8 | clampi((v & 255) * kk - d)) >>> 0;
  }
}

/* ------------------------------------------------------------------
   walls: DDA + coloured light + face shading + decals
   ------------------------------------------------------------------ */
/* #829: the faces ONE COLUMN stops at. A column used to hold exactly one - the first the march met -
   and the loop below painted that one and stopped, which is the whole of "the wall behind a pit is not
   drawn". The storage is fixed-size and module-level: a per-column array would allocate 480 of them a
   frame in the hottest function in the renderer, which is the one-indirection cliff `AGENTS.md` prices
   in perf notes. WST is a cap on the march's appetite, not a claim about the level: a column that hits
   the cap simply stops looking, the same bargain `dmax` strikes for the far field.

   WHAT THE CAP COSTS, MEASURED (2026-11-15, paired runs in ONE tree with `JSDIR=` pointing at
   variants that differ from this file by the `WST` literal alone - no timing inside the loop, `SET`
   wraps `renderWorld` and times each call, 20 warm + 300 timed frames, median of 300, machine load
   average 2.5-4.0 throughout). The seat is `node tools/view.js scene 1 0` (RING TRANSPORT's dealt
   camera), step-dense by the census THAT command prints on its own line - `faces: 601 of 601 columns
   record more than one face, 335 stop at the WST=4 cap, maxSt 4`, counted per column in castWalls as
   MAP.faceMulti / faceCap / faceMax, so the density claim is re-checkable and not one session's number.
   Frame cost there is 95 ms at WST 1 against 111 ms at WST 4 - +16 ms, +16 % of the
   frame - and this harness's whole raster at this seat is ~96-111 ms today (the same command
   without `JSDIR` prints 84.7 ms over 180 frames of `WARM=1`), so read the delta as a SHARE of a
   frame, not as milliseconds of play. The cap saturates: 95 / 100 / 110 / 111 ms at WST 1 / 2 / 3 /
   4, so the third face costs most of it and the fourth is inside the noise. WHERE that cost sits is
   the other variant: recording four faces and painting only the nearest measures 95 ms, i.e. AT the
   WST-1 figure - the marching past a lip is free and the four FACE BODIES are the cost. Controls
   that say the delta is the march and not the harness: the same pair at `scene 2 0` (that run prints
   0 of 601 multi, cap 0, maxSt 1) reads 55 vs 56 ms and at `scene 0 0` (241 of 601 multi, cap 0, maxSt 3)
   83 vs 83 ms - within the
   run-to-run noise wherever the cap does not bind. No threshold moved to get these numbers.

   WHERE THE CAP ACTUALLY COSTS PIXELS, MEASURED (2026-11-21, same recipe - `JSDIR=` variants that
   differ from this file by the `WST` literal alone, driven through `node tools/view.js scene <L> <cam>`,
   and the resulting PNGs diffed pixel-for-pixel; head 1d0371e). Two questions, and they point in
   different directions: HOW OFTEN the cap binds, and WHAT THE DROPPED FACES WOULD HAVE PAINTED.
   Columns at the cap, and pixels the 5th + 6th face delivers, at the two dealt cameras per sector:
     L0 ARCHIVE SUBLEVEL 0 / 0 capped,      0 / 0 px changed
     L1 RING TRANSPORT   335 / 235 capped,  0 / 0 px changed
     L2 ABATOIR CORE     295 / 270 capped, 2352 / 4636 px changed
     L3 THE STACK        0 / 0 capped,      0 / 0 px changed
   RING TRANSPORT is the step-dense seat the 2026-11-15 note above priced, and it is the one place the
   cap binds without buying a pixel: there the extra faces land in rows a nearer face already owns.
   ABATOIR CORE is where the cap is a picture question - its mezzanine lips end four columns in the
   centre of frame, and those rows go on answering the ground pass's farther distance - one bounded
   patch of 1202x676, x 410-501 y 324-395 at cam0 and x 374-493 y 322-407 at cam1, max channel delta
   122 (paired-arm `scene` diff, re-measured by review at head ed00159; the figure this note carried
   before that run was stale and named cam1's box as cam0's). That is #829's own symptom at a seat
   the game deals.
   The price of the sixth slot, same harness, `WARM=1` (180 frames of play, raster avg): L1 cam0
   93.60 / 92.93 / 93.81 ms and L2 cam0 219.11 / 214.08 / 220.83 ms at WST 4 / 5 / 6 - inside the
   run-to-run noise at the densest seat, which is what the saturation curve above predicts once the
   face bodies, not the marching, are the cost. WST is 6 in the shipped build: enough for every face a
   dealt column reaches within noise, and still a cap, not a claim about the level. Eight was measured
   too - it costs the same and changes 3840 further L2 pixels on 6 remaining capped columns, which no
   dealt seat is asking for yet. */
/* #421 THE GUARD STANDS THIS TALL. An open deck edge the level guarded (`EK_RAIL`, js/20_level.js)
   has stopped the feet since #971 and drew NOTHING above its deck line, so the seat gave no sign the
   deck ended - an invisible wall over a fall. The guard is now drawn: the face at that boundary is
   recorded with its TOP lifted by this height, which is 60 % of the standing eye (`cfg.eye`, 0.5),
   high enough to read as a barrier and low enough that its top stays under the eye at the deck it
   stands on. That last clause is not cosmetic: the ceiling-corner band is gated on `z1 > eyeZ`, so a
   guard that reached the eye would arm a ceiling crease in mid-air. The height is the one number this
   issue owns - #953 deliberately invented none, and the feet answer in `canEnter` reads no height. */
const GUARD_Z = 0.3;
/* #1053 THE RAIL IS A BODY WITH A STRAIGHT TOP, NOT A FACE-TOP.
   `GUARD_Z` above is the guard's HEIGHT AT ONE PLACE - the deck it stands on plus this. Drawn that way on
   a flight, where every tread is its own cell with its own floor, the top repeated the staircase instead
   of running with it, and the band was the riser's own texture at the riser's own light, so it read as a
   waist-high wall or as nothing. These three are the drawing of the railing itself: `RAIL_T` is the
   thickness of a rail bar in metres, `RAIL_POST_W` the half-width of a post along the run (a post stands
   at every cell edge of the run, which is where a real railing has one), and the three colours are the
   cap, the mid rail and the post - an albedo each, taken through the column's own light like any other
   surface, so the railing shades from its own surfaces instead of borrowing the riser's. Nothing here is
   a height rule and nothing here decides where a guard stands: `EK_RAIL` still does that, read exactly
   once, in both directions of the crossing, exactly as #421 left it. */
const RAIL_T = 0.055, RAIL_POST_W = 0.09;
/* #1074 THE TRIM IS PAINTED AT THE ROOM'S OWN VALUE, NOT ABOVE IT. The three greys above were authored
   as light-coloured metal and the cap carried a further 1.22 channel gain, which is what a bright room
   wants and what a GREEN room cannot carry: ABATOIR CORE lights with lampCol [190, 255, 150]
   (js/20_level.js:179), so a light albedo taken through that lamp arrives green-dominant AND bright, and
   measured at that sector's dealt seat the guard was the loudest population in the frame - 10.58 % of
   cam 0 and 8.93 % of cam 1 green-dominant (g > r+22, g > b+22) at luma over 90, against a frame mean of
   78 and 76. ATTRIBUTION, in one tree with `JSDIR` arms: the deck-edge NOSING contributes none of it
   (LIP_K=0 leaves both figures at 10.58 % / 8.93 % and only moves the frame mean by 1.6), while the rail
   block below carries all of it - skipping it entirely gives 1.68 % / 1.09 %, which is the lamp-lit deck
   floor, and the cap's own 1.22 gain is worth only 0.0 % of the population (13 lumas of its mean). So
   the fix is one paint term and not a cue removal: the cap's gain is gone - it was a second brightness on
   top of an already-light albedo - and the three greys are authored where the room's own surfaces sit,
   so the railing reads as the edge of the deck instead of as the brightest thing in the sector. The
   SHAPE is untouched: `RAIL_T`, `RAIL_POST_W`, the straight run top and every drawn row are #1053's, and
   #1053's acceptance is that the guard still reads as a barrier, which is a geometry claim. The nosing is
   untouched for the same reason #1074's criterion 3 asks it be: `surface`'s lip rows measure it, and it
   was never the loud paint. */
const RAIL_CAP_C = [88, 92, 101], RAIL_MID_C = [72, 76, 84], RAIL_POST_C = [76, 80, 87];
/* The A/B the probe drives: 1 (shipped) walks the guard's own run and draws one straight line along it;
   0 is #421's rule - this cell's floor plus `GUARD_Z` - which is the stepped rail the issue is filed
   against. `MAP.railStepArm` is set by nothing in the game; only `tools/view.js`'s rail row arms it, and
   it is the row's stated sabotage, run in the same tree as the assertion. */
let RAIL_RUN = 1;
const WST = 8;
const WSP = new Float64Array(WST), WZ0 = new Float64Array(WST), WZ1 = new Float64Array(WST), WZT = new Float64Array(WST),
  WZE = new Float64Array(WST), WZF = new Float64Array(WST), WZN = new Float64Array(WST),
  WMX = new Int32Array(WST), WMY = new Int32Array(WST), WTV = new Int32Array(WST),
  WSD = new Int8Array(WST * 3), WSF = new Uint8Array(WST),
  /* #829: the SCREEN ROWS each recorded face of this column owns, written as the face is recorded and in
     the same screen space as the face body's `ds`/`de`. They are the coverage list the march tests a
     candidate face against below: a face whose every row a NEARER recorded face already owns cannot
     change the column, so it is marched past WITHOUT taking a slot. */
  WDS = new Int32Array(WST), WDE = new Int32Array(WST), WRB = new Float32Array(WST);

function castWalls(flash, fcR, fcG, fcB) {
  const cellArr = MAP.cell, N = MAP.w, lm = MAP.light, cp = MAP.ceilPlane;
  const fzs = MAP.fz, vbs = MAP.vb, doStep = MAP.steps ? 1 : 0;      // #100: 0 on every flat level
  const eka = doStep ? MAP.ek : null;                    // #515: the step face's orientation term reads the STORED kind
  MAP.riserStops = 0;                                            // asserted by view.js cull
  /* #829 review: THE MARCH'S OWN APPETITE, COUNTED ONCE PER COLUMN so the cost note beside `WST` above is
     a command rather than a transcript: `node tools/view.js scene <L> <cam>` prints these three. They
     answer "does the cap bind HERE" - `faceMulti` is the columns that pay a second face body, `faceCap`
     the ones that stopped because they ran out of slots, `faceMax` the worst column in the frame. Three
     compares on a column whose face bodies already cost hundreds of rows, and no threshold reads them. */
  MAP.faceMulti = 0; MAP.faceCap = 0; MAP.faceMax = 0; MAP.faceSkip = 0;
  const stepBase = 2 / BW;
  /* #989: the per-frame half of the along-face footprint ratio - see WTAX. g = |rdir . normal| * wK. */
  const wK = BW / (2 * (planeLen || 1e-9) * BH);
  const flR = S.flashCol[0] / 255, flG = S.flashCol[1] / 255, flB = S.flashCol[2] / 255;
  const flashK0 = flash;
  const dmax = GQ ? GQ.dmax : 13, dMask = DECAL_MASK, dGrid = DECAL_GRID;
  const mMask = DECOR_MASK, mGrid = DECOR_GRID;        // #400 authored wall decor; one byte test per column
  const shm = SHADOW ? SH_HEAD : null;                      // #178 contact shadow
  /* #466: the level's accent, resolved ONCE per frame beside the other level-authored surface terms. */
  const accC = MAP.accent || null;
  const accH = accC ? RISER_ACC_H : 0;
  /* #518: what a slab's DROP FACE wears. It was WT.CONCRETE for the reason #192 records - a riser must
     not wear the floor's texture, because a lip in the floor's own texture is a brighter patch of the
     same texture. That ruled out the floor and then stopped, so the face that caps a deck belonged to a
     third material whatever the room around it wears, which is the one surface #369's family rule
     (js/20_level.js) skips: THE STACK's walls are WT.SLAB and its drop faces were CONCRETE. A riser is
     a wall, so it now wears the level's PRIMARY wall family (MAP.wallFam), the family pickWallTex draws
     78% of the level's faces from. WT.CONCRETE stays the fallback for a MAP that authors no family -
     the empty-map stub at js/20_level.js:2667 - and a level whose wall IS CONCRETE is unchanged. */
  const riserTex = MAP.wallFam || WT.CONCRETE;
  for (let x = 0; x < BW; x++) {
    const cam = x * stepBase - 1;
    const rdx = dirX + planeX * cam, rdy = dirY + planeY * cam;
    let mx = camX | 0, my = camY | 0;
    const ddx = Math.abs(1 / (rdx || 1e-9)), ddy = Math.abs(1 / (rdy || 1e-9));
    let stepX, stepY, sdx, sdy, side = 0;
    if (rdx < 0) { stepX = -1; sdx = (camX - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - camX) * ddx; }
    if (rdy < 0) { stepY = -1; sdy = (camY - my) * ddy; } else { stepY = 1; sdy = (my + 1 - camY) * ddy; }
    let tv = 0, guard = 0, riser = 0, rz0 = 0, rz1 = 1, rzt = 1, rze = 0, rzf = 1, rzn = -1, stepFace = 0, railFace = 0, railBot = 0;
    let nSt = 0;                                  // #829: how many faces this column stopped at
    /* #466: the accent band for THIS column, as a screen row and its reciprocal. Both stay at the
       "no band" values on every wall face of a level that authors no accent, so such a pixel pays one
       `y <= accY` compare against -1 and nothing else. #669's wall-foot kerb is the SECOND band of the
       same column: `kerbOn` is 0 on a riser and on every level with no accent, so the kerb's rows cost
       a falsy test there and nothing else. */
    let accY = -1, accInv = 0, kerbY = 1e9, kerbInv = 0, kerbOn = 0;
    while (guard++ < 180) {
      let tX;
      if (sdx < sdy) { tX = sdx; sdx += ddx; mx += stepX; side = 0; } else { tX = sdy; sdy += ddy; my += stepY; side = 1; }
      /* #829 review: OFF THE GRID IS NOT A FACE. A recorded stop has to carry a CELL, because the body
         below forms `inIdx = my * N + mx` for its light and tint (and `dMask`/`mMask` below do the
         same): a cell index is ONE number, so a range check on the pair is a bounds check on the PAIR
         and not on the index. `mx === -1, my === 0` is index -1 -> undefined light -> NaN -> clampi ->
         a pure black face; `mx === N` is the next row's cell, so the face is lit by a room the ray
         never entered. That is the fault `AGENTS.md` prices twice, and the march turned it into a
         per-column hazard: on main this crossing could only ever be a column's FIRST stop (the next
         `break` was the same line), while past a lip the same ray keeps marching until it walks off the
         grid, so any pit or deck facing the edge put an off-map face behind the lip.
         So the march stops and records NOTHING. Nothing is left unanswered either: the ground pass
         already owns off-map pixels and answers them with its own far-field wash (#375/#385, which is
         what `gndOffMap` counts), and `if (nSt === 0) continue` below is the path a column that met
         nothing already takes. No shipped pixel moves: the border ring is a solid wall column on all
         four levels - measured 0 open border cells of the 100 / 124 / 140 / 76 cells in each level's
         border ring at the four `scene` seats, that being 4N-4 for the authored `size` 26 / 32 / 36 / 20
         (js/20_level.js:24,102,127,197) - so a ray stops at the border long before it can leave the
         grid, which is why the digests in `bands`, `cull` and `flatparity` hold across this fix. */
      if (mx < 0 || my < 0 || mx >= N || my >= N) break;
      tv = cellArr[my * N + mx];
      if (tv !== 0) { WSP[nSt] = side === 0 ? sdx - ddx : sdy - ddy; WTV[nSt] = tv; WSF[nSt] = 0; WSD[nSt * 3] = side; WSD[nSt * 3 + 1] = stepX; WSD[nSt * 3 + 2] = stepY; WMX[nSt] = mx; WMY[nSt] = my; nSt++; break; }
      /* #100: an air->air boundary with a step at it is a FACE. The height difference that makes
         canEnter refuse the move (js/20_level.js: `dq > 1` quantum, the same test that sets
         VB_BLOCK) used to be both intangible and invisible, because a face was only ever enumerated
         where the DDA stopped at a SOLID column and an air->air border never stops a ray at all:
         the step occluded nothing, so `zbuf` kept the far distance and geometry showed through it.
         Stopping here with the far cell as the "wall" cell makes the light, tint, mirroring and
         texture walk of this function correct unchanged. The SPAN is not: a solid column's face runs
         from the higher floor to the air side's ceiling, but an air->air boundary is the SIDE OF A
         FLOOR SLAB, so its face is the strip between the two floors, [min(floors), max(floors)].
         Two cases fall out of that and both are asserted by `view.js cull`: a one-unit step in a
         one-unit room collapses the far band to zero headroom and the strip fills the eye's whole
         band, so it reads as a wall and occludes everything (the bug #100 was filed for); and a pit
         gets the wall below its lip instead of a wall above it, so a body in the pit keeps showing
         its crown instead of vanishing. A riser is the exposed edge of a floor slab, so it wears a
         WALL material (#192): a lip that wears the floor texture is a brighter patch of the same
         texture, which is what `view.js bands` printed about generated content while the generator
         started authoring staircases.
         THE THRESHOLD IS ANY HEIGHT DIFFERENCE, not "a step too tall to climb" (#192). The generator
         authors every stair tread exactly one quantum from the last (js/20_level.js:459), so the old
         `|dq| > 1` test - copied from the VB_BLOCK rule that decides what `canEnter` refuses - drew
         no geometry at all along a flight: the tread boundaries were intangible, unpainted and, worse,
         unrecorded in `zbuf`, so a staircase was a hole in the depth buffer with a seam multiply
         painted over it. Blocking and drawing are different questions and only one of them is here:
         the byte that stops a ray stays `dq > 1` (js/20_level.js:162), so a one-quantum crossing is
         still walkable and still auto-stepped - the player walks up a face he can now also see.
         A ramp or a ladder link is the exception that must keep flying through: the crossing is a
         slope or a shaft, not a lip, and `view.js cull`'s ramp row is the only thing that exercises
         that clause. Flat levels never reach this test - MAP.steps is 0 - so a flat frame stays
         bit-identical. */
      if (doStep) {
        const d = side === 0 ? (stepX > 0 ? 0 : 2) : (stepY > 0 ? 1 : 3);
        /* The cell the ray came from, with BOTH axes tested before the index is used. `qy * N + qx`
           is a valid index when qy === -1 and qx > 0, and the cell it addresses is on the far side of
           the level: the first crossing of a ray that starts in a border cell read THAT column's floor
           as its neighbour's, which is the same fault `AGENTS.md` records twice for the light path.
           Out of the map there is no neighbouring column, so dq is 0 - no face, no crease. */
        const qx = mx - (side === 0 ? stepX : 0), qy = my - (side === 1 ? stepY : 0);
        const inb = qx >= 0 && qy >= 0 && qx < N && qy < N;
        const dq = inb ? fzs[my * N + mx] - fzs[qy * N + qx] : 0;
        const pi = qy * N + qx;
        /* #633: THIS IS THE DRAWN COLUMN, NOT A SECOND HEIGHT RULE. The clause used to be copied from
           the VB_BLOCK rule that decides what canEnter refuses, and a copy re-decides: it could only
           ever be as right as the blocker, and the two have different thresholds (#517). The stored
           VB_FACE bit - written by linkBoundaries from the boundary's stored kind, and cleared on every
           relink because it is derived - is the same answer in the one byte this loop already loads.
           Out of the map there is no neighbouring column and no nibble to read, so no face. */
        if (inb && (vbs[pi] & (VB_FACE << (d << 2)))) {
          const fhi = dq > 0 ? fzs[my * N + mx] : fzs[pi], flo = dq > 0 ? fzs[pi] : fzs[my * N + mx];
          /* A STOP is only a stop if the face has PIXELS here. The span is tested far below
             (`if (!(dz > 0) || ds > de) continue`), and that `continue` abandons the COLUMN: the
             column then keeps whatever castGround left in it, so a boundary whose projected face
             lands wholly off-frame swallowed every boundary behind it. Stand at the top of a
             staircase and every tread is nearer than the bottom edge of the frame at first - the
             march stopped at the first one, drew nothing, and the frame showed the floor of the
             cell BEYOND the stair solving through the stair's own volume, which is the "stairs do
             not render, weird warped view" report (#515). Marching on to the nearest boundary whose
             face actually covers rows [0, BH-1] is the same rule the span test applies, applied
             where it can still change the answer. A face that covers no pixel cannot occlude one,
             so nothing is lost: the zbuf this stop used to write had no pixel to write it into.
             The material is main's (#518): the face this stop now actually PAINTS wears the level's
             primary wall family, not CONCRETE - the two changes land on the same pixels, and the
             picture this branch is about is a stair face in the room's own stone. */
          const rp = (side === 0 ? sdx - ddx : sdy - ddy), rh = BH / (rp > 1e-4 ? rp : 1e-4);
          const ry1 = fhi * ZQ, ry0 = flo * ZQ;
          /* #421 THE GUARD IS DERIVED FROM THE STORED KIND, NOT FROM A HEIGHT TEST. `EK_RAIL` says the
             level put a guard at this edge and `canEnter` refuses the crossing, so the DRAWN top of the
             face is the deck line plus `GUARD_Z` - the barrier the player is stopped by is on screen.
             The kind is read in BOTH directions of the crossing, because a guard belongs to the boundary
             and not to which way the ray is travelling: `linkBoundaries` stores it on the deck cell's
             own directed boundary (js/20_level.js:887), so the near-side read is `ek[pi][d]` and the
             far-side read is `ek[far][d^2]`. Reading one direction only would make the guard vanish the
             moment the eye stands on the low side of it, which is the frame #421 is filed from.
             It is CAPPED by the ceiling over the deck it stands on: a guard cannot poke through a roof,
             and where the deck has less headroom than the guard the face keeps its old top. The cap is
             read through `MAP.ceilPlane`, the same derived array the wall span uses, so a relinked grid
             cannot leave the guard out of date, and it is clamped to `ry1` so a deck with no headroom at
             all draws the face it drew before. Nothing else about the face moves: `rz1` stays the deck
             line, so the seam crease, the #466 lip band and the nosing all stay anchored where they are
             today and only the face's own SPAN grows. */
          let ryG = ry1, railStop = 0, railLine = 0;
          if (eka && (eka[(pi << 2) + d] === EK_RAIL || eka[((my * N + mx) << 2) + (d ^ 2)] === EK_RAIL)) {
            /* BOTH axes before the index, as everywhere else here: `gy * MW + gx` with one axis at -1 is
               a valid index into the row above, and the deck of a guard at the level's edge would read
               some other cell's ceiling and be capped by it. Out of the map there is no roof to cap by. */
            railStop = 1;
            const gx = dq > 0 ? mx : qx, gy = dq > 0 ? my : qy;
            /* #1053 THE TOP RUNS WITH THE RUN. A railing is one line, so its drawn top is solved from the
               line the guard itself describes, not from the floor of whichever cell the eye happens to be
               level with. The run is the consecutive set of cells that carry the SAME stored `EK_RAIL` on
               the SAME outward boundary, walked along the axis parallel to the boundary - the kind is the
               only thing that stops the walk, so a rail beside flat deck walks a flat run and comes back
               level, and a rail along a climb walks the treads and comes back straight. The two end cells'
               floors then interpolate at the crossing point's position along the run: a monotone flight
               reproduces its own tread line exactly (one `ZQ` per tread, at the tread centres), so this is
               not a new slope, a ramp or a height rule - it is the deck this guard already stands on, read
               at the point the ray crosses instead of at the cell's centre. Single-cell runs and flat runs
               take the same arithmetic and return `ry1` unchanged, which is why a deck edge that is not
               beside a climb draws exactly what it drew before. */
            railLine = ry1;
            if (RAIL_RUN && !MAP.railStepArm) {
              const gdir = dq > 0 ? (d ^ 2) : d;                 // the deck cell's OWN outward boundary
              const ax = (d === 1 || d === 3) ? 1 : 0, ay = 1 - ax;   // the axis parallel to the boundary
              let bx = gx, by = gy, fx = 0, tx = gx, ty2 = gy, fb = 0;
              for (let s = 0; s < 24; s++) {                      // walk the run backwards
                const nx = bx - ax, ny = by - ay;
                if (nx < 0 || ny < 0 || nx >= N || ny >= N) break;
                const ni = ny * N + nx;
                if (cellArr[ni] || eka[(ni << 2) + gdir] !== EK_RAIL) break;
                bx = nx; by = ny;
              }
              for (let s = 0; s < 24; s++) {                      // ...and forwards
                const nx = tx + ax, ny = ty2 + ay;
                if (nx < 0 || ny < 0 || nx >= N || ny >= N) break;
                const ni = ny * N + nx;
                if (cellArr[ni] || eka[(ni << 2) + gdir] !== EK_RAIL) break;
                tx = nx; ty2 = ny;
              }
              fx = fzs[by * N + bx]; fb = fzs[ty2 * N + tx];
              const ca = (ax ? bx : by) + 0.5, cb = (ax ? tx : ty2) + 0.5;
              const wp = side === 0 ? camY + rdy * rp : camX + rdx * rp;   // crossing point, along the run
              const tt = cb > ca ? (wp - ca) / (cb - ca) : 0.5;
              railLine = (fx + (fb - fx) * (tt < 0 ? 0 : tt > 1 ? 1 : tt)) * ZQ;
              if (railLine < ry0) railLine = ry0;                 // never below the slab's own far floor
            }
            ryG = railLine + GUARD_Z;
            if (gx >= 0 && gy >= 0 && gx < N && gy < N) {
              const cdeck = cp[gy * N + gx];                  // the roof over the deck the guard stands on
              if (cdeck < ryG) ryG = cdeck < ry1 ? ry1 : cdeck;
            }
          }
          if (horizon + (eyeZ - ryG) * rh > BH - 1) continue;
          /* #829 DECISION: A FACE A NEARER RECORDED FACE OWNS EVERY ROW OF IS NOT A STOP EITHER. The
             clause above is #515's rule at the FRAME's bottom edge. Its second half is the column's own
             edges: on a step-dense column the 2nd, 3rd and later lips project into rows the FIRST lip
             already owns, and each of those faces still spends a WST slot. That is what the cap pays for
             on RING TRANSPORT (`scene 1 0`: 601 of 601 columns record more than one face, and faces past
             the fourth there deliver 0 px), and it is why ABATOIR's pit columns ran out of slots before
             the wall behind the pit was reached. The candidate's predicted span is the pair the face body
             solves below, so this is the face body's own per-row question asked once per stop; when it is
             covered the march continues and NO slot is taken, so nothing is set up and nothing is painted
             - which is why the test takes cost off the dense seats instead of adding it. Nothing shipped
             is lost: that face would have been painted first and then painted over by the nearer faces
             that own the rows (`zguard` refuses the rows `zbuf` already answers nearer).
             THE #517 YIELD CLIP IS APPLIED HERE TOO, AND IT IS NOT A DETAIL. A face whose span the clip
             empties still paints its CREASE (#518: the row is yielded, the mark is not), so such a face
             is not free to drop - measured: leaving the clip out of this test moved 60 px at `scene 0 0`
             and 188 at `scene 0 1`, ARCHIVE's dealt cameras, where nothing else in this change does. With
             the clip applied an emptied span fails `cS <= cE` below and the face is recorded as before. */
          const yT = horizon + (eyeZ - ryG) * rh;
          let cS = 0, cE = -1;
          if (nSt) {
            const yB = horizon + (eyeZ - ry0) * rh, rznear = fzs[pi] * ZQ;
            cS = yT > 0 ? Math.ceil(yT) : 0;
            cE = yB < BH - 1 ? Math.floor(yB) : BH - 1;
            if (rznear < eyeZ) { const yN = horizon + (eyeZ - rznear) * rh; if (yN < cE) cE = Math.floor(yN); }
            let row = cS, hop = 0;
            while (row <= cE && hop++ < nSt) {
              let past = row - 1;
              for (let k = 0; k < nSt; k++) if (WDS[k] <= row && WDE[k] > past) past = WDE[k];
              if (past < row) break;                      // a row no nearer face owns: this face owns it
              row = past + 1;
            }
            if (cS <= cE && row > cE) { MAP.faceSkip++; continue; }   // marched past; it takes no slot
          }
          /* #829 review: THE CENSUS COUNTS COLUMNS, AND MUST KEEP DOING SO. `MAP.riserStops` is printed
             as `riserStops N/BW` (`tools/view.js`'s pit-lip and stair rows) and as "N rays stopped at a
             riser": a denominator of BW means at most one per column. A march that records up to WST
             faces per column made it a FACE count, which is how a run printed 1488 of 601 and 796 of
             601 - a census larger than its own denominator. `riser` is this column's own flag and is 0
             until the first riser stop, so one compare keeps the count what the prose says it is. Face
             counts are a separate census and `view.js scene` prints them: `MAP.faceMulti`, `MAP.faceCap`
             and `MAP.faceMax`, counted once per column beside this one. */
          if (!riser) MAP.riserStops++;            // once per COLUMN that stopped at a riser
          riser = 1; rz0 = ry0; rz1 = ry1; rzn = fzs[pi] * ZQ; tv = riserTex;   // #518: the level's family, not CONCRETE
          /* #515: a STEP face gets the orientation term below. The kind is READ, not re-derived from the
             height difference - the same rule #633 installed for draw-vs-block, and for the same reason:
             a copy of the height test would be a second answer. `pi` is the cell the ray CAME FROM and `d`
             the way it was travelling, which is exactly how linkBoundaries indexes `ek`. */
          stepFace = eka && eka[(pi << 2) + d] === EK_STEP ? 1 : 0;
          /* rze/rzf are the same two floors sorted by WHICH SIDE THE RAY CAME FROM rather than by
             height - the crease belongs at the lip the player is standing at, and on a step down
             that is the higher of the two (#195). rz0/rz1 keep sorting by height: the face's span
             and its texture do not care which side the eye is on. */
          rze = (dq > 0 ? flo : fhi) * ZQ; rzf = (dq > 0 ? fhi : flo) * ZQ;
          WSP[nSt] = rp; WTV[nSt] = riserTex; WSD[nSt * 3] = side; WSD[nSt * 3 + 1] = stepX; WSD[nSt * 3 + 2] = stepY;
          /* #1053 REWORK: the cell of THIS face, recorded again. The line was dropped when the face setup
             was rewritten, and `mx`/`my` are read back out of these arrays at the head of every face body
             (line ~5230) and index every light term the body computes - `lit = lm[my*N+mx]`, the tint, the
             contact shadow. A riser face with no recorded cell therefore painted with whatever cell the
             previous COLUMN left in that slot. That, not the see-through band, is the 13-luma drop review
             measured at the tread seat (frame mean 51.6 -> 38.8, far-edge band under luma 25 2.22 % ->
             36.66 %), and it is why arming `MAP.railStepArm` moved the same frame by 0.3: the bug is in the
             setup line the arm has nothing to do with. Restoring the write is the whole of the fix. */
          WMX[nSt] = mx; WMY[nSt] = my;
          WZ0[nSt] = rz0; WZ1[nSt] = rz1; WZT[nSt] = ryG; WZE[nSt] = rze; WZF[nSt] = rzf; WZN[nSt] = rzn;
          WRB[nSt] = railStop ? railLine : 0;      // #1053: the deck the railing stands ON (the run's line)
          /* The rows this face owns. For a column's FIRST face no test ran above, so the span is solved
             here; the yield clip is not applied, because a first face has no nearer face to yield to. */
          WDS[nSt] = nSt ? cS : (yT > 0 ? Math.ceil(yT) : 0);
          WDE[nSt] = nSt ? cE : Math.min(BH - 1, Math.floor(horizon + (eyeZ - ry0) * rh));
          WSF[nSt] = 1 | (stepFace << 1) | (railStop << 2); nSt++;
          /* #829: THE LIP IS A FACE, NOT THE END OF THE COLUMN. `break` here is the line that made
             everything past a pit or a raised deck disappear: the face a lip paints is the strip
             between two floors, so the rows above it (or below it, down a pit) belong to whatever the
             ray meets FURTHER along, and with the march ended they kept the ground pass's farther
             answer - or `zbuf`'s Infinity, which is the condition a body's own depth test walks
             straight through, so the frame shows a corridor with an enemy in it where the level has a
             wall. `docs/VERTICALITY.md` already says what a CLIFF is supposed to show: "the deck's own
             lip AND whatever is beyond it". Nothing implemented the second half.
             Marching on costs one more stop of setup per lip and is bounded twice: WST faces per
             column, and the march's own 180-crossing guard. A stair is the case that benefits most
             and pays most - every tread is a face - so it is where the cap is felt, and where #515's
             "the deck beyond the stair solves through" comes from in the first place. */
          if (nSt >= WST) break;
          continue;
        }
      }
    }
    if (nSt === 0) continue;                       // the march met nothing it could draw
    if (nSt > 1) MAP.faceMulti++;
    if (nSt >= WST) MAP.faceCap++;
    if (nSt > MAP.faceMax) MAP.faceMax = nSt;
    /* #829: PAINT THE COLUMN FAR TO NEAR. Every face the march recorded gets its own span painted,
       and because the nearer face is painted LAST it wins every row the two share - which is the same
       per-pixel nearest-wins rule the rest of the frame runs on, arrived at without a second depth
       test. A flat level records one stop, this loop runs once, and the column is the column it was. */
    for (let si = nSt - 1; si >= 0; si--) {
      riser = WSF[si] & 1; stepFace = WSF[si] >> 1 & 1; railFace = WSF[si] >> 2;
      railBot = WRB[si];                                     // #1053: 0 unless this face carries a railing
      tv = WTV[si]; side = WSD[si * 3]; stepX = WSD[si * 3 + 1]; stepY = WSD[si * 3 + 2];
      mx = WMX[si]; my = WMY[si];
      rz0 = WZ0[si]; rz1 = WZ1[si]; rzt = WZT[si]; rze = WZE[si]; rzf = WZF[si]; rzn = WZN[si];
      accY = -1; accInv = 0; kerbY = 1e9; kerbInv = 0; kerbOn = 0;
      /* #829: A FACE THAT IS NOT THE NEAREST ONE NEVER OVERPAINTS A NEARER SURFACE. The loop paints far
         to near so the nearest face wins each row outright, but a far face's span can also reach rows
         the ground pass already answered honestly - the deck you are standing on, the ceiling above it -
         and painting those at the far face's distance is the phantom #518 names, arriving from the other
         direction. `zbuf` at this point is exactly the answer to "who owns this pixel", so the test is
         one read and one compare, and it is dead on every column with one stop: flat levels and the
         whole of the first face are byte-identical. */
      const zguard = si ? 1 : 0;
      let perp = WSP[si];
      if (!(perp > 0.0001)) perp = 0.0001;
      if (perp > FARB * 3) continue;
      /* A riser is a VERTICAL face, so it wears the same lookup every other face wears (#192). It wore
         MAP.floorTex on the argument that WTEX.CONCRETE is in no level's palette and read ~+8 raster
         brighter than a flat level at an identical lightmap - true, and bought with the wrong thing: a
         lip in the floor's own texture is a brighter patch of the same texture, which is exactly what
         `view.js bands` reported about generated content once the generator authored stairs (#192's
         "stairs/pits/decks render as voids": the geometry was there, the MATERIAL said floor). The
         brightness question is a palette question, answered below by the face's own shading, not by
         painting walls with floor. Dead on flat levels, so nothing shipped moves. */
      const tex = WALLS[(tv - 1) % WALLS.length];
      if (!tex) continue;
      let wallX = side === 0 ? camY + perp * rdy : camX + perp * rdx;
      wallX -= Math.floor(wallX);
      const fog = fogAt(perp), inv = 1 - fog, fR = fcR * fog, fG = fcG * fog, fB = fcB * fog;
      const hpx = BH / perp;                                    // screen px per world unit at this depth
      /* #989: the footprint ALONG THE FACE, in the same units as the one `hpx` gives.
         A face's own axes are metres per screen ROW (that is `hpx`) and metres per screen COLUMN walked
         along the sheet. For an axis-aligned grid the second one solves in closed form: the hit is
         `cam + rdir*perp` with `rdir = dir + plane*cam`, `perp` is the distance ALONG `dir` (because
         `dir . rdir = 1`), and the face coordinate is `cam.(normal axis) + perp * rdir.(tangent axis)`, so
            ds/dcam = perp * |plane| / |rdir . normal|
         and one screen column is `dcam = stepBase`. Dividing that by the metres-per-ROW the same pixel
         covers cancels `perp` and the sheet's own texel density, leaving the ONE dimensionless number
            g = |rdir . normal| * BW / (2 * |plane| * BH)
         - g >= 1 says the row axis is the long one, which is what the old selection already priced, so
         the face is untouched; g < 1 says the fetch oversamples along the sheet by 1/g and must go deeper
         by that much. Note what is NOT in it: distance, cell, texture, mirroring. It is an angle.
         The two terms share `g` on purpose - the level choice and the fetch have to agree about how wide
         the pixel is, or the pair filters a footprint the selection did not pay for. */
      let spanPx = hpx, wG = 1;
      if (WTAX) {
        const wdn = side === 0 ? rdx : rdy;                     // rdir's component along the face NORMAL
        wG = (wdn < 0 ? -wdn : wdn) * wK;
        if (wG < 1) { const wg = wG < WTAXMIN ? WTAXMIN : wG; spanPx = hpx * wg; }
      }
      let mk = spanPx < tex.h * 0.6 ? (spanPx < tex.h * 0.3 ? (spanPx < tex.h * 0.15 ? 3 : 2) : 1) : 0;
      /* #1042: the along-face axis, in texels of THIS sheet per screen column, and the mip it needs.
         `wG` is unclamped here on purpose - the floor exists to stop the LADDER walking off the end of
         the sheet on a face that is nearly parallel to the ray, but the fetch still walks the real
         strip, and it is exactly those faces that comb. The depth is capped by the chain itself. */
      if (WTAXW && wG < 1) {
        const aT = tex.h / (hpx * wG);
        if (aT > 1) { let d = Math.ceil(Math.log2(aT)); const cap = tex.mips.length - 1; if (d > cap) d = cap; if (d > mk) mk = d; }
      }
      const m = tex.mips[Math.min(mk, tex.mips.length - 1)];
      /* Crossfade into the next mip instead of switching at a threshold, so the mip
       * boundary stops being a visible seam at grazing angles. */
      let m2 = null, wMix = 0;
      if (G_TRI && mk + 1 < tex.mips.length) {
        const lvl = Math.max(0, Math.log2(tex.h * 0.62 / Math.max(spanPx, 0.0001)));
        const fr = lvl - Math.floor(lvl);
        if (fr > 0.55) { m2 = tex.mips[Math.min(mk + 1, tex.mips.length - 1)]; wMix = (fr - 0.55) / 0.45 * 0.85; }
      }
      const grit = G_GRIT * Math.max(0, Math.min(1, 1.35 - perp * 0.11));
      const mw = m.w, mh = m.h, td = m.data, maskX = mw - 1, maskY = mh - 1;
      const mir = (hash2(mx, my) * 2) | 0;
      let u = wallX * mw;
      if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) u = mw - u;
      if (mir & 1) u = mw - u;
      /* u is constant down the column, so the horizontal texel pair and its weights are solved once
         per ray: that is the part a per-pixel fetch was recomputing. The neighbour wraps with &mask
         instead of comparing to the width, which is the same answer only while every mip width is a
         power of two (T2 = 128 halved to 8). The BASE index is left unmasked so an exact texel
         boundary still reads the texel it always read.
         #989: THE SEPARATION IS THE FOOTPRINT. A pixel on a face seen at a grazing angle covers `T`
         texels ALONG the sheet, where T is the row footprint the mip was chosen on divided by `g`, the
         same number that deepened the mip. The shipped pair sits one texel apart whatever T is, so on
         those pixels the fetch averages a span a fraction of the pixel and the rest of the strip is
         read by whichever of the two taps fell in it - the comb, one bright string per texel the column
         walks. Now the two taps straddle the sample point by T texels and the weight is the fractional
         place the point holds between them, which is the ground pass's axial pair (GNDAX, #19 take
         fourteen) in the only axis a wall face has. It costs NO extra load: the pair is the same two
         texels the fetch already took, further apart, and the row axis is unchanged. With T <= 1 the
         separation is 1 and the three expressions below are the shipped ones bit for bit, so every
         face-on wall of every level - and every wall of a flat level - draws identical bytes.
         ROUNDS, does not truncate (the ground's lesson: a truncated start is the offset for the whole
         row, and a pair that reads the same texel twice filters nothing), and is capped at half the
         sheet: past that the two taps read the same strip from opposite sides. */
      let ux = u | 0, fx = u - ux, ux1 = (ux + 1) & maskX, wsep = 1;
      if (WTAX) {
        const wT = mh / (hpx * wG);                            // texels of THIS mip per screen column
        let ws = wT > mw * 0.5 ? mw >> 1 : (wT + 0.5) | 0;
        if (ws > 1) {
          wsep = ws; if (wsep > mw >> 1) wsep = mw >> 1;
          const ib = Math.floor(u - (wsep - 1) * 0.5);
          ux = ib & maskX; ux1 = (ib + wsep) & maskX;
          fx = (u - ib) / wsep; if (fx > 1) fx = 1; else if (fx < 0) fx = 0;
        }
      }
      const rfx = 1 - fx;
      let mw2 = 0, maskY2 = 0, td2 = null, s2 = 0, ux2 = 0, ux2b = 0, fx2 = 0, rfx2 = 0;
      if (m2) {
        s2 = m2.w / mw; mw2 = m2.w; maskY2 = m2.h - 1; td2 = m2.data;
        /* #989: the crossfade's copy of the same pair, in the coarser sheet's texels. */
        const u2 = u * s2;
        if (wsep > 1) {
          let ws2 = (wsep * s2 + 0.5) | 0; if (ws2 < 1) ws2 = 1; else if (ws2 > mw2 >> 1) ws2 = mw2 >> 1;
          const ib2 = Math.floor(u2 - (ws2 - 1) * 0.5);
          ux2 = ib2 & (mw2 - 1); ux2b = (ib2 + ws2) & (mw2 - 1);
          fx2 = (u2 - ib2) / ws2; if (fx2 > 1) fx2 = 1; else if (fx2 < 0) fx2 = 0; rfx2 = 1 - fx2;
        } else { ux2 = u2 | 0; fx2 = u2 - ux2; rfx2 = 1 - fx2; ux2b = (ux2 + 1) & (mw2 - 1); }
      }

      /* light on the face: lightmap in the wall cell + lightmap one step out along the normal */
      const nx = side === 0 ? -stepX : 0, ny = side === 1 ? -stepY : 0;
      const inIdx = my * N + mx;
      const lit = lm ? lm[inIdx] : 0.4;
      const litFront = lm ? cellLightAt(mx + 0.5 + nx * 0.6, my + 0.5 + ny * 0.6) : 0;
      const lt = cellTint(inIdx);
      const fall = Math.exp(-perp * 0.16);
      const fk = flashK0 * Math.exp(-perp * 0.30);
      let li = (Math.max(lit, litFront * 0.85) * fall + AMB + (riser ? 0 : WALLB)) * (side === 1 ? 0.78 : 1);
      /* #515: the step face's orientation term, and it is on the WHOLE of the face's light, ambient included.
         It is not on the lamp half alone because that would be dead where the defect is: THE STACK authors
         `lamps: 0`, so at the judgement frame the deck's luma IS its ambient plus its bias and a multiply on
         the lamp term moves nothing. The claim being made is about the field, not about a lamp - a surface
         that stands in the field rather than facing it catches less of it, whatever the field is made of. */
      if (stepFace) li *= STEP_LT;
      if (li > 1) li = 1;
      const lr = AMB + (li * lt[0] + fk * flR) * 1.05, lg = AMB + (li * lt[1] + fk * flG) * 1.05, lb = AMB + (li * lt[2] + fk * flB) * 1.05;

      /* The face's real span: it starts being material at the higher of the two floors and runs
         up to the ceiling plane of the air side, (ox,oy). Flat, z0 = 0 and z1 = 1, which makes
         y0/y1 the two expressions this function used to contain, bit for bit. */
      const ox = mx + nx, oy = my + ny;
      const fd = side === 0 ? (nx > 0 ? 0 : 2) : (ny > 0 ? 1 : 3);
      /* z1 is the ground pass's plane, read from the same derived array: two sources of truth made a
         forgotten linkBoundaries() a seam between the passes instead of a failure. Both axes tested
         before the index, and out of map keeps ceilAt's own answer for the void, which is 1. */
      /* #421: a guarded edge's span top is `rzt`, the deck line plus its guard; every other face keeps
         the top it had. `rz1` below and beside this line still means the higher FLOOR, which is what the
         crease, the lip band and the nosing are anchored on. */
      const outdoorFace = !riser && ox >= 0 && oy >= 0 && ox < N && oy < N && MAP.outdoor && MAP.outdoor[oy * N + ox];
      const z0 = riser ? rz0 : faceZ0(ox, oy, fd);
      const z1 = riser ? rzt : outdoorFace ? Math.min(z0 + 1.25, eyeZ + 0.35) : (ox >= 0 && oy >= 0 && ox < N && oy < N ? cp[oy * N + ox] : 1);
      const dz = z1 - z0;
      let y0 = horizon + (eyeZ - z1) * hpx, y1 = horizon + (eyeZ - z0) * hpx;
      let ds = Math.max(0, Math.ceil(y0));
      /* #517: A SLAB SIDE YIELDS TO THE TOP SURFACE OF ITS OWN SLAB. A wall face is always nearer than
         the ground behind it, which is why this loop carried no nearer-ground test at all - and for a
         wall that premise holds. A riser seen from ABOVE is the one case where it does not: the face's
         span runs from the higher floor DOWN to the lower one, so every row below the lip's own row is
         also a row where the floor the eye stands on (the slab's top surface, at `rzn`, the near cell's
         floor) solves NEARER than `perp`. Painting the face there drew the far deck's edge a metre and a
         half out, flat, on top of the band you are standing on, which is why the platform's extent - the
         thing you need in order to know what you can shoot over and where you fall - was not on screen
         (issue #517, the from-above half of #421).
         The clip is the row where the near slab's own top surface solves at THIS perpendicular distance,
         which is monotone in y, so one scalar truncation is exactly the per-face-row depth test and costs
         one compare per column. It is a no-op for a step UP (`rzn === rz0`, so the row is y1 itself,
         which `de` already takes) and for every flat level (`MAP.steps` is 0, so no riser column exists),
         and it cannot fire when the near floor is at or above the eye - that plane never solves below the
         horizon, and clipping there would eat the soffit #421 is about. Nothing is blocked: a `dq === 1`
         crossing stays walkable (#100); only the pixels change. */
      let de = Math.min(BH - 1, Math.floor(y1));
      let yieldFace = 0;                              // #518: 1 when the near deck owns every row of this face
      if (riser && rzn < eyeZ) {
        const yN = horizon + (eyeZ - rzn) * hpx;             // the near slab's top surface at this perp
        if (yN < de) de = Math.floor(yN);
        /* THE LIP'S OWN ROW IS NEVER OCCLUDED - IT IS THE LIP. On a step DOWN the slab side's TOP is the
           near floor (`rzn === rz1`), so `yN` lands on the face's FIRST row `y0` and `floor(yN)` sits a row
           ABOVE it: without this clamp `ds > de` and the `continue` below abandons the whole face, which
           takes the drop face out of the frame wherever it is seen from above. That is the same sentence as
           #517's, reached from the other side: the deck under the player's feet is honest, and the place
           where it stops is invisible again - the platform's extent is not on screen, the crease and the
           seam band have no face to sit on, and `view.js bands` prints 0 of 300 lip columns with 0 %
           contrast (measured at 1268b5c; main 299 of 300 and 78 %).
           The row the near deck genuinely occludes are those BELOW the lip's row: a ray arriving at one of
           them hits the plane `rzn` at a distance nearer than `perp`, so it never reaches the slab side at
           all. The lip's own row is the boundary between the two - the one row the wall pass still answers
           for, and the row the player reads as the edge. Clamping to `ds` keeps exactly that row and no
           more, so the phantom drop stays down while the lip stays an object. On a step UP and on flat
           levels `yN >= de` already, so this clamp runs no arithmetic and those frames stay bit-identical.
           The row kept is `floor(yN)`, not `ds`. On a step down `ds === ceil(yN)` is the DECK'S OWN first
           solve row, and the ground pass must own it: `view.js cull`'s band row pins every row from there
           down to the deck's per-row solve, which is the continuity claim #517 is about (measured: clamping
           to `ds` instead puts perp back in that row and prints `CULL 8 FAILURES` on the two rows the ruling
           re-keyed). `floor(yN)` is the one row that STRADDLES the boundary - the pixel the lip actually
           lands in - and it sits one row above every row the deck answers for, so the deck stays
           continuous right up to the lip and the lip stays an object the wall pass answers for. */
        /* The kept row is CLAMPED INTO THE SCREEN. `yN` is a plane solve, not a row: when the lip itself
           is above the top of the frame - the case `horizon` reaches by poking `P.z` down a metre, and in
           play a crouch under a slab - `floor(yN)` is NEGATIVE, and taking `ds` there hands the row loop a
           negative first row. The loop indexes `zbuf`/`px` at that row and its `y <= accY` test is true for
           every column of a level that authors no accent (`accY` stays -1), so the first such column throws
           inside `castWalls` (`view.js horizon` crashed at `accC[0]`, exit 1, at this branch's head; main
           cannot reach it because `ds` was `max(0, ceil(y0))` and nothing else ever moved it). A negative
           kept row means the lip is off the top of the frame, so EVERY visible row is under it and owned by
           the near deck: there is no face to draw and no row to keep, which is what `continue` says. */
        /* #518 THE STRADDLE ROW GOES TO THE GROUND PASS. The clause this replaces kept exactly one row -
           `floor(yN)`, the pixel the lip lands in - and painted it with `perp`, the boundary's own
           perpendicular distance. That row is one row ABOVE the deck's first solve row, i.e. in the band
           where the eye's plane answers BEYOND the deck's own edge, so no ray arriving there is in the
           face at all: the honest surface is whatever the far side carries, at its own distance. Keeping
           it cost two things - the picture drew a face where no ray reaches, and `zbuf` claimed `perp`,
           a distance nearer than the arrival, which is what `drawBillboard`'s cull reads
           (`zbuf[yoff + x] < tY`), so a body standing just past the lip lost that one scan-line. Both
           are the depth half of #518, not a look argument.
           The row is therefore yielded: an EMPTY span (`de = ds - 1`), so every `for (y = ds; y <= de)`
           loop in this body - the face rows, the transient splats, the authored fixtures, the ceiling
           corner's mean - runs zero times and writes nothing, and the ground pass's own answer for the
           row stands. What must NOT go with it is the seam: the eye-side crease is the mark that makes
           the edge an object, it is anchored on the DECK's own row (`yA = yc(rze)`) and runs DOWN into
           rows the deck honestly owns, so it is independent of whether the wall pass drew a face. Hence
           `yieldFace` on the span guard: the only reason `ds > de` used to abandon the column. On a step
           UP and on flat levels `yN >= de` already, so neither the yield nor the flag runs any
           arithmetic there and those frames stay bit-identical. */
        /* #517 THE YIELD IS GEOMETRY, NOT A TREAD FLAG. The two clauses this replaces yielded the straddle
           row when the crossing was an authored `EK_STEP` tread one quantum high, and KEPT it for every
           other step down. That difference was never geometry: the occlusion the yield rests on - a ray
           arriving under the lip's row meets the deck under the eye first, so it never reaches the slab
           side - holds for a step down of ANY rise, tread or not, authored stair or a one-cell drop into a
           pit. Keeping the row for the taller drops is the phantom #517 poses a camera at: `POSE=1
           node tools/view.js heights` poseC stands on a band three quanta above the deck below, reads
           1.50 m of picture at a row whose ray arrives at 4.53 m, names that pixel's last writer a
           wall/riser pixel, and `drawBillboard`'s cull reads the same stored `perp` out of `zbuf` and drops
           one scan-line of a body standing just past the lip. So the rise test and the kind test are gone:
           EVERY step down yields its straddle row, and the seam call below paints the mark the player reads
           in rows the deck honestly owns. A step UP and a flat level take the same single branch with the
           same `yN >= de` already true, so `de < ds` is false there, no arithmetic runs and those frames
           stay bit-identical. The negative-kept-row guard is kept for every step down: a lip off the top of
           the frame has no visible face and no seam row, which is what `continue` says. */
        if (de < ds) { const yK = Math.floor(yN); if (yK < 0) continue; ds = Math.min(ds, yK); de = ds - 1; yieldFace = 1; }
      }
      /* #518 THE ROW IS YIELDED, THE MARK IS NOT. An empty span used to fall through the guard below and
         abandon the column with it, and that took the seam with it: the eye-side crease is anchored on the
         DECK's own row (`yc(rze)`) and runs into rows the deck honestly owns, so it never needed the face
         pixel - it was only ever reaching it through this branch. Called here, BEFORE the guard, and with
         main's three terms and arguments unchanged, the crease keeps painting and no pixel of the yielded
         row is written: no colour, and no `zbuf = perp`, which is the depth half of the issue. */
      if (yieldFace) {
        if (riser && SEAM) {
          const seamLit = li - AMB;
          seamCrease(x, perp, rze, rzf, -SEAMD, rzf > rze ? -1 : 1, seamLit, undefined, zguard);
          if (rze !== rz0) seamCrease(x, perp, rz0, rz1, -SEAMD, -1, seamLit, de, zguard);
          seamCrease(x, perp, rz1, rz0, SEAMU, -1, seamLit, undefined, zguard);
        }
        continue;
      }
      if (!(dz > 0) || ds > de) continue;                    // no face here to draw
      const tstep = mh * dz / (y1 - y0);                     // tiles per world unit, not per face
      /* #466: where the painted lip ends on this column. rz1 is the TOP of the slab side (the higher of
         the two floors), so the band is the strip [rz1 - accH, rz1] and its lower edge is the screen row
         y0 + accH * hpx. `accInv` is the reciprocal of the feather's height in rows, so the top of the
         band saturates and only the bottom `RISER_ACC_F` of it ramps - a paint line, not a gradient. */
      if (riser && accC) {
        /* #669 REWORK: THE CREASE OWNS THE ROWS IT PAINTS. The accent's lip band runs DOWN from `y0`,
           the top of the slab side, for RISER_ACC_H metres - and on a step DOWN that top IS the lip the
           eye stands at (`rze === rz1`), which is also the anchor row of the eye-side seam crease, whose
           band runs down from the same row for min(half the projected riser, SEAMW metres). The two terms
           were therefore painting the SAME rows: the accent lerped the albedo toward the level's accent
           colour and the crease then multiplied the result, so the crease's own darkening was priced off
           a base the accent had raised. Measured on ABATOIR's walk-lip frame, `view.js bands`' band row
           fell 49 % -> 41 % (13.5 px-lum off a floor at 33 against 14.0 off 29) with the accent authored
           and 49 % with the lip band disabled - the wall-foot kerb is not involved (identical numbers
           with it disabled). A lip the player is standing at is read from the crease, not from the paint,
           so the crease wins the rows it paints: the band is armed only where it starts BELOW this
           column's crease band. On a step UP that is `y0` unchanged (`dir < 0`, the band runs up from the
           FAR floor's row, and at these spans the two do not meet), so every up-lip frame - including
           every `face` lip frame on all four levels - is bit-identical, and on a step DOWN #517 has
           already given every row under the lip's own row to the deck, so there is no accent pixel to
           lose: with RISER_ACC_H 0.12 against a crease band of at least 0.125 m (half of one quantum),
           `ay > yb` is false for every authored span and the band simply does not arm. The accent's
           legibility at a step down is then the crease's own, plus the wall-foot kerb on the faces that
           do present rows, which is the mark #669 is about. */
        const ay = y0 + accH * hpx;
        const yb = rzf > rze ? y0 : y0 + Math.min((y1 - y0) * 0.5, hpx * SEAMW);
        if (ay > ds && ay > yb) { accY = ay; accInv = 1 / (accH * hpx * RISER_ACC_F); }
      } else if (accC) {
        /* #669: the kerb. y1 is the row of the face's own FLOOR (z0), so the band is the strip
           [y1 - accB*hpx, y1] and its TOP edge - the paint line - is the row `kerbY`; the weight ramps to
           1 going DOWN, so the paint is solid against the deck and fades up the wall. Clamped to the face
           by `de`, which is already the screen-clamped last row. */
        const ky = y1 - RISER_ACC_B * hpx;
        if (ky < de) { kerbOn = 1; kerbY = ky; kerbInv = 1 / (RISER_ACC_B * hpx * RISER_ACC_F); }
      }
      /* #421: where the edge nosing ends on this column, in the same shape as `accY` above - a row to
         compare against, -1 for "no band", and the loop pays one compare per pixel either way. The band is
         the strip [rz1 - LIP_H, rz1] i.e. rows [y0, y0 + LIP_H*hpx]; `rz1` is the TOP of the slab side and on
         a step UP that is the FAR floor, the deck's own level, so the band sits under the lip you could walk
         off and not on the crease #517 gave the near deck. Clamped to `de`, so a face whose visible sliver is
         shorter than the band is all nosing, which is what a near edge seen from under the slab is. */
      let lipY = -1, lipInv = 0;
      if (SLABLIP && riser && !stepFace && rz1 > rzn + 1e-9) {
        /* A guarded face's y0 is the top of the rail, not the deck.  Anchor the nosing to the deck floor on
           rail faces; otherwise it lands in the rail band, where the rail rows are painted or skipped before
           this term can reach a pixel.  Unguarded faces keep the original y0 anchor byte for byte. */
        const ly = (railFace ? horizon + (eyeZ - rz1) * hpx : y0) + LIP_H * hpx;
        if (ly > ds) { lipY = ly < de ? ly : de; lipInv = 1 / (LIP_H * hpx * LIP_F); }
      }
      let railZs = 0, railDeckY = 1e9, railMidT = 0, railMidB = 0, railPost = 0;
      if (railFace && rzt > railBot + 0.02) {
        /* #1053 THE GUARD BAND IS A RAILING, NOT A PANEL. `rzt` is the top of the drawn barrier and
           `railBot` the run's own deck line; between them the band stops being the riser's texture taken
           at the riser's light (which is what made a guarded edge read as a waist-high wall, or as nothing
           at all along a flight) and becomes three drawn surfaces: a cap bar under the top edge, a mid rail
           halfway down, and a post wherever the run crosses a cell edge. The rows between them paint
           NOTHING - no colour and no `zbuf` claim - so the room beyond stands in the gaps, which is what a
           railing is and also what makes one legible at a graze: a plane in a cell boundary is one column
           wide along its own length, but a post has an edge along the run, and the posts of a flight march
           away from the eye at different distances, so from the treads the barrier arrives as a row of
           separated bodies instead of a line. Nothing here decides where a guard stands: the face is a rail
           face because `EK_RAIL` said so at the stop, once, in both directions of the crossing (#953/#633:
           one stored kind, one answer). */
        const railDeckZ = rz1 > railBot ? rz1 : railBot;
        railZs = perp / BH;
        railDeckY = horizon + (eyeZ - railDeckZ) * hpx;
        const railMidZ = railBot + (rzt - railBot) * 0.52;
        railMidT = railMidZ - RAIL_T; railMidB = railMidZ + RAIL_T;
        const railAlong = side === 0 ? camY + perp * rdy : camX + perp * rdx;
        const railFr = railAlong - Math.floor(railAlong);
        railPost = (railFr < RAIL_POST_W || railFr > 1 - RAIL_POST_W) ? 1 : 0;
      }
      let ty = (ds - y0) * tstep, idx = ds * BW + x;
      if (ty >= mh) ty %= mh;                                // v wraps every world unit
      /* #178 contact shadow on a face. A face has ONE world x,y for its whole span, so the planar part of
         the term is per COLUMN (two subs, two muls, one indexed read) and only the altitude term is per
         pixel; shA/shB bound the body's own span from its feet up. Darkens the surface's LIGHT, not the
         fog, and writes no zbuf. */
      let shK = 0, shA = 0, shB = 1;
      if (shm) {
        const fhx = camX + rdx * perp, fhy = camY + rdy * perp;
        const fcx = fhx | 0, fcy = fhy | 0;
        if (fcx >= 0 && fcy >= 0 && fcx < N && fcy < N) {
          for (let k = shm[fcy * N + fcx]; k >= 0; k = SH_NEXT[k]) {
            const dx = fhx - SH_X[k], dy = fhy - SH_Y[k];
            const t = 1 - (dx * dx + dy * dy) * SH_I[k];
            if (t <= 0) continue;
            const fx = SH_FX[k];
            const tt = (fx === 2 ? t * t : Math.pow(t, fx)) * SH_FW[k];
            if (tt > shK) { shK = tt; shA = SH_Z[k]; shB = SH_Z[k] + SH_H[k]; }
          }
        }
      }
      const shS = shK > 0 ? 1 / Math.max(0.2, shB - shA) : 0, shZs = perp / BH;
      for (let y = ds; y <= de; y++, idx += BW) {
        /* #829 review: THE v-COORDINATE ADVANCES ONCE PER SCREEN ROW, PAINTED OR NOT. `ty` is the face's
           texture row, and `tstep` is metres-per-row expressed in texels: it is a function of the SCREEN
           ROW alone (`(ds - y0) * tstep + (y - ds) * tstep`), because the span and the plane solve are
           linear in y. The depth skip sat ABOVE the advance, so every row this column declined to paint
           left `ty` one row short for every row after it: a far face whose span starts under a nearer
           ceiling skips a PREFIX of its rows, so the whole face shifted up by however many rows the skip
           ate, and the shift jumped as that count changed with camera position - a far wall crawling
           while the player walks. `vy` moves ahead of the skip, exactly as the emissive `continue` below
           already does; `zbuf`/`SURF` stay after it, because a skipped row must not claim either. Dead
           where nothing is skipped, so a one-stop column and every flat level are byte-identical. */
        const vy = ty; ty += tstep; if (ty >= mh) ty -= mh;
        /* #829: a nearer surface already owns this row. #904: ONE QUESTION, ASKED IN ONE PRECISION, AND
           IT BUYS ONLY THE PAINT. `zbuf` is a Float32Array and `perp` is a double, and down a staircase
           those are not two surfaces but ONE distance arrived at by two paths: the ground march stops at
           this riser's crossing and stores it as a float, the wall march carries `rp = sdx - ddx` as a
           double. They agree to under 5e-4 and disagree in the last bits, so `zbuf[idx] < perp` was
           decided by which way the float rounded - and that answer varies with the COLUMN. Measured
           across one descending flight (SEED 12345, L0, seat 3.5,14.5,1.5708, pitch -BH*0.06) the same
           screen row alternated painted/skipped column to column inside one face's own span, and the
           frame carried the thin vertical bars this issue is about.
           THE TIE IS SETTLED TOWARD THE PIXEL ALREADY PAINTED - the ground march built it from this very
           crossing, so the face body repainting it is a second answer to a question already answered -
           AND TOWARD THE PIXELS ONLY. `perp <= zbuf[idx]` keeps #829's ownership test EXACTLY: a face
           this branch paints is a face #829 also painted, so the `zbuf[idx] = perp` and `SURF` writes
           below run on exactly the pixels they ran on before and a row this branch does not paint stores
           what #829's own test stored there (on a tie that store is a float no-op: the two values are
           the same float). `Math.fround(perp) < zbuf[idx]` then drops the rows whose two answers are
           ONE float, which is the whole of the comb and nothing else. Dead where the two depths differ
           by more than a float step, so a one-stop column - every flat level, and the nearest face of
           every column - is byte-identical. */
        if (zguard && !(perp <= zbuf[idx] && Math.fround(perp) < zbuf[idx])) continue;
        /* #1053 rows above the deck line of a guarded edge are the railing's own body - see `RAIL_T`. A
           gap row `continue`s BEFORE the `zbuf` write, so a railing never claims depth it does not paint:
           the eye, a round and a blast already answer "pass" at this kind (js/20_level.js `edgeStop`) and
           the pixels behind the rail keep their own honest distance. */
        if (railFace && y < railDeckY) {
          const railZ = eyeZ - (y - horizon) * railZs;
          let ral = null, rkk = 1;
          if (railZ > rzt - RAIL_T) { ral = RAIL_CAP_C; rkk = 1; }   // #1074: gain 1.22 -> 1, folded into RAIL_CAP_C
          else if (railPost) { ral = RAIL_POST_C; rkk = 0.86; }
          else if (railZ > railMidT && railZ < railMidB) { ral = RAIL_MID_C; }
          /* #1053 REWORK: the bar rows paint the bar and the OTHER rows of the band fall through to the
             face body, which paints the surface the guard is drawn on at that pixel. Leaving them empty
             is what a railing asks for, but measured at the seat the issue is filed from it is a 13-luma
             darkening of the player's own vantage (frame mean 51.6 -> 38.8, the far-edge band under luma
             25 2.22 % -> 36.66 %) rather than a view through the rail: the rows above a stair's deck line
             are rows the GROUND pass answers with a plane solve against a floor that is not there - the
             flight climbs, so the plane the row solves is far below the ray and the pixel comes back as
             the far wash. The room beyond is not what those rows were holding. So the band keeps drawing
             its cap, mid rail and posts with their own albedo, over the face body the march already
             owns, and the see-through version is stated as remaining work on #1053 rather than shipped
             as a dark mass. No depth rule changes: the rows the bars paint claim `perp`, as any face row
             does, and the rows between them are the face's own pixels exactly as main drew them. */
          if (ral) {
            zbuf[idx] = perp;
            if (SURF) SURF[idx] = 0;
            px[idx] = 0xFF000000 | clampi(ral[2] * lb * rkk + fB) << 16 | clampi(ral[1] * lg * rkk + fG) << 8 | clampi(ral[0] * lr * rkk + fR);
            continue;
          }
          /* #1053 THE GAP IS OPEN, AND THIS IS THE LINE THAT MAKES IT SO. The rows of the band that are
             not a bar belong to the room beyond, not to the slab the guard is bolted to: they take no
             colour and claim no `zbuf`, so a body standing behind the railing shows between the bars and
             the barrier reads as three separated surfaces instead of a paneled wall with two lines on it.
             An earlier pass left them empty and measured a 13-luma darkening of the player's own vantage
             (frame mean 51.6 -> 38.8), and for a while that read as a law of the geometry: the rows above
             a stair's deck line are rows the GROUND pass answers with a plane solve against a floor the
             flight has already climbed away from, so the pixel comes back as the far wash. It was not. It
             was a setup bug in the multi-face march - a riser face recorded without its own cell painted
             with whatever cell the PREVIOUS COLUMN left in `mx`/`my`, i.e. the wrong light - and #1053's
             review round restored that write (see `WMX[nSt] = mx` above). With the light honest, the same
             arm re-measured at the two seats this issue is filed from costs 0.8 and 0.6 of a luma:
             SEED 12345 level 0, across the flight mean 60.6 -> 59.8 over 40164 px of 990 columns, and
             standing on the fourth tread 53.2 -> 52.6 over 17804 px of 756 columns.
             THE STATED A/B IS `MAP.railPanelArm = 1`, which puts the panel back - the face body paints
             those rows, at the slab's own depth - and nothing in the game sets it; `tools/view.js`'s rail
             row arms it in the same process as its assertion, per this repo's rule that a probe never
             seen red has not measured what it claims. No depth RULE moves here: `EK_RAIL` still answers
             "pass" to the eye, a round and a blast (js/20_level.js `edgeStop`), which is a level-side
             rule this draw site cannot reach, and the pixels the gap does not paint keep their own
             farther distance rather than borrowing the guard's. */
          if (!MAP.railPanelArm) continue;
        }
        zbuf[idx] = perp;
        if (SURF) SURF[idx] = 0;            // #546: this pixel is a FACE now, not the ground surface
        const yv = vy | 0, fy = vy - yv, rfy = 1 - fy;
        const rw0 = yv * mw, rw1 = ((yv + 1) & maskY) * mw;
        const t0 = td[rw0 + ux], t1 = td[rw0 + ux1], t2 = td[rw1 + ux], t3 = td[rw1 + ux1];
        const w0 = rfx * rfy, w1 = fx * rfy, w2 = rfx * fy, w3 = fx * fy;
        let cr = (t0 & 255) * w0 + (t1 & 255) * w1 + (t2 & 255) * w2 + (t3 & 255) * w3;
        let cg = (t0 >> 8 & 255) * w0 + (t1 >> 8 & 255) * w1 + (t2 >> 8 & 255) * w2 + (t3 >> 8 & 255) * w3;
        let cb = (t0 >> 16 & 255) * w0 + (t1 >> 16 & 255) * w1 + (t2 >> 16 & 255) * w2 + (t3 >> 16 & 255) * w3;
        // #20: four tests, not a blend of the four. The alpha byte is a flag here (253 = this texel emits
        // light, 255 = ordinary opaque), so blending the corners turns a pixel that merely TOUCHES an
        // emissive texel into 254.x and the branch is missed at fractional coordinates in mip 0 - and now
        // that buildMips carries the flag, a blend is the only way a lit texel can still be missed.
        if ((t0 >>> 24) === 253 || (t1 >>> 24) === 253 || (t2 >>> 24) === 253 || (t3 >>> 24) === 253) {
          px[idx] = 0xFF000000 | clampi(cb * inv + fB) << 16 | clampi(cg * inv + fG) << 8 | clampi(cr * inv + fR);
          continue;
        }
        if (m2) {                                                 // crossfade into the next mip
          const v2 = vy * s2, y2 = v2 | 0, gy2 = v2 - y2, cy2 = 1 - gy2;
          const q0 = y2 * mw2, q1 = ((y2 + 1) & maskY2) * mw2;
          const e0 = td2[q0 + ux2], e1 = td2[q0 + ux2b], e2 = td2[q1 + ux2], e3 = td2[q1 + ux2b];
          const g0 = rfx2 * cy2, g1 = fx2 * cy2, g2 = rfx2 * gy2, g3 = fx2 * gy2;
          cr += (((e0 & 255) * g0 + (e1 & 255) * g1 + (e2 & 255) * g2 + (e3 & 255) * g3) - cr) * wMix;
          cg += (((e0 >> 8 & 255) * g0 + (e1 >> 8 & 255) * g1 + (e2 >> 8 & 255) * g2 + (e3 >> 8 & 255) * g3) - cg) * wMix;
          cb += (((e0 >> 16 & 255) * g0 + (e1 >> 16 & 255) * g1 + (e2 >> 16 & 255) * g2 + (e3 >> 16 & 255) * g3) - cb) * wMix;
        }
        /* #466: the painted lip. An ALBEDO term on the slab's own side - it goes through this face's
           lr/lg/lb, its contact shadow and its fog like the concrete under it, and it writes no light and
           no zbuf. Placed after the mip crossfade so the paint is on the albedo the pixel ends up with
           and before the grit term so the relief still reads across the band. */
        /* #669 TAKE FOUR: THE PAINT IS A STEP IN VALUE, NOT ONLY IN HUE. The two bands above lerped the
           face's albedo TOWARD the level's accent and stopped there, and the accents that were solved for
           hue at held luma (js/20_level.js: ARCHIVE `accent` 156 luma against BRICK's ~122) arrived at the
           pixel BRIGHTER than the surface they are painted on. Measured at ARCHIVE cam1 with the shipped
           A/B (accent vs accent-null, fb row 192, the eye line of the long room): face 57.6, mark 69.6 -
           the mark is +12 of luma on a wall that is already the brightest thing in that band of the frame,
           and 12 is exactly where the run census shatters the line (37 runs, longest 13 framebuffer px, of
           a 229-px run at the >0.5 bar). The flat deck stripe does not have that problem: `ACC_DECK_L`
           places its mark at 0.80 x the deck texel's own albedo luma and lets the blend keep any darker
           value the authored colour brings. The same one-way-down rule now runs on both vertical bands:
           cap the painted albedo's luma at `ACC_DECK_L` x the FACE's own albedo luma, floored at
           `ACC_DECK_MIN` so a texel the light has left is not painted to black. One-way DOWN is the whole
           decision - it cannot raise a seeded median or a `surface` ORDER row, and a level whose accent
           already arrives under the cap is not moved by it at all, which is why the accents are re-solved
           to sit under the surface they land on rather than beside it. RING's amber is the case the cap
           was written for: it arrives at concrete's own luma, so the cap takes 20 % of it and the lip
           keeps its hue at a lower value. */
        let al0 = 0;
        if (y <= accY) {
          let aw = (accY - y) * accInv;
          if (aw > 1) aw = 1;
          al0 = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;
          cr += (accC[0] - cr) * aw; cg += (accC[1] - cg) * aw; cb += (accC[2] - cb) * aw;
        } else if (kerbOn && y >= kerbY) {                 // #669: the wall-foot kerb, ramping DOWN
          let aw = (y - kerbY) * kerbInv;
          if (aw > 1) aw = 1;
          al0 = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;
          cr += (accC[0] - cr) * aw; cg += (accC[1] - cg) * aw; cb += (accC[2] - cb) * aw;
        }
        if (al0 > 0) {                                      // #669: the value step, both vertical bands
          const al1 = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;
          const alt = al0 * ACC_DECK_L > ACC_DECK_MIN ? al0 * ACC_DECK_L : ACC_DECK_MIN;
          if (al1 > alt) { const aks = alt / al1; cr *= aks; cg *= aks; cb *= aks; }
        }
        let gk = 1;
        if (grit > 0) {                                          // relief from the screen-space field
          const h0 = DETAIL[(((y + 1) & 63) << 6) | ((x + 1) & 63)], h1 = DETAIL[((y & 63) << 6) | (x & 63)];   // table is 64x64; &31 used a quarter of it at a 32px period
          gk = Math.max(0.25, 1 + (h0 - h1) / 255 * 1.3 * grit);
        }
        /* the body's contact band on this face: full at the feet, SHADOW_ZF of it at the TOP of the band,
           nothing above it. The band is as tall as the patch is wide (#18: a contact zone is isotropic in
           world units, and a band that ran up the body's whole span was a wash over the wall that cost
           edge dL and bought no grounding) and it falls off quadratically, so the visible part hugs the
           floor line. */
        /* #421: the band's OTHER end. The rule above is a clamp at the top of the caster's own span, and
           this copy had no clamp at the bottom: `vv < 1` is true for every pixel BELOW the feet plane too
           (vv goes negative and `w` saturates at 1), so a face took the caster's grounding infinitely far
           DOWN its own span. Flat that is invisible - a wall face starts at the floor the caster stands on,
           so there is no face pixel below that plane and the two rules agree. A raised deck is the case
           where they do not: its riser is the side of a slab, and when the slab is lifted two units the
           part of it under the deck's own floor goes from one unit of face to two, all of it reading as
           full-strength ink. That is the pixel census `contrast` calls "spread, not aimed" - ink above the
           horizon row went 565 -> 1666 px when BAND_UP went 4 -> 8 while the ink at the feet did not move -
           and it is the same rule `shadowFloor` already enforces on a FLOOR with SHADOW_ZT (#18 fifth take),
           applied to the face copy, which is AGENTS.md's clamp rule: absolute z, clamped into the span the
           renderer actually draws. Tolerance is SHADOW_ZT itself, so the two copies cannot drift. */
        let shM = 1;
        if (shK > 0) {
          const vz = eyeZ - (y - horizon) * shZs - shA;   // metres above the plane this caster grounds on
          const vv = vz * shS;
          if (vv < 1 && vz > -SHADOW_ZT) {
            const w = 1 - (vv > 0 ? vv : 0);
            shM = 1 - shK * (SHADOW_ZF + (1 - SHADOW_ZF) * w * w);
          }
        }
        let rr = cr * lr * gk * shM + fR, rg = cg * lg * gk * shM + fG, rb = cb * lb * gk * shM + fB;
        /* #421: the lit nosing, AFTER the light and before the byte - see LIP_H at the top of this file. The
           weight is multiplied by `inv` (1 - fog) the way this pass's emissive return multiplies by it, so a
           distant edge fades with the rest of the frame instead of glowing through fog. `y <= lipY` is the
           same one-compare-per-pixel shape as the accent's `y <= accY`, and `lipY` is -1 on every face that
           is not the edge of a storey, including every face of a flat level. */
        if (y <= lipY) {
          let lw = (lipY - y) * lipInv;
          if (lw > 1) lw = 1;
          lw *= LIP_K * inv;
          rr += (LIP_R - rr) * lw; rg += (LIP_G - rg) * lw; rb += (LIP_B - rb) * lw;
        }
        px[idx] = 0xFF000000 | clampi(rb) << 16 | clampi(rg) << 8 | clampi(rr);
      }
      pixFilled += (de - ds + 1);

      /* #369: the ceiling's side of this junction. Rows ABOVE `ds` are the ceiling plane the face
         ends at, so the band runs up from the edge and touches no face pixel; see CSEAM at :61 for
         why the fix is local and not a value, and which columns are deliberately skipped.

         #369 take twelve: A SLAB SIDE GETS ONE TOO, and it is a different corner. The `!riser` clause
         skipped every column whose stop is a riser face - and the side of a raised band IS a riser face,
         so the one junction that carries the second storey was the one the band refused to draw (the
         `surface` SEAM row has been known-failing on the ARCHIVE/RING/STACK poses for exactly that
         reason: the roof runs into a slab side with no edge between them and the frame cannot say where
         the room ends). Widening and deepening the old band were both measured out on that issue and left
         those two poses byte-identical, because the geometry the width was solved from is not the geometry
         of this corner: `z1` on a riser is rz1, the raised band's FLOOR, and the plane the eye is actually
         looking up into above the lip is that band's own CEILING, `cp` of the cell the ray stopped in.
         So the band is solved from the two planes that meet at the corner - the ceiling above the raised
         floor for its width, the raised floor's own edge for where it stops - instead of from an edge a
         slab side does not have. It stays ADDITIVE: `!riser` is load-bearing for the step faces of #515,
         which is why the old clause is kept for the face-side creases below and only this band's gate
         changes. The same four clauses carry over, with `zc > eyeZ` standing in for `z1 > eyeZ` so a drop
         face seen from above - whose rows above `ds` are somebody's FLOOR, not a ceiling - still paints
         nothing, which is the case the `!riser` clause was really protecting. */
      if (CSEAM && doStep && ds > 0 && z1 > eyeZ && perp > CSEAMW + 0.15 && perp < FARB) {
        /* The plane the band runs along: for an ordinary wall face that is z1, unchanged, so a flat or a
           wall column pays the identical arithmetic and keeps its identical bytes. For a slab side it is
           the ceiling of the air above the lip, read through the same derived array the face span uses.
           TWO clauses then keep the band on ceilings: `z1 > eyeZ` is rz1 above the eye, so a step DOWN
           seen from the deck above - whose lip is the eye's own floor and whose rows above `ds` are a
           FLOOR plane - still paints nothing, and `zc > eyeZ` refuses a cell whose ceiling plane is at or
           below the eye, where there is no overhead surface to give an edge to. */
        const zc = riser ? (mx >= 0 && my >= 0 && mx < N && my < N ? cp[my * N + mx] : 1) : z1;
        if (zc > eyeZ) {
        /* The band's WIDTH in rows is the ceiling plane's own projection, not a screen constant: a point
           CSEAMW metres back along the ceiling from the junction lands on row
           horizon - (zc-eyeZ)*BH/(perp-CSEAMW), so the band is the rows between that and the edge and
           keeps its METRES at any depth the way #164's lip keeps hers. It thins to a pixel or two on a
           distant junction where the ceiling plane is compressed against the horizon - which is where a
           wide band would be a wash and the SEAM row's own window has nothing to compare anyway. */
        let cbw = Math.round((zc - eyeZ) * BH * CSEAMW / (perp * (perp - CSEAMW))) + 1;
        if (cbw < 2) cbw = 2; else if (cbw > 20) cbw = 20; else if (cbw > ds) cbw = ds;
        /* The bound, once per COLUMN - and since #369 take fourteen, over the SPAN the corner is judged on,
           not one pixel. Take thirteen read ONE face pixel (`ds + cbw`) against the roof's EDGE row and folded
           the answer into the crease's own ramp, which made the bound true of exactly one row: `ck` eases to 1
           at the far end of the band, and `cbw` - the band's width in rows - is the projection of CSEAMW metres
           along the ceiling, so at 9 m it thins to 5 or 6 rows while the junction's corner is read over the
           EIGHT rows nearest it (`surface`'s SEAM window, and eight rows is what the eye reads as a corner).
           Rows 7 and 8 of that span paid nothing, which is why the same arithmetic lifted the ABATOIR medians
           to 30-50 and left THE STACK's spawn pose at +9.4 pose-deep into take thirteen: the bound was
           bounding a row and the rule is about a band.
           So the bound is now solved against the mean of the FACE rows the corner meets (the eight down from
           `ds`, the same span as the ceiling side) and CAPS each roof row in that span at `faceMean - CSEAMA`.
           Two things keep it an edge rather than a stripe. (1) It is a cap, never a multiply: a row that already
           sits at or below the line is written by the crease alone, byte for byte as take thirteen left it -
           every camU pose and most of ABATOIR CORE are in that case and do not move a pixel. (2) The crease's
           ramp is untouched and stays inside `cbw`; the CAP reaches two rows past the band and stops, so past
           those the roof keeps its own light and the vault lift of #495 keeps the rest of the ceiling.
           It cannot brighten, cannot go under the same 0.3 floor, and touches no flat column (`doStep`).
           Rec.601, the weighting the probes read; one 8-tap face mean per drawn column, no new array.
           #829 review ROUND TWO: THE TARGET IS SAMPLED THROUGH THE SAME DEPTH TEST AS THE STORE. The
           store below got a `zbuf` test and this loop did not, so on a face whose span is PARTLY owned by
           a nearer surface `tgt` - how hard the band darkens - was the mean of that nearer surface's
           pixels: the darkening got priced off geometry the player is not looking at, and it changed as
           the occluder slid across the face. A row a nearer surface owns is now skipped and not counted
           in `fn`, so the mean is over the rows this face actually paints; when none survive `tgt` stays
           -1 and a fully occluded far face caps nothing, which is the same conclusion the store reaches
           row by row. The test is the store's own - same index, same `zbuf`, same direction - and
           `zguard` is 0 on a column's first stop, so a one-face column samples exactly what it sampled
           before and holds its bytes. */
        let tgt = -1;
        if (CSEAMA > 0) {
          let fs = 0, fn = 0;
          for (let y = ds, ye = ds + CSEAMC - 1 <= de ? ds + CSEAMC - 1 : de; y <= ye; y++) {
            if (zguard && zbuf[y * BW + x] < perp) continue;       // #829: a nearer surface owns this row (tie left as #829 asked it)
            const v = px[y * BW + x];
            fs += (v >> 16 & 255) * 0.25 + (v >> 8 & 255) * 0.64 + (v & 255) * 0.11; fn++;
          }
          if (fn) tgt = fs / fn - CSEAMA;
        }
        /* The cap's reach, in rows: the SPAN the corner is judged on, never less. `cbw` is the projection
           of CSEAMW metres along the ceiling, and on a compressed far junction it thins to two or three rows
           while `surface`'s SEAM window still reads the eight rows nearest the seam - so rows past `cbw` were
           paid nothing and the bound was true of a band narrower than the rule. Take fourteen eased the cap
           out with `(cbw + 2 - k) * 0.5`, which goes NEGATIVE past `cbw + 2`: the term then multiplied the
           roof UP (measured on this file's own A/B - widening `cn2` alone took RING cam1's gap from 10.6 to
           7.8 and THE STACK cam0's from 7.1 to 0.4, the opposite direction of a cap). The ease is clamped at
           both ends now, so a row past the band is eased out and never lifted. Where `cbw` already reaches
           the corner span the arithmetic is byte-identical to take fourteen. */
        const cn2 = (cbw > CSEAMC ? cbw : CSEAMC) + 2;
        for (let k = 0; k < cn2; k++) {
          const yy = ds - 1 - k; if (yy < 0) break;
          const i = yy * BW + x, v = px[i], rk = 1 - k / cbw;
          /* #829 review: THE CORNER BAND IS A MARK ON A FACE, SO IT OBEYS THE DEPTH TEST LIKE EVERY
             other write in this body (`:4327` above, the decal and decor rows below, `seamCrease`).
             It was the one store in the face loop that read `px[i]` and multiplied it with no `zbuf`
             test, and before the march that was invisible: the clause ran once per column and the
             rows above `ds` were the ceiling the column's own face ends at. Now the clause runs once
             per RECORDED FACE, so a face at 9 m darkened the ceiling pixels of a surface nearer than
             9 m - a corner the player cannot see, painted over one he can, which is the #517/#518
             phantom class arrived at from the far end. The test is the same one read and one compare
             the rest of the body uses, and it is dead on a column with one stop (`zguard` is 0). */
          if (zguard && zbuf[i] < perp) continue;       // #829: a nearer surface owns this row (tie left as #829 asked it)
          let ck = 1 - CSEAMD * (rk > 0 ? rk : 0);
          if (tgt >= 0) {
            const lw = ((v >> 16 & 255) * 0.25 + (v >> 8 & 255) * 0.64 + (v & 255) * 0.11) * ck;
            if (lw > tgt) {
              let m = tgt > 0 ? tgt / lw : 0.3; if (m < 0.3) m = 0.3;
              const cr = cbw > CSEAMC ? cbw : CSEAMC;                     // the span the cap holds
              let ew = k < cr ? 1 : (cr + 2 - k) * 0.5;                   // ease the cap out past it
              if (ew > 1) ew = 1; else if (ew < 0) ew = 0;
              ck = ck * (1 - (1 - m) * ew);
            }
          }
          px[i] = (0xFF000000 | clampi((v >> 16 & 255) * ck) << 16 | clampi((v >> 8 & 255) * ck) << 8 | clampi((v & 255) * ck)) >>> 0;
        }
        }
      }

      /* bullet holes / scorch on this face */
      if (perp < dmax && dMask && dMask[my * N + mx]) {
        const gl = dGrid[my * N + mx];
        const hx = camX + rdx * perp, hy = camY + rdy * perp;
        for (let q = 0; q < gl.length; q++) {
          const dc = gl[q];
          if (dc.side !== side + 1) continue;
          const along = side === 0 ? hy - dc.y : hx - dc.x;
          const u = Math.abs(along) / dc.r;
          if (u >= 1) continue;
          const zTop = dc.z + dc.r, zBot = dc.z - dc.r;
          const syTop = Math.max(ds, Math.ceil(horizon + (eyeZ - zTop) * hpx));
          const syBot = Math.min(de, Math.floor(horizon + (eyeZ - zBot) * hpx));
          const dt = dc.tex;
          for (let y = syTop; y <= syBot; y++) {
            const zw = eyeZ - ((y - horizon) / hpx);
            const v = (zw - (dc.z - dc.r)) / (dc.r * 2);
            const du = (along / (dc.r * 2) + 0.5) * dt.w, dv = v * dt.h;
            if (du < 0 || dv < 0 || du >= dt.w || dv >= dt.h) continue;
            const s = dt.data[(dv | 0) * dt.w + (du | 0)], sa = (s >>> 24) / 255 * dc.a * (1 - u * u * 0.5);
            if (sa < 0.02) continue;
            const i = y * BW + x, dst = px[i];
            if (zguard && zbuf[i] < perp) continue;       // #829: a nearer surface owns this row (tie left as #829 asked it)
            px[i] = (0xFF000000 |
              (clampi((s & 255) * sa + (dst & 255) * (1 - sa))) |
              (clampi((s >> 8 & 255) * sa + (dst >> 8 & 255) * (1 - sa)) << 8) |
              (clampi((s >> 16 & 255) * sa + (dst >> 16 & 255) * (1 - sa)) << 16)) >>> 0;
          }
        }
      }
      /* #400: AUTHORED wall decor, painted with THIS FACE'S OWN LIGHT. That modulation is the whole
         point of the block: the transient blit above composites the splat's RGB straight over the wall,
         which is right for a bullet hole in soot and wrong for a thing standing in the room - it would
         sit at full brightness in a corridor no lamp reaches, and the issue's "not a brighter square"
         criterion is exactly that failure. So a fixture's albedo goes through lr/lg/lb and picks up the
         same fog add the body rows used, and the fixture is clipped to the face's drawn span [ds, de],
         so nothing here can paint the slab above a riser or the ceiling band. It is NOT on the transient
         decal list: those fade (life defaults to 40) and the list evicts at 180 entries. */
      /* #400 take two: a fixture is a BOX that STANDS OFF the face, not a rectangle on it. Coplanar
         art has one silhouette term - the face's own foreshortening, cos(theta) - so 30 degrees off the
         wall normal a door frame is already a third of its front-on width and along a corridor it is
         nothing at all, which is the review's "still reads as bare once you are not facing it square".
         A box has a second term: its FLANK, whose width goes as dep*sin(theta) and does not collapse.
         So the pass solves the ray against the box, not the face. `d` is the distance along the ray from
         the face plane back to the box's front plane (dep / the ray's normal component), so the front
         plane's own depth is perp - d and its along-coordinate is `along - ra*d` - that shift IS the
         parallax, and where it carries the ray past the box's edge the surface the ray meets is the
         flank at the depth tS where the along-coordinate crosses that edge. Both surfaces are drawn at
         their OWN depth (BH/t, not BH/perp), which is what makes the thing sit in the room instead of on
         the wall. The flank keeps the fixture's own material, dimmed, and both go through this face's lr
         /lg/lb and the same fog add, so a fixture in an unlit corner stays dark: this is geometry and
         albedo, never a light. Clipping to [ds,de] is unchanged - a box may not paint the slab above a
         riser or the ceiling band any more than a decal could. */
      if (mMask && mMask[my * N + mx]) {
        const ml = mGrid[my * N + mx];
        const wx = camX + rdx * perp, wy = camY + rdy * perp;
        const rn = side === 0 ? rdx : rdy;        // this ray's component along the face normal
        const ra = side === 0 ? rdy : rdx;        // ... and along the face
        const an = Math.abs(rn);
        for (let q = 0; q < ml.length; q++) {
          const mo = ml[q];
          if (mo.side !== side + 1) continue;
          const hw = mo.hw, along = side === 0 ? wy - mo.y : wx - mo.x;
          let u, tM, dim = 1;
          if (mo.dep > 0 && an > 1e-4) {
            const d = mo.dep / an, tN = perp - d;
            if (!(tN > 0.12)) continue;                  // edge-on, or the eye is inside the box
            const aN = along - ra * d;
            if (aN > -hw && aN < hw) { u = aN / (hw * 2) + 0.5; tM = tN; }
            else {
              if (Math.abs(ra) < 1e-6) continue;          // dead-on: no flank is ever turned this way
              const left = aN < -hw;
              const tS = perp + ((left ? -hw : hw) - along) / ra;
              if (!(tS > tN && tS < perp)) continue;      // both ends past the same edge: no flank
              u = left ? 0.03 : 0.97;                     // the material AT that edge, not across it
              tM = tS; dim = 0.62;                        // a face turned 90 deg from the wall
            }
          } else {
            u = along / (hw * 2) + 0.5;
            if (!(u >= 0 && u < 1)) continue;
            tM = perp;
          }
          const hpxM = BH / tM;
          const zT = mo.z + mo.hh, zB = mo.z - mo.hh;
          const syTop = Math.max(ds, Math.ceil(horizon + (eyeZ - zT) * hpxM));
          const syBot = Math.min(de, Math.floor(horizon + (eyeZ - zB) * hpxM));
          const dt = mo.tex, mwx = dt.w, ih = 1 / (zT - zB);
          for (let y = syTop; y <= syBot; y++) {
            const zv = (eyeZ - ((y - horizon) / hpxM) - zB) * ih;
            if (!(zv >= 0 && zv < 1)) continue;
            const s = dt.data[(zv * dt.h | 0) * mwx + (u * mwx | 0)], sa = (s >>> 24) / 255;
            if (sa < 0.02) continue;
            const i = y * BW + x, dst = px[i], ia = 1 - sa;
            if (zguard && zbuf[i] < perp) continue;       // #829: a nearer surface owns this row (tie left as #829 asked it)
            px[i] = (0xFF000000 |
              (clampi(((s >> 16 & 255) * lb * dim + fB) * sa + (dst >> 16 & 255) * ia) << 16) |
              (clampi(((s >> 8 & 255) * lg * dim + fG) * sa + (dst >> 8 & 255) * ia) << 8) |
              clampi(((s & 255) * lr * dim + fR) * sa + (dst & 255) * ia)) >>> 0;
          }
        }
      }
      /* The riser's own creases, then this column's nearer 1-quantum crease - not INSTEAD OF it. As an
         `else if` the far seam evicted the near one, and on a level that authors volume a riser sits
         down some column behind almost every stair tread: measured on 60 of 60 walk-lip columns of L0
         and L2, where the seam moved not one pixel of the lip the player is standing at (issue #181's
         bands row read `foot drop 0.0 px-lum, band 0.0 px of a 24 px riser` for exactly this). Painted
         after so the nearer lip wins any row the two bands share. */
      if (riser && SEAM) {
        /* A drawn slab side has a junction at EACH of its two screen edges, and before #195 only the
           lower floor's got one: for a step DOWN that is the edge the eye does NOT stand at, so the
           visible lip carried no edge at all (up lips 57/77/59% contrast, down lips 17/17/29%). The
           lower floor's crease stays exactly where it was, because for a step UP it is the same row. */
        const seamLit = li - AMB;                  // the deck's own LIGHT, fog and ambient out (#385)
        seamCrease(x, perp, rze, rzf, -SEAMD, rzf > rze ? -1 : 1, seamLit, undefined, zguard);
        if (rze !== rz0) seamCrease(x, perp, rz0, rz1, -SEAMD, -1, seamLit, de, zguard);
        seamCrease(x, perp, rz1, rz0, SEAMU, -1, seamLit, undefined, zguard);
      }
    }
  }
}

/* billboards: same shading, plus a vertical light ramp so feet sit in shadow */
function drawBillboard(o) {
  const dx = o.x - camX, dy = o.y - camY;
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const tX = invDet * (dirY * dx - dirX * dy);
  const tY = invDet * (-planeY * dx + planeX * dy);
  if (tY < 0.12) return;
  let hPx = (BH / tY) * o.scale;
  if (hPx < 0.6) return;
  const screenX = (BW * 0.5) * (1 + tX / tY);
  // Cull before rasterizing, not after: a sprite whose quad lands off the buffer is not worth a
  // texture walk. Bodies are never wider than ~1.2x their height, so the box is conservative -
  // it can keep an off-screen sprite, never drop an on-screen one.
  const wide = hPx * 1.2;
  if (screenX + wide * 0.5 < 0 || screenX - wide * 0.5 > BW) return;
  const tex = o.tex;
  const wPx = hPx * (tex.w / tex.h);
  if (screenX + wPx * 0.5 < 0 || screenX - wPx * 0.5 > BW) return;
  const cy = horizon + (BH / tY) * (eyeZ - (o.z + o.scale * 0.5));
  const y0 = Math.ceil(cy - hPx * 0.5), y1 = Math.floor(cy + hPx * 0.5);
  const x0 = Math.ceil(screenX - wPx * 0.5), x1 = Math.floor(screenX + wPx * 0.5);
  const y0c = Math.max(0, y0), y1c = Math.min(BH - 1, y1);
  const x0c = Math.max(0, x0), x1c = Math.min(BW - 1, x1);
  if (y1c < y0c || x1c < x0c) return;
  const fog = fogAt(tY), inv = 1 - fog;
  const fR = FOGC[0] * fog, fG = FOGC[1] * fog, fB = FOGC[2] * fog;
  const idx0 = cellIdx(o.x, o.y);
  // #407: the SECOND copy of the body light lookup - the two-copies rule in AGENTS.md. It must read
  // the same BODYDIST as js/13_mesh.js:1212, and it does: BODYDIST is one global in js/00_core.js, so
  // switching the term in a live page changes sprites and meshes together. See that file and the mesh
  // copy for why the field is taken whole at the sprite's own cell (a billboard is a body seen from
  // farther off than most meshes, so this copy is where the defect showed worst).
  const li = Math.min(1, (MAP.light ? MAP.light[idx0] : 0.5) * (BODYDIST ? 1 : Math.exp(-tY * 0.14)) + 0.30 * visAt(tY));
  const lt = cellTint(idx0);
  const fk = S.flash * Math.exp(-tY * 0.30);
  let lr = AMB + (li * lt[0] + fk * (S.flashCol[0] / 255)) * 1.1;
  let lg = AMB + (li * lt[1] + fk * (S.flashCol[1] / 255)) * 1.1;
  let lb = AMB + (li * lt[2] + fk * (S.flashCol[2] / 255)) * 1.1;
  if (o.dim) { lr *= 1 - o.dim; lg *= 1 - o.dim; lb *= 1 - o.dim; }
  if (o.tint) { lr *= o.tint[0]; lg *= o.tint[1]; lb *= o.tint[2]; }
  let alpha = clamp(o.alpha === undefined ? 1 : o.alpha, 0, 1);
  const selfLit = !!o.self;
  const sxStep = tex.w / wPx, syStep = tex.h / hPx;
  // a texture can be authored denser than the quad it lands in; decimating it with a point
  // sample is what made distant enemies shimmer, so filter when texels outnumber pixels
  const filt = wPx < tex.w * 0.98;
  const flashAdd = o.flash ? 1 : 0;
  drawCalls++;
  const rowBase = (y0c - (cy - hPx * 0.5)) * syStep;
  for (let y = y0c; y <= y1c; y++) {
    const fyt = rowBase + (y - y0c) * syStep;
    const ty = fyt | 0;
    if (ty < 0 || ty >= tex.h) continue;
    /* light ramps down toward the feet and up toward the crown of the head */
    const ramp = selfLit ? 1 : 0.72 + 0.34 * (1 - (ty + (fyt - ty)) / tex.h);
    const rlr = lr * ramp, rlg = lg * ramp, rlb = lb * ramp;
    const rowOff = ty * tex.w;
    const tyf = fyt - ty, row2 = (ty + 1 < tex.h ? ty + 1 : ty) * tex.w;
    const wy1 = 1 - tyf;
    const yoff = y * BW;
    let xf = (x0c - (screenX - wPx * 0.5)) * sxStep;
    for (let x = x0c; x <= x1c; x++, xf += sxStep) {
      // strictly-nearer occluder culls; equal depth draws, which keeps a sprite's own
      // floor-contact row from being clipped by the floor it stands on
      if (zbuf[yoff + x] < tY) continue;
      let src, r2, g2, b2, a2;
      if (filt) {
        let tx = xf | 0;
        if (tx < 0) tx = 0; else if (tx >= tex.w) tx = tex.w - 1;
        const txf = xf - tx, tx2 = tx + 1 < tex.w ? tx + 1 : tx;
        const s00 = tex.data[rowOff + tx], s01 = tex.data[rowOff + tx2];
        const s10 = tex.data[row2 + tx], s11 = tex.data[row2 + tx2];
        const a00 = s00 >>> 24, a01 = s01 >>> 24, a10 = s10 >>> 24, a11 = s11 >>> 24;
        const wa = a00 * wy1 * (1 - txf) + a01 * wy1 * txf + a10 * tyf * (1 - txf) + a11 * tyf * txf;
        if (wa < 8) continue;
        r2 = ((s00 & 255) * a00 * wy1 * (1 - txf) + (s01 & 255) * a01 * wy1 * txf +
          (s10 & 255) * a10 * tyf * (1 - txf) + (s11 & 255) * a11 * tyf * txf) / wa;
        g2 = ((s00 >> 8 & 255) * a00 * wy1 * (1 - txf) + (s01 >> 8 & 255) * a01 * wy1 * txf +
          (s10 >> 8 & 255) * a10 * tyf * (1 - txf) + (s11 >> 8 & 255) * a11 * tyf * txf) / wa;
        b2 = ((s00 >> 16 & 255) * a00 * wy1 * (1 - txf) + (s01 >> 16 & 255) * a01 * wy1 * txf +
          (s10 >> 16 & 255) * a10 * tyf * (1 - txf) + (s11 >> 16 & 255) * a11 * tyf * txf) / wa;
        a2 = wa / 255; src = s00;
      } else {
        let tx = xf | 0;
        if (tx >= tex.w) tx = tex.w - 1;
        src = tex.data[rowOff + tx];
        r2 = src & 255; g2 = src >> 8 & 255; b2 = src >> 16 & 255; a2 = (src >>> 24) / 255;
      }
      if (a2 < 0.016) continue;
      const i = yoff + x, dst = px[i];
      let r, g, b;
      if (selfLit || (src >>> 24) === 253) { r = r2 * inv + fR; g = g2 * inv + fG; b = b2 * inv + fB; }
      else { r = r2 * rlr + fR; g = g2 * rlg + fG; b = b2 * rlb + fB; }
      if (flashAdd) { r += (250 - r) * 0.72; g += (242 - g) * 0.72; b += (236 - b) * 0.72; }
      const A = a2 * alpha;
      // coverage: a billboard is never a character (bodies are meshes since #72), so it stamps 0
      // and erases the body it painted over. One branch, and COV is null in play.
      if (COV) COV[i] = 0;
      if (SURF) SURF[i] = 0;              // #546: a billboard is a prop, not the surface under it
      if (A > 0.99) { px[i] = (0xFF000000 | clampi(b) << 16 | clampi(g) << 8 | clampi(r)) >>> 0; continue; }
      const IA = 1 - A;
      px[i] = (0xFF000000 | clampi(r * A + (dst & 255) * IA) | (clampi(g * A + (dst >> 8 & 255) * IA) << 8) |
        (clampi(b * A + (dst >> 16 & 255) * IA) << 16)) >>> 0;
    }
  }
}

/* ------------------------------------------------------------------
   post FX: bloom from the bright pass, lamp glow, film grain
   ------------------------------------------------------------------ */
/* ---- the bright pass (#377) ------------------------------------------------
   What shipped before this was not a bright pass. It filtered the WHOLE finished raster with
   `brightness(1.5) contrast(2.1) saturate(1.25)` and composited it back with 'lighter' at 0.42.
   Composed per pixel that is `min(255, 3.15v - 140) * 0.42`: zero below v = 45, and from v = 124 up
   it is the SAME +107 on every pixel because the filter output has clipped to white. A lit metal
   deck sits at v 130-170, so it received the identical +107 a lamp core receives - which is the
   white sheet of #377 (measured on the deployed build: RING TRANSPORT's frame mean 83.8 -> 107.9,
   12.0% of delivered pixels above luma 224), and `saturate(1.25)` rewrote the palette on the way
   (mean channel spread 53 -> 87 on ABATOIR CORE). The `canFilter === false` path skipped the curve
   entirely and composited the frame back at 0.42 with no shape at all - a flat 42 % lift.

   This is a real threshold. For every 3x3 block of the raster: take the block's luma, keep only the
   energy ABOVE BLOOM_KNEE on a curve that eases in (d squared over BLOOM_CURVE), cap it at BLOOM_CAP,
   and re-apply it to the block's own RGB as a gain so the highlight keeps its hue and only loses its
   level. Everything at or below the knee composites as literal zero, so a floor, a wall or a crate at
   mid grey is untouched and the pass's total added energy is bounded by BLOOM_MIX * BLOOM_CAP per
   pixel - a constant nobody can exceed by authoring a brighter room. There is no `filter` and no `saturate` anywhere in it,
   so the no-ctx.filter browser gets the same picture instead of the flat 42 % lift.

   The knee is a RASTER luma, not a delivered one: the source is bufCv, before the grade filter
   renderOverlay applies on the way to the display canvas. With contrast(1.06) brightness(1.02) that
   is within about 4 luma units of the delivered value at these levels.

   3x3 because the buffer is exactly BW/3 x BH/3: one non-overlapping block per output pixel, so this
   is a box downsample (the blur the old pass got from the bilinear upscale alone), and it is what
   stops a single bright stud from blooming as a hard sparkly dot. 22 k pixels x 9 reads per frame at
   BALANCED - the whole pass costs well under a millisecond and no GPU readback. */
const BLOOM_KNEE = 140;        // luma (0-255) where the pass starts: below this it adds exactly zero
const BLOOM_CURVE = 128;       // highlight = d*d / this, so it eases in and only a real core gets much
const BLOOM_CAP = 18;          // and never more than this, so the pass cannot run away on a bright room
const BLOOM_MIX = 0.55;        // composited alpha: added luma per pixel <= BLOOM_MIX * BLOOM_CAP = 9.9
/* BLOOM_HEAD is the pass's other bound, and the one the cap alone could not give (#377's last row).
   The curve above PLATEAUS: `add` reaches BLOOM_CAP at luma 188 and stays there, so a lamp-lit wall at
   200 and a lamp core at 250 receive the identical +9.9. A pixel already at the top of the range cannot
   show any more light, so energy put there is not light, it is FLATTENING - it is how THE STACK's lamp
   seat arrived at 2.19 % of its frame above the clipping line against the gate's 2 %, with 1.85 % of
   that already there with the pass switched off (main's #413 overhead fittings moved that floor).

   THE CEILING IS THE CLIPPING LINE, NOT 255. A delivered pixel stops carrying a LEVEL at BLOOM_CLIP, not
   at 255 - above the line the frame carries white, and white has no gradient left to put a highlight in.
   BLOOM_CLIP is the same luma the exposure shoulder is deliberately cut under ("200, under the 224 the
   gate measures", applyExposure above) and the line #377 counts, so the two post terms now agree on where
   the showable range ends. Energy is bounded by the distance to THAT line.

   THE SLOPE IS DERIVED, NOT TUNED. The ease-in reaches BLOOM_CAP at BLOOM_TOP = KNEE + sqrt(CAP*CURVE) =
   188, so BLOOM_HEAD = CAP / (BLOOM_CLIP - BLOOM_TOP) = 0.5 puts the headroom line through the cap at
   exactly that luma. The pass has no flat region: energy climbs the curve, falls in a straight line to
   zero at the clip line, and stays zero above it. Nothing at or below 188 changes by one luma - which is
   why every recorded peak and every raster reference still reads as it did.

   AND IT BOUNDS THE DESTINATION, NOT JUST THE SOURCE. The block's value is a 3x3 MAX, so a pixel at
   delivered luma v always sits in a block with L >= v, and the energy that pixel can receive is at most
   MIX * HEAD * (CLIP - v) - zero at the line itself. The pass therefore cannot lift a pixel ACROSS the
   clipping line any more, which is what the old bound let it do: at v = 220 the distance-to-white term
   allowed +5.3 delivered luma (220 -> 225.3, a new clipped pixel); this one allows +1.1. */
const BLOOM_CLIP = 224;   // the luma above which the frame carries white instead of a level
const BLOOM_TOP = BLOOM_KNEE + Math.sqrt(BLOOM_CAP * BLOOM_CURVE);   // 188: where the curve reaches the cap
const BLOOM_HEAD = BLOOM_CAP / (BLOOM_CLIP - BLOOM_TOP);
let bloomImg = null;

function drawBloom(q) {
  const bw = Math.max(24, (BW / 3) | 0), bh = Math.max(16, (BH / 3) | 0);
  if (bloomCv.width !== bw || bloomCv.height !== bh) { bloomCv.width = bw; bloomCv.height = bh; bloomImg = null; }
  if (!bloomImg) bloomImg = bloomCtx.createImageData(bw, bh);
  const d = bloomImg.data;
  // The knee and the cap are applied to a 9-pixel SUM, so scale both by 9 once instead of dividing
  // the sum in the inner loop.
  const xs = BW / bw, ys = BH / bh, ylim = Math.max(0, BH - 3), xlim = Math.max(0, BW - 3);
  let o = 0;
  for (let y = 0; y < bh; y++) {
    const y0 = Math.min((y * ys) | 0, ylim);
    for (let x = 0; x < bw; x++, o += 4) {
      const x0 = Math.min((x * xs) | 0, xlim);
      /* The block's BRIGHTEST channel values, not its average. Averaging 9 px washes the highlight
         out of the very things this pass is for: a lamp core or a lit stud is a handful of raster
         pixels, and inside a 3x3 block of 60-luma floor its AVERAGE never crosses the knee, so the
         first version of this pass measured +0.05 mean at a lamp seat and bloomed nothing. Per-channel
         max is a dilation, one compare per channel instead of a luma per sample, and the bilinear
         upscale below is what turns it back into a soft halo. It costs a little whiteness (the three
         maxima can come from different pixels) and nothing else: the energy is still capped. */
      let mR = 0, mG = 0, mB = 0;
      for (let j = 0; j < 3; j++) {
        let idx = (y0 + j) * BW + x0;
        for (let i = 0; i < 3; i++, idx++) {
          const c = px[idx], cr = c & 255, cg = c >> 8 & 255, cb = c >> 16 & 255;
          if (cr > mR) mR = cr;
          if (cg > mG) mG = cg;
          if (cb > mB) mB = cb;
        }
      }
      d[o + 3] = 255;
      const L = 0.2126 * mR + 0.7152 * mG + 0.0722 * mB;
      if (L <= BLOOM_KNEE) { d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; continue; }
      const over = L - BLOOM_KNEE;                 // (not `d` - that is the buffer above)
      let add = over * over / BLOOM_CURVE;         // eases in: knee+30 gets 7, knee+60 is at the cap
      if (add > BLOOM_CAP) add = BLOOM_CAP;
      /* and the headroom bound: energy at or above the clipping line is only flattening (#377).
         One multiply and one min above the existing curve - no second buffer, no readback. */
      const room = BLOOM_HEAD * (BLOOM_CLIP - L);
      if (room <= 0) { d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; continue; }
      if (add > room) add = room;
      const k = add / L;                           // hue-preserving gain: the written pixel has luma `add`
      d[o] = mR * k; d[o + 1] = mG * k; d[o + 2] = mB * k;
    }
  }
  /* putImageData writes the buffer raw - no composite, no alpha, no filter - which is the point: the
     pass's shape is entirely in the bytes above, on every browser, filter support or not. */
  bloomCtx.setTransform(1, 0, 0, 1, 0, 0);
  bloomCtx.putImageData(bloomImg, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = BLOOM_MIX;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bloomCv, 0, 0, DW, DH);
  ctx.restore();
}
/* ---- applying the exposure term (#377) ------------------------------------------
   Two parts, and the second one is the whole reason this is not three lines of fillRect.

   (1) A lifted COPY of the room at raster size: `multiply` by flat g, then `lighter` with flat A -
       affine, so the copy is exactly v*g/255 + A with g = 255 - 255*A/EXPOSE_T.
   (2) `lighten` that copy onto the frame. `lighten` is a per-channel MAX, so what the player gets is
       v' = max(v, v*g/255 + A): the lift BELOW luma EXPOSE_T and the untouched pixel above it. The
       two branches meet exactly at EXPOSE_T, so the curve is continuous - a shoulder, not a step.

   Why the max and not just the affine pair: an affine lift is v' > v EVERYWHERE, so it moves the top
   of the range too, and any A that buys the median pushes the pixels just under the clipping line over
   it - the band that newly crosses luma 224 is 31A/(255-A) wide, so at A = 22 it is ~2.9 luma wide. On
   the L3 lamp seat that band is a lamp-lit wall with a flat value in it, and the affine version measured
   3.79% of the delivered frame above 224 against the bloom gate's 2% bound - the exposure row buying its
   median by re-clipping the highlights the bright pass just un-clipped, which is exactly the failure
   #377 says means the term is wrong and the bound is right. With the max, every pixel at or above
   EXPOSE_T (200, under the 224 the gate measures) is BIT-IDENTICAL to the frame without the term, so the
   term cannot add clipping at all; and because a max can only choose the original, it cannot darken one
   either. Both bounds are structural rather than measured.

   The copy is made from bufCv at raster size and upscaled bilinearly into the max, which costs one
   downsample blit, two small flat fills and one upscale blit - no per-pixel loop and no GPU readback.
   It is the pre-grade raster, within a few luma of the delivered value at these levels, so the shoulder
   lands a few units below 200 on the graded frame; that direction is the safe one, since being under
   EXPOSE_T means being lifted, never being clipped.
   DEV.set('expose', 0) skips this whole function - the A/B the exposure rows are measured with. */
let liftCv = null, liftCtx = null;
function drawExposure(A) {
  const T = EXPOSE_T;
  if (!liftCv) { liftCv = document.createElement('canvas'); liftCtx = liftCv.getContext('2d', { alpha: false }); }
  if (liftCv.width !== BW || liftCv.height !== BH) { liftCv.width = BW; liftCv.height = BH; }
  const g = 255 - Math.round(255 * A / T);            // so v*g/255 + A crosses v at exactly v = T
  liftCtx.setTransform(1, 0, 0, 1, 0, 0);
  liftCtx.globalCompositeOperation = 'source-over';
  liftCtx.drawImage(bufCv, 0, 0, BW, BH);
  liftCtx.globalCompositeOperation = 'multiply';
  liftCtx.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')';
  liftCtx.fillRect(0, 0, BW, BH);
  liftCtx.globalCompositeOperation = 'lighter';
  liftCtx.fillStyle = 'rgb(' + A + ',' + A + ',' + A + ')';
  liftCtx.fillRect(0, 0, BW, BH);
  /* THE SAME LAST MILE, ASKED AGAIN (#784). This composite runs after renderOverlay put the filter
     back on for the art it draws in display space, and it is a per-channel MAX against a copy of the
     room: in the darks - the deck, the near half of every wall - the lift wins, so whatever filter is
     on THIS blit is the filter the floor is delivered with. With smoothing left on, the crisp frame
     blit was undone exactly where #784 says the defect is, and the near deck stayed soft on the crisp
     tiers. So it asks blitCrisp too, and both copies of the room land on the same texel grid. */
  const smoothSave = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = !blitCrisp(GQ);
  ctx.globalCompositeOperation = 'lighten';
  ctx.drawImage(liftCv, 0, 0, BW, BH, 0, 0, DW, DH);
  /* The highlight shoulder, on the same buffer and by the same trick (see EXPOSE_TOP). `darken` is a
     per-channel MIN, so what the player gets is v' = min(v, v*G/255 + C): the pixel itself below the
     pivot and the folded line above it. G is the slope from (EXPOSE_T, EXPOSE_T) to (255, EXPOSE_TOP)
     and C is whatever puts the line back through the pivot at that slope, so BOTH ends are exact to
     within one luma and the fold is derived from the two lumas, not tuned: 200 -> 200, 255 -> 224.
     A channel already at or under the pivot is untouched by construction, so a saturated lamp tint
     loses only the channel that was clipping - which is a roll-off, not a desaturate.
     Everything drawn AFTER this - the bright pass reads bufCv and not this canvas, the lamp discs,
     the particles, the HUD - is untouched by the fold. That is why the recorded glow peaks barely
     move, but it is NOT "cannot move": a disc whose sprite lands on a deck that was already past
     EXPOSE_T is composited over pixels this term has folded, so it arrives lower with them - measured
     at the L3 lamp seat, disc peak 253 -> 242, the L0-L2 discs 248/250/250 unchanged and muzzle flash
     243-245 -> 242, all inside the bloom gate's PEAK_TOL. A pixel at 224 receives min(224, 224) = 224
     exactly, so this term cannot CREATE a clipped pixel; it can only ever remove one. */
  if (SHOULDER) {
    const G = Math.round(255 * (EXPOSE_TOP - EXPOSE_T) / (255 - EXPOSE_T));
    const C = Math.round(EXPOSE_T * (255 - G) / 255);
    liftCtx.setTransform(1, 0, 0, 1, 0, 0);
    liftCtx.globalCompositeOperation = 'source-over';
    liftCtx.drawImage(bufCv, 0, 0, BW, BH);
    liftCtx.globalCompositeOperation = 'multiply';
    liftCtx.fillStyle = 'rgb(' + G + ',' + G + ',' + G + ')';
    liftCtx.fillRect(0, 0, BW, BH);
    liftCtx.globalCompositeOperation = 'lighter';
    liftCtx.fillStyle = 'rgb(' + C + ',' + C + ',' + C + ')';
    liftCtx.fillRect(0, 0, BW, BH);
    ctx.globalCompositeOperation = 'darken';
    ctx.drawImage(liftCv, 0, 0, BW, BH, 0, 0, DW, DH);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.imageSmoothingEnabled = smoothSave;           // everything drawn after this is display-space art
}

/* ---- the glow's band gate (#221) ---------------------------------
   The disc a lamp draws is a SCREEN-space object, and until #221 it covered whatever pixels it
   landed on: a lamp standing on the datum painted additive light into the pixels of a pit a unit
   below it (level 2 roll 9: composited mean 183.8, centre-half 245.0, immovable by every lamp-intensity
   knob in the game), because splatLight's band term is a LIGHTMAP term and the glow is composited,
   never splatted - MAP.light never moved and neither did the picture.

   The gate is splatLight's own term, `|sourceFloor - floorAt(surfaceCell)| <= ZQ`, evaluated on the
   surface the pixel lands on instead of on a cell of the lightmap. Two shipped facts make that
   readable per pixel: `zbuf` has been a DISTANCE in every pixel since #163 (the only surviving
   Infinity is the horizon row, where dz * BH / 0 is arithmetic), and project() above is invertible -
   the surface a pixel shows sits `zbuf` metres along the ray `dir + plane * (2x/BW - 1)` from the
   eye, so backing that distance off by a few centimetres gives the AIR cell the ray came through,
   whose floor is the band the pixel belongs to. Not the camera's cell and not P.z: keyed on the
   camera's band, a player standing at a pit lip looking down at a lamp that is genuinely below them
   loses that lamp's glow from every pixel it lights, which is the wrong version this file refuses -
   cull's lip rows and alt's glow row are the controls that say so.

   On a flat level every open cell is at floor 0 and every source floor is 0, so the term is the
   literal true, no run is dropped, the fill is the one clipped rect it always was, and flatparity's
   PARITY triple does not move a byte. Everything that decides a sample is hoisted out of the pixel
   loop - the row's own (by - horizon) / BH and its row base, one multiply per sample, no
   transcendental and no ceilAt/floorAt call inside it (floorAt walks four neighbours and cost 5 % of
   the flat frame once already, from a cell crossing). */
let GLOWREC = null;                                  // opt-in glow recorder for tools/view.js alt, null in play
const GR = [];                                  // rect list handed to the fill loop, reused per lamp

/* Accepted runs of one screen row, merged down into as few rects as the geometry allows. A row whose
   runs match the row above it extends that rect instead of adding one, so a disc whose surface is one
   band costs one fillRect - the same call the flat world has always made - and only a disc that
   straddles a lip pays for the split. */
function glowBandRects(rx, ry, rw, rh, lf) {
  GR.length = 0;
  const ys = BH / DH, xs = BW / DW, x1 = rx + rw, y1 = ry + rh, N = MAP.w;
  const cell = MAP.cell, fz = MAP.fz, lo = lf - ZQ - 1e-9, hi = lf + ZQ + 1e-9;
  const st = Math.max(2, (rw / 32) | 0);        // one sample per this many device px along x
  const vs = Math.max(1, (rh / 64) | 0);        // ... and down y
  let prev = null;                              // previous row's runs, to merge a run of rows into one rect
  for (let Y = ry; Y < y1; Y += vs) {
    const by = (Y * ys) | 0;
    if (by < 0 || by >= BH) continue;
    const h = Math.min(vs, y1 - Y), base = by * BW;
    const runs = [];
    let rs = -1, re = 0;
    for (let X = rx; X <= x1; X += st) {
      const xe = Math.min(x1, X + st);          // this sample stands for [X, xe)
      let bx = (X * xs) | 0;
      if (bx < 0) bx = 0; else if (bx >= BW) bx = BW - 1;
      const dz = zbuf[base + bx];
      let ok = dz === Infinity;                 // the horizon row keeps the glow it always had
      if (!ok) {
        const cc = bx * 2 / BW - 1;
        for (let bk = 0; bk < 4 && !ok; bk++) {
          const rr = dz - (bk === 0 ? 0.05 : bk === 1 ? 0.2 : bk === 2 ? 0.5 : 1.2);
          const mx = (camX + rr * (dirX + planeX * cc)) | 0, my = (camY + rr * (dirY + planeY * cc)) | 0;
          if (mx < 0 || my < 0 || mx >= N || my >= N) continue;     // both axes, always
          const jj = my * N + mx;
          if (cell[jj]) continue;                                   // inside a wall: back up into the air
          const cf = fz[jj] * ZQ;
          ok = cf >= lo && cf <= hi;
        }
      }
      if (ok) { if (rs < 0) rs = X; re = xe; }
      else if (rs >= 0) { runs.push(rs, re); rs = -1; }
    }
    if (rs >= 0) runs.push(rs, re);
    let same = prev !== null && prev.length === runs.length;
    for (let i = 0; same && i < runs.length; i++) if (prev[i] !== runs[i]) same = false;
    if (same) for (let i = 0; i < runs.length / 2; i++) GR[GR.length - runs.length / 2 * 5 + i * 5 + 3] += h;
    else { for (let i = 0; i < runs.length; i += 2) GR.push(runs[i], Y, runs[i + 1] - runs[i], h, 1); }
    prev = runs;
  }
}

function drawLightGlow(q) {
  if (!q.glow) return;
  // Budget by lamps actually DRAWN, not by list index. The old `if (n++ > q.glow) break`
  // counted lamps it then skipped for being out of range or behind the camera, so on a
  // lamp-rich level the budget was spent on the first entries of LIGHTS and the lamps the
  // player could see never glowed at all. Nearest-first also spends it where it covers
  // the most screen, and keeps the los() raycasts bounded to what filling the budget needs.
  const cand = [];
  const mrg = DW * 0.25 + 1;                                  // rad is clamped to DW*0.25 on BOTH axes
  for (const L of LIGHTS) {
    if (L.noglow || L.doused) continue;
    // #353: a source standing ON a one-cell overlook
                                                            // deck. Its disc would be mostly OFF-band alpha -
                                                            // #221's defect at 0.074 of the disc against the
                                                            // 0.05 floor this row gates - so it lights the
                                                            // deck's floor and is not drawn as a disc. It is
                                                            // excluded while COLLECTING candidates, not at
                                                            // the draw site: the budget is by lamps drawn, and
                                                            // a light that merely displaces another lamp in
                                                            // the queue would still move which glows the
                                                            // player sees.
    const d = Math.hypot(L.x - camX, L.y - camY);
    if (d > 20 || d < 0.35) continue;
    const s = project(L.x, L.y, L.z !== undefined ? L.z : 0.55);   // the light's own altitude; 0.55 is the old hardcoded mid-room float
    if (!s || s.x < -mrg || s.x > DW + mrg || s.y < -mrg || s.y > DH + mrg) continue;
    cand.push([d, L, s]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  let n = 0;
  for (const c of cand) {
    if (n >= q.glow) break;
    const d = c[0], L = c[1], s = c[2];
    if (!los(camX, camY, L.x, L.y)) continue;
    const rad = Math.min(Math.max(10, (BH / s.d) * 0.55 * (DW / BH)), DW * 0.25);   // clamped: unclamped, a lamp at 1 m was a near-full-screen additive fill per lamp per frame
    const k = clamp((L.str || 0.8) * (1 - d / 22), 0, 1) * 0.5;
    const col = L.col || [255, 200, 130];
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad);
    g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${k * 0.7})`);
    g.addColorStop(0.45, `rgba(${col[0] * 0.8 | 0},${col[1] * 0.7 | 0},${col[2] * 0.55 | 0},${k * 0.22})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    // Intersect the fill with the viewport: an additive disc half off-screen used to pay
    // for its hidden half, and the gradient is positioned in canvas space either way.
    const rx = Math.max(0, s.x - rad), ry = Math.max(0, s.y - rad);
    const rw = Math.min(DW, s.x + rad) - rx, rh = Math.min(DH, s.y + rad) - ry;
    if (rw > 0 && rh > 0) {
      /* The source's own band, once per lamp, from the ONE derivation (js/20_level.js `lightBand`):
         a lamp's hover comes off, a z-less source is already on its floor, and a ceiling fitting
         (#413) states its floor explicitly. This call site used to restate the first two rules only,
         so a fitting hung under a slab got its glow rects cut to a band four quanta above the room -
         the glow the player was supposed to see ON the ceiling landed in the slab and vanished. */
      const lf = lightBand(L);
      glowBandRects(rx, ry, rw, rh, lf);
      for (let i = 0; i < GR.length; i += 5) {
        if (GR[i + 2] <= 0 || GR[i + 3] <= 0) continue;
        ctx.globalAlpha = GR[i + 4];
        ctx.fillRect(GR[i], GR[i + 1], GR[i + 2], GR[i + 3]);
      }
      ctx.globalAlpha = 1;
      if (GLOWREC) GLOWREC.push({ x: s.x, y: s.y, rad: rad, k: k, d: d, lx: L.x, ly: L.y, lz: L.z,
        lf: lf, str: L.str || 0.8, col: col, rects: GR.slice() });
    }
    n++;
  }
  ctx.restore();
}
function drawGrain(q) {
  if (!q.grain || !grainPat) return;
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = q.grain;
  grainSeed = (grainSeed + 1) % 7;
  ctx.translate(-(grainSeed * 13) % 96, -(grainSeed * 29) % 96);
  ctx.fillStyle = grainPat;
  ctx.fillRect(0, 0, DW + 96, DH + 96);
  ctx.restore();
}

/* project a world point to display pixels (for overlay drawing) */
/* project a world point to display pixels (for overlay drawing) */
function project(x, y, z) {
  const dx = x - camX, dy = y - camY;
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const tX = invDet * (dirY * dx - dirX * dy), tY = invDet * (-planeY * dx + planeX * dy);
  if (tY < 0.12) return null;
  const sx = (BW * 0.5) * (1 + tX / tY);
  const sy = horizon + (BH / tY) * (eyeZ - z);
  return { x: sx * (DW / BW), y: sy * (DH / BH), d: tY };
}

/* =================== overlay =================== */
function renderOverlay() {
  const q = GQ || QUAL[1];
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (q.grade && canFilter) ctx.filter = 'contrast(1.06) saturate(1.12) brightness(1.02)';
  ctx.drawImage(bufCv, 0, 0, DW, DH);
  ctx.filter = 'none';
  ctx.imageSmoothingEnabled = true;
  /* The exposure term, on the room and before anything else composites onto it - see EXPOSE_A. Two
     flat fills: `multiply` by (255-A)/255 is the gain, `lighter` with flat A is the offset, and the
     composed curve is v*(1-A/255)+A exactly. No `filter`, so the no-ctx.filter browser gets this
     picture rather than a game two stops darker. */
  if (q.expose > 0) drawExposure(q.expose | 0);
  if (q.bloom && bloomCv) drawBloom(q);
  drawLightGlow(q);
  const U = DH / 900;
  const cx = DW / 2 + shakeX * 0.5, cy = DH / 2 + shakeY * 0.5;

  /* particles */
  ctx.globalCompositeOperation = 'lighter';
  for (const p of PARTS) {
    const s = project(p.x, p.y, p.z);
    if (!s || s.d > 34) continue;
    const col = BW * (s.x / DW) | 0, prow = clamp(BH * (s.y / DH) | 0, 0, BH - 1);
    if (col < 0 || col >= BW || zbuf[prow * BW + col] < s.d - 0.35) continue;
    const life = p.life / p.max;
    const r = Math.max(1, (p.size * BH / s.d) * (DW / BH) * (0.6 + 0.9 * life));
    ctx.globalAlpha = Math.min(1, life * 1.3) * (p.add ? 0.85 : 0.75);
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 1.6);
    g.addColorStop(0, p.col);
    g.addColorStop(p.add ? 0.5 : 1, p.add ? p.col : 'rgba(0,0,0,0)');
    if (p.add) g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(s.x, s.y, r * 1.6, 0, TAU); ctx.fill();
    if (r < 2.2) { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.fill(); }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

  /* exit marker when open */
  if (S.exitOpen && S.mode === 'play') {
    const s = project(exitX, exitY, 1.15);
    if (s) {
      ctx.globalAlpha = 0.5 + 0.35 * Math.sin(S.t * 5);
      ctx.fillStyle = '#7ff0ff'; ctx.font = `700 ${14 * U}px ui-monospace,monospace`; ctx.textAlign = 'center';
      ctx.fillText('▼ EXIT', clamp(s.x, 40 * U, DW - 40 * U), clamp(s.y, 30 * U, DH - 30 * U));
      ctx.globalAlpha = 1;
    }
  }

  /* muzzle flash light */
  if (S.flash > 0.02) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, DH * 0.85);
    const c = S.flashCol;
    g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${0.20 * S.flash})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, DW, DH);
  }

  if (S.mode === 'title') {
    ctx.fillStyle = 'rgba(4,6,12,.42)'; ctx.fillRect(0, 0, DW, DH);
    ctx.restore();
    return;
  }
  if (P.deadT > 0) {
    ctx.fillStyle = `rgba(90,0,0,${Math.min(0.6, P.deadT * 0.35)})`; ctx.fillRect(0, 0, DW, DH);
  }
  /* damage vignette + low hp */
  const hurt = clamp(P.hurtT / 0.5, 0, 1);
  const lowhp = P.hp < LOW_HP ? (1 - P.hp / LOW_HP) * (0.35 + 0.25 * Math.sin(S.t * 6)) : 0;
  if (hurt > 0.01 || lowhp > 0.01 || P.deadT > 0) {
    const g = ctx.createRadialGradient(DW / 2, DH / 2, DH * 0.25, DW / 2, DH / 2, DH * 0.78);
    g.addColorStop(0, 'rgba(255,0,0,0)');
    g.addColorStop(1, `rgba(190,0,0,${clamp(0.25 * hurt + 0.4 * lowhp + (P.deadT > 0 ? 0.35 : 0), 0, 0.8)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, DW, DH);
  }
  /* ambient vignette */
  const vg = ctx.createRadialGradient(DW / 2, DH / 2, DH * 0.35, DW / 2, DH / 2, DH * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, DW, DH);

  if (P.deadT === 0) drawCrosshair(U, cx, cy);
  drawDamageDirs(U);
  drawGrain(q);
  drawHUD(U);
  drawTargetStatus(U, cx, cy);
  if (S.showMap) drawMinimap(U);
  drawFeed(U);
  if (S.bannerT > 0) {
    ctx.globalAlpha = clamp(S.bannerT, 0, 1);
    ctx.textAlign = 'center';
    ctx.font = `800 ${20 * U}px "Segoe UI",system-ui`;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(DW / 2 - 330 * U, DH * 0.15 - 20 * U, 660 * U, 34 * U);
    ctx.fillStyle = '#ffe3c8'; ctx.fillText(S.banner, DW / 2, DH * 0.15 + 5 * U);
    ctx.globalAlpha = 1;
  }
  if (S.perf) {
    ctx.textAlign = 'left'; ctx.font = `600 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = '#7fe8a0';
    ctx.fillText(`FPS ${S.fps}  buf ${BW}x${BH}  ${q.name}  sprites ${drawCalls}  decals ${DECALS.length}  parts ${PARTS.length}  enemies ${ENEMIES.length}`, 12, DH - 12);
  }
  ctx.restore();
}

/* ---------------- crosshair ---------------- */
function drawCrosshair(U, cx, cy) {
  const w = WEAPONS[P.weapon];
  const spread = (w.spread * (1 - P.ads * 0.55)) * 900 + 6 + Math.min(14, Math.hypot(P.vx, P.vy) * 3);
  const gap = clamp(spread, 5, 34) * U, len = 7 * U, th = Math.max(1, 2 * U);
  ctx.strokeStyle = S.hitMark > 0 ? '#ff7b5a' : (P.mag[P.weapon] === 0 ? '#ff4a4a' : 'rgba(230,245,255,.85)');
  ctx.lineWidth = th; ctx.lineCap = 'round';
  for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ax * gap, cy + ay * gap); ctx.lineTo(cx + ax * (gap + len), cy + ay * (gap + len));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(cx - th / 2, cy - th / 2, th, th);
  if (S.hitMark > 0) {
    const k = S.hitMark / 0.16, s2 = (10 + (1 - k) * 8) * U;
    ctx.strokeStyle = S.headMark > 0 ? '#ffe06a' : '#ff6a4a'; ctx.lineWidth = 2.4 * U;
    for (const [ax, ay] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + ax * s2 * 0.4, cy + ay * s2 * 0.4); ctx.lineTo(cx + ax * s2, cy + ay * s2); ctx.stroke();
    }
  }
}
/* Keep inspection on the original read-only ray query, independent of caller-side shot instrumentation. */
const targetStatusHitscan = hitscan;
/* ADS target inspection uses the same ray as the shot, so walls, props and band faces cannot
   reveal a hostile through cover. It is a read-only query: aiming never changes damage or AI. */
function targetedStatusEnemy() {
  if (S.mode !== 'play' || P.deadT > 0 || !mouse.rdown || P.ads < 0.85) return null;
  const hit = targetStatusHitscan(P.ang, pitchTan(), 46, 0);
  const e = hit.enemy;
  return e && e.state !== 'dead' && e.hp > 0 ? e : null;
}
function drawTargetStatus(U, cx, cy) {
  const e = targetedStatusEnemy();
  if (!e) return;
  const hp = Math.max(0, Math.ceil(e.hp));
  const max = Math.max(1, Math.ceil(e.maxhp || e.type.hp));
  const x = cx, y = cy + 42 * U;
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,14,.78)';
  ctx.fillRect(x - 70 * U, y - 17 * U, 140 * U, 42 * U);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${14 * U}px ui-monospace,monospace`;
  ctx.fillStyle = '#ffdcc0'; ctx.fillText(`${hp}/${max}`, x, y - 5 * U);
  ctx.font = `700 ${10 * U}px ui-monospace,monospace`;
  ctx.fillStyle = e.alert ? '#ff6a4a' : '#8fa6bf';
  ctx.fillText(e.alert ? 'ALERT' : 'IDLE', x, y + 12 * U);
  ctx.restore();
}
function drawDamageDirs(U) {
  if (!S.dmgDirT || S.dmgDirT <= 0) return;
  const a = S.dmgDir - P.ang, k = clamp(S.dmgDirT / 0.9, 0, 1);
  ctx.save(); ctx.translate(DW / 2, DH / 2 + shakeY * 0.3); ctx.rotate(a);
  ctx.globalAlpha = k * 0.9; ctx.strokeStyle = '#ff3b2a'; ctx.lineWidth = 5 * U; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, DH * 0.22, -0.32, 0.32); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(DH * 0.22, -8 * U); ctx.lineTo(DH * 0.22 + 10 * U, 0); ctx.lineTo(DH * 0.22, 8 * U); ctx.stroke();
  ctx.restore(); ctx.globalAlpha = 1;
}

/* ---------------- weapon viewmodel ----------------
   The gun is GEOMETRY: js/13_mesh.js authors it in metres and rasterizes it into the same buffer as
   the world, with the same projection, the same depth array and the same scene light every body uses.
   It used to be ~200 lines of canvas paths composited into the DISPLAY buffer after bloom, which is
   not the same thing at all: those pixels had no depth, could not be occluded or lit, did not
   foreshorten, and could not be placed in the world the shots travel through.

   SEAT, IN METRES. The rig is one anchor plus one rotation, both derived from the player, so the gun
   is rigid in the view and yet lives in the world the raycaster walks:
     anchor = (P.x, P.y, eyeZ) + M * L,   M = [gun's right | gun's up | bore],
     L = (right offset + bobX, -(drop + bobY + crouch + swap), -recoil travel)
   M's yaw is P.ang TRAILED BY VM.lag (see the look-lag note below: a turn swings the rig about the
   eye, it does not slide it), its pitch is the shot's own, and its third column is the UNIT FIRING
   RAY: (cos rigAng*cos p, sin rigAng*cos p, sin p) with tan p = pitchTan() = aimPx()/BH, which is the
   direction `hitscan` marches (js/30_entities.js:109 uses dx=cos(ang), dy=sin(ang), oz=eyeH(), slope
   tanP). The barrel therefore points where the shot goes, at every pitch and every yaw, and the
   muzzle's perpendicular distance from the shot ray is hypot(Lx, Ly) by construction - row (c) in
   tools/view.js measures it, and reports the one place the two disagree: the shot leaves the eye at
   eyeH() while the picture - and so this rig - is drawn from the CLAMPED eye height (js/40_render.js
   clamps eyeZ into the cell's habitable band), so a shot fired inside a crawlspace leaves from a
   different height than the gun that appears to fire it. That predates this pass and is not fixed here.
   Pitch enters this rig ONCE, as its rotation: the renderer draws pitch as a shift of `horizon`, not
   as a rotation of the projection, and a bore rotated by atan(pitchTan()) lands back on screen centre
   through that shift exactly - which is the property that makes the crosshair mean the muzzle points
   at it, and the property a px-per-pitch sway term would break.

   THE PX-TO-METRES CONVERSION, because the bob and recoil terms below are the art's own numbers and
   re-tuning them would change how the gun MOVES: js/13_mesh.js projects Y = horizon + BH*(eyeZ-z)/ty
   into a buffer upscaled by DH/BH, so a vertical offset of d device px at forward distance t is
   d*t/DH metres, and a lateral one is 2*d*planeLen*t/DW: the device-px part (BW/DW of it is in the
   raster) comes from the canvas, and the metres-per-plane-unit part is PLANELEN, because the horizontal
   field is the camera plane while the vertical field is 2 metres at unit depth. Omitting planeLen was
   the bug this line now documents: it painted 1/planeLen = 1.35x the art's travel at hip and made the
   amount track the field of view (3.1x in ADS, where planeLen is 0.324) instead of the projection.
   Both are evaluated at the gun's mean reach (VMSIT.t), which is exact for a term
   that translates the whole rig and approximate for its rotation.

   DEPTH - THE DECISION: ALWAYS NEAREST, implemented by drawing against a swapped depth array
   (js/13_mesh.js `o.near`) rather than by writing a nearer band. Arithmetic: the gun occupies 0.12 m -
   the rasterizer's own near-plane clip, which is where the forearms run out - to 0.86 m (a full-length
   muzzle flash), while the nearest surface the world can put there is a wall face the player is
   standing inside - perp distance ~0 - which the wall pass writes into zbuf as ~0, and the occlusion
   rule is the rasterizer's `if (occ < z) continue`. Against that value a test would cull the gun
   whenever the player hugs a corner, and against zbuf's other sentinel - 0 in columns where no wall
   was hit, which already silently culls billboards - a test would punch holes in the sky. Neither is a
   foreground object the gun must respect, and the art this replaced composited over everything, so
   "always nearest" is also the parity choice. Writing a *nearer* band instead would additionally make
   every later sprite/particle test fail against the gun, which is wrong in particular for the
   particles renderOverlay draws after this buffer is composited.

   It cannot punch a hole in legitimate foreground because the swap is DIRECTIONAL: the frame's zbuf is
   neither read nor written while the view model draws, so the frame's depth is exactly what it was and
   only these pixels' TEST is disabled. The scratch is not an all-Infinity void either - it is a real
   depth buffer for the gun's own 60 parts, cleared over the rectangle the previous frame's rig wrote.
   Self-occlusion has to stay on: the gun is boxes and open tubes whose faces overlap in screen space,
   and a draw that orders them by emit order is a draw whose correctness depends on which part happened
   to be authored first (the art's fixed order only worked because a vector painter cannot put the far
   wall of a barrel in front of the near one). What the gun legitimately covers is anything closer than
   the muzzle - a grunt's face pressed against the bore, which is what it should hide.

   LIGHT: the multiply is the world's own (AMB + li*lt*sh) at the PLAYER's cell, so a dark room darkens
   the gun, and two readability terms are applied because a mesh has no painted gradient to lean on -
   VMFLOOR floors the MULTIPLIER at 0.5, which is the 2-D art's own dark-room value (`0.5 + 0.5*cellLi`),
   and VMRIM adds `RIMC*(1-|N.V|)` in OUTPUT space, never as a multiplier: the albedo averages 30..58,
   so multiplying it cannot brighten anything (AGENTS, #17). Both are module globals so the probe can
   A/B them to numbers; both are measured in row (d). */
const VMSIT = {
  f: 0.245, r: 0.105, d: 0.115,      // hip: the grip top, metres forward / right / BELOW the eye
  af: 0.190, ar: 0.016, ad: 0.034,   // shouldered: on the centre line, and the SIGHT line at eye height
  t: 0.30,                           // the reach the device-px terms above are converted at
};
/* #632 THE HIP POSE IS PER WEAPON, AND IT IS A CARRY, NOT A MOUNT.
   VMSIT alone gave pistol, shotgun and rifle ONE hip seat: three different objects placed at one
   point with one heading, which is why the standing frame reads as hardware bolted to the camera and
   why three rounds of view-model work all landed in ADS - the ADS endpoints were the only pose the
   rig had per weapon. Every term below is a HIP term: it is multiplied by (1 - ads), so at full ADS
   the rig lands on VMSIT.af/ar/ad exactly as before and the sight picture this repo has records for
   does not move by one pixel.
   `f/r/d` is where the grip top sits: a long gun is carried further out and lower because its stock
   would otherwise stand through the chest, a pistol stays high and inboard near the armpit.
   `cant` is roll (the muzzle tips inboard, the way a gun hangs off a shoulder) and `yaw` is the
   heading offset the same shoulder produces. Both ramp out as the gun comes onto the sight line,
   because a shouldered gun is ON the ray: the bore term in VMROT's third column is untouched by the
   ADS branch, and at ads=1 both offsets are exactly zero.
   The hands do not get their own numbers: `MESH.weapon` authors them onto the grip, so moving the
   seat and canting the gun is what moves the hands onto the part they hold. THAT CLAIM IS NOT YET
   PRICED. `tools/view.js` has no hip-contact row: nothing measures hand surface against weapon
   surface at the hip, so these seats put the hands WHERE THEY WERE AUTHORED FOR, at a new offset, and
   the `viewmodel` probe only asserts the hands are inside the frame and cover their recorded share of
   it. A seat whose grip moved out from under the hands would still be green here. #632 keeps that
   clause open; until a row exists this paragraph is a statement of intent, not a check. */
/* #632 TAKE TWO - THE CARRY, NOT THE CORNER. The three seats above were the first per-weapon hip pose
   this repo had, and the census says what they bought: three distinct SILHOUETTES (`hip distinct` now
   differs by 6351/4151/4134 px against a 2416 px sway band) and still no CONTACT - the pistol put
   1987 px of fist more than 8 px clear of any metal, at raster 465,311, which is 34 px below the
   picture's own lower edge. That is the arithmetic of "parked": the seat hung the gun 0.100-0.112 m
   below the eye at 0.25 m of reach, and a fist authored a further 0.040-0.050 m below the grip top
   lands at horizon + BH*(0.15/0.27) = one hundred and eighty seven rows down, out of the frame. The
   player saw the gun, and two wrists entering the bottom edge of the picture. Nothing else in the
   frame can fix that, because the gripping surface was never inside the picture.
   So the carry moves in the two ways a carry is legible, and in nothing else. The SEAT is unchanged
   from the three values above: a first cut of this increment also lifted `d` by two to three
   centimetres, which did bring the fists back into the frame but made the rig paint 30 % larger at the
   hip than at the sight line and put a fist fully in frame at hip painting MORE of itself than the same
   fist at ADS - a scale change wearing a pose change, and `viewmodel`'s `hands` row is exactly that
   check. The lift is out. What stays is `yaw` and the hand seat in js/13_mesh.js.
   `yaw` is non-zero here for the first time: a shouldered gun points its muzzle INBOARD, across the
   body, rather than straight down the view. SIGN: the rig's heading is `P.ang + VM.lag + yaw` (see the
   rotation block below) and the seat sits at POSITIVE `r`, which is the player's right, so the yaw that
   turns the muzzle toward the centre line is NEGATIVE. The first cut of this had the sign backwards and
   the whole rifle slid further into the corner - its hip box reached x 1.00 of the frame where main's
   stopped at 0.97 - which is the defect this row exists to remove, arrived at by accident. The three
   values are ranked by barrel length (pistol least, rifle most), which is the one cue outside the
   silhouette that tells a shotgun from a rifle while neither is aimed, and every term here ramps to
   exactly zero at full ADS, because a gun that is ON the sight line is on the ray.
   MAGNITUDE IS BOUNDED BY A LEGIBILITY GATE, NOT BY TASTE. `tools/view.js bands` gates #164's step-lip
   crease at ZERO columns whose band is missing, and a carried barrel that crosses the centre line paints
   OVER that crease in the columns where a step lip projects through the middle of the frame. Measured on
   this tree: at -0.015 / -0.018 / -0.021 and above, six of bands' sixty-four rows go red with "3 columns
   with no band at all" on L0's face lip and L3's face and walk lips (296 of 299 and 176 of 179 columns,
   where main and yaw 0 read 299 of 299 and 179 of 179); at -0.010 / -0.012 / -0.014 all sixty-four are
   green. So the carry is legible but shallow - the muzzle points inboard without hiding the edge you step
   on. `viewmodel`'s `sway travel` band gets strictly safer as the yaw shrinks (main reads 0.890 at yaw 0,
   this reads 0.886 at the shipped numbers), and the silhouette ranking bands by barrel length is unchanged
   because the three terms stay ordered. No threshold in either probe was moved to get here. */
const VMHIP = {
  pistol:  { f: 0.247, r: 0.098, d: 0.100, cant: 0.030, yaw: -0.010 },
  shotgun: { f: 0.250, r: 0.118, d: 0.106, cant: -0.028, yaw: -0.012 },
  rifle:   { f: 0.252, r: 0.126, d: 0.112, cant: -0.032, yaw: -0.014 },
};
let VMFLOOR = 0.5, VMRIM = 0.08;     // the two readability terms - see row (d)
const VMROT = new Float32Array(9);
/* The rig's world anchor, published for the probes the way VM's sway state already is: row (c) puts
   the muzzle on the firing ray from here plus VMROT's third column and MESH.muzzleFor(kind), so the
   claim about the barrel is arithmetic over numbers the frame actually used, not a re-derivation. */
const VMPOS = new Float32Array(3);

function drawViewModel() {
  const w = WEAPONS[P.weapon], ads = P.ads, k = P.kick;
  const dt = Math.min(0.05, Math.max(0.0005, (VM.now = performance.now(), (VM.now - (VM.t || performance.now())) / 1000)));
  VM.t = VM.now;
  // look-rate sway: the gun lags the camera instead of being welded to it
  let dAng = P.ang - (VM.ang !== undefined ? VM.ang : P.ang);
  while (dAng > Math.PI) dAng -= TAU; while (dAng < -Math.PI) dAng += TAU;
  VM.ang = P.ang;
  const aim = 1 - ads * 0.8;
  /* Look lag, in the rig's OWN unit. The art kept this as a screen-space slide (`VM.vx`, device px,
     added to the anchor) because a canvas-path gun has no heading to lag - and the same term applied
     to a world-seated rig is not the same physics: a px slide does not depend on where the geometry
     is, so it cannot be checked against the projection at all. Here a turn trails the gun's HEADING
     behind the camera's by VM.lag radians, which rotates the whole rig about the eye and therefore
     moves each part by its own perspective amount - row (b) in tools/view.js measures that against
     the projection and fails a build whose gun is welded to the display buffer. At the art's own
     ceiling (a 6 rad/s whip) the trail is 0.05 rad = 3 deg, which displaces the muzzle by ~45 device
     px: the same order the art's 10 px slide had at the grip, larger at the barrel because the
     barrel is further away. The gun no longer slides sideways when you turn; it swings.
     PITCH IS NOT A SWAY TERM. The art also damped a pitch-RATE term into VM.vy to stop a screen-space
     gun from staying put while the picture slid past it; that compensation is the reason it existed,
     and a rig that carries the pitch in its own rotation is already doing the same job exactly. Left
     in, it was a pitch measurement in the wrong unit - device px of look-delta - smuggled into metres
     of world offset, so looking up fast made the gun SINK IN THE WORLD. What survives is the vertical
     VELOCITY term: the body's own rise and fall, which the rig cannot know from its seat. */
  VM.lag = damp(VM.lag || 0, clamp(-dAng / dt, -6, 6) * 0.0083 * aim, 9, dt);
  VM.vy = damp(VM.vy || 0, (P.vz || 0) * 4 * (DH / 900) * aim, 8, dt);
  const mv = P.moving() ? 1 : 0, sp = P.sprint ? 1 : 0;
  const bobX = Math.sin(P.bobPhase) * (9 + 9 * sp) * (DH / 900) * mv * aim;
  const bobY = Math.abs(Math.cos(P.bobPhase)) * (7 + 9 * sp) * (DH / 900) * mv * aim - (P.air ? 6 * (DH / 900) : 0);
  const rl = P.reloadT > 0 ? clamp(1 - P.reloadT / w.reload, 0, 1) : P.reloadT > -0.01 ? 1 : 0;
  const swap = P.swapT > 0 ? P.swapT / 0.34 : 0;
  const mz = Math.max(0, S.muzzle || 0);
  const MPPY = VMSIT.t / DH, MPPX = 2 * planeLen * VMSIT.t / DW;   // see the header: metres per device pixel

  // reload choreography: magazine out, replacement in, action cycled - the art's own staging, and
  // every term below is now a TRANSFORM of the rig rather than a translation of a screen anchor
  let magOut = 0, slideBack = 0, shellIn = 0, pump = 0, rlDrop = 0, rlRoll = 0;
  if (rl > 0 && rl < 1) {
    const t = rl;
    if (w.kind === 'shotgun') {
      shellIn = t < 0.45 ? Math.sin(t / 0.45 * Math.PI) : 0;
      pump = t > 0.45 && t < 0.8 ? Math.sin((t - 0.45) / 0.35 * Math.PI) : 0;
      slideBack = t > 0.8 ? Math.sin((t - 0.8) / 0.2 * Math.PI) * 0.5 : 0;
    } else if (w.kind === 'rifle') {
      magOut = t < 0.34 ? Math.sin(t / 0.34 * Math.PI) : 0;
      slideBack = t > 0.72 ? Math.sin((t - 0.72) / 0.28 * Math.PI) : 0;
    } else {
      magOut = t < 0.42 ? Math.sin(t / 0.42 * Math.PI) : 0;
      slideBack = t > 0.66 ? Math.sin((t - 0.66) / 0.34 * Math.PI) : 0;
    }
    rlDrop = (magOut * 26 + shellIn * 44 + pump * 16) * (DH / 900);
    rlRoll = magOut * 0.05 - shellIn * 0.03;
  } else if (P.reloadT > 0) { rlDrop = 34 * (DH / 900); }

  // the rotation: yaw from P.ang trailed by the look lag, pitch from the shot's own slope, roll from
  // the swing and the walk
  const p = Math.atan(pitchTan());
  const HP = VMHIP[w.kind] || VMHIP.pistol, carry = 1 - ads;   // #632: hip terms only, see VMHIP
  const rigAng = P.ang + VM.lag + HP.yaw * carry;
  const roll = -(VM.lag * 0.07 + (P.moving() ? Math.sin(P.bobPhase) * 0.012 * (0.4 + 0.6 * sp) : 0) + k * 0.0011 + rlRoll) +
    HP.cant * carry;
  const ca = Math.cos(rigAng), sa = Math.sin(rigAng), cp = Math.cos(p), sp2 = Math.sin(p), cr = Math.cos(roll), sr = Math.sin(roll);
  // columns: the player's right, the gun's up, the bore = the unit firing ray (see the header)
  const rx = -sa, ry = ca, rz = 0, ux = -ca * sp2, uy = -sa * sp2, uz = cp, bx = ca * cp, by = sa * cp, bz = sp2;
  const X0 = rx * cr + ux * sr, X1 = ry * cr + uy * sr, X2 = rz * cr + uz * sr;
  const Y0 = -rx * sr + ux * cr, Y1 = -ry * sr + uy * cr, Y2 = -rz * sr + uz * cr;
  VMROT[0] = X0; VMROT[1] = Y0; VMROT[2] = bx;
  VMROT[3] = X1; VMROT[4] = Y1; VMROT[5] = by;
  VMROT[6] = X2; VMROT[7] = Y2; VMROT[8] = bz;

  // the local anchor, in the gun's own frame: metres right / up / forward of the eye
  const Lx = HP.r + (VMSIT.ar - HP.r) * ads + bobX * MPPX * (1 - ads * 0.6);
  const Ly = -(HP.d + (VMSIT.ad - HP.d) * ads) - (bobY + VM.vy + k * 1.5 * (DH / 900) + swap * 300 * (DH / 900) +
    P.crouch * 13 * (DH / 900) - ads * DH * 0.05 + rlDrop) * MPPY;
  const Lz = HP.f + (VMSIT.af - HP.f) * ads - k * 0.0016;      // recoil travels the gun straight back
  const ax = playerEyeX() + X0 * Lx + Y0 * Ly + bx * Lz;
  const ay = playerEyeY() + X1 * Lx + Y1 * Ly + by * Lz;
  const az = eyeZ + X2 * Lx + Y2 * Ly + bz * Lz;
  VMPOS[0] = ax; VMPOS[1] = ay; VMPOS[2] = az;

  MESH.draw({
    /* `ads` goes INTO the pose state, it does not only move the seat: the geometry now reads it, because
       the hands are authored to come in with the gun instead of sitting rigid while the gun closes on the
       eye (#499 - see VMADS in js/13_mesh.js). It is a term of the pose, so it is a term of the key. */
    mdl: MESH.weapon(w.kind, { mz, magOut, slideBack, pump, shellIn, ads }),
    x: ax, y: ay, z: az, rot: VMROT,
    near: true,                       // the depth decision, stated in the header
    body: 0,                          // NOT a body: COV must stay 0 under the gun (#183) - contrast
                                      // measures bodies, and this paints over them
    cell: cellIdx(P.x, P.y),          // the room you are IN, not the wall the muzzle points at
    floor: VMFLOOR, rim: VMRIM,
  });
}

/* ---------------- HUD ---------------- */
function drawHUD(U) {
  const pad = 22 * U, baseY = DH - pad;
  ctx.textBaseline = 'alphabetic';
  /* health / armor */
  const bw = 250 * U, bh = 16 * U;
  const hpw = clamp(P.hp / 100, 0, 1);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 10 * U;
  ctx.fillStyle = 'rgba(6,10,16,.72)'; ctx.fillRect(pad - 6 * U, baseY - bh * 3.3, bw + 12 * U, bh * 3.3 + 12 * U);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(pad, baseY - bh * 2.2, bw, bh);
  ctx.fillStyle = hpw > 0.6 ? '#4fd06a' : hpw > 0.3 ? '#e0b23c' : '#e0452f';
  ctx.fillRect(pad, baseY - bh * 2.2, bw * hpw, bh);
  ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(pad, baseY - bh * 1.05, bw, bh * 0.7);
  ctx.fillStyle = '#3ea0ff'; ctx.fillRect(pad, baseY - bh * 1.05, bw * clamp(P.armor / 100, 0, 1), bh * 0.7);
  ctx.font = `800 ${34 * U}px "Segoe UI",system-ui`; ctx.textAlign = 'left';
  ctx.fillStyle = hpw < 0.3 ? '#ff8a6a' : '#e9f2fb';
  ctx.fillText(String(Math.max(0, Math.ceil(P.hp))).padStart(3, '0'), pad, baseY - bh * 2.55);
  ctx.font = `600 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = '#8fa6bf';
  ctx.fillText('VITALS', pad + 96 * U, baseY - bh * 2.7);
  ctx.fillText('ARMOR ' + Math.round(P.armor), pad + 96 * U, baseY - bh * 1.35);
  ctx.fillText(P.armorPolicy, pad + 184 * U, baseY - bh * 1.35);
  if (P.bankedKit) {
    ctx.fillStyle = '#7ee08a';
    ctx.fillText('FIELD KIT +15 · N TO USE', pad, baseY + 2 * U);
  }
  const staminaPct = clamp(P.stamina, 0, 1);
  ctx.fillStyle = 'rgba(6,10,16,.72)'; ctx.fillRect(pad - 6 * U, pad + 20 * U, bw + 12 * U, 32 * U);
  ctx.fillStyle = P.sprintLocked ? '#ff8a6a' : '#8fa6bf';
  ctx.fillText('STAMINA ' + String(Math.round(staminaPct * 100)).padStart(3, '0'), pad, pad + 34 * U);
  ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(pad, pad + 40 * U, bw, 6 * U);
  ctx.fillStyle = P.sprintLocked ? '#e0452f' : staminaPct < 0.3 ? '#e0b23c' : '#8de0c0';
  ctx.fillRect(pad, pad + 40 * U, bw * staminaPct, 6 * U);

  /* ammo */
  const w = WEAPONS[P.weapon];
  ctx.textAlign = 'right';
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 10 * U;
  ctx.fillStyle = 'rgba(6,10,16,.72)'; ctx.fillRect(DW - pad - 240 * U, baseY - bh * 3.3, 240 * U, bh * 3.3 + 12 * U);
  ctx.restore();
  const magPct = P.mag[P.weapon] / w.mag;
  ctx.font = `800 ${40 * U}px ui-monospace,Menlo,monospace`;
  ctx.fillStyle = P.mag[P.weapon] === 0 ? '#ff5a4a' : (magPct < 0.34 ? '#ffbe6a' : '#eaf3fd');
  ctx.fillText(String(P.mag[P.weapon]).padStart(2, '0'), DW - pad - 74 * U, baseY - bh * 0.35);
  ctx.font = `700 ${20 * U}px ui-monospace,monospace`; ctx.fillStyle = '#8fa6bf';
  ctx.fillText('/' + P.reserve[P.weapon], DW - pad, baseY - bh * 0.35);
  ctx.font = `700 ${12 * U}px ui-monospace,monospace`; ctx.fillStyle = '#ff9a5a';
  ctx.fillText(w.name, DW - pad, baseY - bh * 2.6);
  ctx.fillStyle = '#7f93ac';
  ctx.fillText('GL ' + P.gren + '   ' + (P.reloadT > 0 ? 'RELOADING' : (P.mag[P.weapon] ? 'READY' : 'PRESS R')), DW - pad, baseY - bh * 1.6);
  if (P.reloadT > 0) {
    const pr = 1 - P.reloadT / w.reload;
    ctx.fillStyle = 'rgba(255,160,80,.85)'; ctx.fillRect(DW - pad - 240 * U, baseY - bh * 1.45, 240 * U * pr, 3 * U);
  }
  /* weapon slots */
  ctx.textAlign = 'right';
  for (let slot = 0; slot < P.carried.length; slot++) {
    const i = P.carried[slot];
    const on = i === P.weapon;
    const y = baseY - bh * (3.9 + (P.carried.length - 1 - slot) * 0.85);
    ctx.font = `700 ${12 * U}px ui-monospace,monospace`;
    ctx.fillStyle = on ? '#ffd9b0' : 'rgba(150,170,195,.55)';
    ctx.fillText((i + 1) + '  ' + WEAPONS[i].name + (on ? '  ' + P.mag[i] + '/' + P.reserve[i] : ''), DW - pad, y);
  }

  /* objective */
  const left = enemiesLeft();
  ctx.textAlign = 'center';
  ctx.font = `700 ${13 * U}px ui-monospace,monospace`;
  ctx.fillStyle = 'rgba(150,175,205,.9)';
  const obj = S.exitOpen ? 'EXIT PORTAL ONLINE — GET THERE' : 'ELIMINATE HOSTILES';
  ctx.fillText(obj, DW / 2, pad + 16 * U);
  ctx.font = `800 ${26 * U}px ui-monospace,monospace`;
  ctx.fillStyle = S.exitOpen ? '#7ff0ff' : (left < 4 ? '#ffb04a' : '#ffdcc0');
  ctx.fillText(S.exitOpen ? LEVELS[S.level].name : left + ' LEFT', DW / 2, pad + 44 * U);
  if (S.exitOpen) {
    // compass arrow toward exit
    const a = Math.atan2(exitY - P.y, exitX - P.x) - P.ang;
    ctx.save(); ctx.translate(DW / 2, pad + 74 * U); ctx.rotate(a); ctx.translate(-22 * U, 0);
    ctx.fillStyle = '#7ff0ff'; ctx.beginPath(); ctx.moveTo(22 * U, 0); ctx.lineTo(4 * U, -8 * U); ctx.lineTo(8 * U, 0); ctx.lineTo(4 * U, 8 * U); ctx.closePath(); ctx.fill();
    ctx.restore();
    const d = Math.hypot(exitX - P.x, exitY - P.y);
    ctx.fillStyle = 'rgba(127,240,255,.8)'; ctx.font = `700 ${11 * U}px ui-monospace,monospace`;
    ctx.fillText(d.toFixed(1) + 'm', DW / 2 + 46 * U, pad + 78 * U);
  }
  if (S.mode === 'play' && atReturnArrival()) {
    const y = DH * 0.72;
    ctx.fillStyle = 'rgba(5,10,16,.78)';
    ctx.fillRect(DW / 2 - 250 * U, y - 30 * U, 500 * U, 62 * U);
    ctx.textAlign = 'center';
    ctx.font = `800 ${15 * U}px ui-monospace,monospace`; ctx.fillStyle = '#7ff0ff';
    ctx.fillText('P: RETURN TO SECTOR ' + (S.returnTrip.fromLevel + 1), DW / 2, y);
    ctx.font = `600 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = 'rgba(200,220,235,.9)';
    ctx.fillText('ONE TRIP · CURRENT SUPPLIES KEPT', DW / 2, y + 20 * U);
  }
  if (S.mode === 'play' && atExitPortal()) {
    const returning = S.returnTrip && S.returnTrip.phase === 'previous';
    const y = DH * 0.72;
    ctx.fillStyle = 'rgba(5,10,16,.78)';
    ctx.fillRect(DW / 2 - 250 * U, y - 30 * U, 500 * U, (returning ? 82 : 102) * U);
    ctx.textAlign = 'center';
    ctx.font = `800 ${15 * U}px ui-monospace,monospace`; ctx.fillStyle = '#7ff0ff';
    ctx.fillText(returning ? 'PRESS ENTER TO RETURN TO SECTOR ' + (S.returnTrip.toLevel + 1) : 'PRESS ENTER TO ADVANCE · +15 HP', DW / 2, y);
    if (!returning) {
      ctx.font = `600 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = '#c8e05a';
      ctx.fillText('U: 12 AMMO → +1 GRENADE   I: 15 HP → +12 AMMO   O: 1 GRENADE → +6 AMMO', DW / 2, y + 20 * U);
      ctx.fillStyle = '#7ee08a';
      ctx.fillText('N: BANK +15 HP / ADVANCE', DW / 2, y + 40 * U);
    }
    ctx.font = `600 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = 'rgba(200,220,235,.9)';
    ctx.fillText(returning ? 'NO SECOND CLEAR RECOVERY' : 'STAY TO COLLECT SUPPLIES', DW / 2, y + (returning ? 40 : 60) * U);
  } else if (S.mode === 'play' && atClosedExitPortal()) {
    const y = DH * 0.72;
    ctx.fillStyle = 'rgba(5,10,16,.78)';
    ctx.fillRect(DW / 2 - 240 * U, y - 30 * U, 480 * U, 58 * U);
    ctx.textAlign = 'center';
    ctx.font = `800 ${14 * U}px ui-monospace,monospace`; ctx.fillStyle = '#ffd166';
    ctx.fillText('HOLD ENTER TO ABANDON — NO CLEAR RECOVERY', DW / 2, y);
    ctx.font = `600 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = 'rgba(200,220,235,.9)';
    ctx.fillText('RELEASE TO KEEP FIGHTING', DW / 2, y + 20 * U);
  }
  ctx.textAlign = 'left';
  ctx.font = `600 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = 'rgba(120,145,175,.75)';
  const mm = Math.floor(S.runT / 60), ss = Math.floor(S.runT % 60);
  ctx.fillText(`${LEVELS[S.level].name}  ·  T+${mm}:${String(ss).padStart(2, '0')}  ·  ACC ${P.shots ? Math.round(P.hits / P.shots * 100) : 0}%`, pad, pad + 14 * U);
  if (S.returnMark) {
    const dx = S.returnMark.x + 0.5 - P.x, dy = S.returnMark.y + 0.5 - P.y;
    const raw = Math.atan2(dy, dx) - P.ang, a = Math.atan2(Math.sin(raw), Math.cos(raw)), d = Math.hypot(dx, dy);
    const dir = d < 0.05 ? 'HERE' : Math.abs(a) < Math.PI / 4 ? 'AHEAD' : Math.abs(a) > Math.PI * 0.75 ? 'BEHIND' : a > 0 ? 'RIGHT' : 'LEFT';
    ctx.save(); ctx.translate(pad + 7 * U, pad + 34 * U); ctx.rotate(a);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(10 * U, 0); ctx.lineTo(-5 * U, -5 * U);
    ctx.lineTo(-2 * U, 0); ctx.lineTo(-5 * U, 5 * U); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.textAlign = 'left'; ctx.font = `700 ${11 * U}px ui-monospace,monospace`; ctx.fillStyle = '#ffd166';
    ctx.fillText(`RETURN ${dir} ${d.toFixed(1)}m`, pad + 20 * U, pad + 38 * U);
  }
}

function drawFeed(U) {
  ctx.textAlign = 'right';
  const y0 = DH * 0.31;
  for (let i = 0; i < feed.length; i++) {
    const f = feed[i];
    ctx.globalAlpha = clamp(f.t / 0.6, 0, 1);
    ctx.font = `700 ${12 * U}px ui-monospace,monospace`;
    ctx.fillStyle = 'rgba(4,8,14,.5)'; ctx.fillRect(DW - 20 * U - 230 * U, y0 + i * 18 * U, 230 * U, 15 * U);
    ctx.fillStyle = f.col; ctx.fillText(f.text, DW - 26 * U, y0 + 12 * U + i * 18 * U);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

function drawReturnMark(U, x0, y0, s) {
  if (!S.returnMark) return;
  const mx = x0 + (S.returnMark.x + 0.5) * s, my = y0 + (S.returnMark.y + 0.5) * s;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(mx, my - 3 * U); ctx.lineTo(mx + 3 * U, my);
  ctx.lineTo(mx, my + 3 * U); ctx.lineTo(mx - 3 * U, my); ctx.closePath(); ctx.fill();
}

let mmLayer = null, mmCtx = null, mmKey = '', mmRevealed = -1, mmBuild = -1;
/* Minimap band cue (#164): an air cell's ink carries which floor it is on, relative to the level's
   modal band (MAP.fzBase). Index 0 is the colour this function used before the cue existed, so a flat
   level maps every cell there and paints exactly what it painted then; only a stepped level adds ink,
   and a staircase reads as a run of cells going lighter while a pit reads as warming away from you. */
const MMBAND = ['rgba(120,74,46,.9)', 'rgba(110,69,45,.9)', 'rgba(99,64,44,.9)', 'rgba(86,60,44,.9)',
  'rgba(28,48,70,.9)',
  'rgba(52,96,120,.9)', 'rgba(68,122,148,.9)', 'rgba(86,148,174,.9)', 'rgba(108,178,204,.9)'];
function drawMinimap(U) {
  const size = Math.min(DW * 0.2, DH * 0.24), pad = 18 * U;
  const x0 = DW - size - pad, y0 = pad + 6 * U, s = size / Math.max(MW, MH);
  const key = MW + 'x' + MH + '|' + (size | 0);
  if (!mmLayer) { mmLayer = document.createElement('canvas'); mmCtx = mmLayer.getContext('2d'); }
  if (key !== mmKey || S.revealed < mmRevealed || (S.revealed !== mmRevealed && S.t - mmBuild > 0.25) || mmLayer.width !== (size | 0)) {
    mmLayer.width = size | 0; mmLayer.height = size | 0;
    mmCtx.setTransform(1, 0, 0, 1, 0, 0);
    mmCtx.fillStyle = 'rgba(5,9,15,.92)'; mmCtx.fillRect(0, 0, size, size);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (!explored[y * MW + x]) continue;
      const ci = y * MW + x;
      mmCtx.fillStyle = MAP.cell[ci] !== 0 ? 'rgba(126,156,192,.5)'
        : MMBAND[4 + Math.max(-4, Math.min(4, (MAP.fz[ci] | 0) - (MAP.fzBase | 0)))];
      mmCtx.fillRect(x * s, y * s, s + 0.75, s + 0.75);
    }
    mmKey = key; mmRevealed = S.revealed; mmBuild = S.t;
  }
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = 'rgba(4,7,12,.72)'; ctx.fillRect(x0 - 4 * U, y0 - 4 * U, size + 8 * U, size + 8 * U);
  ctx.drawImage(mmLayer, x0, y0, size, size);
  ctx.strokeStyle = 'rgba(120,150,180,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x0 - 4 * U, y0 - 4 * U, size + 8 * U, size + 8 * U);
  // pickups
  for (const k of PICKUPS) {
    if (k.dead || !explored[(k.y | 0) * MW + (k.x | 0)]) continue;
    ctx.fillStyle = k.type === 'health' ? '#5ce07a' : k.type === 'armor' ? '#4ab0ff' : k.type === 'gren' ? '#c8e05a' : '#ffcf6a';
    ctx.fillRect(x0 + k.x * s - 1.5 * U, y0 + k.y * s - 1.5 * U, 3 * U, 3 * U);
  }
  // enemies (visible / close)
  for (const e of ENEMIES) {
    if (e.state === 'dead') continue;
    const d = Math.hypot(e.x - P.x, e.y - P.y);
    if (d > 14 || !los(e.x, e.y, P.x, P.y)) continue;
    ctx.fillStyle = e.alert ? '#ff5a3c' : 'rgba(255,110,70,.55)';
    ctx.beginPath(); ctx.arc(x0 + e.x * s, y0 + e.y * s, Math.max(1.6, s * 0.5), 0, TAU); ctx.fill();
  }
  // exit
  ctx.fillStyle = S.exitOpen ? '#7ff0ff' : 'rgba(120,140,160,.6)';
  ctx.beginPath(); ctx.arc(x0 + exitX * s, y0 + exitY * s, Math.max(2, s * 0.7), 0, TAU); ctx.fill();
  drawReturnMark(U, x0, y0, s);
  // player
  ctx.save();
  ctx.translate(x0 + P.x * s, y0 + P.y * s); ctx.rotate(P.ang);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(s * 1.4, 0); ctx.lineTo(-s * 0.8, -s * 0.8); ctx.lineTo(-s * 0.4, 0); ctx.lineTo(-s * 0.8, s * 0.8); ctx.fill();
  ctx.restore();
  ctx.textAlign = 'left'; ctx.font = `600 ${10 * U}px ui-monospace,monospace`; ctx.fillStyle = 'rgba(140,170,200,.7)';
  ctx.fillText('M · MAP', x0, y0 + size + 14 * U);
  ctx.restore();
}
