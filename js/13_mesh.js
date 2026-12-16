/* ==================================================================
   Procedural 3D character meshes + a software triangle rasterizer. DEV-only.

   Why this exists: js/11_rig.js draws characters as flat billboards whose
   "yaw" is one of 8 buckets, each a re-layout of the skeleton in 2D. This
   path builds the same proportions as volumetric geometry, so a body has
   sides, a real depth per pixel and - the part a billboard cannot do -
   self-occlusion: an arm behind a torso is hidden by the torso.

   Since #72 the enemy list IS the caller: js/40_render.js hands every enemy to MESH.draw with the
   four pose signals the billboard used to feed js/11_rig.js. DEV.mesh() is the second caller and
   draws extra bodies over a rendered frame, so the two paths can still be A/B'd against each other.

   Depth: the framebuffer's zbuf is one perpendicular distance per PIXEL
   (js/40_render.js:50), not per screen column as it was when this rasterizer
   was first written. Two consequences, both handled in tri():
   - the occlusion test is zbuf[y*BW+x] < z, the same strictly-nearer rule the
     billboard and particle paths use (js/40_render.js:690, :836), so a body
     clips against floors and ceilings the wall pass never wrote;
   - the rasterizer WRITES its own depth there, which is what makes a body
     occlude itself. Read-only depth gives painter's order instead, and the
     model emits torso boxes before arm tubes, so a far arm painted through a
     chest looked like a feature. Pass {self:false} to get that back as a
     negative control.
   The writes are transient: castGround fills every row of zbuf on the next
   frame (js/40_render.js:247,272,296), and DEV.mesh runs after renderWorld.
   ==================================================================*/
