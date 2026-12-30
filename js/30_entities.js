'use strict';
/* ==================================================================
   30_entities.js — weapons, player, enemies, projectiles, particles
   ================================================================== */
const WEAPONS = [
  { name: 'M9 SIDEARM', kind: 'pistol', dmg: 16, pellets: 1, spread: 0.012, rate: 0.15, mag: 12, reload: 0.95, cap: 150, auto: false, kick: 7, shake: 0.35 },
  { name: 'M870 BREACHER', kind: 'shotgun', dmg: 11, pellets: 8, spread: 0.075, rate: 0.72, mag: 6, reload: 1.75, cap: 66, auto: false, kick: 22, shake: 1.0 },
  { name: 'VK-36 AUTOGUN', kind: 'rifle', dmg: 9, pellets: 1, spread: 0.045, rate: 0.085, mag: 34, reload: 2.1, cap: 280, auto: true, kick: 8, shake: 0.45 }
];
const ETYPE = {
  grunt: { hp: 34, spd: 1.85, r: 0.42, scale: 1.02, melee: 11, reach: 1.35, proj: 8.6, projDmg: 9, cd: 1.5, wind: 0.34, sight: 15, score: 100, blood: '#8d1424', stride: 0.80, gait: 2 },
  hound: { hp: 24, spd: 3.25, r: 0.38, scale: 0.78, melee: 8, reach: 1.15, proj: 0, projDmg: 0, cd: 1.0, wind: 0.22, sight: 19, score: 80, blood: '#4c8a2a', stride: 1.05, gait: 4 },
  brute: { hp: 155, spd: 1.55, r: 0.60, scale: 1.52, melee: 24, reach: 1.75, proj: 7.5, projDmg: 17, cd: 2.2, wind: 0.5, sight: 17, score: 320, blood: '#6b2a9a', stride: 0.62, gait: 2 }
};
/* Which of a kind's deaths the next enemy gets (#82). Deliberately NOT a Math.random() draw, and
   the reason is measured rather than guessed: makeEnemy runs INSIDE genLevel, so one extra draw
   there advances the seed stream and rewrites every level for a given seed - as (Math.random() *
   MESH.DIEV) | 0 this turned view.js vert and view.js props red on DIFFERENT worlds (different
   exit distances, prop positions, a 4.07 landing impulse where main read 0.00) without touching a
   line of shading. A counter costs no draw, is reproducible under DEV.tick which never seeds RNG,
   and hands out the variants evenly through a firefight instead of rolling the same one twice. */
let dvNext = 0;
/* #688: the corpse timeline, in seconds from the kill, in ONE table. Before this the whole life of a
   body was arithmetic in three files that had nothing to do with each other: the topple finished at
   0.55 and HELD there (`die: clamp(dieT/0.55)` in js/40_render.js), an unrelated alpha ramp started a
   1.4 s fade at 2.4 (`enemyFrame` below) and the cull sat at 3.8. So a kill ended on a body that stood
   still for 1.85 s and then spent its last 1.4 s see-through - the wall behind the corpse readable
   through the corpse, which is exactly the one case `MESH.endFrame`'s figure-ground step cannot fix
   (it is gated on ALPHA >= 1, and a blend is the case it refuses). The table below is now the only
   source: the pose, the deck events and the cull are all read off it, and the body is solid for every
   frame of its life. */
const CORPSE = {
  topple: 0.55,   // the fall: `die` runs 0..1 across js/13_mesh.js's six buckets. Unchanged (#73, #82).
  land: 0.45,     // the torso reaches the deck: dust, a scuff mark, a thud
  life: 1.55,     // the body is gone (was 3.8); the deck mark it dropped at death is what remains
  sink: 0.34,     // body heights BELOW its own deck at `life` - the deck's own depth finishes the job
};
/* How far along that settle a corpse is, 0..1. ZERO for the whole topple, which is the point: the
   pose is bucketed (js/13_mesh.js PB.die = 6, and `anim` samples dieT <= 0.55), so past bucket 5 no
   vertex set can move - the only motion left is the per-DRAW transform, which is continuous and free.
   The curve eases IN rather than out: the body hangs for a beat after it lands and then keeps going
   down, so between the topple and the cull there is no quarter-second in which nothing changes. At
   `life` it is `sink` heights under the deck, i.e. already occluded by the floor it fell on (the mesh
   pixel loop drops any pixel a nearer surface owns, js/13_mesh.js `if (occ < z) continue`), so the
   cull removes a body nobody can see any more rather than one standing in the middle of the room. */
function corpseSettle(dieT) {
  if (dieT <= CORPSE.topple) return 0;
  const w = Math.min(1, (dieT - CORPSE.topple) / (CORPSE.life - CORPSE.topple));
  return w * w * (2.55 - 1.55 * w);            // g(0)=0, g(1)=1, monotone on 0..1
}
/* Per-enemy cosmetics (gait phase, tint, facing, fidget) come from a PRIVATE stream keyed to a
   spawn counter, not from Math.random. makeEnemy runs INSIDE genLevel, so its ten global draws made
   a level's enemy count part of its layout: constructing twelve enemies and throwing them away —
   no gameplay effect at all — moved a rendered level's mean from 66.4 to 70.2 and changed its hash
   (#90). Same xorshift the asset painter already uses (js/10_assets.js:519). */
let cosmeticSeed = 0x9e3779b9;
function makeEnemy(kind, x, y) {
  const t = ETYPE[kind];
  dvNext = (dvNext + 1) % MESH.DIEV;
  cosmeticSeed = (cosmeticSeed + 0x6d2b79f5) >>> 0;
  let cr = cosmeticSeed;
  const crnd = () => { cr ^= cr << 13; cr ^= cr >>> 17; cr ^= cr << 5; return (cr >>> 0) / 4294967296; };
  return {
    kind, type: t, x, y, vx: 0, vy: 0, r: t.r, scale: t.scale,
    /* #830: a body has an ALTITUDE, not only a column. Without these three fields every consumer below
       samples `floorAt(e.x, e.y)`, which is the right answer for a body at rest on its band (#98) and
       a teleport for a body crossing a rim: walking a grunt off a 1 m lip moved its drawn altitude
       1.00 -> 0.00 in ONE frame, 0 airborne frames. `z` is the body's own altitude while it is
       falling; while it is settled it is exactly its column's floor, so `bodyAlt` answers `floorAt`
       and every flat, never-airborne body renders the picture it rendered before this field existed. */
    z: floorAt(x, y), vz: 0, air: false,
    hp: Math.round(t.hp * DIFFS[S.diff].hp), maxhp: Math.round(t.hp * DIFFS[S.diff].hp),
    state: 'sleep', anim: crnd() * 4, atkT: 0, cd: crnd() * 1.2, dieT: 0, flashT: 0, stagger: 0, loseT: 1.6,
    alert: false, lx: x, ly: y, search: 0, stuck: 0, side: crnd() < 0.5 ? 1 : -1, sideT: 0, movingAmt: 0,
    dv: dvNext,                                       // which death this one gets (#82), fixed at spawn
    tint: [1 + (crnd() - 0.5) * 0.16, 1 + (crnd() - 0.5) * 0.14, 1 + (crnd() - 0.5) * 0.12],
    atkMode: 'melee', ph: crnd() * TAU,
    // locomotion state: velocity is persisted so motion has inertia, and facing turns
    ang: crnd() * TAU, svx: 0, svy: 0, lean: 0, stepPhase: crnd(), footC: 0,
    stgx: 0, stgy: 0, dieAng: 0, fidgetT: crnd() * 3
  };
}
const eyeH = () => cfg.eye + P.z - P.crouch * 0.19;
/* Ground lean moves the eye, never the collision body. Positive lean is the player's right;
   at heading zero that is +y, matching the renderer's camera plane. */
const LEAN_MAX = 0.34;
const playerEyeX = () => P.x - Math.sin(P.ang) * P.lean;
const playerEyeY = () => P.y + Math.cos(P.ang) * P.lean;
function leanEyeClear(x, y) {
  if (isSolid(x, y) || floorAt(x, y) !== floorAt(P.x, P.y)) return false;
  if (propBlocks(x, y, 0.06, P.z)) return false;
  if (!canEnter(P.x, P.y, x, y, P.z) || edgeStop(P.x, P.y, x, y, eyeH())) return false;
  return losZ(P.x, P.y, eyeH(), x, y, eyeH());
}
function updateLean() {
  const dir = P.deadT > 0 || P.air || S.mode !== 'play' || onLadder(P.x, P.y) ? 0 :
    (keys['KeyV'] ? 1 : 0) - (keys['KeyZ'] ? 1 : 0);
  const want = dir * LEAN_MAX;
  if (!want) { P.lean = 0; return; }
  const rx = -Math.sin(P.ang), ry = Math.cos(P.ang);
  if (leanEyeClear(P.x + rx * want, P.y + ry * want)) { P.lean = want; return; }
  let lo = 0, hi = want;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (leanEyeClear(P.x + rx * mid, P.y + ry * mid)) lo = mid; else hi = mid;
  }
  P.lean = Math.abs(lo) < 1e-4 ? 0 : lo;
}
/* #1135: the projectile window is the body, not the camera. Standing still reaches P.z + 1;
   a fully crouched body reaches about P.z + 0.49, below the ordinary grunt arc at combat range. */
const playerTop = () => eyeH() + (0.5 - P.crouch * 0.32);
/* Vertical look offset in buffer pixels: the player's own pitch plus the transient
   recoil kick. Screen centre always corresponds to a ray of slope aimPx()/BH, so
   whatever sits under the crosshair is what the shot hits. */
const aimPx = () => P.pitch + P.recoil;
const focalPx = () => BH;                       // vertical focal: 1 world unit tall fills the buffer height
const pitchTan = () => aimPx() / BH;

/* ---------------- particles ---------------- */
function addPart(x, y, z, vx, vy, vz, life, col, size, add) {
  if (PARTS.length > 700) PARTS.shift();
  PARTS.push({ x, y, z, vx, vy, vz, life, max: life, col, size, add: !!add });
}
function burstParts(x, y, z, n, spd, col, life, size, add, up) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, e = Math.random() * Math.PI * 0.5;
    const s = spd * (0.35 + Math.random() * 0.9);
    addPart(x, y, z, Math.cos(a) * s * Math.cos(e), Math.sin(a) * s * Math.cos(e), Math.sin(e) * s * (up || 0.8) + 0.6,
      life * (0.5 + Math.random()), col, size * (0.5 + Math.random()), add);
  }
}
function updateParts(dt) {
  for (let i = PARTS.length - 1; i >= 0; i--) {
    const p = PARTS[i];
    p.life -= dt; if (p.life <= 0) { PARTS.splice(i, 1); continue; }
    p.vz -= 6.2 * dt;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    if (!isSolid(nx, p.y)) p.x = nx; else { p.vx *= -0.35; p.vy *= 0.4; }
    if (!isSolid(p.x, ny)) p.y = ny; else { p.vy *= -0.35; p.vx *= 0.4; }
    p.z += p.vz * dt;
    // #98: particles settled on the DATUM, so whatever a body shed on a raised band or in a pit slid
    // down to z = 0.02 - sparks pooling on a floor that is not there. floorAt is an index read and is
    // 0 on every level the generator makes, which leaves this arithmetic exactly as it was.
    const pfl = floorAt(p.x, p.y);
    if (p.z < pfl + 0.02) { p.z = pfl + 0.02; p.vz *= -0.28; p.vx *= 0.7; p.vy *= 0.7; }
  }
}

/* ---------------- ray query ---------------- */
function castRayDist(ox, oy, rx, ry, maxD) {
  let mx = ox | 0, my = oy | 0;
  const dx = Math.abs(1 / (rx || 1e-9)), dy = Math.abs(1 / (ry || 1e-9));
  let stepX, stepY, sdX, sdY;
  if (rx < 0) { stepX = -1; sdX = (ox - mx) * dx; } else { stepX = 1; sdX = (mx + 1 - ox) * dx; }
  if (ry < 0) { stepY = -1; sdY = (oy - my) * dy; } else { stepY = 1; sdY = (my + 1 - oy) * dy; }
  let side = 0, g = 0;
  while (g++ < 200) {
    if (sdX < sdY) { sdX += dx; mx += stepX; side = 0; } else { sdY += dy; my += stepY; side = 1; }
    if (mx < 0 || my < 0 || mx >= MW || my >= MH) return { dist: maxD, x: ox + rx * maxD, y: oy + ry * maxD, side, wall: false };
    if (MAP.cell[my * MW + mx] !== 0) {
      const d = (side === 0 ? sdX - dx : sdY - dy);
      const dd = Math.min(d, maxD);
      return { dist: dd, x: ox + rx * dd, y: oy + ry * dd, side, wall: true };
    }
  }
  return { dist: maxD, x: ox + rx * maxD, y: oy + ry * maxD, side: 0, wall: false };
}

