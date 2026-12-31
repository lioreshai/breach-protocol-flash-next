'use strict';
/* ==================================================================
   10_assets.js — every material, sprite and decal is painted at boot.
   Materials are painted per texel: an authoring pass writes albedo + a
   height field, then the baker derives normals, cavity occlusion and a
   sheen from it, so brick grooves and panel bevels are lit geometry, not
   painted-on stripes. Texel alpha 253 marks an emissive pixel.
   ================================================================== */

function hash2(x, y) {                     // deterministic 0..1 for integer ids
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function blurTile(S, w, h, r) {
  const o = new Float32Array(S.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = (x + i * r + w) % w, yy = (y + j * r + h) % h;
      const wt = i === 0 && j === 0 ? 3 : (i === 0 || j === 0 ? 2 : 1);
      s += S[yy * w + xx] * wt; n += wt;
    }
    o[y * w + x] = s / n;
  }
  return o;
}
const LKEY = (() => { const v = [-0.40, -0.52, 0.75], n = 1 / Math.hypot(v[0], v[1], v[2]); return [v[0] * n, v[1] * n, v[2] * n]; })();
const LHALF = (() => { const v = [LKEY[0], LKEY[1], LKEY[2] + 1], n = 1 / Math.hypot(v[0], v[1], v[2]); return [v[0] * n, v[1] * n, v[2] * n]; })();

function matTex(w, h, paint, opt) {
  opt = opt || {};
  const bump = opt.bump === undefined ? 1 : opt.bump;
  const amb = opt.amb === undefined ? 0.44 : opt.amb;
  const spec = opt.spec === undefined ? 0.10 : opt.spec;
  const specPow = opt.specPow || 26;
  const aoK = opt.ao === undefined ? 0.55 : opt.ao;
  const gr = opt.grain === undefined ? 9 : opt.grain;      // per-texel speckle amplitude
  /* #19 TAKE TWENTY-ONE: A PREFILTER ON THE RELIEF GRADIENT ITSELF, IN THE BAKE.
     `nx` has always been a RAW one-texel difference of the height field (the `Hm` tap below) while `ny`
     reads `blurTile(Hm, 1)`, and the per-texel speckle is folded INTO that height field (`hsh * gr *
     0.0035` in the paint loop above). So every texel of a ceiling carries an x-tilt computed against an
     UNFILTERED neighbour, and anything finer than one texel - the speckle first of all - is written into
     the sheet as a per-texel normal flip. That term is uncarriable by every level of the mip chain by
     construction, and a ground pixel whose footprint is a long thin strip down the column sweeps it into
     the fan of spokes this issue is named for: the BAKE states the alias and the fetch only reads it.
     `hR` gives the relief tap a band-limited field of its own, on BOTH axes, so no feature finer than
     `hR` texels reaches a normal at all and what the coarse mips inherit is structure, not alias. The
     cavity term (`B2 - Hm`) is deliberately left on the raw field: it is an occlusion average, not a
     gradient, and it carries no direction to alias along.
     OPT-IN, DEFAULT 0: walls, decks and props keep the shipped taps byte for byte, which is the
     level-scoped control on every frame this repaint re-keys. */
  const hR = opt.hR || 0;
  const tint = opt.tint || [1, 1, 1];
  /* #416: one albedo scalar per material, applied to the PAINTED albedo and to nothing else - not the
     height field, not an emissive texel (an emissive texel is exempt from scene light and is a light
     source, not a surface). matTex has always taken its albedo as literal constants, which is how 19
     tiles came to span 3.8x in mean luma with nothing bounding one against another: two rooms under the
     same lamp read as glaring tile or murky panel depending which face the generator drew. The band is
     asserted by `node tools/view.js matband`; scaling albedo keeps every tile's own hue and structure and
     moves only what it is worth under a lamp. */
  const alb = opt.alb === undefined ? 1 : opt.alb;
  /* One bake pass, and it can be asked to run TWICE for one material: once normally and once with the
     material's periodic terms pinned at their own means (p.avg). The second variant is not a second
     texture - it is the AC-free reference the mip blend below mixes toward, so "fade the term" never
     means "relight the tile": the mean is preserved by construction. #19 take thirteen. */
  const N = w * h;
  /* #952 TAKE TWENTY-FOUR: THE SAME TRICK, TOLD THE SPECKLE. `bake(avg)` pins the material's PERIODIC
     terms at their means; `bake(avg, 1)` pins the PER-TAXEL SPECKLE at its own mean (zero) and nothing
     else, which is the second AC-free reference this bake can produce without relighting anything - the
     speckle is `hash2(x, y) - 0.5` times a constant, exactly zero-mean by construction, so its mean-only
     variant is the same sheet with the term averaging out. See `mipSpk` below for why a deck wants it. */
  const bake = (avg, noSpk) => {
  const Hm = new Float32Array(N), AL = new Uint8Array(N * 3), EM = new Uint8Array(N);
  const p = { u: 0, v: 0, h: 0.62, r: 128, g: 128, b: 128, e: 0, avg: avg ? 1 : 0 };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      p.u = (x + 0.5) / w; p.v = (y + 0.5) / h; p.h = 0.62; p.r = p.g = p.b = 128; p.e = 0;
      paint(p);
      if (alb !== 1 && p.e <= 0.5) { p.r *= alb; p.g *= alb; p.b *= alb; }
      // per-texel speckle: real surfaces are noisy at the sampling scale, and fbm cannot say so
      const hsh = noSpk ? 0 : hash2(x, y + (gr > 0 ? 0 : 0)) - 0.5;
      p.r += hsh * gr * 2; p.g += hsh * gr * 1.9; p.b += hsh * gr * 1.7;
      Hm[i] = p.h + hsh * gr * 0.0035; AL[i * 3] = p.r; AL[i * 3 + 1] = p.g; AL[i * 3 + 2] = p.b; EM[i] = p.e > 0.5 ? 1 : 0;
    }
  }
  const B1 = blurTile(Hm, w, h, 1), B2 = blurTile(B1, w, h, 2);
  // #19: with hR set, BOTH relief gradients read one band-limited field; unset, each keeps its own tap.
  const HB = hR ? blurTile(Hm, w, h, hR) : null, HX = HB || Hm, HY = HB || B1;
  const out = new Uint32Array(N), S = 3.1 * bump;
  const dbg = { albedoR: 0, sh: 0, cav: 0, outR: 0, spec: 0, hMin: 9, hMax: -9 };
  // the baked term must average 1.0 - it carries relief contrast, not exposure
  const norm = 0.5 + (1 - 0.5) * 0.6;
  for (let y = 0; y < h; y++) {
    const yu = ((y - 1) + h) % h, yd = ((y + 1)) % h;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, xl = ((x - 1) + w) % w, xr = ((x + 1)) % w;
      let nx = -(Hm[i + 1 - (x === w - 1 ? w : 0)] - Hm[i - 1 + (x === 0 ? w : 0)]);
      nx = -(HX[y * w + xr] - HX[y * w + xl]) * S;
      const ny = -(HY[yd * w + x] - HY[yu * w + x]) * S;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      nx *= inv; const nzy = inv;
      const dif = Math.max(0, nx * LKEY[0] + ny * LKEY[1] + nzy * LKEY[2]);
      const sh = (amb + (1 - amb) * Math.pow(dif, 1.06)) / (norm * (amb + (1 - amb) * 0.6)) * (amb + (1 - amb) * 0.6);
      let sp = 0;
      if (spec > 0) {
        const dh = Math.max(0, nx * LHALF[0] + ny * LHALF[1] + nzy * LHALF[2]);
        sp = spec * Math.pow(dh, specPow);
      }
      const cav = clamp(1 - (B2[i] - Hm[i]) * aoK * 4, 0.42, 1.10);
      const e = EM[i] ? clamp(p.e || 1, 0, 1) : 0;
      dbg.albedoR += AL[i * 3]; dbg.sh += sh; dbg.cav += cav; dbg.spec += sp;
      dbg.hMin = Math.min(dbg.hMin, Hm[i]); dbg.hMax = Math.max(dbg.hMax, Hm[i]);
      let r = AL[i * 3] * sh * cav + 255 * sp, g = AL[i * 3 + 1] * sh * cav + 255 * sp * 0.96, b = AL[i * 3 + 2] * sh * cav + 255 * sp * 0.9;
      if (EM[i]) { r = Math.max(r, AL[i * 3] * 1.25); g = Math.max(g, AL[i * 3 + 1] * 1.25); b = Math.max(b, AL[i * 3 + 2] * 1.25); }
      dbg.outR += r;
      out[i] = pk(r * tint[0], g * tint[1], b * tint[2], EM[i] ? 253 : 255);
    }
  }
  return { out, dbg };
  };
  const bk = bake(false);
  const out = bk.out, dbg = bk.dbg;
  const t = { w, h, data: out };
  for (const k in dbg) dbg[k] = typeof dbg[k] === 'number' ? dbg[k] / N : dbg[k];
  t.dbg = dbg;
  t.mips = buildMips(w, h, out);
  /* #19 TAKE THIRTEEN - A PERIODIC TERM KNOWS WHICH MIP IT IS PAINTED INTO.
     `mip`'s instrument has been naming the artifact as a property of the FETCH, and nine takes tuned
     the FETCH. The scope call on the issue (2026-10-13) measured the OTHER half: two periodic patterns
     PAINTED into materials - RING TRANSPORT's diagonal diamond deck (`FLOORS.METAL`) and that level's
     4x4 panel ceiling (`CEILS.PANEL`) - own six and eight points of that level's streak, and switching
     one term's value out lands the floor at 35 where the shipped build reads 55, on ONE level, with the
     other three byte-identical. A renderer term cannot do that; a term in the paint can.

     Why a painted period fans: a pattern with a real period in tile space beats against whatever level
     the fetch selects, and in perspective a beat pattern IS a family of curves through the vanishing
     point - the fan. The mip chain cannot fix that by selecting differently, because a minified ground
     pixel already covers many periods and the chain only ever averages TWO texels per step along the
     short axis; what the level still carries of the term's AC becomes the pixel's value once per pixel
     along a ray, and neighbouring columns land on different phases of it.

     So the term is attenuated per level by how many texels of THAT LEVEL one cycle of the term spans
     (`MATB_LO..MATB_HI`), which is a property of the material and the level and of nothing the renderer
     decides. Level 0 is never touched: what is magnified under the player's feet keeps every facet of its
     diamond, which is the clause "the deck reads as diamond plate under your feet". And the fade mixes
     toward the SAME material baked with that term pinned at its own mean, so a level that loses the
     pattern keeps the pattern's light - a term leaving is a term averaging out, never a relight. */
  // one mip-carry fade: mix every level >= 1 of `chain` toward the same sheet's mean-only chain
  const fadeCyc = (chain, cyc, avgChain) => {
    for (let k = 1; k < chain.length; k++) {
      const g = matCarry(cyc, chain[k].w);
      if (g >= 1) continue;
      const A = chain[k].data, B = avgChain[k] && avgChain[k].data;
      if (!A || !B) continue;
      const m = Math.min(A.length, B.length), w1 = 1 - g;
      for (let i = 0; i < m; i++) {
        const a = A[i], b = B[i];
        A[i] = pk((a & 255) * g + (b & 255) * w1, ((a >> 8) & 255) * g + ((b >> 8) & 255) * w1,
          ((a >> 16) & 255) * g + ((b >> 16) & 255) * w1, a >>> 24);
      }
    }
  };
  if (opt.mipCyc && MATBAND) fadeCyc(t.mips, opt.mipCyc, buildMips(w, h, bake(true).out));
  /* #952 TAKE TWENTY-FOUR - THE SPECKLE KNOWS WHICH MIP IT IS PAINTED INTO, TOO.
     Take thirteen gave a PERIODIC term a per-level carry because a beat against the selected level is a
     family of curves through the vanishing point. The deck's dark strings (#952) are the same geometry
     with a different term: the per-texel hash speckle. Its period is ONE TEXEL, so at level k one cycle
     spans 2^-k texels of that level - below `MATB_LO` at every k >= 1, i.e. `matCarry` says a coarse
     level carries NONE of it, while the chain has actually left a fraction of it in every texel (the
     chain's box is 2x2 a step, so level k still holds 1/2^k of the sheet's speckle). A grazing deck
     pixel reads a thin strip: the share this term cannot carry arrives as one texel of that coarse level
     per pixel, and the texels step phase ACROSS the row while the ray holds them DOWN the column - a
     comb of 1-2 px strings. The fetch has already been falsified as the owner (#952 takes 21-23: depth,
     tap count and box phase each move the floor streak by <= 2 points of the +-3 this metric carries);
     what the fetch reads is the sheet, and the sheet is where a term the chain cannot carry belongs.

     So each level >= 1 of a `mipSpk` sheet mixes toward the SAME sheet baked with the speckle pinned at
     its own mean, by `1 - matCarry(w, levelWidth)`, which is 1 at every coarse level and is exactly 0 at
     level 0 because the loop never runs there: the deck under the player's feet keeps every speckle it
     ships with, byte for byte, and only what the chain could not carry anyway leaves. Mean is preserved
     by construction - the term is zero-mean - so this is a frequency move, not a relight, and
     `matband`'s floor band cannot move by arithmetic.
     MEASURED AT THE FOUR GRAZING SEATS, AND IT IS A NULL TAKE - so it ships at 0.
     One harness, two `JSDIR=` trees, SEED 12345, `node tools/view.js mip`:
       arm ON  grazing floor streak 31 / 26 / 43 / 41   detail 17 / 21 / 26 / 19   mush 19 / 15 / 16 / 18
       arm OFF grazing floor streak 31 / 26 / 43 / 41   detail 17 / 21 / 26 / 19   mush 19 / 15 / 15 / 18
     The two columns agree to the digit on the streak and on the detail, i.e. the term pays nothing and
     costs nothing by that instrument - and it is NOT a take that never ran: the frame it writes differs
     on 103,312 px, mean 1.23 luma, max 8.5, and THE DARK-RUN CENSUS THAT WAS WRITTEN TO COUNT THE
     STRINGS comes back 169 with the speckle gone and 169 with it in. The strings are still in the frame.
     So the comb is not the chain's leftover speckle either. That closes the third source-side shape on
     this arithmetic (the coarse box's PHASE, take twenty-one; its TAP COUNT, take twenty-three; and now
     the term the chain cannot carry at all), and it is the answer Product's stop rule asked for: the
     shipped frame is the answer, the strings stand as an accepted limit, and the deck's anti-aliasing is
     not spent buying them back.
     `MIPSPK` therefore ships at 0 = the pre-change sheet byte for byte (one bake, the shipped chain), and
     `DEV.set('deckspk', 1)` is the falsifier in the running page - the arm, not the look. Walls, props
     and the ceiling family pass no `mipSpk` and are the untouched control. */
  if (opt.mipSpk) {
    if (!opt.__rebuilt) SPECKT.push(t);
    t.__spk = { w, h, paint, opt };
  }
  if (opt.mipSpk && MIPSPK) {
    /* The quiet chain is the SAME sheet with one term pinned at its mean, so it must carry the SAME
       periodic-term fade as the shipped one: FLOORS.METAL's diamond is faded by take thirteen's rule on
       the way to the fetch, and mixing toward a chain that skipped that fade would PUT THE DIAMOND'S AC
       BACK into every coarse level - measured on the first cut, RING TRANSPORT's grazing floor streak
       went 26 -> 39, i.e. the arm paid for quiet speckle with the fan take thirteen already paid for. So
       the quiet chain gets its own mean-only bake (speckle off on BOTH sides of its fade) and is faded
       with the same `matCarry` curve before anything mixes toward it. */
    const q = buildMips(w, h, bake(false, 1).out);
    if (opt.mipCyc && MATBAND) fadeCyc(q, opt.mipCyc, buildMips(w, h, bake(true, 1).out));
    for (let k = 1; k < t.mips.length; k++) {
      /* cyc = w is the declaration: w CYCLES of the term across one tile is one cycle per texel, so
         `w_k / cyc` is 2^-k texels per cycle at level k and the carry is zero at every k >= 1. */
      const g = matCarry(w, t.mips[k].w);
      if (g >= 1) continue;
      const A = t.mips[k].data, B = q[k] && q[k].data;
      if (!A || !B) continue;
      const m = Math.min(A.length, B.length), w1 = 1 - g;
      for (let i = 0; i < m; i++) {
        const a = A[i], b = B[i];
        A[i] = pk((a & 255) * g + (b & 255) * w1, ((a >> 8) & 255) * g + ((b >> 8) & 255) * w1,
          ((a >> 16) & 255) * g + ((b >> 16) & 255) * w1, a >>> 24);
      }
    }
  }
  t.tiles = true;
  return t;
}

