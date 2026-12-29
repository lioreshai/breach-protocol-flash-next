'use strict';
/* ==================================================================
   00_core.js — utils, canvases, state, synthesized audio
   ================================================================== */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
// frame-rate independent approach to a target: the house damping idiom, named once
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const rndi = n => (Math.random() * n) | 0;
const pick = a => a[(Math.random() * a.length) | 0];
const pack = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const dist2 = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };

/* ---------------- canvases ---------------- */
const cv = document.getElementById('screen');
const ctx = cv.getContext('2d');
let DPR = 1, DW = 0, DH = 0;
const bufCv = document.createElement('canvas');
const bufCtx = bufCv.getContext('2d', { alpha: false });
let BW = 0, BH = 0, imgBuf = null, px = null, zbuf = null;
/* COV = an OPT-IN coverage mask for the geometry pass: null in play, so no draw site reads it.
   A probe sets it to a Uint8Array(BW*BH); renderWorld clears it once per frame and the mesh and
   billboard write sites stamp the pixels they paint with who painted them LAST (1 = a body's own
   draw, 0 = anything else). tools/view.js contrast is the only caller. */
let COV = null;

/* SURF = an OPT-IN per-pixel SURFACE id, stamped at draw time: null in play, so no draw site reads
   it and the shipped frame pays nothing. A probe sets it to a Uint8Array(BW * BH) and the renderer
   writes the class of the surface each pixel shows: 0 = not a ground surface (a wall face, a riser,
   a prop, a body, the view model, the horizon row), 1 = the FLOOR half of the ground pass, 2 = the
   CEILING half of it. The ground pass stamps a whole row at once because the class is a ROW
   constant there (`isF`, the same test that picks `ceilTex` and adds `CEILB`); the wall face span and
   the sprite/mesh blitters stamp 0 where they win a pixel, which is the same last-writer-wins rule
   COV already uses. THE RULE FOR AN OBJECT: anything that is drawn IN FRONT of a surface - a wall
   face, a riser, a prop, a body, the view model, a hung fitting's rod (`drawCeilPanes`) - stamps 0,
   so a fitting counts as an object in the room and NOT as the ceiling it hangs from; only the two
   halves of the ground pass, which ARE the surfaces, stamp 1 and 2. tools/view.js surface is the
   only caller: it is how that census asks "which
   pixels are ceiling" WITHOUT a light A/B, so a change to any ceiling light term cannot move the
   population the census grades (#546). */
let SURF = null;

/* #407: BODYDIST arms the SECOND camera-distance attenuation of the lamp field on bodies and props.
   Default 1 = OFF, the field is taken whole at the body's own cell, which is what a wall column and a
   ground pixel already do (`li = lm[cIdx]`, no distance term). 0 = the pre-#407 term comes back,
   `lm * exp(-distance * 0.14)`, in BOTH copies that ever carried it - js/13_mesh.js's triangle shading
   and js/40_render.js's billboard - so the A/B is one `DEV.set('bodydist', 0)` and the distance rows
   in tools/view.js contrast can be seen to fail.
   It lives HERE rather than in either renderer because the two copies must read ONE value (js/13_mesh.js
   loads before js/40_render.js in numeric order, so a module-scope register in either file would leave
   the other reading a different binding - the two-copies trap AGENTS.md names), and because 90_dev.js's
   set() assigns to it by name. */
var BODYDIST = 1;