/* analytic hitscan against cylinder-ish enemies */
function hitscan(ang, tanP, range, minHitT = 0.25, interceptOrbs = false) {
  const dx = Math.cos(ang), dy = Math.sin(ang), ox = playerEyeX(), oy = playerEyeY(), oz = eyeH();
  const wall = castRayDist(ox, oy, dx, dy, range);
  /* #125: a shot stops where it leaves the band it travels through, so a ray pitched above its own ceiling no
     longer reaches the wall behind it - and no longer paints a hole along that wall's top edge. #128 adds the
     other way out: stepping below the floor of the cell entered means the ray met a riser, which IS a face, so
     that one reports as a wall hit on the boundary and marks the riser instead of what stands behind the drop.
     Bounded by the wall distance, so the march is a handful of samples on the shots that matter. */
  const bx = bandExitT(ox, oy, dx, dy, oz, tanP, Math.min(range, wall.wall ? wall.dist : range));
  const ceilStop = bx.kind === 1 && bx.t < wall.dist;
  const riser = bx.kind === 2 && bx.t < wall.dist;
  const floorStop = bx.kind === 3 && bx.t < wall.dist;      // #131: the ray crossed the ground it stands on
  let bestT = (ceilStop || riser || floorStop) ? bx.t : wall.dist, best = null, hitObj = null;
  /* #833: props are tested BEFORE bodies, not after them. The loop below already rejects a body at
     `tz >= bestT`, so making the prop's near face the bound is what turns "a crate" into cover: until this
     line the prop walk ran only `if (!best)`, i.e. only when nothing else had been hit, so a body taking
     cover behind a crate was struck THROUGH it on the first level of every game. The test is the shared
     box from js/20_level.js - the art's own footprint square from the live floor to the DRAWN top
     (MESH.top * scale), the same solid `propBlocks` stops the feet on and `losZ` hides a body
     behind. Kinds with no footprint (pickups, the portal, the orb) are not in the set and stay
     non-blocking; a burnt barrel is `dead` and stops being solid in all three callers at once (#833.1).
     The ceiling is no longer `p.z + p.scale`: that number was the barrel's SCALE, not its top (the lid
     reaches 0.97 authored units), and it was a second opinion on an altitude the art already stated. */
  for (const p of PROPS) {
    if (!propSolid(p)) continue;
    const th = propRayT(p, ox, oy, dx, dy, oz, tanP);
    if (th <= 0.2 || th >= bestT) continue;      // 0.2 = the muzzle guard the barrel branch already used (#148)
    bestT = th; best = null;
    hitObj = { barrel: p.kind === 'barrel' ? p : null, prop: p, z: oz + tanP * th };
  }
  /* #1208: only the M9 primary shot asks for this candidate. The orb is a sphere centred at p.z;
     the existing wall, band and prop distances bound it, so cover still wins. */
  if (interceptOrbs) {
    for (const p of PROJ) {
      if (p.kind !== 'orb' || p.deflected) continue;
      const toward = (P.x - p.x) * p.vx + (P.y - p.y) * p.vy;
      if (toward <= 0) continue;
      const r = p.scale * 0.5, rx = ox - p.x, ry = oy - p.y, rz = oz - p.z;
      const a = 1 + tanP * tanP;
      const b = 2 * (rx * dx + ry * dy + rz * tanP);
      const c = rx * rx + ry * ry + rz * rz - r * r;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const th = (-b - Math.sqrt(disc)) / (2 * a);
      if (th <= 0 || th < minHitT || th >= bestT) continue;
      bestT = th; best = null; hitObj = { orb: p, z: oz + tanP * th };
    }
  }
  for (const e of ENEMIES) {
    if (e.state === 'dead') continue;
    const ex = e.x - ox, ey = e.y - oy, proj = ex * dx + ey * dy;
    if (proj < 0 || proj - e.r > bestT) continue;
    const perp = Math.abs(dx * ey - dy * ex);
    if (perp > e.r) continue;
    const tj = Math.sqrt(Math.max(0, e.r * e.r - perp * perp));
    const th = proj - tj;                   // where the ray ENTERS the body's column
    const ez = bodyAlt(e);                  // the body stands on its own band, not on absolute zero (#98)
    /* #353: the body is a VOLUME, not a point. The test above asked the ray's height at ONE t - the
       cylinder's near edge - and that is the right answer for a flat shot and the wrong one for a steep
       one: aimed down over a mezzanine lip the ray enters the column above the head (measured hz 1.146
       against a window ending at 1.02, from an eye 1.50 onto a chest 0.50 across 0.65 m) and flies on to
       land on the floor behind, so the return shot of an overlook missed a body it was aimed at. The
       body's solid is {column distance <= r} AND {feet <= z <= top}; each half is an interval in t, so
       the hit is the first t in their intersection. Flat and level this is the SAME t the old test
       accepted - the z window is wide and the ray is under its ceiling - so no shipped shot moves.
       The top is CLIPPED to the air the body's own column has: a grunt is 1.02 tall in a one-unit room,
       and the 2 cm of head inside the slab above is not hittable through that slab (#189's cull row
       already calls a body one band up hidden). That clip is also what makes the overlook's CZ_DEF
       control arm block - with the ceiling back at CZ_DEF the last hittable centimetre sits exactly at
       the plane the shot dies on, so the ceiling, not the body, decides the row. */
    const hi = Math.min(ez + e.scale, ceilAt(e.x, e.y)), lo = ez + 0.02;
    let tz0, tz1;
    if (Math.abs(tanP) < 1e-6) { if (oz < lo || oz > hi) continue; tz0 = -Infinity; tz1 = Infinity; }
    else { tz0 = (lo - oz) / tanP; tz1 = (hi - oz) / tanP; if (tz0 > tz1) { const s = tz0; tz0 = tz1; tz1 = s; } }
    const tz = Math.max(th, tz0);
    // The gun keeps its muzzle guard; melee passes zero so a point-blank body is still hittable.
    if (tz < minHitT) continue;
    if (tz > Math.min(proj + tj, tz1) || tz >= bestT) continue;
    const hz = oz + tanP * tz;
    bestT = tz; best = e; hitObj = { head: hz > ez + e.scale * 0.78, z: hz };
  }
  const hx = ox + dx * bestT, hy = oy + dy * bestT, hz = oz + tanP * bestT;
  return { t: bestT, x: hx, y: hy, z: hz, enemy: best, info: hitObj,
    wall: riser || (wall.wall && !(ceilStop || floorStop)), side: riser ? bx.side : wall.side,
    band: ceilStop, floor: floorStop };
}

/* ---------------- firing ---------------- */
function tryFire(alternate = false) {
  if (S.mode !== 'play' || P.deadT > 0) return;
  const w = WEAPONS[P.weapon];
  if (P.fireT > 0 || P.reloadT > 0 || P.swapT > 0) return;
  if (alternate && w.kind !== 'shotgun') return;
  if (P.mag[P.weapon] <= 0) { SND.shot('dry'); P.fireT = 0.28; if (P.reserve[P.weapon] > 0) reload(); return; }
  P.mag[P.weapon]--; P.fireT = w.rate; P.shots++;
  const adsReduce = 1 - P.ads * 0.55;
  const precise = alternate && w.kind === 'shotgun';
  const tanP = pitchTan();
  for (let i = 0; i < (precise ? 1 : w.pellets); i++) {
    const sp = w.spread * (precise ? 0.12 : 1) * adsReduce * (P.moving() ? 1.5 : 1) * (i ? 1 : 0.35);
    const ang = P.ang + (Math.random() - 0.5) * sp * 2;
    const tp = tanP + (Math.random() - 0.5) * sp * 1.4;
    const h = hitscan(ang, tp, 46, 0.25, P.weapon === 0 && !alternate);
    if (h.enemy) {
      const dm = w.dmg * (h.info.head ? 2.4 : 1);
      damageEnemy(h.enemy, dm, h.info.head, Math.cos(ang), Math.sin(ang));
      P.hits += (h.info.head ? 1 : 0.34);
    } else if (h.info && h.info.orb) {
      const i = PROJ.indexOf(h.info.orb);
      if (i >= 0) PROJ.splice(i, 1);
    } else if (h.info && h.info.barrel) {
      hurtBarrel(h.info.barrel, w.dmg);
    } else if (h.info && h.info.prop) {
      /* #833: a crate or a lamp post takes the hit where it stands - sparks at the face the round died on,
         no decal, because a prop carries no marks. Before this branch there was nothing to hit. */
      if (h.info.prop.kind === 'lamp') douseLamp(h.info.prop);
      burstParts(h.x, h.y, Math.max(0.05, h.z), 4, 1.3, h.info.prop.kind === 'crate' ? '#c9a15e' : '#b9c0cc', 0.26, 0.05, false, 0.5);
    } else {
      if (h.wall || h.t > 40) {
        burstParts(h.x, h.y, Math.max(0.05, h.z), 4, 1.4, '#ffd9a0', 0.25, 0.05, true, 0.6);
        // #120: no altitude window here. h.z is absolute (eyeH() + tanP*t), and the old h.z < 0.96 named
        // the face only while faces spanned 0..1; on a band it rejected every chest-height shot. addWallMark
        // now clamps into the face's own span, so any hit on that face leaves a mark.
        if (h.wall && h.t < 24) addWallMark(h.x, h.y, h.z, h.side);
      }
      // #125: a band hit is a ceiling or a floor, at h.z - not the ground under the ray's endpoint.
      else if (h.band) burstParts(h.x, h.y, Math.max(0.05, h.z), 4, 1.2, '#c9b48a', 0.28, 0.05, false, 0.4);
      // #131: the shot crossed the plane it was standing on, so the ground takes the hit - at the cell it
      // landed in, the same rule #120 established for wall marks. Ground decals are painted from the cell
      // grid, so the splat sits on that cell's own floor plane without any altitude argument here.
      else if (h.floor) {
        burstParts(h.x, h.y, Math.max(0.05, h.z), 4, 1.2, '#c9b48a', 0.28, 0.05, false, 0.4);
        if (h.t < 24) addGroundSplat(h.x, h.y, 0.05, 'dust');
      }
      else burstParts(h.x, h.y, 0.05, 3, 1.0, '#c9b48a', 0.3, 0.05, false, 0.4);
    }
  }
  SND.shot(w.kind);
  S.flash = Math.max(S.flash, w.kind === 'shotgun' ? 0.75 : 0.45); S.flashCol = [255, 190, 110]; S.muzzle = 1;
  S.shake += w.shake; P.kick = w.kick * (w.kind === 'shotgun' ? 1 : 0.6);
  P.recoil = Math.min(BH * 0.55, P.recoil + w.kick * 0.55 * (BH / 400));
  alertEnemies(P.x, P.y, w.kind === 'shotgun' ? 13 : 8.5, w.kind === 'shotgun' ? 1 : w.kind === 'pistol' ? 0.6 : 0.4);
}
function tryMelee() {
  if (S.mode !== 'play' || P.deadT > 0 || P.fireT > 0 || P.reloadT > 0 || P.swapT > 0) return;
  let deflected = false;
  for (const p of PROJ) {
    if (p.kind !== 'orb' || p.deflected) continue;
    const dx = P.x - p.x, dy = P.y - p.y, dist = Math.hypot(dx, dy);
    const speed = Math.hypot(p.vx, p.vy);
    if (dist > 1.25 || dist < 1e-6 || speed < 1e-6 || dx * p.vx + dy * p.vy <= 0) continue;
    // Only an orb that will reach the existing 0.45 m hit radius within 0.18 s is in the parry
    // window. An early press remains an ordinary melee action and does not protect the player.
    if ((dist - 0.45) / speed > 0.18) continue;
    const inZ = p.z > P.z + (P.crouch ? 0.16 : 0.02) && p.z < playerTop();
    if (!inZ || !los(P.x, P.y, p.x, p.y)) continue;
    // Reverse the orb away from the player, preserving its speed. The flag also prevents a
    // deflected orb from damaging the player if later motion brings it back through the hit radius.
    p.vx = -dx / dist * speed; p.vy = -dy / dist * speed; p.deflected = true;
    deflected = true;
  }
  const h = hitscan(P.ang, 0, 1.35, 0);
  if (!deflected && h.info && h.info.prop && h.info.prop.kind === 'lamp' && douseLamp(h.info.prop)) {
    P.fireT = 0.3;
    return;
  }
  const barrel = h.info && h.info.barrel;
  if (!h.enemy && !barrel && !deflected) return;
  P.fireT = 0.3;
  if (h.enemy) damageEnemy(h.enemy, 18, false, Math.cos(P.ang), Math.sin(P.ang));
  else if (barrel) hurtBarrel(barrel, BARREL_HP);
}
function reload(partial = false) {
  const w = WEAPONS[P.weapon];
  if (P.reloadT > 0) { P.reloadT = 0; P.reloadPartial = false; SND.ui(520); return; }
  if (P.mag[P.weapon] >= w.mag || P.reserve[P.weapon] <= 0) return;
  P.reloadPartial = !!partial;
  P.reloadT = w.reload; SND.reload(0);
  setTimeout(() => { if (P.reloadT > 0 && S.mode === 'play') SND.reload(1); }, Math.min(600, w.reload * 620));
}
function finishReload() {
  const w = WEAPONS[P.weapon], need = w.mag - P.mag[P.weapon];
  let take = Math.min(need, P.reserve[P.weapon]);
  if (P.reloadPartial) take = Math.min(take, Math.max(1, Math.floor(need / 2)));
  P.mag[P.weapon] += take; P.reserve[P.weapon] -= take;
  P.reloadPartial = false;
}
function cycleWeapon(dir) {
  const at = P.carried.indexOf(P.weapon);
  const next = P.carried[(at + dir + P.carried.length) % P.carried.length];
  switchWeapon(next);
}
function switchWeapon(i, allowCancel = false) {
  if (i === P.weapon || i < 0 || i >= WEAPONS.length || !P.carried.includes(i)) return;
  if (P.swapT > 0) {
    if (allowCancel && i === P.swapFrom) {
      P.weapon = i; P.swapT = 0; P.swapFrom = -1; SND.ui(520);
    }
    return;
  }
  P.swapFrom = P.weapon;
  P.weapon = i; P.swapT = 0.34; P.reloadT = 0; P.reloadPartial = false; SND.ui(520);
}
function throwGrenade() {
  if (P.gren <= 0 || P.swapT > 0 || P.deadT > 0) return;
  P.gren--; P.swapT = 0.35; P.swapFrom = -1; P.reloadT = 0; P.reloadPartial = false; SND.reload(0);
  const dx = Math.cos(P.ang), dy = Math.sin(P.ang);
  PROJ.push({
    kind: 'gren', x: P.x + dx * 0.4, y: P.y + dy * 0.4, z: eyeH() - 0.1,
    vx: dx * 9.5, vy: dy * 9.5, vz: 2.6 + pitchTan() * 9, t: 1.7, tex: PROP.grenade, scale: 0.2
  });
}

