'use strict';
/* ==================================================================
   50_ui_input.js — menus, input, main loop
   ================================================================== */
const $ = id => document.getElementById(id);
const OVS = ['menu', 'pause', 'dead', 'win'];
let grenadeAim = false;
let abandonHold = 0;
let abandonLatch = false;
let lastTouchAt = 0;
function clearLean() {
  P.lean = 0;
  keys['KeyZ'] = false;
  keys['KeyV'] = false;
}
function show(id) { OVS.forEach(m => $(m).classList.toggle('show', m === id)); syncTouchControls(); }
function hideOv() { OVS.forEach(m => $(m).classList.remove('show')); syncTouchControls(); }

function setDiff(i) {
  S.diff = i;
  ['d0', 'd1', 'd2'].forEach((id, k) => $(id).classList.toggle('on', k === i));
  $('dname').textContent = DIFFS[i].name;
  SND.ui(600 + i * 120);
}

function setLoadout(i) {
  S.loadout = i;
  ['l0', 'l1', 'l2'].forEach((id, k) => $(id).classList.toggle('on', k === i));
  $('lname').textContent = ['All weapons', 'Breach', 'Precision'][i];
  SND.ui(600 + i * 120);
}

function resetRun() {
  clearLean();
  resetTouchInput();
  P.flashlight = false;
  removeFlashlightLight();
  S.returnMark = null;
  S.returnTrip = null;
  S.continueAvailable = false;
  P.hp = 100; P.armor = 0; P.armorPolicy = 'AUTO'; P.bankedKit = false; P.mag = WEAPONS.map(w => w.mag); P.reserve = WEAPONS.map(w => w.cap); P.gren = 4;
  P.carried = S.loadout === 1 ? [0, 1] : S.loadout === 2 ? [0, 2] : [0, 1, 2];
  P.weapon = 0; P.vkMode = 'AUTO'; P.semiLock = false; P.vx = P.vy = 0; P.pitch = 0; P.deadT = 0; P.reloadT = 0; P.reloadPartial = false; P.fireT = 0; P.swapT = 0; P.swapFrom = -1; P.meleeQueued = false; P.shoveQueued = false;
  P.ads = 0; P.crouch = 0; P.sprint = 0; P.stamina = 1; P.sprintLocked = false;
  P.z = floorAt(P.x, P.y); P.vz = 0; P.air = false; P.hurtT = 0; P.kick = 0; P.recoil = 0;
  P.landT = -1; P.landV = 0; P.dzV = 0;         // no carried-over knee from the last run's last landing (#634)
  P.riseLag = 0; P.riseV = 0;                   // and no half-climbed tread from the last run either (#765)
  P.kills = P.shots = P.hits = P.dmg = 0;
  S.runT = 0; feed.length = 0; PARTS.length = 0; PROJ.length = 0;
  grenadeAim = false;
  abandonHold = 0; abandonLatch = false;
  S.flash = 0; S.shake = 0; S.dmgDirT = 0;
}

/* A sector snapshot owns its grids and array structure. Entity objects stay with
   their snapshot while another sector is active; player resources stay live. */