/* #952's source-side speckle arm: the switch and the sheets it owns. The term is a BAKE term - it moves
   what the mip chain holds, not what the fetch reads - so switching it means re-baking the sheets that
   opt in, in place: the tile object identity is what MAP.floorTex holds, so data/dbg/mips are copied back
   onto the same object rather than returning a new one. `matSpeckle(0)` re-bakes with the term exactly as
   it shipped, so the A/B is one call in the running page and reproduces the shipped bytes. It ships at 0:
   the take is null on the deck (the note above), and an arm that changes no figure stays an A/B rather
   than becoming a look - the same disposition `CGW` and `GNDMD` carry. */
let MIPSPK = 0;
const SPECKT = [];
function matSpeckle(on) {
  MIPSPK = on ? 1 : 0;
  for (const t of SPECKT) {
    const s = matTex(t.__spk.w, t.__spk.h, t.__spk.paint, Object.assign({}, t.__spk.opt, { __rebuilt: 1 }));
    t.data = s.data; t.dbg = s.dbg; t.mips = s.mips;
  }
  return MIPSPK;
}

/* #19: how much of a periodic term a mip level can still carry. `cyc` is cycles of the term across one
   tile, `w` the level's width in texels, so w/cyc is texels-per-cycle AT THAT LEVEL. The term survives
   whole above MATB_HI, has faded out by MATB_LO. Both ends are in texels per cycle rather than in any
   renderer distance on purpose: the whole point of the measurement that funded this is that the beat is
   a property of the pattern and the level, not of the camera. Set MATBAND = 0 for the A/B control, and
   `view.js mip`'s rows are then the shipped build's to the digit. */
let MATBAND = 1;
const MATB_LO = 2, MATB_HI = 16;               // texels per cycle AT THAT LEVEL: cancelled by the chain's
                                               // own 2x2 box at 2, whole again by 16 (see the note above)
function matCarry(cyc, w) {
  if (cyc <= 0) return 1;
  return smoothstep(MATB_LO, MATB_HI, w / cyc);
}
/* A term's own mean over one period cell, measured from the same expression the painter uses, so the
   mean-only bake differs from the shipped one by the PATTERN and by nothing else. Computed on a 64x64
   grid of the period cell; the two terms are exactly tile-periodic so that grid is their whole support. */
function termMean(fn, n) {
  let s = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) s += fn((x + 0.5) / n, (y + 0.5) / n);
  return s / (n * n);
}
const MATDIA_CYC = 6 * Math.SQRT2;                                   // FLOORS.METAL's diagonal ridges
const MATDIA_MEAN = termMean((u, v) => 1 - smoothstep(0.30, 0.95,
  Math.abs(Math.abs(((u * 6) % 1) - 0.5) * 2 - Math.abs(((v * 6) % 1) - 0.5) * 2)), 64);
const MATPAN_MEAN = termMean((u, v) => smoothstep(-0.02, 0.03,
  Math.max(Math.abs(((u * 4) % 1) - 0.5) - 0.46, Math.abs(((v * 4) % 1) - 0.5) - 0.46)), 64);

/* ---------- shared material authoring helpers ---------- */
/* grime/dust gradient that does not repeat vertically inside a tile */
function dustMask(p, amt) {
  const n = fbm(p.u, p.v, 3, 4, 0.55, 91);
  return Math.pow(Math.max(0, n - 0.35), 1.7) * amt * 1.8;
}
function dust(p, amt, col) {
  const k = dustMask(p, amt);
  p.r += (col[0] - p.r) * k; p.g += (col[1] - p.g) * k; p.b += (col[2] - p.b) * k;
}
function grain(p, amt, seed, base) {
  const g = fbm(p.u, p.v, base || 16, 3, 0.6, seed) - 0.5;
  p.r += g * amt; p.g += g * amt * 0.96; p.b += g * amt * 0.92;
}
/* #495 THE ROOF'S JOINTS, AT A SCALE THE MIP CHAIN CAN CARRY.
   The roof is 41-50 % of a standing frame and `surface`'s ORDER rows report it at 0.32-0.59x the luma
   of the deck under it. Earlier waves of this issue fixed the junction (#495 first wave), the doses
   (ecf423d / ad39fda) and the tile's value (`alb`) and its hue family (#466); what the roof still has
   no trace of is a SURFACE. `matband` says the family is the quietest in the table - ceiling grain
   13.2-19.7 against wall grain up to 23.8 - and the reason it never reaches the screen is SCALE: a
   ceiling is delivered at a footprint of tens of centimetres per pixel, so the per-texel speckle and
   the 1/4-tile seams of these tiles are averaged away by the mip the pixel actually fetches, and what
   survives into the coarse mips is a mean. A flat sheet with a fan of aliased speckle at the top.
   So the ceiling gets its structure one octave COARSER than any term it had: a two-by-two slab block
   grid per tile - 0.45 m slabs at `ceilTile` 0.9 - which is two, four and eight pixels wide at the
   near, mid and far footprints the roof is drawn at, so a joint is still a JOINT and not a wash.
   MEAN-EXACT, NOT MEAN-PRESERVING-BY-TUNING: of the four blocks one is offset 0, two are +amt and one
   is -2*amt, so the four sum to exactly zero and the tile's mean is its mean with the term absent, at
   every mip whose cell spans a whole number of blocks and exactly at the mip the far wash averages.
   That is why no `matband` mean row, no `exposure` median and no ceiling bias moves for this: the roof
   gains a joint and gives back no luma, which is the half of #495 the value knobs cannot reach.
   The blue channel carries a touch more of the offset than the red because these tiles state that
   overhead is cooler than anything under it (#369), and the joint therefore reads cool.
   `alb` scales this term with the rest of the paint, as it scales all albedo (#416); the offset is
   authored on the pre-`alb` albedo, so a pale tile gets paler slabs and a dark tile darker ones. */
/* #19 THE ROOF'S DETAIL, AT A SCALE THE SHEET CAN HOLD (the paint half of the fan).
   Twenty takes of the ground pass established that no fetch knob removes the fan: `mipSel` already picks
   the level whose texel covers a pixel's footprint, so a correctly-selected pixel's long axis sits in
   [1, 2) texels and every area term keyed on that quantity is the same threshold moved (takes fifteen
   and twenty, both killed by the probe's 1-D mip-selection control). The instrument that survived is
   `mip`'s distance split: the fetch-attributable streak is the `<4 m` band - 123 against a textureless
   roof's 38 on ARCHIVE SUBLEVEL, 144 against 93 on RING TRANSPORT - and `mip`'s own spacing arm prints
   `SPACING IS A LIVE LEVER on this sector` there. So this is a property of how the roof is PAINTED.

   Every noise term in these tiles is authored as fbm(u*SCALE, v*SCALE, base, octaves) and `vnoise` reads
   it from a lattice of `base * 2^i` cells per sheet, so the frequency the sheet actually receives is
   SCALE * base * 2^(oct-1). The ceiling sheets are T2 = 128 texels, whose Nyquist limit is 64 cycles per
   sheet - and four of the five ceiling tiles put their TOP octave past it: CEILS.CONCRETE's body at 280
   and its pitting at 156 cycles, CEILS.PANEL's body at 84 in u against 18 in v (an anisotropic sheet,
   which is why RING TRANSPORT's roof streaks along one axis), rockPaint's body at 224, CEILS.SINEW's
   hide at 32 on a 64-texel sheet. Above Nyquist a term is not detail: the bake writes an alias of it,
   per-texel and uncorrelated, which is exactly the term no mip level can carry and exactly what a long
   thin fetch strip sweeps into spokes. The 60-cycle vent grating in CEILS.PANEL is the same defect in
   its purest form - it sampled about 1.5 texels per slat, so the "louvres" were noise, on the sheet
   whose roof measures worst.
   THE FIX, AND WHY IT COSTS NOTHING IN LIGHT: every term is brought back under the sheet's own limit,
   at the SAME amplitude, so the fbm mean is 0.5 either side of the change and each tile's mean luma, its
   `grain` and its `alb` are authored unchanged - a frequency move, not a relight. #495's roof value
   (`alb`, `amb`, `ceilBias`, the ORDER ratio) is untouched, and `ceilBlocks` still carries the readable
   structure at 0.45 m bays, which is two, four and eight pixels wide at the near, mid and far footprints
   and is therefore the part of the roof the chain does carry. Per-texel speckle (`grain`) comes down on
   the five ceiling sheets from 11-15 to 5: it is hash2 noise, one texel per feature, uncarriable at
   every mip by construction. The wall and deck sheets are untouched - they are the level-scoped control
   on every frame this repaint re-keys.
   MEASURED at this head with `mip`, one process per arm (`JSDIR=` variant trees): ceiling streak per
   sector 48 / 76 / 32 / 24 -> 35 / 74 / 30 / 24, the 1-D mip-selection control still WORSE (55 / 94 /
   39 / 33 -> 37 / 88 / 34 / 27, so the fan is bought by painting and not by blurring), ARCHIVE SUBLEVEL's
   `<4 m` band 123 -> 69 against a textureless 38. The row stays `mip ok` exit 0 with CEIL_ACCEPT,
   CEIL_REG, MUSHMARGIN, the detail floor and every census clause UNMOVED. */
/* #987 THE JOINT IS A LINE, NOT A PANEL.
   The wave above gave the roof a SURFACE by giving every slab its OWN albedo: of the four blocks per tile
   one sat at 0, two at +amt and one at -2*amt. That is mean-exact and the chain carries it, and it is also
   exactly what a patched ceiling looks like - a grid of rectangles whose brightness disagrees with its
   neighbour's, so the vault read as panels swapped in at different times rather than as one surface (#987).
   Worse, #941's far-edge census takes a column's edge as the deepest row of the top band under luma 25, so
   a dark slab next to a pale one writes a boundary with no geometry behind it: 58 of the 62 stepped columns
   at ARCHIVE SUBLEVEL's spawn seat were this term and not a storey.
   THE SAME LATTICE AND THE SAME THREE LEVELS, REARRANGED INTO A JOINT. Every slab is now IDENTICAL, which is
   what makes it one surface: a slab carries a dark band straddling each of its joint lines - CEILJOINT of a
   slab on each side, where the joint is recessed and catches no light - a lit chamfer outside that band,
   where the slab's arris catches the lamp - and its untouched middle. The three levels are the same -2*amt,
   +amt and 0 as the block term, in the same proportions (25 / 50 / 25 % of the sheet), so this is not a
   relight: the term's VALUE DISTRIBUTION is unchanged and only WHERE each value sits has moved, off the slab
   and onto the line between slabs. Mean-exact the same way and better placed: the dose per slab is
   0.25 * (-2*amt) + 0.50 * (+amt) + 0.25 * 0 = 0 exactly, so it cancels inside EVERY SLAB rather than only
   inside a tile, which is why no `matband` mean, no `exposure` median and no ceiling bias moves for it.
   The band widths are chosen by that equation, not tuned: CEILSEAM = 3 * CEILJOINT is the only outer edge
   that balances the joint against its chamfer, and CEILJOINT = 0.125 of a slab keeps both bands at a quarter
   and a half of a slab, so at the far footprint - where a slab is eight pixels wide - a joint is still two
   pixels of dark and four of lit chamfer, which is the structure #19's fan is masked by. A joint finer than
   that is averaged away by the mip the pixel fetches, which is the mistake #495's first takes made.
   The blue channel still carries a touch more of the offset than the red (#369: overhead is cooler than
   anything under it), and `alb` still scales the term with the rest of the albedo (#416). */
const CEILJOINT = 0.125;                          // joint half-width in SLABS (8 texels of a 64-texel slab)
const CEILSEAM = 0.375;                           // outer edge of the lit chamfer: 3 * CEILJOINT balances it
/* #987 THE EDGES ARE RAMPS NOW, NOT STEPS. Both band edges ramp over CEILSOFT = CEILJOINT, which is the
   one half-width with two properties at once: the joint ramp spans [0, SEAM/2] and the chamfer ramp spans
   [SEAM/2, 1/2 slab], so they meet at a quarter slab and tile the slab with no flat left between them, and
   each ramp is SYMMETRIC about the step it replaces. A symmetric ramp has the same integral as the step it
   replaces - the area above cancels the area below - so this keeps the per-slab dose at exactly zero and
   changes no mean, while removing the DISCONTINUITY. That discontinuity is what the fan prices: a step
   edge carries energy at every frequency, so the box taps of every mip level straddle it and the far fetch
   lands half on the dark joint and half on its chamfer, which is a luma difference of 3*amt resolved over
   less than a pixel. The band SPACING was already mip-carryable - #19 TAKE TWENTY-ONE put the joints at
   0.45 m bays for that reason - and it is the edge's sharpness, not its period, that no chain can carry.
   MEASURED with `mip`, one process per arm (`JSDIR=` trees): ceiling streak 35 / 63 / 34 / 24 -> 31 / 60 /
   31 / 18 against the accepted-look floors 49 / 78 / 29 / 25 +4, so ABATOIR CORE comes back under its floor
   (34 was 1 past it) and the other three levels come down with it - main's own four are 33 / 62 / 30 / 23,
   so this is the shipped fan at or under main on every sector, bought by easing an edge and not by blurring
   the surface: `mip`'s detail floor stays 31 on ABATOIR against a textureless 11, and its two-axis-beats-1-D
   and not-mush clauses are unchanged. Narrowing the joint instead of easing it also comes under the floor
   (0.125 -> 0.09 prints 31) but that removes the structure at the far footprint rather than the alias, which
   is the mistake #495's first takes already paid for; a uniform dose cut (x0.75 -> 32) dims every slab to
   buy the same count. Nothing here moves a threshold, a floor, a tolerance or a census clause. */
const CEILSOFT = CEILJOINT;                       // ramp half-width: JOINT+SOFT = SEAM-SOFT = a quarter slab
function ceilBlocks(p, amt) {
  const bay = (t) => {                            // one per-axis term, zero-mean inside every slab
    const s = (t * 2) % 1;                        // position inside the slab; 0 and 1 are joint lines
    const d = s < 0.5 ? s : 1 - s;                // distance to the NEAREST joint, in slabs
    const joint = smoothstep(CEILJOINT - CEILSOFT, CEILJOINT + CEILSOFT, d);     // dark joint -> chamfer
    const chamfer = smoothstep(CEILSEAM - CEILSOFT, CEILSEAM + CEILSOFT, d);     // chamfer -> slab middle
    return -2 * amt * (1 - joint) + amt * (1 - chamfer) * joint;
  };
  const t = bay(p.u) + bay(p.v);                  // two zero-mean terms, so the tile mean is exact
  p.r += t; p.g += t * 0.98; p.b += t * 1.06;
}
// Cracks are the near-flat centreline of the ridged field, and that field spends most of
// its area near its median - so take a narrow band around 0.5 and state coverage directly.
function crackMask(p, cover, base, seed) {
  const n = fbm(p.u, p.v, base, 4, 0.55, seed);
  const eps = 0.004 + cover * 0.09;
  return 1 - smoothstep(eps * 0.35, eps, Math.abs(n - 0.5));
}
// Same geometry, different name: veins are cracks that grew.
function veinMask(p, cover, base, seed) { return crackMask(p, cover, base, seed); }
function cracks(p, cover, wdt, base, seed, col) {
  const c = crackMask(p, cover, base, seed);
  if (c > 0) { const k = c * 0.85; p.r += (col[0] - p.r) * k; p.g += (col[1] - p.g) * k; p.b += (col[2] - p.b) * k; p.h -= c * 0.12; }
}
function rustMask(p, amt, seed) {
  const n = fbm(p.u, p.v, 4, 4, 0.55, seed);
  return smoothstep(0.78 - amt * 0.34, 0.98, n);
}
function rust(p, amt, seed) {
  const m = rustMask(p, amt, seed);
  if (m <= 0) return;
  const k = m * (0.55 + 0.45 * fbm(p.u, p.v, 12, 3, 0.6, seed + 5));
  p.r += (122 - p.r) * k; p.g += (62 - p.g) * k; p.b += (32 - p.b) * k;
  p.h -= k * 0.10;
}
function mossMask(p, amt, seed) {
  const n = fbm(p.u, p.v, 3, 4, 0.5, seed) * fbm(p.u, p.v, 9, 3, 0.5, seed + 3) * 3.1;
  return smoothstep(0.95 - amt * 0.6, 1.35, n) * 0.85;
}
const MOSS_TINT = [44, 86, 40];                     // luma 73.750 (Rec.709) - the vegetation green
/* #466: the TINT is now a parameter, the MASK is not. `mossMask` and the `p.h += k * 0.03` relief are
   identical for every caller, so a caller that passes a tint changes the COLOUR of its growth and
   nothing else: the mottle covers the same texels, at the same height, with the same grain. The one
   caller that uses it is FLOORS.STONE, whose growth target used to be this green at 0.4 - the strongest
   dose in the table, on the deck of two warm-lit sectors. See the comment on FLOORS.STONE.
   The pull is a LERP TOWARD A CONSTANT, so a texel's luma after it is (1-k)*L + k*L(T), and that makes
   two DIFFERENT callers out of one primitive:
   HUE-ONLY (#466, and the case this primitive was written for): pass a tint authored at THIS green's own
   Rec.709 luma, 73.750. Every texel's luminance then stays exactly where it was and only its chroma
   moves, which is why no value probe can see it and why #466 could re-key colour without re-keying a
   single frame digest. FLOORS.STONE is that caller.
   VALUE-MOVING (#416 take six): pass a tint at the CALLING SURFACE's own luma instead, and the pull
   raises or lowers the colonised texels toward the face they grow on. WTEX.BRICK does this deliberately
   - a dry olive at brick's own tile mean, replacing a 50-luma coarse patch that survived into the frame
   at 10 m as slope - so that call raises BRICK's tile mean and DOES re-key the frames whose centre half
   carries the face. A caller of this kind is an albedo edit, not a hue edit: it must say so at the call
   site and it must re-derive every record whose frame it reaches. Do not read either caller as the other. */