/* ---------------- damage ---------------- */
// #358: how a body tells the room, and how hard the level trades back.
// PACK_* are wake probabilities handed to alertEnemies' existing `report` parameter - nothing
// propagates unless a body is actually hit or killed, so a silenced approach stays a stealth route.
// LVL_RAMP is the aggression scale the simulation never had: only speed used to rise with the level.
const PACK_WOUND = 0.45, PACK_DEAD = 0.75, PACK_SEARCH = 2.2, LVL_RAMP = 0.06;

function damageEnemy(e, dmg, head, dx, dy) {
  if (e.state === 'dead') return;
  e.hp -= dmg; P.dmg += dmg; e.flashT = 0.09; e.alert = true;
  if (e.hp > 0 && e.atkT > 0) {
    e.atkT = 0;
    e.cd = e.type.cd / (1 + S.level * LVL_RAMP);
  }
  // #358: a body that is hit is the loudest evidence the room gets. alertEnemies used to have one
  // call site - the player's own gun - so a neighbour 3 m away carried on breathing.
  alertEnemies(e.x, e.y, e.type.sight * 0.75, PACK_WOUND);
  // stagger is a decaying shove along the shot direction, not just a slow-down flag
  e.stagger = 0.26; e.stgx = (dx || 0) * 2.2; e.stgy = (dy || 0) * 2.2;
  const c = head ? '#ff4a4a' : '#b81a2a';
  // #116: the spray's altitude is measured from the band the body stands on. It used to be
  // e.scale alone, which reads as an absolute z, so debris born at a chest 0.6 above the DATUM slid
  // up to the floor of a raised band - blood that sprays along the ground instead of through the air.
  burstParts(e.x, e.y, bodyAlt(e) + e.scale * (head ? 0.9 : 0.6), head ? 16 : 9, 2.4, c, 0.5, 0.075, false, 1.0);
  if (!isSolid(e.x, e.y)) addGroundSplat(e.x, e.y, 0.20 + Math.random() * 0.12, e.kind === 'hound' ? 'goo' : 'blood');
  if (head) S.headMark = 0.3;
  S.hitMark = 0.16;
  SND.flesh(0);
  if (e.hp <= 0) {
    e.state = 'dead'; e.dieT = 0; P.kills++; S.shake += 2;
    // #358: watching a pack mate come down is louder than a gunshot across the room.
    alertEnemies(e.x, e.y, e.type.sight, PACK_DEAD);
    // a body falls the way it was hit, not the way it was walking
    e.dieAng = (dx || dy) ? Math.atan2(dy, dx) : e.ang + Math.random() * 0.8 - 0.4;
    e.vx += (dx || 0) * 1.5; e.vy += (dy || 0) * 1.5;
    killfeed((head ? 'HEADSHOT · ' : '') + e.kind.toUpperCase() + ' DOWN', head ? '#ffe27a' : '#ffcbb3');
    SND.gib(0);
    burstParts(e.x, e.y, bodyAlt(e) + e.scale * 0.5, 26, 3.4, e.type.blood, 0.9, 0.11, false, 1.2);
    if (!isSolid(e.x, e.y)) addGroundSplat(e.x, e.y, e.scale * 0.42, e.kind === 'hound' ? 'goo' : 'blood');
    if (Math.random() < 0.42 * DIFFS[S.diff].droprate) {
      // #361: the campaign's only grenade source besides the boxes on the floor. One draw, three bands,
      // so the level's random stream does not shift with the outcome (#96: moving makeEnemy's draws
      // re-rolled a level's layout). This is also the only economy that reaches the authored finale,
      // whose LEVELS pick entry is empty. The cut points give grenades AMMO's share and not health's:
      // ammo 55 -> 35, health stays at its shipped 45, gren 20. Healing is the axis the campaign's
      // difficulty actually rides on, so taking a third of it away was a balance change this PR did not
      // sign up to (review on #362); ammo is the pickup the levels already scatter boxes of.
      const dk = Math.random();
      PICKUPS.push({ type: dk < 0.35 ? 'ammo' : dk < 0.8 ? 'health' : 'gren', x: e.x, y: e.y, bob: 0, dead: false });
    }
    if (ENEMIES.every(z => z.state === 'dead') && !S.exitOpen) openExit();
  } else if (Math.random() < 0.35) SND.growl(e.kind, 0);
}
function hurtBarrel(p, dmg) {
  if (p.dead) return;
  p.hp -= dmg;
  burstParts(p.x, p.y, 0.6, 5, 1.6, '#ffcf70', 0.3, 0.05, true, 0.7);
  if (p.hp <= 0) { p.dead = true; p.boom = 0.02; }
}
function explode(x, y, z, radius, dmg, ownDmg, douseLamps = false) {
  SND.explosion(0);
  S.shake += 9; S.flash = 1.0; S.flashCol = [255, 170, 70];
  burstParts(x, y, z, 46, 5.5, '#ffd07a', 0.75, 0.13, true, 1.3);
  burstParts(x, y, z, 22, 3.0, '#7a4a22', 1.1, 0.16, false, 1.0);
  // #105: the falloff was Math.hypot(dx,dy), so z was spent on particles only and a blast
  // downstairs spent full damage on anything within radius at ANY altitude (measured: hp 100 ->
  // 49.4 for a grunt 2.0 m away in xy and 2.00 m up, radius 3.2, dmg 90). What separates two
  // things in this world is a FLOOR, not a z, and both call sites pass an altitude that is not a
  // band - a grenade's mid-air p.z at :540, a literal 0.55 for a chained barrel at :564 - so
  // gating on |dz| would have quietly disarmed every airburst. Comparing the two columns' floors
  // leaves a flat level bit-identical (every floor is 0) and makes a slab over 2*ZQ stop the shock.
  /* #953 THE WINDOW BECOMES AN EDGE. The 2*ZQ floor delta this line used to read was #105's fix, and it
     was right about the world and wrong about the arithmetic: it asked HOW FAR APART two columns are, so
     a 1.00 m riser - a face that stops the eye, the round and the feet - fell through it and cancelled
     EVERY damage term on both sides, while a same-floor boundary whose slab the #189 ceiling pass paints
     let the shock walk straight through on the 2-D `los` inside it. `shockClear` asks the stored kind of
     each boundary the shock crosses instead, at the blast's own deck: EK_ROOM/EK_STEP/EK_DROP carry it,
     EK_CLIFF and EK_WALL stop it. Flat levels are inert by construction (every floor equal, every kind
     EK_ROOM), which is the control, and smoke's V4 (a body 2.00 m up is spared) and V7 (a body on the
     blast's own band still takes its 50.6) are the two directions it must not be bought with. */
  const banded = (fx, fy) => shockClear(x, y, fx, fy);
  for (const e of ENEMIES) {
    if (e.state === 'dead') continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < radius && banded(e.x, e.y)) {
      if (!los(x, y, e.x, e.y) && d > 1.2) continue;
      damageEnemy(e, dmg * (1 - d / radius * 0.7), false, (e.x - x) / (d || 1), (e.y - y) / (d || 1));
      e.vx += (e.x - x) / (d || 1) * 4; e.vy += (e.y - y) / (d || 1) * 4;
    }
  }
  for (const p of PROPS) if (p.kind === 'barrel' && !p.dead && Math.hypot(p.x - x, p.y - y) < radius * 0.9 && banded(p.x, p.y)) { p.dead = true; p.boom = 0.12 + Math.random() * 0.16; }
  if (douseLamps) for (const p of PROPS) if (p.kind === 'lamp' && Math.hypot(p.x - x, p.y - y) < radius && banded(p.x, p.y)) douseLamp(p);
  const pd = Math.hypot(P.x - x, P.y - y);
  if (pd < radius * 1.1 && ownDmg && banded(P.x, P.y)) {
    if (pd < 0.9 || los(x, y, P.x, P.y)) damagePlayer(ownDmg * (1 - pd / (radius * 1.1)), Math.atan2(y - P.y, x - P.x), true);
  }
  // no z: the flash is on the band of the emitting cell's floor - the splatLight default (#203)
  const flash = { x, y, r: 7, str: 1.2, fade: 0.45, col: [255, 172, 82] };
  flash.lit = flash.str; splatLight(flash, flash.str);
  LIGHTS.push(flash);
  if (!isSolid(x, y)) { addGroundSplat(x, y, 0.9, 'scorch'); addGroundSplat(x + rnd(0.6, -0.6), y + rnd(0.6, -0.6), 0.5, 'scorch'); }
}
function damagePlayer(dmg, srcAng, ignoreArmor) {
  if (P.deadT > 0 || S.mode !== 'play') return;
  let d = dmg * DIFFS[S.diff].dmg;
  if (!ignoreArmor && P.armor > 0 && P.armorPolicy !== 'PRESERVE') { const abs = Math.min(P.armor, d * 0.6); P.armor -= abs; d -= abs; }
  P.hp -= d; P.hurtT = 0.5; S.shake += Math.min(6, d * 0.5);
  S.flash = Math.max(S.flash, 0.4); S.flashCol = [255, 40, 30];
  SND.pain();
  if (srcAng !== undefined) { S.dmgDir = srcAng; S.dmgDirT = 0.9; }
  if (P.hp <= 0) {
    P.hp = 0; P.deadT = 0.001; SND.death();
  }
}
function openExit() {
  S.exitOpen = true;
  banner('ALL HOSTILES DOWN — REACH THE EXIT PORTAL', 4.0);
  SND.portal();
}

/* ---------------- player ---------------- */
const STAMINA_DRAIN = 0.50, STAMINA_RECOVERY = 0.25, STAMINA_RESUME = 0.35;
P.moving = function () { return Math.hypot(this.vx, this.vy) > 0.35; };
/* #218: a live prop stands on the grid like a low wall, and the footprint it stands on is
   the ONE authored by the art (#217's MESH.foot), not a second table: the same number drives
   "does this prop occlude the eye" here and in js/40_render.js's draw skip. The block square is
   that footprint grown by the mover's radius - the exact Minkowski sum of two axis-aligned
   squares - so sliding off a prop's face uses the same geometry as sliding along a wall. The
   altitude test compares floorAt of the entered cell against the prop's own band in grid
   quanta: a prop on the band above hangs in the air over the datum and must not stop anyone
   walking under it (#189's band-blind family), and this runs in the movement tick, never a
   pixel loop (AGENTS' one-indirection cliff). */
function propBlocks(x, y, rad, fz) {
  const gz = floorAt(x, y);
  const feet = fz === undefined ? gz : fz;
  for (let i = 0; i < PROPS.length; i++) {
    const p = PROPS[i];
    if (!propSolid(p) || !propBand(p, gz) || !propOver(p, x, y, rad)) continue;
    /* #833: the box has a TOP now, and the block asks the mover's own feet against it. A body at or above
       the drawn top is standing on the prop (or flying over it) and the side is no longer a wall - which is
     what the old altitude-blind test got wrong twice: it made a crate an unbounded wall you could not
     jump onto, and it refused the very step the mantle below is about to take. */
    if (propTopZ(p) <= feet + STEP_Z) continue;
    return true;
  }
  return false;
}
/* #833 THE MANTLE. A prop that is in the way but tops out within PROP_STEP_UP of the feet is a handhold,
   not a wall: the climb is OFFERED, and the caller pays for it in VERTICAL SPEED (see updatePlayer), never
   by writing a position - a one-frame lift of 0.63 m is exactly the 37 m/s eye spike #634 exists to stop.
   The terrain rule is NOT duplicated here: a floor change is still answered by `canEnter` and the EK_STEP
   byte (#633), and a prop top within ONE STEP of the feet never reaches this function at all, because
   `propStand` already supports it through the existing grounded step test. One window, read by both
   questions - see PROP_STEP_UP in js/20_level.js for how it is priced. */