/* #407 half two: BODYSHADE arms WHAT the mesh path's Lambert ramp does to the lamp field.
   The field is DIRECTIONLESS: splatLight (js/20_level.js) spreads every lamp over a disc and a ground
   pixel takes the result FLAT, `lr = baseRow + li*lt`, with no N*L anywhere (js/40_render.js:1043). The
   mesh path multiplies that same flat field by `sh = R0 + R1*(N*KEY)` (js/13_mesh.js:1229), so the ramp
   is not only a SHAPE term - it is also a SCALE on light that has no direction to modulate. Its mean
   over its own domain is R0 + R1/2, which on an ENEMY is 0.30 + 0.85/2 = 0.725 (js/13_mesh.js:1097
   carries that pair as the sprite curvature term's own history), and a face turned off the key keeps R0
   alone - 30% of a field the wall behind it keeps whole. That is the half #415 did not pay and the
   distance rows in tools/view.js contrast have been reporting as an unpriced residual ever since: a
   body in its OWN lit cell, 8-16 m out, still lands 20-39 luma under its own background.
   1 (shipped, #922) = the ramp CENTRED ON THE FIELD instead of on zero, `sh = 1 + R1*(d - 0.5)`, whose
       mean over the ramp's domain d in [0,1] is exactly 1 - so the field reaches a body whole in the
       average while the lit/shaded SPREAD stays the R1 #371 measured. Same constant, so it re-centres a
       kind's faces instead of dimming it. What the PIXELS average is the face distribution's business,
       and the row measures that rather than asserting this sentence: the mean of `d` over the faces a
       body KEEPS is 0.43 at 4-6 m and 0.69 at 8 m, so there is no per-kind constant that is neutral at
       every range and this term is deliberately neutral over the DOMAIN instead.
   0 = the field MULTIPLIED by the ramp, `sh = R0 + R1*d`, mean R0 + R1/2 = 0.725 - the form #407
       priced and #922 shipped out. The polarity is the opposite of what it was before #922 landed, so
       read the row, not this sentence, for which half of the field the term still owes: the arm is DOWN
       when the centring is in force and the row goes red if the two renders agree.
   Why it is not #371's `PROP_DMEAN`: a box's face mix never changes with range and a body's does, so a
   single authored centre has no value to sit at. That is the last report's own measurement, and it is
   why this centres on 0.5 rather than hunting a constant.
   ONE read site, and the view model (`MDL`) is excluded by that site: #376 owns the gun's shading and
   this issue is about bodies IN the world. There is also no billboard copy to keep in step, unlike
   BODYDIST - drawBillboard has no N*L term at all, its `ramp` is a vertical gradient
   (js/40_render.js:2291) - which is worth stating out loud next to AGENTS.md's two-copies rule. */
var BODYSHADE = 1;

/* #407 half three: BODYPAINT arms WHAT albedo a body or prop wears, so the distance rows can split
   their own residual into PAINT and SHADING instead of calling it "material".
   After #415 took the second distance falloff out and BODYSHADE priced the shape ramp's second job, the
   8 m / 16 m rows still sit 20-43 luma under the surface directly behind them at seats whose body cell
   and background cell carry the SAME lamp field - so neither #199's coverage nor the falloff reaches
   them, and the rows have been printing that remainder as one undivided number. It has two candidates:
   the body's PAINT (its texel albedo against the albedo of the wall it stands in front of) and its
   SHADING (every light term the mesh applies to that albedo). Only one render can separate them: give
   the body the background's own delivered colour AS its albedo and render the same coverage pixels.
   Whatever gap survives equal paint is arithmetic the light path owes, and whatever the equalisation
   buys was paint. The two parts add back to the row's own gap exactly.
   1 (shipped) = the mesh takes the texel from its own palette. That is main, byte for byte; this
       register moves no pixel until a row asks.
   0 = the mesh takes BPAINT_RGB instead of its texel for every non-emissive, non-view-model pixel,
       keeping every light term - field, ramp, haze, tint, ambient, dim - exactly as shipped.
   ONE read site, js/13_mesh.js's triangle loop, and it excludes the view model (`MDL`) for the same
   reason BODYSHADE does: #376 owns the gun. There is no billboard copy - the distance rows measure an
   ENEMY, and enemies are `mesh: true` (js/40_render.js:412), so drawBillboard's texture fetch is not on
   the path these rows read. If a later row puts a PROP's billboard on the bar, that fetch is the second
   copy AGENTS.md's two-copies rule would then be about. */