function moss(p, amt, seed, tint) {                  // patchy growth, not a green wall
  const k = mossMask(p, amt, seed);
  if (k <= 0) return;
  const T = tint || MOSS_TINT;
  p.r += (T[0] - p.r) * k; p.g += (T[1] - p.g) * k; p.b += (T[2] - p.b) * k;
  p.h += k * 0.03;
}
/* brick/panel course field: returns {inside, edge, id} */
function courses(p, cols, rows, mortar, stagger) {
  const gy = p.v * rows, ry = Math.floor(gy), fy = gy - ry;
  const off = (ry & 1) ? 0.5 * (stagger === undefined ? 1 : stagger) : 0;
  const gx = (p.u + off) * cols, rx = Math.floor(gx), fx = gx - rx;
  const ex = Math.min(fx, 1 - fx) * cols, ey = Math.min(fy, 1 - fy) * rows;
  const d = Math.min(ex, ey);
  return { mortar: d < mortar, edge: smoothstep(mortar, mortar + 0.08, d), id: ry * 64 + rx, cx: (rx - off * cols / 1), cy: ry };
}

/* ============================ WALLS ============================ */
/* #889 THE WALL FAMILY'S DETAIL, AT A SCALE THE SHEET CAN HOLD (the paint half of the fan, wall side).
   #881 wrote the law for the roof and left these ten tiles as the level-scoped control on every frame it
   re-keyed. Applied here, computed rather than remembered: a term authored as fbm(u*SCALE, v*SCALE, base,
   oct) reaches a T2 = 128 sheet at SCALE * base * 2^(oct-1) cycles, whose limit is 64 - and THIRTEEN of the
   24 fbm terms in these painters sat past it, in nine of the ten tiles (every one but FLESH). The worst
   were the anisotropic streaks - METAL's body at 288 cycles in u, GRATE's at 224, TECH's brushed streak at
   192 - the same one-axis shape #881 found on CEILS.PANEL, which is why a wall read at six or seven metres
   crawls along one axis instead of settling. Past Nyquist the bake writes an uncorrelated per-texel alias,
   no mip level can carry it, and a long thin fetch strip sweeps it into spokes; behind a body it is background
   busy at exactly the spatial frequency a silhouette is not (#611).
   THE FIX, AND WHY IT COSTS NOTHING IN LIGHT: every term comes under the limit at the SAME amplitude, gain
   and octave count, so the fbm mean is 0.5 either side of the change and no tile's `alb`, `amb`, `grain`,
   bump, speckle or light term moves - a frequency move, not a relight. Two rules, both so the term still
   reads as the same material rather than as a wash:
     - the OCTAVE COUNT and gain are held, not trimmed. fbm normalises by the sum of its octave amplitudes,
       so keeping them keeps the term's variance; dropping the aliasing octave instead would have RAISED the
       contrast of what remains (3 octaves at gain 0.6 normalise to 1.96, two to 1.6), which is a relight
       wearing a frequency edit's clothes.
     - where a term was anisotropic, the axis that was already legal keeps its own authored content and the
       STRETCH is what comes down (u*8 -> u*2 at base 8, v*0.5 untouched). The stretch is what made it a
       streak; the frequency was what made it noise.
   Where a term was isotropic the base lattice comes down to the largest power of two that fits: 20 -> 16,
   22 -> 16, 9 (4 oct) -> 8, 18 -> 16, 6 (5 oct) -> 4, 34 (2 oct) -> 32, 24 -> 16. Each still tops out at
   64 cycles, so a wall at arm's length keeps the finest grain the sheet can carry; what goes is the term
   that was never detail.
   WHAT THIS IS NOT: no fetch knob (the fetch half of #19 is closed at its measured figures), no light term,
   no sheet-size change, no `alb` change - the law is free in light and free in cost, which is the whole
   point of applying it. THE SECOND HALF, same law, second increment: the four `grain(p, amt, seed, base)`
   mottle calls (BRICK 24, STONE 26, TECH2 20, SLAB 30) reached 96, 104, 80 and 120 cycles through the shared
   helper - `grain` runs its fbm at three octaves, so the top octave is `base * 4`. Their bases come to 16,
   which tops out at exactly 64, at the SAME amplitudes (12, 8, 16, 20), the same octave count and the same
   gain, for the same reason as above: `fbm` normalises by the octave-amplitude sum, which no `base` moves.
   The claim that these four were shared with the deck family was checked and is false - `grain(p, …)` has
   exactly these four call sites in all of js/, all wall painters; `Surf.prototype.grain` (js/05_paint.js)
   is a different function used by sprite and decal sheets. So this is a four-tile repaint and nothing else,
   and `matband`'s five FLOORS rows are its control, byte for byte.
   CHECKS: `matband`'s wall spread (1.46x against 1.5x) and every `exposure` median are the no-relight
   control; `mip`'s wall-fetch row and `surface`'s wall rows are the picture; the frame digits a repaint
   legitimately moves come from `node tools/view.js refs --record`, not from a hand. */
const WTEX = {};
const T2 = 128;
WTEX.BRICK = matTex(T2, T2, p => {
  const c = courses(p, 3, 8, 0.055, 1);
  if (c.mortar) {
    const n = fbm(p.u, p.v, 16, 3, 0.6, 31);        // #889: 20 -> 16 base; top octave 80 -> 64 cycles, same amplitude
    p.h = 0.30 + n * 0.10;
    p.r = 158 + n * 44; p.g = 148 + n * 40; p.b = 134 + n * 36;
    return;
  }
  const jitter = hash2(c.id, 7) * 0.5 + hash2(c.id, 19) * 0.5;
  // #416 TAKE SIX: the per-course value swing halved at the same mean (jitter averages 0.5, so
  // 158 + 26 = 171 + 13). Adjacent courses used to differ by up to 52 luma of red across a two-texel
  // mortar line; at 10 m that is not a bond pattern, it is a step the eye reads before the body.
  const base = [171 + jitter * 26, 96 + jitter * 15, 75 + jitter * 11];
  p.r = base[0]; p.g = base[1]; p.b = base[2];
  const n = fbm(p.u * 1, p.v * 1, 6, 4, 0.6, 12);
  const m = 0.86 + n * 0.32;                                  // #416 TAKE SIX: same mean (1.02), half the mottle swing
  p.r *= m; p.g *= m; p.b *= m;
  p.h = 0.66 + (n - 0.5) * 0.10;
  // chamfer toward the mortar line
  p.h += (c.edge - 1) * 0.10 * (1 - c.edge);
  grain(p, 12, 21, 16);                                       // #416 TAKE SIX: low-frequency mottle amplitude 26 -> 12. #889 second half: base 24 -> 16, top octave 96 -> 64, amplitude untouched
  dust(p, 0.18, [96, 88, 78]);
  /* #416 take three, the LIVE half. Same primitive as the STONE block below, and this is the call site
     a player actually stands in front of: `wall: WT.BRICK` is ARCHIVE SUBLEVEL's primary face
     (js/20_level.js:11), so this hairline is the background a body is read against in the first level.
     A crack this narrow is not a line, it is an alias: `wdt` 0.10 of a crackMask band a few texels wide
     paints 1-2 texels at [40,26,22] - luma 30.5 - on a course face at ~140, so the sharpest edge in the
     paint ARCHIVE wears is ~110 luma across ONE texel. Past a metre or two that is not a crack, it is
     per-pixel noise, which is exactly what a body ten metres away loses its silhouette to (#232).
     So: 0.07 -> 0.05 cover, 0.10 -> 0.20 width (now WIDER than the texel that samples it, so the eye
     resolves a groove instead of a sparkle) and [40,26,22] -> [76,58,48] (luma 30.5 -> 62.4, still the
     darkest thing on the face by ~60 luma, but no longer near-black). The height term stays -0.12 per
     texel of mask, so the groove, its normals and its cavity are the same relief: the paint inside it
     changed, the surface did not. Measured with `node tools/view.js matband`: BRICK grain 23.5 -> 22.0
     mean luma step per 2 texels, mean 120.7 -> 121.8 (wall spread holds at main's 1.45x, METAL still
     brightest), p99 170.9 -> 170.4. The rest of BRICK's step is its own speckle and the `grain(p, 26…)`
     mottle, which are NOT a sub-texel edge and are left alone. Falsifier: the three literals back and
     23.5 returns. */
  cracks(p, 0.05, 0.20, 5, 44, [76, 58, 48]);
  /* #416 TAKE SIX: the growth stays, its VALUE step goes. `mossMask` and the `p.h += k * 0.03` relief
     are untouched, so the same texels are colonised at the same height - only the TARGET of the pull
     moved, from the shared vegetation green (luma 73.8) to a dry olive at THIS TILE'S OWN mean luma
     (118/126/92 is 121.8, matband's BRICK mean to the tenth). The green was a 50-luma coarse patch
     step on a face at ~124: the widest, softest, and most mip-surviving edge ARCHIVE wears, and the
     one term in this tile that the #416 falsifier could point at. Attribution, measured with this
     tile alone flattened behind the same body (`contrast`'s L0 seat): BRICK carries the WHOLE wall
     term - 4.76 -> 3.69 with WTEX.BRICK flattened, and 4.76 with CONCRETE or TECH flattened, so it
     is this face and not the minority face behind the seat - and taking its moss out altogether is
     worth 0.30 of that 1.07 where its speckle, its crack, its mortar colour, its form relief and its
     bump are each worth 0.02-0.07. A luma-matched pull keeps the growth and removes the step, which
     is #466's rule applied one surface up: same mask, same coverage, same height, chroma instead of
     value. `matband`'s wall spread is a luma rule and cannot see it. */
  moss(p, 0.20, 63, [118, 126, 92]);
}, { bump: 1.15, amb: 0.42, spec: 0.05, ao: 0.75, grain: 4 });   // #416 TAKE SIX: speckle 11 -> 4. This is ARCHIVE SUBLEVEL's PRIMARY face (js/20_level.js:24), so this tile is the wall a hostile is read against in the first level, and `contrast`'s #416 row says the wall behind him is busier than he is. The take above quieted the crack; what was left in the row's own words is "its own speckle" — the per-texel hash, which is the only term in this tile that is a sub-texel edge. Every other term is untouched: the courses, the chamfers, `grain(p, 26…)` mottle, `dust`, `moss`, `bump`, `amb`, `spec` and the albedo, so the tile still reads as the same brick at the same brightness and `matband`'s band is unmoved by construction (speckle is zero-mean). Only the speckle amplitude moved, and only on the two faces ARCHIVE deals.

WTEX.STONE = matTex(T2, T2, p => {
  const c = courses(p, 2.6, 3.4, 0.05, 0.5);
  if (c.mortar) {
    const n = fbm(p.u, p.v, 16, 3, 0.6, 5);         // #889: 22 -> 16; top octave 88 -> 64
    p.h = 0.26 + n * 0.1; p.r = 118 + n * 38; p.g = 118 + n * 36; p.b = 114 + n * 34;
    return;
  }
  const j = hash2(c.id, 3);
  const v = 0.62 + j * 0.5 + (fbm(p.u, p.v, 7, 4, 0.58, 17) - 0.5) * 0.5;
  p.r = 132 * v + 40; p.g = 136 * v + 40; p.b = 140 * v + 40;
  p.h = 0.68 + (fbm(p.u, p.v, 8, 4, 0.6, 3) - 0.5) * 0.16 + (c.edge - 1) * 0.07;   // #889: 9 -> 8 over 4 octaves; top octave 72 -> 64
  grain(p, 8, 44, 16);                                        // #889 second half: base 26 -> 16; top octave 104 -> 64, amplitude 8 as authored
  // pitted rock
  const pit = smoothstep(0.60, 0.96, fbm(p.u, p.v, 16, 3, 0.6, 71));   // #889: 18 -> 16; top octave 72 -> 64
  p.h -= pit * 0.09; p.r -= pit * 13; p.g -= pit * 13; p.b -= pit * 12;
  moss(p, 0.34, 12);
  /* #416 take three: the CRACKS were this tile's grain, not its speckle and not its relief.
     `node tools/view.js matband` said STONE 26.2 mean luma step per 2 texels against the band of 24, and
     the debt row's own excuse was that the relief carries the step. It does not: an A/B on this one line
     (grain 0 -> 24.4, the grain fbm's near-Nyquist octaves dropped -> 26.1, the pitting off -> 26.0, the
     speckle off -> 24.4, THE CRACKS OFF -> 18.5) puts 7.7 of the 9.7 luma the tile carries above the
     quietest tile in this one call. The reason is arithmetic the crack primitive does not advertise:
     `wdt` 0.12 of a crackMask field whose band is a few texels wide paints a 1-2 texel hairline at luma
     48.7 ([46,48,52]) on a course face at ~140 - a ~90 luma step across ONE texel, which is the sharpest
     edge in the paint table and aliases into speckle at range instead of reading as a crack. So the fix
     makes the groove WIDER than the pixel that samples it and less absolute in its dark, and takes a
     little of it away: coverage 0.09 -> 0.06, width 0.12 -> 0.20, colour [46,48,52] -> [82,84,88] (luma
     48.7 -> 84.4, still the darkest thing on the face by 55 luma, but no longer near-black). The height
     term `cracks` applies (-0.12 per texel of mask) is UNCHANGED, so the relief, the normals and the
     cavity occlusion are the same surface - this is the paint inside the groove, which is what the issue
     asks for and what the debt row said could not be done without flattening. Measured after:
     grain 23.6 (band 24), mean 131.8 against 129.9, p99 219.3 unchanged, and matband closes with 0 grain
     debt rows - which is worth saying carefully, because the wall spread goes 1.45x -> 1.46x with STONE
     now the brightest wall: this tile is worn by NO shipped level (no declaration in js/20_level.js
     selects WT.STONE - #369 moved L0's minority face to CONCRETE and L3's primary to SLAB), so closing
     this debt row moves no pixel in any frame, and `alb` is deliberately NOT touched so WTEX.SLAB's
     "authored at WTEX.STONE's own mean albedo" pairing (below) stays true. The visible half of this take
     is the BRICK call site above, which ARCHIVE SUBLEVEL does wear. Falsifier: put the three literals
     back and 26.2 returns. */
  cracks(p, 0.06, 0.20, 4, 88, [82, 84, 88]);
}, { bump: 1.25, amb: 0.42, spec: 0.045, ao: 0.8, grain: 6, alb: 0.89 });   // #416: grain fbm 30 -> 13, speckle 13 -> 6 and 0.89 albedo - the mossy rock tile measured 33.9 luma of mean step per 2 px, the second-busiest background in the table