function copySectorMap(map) {
  const copy = {};
  for (const k of Object.keys(map)) {
    const v = map[k];
    copy[k] = v && v.buffer && typeof v.slice === 'function' ? v.slice() :
      (Array.isArray(v) ? v.slice() : v);
  }
  return copy;
}
function copySectorGrid(grid) { return grid.map(row => row ? row.slice() : row); }
function captureSectorState() {
  // A snapshot owns a clean field, not a second baked copy of the carried light.
  const flashlight = P.flashlight;
  removeFlashlightLight();
  if (MAP.tintDirty) buildTint();
  const snap = {
    level: S.level, map: copySectorMap(MAP), mw: MW, mh: MH,
    lights: LIGHTS.slice(), props: PROPS.slice(), pickups: PICKUPS.slice(),
    enemies: ENEMIES.slice(), proj: PROJ.slice(), parts: PARTS.slice(),
    decals: DECALS.slice(), decalGrid: copySectorGrid(DECAL_GRID), decalMask: DECAL_MASK.slice(),
    decor: DECOR.slice(), decorGrid: copySectorGrid(DECOR_GRID), decorMask: DECOR_MASK.slice(),
    exitX, exitY, explored: explored.slice(), bfsDist: bfsDist ? bfsDist.slice() : bfsDist,
    fog: FOGC.slice(), exitOpen: S.exitOpen, revealed: S.revealed,
    returnMark: S.returnMark ? { x: S.returnMark.x, y: S.returnMark.y } : null,
    player: { x: P.x, y: P.y, ang: P.ang, pitch: P.pitch, flashlight }
  };
  if (flashlight) {
    syncFlashlight();
    if (MAP.tintDirty) buildTint();
  }
  return snap;
}
function restoreSectorState(snap) {
  removeFlashlightLight();
  MAP = copySectorMap(snap.map); MW = snap.mw; MH = snap.mh;
  LIGHTS = snap.lights.slice(); PROPS = snap.props.slice(); PICKUPS = snap.pickups.slice();
  ENEMIES = snap.enemies.slice(); PROJ = snap.proj.slice(); PARTS = snap.parts.slice();
  DECALS = snap.decals.slice(); DECAL_GRID = copySectorGrid(snap.decalGrid); DECAL_MASK = snap.decalMask.slice();
  DECOR = snap.decor.slice(); DECOR_GRID = copySectorGrid(snap.decorGrid); DECOR_MASK = snap.decorMask.slice();
  exitX = snap.exitX; exitY = snap.exitY;
  explored = snap.explored.slice(); bfsDist = snap.bfsDist ? snap.bfsDist.slice() : snap.bfsDist;
  FOGC = snap.fog.slice();
  S.level = snap.level; S.exitOpen = snap.exitOpen; S.revealed = snap.revealed;
  S.returnMark = snap.returnMark ? { x: snap.returnMark.x, y: snap.returnMark.y } : null;
  P.x = snap.player.x; P.y = snap.player.y; P.ang = snap.player.ang; P.pitch = snap.player.pitch;
  P.flashlight = snap.player.flashlight === true;
  P.z = floorAt(P.x, P.y); P.vx = P.vy = P.vz = 0; P.air = false;
  P.deadT = 0; P.reloadT = 0; P.reloadPartial = false; P.fireT = 0;
  P.swapT = 0; P.swapFrom = -1; P.meleeQueued = false; P.shoveQueued = false;
  P.landT = -1; P.landV = 0; P.dzV = 0; P.riseLag = 0; P.riseV = 0;
  clearLean(); S.dmgDirT = 0;
  syncFlashlight();
  if (MAP.tintDirty) buildTint();
}
function startLevel(i, fresh) {
  removeFlashlightLight();
  S.level = i;
  S.returnMark = null;
  S.returnTrip = null;
  S.exitOpen = false; S.dmgDirT = 0; PARTS.length = 0; PROJ.length = 0;
  genLevel(i);
  clearLean();
  P.deadT = 0; P.pitch = 0; P.recoil = 0; P.meleeQueued = false; P.shoveQueued = false;
  if (fresh) resetRun();
  // The grid is only final when genLevel returns, and the non-fresh paths (next level, retry, again)
  // run no resetRun at all, so the feet are seated here rather than wherever a generator happened to
  // leave them: P.z is the feet's altitude, resting exactly on floorAt, with no fall carried in.
  P.z = floorAt(P.x, P.y); P.vz = 0; P.air = false;
  P.landT = -1; P.landV = 0; P.dzV = 0;         // and the eye's knee is resting, same reason (#634)
  P.riseLag = 0; P.riseV = 0;                   // the eye's climb is resting too (#765)
  syncFlashlight();
  if (MAP.tintDirty) buildTint();
  banner('SECTOR ' + (i + 1) + ' · ' + LEVELS[i].name, 3.4);
  if (enemiesLeft() === 0) openExit();
}
function nextLevel(bankRecovery = false) {
  if (S.returnTrip && S.returnTrip.phase === 'previous') {
    const next = S.returnTrip.next;
    if (next) {
      restoreSectorState(next);
      S.returnTrip = null;
      banner('SECTOR ' + (S.level + 1) + ' RESTORED · NO EXTRA RECOVERY', 3.4);
      SND.portal(); S.flash = 0.6; S.flashCol = [140, 230, 255];
    }
    return;
  }
  if (S.level + 1 >= LEVELS.length) {
    S.returnTrip = null;
    S.continueAvailable = false; updateContinueButton();
    S.mode = 'win'; document.exitPointerLock && document.exitPointerLock();
    $('winStat').textContent = statsText();
    show('win'); SND.fanfare(true); return;
  }
  const previous = captureSectorState(), fromLevel = S.level;
  P.reloadT = 0; P.reloadPartial = false;
  if (bankRecovery) P.bankedKit = true;
  startLevel(S.level + 1, false);
  if (!bankRecovery) P.hp = Math.min(100, P.hp + 15);
  S.returnTrip = { previous, next: null, phase: 'next', fromLevel, toLevel: S.level, arrivalX: P.x, arrivalY: P.y };
  SND.portal(); S.flash = 0.6; S.flashCol = [140, 230, 255];
}
/* Early abandonment is deliberately separate from nextLevel(): it keeps the sector transition
   bookkeeping, but never grants the clear recovery or banks a field kit. */