/* #407 half four: BODYHAZE arms the MULTIPLICATIVE haze on a body's own light - the term that survived
   after #415 took the field falloff out, and the one the distance rows kept printing as "the light path
   owes 37-44 luma" once #445 priced the ramp and #455 ruled out albedo.
   Every WORLD surface composes its pixel as `texel * light + FOGC * fog`: the wash is ADDED, never
   multiplied over the light (js/40_render.js:1349 ground, :2183 wall, :2397 billboard). The `* inv`
   multiply survives there only on a texel that is LIGHT-EXEMPT - an emissive face or a `self:true`
   sprite, which has no scene light to fade (:1348, :2153, :2396). The mesh's ordinary branch was the one
   place in the renderer that multiplied a LIT surface by `inv = 1 - fogAt(dc)` before the albedo ever
   saw it, so a body paid the wash twice - once as a scale on its light and once as the add - while the
   wall two metres behind it paid it once. visAt is 0.647 at 8 m and 0.304 at 16 m, so the second charge
   took 35% of a body's light at 8 m and 70% of it at 16 m, and that is the whole 43 luma the L0 16 m row
   reports: the wall behind is the SAME lamp field, lit once.
   0 (shipped) = a body's light is not scaled by the haze; the wash is added, exactly as the world adds
       it. Distance is still paid here - by that same wash, by the baked field's own falloff, and by the
       fill term - it is only no longer booked twice on one surface.
   1 = the pre-fix form, `light * (1 - fogAt(dc))` plus the wash, kept as the A/B so the distance rows in
       tools/view.js contrast can be seen to fail. ONE read site: the billboard copy never had this
       multiply (js/40_render.js:2360 builds `rlr = lr * ramp` and :2397 adds the wash), which is why
       this arm - like BODYSHADE - needs no second copy, unlike BODYDIST. The view model reads it too:
       it is 0.5 m from the lens, where visAt is 0.99 and the term is worth under one luma, and #376
       owns the gun's shading - which that register, not this one, is the A/B for. */
var BODYHAZE = 0;

var BODYPAINT = 1;
// the packed 0xRRGGBB albedo BODYPAINT=0 wears; read ONLY while the arm is down, so its value is inert
var BPAINT_RGB = 0xffffff;

/* #611: BODYHUE arms WHERE the body's paint sits in hue once the room's own cast is taken out of it.
   The palette in js/13_mesh.js (SKIN/DARK/CLOTH) is ONE fixed triple per kind and the room's lamp tint
   multiplies over it in the pixel body, so an enemy's delivered hue is his kind's hue PLUS the dealt
   room's hue. In a room whose hue is far from the kind's he separates for free; in a room whose hue is
   close he is the wall's colour family and arrives a beat late. Separation is being dealt by the sector
   roll instead of authored, and 8-16 m is where combat is fought.
   The fix is on the MATERIAL, which is what the paint arm of contrast already says it is: the body's
   paint is mixed with the complementary of the cast falling on it, so what survives the room is his own
   pigment rather than the room's. `lt` is the cell's own normalised tint (mean ~1); pushing each
   channel by `K*(mean - channel)` cancels the first-order cast at K=1, and the push is zero-mean in the
   three MULTIPLIERS, so no frame mean is bought or returned and no room was relit. It is NOT a luma budget
   on the body's own pixels: Rec.601 weights green at 0.587, so taking a green cast out of a red-violet room
   lifts the luma of the pixels it touches (measured on the ABATOIR dealt seats, 40.4 -> 46.0 at cam0 and
   43.8 -> 51.1 at cam2, both in the useful direction - he was darker than the wall behind him). Read it as
   a hue move at a frame mean and a value step on his own silhouette.
   1 (shipped) = the body's own palette reaches the eye; the room's cast is cancelled in his paint.
   0 = the pre-fix form, the room's tint multiplying a fixed albedo, kept as the A/B the separation
       rows are meant to be seen failing.
   ONE read site, js/13_mesh.js's triangle loop, gated with BODYPAINT so the paint arm keeps meaning
   "the body's own material": with the arm down the body wears the BACKGROUND's delivered colour and
   this term is off, because the counter-pigment is part of what he is made of, not of how he is lit.
   It never runs on the view model (#376 owns the gun) or on a prop (#371 owns prop paint), and there is
   no billboard copy - enemies are `mesh: true` (js/40_render.js:592), which is the same one-copy
   argument BODYSHADE and BODYHAZE make. */
var BODYHUE = 1;