WTEX.CONCRETE = matTex(T2, T2, p => {
  const formY = Math.abs(((p.v * 2) % 1) - 0.5) * 2;           // form panel seam banding
  const seam = 1 - smoothstep(0.0, 0.05, Math.abs(p.v * 2 % 1 - 0.5));
  const n = fbm(p.u, p.v, 4, 5, 0.55, 8);           // #889: 6 -> 4 over 5 octaves; top octave 96 -> 64
  let v = 0.885 + n * 0.21;             // #416 TAKE SIX: same mean (0.99), half the mottle swing - see WTEX.BRICK
  p.r = 130 * v; p.g = 130 * v; p.b = 132 * v;
  p.h = 0.66 + (n - 0.5) * 0.09 - seam * 0.16;
  // aggregate speckle
  const ag = fbm(p.u, p.v, 32, 2, 0.5, 55);         // #889: 34 -> 32 over 2 octaves; top octave 68 -> 64
  if (ag > 0.72) { const k = (ag - 0.72) * 3; p.h += k * 0.06; p.r += 26 * k; p.g += 24 * k; p.b += 20 * k; }
  if (ag < 0.22) { const k = (0.22 - ag) * 2.4; p.h -= k * 0.05; p.r -= 20 * k; p.g -= 20 * k; p.b -= 18 * k; }
  // tie holes on the seam line
  const tx = (p.u * 2) % 1, ty = (p.v * 2 + 0.5) % 1;
  const th = sdCircle(tx - 0.5, ty - 0.5, 0.055);
  if (th < 0.02) { const k = smoothstep(0.02, -0.02, th); p.h -= k * 0.2; p.r -= k * 44; p.g -= k * 42; p.b -= k * 38; }
  dust(p, 0.30, [150, 146, 136]);
  cracks(p, 0.06, 0.09, 4, 23, [70, 70, 74]);
  // damp staining from the seam downward
  const st = smoothstep(0.0, 1, (p.v * 2 % 1)) * 0.5;
  const streak = fbm(p.u * 2, p.v * 0.4, 8, 3, 0.6, 77);   // #889: u stretch 3 -> 2; top octave 96 -> 64 in u, v's 12.8 authored as it was
  const k2 = smoothstep(0.5, 0.9, streak) * 0.35;
  p.r -= k2 * 30; p.g -= k2 * 28; p.b -= k2 * 22;
}, { bump: 1.0, amb: 0.44, spec: 0.05, ao: 0.6, grain: 4, alb: 0.95 });   // #416 TAKE SIX: speckle 12 -> 4, the same cut as WTEX.BRICK above and for the same reason — this is ARCHIVE SUBLEVEL's MINORITY face (js/20_level.js:24, `wall2`), so a body ten metres out is read against BRICK or CONCRETE and quieting one of the two would leave the other free to be the sharpest thing in the region. Streaks, mottle, `bump` and the 0.95 albedo are untouched; speckle is zero-mean so `matband`'s wall spread cannot move.

WTEX.TECH = matTex(T2, T2, p => {
  // 2x2 inset panels with bevels + a painted conduit lane
  const gx = (p.u * 2) % 1, gy = (p.v * 2) % 1;
  const d = sdRoundBox(gx - 0.5, gy - 0.5, 0.46, 0.42, 0.06);
  const bevel = smoothstep(0.06, -0.02, d);
  const n = fbm(p.u * 2, p.v * 0.6, 8, 3, 0.55, 5);            // #889: brushed, stretched - u stretch 6 -> 2; top octave 192 -> 64 in u
  let v = 0.8 + n * 0.4;
  const base = [94, 108, 128];
  p.r = base[0] * v; p.g = base[1] * v; p.b = base[2] * v;
  p.h = 0.6 + bevel * 0.16 + (n - 0.5) * 0.04;
  // seam between panels
  const seam = smoothstep(0.03, -0.03, Math.max(Math.abs(gx - 0.5) - 0.46, Math.abs(gy - 0.5) - 0.44));
  p.h -= seam * 0.22; p.r -= seam * 22; p.g -= seam * 20; p.b -= seam * 18;
  // rivets
  const rx = ((p.u * 2) % 1) * 0.8, ry = ((p.v * 2) % 1) * 0.78;
  for (const sx of [-0.4, 0.4]) for (const sy of [-0.36, 0.36]) {
    const dd = sdCircle(rx - 0.5 + sx, ry - 0.5 + sy, 0.028);
    if (dd < 0.01) { const k = smoothstep(0.01, -0.02, dd); p.h += k * 0.14; p.r += k * 40; p.g += k * 44; p.b += k * 50; }
  }
  // conduit lane across the middle of every panel
  const lane = Math.abs(gy - 0.80);
  if (lane < 0.035) {
    const k = 1 - lane / 0.035;
    // #1103: this is painted metal, not a light source; keep it below the lamp cores.
    p.r = (90 + k * 120) * 0.65; p.g = (210 + k * 45) * 0.65; p.b = (235 + k * 20) * 0.65; p.h = 0.5;
  }
  dust(p, 0.14, [110, 120, 130]);
  if (fbm(p.u, p.v, 3, 3, 0.5, 131) > 0.72) rust(p, 0.35, 108);
}, { bump: 1.1, amb: 0.40, spec: 0.30, specPow: 34, ao: 0.55, grain: 7 });

/* #466: this tile is ABATOIR CORE's `wall2` - the minority face, 22% of faces by pickWallTex - and it
   was the one thing in that level that did not belong to it. ABATOIR is a wet red interior (WT.MUSCLE
   walls, FLOORS.FLESH deck, a SINEW ceiling); TECH2 wore QUILTED PURPLE PANELLING (a 96/62/118 albedo,
   a 255/120/190 emissive seam and a violet dust), so on the inside corner of a room the generator put a
   salmon fibre face beside a violet one. The issue's census is an AREA census and it already read ABATOIR
   as 73-76% one red family: the panel is small in the frame and large to the eye, which is exactly why it
   is the defect. What #466's acceptance asks for is one family carrying a level and AT MOST ONE accent
   allowed to disagree, and ABATOIR already spends that accent on its lamp field (`lampCol: [190, 255,
   150]`, js/20_level.js:46) - so the panel was the second accent and it is the one that goes.
   The fix is the PALETTE, not the STRUCTURE, and that order is deliberate:
   - the albedo is an oxblood over the same quilt, at the PURPLE TILE'S OWN Rec.709 luma (142/54/55 is
     72.8 against 96/62/118's 73.2, and every term below it is a multiplier of v, so the whole tile lands
     where it sat). `matband` prints the same wall spread and `exposure` prints the same four medians; a
     re-tone that moved a level's median would be a value change made at the hue term, which is the wrong
     term (#416 owns the value band and #369 owns the mean-albedo order).
   - the seam stops being a magenta filament and becomes a hot AMBER one, which is in the red family
     under any lamp because an emissive texel is exempt from scene light (js/10_assets.js matTex: an
     emissive texel is a light source, not a surface). Its luma is held to the magenta's to within seven
     points so the exempt-area census `matband` prints does not move.
   - the dust is a rust-brown wash instead of a violet one.
   What is NOT changed: no `alb`, no `amb`, no `spec`, no bump, no grain, no emissive AREA. The quilt, the
   seams and the darkness are this tile's own, and a technical panelling is what a drained cutting room
   would actually be lined with - it is the colour that was wrong, not the panelling. */
WTEX.TECH2 = matTex(T2, T2, p => {
  const gx = (p.u * 3) % 1, gy = (p.v * 3) % 1;
  const hx = Math.abs(gx - 0.5), hy = Math.abs(gy - 0.5);
  const cell = smoothstep(0.5, 0.44, Math.max(hx, hy) + Math.min(hx, hy) * 0.35);
  const n = fbm(p.u * 2, p.v * 0.8, 8, 3, 0.55, 21);           // #889: u stretch 5 -> 2, base 7 -> 8; top octave 140 -> 64 in u
  let v = 0.78 + n * 0.4;
  p.r = 145 * v; p.g = 55 * v; p.b = 56 * v;                        // #466: oxblood, not violet - same luma
  p.h = 0.55 + cell * 0.16 + (n - 0.5) * 0.05;
  const seam = 1 - cell;
  p.h -= seam * 0.18;
  const vein = smoothstep(0.030, 0.0, Math.abs(gy - 0.5) - 0.0) * (1 - cell);
  if (vein > 0.1) { p.r = 205; p.g = 118 + 60 * n; p.b = 55; p.h = 0.52; p.e = 1; }   // #466: amber filament
  dust(p, 0.20, [84, 52, 46]);                                      // #466: rust dust
  grain(p, 16, 9, 16);                                        // #889 second half: base 20 -> 16; top octave 80 -> 64, amplitude 16 as authored
}, { bump: 1.0, amb: 0.40, spec: 0.26, specPow: 30, ao: 0.6, grain: 7, alb: 1.14 });   // #416: the darkest wall tile in the table at 82.3 mean luma, raised into band

WTEX.METAL = matTex(T2, T2, p => {
  const n = fbm(p.u * 2, p.v * 0.5, 8, 3, 0.55, 17);           // #889: u stretch 8 -> 2, base 9 -> 8; top octave 288 -> 64 in u, v holds at 16
  let v = 0.82 + n * 0.36;
  p.r = 104 * v; p.g = 110 * v; p.b = 120 * v;
  p.h = 0.62 + (n - 0.5) * 0.05;
  // hazard chevrons
  const ch = ((p.u + p.v) * 6) % 1;
  if (ch < 0.34) { const k = smoothstep(0.34, 0.30, ch); p.r += (166 - p.r) * k * 0.8; p.g += (132 - p.g) * k * 0.8; p.b += (34 - p.b) * k * 0.8; p.h += k * 0.03; }
  // diamond tread
  const tx = Math.abs(((p.u * 9) % 1) - 0.5) * 2, ty = Math.abs(((p.v * 9) % 1) - 0.5) * 2;
  const dia = 1 - smoothstep(0.35, 0.9, Math.min(Math.abs(tx - ty), Math.abs(tx + ty - 1) + 0.3));
  p.h += dia * 0.13;
  if (dia > 0.4) { p.r += 22; p.g += 24; p.b += 26; }
  const seam = smoothstep(0.02, -0.02, Math.abs(((p.v * 2) % 1) - 0.5) - 0.48);
  p.h -= seam * 0.2;
  const bx = ((p.u * 4) % 1) - 0.5, by = ((p.v * 4) % 1) - 0.5;
  const bolt = sdCircle(Math.abs(bx) - 0.34, Math.abs(by) - 0.34, 0.045);
  if (bolt < 0.01) { const k = smoothstep(0.01, -0.02, bolt); p.h += k * 0.16; p.r += k * 30; p.g += k * 32; p.b += k * 36; }
  rust(p, 0.55, 88);
  dust(p, 0.16, [120, 118, 112]);
}, { bump: 1.2, amb: 0.40, spec: 0.34, specPow: 40, ao: 0.5, grain: 8, alb: 0.86 });   // #416: brightest wall tile at 153.2 mean luma, pulled into band; spec 0.42 -> 0.34 so its highlight stops reaching white across 1% of the tile

WTEX.FLESH = matTex(T2, T2, p => {
  const n = fbm(p.u, p.v, 5, 4, 0.55, 3);
  const lump = fbm(p.u, p.v, 3, 3, 0.5, 41);
  let v = 0.7 + n * 0.55 + (lump - 0.5) * 0.35;
  p.r = 150 * v; p.g = 50 * v + 8; p.b = 62 * v + 10;
  p.h = 0.58 + (lump - 0.5) * 0.22 + (n - 0.5) * 0.08;
  // vein network - and the thickest cores carry their own light
  const vk = veinMask(p, 0.16, 4, 66);
  if (vk > 0) { p.r += (60 - p.r) * vk * 0.8; p.g += (14 - p.g) * vk * 0.8; p.b += (24 - p.b) * vk * 0.8; p.h += vk * 0.07; }
  if (vk > 0.9) { p.e = 1; p.r = 210; p.g = 60; p.b = 52; }
  // wet membrane sheen patches
  const wet = smoothstep(0.55, 0.9, fbm(p.u, p.v, 9, 3, 0.6, 12));
  p.r += wet * 30; p.g += wet * 12; p.b += wet * 18; p.h += wet * 0.04;
  // pale cartilage nodules
  const nod = smoothstep(0.80, 0.94, fbm(p.u, p.v, 12, 2, 0.5, 88));
  p.r += nod * 60; p.g += nod * 46; p.b += nod * 40; p.h += nod * 0.08;
}, { bump: 1.35, amb: 0.40, spec: 0.5, specPow: 22, ao: 0.7, grain: 9 });

/* #369: ABATOIR CORE's wall. WTEX.FLESH and FLOORS.FLESH are the SAME generator at two scales (same
   fbm seed 3, the same veinMask family), so the largest level in the campaign painted its deck and 78%
   of its wall faces with one pattern in one red - `surface`'s FAMILY row names it as a PRIMARY-face
   collision, and every step, ledge and pit lip in that level is an edge between two things that agree in
   both colour and texture. This is the wall's own meat: fibre BUNDLES running across the surface under
   broad folds, which is a different structure from the deck's lump-and-vein network at the same scale.
   Two deliberate choices, both measured:
   - the MEAN albedo is FLESH's (v averages 0.98 against FLESH's 0.975, and the base channels are the
     same thirds). The level sits under the composited upper anchor that `js/20_level.js` records, so a
     wall material that also moved the light would be an exposure re-record wearing a texture's clothes;
     wall and deck are separated by STRUCTURE, not by brightness, and the FAMILY rule is a material rule.
   - NO emissive vein cores. FLESH carries texels at 210,60,52 with p.e = 1, and an emissive texel is
     exempt from scene light, so a surface wearing them cannot be shaded by the level at all (the same
     finding that took the emissive threads out of CEILS.SINEW). A wall the level can shade down is the
     half of "walls carry the detail, the ceiling sits lowest" that has to stay reachable. */
WTEX.MUSCLE = matTex(T2, T2, p => {
  const fold = fbm(p.u, p.v, 2, 3, 0.55, 61);                 // broad folds the bundles hang in
  /* #416 TAKE SEVEN: the striation is QUIET AT DISTANCE, not quieter in value. 11 bundles a tile, the
     swing #416's earlier pass already halved; both periodic terms now honour `p.avg`, so the mip-carry
     fade above can mix them out the way it mixes FLOORS.METAL's diamond, and `mipCyc: 11` says which
     period that fade keys on. Why a frequency rule and not an amplitude rule, measured at the ABATOIR
     CORE 10 m seat (luma of slope per screen px behind a body whose own surface reads 2.51, shipped
     3.93): taking the swing to 0.12 at the SAME period bought 3.27 and taking the period from 11 bundles
     to 4 bought 6.05 - WORSE, because a coarser pattern is one the mip chain still carries to that
     distance, where it lands as a low-frequency stripe instead of a wash. Past the sampling limit a
     pattern IS slope, which is the same finding #19 took thirteen to land for the deck, and the answer
     there was this same mechanism: attenuate the term by how many texels of the level one of its cycles
     spans, mixing toward the material baked with the term pinned at its own mean. So the bundles stay
     11 a tile and keep their full swing in mip 0 - under the lamp at arm's length this is still the same
     meat, bundles, folds, wet seams and albedo exactly where #369 left them - and past a couple of
     metres they average out instead of beating. Measured: 2.12 at that seat, under his own 2.51, so the
     paint behind him is now the quieter of the two. Mean held by construction (see the p.avg note in
     matTex): matband's MUSCLE figure and the level's exposure medians are the check. */
  const fib = p.avg ? 0.5 : 0.50 + 0.24 * Math.sin((p.u * 11 + fold * 1.1) * Math.PI * 2);   // 11 bundles a tile, tileable; #416 took the swing from +-0.50 to +-0.24
  const grain = p.avg ? 0.5 : fbm(p.u, p.v, 16, 3, 0.5, 17);  // #889: 24 -> 16; top octave 96 -> 64. Fine meat grain along the bundles; pinned in the mean-only bake for the same reason
  let v = 0.98 + (fib - 0.5) * 0.24 + (fold - 0.5) * 0.30 + (grain - 0.5) * 0.10;
  p.r = 148 * v; p.g = 52 * v + 10; p.b = 66 * v + 12;
  p.h = 0.58 + (fib - 0.5) * 0.26 + (fold - 0.5) * 0.12 + (grain - 0.5) * 0.05;
  // the seam between two bundles reads cooler and wetter, so the striation survives flat lamp light
  const gap = smoothstep(0.22, 0.0, fib);
  p.r -= gap * 26; p.g -= gap * 4; p.b += gap * 6; p.h -= gap * 0.14;
  const wet = smoothstep(0.62, 0.94, fbm(p.u, p.v, 9, 3, 0.6, 12));
  p.r += wet * 26; p.g += wet * 11; p.b += wet * 16; p.h += wet * 0.04;
}, { bump: 1.5, amb: 0.40, spec: 0.46, specPow: 22, ao: 0.72, grain: 5, alb: 1.14, mipCyc: 11 });   // #416: the busiest tile in the table at 35.6 luma of mean step per 2 px - ABATOIR's wall was the sharpest thing in front of a body standing on it; mipCyc names the striation's 11 cycles a tile to the mip-carry fade