function propMount(x, y, rad, fz) {
  const gz = floorAt(x, y);
  let top = -1;
  for (let i = 0; i < PROPS.length; i++) {
    const p = PROPS[i];
    if (!propSolid(p) || !propBand(p, gz) || !propOver(p, x, y, rad)) continue;
    const t = propTopZ(p);
    if (t > fz && t - fz <= PROP_STEP_UP && t > top) top = t;
  }
  return top;
}
/* #893 THE FEET THE ONE TEST MAY ASK ABOUT. `canEnter`'s fifth argument is the mover's own altitude,
   and it is handed only to a body the physics has taken OFF the ground - `air`, the same flag the jump
   and the fall are integrated under. Every other body is answered exactly as this predicate always
   answered it, because a body that is not airborne has its feet on its own column's floor to the bit
   (the grounded branch of updatePlayer and updateBodyZ writes precisely that), so leaving the argument
   out is not a fallback but the same fact stated once. That is what makes #893.4 true by construction:
   the player walking, every bot at rest, and the generator's own walkers - `nearestOpen`, `bfsReach`,
   the reachability walk at js/20_level.js - all take the stored kind's answer and no arc can re-decide
   what the level thinks is reachable. */
function feetZ(o) { return o.air ? o.z : undefined; }
function tryMove(o, dx, dy, rad) {
  const cz = feetZ(o);
  // Inside geometry - or inside a PROP's grown footprint, which teleports, dev poses and
  // blast knockback can reach - the radius probes land on the mover's own cell and reject every
  // direction, which is a permanent lock - fall back to bare destination tests so a
  // mover that ends up embedded can always walk out of it. The test must use the SAME grown
  // radius that blocks: keyed on the bare footprint, an escaping mover would cross into the
  // ring between footprint and ghost edge, find every outward target blocked, and freeze there.
  if (isSolid(o.x, o.y) || propBlocks(o.x, o.y, rad, o.z)) {
    if (canEnter(o.x, o.y, o.x + dx, o.y, cz)) o.x += dx;
    if (canEnter(o.x, o.y, o.x, o.y + dy, cz)) o.y += dy;
    return;
  }
  // #833: the prop question is handed the MOVER's feet (`o.z`), not the column's floor. A body standing
  // on a crate has its feet at the crate's top, and the crate's own side must not refuse the next step -
  // with the column floor in place of the feet, a player who had just climbed onto a box could not walk
  // off it. The same `fz` goes into the slide, the eight-direction wedge probe and the corner release,
  // so no path answers the prop question with a different subject's altitude.
  const fz = o.z;
  const wx = o.x, wy = o.y;
  slide(o, dx, dy, rad, fz);
  // A tall authored ramp is followed by its eased descent even after the feet reach the low
  // landing. Remember that crossing: the next cell is flat ground, so its neighbours cannot
  // prove the descent, and treating the residue as a new fall makes the player airborne.
  if ((wx | 0) !== (o.x | 0) || (wy | 0) !== (o.y | 0)) {
    const d = sideFrom(wx, wy, o.x, o.y);
    if (d >= 0) {
      const i = (wy | 0) * MW + (wx | 0), j = (o.y | 0) * MW + (o.x | 0);
      if (MAP.fz[i] - MAP.fz[j] > STEP_Q &&
          ((MAP.vb[i] & (VB_RAMP << (d << 2))) ||
           (MAP.vb[j] & (VB_RAMP << (((d ^ 2) << 2)))))) o.rampDown = true;
    }
  }
  /* THE CORNER WEDGE (#832): NO DIRECTION moves this mover while it stands in a legal cell.
     The slide asks THREE canEnter questions per axis - the destination and two lateral probes at
     +- rad * 0.7 - and in a 90-degree corner both laterals land in the two wall cells, so both axes
     are refused and every key the player presses answers the same. The embedded-mover fallback
     above cannot help: the mover is not inside geometry and not inside a prop, so the one release
     that exists for "no direction is offered" stays asleep and only a restart frees him. A body
     that drops into the same spot stands there for the rest of the level.
     The release is the geometric one: step back along each axis until the disc stands clear of every
     face the mover cannot cross, still inside the SAME cell. No crossing is asked about, so
     `canEnter` and the stored kind (#633) rule exactly as before.
     WHAT ASSETS IT, AND WHY THAT IS THE WHOLE DESIGN: one command moving nothing is NOT the trigger,
     because a graze answers that on a single legal frame. Sliding along a wall asks the lateral
     probes at +- rad * 0.7, so a body may stand as close as 0.7 rad to the face it slides along and
     be exactly where the rules put it; on the frame its own direction happens to be refused as well,
     the slide moves nothing, and a release keyed on THAT would push the body off a face it is legally
     riding - off its sliding line and into whatever stands beside it. That is the snag #849's review
     found on a lamp in a doorway (`view.js props`'s "slides, does not seal"), and a body that slides
     is not stuck. The trigger is therefore the question the row measures: run the SAME slide over the
     eight compass directions at the command's own length and release only when ALL EIGHT move nothing.
     A body riding a wall always has the wall's own direction open, so it is never touched; a body
     that truly cannot go anywhere is the one this rule exists for. Eight slides, and only on a frame
     that moved nothing, and it short-circuits on the first direction that does move. */
  if (wedgeReliefEnabled() && (dx !== 0 || dy !== 0) && o.x === wx && o.y === wy &&
      !anyWayOut(o.x, o.y, Math.hypot(dx, dy), rad, fz)) standClear(o, rad, fz);
}
/* The axis-separated slide on its own, so the wedge test above can ask it of eight directions without
   moving anybody. This is the shipped slide, byte for byte - the SAME three probes per axis, the SAME
   grown prop ghost - and it is the only copy: a second implementation of the slide to test the first
   one is how the two drift apart. It mutates `o`, which for the wedge test is a scratch object the
   mover is copied into, never the mover. `fz` is the MOVER's feet (#833) and is carried through the
   wedge probe explicitly, because the scratch object that stands in for the mover carries x and y
   only - read off that object the feet would be undefined and every probe would answer for the
   column floor, which is the subject error #833 is here to remove. */
/* #421 WHERE THE GUARD STANDS. A guarded deck edge has no body: the far side is air at a lower floor,
   and what stands at the lip is an author, not geometry. `slide` asks `canEnter` at the destination and
   at two probes grown by the mover's radius, which is exactly right for a wall FACE - the disc must not
   overlap it - and wrong for a LIP, because reading the guard at a grown probe moves its stop a whole
   radius OUTSIDE the deck's own edge. Measured at 3841550 on level 1's `view.js props` face-graze pose:
   a body riding a lamp's face stalled at y 14.716 needing 14.941, on a deck whose lip is the y 15.000
   boundary and whose player radius is 0.28 - 15.000 - 0.28 = 14.720 is exactly where it stopped, and the
   row called that a seal by the prop. So the guard is answered at the FEET - the mover's own centre,
   where the engine keeps its z and its band - and a grown probe refused ONLY because an EK_RAIL boundary
   stands past it is free: there is nothing there for the disc to collide with.
   WHY THIS IS NOT THE SECOND PREDICATE (#633): the crossing answer stays `canEnter`'s alone, and the
   centre question below is a `canEnter` call - so a walk-off is refused by the one predicate, on the
   axis the caller is actually travelling along, which is the information `canEnter` is rightly not
   handed. `railOnly` decides nothing; it recognises which of the three grown answers came from the
   guard rather than from geometry, reading the same one byte the predicate reads. */
function railOnly(fx, fy, tx, ty) {
  const d = sideFrom(fx, fy, tx, ty);
  return d >= 0 && !isSolid(tx, ty) && ekAt(fx, fy, d) === EK_RAIL;
}
function slide(o, dx, dy, rad, fz) {
  const cz = feetZ(o);                            // #893: the arc, not the column - see feetZ()
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const feetX = canEnter(o.x, o.y, o.x + dx, o.y, cz);      // #421 the guard's own question: the centre
  const px = o.x + dx + sx * rad;
  if ((canEnter(o.x, o.y, px, o.y, cz) || (feetX && railOnly(o.x, o.y, px, o.y))) &&
      (canEnter(o.x, o.y, px, o.y - rad * 0.7, cz) || (feetX && railOnly(o.x, o.y, px, o.y - rad * 0.7))) &&
      (canEnter(o.x, o.y, px, o.y + rad * 0.7, cz) || (feetX && railOnly(o.x, o.y, px, o.y + rad * 0.7))) &&
      !propBlocks(o.x + dx, o.y, rad, fz)) o.x += dx;
  const feetY = canEnter(o.x, o.y, o.x, o.y + dy, cz);      // #421 after the x move, like the probes
  const py = o.y + dy + sy * rad;
  if ((canEnter(o.x, o.y, o.x, py, cz) || (feetY && railOnly(o.x, o.y, o.x, py))) &&
      (canEnter(o.x, o.y, o.x - rad * 0.7, py, cz) || (feetY && railOnly(o.x, o.y, o.x - rad * 0.7, py))) &&
      (canEnter(o.x, o.y, o.x + rad * 0.7, py, cz) || (feetY && railOnly(o.x, o.y, o.x + rad * 0.7, py))) &&
      !propBlocks(o.x, o.y + dy, rad, fz)) o.y += dy;
}
/* The eight compass directions at unit length, so a direction is a DIRECTION and the probe length
   stays the command's own - the question is "could this mover have gone anywhere at all with the step
   it just tried", not "could it have gone anywhere with a 0.45 m lunge". The exact +-1/0 components
   matter: 1e-17 from Math.cos(PI/2) would make a pure axis read as a diagonal to Math.sign. A move
   below WEDGE_MOVED is no move - it is the denormal a trig component would leave, not a step. */
const WEDGE_DIRS = [[1, 0], [0.7071067811865476, 0.7071067811865476], [0, 1],
  [-0.7071067811865476, 0.7071067811865476], [-1, 0], [-0.7071067811865476, -0.7071067811865476],
  [0, -1], [0.7071067811865476, -0.7071067811865476]];
const WEDGE_MOVED = 1e-6;
function anyWayOut(x, y, step, rad, fz) {
  const m = { x: 0, y: 0 };
  for (let k = 0; k < 8; k++) {
    m.x = x; m.y = y;
    slide(m, WEDGE_DIRS[k][0] * step, WEDGE_DIRS[k][1] * step, rad, fz);
    if (Math.abs(m.x - x) > WEDGE_MOVED || Math.abs(m.y - y) > WEDGE_MOVED) return true;
  }
  return false;
}
/* The release tryMove calls when no direction moves the mover. `blocked` is canEnter's own answer on a
   one-cell probe from the centre of the mover's cell, so a riser you may not climb counts as a face
   exactly as a solid cell does - one predicate, never a second one. A face that canEnter crosses is
   left alone: standing close to an open doorway is legal and pushing the mover away from it would be
   a new rule, not a release. */
let wedgeRelief = true;
function wedgeReliefEnabled() { return wedgeRelief; }
function standClear(o, rad, fz) {
  const gx = o.x | 0, gy = o.y | 0, cx = gx + 0.5, cy = gy + 0.5, e = 1e-3;
  const cz = feetZ(o);                            // #893: a lip this body can fly over is not a face
  const west = !canEnter(cx, cy, cx - 1, cy, cz), east = !canEnter(cx, cy, cx + 1, cy, cz);
  const north = !canEnter(cx, cy, cx, cy - 1, cz), south = !canEnter(cx, cy, cx, cy + 1, cz);
  const clear = (x, blockedWest, blockedEast, lo, hi) => {
    if (blockedWest && x - lo < rad + e) x = lo + rad + e;
    if (blockedEast && hi - x < rad + e) x = hi - rad - e;
    return x;
  };
  const nx = clear(o.x, west, east, gx, gx + 1), ny = clear(o.y, north, south, gy, gy + 1);
  if (nx === o.x && ny === o.y) return;
  // the push stays inside the mover's own cell, so it can only land on geometry a bad deal authored;
  // refuse it rather than move a mover into a wall
  if (isSolid(nx, ny) || propBlocks(nx, ny, rad, fz)) return;
  o.x = nx; o.y = ny;
}
/* Landing feel (#634), both halves driven by the impact speed `imp` the touchdown already computes.
   LAND_SHAKE_*: the camera kick, floored so a small landing is not perfectly still and capped at the
   constant this replaced, so no landing kicks harder than it used to. LAND_GIVE_*: the eye's knee -
   an angular frequency (about a fifth of a second to settle), how long the give is carried, and the
   impact speed above which the knee is taken as fully bent, which caps the dip at ~0.17 m. */
const LAND_SHAKE_K = 0.26, LAND_SHAKE_MIN = 0.25, LAND_SHAKE_MAX = 1.2;
const LAND_GIVE_W = 26, LAND_GIVE_T = 0.45, LAND_GIVE_CAP = 8;
/* A walked step DOWN is FOLLOWED, not eased (#634's 2026-10-31 playtest rework: "a little skip and then
   a natural drop"). The ease `P.z += dz * min(1, 16*dt)` is exact about WHERE the feet end up and silent
   about HOW: its velocity is proportional to the gap, so on the frame a crossing happens the feet are
   commanded 16*dz from a standstill. Measured at main 174ec34 by sweeping eyeAltitude() per frame, a
   one-quantum tread moved the eye 0.0667 m in ONE frame (4.0 m/s out of rest - 26 times the 0.153 m/s a
   body under gravity is allowed per frame) and a 3-quantum climb crossing moved it 0.20 m (12 m/s). That
   one-frame velocity spike is the skip; the glide that follows is what reads as the drop.
   STEP_FOLLOW_A bounds the feet's ACCELERATION instead: speed up at A, never faster than sqrt(2*A*d), the
   speed that still STOPS on the floor at a gap d. Velocity is then continuous from rest to rest with no
   overshoot, and no frame of a walked descent changes the eye's vertical speed by more than A*dt - the
   same ceiling a falling body already has, because A is the same 9.2 the airborne branch integrates. It
   shapes the path between two floors the crossing rules already agreed the feet take; it decides no
   crossing and moves no balance number. */