/* #611: BODYFG arms the VALUE half of the same counter-pigment, for the half #615 left alone. The hue
   push above takes the room's HUE out of his paint and the colour axis now clears everywhere (30.5-128.7
   at the four arrival seats against a bar of 20, tools/view.js contrast). The value axis did not: the
   step between his silhouette and the surface directly behind it ranges from 0.4 to 16 luma over twelve
   deals of the same level, and the low deals are where he arrives a beat late.
   Why no constant can close it, measured four ways: his delivered value tracks the lamp field at HIS OWN
   cell (r=0.71) and the wall ten metres behind him does not (r=0.34), so the step is a difference between
   two surfaces lit by two different cells' fields and a fixed albedo is on only one side of that
   subtraction. Every uniform law therefore slides the whole distribution and moves BOTH failure ends at
   once: a 0.72x palette put one deal at 0.0 and three green #407 rows at -26/-40/-26, and a luma-neutral
   version of the hue push moved the far edge up and the near edge down.
   So the term is CONDITIONAL and keyed on the framed surface: per DRAW it reads a few delivered pixels
   inside his own projected box that the depth buffer says are BEHIND him (that is the surface the eye
   compares him to), predicts his own delivered mean with the arithmetic the pixel body actually runs
   (texel mean x (AMB + field x tint x ramp) + the wash), and if that prediction puts him inside the
   4-luma floor of that surface, pushes his paint away from it - on the side he already sits - to 6 luma
   under, or to the bare 4 over if he already sits brighter, so no body ends more than the floor brighter
   than his background. Where he already separates the term is inert, which is what keeps the 21-29 luma
   #407 rows exactly where they are: it fires only inside the floor.
   The push is a uniform grey scale on the albedo, so it moves his VALUE and cannot touch the hue/chroma
   axis - the opponent coordinates the separation row reads are scale-invariant. It is ALBEDO, not light:
   it rides the same three multipliers as the counter-pigment and so is off with the BODYPAINT arm down,
   it adds no second multiplier to the lamp field (#407 forbade one), and there is no billboard, prop or
   view-model copy - the same one-read-site argument BODYHUE, BODYSHADE and BODYHAZE make.
   1 (shipped) = the conditional push runs. 0 = the form before this increment: his value is whatever the
       multiply leaves, which is what the near-zero deals in the sweep are the A/B for. */
var BODYFG = 1;

/* #611: BODYFGC arms the COLOUR half of the same law, for the half the value half cannot reach. The two
   axes the eye separates a figure from its ground by are not interchangeable, and `tools/view.js
   contrast` gates on both: its value axis is a luma step and its colour axis is a distance in a
   luma-NORMALISED opponent plane, so it is scale-invariant - no brightness term, however generous, buys
   a unit of it. Measured on the deals the deployed page cuts
   (`SEP_SEEDBASE=60 SEP_SEEDSTEP=1013 node tools/view.js contrast`), RING TRANSPORT's worst deal of
   twelve sits at 27.9 of the 4-luma value bar and 19.5 of the 20 colour bar: separated in brightness,
   a quarter-unit from invisible in hue. That is a hostile whose visibility is still dealt by the sector
   roll, which is what this issue was filed for, and no amount of value pay touches it.
   The term reads the delivered pair at the pixels the frame kept - his mean and the surface behind him,
   in the row's own coordinates - and only when the step falls UNDER FG_CFLOOR moves him away from it along
   the line joining the two, with his mean luma HELD, so it spends no brightness and cannot unpay the value
   half or move the #407 distance rows. FG_CFLOOR (24) sits deliberately ABOVE the row's bar (20): a
   trigger at or under the bar could turn the row green by defining it, which is the reference-shaped trap
   #616 already paid for.
   It is ALBEDO, not light: a per-channel gain on (pixel - wash) at the one read site in js/13_mesh.js's
   figure-ground payment, so `texel * light` is what scales, the wash is charged once (#458), and no
   multiplier is added over the lamp field (#407). Off with the BODYPAINT arm down, so the paint arm keeps
   measuring paint against light; no billboard, prop or view-model copy - the argument BODYHUE makes - and
   a draw whose delivered pair already separates pays nothing at all.
   1 (shipped) = the conditional colour payment runs. 0 = the form before this increment, value paid and
       hue left to the room, which is the A/B the sweep's colour axis is read against. */
var BODYFGC = 1;