WTEX.GRATE = matTex(T2, T2, p => {
  const gx = (p.u * 4) % 1, gy = (p.v * 4) % 1;
  const bar = Math.min(Math.abs(gx - 0.5), Math.abs(gy - 0.5));
  const solid = smoothstep(0.10, 0.16, bar);
  const n = fbm(p.u * 2, p.v * 0.7, 8, 3, 0.55, 29);           // #889: u stretch 7 -> 2; top octave 224 -> 64 in u, v holds at 22.4
  let v = 0.8 + n * 0.4;
  p.r = 96 * v; p.g = 100 * v; p.b = 108 * v;
  p.h = 0.42 + solid * 0.24 + (n - 0.5) * 0.04;
  if (solid < 0.5) { p.r = 12; p.g = 13; p.b = 16; }         // see-through gap stays pitch dark
  const wear = smoothstep(0.45, 0.8, fbm(p.u, p.v, 4, 3, 0.6, 33));
  p.r += wear * 26; p.g += wear * 26; p.b += wear * 28;
  rust(p, 0.5, 61);
}, { bump: 1.1, amb: 0.44, spec: 0.34, specPow: 34, ao: 0.9, grain: 8, alb: 1.12 });   // #416: darkest tile in the table at 81.8 - the dark GAP texels stay at 12,13,16, so this lifts the bars, not the holes

/* #369: THE STACK's wall. Its deck is FLOORS.STONE and the level used to paint 78% of its wall faces
   with WTEX.STONE - the SAME masonry-and-mortor family at a different scale - so the edge between "the
   floor you are on" and "the face in front of you" joined two things that agree in colour and in
   texture, in a level whose whole idea is an edge you can fall off. The ruling on that collision is on
   the issue; this is the material that answers it. Two constraints, both measured:
   - the MEAN ALBEDO is WTEX.STONE's (r averages ~152 against its ~155). The first attempt at this change
     used WT.CONCRETE and moved the family without moving the picture: `surface`'s WALL row fell from
     26.6 luma of deck-vs-wall separation across 79% of the frame's width to 16.2 across 57%, because
     CONCRETE's 130-grey base is DARKER than the stone it replaced while the deck under this level's
     `floorBias: 0.18` did not move. A family rule paid for by giving up the luminance gap is a worse
     picture wearing a green row, so this is a different STRUCTURE at the brightness the level had.
   - the STRUCTURE is rectified ashlar: tall squarish blocks, incised narrow joints, a pour lift line
     across each course and tie holes at their quarter points. No mortar beds, no flagstone jitter, so
     at any distance the face reads as a wall the eye is looking AT rather than the floor carried upward.
   No emissive texels, for the same reason MUSCLE has none: an emissive texel is exempt from scene light,
   so a surface wearing them cannot be shaded by the level at all. */
WTEX.SLAB = matTex(T2, T2, p => {
  const by = p.v * 2, ry = Math.floor(by), fy = by - ry;              // 2 courses a tile: tall blocks
  const off = (ry & 1) ? 0.5 : 0;
  const bx = (p.u + off) * 3, rx = Math.floor(bx), fx = bx - rx;
  const ex = Math.min(fx, 1 - fx) * 3, ey = Math.min(fy, 1 - fy) * 2;
  const joint = 1 - smoothstep(0.03, 0.075, Math.min(ex, ey));        // incised, rectified, narrow
  const j = hash2(rx * 7 + ry * 13, 23);
  const n = fbm(p.u, p.v, 6, 4, 0.56, 41);
  let v = 0.80 + j * 0.20 + n * 0.34;                                 // mean albedo 145: WTEX.STONE's own
  p.r = 130 * v; p.g = 130 * v; p.b = 136 * v;
  p.h = 0.70 + (n - 0.5) * 0.10 + (j - 0.5) * 0.06;
  // the joint is a shadow line, not a colour: it drops the height and only darkens a little
  p.r -= joint * 36; p.g -= joint * 35; p.b -= joint * 32; p.h -= joint * 0.24;
  const lift = 1 - smoothstep(0.0, 0.025, Math.abs(fy - 0.5));        // form lift across each course
  p.r -= lift * 15; p.g -= lift * 15; p.b -= lift * 13; p.h -= lift * 0.09;
  const tie = smoothstep(0.03, -0.03, Math.min(sdCircle(fx - 0.25, fy - 0.5, 0.035),
                                                 sdCircle(fx - 0.75, fy - 0.5, 0.035)));
  p.r -= tie * 40; p.g -= tie * 38; p.b -= tie * 34; p.h -= tie * 0.22;
  const streak = fbm(p.u * 2, p.v * 0.4, 8, 3, 0.6, 77);              // #889: u stretch 3 -> 2; top octave 96 -> 64. Damp runs from the joints down
  const st = smoothstep(0.55, 0.9, streak) * 0.30;
  p.r -= st * 20; p.g -= st * 22; p.b -= st * 14; p.h -= st * 0.05;
  grain(p, 20, 26, 16);                                       // #889 second half: base 30 -> 16; top octave 120 -> 64, amplitude 20 as authored - the coarsest mottle in the family, and the one a wall at 6 m was shuffling
}, { bump: 1.15, amb: 0.44, spec: 0.06, specPow: 26, ao: 0.78, grain: 11, alb: 0.89 });   // #416: moves WITH WTEX.STONE's alb, so #369's "authored at the deck's own mean albedo" still holds

const WALLS = [];
const WT = {};
/* MUSCLE and SLAB are APPENDED, not inserted: WT's values are indices into WALLS, and a level's `wall`
   field is one of those numbers in every recorded frame, so a renumbering would move frames no change
   touched. */
['BRICK', 'TECH', 'STONE', 'METAL', 'FLESH', 'TECH2', 'CONCRETE', 'GRATE', 'MUSCLE', 'SLAB'].forEach((k, i) => { WALLS.push(WTEX[k]); WT[k] = i + 1; });

/* ============================ FLOORS / CEILINGS ============================ */
const FLOORS = {}, CEILS = {};
FLOORS.CONCRETE = matTex(T2, T2, p => {
  const jx = Math.abs(((p.u * 2) % 1) - 0.5) * 2, jy = Math.abs(((p.v * 2) % 1) - 0.5) * 2;
  const grout = smoothstep(0.94, 1, Math.max(jx, jy));
  const n = fbm(p.u, p.v, 6, 4, 0.55, 11);
  let v = 0.76 + n * 0.45;
  p.r = 96 * v; p.g = 96 * v; p.b = 100 * v;
  p.h = 0.6 - grout * 0.2 + (n - 0.5) * 0.07;
  const ag = fbm(p.u, p.v, 30, 2, 0.5, 3);
  p.h += (ag - 0.5) * 0.05; p.r += (ag - 0.5) * 26; p.g += (ag - 0.5) * 24; p.b += (ag - 0.5) * 20;
  dust(p, 0.22, [120, 116, 108]);
  cracks(p, 0.05, 0.08, 4, 51, [56, 56, 60]);
}, { bump: 0.9, amb: 0.5, spec: 0.14, specPow: 18, ao: 0.5, grain: 5, mipSpk: 1 });
FLOORS.TILE = matTex(T2, T2, p => {
  const gx = (p.u * 4) % 1, gy = (p.v * 4) % 1;
  const d = Math.max(Math.abs(gx - 0.5) - 0.46, Math.abs(gy - 0.5) - 0.46);
  const grout = smoothstep(-0.01, 0.03, d);
  const id = ((p.v * 4) | 0) * 8 + ((p.u * 4) | 0);
  const j = hash2(id, 5);
  const n = fbm(p.u, p.v, 10, 3, 0.6, 19);
  let base = 150 + j * 40;
  p.r = base * 0.92; p.g = base * 0.94; p.b = base * 0.9;
  p.r += (n - 0.5) * 22; p.g += (n - 0.5) * 22; p.b += (n - 0.5) * 24;
  p.h = 0.66 - grout * 0.24;
  // chipped corners
  const cx = Math.abs(gx - 0.5) - 0.44, cy = Math.abs(gy - 0.5) - 0.44;
  const chip = smoothstep(0.5, 0.9, Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) * 3.6 + hash2(id, 9) * 0.4);
  p.h -= chip * 0.12; p.r -= chip * 30; p.g -= chip * 28; p.b -= chip * 22;
  dust(p, 0.26, [104, 100, 92]);
}, { bump: 0.85, amb: 0.48, spec: 0.34, specPow: 44, ao: 0.7, grain: 5, alb: 0.81, mipSpk: 1 });   // #416: the glaring near-white tile of the issue's first sentence - brightest tile in the game at 166.7 mean luma
FLOORS.METAL = matTex(T2, T2, p => {
  const n = fbm(p.u * 7, p.v * 0.7, 2, 3, 0.55, 23);
  let v = 0.82 + n * 0.4;
  p.r = 78 * v; p.g = 84 * v; p.b = 94 * v;
  p.h = 0.6 + (n - 0.5) * 0.05;
  /* anti-slip raised diamond rows. #19 take thirteen: this is one of the two terms the issue's scope
     call measured as the owner of RING TRANSPORT's fan (6 cycles per tile ALONG EACH AXIS, and the
     ridges run diagonally, so the highest frequency in it is 6*sqrt2 cycles per tile - which is exactly
     why a minified copy of it fans). `p.avg` is the mean-only bake the mip blend mixes toward, and
     MATDIA_MEAN is this term's own mean over one period cell, so the mean bake differs from the normal
     one by NOTHING but the removal of the pattern. */
  const tx = Math.abs(((p.u * 6) % 1) - 0.5) * 2, ty = Math.abs(((p.v * 6) % 1) - 0.5) * 2;
  const dia = p.avg ? MATDIA_MEAN : 1 - smoothstep(0.30, 0.95, Math.abs(tx - ty));
  p.h += dia * 0.22; p.r += dia * 30; p.g += dia * 32; p.b += dia * 34;
  const seam = smoothstep(0.025, -0.02, Math.abs(((p.v * 1) % 1) - 0.5) - 0.485);
  p.h -= seam * 0.24;
  for (const sx of [-0.26, 0.26]) {
    const b = sdCircle((p.u % 1) - 0.5 + sx, ((p.v * 1) % 1) - 0.5, 0.032);
    if (b < 0.012) { const k = smoothstep(0.012, -0.02, b); p.h += k * 0.16; p.r += k * 34; p.g += k * 36; p.b += k * 40; }
  }
  rust(p, 0.42, 73);
  dust(p, 0.14, [110, 112, 116]);
}, { bump: 1.2, amb: 0.46, spec: 0.30, specPow: 46, ao: 0.55, grain: 5, alb: 0.86, mipCyc: MATDIA_CYC, mipSpk: 1 });   // #495 TAKE FOUR: 0.95 -> 0.86 - the deck pays part of the roof's lift, so the frame is traded and not brightened; `exposure`'s medians move up by at most 4 lumas across the four sectors and stay in window.   // #416: spec 0.44 -> 0.30 - this deck's own 1%-clipping highlight measured 249 luma, i.e. 1% of the floor read as a mirror
FLOORS.STONE = matTex(T2, T2, p => {
  // irregular flagstones from a jittered grid
  const s = 3, gx = p.u * s, gy = p.v * s;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let bx = ix + 0.5 + (hash2(ix, iy) - 0.5) * 0.5, by = iy + 0.5 + (hash2(iy, ix + 9) - 0.5) * 0.5;
  let best = 1e9, bid = 0;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const jx = ix + ox, jy = iy + oy;
    const cx = jx + 0.5 + (hash2(jx, jy) - 0.5) * 0.5, cy = jy + 0.5 + (hash2(jy, jx + 9) - 0.5) * 0.5;
    const dd = (gx - cx) * (gx - cx) + (gy - cy) * (gy - cy);
    if (dd < best) { best = dd; bid = jy * 32 + jx; bx = cx; by = cy; }
  }
  const r = Math.sqrt(best);
  const edge = smoothstep(0.34, 0.46, r * 1.0);
  const j = hash2(bid, 4), n = fbm(p.u, p.v, 6, 4, 0.58, 27);
  let v = 0.6 + j * 0.45 + (n - 0.5) * 0.4;
  p.r = 88 * v + 18; p.g = 90 * v + 18; p.b = 86 * v + 18;
  p.h = 0.64 - edge * 0.2 + (n - 0.5) * 0.12;
  /* #466: THE DECK'S GROWTH COMES INTO THE FAMILY. This tile is the deck of ARCHIVE SUBLEVEL and
     THE STACK (js/20_level.js:12, :87), both lit by lampCol [255, 196, 120] - an amber sector. Its
     growth was `moss(p, 0.4, 15)`, the strongest dose in the table (BRICK 0.20, WTEX.STONE 0.34),
     pulling 44/86/40 - hue 115, a vegetation green - over the largest surface in the frame. Measured
     at the two seats this tile is worn by (bands: rows 2-16 % / 46-54 % / 80-95 %, cols 20-80 %, main
     at d842054): ARCHIVE ceiling h22, wall h23, DECK h50; THE STACK ceiling h254 at saturation 0.07,
     wall h33, DECK h63. The wall and the ceiling of each of these two sectors sit in one warm family
     and the floor - the surface the player looks at most - sits 27 and 30 degrees of hue away from it.
     This is the same defect #487 fixed one band higher in the frame: there the CEILING wore the DECK's
     moss generator; here the deck wears it at four times the dose, and it is the last surface in the
     campaign whose hue is set by a shared generator instead of by the level.
     What the fix is NOT: not less growth (the mottle is the deck's only large-scale variation and its
     relief is what makes a flagstone read as a flagstone) and not a re-light. What it IS: the same
     mottle, at the same height and the same coverage, pulled toward a dry lichen brown - rust-coloured
     mineral and dead growth, which is what a dry vault and a stone archive actually hold - at the GREEN
     TARGET'S OWN Rec.709 luma (84 / 73 / 51 is 73.750 against 44/86/40's 73.750, at hue 40 against the
     green's 115 - the same amount of colour, rotated into the sector's own warm family). A lerp toward a
     constant of the same luma leaves every texel's luminance exactly where it was, so `matband` prints
     this tile's main's 103.9 mean and its 1.44x floor spread, `exposure` prints main's medians, and
     `contrast`'s edge rows cannot move: the only axis that moved is chroma. `alb`, `amb`, `spec`, bump,
     grain, `dust`, lamp and every per-level bias are untouched.
     The two other callers of `moss()` keep the default green and therefore their bytes: WTEX.BRICK
     (ARCHIVE's primary wall, where the growth reads as damp at the foot of a wall and is in family
     against brick) and WTEX.STONE (a wall tile no level selects). L1 and L2 - RING TRANSPORT and
     ABATOIR CORE, which wear METAL and FLESH decks - are the level-scoped control on flatparity/cull. */
  moss(p, 0.4, 15, [84, 73, 51]);
  dust(p, 0.2, [92, 90, 84]);
}, { bump: 1.1, amb: 0.5, spec: 0.08, specPow: 20, ao: 0.8, grain: 5, alb: 0.97, mipSpk: 1 });   // #495 TAKE FOUR: 1.05 -> 0.97, the same trade on the deck ARCHIVE SUBLEVEL walks on.
FLOORS.FLESH = matTex(T2, T2, p => {
  const n = fbm(p.u, p.v, 5, 4, 0.55, 3);
  let v = 0.66 + n * 0.6;
  /* #466, the DECK half: the deck's authored HUE was the WALL's. WTEX.MUSCLE (js/10_assets.js:362) is
     authored at 148/62/78 - hue 348.8 - and this tile was authored at 92v+12 / 28v+6 / 38v+8, which is
     104/34/46 at v = 1, hue 349.7. NINE TENTHS OF A DEGREE apart: #369 chose "the base channels are the
     same thirds" on MEAN-ALBEDO grounds and separated the two surfaces by structure alone, so the deck is
     the wall's own colour at 61 % of its brightness. At ABATOIR's arrival seat (`view.js scene 2 0`) that
     is what the eye gets: the wall band and the deck band both sample to h11 and the one edge the player
     has to read in a level of pits and lips - which side of the lip they are on - exists only where a lamp
     happens to fall on it. That is the same defect #466 names for the ceiling (#487) and for `wall2`
     (#474), in the third surface of the level, and it is a HUE defect: `matband` reads this tile's VALUE
     correctly (94.5, the floor family's darkest) and `exposure` reads the level's median correctly.
     What moves is the authored hue and nothing else, solved against BOTH luma sums so neither probe can
     see it: the Rec.709 sum over the per-unit-v multipliers (0.2126R + 0.7152G + 0.0722B = 42.33, which is
     what `matband` prints as this tile's mean) AND the LAMP-WEIGHTED sum (0.1584R + 0.7152G + 0.0424B =
     36.22 - the same channels after lampCol [190, 255, 150], which is what `exposure`'s medians and
     `flatparity`'s means actually integrate). Two equations, three unknowns, one free axis: that axis is
     the hue, and it is the only one taken. The additive +12/+6/+8 stay, so the deck's darkest texels keep
     their own value too. MEASURED at this edit: the deck band at `scene 2 0` rows 80-95 % reads h10 s0.44
     L76.1 on main and h358 s0.32 L76.2 here - the luminance of the surface is main's to a tenth, its hue
     moves 12 deg; the wall band of the same frame is h8 both sides of the edit, so the deck-to-wall gap
     goes from 2 deg to 10 deg and the floor stops being the wall's colour. `matband` reads this tile 94.6
     against main's 94.5 and the floor spread 1.44x UNCHANGED; that tenth is the vein-core lerp below, whose
     TARGET is an absolute colour, so its delta grows a hair when the base's channels move - it is not a
     value authored here and no threshold moved with it.
     The direction is set by the lamp, not by taste. A g-heavy lamp rotates every surface toward yellow, so
     the only rotation that SURVIVES it is the one away from the wall's orange-red toward a cooler, drain-
     dark red. Going the other way along the same iso-value curve (R 100-110, B 5-23, authored h1-11) lands
     the deck's LIT hue on MUSCLE's to within half a degree: the lamp would undo the edit and the falsifier
     - the two bands no longer agreeing - would fail.
     `FLOORS.FLESH` is worn by exactly one level (`js/20_level.js:46`), so ARCHIVE / RING / THE STACK come
     back byte-identical on flatparity and cull - the level-scoped control. Untouched: the vein and crest
     lerps below, `bump`, `amb`, `spec`, `ao`, `grain`, `alb`, no lamp, no bias, no height. */
  p.r = 83 * v + 12; p.g = 29 * v + 6; p.b = 55 * v + 8;                          // #466: hue off MUSCLE's, both luma sums held
  p.h = 0.58 + (n - 0.5) * 0.16;
  /* #416 take two: the vein CORES used to be emissive - `p.e = 1` at 208,74,66. An emissive texel is a
     light SOURCE, not a surface: js/40_render.js reads its alpha byte 253 as a FLAG and gives it no AMB,
     no scene light and no lamp ramp. So 5.6% of ABATOIR CORE's deck sat at luma 149 whatever the lamp
     did - brighter than every wall face in the table, in a lit room and in a dark one - and a body
     standing on the deck lost its silhouette to a network of paint the level cannot shade down. That is
     the half of this issue `alb` cannot reach (#438 scaled the painted albedo and deliberately skipped
     emissive texels) and the half `matband` prints as exempt area.
     The cores are now RAISES in the hide: a paler, drier albedo plus a bump crest, so the highlight sits
     where the lamp actually is and the level can shade the whole deck. This is the treatment #369 gave
     CEILS.SINEW's veins for the same reason, one file and one tile later. Measured on the baked tiles at
     this head: exempt area 5.6% -> NONE (the tile no longer appears in `matband`'s exempt census at all),
     grain 23.4 -> 20.7, tile mean 92.3 -> 94.5, floor family spread 1.47x -> 1.44x. `grain` goes 9 -> 7
     and `alb` 1.08 -> 1.17: the speckle cut is the grain half of the issue on the noisiest tile in the
     table, and the albedo lift buys back the mean that dropping the flag cost, so the repaint does not
     trade the loudest background for a wider band. Both stay inside the bands #438 set - the 24 grain
     band and the 1.5x family cap - and neither threshold moved. */
  const vk = veinMask(p, 0.18, 5, 44);
  p.r += (200 - p.r) * vk * 0.35; p.g += (60 - p.g) * vk * 0.5; p.b += (70 - p.b) * vk * 0.5; p.h += vk * 0.1;
  if (vk > 0.9) { p.r += (126 - p.r) * 0.5; p.g += (78 - p.g) * 0.5; p.b += (74 - p.b) * 0.5; p.h += 0.05; }
  const pool = smoothstep(0.62, 0.86, fbm(p.u, p.v, 3, 3, 0.6, 92));
  p.r -= pool * 26; p.g -= pool * 12; p.b -= pool * 6; p.h -= pool * 0.05;
}, { bump: 1.3, amb: 0.42, spec: 0.55, specPow: 20, ao: 0.7, grain: 5, alb: 1.12, mipSpk: 1 });   // #495 TAKE FIVE: 1.17 -> 1.12. This deck is worn by ABATOIR CORE alone (js/20_level.js:96), which is what makes it the level-scoped half of the trade: its roof tile came up and this came down, so that sector's frame is traded and not brightened. Bounded by #416's family bar, not by taste - `matband`'s floor spread is 136.0 / 91.7 = 1.48x against MAXFAM 1.5, so this is within four hundredths of the darkest the floor family permits; going further would have widened a threshold, which is not this issue's currency. The deck band at `surface` L2 cam0 comes down 84.7 -> 82.9 (a 2.1% move on a surface the player reads enemies against), and the SEAM/WALL/PROP rows on this level are green beside it.