function abandonLevel() {
  if (S.returnTrip && S.returnTrip.phase === 'previous') return;
  if (S.level + 1 >= LEVELS.length) {
    S.returnTrip = null;
    S.continueAvailable = false; updateContinueButton();
    S.mode = 'win'; document.exitPointerLock && document.exitPointerLock();
    $('winStat').textContent = statsText();
    show('win'); SND.fanfare(true); return;
  }
  const previous = captureSectorState(), fromLevel = S.level;
  P.reloadT = 0; P.reloadPartial = false;
  startLevel(S.level + 1, false);
  S.returnTrip = { previous, next: null, phase: 'next', fromLevel, toLevel: S.level, arrivalX: P.x, arrivalY: P.y };
  SND.portal(); S.flash = 0.6; S.flashCol = [140, 230, 255];
}
function convertPortalAmmo() {
  if (!atExitPortal()) {
    killfeed('OPEN PORTAL REQUIRED · AMMO TRADE', '#ffb04a');
    return;
  }
  const cost = 12, weapon = P.weapon;
  if (P.reserve[weapon] < cost) {
    killfeed('INSUFFICIENT AMMO · NEED ' + cost + ' ' + WEAPONS[weapon].name + ' RESERVE ROUNDS', '#ffb04a');
    return;
  }
  if (P.gren >= GREN_CAP) {
    killfeed('GRENADE POUCH FULL · MAX ' + GREN_CAP, '#ffb04a');
    return;
  }
  P.reserve[weapon] -= cost;
  P.gren++;
  killfeed('-' + cost + ' ' + WEAPONS[weapon].name + ' AMMO · +1 GRENADE', '#c8e05a');
}
function convertPortalHealthAmmo() {
  if (!atExitPortal()) {
    killfeed('OPEN PORTAL REQUIRED · HEALTH FOR AMMO', '#ffb04a');
    return;
  }
  const cost = 15, amount = 12, weapon = P.weapon;
  if (P.hp <= cost) {
    killfeed('INSUFFICIENT HP · NEED MORE THAN 15 HP TO TRADE', '#ffb04a');
    return;
  }
  if (P.reserve[weapon] + amount > WEAPONS[weapon].cap) {
    killfeed('RESERVE FULL · NEED ROOM FOR ' + amount + ' ' + WEAPONS[weapon].name + ' ROUNDS', '#ffb04a');
    return;
  }
  P.hp -= cost;
  P.reserve[weapon] += amount;
  killfeed('-' + cost + ' HP · +' + amount + ' ' + WEAPONS[weapon].name + ' AMMO', '#7ee08a');
}
function convertPortalGrenadeAmmo() {
  if (!atExitPortal()) {
    killfeed('OPEN PORTAL REQUIRED · GRENADE FOR AMMO', '#ffb04a');
    return;
  }
  const amount = 6, weapon = P.weapon;
  if (P.gren < 1) {
    killfeed('NO GRENADES · NEED 1 GRENADE FOR AMMO', '#ffb04a');
    return;
  }
  if (P.reserve[weapon] + amount > WEAPONS[weapon].cap) {
    killfeed('RESERVE FULL · NEED ROOM FOR ' + amount + ' ' + WEAPONS[weapon].name + ' ROUNDS', '#ffb04a');
    return;
  }
  P.gren--;
  P.reserve[weapon] += amount;
  killfeed('-1 GRENADE · +' + amount + ' ' + WEAPONS[weapon].name + ' AMMO', '#c8e05a');
}
function returnToPreviousSector() {
  const trip = S.returnTrip;
  if (!atReturnArrival()) return;
  trip.next = captureSectorState();
  restoreSectorState(trip.previous);
  trip.phase = 'previous'; S.returnTrip = trip;
  banner('RETURNED TO SECTOR ' + (S.level + 1) + ' · EXIT TO RETURN', 3.4);
  SND.portal(); S.flash = 0.35; S.flashCol = [140, 230, 255];
}
function showDead() {
  S.continueAvailable = false; updateContinueButton();
  S.mode = 'dead'; document.exitPointerLock && document.exitPointerLock();
  $('deadStat').textContent = statsText(); show('dead');
}
function statsText() {
  const acc = P.shots ? Math.round(P.hits / P.shots * 100) : 0;
  const mm = Math.floor(S.runT / 60), ss = Math.floor(S.runT % 60);
  return `TIME       ${mm}:${String(ss).padStart(2, '0')}\nKILLS      ${P.kills}\nDAMAGE     ${Math.round(P.dmg)}\nACCURACY   ${acc}%\nDIFFICULTY ${DIFFS[S.diff].name}`;
}
function startGame() {
  // A throw inside init/startAmbient used to escape into this click handler with the
  // game not started and nothing on screen to say so.
  try { SND.init(); } catch (e) { S.audioBroken = true; noteError(e, 'audio init'); }
  resetRun(); startLevel(0, true); updateContinueButton();
  S.mode = 'play'; hideOv(); lockPointer();
}
const continueButton = $('continueRun');
function updateContinueButton() {
  if (continueButton) continueButton.hidden = !S.continueAvailable;
}
function continueRun() {
  if (!S.continueAvailable) return;
  S.continueAvailable = false; updateContinueButton();
  resume();
}
function resume() { clearLean(); resetTouchInput(); S.mode = 'play'; hideOv(); lockPointer(); }