/* #695: PROPDECK arms the SECOND figure-ground law, the one a room is framed by. #611 gave the BODY a
   rule - he belongs a band away from the surface behind him - and nothing ever gave the FURNITURE one, so
   the brightest, most saturated paint in the game (the hazard chevron on a crate or a barrel, WFIX.STRIPE
   in js/10_assets.js) is spent on scenery while the hostile is the dull thing in the frame. What came back
   from `tools/view.js surface` is the worse half of that: 25 of 61 charged props across the four sectors
   sit a WHOLE 25-luma band BELOW the deck inside their own footprint, so a crate reads as a burnt-in hole
   in the floor rather than a solid with sides, and the eye has to find the box before it finds the man.
   Four constants and two bound levers for that were already implemented, measured and reverted here - a
   per-kind form centring, a lamp-metal albedo lift, a uniform prop-pool scale (PR #861, merged) and a
   footprint-light floor - and they all did the same thing: a lift sized by a LIGHT RATIO raises the props
   that already read at or above their deck as hard as the ones that read as holes, so the arm that empties
   the under-tail is the arm that reddens the gated +25 ceiling row (`PROP-SECTOR`). Measured at f509e12:
   opening the bound on the shipped scale sent three of four sectors into debt; the footprint-light floor
   took RING's `barrel@29.5,12.5` to +30 over its own deck.
   So the law has to be CONDITIONAL on the DELIVERED pair, exactly the shape `fgPay` ships for bodies: per
   prop draw, read the pixels the prop is about to cover, pay at the end of the object pass over the pixels
   the frame KEPT, and state the target BELOW that deck - which is what makes the +25 ceiling unreachable
   by construction instead of by a bound someone has to re-check every time a constant moves. A prop that
   already reads as a solid pays nothing at all, which is why this cannot make a room louder.
   1 (shipped) = the deck-relative floor runs on crates, barrels and lamp posts. 0 = the shipped-before-
   this-increment form, which is what `view.js surface` A/Bs the under-tail against. */
var PROPDECK = 1;

/* #922: BODYCFG is the figure-ground push's OWN arming - the register that says "the shipped light terms
   are at their shipped values, so reading DELIVERED pixels is safe". It replaces BODYSHADE in that test
   and in that test only.
   Why it has to be its own register: BODYSHADE selects WHICH shape ramp a body is drawn with, and until
   #922 the same value also stood the push down, because the push reads delivered pixels and an arm that
   changes delivered pixels would otherwise have its own delta measured and pushed back out. #922 shipped
   the centred ramp at BODYSHADE 1, which makes BODYSHADE=0 the ARM rather than the shipped state - so an
   A/B on the ramp silently disarmed the push as well, and one render of that pair is two terms. The
   figure-ground rows in tools/view.js contrast counted the leak as pixels moved OUTSIDE the body's own
   silhouette (56 at L2 16 m, 95 at L3 8 m): the push firing in one arm and not the other.
   It moves no pixel: in play every light term is at its shipped value, BODYCFG is 1, and the push is
   armed exactly as it was when the test read `BODYSHADE && BODYDIST && !BODYHAZE`. 0 is a probe-only arm
   that stands the push down WITHOUT touching any light term - which is what makes it the control for
   this register: arm up and arm down with no body in the frame must be the same bytes. */
var BODYCFG = 1;

/* ---------------- config ---------------- */
let FOGC = [9, 12, 20];   // per level: air has a colour
const LVL = 32;                       // light/fog buckets
const cfg = {
  plane: 0.72,      // camera plane => ~71.7 deg horizontal FOV
  eye: 0.5,         // standing eye height, in world units
  sens: 0.0021      // pointer-lock radians per mouse pixel
};

/* ---------------- global state ---------------- */
/* #361: grenades had no cap because they had no source - P.gren is written only as a default
   (js/00_core.js:58, resetRun) and decremented on a throw (js/30_entities.js:215) - so the restock needs
   a ceiling a pickup can refuse against, the way the ammo branch refuses to consume itself at full
   reserves. GREN_RESTOCK is the box size; a campaign now yields restocks instead of four and done. */
const GREN_CAP = 6, GREN_RESTOCK = 2;