CEILS.CONCRETE = matTex(T2, T2, p => {
  const sx = (p.u * 2) % 1, sy = (p.v * 2) % 1;
  const seam = Math.max(Math.abs(sx - 0.5) - 0.46, Math.abs(sy - 0.5) - 0.46);
  const sk = smoothstep(-0.015, 0.02, seam);
  const n = fbm(p.u, p.v, 4, 4, 0.55, 61);
  let v = 0.46 + n * 0.3;
  p.r = 78 * v; p.g = 79 * v; p.b = 86 * v;                      // cooler and darker than any floor, so overhead reads as overhead
  p.h = 0.6 - sk * 0.22 + (n - 0.5) * 0.08;
  const pit = smoothstep(0.74, 0.9, fbm(p.u * 2, p.v * 2, 4, 2, 0.5, 23));
  p.h -= pit * 0.1; p.r -= pit * 12; p.g -= pit * 11; p.b -= pit * 9;
  const soot = smoothstep(0.55, 0.95, fbm(p.u * 1.6, p.v * 1.6, 4, 3, 0.6, 13));
  p.r -= soot * 20; p.g -= soot * 19; p.b -= soot * 15;
  cracks(p, 0.05, 0.08, 3, 27, [24, 24, 28]);
  ceilBlocks(p, 6);                                 // #495: slab joints at a mip-carryable scale (see ceilBlocks)
}, { bump: 1.1, amb: 0.42, spec: 0.03, ao: 0.8, grain: 2, alb: 1.72, hR: 4 });   // #19 TAKE TWENTY-ONE: grain 5 -> 2 and hR 4 - see the CEILS.SOFFIT note and matTex's hR comment. ARCHIVE SUBLEVEL's roof.
CEILS.PANEL = matTex(T2, T2, p => {
  const gx = (p.u * 4) % 1, gy = (p.v * 4) % 1;
  const d = Math.max(Math.abs(gx - 0.5) - 0.42, Math.abs(gy - 0.5) - 0.42);
  const seam = p.avg ? MATPAN_MEAN : smoothstep(-0.02, 0.10, d);   // #19: see FLOORS.METAL's diamond
  const n = fbm(p.u, p.v, 4, 3, 0.55, 71);
  let v = 0.44 + n * 0.3;
  p.r = 58 * v; p.g = 66 * v; p.b = 80 * v;
  p.h = 0.56 - seam * 0.22 + (n - 0.5) * 0.03;
  if (Math.hypot(((gx * 2) % 1) - 0.5, ((gy * 2) % 1) - 0.5) < 0.09) { p.h += 0.08; p.r += 14; p.g += 14; p.b += 14; }
  const vent = Math.abs(gy - 0.5) < 0.32 && Math.abs(gx - 0.5) < 0.22 && ((p.v * 4) | 0) % 3 === 0;
  if (vent) { const s = Math.sin(gy * 24) * 0.5 + 0.5; p.h -= s * 0.2; p.r -= s * 20; p.g -= s * 20; p.b -= s * 18; }
  dust(p, 0.12, [62, 66, 74]);
  ceilBlocks(p, 6);                                 // #495: the 4x4 panels are grouped into slab bays
}, { bump: 1.1, amb: 0.44, spec: 0.14, specPow: 26, ao: 0.75, grain: 2, mipCyc: 4, alb: 1.79, hR: 4 });   // #19 TAKE TWENTY-ONE: grain 5 -> 2 and hR 4 on RING TRANSPORT's roof, the sector whose ceiling streak measures worst.
/* #495: the ROCK paint is a NAMED function now, because THE STACK wears a second instance of it. Same
   rock, two scales of the same story: ARCHIVE SUBLEVEL's low ceiling and the finale's vault are one
   material family, and only the finale's roof is pale enough to carry its own amber fog. See CEILS.VAULT
   below and js/20_level.js's THE STACK declaration. */
const rockPaint = p => {
  const strata = Math.sin(p.v * 12 + turb(p.u * 2, p.v * 2, 3, 3, 51) * 2.2) * 0.5 + 0.5;
  const n = turb(p.u, p.v, 4, 4, 57);
  let v = 0.389 + n * 0.42 + strata * 0.14;
  p.r = 70 * v; p.g = 68 * v; p.b = 70 * v;                       // desaturated: the warm browns belong to the floor
  p.h = 0.44 + n * 0.3 + strata * 0.1;
  const knob = smoothstep(0.72, 0.95, fbm(p.u * 2, p.v * 2, 4, 3, 0.55, 19));
  p.h += knob * 0.2; p.r += knob * 10; p.g += knob * 10; p.b += knob * 12;
  const wet = smoothstep(0.72, 0.94, fbm(p.u * 2, p.v * 2, 4, 3, 0.6, 33));
  p.r += wet * 10; p.g += wet * 11; p.b += wet * 14;
  /* #466: GROWTH COMES OFF THE CEILING. `moss()` sat here at amt 0.1 - the same generator, at the same
     scale, pulling toward the same RGB 44/86/40 that paints this level-s DECK - so the surface above
     you carried the surface below you and the ceiling-to-deck seam existed only where a lamp happened
     to fall. Measured on main at this level's arrival seat (bands: rows 2-16 % / 46-54 % / 80-95 %,
     cols 20-80 %): ARCHIVE SUBLEVEL ceiling rgb(34,30,21) h41 s0.40 against deck rgb(61,58,43) h50 -
     NINE degrees apart, inside the noise of one hue; THE STACK ceiling rgb(60,61,60) at saturation
     0.02, which reads as unpainted concrete rather than as a surface somebody's lamp is touching.
     Growth needs standing water at the foot of a wall. What reaches a ceiling is water that ran and
     dried, and what it leaves is mineral: a dry, pale, DIRECTIONAL film stretched along the strata the
     tile already draws, not a patch of the deck.
     The film is authored LUMA-NEUTRAL BY CONSTRUCTION rather than by tuning: every texel is pulled
     toward its OWN Rec.709 luma scaled by `dry * 1.03` (the 1.03 is the small lift the moss's
     brighter target used to contribute, and it is the only number here chosen against `matband` - the
     tile prints main's 53.7 either side of it), so a ceiling pixel changes its colour and not its
     brightness, in the weighting the renderer itself uses (js/40_render.js:2777). That is why the two
     levels that wear this tile keep their `exposure` medians and their `matband` ceiling rows, and why
     what moves on the flatparity frames is pixels, not exposure. CEILS.PANEL and CEILS.SINEW - RING
     TRANSPORT and ABATOIR CORE - are untouched, which is the level-scoped control on those frames.
     No `alb`, `amb`, `spec`, bump, grain, lamp, bias or height is touched. */
  // #495: the bedding planes are broken into bays, so the strata read as SLABS and not as one wash
  ceilBlocks(p, 7);
  const run = fbm(p.u * 1.1, p.v * 2, 3, 3, 0.5, 71) * fbm(p.u * 2, p.v * 2, 4, 3, 0.5, 74) * 3.1;
  const dry = smoothstep(0.89, 1.35, run) * 0.85;
  if (dry > 0) {
    const own = (0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b) * 1.03;
    p.r += (own - p.r) * dry; p.g += (own - p.g) * dry; p.b += (own - p.b) * dry + dry * 42;
    p.h += dry * 0.03;
  }
};
CEILS.ROCK = matTex(T2, T2, rockPaint, { bump: 1.6, amb: 0.4, spec: 0.07, ao: 0.9, grain: 2, alb: 1.60, hR: 4 });   // #19 TAKE TWENTY-ONE: grain 5 -> 2 and hR 4 on ARCHIVE's rock roof.
/* #495 THE ROOF WAS THE DARKEST THING IN THE FRAME. THE STACK's ceiling is the same rock as ARCHIVE's,
   over a deck the level itself lifts (`floorBias: 0.12`) and a room the level lights with `lamps: 0` - so
   the one tile that has to cover the largest overhead area in the campaign was delivering 0.33-0.41x the
   luma of the floor under it (`surface` ORDER at the finale's own seat). ARCHIVE's roof wears the same
   tile over a much darker deck and was already reading at 0.57x, so raising ROCK for both would have put
   ARCHIVE's ceiling within a hair of its own floor (#369's ORDER row is a ceiling-below-deck rule, and
   0.9x is that rule failing slowly). So the finale gets its OWN ceiling instance: the same rock paint at
   a storey-scale albedo, still below every wall and deck tile in the table (`matband`'s ceiling-below-
   every-face row, which bounds what overhead can be worth), and still under the level's own derived
   surface order, which is what keeps the roof from ever out-valuing the walkway it covers. */