function pauseGame() {
  if (S.mode !== 'play') return;
  clearLean();
  S.mode = 'pause'; show('pause');
  // No keyup ever arrives for a key held when the tab loses focus, and the same goes
  // for a held trigger or held ADS button. Without clearing them, resuming walks into
  // a wall and keeps firing - and there were four ways in, each clearing something
  // different, so this is the one place that decides what pausing means.
  mouse.down = false; mouse.rdown = false; P.meleeQueued = false; P.shoveQueued = false; grenadeAim = false;
  resetTouchInput();
  for (const k in keys) delete keys[k];
  abandonHold = 0; abandonLatch = false;
}
function toMenu() {
  clearLean();
  resetTouchInput();
  // Only a living paused run is held for Continue. Death, victory, and other menu exits
  // keep the old fresh-deal behavior and never expose a stale continue action.
  const canContinue = S.mode === 'pause' && P.hp > 0 && P.deadT <= 0;
  S.continueAvailable = canContinue;
  S.mode = 'title'; show('menu'); updateContinueButton();
  if (!canContinue) {
    S.returnTrip = null;
    P.flashlight = false;
    removeFlashlightLight();
    genLevel(0); S.exitOpen = false;
    PROJ.length = 0; PARTS.length = 0;
  }
}
function lockPointer() {
  if (touchInput.enabled) return;
  try { const p = cv.requestPointerLock && cv.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
}

/* ---------------- touch controls ---------------- */
function syncTouchControls() {
  const panel = $('touch-controls');
  if (panel) panel.classList.toggle('show', touchInput.enabled && S.mode === 'play');
}
function resetTouchInput() {
  touchInput.moveX = touchInput.moveY = touchInput.lookDX = touchInput.lookDY = 0;
  touchInput.fire = touchInput.aim = touchInput.interact = false;
  for (const id in touchInput.pointers) delete touchInput.pointers[id];
  const knob = $('touch-knob');
  if (knob) knob.style.transform = 'translate(0px,0px)';
}
function enableTouch() {
  lastTouchAt = Date.now();
  if (!touchInput.enabled) {
    touchInput.enabled = true;
    S.locked = false;
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  }
  syncTouchControls();
}
function noteDesktopInput(e, force = false) {
  if (!touchInput.enabled) return;
  if (!force && (Date.now() - lastTouchAt < 500 || (e && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents))) return;
  touchInput.enabled = false;
  resetTouchInput();
  syncTouchControls();
}
function updateTouchJoystick(p) {
  const base = $('touch-move');
  if (!base) return;
  const r = base.getBoundingClientRect ? base.getBoundingClientRect() : { left: 0, top: 0, width: 124, height: 124 };
  const radius = Math.max(24, r.width * 0.32);
  let dx = p.x - (r.left + r.width / 2), dy = p.y - (r.top + r.height / 2);
  const d = Math.hypot(dx, dy);
  if (d > radius) { dx *= radius / d; dy *= radius / d; }
  touchInput.moveX = dx / radius;
  touchInput.moveY = -dy / radius;
  const knob = $('touch-knob');
  if (knob) knob.style.transform = `translate(${dx}px,${dy}px)`;
}
function refreshTouchState() {
  touchInput.fire = touchInput.aim = touchInput.interact = false;
  let move = null;
  for (const id in touchInput.pointers) {
    const p = touchInput.pointers[id];
    if (p.kind === 'fire') touchInput.fire = true;
    else if (p.kind === 'aim') touchInput.aim = true;
    else if (p.kind === 'interact') touchInput.interact = true;
    else if (p.kind === 'move' && !move) move = p;
  }
  if (move) updateTouchJoystick(move);
  else {
    touchInput.moveX = touchInput.moveY = 0;
    const knob = $('touch-knob');
    if (knob) knob.style.transform = 'translate(0px,0px)';
  }
}
function touchInteract() {
  if (S.mode !== 'play' || P.deadT > 0) return;
  if (atExitPortal()) { nextLevel(); return; }
  if (atReturnArrival()) { returnToPreviousSector(); return; }
}
function touchPointerDown(kind, e) {
  if (e.pointerType && e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
  enableTouch();
  const id = e.pointerId;
  if (touchInput.pointers[id]) return;
  touchInput.pointers[id] = { kind, x: e.clientX || 0, y: e.clientY || 0 };
  if (kind === 'interact') touchInteract();
  refreshTouchState();
  if (e.preventDefault) e.preventDefault();
  if (e.stopPropagation) e.stopPropagation();
  const el = $(kind === 'move' ? 'touch-move' : kind === 'look' ? 'touch-look' : kind === 'fire' ? 'touch-fire' : kind === 'aim' ? 'touch-aim' : 'touch-use');
  if (el && el.setPointerCapture) { try { el.setPointerCapture(id); } catch (err) {} }
}
function touchPointerMove(e) {
  const p = touchInput.pointers[e.pointerId];
  if (!p) return;
  const dx = (e.clientX || 0) - p.x, dy = (e.clientY || 0) - p.y;
  p.x = e.clientX || 0; p.y = e.clientY || 0;
  if (p.kind === 'look') { touchInput.lookDX += dx; touchInput.lookDY += dy; }
  else if (p.kind === 'move') updateTouchJoystick(p);
  if (e.preventDefault) e.preventDefault();
}
function touchPointerUp(e) {
  const p = touchInput.pointers[e.pointerId];
  if (!p) return;
  delete touchInput.pointers[e.pointerId];
  // Keep an unreleased drag's look delta for updatePlayer, which consumes and clears it.
  // Only the held pointer is released here; pause/menu resetTouchInput still cancels pending look.
  refreshTouchState();
  if (e.preventDefault) e.preventDefault();
}
function bindTouchControl(id, kind) {
  const el = $(id);
  if (el) el.addEventListener('pointerdown', e => touchPointerDown(kind, e));
}
bindTouchControl('touch-move', 'move');
bindTouchControl('touch-look', 'look');
bindTouchControl('touch-fire', 'fire');
bindTouchControl('touch-aim', 'aim');
bindTouchControl('touch-use', 'interact');
addEventListener('pointermove', touchPointerMove, { passive: false });
addEventListener('pointerup', touchPointerUp);
addEventListener('pointercancel', touchPointerUp);
addEventListener('lostpointercapture', touchPointerUp);
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') enableTouch(); }, { passive: true });

/* ---------------- menus ---------------- */
$('start').onclick = startGame;
if (continueButton) continueButton.onclick = continueRun;
$('d0').onclick = () => setDiff(0); $('d1').onclick = () => setDiff(1); $('d2').onclick = () => setDiff(2);
$('l0').onclick = () => setLoadout(0); $('l1').onclick = () => setLoadout(1); $('l2').onclick = () => setLoadout(2);
$('resume').onclick = resume;
$('retry').onclick = () => {
  // A restart during the death animation must redeploy, not resume a playable body at zero HP.
  // Living sector restarts keep their health and only cancel the in-flight reload (#1120).
  if (P.deadT > 0 || P.hp <= 0) resetRun(); else { P.reloadT = 0; P.reloadPartial = false; }
  startLevel(S.level, false); resume();
};
$('quit').onclick = toMenu; $('quit2').onclick = toMenu;
$('again').onclick = () => { resetRun(); startLevel(S.level, false); resume(); };
$('again2').onclick = () => { resetRun(); startLevel(0, false); resume(); };
cv.addEventListener('mousedown', e => {
  noteDesktopInput(e);
  // The click that grants pointer lock must not also pull the trigger.
  if (S.mode === 'play' && !S.locked) { lockPointer(); e.stopPropagation(); }
});
addEventListener('mousedown', e => {
  noteDesktopInput(e);
  if (S.mode !== 'play' || !S.locked) return;
  if (e.button === 0) {
    mouse.down = true;
    if (P.weapon === 2 && P.vkMode === 'SEMI' && P.fireT > 0) P.semiLock = true;
  }
  if (e.button === 2) mouse.rdown = true;
});
addEventListener('mouseup', e => {
  if (e.button === 0) {
    mouse.down = false;
    if (P.weapon === 2 && P.vkMode === 'SEMI') P.semiLock = false;
  }
  if (e.button === 2) mouse.rdown = false;
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  if (S.mode === 'play' && (S.locked || mouse.down)) { mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; }
});
addEventListener('wheel', e => { if (S.mode === 'play') cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
document.addEventListener('pointerlockchange', () => {
  S.locked = document.pointerLockElement === cv;
  if (!S.locked && S.mode === 'play' && !touchInput.enabled) pauseGame();
});
addEventListener('blur', () => { pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

addEventListener('keydown', e => {
  noteDesktopInput(e, true);
  const c = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3', 'Numpad0', 'Numpad2', 'Numpad4', 'Numpad6', 'Numpad8'].includes(c)) e.preventDefault();
  if (e.repeat) { keys[c] = true; return; }
  keys[c] = true;
  if (S.mode === 'title') { if (c === 'Enter' || c === 'Space') { if (S.continueAvailable) continueRun(); else startGame(); } return; }
  if (S.mode === 'dead' || S.mode === 'win') { if (c === 'Enter' || c === 'KeyR') { resetRun(); startLevel(S.mode === 'win' ? 0 : S.level, false); resume(); } if (c === 'Escape') toMenu(); return; }
  if (S.mode === 'pause') { if (c === 'Escape' || c === 'Enter') resume(); if (c === 'KeyQ') toMenu(); return; }
  if (S.mode !== 'play') return;
  if (c === 'Escape') { pauseGame(); return; }
  if (c === 'KeyP' && atReturnArrival()) { returnToPreviousSector(); return; }
  if (c === 'Enter' && atExitPortal()) { abandonLatch = true; nextLevel(); return; }
  if (c === 'KeyN' && atExitPortal()) { nextLevel(true); return; }
  if (c === 'KeyU') { convertPortalAmmo(); return; }
  if (c === 'KeyI') { convertPortalHealthAmmo(); return; }
  if (c === 'KeyO') { convertPortalGrenadeAmmo(); return; }
  if (c === 'KeyN' && P.bankedKit) {
    const before = P.hp;
    P.hp = Math.min(100, P.hp + 15);
    P.bankedKit = false;
    killfeed('+' + Math.round(P.hp - before) + ' HEALTH · FIELD KIT', '#7ee08a');
    return;
  }
  if (c === 'KeyR') reload(e.shiftKey || keys.ShiftLeft || keys.ShiftRight);
  else if (c === 'KeyJ' && P.weapon === 1) tryFire(true);
  else if (c === 'Numpad4' || c === 'Numpad6' || c === 'Numpad8' || c === 'Numpad2') {
    // A tap gets one frame of look even if keyup arrives before the next update.
    const turn = c === 'Numpad6' ? 1 : c === 'Numpad4' ? -1 : 0;
    const pitch = c === 'Numpad8' ? 1 : c === 'Numpad2' ? -1 : 0;
    if (P.deadT <= 0) {
      if (turn) P.ang += turn * 1.8 / 60;
      if (pitch) P.pitch = clamp(P.pitch + pitch * focalPx() * 1.1 / 60, -BH * 0.62, BH * 0.62);
    }
  }
  else if (c === 'Numpad0') {
    if (P.weapon === 2 && P.vkMode === 'SEMI' && P.fireT > 0) P.semiLock = true;
    else if (!mouse.down && !P.semiLock) {
      const shots = P.shots;
      tryFire();
      if (P.shots > shots && (!WEAPONS[P.weapon].auto || (P.weapon === 2 && P.vkMode === 'SEMI'))) P.semiLock = true;
    }
  }
  else if (c === 'KeyG') {
    // A normal throw waits for release so the player can aim first. During a reload,
    // keep the established immediate throw-and-cancel behavior; a swap still cannot throw.
    grenadeAim = P.reloadT <= 0 && P.swapT <= 0;
    if (!grenadeAim) throwGrenade();
  }
  else if (c === 'KeyX') P.shoveQueued = true;
  else if (c === 'KeyF') P.meleeQueued = true;
  else if (c === 'Digit1') switchWeapon(0, true);
  else if (c === 'Digit2') switchWeapon(1, true);
  else if (c === 'Digit3') switchWeapon(2, true);
  else if (c === 'KeyH' && P.weapon === 2) {
    P.vkMode = P.vkMode === 'SEMI' ? 'AUTO' : 'SEMI';
    if (P.vkMode === 'SEMI' && mouse.down) P.semiLock = true;
    banner('VK-36 FIRE: ' + P.vkMode, 1.4);
  }
  else if (c === 'KeyK') {
    S.returnMark = S.returnMark ? null : { x: P.x | 0, y: P.y | 0 };
    banner(S.returnMark ? 'RETURN MARKER SET' : 'RETURN MARKER CLEARED', 1.2);
  }
  else if (c === 'KeyM') S.showMap = !S.showMap;
  else if (c === 'KeyY') P.armorPolicy = P.armorPolicy === 'AUTO' ? 'PRESERVE' : 'AUTO';
  else if (c === 'KeyL') toggleFlashlight();
  else if (c === 'KeyT') { S.sound = !S.sound; if (SND.musicGain) SND.musicGain.gain.value = S.sound ? 0.05 : 0; banner(S.sound ? 'AUDIO ON' : 'AUDIO MUTED', 1.2); }
  else if (c === 'F3') S.perf = !S.perf;
  else if (c === 'F4') { S.gfx = (S.gfx + 1) % QUAL.length; resize(); banner('QUALITY: ' + QUAL[S.gfx].name, 1.4); SND.ui(760); }
  else if (c === 'KeyB') { S.locked = false; document.exitPointerLock && document.exitPointerLock(); }
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'Enter') { abandonHold = 0; abandonLatch = false; }
  if (e.code === 'Numpad0' && !mouse.down) P.semiLock = false;
  if (e.code === 'KeyG' && grenadeAim) {
    grenadeAim = false;
    if (S.mode === 'play') throwGrenade();
  }
});

/* ---------------- per-frame ---------------- */
function updateAbandon(dt) {
  if (!keys['Enter']) { abandonHold = 0; abandonLatch = false; return; }
  if (abandonLatch) return;
  if (S.mode !== 'play' || P.deadT > 0 || !atClosedExitPortal()) {
    abandonHold = 0;
    return;
  }
  abandonHold += dt;
  if (abandonHold < 1) return;
  abandonLatch = true;
  abandonHold = 0;
  abandonLevel();
}
function update(dt) {
  S.runT += dt;
  updatePlayer(dt);
  syncFlashlight();
  updateEnemies(dt);
  updateProjectiles(dt);
  updateProps(dt);
  updateParts(dt);
  updatePickups(dt);
  updateDecals(dt);
  updateLights();
  S.flash = Math.max(0, S.flash - dt * (P.fireT > 0 ? 6 : 9));
  S.muzzle = Math.max(0, S.muzzle - dt * 22);   // the gun's own light, separate from the damage flash
  S.shake *= Math.pow(0.0025, dt);
  if (S.shake < 0.02) S.shake = 0;
  S.hitMark = Math.max(0, S.hitMark - dt);
  S.headMark = Math.max(0, S.headMark - dt);
  S.bannerT = Math.max(0, S.bannerT - dt);
  S.dmgDirT = Math.max(0, S.dmgDirT - dt);
  for (let i = feed.length - 1; i >= 0; i--) { feed[i].t -= dt; if (feed[i].t <= 0) feed.splice(i, 1); }
  // alert from nearby gunfire handled in tryFire
  if (P.hp < LOW_HP && !P.air) S.shake = Math.max(S.shake, 0.6 + 0.4 * Math.sin(S.t * 7));
  // music intensity
  if (SND.musicGain) {
    const left = enemiesLeft();
    const want = 0.03 + (left === 0 ? -0.01 : 0.02) + (P.hp < LOW_HP ? 0.05 : 0) + Math.min(0.05, left * 0.004);
    SND.musicGain.gain.value = lerp(SND.musicGain.gain.value, S.sound ? want : 0, dt * 0.6);
  }
  // A closed portal offers a deliberate, one-shot escape instead of the clear reward.
  updateAbandon(dt);
  // transient lights are faded in updateProps
}

let last = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  // The canvas cannot show a thrown error, so keep the loop alive on screen and
  // show it instead - a silent freeze is otherwise indistinguishable from a stall.
  try { frameInner(ts); if (!S.audioBroken) S.err = null; }
  catch (e) {
    noteError(e, 'frame');
    // A throw before renderWorld() must not freeze the picture - the simulation keeps
    // stepping, so an unrendered frame reads as a hung game. Render first, then paint
    // the banner: doing it the other way round hid the message under the recovery
    // render, so a logic throw looked like a healthy game.
    try { renderWorld(); renderOverlay(); } catch (e2) { noteError(e2, 'recovery render'); }
    drawErrorBanner();
  }
}

function drawErrorBanner() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(12,14,18,0.86)'; ctx.fillRect(0, 0, DW, 62);
  ctx.fillStyle = '#ff6a5a'; ctx.font = '600 15px monospace';
  ctx.fillText('ERROR (loop alive): ' + String(S.err || '').slice(0, 120), 14, 24);
  ctx.fillStyle = '#aeb8c4'; ctx.font = '12px monospace';
  ctx.fillText('F3 perf · T audio · press Esc to pause and resume to retry', 14, 46);
}

/* Minimap feature cue (#189 part 1): MAP.feat authors STAIR/LADDER/PIT cells and no HUD code read
   them, so an off-band region was undiscoverable from the datum. The cue plots REGARDLESS of
   explored: measured 2026-10-01 on the generated levels, 0 of 26/26/18 feat cells sit inside the
   reveal disc (radius sqrt(52) cells, js/30_entities.js) and the nearest staircase is
   10.4/13.9/25.3 cells from the spawn seat - an explored-gated cue paints nothing on the spawn
   frame. Geometry mirrors drawMinimap (js/40_render.js) deliberately: the HUD file owns the cue
   pass, the renderer owns the layer, and bands' cue rows read both. The table has one entry per
   kind FEAT_* can hold, and #633 deleted FEAT_RAIL rather than leave a fifth feature with no cue,
   no author and no behaviour: an authored cue the HUD has never drawn is the same bug class as a
   boundary bit nobody reads. Ink is a LEVEL-wide reference (band vs MAP.fzBase), never a player-relative
   altitude: where the player stands is the arrow, not any cell's colour (#16 gap kept visible). */
const MMFEAT = [null, 'rgba(255,233,176,.95)', 'rgba(207,234,255,.95)', 'rgba(255,154,122,.9)'];
function drawFeatCues(U) {
  const size = Math.min(DW * 0.2, DH * 0.24), pad = 18 * U;
  const x0 = DW - size - pad, y0 = pad + 6 * U, s = size / Math.max(MW, MH);
  ctx.save();
  ctx.globalAlpha = 0.9;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const k = MAP.feat[y * MW + x] | 0, g = MMFEAT[k];
    if (!g) continue;
    ctx.fillStyle = g;
    if (k === FEAT_STAIR) {
      ctx.fillRect(x0 + x * s + s * .2, y0 + y * s + s * .28, s * .6, s * .18);
      ctx.fillRect(x0 + x * s + s * .2, y0 + y * s + s * .58, s * .6, s * .18);
    } else if (k === FEAT_LADDER) ctx.fillRect(x0 + x * s + s * .38, y0 + y * s + s * .14, s * .24, s * .72);
    else ctx.fillRect(x0 + x * s + s * .35, y0 + y * s + s * .35, s * .3, s * .3);
  }
  ctx.restore();
}

/* #181: the minimap can be switched off, so its stair marks cannot be the only wayfinding cue.
   Solve a walkable route to the next upward stair or ladder and draw that route as HUD ink after the
   world render. The BFS uses the same quantum/climb rule as bfsReach; a route is recomputed only when
   the player changes cell or the level relinks, never in the raster hot loop. Upward targets exclude
   the stairs down into pits and the way back down from a deck already reached. */
let climbRouteKey = '', climbRouteCache = null;
function climbRoute() {
  const sx = clamp(P.x | 0, 0, MW - 1), sy = clamp(P.y | 0, 0, MH - 1), start = sy * MW + sx;
  if (S.mode !== 'play' || P.deadT > 0 || !MAP.feat) return null;
  const key = S.level + ':' + MAP.linkStamp + ':' + MW + 'x' + MH + ':' + start;
  if (key === climbRouteKey) return climbRouteCache;
  climbRouteKey = key; climbRouteCache = null;
  if (onLadder(P.x, P.y) && MAP.cz[start] > MAP.fz[start] + 2) {
    return climbRouteCache = { steps: 0, next: start, target: start, kind: 'LADDER' };
  }
  const prev = new Int32Array(MW * MH).fill(-1), queue = new Int32Array(MW * MH);
  let head = 0, tail = 0; queue[tail++] = start; prev[start] = start;
  let found = -1;
  while (head < tail && found < 0) {
    const i = queue[head++], x = i % MW, y = (i / MW) | 0;
    for (let k = 0; k < 4; k++) {
      const nx = x + DIRX[k], ny = y + DIRY[k];
      if (nx < 1 || ny < 1 || nx >= MW - 1 || ny >= MH - 1) continue;
      const n = ny * MW + nx;
      if (MAP.cell[n] || prev[n] >= 0) continue;
      if (Math.abs(MAP.fz[n] - MAP.fz[i]) > STEP_Q && !linkedClimb(MAP.vb, MAP.feat, i, n, k)) continue;
      prev[n] = i; queue[tail++] = n;
      const upwardStair = MAP.feat[n] === FEAT_STAIR && MAP.fz[n] > MAP.fz[start];
      let upwardLadder = false;
      if (MAP.feat[n] === FEAT_LADDER) {
        // A ladder can join a deck above the player or a pit below it. Its tall ceiling
        // alone does not say which way it goes; an adjacent linked floor does.
        for (let d2 = 0; d2 < 4; d2++) {
          const lx = nx + DIRX[d2], ly = ny + DIRY[d2];
          if (lx < 1 || ly < 1 || lx >= MW - 1 || ly >= MH - 1) continue;
          const m = ly * MW + lx;
          if (!MAP.cell[m] && MAP.fz[m] > MAP.fz[start] && linkedClimb(MAP.vb, MAP.feat, n, m, d2)) {
            upwardLadder = true; break;
          }
        }
      }
      if (upwardStair || upwardLadder) { found = n; break; }
    }
  }
  if (found < 0) return null;
  let at = found, steps = 0;
  while (at !== start && prev[at] >= 0 && steps < MW * MH) { at = prev[at]; steps++; }
  if (at !== start) return null;
  at = found;
  while (prev[at] !== start) at = prev[at];
  return climbRouteCache = { steps, next: at, target: found, kind: MAP.feat[found] === FEAT_LADDER ? 'LADDER' : 'STAIRS' };
}
function drawClimbCue(U) {
  const r = climbRoute(); if (!r) return;
  const x = r.next % MW, y = (r.next / MW) | 0;
  const a = r.steps ? Math.atan2(y + 0.5 - P.y, x + 0.5 - P.x) - P.ang : -Math.PI / 2;
  const metres = r.steps ? Math.max(1, Math.hypot(x + 0.5 - P.x, y + 0.5 - P.y) + r.steps - 1) : 0;
  const bx = DW / 2 - 104 * U, by = DH - 112 * U;
  ctx.save(); ctx.globalAlpha = 0.88;
  ctx.fillStyle = 'rgba(5,10,16,.78)'; ctx.fillRect(bx, by, 208 * U, 48 * U);
  ctx.translate(DW / 2 - 72 * U, by + 24 * U); ctx.rotate(a);
  ctx.fillStyle = '#ffe3a8'; ctx.beginPath(); ctx.moveTo(13 * U, 0); ctx.lineTo(-7 * U, -9 * U); ctx.lineTo(-3 * U, 0); ctx.lineTo(-7 * U, 9 * U); ctx.closePath(); ctx.fill();
  ctx.rotate(-a); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${12 * U}px ui-monospace,monospace`; ctx.fillStyle = '#ffe3a8';
  const label = r.kind === 'LADDER' && !r.steps ? 'LADDER · E/Q' : r.kind + ' · ' + metres.toFixed(0) + 'm';
  ctx.fillText(label, 24 * U, 0); ctx.restore();
}

function frameInner(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000 || 0.016));
  last = ts;
  // A held aborted run is not a title-screen animation: preserve its camera, world, and clock.
  if (!(S.mode === 'title' && S.continueAvailable)) S.t += dt;
  S.frames++; S.fpsT += dt;
  if (S.fpsT > 0.5) { S.fps = Math.round(S.frames / S.fpsT); S.frames = 0; S.fpsT = 0; }
  drawCalls = 0; reSolveBad = 0; gndOffMap = 0; gndWalkEdge = 0;
  if (S.mode === 'play') update(dt);
  else if (S.mode === 'title' && !S.continueAvailable) {
    P.ang += dt * 0.09; P.bobPhase += dt * 1.2;
    P.pitch = Math.sin(S.t * 0.4) * BH * 0.04;
    for (const e of ENEMIES) e.anim += dt * 0.25;
    updateParts(dt);
    S.flash *= Math.pow(0.1, dt * 4);
  } else if (S.mode === 'pause') { for (const e of ENEMIES) e.anim += 0; }
  // shake offsets
  if (S.shake > 0.01) { const k = S.shake * DH * 0.0045; shakeX = (Math.random() - 0.5) * k; shakeY = (Math.random() - 0.5) * k; }
  else { shakeX = 0; shakeY = 0; }
  renderWorld();
  renderOverlay();
  // same gate drawMinimap carries in js/40_render.js: title mode returns before its HUD
  if (S.mode !== 'title' && S.showMap) drawFeatCues(DH / 900);
  if (S.mode === 'play') drawClimbCue(DH / 900);
}

/* ---------------- boot ---------------- */
resize();
addEventListener('resize', () => { resize(); });
setDiff(1);
genLevel(0);
S.mode = 'title';
const coarseTouch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const finePointer = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
const touchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
touchInput.enabled = !!(coarseTouch || (touchPoints && !finePointer));
syncTouchControls();
updateContinueButton();
banner('', 0);
requestAnimationFrame(frame);