const DIFFS = [
  { name: 'Recruit', dmg: 0.55, hp: 0.8, cnt: 0.8, droprate: 1.35 },
  { name: 'Marine', dmg: 1.0, hp: 1.0, cnt: 1.0, droprate: 1.0 },
  { name: 'Nightmare', dmg: 1.7, hp: 1.35, cnt: 1.35, droprate: 0.75 }
];
const S = {
  mode: 'title',      // title | play | pause | dead | win
  level: 0, diff: 1, loadout: 0, t: 0, dt: 0, fps: 0, frames: 0, fpsT: 0,
  locked: false, exitOpen: false, shake: 0, flash: 0, muzzle: 0, flashCol: [255, 90, 40],
  err: '', audioBroken: false, dmgDir: 0, dmgDirT: 0,
  hitMark: 0, headMark: 0, banner: '', bannerT: 0, showMap: true, revealed: 0, returnMark: null,
  sound: true, perf: false, runT: 0, gfx: 1, continueAvailable: false, returnTrip: null
};
const P = {
  x: 2.5, y: 2.5, ang: 0, pitch: 0, vx: 0, vy: 0,
  hp: 100, armor: 0, armorPolicy: 'AUTO', bankedKit: false, z: 0, vz: 0, air: false,     // z is the feet's ABSOLUTE altitude - floorAt(x, y) is what holds it up
  // The eye's knee after a landing (#634): seconds since touchdown (-1 = none) and the downward
  // speed the fall handed it. Both are read by eyeGive() and settle back to no offset at all.
  // The feet's own vertical speed while a step down is FOLLOWED rather than fallen (STEP_FOLLOW_A,
  // js/30_entities.js): it starts at rest, arrives at zero, and is handed to vz when a walked descent
  // runs out into a real drop, so the eye's vertical velocity is continuous across every descent (#634).
  dzV: 0,
  landT: -1, landV: 0,
  // The eye's climb after an auto-step UP (#765): how far BELOW the body the eye still is, and the
  // speed it is closing that gap at. The FEET must arrive on the tread in the crossing frame (an eased
  // body renders the player inside the floor), so the rise is handed to the eye instead and closed
  // with the same bounded acceleration the walked step DOWN uses. Both settle back to no offset.
  riseLag: 0, riseV: 0,
  crouch: 0, sprint: 0, stamina: 1, sprintLocked: false, bob: 0, bobPhase: 0, recoil: 0, lean: 0,
  // Boot-time defaults only: resetRun() derives these from WEAPONS, which is the
  // source of truth. The old literals here had drifted from the weapon caps.
  weapon: 0, carried: [0, 1, 2], mag: [12, 6, 34], reserve: [150, 66, 280], gren: 4, semiLock: false, vkMode: 'AUTO',
  fireT: 0, reloadT: 0, reloadPartial: false, swapT: 0, swapFrom: -1, meleeQueued: false, shoveQueued: false, ads: 0, hurtT: 0, kick: 0, deadT: 0,
  kills: 0, shots: 0, hits: 0, dmg: 0, stepT: 0, flashlight: false
};
const keys = Object.create(null);
const mouse = { down: false, rdown: false, dx: 0, dy: 0 };
// Touch mirrors the existing input state instead of creating a second player controller.
// Pointer IDs own each held control so releasing one finger cannot clear another finger's action.
const touchInput = {
  enabled: false, moveX: 0, moveY: 0, lookDX: 0, lookDY: 0,
  fire: false, aim: false, interact: false, pointers: Object.create(null)
};
const feed = [];
function banner(text, t = 2.6) { S.banner = text; S.bannerT = t; }
function killfeed(text, col) { feed.unshift({ text, col: col || '#ffcbb3', t: 3.4 }); if (feed.length > 6) feed.pop(); }

/* ==================================================================
   audio — everything synthesized, no assets
   ================================================================== */