CEILS.VAULT = matTex(T2, T2, rockPaint, { bump: 1.5, amb: 0.42, spec: 0.06, ao: 0.95, grain: 2, alb: 1.61, hR: 4 });   // #19 TAKE TWENTY-ONE: the same prefilter on THE STACK's vault.
CEILS.SINEW = matTex(64, 64, p => {
  /* #369: this used to be FLOORS.FLESH at a different scale - 104/40/50 albedo with EMISSIVE veins at
     180,96,60 - so ABATOIR CORE, the largest level in the campaign, put its floor, its walls and its
     ceiling on one red (one rendered frame, whole screen-row bands: ceiling 67.1, far wall 72.1, near
     floor 68.1 mean Rec.601 luminance) and every step, ledge and pit lip in it was an edge between two
     things of the same colour. It now states the rule the other three ceilings already state in their own
     comments - a desaturated, cooler albedo than any floor, so overhead reads as overhead - and its veins
     are RECESSES in the hide rather than the emissive threads the floor owns (an emissive texel is exempt
     from scene light, which is why a ceiling carrying them could not be shaded down at all). The emissive
     removal plus a desaturated albedo, with the level's own ceilBias on top (js/20_level.js:22), takes
     that ceiling band from 67.1 to 48.7 at the same seat, against a wall band that does not move: the
     5.0-point gap the issue measured becomes 23.4, and 17.3 at a second camera. The remaining
     ordering (floorBias / ceilBias / ceilLead) is authored per level and applied in js/40_render.js.
     #466 HUE FAMILY: that albedo was a MAUVE - 92/74/90, hue 314 deg - and ABATOIR CORE's world is
     red. At the level's spawn seat (`view.js scene 2 0`) main's frame reads wall h8, floor h10 and
     ceiling h49: a silt-yellow overhead surface 41 deg off the wall it meets, saturated enough to see
     and dull enough to read as a mistake rather than as an accent, in the one level whose theme is a
     single wet interior. The other three levels' seats each put every surface in one family (RING
     h205/209/213; ARCHIVE h22/23 with its deck the one outlier; STACK's ceiling is NEUTRAL at s0.07,
     which goes with anything), so this tile is the whole of the defect left on this issue at a seat.
     The hide is now a MEMBRANE in the level's own family - 118/69.1/62, hue 7.5 deg, a tanned skin
     rather than a mauve one - and the seat now reads ceiling h31 against wall h9: a 22 deg gap, held
     open by value (ceiling L58.5 against floor L76.2) exactly as #369 left it, so "overhead reads as
     overhead" is still a luma statement and only the hue moved. The rendered gap is smaller than the
     authored one because the level's green lamp pulls every surface toward yellow; pushing the albedo
     redder than this buys two degrees and a ceiling the colour of a brick.
     Both literals are authored at the Rec.709 luma of the term they replace (base 79.00 per unit v
     against 78.98, recess 39.4 against 39.4), the weighting the renderer itself uses
     (js/40_render.js:2777), which is what makes this a colour change and not a value change:
     `matband` prints CEILS.SINEW at main's own 68.8 and `exposure` prints main's medians, and the
     level-scoped control is that CEILS.ROCK / CEILS.PANEL - the other three levels' ceilings - are
     untouched and their frames come back byte-identical in the same run. No `alb`, `amb`, `spec`,
     bump, grain, bias, lamp or height is touched; `p.h` feeds the height field, not a colour, so the
     vein recess moves in rgb only. */
  const n = fbm(p.u, p.v, 4, 3, 0.55, 5);
  let v = 0.46 + n * 0.5;
  p.r = 118 * v; p.g = 69.1 * v; p.b = 62 * v;
  p.h = 0.5 + (n - 0.5) * 0.2;
  const vk = veinMask(p, 0.18, 3, 23);
  p.r += (58 - p.r) * vk * 0.55; p.g += (34.4 - p.g) * vk * 0.55; p.b += (34 - p.b) * vk * 0.55;
  p.h -= vk * 0.1;
  ceilBlocks(p, 5);                                 // #495: the hide is stretched in bays; zero-mean, so #495 TAKE THREE's 0.94 albedo and ABATOIR's margin are untouched
}, { bump: 1.3, amb: 0.42, spec: 0.16, specPow: 18, ao: 0.8, grain: 2, alb: 1.16, hR: 4 });   // #19 TAKE TWENTY-ONE: grain 5 -> 2 and hR 4 on ABATOIR CORE's roof. A 64-texel sheet, so hR 4 is a wider fraction of the tile here than on the 128 sheets - still band-limited, still above the sheet's own limit-free zone.
// The grain and the bays stay as TAKE THREE left them: the roof keeps its structure and gives back only its lead. sized by measurement to what ABATOIR CORE's own arrival frame can pay. This tile covers 47 % of that sector's arrival frame, and on the tree that synced main the composited first frame sat at 75.0 against an absolute window whose top is 75 (tools/ci/assert.js exposure) - zero margin, which is why CI's push and pull_request runs gave opposite verdicts on one tree (#505). 0.94 returns 0.9 luma of frame (spawn 75.0 -> 74.1, seeded median 69 -> 68.77) and buys that margin out of the roof's own value, not out of a band: no threshold, window or floor moved here. Hue untouched, so #466's family statement (ceiling h31 against wall h9) stands, and the grain raised in #495 is what keeps the roof a SURFACE at the lower value - the roof keeps its structure and gives back only its lead.

/* #421 THE UNDERSIDE'S OWN SHEET. A slab's underside used to be the level's ceiling tile times SLAB_ALB
   with a procedural joist rib on top, and the footprint filter (#353) correctly faded that rib toward its
   own mean wherever a pixel covers more plane than one period - which is past ~3 m, i.e. everywhere a
   second storey is actually looked up from. So the surface over your head was the ceiling's mean AND the
   ceiling's texel structure, and a floor seen from below was indistinguishable from a flat roof. A baked
   tile is the fix because the mip chain is the filter: `mipCyc` declares the joist period and `matCarry`
   attenuates it per level the way #881 did for the roof sheets, so the relief survives at range instead
   of collapsing to plate. The joist count per tile is an INTEGER (2) so the sheet stays tileable - a
   fractional period would seam at every tile boundary, which is the trap fbm's integer octaves avoid.
   The fetch is by TEXEL GRID, not by mip index: the renderer picks the soffit level whose width equals
   the ceiling level this row solved (js/40_render.js SOFFAT), so a 64-texel ceiling sheet (CEILS.SINEW)
   and this 128-texel one agree on where the pixel's point falls in the pattern. */
const SOFFJOIST_CYC = 2;                          // joists per tile: 0.45 m apart at ceilTile 0.9
const soffRib = u => smoothstep(0.28, 0.58, Math.abs(((u * SOFFJOIST_CYC) % 1) - 0.5) * 2);
const SOFFRIB_MEAN = termMean(u => soffRib(u), 64);
CEILS.SOFFIT = matTex(T2, T2, p => {
  const n = fbm(p.u, p.v, 4, 3, 0.55, 61);         // top octave 4*2^2 = 16 cycles: well under the 64 a
                                                   // 128-texel sheet can hold (#881's frequency law)
  let v = 0.46 + n * 0.3;
  p.r = 78 * v; p.g = 79 * v; p.b = 86 * v;        // the ceiling family's cool grey: this is a ceiling-
                                                   // family surface, and #369's ordering stays intact
  p.h = 0.6 + (n - 0.5) * 0.06;
  const rib = p.avg ? SOFFRIB_MEAN : soffRib(p.u); // p.avg = the mean-only bake matCarry mixes toward
  p.h -= (1 - rib) * 0.26;                         // the joist is a recess the bump term reads
  p.r -= (1 - rib) * 17; p.g -= (1 - rib) * 16; p.b -= (1 - rib) * 13;
  const bay = p.avg ? 0.5 : fbm(p.u * 2, p.v * 2, 2, 2, 0.5, 37);   // service staining between joists
  p.h -= bay * 0.05; p.r -= bay * 7; p.g -= bay * 7; p.b -= bay * 5;
  dust(p, 0.12, [92, 94, 100]);
}, { bump: 1.15, amb: 0.42, spec: 0.05, ao: 0.8, grain: 2, alb: 1.72, mipCyc: SOFFJOIST_CYC, hR: 4 });   // #19 TAKE TWENTY-ONE: grain 5 -> 2 and hR 4 on the slab underside too - the six ceiling sheets are one family and the fan reads on the underside as well as on the roof.

/* ============================ decals ============================ */
const DECAL = {};
function decalTex(size, fn) {
  const s = new Surf(size * 2, size * 2);
  fn(s, size * 2);
  const d = surfDown(s, 2), t = { w: d.w, h: d.h, data: d.data };
  t.mips = buildMips(t.w, t.h, t.data);
  return t;
}
DECAL.bullet = decalTex(24, (s, n) => {
  const c = n / 2;
  s.circle(c, c, n * 0.26, (x, y, d) => {
    const t = clamp(1 + d / (n * 0.26), 0, 1);
    return [14, 12, 12, 0.55 + 0.45 * (1 - t)];
  });
  s.rgrad(c, c, n * 0.44, [[0, [30, 28, 26], 0.0], [0.62, [24, 22, 20], 0.35], [0.86, [150, 146, 138], 0.5], [1, [120, 118, 112], 0]]);
  for (let i = 0; i < 9; i++) {                                     // radial cracks
    const a = hash2(i, 3) * TAU, L = n * (0.18 + hash2(i, 9) * 0.2);
    s.line(c + Math.cos(a) * n * 0.1, c + Math.sin(a) * n * 0.1, c + Math.cos(a) * L, c + Math.sin(a) * L, 1.6, [22, 20, 18], 0.5);
  }
});
DECAL.scorch = decalTex(48, (s, n) => {
  const c = n / 2;
  s.circle(c, c, n * 0.48, (x, y, d) => {
    const t = clamp(1 + d / (n * 0.48), 0, 1);
    const wob = fbm(x / n, y / n, 6, 3, 0.6, 5) * 0.35;
    return [12, 11, 10, Math.pow(Math.max(0, t + wob - 0.1), 1.3) * 0.85];
  });
  s.circle(c, c, n * 0.2, (x, y, d) => [6, 5, 5, Math.pow(clamp(1 + d / (n * 0.2), 0, 1), 0.7) * 0.95]);
});
DECAL.blood = decalTex(48, (s, n) => {
  const c = n / 2;
  s.circle(c, c, n * 0.4, (x, y, d) => {
    const t = clamp(1 + d / (n * 0.4), 0, 1);
    const wob = fbm(x / n, y / n, 5, 3, 0.62, 9) * 0.42;
    const a = Math.pow(Math.max(0, t * 0.9 + wob - 0.12), 1.15);
    return [72 - 24 * (1 - t), 12 + 8 * t, 14, a * 0.92];
  });
  for (let i = 0; i < 12; i++) {                                    // flung droplets
    const a = hash2(i, 11) * TAU, L = n * (0.3 + hash2(i, 17) * 0.22), r = n * (0.012 + hash2(i, 23) * 0.03);
    s.circle(c + Math.cos(a) * L, c + Math.sin(a) * L * 0.85, r, [58 + hash2(i, 5) * 26, 10, 14, 0.8]);
  }
});
DECAL.goo = decalTex(48, (s, n) => {
  const c = n / 2;
  s.circle(c, c, n * 0.42, (x, y, d) => {
    const t = clamp(1 + d / (n * 0.42), 0, 1);
    const wob = fbm(x / n, y / n, 5, 3, 0.6, 21) * 0.4;
    return [46, 92 + 40 * t, 30, Math.pow(Math.max(0, t * 0.92 + wob - 0.12), 1.1) * 0.85];
  });
  s.rgrad(c, c, n * 0.3, [[0, [130, 210, 90], 0.35], [1, [60, 120, 40], 0]], true);
});
DECAL.dust = decalTex(32, (s, n) => {
  const c = n / 2;
  s.circle(c, c, n * 0.45, (x, y, d) => {
    const t = clamp(1 + d / (n * 0.45), 0, 1);
    return [150, 140, 120, Math.pow(t, 1.6) * 0.3 * (0.4 + fbm(x / n, y / n, 7, 2, 0.6, 3) * 1.2)];
  });
});

/* ============================ wall fixtures (#400) ============================
   Things MOUNTED ON A WALL. A wall in this game used to be one material, floor to ceiling, for as
   far as the eye reached, and the generator's whole vocabulary of props stood on the floor at cell
   centres - so a room could only ever be identified by its colour. These four patches are painted
   at boot like every other material and placed by the generator (js/20_level.js placeWallFixtures)
   on geometry the wall pass already draws.
   They are ALBEDO + alpha, not light: the wall pass multiplies them by the face's own per-column
   light and fog (js/40_render.js, the fixture block), so a fixture in an unlit corner is dark and
   one under a lamp is bright. That is why their mid-tones sit close to the walls they hang on -
   these are decoration, and the exposure gate must not move because of them. */
const WFIX = {};
function fixTex(w, h, fn) {
  const s = new Surf(w, h);
  fn(s, w, h);
  const t = { w, h, data: s.data };
  t.mips = buildMips(t.w, t.h, t.data);
  return t;
}
/* speckle + a top-to-bottom grime wash, shared by all four: a fixture that is cleaner than the wall
   it is bolted to reads as a sticker. BOTH passes are multiply-only and alpha-preserving, and that is
   a measurement rather than a style rule. `lgrad` composites SOURCE-OVER, so the first draft's white
   stops (0.72 -> 1.0 alpha) laid a white sheet across the lower 55 % of every fixture: THE STACK's
   composited median went 89 -> 121.3 with no lamp in the level to compete with, and its own walls
   went with it (#403 review). And because a source-over pass writes ALPHA wherever it lands, a PIPE
   run - whose painter clears the sheet and paints only two conduits - came out of the wash with
   0 % transparent pixels, i.e. a translucent grey slab with pipes drawn on it.
   So the wash rides RGB only, and darkens TOWARD THE FLOOR, which is texture v = 0 here: the wall
   pass solves zv = (z - zB) / (zT - zB) (js/40_render.js, the fixture block), so texel row 0 is the
   bottom of the face. The silhouette the painter drew is restored afterwards, so speckle and wash
   together add no coverage a fixture did not ask for. */
function fixAge(s, w, h) {
  const D = s.data, A = new Uint8Array(D.length);
  for (let i = 0; i < D.length; i++) A[i] = D[i] >>> 24;
  s.grain(2.2, [[150, 152, 158], [42, 43, 47], [96, 84, 62]], 0.16);
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1);
    const k = t < 0.55 ? 0.88 + (t / 0.55) * 0.12 : 1 - ((t - 0.55) / 0.45) * 0.12;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, c = D[i];
      D[i] = pk((c & 255) * k, (c >> 8 & 255) * k, (c >> 16 & 255) * k, A[i]);
    }
  }
}

/* A DOOR FRAME for the reveal faces at a doorway: stiles with bolt heads, a lintel and a kick plate
   around a MIDDLE THAT IS NOT PAINTED AT ALL, so the mouth you walk through keeps the sector's own
   wall material and the frame reads as a frame (#403 review: an opaque plate across 94 % of the face
   replaced the brick instead of decorating it). v = 0 is the floor, so the kick plate is at the bottom
   and the lintel at the top - the first draft had both the other way round, because v runs from the
   face's low edge up. */
WFIX.DOOR = fixTex(64, 96, (s, w, h) => {
  s.rect(0, 0, w, h, [106, 110, 118], 1);                                 // frame plate, mid steel
  s.lgrad(0, 0, w, h, [[0, [140, 144, 152], 1], [0.5, [110, 114, 122], 1], [1, [84, 88, 96], 1]], 0);
  for (let y = h * 0.14 | 0; y < h * 0.80; y++)                           // punch the opening out
    for (let x = w * 0.20 | 0; x < w * 0.80; x++) s.data[y * w + x] = 0;
  for (const jx of [w * 0.10, w * 0.90]) {                                // jamb stiles
    s.rect(jx - w * 0.07, 0, w * 0.14, h, [118, 122, 130], 1);
    for (let k = 0; k < 6; k++) s.circle(jx, h * (0.08 + k * 0.168), 1.9, [122, 124, 130], 0.9);
  }
  s.rect(0, h * 0.02, w, h * 0.13, [94, 98, 106], 1);                      // kick plate, floor side
  s.rect(0, h * 0.15, w, h * 0.02, [168, 150, 62], 0.85);                 // one hazard line
  for (let k = 0; k < 8; k++) s.rect(k * w / 8, h * 0.15, w / 16, h * 0.02, [40, 38, 20], 0.8);
  s.rect(0, h * 0.86, w, h * 0.05, [36, 37, 42], 1);                      // lintel shadow, ceiling side
  fixAge(s, w, h);
});

/* A PIPE RUN: two conduits with saddle brackets and one valve wheel, dark enough to sit under a
   wall light without lifting the frame's exposure. */
WFIX.PIPE = fixTex(64, 64, (s, w, h) => {
  s.clear();
  const yA = h * 0.42, yB = h * 0.62;
  for (const y of [yA, yB]) {
    s.rect(0, y - h * 0.055, w, h * 0.11, [118, 122, 130], 1);
    s.lgrad(0, y - h * 0.055, w, h * 0.11, [[0, [46, 47, 52], 1], [0.3, [124, 128, 136], 1], [1, [40, 41, 46], 1]], Math.PI / 2);
  }
  for (let k = 0; k < 3; k++) {                                          // saddle brackets
    const bx = w * (0.12 + k * 0.38);
    s.rect(bx - w * 0.035, yA - h * 0.085, w * 0.07, (yB - yA) + h * 0.17, [102, 106, 114], 1);
    s.rect(bx - w * 0.05, yA - h * 0.09, w * 0.1, h * 0.03, [74, 76, 82], 1);
    s.rect(bx - w * 0.05, yB + h * 0.06, w * 0.1, h * 0.03, [74, 76, 82], 1);
  }
  const vx = w * 0.68;
  s.circle(vx, (yA + yB) / 2, h * 0.13, [96, 62, 48], 1);                 // valve wheel, rusted
  s.circle(vx, (yA + yB) / 2, h * 0.055, [58, 58, 64], 1);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.35;
    s.line(vx, (yA + yB) / 2, vx + Math.cos(a) * h * 0.12, (yA + yB) / 2 + Math.sin(a) * h * 0.12, 2.6, [112, 74, 58], 1);
  }
  s.rect(vx - w * 0.02, yB - h * 0.02, w * 0.04, h * 0.1, [70, 72, 78], 1);
  fixAge(s, w, h);
});