const STEP_FOLLOW_A = 9.2;
/* The eye's climb after an auto-step UP (#765). The FEET take a one-quantum tread in one frame and
   must keep doing it: a body that lags below the tread it stepped onto renders as though it is standing
   in the floor, and `view.js drop`'s "an unblocked quantum step up lifts the feet" row is the check that
   says so. The EYE has no such obligation, and shipping already decouples the two - after a fall the
   body stops dead at the floor while eyeGive() carries the eye's speed over a few frames. This is the
   mirror image of that mechanism, and it uses the same constant: the eye is left d metres below the
   body and closes the gap accelerating at STEP_FOLLOW_A, capped at sqrt(2*A*d), the speed that still
   arrives at ZERO lag. Rest to rest, so the eye's vertical speed is continuous across the crossing in
   both directions, and no frame can ADD more than A*dt to it - gravity's own ceiling, the same one the
   descent rows hold a walked step-down to. For one quantum: peak 1.52 m/s = 2.5 cm in a frame, spread
   over 2*sqrt(d/A) = 0.33 s, which is the descent's own number to two decimals (#634, #152).
   RISE_LAG_MAX is the one place the eye's climb has a bound, and it is the band guard's own number:
   eyeAltitude() refuses to put the eye below floorAt + 0.12 (js/40_render.js), so a lag of cfg.eye-0.12
   would have the eye riding the clamp, and a clamp engaging as the treads rise beneath it is the snap
   this whole change exists to remove. It is a backstop, not a limiter: the closing speed is sqrt(2*A*L),
   so the law drains FASTER the further behind the eye is, and a climb settles by itself well inside it
   (`view.js drop`'s ascent rows print the biggest lag they reach). */
const RISE_LAG_MAX = cfg.eye - 0.15;
function eyeRise() { return P.riseLag; }
/* How far BELOW the body the eye sits right now, in metres. The body stops dead at the floor - that
   is what a floor is - so on the touchdown frame the eye's downward speed jumped from the fall's to
   zero, and that jump is the snap: the horizon stopped and then shook on top of a frame that had
   already stopped. The knee takes it instead: an offset that starts at zero with the fall's own
   downward speed and returns on a critically damped spring, v0*t*exp(-w*t). Closed form rather than
   integrated, because it must come back to EXACTLY zero - a standing player, and every recorded
   frame of a static pose, renders the picture the body alone puts there. */
function eyeGive() {
  if (P.landT < 0) return 0;
  return -P.landV * P.landT * Math.exp(-LAND_GIVE_W * P.landT);
}
/* The same exit geometry serves the open-portal confirmation and the closed-exit abandonment
   gesture. Keep the established same-floor/radius rule in one place so rendering and input cannot
   disagree; only the open portal may use the immediate Enter transition. */
function atExitPortalArea() {
  return floorAt(P.x, P.y) === floorAt(exitX, exitY) &&
    dist2(P.x, P.y, exitX, exitY) < 0.55;
}
function atExitPortal() {
  return !!S.exitOpen && atExitPortalArea();
}
function atClosedExitPortal() {
  return !S.exitOpen && enemiesLeft() > 0 && atExitPortalArea();
}

/* The return action belongs to the arrival seat in the sector just entered. */
function atReturnArrival() {
  const trip = S.returnTrip;
  return !!(trip && trip.phase === 'next' && P.hp > 0 && P.deadT <= 0 &&
    floorAt(P.x, P.y) === floorAt(trip.arrivalX, trip.arrivalY) &&
    dist2(P.x, P.y, trip.arrivalX, trip.arrivalY) < 0.55);
}

/* X without forward is a non-damaging close-range shove. Use the melee hit solver's reach
   and the established stagger impulse, but leave HP, ammunition and attack state alone. */
function shoveHostile() {
  const h = hitscan(P.ang, 0, 1.35, 0);
  if (!h.enemy) return false;
  const e = h.enemy;
  e.stagger = 0.26;
  e.stgx = Math.cos(P.ang) * 2.2;
  e.stgy = Math.sin(P.ang) * 2.2;
  return true;
}
/* X is a one-shot action, consumed by the next simulation frame. A crate must be in the
   adjacent cell the player is facing; its destination must be open terrain on the same band
   and clear of every other live prop. No terrain or random stream is touched. */