const SND = {
  ac: null, master: null, musicGain: null, noiseBuf: null, music: null,
  init(ctx) {
    // A caller-supplied context is for tools/ci/assert.js audio, which renders through an
    // OfflineAudioContext: deterministic, needs no output device, and still real WebAudio semantics, so
    // a wrong node signature throws there exactly as it does in a browser. The game never passes one.
    if (ctx) this.ac = ctx;
    else if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(function () {}); return; }
    else {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ac = new AC(); } catch (e) { return; }
    }
    const comp = this.ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 6;
    this.master = this.ac.createGain(); this.master.gain.value = 0.85;
    this.master.connect(comp); comp.connect(this.ac.destination);
    this.musicGain = this.ac.createGain(); this.musicGain.gain.value = 0.0; this.musicGain.connect(this.master);
    const n = Math.floor(this.ac.sampleRate * 1.5), b = this.ac.createBuffer(1, n, this.ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
    if (!ctx) this.startAmbient();
  },
  // A context that was created before the first gesture stays suspended until
  // something resumes it; skipping every sound while suspended used to mean a
  // silently muted game, so nudge it awake and let the next call make noise.
  on() {
    if (!S.sound || !this.ac) return false;
    // An OfflineAudioContext reports 'suspended' until startRendering() drives it, and its sounds are
    // scheduled rather than played, so the autoplay gate does not apply to it.
    if (typeof OfflineAudioContext !== 'undefined' && this.ac instanceof OfflineAudioContext) return true;
    if (this.ac.state === 'suspended') { this.ac.resume().catch(function () {}); return false; }
    return this.ac.state === 'running';
  },
  t() { const c = this.ac.currentTime; return isFinite(c) ? Math.max(0, c) : 0; },
  // #157: callers pass a pan POSITION - panOf() returns Math.sin(), a number - and this used to hand it
  // straight to connect(), which threw "Overload resolution failed". The fault wrapper turns one throw
  // into silence for every sound for the rest of the page's life, so this is the whole bug.
  chain(node, pan) {
    if (typeof pan === 'number' && isFinite(pan) && Math.abs(pan) > 1e-4 && this.ac.createStereoPanner) {
      const p = this.ac.createStereoPanner();
      p.pan.value = clamp(pan, -0.9, 0.9);
      node.connect(p); p.connect(this.master);
      return;
    }
    node.connect(this.master);
  },
  burst(dur, f0, f1, q, gain, type, pan) {          // filtered noise
    if (!this.on()) return;
    const t = this.t(), s = this.ac.createBufferSource();
    s.buffer = this.noiseBuf; s.loop = true;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const bp = this.ac.createBiquadFilter(); bp.type = type || 'bandpass';
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    bp.Q.value = q;
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0008, t); g.gain.linearRampToValueAtTime(Math.max(0.0009, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(0.012, dur));
    s.connect(bp); bp.connect(g); this.chain(g, pan);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  },
  tone(type, f0, f1, dur, gain, pan, detune) {      // oscillator sweep
    if (!this.on()) return;
    const t = this.t(), o = this.ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    if (detune) o.detune.value = detune;
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0008, t); g.gain.linearRampToValueAtTime(Math.max(0.0009, gain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(0.012, dur));
    o.connect(g); this.chain(g, pan); o.start(t); o.stop(t + dur + 0.02);
  },
  shot(kind) {
    if (!this.on()) return;
    if (kind === 'pistol') { this.burst(0.14, 2600, 320, 0.7, 0.5); this.tone('square', 420, 90, 0.09, 0.16); }
    else if (kind === 'shotgun') { this.burst(0.30, 1700, 150, 0.5, 0.75); this.tone('sawtooth', 200, 55, 0.22, 0.3); }
    else if (kind === 'rifle') { this.burst(0.085, 3200, 700, 0.9, 0.4); this.tone('square', 620, 180, 0.05, 0.1); }
    else { this.burst(0.05, 1400, 900, 3, 0.18); }   // dry click
  },
  reload(stage) {
    if (stage === 0) this.burst(0.06, 900, 500, 4, 0.22);
    else this.burst(0.05, 1500, 2200, 6, 0.2), this.tone('square', 900, 1300, 0.04, 0.07);
  },
  impact(pan) { this.burst(0.08, 3000, 800, 1.6, 0.22, 'bandpass', pan); },
  flesh(pan) { this.burst(0.13, 800, 180, 1.1, 0.42, 'lowpass', pan); this.tone('sawtooth', 160, 60, 0.1, 0.12, pan); },
  gib(pan) { this.burst(0.26, 600, 90, 0.9, 0.55, 'lowpass', pan); },
  explosion(pan) {
    this.burst(0.75, 900, 60, 0.5, 0.95, 'lowpass', pan);
    this.tone('sine', 120, 26, 0.6, 0.55, pan);
    this.tone('sawtooth', 70, 30, 0.35, 0.2, pan);
  },
  growl(kind, pan) {
    if (kind === 'hound') this.tone('sawtooth', 700, 220, 0.28, 0.14, pan, 18);
    else if (kind === 'brute') { this.tone('sawtooth', 150, 52, 0.55, 0.26, pan, 24); this.burst(0.4, 400, 120, 0.8, 0.2, 'lowpass', pan); }
    else { this.tone('sawtooth', 330, 120, 0.34, 0.18, pan, 12); this.burst(0.3, 700, 200, 1.2, 0.14, 'bandpass', pan); }
  },
  enemyShot(pan) { this.tone('triangle', 900, 260, 0.16, 0.16, pan); this.burst(0.1, 1800, 500, 1.5, 0.12, 'bandpass', pan); },
  pain() { this.tone('sawtooth', 260, 120, 0.22, 0.26); this.burst(0.18, 700, 200, 1, 0.25, 'lowpass'); },
  death() { this.tone('sawtooth', 180, 40, 1.1, 0.4); this.burst(1.0, 500, 80, 0.7, 0.4, 'lowpass'); },
  pickup(kind) {
    if (kind === 'armor') { this.tone('square', 500, 1200, 0.16, 0.16); this.tone('sine', 900, 1800, 0.12, 0.08); }
    else { this.tone('square', 660, 1320, 0.1, 0.14); this.tone('sine', 1320, 1980, 0.09, 0.07); }
  },
  portal() { this.tone('sine', 200, 1400, 0.7, 0.2); this.burst(0.6, 400, 3000, 0.7, 0.14); },
  step() { this.burst(0.05, 380, 170, 1.2, 0.09, 'lowpass'); },
  ui(f) { this.tone('square', f || 700, (f || 700) * 1.6, 0.05, 0.07); },
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1046] : [392, 330, 262];
    if (!this.ac) return;
    notes.forEach((f, i) => setTimeout(() => { this.tone('square', f, f * 1.01, 0.34, 0.13); this.tone('sine', f / 2, f / 2, 0.4, 0.1); }, i * 130));
  },
  startAmbient() {
    // One drone bed and one tension-pulse chain per session. After an audio fault the
    // quarantine nulls ac, so the next startGame() built a SECOND context and called
    // this again: every fault leaked a permanent oscillator bed plus a tick chain that
    // re-arms itself forever.
    if (this.ambient) return;
    this.ambient = true;
    const ac = this.ac;
    // low drone bed
    const mk = (f, g) => {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 190; lp.Q.value = 3;
      const gn = ac.createGain(); gn.gain.value = g;
      o.connect(lp); lp.connect(gn); gn.connect(this.musicGain); o.start();
      const lfo = ac.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.05 + Math.random() * 0.08;
      const lg = ac.createGain(); lg.gain.value = g * 0.6;
      lfo.connect(lg); lg.connect(gn.gain); lfo.start();
    };
    mk(41, 0.30); mk(41.4, 0.18); mk(61.5, 0.10);
    const s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7;
    const gn = ac.createGain(); gn.gain.value = 0.03;
    s.connect(bp); bp.connect(gn); gn.connect(this.musicGain); s.start();
    // slow tension pulse
    const tick = () => {
      if (this.ac && S.mode === 'play') {
        const i = P.hp < LOW_HP ? 0.55 : 1.6;
        this.tone('sine', 55, 30, 0.22, P.hp < LOW_HP ? 0.16 : 0.07);
        setTimeout(tick, i * 1000);
      } else setTimeout(tick, 1400);
    };
    setTimeout(tick, 1200);
  }
};