/* #695 THE HAZARD PAINT HAS TWO RANKS. Amber-on-charcoal is the most attention-grabbing paint in the
   game, and until now it had ONE value, worn identically by a barrel you can detonate and by a stripe
   that means "service run". So a room announced its plumbing before it announced its threats: at the
   STACK's arrival seat the hazard-striped crate is the brightest large region in the frame and the
   hostile nine metres out sits under it. The rank below is the arbiter those two authored rules never
   had - it is a RANK rule, not a dim: the loud rank stays exactly where it was, on the surfaces that
   answer to the player.
     HAZARD_LOUD  an INTERACTIVE surface. A barrel (js/13_mesh.js PROPGEO.barrel, js/12_sprites.js
                  PROP.barrel) swallows your shots and detonates; the page itself says "Barrels are not
                  your friends". That band is information, so it keeps its bytes untouched.
     HAZARD_QUIET SCENERY wearing the same law: a service run on a wall, a drum on a shelf, a tread
                  lip. Same hue, same chevron geometry, same black contrast - it still reads as a hazard
                  band at 10 m - at 0.74x the luma, which is what puts it UNDER a body rather than over
                  it. Nothing behind the band moves, so the plate it sits on is untouched. */
const HAZARD_QUIET = [118, 104, 48];

/* A HAZARD BAND: chevron stripe between two seams, with rust bleeding out of the seams. Reads as
   "this is a service run" from across a room - at the QUIET rank (#695), because a wall fixture has to
   lose to a hostile standing in front of it. */
WFIX.STRIPE = fixTex(64, 48, (s, w, h) => {
  s.rect(0, 0, w, h, [108, 112, 120], 1);
  const by = h * 0.30, bh = h * 0.40;
  s.rect(0, by, w, bh, HAZARD_QUIET, 1);
  for (let k = -1; k < 10; k++) {
    const x0 = k * w / 9;
    s.polygon([[x0, by], [x0 + w / 18, by], [x0 + w / 9, by + bh], [x0 + w / 18, by + bh]], [34, 33, 36], 1);
  }
  s.rect(0, by - h * 0.03, w, h * 0.03, [40, 41, 45], 1);
  s.rect(0, by + bh, w, h * 0.03, [40, 41, 45], 1);
  for (let k = 0; k < 5; k++) {                                          // panel seams + rust runs
    const sx = w * (0.06 + k * 0.23);
    s.rect(sx, 0, 1.4, h, [38, 39, 43], 0.9);
    s.rect(sx - 2, by * 0.4, 5, by * 0.55, [96, 58, 38], 0.4);
  }
  fixAge(s, w, h);
});

/* A VENT: a louvered grille in a bolted frame, the darkest thing on the wall - it puts a real
   black hole in an otherwise unbroken sheet, which is what makes a wall read as built. */
WFIX.VENT = fixTex(64, 48, (s, w, h) => {
  s.rect(0, 0, w, h, [110, 114, 122], 1);
  s.rect(w * 0.07, h * 0.09, w * 0.86, h * 0.82, [38, 40, 46], 1);
  for (let k = 0; k < 7; k++) {
    const ly = h * (0.12 + k * 0.112);
    s.rect(w * 0.07, ly, w * 0.86, h * 0.055, [104, 108, 116], 1);
    s.rect(w * 0.07, ly + h * 0.055, w * 0.86, h * 0.018, [44, 46, 52], 1);
  }
  for (const bx of [w * 0.035, w * 0.965]) for (const by of [h * 0.14, h * 0.86]) s.circle(bx, by, 2.1, [126, 128, 134], 0.9);
  s.rect(0, 0, w, h * 0.03, [48, 50, 55], 0.8);
  fixAge(s, w, h);
});

/* #400 take three: PURPOSE fixtures. DOOR/PIPE/STRIPE/VENT say "industrial", but a player can walk
   into a room and learn only its COLOUR from the walls. These three name what a room is FOR: a RACK
   is storage, a TANK holds fluid, a BOARD over a doorway points somewhere. They are albedo + alpha
   like the other four, painted at boot and placed by the generator's per-room pass; the wall pass
   lights them with the face's own light (js/40_render.js, the fixture block), so none of them is a
   brighter square. All three keep their silhouette mostly OPEN - shelf gaps, wall showing beside a
   tank, a board that is small on a big face - because a fixture that covers its whole face is a
   repaint of the wall, and the exposure gate is the proof that it is not. */
WFIX.RACK = fixTex(64, 64, (s, w, h) => {
  s.clear();
  for (const sx of [w * 0.04, w * 0.96])                       // two uprights, floor to near the top
    s.rect(sx - w * 0.05, h * 0.02, w * 0.10, h * 0.96, [104, 108, 116], 1);
  for (let k = 0; k < 3; k++) {
    const sy = h * (0.16 + k * 0.30);                           // shelf plate + its shadow line
    s.rect(0, sy, w, h * 0.05, [116, 120, 128], 1);
    s.rect(0, sy + h * 0.05, w, h * 0.02, [44, 45, 50], 0.9);
    for (let i = 0; i < 3; i++) {                               // what is standing on this shelf
      const cx = w * (0.20 + i * 0.30), hh = h * (0.10 + ((k + i) % 3) * 0.026);
      if ((k * 3 + i) % 4 === 3) {                              // a drum, on one shelf in three
        s.rect(cx - w * 0.075, sy - hh, w * 0.15, hh, [92, 96, 104], 1);
        s.rect(cx - w * 0.075, sy - hh * 0.62, w * 0.15, hh * 0.14, HAZARD_QUIET, 0.85);   // #695 quiet rank: scenery
      } else {                                                 // a crate, stencilled on one face
        s.rect(cx - w * 0.09, sy - hh, w * 0.18, hh, [110, 100, 84], 1);
        s.rect(cx - w * 0.09, sy - hh, w * 0.18, h * 0.012, [72, 66, 56], 0.9);
        s.rect(cx - w * 0.03, sy - hh * 0.7, w * 0.06, hh * 0.34, [150, 148, 152], 0.55);
      }
    }
  }
  s.rect(0, h * 0.94, w, h * 0.06, [86, 90, 98], 1);            // sill the uprights are bolted to
  fixAge(s, w, h);
});

/* A TANK: a vessel end-on, with a label band, a sight glass and the two stub pipes that make it a
   thing plumbed into the room rather than a panel bolted to it. */
WFIX.TANK = fixTex(64, 64, (s, w, h) => {
  s.clear();
  const x0 = w * 0.16, bw = w * 0.68;
  s.rrect(x0, h * 0.06, bw, h * 0.86, w * 0.10, [112, 116, 124], 1);
  /* #1106: keep the gradient inside the rounded silhouette. A full-height lgrad
     made the transparent bottom corners opaque; at a near arrival seat only that
     featureless band was visible. The fixture still takes the face's own light. */
  s.rrect(x0, h * 0.06, bw, h * 0.86, w * 0.10, (px) => rampColor([[0, [52, 54, 60], 1], [0.34, [126, 130, 138], 1], [0.72, [96, 100, 108], 1], [1, [46, 48, 54], 1]], clamp((px - (x0 + bw / 2)) / bw + 0.5, 0, 1)));
  for (const by of [h * 0.20, h * 0.62])                        // hoop bands, and the rivets on them
    for (let x = x0; x < x0 + bw; x += 3) s.dot(x, by, 96, 100, 108, 0.8);
  s.rect(x0 + bw * 0.12, h * 0.34, bw * 0.76, h * 0.13, [58, 60, 66], 1);   // label plate
  for (let i = 0; i < 3; i++)                                   // stencilled marks, unreadable but
    s.rect(x0 + bw * (0.2 + i * 0.22), h * 0.375, bw * 0.12, h * 0.05, [178, 172, 160], 0.7);
  s.rect(x0 + bw * 0.72, h * 0.30, bw * 0.14, h * 0.40, [36, 44, 46], 1);   // sight glass
  s.rect(x0 + bw * 0.72, h * 0.52, bw * 0.14, h * 0.18, [86, 132, 122], 0.8);
  for (const px of [x0 + bw * 0.18, x0 + bw * 0.6])             // the two stubs it is plumbed in by
    s.rect(px - w * 0.03, h * 0.92, w * 0.06, h * 0.08, [98, 102, 110], 1);
  s.circle(x0 + bw * 0.5, h * 0.15, w * 0.05, [70, 72, 78], 1);             // manway cover
  fixAge(s, w, h);
});

/* A BOARD over the doorway: an arrow and a stencilled strip in a lit frame. It sits high on the face
   (FIX_SPAN puts it above the mouth), which is where a sign that means "this way to X" goes. */
WFIX.BOARD = fixTex(64, 40, (s, w, h) => {
  s.clear();
  s.rect(0, h * 0.10, w, h * 0.80, [98, 102, 110], 1);                        // plate
  s.lgrad(0, h * 0.10, w, h * 0.80, [[0, [130, 134, 142], 1], [1, [70, 73, 80], 1]], 0);
  s.rect(0, h * 0.10, w, h * 0.06, [56, 58, 64], 1);                          // top rail
  s.rect(w * 0.06, h * 0.26, w * 0.30, h * 0.44, [36, 38, 44], 1);            // sign field
  s.polygon([[w * 0.09, h * 0.48], [w * 0.22, h * 0.48], [w * 0.22, h * 0.36],
             [w * 0.31, h * 0.52], [w * 0.22, h * 0.68], [w * 0.22, h * 0.56],
             [w * 0.09, h * 0.56]], [196, 188, 150], 0.9);                    // the arrow
  for (let i = 0; i < 4; i++)                                                 // the words under it
    s.rect(w * (0.42 + i * 0.13), h * 0.44, w * 0.09, h * 0.10, [168, 164, 154], 0.65);
  for (const bx of [w * 0.03, w * 0.97]) for (const by of [h * 0.2, h * 0.8])
    s.circle(bx, by, 1.8, [126, 128, 134], 0.9);
  fixAge(s, w, h);
});

/* A SCONCE: the one wall fixture in the game that CARRIES A LIGHT (#860). Everything else in WFIX is
   albedo only - the wall pass multiplies it by the face's own light, so a wall in a room whose lamp
   stands four metres off it is bare paint from the floor to a dark roof. This is the fixture that says
   "the light is THERE": a backplate bolted to the wall, a cove above a warm lens, and the light spill
   painted DOWN the face it is mounted on. It is still albedo + alpha like its six siblings (a fixture
   is never a second lightmap, AGENTS.md); the light it carries is an ordinary LIGHTS entry authored
   beside it by placeWallLamps (js/20_level.js), with the band stated explicitly the way #413 requires,
   so it cannot reach a column it is not standing on. The lens is a bright warm near-white at a small
   fraction of the patch and the rest of the plate sits at the wall's own mid-tone, because the wall
   pass lights this whole patch by the light its own source delivers - a white plate would be the
   brightest thing in its own room and the exposure gate would move on furniture. */
WFIX.SCONCE = fixTex(48, 64, (s, w, h) => {
  s.clear();
  const cx = w * 0.5;
  s.rrect(cx - w * 0.30, h * 0.14, w * 0.60, h * 0.74, w * 0.07, [104, 108, 116], 1);   // backplate
  s.lgrad(cx - w * 0.30, 0, w * 0.60, h, [[0, [52, 54, 60], 1], [0.36, [126, 130, 138], 1],
                                          [0.78, [92, 96, 104], 1], [1, [46, 48, 54], 1]], 0);
  for (const bx of [cx - w * 0.24, cx + w * 0.24])                                       // the two bolts
    for (const by of [h * 0.20, h * 0.80]) s.circle(bx, by, 1.8, [128, 130, 136], 0.9);
  s.rect(cx - w * 0.26, h * 0.72, w * 0.52, h * 0.09, [86, 90, 98], 1);                  // cove lip
  s.rect(cx - w * 0.22, h * 0.60, w * 0.44, h * 0.12, [238, 224, 190], 1);               // the lens
  s.rgrad(cx, h * 0.64, w * 0.34, [[0, [250, 240, 214], 0.95], [1, [214, 196, 158], 0]], 0);
  for (let k = 0; k < 6; k++)                                                            // spill down the plate
    s.rect(cx - w * 0.20 + k * 2, h * (0.30 - k * 0.012), w * 0.40 - k * 4, h * 0.02,
           [176, 166, 140], 0.34 - k * 0.05);
  s.rect(cx - w * 0.30, h * 0.86, w * 0.60, h * 0.035, [44, 45, 50], 0.9);               // shadow under the mount
  fixAge(s, w, h);
});

/* ============================ ceiling fittings (#413) ============================
   The plate you see when you look UP. #437 hung a light source on the ceiling over each room, which
   gave the sheet a pool of light and nothing to look at: the brightest thing in the frame had no
   cause in it. This is that cause - a surface-mounted strip light, painted at boot like every other
   material and placed by the generator wherever placeCeilFixtures hangs a source
   (js/20_level.js:MAP.ceilFix marks the cell). It is ALBEDO + alpha, exactly like the wall fixtures
   above (#400): the ceiling pass multiplies it by the column's own light and fog, so a fitting in an
   unlit bay is dim and one over a walkway is bright, and the plate never becomes a second lightmap.
   Its diffuser is a warm near-white rather than a blown-out white because the same pass still has to
   keep the ceiling band under the deck band (`view.js surface` ORDER) - the plate is about a metre
   across in a 40%-of-frame surface, so it reads as an object without lifting the band. */
const CFIX = {};
CFIX.STRIP = fixTex(48, 48, (s, w, h) => {
  s.clear();
  /* #1108: keep the housing and diffuser coarse enough to survive the lens's
     player-distance projection. The old 5% tray and rim could disappear between
     point samples, leaving one bright rectangle. The dark tray and central
     diffuser seam are paint, not a second light or a fetch change. */
  s.rrect(w * 0.03, h * 0.03, w * 0.94, h * 0.94, w * 0.08, [88, 92, 102], 1);     // housing tray
  s.rrect(w * 0.11, h * 0.11, w * 0.78, h * 0.78, w * 0.06, [30, 32, 38], 1); // recessed rim
  s.rrect(w * 0.20, h * 0.20, w * 0.60, h * 0.60, w * 0.04, [224, 208, 174], 1);   // diffuser panel
  s.lgrad(w * 0.20, h * 0.20, w * 0.60, h * 0.60,
    [[0, [244, 232, 204], 1], [0.5, [214, 198, 164], 1], [1, [232, 218, 186], 1]], 0);
  s.rect(w * 0.47, h * 0.20, w * 0.06, h * 0.60, [74, 70, 64], 1);                 // diffuser seam
  for (const by of [h * 0.32, h * 0.68])                                           // the two tubes
    s.rect(w * 0.25, by - h * 0.035, w * 0.50, h * 0.07, [252, 242, 218], 0.9);
  for (const bx of [w * 0.07, w * 0.93]) for (const by of [h * 0.07, h * 0.93])     // corner bolts
    s.circle(bx, by, 1.9, [132, 134, 140], 0.9);
  s.rect(w * 0.03, h * 0.03, w * 0.94, h * 0.06, [42, 44, 50], 0.8);               // cast shade, one side
  fixAge(s, w, h);
});

/* Screen-space detail field: a smooth value-noise height map plus fine speckle,
 * sampled by pixel coordinates so material grain keeps constant on-screen size
 * instead of collapsing into the base texture's own frequency. */
const DETAIL = (() => {
  const S = 64, h = new Uint8Array(S * S), g = new Uint8Array(S * S);
  let r = 0x51ed270b;
  const rnd = () => { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; return (r >>> 0) / 4294967296; };
  for (let i = 0; i < S * S; i++) g[i] = (rnd() * 255) | 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0;
    for (let o = 0; o < 4; o++) {
      const w = [[1, 0], [-1, 0], [0, 1], [0, -1]][o];
      a += g[((y + w[1] + S) & (S - 1)) * S + ((x + w[0] + S) & (S - 1))];
    }
    h[y * S + x] = a >> 2;
  }
  const out = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) out[i] = Math.max(0, Math.min(255, h[i] * 0.72 + g[i] * 0.28)) | 0;
  return out;
})();