const MESH = (function () {

  // proportions in fractions of total body height - kept in sync by the assert below
  /* How a body dies (#82). `die` is DIEV rows per kind, and the row IS the death: topple angle,
     the fall direction as a yaw term (see draw - it is free, so a sideways corpse costs no extra
     vertex set), per-limb hip swing / knee bend / shoulder raise, and how far it sinks. Row 0 of
     every kind is the pose that shipped before variants existed, down to the number, so a corpse
     that rolls 0 dies exactly the way it used to and every contrast number measured against it
     still means what it said. The rows differ per kind on purpose: a hound's legs go out stiff,
     a brute's mass takes it down off-axis, and a grunt crumples the way it always did.
     Limb arrays are indexed the way the leg/arm loop is: [0] = -side (the body's right), [1] =
     +side. sw is the hip swing from straight down (+ forward), bd the knee bend off that, aa the
     shoulder raise (+ forward and up) and sa the forearm relative to it. */
  const SPEC = {
    grunt: {
      aspect: 0.62, hip: 0.50, sh: 0.815, head: 0.915, headR: 0.068, torso: 0.235, hipLat: 0.055, shLat: 0.098, thigh: 0.245, shin: 0.235, upper: 0.175, fore: 0.165, limb: 0.040, arm: 0.031,
      gun: { len: 0.34, cal: 0.016, mag: 0.055 },   // #78: held by the right hand, laid forward along the aim
      die: [
        { tp: 1.35, yw: 0.0, sw: [0.45, -0.45], bd: [0.85, 0.85], aa: [0.50, 0.50], sa: [-0.20, -0.20], sk: 0.02 },
        { tp: 1.20, yw: TAU * 0.25, sw: [0.80, -0.15], bd: [0.40, 1.15], aa: [1.15, 0.20], sa: [-0.30, -0.55], sk: 0.03 },
        { tp: 1.55, yw: 0.30, sw: [0.10, 0.35], bd: [1.30, 1.05], aa: [0.10, 0.25], sa: [-0.45, -0.40], sk: 0.05 },
      ],
    },
    hound: {
      aspect: 1.02, hip: 0.50, sh: 0.72, head: 0.80, headR: 0.095, torso: 0.48, hipLat: 0.10, shLat: 0.13, thigh: 0.21, shin: 0.21, upper: 0.17, fore: 0.17, limb: 0.038, arm: 0.034,
      die: [
        { tp: 1.35, yw: 0.0, sw: [0.45, -0.45], bd: [0.85, 0.85], aa: [0.50, 0.50], sa: [-0.20, -0.20], sk: 0.02 },
        { tp: 1.45, yw: -TAU * 0.25, sw: [0.70, -0.70], bd: [0.20, 0.25], aa: [0.85, -0.30], sa: [-0.15, -0.60], sk: 0.02 },
        { tp: 1.25, yw: 0.60, sw: [0.85, -0.25], bd: [0.35, 1.00], aa: [0.65, 0.10], sa: [-0.55, -0.25], sk: 0.04 },
      ],
    },
    brute: {
      aspect: 0.80, hip: 0.44, sh: 0.775, head: 0.855, headR: 0.080, torso: 0.33, hipLat: 0.075, shLat: 0.16, thigh: 0.205, shin: 0.20, upper: 0.20, fore: 0.18, limb: 0.052, arm: 0.046,
      gun: { len: 0.46, cal: 0.024, mag: 0.075 },    // a brute's weapon is a slab; the hound authors none
      die: [
        { tp: 1.35, yw: 0.0, sw: [0.45, -0.45], bd: [0.85, 0.85], aa: [0.50, 0.50], sa: [-0.20, -0.20], sk: 0.02 },
        { tp: -1.15, yw: 0.0, sw: [0.20, -0.20], bd: [0.30, 0.30], aa: [1.00, 0.90], sa: [0.35, 0.30], sk: 0.03 },
        { tp: 1.30, yw: -TAU * 0.25, sw: [0.55, -0.10], bd: [1.10, 0.45], aa: [0.20, 0.75], sa: [-0.50, -0.15], sk: 0.06 },
      ],
    },
  };
  // js/11_rig.js COL: SKIN=armor, DARK=dark, CLOTH=cloth, decoded to numbers
  const SKIN = { grunt: [58, 66, 80], hound: [65, 82, 47], brute: [67, 48, 79] };
  const DARK = { grunt: [35, 42, 53], hound: [35, 44, 26], brute: [36, 26, 44] };
  const CLOTH = { grunt: [74, 85, 104], hound: [92, 112, 64], brute: [90, 64, 104] };

  /* THE AUTHORED DEFAULT, not the shipped limb count. A part that sets no `ns` — every prop tube, the
     whole held rig, the neck — is built with this many faces, and it is deliberately NOT the tier term:
     on a PROP the face count is also the ring's seam period (`RING` below), and on the VIEW MODEL it is
     the machined-ring floor (`1.5 · ns / (2π · WS_CYC)` = 14.3 mm here, the number recorded below at
     :839). Limbs take their count from the renderer's tier table through `limbSides()` (#954), because a
     limb's face count is ONLY a silhouette. Tris per grunt at rest, measured by `stats`: 276 at 8 sides. */
  const NS = 6;
  const RC = new Float32Array(NS * 2);
  for (let i = 0; i < NS; i++) { const a = i * Math.PI * 2 / NS; RC[i * 2] = Math.cos(a); RC[i * 2 + 1] = Math.sin(a); }
  const GUNM = [30, 34, 42], GUNM2 = [46, 52, 62];   // gunmetal: darker than every SKIN above, so a held
  //                                                  object reads as an object, not as another limb
  /* The view model's tint register (#376): identity, so the cell's hue multiplies out of the weapon's
     light while its INTENSITY terms stay live. js/40_render.js calls the same thing TINT_WHITE and uses
     it for geometry drawn outside any map; it is not imported here because a draw() that reads a global
     from a later-loaded file for its OWN constant is a tie no reader can see from this file. */
  const TINT_NEUTRAL = [1, 1, 1];

  /* #611 the body's counter-pigment against the cast it stands in (see BODYHUE in js/00_core.js).
     BH_K is how much of the room's hue is taken back out of the body's paint: 1 cancels the cast to
     first order, 0 is the fixed-albedo form the separation rows are seen failing. BH_LO/BH_HI bound
     the multiplier so a strongly tinted cell cannot take a channel of a dark palette to nothing; the
     clamp is what makes the row's mean move by a tenth rather than by a third in the worst deal. */
  const BH_K = 1.0, BH_LO = 0.62, BH_HI = 1.45;

  /* #611 the figure-ground target and the clamp, in luma. FG_PUSH is how far he belongs from the surface
     behind him, and it is authored to sit ABOVE the bar the issue is written against - 8 luma, the step a
     player has to have before a hostile reads as a thing and not as a bump in the wall. The target shipped
     at 6, which is UNDER that bar, so a draw that landed exactly on target still arrived a beat late; the
     two sectors that fail the deployed 10 m read (ARCHIVE -0.3/-2.7 and THE STACK +1.0/+1.2) are draws
     sitting inside the old target, where the law is by construction inert or only half-paid. FG_FLOOR is
     the SAME 4 the probe already calls a separated edge (DLR/SEP_V at the top of tools/view.js contrast) -
     the trigger floor, so a draw that already separates by FG_PUSH pays nothing at all. FG_MAX is the most
     any one draw's mean value is allowed to move; since the push needs `FG_PUSH - |gap|` of move, any
     rail >= FG_PUSH is inert for every draw, so it is set equal to the target and stays what it is: a
     ceiling against a bad measurement, never the thing that decides where a draw lands. LUMW is Rec.709 -
     the weighting the row's own luma() uses - so the prediction and the measurement agree about what a
     luma is.
       The old 6 / 8.25 pair was measured at target 6, where the rail WAS the binding term: RING
     TRANSPORT's roll-5 brute read 2.7 luma because his shortfall needed more than the rail allowed, and
     8.25 was the smallest rail that cleared him. At target 9 the shortfall is at most 9, so a 9 rail
     binds on no draw of the sweep and the deal that needed the wider rail is paid by the TARGET instead -
     which is what the note above already said was the right lever ("raising the TARGET instead leaves
     that deal exactly where it is" is the same fact in the other direction). The warning that came with
     8.25 - a wider rail darkens draws that were already aiming correctly - is what the floor and the
     floor-of-FG_PUSH trigger still guard: only draws whose delivered step is under the target move, and
     only on the side they already sit. Measured on the sweep itself (JSDIR arms of this one line, so
     every other constant is byte-identical): worst deals 9.6 / 10.7 / 8.3 / 9.8 over the four levels at
     9 / 9 and the same four numbers at 9 / 12 - the rail agreeing with itself is the arithmetic above
     being true - against 6.5 / 5.3 / 5.3 / 8.1 shipped. The albedo floor two lines below bounds every
     draw regardless. */
  const FG_FLOOR = 4, FG_PUSH = 9, FG_MAX = 9, LUMW = [0.2126, 0.7152, 0.0722];

  /* #611 THE COLOUR HALF, armed by BODYFGC (see js/00_core.js). The value half above pays the step on ONE
     axis, and the row that gates this issue reads TWO: the eye separates a figure from its ground by
     brightness AND by hue, and the two are not interchangeable - the opponent coordinates
     `tools/view.js contrast` charges in are luma-normalised, so they are SCALE INVARIANT and no value
     term, however generous, can buy a single unit of the second one. Measured on `main` over the deals
     the deployed page actually cuts (`SEP_SEEDBASE=60 SEP_SEEDSTEP=1013 node tools/view.js contrast`):
     RING TRANSPORT's worst deal of twelve sits at 27.9 of the 4-luma value bar and 19.5 of the 20 colour
     bar - comfortably separated in brightness and inside a quarter-unit of invisible in hue. A room can
     therefore deal a hostile who is the right brightness in his background's colour family, which is the
     defect this issue was filed for, and it is still dealt rather than authored.
       Why not a wider palette: the kind's albedo is ONE fixed triple (SKIN/DARK/CLOTH below) and the
     room's tint multiplies over it, so a fixed hue separates in the rooms whose hue is far from the
     kind's and fails in the ones whose hue is close. The payment has to be CONDITIONAL on the delivered
     pair, exactly like the value half, and in the currency the row charges: put his mean and the surface
     behind him in that plane, and only when the step falls UNDER the trigger move him away from it along
     the line joining the two, with his mean luma held. FG_CFLOOR sits DELIBERATELY ABOVE the row's bar -
     a trigger at or under 20 could make the row green by defining the bar, which is the trap this repo
     already paid for once (#616's equal-paint reference). FG_CPUSH is the target, FG_CRAIL caps any one
     channel's mean move against a bad measurement, and the gain bounds cap what one draw may do.
       Holding his luma is the whole point of doing it as a solve rather than a tint: the value half above
     and the #407 distance rows price brightness, so a hue push that also spent luma would be a second
     spend of the same currency. It is ALBEDO, not light - a gain on (pixel - wash), so `texel * light`
     is what scales, the wash is charged once (#458) and no multiplier is added to the lamp field (#407).
     ONE read site, off with the BODYPAINT arm down so the paint arm still measures paint against light,
     and no billboard, prop or view-model copy - the argument BODYHUE makes. A draw whose delivered pair
     already separates pays nothing at all: it is inert, one read pass. */
  const FG_CFLOOR = 24, FG_CPUSH = 32, FG_CRAIL = 22, FG_CGLO = 0.6, FG_CHI = 1.6;

  /* #78: one subdivision knob for every part was the spike's last leftover - a thigh and a visor got
     the same 6-sided prism, so the silhouette faceted exactly where it is widest while the small parts
     were already over-tessellated. `ns` is a per-CALL register on the Builder, the same shape as `em`
     and the region register below, and rings are built once per side count rather than once per call
     (emit builds a pose, not a frame, but it must not allocate either). The limb count reads `S.gfx`,
     which is the index the renderer's own tier table is addressed by (`QUAL[clamp(S.gfx…)]`,
     js/40_render.js:91) - that is what "the geometry budget has no hook" was asking for: the top tier
     spends the extra sides, the lower tiers cost exactly what they cost today.
     #954 MOVES THAT DECISION INTO THE TIER TABLE. `NS_HI = 8` was selected by `S.gfx >= 2`, which made
     the only silhouette upgrade in the game an ULTRA-only secret: the shipped tier (BALANCED, the default
     `S.gfx = 1`) drew six-sided thighs at every range. The count is now the tier's `sides` term, priced by
     editing the constant and running `COST=1 ROUNDS=3 FRAMES=40 node tools/view.js anim` at twelve bodies
     (+1.5 % of the whole frame at 8, +2.0 % at 10, +4.4 % at 12 — see the table in js/40_render.js above
     the QUAL rows). Nothing reads `S.gfx` here any more. */
  const RINGS = { 6: RC };
  function ring(n) {
    let r = RINGS[n];
    if (!r) {
      r = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n; r[i * 2] = Math.cos(a); r[i * 2 + 1] = Math.sin(a); }
      RINGS[n] = r;
    }
    return r;
  }
  /* The tier's limb count, read from the renderer's table by function name so this file's load order
     cannot matter (`typeof` on an undeclared global is the one safe read). `NS` is the fallback for a
     harness that loads the mesh without the renderer, and it is the same 6 PERFORMANCE declares. */
  const segLimbs = () => (typeof limbSides === 'function' ? limbSides() : NS);

  /* How far a part reaches INTO the part it joins, in fractions of body height (#74). Parts that
     butt exactly leave a seam that opens at oblique yaw, because each box's silhouette edge is
     solved on its own; an overlap makes the junction one silhouette at every angle. */
  const JOIN = 0.02;

  /* How far the torso box's TOP face is lifted above the shoulder line, in fractions of headR (#80).
     The neck gap this tube used to fill was `head - 0.35*headR - sh` of flat DARK: 7.5% of a grunt's
     body height, and in a dim cell that band renders the same luminance as the wall behind it, so the
     geometry was stitched and the head still floated - a shading problem wearing a geometry fix, since
     the light-independent mechanism is a contact shadow (#18), not a rim (#33 floored one at AMB 0.19).
     Lifting the shoulders' top face into the bottom of the gap changes which face the eye gets there:
     a box top is flat-shaded against the key light (`sh = R0 + R1*N.KEY`, below) and carries the #232
     structure term, so it reads at any ambient, while a tube's side never can. The band left to the
     tube becomes 5.9% of a grunt's height and the shoulder plane carries the head's weight. */
  const SHOULDER_LIFT = 0.25;

  /* The neck tube's own radii, in fractions of headR (base, then crown). They are named because
     tools/view.js #80 has to know where the tube ENDS laterally: at the shoulder line the arm tubes
     start on the body's side, so a band window without a plan filter measures shoulders and calls the
     neck as wide as the torso. */
  const NECK_R0 = 0.62, NECK_R1 = 0.54;

  /* A headR fraction alone answers to the head, not to the torso the tube must not look like a gap beside
     (#80): the tube's share of its own torso BOX is 0.62*headR/(1.05*shLat) = 41% on a grunt, 43% on a
     hound and 29.5% on a brute - the mesh comment above calls 22% "a gap between two parts" and 36-41% "the
     part's own base", so brute sits alone below the regime its own file describes, because its shLat is 1.6x
     a grunt's while its headR is only 1.18x. The floor below leaves grunt and hound EXACTLY as they are
     (0.42*0.098 < 0.62*0.068 and 0.42*0.13 < 0.62*0.095, so their headR term still wins and their geometry
     is byte-identical) and takes brute to 40% - the same share of its torso a grunt has. The taper rides
     with the base. Proportioned this way, not in pixels: the painted band row measures the HEAD's envelope,
     because the head box is emitted after the tube and stamps the rows the probe samples (#80's rows print
     both numbers side by side so the difference stays visible). */
  const NECK_R_SHLAT = 0.42;
  const neckR = s => Math.max(s.headR * NECK_R0, s.shLat * NECK_R_SHLAT);

  /* The ceiling on how much NECK a player has to look at, in body-space metres above the shoulders' top
     face (#80). The two knobs above decide how wide the tube is and how far the shoulders reach up into
     its gap; neither decides how TALL the exposed column is, because that was authored as a headR
     fraction - `head - 0.35*headR` is the skull box's underside, so the column is whatever the head's
     own size leaves between its bottom and the shoulder plane. On a grunt that is 59 mm of a 1007 mm
     body: 5.9% of his height, 49 px of silhouette against a 114 px torso, and the band is a tube SIDE -
     the one face the shading cannot make read in a dim room (#33 floored an additive rim at AMB 0.19).
     That is why #80's own item 1 asks for the column measured at the shoulder line and under ~6%: the
     faces that DO read at any ambient are box tops, so the way to shorten a neck is to move the head
     down onto the shoulders rather than to paint the gap brighter.

     So the skull's underside is min(what the head authors, shoulder plane + NECK_MAX). It is a cap and
     not an offset, which is what keeps the other two kinds byte-identical: a hound's underside already
     sits 23 mm under the cap and a brute's 17 mm under it, so `min` returns their authored number and
     their geometry does not move at all; only the grunt - the kind the measurement is about - has slack
     to give, and gives 14 mm. Proportioned in metres and not in headR fractions on purpose: a headR
     fraction sinks a kind whose neck was already short (0.15*headR would have taken the hound's whole
     24 mm column to 10 mm, which is not a shorter neck but no neck). */
  const NECK_MAX = 0.045;
  const neckTop = s => Math.min(s.head - s.headR * 0.35, s.sh + s.headR * SHOULDER_LIFT + NECK_MAX);
  /* The skull box's own half-height, and the visor's height above the skull's CENTRE. Both named
     because the cap above moves the centre: `head + 0.6*headR` and `head + 0.7*headR` are written
     against the HEAD's authored height, so when the skull sinks onto its neck the visor box would stay
     at the old height and float out through the crown. Expressing the visor off the skull's centre is
     byte-identical wherever the cap does not bite (centre + 0.10*headR == head + 0.7*headR exactly) and
     keeps the visor in the same place ON the head where it does. */
  const HEAD_HH = 0.95, VISOR_DY = 0.10;

  /* The head box's half-width in fractions of headR - named for two reasons: it is the head's own
     silhouette width, and it is the LATERAL WINDOW tools/view.js #80 measures the neck band inside.
     The pixels between the head's underside and the shoulders' top face are the tube, the head box's
     underside seen from below and the torso box's top face, all of them inside the head's width; the
     arm tubes that also rise into those rows (their caps reach sh + arm, i.e. 0.847 on a grunt against
     a shoulder plane of 0.832) start at shLat, further out than the head is wide on every kind - grunt
     inner edge 0.068 m against a 0.060 m window, hound 0.0745 against 0.064, brute 0.236 against 0.104,
     in metres at the shipped scales. That is what keeps the row's mean from being the ARMS' SKIN
     colour while the neck itself goes unmeasured. */
  const HEAD_HW = 0.86;

  // boot-time drift detector: these three numbers must match js/11_rig.js SPEC
  const SRC = { hip: 0.50, torso: 0.235, limb: 0.040 };
  if (SPEC.grunt.hip !== SRC.hip || SPEC.grunt.torso !== SRC.torso || SPEC.grunt.limb !== SRC.limb)
    console.warn('MESH SPEC drifted from js/11_rig.js SPEC');

  /* ---- death variants (#82) -------------------------------------------------
     Until now the ONLY thing that made two corpses differ was which leg the loop happened to
     visit first (`sw = -0.45 * side`, js/13_mesh.js:201 on main - the discriminator was the loop
     index, not the enemy), so a firefight left twenty identical silhouettes behind. A kind now
     authors DIEV rows above and the variant is rolled AT SPAWN into e.dv, never at death: a
     death-time roll cannot be reproduced under DEV.tick, which never seeds RNG, so the live page
     could not be checked. Row 0 is the old pose, so nothing about the shipped picture changes. */
  const DIEV = 3;
  for (const k in SPEC) if (!SPEC[k].die || SPEC[k].die.length !== DIEV)
    console.warn('MESH SPEC.' + k + '.die must author exactly ' + DIEV + ' death variants');

  /* scratch, all hoisted: a triangle per call, no allocation in the draw loop
     (js/40_render.js pays for exactly this lesson - an out-param in a module
     global blocked inlining there; here the arrays are the hot path's own) */
  const MAXV = 1024;
  const VX = new Float32Array(MAXV), VY = new Float32Array(MAXV), VZ = new Float32Array(MAXV);
  // camera-space verts of the triangle being rasterized, then its clipped fan
  const CX = new Float32Array(3), CY = new Float32Array(3), CZ = new Float32Array(3);
  const OX = new Float32Array(4), OY = new Float32Array(4), OZ = new Float32Array(4);
  const SX = new Float32Array(4), SY = new Float32Array(4), IZ = new Float32Array(4);
  const cam = { x: 0, y: 0, dirX: 0, dirY: 0, planeX: 0, planeY: 0, invDet: 1, tx: 0, ty: 0, tz: 0 };

  let tris = 0, pxFilled = 0, trisCulled = 0, SELF = true;
  let BODY = false;                                   // o.body: a character, not a prop (COV stamp)
  /* #959 THE PLANE THE ROOM OWNS. A body draw that carries `zCap` (the governing ceiling of the column
     it stands in, asked for at the record in js/40_render.js) is clipped by THAT PLANE, not by a row:
     `tri()` asks every pixel for the altitude its OWN depth delivers and refuses it when that altitude is
     above `zCap`, so the part of the body inside the deck above him is never painted - no zbuf write, no
     colour, no coverage stamp - and the slab keeps its own pixels. ASKING THE PIXEL is load-bearing: the
     first cut hoisted ONE integer row at the body's centre depth, and the `vert` drawn-top census - which
     resolves each stamped pixel through this renderer's own inverse projection - found that row filling
     3 px of a grunt above its own ceiling at a 1.4 m seat, worst +0.026 m. A hoisted row is exact only at
     the depth it was solved at, and a body's front-to-back depth is a large fraction of the range close
     up, so the approximation is visible exactly where a body is biggest on screen.
     The test costs one multiply and one compare per pixel OF AN ARMED DRAW and nothing elsewhere: armed
     means the body's own crown (`z + scale`, the same top the hitscan window clips at, js/30_entities.js
     :195) is above its ceiling, which is false for every body that fits the air it stands in, for every
     prop, the orb and the rig. Below the plane the body is untouched - a COVERAGE clip, not a resize -
     which is the clause a drawn squash cannot pass, and the reason the frame now agrees with the two
     answers that already existed: the hitscan window clips this body's top to the same plane and `losZ`
     refuses a ray that leaves the band going up (`bandExitT`, kind 1). Until now the DRAW was the only
     one of the three that did not take them, so the picture showed a head that could be neither shot nor
     seen through. */
  let capOn = false, capK = 0;   // capK = BH * (eyeZ - zCap): the plane's own projected numerator
  /* #985 THE FACING CENSUS and the facing CULL, both probe-armed and both inert in play.
     CEN is null in the shipped build; a probe arms it with `MESH.setCensus(true)` and reads
     `MESH.census()`. It counts, for BODY draws only and split by the SIGN of the face's screen-space
     determinant (its winding as the camera sees it, arm 0 = det > 0, arm 1 = det < 0):
       tris      triangles that reached the rasterizer,
       proj      pixels whose barycentric test passed (the face projects INSIDE the buffer there),
       del       pixels the face actually painted (it passed the frame's depth test),
       lostBody  proj pixels that lost to a nearer surface the coverage mask calls a BODY,
       lostWorld proj pixels that lost to anything else (a wall, the floor, the void).
     The split is the question #983 asks: a body whose back-facing faces paint pixels is a body you
     can see THROUGH into its own far side, and `del` for arm 1 counts exactly that.
     BFC is the cull the census implies, and it is PROBE-ONLY and OFF in play: the claim it tests is
     that a watertight mesh's first hit along any ray is always a front-facing face, so the far side of
     a closed body can only win a pixel where the body's own near face never claimed it. `setCullBack(true)`
     is the A/B the row below runs against the two edge seats #983 files at; the shipped build never
     calls it, and at the filing seat the arm it removes is NOT the sheet - see the row in `stats`.
     CEN stays null in play, so the loop carries one predictable branch, not counters. */
  let CEN = null, BFC = false;
  /* #983 THE FACE-EXTENT GATE and its census, same shape as #985's pair above and for the same reason:
     the row that has to show this gate failing needs an arm that puts the shipped behaviour back WITHOUT
     deleting the measurement, so the gate's geometry question (does THIS face's own projected seam period
     fall under the slope the shipped law holds at that period?) is computed whether or not the answer is
     acted on. `FGON` is true in play
     and the shipped path never calls the setter; `FCS` is null in play, so the triangle loop carries one
     predictable branch and nothing per pixel. */
  let FGON = true, FCS = null;
  const newFcs = () => ({ faces: 0, engaged: 0, pxUng: 0 });
  /* #983 THE HALF-ON REJECT and its census, the same pair of registers for the same reason: the row that has
     to show the reject FAILING needs the head-before's bytes without deleting the measurement. ERJ is true
     in play and nothing in the shipped build calls the setter; ECS is null in play, so a BODY draw carries
     one predictable false branch. seen counts the BODY draws that reached the half-on test (tYc > 0.12) and
     rej the ones it refuses, so criterion 3 - "shown to remove draws, not add them" - is asked of the build
     instead of argued. ALLOCATED by the arm only, so play pays neither arrays nor counters. */
  let ERJ = true, ECS = null;
  const newEcs = () => ({ seen: 0, rej: 0, miss: 0 });
  /* #983 THE RAY-LENGTH DEPTH ARM and its census, the same pair again, for a lead that has to be CLOSED
     rather than re-argued: the proposal was to compare the body's depth against `zbuf` after multiplying it
     by `sqrt(1 + planeLen^2 * camX^2)` - the length of the pixel's own ray - on the theory that `zbuf` is
     written in that currency and the body in the other one. It is not: the wall march stores `perp`, the DDA
     parameter whose projection on `dir` IS the depth along the view axis (`dir . rdir = 1`, js/40_render.js:5179),
     and the body's `z` is `1/izi`, the same depth (`toCam`, js/13_mesh.js:2425). Both sides already agree; the
     factor is `|rdir| >= 1`, so arming it can only make the body LOSE pixels the frame's own test awards it -
     up to 1.16x at the border with `plane = 0.72`, i.e. a hostile in front of a wall at the edge of frame
     loses the wall that is BEHIND him. `RDT` is false in play and the shipped build never calls the setter;
     `RDC` is null in play, so a BODY pixel carries one predictable false branch. `seen`/`del` count the
     pixels that reached the compare and won them; `drop` counts the ones the shipped build delivers and the
     arm would take away, and `dropNearer` the ones of those where `zbuf` is strictly FARTHER than the body -
     pixels the frame itself says he owns. A build that ships the term makes `dropNearer` non-zero, which is
     exactly what `stats` bills. */
  let RDT = false, RDC = null;
  const newRdc = () => ({ seen: 0, del: 0, bad: 0, badCentre: 0, maxF: 1 });
  const newCen = () => ({ tris: [0, 0], proj: [0, 0], del: [0, 0], lostBody: [0, 0], lostWorld: [0, 0], culled: [0, 0] });
  let ALPHA = 1, FLASH = 0, TINT = null;               // per-draw terms the enemy list carries
  let EMIS = false, DIM = 0, EM = null;                // the light-exempt registers: entry-wide, per-vertex
  let PKN = 0;                                         // #371: is THIS triangle a lit prop face? see pkneeling
  /* Two terms only a view model needs, and both are A/B-able from tools/view.js because they are
     module registers rather than baked arithmetic:
     FLR  - a floor on the LIGHT MULTIPLIER, not an additive. The 2-D art multiplied its albedo by
            `0.5 + 0.5*cellLi + mz*1.5`, so its dark-room value was 0.5 of albedo; this path's
            multiplier is `AMB + li*lt*sh`, which at AMB 0.19 and a dark cell lands near 0.19 - 2.6x
            darker than the art ever was. 0.5 reproduces the art's floor AND keeps its 2:1 ratio
            between a dark cell and a lit one, which is what keeps row (d) able to darken at all.
     RIMK - the ADDITIVE half, in output space (`+ RIMC*rim`, never `*rim`): adding light to an albedo
            that averages 30..58 is the only thing that moves silhouette contrast (AGENTS, #17). The
            shape is the grazing-angle term `1 - |N.V|`, which needs no normal map and no gradient -
            the face normal and the vector to the eye are already computed two lines up. */
  let FLR = 0, RIMK = 0;
  const RIMC = [150, 176, 208];                       // a cool sky rim on warm metal
  /* #232 TORSO STRUCTURE. The shipped body is flat-shaded per TRIANGLE, so a grunt's chest is one
     box of ~26 px at 6 m carrying one luminance: its within-surface gradient measured 2.7 on the
     composited frame against 2.2-3.0 for the room behind it, and the material table's 6.3-6.7 is
     texel-space on art (#72) that the mesh no longer draws. A flat face cannot be given structure by
     a per-VERTEX value (tri() writes one packed colour per triangle), so this is a per-PIXEL term.
     Three rules, each because something else failed:
     - it is a ZERO-MEAN triangle wave, so it moves the gradient without moving the mean;
     - the constant is the SLOPE in luminance per screen pixel, not the amplitude: amplitude =
       SLOPE * projectedPeriod / 4, which is what a mip chain does for a wall texture and keeps the
       term from BOILING as the body turns (a fixed-amplitude seam at pixel period changes every
       pixel by slope*motion each frame - the failure mode that got the leg specular rejected);
     - the period is a fraction of AUTHORED BODY HEIGHT (TS_CYC seams per body unit), never pixels,
       so it does not thin out as poses get sharper, exactly as AGENTS.md says of the rim band. The
       mesh has no silhouette distance field to band on, so the band here is the grazing term
       `1 - |N.V|` - the same angle-correct stand-in RIMK uses above - floored by TS_BMIN so the
       face square to the eye, which is most of the chest, still reads.
     Legs and silhouette are untouched on purpose: a specular that rode the gait read as noise and
     shrinking the outline breaks the walk (both rejected, #232).
     #416 THE FADE WAS A CLIFF, AND THE CLIFF FELL INSIDE COMBAT RANGE. `TPR <= TS_MINP ? 0` spends the
     term at ONE projected period, and the two bodies that matter at 10 m land on opposite sides of it.
     Measured at a30bb45 by instrumenting the line below and running `node tools/view.js contrast`: a
     BRUTE at 10 m projects a 5.14 px seam period and keeps slope 9 (amplitude 11.56), while a GRUNT at
     the same 10 m projects 3.45 px - nineteen hundredths of a pixel under the gate - and lost ALL of
     it. His own surface then delivered 1.40 luma of slope per screen px against a deck behind him
     delivering 4.05, which is #457's ARCHIVE SUBLEVEL busyness row: the paint behind him was the
     sharpest thing in the frame. Nothing in the world got busier to cause that - the same row read the
     surface behind an ARCHIVE body at 2.47 luma/px on 2026-10-10 and 4.05 here, and what moved it is
     #19 giving the DECK its area detail back at range. The body was still fading out on an authored
     round number, so the two curves crossed at the range the game is played at.
       Aliasing is what the fade is for, and aliasing starts at the SAMPLE limit, near two pixels per
     cycle, not at 3.5. So a body that projects under the gate steps to ONE COARSER LEVEL of the same
     pattern (TCYC: half the seam density, so the period doubles back above the gate) instead of losing
     the term. The amplitude law is unchanged, so what stays constant across the step is the one thing
     the eye reads - luma per screen pixel - and a body walking through the boundary changes which
     seams it wears, not how bright it is. ONE step only: a second would put 2.5 seams across the 17 px
     silhouette of a body at 20 m, which is a stripe and not structure. The step is discrete because
     that is this engine's own convention: mip selection picks a level, it does not blend two (AGENTS,
     #19). Near the eye TPR is over 30 px, so level 0 runs with #232's arithmetic untouched and the
     recorded torso gradient still reads 2.52 / 2.17 / 2.52; everything that moves is a body far enough
     to have had no surface at all. */
  const TS_CYC = 10, TS_MINP = 3.5, TS_LMAX = 2, TS_SLOPE = 9, TS_MAX = 26, TS_BMIN = 0.45, TS_NSLOPE = 2.6000;
  /* #727 THE CEILING WAS THE CLIFF ON THE NEAR SIDE. TS_MAX 26 is the combat-range amplitude the law
     saturates at (slope 9 reaches it at TPR 11.6 px, ~25 m out), and it stays the ceiling all the way to
     the eye - so the ONE thing this file says stays constant, luma per screen pixel, is the one thing
     that falls: a brute's seam projects 49.7 px at the `scene 2 0` seat and ~190 px at 2 m, and 26 luma
     spread over 190 px is 0.27 luma per pixel against the 2.09 the same wave delivers at 6 m. The chest
     is not painted one value - the pinned 2 m seat reads 53 -> 87 across 241 columns - it is turning
     1.6x where the acceptance needs 2x, and it is the CAP doing it, not a fade (#760: the TS_MINP /
     TS_LMAX taper is far away at both ranges).
       So past a projected-period gate the seam keeps the law instead of the ceiling: the amplitude that
     holds luma-per-pixel at the value the wave already delivers at combat range, `2 * TS_MAX * 2 / TPR`
     held constant, is `TS_MAX * TPR / TS_PPX` with TS_PPX the 49.7 px of the recorded seat. That is
     #416 read on its near side - #416 stepped the pattern COARSER where it projected under TS_MINP; this
     lets the SAME pattern deepen where it projects over TS_NGATE, and the #533 byte clip in `tri` is
     what stops it, per triangle and per channel, wherever the armour is too dark or too bright to carry
     it, which is what keeps the wave zero-mean and the mean where #407 charges it. Props and the rig
     never enter this branch.
       #922 THE GATE WAS PARKED OUTSIDE COMBAT RANGE. 90 px was chosen as "beyond every recorded frame",
     and a frame is not a fight: a brute's seam projects 394/TPR metres, so 90 px is 4.4 m out - the
     distance a hostile closes to before he shoots. Between the gate and the ceiling the SAME ceiling that
     #727 rejected at 2 m was still being delivered, and it bottoms out AT the gate: 4 * TS_MAX * band /
     TPR with the ceiling constant is 104 * band / TPR, which FALLS as he walks in, reaching 1.16 luma/px
     at 4.4 m against the 2.09 the law holds past it - so the curve dips in the middle of the range a
     fight happens in and steps back up as he crosses 4.4 m. Measured on the frame at ABATOIR's arrival
     seat (`scene 2 0`, one body 5 m out, mean |L(x) - L(x-1)| over his own kept pixels): 0.553 luma per
     screen px against 1.778 in the room beside him, which is what "flat coloured cards" is.
       So the gate goes to its own crossover. `TS_MAX * TPR / TS_NPPX` returns TS_MAX at TPR = TS_NPPX by
     construction, so parking the gate there makes the curve CONTINUOUS rather than merely higher, and the
     delivered slope is 4 * TS_MAX * band / TS_NPPX = a constant from the gate out to arm's length - the
     one quantity this file says stays constant, read at the range it used to stop covering. It is not a
     threshold widened or a window moved: the law, its slope and its ceiling are the three numbers #727
     authored, and the only change is where the ceiling stops overriding them. Recorded frames are 7 m out
     or further (TPR 50 or under for the largest body), so the gate now sits just outside them and the
     bytes that move are bodies the player can actually fight - which is the point #727's note was making
     with a number borrowed from the frame list rather than from the law. */
  const TS_NPPX = 40.0, TS_NGATE = TS_NPPX, TS_NMAX = 96;
  /* #727 THE FLOOR HAD NO SLOPE, AND UP CLOSE THAT MADE IT THE WHOLE TERM. TS_BMIN is the amplitude a
     face SQUARE to the eye keeps when the grazing band gives it nothing, and it is a CONSTANT - so the
     luma-per-pixel a chest delivers falls off with range exactly as fast as the face gets bigger, which
     is the one thing #232 forbids ("what stays constant is the SLOPE, never the amplitude"). Measured
     on this head by printing TPR at the draw: a brute's torso carries its ONE #655 period (tcy 1.63) as
     a 49.7 px seam at the `scene 2 0` seat and a 190 px one at 2 m, because the period is a fraction of
     his own body and the eye is 2 m from it. At 190 px the floor is 0.45 * TS_MAX 26 = 11.7 luma of
     peak-to-peak spread over the chest: 0.08 luma per pixel, 110x under the slope TS_SLOPE holds at
     range, and the acceptance scan's own verdict on the deployed build is `one FLAT FIELD` with 0 of 21
     rows carrying any travel. Nothing was fading - the taper in TS_MINP / TS_LMAX is far away at both
     ranges, as #760 established.
       So the floor gets the law the rest of this file already runs: amplitude = SLOPE * projectedPeriod
     / 4, in TS_NSLOPE, floored at TS_BMIN * TS_MAX and capped at TS_MAX exactly like TAMP. TS_NSLOPE
     0.65 puts the crossover where the two measurements are: a brute keeps #232's floor beyond 5.3 m and
     a grunt beyond 4.4 m, so every recorded frame - all of them 7 m out or further - holds its byte, and
     only a body a player has closed to arm's length turns inside his own silhouette. The cap is what
     keeps this from being a brightness term: 26 luma is the same ceiling a grazing edge already carries,
     the wave stays zero-mean over the face, and the clip in `tri` still shallowes it on armour too dark
     to carry it (#533). Props and the view model read TS_BMIN unchanged - see TF at the draw.
       #922 THE FLOOR'S CROSSOVER HAS TO SIT WHERE THE CEILING'S DOES, OR THE FLOOR SPENDS BACK WHAT THE
     CEILING GIVES UP. The two terms multiply: what reaches the pixel is `4 * TAMP * TF / TPR`, so a
     ceiling let loose at TPR 49.7 and a floor still pinned to TS_BMIN 0.45 give `4 * TS_MAX * 0.45 /
     TS_NPPX` = 0.94 luma per px - under the 1.778 the room behind him delivers, and the frame agreed
     (0.754 measured with only the gate moved, against 1.778). The floor's own crossover sits at TPR =
     4 * TS_BMIN * TS_MAX / TS_NSLOPE, which is 72 px at TS_NSLOPE 0.65 - a brute's 5.5 m, inside the
     same combat band, so between 5.5 and 8 m the floor was the binding term and it was binding on a
     constant. Put the two crossovers on the SAME projected period and neither term can spend what the
     other buys: TS_NSLOPE = 4 * TS_BMIN * TS_MAX / TS_NPPX = 0.94, which is the same arithmetic #727 used
     to place 0.65, re-solved against the period this issue's own measurement names instead of the frame
     list. The cap is unchanged at TS_MAX and the clip unchanged, so the wave is still zero-mean; what
     moves is 1.83% of one frame's pixels, all of them inside one silhouette.
       #922 TAKE TWO THE LEVEL, NOT THE CROSSOVER. With the gate at its own crossover the slope a body
     square to the eye delivers INSIDE the gate is `TS_NSLOPE * TPR / TS_NPPX` - the ceiling and the
     period cancel, so one number sets the whole near field and it is 0.94 luma per px at the gate,
     against the 1.58 to 1.81 `contrast` measures in the room behind him at the same rows. The ratio the
     torso rows print is the frame's own answer: 0.79 / 0.93 / 0.91 dL-per-px against rooms of 1.58 /
     1.81 / 3.58 - ratios 0.50 / 0.52 / 0.25 - so a hostile at arm's length still arrives with half the
     surface his background has, which is the picture this issue was filed about. `TS_NSLOPE` is that
     level and it is the only one in the file, so it is what moves.
       It is moved to the largest value the file's own zero-mean rule will carry, not to a round number.
     Raising the face-on band raises the excursion `tri` is asked to paint, and where the armour is too
     dark or too bright to carry it the #533 clip shaves one side: the wave stops cancelling and arrives
     as a DC step. `contrast` gates exactly that (`torso gradient not paid by mean or edge`, DC floor
     TG_BIAS 1.20, main's number, UNMOVED). Measured in one harness on the same three seats, both arms
     either side of the same byte: TS_NSLOPE 1.79 buys torso 1.19 / 1.37 / 1.34 (ratios 0.75 / 0.76 /
     0.37) and costs DC 1.20 / 1.29 / 1.31 - three FAILs, a rectified seam; TS_NSLOPE 1.30 buys 0.83 /
     0.99 / 0.96 (0.52 / 0.55 / 0.27) at DC 0.85 / 0.91 / 0.93, inside the floor on all three, CONTRAST
     0 FAILURES of 127 rows. So 1.30 is the ceiling of this term, and the residual ratio - the deck and
     wall grain behind him is still the busier surface, worst case 0.27 - is NOT this term's to fix: it
     is the authored frequency of the paint behind him, and #922 says so in its own "Not this issue".
     The floor's crossover moves with it, to TPR = 4 * TS_BMIN * TS_MAX / TS_NSLOPE = 36 px, which is
     ~11 m for a brute: the far field past it still answers TS_BMIN and holds its byte, and the frames
     that move are the ones carrying a body inside ~11 m. Cap, clip, slope, ceiling, gate and every
     threshold in `contrast` are unchanged; no window, mask, fade or vignette is added.
       #922 TAKE THREE THE LEVEL THAT MAKES THE CURVE AN IDENTITY. Take two left a flat span: between
     the floor's crossover (TPR = 4 * TS_BMIN * TS_MAX / TS_NSLOPE) and the ceiling's gate (TS_NPPX) the
     ceiling is pinned at TS_MAX and the floor is on its own law, so `4 * TAMP * TF / TPR` reduces to
     TS_NSLOPE and the slope is a constant, whatever the range - 1.30 out there against the 2.093 =
     4 * TS_MAX / TS_NPPX this file already delivers inside the gate. A brute walked that span at 8 to
     11 m, so the flattest he ever looked was one band of combat range, and the reason was arithmetic:
     the ceiling-lost branch holds luma-per-pixel at 4 * TS_MAX / TS_NPPX by construction, and the floor
     reaches its own cap of 1.0 at TPR = 4 * TS_MAX / TS_NSLOPE. Those two are the same quantity only
     when TS_NSLOPE = 4 * TS_MAX / TS_NPPX = 2.093, which is what this is set to. At that value the
     floor's cap arrives at the projected period the ceiling's gate arrives at, so the two branches are
     one line: 2.093 luma per screen px from the eye out to TPR = 4 * TS_BMIN * TS_MAX / TS_NSLOPE =
     22.4 px, ~17.6 m for a brute, and the 8 m value the acceptance compares against is that same 2.093
     - the ratio it asks for is 1.00 by construction, not by tuning, and there is no step at the gate
     because there is no longer a branch boundary there.
       It is not a brighter body: 2.093 is what a hostile ALREADY delivers inside the gate, so the
     change extends a level the near field holds outward instead of raising it, and the far field past
     ~17.6 m still answers TS_BMIN byte for byte. WHY NO PROBE MOVED: at `contrast`'s own 3.5 m pose
     TPR is ~112 px, where TF is already pinned at its cap of 1.0 for any TS_NSLOPE, so torso grad, DC
     and every recorded torso/DC digit come back IDENTICAL (verified: `node tools/view.js contrast` on
     this tree is byte-identical to main's, and the 1.90 arm is too - the three prior null A/Bs were
     this, not a dead constant). The band this moves is 5 to 17 m, which no checked-in row seats a body
     in; `flatparity`, both smoke lanes and `cull` are the census that says nothing else moved, and the
     residual is measurement, not mechanism: a torso-slope row at 4/5/6/8 m in one room is what would
     gate this band rather than leave it to arithmetic. No threshold, window, tolerance, seed or census
     clause is moved and no reference was re-recorded, because none of them moved. */
  const TSC = [0.80, 1.00, 1.15];                   // slightly cool seams on warm armour
  /* 1/TSC, for the clip bound in `tri`: the excursion a channel can carry is its distance to the byte
     limit DIVIDED by its own multiplier, so the two tables cannot drift apart. TSC[2] is unused by the
     seam blend (green and blue share TSC[1]), so its reciprocal is carried for symmetry only. */
  const TSCR = [1 / TSC[0], 1 / TSC[1], 1 / TSC[1]];
  /* #533 PROPS WERE BEING FED ZEROS. The law above is the mesh's only surface term and it is set
     entirely by one number: the vertex register `this.s`, which `Builder.box` and `Builder.tube`
     fill with the authored x+z ONLY while `rg` is set, and `rg` was set for a body's torso and
     nowhere else. Every prop vertex therefore pushed 0, every prop triangle hit the `TK = 0`
     branch below, and a crate was three flat values across five thousand pixels (`props` at
     dfc7586: CRATE 3 face levels over 4771 px, BARREL 5 over 5221) while the deck under it carried a
     generated 64x64 texture with a mip chain.
       PS_SLOPE is the one number a prop needs that a body does not. TS_SLOPE 9 is armour's: it is
     9 luminance per screen pixel of a torso whose mean sits near 100, and a crate in a dim cell
     means 48 (`props`' own (E) control), so the same slope is a 45 luma peak-to-peak seam on a
     surface that is itself 48 - a zebra, not grain, and it would have walked straight through the
     #371 brightness contract. Props get the SAME law with a slope scaled to their own mean: the
     amplitude is still `SLOPE * projectedPeriod / 4`, so what stays constant as the player walks
     past is luma-per-pixel and never amplitude (the #232 rejection of a fixed-amplitude term), and
     past TS_MINP the same one-step coarsening applies. PS_MAX is the near-field ceiling, well under
     TS_MAX 26 because the surface it lands on is darker.
       The register itself needs no new term: a prop's authored geometry is in units of its OWN
     height and `scale` is that height in metres, so the projected period of a 1/TS_CYC slice is
     `BH*sc/(dist*TS_CYC)` exactly as for a body, and both the wave and its fade are already
     written against that quantity. */
  const PS_SLOPE = 4.1, PS_MAX = 14, PS_CYC = 25 / 3;
  /* #562 THE HANDS WERE BEING FED ZEROS TOO, and their own number is a PERIOD, not a slope. The law is
     unchanged - amplitude = SLOPE * projectedPeriod / 4, one coarsening past TS_MINP - but the rig's
     geometry is authored in METRES at scale 1, so TS_CYC's 10 seams per unit would put a period of 0.1 m
     across a hand that is 0.09 m across: a full triangle wave on a fist, which is the zebra #533 refused
     for a crate, bought back at 0.3 m from the eye. VS_CYC 4 puts the period at 0.25 m - a LITTLE OVER
     twice the mass it is shading - so what the eye gets across a fist is one monotone ramp: a lit side and
     a shaded side, which is the whole of the issue's second acceptance clause. VS_MAX is the near-field
     ceiling, under WS_MAX 12 because the fist has no machined seam to carry and 12 luma across a 60 px
     hand is an edge, not a surface. Nothing here is a threshold: bodies and props read the same three
     numbers they read before, and the branch is on the geometry's own authoring unit, not on a band.
       WHY THE FISTS KEEP THEIR OWN THREE AND DO NOT JOIN WS_* (#587/#594): the gun's metal and the hands
     are TWO OBJECT CLASSES INSIDE ONE DRAW - one `MDL`, one `TCYC` - and the two want counts 25x apart. A
     10 mm seam projects to ~20 px, so across a fist that is 60 px wide it runs three periods over the mass
     this note wants to ramp ONCE; TAKE FOUR's ring gate exists to keep exactly that off the rig's pipes,
     and it is paid for there by the pipe's own arc, which a hand does not have. So the law is keyed on the
     region a part was authored under (`wg` for the metal, `rg` for the hand) and not on `!!MDL`; see the
     draw site and `HD`. */
  const VS_SLOPE = 3.4, VS_MAX = 9, VS_CYC = 4;
  /* PS_HCYC is the height weight of a prop's structure coord (#533 take two), and it is NOT 1.
     The WOOD body of a crate spans 0.80 authored units in y and 0.72 in x and z (PROPGEO.crate half
     extents 0.36 / 0.40 / 0.36), and the zero-mean construction above only works if a face spans a
     WHOLE number of wave periods on EVERY axis it varies on: at weight 1 the y span is
     0.80 * 25/3 = 6.667 periods, so a third of a period is left unpaired at the top and bottom edge
     and the crate's mean moves - the exact failure #371 forbids, bought back through the second axis.
     0.9 makes both counts whole at BOTH levels of the coarsening: y spans 6.0 periods at TCYC and
     3.0 at TCYC/2 (x and z stay at 6 and 3), so the wave is still paired pixel-for-pixel on the
     vertical axis exactly as it already was on the horizontal one. It also says the grain runs at
     about 48 deg rather than 45, which is not a defect: a plank's grain is not diagonal by
     construction, and the number is the arithmetic above, not a look. */
  const PS_HCYC = 0.9;
  /* #587 THE VIEW MODEL WAS THE LAST OBJECT WITH NO SURFACE. `b.rg` was switched on at three sites in
     this file - drum staves (#533), crate planks (#533), body torso (#232) - and never once in a weapon
     builder, so every weapon vertex left `wBuild` with structure coord 0, every weapon triangle took the
     `TK = 0` branch of `tri`, and the gun painted one value per face: the rifle's 308 triangles at hip
     spread 14,430 pixels, about 47 px each, and each of those was FLAT. The gun is in the bottom-right of
     every frame, so it was the most persistent flat surface in the game.
       WS_CYC is the weapon's seam density and it is stated in METRES because that is the unit the rig is
     authored in (a box here is `0.0235, 0.0195` of a metre, not a fraction of the object's own height as
     a body or a crate is): 100 seams per metre = one seam every 10 mm of gun, which is the width of a
     machined milling pass. The projected-period law is unchanged - `BH*sc/(dist*CYC)` - and it reads
     correctly for the rig because the rig's `scale` is 1 and its geometry is in metres, so the quantity
     the law produces is the pixel period of a 10 mm seam at the gun's own distance (~0.245 m at the hip,
     ~0.190 m shouldered).
       The zero-mean construction is a PER-PART snap rather than a chosen constant, and it has to be, for
     the reason #533 take two hit with PS_HCYC: a wave whose span across a face is 3.18 periods leaves
     0.18 of a period UNPAIRED and the part gains light for being detailed. Bodies and props get away with
     one global cycle count because their parts are all a fraction of one authored height; the rig has
     sixty boxes whose half extents are unrelated numbers, so no single constant can make every face whole.
     `wSnap` therefore scales each axis of each emitted part to the nearest EVEN period count (even, so
     the #416 coarse level still lands on whole periods), and gives an axis whose span is under 1.5 periods
     NO wave at all rather than an oversampled one - the same rule `af` already applies to a tube's axis.
     A part that snaps to zero on all three axes has all-zero coords and takes the existing flat branch,
     which is why the hands, the sleeve and the muzzle flash stay exactly as they are. */
  /* #824 THE PERIOD IS THE PART, NOT THE SEAM PITCH. The line above put as many 10 mm seams across a
     part as the part could hold, so at the rig's own seat (a ~0.245 m anchor, WS_CYC 100) every face
     carried a ~14 px triangle: a face could differ from its neighbour and still be FLAT ACROSS itself,
     which is what `node tools/view.js viewmodel`'s rig-mask scan reports as a fan of slabs (at
     `491b829`, 16.6 steps a row against 14.4 monotone runs a row over 10,504 rig px, mask 3911117e -
     every luminance step landing on a part boundary and none travelling inside a surface).
     One period of the SAME triangle wave across a part's own mass is the same term read at the period
     the eye can resolve: the ramp rises over the half of the part facing the key and falls over the
     half facing away, so luminance travels INSIDE a surface instead of only at its ends. #562 already
     chose exactly this for the fists - VS_CYC 4, one 0.25 m period across a 0.09 m fist - and the note
     there says why the gun's metal was kept off it: a 10 mm seam projects to ~20 px and reads as
     checkering on a barrel. Both readings are wanted and both survive: the tube's RING count still
     comes off WS_CYC, so the machined rings stay on top of the ramp (#587 take four), and only the
     AXIAL period changes.
       What is NOT changed, and why the mean cannot move: the amplitude law, its ceiling and the byte
     clip all still read TPR, the projected period of a WS_CYC seam (js/13_mesh.js:2181), so the swing
     across a face stays the shipped WS_MAX 12 luma and is NOT the far larger amplitude a part-scale
     period would otherwise earn - this is a redistribution of light the part already receives, never a
     brightening. Zero-mean is held the way #533 requires: each axis now spans exactly ONE period, so
     the wave is paired about the part's own centre on every axis and on every face, and the coarsening
     that #416 applies past TS_MINP halves one whole period, which the rig never reaches at its own
     anchor distance (~0.19-0.25 m, so TPR ~22 px against the TS_MINP 3.5 gate). The build-time floor
     is UNCHANGED - a part whose span is under 1.5 seam periods still gets no wave at all, which is why
     the hands, the sleeve, the muzzle flash and the sight ears leave this term exactly as they are.
     `wg` is set only by the weapon builders, so no body, prop, hand or sleeve vertex changes coordinate. */
  const WS_CYC = 100, WS_SLOPE = 4.0, WS_MAX = 12;
  const wSnap = h => { const per = 2 * h * WS_CYC; return per < 1.5 ? 0 : 1 / per; };
  /* PS_CYC is 1/0.12 seams per authored unit, and the number is chosen, not tuned: a crate face is
     0.72 authored units wide (PROPGEO.crate half extents 0.36), and 0.72 * 25/3 = 6 SEAMS EXACTLY.
     That is what makes the wave's mean exactly 0 on every face instead of nearly 0. The wave is
     sampled as u = frac(coord * TCYC) along a line, so a face whose u-span is a whole number of
     periods integrates to zero; a face whose span is 7.2 periods (TS_CYC 10 on a 0.72-wide face)
     leaves a fifth of a period unpaired and the crate's mean goes UP - measured with PS_CYC = 10,
     the `props` (E) control's lit mean went 48 -> 50 on a crate that means 48, which #371 forbids.
     The coarser level under TS_MINP divides the count by TS_LMAX = 2 and 6/2 = 3 is still whole, so
     the same argument holds at range. PS_SLOPE/PS_MAX are armour's 9/26 scaled to a surface that
     means 48 rather than 100; the LAW - amplitude from the pixel's own projected period - is the
     body's and is not re-derived here. */
  let TAMP = 0, TK = 0, ST = null, TQ0 = 0, TQ1 = 0, TQ2 = 0, TCYC = 10, TF = TS_BMIN;
  /* #562: HD is the rig's per-vertex HAND marker (wBuild) - the second structure law inside one view-model
     draw. It defaults to an EMPTY array rather than null because the triangle loop reads it on every mesh
     in the game: an empty read is `undefined`, which is falsy, so a body or a prop takes its own constants
     without the loop carrying a null test that only one caller ever needs. */
  const NOHD = new Uint8Array(0);
  let HD = NOHD, TAMPH = 0, TCYH = 10;
  /* o.near swaps the DEPTH array rather than adding a branch to the pixel loop. The swap makes the
     same `if (occ < z) continue` compare the draw against ITSELF instead of against the frame: the
     world's distances are never consulted, so nothing in the room can cull the view model, and the
     writes land in scratch so the frame's depth is exactly what it was - the view model cannot punch
     a hole in the foreground after it is drawn. Self-occlusion still has to be real: the gun is 60
     boxes and tubes whose faces overlap in screen space, and painter's order cannot order them (the
     art got away with a fixed order because it drew the forearms behind the receiver by hand). So
     the scratch is a depth buffer, and the region the PREVIOUS frame's view model wrote is cleared
     before the next one draws - outside that rectangle the scratch is already +Infinity, which makes
     the clear exact (induction: every pixel ever written was inside the rectangle cleared last
     frame) and costs a strip of the frame rather than a fill of it. */
  let ZFAR = null, ZSAVE = null, VMASK = false;
  /* #611 the DELIVERED-PIXEL pair: the colour and the depth of the pixels inside ONE body's projected
     box, saved before its triangles run so the pass after the loop can name which of them the body took
     over. Two flat strips, allocated once and reused; the box is clipped to BGMAX pixels, so a body drawn
     close enough to exceed the strip is measured not at all rather than measured partially. */
  let BGSAVE = null, BGDEPTH = null, BGMAX = 65536;
  /* #611 WHEN the step is paid. The object list is sorted far to near, so a crate NEARER than a body is
     drawn AFTER him and paints over part of his silhouette. Measured at the end of his own draw the step
     is therefore paid over pixels the frame then throws away: at the L0 deal `tools/view.js contrast`
     calls roll 6 the draw measured 197 px and the frame delivered 128, and the pixels it kept stand in
     front of a surface 2.5 luma DARKER than the mean he was fitted to - so he landed 2.5 short of
     FG_PUSH, the one deal of the 48 that still falls under the value bar. The record below carries his
     owned pixels - index, the colour that was behind each one, the depth he wrote - to the end of the
     object pass, where a pixel the frame KEPT is exactly a pixel whose depth is still the one he wrote.
     The step is measured and paid over those, so it is the delivered picture that is fitted, not a
     prediction of it. Records are recycled; a body owns a couple of hundred px at 10 m. */
  const FGMAXPX = 65536;                    // the same cap the strip carried: never measured partially
  const FGREC = [], FGPEND = [];
  const fgGrow = rec => {
    const c = Math.min(FGMAXPX, rec.idx.length * 2), n = rec.n;
    const a = new Uint32Array(c), b = new Uint32Array(c), d = new Float32Array(c);
    a.set(rec.idx); b.set(rec.col); d.set(rec.d);
    rec.idx = a; rec.col = b; rec.d = d;
  };
  const fgTake = () => {
    for (let i = 0; i < FGREC.length; i++) if (!FGREC[i].busy) return FGREC[i];
    if (FGREC.length >= 24) { fgFlush(); for (let i = 0; i < FGREC.length; i++) if (!FGREC[i].busy) return FGREC[i]; }
    const r = { idx: new Uint32Array(1024), col: new Uint32Array(1024), d: new Float32Array(1024), n: 0, fog: 0, busy: 0, deck: 0, dk: 0 };
    FGREC.push(r); return r;
  };
  /* The payment itself, and the ONLY place the figure-ground law lives: one mean over the pixels the
     frame kept, the shortfall bought with a grey scale on (pixel - wash) so `texel * light` is what
     scales, the wash added back once (#458), no light term touched (#407) and the hue/chroma axis
     scale-invariant so the colour bar cannot be bought with brightness. He is put FG_PUSH luma away on
     the side he already sits - the direction of the least move, which is why the #407 distance rows
     cannot be dragged past their ceiling - and the rail FG_MAX still caps any one draw's mean move. */
  function fgPay (rec) {
    const K = rec.n, fog = rec.fog;
    if (K < 24) return;
    const wr = FOGC[0] * fog, wg = FOGC[1] * fog, wb = FOGC[2] * fog;
    const wa = (LUMW[0] * FOGC[0] + LUMW[1] * FOGC[1] + LUMW[2] * FOGC[2]) * fog;
    /* The colour half needs both means in RGB and so accumulates them in the SAME pass: three more adds
       per kept pixel, on a couple of hundred pixels a body, against the ~800 k the frame costs. */
    let own = 0, dl = 0, bl = 0, or_ = 0, og_ = 0, ob_ = 0, br_ = 0, bg_ = 0, bb_ = 0;
    const payC = BODYFGC && BODYPAINT && !rec.deck;
    for (let i = 0; i < K; i++) {
      const o = rec.idx[i];
      if (zbuf[o] < rec.d[i]) continue;                  // the frame kept something nearer: not his pixel
      const p = px[o], q = rec.col[i];
      dl += LUMW[0] * (p & 255) + LUMW[1] * (p >> 8 & 255) + LUMW[2] * (p >> 16 & 255);
      bl += LUMW[0] * (q & 255) + LUMW[1] * (q >> 8 & 255) + LUMW[2] * (q >> 16 & 255);
      if (payC) {
        or_ += p & 255; og_ += p >> 8 & 255; ob_ += p >> 16 & 255;
        br_ += q & 255; bg_ += q >> 8 & 255; bb_ += q >> 16 & 255;
      }
      own++;
    }
    if (own < 24) return;                                // the vacuity floor, on the set actually fitted
    dl /= own; bl /= own;
    const gap = dl - bl, den = dl - wa;
    let k = 1;
    if (!(gap <= -FG_PUSH || gap >= FG_PUSH || den <= 2)) {
      const want = clamp(gap <= 0 ? bl - FG_PUSH : bl + FG_PUSH, dl - FG_MAX, dl + FG_MAX);
      k = clamp((want - wa) / den, 0.45, 1.8);
    }
    if (k !== 1) {
      for (let i = 0; i < K; i++) {
        const o = rec.idx[i];
        if (zbuf[o] < rec.d[i]) continue;
        const p = px[o];
        px[o] = (0xFF000000 |
          clampi((p >> 16 & 255) + ((p >> 16 & 255) - wb) * (k - 1)) << 16 |
          clampi((p >> 8 & 255) + ((p >> 8 & 255) - wg) * (k - 1)) << 8 |
          clampi((p & 255) + ((p & 255) - wr) * (k - 1))) >>> 0;
      }
    }
    /* THE COLOUR HALF. His mean AFTER the value half above - the same affine, so `k * mean + (1 - k) * wash`
       is exactly what that loop left, and both halves are then fitted against the delivered pair rather
       than against two different predictions of it. The two plane coordinates are the row's own, and the
       target is the point FG_CPUSH away from the background ON THE LINE THROUGH them, which is the least
       hue move that clears the bar. Solving the target point plus "his mean luma did not move" for the
       three channels is linear - the luma weights sum to 1, so
         g = L - 0.2487*(du*L) + 0.0722*(dv*L),  r = g + du*L,  b = g + (du*L)/2 - dv*L
       and the move can only ever be sideways in the plane: it buys no brightness and so cannot pay a
       value bar, which is the other half's job, and cannot be bought by one either. */
    if (!payC) return;
    const i1 = 1 / own;
    const mr = wr + (or_ * i1 - wr) * k, mg = wg + (og_ * i1 - wg) * k, mb = wb + (ob_ * i1 - wb) * k;
    const qr = br_ * i1, qg = bg_ * i1, qb = bb_ * i1;
    const L1 = LUMW[0] * mr + LUMW[1] * mg + LUMW[2] * mb;
    const L0 = Math.max(LUMW[0] * qr + LUMW[1] * qg + LUMW[2] * qb, 1);
    if (L1 < 2) return;                                  // no value to move sideways: nothing to pay
    const du = (mr - mg) / L1 - (qr - qg) / L0;
    const dv = ((mr + mg) * 0.5 - mb) / L1 - ((qr + qg) * 0.5 - qb) / L0;
    const dn = Math.hypot(du, dv);
    if (100 * dn >= FG_CFLOOR) return;                   // he already separates in hue: inert
    /* A draw sitting EXACTLY on his background has no line to move along. Any direction is then correct,
       so take a FIXED one rather than dividing by zero, and the same one every frame, or a body who cannot
       be told apart from his room would wobble as the camera moves. */
    const ux = dn < 1e-6 ? 0.6 : du / dn, vy = dn < 1e-6 ? 0.8 : dv / dn;
    /* The wanted move: the point FG_CPUSH from the background ON THE LINE JOINING THE TWO, minus where he
       is, expressed as the plane-step he has to buy. Solving that move plus "his mean luma does not move"
       for the three channels is linear - the Rec.709 weights sum to 1 - and the delta is
         dg = 0.0722*(dv*L) - 0.2487*(du*L),  dr = dg + du*L,  db = dg + (du*L)/2 - dv*L
       which is a SIDWAYS move by construction: it buys no brightness, so it cannot pay a value bar (the
       half above's job) and cannot be bought by one either. FG_CRAIL caps what any one channel's mean may
       travel, against a bad measurement only. */
    const pu = (ux * FG_CPUSH / 100 - du) * L1, pv = (vy * FG_CPUSH / 100 - dv) * L1;
    const cdg = clamp(0.0722 * pv - 0.2487 * pu, -FG_CRAIL, FG_CRAIL);
    const cdr = clamp(cdg + pu, -FG_CRAIL, FG_CRAIL), cdb = clamp(cdg + pu * 0.5 - pv, -FG_CRAIL, FG_CRAIL);
    /* The mean move becomes a gain on (pixel - wash), the same currency as the value half: a channel lands
       at mean + d when its gain is 1 + d/(mean - wash). A channel whose mean sits ON the wash has no room
       to carry a move - the divisor is 0 and the gain means nothing - so it stays at 1 and the other two
       carry the step. Both bounds exist against a bad measurement, never to decide where a draw lands. */
    const cgc = (m, d, w) => (m - w > 0.5 ? clamp(1 + d / (m - w), FG_CGLO, FG_CHI) : 1);
    const kcr = cgc(mr, cdr, wr), kcgg = cgc(mg, cdg, wg), kcb = cgc(mb, cdb, wb);
    if (kcr === 1 && kcgg === 1 && kcb === 1) return;     // inert, one read pass
    for (let i = 0; i < K; i++) {
      const o = rec.idx[i];
      if (zbuf[o] < rec.d[i]) continue;
      const p = px[o];
      px[o] = (0xFF000000 |
        clampi((p >> 16 & 255) + ((p >> 16 & 255) - wb) * (kcb - 1)) << 16 |
        clampi((p >> 8 & 255) + ((p >> 8 & 255) - wg) * (kcgg - 1)) << 8 |
        clampi((p & 255) + ((p & 255) - wr) * (kcr - 1))) >>> 0;
    }
  }
  /* #695 THE DECK PAYMENT, the same law in the other direction, and the SECOND place a figure-ground
     step is bought. `fgPay` puts a BODY a band away from the surface behind him. Nothing put a PROP
     anywhere relative to the floor it stands on, and `view.js surface`'s PROP-SECTOR census found the
     result lopsided: 25 of 61 charged props sit a whole 25-luma band UNDER the deck inside their own
     footprint, so a crate reads as a burnt-in hole in the floor rather than a solid with sides - and a
     room whose furniture reads as holes is a room whose threats the player cannot find either, because
     the eye is reading the floor instead of the figure in it.
       Four levers already implemented and measured on this issue are all the SAME family - a scale on a
     prop's paint or face ramp, sized by a LIGHT RATIO - and they all fail at the same end, because a
     ratio cannot tell the prop that is a hole from the prop that is already at the bar (f509e12, three
     arms: the bound opened buys props over +25 without emptying the tail; the footprint-light floor puts
     RING's `barrel@29.5,12.5` at +30 over its own deck, which is the gated clause). This pays the
     shortfall in the currency the census charges it in, so the two ends stop fighting:
       (1) WHAT IT IS PAIRED AGAINST is READ, not modelled: the pixels this prop's projected box covers,
           kept where the depth buffer says they are BEHIND the prop - which, for a box standing on a
           floor, is that floor going on behind it. `bl` is therefore the deck, delivered, under the same
           lamps, at the same moment. Four reads decide whether it is worth a capture at all
           (`PROP_DECK_MIN`): a prop on a dark deck cannot be a hole in a bright floor.
       (2) IT FIRES ON A FLOOR OF A DIFFERENCE. A prop within `PROP_DECK_FLOOR` luma under that deck is a
           solid and pays NOTHING - the term is inert, one read pass. That is the whole answer to the
           arms above: the population already at the bar does not move, because the trigger is delivered
           luma and not a light ratio.
       (3) THE TARGET IS STATED BELOW THE DECK (`bl - PROP_DECK_KEEP`), which is what makes the gated
           `<= +25` ceiling UNREACHABLE BY CONSTRUCTION rather than a bound someone re-checks whenever a
           constant moves: the payment cannot put a prop above the surface it is standing on, so no future
           change to `PROP_DECK_RAIL` can buy a `PROP-SECTOR` failure. The rail caps the move against a
           bad measurement only.
       (4) THE PAYMENT is the same grey scale on (pixel - wash) `fgPay` runs, so `texel * light` is what
           scales, the wash is charged once (#458), no second multiplier over the lamp field is added
           (#407), and the hue/chroma axis stays scale-invariant. It is armed for crates and barrels only:
           a LAMP post is exempt by #371 (its own deck is the brightest floor in the room because it is
           the lamp casting it, so a dark post in its own pool is the ruling, not the defect), not by this
           file. No billboard, view-model or body copy - the one-read-site rule BODYHUE states - and the
           same shipped-light-configuration guard `fgPay` needs, or a probe arm's own delta gets paid out.
       Props live inside flatparity's hashed frames, so the first run of this is a re-key, not a drift. */
  /* PROP_DECK_NEAR / _FAR are the two read radii ADDED to the prop's own footprint half-width, and
     PROP_DECK_REACH the range the deck read runs out to; all three are the #695 reach fix and are
     explained at the read itself. The radii sit inside the 1.5 m band `view.js surface` charges a prop
     against, so the read stays a sample OF the comparator rather than a different measurement. */
  const PROP_DECK_FLOOR = 25, PROP_DECK_KEEP = 18, PROP_DECK_RAIL = 45, PROP_DECK_MAXK = 3.2,
        PROP_DECK_MIN = 55, PROP_DECK_MAXPX = 24576,
        PROP_DECK_NEAR = 0.30, PROP_DECK_FAR = 1.05, PROP_DECK_REACH = 26;
  /* #695 THE CEILING - the same deck-relative law read at the other sign, and the half this issue is
     about. The lift above is silent on a prop that reads BRIGHTER than the deck under it, and that sign
     is what costs a player the fight: at THE STACK's arrival seat the barrel at 5.5,14.5 delivers mean
     108 against the deck inside its own 1.5 m band at 62 - `node tools/view.js surface`, three seats at
     +45.7/+33.5/+32.9, and the only props of 61 charged across the four sectors that clear the +25 bar.
     The hazard chevron is the most saturated paint in the game BY DESIGN (WFIX.STRIPE, authored to read
     as a service run from across a room) and nothing anywhere ranked it against anything: bodies are
     ranked against the frame average by `fgPay`, and #611 and #407 both price a bigger FG_PUSH as buying
     nothing. So the lever is the furniture's own rank, against the one comparator this term already reads.
       THE LAW: a prop may sit PROP_RANK luma above the deck it stands on and no further; past that it is
     paid back to bl + PROP_RANK_GIVE, capped by PROP_RANK_RAIL. Three things follow from the shape:
       (a) NOTHING IS DIMMER FOR ITS OWN SAKE. The trigger is DELIVERED luma against that deck under the
           same lamps, so a prop at or under the bar - every prop in the other three sectors, and the
           whole under-tail the lift exists to pay - is byte-identical. It is a rank rule (what is loud
           when), not a global dim, and not another FG_PUSH.
       (b) THE PROP STILL READS AS AN OBJECT. The payment is the grey scale on (pixel - wash) the lift
           pays with, so the band keeps its hue and its ordering inside the box - the chroma axis is
           scale-invariant (#611), the wash is charged once (#458), no light term is touched (#407). It
           stops being the loudest surface in the frame; it does not stop being a hazard band.
       (c) IT CANNOT BUY THE BODY'S BAR. Paying a prop down only lowers the luma of a surface a body is
           framed BY, so `contrast`'s body rows can hold or improve. The rail bounds one draw's move the
           way PROP_DECK_RAIL bounds the lift, and PROP_RANK_MINK is `fgPay`'s own lower clamp.
     What this does NOT yet reach, measured and named: the same barrel at 10.44 and 12.37 m out of seat
     2,2 still reads +33.5/+45.7, because at those ranges the DRAW hands the prop to `fgPay` (the body
     law) rather than to this one - the deck read the two laws share does not return four kept pixels
     there - so the rank rule never sees it. That is the remaining slice, and it is a routing question,
     not a constant: widening PROP_DECK_MIN to reach it dims props standing on genuinely dark decks into
     the floor (measured: L3's per-prop median -10.6 -> -44.5, 8 props at or under -25), which is the
     trade #695 has already refused twice. */
  const PROP_RANK = 25, PROP_RANK_GIVE = 10, PROP_RANK_RAIL = 30, PROP_RANK_MINK = 0.45;
  function propPay (rec) {
    const K = rec.n, fog = rec.fog;
    if (K < 24) return;
    const wr = FOGC[0] * fog, wg = FOGC[1] * fog, wb = FOGC[2] * fog;
    const wa = (LUMW[0] * FOGC[0] + LUMW[1] * FOGC[1] + LUMW[2] * FOGC[2]) * fog;
    const bl = rec.dk;                                  // its deck, measured at the draw, in luma
    const dl = rec.own;                                 // its own value, measured at the draw
    const own = rec.n;
    if (own < 24) return;                                // the vacuity floor, on the set actually fitted
    const den = dl - wa;
    if (den <= 2) return;                                // a prop at the wash has no value to scale
    let want, klo, khi;
    if (bl - dl >= PROP_DECK_FLOOR) {                    // a hole in a bright floor: pay the lift UP
      want = Math.min(bl - PROP_DECK_KEEP, dl + PROP_DECK_RAIL);
      klo = 1; khi = PROP_DECK_MAXK;
    } else if (dl - bl > PROP_RANK) {                    // louder than its own deck: pay the rank DOWN
      want = Math.max(bl + PROP_RANK_GIVE, dl - PROP_RANK_RAIL);
      klo = PROP_RANK_MINK; khi = 1;
    } else return;                                       // within the bar either way: inert, one read
    const k = clamp((want - wa) / den, klo, khi);
    if (k === 1) return;
    for (let i = 0; i < K; i++) {
      const o = rec.idx[i];
      if (zbuf[o] < rec.d[i]) continue;
      const p = px[o];
      px[o] = (0xFF000000 |
        clampi((p >> 16 & 255) + ((p >> 16 & 255) - wb) * (k - 1)) << 16 |
        clampi((p >> 8 & 255) + ((p >> 8 & 255) - wg) * (k - 1)) << 8 |
        clampi((p & 255) + ((p & 255) - wr) * (k - 1))) >>> 0;
    }
  }
  const fgFlush = () => {
    for (let i = 0; i < FGPEND.length; i++) (FGPEND[i].deck ? propPay : fgPay)(FGPEND[i]);
    for (let i = 0; i < FGPEND.length; i++) FGPEND[i].busy = 0;
    FGPEND.length = 0;
  };

  let srx0 = 0, srx1 = -1, sry0 = 0, sry1 = -1;      // the rectangle the last view-model draw wrote
  let R0 = 0.30, R1 = 0.85;                            // the Lambert ramp, per kind - see draw()
  let CR = 0, CG = 0, CB = 0;                       // shaded colour of the current triangle
  /* #371: the prop paint's CLIP bound. PROPGEO's numbers are authored albedo, and the prop lift below
     multiplies them by 1.35 ("sprites are albedo: they get lit again", js/05_paint.js) - so the crate's
     WOOD enters the shading with red at 175 where green is 125 and blue 73. The face ramp then
     multiplies the room's light by `R0 + R1*d` with R1 0.68, while a wall column pays NO shape ramp at
     all (js/40_render.js:1043), so a prop face turned into the key is lit up to 1.28x what the same
     light does to the wall behind it - and 175 x that is past 255 at the pack line under this comment.
     Once a channel is pinned the face CANNOT answer the lamp: at the level-3 seat (`node tools/view.js
     scene 3 0`, the crate's lit flank, 7,371 px) 75.6% of it sat at red 255 with its green still at 192,
     while the wall behind it pinned 0 of 49,051. That is the "bright card with a hairline down the
     middle" the issue is about, and it is a CLIP, not a lighting choice - which is why the fix is a
     ceiling on the prop's own shading and not a dim of the room (#377's frame-wide shoulder folds
     highlights AFTER the raster, and it cannot reach a channel already pinned here).
     One fold, monotone, applied to a lit PROP triangle and to nothing else: not to an emissive part (a
     lamp's aperture is a light source and the `props` LAMPCORE census reads it), not to a body, not to
     the view model. Below PKNU it is the identity to the byte, so a prop in a dim cell is untouched;
     above it every channel approaches 255 without reaching it, so a lit face keeps a gradient. The
     frame-wide rule this copies is #377's; the reason it is paid here is that #377's own note says it
     cannot un-clip a pixel that arrived clipped. */
  const PKNU = 227, PKD = 28;                         // fold from 227; 227+28 = 255 is the asymptote
  const pkneeling = v => v <= PKNU ? v : PKNU + PKD * (v - PKNU) / ((v - PKNU) + PKD);

  /* ---- geometry emit: tubes and boxes into a flat vertex/index list ----
     Every vertex leaves through the builder's current transform: a rotation about the body's
     lateral axis plus a translation. That is what lets a pose LEAN a torso and TOPPLE a corpse
     without the emit code knowing either is happening, and it is resolved once per pose bucket,
     never per frame. */
  const PT = [0, 0, 0];
  function Builder() {
    this.p = [];                                    // x,y,z,r,g,b
    this.t = [];                                    // i0,i1,i2
    this.e = [];                                    // 1 where the part makes its own light
    this.s = [];                                    // #232 authored structure coord per vertex, 0 = none
    this.rg = 0;                                    // region register: 1 while a torso part emits
    /* #533 take two HEIGHT WEIGHT of the structure coordinate, and it is a SECOND register on purpose.
       The coord was `x + z`, so on a face whose normal is x or z the coord is CONSTANT across the whole
       face: a crate's side carried a wave in one screen direction and nothing in the other, which reads
       as corrugation, not grain (measured across one level-0 frame: crate dL/dx 0.41 against the deck's
       0.71, dL/dy 0.15 against the deck's 1.69). A body cannot simply take the y term - its torso coord
       is the same `x + z` and every body pixel in the gate is recorded against it - so the weight is
       per-EMIT, lives beside `rg`, and is 0 for every body and the view model, which leaves their
       vertex streams byte-identical. Props set it to PS_HCYC, and the `props` (G) row is the one that
       can see either axis missing. */
    this.rgY = 0;
    /* #655 THE TORSO'S OWN SEAM COUNT, stated where the torso is authored. `TCYC` was one global
       number - TS_CYC seams per AUTHORED BODY HEIGHT - so a face's period was `1 body height / 10`
       regardless of how wide the mass under it was: across a brute's torso box, whose own authored
       x+z span is 0.61 of a body height, that is six whole periods, and six periods of a triangle
       wave read as seven or eight hard-edged slabs stood on end. Fists (#562) and the rig's metal
       (#587) had already been tied to the mass they shade; the body was the last object on a
       per-unit count. This register says ONE whole period across the torso box's own x+z span, so
       brute / grunt / hound take their density from their own SPEC row and a body that is wider
       turns more slowly. Bodies only: props and the rig leave it 0 and read PS_CYC / WS_CYC, and
       the ORB and PORTAL fall back to TS_CYC, so their vertex streams and their pixels are unchanged. */
    this.tcy = 0;
    /* #587 WEAPON STRUCTURE. A THIRD register, again so nothing already shipped moves: while `wg` is set
       the coord is authored in metres with a per-axis factor from `wSnap`, so a part's wave spans a whole
       even number of periods on every axis and the part's mean cannot move. Bodies and props leave it 0
       and their vertex streams are byte-identical. */
    this.wg = 0;
    /* #954 THE RING'S OWN STAVE COUNT, decoupled from the tube's face count. On a prop tube the ring's
       seam period used to be derived FROM the face count (`RING = max(nr, round(ra*PI*PS_CYC/nr)*nr)/PS_CYC`
       in `tube`), so raising a drum's silhouette sides also re-printed its surface: at the barrel's radius
       the snap always lands on `nr`, which makes stave count == face count, and 12 faces came wrapped in 12
       staves (stave arc 0.257 -> 0.128, face grain 2.48x the deck - the zebra #533 refuses). This register
       says how many staves the seam carries AROUND the ring regardless of how many flat faces the prism is
       built with, so a drum can round its outline without touching its surface. It defaults to 0, meaning
       "as today: follow the face count", which leaves every other tube in the game byte-identical; the only
       part that authors it is the barrel's stave band. */
    this.rn = 0;
    /* #562 the VERTEX SPANS that the HAND region covers, as [start, end) pairs, and it is a list of ranges
       rather than another per-vertex register so that nothing a body or a prop builds changes: `vHand`
       brackets each region it emits and `wBuild` is the only reader, which turns it into one byte per vertex
       for the rig's geometry and no array at all anywhere else. It is the rig's SECOND structure law (the
       fists, VS_*), and the draw site needs it because one `MDL` draws the gun's metal and the fists in one
       pass. */
    this.hs = [];
    this.ca = 1; this.sa = 0;                       // rotation about x, positive tips the up axis forward
    this.cx = 0; this.cy = 0; this.cz = 0;
    this.em = 0;                                    // set around an emit to mark the part emissive
  }
  const B = { cross: (ax, ay, az, bx, by, bz) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx] };

  /* which part was emitted last, per vertex: 0 = it reflects the room, 1 = it makes its own light.
     The billboard marks an emissive TEXEL by writing alpha byte 253 (js/10_assets.js:81) and the
     raster routes those pixels around the light term entirely (js/40_render.js:703). A mesh has no
     texture and no alpha channel to hide a marker in, so the exemption is a vertex flag instead - and
     it must be per PART, not per entry, because a lamp is a metal post with a bulb in it. */
  Builder.prototype.em = 0;
  Builder.prototype.ns = 0;                          // tube sides for the NEXT tube; 0 = the shipped NS

  /* compose "rotate by ang about the pivot (py,pz)" into the current transform:
     R2(R1 p + c1) = R(a1+a2) p + (R2 c1 + c2), so one angle and one vector carry the whole chain */
  Builder.prototype.tip = function (ang, py, pz) {
    if (!ang) return this;
    const ca = Math.cos(ang), sa = Math.sin(ang), y = this.cy, z = this.cz;
    this.cy = ca * y - sa * z + py - (ca * py - sa * pz);
    this.cz = sa * y + ca * z + pz - (sa * py + ca * pz);
    const k = Math.atan2(this.sa * ca + this.ca * sa, this.ca * ca - this.sa * sa);
    this.ca = Math.cos(k); this.sa = Math.sin(k);
    return this;
  };
  Builder.prototype.pt = function (x, y, z) {
    const ca = this.ca, sa = this.sa;
    PT[0] = x + this.cx; PT[1] = y * ca - z * sa + this.cy; PT[2] = y * sa + z * ca + this.cz;
    return PT;
  };

  /* tapered tube from a to b (body space, y up, +z forward), radii ra->rb, colour c */
  Builder.prototype.tube = function (ax, ay, az, bx, by, bz, ra, rb, c) {
    /* Probe-only arm (#587): `MESH.setRounds(false)` emits the rig's metal with NO round parts at all -
       no barrel, magazine tube, stock, pump, grip or trigger guard - which is the one A/B that measures
       how many of a carried gun's pixels a round part actually reaches the screen with. Gated on `wg`, so
       it deletes the rig's prisms and nothing else: bodies, drums and crates take the same function with
       the register clear. Inert in play (`WROUND` is true and nothing in the draw path sets it), and it is
       a GEOMETRY skip, not a draw skip, so the triangles disappear from the submitted mesh and a row can
       tell "the part is occluded" from "the part was never built". */
    if (this.wg && !WROUND) return this;
    const pa = this.pt(ax, ay, az);
    const p0x = pa[0], p0y = pa[1], p0z = pa[2];            // pt shares one scratch array
    const pb = this.pt(bx, by, bz);
    let dx = pb[0] - p0x, dy = pb[1] - p0y, dz = pb[2] - p0z;
    /* #232 authored, before the transform. For a TUBE the axis endpoints are not enough: a barrel's
       staves run along y at x=z=0, so `ax+az` is 0 for the whole part and the ring would carry one
       value around the circumference - a drum with no staves. #533 adds the ring vertex's own offset
       to it, which is what makes a tube's structure vary AROUND it. It is added inside `this.rg`, so
       with the register clear - every body tube, since rg is only ever set for a torso BOX - both
       terms are 0 and the vertex stream is byte-identical to what it was. */
    /* #232 authored, before the transform. For a TUBE the axis endpoints are not enough: a barrel's
       staves run along y at x=z=0, so `ax+az` is 0 for the whole part and the ring would carry one
       value around the circumference - a drum with no staves. #533 take one added the ring vertex's
       own linear offset to it, which varied the wave AROUND a tube but left two of a hexagon's six
       faces with a CONSTANT coord: a face lying in the x+z = const plane carries no horizontal wave
       at all, which is the whole of why `props` read the barrel's x axis at 0.50 dL/px against the
       crate's 1.50 on the same amplitude law, and why raising its depth bought a 4.5-luma drop in the
       authored frame mean instead of grain (flatparity LOCK L3, #371).
       #533 TAKE THREE puts the ring's PHASE on the coordinate instead of its linear position, and
       snaps both counts so a face spans a WHOLE number of periods at either level of the #416
       coarsening - the zero-mean half the depth needed and did not have:
       - going round: a ring's circumference is not a whole number of 1/PS_CYC slices, so the count is
         snapped to a multiple of the ring's own face count times TS_LMAX. The coord RINGS UP over the
         first half and back down over the second rather than running monotonically: an angle would
         jump by a whole ring across the closing face and paint a reversed, oversampled wave on one
         face of every barrel (aliasing, #19). The ramp is continuous, its slope reverses only at the
         far shoulder, where the grazing term already takes the amplitude down;
       - going up: the axis term is scaled by `af` to the nearest EVEN period count, so the same face
         is paired at TCYC and at TCYC/TS_LMAX instead of leaving a fifth of a period unpaired at the
         top and bottom edge. A part too short to carry two periods gets no axial wave at all rather
         than an oversampled one.
       With `rg` clear - every body tube, since rg is only ever set for a torso BOX, and the view model
       - both terms stay 0 and the vertex stream is byte-identical to what it was. */
    let sva = 0, svb = 0, RING = 0, half = (this.ns || NS) / 2;   // the ring ramp's face count, same value `rg` sets below
    if (this.wg) {
      /* #587 the rig's tubes: the AXIAL term only, and that is a limitation stated rather than a gap
         overlooked. A tube's ring term puts one wave across every face of the prism, and the gun's tubes
         are 10-25 mm across, which projects to 15-30 screen px at the rig's own seat - six faces into
         that is a 2-5 px period, under TS_MINP, i.e. the #19 radial-spoke failure written on the object
         that sits in front of the camera for the whole game. The projected period is a DRAW-time quantity
         (it turns on BH and on the player's distance) and this geometry is cached across resolution
         changes, so a build-time ring count cannot be made to obey the gate. The axial term is safe: a
         10 mm step along a tube projects to ~9-12 px at the rig's depths, and it reads as machined rings
         on a barrel and as checkering on a grip. Rings on the rig's cylinders are the stated remaining
         work on #587. Centred on the part's own midpoint for the same reason a box is centred.
           TAKE TWO IS A BUG FIX, NOT A TUNE. #588 computed this term and the two ring pushes below emitted
         `this.rg ? … : 0` - they tested only `rg`, which the rig never sets - so on the view model the
         whole block was a DEAD STORE and the sentence above was false of the shipped build: the rig's
         barrels, magazine tubes, stocks, grips and trigger guards left the builder with coord 0 and took
         the flat `TK = 0` branch exactly as they did before #588. Both pushes now test `wg` too.
           WHAT IT PUTS ON SCREEN, measured in ONE tree by deleting the rig's tube geometry outright
         (`if (this.wg) return this;` before the ring loop) and reading `viewmodel`'s own paint count: at
         the HIP a pistol's tubes contribute 0 of its 9,987 hip px - the figure `viewmodel` prints here, and
         every one of those submitted pixels LOST A DEPTH TEST against geometry emitted before it, and SHOULDered they
         contribute 6,127 of 51,308. So this term reaches the screen when the gun is shouldered and not at
         the hip, which is also why every recorded frame - all of them hip frames - holds its byte, and why
         the surface the hip shows is still the box parts #588 wired in.
           THE EARLIER SENTENCE GOT THE MECHANISM BACKWARDS, and it cost a pass, so it is corrected here
         rather than left to mislead the next reader. It said the hip pixels were "repainted by a part
         emitted later, because the rig deliberately writes no depth". The rig DOES write depth: `near`
         swaps `zbuf` for its own scratch array above (see the `o.near` block in `draw`), and the view
         model's call site passes no `self` key, so SELF is true and a rig part is tested against the rig
         parts emitted BEFORE it. Order decides which triangle is tested first, not which one wins; the
         depth decides the pixel. The control is on #587 at this same head: walking the rig's triangle list
         in reverse on a pistol hip frame is BYTE-IDENTICAL (0 px of 1202x676) - an emit-order change
         cannot be the lever. Measured here by the delete-the-tubes A/B (`JSDIR=` against a tree carrying
         `if (this.wg) return this;`) at 19af99e: deleting the pistol's tubes changes NO pixel at all -
         `viewmodel` reads the same 9,987 hip px and a whole `scene 0 0` frame comes back byte for byte -
         so the tubes lose to geometry in front of them. What is nearer at the hip is the slide/frame boxes and
         the two fists: the bore is 0.245 m out with the muzzle pointing AWAY, so anything slung under or
         ahead of the receiver is behind the box that carries it. THE NUMBER IS A ROW NOW, not a JSDIR A/B:
         `node tools/view.js viewmodel` prints each gun's round-part px against its own hip paint through the
         rig's `setRounds` arm (the same delete-the-prisms A/B, run in the shipped geometry), the 8% bar the
         product decision set, and the debt to it; that row's floor is what fails if a part that reads stops
         reading. Making the carried parts clear the bar is a POSITION change to the carried poses in
         `weaponGeo`, which #587's product decision authorizes with the references it moves re-recorded; it
         is not a shading term and not an ordering fix. Three position levers were measured against the bar
         and are recorded so they are not re-tried: dropping the barrels and magazine tubes below the box
         that carries them (the muzzle converges toward the vanishing point, so a part only clears the box by
         more than perspective shrinks it, and below the box is where the fists and the forearms are), raking
         the grips rearward (the rig already reaches the bottom edge of the frame, so rearward-and-down goes
         off the picture rather than outside the silhouette), and moving the forearm outboard (the sleeve
         paints ~3% of a shotgun's hip frame and none of a pistol's, so it is not what hides the pistol's
         grip). None of the three reached a pistol pixel. The lever that does move the row is a part placed
         NEARER the eye than the part that carries it - a round part set behind the receiver rather than under
         it moves the hip bbox and about 945 px - and a control confirms the row sees it. The hip tubes being
         depth-occluded wholesale is #587's stated remaining work alongside the ring term. */
      const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz2 = (az + bz) * 0.5;
      const fx = wSnap((bx - ax) * 0.5), fy = wSnap((by - ay) * 0.5), fz = wSnap((bz - az) * 0.5);
      sva = (ax - mx) * fx + (ay - my) * fy + (az - mz2) * fz;
      svb = (bx - mx) * fx + (by - my) * fy + (bz - mz2) * fz;
      /* TAKE FOUR PUTS THE RING BACK ON THE RIG'S FAT PIPES, and gates it the way `af` already gates the
         axis term instead of the way `rg` does. The paragraph above was right that a build-time ring count
         cannot obey a draw-time gate, and it drew the wrong conclusion: the gate is not on the tube's
         DIAMETER, which is what it measured (10-25 mm across, "2-5 px"), but on the wave's OWN period, and
         the count is free to choose that. A face of an ns-sided prism spans an arc of 2*pi*ra/ns; the ring
         count is snapped so each face carries a whole, EVEN number of 1/WS_CYC periods of coordinate, so
         the projected period is that arc's projection and not the diameter divided by six, and the evenness
         keeps it whole at BOTH levels of the #416 coarsening exactly as `af` does for the axis. One wave
         across a face is also what a hexagonal barrel reads as at this art scale - a few discrete steps of
         facet, not stripes.
           The same `af` rule then decides which tubes get one: a face that cannot carry two 10 mm slices of
         arc gets NO ring at all rather than an oversampled one, because the amplitude law is the DRAW's -
         TAMP comes from the axial seam's projected period and is shared by both terms, so a ring denser
         than 10 mm would spend that amplitude at twice the luma per pixel, which is the zebra #533 measured
         on the crate and what the note above was really afraid of. Measured off the shipped geometry at
         NS = 6, that floor is radius 14.3 mm: the pistol's barrel crown (11.5), the shotgun's barrel and
         magazine tube (13.5) and the trigger guards (5) stay AXIAL-only - machined rings along a thin
         barrel - and the pistol's grip (20.5), the shotgun's pump (22.5), grip (20.5) and stock (24.5-28.5)
         and the rifle's grip (21) and stock (22.5-26.5) take one wave around them, which are the wood and
         polymer parts a flat value currently paints as one slab. A thin tube gaining its ring term later
         would need the amplitude split per term; that is the remaining risk, stated here rather than hidden.
         Zero-mean by construction the way #533 requires: the ramp rises over the first half of the ring and
         falls over the second, and every FACE spans whole periods, so no face - not just no part - is left
         with an unpaired fraction to gain light from. Geometry is untouched: vertex positions, counts and
         colours are byte-identical, so this reaches a frame only through `tri`'s existing seam term. */
      const nr = this.ns || NS, arp = (ra * Math.PI * 2 * WS_CYC) / nr;   // 10 mm slices across ONE face
      const kp = arp < 1.5 ? 0 : 2 * Math.round(arp / 2);                 // whole, EVEN periods per face
      RING = kp * half / WS_CYC;                                          // coord ramp over the half ring, metres
    } else if (this.rg) {
      const nr = this.ns || NS; half = nr / 2;
      /* #954 the stave count is the part's OWN authored number (`rn`), not a consequence of how many faces
         the prism has. `sn` defaults to `nr`, so a part that authors no `rn` - every body, every other
         prop, the whole rig - gets the shipped snap and a byte-identical vertex stream. */
      const sn = this.rn || nr;
      RING = Math.max(sn, Math.round(ra * Math.PI * PS_CYC / sn) * sn) / PS_CYC;    // periods round the ring, in authored units
      const per = Math.abs(bx - ax + (by - ay) * this.rgY + bz - az) * PS_CYC;      // periods the axis term spans
      const af = per < 1.5 ? 0 : Math.max(2, 2 * Math.round(per / 2)) / per;
      sva = ax + az + ay * this.rgY * af; svb = bx + bz + by * this.rgY * af;
    }
    ax = p0x; ay = p0y; az = p0z; bx = pb[0]; by = pb[1]; bz = pb[2];
    const L = Math.hypot(dx, dy, dz) || 1e-6;
    dx /= L; dy /= L; dz /= L;
    // two orthogonals to the axis; pick the ref axis furthest from it for stability
    const ref = Math.abs(dy) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = B.cross(dx, dy, dz, ref[0], ref[1], ref[2]);
    const UL = Math.hypot(u[0], u[1], u[2]) || 1e-6; u = [u[0] / UL, u[1] / UL, u[2] / UL];
    const v = B.cross(dx, dy, dz, u[0], u[1], u[2]);
    const base = this.p.length / 6;
    const n = this.ns || NS, RN = ring(n);           // #78: per-part subdivision, ring cached per count
    for (let i = 0; i < n; i++) {
      const cx = u[0] * RN[i * 2] + v[0] * RN[i * 2 + 1], cy = u[1] * RN[i * 2] + v[1] * RN[i * 2 + 1], cz = u[2] * RN[i * 2] + v[2] * RN[i * 2 + 1];
      this.p.push(ax + cx * ra, ay + cy * ra, az + cz * ra, c[0], c[1], c[2]); this.e.push(this.em);
      this.s.push(this.rg || this.wg ? sva + RING * (i <= half ? i / half : 2 - i / half) : 0);
    }
    for (let i = 0; i < n; i++) {
      const cx = u[0] * RN[i * 2] + v[0] * RN[i * 2 + 1], cy = u[1] * RN[i * 2] + v[1] * RN[i * 2 + 1], cz = u[2] * RN[i * 2] + v[2] * RN[i * 2 + 1];
      this.p.push(bx + cx * rb, by + cy * rb, bz + cz * rb, c[0], c[1], c[2]); this.e.push(this.em);
      this.s.push(this.rg || this.wg ? svb + RING * (i <= half ? i / half : 2 - i / half) : 0);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.t.push(base + i, base + n + i, base + n + j, base + i, base + n + j, base + j);
    }
    return this;
  };

  /* axis-aligned box centred at c with half extents h */
  Builder.prototype.box = function (cx, cy, cz, hx, hy, hz, c) {
    const faces = [
      [[cx - hx, cy - hy, cz - hz], [cx - hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz + hz], [cx - hx, cy - hy, cz + hz]],
      [[cx + hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz + hz], [cx + hx, cy + hy, cz + hz], [cx + hx, cy + hy, cz - hz]],
      [[cx - hx, cy - hy, cz - hz], [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz - hz]],
      [[cx - hx, cy + hy, cz - hz], [cx + hx, cy + hy, cz - hz], [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz]],
      [[cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz], [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz]],
      [[cx - hx, cy - hy, cz + hz], [cx - hx, cy + hy, cz + hz], [cx + hx, cy + hy, cz + hz], [cx + hx, cy - hy, cz + hz]],
    ];
    /* the three factors are a property of the PART, not of the face: hoisted out of the six-face loop so
       a 35-box rebuild calls wSnap 3 times per box instead of 18 (#587) */
    const fx = this.wg ? wSnap(hx) : 1, fy = this.wg ? wSnap(hy) : this.rgY, fz = this.wg ? wSnap(hz) : 1;
    for (const q of faces) {
      const b0 = this.p.length / 6;
      for (const qv of q) { const p = this.pt(qv[0], qv[1], qv[2]); this.p.push(p[0], p[1], p[2], c[0], c[1], c[2]); this.e.push(this.em); this.s.push(this.wg ? (qv[0] - cx) * fx + (qv[1] - cy) * fy + (qv[2] - cz) * fz : this.rg ? qv[0] + qv[1] * this.rgY + qv[2] : 0); }
      this.t.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
    return this;
  };

  /* a bipyramid - an octahedron when the radii agree: 6 vertices and 8 triangles against a box's 24,
     and the only primitive here that reads as a bulb or an energy cell rather than a crate. Props are
     the reason it exists; no body uses it. */
  Builder.prototype.bip = function (cx, cy, cz, rx, ry, rz, c) {
    const eq = this.p.length / 6;
    /* #587: this push is load-bearing even with `wg` clear. `b.s` is indexed by VERTEX, so a primitive
       that emits vertices without emitting coords silently shifts every coord that comes after it. The
       muzzle flash is two bips at the END of each weapon builder, so the shift was invisible there - but
       the pistol's slide-back box and the shotgun's shell follow their own bips in some states, and a
       shifted coord is a wave with the wrong phase, which is not a thing any row would see as flat. */
    const put = (x, y, z) => { const p = this.pt(x, y, z); this.p.push(p[0], p[1], p[2], c[0], c[1], c[2]); this.e.push(this.em); this.s.push(this.wg ? (x - cx) * wSnap(rx) + (y - cy) * wSnap(ry) + (z - cz) * wSnap(rz) : 0); };
    put(cx + rx, cy, cz); put(cx, cy, cz + rz); put(cx - rx, cy, cz); put(cx, cy, cz - rz);
    const top = this.p.length / 6; put(cx, cy + ry, cz);
    const bot = this.p.length / 6; put(cx, cy - ry, cz);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.t.push(eq + i, eq + j, top, eq + i, bot, eq + j);
    }
    return this;
  };

  /* ---- props: authored geometry, and static --------------------------------------
     js/12_sprites.js:306-410 paints each prop as ONE flat Surf with rrect/ell/polygon and a closure
     shade fn, so there is no part list to port - the parts below are new. Three rules they keep:
     - the y range is the prop's TOTAL height, because draw() puts a vertex at o.z + by*sc exactly as
       the quad centres at o.z + scale*0.5 (js/40_render.js:635), so `scale` ports 1:1;
     - the colours are ALBEDO, not the pre-lit values the sprite closures returned. The barrel's cyl()
       multiplied 142,54,36 by 0.30+0.8*dif; here 142,54,36 is the albedo and 0.30+0.85*d is the same
       Lambert term the bodies already use, so a barrel in the same light reads the same;
     - a part that makes its own light is wrapped in b.em = 1, the mesh's only equivalent of the
       billboard's alpha-byte-253 branch. The orb and the portal are exempt end to end because the
       billboard drew them self:true (js/40_render.js:119,:120); the lamp's bulb is exempt and its post
       is not, which is what the sprite's rgrad-over-rrect split meant.
     Proportions are measured off the sprites' own layouts (a 64x92 barrel quad puts its lid at 0.14 of
     h from the top, so the lid ring is at y 0.93 here; the lamp's fixture sits at h*0.20 from the top,
     so y 0.80) and each footprint is that quad's width, so nothing changes size by becoming a solid.
     Static means cheap here: no phase buckets, so each of these is rasterized from ONE vertex table
     that never rebuilds, which is the claim COST=1 in the props probe measures. */
  /* the three pickups are one shape with three paints; see the rows below for why the type is not a
     tint. Body fractions: the case fills 0.26..0.74 of its own height, because the DRAW ENTRY already
     lifts z by the 0.16 bob the billboard used, so the sprite's visible centre lands where it was. */
  function pickParts(shell, band, plate) {
    return b => {
      b.box(0, 0.50, 0, 0.30, 0.24, 0.30, shell);
      b.box(0, 0.30, 0, 0.315, 0.05, 0.315, band);
      b.box(0, 0.56, 0.285, 0.12, 0.12, 0.03, plate);
      b.box(0, 0.56, -0.285, 0.12, 0.12, 0.03, plate);
      return b;
    };
  }

  const PROPGEO = {
    /* Each kind also carries its authored footprint radius in FOOT below - the draw loop needs it to
       tell "in front of the prop" from "inside the prop" (#212). */
    barrel(b) {
      const RED = [120, 46, 30], RIM = [74, 30, 22], YEL = [160, 128, 24], MET = [150, 156, 164];
      /* #954 THE DRUM IS A CYLINDER, NOT A HEXAGON. The whole barrel moves from six faces to twelve, which
         is the outline the issue names - at play ranges a six-sided drum presents a flat card, and no amount
         of shading rounds a silhouette made of six. What does NOT move is the surface: the stave band keeps
         its authored six staves through `rn`, because on this drum the seam period and the face count used
         to be the same number. Priced by editing the two counts and running the real props probe against
         each tree (see the table on #954): 12 faces + 6 authored staves holds the face grain at the shipped
         1.45x the deck and the lit-flank census at the shipped count, where 12 faces with the staves left
         following the faces halves the stave arc and takes the grain to 2.48x. Eight sides is refused: at 8
         the faces land on the very 45-degree bearings the probe's turn census walks, and the drum stops
         moving its lit flank at all - the flat card, back again. */
      b.ns = 12;
      b.rg = 1; b.rgY = PS_HCYC; b.rn = NS;           // #533: the staves are the surface; the hoops stay flat
      b.tube(0, 0.03, 0, 0, 0.50, 0, 0.225, 0.245, RED);       // the staves, bulging at the bilge
      b.tube(0, 0.50, 0, 0, 0.93, 0, 0.245, 0.215, RED);
      b.rg = 0; b.rgY = 0; b.rn = 0;
      b.tube(0, 0.27, 0, 0, 0.33, 0, 0.255, 0.255, RIM);       // the two hoops
      b.tube(0, 0.66, 0, 0, 0.72, 0, 0.25, 0.25, RIM);
      b.tube(0, 0.42, 0, 0, 0.55, 0, 0.25, 0.25, YEL);         // the hazard band
      b.tube(0, 0.90, 0, 0, 0.97, 0, 0.225, 0.20, RIM);        // the lid
      b.box(0, 0.95, 0.11, 0.045, 0.02, 0.045, MET);           // the bung on it
      b.ns = 0;                                              // the register is per-BUILDER: hand it back
      return b;
    },
    crate(b) {
      /* #371: the WOOD is 0.79x what it was ([158,112,64]) and that cut is the albedo half of paying for
         the wider face ramp - R1 0.42 -> 0.68 lifts the top face along with the lit side, and "no prop is
         the brightest large region in its frame other than a lamp's core" is half of the issue. The ramp
         holds the MEAN by construction (see the `R0 / R1` line in draw); this takes back what the top face gained,
         so a crate stops measuring 2.4x the wall behind it while still reading as the nearest solid thing
         in the frame. FRAME is untouched: it is already darker than the floor it stands on. */
      const WOOD = [78, 55, 31], FRAME = [70, 48, 24];
      b.rg = 1; b.rgY = PS_HCYC;                      // #533: the planks are the surface; the frame stays flat
      b.box(0, 0.44, 0, 0.36, 0.40, 0.36, WOOD);               // the body, 0.04 to 0.84
      b.rg = 0; b.rgY = 0;
      b.box(0, 0.85, 0, 0.375, 0.025, 0.375, FRAME);           // lid
      b.box(0, 0.05, 0, 0.375, 0.025, 0.375, FRAME);           // skid base
      b.box(0, 0.44, 0, 0.375, 0.055, 0.375, FRAME);           // one band, all four faces at once
      return b;
    },
    lamp(b) {
      const POST = [44, 50, 60], BASE = [62, 70, 82], SHADE = [40, 46, 54];
      b.box(0, 0.03, 0, 0.17, 0.03, 0.17, BASE);               // the foot
      b.tube(0, 0.05, 0, 0, 0.66, 0, 0.05, 0.035, POST);       // the post
      b.tube(0, 0.70, 0, 0, 0.84, 0, 0.17, 0.06, SHADE);       // the fixture, mouth down
      b.em = 1;
      // the aperture sits UNDER the cone's mouth and narrower than it. A puck of the same radius as the
      // cone at that height pokes through it, and a hexagonal puck seen edge-on is a plank: the first two
      // cuts of this looked like a yellow wing, then like a shelf, for exactly that reason.
      b.tube(0, 0.68, 0, 0, 0.71, 0, 0.135, 0.135, [255, 176, 84]);
      b.tube(0, 0.69, 0, 0, 0.705, 0, 0.08, 0.08, [255, 226, 166]);
      b.em = 0;
      return b;
    },
    /* Three rows, not one row plus a tint. The billboard had three painted sheets - white case with a
       red cross, olive tin with brass rounds, blue plate - and a mesh has no picture to carry that, so
       the identity moves into the albedo. TINT would not do it: it multiplies the LIGHT (it is an
       enemy's individual jitter), so a red plate under an armor-blue tint goes dark instead of blue. */
    pickupHealth: pickParts([228, 234, 242], [136, 148, 166], [214, 44, 36]),
    pickupAmmo: pickParts([124, 138, 86], [64, 74, 44], [212, 168, 74]),
    pickupArmor: pickParts([54, 124, 168], [180, 240, 255], [110, 220, 255]),
    /* #361's fourth row, and it is a ROW rather than a tint for the reason just stated: PKKIND
       (js/40_render.js) maps a pickup's `type` onto one of these names, so a kind missing here is not
       a grey box, it is whatever `draw` falls back to - which until now was a grunt. The plate carries
       the HUD's own grenade colour (#c8e05a, the killfeed text and the minimap dot) so the box on the
       floor and the `GL` counter in the corner say the same thing; the shell is a step darker and
       greener than the ammo tin so the two do not read as one pickup across a room. */
    pickupGren: pickParts([96, 122, 70], [46, 60, 34], [206, 232, 92]),
    orb(b) {
      b.em = 1;
      b.bip(0, 0.50, 0, 0.42, 0.50, 0.42, [150, 255, 90]);    // the shell, filling the quad's height
      b.bip(0, 0.50, 0, 0.20, 0.24, 0.20, [244, 255, 224]);   // the core the sprite circles
      b.em = 0;
      return b;
    },
    /* the billboard is a radial-gradient oval whose alpha fades to nothing, so it never hid the room
       behind it. A flat-shaded mesh has no gradient, so the surround becomes a real frame and the glow
       a thin membrane, alpha-blended: the room behind is already painted and this list is sorted far to
       near, so writing depth costs nothing and buys the one thing a quad cannot do, the near jamb
       hiding the far one. The gate is SQUARE in plan and the membrane a CROSS, because nothing in the
       level data says which way a portal faces - the entry is exitX,exitY and nothing else - and a flat
       panel lying along one world axis shrinks to a sliver when the corridor runs along the other. That
       is what the first cut did: seen end-on it was 208 px of frame with almost no glow in it. */
    portal(b) {
      const MET = [56, 62, 76], GLOW = [150, 236, 255], CORE = [240, 255, 255];
      for (const s of [1, -1]) {
        b.tube(0.30 * s, 0.0, 0, 0.30 * s, 0.88, 0, 0.04, 0.032, MET);
        b.tube(0.0, 0.0, 0.30 * s, 0.0, 0.88, 0.30 * s, 0.04, 0.032, MET);
      }
      b.box(0, 0.92, 0, 0.36, 0.05, 0.36, MET);
      b.box(0, 0.04, 0, 0.36, 0.04, 0.36, MET);
      b.em = 1;
      b.box(0, 0.46, 0, 0.32, 0.42, 0.03, GLOW);
      b.box(0, 0.46, 0, 0.03, 0.42, 0.32, GLOW);
      b.bip(0, 0.52, 0, 0.15, 0.24, 0.15, CORE);
      b.em = 0;
      return b;
    },
  };

  /* PROPGEO is TWO tables wearing one name: the props, and the two sprites that were converted to mesh
     in #76 because the Builder was already there (orb, portal). Anything that asks "is this a prop?" by
   testing PROPGEO gets those two as well - which is exactly how #371's steeper face ramp reached the
     exit frame. Measured by variant against `bands`: with the pair selected by table, the SEAM=1 frame
     moves at L1 and L3 and holds, byte for byte, at L0 and L2, while the SEAM=1-vs-SEAM=0 pixel count is
     identical on all four. That probe's pose clears PROPS, ENEMIES, PROJ and PARTS before it renders, so
     the only object the table can name in that frame is the portal - and which levels move is which of
     them has the SHUT portal in frame (`dim 0.55`, lit by the room, so the ramp shows; open, it is
     `emis` and no ramp applies to it at all). The orb never moves: it is `emis` in both states.
     So the ramp below is keyed on the prop kinds, not on the table. A portal frame is not a crate and the
     issue never asks for its jambs to carry a lit side. */
  const PROPKIND = { barrel: 1, crate: 1, lamp: 1 };

  /* #862 THE PICKUPS, WHICH WERE ANSWERING NEITHER LIGHT LAW. PROPGEO holds two classes and PROPKIND
     names one of them, so `pr` was false for a pickup and it fell through BOTH of the levers the scenery
     work wrote: the visibility fill (#371 took `PROP_FILL` back for props and pickups kept the body's
     0.30) and the face ramp (#371's form term `aw` is gated on `pr`, so a pickup landed on the 0.75/0.42
     pair whose own note above says it was authored for the ORB and the PORTAL - self-luminous sprites -
     and runs 0.75..1.17 about a mean of 0.96, i.e. flat). Measured on the deployed build at the RING
     TRANSPORT arrival seat: the kit's own region 142.23 mean against a deck band of 63.34 and a frame of
     56.23, so the object the player walks over was the loudest thing in the room. And its shell is
     authored at [228,234,242] (luma 233) which, through the 1.35 billboard lift PROPBAND applies to
     everything else in this table, was CLIPPED to [255,255,255] before any light touched it - a white
     card that no lamp can answer. One room, two laws: a crate in the same cell pays 0 fill and a ranked
     0.78 albedo.
     So the pickup kinds join ONE predicate with the props, `PROPLIT` below, and that predicate is what
     the fill, the rank, the form term and the clip read. It is not a pickup-only exception in the light
     line and it is not a second light: `PROPLIT` is PROPKIND plus the four rows here, and the two classes
     keep their OWN rank table (a pickup is readability and is not pushed down to the crate's 0.78), which
     is the same "one law, per-kind constants" shape as PROPBAND/PROP_DMEAN_K above. The orb and the portal
     are in neither table, so the 0.75/0.42 self-luminous arm keeps exactly the two objects it was authored
     for. */
  const PICKUPKIND = { pickupHealth: 1, pickupAmmo: 1, pickupArmor: 1, pickupGren: 1 };
  /* THE ONE PREDICATE: a PROPGEO object that is lit by the room rather than painted through it. Props
     answer it with their own table, pickups with theirs, and the orb/portal answer it not at all. */
  const PROPLIT = Object.assign({}, PROPKIND, PICKUPKIND);

  /* ---- the weapon in the player's hands (#...) ---------------------------------
     The three view models were 2-D canvas path art in js/40_render.js. They are geometry here, on the
     same Builder the bodies and props use, so their pixels come out of the same perspective projection
     as everything else in the frame - which is the whole point: a gun drawn with canvas paths has no
     depth, cannot be lit by the room, and stays glued to the display buffer when the camera turns.

     THREE CONVENTIONS, and each one is load-bearing for a probe row:
     - METRES, and `scale` is 1: the world's meshes are authored in body fractions (a grunt is 1 unit
       tall and `scale` sizes him), which would make a 0.42 m barrel a number like 0.42 of a grunt.
       A view model's seat is stated in metres against the eye (js/40_render.js), so the geometry is too.
     - the BORE is the +z axis at y = 0, and the origin is the top of the grip. That is what lets
       js/40_render.js rotate the rig by atan(pitchTan()) about x and have the barrel point along the
       firing ray: the muzzle of a rig with no extra pitch is then ON the ray `hitscan` marches
       (js/30_entities.js:108), not merely near it. Parts hang BELOW y=0 (grip, magazine, stock) the
       way they hang below the bore on a real gun, so the sight line sits above the bore by ~0.03 m.
     - parts that MOVE on reload are placed by the `st` argument, not by a pose table. The art did the
       same thing (`slideBack`, `magOut`, `pump`, `shellIn` translated boxes), the view model is one
       mesh per frame against a 2-4 pose budget, and a bucket table for a continuous ejector travel
       would quantise it. So the vertex set is rebuilt per frame and cached not at all: see the
       `VMCOST=1` lane in tools/view.js for what that rebuild costs.
     The albedos are the art's own hex values, unmodified: `lit()` used to multiply them by
     `0.5 + 0.5*cellLi + mz*1.5`, and this path multiplies them by the scene light instead, whose value
     at cellLi 1 is ~0.94 - so a gun in a LIT room is the same colour it always was, and the dark-room
     floor is js/40_render.js's job (VMFLOOR), not a re-tune here.
     The flash is emissive geometry: the art drew it with 'lighter' into the display buffer, and a mesh
     has no additive blend, so it is a solid bright solid instead and the glow comes from the frame's
     own bloom plus the screen-space muzzle light in renderOverlay, both of which already exist. */
  /* #499 SPLIT THE FAMILY. The rig shipped four cold metals - `steel`/`blue`/`dark`/`black`, all
     within 20 luminance and all with b > r - so the slide's side, top and front were three neighbours
     of one hue and a 8,040-px silhouette read as one slab. Two things had to enter the palette:
     - `poly`: a WARM lower material. Every gun now has a cool upper (the slide/receiver, `steel`)
       over a warm lower (`poly`), which is the actual construction of the real objects and is the
       only term here that survives at 8,000 px: the edge between them is geometry, not shading.
     - `seam`: the parting line between those two volumes, authored as a thin part rather than as a
       shading trick, because VMFLOOR/VMRIM can only move the LEVEL of a face, never draw an edge.
     The metals themselves are untouched: js/40_render.js's light is one value per column and
     `lit()` still multiplies the authored albedo by the scene light unchanged. */
  const VW = {
    steel: [44, 49, 58], dark: [26, 31, 39], black: [15, 18, 24], blue: [36, 42, 51],
    poly: [66, 52, 40], polyD: [46, 36, 28], seam: [9, 11, 16],
    wood: [58, 44, 30], wood2: [51, 38, 26],
    /* #562 THE FISTS STOP WEARING THE CRATE'S PAINT. The hands were `skin [140,106,79]` and a crate's
       body enters the shading at 175/125/73 (the #371 WOOD note above PROPGEO): one hue family, the hands
       a little lighter and grayer, so in a lit room the two tan rectangles in the frame were the crate and
       the hand mass and the shootable one was the one you cannot take cover behind. The albedo is now a
       WORN, DARK, NEUTRAL leather: the delivered spread r-b goes from 61 to 22 and the mean comes down by
       about a fifth, which is the separation the issue asks for ("darker and cooler") while keeping the
       faint warmth that says it is a body rather than a fourth metal on the rig. #499's warmth clause is
       now carried by the form ramp below, not by the albedo: a fist that has a lit side and a shaded side
       needs a bright pixel to be warm in, and it no longer needs to be the colour of scenery to be seen. */
    skin: [104, 88, 82], skinD: [70, 60, 58], glove: [59, 66, 78], gloveD: [34, 40, 52],
    sleeve: [29, 34, 43], sleeveD: [19, 23, 30],
    brass: [216, 176, 74], shell: [184, 65, 44], hot: [255, 244, 210], ember: [255, 190, 96],
  };

  /* The FOREARM, and it is emitted BEFORE the gun parts, which is the art's own draw order: "a
     forearm, drawn BEHIND the gun so the hand can wrap the grip over it" (the deleted `arm()`).
     Sequence still matters even though the view model now has a depth test of its own: the sleeve is
     the biggest triangle in the draw and crosses the receiver in screen space, and a rig that has to
     win that contest on depth alone is a rig whose parts are ordered by luck. The elbow stays IN
     FRONT of the near plane (js/13_mesh.js NEAR = 0.12) and far below the eye: an elbow behind the
     near plane is clipped away and the arm vanishes out of the frame, which is what the first cut
     did, and an elbow only 0.15 m below the eye bulges across the picture instead of leaving it. */
  /* #562 TAKE TWO: the LIMB, and it now carries the wrist as well as the forearm.
     Two authored facts changed here, and both are the issue's remaining clause ("no rectangular
     silhouette spanning the corner").
     (a) The fist used to end in a 32 x 28 x 40 mm BOX (the cuff, `gloveD`). It was the last flat cap in
         the silhouette: a face straight at the lens at one depth, ~200 px of it in the corner of every
         frame, which is the reading the issue is about. The cuff box is gone; what comes out of the bottom
         edge of the picture is a wrist tube that meets a forearm tube, so the outline runs fist -> wrist
         -> forearm with no rectangle in it.
     (b) The arm takes the SAME ADS ramp the hands take (`vHandScale`). #499 authored that ramp for the
         fists and left the sleeve rigid, which was invisible while the sleeve was a thin tube behind the
         gun and is not invisible once the wrist is drawn on it: a hand that shrinks toward the grip while
         its own wrist stays put is a hand with a gap where the wrist should be.
     It is emitted BEFORE the gun parts (the art's own draw order: "a forearm, drawn BEHIND the gun so the
     hand can wrap the grip over it") and it is NOT inside the hand's structure region, which keeps
     `setHands(false)`'s A/B measuring the fists rather than a different arithmetic (#562's note at
     `wBuild`): the cuff and sleeve are cloth, painted cold, and the fists keep the ramp.
     The elbow stays IN FRONT of the near plane (NEAR = 0.12) and far below the eye: an elbow behind the
     near plane is clipped away and the arm vanishes out of the frame, which is what the first cut did, and
     an elbow only 0.15 m below the eye bulges across the picture instead of leaving it. */
  function vArm(b, x, y, z, s, back, st) {
    const ga = vGripOff(b, back, st); x += ga[0]; y += ga[1]; z += ga[2];
    const w = back ? -1 : 1;
    s *= vHandScale(st, b && b.kind);
    b.tube(x - w * 0.006 * s, y - 0.038 * s, z + 0.004 * s, x + w * 0.010 * s, y - 0.072 * s, z - 0.020 * s,
      0.0128 * s, 0.0150 * s, VW.gloveD);              // the wrist, out of the fist and down
    b.tube(x + w * 0.010 * s, y - 0.072 * s, z - 0.020 * s, x + w * 0.062 * s, y - 0.330 * s, z - 0.095 * s,
      0.0150 * s, 0.0265 * s, VW.sleeve);              // to an elbow below the frame
    return b;
  }

  /* A hand wrapped round a part, emitted AFTER the gun for the same reason the art drew its hands
     last: the fingers have to read as IN FRONT of the grip they hold. Palm, the fingers curled over
     the far side as one block with two creases, thumb, cuff. The art drew four separate fingers and a
     knuckle ridge; at this size a mesh reads as a fist with creases in it, and separate finger tubes
     poked out of the palm silhouette on both sides and looked like floating tabs (measured in the
     first frames of this conversion). `s` sizes the WHOLE hand - offsets as well as extents, because
     a hand whose palm shrank but whose fingers stayed put is a hand with its fingers on the table. */
  /* #499 WHERE THE FIST IS, AND WHAT IT IS PAINTED WITH. Two measurements are load-bearing here.
     (a) VERTICALITY. The rasteriser maps a point to `horizon + BH * drop / depth`, so the frame's
         lower edge at the gun's own 0.25 m of reach is 0.125 m BELOW THE EYE - not 0.171 m, which is
         where the fist sat: the grip top is VMSIT.d = 0.115 m down and the fist was authored a further
         0.056 m below that. The fist was not clipped, not culled and not occluded - it was AUTHORIED
         OFF THE BOTTOM EDGE OF THE PICTURE, which is why RING TRANSPORT's lower-right quadrant measured
         0 warm pixels of 130,080 while the rig painted 8,040. The hands now sit at 0.030-0.044 m below
         the grip top, which puts the mass of the fist at rows 0.85-1.00 of the frame and the wrist
         still heading out through the bottom edge, which is what an arm at hip does.
     (b) WARMTH. The palm was `glove` - a cold grey - and only the fingers were skin, so a fist that
         DID reach a frame would have added grey, not warmth. The palm, the back of the hand and the
         curled fingers are now `skin`/`skinD` (140/106/79, spread 61) and only the cuff stays cold.
     The knuckle ridge is one box, not four fingers: separate finger tubes poked out of the palm
     silhouette on both sides and read as floating tabs (measured in the first cut of this conversion).
     `s` sizes the WHOLE hand - offsets as well as extents. */
  /* Probe-only arm (#499): `MESH.setHands(false)` emits the GUN only, with no hand geometry at all. The
     shape is the `setWRaw` one - inert in play, armed by the probe that needs it - and the row that needs
     it is `view.js`'s sway-travel row, which must average the painted lateral travel over the weapon's own
     parts. The fists are now the largest mass inside that row's near-pivot window, so a row that averages
     over every painted pixel measures MASK COMPOSITION rather than the projection; the arm lets the same
     frame be measured twice, with and without the hands, instead of widening the row's band. */
  /* #499 THE HANDS' SCALE WHEN THE GUN IS ON THE SIGHT LINE. Hip to ADS is one rigid transform, but the
     fists' PAINTED pixels do not grow as the gun's do: at hip the lower hand is still clipped by the
     bottom edge of the picture and at ADS the whole rig sits inside the frame, so the hands' share of the
     rig's own pixels went from 23.0% at hip to 31.7% at ADS on the pistol (11.9 -> 21.3 shotgun, 10.2 ->
     17.0 rifle) - in the pose a player aims with, the largest mass on screen was a flat-shaded hand rather
     than the thing being aimed at. `VMADS` is the authored fix, and it is a SIZE, not a seat: the hands
     close on the eye by the perspective alone, so they are authored to come in proportionally with the
     gun's own ADS scale rather than sitting rigid while the gun grows past them. `s` scales the hand's
     OFFSETS as well as its extents (see above), so the hand shrinks TOWARD the part it is wrapped round -
     it stays on the grip it holds, it does not detach and shrink in place.
     THE RAMP IS EXACTLY 1.0 AT ads = 0, which is what makes this an ADS-only change: every hip frame this
     repo owns - every recorded reference in flatparity, exposure and bands - builds the same bytes it
     built before, and those three probes re-run green with no reference touched. Because the geometry now
     READS `ads`, `ads` is in the pose key too (WQK/wState/wKey): #186's rule is that a key must contain
     every term the geometry reads, and a rig that shrank the hands without keying the shrink would serve a
     hip geometry to an ADS frame depending on which of the two was built first. */
  const VMADS = 0.62;                               // hand size at FULL ADS, relative to its hip size
  /* #741 A HIP-ONLY FIST SIZE, and it is hip-only for the same reason `VMGRIP` is: at `ads = 1` the term
     is EXACTLY 1.0, so the sight picture builds the bytes `sight`, `flatparity` and `viewmodel` record.
     WHY IT EXISTS AT ALL: `viewmodel`'s two fist rows are two halves of one number - `grip` counts hand
     surface that lands inside the gun's silhouette and `hands` counts the surface outside it, and the two
     sum to the hand's visible surface exactly (pistol 1864 + 1889 = 3753 at this head). Asking for 70 % of
     the surface ON the part while the `hands` row still needs the fists to paint at least as much hand at
     ADS as at hip therefore asks for a surface the pistol does not have: 1248 px of out-of-gun mass at a
     30 % ceiling needs 4160 px of visible fist and the pistol brings 3753. The shotgun (3674) and rifle
     (2732) clear that bar with placement alone and are left at 1.0. The pistol's own frame is also the one
     the issue's live capture reads worst, so the extra 6 % linear (12 % of area) goes where the reading is
     wrong, is ramped to 1.0 by `ads`, and is scaled through `s` so it grows the hand TOWARD the part it is
     wrapped round rather than in place. */
  const VMHSIZE = { pistol: 1.06, shotgun: 1, rifle: 1 };
  const vHandScale = (st, kind) => {
    const a = clamp(st && st.ads ? st.ads : 0, 0, 1);
    const hs = (kind && VMHSIZE[kind]) || 1;          // 1.0 at ads = 1; hip-only by construction
    return (1 - (1 - VMADS) * a) * (1 + (hs - 1) * (1 - a));
  };
  /* #632 WHERE THE FIST MOVES TO WHEN IT HAS TO HOLD SOMETHING. Hip-only, in the gun's own metres,
     per hand (0 = the strong hand on the grip, 1 = the support hand), and EXACTLY ZERO at full ADS for
     the same reason the scale ramp is: the ADS pose is recorded by `sight`, `flatparity` and `viewmodel`,
     and the issue's own tell is that the sight picture already reads fine.
     WHY IT IS NEEDED. The fist anchors were authored once, for the sight picture, and the hip pose is
     the same geometry placed somewhere else - so at hip the support fist of the pistol sat 26 mm LEFT of
     the grip axis at a height where the frame's own box is only 17 mm wide: a fist floating beside the
   gun, which is the "two objects in one corner" reading the issue names. The census prices it - 1987 px
     of pistol fist more than 8 px clear of any metal, at raster 465,311, against 550 px for the shotgun
     and 452 for the rifle, whose support fists are at least in the same volume as the part they hold.
     So the pistol's support hand comes onto the gripping hand (a two-handed grip, which is what a
     handgun is actually held with) and the long guns' hands come UP into the gun's own silhouette:
     the SUPPORT fist onto the axis of the pump / handguard it is supposed to be wrapping instead of
     16 mm below it, and the STRONG fist up out of the bottom edge of the picture and onto the grip it
     is authored beside. The long-gun entries were ZERO until this pass - the hip pose moved and the
     long guns' hands did not, which is why `viewmodel`'s grip row read 35.7 / 36.5 % of hand surface
     on weapon metal for them against 50.0 % for the pistol, with the clear pixels centred at raster
     541,329 and 528,324: the corner, below and behind where the metal is. They measure 43.0 / 43.5 %
     now (on-weapon 1581 / 1188 px against 703 / 742), and the rifle's support fist is ON the handguard
     rather than 14 mm under it. Both terms are under 2 cm and hip-only - exactly zero at full ADS, so
     the sight picture is byte-identical - and the wrist still leaves the frame through the bottom edge,
     because the arm belongs to a body standing behind the gun, not to the gun.
     It is applied inside vHand AND vArm from the same numbers, which is the point of putting it here
     rather than at the call sites: the wrist is emitted from the fist's own anchor, so a shift that
     moved only the fist would detach the arm from the hand it belongs to. */
  /* #741 WHERE THOSE HANDS ACTUALLY SIT AT HIP. The entries above came from #632, which priced the
     support fist's DETACHMENT (it was beside the grip, not under it) and stopped there. The remaining
     defect was a different one: a fist's mass runs OUTWARD from its anchor (back of hand at -w*0.017,
     knuckle creases at -w*0.025 in `vHand`), so an anchor parked off the part's axis paints a slab of
     hand past the part instead of around it - which is the "two tan tabs beside a receiver" reading, and
     it is why the clear-pixel centroid sat at the bottom-right corner of the raster for all three weapons
     (517,303 / 553,324 / 560,321 at 601x338). The seats below put each anchor so the fist STRADDLES the
     edge of the part it holds: most of the surface inside the gun's silhouette, enough outside that the
     hand still reads as a hand and not as a decal, and none of it far enough out to be a tab. At 0.25 m
     of reach 8 raster px is ~5.7 mm, i.e. about the width of the hand itself, so "straddling" is also what
     the row's 8 px dilation is asking for.
     WHAT EACH ROW NOW PRINTS (one run, `node tools/view.js viewmodel`, raster 601x338): on-weapon 77.6 /
     78.7 / 77.1 % (was 49.7 / 43.0 / 43.5), clear 7.8 / 6.1 / 8.2 % of hand surface (was 27.7 / 45.0 /
     36.6), and out-of-gun fist mass 1333 / 1029 / 860 px against that weapon's own ADS-out-of-gun ceiling
     of 5227 / 2348 / 2152 and its ADS-share floor of 1248 / 642 / 643. Both rows are green on both of
     their clauses; neither threshold moved. The long guns changed PLACEMENT only - their size term is 1.0.
     A deeper or nearer fist was tried and is the wrong dial (perspective spreads it outside the part's own
     silhouette; 20-40 mm of depth away erases the pump and magazine pixels `rounds` prices), which is why
     only x and y move here. */
  /* #780 THE HIP FINGER DETAIL'S OWN GAIN, and like `VMHSIZE` it is hip-only: `vHand` multiplies EVERY term
     of the finger row by `VMFING * (1 - ads)`, so at `ads = 1` the row collapses to a point inside the fist
     and is not emitted at all - the sight picture builds the bytes `sight` and `flatparity` record. */
  const VMFING = 1.0;
  /* #780 how much of the fist tube's own radius the HIP gives up. The tube is what covers the part: at
     hip its radius is thinned by this fraction, which is the other half of why the row below can reveal
     anything - a gap between fingers only shows a part if the slab behind the fingers has stopped covering
     it. 0.24 of 18.5 mm is 4.4 mm, about the thickness of the pump tube's own wall plus the fist's wrap. */
  /* Per kind, like VMHSIZE: no fallback. THE PISTOL IS THINNED LEAST, and the row's own numbers say why:
     `rounds` there went 13 -> 9 px across this increment while the shotgun's went 812 -> 918. The pistol's
     round part is the grip BOX the hand wraps from the side - it sits UNDER the box that carries it, not
     behind the hand - so opening the fist wide over it trades grip pixels for finger pixels instead of
     revealing anything; the bar on that weapon is a placement problem (#780's other lever, a round part
     nearer the eye than the box carrying it), not a thinner slab. The shotgun has 40 mm of pump behind
     the row, which is why the same 0.40 there is what makes the gaps read. */
  /* #780 THE RIFLE'S FIST GIVES UP LESS OF ITS OWN RADIUS, 0.40 -> 0.35. This is the FATTENING direction and
     it is the one the two earlier passes never ran: every arm swept against this constant went THINNER
     (0.60 / 0.75), which shrinks the tube and therefore shrinks the hand - hip fist paint fell 963 -> 899 /
     847 px and the `grip` share rose only because there was less hand to place. At 0.35 the hip fist shows
     MORE hand AND MORE contact: the `hands` row's hip fist paint goes 963 -> 976 px and `grip`'s on-weapon
     mass 2708 -> 2721 px of 3671 -> 3697, i.e. the 73.8 % the round handguard (#901) cost this weapon is
     given back by 0.2 pp without taking a pixel of fist away. `rounds` is unmoved at 1172 px MET against its
     own 8 % bar - a fatter tube covers nothing new because the row's ceiling on this gun is the gun's own
     housing, not the hand (delete every hand prism at the setter and it still reads 1171 px).
     WHY NOT 0.30, which measures better on both counts (995 px fist, 2738 on-metal): the knuckle heads sit at
     a fixed 13.5 mm off the hand's axis while the tube's own radius is 18.5 * (1 - VMFIST) mm, so below about
     0.27 the fattened tube swallows the row that is this issue's criterion 2 - at 0.30 the heads stand only
     0.55 mm proud of it, against 1.5 mm here. The fist is the mass the knuckles must come out OF.
     HIP-ONLY by construction, like every other term in `vHand`: `fth` is `1 - VMFIST * fing` and `fing`
     carries `(1 - ads)`, so at `ads = 1` this is exactly 1.0 and the sight picture builds the bytes `sight`
     and `flatparity` record - the ADS fist / gun-only counts come back main's to the pixel. Per kind, no
     fallback, like `VMGRIP` and `VMHSIZE`. */
  const VMFIST = { pistol: 0.14, shotgun: 0.40, rifle: 0.35 };
  /* #780 THE CARRIED ROUND PART COMES Nearer THE EYE AT HIP, and this is the OTHER lever the row names.
     `rounds` prices how many of a gun's own tube pixels reach the screen, and with every hand prism deleted
     at the setter it reads 185 / 1171 / 188 px - so on two of the three weapons the hand is NOT what hides
     the part, the gun's own housing is: a tube slung under or ahead of the box that carries it is behind
     that box at the hip's own yaw, and perspective shrinks it further before it gets there. The only
     placement that reveals it is one set NEARER the lens than the box carrying it (#587 measured that
     shape at ~945 px on a pistol). The term below is that placement, expressed in the gun's own metres
     along its bore, and it is HIP-ONLY: multiplied by (1 - ads) so at `ads = 1` it is exactly zero and the
     sight picture builds the bytes `sight` and `flatparity` record. It moves the part AND the hand gripping
     it by the same number, from the same constant, at both the vArm and the vHand call site - a pump that
     slid rearward while its fist stayed put would be a pump off the hand, and #741's placement rows are
     the census that would notice. Per kind, like `VMGRIP`: no fallback. */
  const VMROUND = { pistol: 0, shotgun: 0.006, rifle: 0 };
  /* #780 THE SHOTGUN'S SUPPORT FIST COMES 5 mm ACROSS THE PUMP IT HOLDS, and it is the ONLY entry here
     that moves this pass. `grip` prices the debt as hand surface that touches no metal within 8 device px,
     and at `main` `5fe4dde4` the shotgun's off hand carried 258 px of it: the fist's mass runs OUTWARD
     from its anchor (`vHand` puts the back of the hand at -w*0.017 and the knuckle row at -w*0.0205), so an
     anchor parked on the pump's axis paints a slab of hand PAST the pump rather than around it - the same
     failure #741 named, at a smaller scale. Moving the anchor 5 mm inboard (at the rig's own seat ~3.6 mm
     of pump radius: the hand now straddles the near face instead of sitting on it) is measured in one tree
     at raster 601x338: on-weapon 3569 -> 3705 px, clear 258 -> 169 px, hand surface UNCHANGED at 4512 px,
     so this is the same hand placed onto the part, not a smaller or higher one - which is the direction
     #780 asks for and the direction its `hands` row would catch if it were faked. `rounds` goes 993 -> 1048
     px MET, because the fist that stops covering the pump also stops painting it out.
     WHAT WAS MEASURED AND NOT TAKEN: the rifle's entry (same term, +5 mm) drops its printed debt 26 -> 24 %
     but only by sliding ~200 px of hand BEHIND the handguard (hand surface 3697 -> 3495, on-weapon 2721 ->
     2660) - hiding the hand, not gripping with it - so the rifle is left where #741 seated it and its debt
     stays a printed price. The pistol's entry is untouched; its `rounds` debt is named by the 28 Nov
     decision and a seat move there buys nothing (swept both ways, grip 78.2 -> 75.0 / 72.7 %).
     Hip-only by construction like every entry in this table: `vGripOff` multiplies the offset by
     `(1 - ads)`, so at `ads = 1` it is exactly zero, the fist is built at the ADS anchor `sight` records,
     and it reaches `vHand` and `vArm` from this one number, so the wrist cannot detach from the hand it
     belongs to. Per kind, no fallback. */
  const VMGRIP = {
    pistol:  [[-0.023, 0.008, 0], [0.019, 0.040, -0.018]],
    shotgun: [[-0.040, 0.020, 0], [0.025, 0.016, -0.010]],
    rifle:   [[-0.012, 0.020, 0], [-0.002, 0.018, -0.012]],
  };
  /* #780 THE RIFLE'S FINGER ROW REACHES ONTO THE PART ITS OWN FIST HOLDS, and it is the last of the three
     weapons #741 seated but did not model. The rifle's support fist is ON the handguard (the #741 seat
     above) and its `grip` row still printed `debt to a full grip 26 %` at `main` `f632d61` - about a quarter
     of the hand's visible surface touching no metal within the row's own 8 device px, centroid 541,312, the
     bottom-right corner of the raster, which is where a row of fingers hanging in air projects.
     WHY THE DEBT SITS THERE IS ARITHMETIC, not placement: the row stacks along y (stacking along z was
     measured to project one prism, not four), 12.8 mm apart, so four fingers span 38.4 mm around the hand's
     own axis at the hip anchor y = -0.020 - a band from y -0.039 to -0.001. The handguard's prism is centred
     at y -0.004 with a 20 mm radius, so its lowest surface is y -0.024: the two lower fingers (y -0.039 and
     -0.026) clear the part entirely and their knuckle heads with them, and the two upper ones wrap it. The
     fist cannot simply be lifted, because #780's own earlier pass ruled that dial out (fist paint 963 -> 899
     / 847 px: the share rises because there is less hand to place), and `VMGRIP.rifle[1]` moved along x was
     measured to slide ~200 px of hand BEHIND the handguard - hiding, not gripping.
     So the term below moves the FINGER AND KNUCKLE ROW inside the hand, not the hand: the wrist, the fist
     tube and the back of the hand keep #741's anchor, while the fingers that must touch the metal curl up
     onto the guard's near-lower face - anatomically what an underhand grip on a round handguard does: the
     wrist stays under the part and the fingers come up the face of it.
     WHAT IT MEASURES, `node tools/view.js viewmodel` at raster 601x338 in ONE run: rifle `grip` on-weapon
     2721 -> 2775 px of a hand surface 3697 -> 3719 (73.6 -> 74.6 %, printed debt 26 -> 25 %) - the SURFACE
     RISES with the contact, which is the control that says the hand was placed ONTO the part rather than
     hidden in it - and `rounds` 1172 -> 1122 px, still MET against its own 1117 px bar. THE SWEEP, measured
     with `JSDIR=` variant trees rather than argued: 12 mm up / 4 mm forward 74.4 % with rounds 1141; 22 mm up
     with no forward term 74.6 % but rounds 1117, ONE px UNDER its bar; 20 mm up / 14 mm forward 74.5 % with
     rounds 1104, NOT MET; the same row slid OUTBOARD along x printed 74.6 % with the hand surface DOWN 43 px,
     which is hiding, the direction this issue rules out. The entry below buys the most contact for the most
     `rounds` margin. WHAT IT DOES NOT BUY: the clear mass barely moves (332 -> 328 px) and its centroid stays
     near 543,312, so the rifle's remaining 25 % of hand surface is wrist and back-of-hand mass below and
     outboard of the receiver, not fingers in air - a second increment, not another millimetre. Every term
     still carries `fs = fing * s`, so at `ads = 1` `fs` is 0, the whole row collapses
     onto the fist's axis exactly as before, and the sight picture builds the bytes `sight` and `flatparity`
     record - this is hip-only by construction, not by a ramp that happens to reach 1.0. Per kind AND per hand
     like `VMGRIP`, no fallback: the pistol and shotgun entries are ZERO, so those two builds emit byte-for-byte
     the geometry they emitted before and their rows cannot move. */
  const VMFINGSEAT = {
    pistol:  [[0, 0, 0], [0, 0, 0]],
    shotgun: [[0, 0, 0], [0, 0, 0]],
    rifle:   [[0, 0, 0], [0, 0.019, 0.010]],
  };
  /* NO fallback by kind. This used to read `VMGRIP[b.kind] || VMGRIP.pistol`, and the `|| pistol` half
     was a load-bearing bug: `kind` is stamped by `wBuild` only, so shotgun and rifle geometry built by
     `weaponRaw` (the probe hook) or by the boot drift detector below carried the PISTOL's support-hand
     offset. Same weapon, different geometry depending on which call site built it - the route-dependence
     this repo already rules on for `MESH.weapon` vs `weaponRaw` (#186), and it is what turned two
     `viewmodel` rows red (`quantum price` 18.71 mm against a 4 mm bound, `key identity` 278 of 417).
     An unstamped builder now throws instead of quietly borrowing another weapon's hands. */
  const vGripOff = (b, back, st) => {
    const g = b && VMGRIP[b.kind];
    if (!g) throw new Error('MESH: view-model builder carries no weapon kind for the hand seat (stamp it at the VMGEO call site)');
    const o = g[back ? 1 : 0];
    const c = 1 - clamp(st && st.ads ? st.ads : 0, 0, 1);
    return [o[0] * c, o[1] * c, o[2] * c];
  };
  function vHand(b, x, y, z, s, back, st) {
    const gg = vGripOff(b, back, st); x += gg[0]; y += gg[1]; z += gg[2];
    if (!VHANDS) return b;
    s *= vHandScale(st, b && b.kind);
    const w = back ? -1 : 1;
    /* #562: the hand IS the region, in the same sense a torso is (#232) and a crate's staves are (#533).
       The coord is the authored x+z in METRES and VS_CYC decides how fast it ramps; see that note. It is set
       for the HAND ONLY, and #587 made that load-bearing twice over: the gun's metal is emitted under `wg`
       with its own law, so a region register left set past the fist would put the hand's metre-wide ramp on
       every part that follows it in emit order (the same trap #232 names for a torso followed by a leg) AND
       answer the slide with the wrong cycle count. The wrist tube is inside the register on purpose: a sleeve
       that ramps with the fist is what makes the two read as one limb. `hs` brackets the region for the draw
       site, which cannot tell a fist from a slide out of `MDL` alone. */
    b.rg = 1; b.hs.push(b.p.length / 6);
    // The fist is a TAPERED TUBE along the hand's own long axis, not a slab: six flat boxes stacked on
    // each other have one silhouette and it is a rectangle, which is the reading the issue is about. A
    // cone reads as a wrapped mass, its silhouette is a trapezoid with rounded sides, and its far end is
    // narrower than its near end, which is what a hand curled round a grip looks like from behind.
    const fing = (1 - clamp(st && st.ads ? st.ads : 0, 0, 1)) * VMFING;
    const fth = 1 - (VMFIST[b.kind] || 0) * fing;                     // exactly 1.0 at ads = 1: the slab stops being a slab
    b.tube(x - w * 0.002 * s, y - 0.026 * s, z, x + w * 0.001 * s, y + 0.022 * s, z - 0.004 * s,
      0.0145 * s * fth, 0.0185 * s * fth, VW.skin);  // the fist itself, knuckle end widest
    b.box(x + w * 0.004 * s, y + 0.028 * s, z - 0.024 * s, 0.015 * s, 0.005 * s, 0.017 * s, VW.skinD);
    /* #780 TAKE THREE, on top of #562's tube: the back of the hand stops being the WIDEST thing in the fist.
       Its outer surface sat 0.017 + 0.0125 = 0.0295 m off the hand's axis while the finger row stands at
       0.0205 + 0.0038 = 0.0243, so ONE smooth barrel projected in front of every mass that was supposed to
       read as a finger - the "flat plate pressed against the pump" of the issue's title, at one depth and
       with one silhouette. At hip the barrel comes in to 0.0145 + 0.01125 = 0.02575 and the knuckle heads
       below take the widest line at 0.0245 + 0.0048 = 0.0293: the widest thing about a fist seen from behind
       is four knuckles, not a cylinder. Both factors are multiplied by `fing`, so at `ads = 1` this emits
         main's own centre and radii and the sight picture builds the bytes `sight` and `flatparity` record.
       WHAT IT MEASURES, `node tools/view.js viewmodel` at raster 601x338: the rig mask's own luminance
       structure goes from 7.5 steps >= 4 luma per row to 8.4, and the mean monotone run from 11.4 px to 10.6,
       which is the flat plate breaking into masses; `rounds` comes back 15 / 999 / 188 px, UNCHANGED, so the
       knuckle row neither reveals nor covers a round part - the two debts it still prints are the gun's own
       housings, exactly as the ceiling row at the head of this file records them.
       #562 TAKE TWO: the BACK OF THE HAND is a tube, not a plate. The plate was 13 mm thick and 48 mm
       square - a flat, right-angled face straight at the lens, ~200 px of it in the corner of every
       frame, and a flat face at one depth is exactly the reading the issue is about: at the same light it
       is indistinguishable from the side of a crate. A tapered tube across the same span keeps the hand's
       mass, keeps the two crease boxes reading as knuckle gaps, and puts a rounded terminator on the
       outline where the plate had two 90-degree corners. Its own area is SMALLER than the plate's (25 x 56
       mm of silhouette against 48 x 48) because #562's acceptance says frame cost must not rise: the rig is
       already inside the raster budget, so a silhouette change has to be bought with pixels, not added to
       them. */
    b.tube(x - w * s * (0.017 - 0.0025 * fing), y - 0.018 * s, z - 0.001 * s, x - w * s * (0.017 - 0.0025 * fing), y + 0.015 * s, z - 0.004 * s,
      0.0105 * s * (1 - 0.10 * fing), 0.0125 * s * (1 - 0.10 * fing), VW.skin);   // the back of the hand, wrist end narrowest
    /* #780 THE KNUCKLE ROW: four heads on the eye side of that barrel, at the SAME pitch as the fingers they
       belong to, so knuckles and fingers are one row of masses and not two. They are the point of the change:
       a knuckle is where the hand stops being one surface and starts being four, and it is the only place on
       the back of the hand where the part behind it shows through. 9.6 mm of head against a 12.8 mm pitch
       leaves a 3.2 mm gap - about 4.5 device px at the hip's own 5.7 mm / 8 px - so the four heads read as
       separate masses under one light instead of as one edge with lines painted on it. Hip-only by `fs`:
       at `ads = 1` the whole row is not emitted, so the sight picture is the recorded one by construction. */
    /* #780 THE FINGER ROW, and it is the hip's ONLY hand modelling. The fist above is one tapered tube and
       the back of the hand is one more: two prisms, one silhouette, one depth across the whole mass, which is
       the "flat plate pressed against the pump" reading the issue names - and because a prism that wide covers
       the part it wraps, it also paints the pump / magazine / grip out (the `rounds` row printed 13 / 812 /
       188 round-part px of a 10504 / 12496 / 14703 px hip frame against an 8 % bar, i.e. the thing being held
       is largely NOT drawn at the pose the game is in almost all the time).
       What is added is four short prisms ACROSS the part, one per finger, at a pitch wider than their own
       diameter, so the part shows BETWEEN them. The row stacks along y, NOT along z: the part a fist wraps
       (pump, magazine, grip) runs along z, which at the rig's own yaw is almost the VIEW direction, so a row
       spaced along z overlaps itself in screen space and projects nothing - the first cut of this geometry
       stacked along z, added 269 px of hand to the pistol and took 6 px AWAY from `rounds`, because four
       prisms one behind another are one prism on screen. Stacked along y, with the row stood on the eye side
       of the part, each finger is its own band of pixels and the gaps between the bands are the part.
       Each is tapered thick at the knuckle end and thin at the tip, so the row reads as four separate masses
       under one light rather than as one slab with lines painted on it - the crease boxes below are the
       painted-line version of the same idea and they are kept, because a crease is what makes the gap read as
       a gap and not as a hole in the geometry.
       TAKE TWO: THE TIPS STOP SHORT OF THE PART, AND THAT IS BOTH ANATOMY AND THE ROW. The first cut ran
       every finger from the knuckle to 12.5 mm ACROSS the bore axis, i.e. the tips came out on the far side of
       the part - a fist whose fingers pass THROUGH the pump it holds, and a prism that crosses the part covers
       the part. A real wrapped hand puts its knuckles on the near side and its tips curl around the near face;
       the fingers do not reach the far side of a 45 mm tube from a 90 mm hand. So the tip end came back to
       6 mm from the knuckle axis and 2 mm toward the eye, and each prism gave up a millimetre of girth. What
         it buys, measured with `node tools/view.js viewmodel` at raster 601x338: `rounds` pistol 9 -> 15 px, shotgun
       918 -> 965 (debt 79 -> 31), rifle 188 unchanged, and `grip` on-weapon 77.8 / 78.4 / 78.4 % against
       79.3 / 78.3 / 78.6 before, so the fists are no less ON the weapon - they just stop painting THROUGH it.
       FOUR dials were measured on this row and three are the wrong dial, recorded so they are not re-tried on
       a JSDIR hunch: thinning the FIST TUBE (VMFIST to 0.30 / 0.60 / 0.55) moves `rounds` by 0 px on all three,
       because the tube's own silhouette is not what is over the part; deleting the BACK-OF-HAND tube buys the
       pistol 7 px and nothing elsewhere while taking 242 px of hand mass off the `grip` row; and spacing the
       row WIDER (12.8 -> 15.8 mm pitch) LOSES pixels (918 -> 911) because the outer fingers walk off the part
       and paint air. What the row is worth has a ceiling and it is measured too: with every hand prism deleted
       at the setter, `rounds` reads 185 / 1171 / 188 px, so the hand hides 176 / 253 / 0 px. The RIFLE'S 0 px is
       the row's own answer to the issue's first criterion on that weapon: its tubes are painted out by the gun's
       own boxes, exactly as the #587 note at the top of this file records, and no hand change - none, including
       no hands at all - can clear an 1170 px bar from a 188 px ceiling. The same is true of the pistol (ceiling
       185 px against an 840 px bar). Those two weapons need the issue's OTHER lever, a round part nearer the eye
       than the box carrying it; the bar is printed as debt, never widened.
       IT IS A HIP-ONLY GEOMETRY, not a hip-only offset: `VMFING` multiplies EVERY term below, offsets and
       extents alike, so the whole row collapses onto the fist's own axis - a point inside the fist tube - as
       `ads` goes to 1, and at `ads` quantized to exactly 1 it is not emitted at all. The sight picture
       therefore builds the same bytes it built before (`sight`, `flatparity` and the ADS paint counts in
       `viewmodel` are unchanged by construction), while the hip gains the mass detail the issue asks for. The
       collapse is what makes this safe to key: `ads` is already in `WQK` / `wKey`, so a part that changes size
       with the ADS ramp cannot be served to the wrong pose by the geometry cache (#186's rule). */
    if (fing > 0) {
      const fs = fing * s;
      /* #780 the row's own seat (see `VMFINGSEAT`): zero for the strong hand and for the pistol and shotgun,
         and multiplied by `fs`, so it is exactly zero at `ads = 1` and cannot move the sight picture. */
      const fseat = VMFINGSEAT[b.kind];
      if (!fseat) throw new Error('MESH: view-model builder carries no weapon kind for the finger-row seat (stamp it at the VMGEO call site)');
      const fq = fseat[back ? 1 : 0];
      const fx = x + fq[0] * fs, fy0 = y + fq[1] * fs, fz = z + fq[2] * fs;
      /* #780 THE KNUCKLE ROW IS SET BY THE LENS, NOT MIRRORED BY THE HAND.
         Both terms above carry `const w = back ? -1 : 1`, so the support hand's row was the STRONG hand's
         row reflected: the strong hand sits outboard (x + 0.016 on the pistol) and its mirrored head at
         -0.0245 lands on the lens side of its own fist tube, where it is the widest thing about it; the
         support hand sits inboard (x - 0.026) and the same mirror puts its head +0.0245 INTO the gun's own
         axis - behind the grip it wraps and behind the strong hand. What the lens got from the support hand
         was therefore its back-of-hand barrel, one tube at one depth: the "flat plate pressed against the
         pump" of the issue's title, and the reason #897's knuckles showed on one fist and not the other.
         The strong-hand term is unchanged and the new one is written so it reduces to that same number for
         back = false (`0.0245 = 0.0015 + 0.023` of fist axis to head, the tube's own radius 0.0125 + 10.5 mm
         of proud), i.e. the two fists now put their widest line on the lens side by construction. It is a
         `back`-gated offset, NOT a per-kind one, and every term still carries `fs = fing * s`, so at
         `ads = 1` the row is not emitted at all and the sight picture builds the bytes `sight` and
         `flatparity` record. */
      const kx = fx - (back ? 0.0135 : 0.0245) * fs;    // the head's near face, 10.5 mm proud of the fist tube
      const kx2 = fx - (back ? 0.0115 : 0.0225) * fs;   // and its far end, 2 mm back toward the hand's axis
      for (let k = 0; k < 4; k++) {
        const fy = (k - 1.5) * 0.0128 * fs;             // the pitch: 12.8 mm, wider than a finger
        /* The knuckle head, on the eye side of the back-of-hand barrel and 4.6 mm proud of its old surface.
           Same pitch as the finger it belongs to, so the four heads and the four fingers are one row of
           masses and not two; 9.2 mm of head against a 12.8 mm pitch leaves a 3.6 mm gap between knuckles,
           which at the hip's own ~5.7 mm / 8 px is about 5 device px of the part showing between them. */
        b.tube(kx, fy0 + fy + 0.0035 * fs, fz - 0.0225 * fs,
          kx2, fy0 + fy + 0.0030 * fs, fz - 0.0155 * fs, 0.0048 * fs, 0.0042 * fs, VW.skin);
        b.tube(fx - w * 0.0205 * fs, fy0 + fy + 0.0035 * fs, fz - 0.0205 * fs,
          fx + w * 0.0060 * fs, fy0 + fy - 0.0025 * fs, fz - 0.0155 * fs, 0.0038 * fs, 0.0030 * fs, VW.skin);
      }
    }
    b.box(x - w * 0.025 * s, y - 0.013 * s, z, 0.0035 * s, 0.0035 * s, 0.022 * s, VW.skinD);
    b.box(x - w * 0.025 * s, y + 0.009 * s, z, 0.0035 * s, 0.0035 * s, 0.022 * s, VW.skinD);
    b.tube(x + w * 0.011 * s, y + 0.020 * s, z + 0.010 * s, x - w * 0.006 * s, y + 0.030 * s, z + 0.020 * s,
      0.0070 * s, 0.0055 * s, VW.skin);              // the thumb, along the top of the grip
    b.hs.push(b.p.length / 6);
    b.rg = 0;
    return b;
  }

  /* Where each bore ENDS, in the same metres as the geometry. The rig needs this number to put the
     muzzle on the firing ray and the flash geometry needs it to grow out of the barrel, so it lives
     beside the geometry and both read it - the assert at the bottom of this file catches a drift. */
  const VMUZZLE = { pistol: 0.196, shotgun: 0.404, rifle: 0.452 };

  /* The muzzle flash, emitted AT the bore's end: a cone along +z plus a core. Emissive, so the room
     cannot dim it, and sized by S.muzzle - the art drew a `lighter` cone 150 units long and a 58-unit
     kernel. Grows ALONG the bore, never across it, because the flash used to be emitted along +x, 90
     deg off the bore, and tools/view.js has a row that would not survive that regressing. It is part
     of the gun's own vertex set rather than a second draw so the view model stays the 1 pose/frame
     the mesh budget is written against, and because a part that makes its own light is already
     expressible per-vertex (`em`) without needing a second alpha register. */
  function vFlash(b, mz, z) {
    const k = Math.max(0.05, mz || 0);
    b.em = 1;
    b.tube(0, 0, z + 0.004, 0, 0, z + 0.020 + 0.135 * k, 0.016 * k + 0.006, 0.004, VW.hot);
    b.bip(0, 0, z + 0.012 + 0.030 * k, 0.030 * k + 0.008, 0.030 * k + 0.008, 0.046 * k + 0.012, VW.ember);
    b.bip(0, 0, z + 0.014 + 0.026 * k, 0.016 * k + 0.005, 0.016 * k + 0.005, 0.026 * k + 0.008, VW.hot);
    b.em = 0;
    return b;
  }

  const VMGEO = {
    /* M9 SIDEARM. The art drew the slide as an 80x80-unit square with the barrel stub on top of it;
       here the slide is 0.175 m of rectangular tube and the grip rakes back on its own axis. */
    pistol(b, s) {
      const MU = VMUZZLE.pistol;
      /* #780 THE PISTOL'S OWN HOUSINGS ARE ROUND AT THE HIP. The `rounds` row prices how many of a gun's
         own PRISM pixels reach the screen, and the pistol printed 15 px of 10,482 against an 839 px bar -
         not because the hand paints the gun out (deleting every hand prism reads 185 px, so the hand's
         whole ceiling is a quarter of the bar) but because everything the pistol is made of was authored
         with `b.box`, and `setRounds` counts geometry through `Builder.prototype.tube` only. A box part is
         invisible to that row wherever it is placed, and a flat face is also what stops the held object
         reading as a machined one: at the hip the visible pistol was two slabs and a plate.
         So the four housings that own the pistol's hip pixels - slide, frame, magazine base, hammer - are
         authored as prisms INSIDE their own envelopes, the same lever #780 funded and shipped for the
         rifle's handguard. Nothing is added to the silhouette and nothing is moved along the bore: the
         pixels move from box to tube, which is why the hip paint total, both fist seats and the whole ADS
         build hold, and only the `rounds` delta moves. EIGHT sides, as on the rifle: 37 mm of slide across
         the hip's own projection is a facet wide enough at six to read as a flat with an edge on it.
         HIP-ONLY, and the switch is a switch: a shape is not a multiplier, so it cannot ramp to 1.0 at
         `ads = 1` (the note beside the rifle's handguard records this and the product decision that goes
         with it). The parts therefore swap at `ads = 0.5` - mid-lift, with the gun already crossing the
         frame - and at `ads = 1` the builder emits MAIN'S OWN BOXES, so `sight` and every frame hash that
         carries the aimed rig build the recorded bytes by construction. What it costs is printed beside
         the gain: a round section hands back the four corners of the box it replaces, so 239 px of gun
         become air and the fists behind them come back into view (`hands` rises, it does not fall); the
         `grip` row reads the same pixels as 2 pp less hand-on-metal. */
      const hipk = 1 - clamp(s.ads || 0, 0, 1);
      const hipR = hipk > 0.5;                           // exactly main's boxes at ads >= 0.5, so ADS is untouched
      vArm(b, 0.016, -0.026, 0.024, 1.0, false, s);
      vArm(b, -0.026, -0.040, 0.048, 0.96, true, s);
      b.wg = 1;                                        // #587 the metal gets the surface; the sleeve above and the fists below do not
      if (hipR) { b.ns = 8; b.tube(0, 0.007, 0.004, 0, 0.007, 0.172, 0.0185, 0.018, VW.steel); b.ns = 0; }
      else b.box(0, 0.007, 0.088, 0.0185, 0.0135, 0.086, VW.steel);   // the slide
      /* #780 TAKE TWO - the three parts that still PAINT OVER the housings #1000 rounded. The slide, frame,
         magazine base and hammer became prisms and the pistol's `rounds` row came up 15 -> 620 px, still
         199 px short of its 819 px bar: the sections were round but three flat boxes were left laid across
         them, and a box that lies across a round part paints that part out at the hip's own near-top-down
         yaw. The top rib (16 mm of flat black across the slide's top facet), the slide/frame parting line
         (35 mm of flat black across its flank, wider than the slide's own 37 mm section is at that height)
         and the muzzle face (a 25 mm square cap over the round crown) are each re-authored as the round bar
         they are on the real gun - a rib is a round bar, a takedown rail is a round pin, a muzzle crown is
         a ring - INSIDE their own envelopes and hip-only by the same `hipR` switch, so at `ads >= 0.5` the
         builder emits main's boxes and the sight picture is the recorded geometry. The gain is not the three
         prisms' own pixels (about 90 px between them) but the slide facets they stop covering: a round part
         set BEHIND a flat box reaches the screen as soon as the box stops being wider than the part. */
      b.box(0, 0.0235, 0.088, 0.008, 0.0035, 0.070, VW.black);          // the serrated rib on top
      b.tube(0, 0.004, MU - 0.024, 0, 0.004, MU, 0.0115, 0.0105, VW.dark); // the barrel crown
      if (hipR) { b.ns = 8; b.tube(0, 0.004, MU - 0.006, 0, 0.004, MU + 0.004, 0.0125, 0.0115, VW.black); b.ns = 0; }
      else b.box(0, 0.004, MU, 0.0125, 0.0125, 0.004, VW.black);             // the muzzle face
      if (hipR) { b.ns = 8; b.tube(0, -0.0075, 0.008, 0, -0.0075, 0.164, 0.0038, 0.0034, VW.seam); b.ns = 0; }
      else b.box(0, -0.0075, 0.086, 0.0175, 0.0022, 0.082, VW.seam);    // the slide/frame parting line
      if (hipR) { b.ns = 8; b.tube(0, -0.017, 0.002, 0, -0.017, 0.122, 0.0165, 0.016, VW.poly); b.ns = 0; }
      else b.box(0, -0.017, 0.062, 0.0165, 0.0105, 0.060, VW.poly);   // the frame under the slide
      b.tube(0, -0.022, 0.038, 0, -0.118, -0.012, 0.0205, 0.018, VW.poly);  // the grip, raked back
      if (hipR) { b.ns = 8; b.tube(0, -0.132, -0.031, 0, -0.132, 0.001, 0.010, 0.0095, VW.black); b.ns = 0; }
      else b.box(0, -0.132, -0.015, 0.018, 0.006, 0.016, VW.black);   // the magazine base plate
      b.tube(0, -0.030, 0.010, 0, -0.058, -0.014, 0.0055, 0.005, VW.dark);  // trigger guard, front leg
      b.tube(0, -0.058, -0.014, 0, -0.030, -0.028, 0.005, 0.005, VW.dark);  // and its rear leg
      b.box(-0.0135, 0.026, 0.014, 0.0042, 0.0075, 0.0055, VW.black);   // rear sight, left ear
      b.box(0.0135, 0.026, 0.014, 0.0042, 0.0075, 0.0055, VW.black);    // and right ear
      b.box(0, 0.026, 0.178, 0.0035, 0.0085, 0.0045, VW.black);         // the front post
      if (hipR) { b.ns = 8; b.tube(0, -0.006, -0.016, 0, -0.006, 0.008, 0.010, 0.0095, VW.steel); b.ns = 0; }
      else b.box(0, -0.006, -0.004, 0.008, 0.011, 0.010, VW.steel);   // the hammer
      if (s.slideBack) b.box(0, 0.014, 0.088 - s.slideBack * 0.026, 0.019, 0.008, 0.050, VW.dark);
      b.wg = 0;
      vHand(b, 0.016, -0.026, 0.024, 1.0, false, s);
      vHand(b, -0.026, -0.040, 0.048, 0.96, true, s);
      if (s.mz > 0.004) vFlash(b, s.mz, MU);
      return b;
    },
    /* M870 BREACHER. The art's two parallel tubes (bore above, mag tube below) are the silhouette;
       the pump travels on the lower one, which is what `pump` does to the geometry below. */
    shotgun(b, s) {
      const MU = VMUZZLE.shotgun, pu = (s.pump || 0) * 0.034;
      const pk = VMROUND.shotgun * (1 - clamp(s.ads || 0, 0, 1));    // 2 mm rearward at hip, exactly 0 at ADS
      vArm(b, 0.014, -0.034, 0.000, 1.02, false, s);
      vArm(b, -0.010, -0.040, 0.266 + pu - pk, 1.0, true, s);   // the pump hand's arm travels with the pump
      b.wg = 1;                                        // #587 the metal gets the surface; the sleeve above and the fists below do not
      b.box(0, 0.004, 0.086, 0.0215, 0.0185, 0.082, VW.steel);          // the receiver
      b.box(0, 0.0235, 0.086, 0.011, 0.0045, 0.070, VW.black);          // the top rib
      b.box(0, -0.0155, 0.086, 0.0205, 0.0022, 0.078, VW.seam);         // receiver / fore-end parting line
      b.tube(0, 0.004, 0.164, 0, 0.004, MU, 0.0135, 0.012, VW.dark);     // the barrel
      b.tube(0, -0.024, 0.150, 0, -0.024, MU - 0.032, 0.0135, 0.0125, VW.poly); // the magazine tube
      b.box(0, 0.004, MU, 0.0155, 0.0155, 0.005, VW.black);             // the muzzle ring
      b.tube(0, -0.024, 0.238 + pu - pk, 0, -0.024, 0.300 + pu - pk, 0.0225, 0.0215, VW.wood);  // the pump, travels
      b.tube(0, -0.030, -0.004, 0, -0.086, -0.190, 0.0245, 0.0285, VW.wood2); // the stock
      b.box(0, -0.104, -0.186, 0.023, 0.011, 0.014, VW.black);          // the recoil pad
      b.tube(0, -0.020, 0.016, 0, -0.118, -0.026, 0.0205, 0.018, VW.wood2);  // the pistol grip
      b.box(0.0205, 0.008, 0.050, 0.004, 0.010, 0.020, VW.black);       // the ejection port
      if (s.shellIn) {
        b.tube(0.040, -0.092, 0.052, 0.056, -0.084, 0.058, 0.0105, 0.010, VW.shell);
        b.tube(0.056, -0.084, 0.058, 0.062, -0.081, 0.060, 0.0105, 0.010, VW.brass);
      }
      b.wg = 0;
      vHand(b, 0.014, -0.034, 0.000, 1.02, false, s);
      vHand(b, -0.010, -0.040, 0.266 + pu - pk, 1.0, true, s);
      if (s.mz > 0.004) vFlash(b, s.mz, MU);
      return b;
    },
    /* VK-36 AUTOGUN. Longest reach of the three, which is the art's own ranking (muzzle at -436
       design units against the shotgun's -404 and the pistol's -338). */
    rifle(b, s) {
      const MU = VMUZZLE.rifle;
      vArm(b, 0.014, -0.030, 0.012, 1.0, false, s);
      vArm(b, -0.014, -0.038, 0.234, 0.98, true, s);
      b.wg = 1;                                        // #587 the metal gets the surface; the sleeve above and the fists below do not
      b.box(0, 0.005, 0.092, 0.0235, 0.0195, 0.086, VW.steel);          // the upper receiver
      b.box(0, 0.0265, 0.092, 0.0155, 0.0055, 0.078, VW.black);         // the dust cover
      b.box(0, 0.005, 0.150, 0.0225, 0.0022, 0.030, VW.seam);           // the upper / handguard parting line
      /* #780 THE HANDGUARD IS A PRISM, NOT A PLATE, and it is the part the player is holding.
         The support fist sits ON this part at the hip (the #741 seat, `VMGRIP.rifle[1]`), and a 49 x 40 mm
         box puts one flat, broad, air-lit face into the frame with the fingers painted out behind it: the
         `rounds` arm of this probe read 188 px of a rifle's own round parts reaching the screen at hip
         against an 8 % bar of 1167 px, because every part the hand grips was authored with `b.box` and the
         arm counts the rig's PRISMS - a box part is invisible to it wherever it is placed. Re-authoring
         this envelope as a prism is the one lever the product decision on #780 funds: same envelope
         (0.182 -> 0.294 along z, 40 mm tall), round in section, so the mass the fingers wrap has facets
         that catch the light at different angles and the part being held reads as held.
         EIGHT SIDES, not the shipped six: at 40 mm across the gun projects 60-90 px at the rig's own seat,
         and six sides across that is a facet wide enough to read as a flat with an edge on it - the exact
         defect this issue files. Eight keeps the silhouette inside the old box's 40 mm height.
         AT EVERY POSE and with NO hip-only term, by product decision: a shape is not a multiplier, so it
         cannot ramp to 1.0 at `ads = 1`, and the alternative - a `VMROUND.rifle` carry - was measured and
         rejected for spending 0.2 of a point of #741's fist contact to buy 16 px. The sight picture is
         unchanged because the prism sits inside the box's envelope: `sight` is ok and the ADS gun-only
         paint count is main's to the pixel on this arm. */
      b.ns = 8;
      b.tube(0, -0.004, 0.182, 0, -0.004, 0.294, 0.020, 0.0185, VW.poly);  // the handguard, round
      b.ns = 0;
      /* The two flats the old box's sides carried are the width the round section hands back, and a
         handguard narrower than the receiver under it reads as a toy. Two 11 mm rails along the flanks put
         that width back as MORE round parts - both inside the old 49 mm envelope, both prisms the `rounds`
         arm counts, both far enough outboard that the support fist's knuckles (which reach x = -0.030 at
         the hip seat) never cover them. */
      b.tube(-0.019, -0.004, 0.186, -0.019, -0.004, 0.290, 0.0055, 0.005, VW.polyD);
      b.tube(0.019, -0.004, 0.186, 0.019, -0.004, 0.290, 0.0055, 0.005, VW.polyD);
      b.tube(0, 0.004, 0.292, 0, 0.004, MU - 0.034, 0.0125, 0.0115, VW.dark); // the barrel
      b.tube(0, 0.004, MU - 0.034, 0, 0.004, MU, 0.016, 0.0145, VW.black);    // the flash hider
      b.box(0, 0.0215, MU - 0.054, 0.0075, 0.0125, 0.0085, VW.dark);    // the gas block
      b.box(0, 0.0365, MU - 0.054, 0.004, 0.0085, 0.005, VW.black);     // the front post
      b.box(-0.014, 0.0335, 0.030, 0.0045, 0.0085, 0.006, VW.black);    // rear sight, left ear
      b.box(0.014, 0.0335, 0.030, 0.0045, 0.0085, 0.006, VW.black);     // rear sight, right ear
      b.box(0, -0.006, 0.116, 0.0175, 0.0125, 0.031, VW.dark);          // the magwell
      /* #780 THE MAGAZINE TOO, and it is the second half of the same measurement. The handguard prism took
         the rifle's `rounds` row from 188 to 448 px and the bar is 1148, so the part the issue names third
         - "the pump handle, the magazine, the cylinder" - is what the rest of the debt sits behind. The box
         below paints ~366 px of hip frame and is INVISIBLE to that row wherever it is placed, because
         `setRounds` deletes geometry through `Builder.prototype.tube` only.
         Its envelope is 33 mm wide x 56 mm deep x 104 mm tall, so a prism of radius 16.5 mm along the tall
         axis is inside it on all three: seen down the bore - which is the ADS sight picture, and the number
         that row prints - the stick still projects its own 33 mm of width and 104 mm of drop, so the ADS
         gun-only paint count is main's. The rounded corners are what the hip sees, and what makes the part
         the off hand's arm crosses read as a held magazine rather than a dark slab. */
      b.ns = 8;
      if (s.magOut > 0.02) {
        b.tube(0, -0.036 + s.magOut * 0.10, 0.118 + s.magOut * 0.02,
               0, -0.140 + s.magOut * 0.10, 0.118 + s.magOut * 0.02, 0.0165, 0.016, VW.blue);
      } else {
        b.tube(0, -0.034, 0.118, 0, -0.138, 0.118, 0.0165, 0.016, VW.blue);   // the magazine, round
        b.box(0, -0.142, 0.118, 0.0175, 0.006, 0.029, VW.black);        // its floorplate
      }
      b.ns = 0;
      b.box(0, 0.020, -0.004 - (s.slideBack || 0) * 0.022, 0.0125, 0.0075, 0.017, VW.dark); // charging handle
      b.tube(0, -0.028, -0.006, 0, -0.112, 0.014, 0.021, 0.0185, VW.poly);    // the grip
      b.tube(0, -0.030, -0.014, 0, -0.062, -0.190, 0.0225, 0.0265, VW.poly);  // the stock
      b.box(0, -0.076, -0.196, 0.021, 0.016, 0.010, VW.black);          // the butt pad
      b.wg = 0;
      vHand(b, 0.014, -0.030, 0.012, 1.0, false, s);
      vHand(b, -0.014, -0.038, 0.234, 0.98, true, s);
      if (s.slideBack) b.box(-0.030 - s.slideBack * 0.020, 0.012, 0.020, 0.005, 0.006, 0.010, VW.brass);
      if (s.mz > 0.004) vFlash(b, s.mz, MU);
      return b;
    },
  };

  /* Build one weapon's vertex set. No MODELS entry and no pose table on purpose: the parts above
     move continuously (ejector travel, pump travel, a shell sliding in), the view model is one mesh
     per frame, and the rebuild is ~0.05 ms of arithmetic against a rasterizer that costs more than
     that for a body at 3 m. The flash is emitted into the SAME builder with `b.em = 1` rather than
     into a second one, so the view model is one draw and its emissive parts carry the light exemption
     per vertex (EM) instead of needing a second set of shading registers. */
  /* ---- #186: the weapon's geometry, cached on QUANTIZED travel -------------------------------
     The issue's own reason for skipping a cache is correct as stated: ejector, pump and magazine travel
     continuously (`mz, magOut, slideBack, pump, shellIn` are 0..1 envelopes - js/40_render.js:1824-1836), so
     a key over the travel itself misses every frame and a miss costs the build it was meant to skip. That is
     the documented cliff - cull before the fetch, and cost the work the cache avoids - and the way off it is
     the one the body poses already use (PB buckets, js/13_mesh.js:749): key on the travel QUANTIZED, and make
     the quantum small enough that the part cannot be seen to jump.
     WQK sizes each term by itself: the row measured 4.17 mm at 1/16 for magOut (0.10 m of travel, the largest
     in the rig, magOut at :559) against a 4 mm floor while every other part sat under it, so the magazine
     alone went to 1/32 and the rest stayed at 1/16 - the bound sets the quantum, and the row measures it rather
     than arithmetic, because these terms move a box's DIMENSIONS
     exact and quantized geometry across each envelope and reports the largest vertex displacement it finds.
     `wq(0) === 0` exactly, so an at-rest rig - every hashed frame this repo owns - builds the same numbers it
     did before this cache existed, and parity is a fact of the key rather than a hope. */
  /* `ads` is a term of the pose the geometry reads (#499: it sets the hands' size), so it is in the key
     with the rest. Its quantum is the hand's own: at 1/8 of the ADS ramp the hand moves by half a quantum
     of a size term, under a millimetre of a 0.06 m hand, and the `quantum price` row measures it rather
     than taking that on faith. */
  const WQK = { mz: 16, magOut: 32, slideBack: 16, pump: 16, shellIn: 16, ads: 8 };   // steps in each term's own travel
  const WPCAP = 64;                                   // entries; eviction is the rig cache's, evict before build
  const WEPO = new Map(); let wBytes = 0; const wStat = [0, 0];   // [misses, hits]
  /* Probe-only teeth arm (#186): when set, every fetch builds and counts a MISS, which is what a key over the
     raw travel does. view.js's viewmodel block arms it for one row so the failure the issue named - "the key
     would be wrong" - is driven through the SHIPPED reload timeline instead of being simulated beside it. The
     shape is the COV/GLOWREC one: inert in play, armed by the probe that needs it. */
  let WRAW = false;
  let VHANDS = true;                                // probe-only (#499): false emits the gun without its hands
  let WROUND = true;                                // probe-only (#587): false emits the gun with no round parts
  const wq = (n, x) => x > 0 ? Math.round(x * n) / n : 0;   // 0 stays exactly 0, not 1/WQK
  /* The state a key's geometry is BUILT at, so one key maps to exactly one geometry. Building from the
     frame that happened to land in the bucket first makes presence a matter of luck: parts are authored as
     `if (s.slideBack)` / `if (s.shellIn)` / `if (s.mz > 0.004)`, so a frame in the last breath of a reload
     (slideBack still > 0, still under half a quantum) would build the REST key with a brass casing in it,
     and every frame at rest after it would be served that casing. The quantum is already what decides the
     key, so it decides the geometry too - which is also what makes the quantum-price row a statement about
     the shipped path rather than about scheduling. `wq(0) === 0`, so an at-rest build is unchanged. */
  function wState(s) {
    s = s || {};
    return { mz: wq(WQK.mz, s.mz || 0), magOut: wq(WQK.magOut, s.magOut || 0), slideBack: wq(WQK.slideBack, s.slideBack || 0),
      pump: wq(WQK.pump, s.pump || 0), shellIn: wq(WQK.shellIn, s.shellIn || 0), ads: wq(WQK.ads, s.ads || 0) };
  }
  function wKey(k, s) {
    return k + '|' + wq(WQK.mz, s.mz) + '|' + wq(WQK.magOut, s.magOut) + '|' + wq(WQK.slideBack, s.slideBack) +
      '|' + wq(WQK.pump, s.pump) + '|' + wq(WQK.shellIn, s.shellIn) + '|' + wq(WQK.ads, s.ads || 0);
  }
  /* #632: ONE builder factory for the view models. vHand/vArm read the hand seat off the builder they
     were handed, so EVERY route into VMGEO has to stamp `kind` on it - draw path, probe hook, boot drift
     check - or the same weapon would build different geometry depending on who asked. vGripOff throws on
     an unstamped builder rather than falling back; this is the single place that satisfies it. */
  function wBuilder(kind) {
    if (!VMGEO[kind]) throw new Error('MESH: no view model authored for weapon "' + kind + '"');
    const b = new Builder(); b.kind = kind;
    return b;
  }
  function wBuild(kind, st) {
    const b = VMGEO[kind](wBuilder(kind), st || {});   // the builder, never off a module global (#186's rule)
    const p = new Float32Array(b.p), v = new Float32Array(b.p.length / 2);
    for (let i = 0; i < b.p.length / 6; i++) { v[i * 3] = b.p[i * 6]; v[i * 3 + 1] = b.p[i * 6 + 1]; v[i * 3 + 2] = b.p[i * 6 + 2]; }
    /* #587: the coord array goes in beside `em` with the SAME shape the bodies and props already hand
       `tri`. A plain JS array here would give the site `ST[i0]` a third map (null, Float32Array, Array)
       where it currently handles two, and this geometry is rebuilt on every reload miss.
       #562 took that array onto the rig for the HANDS, which is what made `ST = m.st || null` non-null for
       every rig (it was null before, so the hands were flat-shaded by construction rather than by choice),
       and it is why `geo.st` is a per-vertex Float32Array exactly like `model()`'s (js/13_mesh.js mdl.st).
         A rig now carries TWO structure laws in one geometry - the gun's metal under WS_* (#587) and the
       fists under VS_* (#562) - so it also carries which one each vertex was authored under: `vHand` notes
       the vertex span of every hand region in `b.hs` (the same span in which it sets the region register
       `rg`) and it becomes one byte per vertex HERE rather than in the builder, so a body or a prop builds
       exactly what it built before. `tri` never reads it; the draw site does, once per triangle, to choose
       which class's constants that triangle's law uses - see the note at VS_CYC. Both arrays are counted in
       byteLength because the rig cache's eviction is byteLength-sized. */
    const hd = b.hs.length ? new Uint8Array(b.p.length / 6) : null;
    if (hd) for (let i = 0; i < b.hs.length; i += 2) hd.fill(1, b.hs[i], b.hs[i + 1]);
    const geo = { kind, p, v, t: new Uint16Array(b.t), em: Uint8Array.from(b.e), st: Float32Array.from(b.s), hd, nV: b.p.length / 6, tris: b.t.length / 3 };
    geo.byteLength = p.byteLength + v.byteLength + geo.t.byteLength + geo.em.byteLength + geo.st.byteLength + (hd ? hd.byteLength : 0);
    return geo;
  }
  function weaponGeo(kind, st) {
    if (!VMGEO[kind]) throw new Error('MESH: no view model authored for weapon "' + kind + '"');
    if (WRAW) { wStat[0]++; return wBuild(kind, st); }        // probe arm: never serves, never stores
    const qk = wKey(kind, st || {});
    const hit = WEPO.get(qk);
    if (hit !== undefined) { WEPO.delete(qk); WEPO.set(qk, hit); wStat[1]++; return hit; }
    if (WEPO.size >= WPCAP) { const k0 = WEPO.keys().next().value; const g0 = WEPO.get(k0); WEPO.delete(k0); wBytes -= g0.byteLength; }
    wStat[0]++;
    const geo = wBuild(kind, wState(st));
    WEPO.set(qk, geo); wBytes += geo.byteLength;
    return geo;
  }

  /* boot-time drift detector for the view models, same shape as SPEC/SRC higher up: VMUZZLE is the
     number js/40_render.js puts the muzzle on the firing ray with, so a barrel built to a different
     length would move the DRAWN muzzle off the ray while every hitscan number stayed right. */
  for (const k in VMUZZLE) {
    let mx = -1e9;
    const bb = VMGEO[k](wBuilder(k), { mz: 0 });
    for (let i = 0; i < bb.p.length; i += 6) if (bb.p[i + 2] > mx) mx = bb.p[i + 2];
    if (Math.abs(mx - VMUZZLE[k]) > 0.008)      // 0.008 = the thickness of a muzzle plate
      console.warn('MESH view model ' + k + ' geometry ends at z ' + mx.toFixed(3) + ' but VMUZZLE says ' + VMUZZLE[k]);
  }

  /* ---- one body from one pose -------------------------------------------------
     One skeleton for every kind - hound and brute have always been proportional variations of the
     grunt here, so a single gait function drives all three and SPEC supplies the lengths. The
     VERTEX ORDER this function produces is what lets a cached pose share the rest model's colour
     and index arrays: every call runs the same emits in the same order, only the numbers differ. */
  function emit(kind, q) {
    const s = SPEC[kind], sk = SKIN[kind], dk = DARK[kind], cl = CLOTH[kind];
    const b = new Builder(), hipY = s.hip + q.bob, shY = s.sh + q.bob;
    const seg = segLimbs();                            // #78: limb sides at the tier the page is on
    const shTop = shY + s.headR * SHOULDER_LIFT;      // the torso box's top face, #80 - see above
    b.tip(q.topple, 0.02, 0);                        // a corpse turns about its CONTACT LINE, at the feet
    for (let i = 0; i < 2; i++) {
      const L = q.leg[i], hx = (i ? 1 : -1) * s.hipLat;
      b.ns = seg;                                      // #78: thighs and shins are the widest tubes on the body
      // leg: hip -> knee -> foot, swung by the gait (these were straight: "animation plugs in here")
      b.tube(hx, hipY, 0, L.kx, L.ky, L.kz, s.limb, s.limb * 0.86, cl);
      b.tube(L.kx, L.ky, L.kz, L.fx, L.fy, L.fz, s.limb * 0.86, s.limb * 0.7, cl);
      b.ns = 0;
      b.box(L.fx, Math.max(0.03, L.fy + 0.01), L.fz + 0.04, s.limb * 1.1, 0.03, s.limb * 1.8, dk);
    }
    b.tip(q.pitch, hipY, 0);                         // the wind-up tips everything above the hip
    b.rg = 1;                                        // #232: the torso is the region that gets structure
    /* #655: the torso's seam period comes off the torso box, not off a twelfth of the body. The box's
       coord is `x + z` (rgY is 0 for a body), so across its own authored half-extents the coord spans
       `2*(shLat*1.05 + torso*0.42)`, and setting the count to the reciprocal of that span makes the
       torso carry exactly ONE period: one ramp, so one flank faces the key and one does not. It is
       whole, which is what keeps the wave's mean at zero over the body the way #533 requires of a crate.
         #922 TWO PERIODS, AND WHY THE COUNT IS THE RIGHT LEVER. Read at the range a fight happens at -
       4 to 8 m - one ramp spread over a chest that projects 80 to 150 px wide delivers `4*TAMP*band/TPR`
       of 0.65 to 1.0 luma per screen px, against the 1.6 to 1.8 the room behind him carries: he arrived
       as sheets of flat colour. Amplitude cannot buy that back without going rectified against the
       #533 byte clip (measured on this issue: raising the face-on level to where the walk goes flat
       costs DC 1.35-1.91 against the zero-mean row's 1.20 floor), and DC is the wrong place to pay.
       The COUNT is a frequency, not a level: doubling it puts twice as many edges through the SAME
       excursion, so `tri` is asked to paint no bigger a swing and the wave still cancels - the brake on
       this term is not DC but the fan row #655 exists for (`torso reads as one solid, not a fan of
       slabs`), which is where a body being carved into slabs actually gets caught. Measured at ABATOIR
       CORE's three seats, this byte the only one moved (torso gradient / torso:room / DC vs 1.20 /
       wobble vs 0.085):
         1 period  1.15 / 1.48 / 0.96 dL-px   0.91 / 1.03 / 0.22   0.69 / 1.06 / 0.86   0.080 / 0.056 / 0.031
         2 periods 1.47 / 2.09 / 1.65         1.17 / 1.45 / 0.38   0.01 / 1.05 / 0.11   0.085 / 0.078 / 0.047
       The room's own slope is identical in both arms (1.26 / 1.44 / 4.31), so nothing outside his
       silhouette moved, and `CONTRAST 0 FAILURE(S) of 127 rows` at the arm. TWO IS THE TOP OF THIS
       TERM, not a dose to tune upward: cam 0's fan row lands ON its 0.085 ceiling here, and a third
       period is the slab fan #655 was filed to kill. It stays whole (an integer count), so the far
       coarsening is still unreachable - with the count doubled a body would have to project under
       TS_MINP px at ~100 m to reach it, where no pixel of it is torso. */
    b.tcy = 2 / (2 * (s.shLat * 1.05 + s.torso * 0.42));
    /* #922 THE TORSO'S SEAM RAN IN ONE DIRECTION ONLY, and one direction is a corrugation, not armour.
       The coord was `x + z` with the height weight at 0 (`rgY`, declared beside `rg`), and local `y` IS
       world height (`VZ = o.z + by*sc`), so across his chest the wave never travelled: a front face is a
       set of vertical ridges, which is the shape the report described - "sheets of flat colour, one hard
       vertical edge". `surface` already refuses this shape on a crate and names the term that fixes it
       (#533's PS_HCYC); bodies were exempt only because "every body pixel in the gate is recorded" against
       that coord, and since #655 the torso read is geometry-normalised and #945 added a range-independent
       walk, so the exemption's reason is spent.
         It is NOT PS_HCYC. That 0.9 was chosen because at 1.0 a crate's y span is 6.667 periods - a third
       left unpaired, so the face gains light (#371, #533 take two). The rule is WHOLE periods per span at
       BOTH levels of the coarsening, so the weight is derived from this torso box's own spans exactly the
       way `tcy` above is: the y span is `shTop - hipY`, and two whole periods across it is
       `rgY = 2 / ((shTop - hipY) * tcy)`. That puts 2.000 periods on the height axis against the 2.000 the
       x+z span already carries, and 1.000 on both at TCYC/2 - the axes are paired by construction rather
       than by a tuned constant, so the wave stays zero-mean rather than merely measuring so:
         grunt  tcy 4.9603  y span 0.3320  rgY 1.2145     brute  tcy 2.9577  y span 0.2438  rgY 2.7742
         hound  tcy 3.2616  y span 0.3550  rgY 1.7273
       Whole on every kind at both levels, so no kind is refused. Prop and view-model emits set the
       register explicitly and are byte-identical; this one line and `b.rg = 0` below are the only body
       writes, and the hip box under rg=0 still carries no coord. */
    b.rgY = 2 / ((shTop - hipY) * b.tcy);
    b.box(0, (hipY + shTop) * 0.5, 0, s.shLat * 1.05, (shTop - hipY) * 0.5, s.torso * 0.42, sk);
    b.rg = 0; b.rgY = 0;                             // the coord register stays: only torso vertices carry one
    b.box(0, hipY + 0.02, 0, s.hipLat * 1.3, 0.045, s.torso * 0.34, dk);
    /* The neck. The torso box's top face now sits SHOULDER_LIFT*headR above the shoulder line and the
       head box starts above it, so the band this tube has to fill is shorter than the gap between the
       two authored heights. It still spans that band plus JOIN into each end, so the junction is solid
       at any yaw - a prism silhouette is convex and the body axis is inside the prism, so that column
       is covered by construction (#74 - 9 rows of daylight on a grunt at 2.4 m before that was true).
       The radius is wider than the one that shipped (0.62/0.54 headR against 0.52/0.46) for the same
       reason: a column 22% of the torso's width reads as a gap between two parts, and one 36-41% of it
       reads as the part's own base. Emitted between the two boxes it stitches, and the emit ORDER is
       the pose table's vertex order, so it stays here rather than moving with the head. */
    const nkY = neckTop(s) + q.bob;                    // the skull's underside, capped - see NECK_MAX
    const hdY = nkY + s.headR * HEAD_HH;               // skull centre
    b.tube(0, shTop - JOIN, 0, 0, nkY + JOIN, 0, neckR(s), neckR(s) * (NECK_R1 / NECK_R0), dk);
    b.box(0, hdY, 0, s.headR * HEAD_HW, s.headR * HEAD_HH, s.headR * 0.80, dk);
    b.box(0, hdY + s.headR * VISOR_DY, s.headR * 0.72, s.headR * 0.62, s.headR * 0.30, s.headR * 0.22, [255, 208, 138]);
    /* #847 THE ARM WAS THE TORSO'S OWN COLOUR, AND AT 2 m IT STOPPED BEING AN ARM. Both arm tubes were
       authored in `sk`, the same albedo as the torso box they hang beside, so the only thing telling an
       arm from a chest was the per-face light ramp on a 4-6 cm tube - at 2 m that is a few pixels of
       shading between two identical values, and the frame delivered one mass. The forearm now wears the
       suit (`cl`, the value the legs already wear) and the arm ENDS in a fist, so each arm has a value of
       its own and an end the eye can find. The fist is `dk`: a hand is a hard knuckle mass, not another
       sleeve, and this is the part the held weapon sits IN (see the gun block). */
    for (let i = 0; i < 2; i++) {
      const A = q.arm[i], ax = (i ? 1 : -1) * s.shLat;
      b.ns = seg;                                      // #78: the limbs are where 6 sides show
      b.tube(ax, shY, 0, A.ex, A.ey, A.ez, s.arm, s.arm * 0.86, sk);
      b.tube(A.ex, A.ey, A.ez, A.hx, A.hy, A.hz, s.arm * 0.86, s.arm * 0.7, cl);
      b.ns = 0;
      b.box(A.hx, A.hy - s.arm * 0.30, A.hz + s.arm * 0.45,
        s.arm * 1.20, s.arm * 0.95, s.arm * 1.30, dk);  // the fist, hung off the wrist the tube ends at
    }
    /* #78: a held object. An enemy that goes through the whole attack bucket with nothing in its hands
       reads as a mannequin, and the wind-up had no object to move. The weapon is placed AT the right
       hand and laid FORWARD, so it inherits the gait, the wind-up, the topple and the death pose from
       `joints()` for free - the hand is where the animation puts it, and a gun that ignored those
       numbers would float beside the body instead of being aimed by it. Its muzzle pitch comes from the
       arm's own ELEVATION (hand above elbow ⇒ muzzle up), not from the forearm direction, which at rest
       points at the floor: the ready slope is -0.10 (about 6° down) and it swings with the arm. Four
       parts on 4-sided tubes: a gun is a slab, not a limb, and extra sides would be spent on the wrong
       silhouette. The hound authors no `gun` row and must come out carrying nothing - that absence is
       the control the rig row reads. */
    if (s.gun) {
      const A = q.arm[0], gl = s.gun.len, cal = s.gun.cal;
      /* PORT ARMS, not aim-down-sight. The first cut laid the barrel along the body's +z, and the
         composited frame at cam0 showed why that is wrong: the enemy was facing the camera, the rifle
         pointed at it, and a 1.6 cm calibre projected to a two-pixel dot - a body that carries something
         which cannot be seen carries nothing. A held object has to have screen-space extent at EVERY yaw,
         so the weapon is canted across the body: 0.78 across, 0.55 forward, lightly down. Held in the
         right hand at x = -shLat*1.1, that reaches past the far edge of the torso (grunt 0.26 of reach
         against 0.10 half-width) so the silhouette gains an edge on BOTH sides, in plan view as well as
         in profile. The arm's elevation still rides on it, but as a small term: the hand is where the
         animation puts it, and the muzzle pitch must not swallow the cant. */
      /* #847 THE CANT WAS THE PLANK. `0.78 across, 0.55 forward, level` is, projected head-on, a BAR: the
         screen-space length is `1.3 * gl * gx/|g|` - 0.41 of a body height for a brute, against a chest
         0.32 wide - and with gy near zero every pixel of it sits on ONE screen row. That is the whole
         defect: a horizontal band wider than the torso, in the darkest value on the body, at the height
         where both arms also are. A held object needs screen-space extent at every yaw (that is why the
         cant exists), but it does not need to be LEVEL, and extent along a DIAGONAL reads as an object
         instead of scenery. The cant is therefore turned over: 0.52 across, 0.74 forward, and a 20 deg
         downward lay, so the same length lands as a ~30 deg diagonal from the right shoulder line down to
         the left hip and no longer stands out past the silhouette on both sides. The arm's elevation term
         is kept (it is what makes the muzzle swing with the wind-up) and re-based on the new lay. */
      const el = Math.max(-1, Math.min(1, (A.hy - A.ey) / s.fore));
      let gy = -0.30 + 0.26 * (el + 1), gx = 0.52, gz = 0.74;
      /* A corpse must not be able to hold its own top edge up. `anim`'s topple rows found this at once:
         silhouette top moved 8 px of a 272 px body where main moves it 88..91, and the row wants 15% of
         the body's rise - so the corpse stopped reading as collapsed even though 89% of its pixels moved.
         The cause is that a held rigid object EXTENDS the silhouette envelope, and a death row that
         raises the shoulder (`aa 1.15` in variant 1) puts the hand high. Two things to get right here,
         both learned by getting them wrong: body space is **y-UP** (the prop barrels step 0 -> 0.5 in the
         second coordinate; SPEC hip 0.50 < sh 0.815), so "down the body" is -y, and a version of this
         that used +y stood the rifle on end at that raised hand and pinned the top exactly as badly as
         the port cant did. And the guard reads `q.dying`, NOT `q.topple`: a variant can die by yaw and
         sink with `tp = 0`, and a guard on the topple angle silently skips exactly those rows.
         Laid down the body it still hangs from the hand and turns with `tip(topple)`, but no longer
         reaches above the envelope the body draws by itself. */
      if (q.dying) { gx = 0; gy = -1; gz = 0.15; }
      const gL = Math.hypot(gx, gy, gz) || 1e-6; gx /= gL; gy /= gL; gz /= gL;
      const hx = A.hx, hy = A.hy, hz = A.hz;
      b.ns = 4;
      /* #847 THE PARTS WERE AUTHORED AS ONE VALUE. The stock and the magazine carry `dk`, and the brute's
         DARK is [36,26,44] against a GUNM of [30,34,42] - nine luma apart, and the same hue family - so
         three of the four parts shared a value and the fourth was two steps lighter. Four parts painted
         one number is one quad, which is exactly what the issue describes. The metal is now ordered by
         what each part IS: the thick receiver is the LIGHTER gunmetal (a machined block catches light),
         the thin barrel is the DARK one (a shadowed bore), the stock and magazine stay the body's dark so
         the wood-and-polymer end reads against the metal. No new value is introduced and no part gets
         brighter than armour: this re-orders the two that already exist. */
      b.tube(hx - gx * gl * 0.30, hy - gy * gl * 0.30, hz - gz * gl * 0.30, hx, hy, hz, cal * 1.15, cal * 0.95, dk);
      b.tube(hx, hy, hz, hx + gx * gl * 0.62, hy + gy * gl * 0.62, hz + gz * gl * 0.62, cal, cal * 0.92, GUNM2);
      b.tube(hx + gx * gl * 0.62, hy + gy * gl * 0.62, hz + gz * gl * 0.62,
        hx + gx * gl, hy + gy * gl, hz + gz * gl, cal * 0.60, cal * 0.48, GUNM);   // barrel: the longest edge
      b.box(hx + gx * gl * 0.30, hy + gy * gl * 0.30 - s.gun.mag * 0.55, hz + gz * gl * 0.30,
        cal * 0.8, s.gun.mag * 0.5, cal * 0.8, dk);    // magazine, hung under the receiver
      b.ns = 0;
    }
    return b;
  }

  /* ---- the gait itself ------------------------------------------------------
     Magnitudes are the billboard's (rigBiped in js/11_rig.js), so a body reads like the sprite it
     replaced. Two things are deliberate:
     - at mv = atk = die = 0 the chains collapse onto the straight stance #72 shipped, so the idle
       picture - and every contrast number measured against it - is unchanged;
     - `lean` is NOT an input. The rig passed it to the raster but left it out of its own cache key
       (js/11_rig.js:213), so a cached pose answered with whichever lean it happened to be authored
       with. The mesh authors pitch from atk and die instead, where the bucket means what it says. */
  function joints(kind, p, mv, atk, die, dv) {
    const s = SPEC[kind], dying = die > 0.01, dr = dying ? dieRow(kind, dv) : null;
    const q = { bob: 0, pitch: 0, topple: 0, dying: 0, leg: [], arm: [] };
    q.bob = dying ? -die * dr.sk : -mv * 0.016 * Math.abs(Math.sin(p * TAU));
    q.pitch = dying ? 0 : atk * 0.20;
    q.topple = dying ? die * dr.tp : 0;               // the rig's die pitch, now about the ground line
    q.dying = dying ? 1 : 0;                          // a part that must lie down with the body reads THIS, not `topple`
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, a2 = p * TAU + (i ? Math.PI : 0);
      const sw = dying ? dr.sw[i] : Math.sin(a2) * (0.06 + 0.30 * mv);
      const lift = dying ? 0 : 0.05 * mv * Math.max(0, Math.sin(a2 + 0.6));
      const bend = dying ? dr.bd[i] : 0.02 + 0.6 * mv * Math.max(0, Math.sin(a2 + 1.05));
      const kx = side * s.hipLat * 0.8, ky = s.hip + q.bob - s.thigh * Math.cos(sw) + lift;
      const kz = s.thigh * Math.sin(sw) + 0.01, sa2 = sw - bend;
      q.leg.push({ kx, ky, kz, fx: kx, fy: ky - s.shin * Math.cos(sa2), fz: kz + s.shin * Math.sin(sa2) });
      const aa = dying ? dr.aa[i] : Math.sin(a2 + Math.PI) * (0.05 + 0.26 * mv) + atk * 1.15;
      const ax = side * s.shLat, ay = s.sh + q.bob;
      const ey = ay - s.upper * Math.cos(aa), ez = s.upper * Math.sin(aa) + 0.02;
      const sa3 = aa + (dying ? dr.sa[i] : 0.24 - 0.18 * atk);
      q.arm.push({ ex: ax * 1.05, ey, ez, hx: ax * 1.1, hy: ey - s.fore * Math.cos(sa3), hz: ez + s.fore * Math.sin(sa3) });
    }
    return q;
  }

  /* ---- per-kind rest model: topology, colours and the vertex count everything else keys on ---- */
  const MODELS = {};
  /* a prop's static geometry, or a body from its pose. The pose is computed ONLY for a body: joints()
     reads SPEC, and SPEC has no prop rows - a prop never has a phase bucket to begin with. */
  /* the variant's row, or the shipped pose. A prop has no SPEC row at all and never topples, so
     for it the default is not a fallback but the answer: no angle, no fall direction. */
  function dieRow(kind, dv) {
    const t = SPEC[kind] && SPEC[kind].die;
    return t ? t[((dv | 0) % DIEV + DIEV) % DIEV] : SPEC.grunt.die[0];
  }

  function geoFor(kind, p, mv, atk, die, dv) {
    if (!PROPGEO[kind]) return emit(kind, joints(kind, p, mv, atk, die, dv));
    const b = PROPGEO[kind](new Builder());
    /* propTex puts every prop sprite through Surf.lift(1.35, 6) - "sprites are albedo: they get lit
       again in the scene" (js/05_paint.js:220) - so the numbers in PROPGEO are not yet the albedo the
       billboard handed the raster. Applying the same transform is what makes a mesh prop the same COLOUR
       as the sheet it replaced: without it a crate's brightest pixels measured 62 against the sprite's
       101 at the same camera. Bodies never went through a lift, so they are untouched. */
    /* #371: the prop VALUE band, and the second half of what the prop paint owes. PROPGEO's numbers were
       the last paint in the game sitting outside the albedo band #438 gave the seventeen wall, floor and
       ceiling tiles (the `alb` knob, js/10_assets.js:46): a crate measured about +27 luma over its own
       deck away from the arrival cameras, which is the "bright card in a dim room" tell this issue opened
       with, and it was authored, not lit - the prop is louder than the room because its albedo is.
       One scalar, one shape, same exemptions as the tiles: it multiplies the PAINTED albedo and nothing
       else. Not the 1.35 lift above (that is the billboard's re-light, and it is what makes a mesh prop
       the same colour as the sheet it replaced), not a light value, and not an emissive part - a vertex
       flagged `em` is a LIGHT SOURCE (the lamp's aperture, read by the `props` LAMPCORE census), and the
       guard below is PER VERTEX for exactly that reason. Pickups are out too - they are readability, not
       set dressing, and no row here charges them for being loud.
       #371's ruling on the LAMP, which is what this table now says: a lamp's bulb may outshine the room;
       its painted post, foot and shade may not. The earlier reading of that ruling kept the whole lamp out
       of PROPBAND, which conflated the aperture with the metal - and it is the metal that was being
       charged: at ABATOIR's 2,2 seat the fixture's own prop mean measured 134 luma against a deck of 98
       (+36.2) on albedo authored at 44-62, six of the eight props over the +25 bar across the four sectors
       were lamps 2-12 m out, and two A/B renders say the number is neither the bulb nor the additive glow:
       painting the aperture the shade's grey moves the charged figure not at all, and returning from
       `drawLightGlow` moves it not at all. So the lamp joins the band and its `em` vertices do not: the
       aperture keeps the bytes the LAMPCORE census reads, and the fixture reads as dark metal standing in
       the light it casts instead of the brightest solid in its part of the frame.
       #371's SECOND ruling on the lamp, which is why the table is no longer one scalar: banding the
       fixture at the crate's 0.88 took six of the eight props over the bar across the four sectors out
       and left one lamp standing in its own pool - ARCHIVE SUBLEVEL 11.5,22.5, read 7.07 m out of seat
       4,21, at +26.5 against the deck inside its own footprint (prop 89 / deck 62). Measured at that
       seat before the change: post median 83.3, the lit top edge of its base plate 128.2, the deck at
       its own foot 54-58. The fixture is metal IN a light pool, so the band that makes a crate right in
       the middle of a room leaves it over the bar by itself; the value it needs is its own, and it is
       0.80 - the one-literal A/B at that seat puts the post at 76.8 and the plate's top edge at 117.2,
       keeps the aperture's bytes identical (the guard below is unchanged, and it is what makes that
       structural rather than a claim), and takes ARCHIVE from 2 props over to 1. The order it leaves is
       post < plate < aperture (77 < 117 < 172), so a lamp still reads as a lamp and not as a dark stick.
       Crate and barrel stay at PROP_ALB: this is not a cheaper lamp paint, it is the one prop kind whose
       own pool is the brightest floor in its room. */
    /* #695 gives the crate its OWN rank. PROP_ALB was one scalar for both box props, and the two are not
       the same kind of object to look at: a barrel is a thing you shoot and is painted to be found (the
       hazard band it wears is loud by ruling, see HAZARD_QUIET in js/10_assets.js), while a crate is cover
       that buys nothing - and it was the brightest large region at THE STACK's arrival seat, over the body
       standing nine metres behind it. This is the SAME rank rule as that one, applied to the prop table:
       the crate drops below the deck-and-wall band so a body is the first thing the eye lands on, the
       barrel keeps #371's value untouched, and the lamp keeps its own for the reasons above. Nothing in the
       figure-ground step moves: this takes a prop DOWN, and `contrast`'s body-separation rows are the check
       that no body paid for it. */
    /* #862: the pickup rows. The shells were authored as BILLBOARD paint and then handed the same 1.35
       lift, so every one of them arrived at the raster clipped: `228 * 1.35 + 6 = 313 -> 255`, a white
       square whose face cannot answer a lamp because the channel is already pinned (#371 found exactly
       this on the crate and folded the product; the pickups were never ranked, only clipped). The rank
       below is the one that takes the LOUDEST shell - health's near-white [228,234,242] - back off the
       clip, and it is the number the table holds for all four kinds because the four shells were authored
       at the same intent ("a tin you can find across a room") and only the health case was measured.
       It is the CRATE's row: the rank is an albedo MULTIPLIER, not a brightness, so sharing it does not
       make a kit read as a crate - in one harness frame at the same 2.9 m seat the near-white shell lands at
       own mean 61.8 against the crate's own 16.9 and the barrel's 19.4, i.e. the kit is still the brightest
       prop in the room, about at the brightness of the deck band it stands on (63.3, measured on the
       deployed arrival frame) instead of 129.4 clipped. MEASURED, not derived: an earlier value of 0.62 on
       this branch came out of the clip arithmetic and its comment claimed a value "above" 0.78 while
       holding one BELOW it - a lower multiplier is darker - and it put the lit kit at own mean 48.3, a dim
       rather than a relight (#862's "not a dim and flatten"). A rank sweep in this harness is
       0.62 -> 48.3, 0.76 -> 60.1, 0.78 -> 61.8 own mean lit, and the clip ceiling on the loudest shell is
       249 / (228 * 1.35) = 0.809, so 0.78 is the crate's own row, one step under the clip. */
    const PROP_ALB = 0.88, PROP_ALB_LAMP = 0.80, PROP_ALB_CRATE = 0.78, PROP_ALB_PICK = PROP_ALB_CRATE;
    const PROPBAND = { crate: PROP_ALB_CRATE, barrel: PROP_ALB, lamp: PROP_ALB_LAMP,
      pickupHealth: PROP_ALB_PICK, pickupAmmo: PROP_ALB_PICK, pickupArmor: PROP_ALB_PICK,
      pickupGren: PROP_ALB_PICK };
    const band = PROPBAND[kind];
    for (let i = 3, v = 0; i < b.p.length; i += 6, v++) {
      const k = band && !b.e[v] ? band : 1;         // emissive vertices keep their authored bytes
      b.p[i] = Math.min(255, b.p[i] * k * 1.35 + 6);
      b.p[i + 1] = Math.min(255, b.p[i + 1] * k * 1.35 + 6);
      b.p[i + 2] = Math.min(255, b.p[i + 2] * k * 1.35 + 6);
    }
    return b;
  }
  function model(kind) {
    /* #78: the key carries the limb side count, because that is now part of what a model IS. Keying on
       kind alone would hand back the 6-sided rest model after the graphics tier changes - the same shape
       as #186's lesson, that a cache key must contain every term the geometry reads. */
    const mk = kind + '#' + segLimbs();
    if (MODELS[mk]) return MODELS[mk];
    /* NO fallback. This used to read SPEC[kind] || SPEC.grunt, so a kind nobody authored answered with
       a grunt - a prop converted by mistake would have shipped as a small grey soldier, which is the
       failure #76 asks to make loud. A missing row is a bug in the caller, so it throws. */
    if (!SPEC[kind] && !PROPGEO[kind]) throw new Error('MESH: no geometry authored for kind "' + kind + '"');
    const b = geoFor(kind, 0, 0, 0, 0, 0);
    const mdl = { kind, seg: segLimbs(), p: new Float32Array(b.p), t: new Uint16Array(b.t), em: Uint8Array.from(b.e), st: Float32Array.from(b.s), tcy: b.tcy || 0, nV: b.p.length / 6, tris: b.t.length / 3 };
    MODELS[mk] = mdl;
    return mdl;
  }

  /* ---- pose table: one vertex set per phase bucket ---------------------------
     The amortization the rig had (js/11_rig.js BUCKETS + its LRU pose cache), moved from textures
     to vertices: 8 gait phases x 3 move levels x 4 attack per kind, plus 5 death buckets x DIEV
     variants per kind, built on first sight and LRU-evicted under a byte cap, so a moving enemy
     costs a Map hit and an array read instead of a vertex rebuild. Buckets are ENDPOINTS except
     the gait phase, which is periodic: bucket i is phase i/8, and mv/atk/die run 0..1 so the last
     bucket is a full stride, a full extension and a flat corpse. `MESH.setCache(false)` turns the
     table off, which is the rebuild-per-frame half of the cost A/B (#73 acceptance). */
  const PB = { ph: 8, mv: 3, atk: 4, die: 6 };
  const POSE = new Map();
  const PCAP = 4 << 20;
  let poseBytes = 0, poseMade = 0, CACHE = true;

  function buildPose(m, p, mv, atk, die, dv) {
    const b = geoFor(m.kind, p, mv, atk, die, dv);
    const n = m.nV, v = new Float32Array(n * 3);
    if (b.p.length !== m.p.length) console.warn('MESH pose vertex count drifted from the rest model: ' + m.kind);
    for (let i = 0; i < n; i++) {
      v[i * 3] = b.p[i * 6]; v[i * 3 + 1] = b.p[i * 6 + 1]; v[i * 3 + 2] = b.p[i * 6 + 2];
    }
    return v;
  }

  /* The bucket quantization on its own, so `MESH.poseBucket` can name the entry a draw is about to
     use. One rule lives here and poseOf reads it: an Anim row that computed its own bucket from
     o.p would be a second rule, and a pose table whose phase term is pinned (the #274 sabotage)
     would leave the row green while every body in the game stood still. */
  function bucketOf(o) {
    const ph = Math.floor(((((o.p || 0) % 1) + 1) % 1) * PB.ph);
    const mv = Math.min(PB.mv - 1, (clamp(o.mv || 0, 0, 0.999) * PB.mv) | 0);
    const ab = Math.min(PB.atk - 1, (clamp(o.atk || 0, 0, 0.999) * PB.atk) | 0);
    const db = Math.min(PB.die - 1, (clamp(o.die || 0, 0, 0.999) * PB.die) | 0);
    /* A corpse has no gait: once die > 0.01 joints() reads NONE of p, mv or atk, so for a dying
       body those three buckets are collapsed out of the key and the death variant goes in. That is
       exact rather than approximate - the vertices cannot depend on them - and it is what pays for
       DIEV: 5 buckets x 3 variants per kind replaces the 96 entries per phase that main keyed and
       built for one and the same corpse. */
    return { ph, mv, ab, db, dv: db > 0 ? ((o.dv | 0) % DIEV + DIEV) % DIEV : 0 };
  }

  function poseOf(m, o) {
    const b = bucketOf(o);
    const ph = b.ph, mv = b.mv, ab = b.ab, db = b.db, dv = b.dv;
    if (!CACHE) return buildPose(m, ph / PB.ph, mv / (PB.mv - 1), ab / (PB.atk - 1), db / (PB.die - 1), dv);
    const key = db > 0 ? m.kind + '#' + m.seg + '|d' + dv + '|' + db
      : m.kind + '#' + m.seg + '|' + ph + '|' + mv + '|' + ab;
    const hit = POSE.get(key);
    if (hit !== undefined) { POSE.delete(key); POSE.set(key, hit); return hit; }
    // evict before building, the rig's lesson: a cache that can only shrink on an insert stalls
    while (poseBytes > PCAP && POSE.size > 8) {
      const old = POSE.entries().next().value;
      POSE.delete(old[0]); poseBytes -= old[1].byteLength;
    }
    const v = buildPose(m, ph / PB.ph, mv / (PB.mv - 1), ab / (PB.atk - 1), db / (PB.die - 1), dv);
    POSE.set(key, v); poseBytes += v.byteLength; poseMade++;
    return v;
  }

  /* ---- triangle rasterizer: flat shading, per-pixel 1/z, near-plane clip ---- */
  const NEAR = 0.12;

  /* Rasterize CX/CY/CZ (camera space, metres) with colour CR,CG,CB.
     Coverage rule is the spike's - barycentric w>=0 on both tested edges, so a
     shared edge is claimed by both triangles and the mesh is watertight. */
  function tri() {
    let n = 0;
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const inside = CY[i] >= NEAR;
      if (inside) { OX[n] = CX[i]; OY[n] = CY[i]; OZ[n] = CZ[i]; n++; }
      if (inside !== (CY[j] >= NEAR)) {
        const t = (NEAR - CY[i]) / (CY[j] - CY[i]);
        OX[n] = CX[i] + (CX[j] - CX[i]) * t; OY[n] = NEAR; OZ[n] = CZ[i] + (CZ[j] - CZ[i]) * t; n++;
      }
    }
    if (n < 3) return;
    const hw = BW * 0.5, hor = horizon;
    let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    for (let i = 0; i < n; i++) {
      const izi = 1 / OY[i];
      const X = hw * (1 + OX[i] * izi), Y = hor + (BH * (eyeZ - OZ[i])) * izi;
      SX[i] = X; SY[i] = Y; IZ[i] = izi;
      if (X < minx) minx = X; if (X > maxx) maxx = X;
      if (Y < miny) miny = Y; if (Y > maxy) maxy = Y;
    }
    const x0 = Math.max(0, Math.ceil(minx)), x1 = Math.min(BW - 1, Math.floor(maxx));
    let y0 = Math.max(0, Math.ceil(miny)), y1 = Math.min(BH - 1, Math.floor(maxy));
    /* #959 the cheap half of the clip, once per TRIANGLE of an ARMED draw: the row the ceiling plane
       projects to at the depth that puts it HIGHEST ON SCREEN anywhere inside this face, so every row
       dropped here is a row the pixel test below would have refused at every one of its pixels. That
       depth is the NEAREST vertex when the plane sits above the eye (capK < 0, the ordinary room) and the
       FARTHEST when it sits below it. It is an early-out and never the rule - which is the whole lesson
       of the version this replaces, a row hoisted at the DRAW centre that was clever instead of
       conservative and painted 3 px through the roof at close range. One divide on an armed face, nothing
       on the other nine hundred thousand pixels of the frame. */
    if (capOn) {
      let tLo = 1e9, tHi = 0;
      for (let i = 0; i < n; i++) { if (OY[i] < tLo) tLo = OY[i]; if (OY[i] > tHi) tHi = OY[i]; }
      const yc = Math.ceil(hor + capK / Math.max(NEAR, capK < 0 ? tLo : tHi) - 0.5);
      if (yc > y0) y0 = yc;
    }
    if (x1 < x0 || y1 < y0) return;
    if (VMASK) {                                      // view model only: four compares per triangle
      if (x0 < srx0) srx0 = x0; if (x1 > srx1) srx1 = x1;
      if (y0 < sry0) sry0 = y0; if (y1 > sry1) sry1 = y1;
    }
    const COL = (255 << 24 | CB << 16 | CG << 8 | CR) >>> 0;
    const A = ALPHA, IA = 1 - A, SOLID = A >= 1;      // hoisted: the blend is a corpse's, not the rule
    /* #533 THE WAVE MAY NOT CLIP, OR IT IS NOT ZERO-MEAN ANY MORE. The seam is symmetric about the
       face's own colour, so its mean is that colour ONLY while every pixel of it stays inside the
       byte: `clampi(C + kk*m)` throws away the part of the NEGATIVE half that falls below 0 and keeps
       the whole positive half, which is a brightness term, not a surface term. That is the mechanism
       behind the `props` CRATE control moving 48 -> 50 when props were given structure (#533 review),
       and it is a property of the DEPTH of the wave against the darkness of the face, not of the
       slope: a crate in a dim cell whose blue lands at 8 cannot carry a +-11 wave in blue. So the
       excursion is capped by the triangle's own distance to the byte floor and ceiling, per channel -
       the wave gets SHALLOWER where the surface is too dark to carry it and keeps its full depth
       everywhere it already fit. PS_SLOPE, the amplitude law and the range fade are untouched: this
       is not the amplitude being turned down, it is the term being kept zero-mean where it would
       otherwise have rectified. Cost is six multiplies and two mins per TRIANGLE, none per pixel. */
    let tkc = TK;
    if (tkc) {
      const flo = Math.min(CR * TSCR[0], CG * TSCR[1], CB * TSCR[1]);
      const cei = Math.min((255 - CR) * TSCR[0], (255 - CG) * TSCR[1], (255 - CB) * TSCR[1]);
      if (flo < tkc) tkc = flo;
      if (cei < tkc) tkc = cei;
    }
    /* Coverage mask: hoisted so the global is read once per TRIANGLE, not per pixel, and when COV
       is null (play) CW is null and the only cost in the loop is a predictable branch. The stamp is
       LAST-WRITER-WINS because the list is sorted far to near: a crate drawn over a body stamps 0
       and the body stops being silhouette, which is what the eye sees. */
    const CW = COV, CTAG = BODY ? 1 : 0;
    const e0x = SX[1] - SX[0], e0y = SY[1] - SY[0], e1x = SX[2] - SX[0], e1y = SY[2] - SY[0];
    const det = e0x * e1y - e1x * e0y;
    if (det > -1e-9 && det < 1e-9) return;                      // degenerate in screen space
    /* The census arm, from the winding the rasterizer is about to fill. BODY only: a prop, the orb
       and the view model are not watertight solids seen from outside and are not what #983 asks about. */
    let CN = null, fArm = 0;
    if (BODY) {
      fArm = det > 0 ? 0 : 1;
      if (BFC && fArm) { if (CEN) CEN.culled[1]++; trisCulled++; return; }   // #983: the far side of a closed body never shows
      if (CEN) { CN = CEN; CN.tris[fArm]++; }
    }
    const idet = 1 / det;
    const i0x = SX[0], i0y = SY[0], iz0 = IZ[0], iz1 = IZ[1], iz2 = IZ[2];
    /* The plane, in the form the pixel loop already holds. This renderer's own inverse projection is
       `Z = eyeZ - (y + 0.5 - horizon) * d / BH`, so "this pixel is inside the deck" is
       `(y + 0.5 - horizon) < BH * (eyeZ - zCap) * (1/d)` - and `1/d` is the SAME interpolated inverse
       depth the shading already needs, so the test buys no second divide. `cH` folds vertex 0's row into
       the loop's own `vy`, so the line is one multiply and one compare. */
    const cK = capK, cH = i0y - hor, cT = capOn;
    for (let y = y0; y <= y1; y++) {
      const vy = y + 0.5 - i0y;
      let x = x0, row = y * BW;
      for (; x <= x1; x++) {
        const vx = x + 0.5 - i0x;
        const w1 = (vx * e1y - e1x * vy) * idet;                // barycentric vs edge 1
        if (w1 < 0 || w1 > 1) continue;
        const w2 = (e0x * vy - vx * e0y) * idet;                // barycentric vs edge 2
        if (w2 < 0 || w1 + w2 > 1) continue;
        const izi = (1 - w1 - w2) * iz0 + w1 * iz1 + w2 * iz2;
        const z = 1 / izi;
        const off = row + x, occ = zbuf[off];
        /* #959 THIS pixel's own ceiling, not a row solved at somebody else's depth: refused BEFORE the
           depth test, the colour and the coverage stamp, so the slab keeps the pixel whole. `cT` is false
           for every draw whose crown stays under the air above it, so this is one false branch on the
           pixels of an ordinary frame. */
        if (cT && vy + cH < cK * izi) continue;
        // strictly-nearer occluder culls, equal depth draws - the billboard rule
        if (CN) {
          CN.proj[fArm]++;
          if (occ < z) { if (CW && CW[off] === 1) CN.lostBody[fArm]++; else CN.lostWorld[fArm]++; continue; }
          CN.del[fArm]++;
        }
        /* #983 the depth-currency census and its arm, inert in play (RDC null, RDT false). Both registers
           are asked at THIS pixel, in the frame's own units, so the row cannot be satisfied by the arm's
           arithmetic agreeing with itself: it bills a body pixel the shipped build delivers that a
           ray-length reading would hand to a surface the frame's own `zbuf` puts BEHIND the body. */
        if (BODY && (RDC || RDT)) {
          const rx = (x + 0.5 - BW * 0.5) / (BW * 0.5);
          const rf = Math.sqrt(1 + planeLen * planeLen * rx * rx);
          const cut = RDT ? occ < z * rf : occ < z;
          if (RDC) {
            RDC.seen++;
            if (!cut) RDC.del++;
            if (cut && occ > z) RDC.bad++;              // refused while the frame's own depth gives him the px
            if (cut && occ >= z && rx > -0.25 && rx < 0.25) RDC.badCentre++;
            if (rf > RDC.maxF) RDC.maxF = rf;
          }
          if (cut) continue;
        }
        if (occ < z) continue;
        // writing the winner is the whole point: without it these triangles are
        // painted in emit order, and a torso emitted before an arm loses to it
        if (SELF && z < occ) zbuf[off] = z;
        if (CW) CW[off] = CTAG;
        if (SURF) SURF[off] = 0;          // #546: a face, a prop, a body or the view model owns this pixel
        if (TK && SOLID) {
          // the zero-mean seam: (1-w1-w2)*TQ0 + w1*TQ1 + w2*TQ2 is the body coord under the pixel
          let u = (1 - w1 - w2) * TQ0 + w1 * TQ1 + w2 * TQ2;
          u -= Math.floor(u);
          const kk = (u < 0.5 ? u * 4 - 1 : 3 - u * 4) * tkc;
          px[off] = (0xFF000000 | clampi(CB + kk * TSC[1]) << 16 | clampi(CG + kk * TSC[1]) << 8 |
            clampi(CR + kk * TSC[0])) >>> 0;
        }
        else if (SOLID) px[off] = COL;
        else {
          const dst = px[off];
          px[off] = (0xFF000000 | clampi(CB * A + (dst >> 16 & 255) * IA) << 16 |
            clampi(CG * A + (dst >> 8 & 255) * IA) << 8 | clampi(CR * A + (dst & 255) * IA)) >>> 0;
        }
        pxFilled++;
      }
    }
    tris++;
  }

  /* world -> camera for one point: tx across the plane, ty along the view dir */
  function toCam(wx, wy, wz, o) {
    const dx = wx - o.x, dy = wy - o.y, invDet = o.invDet;
    o.tx = invDet * (o.dirY * dx - o.dirX * dy);
    o.ty = invDet * (-o.planeY * dx + o.planeX * dy);
    o.tz = wz;
  }

  /* draw one mesh. opts: {kind,x,y,z,yaw,scale,self,alpha,flash,tint, p,mv,atk,die,dv}
     alpha < 1 blends (the corpse fade); flash is the hit term folded into the flat colour the
     way the billboard did it; tint is that enemy's per-individual colour jitter. p/mv/atk/die are
     the gait phase, the move amount, the attack progress and the death progress - the same four
     signals the billboard fed js/11_rig.js - and they select a cached vertex set, not a rebuild.
     dv is the death variant rolled at spawn (#82): it picks WHICH death pose that is, and one of
     its terms is added to the yaw rather than to the vertex set. */
  /* Footprint radius per authored prop kind, in NORMALISED units (before `scale`): the barrel's
     staves reach 0.255, the crate's frame 0.375, the lamp's shade 0.17. It lives beside the geometry
     it measures because a footprint guessed in the caller is a second source of truth that drifts
     the day the art changes; `MESH.foot` is the only reader (#212). */
  const FOOT = { barrel: 0.255, crate: 0.375, lamp: 0.17 };
  /* #833: the SAME kind table read upward — the TOP each prop's authored geometry reaches, in the same
     NORMALISED units, so `MESH.top(kind) * scale` is the altitude a prop is actually drawn to. Read off
     the builders above: the barrel's lid tube and bung reach 0.97 (`b.tube(.. 0.97 ..)`, `b.box(0,0.95,..)`
     +0.02), the crate's lid box reaches 0.875 (`b.box(0, 0.85, 0, .375, .025, .375)`), the lamp's shade
     tube tops at 0.84. A height guessed in a caller is the same second source of truth #212 retired for
     the footprint, and #833 is that disagreement reached for altitude: the shot path used `p.scale` (0.86
     for a barrel, 0.72 for a crate) as its z ceiling, which is neither the drawn top nor a shared number. */
  const TOP = { barrel: 0.97, crate: 0.875, lamp: 0.84 };

  function draw(o) {
    /* A view model brings its own vertex set (`mdl`): its parts travel continuously - ejector, pump,
     a shell sliding in - so the caller rebuilds it per frame instead of bucketing it (weaponGeo).
     A prebuilt model has no pose table, no death variant and no kind in SPEC - and it never evaluates
     the right-hand side below, so removing the fallback there costs the view models nothing.
     There is NO `|| 'grunt'` on this line: `model` already throws on a kind nobody authored, but an
     ABSENT kind used to reach here and be answered with a standing soldier. #361 added a `gren` kill
     drop before PKKIND had a row for it, so `kind` arrived undefined and a grenade box drew as a
     0.42 grunt - the exact failure #76 asks to make loud, arriving silently because the default sat
     one line before the check that could see it. */
    const m = o.mdl || model(o.kind), sc = o.scale || 1,
      MDL = o.mdl || null, ROT = o.rot || null;      // rot: a 3x3 row-major world rotation
    /* The variant's FALL DIRECTION rides in the yaw, which is free: the yaw is applied to the
       cached verts below and is not in the key, so "topples onto its own side" is the same vertex
       set turned a quarter turn rather than a third of the table again (that lever is why the
       cache grows by 10 sets and not 3x). Only a body that is actually in a death bucket gets
       one - a live enemy's heading must never move because of a corpse field. */
    const yaw = (o.die || 0) >= 1 / PB.die ? (o.yaw || 0) + dieRow(o.kind || 'grunt', o.dv).yw : (o.yaw || 0);
    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    SELF = o.self === undefined ? true : !!o.self;
    BODY = !!o.body;               // a character's draw: what COV stamps, see js/00_core.js
    /* A view model draws into a SCRATCH depth buffer instead of the frame's: it is nearer than
       everything the world can put there, so its own test must be against its own parts only (the
       header in js/40_render.js explains the direction of the swap). It is also not a body, so the
       line above has to stay ABOVE this one: COV gets stamped per pixel below, and BODY is the
       module global it reads - a draw that swapped depth but left BODY set by the previous (enemy)
       draw would paint the gun into the coverage mask and tools/view.js contrast would measure it. */
    if (o.near) {
      if (!ZFAR || ZFAR.length !== zbuf.length) { ZFAR = new Float32Array(zbuf.length).fill(Infinity); srx1 = -1; }
      for (let y = sry0; y <= sry1; y++) ZFAR.fill(Infinity, y * BW + srx0, y * BW + srx1 + 1);
      srx0 = 1e9; srx1 = -1e9; sry0 = 1e9; sry1 = -1e9;
      VMASK = true;
      ZSAVE = zbuf; zbuf = ZFAR;
    }
    /* EMIS is the entry-wide form of the exemption and EM the per-part one; either is enough to put a
       triangle's pixels on the billboard's light-free path. The billboard reaches it through a texel
       whose alpha byte is 253 or through o.self (js/40_render.js:703), and a mesh has neither, so
       without these the orb, the portal and a lamp's bulb would be multiplied by scene light - which
       is darkest in exactly the rooms where they are the only light source (js/40_render.js:703, and
       #33 for the same floor under AMB). */
    EMIS = !!o.emis; DIM = o.dim || 0; EM = m.em;
    ST = m.st || null;                              // #232 per-vertex torso coord; props and the gun have none
    HD = m.hd || NOHD;                              // #562 which of a rig's TWO structure laws authored this vertex
    /* The ramp a face's light rides. THREE cases read it, all of them at the one `sh` below, and a PROP
       is not one of them:
         a BODY            0.30 + 0.85*d - its sprites carried a curvature term, so that is the path's
                           own history and it stays (#407 prices it against the body's own field);
         the VIEW MODEL    0.55 + 0.55*d, and MDL is only ever the gun (40_render.js:3852) - #376;
         PROPGEO-not-prop  0.75 + 0.42*d, i.e. the two sprites #76 converted to mesh because the Builder
                           was already there - the ORB and the PORTAL. Only the SHUT portal ever shows
                           the ramp: open it is `emis` and no ramp applies to it at all, shut it is
                           `dim` 0.55 and lit by the room, which is the case the PROPKIND note above
                           found moving at L1 and L3 and holding byte for byte at L0 and L2.
       A PROP READS NOTHING HERE. `lw` at the bottom of this block answers `pr` with the form term `aw`,
       so both prop arms of the two lines below were evaluated and then dropped on the floor: #561 set
       the prop constant from 0.60 to 1.40 - a 2.3x swing on what this comment used to call the shaded
       side of a prop face - and `node tools/view.js props` came back byte-identical apart from the tree
       banner, same face census, same control, same turn. Since a prop is `pg` as well, a prop now lands
       on PROPGEO's 0.75/0.42 arm and that value is dead arithmetic discarded by `lw`; the day a change
       routes a prop through `sh` instead of `aw` is the day those two numbers start painting crates, and
       `props`' (Y) face row is where it would show.
       What #371 actually changed on a prop is PROP_R1/PROP_DMEAN below, and the arithmetic that comment
       used to carry here belongs with them: a prop's sprite had NO normal at all (drawBillboard's lr is
       AMB + 1.1*li*lt, flat), so borrowing the body's ramp darkened every face turned away from KEY by
       up to 3.7x - a hazard-red drum came out the colour of dried mud, barrel 99 -> 79 and crate 101 ->
       51 at the brightest tenth of the silhouette - and the flattened 0.75 + 0.42*d that replaced it
       kept the average where the painted sheet was and paid with the thing a ramp is FOR. #371's
       diagnosis still stands and is the reason `aw` exists: d is `max(0, N·KEY)` with N flipped toward
       the eye (above), so a face that looks at the camera but away from the key answers d = 0 exactly,
       R0 = 0.75 was not a floor under the shaded side but the SHADED SIDE, and with KEY's x and y
       magnitudes near equal two square-to-the-grid faces could not be told apart by any light in the
       game at any yaw. That is the 18-luminance crate. */
    const pg = !MDL && PROPGEO[o.kind] !== undefined;
    const pr = pg && PROPKIND[o.kind] === 1;         // a prop, not merely something built by PROPGEO
    /* #862: the LIGHT predicate. `pr` above stays the PROP predicate - it is what the seam law, the pool
       lift and the generator's rank read, and a pickup has none of those. This one reads the four terms
       the room pays: the fill, the face ramp, the clip and nothing else. Props and pickups answer it;
       the orb and the portal do not. */
    const pl = pg && PROPLIT[o.kind] === 1;
    R0 = MDL ? 0.55 : (pg ? 0.75 : 0.30);
    R1 = MDL ? 0.55 : (pg ? 0.42 : 0.85);
    /* #371: the prop form term's own two constants, and the ONLY knobs a prop's face value answers to -
       the ramp pair above is not one of them (see the note there for what a prop does not read).
       PROP_DMEAN is the mean of d = max(0, N*KEY) over a
       box's THREE face families (two vertical families at |KEY_xy| = 0.732 and the top at KEY_z = 0.68),
       the same 0.567 #373 used to hold its ramp's mean; centring on it makes the form term average
       exactly 1 over a box, so the prop's average light is the shipped light and only the SPREAD moved.
       PROP_R1 is that spread: the shipped ramp gave a face pair about 1.23x and delivered 1.18x because
       the ambient outside it is a floor both faces share; 1.1 on the whole light is the issue's "at
       least 35 luminance where the shipped build gives 18". */
    const PROP_R1 = 1.3, PROP_DMEAN = 0.45;
    /* #371 THIS INCREMENT: the SAME centring per prop KIND, because `d` averages differently for the one
       kind whose side is curved. Measured, not derived: every PIXEL a prop delivers in a four-sector
       sector sweep at 031a70f (only pixels that pass the depth test, so an occluded far wall of a tube
       counts for nothing), accumulated as sum(d)/count per kind -
         crate  961,417 px  mean d 0.2863      barrel  497,427 px  mean d 0.3502      lamp 496,561 px  0.4399
       A tube always shows some face to the key - its visible normals sweep a half-circle, so the max(0,..)
       clamp never bites across a whole silhouette the way it does on a box's two flat families - and at
       the shipped centring the drum therefore collects MORE light per pixel than the crate beside it:
       mean aw = 1 + PROP_R1*(mean d - centring) is 0.870 on a barrel against 0.787 on a crate, +10.6 %.
       Both props are in the same light. That is why every prop still over the +25 bar is a barrel.
       PROP_DMEAN_K shifts a kind by the measured DIFFERENCE from the box's own mean, which is the only
       form of this that is a measurement and not a tune: 0.45 + (0.3502 - 0.2863) = 0.5139 puts every
       kind's form term back on the mean the box's centring already holds, so the drum keeps its colour
       and its albedo, no light value moves, and the crate and lamp rows come out byte-identical because
       their centring does not appear in this table. It is NOT the tube's own mean: centring on 0.3502
       would make the barrel's form term average exactly 1, which is +15 % LIGHT on every drum in the game
       (measured: the same sweep with that value puts 4 props over the bar instead of 2), and the shipped
       0.45 is not any kind's mean either - it is above all three, which is what keeps a prop's delivered
       mean where the painted billboard sheet landed (`exposure`'s four seeded medians). The difference is
       what is owed; the absolute is what the mean-hold control pins. A barrel keeps its lit side and its
       shaded side by construction: this moves the term's average, not PROP_R1's slope. */
    const PROP_DMEAN_K = { barrel: 0.5139 };
    /* #695 THE FLOOR UNDER A PROP, and it is keyed on the deck, not on the prop.
       The ceiling half of the prop value band ships (PROPBAND above, the rank the generator pays in
       js/20_level.js); the census that prices it - `view.js surface`'s PROP-SECTOR row - now reports
       BOTH tails per prop, and the tail that is full is the UNDER one: props sitting a whole 25-luma
       band BELOW the deck inside their own footprint (4 / 9 / 5 / 10 of the charged props at the dealt
       seats, medians -13.5 / -34.6 / -9.1 / -70.7). A prop that far under its own floor is not quiet, it
       is a hole in that floor.
       Both constant levers for this were already implemented, measured and reverted on this issue - a
       per-kind form-term centring and a lamp-metal albedo lift - and both did the same thing: they moved
       the props that read correctly as hard as the ones that do not, and the population that was already
       near the bar crossed +25. What the named cases have in common is not the kind, it is the POSITION:
       L3 `lamp@13.5,9.5` (40 against a deck of 120-123 at three seats), L1 `lamp@26.5,27.5` (35/120) and
       L2 `lamp@5.5,4.5` (65/109) all stand IN the light they carry, and L0 `crate@20.5,3.5` (28/105 at
       12.2 m) is read across a deck the room lights. The deck under them is the brightest floor in the
       room because of the SAME field the prop is lit by.
       So the lift is conditional on that field: a prop's face ramp is scaled by how far the lamp field at
       the prop's OWN CELL stands above `PROP_POOL_REF`, the deck brightness the shipped paint is authored
       for. Below the reference the term is exactly 1 and the prop's bytes do not move - which is the scope
       control, and the reason this is not the third global push the issue refuses. Above it, `aw` - the
       knob #371 established as the only thing a prop's face value answers to - is raised UNIFORMLY, so
       the lit-to-shaded face RATIO the `props` probe's face rows read is unchanged by construction: this
       is a scale on the prop's own paint, the same lever PROPBAND pulls, not a second light term, not a
       lightmap, and not `FG_PUSH`, which #611 and #407 both price as buying nothing.
       `PROP_POOL_MAX` bounds the scale, so a prop standing in a saturated pool cannot be lifted past the
       bar the ceiling half of this band already holds; the shipped value is set at the point `view.js
       surface` measures the under-tail down without moving any prop over +25.` */
    const PROP_POOL_REF = 0.75, PROP_POOL_K = 1.2, PROP_POOL_MAX = 1.12;
    /* The centring a prop is actually shaded with: one lookup per DRAW, not per triangle. A kind with no
       row above keeps PROP_DMEAN, so a crate and a lamp run byte-identical arithmetic - that is the scope
       control the issue asks for, and it is structural: the only way a box reaches this table is by a row
       appearing in it. Declared HERE, after the constants, because `const` has a temporal dead zone and
       this runs per draw: the first prop frame of the boot reads it before its own declaration otherwise. */
    const pdm = pr && PROP_DMEAN_K[o.kind] !== undefined ? PROP_DMEAN_K[o.kind] : PROP_DMEAN;
    /* #371: what a PROP pays for the visibility FILL. `li` below adds 0.30 * visAt(dc) on top of the
       baked lamp field, and that add is a READABILITY term, not a light: it exists so a hostile does not
       arrive as a black cut-out in a dark cell at engagement range (#407 kept it for exactly that, and
       took the double distance falloff out around it). No WORLD surface carries it - a wall column and a
       ground pixel read `li = lm[cIdx]` flat (js/40_render.js:921, :1037, :1485) - so a prop, which shares
       the mesh's lighting branch with bodies, was receiving a fill the room it stands in never got.
       That is the whole drift this increment measured. Against #491's head (25aec13) the prop means at the
       seven offending seats moved by -4..+10 luma while the DECKS under them fell 14-40 luma (#369's tile
       repaint, #518's floor walk): the room came down, the crate stayed put, and the gap went from 1 seat
       over the +25 bar to 7. In a dim cell the fill is not a rounding error - visAt is 0.647 at 8 m, so
       0.19 of light that the floor under the same crate does not receive.
       PROP_FILL is that share, taken back for props only. Bodies keep 0.30: the term is why an enemy is
       legible in a corner, and this issue's own criterion is that the ENEMY is the brightest moving thing
       in its part of the frame, so paying for the prop's band out of the enemy's readability would trade
       the defect for a worse one. Distance is still carried for props by the fog wash (`+ FOGC*fog`
       below), the field's own splat falloff and the haze, exactly as for every other surface - nothing
       here dims a prop that is standing in its room's light, because `Math.min(1, ...)` already saturates
       that case. Set it to 0.30 and the sweep goes back to 7 seats over the bar: that is the falsifier.
       ONE read site - every placed prop is `mesh: true` (js/40_render.js:537), so the billboard copy at
       :3135 carries no prop, and pickups/orbs/PORTAL are not PROPKIND and keep the shipped 0.30. */
    const PROP_FILL = 0;
    FLR = MDL ? (o.floor || 0) : 0; RIMK = MDL ? (o.rim || 0) : 0;
    ALPHA = o.alpha === undefined ? 1 : o.alpha;
    FLASH = o.flash ? 1 : 0;
    TINT = o.tint || null;
    /* #983 TAKE TWO: THE SLOPE LAW, ASKED OF THE FACE RATHER THAN OF THE DRAW.
       What a player saw: a hostile off to one side arrived as a torn sheet of his own paint, often
       wider than he was. The cause is a PRICE read at the wrong place. `TAMP` is set from `TPR`, the
       seam's projected period at the DRAW centre, i.e. the period of a face turned SQUARE at that
       depth (`TS_SLOPE` is what that holds constant - luma per screen pixel, TS_SLOPE/4 of it, #371).
       A face seen at an oblique bearing is foreshortened: its own projected period collapses while the
       authored swing priced at the draw centre does not, so the luma the eye actually receives is
       `TS_SLOPE * TPR / fpr` instead of `TS_SLOPE`, and past a few times that is not texture, it is
       crumple. A body beside the frustum projects his front-to-back depth sideways (the `tXc / tYc^2`
       term above), so at that bearing EVERY one of his faces is foreshortened at once - which is why
       the mass was at both frame edges and nowhere else. The previous passes proved no per-draw number
       can express this: off the draw's own bearing or its own facing the mass moved 0.974x and 0.999x.
         WHAT THIS TAKE DOES, at the one seam site below: it reads the period off the face itself -
       `fpr`, one seam period measured IN SCREEN PIXELS between this face's own three projected corners -
       and applies the law `tri` and `TAMP` already use, `TS_SLOPE * fpr * 0.25`, as a CEILING on the
       amplitude this face is allowed. It is not a second law and it has no new constant: it is TS_SLOPE,
       and it is a ceiling only. So whenever the face's own period is at least the one the draw priced
       (`fpr >= TPR`, and TAMP is by construction `<= TS_SLOPE*TPR*0.25`) the ceiling sits ABOVE the
       shipped amplitude and the byte is the shipped byte - the centred frame is identical by
       construction, not by a rail tuned to make it so. That is the clause the first take of this fix
       failed: it compared the face's projected WIDTH to `TPR`, which are different quantities - a
       torso's faces are one to three periods wide, so that gate engaged on a body standing dead
       centre, took ~70% of the torso gradient (`contrast` cam 0/1/2 1.60/1.72/1.78 -> 0.47/0.52/0.55)
       and called it a coarsening. Width is not room; the room a seam has is its own period.
         Cost: six divides and one hypot per BODY triangle that carries a seam term, nothing per pixel.
       Props and the view model never take it (`FEG`), the one-read-site argument #407 makes. A face
       whose seam is flat in projection (zero screen gradient of the torso coord) has no detail to give
       up and is skipped, and a face straddling the near plane is beside the eye, where the projection
       stops meaning width, and is left alone. */
    const FEG = BODY && !MDL;
    const PD = m.p, T = m.t, nV = Math.min(m.nV, MAXV);
    if (nV !== m.nV) console.warn('MESH: ' + m.kind + ' has ' + m.nV + ' verts, over MAXV ' + MAXV + ' - it will be drawn truncated');
    cam.x = camX; cam.y = camY; cam.dirX = dirX; cam.dirY = dirY; cam.planeX = planeX; cam.planeY = planeY;
    cam.invDet = 1 / (planeX * dirY - dirX * planeY);
    /* Cull before rasterizing. A body costs its whole triangle list whether or not it can be
       seen, and the two tests the billboard path already runs - behind the camera, off the
       buffer - are two world-space dots. The box is 1.6x the projected height against a body
       no wider than 1.02x it (SPEC.aspect), so it can keep an off-screen body and cannot drop
       an on-screen one. */
    const ex = o.x - camX, ey = o.y - camY;
    const tYc = cam.invDet * (-planeY * ex + planeX * ey);
    /* #959 ARM the clip, and only when this body's own crown is above the air it stands in. The crown is
       `o.z + sc` - the same top the hitscan window clips with (`Math.min(ez + e.scale, ceilAt(...))`,
       js/30_entities.js:195), so the DRAW and the SHOT arm off one rule - and a body that fits its column
       therefore pays nothing at the pixel. `capK = BH * (eyeZ - zCap)` is the plane's own numerator: by
       this renderer's projection it lands on screen row `horizon + capK / d` at distance d, so multiplying
       it by a pixel's inverse depth puts the line exactly where THAT pixel's ceiling is. The `vert`
       drawn-top census is the falsifier on the crown test: it asks the pixel, not this compare. */
    capOn = o.zCap !== undefined && o.z + sc > o.zCap;
    capK = capOn ? BH * (eyeZ - o.zCap) : 0;
    if (tYc < -sc) return;
    /* #983 THE DRAWN x-INTERVAL. A body's centre is one point, and the two tests this site used to run
       on that one point both FAILED THE SAME WAY AT AN OBLIQUE BEARING. (a) The off-buffer box was
       `1.6 x the projected HEIGHT` used as a WIDTH: a body is at most 1.02x as wide as it is tall
       (SPEC.aspect, js/13_mesh.js:52), so off axis that box is far wider than the pixels the
       rasterizer can reach and a body that touches nothing kept drawing. (b) Both tests sat behind
       `tYc > 0.12`, so a body ON the view plane - beside the eye, 90 deg off axis, very much alive and
       off frame - ran NEITHER: its centre projects to `sx = Infinity`, Infinity is not `< 0`, and the
       draw went to the rasterizer with screen x in the millions, where the near-plane clip turns one
       face into a sheet torn across the whole side of the buffer. Measured at the filed seat: one grunt
       at tYc 0.00, tXc -9.72, sx Infinity, drawing. That is the mass in the corner.
         WHAT THIS DOES: bound the interval the DRAW can put a pixel in, and ask that. A body spans
       `a = 0.51*sc` of true width (SPEC.aspect's ceiling) and `0.35*sc` front-to-back, in PLAN; through
       `toCam` both become `a*|invDet|` in the camera's own lateral units, and the projected x of a plan
       point is `(BW/2)(1 + tX/tY)` - monotone in tX and ANTI-monotone in tY, so its extremes over the
       box are at its FOUR CORNERS. tY is clamped at NEAR because the rasterizer clips there: geometry
       behind the near plane is not at infinite x, it is not drawn at all. Four divides per BODY draw,
       nothing per pixel.
         The interval then answers two questions with ONE expression, at every tYc including <= 0.12:
       if it misses [0, BW] the draw cannot deliver a pixel, so refuse it (`miss`); and if LESS THAN
       HALF of it is on the buffer his centre has passed the frame edge and what is left is not a
       silhouette but a grazing sliver of his own near flank magnified by tXc/tYc^2 per metre of depth,
       which is the sheet the issue files, so refuse that too (`halfOn`). The second boundary is the
       shipped one, kept deliberately: for a right-edge overflow it fires at `centre > BW` with the
       CENTRE riding at the body's own depth - build the centre at the near corner too and a 5 m grunt
       is refused while three quarters of him is still visible. And the first is a strict narrowing of
       the box it replaces wherever that box ran, so the pair removes draws and cannot add one; ECS says
       so in the build rather than in this comment. */
    {
      const tXc = cam.invDet * (dirY * ex - dirX * ey);
      const aX = 0.51 * sc * Math.abs(cam.invDet);
      const tYn = Math.max(NEAR, tYc - 0.35 * sc), tYf = Math.max(tYn, tYc + 0.35 * sc);
      const kw = BW * 0.5;
      let xlo = Infinity, xhi = -Infinity;
      for (let i = 0; i < 4; i++) {
        const tx = (i & 1 ? aX : -aX), ty = (i & 2 ? tYf : tYn);
        const px = kw * (1 + (tXc + tx) / ty);
        if (px < xlo) xlo = px;
        if (px > xhi) xhi = px;
      }
      const miss = !(xhi > 0 && xlo < BW);
      const onPx = Math.min(BW, xhi) - Math.max(0, xlo);
      const halfOn = !miss && onPx > 0 && onPx < 0.5 * (xhi - xlo) && onPx < 0.5 * BW;
      if (ECS) { ECS.seen++; if (miss) ECS.miss++; if (halfOn) ECS.rej++; }   // probe-only: play reads neither
      if ((miss || halfOn) && ERJ) return;
    }
    /* The pose comes AFTER the cull, for the reason AGENTS.md already states about rigs: work done
       for a body nobody sees is not free. A corpse topples about the contact line its own yaw points
       along, which is why dieAng still rides in `yaw` here - direction is the yaw's job, progress is
       the vertex set's (js/40_render.js). The variant's yw is added to that same yaw above, so a
       corpse that falls sideways aims along dieAng turned a quarter turn. */
    const PP = MDL ? MDL.v : poseOf(m, o);
    /* The seam PERIOD in pixels is what sets the amplitude: TS_CYC seams per body unit, projected.
       Under the gate the draw steps to one coarser level of the same pattern instead of switching the
       term off (#416 - the block at TS_CYC carries the measurement). The law is the same on both
       levels: what is held constant is the SLOPE, never the amplitude. */
    /* #587 the rig is the third object class on this law, and it needs its OWN cycle count because its
       geometry is authored in metres rather than in fractions of its own height: for the gun `sc` is 1 and
       `tYc` is the rig's own anchor distance (~0.245 m at the hip, 0.190 m shouldered), so the same
       expression returns the projected pixel period of a WS_CYC seam without any change of form.
         #562 AND A RIG IS TWO CLASSES, NOT ONE. One `MDL`, one draw, the gun's metal AND the fists, and
       `!!MDL` cannot tell them apart: this branch's `vs` and main's `vm` were the SAME predicate, so a
       textual merge hands one geometry whichever law the leftmost ternary carries - the slide would have
       read the fist's 4 seams per metre and the fist a machined 100. The key that does separate them is
       already per vertex - the region register the part was emitted under, which `wBuild` carries as
       `m.hd` - so each class reads ONE law, the two blocks here being the same expression with each class's
       own three constants, and `tri` gains no path. */
    const vm = !!MDL;                                    // the view model, and MDL is only ever the rig
    /* #655: a body's count comes off its own geometry (`m.tcy`, authored where the torso box is);
       everything else keeps the constant it had. Props stay on PS_CYC and the rig on WS_CYC, and a
       PROPGEO thing that is not a prop - the ORB, the PORTAL - has no tcy and falls back to TS_CYC
       with all-zero coords, which is the flat branch it shipped on. */
    const TCY = vm ? WS_CYC : (pr ? PS_CYC : (m.tcy || TS_CYC));
    let TPR = BH * sc / (Math.max(NEAR, Math.abs(tYc)) * TCY);
    if (!ST) TPR = 0;                                     // no torso coords on this mesh: no term
    else if (TPR < TS_MINP) { TPR *= 2; TCYC = TCY / TS_LMAX; } else TCYC = TCY;
    /* #533: a prop keeps the LAW and brings its own SLOPE. TS_SLOPE 9 belongs to armour that means
       near 100; a crate in a dim cell means 48 and the same slope is a 45-luma peak-to-peak seam on
       it. The projected period is the same quantity for both - a prop's authored geometry is in
       units of its own height and `scale` is that height in metres - so only the slope and the
       near-field ceiling differ, and what the eye holds constant across a walk past, luma per screen
       pixel, is unchanged in kind. */
    /* #727: bodies inside the near gate get the law, not the ceiling - see TS_NGATE. `TPR > TS_NGATE`
       cannot be true for a prop or the rig on any recorded seat, and `pr`/`vm` are excluded anyway. */
    const TCEIL = (vm || pr) ? (vm ? WS_MAX : PS_MAX)
      : (TPR > TS_NGATE ? Math.min(TS_NMAX, TS_MAX * TPR / TS_NPPX) : TS_MAX);
    TAMP = TPR <= TS_MINP ? 0 : Math.min(TCEIL, (vm ? WS_SLOPE : pr ? PS_SLOPE : TS_SLOPE) * TPR * 0.25);
    /* #727: the FACE-ON floor, on the same slope law one line above, and for bodies only. Props and the
       rig keep TS_BMIN verbatim, so their bytes cannot move; a body's floor rises with how wide its own
       seam projects, which is another way of asking how near he is. See the TS_NSLOPE note. */
    TF = (vm || pr) ? TS_BMIN : Math.min(1, Math.max(TS_BMIN, TS_NSLOPE * TPR * 0.25 / TS_MAX));
    /* #562 THE FISTS, the second class in this same draw, and the two lines above with VS_* in place of
       WS_*: their own projected period, the same one coarsening past TS_MINP, their own near-field ceiling.
       Nothing here is a second law - it is the law, read at the other class's constants, and it is computed
       per DRAW and not per triangle. A rig built by the probe's `setHands(false)` arm has no hand region and
       so leaves TAMPH 0, which is what makes that A/B measure the fists rather than a different arithmetic;
       bodies and props never have a hand region either, and cost one register test in the triangle loop. */
    if (HD !== NOHD) {
      let HPR = BH * sc / (Math.max(NEAR, Math.abs(tYc)) * VS_CYC);
      if (HPR < TS_MINP) { HPR *= 2; TCYH = VS_CYC / TS_LMAX; } else TCYH = VS_CYC;
      TAMPH = HPR <= TS_MINP ? 0 : Math.min(VS_MAX, VS_SLOPE * HPR * 0.25);
    } else TAMPH = 0;
    if (ROT) {
      // yaw+pitch+roll as one matrix, so a rig can point its bore along the firing ray.
      // The yaw-only branch below is untouched: this is the extra path a view model takes,
      // and a body never builds a matrix.
      for (let i = 0; i < nV; i++) {
        const bx = PP[i * 3], by = PP[i * 3 + 1], bz = PP[i * 3 + 2];
        VX[i] = o.x + (ROT[0] * bx + ROT[1] * by + ROT[2] * bz) * sc;
        VY[i] = o.y + (ROT[3] * bx + ROT[4] * by + ROT[5] * bz) * sc;
        VZ[i] = o.z + (ROT[6] * bx + ROT[7] * by + ROT[8] * bz) * sc;
      }
    } else
      for (let i = 0; i < nV; i++) {
        const bx = PP[i * 3], by = PP[i * 3 + 1], bz = PP[i * 3 + 2];
        VX[i] = o.x + (bx * cyw + bz * syw) * sc;
        VY[i] = o.y + (-bx * syw + bz * cyw) * sc;
        VZ[i] = o.z + by * sc;
      }
    /* The light cell is the PLAYER's cell, not the anchor's: a muzzle 0.15 m ahead of the eye is
       over the boundary into whatever is in front, and taking the light of that - a wall column,
       or the room behind a door - would make the gun dim when it points at a wall.
       The cell's HUE is a different term and the view model must not read it (#376). A room's tint is
       the colour of that room's lamps, and multiplying it into every weapon pixel meant the rifle you
       are carrying changed substance in a doorway - warm rust in one sector, blue in the next, green in
       a third, at pixel coordinates no geometry moved between. The gun is the one object in the frame
       the player never stops looking at, and it is not in the room the way a barrel is: it is bolted to
       the eye. So a view-model draw keeps every INTENSITY term of the cell's light - MAP.light, the
       distance falloff, KEY's Lambert, the muzzle's own wash, so walking up to a lamp and firing still
       change how bright it is - and drops only the hue, which is what #76 already decided for the
       world's props and bodies: they are lit by their own room, and they are allowed to look like it.
       The cell lookup and the falloff above stay exactly as they were; deleting `cell:` from the
       call site would have traded one defect for the dim-the-gun-when-you-aim-at-a-wall one. */
    const cc = o.cell === undefined ? cellIdx(o.x, o.y) : o.cell;
    const lt = o.near ? TINT_NEUTRAL : cellTint(cc), lm = MAP.light;
    /* #695: the deck-relative prop floor, one read per DRAW. `lm[cc]` is the SAME field value a ground
       pixel in that cell reads (`li = lm[cIdx]`, js/40_render.js:1037), which is what makes this a
       comparison against the floor the prop stands on rather than a second light of its own. */
    const poolK = pr && lm ? 1 + Math.min(PROP_POOL_MAX - 1, PROP_POOL_K * Math.max(0, lm[cc] - PROP_POOL_REF)) : 1;
    const fr = pr ? (FOOT[o.kind] || 0.4) * sc : 0;   // #695 reach: the prop's own footprint half-width, m
    /* #611 WHERE the body's paint sits in hue, decided once per DRAW from the cast falling on it.
       A body's delivered colour is its palette x the room's lamp tint, so a fixed albedo separates in
       the rooms whose hue is far from the kind's and disappears in the ones whose hue is close - the
       sector roll, not the art, decides whether the player can see the enemy. The palette stays put;
       what changes is the multiplier the cast puts on it. `lt` is that tint normalised about 1, so the
       zero-mean push `K*(mean - lt)` cancels the cast to first order at K = 1, and the three multipliers
       sum to 3 by construction at any K - which is a statement about the FRAME mean, not about his own
       pixels: Rec.601 weighs green at 0.587, so removing a green cast lifts the luma of the body pixels
       it touched (ABATOIR dealt cam0 40.4 -> 46.0, cam2 43.8 -> 51.1). A frame mean is unchanged; he is
       a shade brighter AND a different colour, and the value step was already there from the light path. It is ALBEDO - it goes with the texel, so the
       BODYPAINT arm of tools/view.js contrast turns it off along with the palette and still measures
       paint against shading unchanged; a body wearing the background's colour is not wearing a pigment
       he does not own. Bodies only: the gun is #376's and a prop's paint is #371's, and neither is the
       thing a player has to find in under a second. */
    let bhr = 1, bhg = 1, bhb = 1;
    if (BODYHUE && BODY && !MDL && !pr) {
      const bm = (lt[0] + lt[1] + lt[2]) * 0.3333333;
      if (bm > 0.125) {
        const bk = BH_K / bm;
        bhr = 1 + bk * (bm - lt[0]); bhg = 1 + bk * (bm - lt[1]); bhb = 1 + bk * (bm - lt[2]);
        if (bhr < BH_LO) bhr = BH_LO; else if (bhr > BH_HI) bhr = BH_HI;
        if (bhg < BH_LO) bhg = BH_LO; else if (bhg > BH_HI) bhg = BH_HI;
        if (bhb < BH_LO) bhb = BH_LO; else if (bhb > BH_HI) bhb = BH_HI;
      }
    }
    const FL = S.flash, FC = S.flashCol;                // the muzzle's own light, the billboard's term
    /* #611 THE VALUE HALF, armed by BODYFG (see js/00_core.js). #615 shipped the HUE half above and the
       colour axis cleared everywhere; the value axis did not, because his delivered value tracks the lamp
       field at HIS OWN cell (r=0.71) while the wall ten metres behind him does not (r=0.34). The step is
       a difference between two surfaces lit by two different cells' fields, so no constant on a palette
       can hold it: a 0.72x scale sent one deal to 0.0 and three green #407 rows to -26/-40/-26, and a
       luma-neutral hue push moved the far edge UP and the near edge DOWN. Four uniform laws, all failing
       in the same shape, is the evidence that the term has to be CONDITIONAL: keyed on the surface he is
       actually framed by, and moving only the draws whose value would land inside the floor of it.
         (1) WHAT HE IS FRAMED BY is read, not modelled: the world is drawn before bodies and the list is
             sorted far to near, so the pixels he is about to cover hold the surface behind him. Four reads
             on his own centre line, kept only where the depth buffer says that pixel is BEHIND him, so a
             lip in front of him cannot be mistaken for his background. That is "a few samples, never per
             pixel" - it costs four reads and one luma per DRAW.
         (2) WHERE HE WOULD LAND is predicted with the arithmetic the pixel body below runs, at the mean of
             its own domain: his kind's own mean texel (read off the packed vertex colours once per model,
             not a guess from SKIN/DARK/CLOTH), the counter-pigment just decided, the field at HIS cell,
             the cell's tint, the form ramp at its mean (R0 + R1/2, BODYSHADE's own statement of it), the
             fill, and the wash added at the end. Predicting is only legitimate because the term's trigger
             is a FLOOR on a difference, not a target value: a few lumas of model error moves WHICH draws
             fire, not the direction any of them move in.
         (3) THE PUSH is a uniform grey scale on his albedo, so it cannot touch the hue/chroma axis the
             colour row reads (the opponent coordinates are scale-invariant) and cannot buy the bar by
             making the room brighter. He is put TWICE the floor under the surface behind him - the look is
             "a shade darker than the room" - and the magnitude of one draw's push is clamped to the same
             2x floor, which is what keeps a body that happened to sit brighter from being thrown across
             the frame. Draws already separated never fire at all: that is why the 21-29 luma #407 rows
             cannot move. Off when the BODYPAINT arm is down, off on the view model and on props, and there
             is no billboard copy - the same one-read-site argument BODYHUE makes. */
    /* #611 THE VALUE HALF, MEASURED AND NOT PREDICTED (armed by BODYFG, see js/00_core.js). The LAW is
       unchanged - a body belongs at least FG_PUSH luma away from the surface it is framed by, on the side
       he already sits, and a draw that already separates is inert - and the RAIL is unchanged (no one draw
       moves by more than FG_MAX). What changed is where the two numbers come from. Until now the surface
       behind him was FOUR samples taken OUTSIDE his silhouette and his own landing was PREDICTED by
       re-running the pixel body's arithmetic at the mean of its domain (mean texel, counter-pigment, cell
       field and tint, ramp at R0 + R1/2, fill, wash). Every term of that model is right and the mean of
       the pixels is still not the model: the sweep's worst deals landed at 1.1-2.6 luma of step against a
       bar of 4 while the prediction believed it had paid 6. That is a prediction error, not a law error,
       and no constant on a palette closes it.
         So the pixels are READ. Before the triangle loop the colour and depth of his projected box are
       copied (one strip, clipped to BGMAX pixels - a body close enough to overflow the strip is measured
       not at all rather than partially); after it, a pixel whose DEPTH the draw lowered is a pixel he owns,
       its saved colour is the surface behind him and its present colour is what he delivered, at the same
       pixel in the same frame under the same lamps. The step is the difference of the two means and it is
       exact - it is the very quantity tools/view.js contrast gates - so the push lands ON the bar instead
       of near it. Pixels whose depth did not move are skipped, which is what keeps a lip IN FRONT of him
       from being mistaken for his background: the depth test decides, not a guess.
         The correction is a grey scale on his own pixels with the haze wash taken OUT and put back,
       `new = (pixel - FOGC*fog) * k + FOGC*fog`, so it is arithmetically a scale on `texel * light`: it
       adds no second multiplier over the lamp field (#407), it charges the wash exactly once (#458), and
       the hue/chroma axis the colour row reads is scale-invariant so the bar cannot be bought with hue.
       It fires only on a body that is not a view model, not a prop, not light-exempt, not mid-fade (a
       blended pixel is a mix of two surfaces, so neither colour belongs to him), not hit-flashed (whose
       colour is a term of the shot), and only when the BODYPAINT arm is up so the paint arm still
       measures paint against light. There is no billboard copy - the one-read-site argument BODYHUE makes. */
    let fgX0 = 0, fgY0 = 0, fgW = 0, fgH = 0, fgFog = 0, fgDeck = 0;
    /* #695 THE DECK THE PROP STANDS ON, read the same way #611 reads a body's backdrop: the world is
       drawn BEFORE the object pass, so the pixels inside a prop's projected box - less the contact patch
       the depth buffer says are GROUND at the prop's own distance, which are the floor in FRONT of it and
       not its face, and less anything a nearer object already owns - are the floor and wall it is read
       against. Four reads on its centre line, kept only where the depth says BEHIND, is the census's own
       comparator at the price the #611 note calls "a few samples, never per pixel"; the mean is the deck
       the eye compares the box to, delivered, under the same lamps. A prop whose own value is a band under
       it gets its shortfall paid at the end of the object pass (`propPay`) - see the #695 note there, and
       the #695 note on PROPDECK in js/00_core.js for why this is keyed on delivered luma and not on a
       light ratio, which three earlier arms of this issue proved raises the props already at the bar.
       #922 moved the BODY push's light test onto BODYCFG, its own register, and THIS term reads that
       register too. The two tests do different jobs: BODYSHADE says WHICH ramp a draw uses, this one says
       "the pixels I am about to read are the shipped ones". Borrowing the first for the second was the
       #922 failure shape wearing prop clothes - under `BODYSHADE=0` the deck read switches off WITH the
       ramp, so one render of contrast's shade pair priced the ramp AND the absence of the prop term, and
       its L0-at-16 m row measured 37.8 against the 46.3 the same 58 px reach when only the ramp moves.
       BODYCFG is 1 in play exactly as BODYSHADE is, so NO SHIPPED PIXEL CHANGES: the gate is the same
       condition in the shipped configuration, and an A/B on the ramp now moves the ramp and nothing else.
       Lamps are exempt by #371: a lamp post's own deck is the brightest floor in the room BECAUSE it is
       the lamp casting it, so a dark post in its own pool is the ruling and not the defect. The ground
       test is the same luma-and-depth discrimination `tools/view.js surface` applies to its own means, so
       the probe and the renderer are arguing about the same set of pixels. */
    let fgDeckV = 0;
    if (PROPDECK && pr && !MDL && !EMIS && o.kind !== 'lamp' && BODYPAINT && !FLASH && ALPHA >= 1 &&
        tYc > 0.6 && tYc < PROP_DECK_REACH && BODYCFG && BODYDIST && !BODYHAZE) {
      const fq = 1 / tYc;
      const fsx = (BW * 0.5) * (1 + (cam.invDet * (dirY * ex - dirX * ey)) * fq);
      /* #695 THE REACH, and why the eight reads are placed in METRES and not in PIXELS. The pattern used
       to be an offset off the prop's contact ROW: laterally 1.3x and 2.0x its own projected half-width,
       and 0.7x it ABOVE and BELOW that row. Lateral is harmless - a metre of deck is a metre of deck at
       any range, and the projected half-width already carries the 1/d - but a ROW offset on a floor seen
       at a grazing angle is a DEPTH offset, and nothing scales it: the contact row sits `BH*(eyeZ-z)/d`
       under the horizon, so at 18 m one pixel of row is 0.55 m of floor and the +-7 px the pattern asked
       for spans 15 m to 23 m. The two reads that meant "beside the box" land eight metres of deck behind
       it, walk off the slab the prop stands on, fail the depth window, and the read comes back with fewer
       than four pixels - so `propPay` never runs and the box stays a hole in the floor. That is the
       `crate@20.5,3.5` row of `view.js surface` at 18.03 m (prop 63 against its own deck 96), and it is
       the same reason the read had to stop at `tYc < 18`: past that range the pattern was not sampling
       the prop's deck at all, so widening it would only have added inert reads.
         So each read is a point on the prop's OWN DECK PLANE at a fixed distance in metres - four
       directions in the camera's frame (left, right, fore, aft: symmetric, so neither the near side's
       lamp glare nor the far side's wash biases the mean) at two radii, the near one just clear of the
       prop's own footprint (`FOOT`) and the far one at the edge of the 1.5 m band the census charges it
       against. Projecting that point is the same two lines the contact row uses, with the sample's own
       depth substituted, so a read reaches 0.7 and 1.4 m of deck whether the box is 3 m away or 24 m.
       The depth key is the SAMPLE's depth too: `zbuf > ds - 0.6` drops a pixel something nearer owns
       (including the prop's own face, which is what the row-offset reads used to hit by accident), and
       `zbuf < ds + 2.2` drops the far wash, exactly as before. */
      const rn = Math.hypot(planeX, planeY) || 1, dn = Math.hypot(dirX, dirY) || 1;
      const fgRx = planeX / rn, fgRy = planeY / rn, fgFx = dirX / dn, fgFy = dirY / dn;
      const fgRad = [fr + PROP_DECK_NEAR, fr + PROP_DECK_FAR];
      let dS = 0, dN = 0;
      for (let s = 0; s < 8; s++) {
        const u = s & 3, rad = fgRad[s >> 2];
        const ux = (u === 0 ? fgRx : u === 1 ? -fgRx : u === 2 ? fgFx : -fgFx) * rad;
        const uy = (u === 0 ? fgRy : u === 1 ? -fgRy : u === 2 ? fgFy : -fgFy) * rad;
        const exs = ex + ux, eys = ey + uy;
        const ds = cam.invDet * (-planeY * exs + planeX * eys);
        if (ds < 0.3) continue;                                  // behind the eye: nothing to read
        const iq = 1 / ds;
        const sx = Math.round((BW * 0.5) * (1 + cam.invDet * (dirY * exs - dirX * eys) * iq));
        const sy = Math.round(horizon + (BH * (eyeZ - o.z)) * iq);   // on the deck PLANE, at ds
        if (sx < 0 || sy < 0 || sx >= BW || sy >= BH || sy <= horizon) continue;   // not the floor
        const off = sy * BW + sx;
        if (!(zbuf[off] > ds - 0.6 && zbuf[off] < ds + 2.2)) continue;             // occluded, or off the slab
        const p = px[off];
        dS += LUMW[0] * (p & 255) + LUMW[1] * (p >> 8 & 255) + LUMW[2] * (p >> 16 & 255); dN++;
      }
      if (dN >= 4 && dS / dN >= PROP_DECK_MIN) {
        fgDeckV = dS / dN;
        const fsy = horizon + (BH * (eyeZ - (o.z + sc * 0.5))) * fq;
        const fex = (BH / tYc) * sc * 0.8;
        const fx0 = Math.max(0, Math.round(fsx - fex)), fx1 = Math.min(BW - 1, Math.round(fsx + fex));
        const fy0 = Math.max(0, Math.round(fsy - fex)), fy1 = Math.min(BH - 1, Math.round(fsy + fex));
        if (fx1 >= fx0 && fy1 >= fy0 && (fx1 - fx0 + 1) * (fy1 - fy0 + 1) <= BGMAX) {
          if (!BGSAVE) { BGSAVE = new Uint32Array(BGMAX); BGDEPTH = new Float32Array(BGMAX); }
          fgX0 = fx0; fgY0 = fy0; fgW = fx1 - fx0 + 1; fgH = fy1 - fy0 + 1;
          fgFog = fogAt(Math.max(0.2, Math.hypot(ex, ey)));
          for (let y = 0; y < fgH; y++) {
            const src = (fy0 + y) * BW + fx0, dst = y * fgW;
            for (let x = 0; x < fgW; x++) { BGSAVE[dst + x] = px[src + x]; BGDEPTH[dst + x] = zbuf[src + x]; }
          }
        } else fgW = 0;
      }
    }
    /* The light ARMS (BODYDIST / BODYSHADE / BODYHAZE) are the probe's A/B on the light path, and this
       term is computed from DELIVERED pixels. If it ran while an arm was raised it would measure the
       arm's own delta and push it back out - the failure the predictive form avoided by reading only the
       shipped light terms, and the reason L1's shade arm row went red the first time this was tried. So the
       term is armed only in the shipped light configuration; in play every term is at its shipped value
       and the push always runs, and under an arm the arm is left to speak for itself.
         #922 reads that condition through BODYCFG, its OWN register, rather than through BODYSHADE.
       The two were always doing different jobs: BODYSHADE says WHICH ramp the body is drawn with, and the
       test here says "the pixels I am about to read are the shipped ones". Those happened to agree while
       BODYSHADE's shipped value meant the old form. #922 shipped the centring AT BODYSHADE 1, so the arm
       moved to 0, and the borrowed test started firing on the arm: a shade A/B that put the old scale back
       also stood this push down, so one render of the pair priced the centring AND the absence of the
       push - which is the 56 and 95 pixels outside the body's own silhouette that contrast's shade rows
       counted at L2 16 m and L3 8 m. The push now answers to BODYCFG alone (plus the two terms whose
       shipped value is still their shipped value), so an A/B on the ramp moves the ramp and nothing else,
       and the push has a switch of its own that moves no pixel in a frame with no body in it. */
    if (BODYFG && BODYPAINT && BODY && !MDL && !pr && !FLASH && ALPHA >= 1 && tYc > 0.75 &&
        BODYCFG && BODYDIST && !BODYHAZE) {
      const fq = 1 / tYc;
      const fsx = (BW * 0.5) * (1 + (cam.invDet * (dirY * ex - dirX * ey)) * fq);
      const fsy = horizon + (BH * (eyeZ - (o.z + sc * 0.5))) * fq;
      const fex = (BH / tYc) * sc * 0.92;               // half the box, a shade over his own extent
      const fx0 = Math.max(0, Math.round(fsx - fex)), fx1 = Math.min(BW - 1, Math.round(fsx + fex));
      const fy0 = Math.max(0, Math.round(fsy - fex)), fy1 = Math.min(BH - 1, Math.round(fsy + fex));
      fgW = fx1 - fx0 + 1; fgH = fy1 - fy0 + 1;
      if (fgW > 0 && fgH > 0 && fgW * fgH <= BGMAX) {
        if (!BGSAVE) { BGSAVE = new Uint32Array(BGMAX); BGDEPTH = new Float32Array(BGMAX); }
        fgX0 = fx0; fgY0 = fy0;
        for (let y = 0; y < fgH; y++) {
          const src = (fy0 + y) * BW + fx0, dst = y * fgW;
          for (let x = 0; x < fgW; x++) { BGSAVE[dst + x] = px[src + x]; BGDEPTH[dst + x] = zbuf[src + x]; }
        }
        fgFog = fogAt(Math.max(0.2, Math.hypot(ex, ey)));
      } else fgW = 0;
    }
    for (let k = 0, K = T.length; k < K; k += 3) {
      const i0 = T[k], i1 = T[k + 1], i2 = T[k + 2];
      // face normal in world space (flat shading), then Lambert against KEY
      const ex1 = VX[i1] - VX[i0], ey1 = VY[i1] - VY[i0], ez1 = VZ[i1] - VZ[i0];
      const ex2 = VX[i2] - VX[i0], ey2 = VY[i2] - VY[i0], ez2 = VZ[i2] - VZ[i0];
      let nx = ey1 * ez2 - ez1 * ey2, ny = ez1 * ex2 - ex1 * ez2, nz = ex1 * ey2 - ey1 * ex2;
      const nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9) { trisCulled++; continue; }
      nx /= nl; ny /= nl; nz /= nl;
      // two-sided: the tubes are open at the ends, so their far walls must shade
      // rather than vanish - depth ordering, not backface culling, hides them
      const evx = camX - VX[i0], evy = camY - VY[i0], evz = eyeZ - VZ[i0];
      let vd = nx * evx + ny * evy + nz * evz;
      if (vd < 0) { nx = -nx; ny = -ny; nz = -nz; vd = -vd; }
      let d = nx * KEY[0] + ny * KEY[1] + nz * KEY[2];
      if (d < 0) d = 0;
      toCam(VX[i0], VY[i0], VZ[i0], cam); CX[0] = cam.tx; CY[0] = cam.ty; CZ[0] = cam.tz;
      toCam(VX[i1], VY[i1], VZ[i1], cam); CX[1] = cam.tx; CY[1] = cam.ty; CZ[1] = cam.tz;
      toCam(VX[i2], VY[i2], VZ[i2], cam); CX[2] = cam.tx; CY[2] = cam.ty; CZ[2] = cam.tz;
      if (CY[0] < NEAR && CY[1] < NEAR && CY[2] < NEAR) { trisCulled++; continue; }
      let FPU = false;                            // #983 census flag: this face was over its own ceiling, arm off
      const dc = (CY[0] + CY[1] + CY[2]) / 3;
      const fog = fogAt(dc), inv = 1 - fog;
      let lr, lg, lb;
      if (EMIS || EM[i0]) {
        // light-exempt: albedo and fog and nothing else, which is what js/40_render.js:703 does for a
        // texel whose alpha byte is 253 or a sprite drawn self:true - no AMB, no scene light, no ramp,
        // no tint and no dim, because all of those are terms of the light the pixel is exempt from
        lr = inv; lg = inv; lb = inv;
        PKN = 0;                                     // a light source is not a surface: no bound on it
      } else {
        /* #407: the lamp field is taken WHOLE at the body's own cell. `MAP.light` is a baked LAMP
           field - splatLight (js/20_level.js) spreads every lamp over a disc of its radius, so a cell's
           value already carries the lamp's falloff out to that cell. Multiplying it by exp(-camera
           distance) booked a SECOND falloff, cell -> eye, that no other surface pays: a wall column and
           a floor pixel read `li = lm[cIdx]` with no distance term at all (js/40_render.js:921, :1037,
           :1485), so a body 10 m inside a lit room kept 25% of the room's light while the wall two
           metres behind it kept 100%, and the hostile in front of that wall arrived as a black cut-out.
           Distance is not unpaid here - it is carried by the HAZE, which this same block already pays
           (`fog = fogAt(dc)`, `inv = 1 - fog`, the FOGC add below), exactly as #197/#375/#385 settled it
           for every other surface. The `0.30 * visAt(dc)` term stays: it is the body's own FILL, and it
           fades with visibility in step with the haze rather than attenuating the field twice.
           BODYDIST 0 puts the second falloff back in this copy AND in the billboard copy - the A/B the
           distance rows in tools/view.js contrast are meant to be seen failing. */
        const li = Math.min(1, (lm ? lm[cc] : 0.5) * (BODYDIST ? 1 : Math.exp(-dc * 0.14)) +
          (pl ? PROP_FILL : 0.30) * visAt(dc));
        /* #407 half four: the haze is ADDED to a world pixel, never multiplied over its light - the row
           loop (:1349), a wall face (:2183) and a billboard (:2397) all end at `texel*light + FOGC*fog`,
           and `* inv` is left on light-EXEMPT texels only. This branch was the one place a LIT surface
           got scaled by `inv` as well, so a body paid the wash twice: 0.647 of its light left at 8 m and
           0.304 at 16 m, which is the 37-44 luma the distance rows have been calling the light path.
           BODYHAZE 1 puts that second charge back in this single read site (the billboard never had it),
           and js/00_core.js carries the register so a live page and the probe arm one value. */
        const hz = BODYHAZE ? inv : 1;
        /* #407 half two, priced by tools/view.js contrast's distance rows. `li` is a DIRECTIONLESS baked
           field and a ground pixel takes it flat (js/40_render.js:1043 `lr = baseRow + li*lt`, no N*L),
           but multiplying it by R0 + R1*d makes the shape ramp also a SCALE on that field: its mean over
           d is R0 + R1/2 = 0.725 for the enemy pair, so a body in its own lit cell kept under three
           quarters of the light the wall behind it keeps, and a face turned off the key kept R0 alone.
           BODYSHADE CENTRES THE SAME RAMP ON THE FIELD INSTEAD OF ON ZERO - `1 + R1*(d - 0.5)`, mean 1
           over the ramp's own domain - so form keeps its full spread and the field arrives whole in the
           average. The VIEW MODEL keeps the shipped form either way: #376 owns the gun's shading, and
           the pair below is not the gun's history. There is no billboard copy of this term - the sprite
           path has no N*L at all (js/40_render.js:2291) - so unlike BODYDIST one read site is enough.
             #922 SHIPS IT, and scopes it with the flag the COVERAGE MASK already uses: `!BODY` keeps the old
           form, so the centred ramp reaches a CHARACTER's draw and nothing else. The read site serves more
           than characters - `lw = pl ? aw : sh` hands `sh` to any mesh draw that is not in PROPLIT, so a
           prop outside that list, a hazard or any other non-character mesh was being re-centred too, and
           those pixels are not in the mask, which is the 56 and 95 px outside the silhouette that
           contrast's shade rows billed to the centring. Deleting #611's push outright (BODYCFG=0 in a
           JSDIR copy, so no figure-ground term runs in either arm) left the same 56 px, which is how this
           was attributed: not the push, the scope. BODY is the flag js/00_core.js documents the mask stamp
           reads, so "what the centring repaints" and "what the mask owns" are now the same set by
           construction, not by two files agreeing.
             The register is the A/B the other way: BODYSHADE DOWN puts the OLD `R0 + R1*d` back, so
           contrast's shade rows price what this tree no longer spends, and with the push on BODYCFG the
           arm moves the ramp and nothing else. Centring is neutral over the ramp's DOMAIN, not over the
           delivered pixels: the last report measured the pixel-weighted mean of `d` at 0.43 at 4-6 m and
           0.69 at 8 m, so no single centre
           is neutral for what the eye receives at every range - #371's `PROP_DMEAN` trick has no value to
           sit at for a body, because a body's FACE MIX moves with range and a box's does not. That is why
           this centres on 0.5 and lets the distance rows measure what the pixels actually average. */
        /* #983 ASKED AND REFUSED, by this issue's own mean-hold clause. The same factor read off the KEY
           ramp - `1 + R1 * FGS * (d - 0.5)` - is stronger than the seam read (0.794x of the left mass's
           gradient against 0.889x) and it is not shippable: +7.1 luma on that mass's mean and purple
           pixels +36 %, because a face's key term has NO detail inside it to give up (a flat-shaded face
           delivers one colour), so "the face's own mean" is the face's own `d` and the only thing a
           per-face gate can do to this term is pull it to the ramp's CENTRE, 0.5. The shipped mean of d
           over the faces a body puts on screen is not 0.5 - #922 measured 0.43 at 4-6 m and 0.69 at 8 m -
           so the gate moves the mean, and moves it the other way at another range. The seam read is mean
           neutral by construction (the seam is already zero-mean, tkc); this term is not. What is left of
           this term is #954's question - the face MIX, not a constant in the ramp - and the measurement
           that says so is in this PR, not a tuned rail. */
        const sh = MDL || !BODY || !BODYSHADE ? R0 + R1 * d : 1 + R1 * (d - 0.5);
        const fk = FL ? FL * 1.1 * Math.exp(-dc * 0.30) : 0;
        /* #371: on a PROP the form term scales the WHOLE light, ambient included, and it is centred on
           one so the mean is held by construction instead of by re-pairing R0 against R1.
           Why outside the ramp: the shipped line adds `AMB` and then multiplies only the lamp field by
           `R0 + R1*d`, so a prop's delivered face ratio is (AMB + li*sh1)/(AMB + li*sh2), not sh1/sh2 -
           the ambient is a floor BOTH faces share and it cannot be pushed into shadow by any ramp. That
           is the residual the last two passes measured on the level-0 crate (1.23x claimed by the ramp,
           1.18x delivered, 16.5 luma) and why widening R1 with the mean re-paired moved two lumas.
           The WORLD already solves this differently, and in the direction this takes: a wall face's
           light is `(max(lit,litFront*.85)*fall + AMB + WALLB) * (side === 1 ? 0.78 : 1)`
           (js/40_render.js:2372) - the orientation multiplies the ambient too, which is exactly why two
           wall orientations read apart in a pitch-dark cell and two prop faces cannot. A prop now pays
           the same tax, centred: `aw = 1 + PROP_R1*(d - PROP_DMEAN)`. PROP_DMEAN is the mean of d over
           the faces a box actually PUTS ON SCREEN - the two vertical families weighted by their pixels
           and the top by its much smaller share - which is 0.45, measured, not #373's 0.567, which was
           the mean over the three face FAMILIES unweighted. Centring there makes the term average 1
           over what the eye receives, so no albedo is taken back and the hazard drum keeps its value:
           `exposure`'s four seeded medians (74 / 69 / 67 / 92) are UNCHANGED in the same run, which is
           the mean-hold control, and the first cut at 0.567 showed why it matters - it sat 0.7-1.2 luma
           under those medians and under three of the four spawn seats, a dimming, not a re-light.
           PROP_R1 is the spread: 1.1 takes the crate's two visible faces from rel 0.70 to rel 1.27 and
           the barrel's from 0.80 to 1.23 in the `props` probe's own face rows.
           The muzzle flash stays OUTSIDE the form term on purpose: it is a light AT the eye, so every
           face of a solid receives it equally and an orientation term on it would darken the flank that
           geometry happens not to favour. Bodies and the view model keep the shipped line untouched -
           #407 prices the body's ramp against its own field and #376 owns the gun. */
        const aw = (pl ? 1 + PROP_R1 * (d - pdm) : 1) * poolK;
        const lw = pl ? aw : sh;
        lr = (AMB * aw + li * lt[0] * lw + fk * (FC[0] / 255)) * hz;
        lg = (AMB * aw + li * lt[1] * lw + fk * (FC[1] / 255)) * hz;
        lb = (AMB * aw + li * lt[2] * lw + fk * (FC[2] / 255)) * hz;
        if (DIM) { lr *= 1 - DIM; lg *= 1 - DIM; lb *= 1 - DIM; }   // the portal's shut-and-dimmed term
        /* #371: the fold is a bound on the PRODUCT (albedo x light), not on the light, so it rides where
           the product is finished and the light-exempt branch has already been taken round. PKN is a
           module register for the same reason CR is: tri() reads registers, not the argument list. */
        PKN = pl ? 1 : 0;
        if (TINT) { lr *= TINT[0]; lg *= TINT[1]; lb *= TINT[2]; }
        if (FLR > lr) lr = FLR;
        if (FLR > lg) lg = FLR;
        if (FLR > lb) lb = FLR;
      }
      /* #407 half three: the PAINT arm. BODYPAINT = 0 replaces this texel with BPAINT_RGB and NOTHING
         else - lr/lg/lb above, the haze and the fog colour below stay exactly as shipped - so a render
         of the SAME coverage pixels with the background's own delivered colour as the albedo says in
         luma how much of a distance row's residual is paint and how much is the light path. The VIEW
         MODEL keeps its texel either way (#376 owns the gun); emissive pixels are already light-exempt
         and take no albedo. tools/view.js contrast's distance rows are the only caller. */
      let packed = PD[i0 * 6 + 3] << 16 | PD[i0 * 6 + 4] << 8 | PD[i0 * 6 + 5];
      if (!BODYPAINT && !MDL) packed = BPAINT_RGB;
      else if (bhr !== 1 || bhg !== 1 || bhb !== 1) {
        /* #611: the counter-pigment, on the albedo and before the light ever touches it. Clamped to
           the texel's own 0..255 so a saturated room cannot push a channel out of the buffer. */
        const par = (packed >> 16 & 255) * bhr, pag = (packed >> 8 & 255) * bhg, pab = (packed & 255) * bhb;
        packed = (par > 255 ? 255 : par | 0) << 16 | (pag > 255 ? 255 : pag | 0) << 8 | (pab > 255 ? 255 : pab | 0);
      }
      let r = (packed >> 16 & 255) * lr + FOGC[0] * fog;
      let g = (packed >> 8 & 255) * lg + FOGC[1] * fog;
      let b = (packed & 255) * lb + FOGC[2] * fog;
      if (RIMK) {
        // grazing faces take the rim: |N.V| -> 0 is by definition a face seen edge-on, which is the
        // silhouette of a convex part, so the band is angle-correct without a distance field
        const q = RIMK * (1 - Math.min(1, vd / Math.max(1e-6, Math.hypot(evx, evy, evz))));
        r += RIMC[0] * q; g += RIMC[1] * q; b += RIMC[2] * q;
      }
      /* Per triangle: the torso's own coord set, gated by the grazing band. TK is a module register
         like CR, so it MUST be zeroed on every triangle that is not torso geometry - a stale TK would
         paint the seam onto the leg that follows the chest in emit order. */
      /* Per triangle: the torso's own coord set, gated by the grazing band. TK is a module register
         like CR, so it MUST be zeroed on every triangle that is not torso geometry - a stale TK would
         paint the seam onto the leg that follows the chest in emit order. A rig's triangles are TWO
         classes (#562 + #587), so which class's constants apply is read per vertex off `HD` - the region
         the part was authored under - and nothing else about this block changes: same term, same gate,
         same registers. */
      if (TAMP || TAMPH) {
        const sa = ST[i0], sb = ST[i1], sz = ST[i2];
        const hh = HD[i0], amp = hh ? TAMPH : TAMP;
        if (amp && (sa !== 0 || sb !== 0 || sz !== 0)) {
          const q = 1 - Math.min(1, vd / Math.max(1e-6, Math.hypot(evx, evy, evz)));
          TK = amp * (TF + (1 - TF) * q);
          const tcy = hh ? TCYH : TCYC;
          TQ0 = sa * tcy; TQ1 = sb * tcy; TQ2 = sz * tcy;
          /* #983 TAKE TWO: THE SEAM'S OWN PERIOD, MEASURED ON THIS FACE. `TAMP` above is priced at the
             DRAW centre (`TPR`), so it is what a face turned SQUARE at that depth is owed; TS_SLOPE holds
             the luma-per-pixel that price buys. A face turned away from the eye has the SAME authored
             swing arriving in FEWER pixels, and `TS_SLOPE * TPR / fpr` of it is not texture but crumple -
             the torn sheet this issue files at the frame edge. So ask the face: `fpr` is one seam period
             in screen pixels, read off the three projected corners and their own torso coords (`TQ`, in
             periods), by the plane through them: period = |triangle area term| / |screen gradient of the
             coord|. Then apply the ceiling the draw already obeys, `TS_SLOPE * fpr * 0.25` - TS_SLOPE, no
             new constant, and a CEILING only, never a boost. Where the face's own period is at least the
             draw priced, the ceiling sits above the shipped amplitude and the byte is the shipped byte:
             the centred frame is identical by construction. Where it collapses, the swing is capped, which
             is a coarsening of the zero-mean seam and so holds the face's mean - which is why this term and
             not the key ramp is the one a per-face gate may touch (see the note at `sh`).
               One currency by construction: `fpr` and `TPR` are both screen px per period, one read off
             this face's own corners and one off the draw's centre. The first take of this fix compared the
             face's projected WIDTH to `TPR` - different quantities, and torso faces are one to three
             periods wide - so it engaged on bodies standing dead centre and deleted ~70% of the torso
             gradient (`contrast` cam 0/1/2 1.60/1.72/1.78 -> 0.47/0.52/0.55, 6 FAILURES). That is the row
             this comment is written for. `FGON` is the probe's A/B the way #985's `setCullBack` is: true in
             play, false only inside the row that has to show the ceiling failing, and the geometry question
             is still answered with the arm off so the census can bill the pixels it was supposed to coarsen
             (`FPU`). A face whose coord is flat in projection has no detail to give up; a face straddling
             the near plane is beside the eye, where projection stops meaning width, and is left alone. */
          if (FEG && CY[0] >= NEAR && CY[1] >= NEAR && CY[2] >= NEAR) {
            if (FCS) FCS.faces++;
            const iz0 = 1 / CY[0], iz1 = 1 / CY[1], iz2 = 1 / CY[2];
            const hx2 = BW * 0.5;
            const e1x = hx2 * (CX[1] * iz1 - CX[0] * iz0), e1y = BH * ((eyeZ - CZ[1]) * iz1 - (eyeZ - CZ[0]) * iz0);
            const e2x = hx2 * (CX[2] * iz2 - CX[0] * iz0), e2y = BH * ((eyeZ - CZ[2]) * iz2 - (eyeZ - CZ[0]) * iz0);
            const du1 = TQ1 - TQ0, du2 = TQ2 - TQ0;
            const det = e1x * e2y - e1y * e2x;
            const nx = du1 * e2y - du2 * e1y, ny = du2 * e1x - du1 * e2x;
            const gl = Math.hypot(nx, ny);
            if (det !== 0 && gl > 1e-9) {
              const cap = TS_SLOPE * 0.25 * (det < 0 ? -det : det) / gl;    // TS_SLOPE fpr / 4, px per period
              if (TK > cap) {
                if (FCS) FCS.engaged++;
                if (FGON) TK = cap; else FPU = true;                         // the revert arm leaves the byte shipped
              }
            }
          }
        } else TK = 0;
      } else TK = 0;
      if (PKN) { r = pkneeling(r); g = pkneeling(g); b = pkneeling(b); }
      CR = r > 255 ? 255 : r | 0; CG = g > 255 ? 255 : g | 0; CB = b > 255 ? 255 : b | 0;
      // the hit flash the billboard applied per pixel is per triangle here: a flat-shaded face has
      // one colour, so the same 0.72 pull toward white after fog lands in the three registers
      if (FLASH) { CR = (CR + (250 - CR) * 0.72) | 0; CG = (CG + (242 - CG) * 0.72) | 0; CB = (CB + (236 - CB) * 0.72) | 0; }
      const px0 = FCS ? pxFilled : 0;                // #983 census: pixels THIS face delivers, read once per face
      tri();
      if (FPU) FCS.pxUng += pxFilled - px0;
    }
    /* #611 THE MEASURED STEP, and the push it owes. `own` is the pixels this draw took over - the ones
       whose DEPTH came down - which is his silhouette as the frame actually received it, not an estimate
       of one. Over those pixels `dl` is what he delivered and `bl` is the colour of the surface that was
       behind him at the same coordinates before he was drawn: the pair the issue's table is written in,
       read in the frame rather than modelled. The push then pays the shortfall in the same currency the
       row charges it in - a grey scale on (pixel - wash), so `texel * light` is what is scaled, the wash
       is added back once (#458), and no light term is touched (#407). He is put FG_PUSH luma away from
       the surface behind him ON THE SIDE HE ALREADY SITS, which is the direction of the least move and
       the reason the #407 distance rows cannot be pulled past their ceiling by this: a draw that already
       separates by FG_PUSH or more pays nothing at all, and the rail FG_MAX still caps any one draw. The
       24-pixel floor is the vacuity gate - a mean over a handful of pixels a lip is leaving him is not a
       measurement, so the term stays inert instead of inventing a step. */
    /* The draw itself pays nothing. It records which pixels it took over - index, the colour that was
       behind each, the depth it wrote - and the step is bought at the END of the object pass by fgPay,
       over the pixels the frame actually kept. See the #611 note on FGREC/FGPEND above: measuring at the
       end of his own draw fits a mean over pixels a nearer crate then paints over, which is the whole of
       the L0 roll-6 shortfall. */
    if (fgW) {
      const rec = fgTake();
      rec.busy = 1; rec.n = 0; rec.fog = fgFog;
      rec.deck = fgDeckV > 0 ? 1 : 0; rec.dk = fgDeckV; rec.own = 0;
      let ownV = 0;                                     // #695: its own delivered luma, AT THE DRAW
      for (let y = 0; y < fgH; y++) {
        const row = (fgY0 + y) * BW + fgX0, base = y * fgW;
        for (let x = 0; x < fgW; x++) {
          const off = row + x, zWas = BGDEPTH[base + x];
          if (!(zbuf[off] < zWas)) continue;            // he did not take this pixel over
          if (rec.n >= FGMAXPX) break;
          if (rec.n === rec.idx.length) fgGrow(rec);
          rec.idx[rec.n] = off; rec.col[rec.n] = BGSAVE[base + x]; rec.d[rec.n] = zbuf[off]; rec.n++;
          if (rec.deck) {
            const q = px[off];
            ownV += LUMW[0] * (q & 255) + LUMW[1] * (q >> 8 & 255) + LUMW[2] * (q >> 16 & 255);
          }
        }
      }
      if (rec.deck && rec.n) rec.own = ownV / rec.n;
      if (rec.n) FGPEND.push(rec); else rec.busy = 0;
    }
    if (ZSAVE) { zbuf = ZSAVE; ZSAVE = null; VMASK = false; }
  }

  return {
    draw,
    endFrame: fgFlush,           // #611: pay the figure-ground step once the object pass is composed
    stats: () => ({ tris, pxFilled, trisCulled, poseEntries: POSE.size, poseMB: +(poseBytes / 1048576).toFixed(2), poseMade, capMB: PCAP / 1048576,
      wGeo: WEPO.size, wMiss: wStat[0], wHit: wStat[1], wMB: +(wBytes / 1048576).toFixed(3), wQ: WQK, wCap: WPCAP }),
    reset: () => { tris = 0; pxFilled = 0; trisCulled = 0; },
    setCache: v => { CACHE = !!v; POSE.clear(); poseBytes = 0; poseMade = 0; return CACHE; },
    /* #985 probe-only: the facing census and the backface cull. `setCensus(true)` allocates the
       counters and returns them; `census()` reads them (null in play); `reset()` zeroes them. Both
       counters and cull are keyed on BODY, so a prop or the rig cannot enter the split. */
    setCensus: v => { CEN = v ? newCen() : null; return !!v; },
    census: () => CEN,
    /* #983 probe-only, and the same shape: `setFaceGate(false)` is the arm with the ceiling OFF (the bytes
       of the head before this fix), `setFaceCensus(true)` counts the body faces that carry a seam term, how
       many of them arrived with more luma-per-pixel than their OWN projected period pays for, and the pixels
       those faces delivered while the arm left them ungated. Both are keyed on BODY, so no prop or the rig
       enters the split, and nothing in play reads either register. */
    setFaceGate: v => { FGON = !!v; return FGON; },
    setFaceCensus: v => { FCS = v ? newFcs() : null; return !!v; },
    faceCensus: () => FCS,
    /* #983 probe-only, setFaceGate's shape for the half-on reject: setEdgeReject(false) is the arm of the
       build BEFORE the clause - it computes the same test and does not act on it - and setEdgeCensus(true)
       counts the BODY draws that reached it and how many it refused. Neither register is read in play. */
    setEdgeReject: v => { ERJ = !!v; return ERJ; },
    setEdgeCensus: v => { ECS = v ? newEcs() : null; return !!v; },
    edgeCensus: () => ECS,
    setCullBack: v => { BFC = !!v; return BFC; },
    /* #983 probe-only, `setFaceGate`'s shape: `setRayDepth(true)` is the arm with the ray-length factor in
       the body's depth compare - the build the last three cycles were asked to ship - and `setRayCensus(true)`
       counts what it would take. Both read only BODY draws; props, the orb and the view model never enter. */
    setRayDepth: v => { RDT = !!v; return RDT; },
    setRayCensus: v => { RDC = v ? newRdc() : null; return !!v; },
    rayCensus: () => RDC,
    setWRaw: v => { WRAW = !!v; return WRAW; },          // probe-only (#186): make the key serve nothing
    setHands: v => { VHANDS = !!v; WEPO.clear(); wBytes = 0; return VHANDS; },
    /* probe-only (#587): emit the gun without its ROUND parts (every tube under `wg`). Same shape as
       `setHands`, same cache rule: the key is the pose, so the toggle takes the cache with it or the
       A/B serves the other arm's vertices and measures nothing. */
    setRounds: v => { WROUND = !!v; WEPO.clear(); wBytes = 0; return WROUND; },   // probe-only (#499): emit the gun without its hands. THE CACHE GOES WITH THE SWITCH: geometry is keyed by pose alone, so a toggle that left WEPO filled would serve the OTHER arm's vertices and the A/B would measure nothing.
    trisFor: k => model(k || 'grunt').tris,
    // #78's readout: which kinds carry something, and how many sides the limbs get at the tier the page
    // is on. Both exist so a probe row can gate the detail instead of a screenshot describing it.
    heldKinds: () => Object.keys(SPEC).filter(k => SPEC[k].gun),
    limbSides: () => segLimbs(),
    foot: k => FOOT[k] || 0,
    top: k => TOP[k] || 0,          // #833: the drawn top, in the same normalised units as `foot`
    vertsFor: k => model(k || 'grunt').nV,
    /* the view model's geometry: rebuilt per frame, never cached, and the numbers the probes need */
    weapon: (k, st) => weaponGeo(k, st),
    /* #186: the state the key's geometry is built at. The key and the build are the same function of the
       pose, and view.js's identity row asserts that from the outside against `weaponRaw`. */
    wQuant: st => wState(st),
    /* probe-only (#186): the builder with NO quantum applied, so a probe can measure the displacement the
       quantum is paid with instead of taking the arithmetic on faith. Nothing in the draw path calls this. */
    weaponRaw: (k, st) => { const b = VMGEO[k](wBuilder(k), st || {}); return { p: b.p, nV: b.p.length / 6 }; },
    muzzleFor: k => VMUZZLE[k],
    maxVerts: MAXV,
    /* the rest model's own extent in body space: its height span and its radius in plan. This is what
       lets a height claim about `scale` test the CONVENTION instead of the art, because a solid does not
       project to BH*span/t at its centre - its near edge is nearer than its centre, which is a thing a
       flat quad never had to say. Throws on an unauthored kind, like everything else here. */
    /* The band a body leaves to the neck, in fractions of body height, plus the tube's widest radius:
       [torso top face, head box bottom face, radius]. These are the numbers emit() builds the tube
       between, published so tools/view.js #80 measures the band the geometry paints instead of
       re-deriving its own. The third number is the window's half-width: the head box's own half-width,
       which contains the tube, the head's underside and the shoulders' top face but not the arms. */
    neckBand: k => { const s = SPEC[k] || SPEC.grunt; return [s.sh + s.headR * SHOULDER_LIFT, neckTop(s), s.headR * HEAD_HW, neckR(s)]; },   // [bandLo, bandHi, plan window, AUTHORED tube half-width] - the 4th lets a probe measure the tube the mesh wrote rather than the envelope that paints over it (#80)
    spanFor: k => {
      const m = model(k);
      if (!m.span) {
        let y0 = 1e9, y1 = -1e9, r = 0;
        for (let i = 0; i < m.nV; i++) {
          const x = m.p[i * 6], y = m.p[i * 6 + 1], z = m.p[i * 6 + 2];
          if (y < y0) y0 = y; if (y > y1) y1 = y;
          const d = Math.hypot(x, z); if (d > r) r = d;
        }
        m.span = { y0: y0, y1: y1, r: r };
      }
      return m.span;
    },
    PB,
    SPEC,
    DIEV,
    /* The pose the DRAW would produce, for tools/view.js `anim` (#274): the same bucketOf + poseOf
       the draw site goes through, so a row that reads this measures the vertex set an enemy is
       actually rasterized from - not a re-derivation of it. poseVerts returns a copy (a caller that
       wrote to it would otherwise poison the table); poseBucket returns {ph,mv,atk,die,dv}, the
       bucket indices that entry is keyed by. Both take the same options object as draw(). */
    poseVerts: o => poseOf(model(o.kind || 'grunt'), o).slice(),
    poseBucket: o => { const b = bucketOf(o); return { ph: b.ph, mv: b.mv, atk: b.ab, die: b.db, dv: b.dv }; },
  };
})();