/* An exception thrown from inside an AudioNode call must never reach the game
 * loop - before this, one bad audio parameter killed the frame between
 * update() and renderWorld(), so the simulation kept running while the screen
 * froze on the last good frame. Any audio failure now disables sound and the
 * game carries on. */
for (const k of Object.keys(SND)) {
  const f = SND[k];
  if (typeof f !== 'function' || k === 'init') continue;
  SND[k] = function () {
    try { return f.apply(this, arguments); }
    catch (e) {
      // Sound is broken, not muted: S.sound stays the user's preference so pressing
      // T cannot announce AUDIO ON over a closed context.
      if (!S.audioBroken) { S.audioBroken = true; noteError(e, 'audio disabled'); }
      if (SND.ac) { try { SND.ac.close(); } catch (e2) {} SND.ac = null; }
      return undefined;
    }
  };
}

/* Every catch in this project used to be silent, and S.err was written but read by
 * nothing, so a swallowed exception left no trace in the console or on screen. One
 * helper now records and reports; the frame loop paints it and the console sees it. */
// "About to die" in one place; it was 35 in three sites and 40 in two.
const LOW_HP = 35;
function noteError(e, where) {
  const msg = String((e && e.message) || e);
  const at = e && e.stack ? String(e.stack).split('\n')[1] : '';
  S.err = where + ': ' + msg + (at ? ' @ ' + at.trim() : '');
  if (typeof console !== 'undefined' && console.warn) console.warn('[' + where + ']', msg);
  return S.err;
}