function shoveCrate() {
  const fx = Math.cos(P.ang), fy = Math.sin(P.ang);
  const sx = Math.abs(fx) >= Math.abs(fy) ? (fx < 0 ? -1 : 1) : 0;
  const sy = sx ? 0 : (fy < 0 ? -1 : 1);
  const px = P.x | 0, py = P.y | 0;
  let target = null, best = Infinity;
  for (const p of PROPS) {
    if (p.kind !== 'crate' || !propSolid(p) || !propBand(p, floorAt(P.x, P.y))) continue;
    if ((p.x | 0) - px !== sx || (p.y | 0) - py !== sy) continue;
    const dx = p.x - P.x, dy = p.y - P.y, d = Math.hypot(dx, dy);
    if (d < 0.01 || d > 2) continue;
    const along = dx * fx + dy * fy, across = Math.abs(dx * fy - dy * fx);
    if (along <= 0 || across > propFootR(p) + 0.28) continue;
    if (!canEnter(P.x, P.y, p.x, p.y, P.z)) continue;
    if (d < best) { best = d; target = p; }
  }
  if (!target) return false;
  const nx = target.x + sx, ny = target.y + sy;
  const dx = nx | 0, dy = ny | 0;
  if (dx < 0 || dy < 0 || dx >= MW || dy >= MH) return true;
  if (dx !== (target.x | 0) + sx || dy !== (target.y | 0) + sy) return true;
  if (Math.abs(floorAt(nx, ny) - floorAt(target.x, target.y)) >= ZQ) return true;
  if (isSolid(nx, ny) || !canEnter(target.x, target.y, nx, ny, floorAt(target.x, target.y))) return true;
  for (const q of PROPS) {
    if (q !== target && propSolid(q) && propOver(q, nx, ny, propFootR(target))) return true;
  }
  target.x = nx; target.y = ny; target.z = floorAt(nx, ny);
  return true;
}
function updatePlayer(dt) {
  const dead = P.deadT > 0;
  const f = dead ? 0 : 1;
  // the eye's give outlives the touchdown it came from, and decays to exactly zero: a player
  // standing still renders the frame the body alone puts there (#634)
  if (P.landT >= 0) P.landT = P.landT > LAND_GIVE_T ? -1 : P.landT + dt;
  // The eye's climb closes at bounded acceleration, exactly the way a walked step-down does, and
  // arrives at no offset at all: a player standing on a tread renders the frame the body alone puts
  // there (#765). It runs every frame, grounded or not, because a lag cancelled mid-air would be a
  // snap dressed up as a fix.
  if (P.riseLag > 0) {
    const brake = Math.sqrt(2 * STEP_FOLLOW_A * P.riseLag);
    P.riseV = Math.min(P.riseV + STEP_FOLLOW_A * dt, brake);
    P.riseLag -= P.riseV * dt;
    if (P.riseLag <= 0) { P.riseLag = 0; P.riseV = 0; }
  }
  if (P.deadT > 0) {
    P.deadT += dt;
    // The death screen is driven by the simulation clock, not a wall-clock timer:
    // a setTimeout kept running through a pause, so resuming or starting a fresh run
    // from the menu let it fire later and drop pointer lock on a living player.
    if (P.deadT > 1.2 && S.mode === 'play') { P.deadT = 0; SND.fanfare(false); showDead(); }
  }
  // look
  if (!dead && (S.locked || mouse.down)) {
    const s = cfg.sens * (1 - P.ads * 0.45);
    P.ang += mouse.dx * s;
    P.pitch = clamp(P.pitch - mouse.dy * s * focalPx(), -BH * 0.62, BH * 0.62);
  }
  // Touch look is independent of pointer lock; desktop mouse look keeps its original gate.
  if (!dead && (touchInput.lookDX || touchInput.lookDY)) {
    const s = cfg.sens * (1 - P.ads * 0.45);
    P.ang += touchInput.lookDX * s;
    P.pitch = clamp(P.pitch - touchInput.lookDY * s * focalPx(), -BH * 0.62, BH * 0.62);
  }
  // Numpad look is frame-rate independent and does not require pointer lock.
  const keyTurn = (keys['Numpad6'] ? 1 : 0) - (keys['Numpad4'] ? 1 : 0);
  const keyPitch = (keys['Numpad8'] ? 1 : 0) - (keys['Numpad2'] ? 1 : 0);
  if (!dead && keyTurn) P.ang += keyTurn * dt * 1.8;
  if (!dead && keyPitch) P.pitch = clamp(P.pitch + keyPitch * dt * focalPx() * 1.1, -BH * 0.62, BH * 0.62);
  mouse.dx = 0; mouse.dy = 0;
  touchInput.lookDX = 0; touchInput.lookDY = 0;
  let shoveFrame = false;
  if (P.shoveQueued) {
    P.shoveQueued = false;
    if (!dead) {
      if (keys['KeyW'] || keys['ArrowUp']) shoveFrame = shoveCrate();
      else shoveFrame = shoveHostile();
    }
  }
  if (dead) { P.vx *= 0.9; P.vy *= 0.9; }
  else {
    let fw = 0, sd = 0;
    if (keys['KeyW'] || keys['ArrowUp']) fw += 1;
    if (keys['KeyS'] || keys['ArrowDown']) fw -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) sd += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) sd -= 1;
    const keyboardMove = !!(fw || sd);
    fw += touchInput.moveY;
    sd += touchInput.moveX;
    const touchMove = Math.min(1, Math.hypot(touchInput.moveX, touchInput.moveY));
    P.crouch = lerp(P.crouch, (keys['KeyC'] || keys['ControlLeft']) ? 1 : 0, 1 - Math.pow(0.001, dt));
    const wantSprint = (keys['ShiftLeft'] || keys['ShiftRight']) && fw > 0 && P.crouch < 0.4;
    /* Sprint is a burst with a cost, not a free speed toggle. An empty meter latches the
       player to walking until enough stamina has returned, even if Shift stays held. */
    if (P.stamina <= 0) P.sprintLocked = true;
    else if (P.stamina >= STAMINA_RESUME) P.sprintLocked = false;
    const sprinting = wantSprint && !P.sprintLocked && P.stamina > 0;
    if (sprinting) {
      P.stamina = Math.max(0, P.stamina - STAMINA_DRAIN * dt);
      if (P.stamina < 1e-9) { P.stamina = 0; P.sprintLocked = true; }
    } else {
      P.stamina = Math.min(1, P.stamina + STAMINA_RECOVERY * dt);
    }
    P.sprint = lerp(P.sprint, sprinting && P.stamina > 0 ? 1 : 0, 1 - Math.pow(0.002, dt));
    if (P.sprintLocked) P.sprint = 0;
    const spd = (3.55 + 2.15 * P.sprint - 1.7 * P.crouch) * (1 - P.ads * 0.42);
    const len = Math.hypot(fw, sd) || 1;
    const ca = Math.cos(P.ang), sa = Math.sin(P.ang);
    const moveScale = !keyboardMove && touchMove > 0 ? touchMove : 1;
    const ax = (ca * fw - sa * sd) / len * moveScale, ay = (sa * fw + ca * sd) / len * moveScale;
    const tvx = ax * spd * (fw || sd ? 1 : 0), tvy = ay * spd * (fw || sd ? 1 : 0);
    const accel = fw || sd ? 14 : 11;
    P.vx += (tvx - P.vx) * Math.min(1, accel * dt);
    P.vy += (tvy - P.vy) * Math.min(1, accel * dt);
    if (P.sprintLocked) {
      const speed = Math.hypot(P.vx, P.vy);
      const walkCap = (3.55 - 1.7 * P.crouch) * (1 - P.ads * 0.42);
      if (speed > walkCap) { P.vx *= walkCap / speed; P.vy *= walkCap / speed; }
    }
    // jump / gravity: P.z is an altitude, so what holds the player up is the column's floor -
    /* #833: and a prop standing on that floor is part of it. `gz` is whichever surface is higher, the column
       or a prop TOP within ONE STEP of the feet (propStand) - so a low crate is taken by the existing
       grounded step test below and nothing is added to that test; `mount` is the top of a handhold being
       pressed into while Space is held (propMount), paid for in SPEED only. Both ask the one footprint
       predicate in js/20_level.js - the box tryMove blocks on, the shot stops on and the AI's sight cannot
       see through - so a crate that stops your feet is the same crate you can stand on, and a burnt barrel
       stops being all three in the frame it dies (#833.1). Terrain is untouched: the quantum tread is still
       answered by canEnter / the EK_STEP byte (#633). */
    const gz = Math.max(propStand(P.x, P.y, 0, P.z), floorAt(P.x, P.y));
    /* #893 ONE PRICE FOR THE WAY UP. `mount` is the surface being pressed into while Space is held, and it
       now comes from BOTH halves of the world: a prop's drawn top (`propMount`) or the deck on the far side
       of a face this body is stopped by (`terrainMount`). The two are deliberately combined by taking the
       HIGHER surface, because the one line that spends them below prices the climb by PROP_STEP_UP - the
       prop's own window - and one price may only be paid once. Terrain used to get no offer at all, which is
       why a 0.63 m crate could be vaulted and a half-wall of the same height could not. Neither half is
       reached unless Space is held and the body is airborne, so the grounded path is untouched. */
    const mount = keys['Space'] ? Math.max(propMount(P.x, P.y, 0.28, P.z), terrainMount(P.x, P.y, 0.28, P.z)) : -1;
    const climb = onLadder(P.x, P.y) ? (((keys['KeyE'] || touchInput.interact) ? 1 : 0) - (keys['KeyQ'] ? 1 : 0)) : 0;
    if (climb) { P.air = false; P.vz = 0; P.dzV = 0; P.z = clamp(P.z + climb * 1.6 * dt, gz, Math.max(gz, ceilAt(P.x, P.y) - cfg.eye)); }
    else {
      if ((keys['Space']) && !P.air && P.crouch < 0.4) { P.air = true; P.rampDown = false; P.vz = 3.0; P.dzV = 0; SND.step(); }
      // Two questions, in this order, and neither answers the other.
      // (1) IS THERE NO FLOOR? A floor more than ONE STEP below the feet is not support. STEP_Z is
      //     the generator's own crossing threshold (js/20_level.js), and STEP_EPS is the eased
      //     step-down's residue - 1.3 mm at a walking pace - not a widening. Without the residue a
      //     1-quantum stair tripped free fall on its second tread: 13 airborne frames of 54 on a
      //     straight walk down three treads, which is the report's "sometimes a step, sometimes a
      //     fall" and needed no jump to produce.
      // (2) DID THE LEVEL CALL THAT DESCENT A STEP? #633 stores one kind per directed boundary, so
      //     the answer is asked of the level rather than re-solved from a height difference: a stair,
      //     a ladder and an authored ramp are EK_STEP from BOTH their ends, and an unauthored lip is
      //     EK_CLIFF from the low end. `view.js vert`'s feet-vs-kind census is the row that keeps the
      //     two answers the same answer (#633), so reading the kind here adds no second law.
      // A fall is then the jump's own integration, unchanged.
      // (3) AND A WALKED DESCENT THAT RUNS OUT INTO ONE OF THOSE keeps the speed it had: the fall is
      //     handed P.dzV instead of 0. Zeroing it is the same mistake the landing kick used to make - a
      //     computed number thrown away - and it read as the eye's velocity popping back UP to rest at
      //     the lip before gravity restarted from zero. Walking off flat ground arrives here with P.dzV
      //     already 0, so every impact and damage figure in `view.js drop` reads what it read before.
      if (!P.air && gz < P.z - STEP_Z - STEP_EPS && !P.rampDown &&
          !steppedDownInto(P.x, P.y, P.z)) { P.air = true; P.vz = P.dzV; P.dzV = 0; }
      if (P.air) {
        // #833: pressing into a handhold pays the REST of the climb, in velocity. PRICED, not tuned:
        // sqrt(2 g PROP_STEP_UP) is the speed this branch's own 9.2 carries the feet exactly PROP_STEP_UP,
        // so the assist reaches the window and cannot exceed it - the shipped crate's 0.63 m top is inside
        // it, a 1.00 m wall is not. The feet still arrive by the integration below and are caught by
        // propStand, so arriving on a crate and arriving on a tread run through one support test.
        //
        // AND IT IS A CLIMB, NOT A HOVER: the assist is priced against the way UP, so the second term is
        // `P.vz > 0` and the body has to still be going up. Read without it, the term re-armed on every
        // frame a FALLING body happened to be under a prop top - it re-priced `P.vz` back to +3.72 m/s
        // from a downward speed, so a drop into or past a prop's column rose, fell, rose, and never
        // resolved: `view.js vert`'s fall-damage ladder read 0.0 hp / 240 frames on every drop and
        // `view.js drop` found no touchdown on any level. A body moving DOWN keeps the fall gravity gave
        // it, which is the same downward speed #634's landing impulse, shake and damage are computed from.
        if (mount > P.z + 1e-3 && P.vz > 0) P.vz = Math.max(P.vz, Math.sqrt(2 * 9.2 * PROP_STEP_UP));
        P.vz -= 9.2 * dt; P.z += P.vz * dt;
        if (P.z <= gz) {
          const imp = -P.vz;                                 // 5.25 m/s is the impact of a 1.5-unit drop at g=9.2; a jump lands at 3.0
          P.z = gz; P.vz = 0; P.air = false;
          /* The kick is the IMPACT, not a constant: a kerb and a shaft used to punch the camera the
             same 1.2, with this very number computed on the line above and then thrown away (#634).
             The floor under the curve keeps a small landing from being perfectly still; the cap is
             where the old constant sat, so nothing kicks harder than it did. DAMAGE is untouched -
             it still reads the raw imp on the next line, and no balance number moved. */
          S.shake += Math.min(LAND_SHAKE_MAX, Math.max(LAND_SHAKE_MIN, imp * LAND_SHAKE_K));
          P.landT = 0; P.landV = -Math.min(LAND_GIVE_CAP, imp);   // the eye's knee, see eyeGive()
          if (imp > 5.25) damagePlayer((imp - 5.25) * 12);
        }
      }
      // auto-step and step-down: eased so a quantum of floor does not hitch the horizon, snapped when it converges
      else if (gz !== P.z) {
        const dz = gz - P.z;
        // a grounded rise of at most ONE STEP is a step the feet simply take; anything taller is a
        // wall by linkBoundaries' own rule - the same threshold, read here instead of restated - so
        // this never lifts the player through a riser
        if (dz > 0 && dz <= STEP_Z) {
          P.z = gz; P.dzV = 0;
          // the feet are on the tread; the eye is handed the rise and follows it - see RISE_LAG_MAX.
          // The lag is charged on the SAME frame the body moves, which is what makes the eye's own
          // position continuous: the body's +d and the lag's -d cancel exactly on the crossing frame.
          P.riseLag = Math.min(RISE_LAG_MAX, P.riseLag + dz);
        }
        else if (dz < 0) {
          // bounded acceleration, then brake onto the floor: see STEP_FOLLOW_A. The last line is a guard
          // against a frame's truncation, not a snap - the brake term makes it unreachable in the mean.
          const brake = -Math.sqrt(2 * STEP_FOLLOW_A * -dz);
          P.dzV = Math.max(P.dzV - STEP_FOLLOW_A * dt, brake);
          P.z += P.dzV * dt;
          if (P.z <= gz) { P.z = gz; P.dzV = 0; P.rampDown = false; }
        }
        else P.z += Math.abs(dz) < 1e-4 ? dz : dz * Math.min(1, 16 * dt);
      }
    }
  }
  const spdNow = Math.hypot(P.vx, P.vy);
  // The action frame changes only the crate. The next frame can walk through the vacated cell.
  if (!shoveFrame) tryMove(P, P.vx * dt, P.vy * dt, 0.28);
  updateLean();
  // view bob + footsteps
  P.bobPhase += spdNow * dt * 2.4;
  P.bob = Math.sin(P.bobPhase * 2) * (0.5 + 0.5 * P.sprint) * Math.min(1, spdNow / 3.4);
  P.stepT -= dt * spdNow;
  if (P.stepT <= 0 && spdNow > 0.6 && !P.air) {
    P.stepT = 1.55 - 0.35 * P.sprint; SND.step();
    // Sprinting is audible to nearby bodies even when sight is blocked. Crouching never sprints,
    // so its footfalls stay quiet; gunfire and damage keep their existing alert paths.
    if (P.sprint > 0.4 && P.crouch < 0.4) alertEnemies(P.x, P.y, 7, 1);
  }
  // weapon timers
  P.fireT = Math.max(0, P.fireT - dt);
  P.swapT = Math.max(0, P.swapT - dt);
  if (P.swapT === 0) P.swapFrom = -1;
  P.hurtT = Math.max(0, P.hurtT - dt);
  P.kick *= Math.pow(0.0006, dt);
  P.recoil *= Math.pow(0.06, dt);                // shots climb, then settle - never the player's own aim
  if (P.recoil < 0.2) P.recoil = 0;
  if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) { P.reloadT = 0; finishReload(); } }
  if (P.meleeQueued) { P.meleeQueued = false; if (!dead) tryMelee(); }
  const w = WEAPONS[P.weapon];
  const automatic = w.auto && (P.weapon !== 2 || P.vkMode !== 'SEMI');
  const primaryFire = mouse.down || !!keys['Numpad0'] || touchInput.fire;
  P.ads = lerp(P.ads, ((mouse.rdown || touchInput.aim) && P.reloadT <= 0) ? 1 : 0, 1 - Math.pow(0.0005, dt));
  if (!dead && primaryFire && (automatic || P.fireT === 0)) {
    if (automatic) { if (P.fireT <= 0) tryFire(); }
    else if (!P.semiLock) { tryFire(); P.semiLock = true; }
  }
  if (!primaryFire) P.semiLock = false;
  if (dead) return;
  // pickups
  for (const k of PICKUPS) {
    if (k.dead) continue;
    // #109: xy proximity alone took a pickup while hovering above it. The window is 0.6 m rather
    // than a band because a jump peaks at 0.489 m (vz 3.0 against g 9.2, :325/:329) - jumping to
    // grab something still has to work - while feet a full unit above the pickup's floor do not.
    if (dist2(k.x, k.y, P.x, P.y) < 0.5 && Math.abs(P.z - floorAt(k.x, k.y)) < 0.6 &&
        (k.type !== 'health' || !healthPickupCovered(k))) takePickup(k);
  }
  // The open portal never advances the player by itself. Enter confirms from atExitPortal().
  // explored map: a nearby open cell is not visible through a solid column. Aim at the centre of
  // open floor, but at the near edge of a wall so its face can still be drawn when it is seen.
  const px0 = P.x | 0, py0 = P.y | 0;
  for (let y = py0 - 7; y <= py0 + 7; y++) for (let x = px0 - 7; x <= px0 + 7; x++) {
    if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
    if ((x - px0) * (x - px0) + (y - py0) * (y - py0) > 52) continue;
    const i = y * MW + x;
    if (explored[i]) continue;
    const solid = MAP.cell[i] !== 0;
    const tx = solid ? clamp(P.x, x, x + 1) : x + 0.5;
    const ty = solid ? clamp(P.y, y, y + 1) : y + 0.5;
    const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy);
    const hit = d < 1e-6 ? null : castRayDist(P.x, P.y, dx / d, dy / d, d);
    if (hit && hit.wall && hit.dist < d - 1e-6) continue;
    explored[i] = 1; S.revealed++;
  }
}
/* #1128: proximity is not reachability when a live prop occupies the pickup's cell. Solve the
   same prop boxes used by movement, shots and sight between the player and the kit. A player
   already inside a footprint can still collect after a mantle; a prop in the approach is cover. */
function healthPickupCovered(k) {
  const dx = k.x - P.x, dy = k.y - P.y, d = Math.hypot(dx, dy);
  if (d < 1e-4) return false;
  const oz = eyeH(), kz = floorAt(k.x, k.y) + 0.25;
  for (const p of PROPS) {
    if (!propSolid(p) || propOver(p, P.x, P.y, 0)) continue;
    const th = propRayT(p, P.x, P.y, dx / d, dy / d, oz, (kz - oz) / d);
    if (th > 0 && th < d) return true;
  }
  return false;
}
function takePickup(k) {
  k.dead = true;
  if (k.type === 'health') {
    // Save the kit unless the whole +25 refill fits. A partial top-up used to consume it while
    // the message promised +25, taking away the player's choice to spend it now or later.
    if (P.hp > 75) { k.dead = false; return; }
    P.hp = Math.min(100, P.hp + 25); killfeed('+25 HEALTH', '#7ee08a');
  } else if (k.type === 'armor') {
    // A kit is saved for later unless the whole 45 points fit. Partial top-ups used to consume it
    // while its message still promised +45, so the player could not tell what was actually gained.
    if (P.armor > 55) { k.dead = false; return; }
    P.armor = Math.min(100, P.armor + 45); killfeed('+45 ARMOR', '#7ad0ff');
  } else if (k.type === 'gren') {
    // #361: without this arm a grenade box dropped into the ammo branch and fed P.reserve, so the GL
    // counter - the only grenade economy a player can see - could never rise. Save the box unless
    // the whole +2 fits, so a partial top-up never spends the player's choice to save it for later.
    if (P.gren > GREN_CAP - GREN_RESTOCK) { k.dead = false; return; }
    P.gren += GREN_RESTOCK;
    killfeed('+' + GREN_RESTOCK + ' GRENADES', '#c8e05a');
  } else {
    // #1127: a box is for the weapon in hand, not a campaign-wide reserve refill.
    const i = P.weapon, w = WEAPONS[i], room = w.cap - P.reserve[i];
    if (room <= 0) { k.dead = false; return; }     // full equipped weapon: leave the box for later
    const add = Math.min(room, Math.ceil(w.cap * 0.16));
    P.reserve[i] += add;
    killfeed('+' + add + ' ' + w.name + ' AMMO', '#ffd27a');
  }
  SND.pickup(k.type);
  burstParts(k.x, k.y, 0.5, 8, 1.4, k.type === 'armor' ? '#7ad0ff' : '#ffe0a0', 0.4, 0.06, true, 1);
}

/* ---------------- enemy AI ---------------- */
function alertEnemies(x, y, r, report) {
  for (const e of ENEMIES) {
    if (e.state === 'dead' || e.alert) continue;
    // `report` is the wake probability for a shot fired here. It used to be multiplied
    // by 3, and the only call site passed 0.35 - i.e. 1.05, so every sleeping enemy in
    // radius woke on every shot and the parameter was decoration.
    if (Math.hypot(e.x - x, e.y - y) < r && (!report || Math.random() < report)) {
      e.alert = true; e.state = 'chase';
      // #358: a body woken by a noise has to go and look. lx/ly are seeded to the body's SPAWN seat,
      // so without this stamp the woken body investigates where it has always stood.
      e.lx = x; e.ly = y; e.loseT = Math.max(e.loseT || 0, PACK_SEARCH); e.search = PACK_SEARCH;
      if (Math.random() < 0.5) SND.growl(e.kind, panOf(e));
    }
  }
}
function panOf(e) {
  const a = Math.atan2(e.y - P.y, e.x - P.x) - P.ang;
  return Math.sin(a);
}
function bodyAlt(e) { return e.air ? e.z : floorAt(e.x, e.y); }
/* #830: a body takes a drop. A body had NO altitude state - `makeEnemy` carried x,y,vx,vy and every
   consumer sampled `floorAt(e.x, e.y)` - so the instant a body's own column said a different floor its
   altitude WAS that floor. Walked east off a 1 m rim with the shipped crossing rule, one grunt moved
   its drawn altitude 1.00 -> 0.00 with 0 airborne frames and a 1.000 m one-frame change: the same
   construction walked by the player is a 1 m fall of several airborne frames at g = 9.2 (#634). This
   is that mechanism for bodies, and nothing else: the crossing rules (`canEnter`, the stored kind
   #633) still decide WHERE a body may go, and this file changes only what happens after a crossing
   the rules already allowed. `bodyAlt` answers `floorAt` while a body is settled, which is the #98
   convention every consumer already assumes, so a body that never meets a drop - every body on the
   flat levels - renders and is hit exactly where it was before this field existed. */
const BODY_GRAV = 9.2;                      // the same g the player's airborne branch integrates (:542)
function updateBodyZ(e, dt) {
  const gz = floorAt(e.x, e.y);
  if (e.air) {
    e.vz -= BODY_GRAV * dt;
    e.z += e.vz * dt;
    if (e.z <= gz) {                        // the band it fell onto: no bounce, no sink, no hover
      const imp = -e.vz;
      e.z = gz; e.vz = 0; e.air = false;
      bodyLanding(e, imp);
    }
    return;
  }
  /* Settled. A floor more than one step below the feet is not support - the same threshold, and the
     same tolerance, the player's airborne test uses (:540), and the same question asked of the LEVEL
     rather than re-solved: a stair tread, a ladder and an authored ramp are EK_STEP at both ends, so a
     body walked down a staircase walks it, exactly as a player does. */
  if (gz < e.z - STEP_Z - STEP_EPS && !steppedDownInto(e.x, e.y, e.z)) { e.air = true; e.vz = 0; }
  else e.z = gz;                            // at rest a body's altitude IS its band's floor, to the bit
}
/* The foot-down a body's landing takes: dust off the deck it arrived on and a kick on the camera
   scaled by the IMPACT and by how far the body is, so a body landing across the room is a puff and a
   body landing under the eye is a thud. No bounce and no damage: fall damage is the player's (#634),
   and the puff is RANDOM-FREE like corpseLand's, so a drop cannot re-roll anything. */
function bodyLanding(e, imp) {
  const d = Math.hypot(e.x - P.x, e.y - P.y);
  if (imp < 0.6 || isSolid(e.x, e.y)) return;
  for (let i = 0; i < 5; i++) {              // the puff creeps outward along the deck it landed on
    const th = e.ang + Math.PI + (i - 2) * 0.6;
    addPart(e.x, e.y, bodyAlt(e) + 0.04, Math.cos(th) * 0.38, Math.sin(th) * 0.38, 0.22,
      0.45 + i * 0.04, '#9a8f7e', 0.045, false);
  }
  if (d < 15 && !P.deadT)
    SND.burst(0.07, e.kind === 'brute' ? 80 : 130, 55, 1.1,
      Math.min(0.09, imp * 0.016) * e.scale / (1 + d * 0.2), 'lowpass', panOf(e) * 0.5);
  if (d < 9 && !P.deadT) S.shake += Math.min(0.45, imp * 0.09) * (1 - d / 9);
}
function updateEnemies(dt) {
  for (const e of ENEMIES) {
    e.ph += dt;
    if (e.flashT > 0) e.flashT -= dt;
    if (e.stagger > 0) e.stagger -= dt;
    if (e.state === 'dead') {
      const wasT = e.dieT;
      e.dieT += dt;
      /* #688: the topple ENDING is an event on the deck, not the end of the picture. The torso
         arriving kicks dust off the surface it lands on and leaves a scuff, which is the last thing
         in the frame that is still moving while the body itself slides the rest of the way down. */
      if (!e.landT && wasT < CORPSE.land && e.dieT >= CORPSE.land) corpseLand(e);
      e.vx *= 0.8; e.vy *= 0.8; tryMove(e, e.vx * dt, e.vy * dt, e.r * 0.6); updateBodyZ(e, dt); continue;
    }
    const dx = P.x - e.x, dy = P.y - e.y, d = Math.hypot(dx, dy) || 1e-4;
    /* #118: the ray is the enemy's EYE to the player's, not a line drawn on the floor plan - see losZ -
       and #830 put that eye at the body's own altitude, which is right for a body STANDING on a band.
       It is wrong for one in mid-air: falling through a lip lifts the eye into the opening it is
       passing, and the ray then clears the slab that hides the player from both the deck above and the
       deck below (measured at L0: eye at the falling altitude sees, eye on either settled band does
       not). That re-seats `lx,ly` on the player mid-drop and resets loseT, which is the search
       persistence #358 bought being given back - the `sight` row closed 1.42 m of a 5 m gap against
       main's 4.62. So sight is taken from a SURFACE: a body with nothing under its feet does not get a
       new look at you, it keeps walking to where it last saw you and sees you when it lands. The other
       three #830 consumers (hit volume, muzzle, melee) still read `bodyAlt`, because those are about
       where the body IS, not about what it can see. */
    const px = playerEyeX(), py = playerEyeY(), sightD = Math.hypot(px - e.x, py - e.y);
    /* A shot-created dark pool is a route, not just a darker picture. Naturally dark lanes and
       cells still lit by another lamp keep their existing acquisition rules; noise and cover are unchanged.
       The carried light is the deliberate exception: on, it exposes the player even in that pool. */
    const see = !e.air && sightD < e.type.sight && (!inDousedPool(px, py) || P.flashlight) &&
      losZ(e.x, e.y, bodyAlt(e) + e.scale * 0.62, px, py, eyeH()) && P.deadT === 0;
    if (see) { e.alert = true; e.lx = P.x; e.ly = P.y; e.loseT = 1.6; }
    else if (e.alert) {
      e.loseT -= dt;
      // #358: losing line of sight used to end the fight on a 1.6 s timer, dropping the body back to
      // the idle branch (which fidgets in place) while still holding the seat it last saw you at.
      // Now it walks that seat and looks around before giving up.
      if (e.loseT <= 0) {
        if (Math.hypot(e.lx - e.x, e.ly - e.y) > 1.1) { e.loseT = 0.5; e.search = PACK_SEARCH; }
        else if ((e.search -= dt) <= 0) { e.alert = false; e.search = 0; }
      }
    }
    if (e.alert && e.state === 'sleep') { e.state = 'chase'; SND.growl(e.kind, panOf(e)); }
    e.cd -= dt;
    if (e.atkT > 0) {
      e.atkT -= dt;
      if (e.atkT <= 0) {
        const t = e.type;
        if (e.atkMode === 'range') {
          const sp = t.proj, a = Math.atan2(P.y - e.y, P.x - e.x);
          // #116: the body's height is a HEIGHT ABOVE ITS FEET, the same way the hitscan window reads
          // it (ez + 0.02 .. ez + scale, above) and the same way the draw list does. On its own it is an
          // absolute z of 0.63 for a grunt, and the orb's floor is the band (#98), so on any band at or
          // above that the shot was born under its own floor and popOrb ran in the frame it was pushed.
          PROJ.push({ kind: 'orb', x: e.x, y: e.y, z: bodyAlt(e) + e.scale * 0.62, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 0.35, t: 4.5, tex: PROP.orb[0], scale: 0.42, dmg: t.projDmg, src: e });
          SND.enemyShot(panOf(e));
        } else {
          const dd = Math.hypot(P.x - e.x, P.y - e.y);
          /* The swing lands ~0.35 s after the wind-up, and the wind-up's `see` (losZ) is stale by
             then, so a player who dropped to the band below during the wind-up was damaged THROUGH
             the slab: this test had no z in it at all. Ask the same solver the wind-up used, at TORSO
             heights rather than eye heights - a body and a player one quantum apart (the auto-step
             edge) keep their melee, because a torso-to-torso ray passes over a 0.25 riser, while a
             full band between them is a floor plane the ray crosses. The 2-D `los` stays as the cheap
             first test, so a wall in front of the body still costs one call, not a plane march. */
          const ezM = bodyAlt(e) + e.scale * 0.5, pzM = floorAt(P.x, P.y) + 0.55;
          if (dd < t.reach * 1.25 && los(e.x, e.y, P.x, P.y) && losZ(e.x, e.y, ezM, P.x, P.y, pzM))
            damagePlayer(t.melee * (1 + S.level * LVL_RAMP), Math.atan2(e.y - P.y, e.x - P.x));
        }
        e.cd = t.cd * (0.75 + Math.random() * 0.6) / (1 + S.level * LVL_RAMP);   // #358: harder to trade with, not just faster
      }
      // winding up and driving through the swing shifts the whole body forward
      const pr = 1 - clamp(e.atkT / e.type.wind, 0, 1);
      e.lean = damp(e.lean, -0.07 + 0.30 * Math.sin(Math.PI * pr), 9, dt);
      e.stepPhase += dt * 0.22;
      e.movingAmt = 0.12;
      if (pr > 0.5 && e.atkMode === 'melee' && d > e.type.reach * 0.6) {
        tryMove(e, (dx / d) * e.type.spd * 0.55 * dt, (dy / d) * e.type.spd * 0.55 * dt, e.r * 0.72);
        updateBodyZ(e, dt);
        e.svx = damp(e.svx, (dx / d) * e.type.spd * 0.55, 8, dt);
        e.svy = damp(e.svy, (dy / d) * e.type.spd * 0.55, 8, dt);
      }
      continue;
    }
    // movement
    let tx = e.alert ? (see ? P.x : e.lx) : e.x, ty = e.alert ? (see ? P.y : e.ly) : e.y;
    let speed = e.type.spd * (1 + S.level * 0.05) * (e.stagger > 0 ? 0.35 : 1);
    let mvx = 0, mvy = 0;
    if (e.alert) {
      const tdx = tx - e.x, tdy = ty - e.y, td = Math.hypot(tdx, tdy) || 1e-4;
      mvx = tdx / td; mvy = tdy / td;
      const wantStop = see ? Math.max(0.9, e.type.reach * 0.72) : 0.15;
      if (td < wantStop && see) { mvx = -mvx * 0.2; mvy = -mvy * 0.2; }
      else if (td < 0.4) { const nx2 = -mvy, ny2 = mvx; mvx = nx2; mvy = ny2; }   // orbit instead of piling up
      // attack decision
      if (e.cd <= 0 && see && !e.atkT) {
        const canRange = e.type.proj > 0 && d > 2.4 && d < 13;
        if (d < e.type.reach || (canRange && Math.random() < 0.6)) {
          e.atkT = e.type.wind; e.atkMode = (d < e.type.reach ? 'melee' : 'range');
          if (e.atkMode === 'melee' || Math.random() < 0.6) SND.growl(e.kind, panOf(e));
        } else if (canRange) { e.atkT = e.type.wind * 1.2; e.atkMode = 'range'; }
      }
    } else {
      e.stepPhase += dt * 0.06;                 // breathing weight shift, not a slowed walk
      // idle bodies glance around instead of locking to one heading
      e.fidgetT = (e.fidgetT || 0) - dt;
      if (e.fidgetT <= 0) {
        e.fidgetT = 2.2 + Math.random() * 4;
        e.fidgetTo = e.ang + (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 1.3);
      }
      turnTo(e, e.fidgetTo, 1.0, dt);
      e.lean = damp(e.lean, Math.sin(e.ph * 0.7) * 0.02, 3, dt);
    }
    // separation
    for (const o of ENEMIES) {
      if (o === e || o.state === 'dead') continue;
      const sx = e.x - o.x, sy = e.y - o.y, sd = sx * sx + sy * sy, rr = (e.r + o.r) * 0.9;
      if (sd < rr * rr && sd > 1e-6) { const l = Math.sqrt(sd); mvx += (sx / l) * 0.9; mvy += (sy / l) * 0.9; }
    }
    const ml = Math.hypot(mvx, mvy);
    if (ml > 1e-4) { mvx /= ml; mvy /= ml; }
    // side-step when blocked
    e.sideT -= dt;
    const px2 = e.x + mvx * (e.r + 0.22), py2 = e.y + mvy * (e.r + 0.22);
    if (isSolid(px2, py2)) {
      e.stuck += dt;
      if (e.sideT <= 0) { e.side = Math.random() < 0.5 ? 1 : -1; e.sideT = 0.5 + Math.random() * 0.5; }
      const nx = -mvy * e.side, ny = mvx * e.side;
      mvx = mvx * 0.35 + nx; mvy = mvy * 0.35 + ny;
    } else e.stuck = 0;
    const before = { x: e.x, y: e.y };
    // velocity is a damped state now, so starts and stops ramp instead of snapping
    const acc = e.kind === 'hound' ? 9.5 : e.kind === 'brute' ? 4.2 : 6.5;
    e.svx = damp(e.svx, mvx * speed, acc, dt);
    e.svy = damp(e.svy, mvy * speed, acc, dt);
    const stag = e.stagger > 0 ? e.stagger / 0.26 : 0;              // shot shove, decaying
    if (stag > 0) { e.svx += e.stgx * stag * stag; e.svy += e.stgy * stag * stag; }
    tryMove(e, (e.svx + e.vx) * dt, (e.svy + e.vy) * dt, e.r * 0.72);
    updateBodyZ(e, dt);
    e.vx *= Math.pow(0.02, dt); e.vy *= Math.pow(0.02, dt);
    const moved = Math.hypot(e.x - before.x, e.y - before.y);
    const spd = moved / (dt + 1e-6);
    e.movingAmt = Math.min(1, spd / (e.type.spd + 1e-6));
    // gait phase advances with distance travelled, so a planted foot stays planted
    const gait = e.type.gait, wasFoot = (e.stepPhase * gait) | 0;
    e.stepPhase += moved / e.type.stride;
    if ((e.stepPhase * gait) | 0 !== wasFoot && spd > 0.35) footfall(e, spd);
    e.anim = e.stepPhase;
    // facing turns at a species-specific rate; lean follows the turn error
    let turnErr = 0;
    if (spd > 0.25) {
      const want = Math.atan2(mvy, mvx);
      turnErr = turnTo(e, want, (e.kind === 'hound' ? 7.5 : e.kind === 'brute' ? 3.4 : 5.2), dt);
    }
    e.lean = damp(e.lean, clamp(turnErr * 0.55, -0.2, 0.2) * Math.min(1, spd / e.type.spd) + stag * 0.14, 7, dt);
  }
}

/* ---------------- projectiles & pickups ---------------- */
function updateProjectiles(dt) {
  for (let i = PROJ.length - 1; i >= 0; i--) {
    const p = PROJ[i];
    p.t -= dt;
    p.vz -= (p.kind === 'gren' ? 6.4 : 0.9) * dt;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt, nz = p.z + p.vz * dt;
    /* #1125: an enemy round is a ray too. Ask the same live prop box as hitscan and losZ before
       moving it, so a live crate or barrel stops the orb at its near face. Grenades keep their own
       bounce rules, and a burnt barrel is no longer solid through propSolid. */
    if (p.kind === 'orb') {
      const hs = Math.hypot(p.vx, p.vy);
      if (hs > 1e-9) {
        const dx = p.vx / hs, dy = p.vy / hs, tanP = p.vz / hs;
        const step = hs * dt;
        let hitT = Infinity;
        for (const prop of PROPS) {
          if (!propSolid(prop)) continue;
          const th = propRayT(prop, p.x, p.y, dx, dy, p.z, tanP);
          if (th > 0 && th <= step && th < hitT) hitT = th;
        }
        if (hitT < Infinity) {
          p.x += dx * hitT; p.y += dy * hitT; p.z += tanP * hitT;
          popOrb(p); PROJ.splice(i, 1); continue;
        }
      }
    }
    /* #953 THE ARC OBEYS THE EDGE. This test was `isSolid(nx, ny)` - two dimensions, and a raised band is
       not solid - so a grenade crossed the boundary the frame paints as a face, the eye and the round and
       the feet all refuse, and its z then snapped to the deck column's floor plane (measured on the
       deploy, SECTOR 4, cells 7,17 -> 8,17 at a 1.00 m riser: 7.97,-0.63 -> 8.03,+0.08 while a round
       aimed along the same line stops at t 0.80). `edgeStop` asks the SAME stored kind canEnter and
       bandExitT ask, so one edge answers one way to all five consumers; a body already above the higher
       lip still goes over it, which is the rule the shot's kind-2 stop already applies. Flat and even:
       every boundary EK_ROOM, so this arm never fires and the track is byte-for-byte the old one. */
    if (isSolid(nx, ny) || edgeStop(p.x, p.y, nx, ny, p.z)) {
      if (p.kind === 'gren') { p.vx *= -0.45; p.vy *= -0.45; p.vz += 1.2; burstParts(p.x, p.y, p.z, 3, 1.2, '#ffd08a', 0.2, 0.04, true, 0.6); }
      else { popOrb(p); PROJ.splice(i, 1); continue; }
    } else { p.x = nx; p.y = ny; }
    p.z += p.vz * dt;
    // #98: an orb's floor was the literal 0.08, so on a raised band it sank through the floor it
    // should pop on and went on travelling underneath it - the VERT lane's last reporting row. The
    // grenade bounce keeps its own arithmetic; only the plane it lands on moved.
    const pfl = floorAt(p.x, p.y) + 0.08;
    if (p.z < pfl) { p.z = pfl; if (p.kind === 'gren') { p.vz *= -0.42; p.vx *= 0.72; p.vy *= 0.72; if (Math.abs(p.vz) < 0.4) p.vz = 0; } else { popOrb(p); PROJ.splice(i, 1); continue; } }
    // #148: the wall test above is isSolid(nx, ny) - two dimensions - so a shot angled up a stairwell or
    // over a pit lip sailed through the ceiling plane and kept travelling above the room it should have
    // stopped in (measured: an orb launched in a one-unit room reached z 4.771 with the ceiling at 1.000).
    // ceilAt is the underside of the floor above, which is the plane that stops it. Orbs pop there; a
    // grenade bounces back down into the room it was thrown in.
    const pce = ceilAt(p.x, p.y);
    if (p.z > pce) {
      p.z = pce - 0.02;
      if (p.kind === 'gren') { p.vz = -Math.abs(p.vz) * 0.35; burstParts(p.x, p.y, p.z, 3, 1.0, '#ffd08a', 0.3, 0.06); }
      else { addPart(p.x, p.y, p.z, 0, 0, -0.4, 0.22, '#9cff6a', 0.06, true); popOrb(p); PROJ.splice(i, 1); continue; }
    }
    if (p.kind === 'gren') {
      p.trail = (p.trail || 0) + dt;
      if (p.trail > 0.03) { p.trail = 0; addPart(p.x, p.y, p.z, rnd(0.3), rnd(0.3), 0.2, 0.5, '#ffdd88', 0.05, true); }
      if (p.t <= 0) {
        explode(p.x, p.y, p.z, 3.4, 95, 42, true);
        // A grenade can draw unaware hostiles to its blast instead of the player. Run after the
        // blast's damage and propagation so close hits keep their existing behavior; barrels do not cue here.
        alertEnemies(p.x, p.y, 9, 1);
        PROJ.splice(i, 1); continue;
      }
    } else {
      addPart(p.x, p.y, p.z, rnd(0.4), rnd(0.4), 0, 0.22, '#9cff6a', 0.06, true);
      // hit player?
      const dd = Math.hypot(P.x - p.x, P.y - p.y);
      // #98: the lower bound was the DATUM, so an orb rolling along a floor a metre BELOW a player on
      // a raised band registered as a hit at their legs. The window is the body now: feet plus a
      // crouch allowance up to playerTop(), which already carries P.z.
      const inZ = p.z > P.z + (P.crouch ? 0.16 : 0.02) && p.z < playerTop();
      if (!p.deflected && dd < 0.45 && inZ && P.deadT === 0) {
        damagePlayer(p.dmg * (1 + S.level * LVL_RAMP), Math.atan2(p.y - P.y, p.x - P.x));   // #358 ramp
        burstParts(p.x, p.y, p.z, 12, 2.2, '#b6ff7a', 0.4, 0.08, true, 1);
        SND.enemyShot(0); PROJ.splice(i, 1); continue;
      }
      if (p.t <= 0) { PROJ.splice(i, 1); continue; }
    }
  }
}
function popOrb(p) {
  burstParts(p.x, p.y, p.z, 8, 1.8, '#a8ff7a', 0.3, 0.07, true, 0.8);
  // no z: the pop is on the band of the cell it pops in - the splatLight default (#203)
  const L = { x: p.x, y: p.y, r: 3.2, str: 0.5, fade: 0.2, col: [150, 255, 110] };
  L.lit = L.str; splatLight(L, L.str); LIGHTS.push(L);
}
function updateProps(dt) {
  for (const p of PROPS) {
    if (p.boom !== undefined && p.boom > 0) {
      p.boom -= dt;
      if (p.boom <= 0) { p.boom = undefined; explode(p.x, p.y, 0.55, 3.2, 88, 40); }
    }
  }
  // transient lights re-splat their delta as they fade, then drop out
  for (let i = LIGHTS.length - 1; i >= 0; i--) {
    const L = LIGHTS[i];
    if (L.fade === undefined) continue;
    L.str = Math.max(0, L.str - dt * 3);
    L.fade -= dt;
    splatLight(L, L.str - L.lit);
    L.lit = L.str;
    MAP.tintDirty = true;
    if (L.fade <= 0) LIGHTS.splice(i, 1);
  }
}
function updatePickups(dt) { for (const k of PICKUPS) k.bob += dt * 2.4; }
function updateLights() { if (MAP.tintDirty) buildTint(); }

/* ---------------- helpers ---------------- */
/* shortest-path turn toward a heading, capped at rate rad/s; returns the signed error */
function turnTo(e, want, rate, dt) {
  let d = want - e.ang;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  const step = clamp(d, -rate * dt, rate * dt);
  e.ang += step;
  if (e.ang > Math.PI) e.ang -= TAU; else if (e.ang < -Math.PI) e.ang += TAU;
  return d;
}
/* one foot reaching the ground: sound, dust, scuff particles */
function footfall(e, spd) {
  const d = Math.hypot(e.x - P.x, e.y - P.y);
  if (d < 15 && !P.deadT) {
    const w = e.kind === 'brute' ? 1.7 : e.kind === 'hound' ? 0.5 : 1;
    SND.burst(0.05, e.kind === 'hound' ? 520 : e.kind === 'brute' ? 210 : 340, 150, 1.1,
      0.05 * w / (1 + d * 0.22), 'lowpass', panOf(e) * 0.6);
  }
  if (++e.footC % 2 === 0 && spd > 0.9) {
    addGroundSplat(e.x, e.y, e.kind === 'hound' ? 0.1 : e.kind === 'brute' ? 0.2 : 0.14, 'dust');
    if (spd > 2.2) addPart(e.x, e.y, 0.04, rnd(0.24) - 0.12, rnd(0.24) - 0.12, 0.14, 0.5, '#9a8f7e', 0.045, false);
  }
}
function enemiesLeft() { let n = 0; for (const e of ENEMIES) if (e.state !== 'dead') n++; return n; }
/* The sound and the dust of a body arriving on the deck (#688). Deliberately RANDOM-FREE: the scuff
   is placed from the death heading rather than from a Math.random draw, so stepping a corpse to a
   given dieT answers with the same frame twice and no draw enters the seed stream (the trap at the
   top of this file: makeEnemy runs inside genLevel, and a draw there rewrites every level). */
function corpseLand(e) {
  e.landT = 1;
  const a = e.dieAng === undefined ? e.ang : e.dieAng;
  const hx = e.x + Math.cos(a) * e.scale * 0.38, hy = e.y + Math.sin(a) * e.scale * 0.38;
  if (isSolid(hx, hy)) return;
  addGroundSplat(hx, hy, e.scale * 0.20, 'dust');
  for (let i = 0; i < 7; i++) {                       // the puff creeps outward along the deck
    const th = a + Math.PI + (i - 3) * 0.5;
    addPart(hx, hy, floorAt(hx, hy) + 0.05, Math.cos(th) * 0.42, Math.sin(th) * 0.42, 0.26,
      0.5 + i * 0.05, '#9a8f7e', 0.05, false);
  }
  const d = Math.hypot(e.x - P.x, e.y - P.y);
  if (d < 14 && !P.deadT)
    SND.burst(0.09, e.kind === 'brute' ? 95 : 150, 60, 1.15,
      0.07 * e.scale / (1 + d * 0.22), 'lowpass', panOf(e) * 0.5);
}

function enemyFrame(e) {
  const F = ENEMY[e.kind];
  if (e.state === 'dead') {
    const i = clamp((e.dieT / 0.5 * F.die.length) | 0, 0, F.die.length - 1);
    /* #688: no fade, at any time. The mesh path really does blend (`ALPHA = o.alpha`,
       js/13_mesh.js), so that ramp was a real ghost, not a nominal one. */
    return { tex: F.die[i], alpha: 1, flash: false };
  }
  if (e.atkT > 0) {
    const pr = 1 - clamp(e.atkT / e.type.wind, 0, 1);
    return { tex: F.atk[clamp((pr * F.atk.length) | 0, 0, F.atk.length - 1)], alpha: 1, flash: e.flashT > 0 };
  }
  const i = ((e.anim % 1) * F.walk.length) | 0;
  return { tex: F.walk[clamp(i, 0, F.walk.length - 1)], alpha: 1, flash: e.flashT > 0 };
}
