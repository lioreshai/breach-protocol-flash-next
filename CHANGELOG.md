# Changelog

## [v1.4.63] - 2026-12-31

### Added

- **Abandon an uncleared sector at its exit portal** (#1197, PR #1213). Hold **Enter** for one second at a closed portal to advance without the normal +15 HP clear recovery. A quick tap or early release does nothing, and the HUD warns that clear recovery is forfeited.

### Still open

- **Abandoning a sector forfeits clear recovery** (#1197). Leaving early trades the +15 HP reward for skipping the remaining encounter; open-portal recovery, banking, and return-trip behavior are unchanged.

## [v1.4.62] - 2026-12-29

### Added

- **Play with basic touch controls** (#1229, PR #1232). On touch screens, use the on-screen joystick to move, drag to look, and the **AIM**, **FIRE**, and **USE** buttons to aim, fire, and interact. Keyboard and mouse controls remain available; not every desktop action has a touch equivalent yet.
- **Trade health for ammunition at an open portal** (#1228, PR #1231). Press **I** to spend 15 HP for 12 reserve rounds of the equipped weapon. Lethal-HP trades and trades that would exceed the reserve cap are refused.
- **Trade a grenade for ammunition at an open portal** (#1234, PR #1235). Press **O** to spend one grenade for six reserve rounds of the equipped weapon. Missing grenades and insufficient reserve capacity are refused without changing the other resources.
- **Douse lamps with a grenade blast** (#1226, PR #1227). A grenade can extinguish lamps within its blast band and radius, creating a darker route while retaining the blast's damage and distraction of nearby hostiles.

### Changed

- **Make hostile wind-ups easier to read at combat range** (#1164, PR #1224). Hostiles raise and spread their arms and lift their weapons earlier in the existing attack animation. Combat timing and damage are unchanged.

### Still open

- **Touch support is a basic control flow** (#1229). Movement, look, aiming, firing, and interaction are covered; the complete desktop control scheme still requires a keyboard and mouse.
- **Grenade lamp dousing keeps the blast risk** (#1226). The blast can still hurt the player and hostiles, so it is not a safe substitute for careful movement or cover.

## [v1.4.61] - 2026-12-28

### Added

- **Choose a loadout before deployment** (#1198, PR #1201). The title menu offers **All weapons**, **Breach** (M9 + M870), or **Precision** (M9 + VK-36). The carried pair is reflected in number keys, the wheel, and the HUD; starting ammunition is unchanged.
- **Toggle a player flashlight with L** (#1211, PR #1212). The carried light makes dark routes readable without spending ammunition, but it can make the player easier for hostiles to detect in a doused pool. Press **L** again to restore the dark behavior.
- **Douse lamps quietly with melee** (#1214, PR #1216). Press **F** within melee reach of a lamp to remove its light through the normal hitscan path, without ammunition, a shot count, or a gunfire alert. The lamp post remains solid and pistol behavior is unchanged.
- **Trade portal ammunition for a grenade** (#1215, PR #1217). At an open sector portal, press **U** to convert 12 reserve rounds of the equipped weapon into one grenade. The current sector, health, armor, banked kit, magazines, and other weapon reserves stay unchanged; insufficient ammunition and a full pouch are refused with feedback.
- **Detonate a barrel with melee** (#1218, PR #1219). Press **F** at close range to trigger a barrel without spending ammunition or counting a shot. The existing blast can damage hostiles and the player; gunfire remains the ranged alternative.
- **Shove a hostile to make space** (#1220, PR #1221). Press **X** alone beside a living hostile directly ahead to use the existing reach, stagger, and knockback without reducing its HP or spending ammunition. **X+W** remains the crate shove, while **F** remains the damaging melee and orb-deflection action.
- **Inspect hostile status while aiming** (#1206, PR #1222). With ADS held and the crosshair on a living hostile in clear line of sight, the HUD shows current/max HP and **ALERT** or **IDLE**. The readout clears when the target leaves the crosshair or cover blocks sight; hip HUD and the minimap are unchanged.

### Still open

- **Loadout remains a pre-deployment choice** (#1198). There are no mid-run loadout changes, weapon pickups, or transfers between the selected pair.
- **The flashlight is a visibility tradeoff, not free stealth** (#1211). Turning it on can reveal the player to hostiles; turning it off does not add cover or make other lights disappear.

## [v1.4.60] - 2026-12-27

### Added

- **Choose when to take sector-clear recovery** (#1191, PR #1193). At an open portal, **Enter** still advances with +15 HP; **N** advances without healing and banks one field kit. Press **N** during play to spend it for up to 15 HP, capped at 100 HP. The portal prompt shows both choices, and new runs start without a kit.
- **M870 precise alternate shot** (#1192, PR #1194). With the M870 BREACHER equipped, **J** spends one shell for a single precise ray; left click retains the eight-pellet spread and ADS remains available.
- **Continue an aborted run** (#1199, PR #1202). After **Abort to menu** during a living paused run, **Continue run** restores the in-memory sector, hostile and prop placements, pickups, resources, equipped weapon, ammunition, and run timer. **Click to deploy** still starts a fresh run.
- **Partial reloads** (#1196, PR #1200). Hold **Shift** and press **R** to transfer half the missing rounds, rounded down with a minimum of one and limited by reserve and magazine space; normal **R** still performs a full reload.
- **Keyboard-only look and primary fire** (#1204, PR #1205). Numpad **4/6** turns, **8/2** pitches, and **0** fires the equipped weapon, with or without pointer lock. Mouse look, click fire, movement, and existing weapon behavior remain unchanged.
- **One previous-sector return trip** (#1203, PR #1207). At the arrival point in the next sector, **P** revisits the immediately previous cleared sector with its layout, cleared enemies, remaining pickups, and current player resources preserved. The return exit restores the arrival sector without granting another sector-clear recovery.
- **Shoot incoming hostile orbs** (#1208, PR #1209). M9 primary fire can intercept an incoming hostile orb with a clear line of sight, spending one round and preventing its damage. Walls and solid props still block the shot; other weapons, grenades, and melee deflection are unchanged.

### Still open

- **Continue and return trips are in-memory only** (#1199, #1203). They do not provide a save across page reloads or arbitrary revisits to earlier sectors.
- **Orb interception requires a clear shot** (#1208). It does not make every incoming attack avoidable or replace cover, dodging, grenades, or timed melee deflection.

## [v1.4.59] - 2026-12-26

### Added

- **THE STACK offers a barrel shortcut or a longer detour** (#1184, PR #1186). An authored live barrel opens a direct route through the east pier while the west detour remains available. The shortcut still requires spending ammunition and risking the blast; it is not a guaranteed safe passage.
- **Grenade blasts can draw nearby unaware hostiles toward the noise** (#1188, PR #1189). The blast still deals damage and alerts enemies at close range, but its sound can now pull distant, unaware hostiles toward the explosion instead of the player.

### Changed

- **Hostile wind-ups are easier to read at combat range** (#1164, PR #1166). A hostile raises and spreads both arms as its attack pose develops, making the coming attack clearer without changing combat rules, lighting, or static body colour.
- **ARCHIVE SUBLEVEL's roll-0 arrival wall gets a working light** (#860, PR #1183). The existing sconce fallback now lights that arrival wall without changing the layout, random deal, or other fixtures.

### Fixed

- **Health kits wait for a full refill** (#1142, PR #1143). A kit stays on the floor when only part of its +25 refill would fit; after taking damage, returning to it restores the full refill up to the 100-HP cap. Normal pickups are unchanged.

### Still open

- **THE STACK's direct route remains a risk/reward choice** (#1184). The barrel can be destroyed to open it, but the longer detour remains and the blast can still hurt the player.

## [v1.4.58] - 2026-12-25

### Added

- **Lean around cover** (#1159, PR #1162). Hold **Z** left or **V** right to shift your view and aim without moving your collision body; release to recenter. Ladder controls stay **Q/E**.
- **Shove a facing crate** (#1157, PR #1158). Hold forward and press **X** to move a same-band crate one cell into clear space. Occupied destinations refuse the shove; barrels and other props are excluded.
- **Choose the VK-36 fire mode** (#1169, PR #1171). Press **H** to toggle **AUTO/SEMI**. SEMI fires once per trigger press; new runs start in AUTO.
- **Choose an armor policy** (#1170, PR #1172). Press **Y** to switch **AUTO/PRESERVE**. AUTO keeps 60% absorption; PRESERVE takes the full hit to health and leaves armor untouched. New runs start in AUTO.
- **Place a return marker** (#1174, PR #1176). Press **K** to place one marker shown on the minimap with a HUD direction and distance cue. Press **K** again to clear it; restarting a sector or starting a run also clears it.
- **Deflect incoming orbs with melee** (#1177, PR #1179). A timely close-range **F** strike sends an incoming hostile orb away without spending ammunition or counting a shot.

### Changed

- **Confirm sector exits** (#1163, PR #1167). Standing in an exit no longer advances automatically; press **Enter** once, or walk away to remain and collect supplies.
- **Abort an active reload** (#1165, PR #1168). Press **R** during a reload to cancel it without adding ammunition, then fire the rounds already loaded.
- **Cancel a weapon swap** (#1173, PR #1175). Press the original weapon key during a swap to restore that weapon immediately without changing either magazine or reserve.

### Still open

- **Leaning changes view and sight, not your collision body** (#1159). It does not move you through cover or replace ladder movement.
- **Orb deflection is timing-based** (#1177). Early presses and ordinary movement retain their existing behavior; it is not a universal attack block.

## [v1.4.57] - 2026-12-24

### Added

- **Close-range strikes on F** (#1152, PR #1155). Press **F** beside a hostile to strike without spending ammunition or counting a shot; the existing hit, stagger and alert behavior applies.
- **Aim grenades before releasing** (#1147, PR #1149). Tap **G** to throw as before, or hold it to adjust angle and pitch without spending a grenade; release to throw.
- **Sprint stamina makes speed a choice** (#1154, PR #1156). Hold **Shift+W** to sprint while the visible meter drains; an empty meter forces walking until stamina recovers enough to sprint again. Walking and crouch-walking recover it, and a new run starts full.

### Changed

- **Sprinting can alert nearby hostiles** (#1151, PR #1153). Sprint footsteps make nearby sleeping enemies investigate your position even without sight; crouch-walking remains quiet.

### Fixed

- **Nonlethal hits interrupt enemy wind-ups** (#1146, PR #1148). A hit that leaves a grunt alive cancels its active ranged or melee attack and starts the normal cooldown.
- **Grenade boxes wait for enough room** (#1144, PR #1145). At 5 of 6 grenades, walking over a box leaves it on the floor; after throwing down to 4, returning restores the full +2.

### Still open

- **Not every incoming attack is dodgeable by crouching** (#1135). Enemy cadence, weapon damage and other attack patterns are unchanged.

## [v1.4.56] - 2026-12-23

### Added

- **Crouching can dodge ordinary grunt orbs** (#1135, PR #1136). Holding **C** lowers your hit volume at combat range, letting an incoming orb pass overhead; standing and strafing remain valid options.

### Changed

- **Ammo boxes now restock the equipped weapon** (#1127, PR #1129). Only your current weapon receives ammunition. If it is full, the box stays on the floor for a weapon that needs it.

### Fixed

- **Enemy orbs stop at live prop cover** (#1125, PR #1126). Crates and barrels now block hostile projectiles instead of letting damage pass through them.
- **Health kits require a clear approach** (#1128, PR #1130). A crate between you and a kit no longer consumes it or heals you through cover.
- **Grenades interrupt reloads** (#1131, PR #1132). Throwing a grenade cancels the old reload instead of letting it finish and refill your weapon.
- **Restarting after death starts a fresh sector** (#1137, PR #1139). The death screen's **Restart sector** now restores **100 HP**, matching **Redeploy**, instead of returning at **000 HP**.
- **Armor kits wait for enough room** (#1138, PR #1140). A nearly full kit stays on the floor rather than being consumed for a partial top-up; it restores the full amount once there is room.
- **The minimap keeps unexplored rooms behind walls hidden** (#1133, PR #1134). Open floor is marked explored only when it has a clear sight line; walking, turning and toggling **M** preserve that rule, while cells with a clear lane still reveal normally.

### Still open

- **Not every incoming shot is dodgeable by crouching** (#1135). This change targets ordinary grunt orbs; enemy cadence, weapon damage and other attack patterns are unchanged.

## [v1.4.55] - 2026-12-22

### Added

- **The HUD points toward the next upward route** (#181, PR #1117). An arrow and distance to the next staircase or ladder stay visible with the minimap off and update as you move or climb. This is wayfinding guidance, not a full objective map; the broader upper-storey work remains open.

### Changed

- **Raised decks keep a readable edge beneath their guards** (#1083, PR #1113). The deck nosing stays anchored to the floor, so a hostile on an upper deck reads as standing behind a visible edge rather than attached to the ceiling line.
- **TECH conduit walls read as painted metal, not light sources** (#1103, PR #1114). Their paint now takes the room's light and dims with distance instead of remaining a near-white strip that competes with lamps and hostiles. Other bright ceiling-fitting work remains open under #1108.

### Fixed

- **RING TRANSPORT's arrival wall shows its panels and tanks again** (#1106, PR #1115). The near wall keeps its panel detail and rounded tank silhouettes instead of a flat grey slab, while the fixture still takes the room's light, so the second sector opens as a readable place rather than a featureless card.
- **The melee damage arc points toward the attacker** (#1118, PR #1119). A hit from your left now warns you on the left, and a hit from your right on the right; damage and knockback are unchanged.
- **Restarting a sector or entering the next one cancels the old reload** (#1120, #1122; PRs #1121 and #1123). The previous reload can no longer refill your pistol or leave the HUD saying **RELOADING**. Press **Reload** again in the fresh sector; resuming a pause and ordinary in-sector reloads still behave normally.

## [v1.4.54] - 2026-12-21

### Changed

- **A crate or barrel directly in front of a hostile no longer steals the frame's attention** (#695, PR #1110). When a live enemy and a crate or barrel share your sight line, the nearer object takes visual priority. A prop behind the enemy keeps its existing quiet rank; a prop in front now keeps its brightness, silhouette and hazard markings but sheds 60% of its colour saturation, making the hostile easier to pick out. A pair with no live enemy is unchanged.

### Still open

- **A nearer crate can still partly hide a hostile, and other bright fixtures can still compete with a target** (#695). This release changes colour priority only; it does not remove occlusion or guarantee equal readability in every room and lighting arrangement.

## [v1.4.53] - 2026-12-20

### Changed

- **Wall-mounted lights can now sit at shoulder height** (#860, PR #1102). In rooms with enough wall space, a fitting's lens rises to the shoulder line instead of being left below it, bringing visible light to wall bands above deck steps. Existing seats, props, bodies, and the 1.5 m placement threshold stay unchanged.

### Still open

- **Some arrival views still lack a wall light** (#860). The separate arrival-frame placement pass can still refuse thin wall faces, including in THE STACK; this release improves room placement but does not promise that every starting view is lit.

## [v1.4.52] - 2026-12-17

### Changed

- **A crate or barrel behind an enemy stops out-shining him** (#695, PR #1099). Hazard-striped props are
  painted to be read from across a room, and that paint made them the brightest standing thing in the frame
  even when a hostile was standing directly in front of one, so your eye found the box before the threat. A
  prop now drops to the hazard paint's quieter rank — the same one a prop that blocks your arrival sight
  line already pays — for as long as a live body is nearer to you and the prop sits inside his silhouette.
  The pair is judged at the camera every frame rather than once at load, with a wider release band than the
  entry band so a grunt walking across your view cannot strobe the crate behind him. Nothing anywhere is
  dimmer when no body stands in front of it: a loud prop in an empty room is still the loudest thing in it,
  because nothing there is competing with a threat.
- **The wall above a deck step in the room you wake in can now carry a lit fitting** (#860, PR #1100). The
  pass that dresses the arrival frame marched its rays the way a walking eye travels and stopped at any
  blocked uphill crossing, so on three of the four sectors most of its sight lines died on a deck lip while
  the wall standing visibly above that lip went unasked. A lip is a step in the floor, not an end of sight:
  the march now crosses it and asks the wall behind, and the visibility test that was already there decides
  per sight line whether the riser really hides a lens at that bearing. Second, a wall face with 2.00 m of
  air put its lens at 1.48 m, two centimetres under the shoulder-height bar, so a whole band of ordinary
  room wall was being refused by arithmetic rather than by the rule; the lens now rises to the shoulder line
  when the ceiling can hold it. Across the twelve seeded deals per sector, deals whose first frame holds a
  wall-mounted source go 2 / 0 / 1 / 0 to 3 / 1 / 1 / 0 on ARCHIVE SUBLEVEL / RING TRANSPORT / ABATOIR CORE
  / THE STACK, and no fitting that already stood moved.

### Still open

- **The deck's dark strings survive another ruled-out cause** (#952, PR #1101). Looking along a dark floor at
  a shallow angle still combs it into 1-2 px dark strings. This take mixed the per-texel speckle out of every
  coarse level of the five floor sheets — the one term the mip chain provably cannot carry — and the grazing
  streak figure came back identical with the term gone and with it in (31 / 26 / 43 / 41 both ways) across
  about 103,000 pixels that do differ between the two arms, so the strings are not the chain's leftover
  speckle. **No shipped pixel changed**: the arm ships off, and `DEV.set('deckspk', 1)` in the dev console is
  the falsifier if you want to see the two arms in the running page. That falsifies the third and last
  source-side shape on this arithmetic; the comb itself is still an open picture debt, not a fix.
- Ranking a body over **wall fixtures** — reading a hostile against a lit sconce or a lamp post whose glow he
  sits in — is still owed on #695. The rule added here covers crates and barrels only, so a bright fixture
  behind a target can still be the first thing you look at.
- THE STACK is still the sector where you wake facing a bare wall. Its arrival fan does run there — 132 rays
  over the twelve seeded deals, 60 of them now crossing a deck lip and asking the wall behind it — but the ask
  comes back empty on every deal: 0 of 12 first frames gained a wall sconce, against 3 / 1 / 1 on the other
  three sectors. Nothing was widened to buy that: the bars refusing those faces are the pass's own, unchanged
  by this release, so THE STACK's authored wall is what #860 still owes (#860).

## [v1.4.51] - 2026-12-16

### Changed

- **The wall you wake facing now has a doorway in it** (#631, PR #1058). In ARCHIVE SUBLEVEL, RING TRANSPORT
  and ABATOIR CORE the way out of the arrival room used to be a hole in an otherwise featureless far side, so
  the frame you spend your first seconds in said nothing about where to go. Two cells of wall now carry past
  the opening on each side, dressed with the same door-frame mount every other doorway in the game uses, so
  the exit reads as an opening in a wall that continues rather than a gap at the edge of the map. The pass
  draws no dice — no roll, prop, lamp, light or seat moves — and it rewinds the whole line if it would strand
  any walkable floor. The census counts the walls it actually stands: 1 / 3 / 2 on the three generated
  sectors, while THE STACK authors its plan, runs no line of the pass and prints that instead of a zero that
  could read as a win. ABATOIR CORE pays for it in its own records: its arrival-frame exposure median goes
  69 → 71 and its spawn pair 77/68 → 80/74, and ARCHIVE SUBLEVEL's ceiling-light lane re-keys
  (`0xd89ad684 → 0xe04ec970`). The earlier releases in this file that list the missing jambs as still owed —
  v1.4.48 among them — are describing the room as it was before this change.
- **Enemies no longer arrive wearing the colour of the room they are in** (#611, PR #1088). In some rooms a
  hostile had the right brightness and the wrong hue, so he resolved out of the wall behind him a beat late —
  a bump in the surface rather than the thing about to shoot you. Where the frame's own colour left him that
  close to the background, his pixels now step sideways in hue away from it at unchanged brightness, so he
  keeps his own colour in dim and warm rooms alike. RING TRANSPORT's worst room of twelve goes from 19.5 to
  32.9 on the colour axis against a bar of 20, at the same depth under the same lamps. Rooms where he already
  separated are byte-identical, and this term on its own leaves ARCHIVE SUBLEVEL, ABATOIR CORE and THE STACK's
  arrival frames exactly where they were: it moves bodies, not rooms. ABATOIR CORE's first frame does change
  in this release, but by the wake-room doorway above and not by his colour.
- **A crate at the far end of a room reads as a box with sides, not a dark footprint burnt into the floor**
  (#695, PR #1089). The renderer decides how bright a prop should be by reading the deck around it, and those
  reads were placed a fixed number of *pixels* out — at a grazing angle a pixel row is a depth offset, so past
  about 12 m they walked off the slab the prop stands on, failed their own depth test and the correction never
  ran. They are now placed in metres on the prop's own floor plane, so the same 0.7 m and 1.4 m of deck are
  read whether the box is 3 m or 24 m away, and the range the fix works at goes from 18 m to 26 m. Props still
  sitting 25 or more levels under their own deck go 6 → 4 in RING TRANSPORT and 2 → 0 in ABATOIR CORE, 2 → 1 in
  ARCHIVE SUBLEVEL, while THE STACK holds at 6 — every one of them an exempt lamp post, which is the control
  saying far props were fixed rather than everything brightened.
- **THE STACK's west hall stops opening on a clear line from one wall to the other** (#631, PR #1093). The
  sector's first frame used to run the length of an empty hall with nothing in it but props, so there was
  nothing to walk toward. A three-cell pier now stands across the hall with passage on both sides, ending the
  long sight line on an edge with a turn either side of it. Its face wears the room's minority cladding rather
  than the cladding of the wall behind it, so it reads as a surface and not as more wall, and both aisles stay
  open — no height, light or route changed.

### Fixed

- **The pistol you hold is drawn** (#780, PR #1090). Three of its own flat parts — the top rib, the
  slide-to-frame line and the muzzle face — were laid across the round pieces the gun is built from and erased
  them at the hip's own angle, which is the pose almost every frame is in. A rib is a round bar, a takedown
  rail is a round pin and a muzzle crown is a ring, and they are now authored that way inside their own
  envelopes: the outline and the barrel length are unchanged, but the top of the pistol now reads as a rounded
  bar carrying a highlight down its length instead of a flat matte stripe. Round-surface pixels on the pistol
  go from 6.1% to 15.2% of the gun against an unchanged 8% bar, and the sighted picture is byte-for-byte what
  it was.
- **The hand on the gun reads as four fingers** (#780, PR #1096). The finger and knuckle row was four identical
  prisms on one even pitch, so every finger had the same silhouette and caught the same shading ramp — the eye
  got a repeating pattern on one flat plate. A real wrapped hand is not regular: the middle pair stands
  furthest around the part being held and is the thicker pair, the index and the pinky stand less proud. The
  row now carries that arc, so at the hip the gaps between fingers show the gun behind them instead of a
  groove in a slab. Sighted aim is untouched.
- **Project documentation says one thing in one place** (#1091). The same rules had been copied into as many as
  four files and each copy drifted on its own — four of them were measurably wrong at the same time, and the
  front page carried about 400 lines of one screenshot pass's archaeology. Living documentation goes from
  roughly 23,700 words to about 6,200, every screenshot and the numbers the capture check gates are kept with
  a one-line caption describing what is visible, and a new tool fails a stale code citation or a status
  checklist so the set stays this size.

### Known limitations

- An enemy's own **colour** now separates him from his room, but his **brightness** still does not in the worst
  dealt room of every sector: the deployed-page sweep run after these fixes landed reads the worst room in each
  of the four sectors under the value bar, and two of them under both (#611 stays open). Part of that is the
  instrument — only 4 / 3 / 2 / 12 of twelve deals per sector can be posed at the 10 m seat at all, so a
  sector's "worst room" is sometimes a worst-of-two, and the tool's two value masks still disagree on the same
  seats (#1094).
- Some props still read a band under their own deck in RING TRANSPORT, several of them exempt lamp posts, and
  THE STACK's `barrel@5.5,14.5` still out-shines the deck it stands on — that is the ceiling half of the same
  issue and nothing in this release touches it (#695).
- The support hand's fingers are now four masses rather than one slab, but nobody has judged by eye that the
  pose reads as a hand; if it does not, the next lever is the back of the hand, still the widest single surface
  in the fist (#780).
- THE STACK's west hall now has its pier but not its door: standing the two jambs that belong with it moves the
  ceiling census that seats three cells away, so the jambs stayed withdrawn and the authored doorway is still
  owed (#631). Ordinary authored wall cells still spend one texture draw each — this release cut the draw for
  the break, not for the class.
- The ceiling still re-solves 21-50% of its masked pixels across a half-metre step at the median deal; those
  rows are priced by name rather than smoothed over, and this release made them score the median of eight deals
  per sector rather than a single deal. The rows still carry the name of #960, which closed on the diagnosis
  rather than the fix, so the roof's remaining wobble is open work with no issue of its own.

## [v1.4.50] - 2026-12-15

### Changed

- **You can see what is behind a railing, and the railing no longer steals the picture** (#1053 #1074,
  PRs #1080, #1076). The barrier along a raised deck used to be drawn as a solid panel with two lines
  painted on it, so it hid whatever stood on the far side and read as a waist-high wall. Its open rows now
  belong to the room beyond, so a hostile or a lit doorway behind the rail is visible before you reach the
  thing that stops you. At the same time the rail's paint was pulled down to the room's own brightness:
  in ABATOIR CORE the mint-green trim along every deck edge was the loudest thing in the frame — 10.6% of
  the picture green-dominant and brighter than the room it sits in — and it now reads as grey-green trim at
  the floor's own value, so a hostile ten metres away is the brightest standing thing in the shot. The rail
  still stands where it stood and the light band along the deck lip is untouched: this is a quieter cue,
  not a removed one.
- **Fewer rooms are dealt with bare walls** (#860, PR #1081). Some rooms are carved out of rock that later
  passes open up again, so their recorded bounds own no wall face at all and the wall-lighting pass had
  nothing to hang a fitting on. A room's own ceiling height is now carried out to the walls that actually
  enclose it, and the ask is re-run against them; only the one cell whose fitting lands keeps that taller
  air, so a room that mounts nothing is dealt exactly as it was. Wall-mounted fittings per deal go
  3.25 / 3.08 / 4.92 / 4.00 to 3.92 / 3.92 / 5.67 / 4.00 on ARCHIVE SUBLEVEL / RING TRANSPORT / ABATOIR
  CORE / THE STACK, and the number that matters to a player — the fewest wall fittings in any single deal —
  goes from 0 / 0 / 2 / 4 to 1 / 1 / 2 / 4: ARCHIVE SUBLEVEL and RING TRANSPORT no longer deal a sector
  whose walls carry no light at all, and that includes the room you wake in. THE STACK authors its plan and
  runs none of this code, and holds at 4.00, which is the control that says bare rooms were furnished
  rather than already-furnished rooms decorated.
- **Nothing bright is standing in the middle of your first frame** (#1077, PRs #1082, #1084). A floor lamp
  could be dealt smack on the corridor you wake facing, its lit shade the brightest small thing in the shot
  and the first thing you read instead of the room. The rule that keeps crates and barrels off that line
  never asked about lamps; it does now, and a fixture in the way steps one or two cells to the side — far
  enough that its whole shade clears the line, not just its centre point. Nothing is relit: the light stays
  at the cell the deal picked, so only the post and its shade move. A lamp against a wall is a detail on a
  surface and is left alone, and a lamp the plan put there on purpose stands where the plan says.
- **Crates and barrels read as objects standing on the floor, not as dark patches burnt into it** (#695,
  PR #864). In the dim half of a room a prop with no visible sides read as a hole in the deck, and the
  hostile in front of it arrived last. A prop that delivered pixels land well below the deck beside it is
  now brightened toward that deck, with its own sides coming back into view; a prop that already reads
  correctly is untouched, and lamps are exempt. Props that stay 25 or more levels under their own deck
  inside their footprint go from 3 / 7 / 3 / 10 to 2 / 6 / 2 / 6 across the four sectors, and no prop
  outshines the deck it stands on.
- **The pistol at the hip now reads as a machined object rather than two flat plates** (#780, PR #1000).
  Its four housings — slide, frame, magazine base, hammer — are authored round inside the space they already
  took, so the metal the fist used to cover comes back into view behind the grip: round-part pixels reaching
  the screen go from 15 to 620 of the pistol's ~10,200 pixels of hip paint (0.1% to 6.1%). The silhouette
  sits in the same box as before and the aimed picture is identical to the last release, pixel for pixel.

### Fixed

- **A hostile standing behind a railing is drawn before you bump into the rail** (#1053, PR #1080). Same
  root cause as the change above: the guard's band claimed every row between its top and the deck, so the
  room behind it was never drawn.
- **A crate a hostile walks in front of no longer re-prices itself** (#695, PR #864). The prop's brightness
  was being averaged over "the pixels this frame kept", which is a different set the moment a body hides
  part of the crate — so scenery re-lit itself as an enemy passed, and its animation row pinned. The prop's
  own value is now read at its own draw, the way a surface behind a body already was.

### Known limitations

- The pistol is still 199 pixels short of its own 8% round-part bar; what stays flat are the sight ears,
  front post, rib and parting line, which are thin plates by design, so closing that gap is a different
  lever than the one used here.
- Some props still read dark against their own deck. The tail is smaller, not gone (2 / 6 / 2 / 6 cases),
  and THE STACK's three over-bright barrels are pre-existing and unrelated to this release.
- Things standing on a storey above you are counted at the frame you are dealt — 15 of 64 arrival frames
  carry a body or a lit fitting on a deck above your own, in 50-127 pixels of picture above the horizon —
  but nothing yet marks that upper deck's edge, so the cue that would tell you to look up is still open
  (#1083).
- A handful of deals still reach a room whose walls carry one fitting at most, and the centre-line fallback
  is refused where the enclosing wall is a 1 m partition; that is a ceiling-height limit on the ask, not a
  budget, and it is printed by name in the probe rather than smoothed over.

## [v1.4.49] - 2026-12-14

### Changed

- **More rooms carry a light on their own wall instead of only on their floor** (#860, PRs #1063,
  #1066, #1070). The generator carves rooms out of rock that later passes open up again, so on a great
  many deals a room's recorded bounds hold no wall face at all — and the wall-fitting pass had nothing
  to hang. Those rooms are now asked three more times: against the wall ringing them, along their own
  centre line, and from every square inside them rather than from one sampled square. Wall-mounted
  sources per deal, measured on this build against the last release with the repo's own probe
  (`node tools/view.js exposure`, twelve seeded deals per sector): ARCHIVE SUBLEVEL 2.42 -> 3.25, RING
  TRANSPORT 2.17 -> 3.00, ABATOIR CORE 3.92 -> 4.92. THE STACK, which authors its plan and runs none of
  this code, holds at 4.00 and is the control that says the increment furnishes bare rooms rather than
  decorating rooms that were already furnished. A room that already had a fitting draws the identical
  one, on the identical face, at the identical height.
- **The room you wake in hangs its wall light on the wall you are looking at** (#860, PR #1073). A room
  that owns no wall inside its own bounds is asked to look at the walls ringing it, and the pass has
  always said it mounts the nearest qualifying face. The faces were tagged and then handed to the mount
  in scan order, so the fitting went to whichever face the walk found first - often across the room - and
  the wall in front of the arriving player stayed bare. The ask is now sorted by distance before anything
  is mounted and the sweep's cap is enforced where it is claimed. This landed after the note cut above,
  so the per-deal counts quoted there predate it; PR #1073's own record puts RING TRANSPORT two fittings
  a deal higher on the deals it reaches and ABATOIR CORE's arrival pair at 73/66 -> 74/68, a lit wall in
  the first frame where that frame read fog and roof.
- **A guard beside a flight of stairs reads as a railing** (#1053, PR #1065). Its drawn top used to be
  that cell's floor plus a fixed hand height, so every tread contributed its own step to the edge that
  is meant to trace the climb, and the band between them was the riser's own texture at the riser's own
  light — which read as a waist-high wall, or as nothing. The top is now solved from the line the guard
  itself describes, and the barrier is drawn as a cap rail, a mid rail and a post at every cell edge of
  the run, each shading from its own surfaces. How a riser face is lit is unchanged from the last release:
  the face still records the cell it belongs to, which is what every light term on it is indexed by - the
  line that had gone missing while this change was being written was put back before it could ship, so
  nothing about a guarded deck edge's brightness differs from v1.4.48. Feet, eye, gunfire and blast
  behaviour at a guarded edge are untouched.

### Fixed

- **A grenade thrown over an open drop now reaches who it should** (#1054, PR #1067). The same blast
  over the same one-cell drop either wounded the hostile on the deck below (100 -> 29.7 hp) or did
  nothing at all, and the only thing deciding which was whether that particular drop happened to have a
  route back up — a level-authoring detail with no on-screen tell. The shock was asking the feet's
  question, whose stop set is deck and guard only, so an unguarded cliff — the one tall edge outside
  that set, which spells "no way back" — cancelled the whole blast. The shock now asks the same stored
  boundary byte its own question: air carries, a solid column or a wall stops it, and a crossing whose
  far floor stands above the blast's own deck stops it. A grenade's arc still stops at a riser face
  exactly as before, so lobbing one over a raised deck remains an aiming problem.
- **What a blast does at the foot of a climb is now a stated rule rather than a parked question**
  (#1068, PR #1069). A shock travels the deck the blast stands on, drops off ledges and climbs nothing:
  blowing something up at the bottom of a staircase never touches a body standing on the deck above,
  however close he is overhead. That was the behaviour all along but was written down as debt, which is
  how the same question has been asked three times. It is asserted at the arithmetic and by a gate row
  now, so it cannot drift in either direction by accident. Height is worth taking, and the drop is why.

### Known limitations

- Some rooms still ship with no wall light at all. Over the same twelve seeded deals the fewest
  wall-mounted fittings in any one deal is still 0 on ARCHIVE SUBLEVEL and RING TRANSPORT and 2 on
  ABATOIR CORE, and the march's own census now prints both halves of why. The rooms are mostly tall
  enough - on ARCHIVE SUBLEVEL 1054 of the 1177 cells those bare rooms own carry more than the 1.6 m a
  fitting needs - yet 1678 of the 1845 faces it asked were refused for span. The two are not a
  contradiction: a face's span is measured from the higher of the two floors it stands between
  (`faceZ0`), so a tall room can still offer short faces where the wall rises off a neighbouring deck.
  Which faces those are is not separated yet, and #860 stays open for that. No span or shoulder-height
  bar was relaxed to get the gains above.
- The wall you wake facing still usually has nothing on it. The arrival-frame row reports a sconce
  gained on that wall in 2 of 12 ARCHIVE SUBLEVEL deals and 1 of 12 ABATOIR CORE deals, and none at the
  other two sectors, because the rays from the seat stop on a lip or on open ground before they reach a
  furnishable face.
- A blast downstairs does not reach a body on the deck above, by the rule above. Making it bidirectional
  would resolve a stacked encounter by lighting a fuse instead of climbing it, so it stays one-way until
  the delivery question — getting the explosion itself up there — is solved with it.
- Nothing on screen moved in the remaining merged work: the checks behind these fixes were themselves
  repaired so they can fail again (#983 PR #1064, #1053 PRs #1071 and #1075, #529 PR #1072).

## [v1.4.48] - 2026-12-13

### Fixed

- **A hostile off to one side leaves your vision instead of tearing across the edge of it** (#983, PR #1059). A body
  standing beside you — ninety degrees off the direction you are facing — used to reach the rasterizer with screen
  coordinates in the millions, because the check that keeps off-screen bodies out of the frame tested one point, his
  centre, and a centre that sits exactly on your view plane projects to nowhere. The near-plane clip then turned one
  face of him into a sheet of paint dragged down the side of the buffer: at RING TRANSPORT's arrival seat that was a
  violet mass welded to the left edge of every frame. Each body is now bounded by the interval his own model can put
  a pixel in, which costs four divides per body per frame and nothing per pixel. That mass is gone, and the rooms and
  the other bodies in them are unchanged: RING TRANSPORT's two arrival frame records re-key while their frame means
  hold to the tenth, which is pixels moving, not light. What is still on screen at the edge of your vision is his
  contact shadow, and #983 stays open for that.

### Changed

- **A wall you walk alongside reads as one surface instead of a fence of strings** (#1042, PR #1052). Walk up to a
  wall in ABATOIR CORE and look along it — the long lip face of a sunken bay, the wall beside a corridor. It used to
  comb into a dense row of bright and dark vertical strings a few pixels apart running the whole length of the nearest
  face. The cause was the texture level the wall fetch reads: it was chosen from how wide a wall looks across your
  view, and never from how far one screen column slides along the surface. On a near face seen at a shallow angle the
  column walks several texels of the sheet while reading one of them, so every column contributed one stripe and the
  stripes lined up into a fence. The fetch now takes the coarser of the two axes, so a grazing near face reads a sheet
  that is actually resolved. Faces seen face-on, and any wall further away than the sheet's own scale, run the old
  path and draw exactly what they drew before. This changes the nearest faces at all four sectors' arrival views; the
  frame means hold to the tenth, because the strings were evened out rather than brightened.

- **Rooms that used to ship with every upper wall bare now carry a wall fitting** (#860, PR #875). The generator
  carves rooms out of rock that later passes open up again, so on a great many deals a room's own recorded bounds
  contain no wall cell at all — and the wall-lamp pass had nothing to hang. Measured over twelve seeded deals per
  sector, ARCHIVE SUBLEVEL placed no wall fitting at all in 7 of 12 deals and RING TRANSPORT in 6 of 12; those deals
  shipped a lit deck, a band of unlit wall, and a lid. A room that furnishes nothing from its own bounds is now asked
  once more against the wall two cells outside them, under the same span bar, the same shoulder-height law and the
  same one-fitting-per-room claim. Fittings per deal go from 1.42 to 2.25 on ARCHIVE SUBLEVEL and 1.67 to 2.17 on RING
  TRANSPORT, and ABATOIR CORE's worst deal rises from 1 fitting to 2 — the bare-deal class, closed on that sector.
  Rooms that furnish themselves draw the same picture byte for byte.

- **The wall inside the view you are shown when a sector starts can now hold the light** (#860, PRs #1060, #1061).
  The wall lamp pass used to answer only the face you are pointed at, and at an arrival seat that face is usually the
  side of a raised deck, which the fitting's own bars correctly refuse. The pass now marches the fan of rays the
  renderer actually casts across the frame you are given and mounts one sconce on the nearest solid face inside it that
  clears the shipped bars, and only when nothing in that view already carries a wall source. On the deals it reaches —
  three of the forty-eight sampled — the room you wake in has a light standing on the wall off to one side with its
  band of paint lit beneath it, instead of light from floor posts and a pendant alone. No prop, lamp, enemy, spawn seat
  or roll moves, and a deal whose view already shows a fitting is unchanged. A build that quietly stops asking the
  wall for that light now fails `exposure` by name rather than staying green (#860, PR #1061).

### Still open

- On deals whose arrival view is the side of a slab, nothing new appears. Measured: reaching the faces past that lip
  triples the solid surfaces inside the frame and places zero extra fittings, because they are corridor and bay walls
  with a metre of span — a sconce there would be a second floor lamp at hip height. That class needs a face law, not
  a wider reach (#860).
- ARCHIVE SUBLEVEL and RING TRANSPORT still deal rooms that furnish no wall light at all (#860).
- A hostile's contact shadow is still drawn at the very edge of your vision (#983), and looking along a dark deck
  still combs it into strings (#952).
- The room you wake in still has no jambs around its opening, so the doorway you step through reads as a gap rather
  than a way through (#631, in rework).

## [v1.4.47] - 2026-12-12

### Changed

- **The room you wake in now has a doorway you walk through** (#631, PR #1049). Every generated sector's
  arrival room already had a break in it — a one-step rise across the floor — but a step is air over a lip, so
  there was nothing solid to hang a door frame on and the room read as one long box you could see straight
  through. The generator now picks the opening first, then stands the two cells either side of it as wall, so
  the break reads as a way through: wall carrying past an opening on both sides, a frame mounted in its jambs,
  and you step up over the lip and through it. On the shipped deal the door count goes from 8 to 10 in ARCHIVE
  SUBLEVEL and from 2 to 4 in RING TRANSPORT, and the first frames of RING TRANSPORT and ABATOIR CORE are the
  ones that change — ARCHIVE SUBLEVEL's and THE STACK's opening frames are byte-identical to the previous
  build. No prop, lamp or spawn seat moves and no light was touched, so a room that gained a doorway is the
  same room otherwise.

- **Two look regressions are now caught by the build instead of by someone noticing** (#952 PR #1045, #959
  PR #1004, #983 PRs #1050-#1051). A floor that combs into thin dark strings worse than the look we accepted
  now fails the build rather than printing a figure nobody reads, and the two defects still visible at the
  edge of the frame — a hostile sawn off along a ceiling line, and a body smearing as it leaves view — are
  timed and counted rather than argued about. Running each sector for ten seconds with every hostile loose,
  16 bodies across the four sectors sit under a ceiling shorter than themselves and *stay* there instead of
  walking through it; the worst is a brute whose top stands 1.52 m in a room with one metre of air, holding a
  silhouette cut off at the neck for more than nine seconds. That settles it as a defect rather than a
  one-frame flicker. None of these four changes paints a pixel by itself: they are what makes the fixes for
  them verifiable. The instructions kept with the published screenshots now name the exact URL a re-take must
  come from, so an evidence frame can never quietly be a different room (#1028, PR #1033).

### Still open

- An enemy at the very edge of your vision still smears as he leaves the frame (#983). The fix is written and
  in review, not in this build.
- A wall you walk along still reads as a fence of vertical strings rather than masonry (#1042, in rework), and
  looking along a dark deck still combs it into strings — gated now, cause still open (#952).
- A hostile who walks into a room shorter than himself and stays there is now measured but still not drawn:
  he should read as ducking, not sawn off along the ceiling (#959).
- The new doorway's wall can arrive too close to read. In RING TRANSPORT's first frame the wall carrying past
  the opening fills the left of the screen as one flat, unfurnished face — the room gained a way through and
  lost some of its opening view in the same stroke (#631).
- Rooms still read emptier than the earlier reports asked for: the arrival room gained one doorway, not the
  several walls and openings the hangar complaint wanted (#631, and the open room-shape work #860, #695, #611).

## [v1.4.46] - 2026-12-11

### Changed

- **The floor under you reads as built stone, not as a grey wash** (#952, PRs #1037, #1039). On the
  three generated sectors - ARCHIVE SUBLEVEL, RING TRANSPORT and ABATOIR CORE - the deck's texture sheet
  now repeats every 0.75 m instead of every 1.15 m, which puts a flagstone at about a quarter of a metre
  and its grain under a decimetre. Close to you the deck resolves into separate rounded stones with a lit
  lip between them as you walk, instead of one smeared plane with a rounding inside it; far down a sight
  line it is still a wash, which is the distance fade doing its job rather than the old blur. The finale,
  THE STACK, keeps the sheet it has always had: the finer spacing was measured at that deck's own
  grazing seat and made it worse, so its spacing is now written down on the authored level at the value
  it already rendered at instead of being inherited from the renderer - that sector draws the same
  picture it drew before, by declaration rather than by accident.

- **A room the generator left empty now has a wall across it with a doorway you walk through**
  (#631, PR #1041). Where a room would otherwise take no structure at all, the generator now deals its
  one-step tread first, exactly as before, and then stands a solid line with one opening in it on a
  crossing the room reaches *past* that step. Coming down a room's axis you now step up over the lip and
  through the doorway behind it, so the room reads as two spaces with a way onward instead of one long
  box you can see straight through - and neither member erases the other from view. On the shipped seed
  this stands three such walls in RING TRANSPORT where there was one, and ARCHIVE SUBLEVEL and ABATOIR
  CORE each keep the one they already had. The wall is never asked for in the room you wake in, and it
  will not write rock through a cell a wall-mounted lamp already owns.

- **The front page's screenshots are photographed off the build that serves** (#1036, PR #1040). Six of
  the eight frames now show the finer deck; the record under them names the exact build those pixels came
  from, so the byte claim the page makes is true of the page you are looking at.

### Still open

- Looking along a dark deck still combs it into thin dark strings (#952). One more explanation for them
  was measured this cycle - reading the middle of the strip a minified floor pixel covers, not just its
  two ends - and it came back null, so the strings are not that under-sampling (#1044), and the row that
  prices them had drifted below its own negative control until that was re-read (#1043). The question now
  is the blend's weight, which earlier takes showed also carries the deck's anti-aliasing.
- A wall you walk along still reads as a fence of vertical strings rather than masonry (#1042), and a
  hostile at the very edge of your vision still smears as he leaves the frame (#983).

## [v1.4.45] - 2026-12-10

### Fixed

- **An enemy at the side of your vision stops arriving as a torn sheet of his own paint** (#983, PR #1032).
  Coming round a corner, or standing in the next bay while you look elsewhere, a hostile used to arrive as a
  large crumpled sheet often wider than the figure - never a body. The cause was a price read at the wrong
  place: the torso seam's swing is priced at the centre of the screen, which is what a face turned square at
  that depth is owed. A face seen at a grazing bearing is foreshortened - its projected width collapses
  while the authored swing does not - so the whole swing landed in a few columns and rectified into crumple,
  at every one of his faces at once. That is why the mass sat at both frame borders and nowhere else. Each
  body face is now capped by the ceiling its **own** projected seam period pays for: the same slope law the
  renderer already obeys for distant ground and for a coarse seam (#19, #416), with no new constant and
  never a boost. Where a face has at least as much screen room as the centre was priced with, the ceiling
  sits above the shipped amplitude and the byte is the shipped byte - so a centred frame is identical by
  construction, not by a rail tuned to make it look so. At ABATOIR CORE camera 0 the left-edge mass's
  horizontal gradient falls to 0.891x with its mean luma +0.18 and its purple-pixel count unchanged, and
  1.33 % of that frame's pixels move at all; the torso structure that an earlier attempt deleted is intact
  (`contrast` 0 FAILURE(S) of 135 rows, interior gradient 1.60 / 1.72 / 1.78 dL/px, same as before the fix).
  The renderer now also carries a row that draws one grunt through eight turn-in-place bearings and fails
  unless the ceiling engages and actually changes a pixel, so a build that ships the gate switched off - or
  one that engages it everywhere, which is the failure the first attempt had - cannot pass it.

### Changed

- **THE STACK now reports the floor it puts over your head, and the look-up frame finally shows one**
  (#421, PRs #1029, #1030). The finale is the one sector that authors a second storey by hand, and it told
  no census about it: the placement row printed "no placement record on this deal, so nothing was measured"
  in the same run that counted 8 columns with a floor over them within 6 m of the seat. The authored plan
  now carries its own record, scored with the same 12 m reach and 6 m near-range tests the generated levels
  use - a record the row can disagree with, which is what lets it fail. Separately, the graded look-up seat
  was the flagged column nearest the spawn, which on THE STACK is the deck's own lip half a metre out, so
  that sector's UNDERSIDE / ABOVEBLACK / LIP rows printed `NOT MEASURED`; the seat now prefers a flagged
  column whose underside runs at least a metre in the direction the deck stands on, chosen by grid geometry
  rather than by rendering frames. LIP is now ok: median step 28.4 luma over 589 columns, band mean 45.9
  against the 25-luma floor. No pixel moved in either change; what changed is that two shipped claims are
  now checked.
- **The far-edge census now asks whether an eye can see anything at the edge it counts** (#1006, PR #1027).
  At RING TRANSPORT's arrival seat the roof's far edge has been read as 24 stepped column pairs; each pair
  is now re-read at the row where the two columns disagree and priced against the band's own
  neighbouring-column difference, so the scale comes from the frame rather than a constant. Five of the 24
  sit above the band's own 99.4th percentile and are boundaries the picture really draws - and all five are
  already attributed to a nearer face or slab. The other nineteen deliver nothing at that row: the census's
  darkness cut-off flipping across a boundary the game does not draw. The "torn vault" headline is mostly
  the measuring stick now, and the residual that is left is named.
- **A turn-cost spread now says which end of the turn carries it** (#728, PR #1034). A 3.24x high/low spread
  around a seat has been read as "one direction is slow", and no pass ablation ever found the pass. Reading
  the same circle against the seat's own median separates a dear bearing from a cheap one, and on the
  deployed build it is the cheap end: THE STACK's extremes are 1.20x and 2.71x the median with 0 of 16
  headings at or over 1.35x their own median, while ARCHIVE SUBLEVEL and RING TRANSPORT each carry one
  genuinely dear heading. A spread figure can no longer be posted as a hitch.
- **The front page's frames bind the build the live page actually serves** (#1015, PR #1031). All eight rows
  bound an older build while three shipped blobs had moved, so the page's own sentence about them was false
  and only gated under `STRICT=1`. Both ABATOIR CORE poses were photographed again off the live deploy -
  twelve served blobs sha256-matched to the checkout first - and came back the frames the page already
  carries: 10 px and 0 px of 1,098,720, means unchanged to four decimals. The right border of that frame is
  masonry and deck, not leftover body paint.
- **Two pieces of evidence are now one command off the deployed page** (#959 PR #1024, #421 PR #1026). A
  dealt frame cannot be photographed for the too-low-ceiling clause because placement refuses such a column,
  so `cap --lowcell` manufactures that one body after the deal, marches the camera out until the shipped
  sight rule says he is visible, and crops to his own coverage mask - saying FORCED in its own row. The
  overlook pair is now pulled from the display canvas after bloom, grade and grain at a seat whose underside
  ends inside 12 m, as three frames of one page load (shipped, the build where a floor over you draws as a
  ceiling, shipped again as the weather control), so a pair that only beats the page's own load-to-load
  jitter is printed as weather and exits non-zero.

### Still open

- **The other edge still smears** (#984). The change above caps one shading term; the mass at the right edge
  of the same frame moved only to 0.961x of its own gradient, because what is left there is not a coefficient
  but the shape of a grazing flank - which faces of the torso the eye is shown, and how their light blends.
  That is the next increment on #984.
- **The front page's frames are one shipped blob behind again.** `node tools/recap.js check` at the head this
  release is cut from prints `FRAME-MOVED`: `js/13_mesh.js` has moved since the build those eight rows bind,
  3 of 3 seats paint differently, worst 2,212 px of 812,552 at ABATOIR CORE camera 0 with the mean unchanged
  at 72.70. #1015's re-take was correct when it landed; the fix above then moved a render blob. A re-take
  off a deploy of this build is owed, and the tool says so in one line rather than letting it age quietly.

## [v1.4.44] - 2026-12-08

### Fixed

- **A big hostile in a room shorter than himself no longer paints his head through the roof** (#959,
  PR #1018). A brute that walked into low air used to have the top of his head and shoulders drawn
  straight across the slab that forms the ceiling of the room he was standing in - a piece of creature the
  game's own rules already refuse twice over: the hitscan window clips a body's hittable top to the air of
  its own column (`js/30_entities.js:195`) and a rising sight ray is stopped by that same plane. The frame
  was showing a top the player could neither shoot nor see through. The draw now takes the same ceiling
  answer those two take, so the room's roof keeps its own pixels and the body's silhouette at or under the
  ceiling line is byte-for-byte what it drew before. This is occlusion, not a resize: a brute in a low room
  still reads as a big creature in a low room, not a short one, and his hitbox does not move. Across the
  four levels at the default seed, 2,948 body pixels were landing inside the deck above their own bodies;
  with the clip in force the shipped draw paints none of them, and the extra per-pixel test only runs for a
  body whose crown actually clears its ceiling. Before/after frames are at
  `docs/evidence/959-body-top-clip/`. Both CI smoke lanes are green at the head this release is cut from.

### Changed

Nothing else in this release moves a pixel on screen - six of the seven merged PRs touched the harness and
the evidence behind the picture rather than the picture itself, which is how the next round of fixes gets
aimed.

- **A mezzanine's near edge is graded by how far the light steps across it, not which way** (#421,
  PR #1017). Standing under a raised deck, the census row scoring that slab's edge was voting on the median
  of a *signed* step - so in the three frames it called failures, half the columns stepped up and half
  stepped down and cancelled, while half to three quarters of those same columns already moved 15 luma or
  more across the edge. Which way a column steps is the room's falloff and which surface happens to be
  nearer; whether a storey's edge is in the frame is the question, and it is now the question being asked.
  The signed median and its tenth percentile still print, so the sign split stays a diagnosis instead of a
  verdict.
- **The ceiling is now watched while the eye moves, not only at a standstill** (#960, PR #1021). Every
  ceiling row in the harness used to ask what the roof is *at* a pose, which is why the "walking re-paints
  the vault" complaint outlived every ceiling fix so far. A pose pair 0.50 m apart along the heading the
  player is handed now reads each pixel's altitude back through the renderer's own projection, masked so a
  wall, prop or body cannot be booked as a ceiling that moved: 10.8 / 21.7 / 24.0 / 49.5 % of masked ceiling
  pixels re-solve by more than one quantum across that step, against 0.00 / 0.00 / 0.05 / 0.74 % of floor
  pixels. The floor half is the control the original report named, and it is now the hard row.
- **RING TRANSPORT's roof edge is now attributed by depth instead of by darkness** (#1006, PR #1023).
  Asked the way the renderer actually answers - the first underside row whose last writer is the ceiling and
  whose own solve sits past the draw radius - the roof's far edge steps in **0 of 601 columns** at the seat
  the issue says tears. Of the 24 steps the luma census still counts there, 15 belong to a nearer wall
  face's own coverage boundary and 7 are one plane read twice with only the census's darkness cut-off
  moving. So the headline "torn vault" is mostly the measuring stick rather than the geometry, and the
  remaining candidate is named: the dark area under that edge, and the near wall face.
- **Two census commands now take their own before/after frames** (#959 PR #1020, #421 PR #1019).
  `SHOT=<prefix> node tools/view.js vert` renders, per level, the exact body and seat the drawn-top row was
  just scored on - once with the clip off and once shipped - and `SHOT=<prefix> node tools/view.js surface`
  does the same at the look-up seat where the slab-edge row is graded. Both print how many pixels of the
  pair differ and say out loud when that count is zero, so a pose that holds nothing can no longer be posted
  as a before/after. Off by default: a normal census run writes no file.
- **Every sector now has a frame that actually shows a floor above you** (#421, PR #1022). Three of the four
  had one; THE STACK never did, because the seat its census poses looks at a slab that ends half a metre
  out, so its "before" and "after" were the same picture twice. The *capture* now searches for a bearing
  where an underside runs long enough to fill the frame - a lip closer than 0.75 m is refused, as is a
  bearing with no end in 12 m - and at that seat 99,925 of 203,138 pixels separate the shipped soffit from
  the build where a floor above you still draws as a ceiling. The graded rows deliberately still vote on the
  old seat: a census that aims itself at its own evidence is a census that cannot fail.

### Still open

- **The roof overhead is still not one surface while you walk** (#960). The number above is now a row that
  prints and fails past a measured floor, and the fix is assigned against it; until that lands, half a
  metre of forward travel can still hand the vault back as a slab underside with stair-stepped edges. The
  far-walk arm was measured as *not* the cause - disabling it lowers the count on three of four levels - so
  this is the ceiling's own plane selection in the row path, not the distance shortcut.
- **A hostile who settles in a room shorter than himself is clipped, not relocated** (#959). That is the
  accepted shipped picture. Refusing the walk was measured and rejected: it would leave the tallest hostile
  able to reach 31 of 572 / 39 of 893 / 106 of 1145 / 22 of 256 cells with the level exit unreachable on
  every level, and raising the authored air re-keys the height grid the reachability gates are measured on.
  The closing picture, a crop taken off the deployed page, is in review as PR #1024.
- **The front page's frames are one shipped byte behind the live game again.** The hostile clip above moved
  a shipped render blob, so a front-page frame with a body at its edge is a picture of the previous build;
  `node tools/recap.js check` says so in one line and the re-take off the deployed page is #1015.
- **The left border still smears.** A hostile more than half out of frame on the left paints his near flank
  down the edge of the screen (#983). The right border was fixed in v1.4.43; the left one is waiting on a
  maintainer call, and no row in CI yet counts body pixels lying outside a silhouette at a frame edge.

## [v1.4.43] - 2026-12-07

### Changed

- **A hostile who has come round a corner stops painting a torn sheet down the right of your screen**
  (#983, PR #1013). Once more than half of his own body is off the edge of the frame, what was left on
  screen was not a silhouette but a grazing sliver of his near flank, magnified - at that bearing a metre
  of front-to-back depth sweeps a vertex across the buffer about as far as a metre of true width does. He
  now leaves the frame instead. At ABATOIR CORE's default viewpoint the sheet that ran down the right border
  is gone and the room behind it - orange masonry, the green column - comes back unbroken: 6,184 of 812,552
  pixels changed, every one of them inside x 1148-1201, y 186-429, and everything else in that frame byte
  for byte what it drew before, including the mass still hugging the left border. The reject is conservative
  in both its terms, so it can only drop draws, never add one.
- **The floor above you now reads as a floor seen from below** (#421, PR #1009). On ARCHIVE SUBLEVEL, the
  first level anyone loads, the plate over your head carried the same joist grid as the level's roof
  everywhere else, because a deck standing on one side of its column resolved to an unshifted fetch and the
  whole underside drew the world-aligned sheet. The deck-side phase now reads both sides, so the ribs under a
  raised band are lined to that band: look up and you can tell where the storey is rather than only that there
  is grey geometry overhead - 102,236 pixels of the frame at that level's arrival seat. The re-lining reaches
  past that one level, too: at ABATOIR CORE camera 3 the same term moves 63,764 pixels of slab soffit across
  the top of the frame. Elsewhere it is quiet - the other three sectors' arrival frames draw the bytes they
  drew before - and because it is a cyclic shift of the same sheet's texels, no surface changes brightness and
  a flat level is unchanged.
- **The front page's frames, figures and capture notes were re-cut onto one pass** (#986, #1010, PRs #994,
  #1012). The screenshots, the numbers quoted beside them and the prose describing how they were taken used to
  read three different passes; they now read one. ABATOIR CORE's two frames carry the visible move: the slab
  filling the top of the room is lined with ribs phased off that slab rather than the roof's grid. They are
  not yet photographs of the build that ships - see below.

### Fixed

- Five merged changes (#985, #993, #1003, #1007, #1011) move no pixel in play and stay inert there: the body
  rasterizer can now report which way each of a body's faces is pointing, the census that reads a roof's far
  edge can say who painted each column and whether a step is a real storey or one surface read twice, the
  ceiling half of the renderer's far walk has its own counter at last, and a probe seat now frames two
  differently-lined decks in one lens. They exist to end the arguments about the look defects below rather
  than to change the picture.

### Still open

- The frame-edge reject fixes one border at one viewpoint. At ABATOIR CORE's default seat the mass hugging
  the left border ships untouched - it is inside the byte-for-byte half of that frame above - and at camera 3
  of that level the reject moves no body pixel at all: everything that differs there, 63,764 px at
  y 0-217, is the slab soffit the deck-side phase above re-lines. So a hostile more than half out of frame on
  the left still paints his flank down the border, and no row in CI yet counts body pixels lying outside a
  silhouette at a frame edge, which leaves the border that is fixed unprotected from regressing too (#983).
- The front page is one build behind the live game again. Its frames were shot before the frame-edge reject
  above landed, and that moved a shipped render blob, so a frame with a hostile at its edge is a picture of
  the previous build; the eight frames need re-taking off the deployed page. `recap check` says so in one line
  at this head - one frame bound to a build that paints differently, and one capture-pass sentence this
  checkout's own bytes deny - but neither clause gates unless run under `STRICT=1`, so nothing fails while the
  front page drifts (#986).
- The roof's far edge still steps at RING TRANSPORT's arrival seat (#1006, and the ceiling half of #960). Its
  re-measured figure is smaller and different in kind than the original headline: of the 24 stepped columns,
  15 turn out to be the census reading a nearer surface's silhouette and 2 are a storey the roof genuinely
  crosses, so what is left is a handful of columns of shading rather than a torn vault.


## [v1.4.42] - 2026-12-06

### Changed

- **The roof reads as one vault carrying joints, not mismatched panels** (#987, PR #997). Every ceiling
  slab used to carry its own brightness, so the vault looked like panels swapped in at different times —
  and a dark slab next to a pale one drew a boundary with no geometry behind it. Every slab is now
  identical and the same three tones have moved onto the line between them: a recessed dark joint with a
  lit chamfer either side, and both edges ramp instead of stepping so a far ceiling pixel averages the
  joint instead of landing half on one tone and half on the other. The tone mix cancels inside every slab,
  so no room is brighter or darker than it was. At ARCHIVE SUBLEVEL's arrival seat the stepped ceiling
  columns fall from 62 to 4 of 601. The ceiling's own alias census reads 31 / 60 / 31 / 18 against that
  build's 33 / 62 / 30 / 23 — down on three sectors, one count up on ABATOIR CORE, which comes back inside
  its accepted bound either way. RING TRANSPORT still steps at 24 of 601 at its arrival seat: that is the
  level's own ceiling sheet, still open on #987.
- **A wall you look along stops combing into a fence of bright strings** (#989, PR #998). A wall's texture
  level was chosen from how far away the hit was and nothing about the direction you arrived from, so on a
  face nearly parallel to your view one screen column walked many texels along the sheet and the fetch
  answered with whichever texel it happened to land on. The fetch now prices the footprint along the face
  too: it picks a deeper level and spaces its two taps by that footprint, which is the same two texels it
  already read, further apart. Walls you face head-on — and every wall on a flat level — draw the exact
  bytes they drew before; the frame's mean is unchanged to a tenth.
- **A floor above you reads as a floor seen from below** (#421, PR #988). A slab's underside has always had
  its own material, but its joists were read on the level's world-aligned grid, so they ran the same way at
  the same phase as the roof's structure everywhere — a mezzanine overhead still looked like "the ceiling's
  pattern, somewhere else". The joists now run at the deck above, and a slab whose deck lies on the far
  side of that axis is lined half a joist out of phase with its neighbour, which is the cue that says
  *where* the second storey is rather than that there is grey geometry overhead. It is a re-reading of the
  same texels, so no surface changes brightness and nothing changes on a flat level.
- **Walking no longer re-paints the ceiling** (#19, PR #982). Past a certain distance a pixel covers more
  than one texel, and the renderer moves to the next coarser level of the texture. That move used to be a
  whole octave at once, so one 5 cm of travel flipped half the pixel's colour — the roof a metre ahead
  re-painted itself as you walked. It is now a fade across the last half-octave before the flip, handing
  the share to the level the fetch already read. The shares still add to one, so nothing brightens or
  darkens from *where* it is read, and the fade costs no extra texture reads.

### Fixed

- **A hostile stops being placed in a column shorter than itself** (#959, PR #977). The tallest bodies were
  being put into 1.00 m columns: the ceiling itself was drawn correctly, but the frame sheared the top off
  the brute walking beneath it along the ceiling line. Nothing had ever asked a placed body whether it fit
  the air it was put in, though the player's eye and a hitscan window both do. Placement now walks a body
  that does not fit to the nearest cell that does — no extra dice rolled, so the rest of the level is
  unchanged — and a deck the generator garrisons authors enough air above itself for the body standing on
  it, instead of leaving a lit, reachable overlook with nobody in it. Across all four levels no placed body
  now exceeds its cell's ceiling, where the same build with the rule off still puts 14 under one. THE
  STACK's hand-authored seats already fit and are untouched, cell for cell.

### What else is in this release

Six PRs merged since v1.4.41 and five of them moved a shipped pixel — the five above. #1002 changed only
what the diagnostic renderer can say: the underside census now grades that surface by how far its texture
pattern departs from the level's own ceiling sheet at the same pixels, instead of by how bright it is. A
brightness number could not tell a second storey from a plain ceiling at all; on the pose the complaint was
stated from, a plate still wearing the roof's material now scores 0.03 against the shipped 0.84. On two
other sectors the swap alone does not separate yet, because that plane's own lip and albedo terms still
run over it, so the new row reports beside the brightness row rather than replacing it. Every required
check in CI is green at the exact head this release is prepared from.

### Still open

Two of the three picture fixes keep their issues open on purpose. #987 keeps the ceiling tear at RING
TRANSPORT's arrival seat, which lives in that level's own sheet rather than in the shared joint term
fixed here. #19 keeps the radial fan that meets at the vanishing point: this release removes the flip a
player felt as *movement*, not the streak a player sees as a pattern, and the remaining owners of that
streak are named on the issue. #959 keeps the walking half — refusing a walk into a column a body does not
fit would wall the tallest hostile out of most of the map it patrols, and measured 345 of 885 open cells on
level 1 stand 1.04 m or taller, so that half is a product call rather than a patch. And the front page's
frames are older than this build — the re-take off the deployed page is #986, in review as PR #994.

## [v1.4.41] - 2026-12-05

### Changed

- **A storey's far edge stops tearing into a black staircase** (#941, PR #991). Look along the far edge of
  a mezzanine or an upper deck and the top of the frame used to break into a comb of near-black steps one
  cell wide, where the shaded underside band ended and the deck or open air beyond it began. The shortcut
  that paints what a ray crossed far away was paying back *less* light than the distance wash it replaced,
  and it fired on a per-cell test, so the shortfall lined up with the grid and read as holes rather than
  shadow. That arm can now only add light: it may never deliver less than the wash the row had already
  solved for the same pixel. Both copies of the ground-pixel body carry the floor, so off-screen and
  deferred columns agree with the ones on screen. At this build the far-edge row reports no pixel of the
  top 45 % of the frame delivered under luma 1.5 at the two seats checked here. Honest remainder: the edge
  still *steps* — the geometry resolves to whole cells, so the boundary zig-zags, worst column to column
  by more than 130 px at those two seats. This release removes the black, not the stair-step, and #941
  stays open for the latter.
- **The rifle's off-hand fingers curl onto the handguard they hold** (#780, PR #999). At the hip the
  support hand's finger and knuckle row hung in the air just below the part its own fist was gripping. It
  now wraps up onto the guard's near face, which is what an underhand grip on a round handguard actually
  does. Contact rises from 73.6 % to 74.6 % of the hand's visible surface while the surface itself grows,
  and that pairing is the control: the hand was placed *onto* the metal, not hidden inside it. The pistol
  and shotgun emit byte-for-byte the geometry they did before, and the whole row collapses to the fist's
  axis at full aim-down-sights, so the sight picture is untouched by construction. What it does not buy:
  the rifle's remaining 25 % of hand surface is wrist and back-of-hand mass below and outboard of the
  receiver, which is a further increment rather than another millimetre.

### Fixed

- **A grenade and its blast stop at the edge you can see** (#953, PR #973). A grenade thrown at a raised
  slab flew straight through the face the frame paints as a wall, the one your feet refuse and a shot
  stops at, and its arc then snapped to the floor on the far side. Its blast failed the other way round:
  damage was gated on a two-dimensional floor-height difference, so a full-height riser cancelled the shock
  for everyone on both sides, while a same-floor boundary with a slab drawn over it in the ceiling let the
  shock walk straight through. Both consumers now ask the same stored question about the boundary a body
  crosses — deck, tread, walk-off lip or face — which is the question the eye, the feet and the bullet
  already ask, and a body already above the higher lip still carries on over it. A flat level is inert by
  construction, so nothing changes there. A railed lip now lets the blast through exactly as the identical
  open lip does, so a post you can see through no longer switches the shock off.

### What else is in this release

Six PRs merged since v1.4.40 and three of them moved a shipped pixel: #991, #999 and #973, all above.
#975 re-armed and priced an off-by-default A/B for the thin dark strings a dark deck combs into at a
shallow angle, and it ships switched off, so the picture is unchanged — it also removed two dead terms and
made the dev console's `gndmean` report what the build runs instead of quietly switching the build when you
ask. #980 and #981 changed only what the diagnostic renderer prints. Every blocking check in CI is green at
the exact head this release is prepared from.

### Still open

The front-page frames are older than this build: `docs/screens` last moved on 28 November, so they still
show the six-sided drum that v1.4.40 rounded and the torn far edge fixed here. The re-take off the deployed
build is #986, still in review as PR #994. Two of the three fixes keep their issues open on purpose — #941
for the geometric step behind the far edge, #953 for the edge question raised further — and the deck
strings (#952) are still shipped: the shape that would remove them flattens the diagnostic's own control
harder than it flattens the frame, so it remains an A/B and not a look.

## [v1.4.40] - 2026-12-04

### Changed

- **A barrel stops being a hexagon** (#954, PR #992). The drum is the prop the frame shows from every
  angle, and six flat sides cannot make a round silhouette no matter what the shading does: at play
  ranges it presents a flat card to the light, and walking around it the lit flank jumped from face to
  face instead of travelling. The barrel is now built on twelve faces, so its outline reads as a
  cylinder and the bright side moves as you move. Its surface is deliberately untouched — on a prop tube
  the stave seam used to be derived from the face count, so rounding the drum also re-printed it: twelve
  faces came wrapped in twelve staves, halving the stave arc and taking the surface grain to 2.48x the
  deck, which the material census already refuses. The stave count is now authored separately from the
  face count, so the drum gains faces without gaining staves. At this build the prop probe's own rows
  read 14 distinct face levels across the drum 68.6 luma apart — a rounder body showing more facets —
  while its surface grain is unchanged at 1.45 / 0.88 against the deck (bar 0.33) and its lit flank still
  swaps sides as you walk round it. Eight faces was tried and refused:
  at 8 the faces land on the very 45-degree bearings that census walks and the lit flank stops moving at
  all (#954). Crates, lamps and the weapon in your hands keep their authored six faces — on the held rig
  the face count also sets a machined-ring floor that four named parts sit just above, so a silhouette
  change there deletes parts.

### What else is in this release

One PR merged since v1.4.39 — #992 — and it moved a shipped pixel: a drum-sized box low in the middle of
the frame at the seats that draw a barrel, and byte-identical frames in the sectors that draw none. The
build's CI is green, including both smoke lanes.

### Still open

The picture is rounder but not brighter: the same light on a twelve-sided drum covers a few hundred more
deck pixels, which is why the whole-frame average moves by a tenth of a luma and nothing else does. The
front-page screenshots were taken before this change — `docs/screens` last moved on 28 November — so they
still show the flat-sided drum; the re-take off the deployed build is #986, in review as PR #994.

## [v1.4.39] - 2026-12-03

### Changed

- **An edge that stops you now stands up in the frame** (#421, PR #974). The level has guarded its open
  deck edges for a release: walk into one and your feet are refused, no fall. It drew nothing. You met an
  invisible wall over a drop, with a deck in the frame that looked continuous, and you could not tell
  before you jumped — or threw — that the floor ended there. That boundary now carries a low barrier
  standing 0.30 m above its deck, about 60 % of eye height, high enough to read as a rail and low enough to
  see over into the room beyond. It is read from the byte the level already writes and in **both**
  directions of the crossing, so the guard is there whether you stand on the deck or under it, and it is
  capped by the roof over the deck, so it can never poke through a ceiling. Seen from underneath a
  mezzanine, the slab reads thicker and its near edge is a line rather than a fade. Every other term of
  that face — the seam crease, the deck-edge paint, the nosing — stays anchored where it was. Across the
  four sectors the guard now stands at 41 / 45 / 63 / 16 tall edges; the 15 / 15 / 15 / 9 edges it does not
  cover are the level's own authored descents, where a rail would be an obstacle the feet never had.
- **A hostile's arms and legs stop being hexagonal prisms at the setting the game boots into** (#954,
  PR #976). The tube side count was a constant, and the only rounder version of a limb sat behind
  `S.gfx >= 2`, so the faceted silhouette was what almost everyone played with and the smooth one was a
  secret in the menu. The count is now a term of the quality tier next to resolution and far distance:
  PERFORMANCE 6, BALANCED **8**, ULTRA **10**, and the default tier ships the rounder limb. Priced by
  editing the constant and running the real animation probe at twelve bodies, the rounder tier costs about
  1.5 % of the frame and 10 sides 2.0 %, which is why ULTRA stops at 10. Props and the weapon in your hands
  deliberately keep their authored six sides: on a prop the face count is also the ring's seam period, and
  on the held rig it sets the machined-ring floor that four named parts sit just above — a silhouette
  change there deletes parts, so the tier reaches silhouettes only.
- **The ceiling stops changing its mind half a metre from where you stood** (#960, PR #978). A ceiling was
  the one surface in the frame that did not stay put: walk half a metre and the roof overhead was a
  different thing — the room's own vault in one position, a slab underside with hard stair-stepped edges in
  the next, in the same part of the frame, with the seam at the far wall stepping like a staircase. A ray
  leaving a low ceiling into a taller room arrives at a surface further out than the march is allowed to
  travel, so the march gave up and handed back the plane it was given, which paints a slab's underside past
  the slab's own edge and re-decides which cell supplies the answer as the camera moves. The walk now
  extends once to that ceiling's own solve and the existing per-cell arrival test answers it — the same
  test and the same riser test, no new answer type and no plane the grid does not carry. This is the mirror
  of the floor fix (#518): where the level holds no ceiling above the plane a flat sector pays one compare
  and no walk, and the floor half's arithmetic is untouched.

### Fixed

- **The shotgun's off hand comes onto the pump it holds** (#780, PR #979). At the hip — the pose
  almost every frame is in — the support fist sat beside the pump with its mass painted outward, so the
  hand read as a flat plate pressed against the fore-end and the part it grips was hidden behind it. The
  fist's seat moves 5 mm inboard: same hand, same size, same fingers, same knuckle row. Contact with the
  weapon goes from 3569 to 3705 of 4512 hand pixels and the surface touching no metal falls from 258 px to
  169, at an unchanged hand area — the same hand placed onto the part, not a smaller or higher one — and
  the shell count rises because the fist that stops covering the pump stops painting it out. Aimed down
  sights is unchanged to the pixel.

### What else is in this release

Four PRs merged since v1.4.38 and all four moved a shipped pixel: #974, #976, #978 and #979. Both smoke
lanes print `SMOKE PASSED` at this build, with the flat lane's raster median inside its own paired gate.

### Still open

The guard at a deck edge is a plain face, not a rail: nothing stands above the deck line as geometry, so
from far off an edge reads as a step in the wall rather than a barrier, and the mezzanine underside's own
look is still open on #421. The rounder limb is a silhouette change only — a six-sided prop and a
six-sided weapon are still in frame beside an eight-sided enemy, by the ring-floor decision above. The
rifle's support hand keeps its printed 26 % contact debt: the shotgun's 5 mm move drops it to 24 % only by
sliding about 200 px of hand *behind* the handguard, which hides the hand instead of gripping with it, so
the rifle stays where it was seated. And the roof's panel-to-panel mismatch is untouched here — #960 made
the ceiling stay put, not one continuous surface.

## [v1.4.38] - 2026-12-02

### Changed

- **In THE STACK the floor above you is now a floor, not a label** (#421, PR #917). The mezzanine deck used
  to stand at exactly the height of the hall's own ceiling plane, so looking up under it showed the hall
  roof: nothing in the frame said *there is a room up there*. It now stands one quantum (0.25 m) higher
  with its roof line unchanged, which lets the slab's underside win as a plane of its own. Measured at the
  arrival seat on this build, the columns within 12 m that have a floor over their head go from 6 to 20 and
  the soffit those seats actually resolve from 3,008 to 10,151 pixels, hanging 1.00-1.25 m over an eye at
  0.50 m instead of at the 4.00 m roof. The climb up to it now turns at (4,5) rather than running four
  quanta in a straight line, so the run no longer hands you off its far edge.
- **A hostile between 4 and 8 m keeps the surface he has at 8 m** (#922, PR #950). The work in the last
  release stopped him going flat across the middle of a fight; the very close end was left open, and he was
  still flattest at the range a firefight actually happens at. Two authored numbers in the body mesh close
  it: the near-field structure slope goes from 2.093 to 2.60 luma per screen pixel, and the ceiling's
  projected-period gate moves from 49.7 px to the 40 px where that level reaches the ceiling, so the two
  branches are one line again at the higher level. In THE STACK his torso seam reads 1.67 luma/px at 4 m
  against 2.02 at 8 m, ratio 0.82, where it read 1.35 against 1.87 for a ratio of 0.73; the same walk in
  the other two measurable rooms lands at 0.88-1.01 and 1.01-1.03. Nothing past about 17 m moves.
- **The underside of a storey stops streaking along the ray** (#19, PR #962). That surface was the last one
  in the ground pass answering a pixel with a single texel, and every filter built for this issue ran on the
  level's own ceiling colour and was then overwritten by that point sample — which is why the spokes
  survived five earlier rounds of knobs. A texel read at one point on a plane seen edge-on stretches into a
  wedge narrowing at the vanishing point, so the underside now takes the same pair of taps (or the same
  quartet where a pixel covers less than a texel) the ceiling body just worked out, at the same offsets, in
  both copies of the ground pixel body. It is a mean-preserving average, so nothing is brightened and a
  pixel covering a texel or less keeps the byte it had. It landed reading 35 / 64 / 32 / 23 per sector, and
  on this release's head it holds at 32 / 62 / 29 / 23 — every one at the accepted look against its own bar
  of 49 / 78 / 29 / 25 + 4 — once #966's bake prefilter below is in the tree, with along-row detail
  18 / 26 / 31 / 22 where a textureless roof gives 11 / 14 / 13 / 12: quieter, and not softer.
- **A roof stops fanning its own relief into spokes** (#19, PR #966). The texture bake derived each texel's
  x-tilt from a raw one-texel difference of the height field while its y-tilt already read a blurred one, so
  anything finer than a texel entered the sheet as a per-texel normal flip. No mip level can carry that, and
  a ground pixel whose footprint is a long thin strip down the column swept it into the spokes that meet at
  the vanishing point: the alias was written into the bake and the fetch only read it. Both relief gradients
  now come off one band-limited field, on the six ceiling sheets, with the ceiling family's speckle taken
  from 5 down to 2; walls, decks and props keep their shipped taps byte for byte as the control, and cavity
  occlusion stays on the raw field because an average carries no direction to alias along. Per-sector
  ceiling streak goes 35 / 64 / 32 / 23 -> 32 / 62 / 29 / 23, the near band 69 / 117 / 53 -> 58 / 110 / 42
  and ABATOIR's 4-12 m band 152 -> 74, while structure holds at 18 / 26 / 31 / 22 against a textureless
  roof's 11 / 14 / 13 / 12. Frame means move by at most three tenths.
- **The edge you can fall off is now an edge that stops your feet** (#421, PR #971). An edge your feet cross
  into a fall of more than one quantum was authored as an open drop on every shipped layout, so the open side
  of every raised band was a walk-off and the second storey had nothing at its lip. The guard is authored
  there now, derived after the grid is the grid from the two tests that already decide what a fall *is*: a
  descent the level authored, a pit rim, and a landing with no route back stay drops; everything else is a
  deck edge and takes the guard. `node tools/view.js vert` on this head counts 56 / 60 / 78 / 25 tall drop
  edges across the four sectors, of which 41 / 45 / 63 / 16 now carry the guard and 15 / 15 / 15 / 9 stay
  walk-offs, every one of those an authored descent rather than an omission. The guard answers feet and not
  a calling convention, so walking to the lip stops you spelled either way, a body the arc has lifted off its
  deck still gets down, and a grown probe is not refused by a boundary standing past it. The picture is
  untouched: only the derived stop on the high side of a guarded edge changes.
- **The hand on the rifle reads as a hand** (#780, PRs #963, #967). Two hip-pose numbers in the view-model
  mesh. The off hand's knuckle heads are now set by the lens on both fists instead of being the strong
  hand's row reflected, so the support hand arrives as four masses rather than the flat plate of its own
  back; and the rifle's fist gives up less of its radius at the hip, 0.40 -> 0.35, so the wrapped hand shows
  more hand and more contact. Rifle hip fist paint 963 -> 976 px and on-weapon contact 2708 -> 2721 px, the
  magazine count unchanged at 1172 px against its own 8 % bar, and the aimed-down-sights fist is unchanged
  to the pixel.

### Fixed

- **THE STACK's flights are walkable again** (#951, PR #968). One authored plan mark put a fixture's body and
  its light in the same cell, and a flight in THE STACK is one cell wide: a 0.80 m post with a 0.442 m grown
  footprint in a 0.44 m corridor left the disc nowhere to stand, the post was too tall to mantle, and the
  stairwell read as a wall with the deck above it unreachable by that route — at every seed, in all four of
  the level's lamps. The light stays exactly where the plan put it, because a lightmap value blocks nothing
  and a lit flight of treads is the picture the lighting passes were written to deliver; the post steps onto
  the nearest deck that is not part of the route. Nothing is re-dealt and no dice are drawn.
- **A storey's far edge stops arriving as a hole** (#941, PR #955). Past the far radius a ray that left the
  level answered with almost nothing — red 3, green 0, blue 0 — in one of the two copies of the ground pixel
  body, while the other copy answered the same ray near 21 lumas. The missing term was the fog-weighted air
  colour, never assigned in that copy; out where the void share saturates, every other term in it is
  multiplied by about zero, so the one that should survive was the only survivor's source. Because queued
  columns arrive in runs of one cell crossing, the shortfall drew one step per cell: a comb of black along
  the far edge of a deck. That term is now assigned from the share and fog colour already in scope,
  mirroring the row copy. At the two seats the issue names, pixels landing under luma 1.5 go from 477 and
  277 down to none, and the frames do not get brighter to buy it (+0.1 to +0.2 luma).

### What else is in this release

Eight PRs merged after the base this release was prepared from and are therefore in this build too. Five of
them moved a shipped pixel and are noted above: #966, #963, #967, #968 and #971. Three did not — #969, #970
and #972 land their arms behind switches that ship off, so main's picture is their picture pixel for pixel —
and two of those three are worth naming anyway, because they are the reason the last two rounds of #952 were
aimed at the wrong term: reading the walk-depth knob with no argument used to *set* it to a value the
renderer never ships while reporting it as shipped, and that is how a dark deck's grazing strings came to be
charged to a fetch path that does not run (#969). The row that prices those strings now sits in
`node tools/view.js mip` at four grazing seats, reported and not gated, with the coarse share named as the
term that owns them (#970, #972).

The census that kept the open deck-edge defect invisible counted *bands*, and a band can have four open sides
a player strolls off: `node tools/view.js vert` now answers, per sector, what stops you when you walk into
each tall drop edge — the population the guard above was written against, which until #961 could not be
stated at all. `node tools/recap.js check` on this head reports that no front-page capture is bound to this
tree's shipped blobs and that one bound build paints differently, so the README's eight frames owe a re-take
off a build carrying this release; that debt is printed on every run and gated under `STRICT=1`, and it is
not claimed closed here. Both smoke lanes print `SMOKE PASSED` at this head, as do `vert`, `mip` and `alt`.

### Still open

What the new guard does not do is show you anything: it stops your feet and keeps the deck's nosing, and the
post or rail that stands above the deck line is still open on #421, alongside the 15 / 15 / 15 /9 walk-off
edges that are the level's own authored descents. #941's far boundary still resolves one cell at a time where
the march stops, which is now a resolution limit rather than a hole; the residual ceiling fan on #19 is
charged to the near-field ceiling material and not to the deck's look; the dark deck's strings on #952 belong
to the coarse share of the graded blend, and the one shape tried against that share so far came back a blur;
and the front page's frames still owe the re-take named above.

## [v1.4.37] - 2026-11-27

### Changed

- **An enemy at fighting range looks like armour, not painted card** (#922, PRs #939, #944, #946). A hostile
  4-8 m away — the range a firefight actually happens at — arrived as sheets of flat colour joined at one
  hard vertical edge, and he got *flatter* as he closed: between roughly 5 m and 17 m he held one dull value
  and only sharpened again at arm's length, so the thing you have to react to read as a lesser surface than
  the wall behind it. Three authored numbers in the body mesh close that. His torso seam now runs twice
  across his own box instead of once, so twice as many edges arrive through the same brightness swing; that
  seam now travels *up* him as well as around him, which is the difference between a set of vertical ridges
  and a mottled body; and the structure level is made to hold from the eye out to about 17 m instead of
  plateauing across the middle of a fight. Read on a body walked in from 8 m, his own structure now stays
  near its 8 m value at 4, 5 and 6 m in two of the three rooms that can be measured there, where it used to
  dip by a visible margin. This is not a brighter enemy and not a bigger silhouette: past about 17 m he is
  unchanged byte for byte, and no pixel outside his outline moved. Still open on #922: the very close end,
  where the pattern is no longer the limit and the amplitude ceiling is — in one sector's seating room he
  stays about 1.3x softer at 4-6 m than at 8 m.

### Fixed

- **The top of the frame stops tearing into a black staircase** (#941, PR #943). Look up at the storey above
  you and the line where its underside ended used to arrive as a comb of pure-black cells, stepping once per
  room cell across a third to a half of the frame at the seats you actually spawn at — and it was the first
  thing the eye caught, ahead of the room itself. It was neither missing geometry nor a missing light. The
  dark crease drawn along a deck edge removes 84% of a pixel's light whatever that pixel was carrying, so on
  a far face the raycast had already left nearly dark, it delivered nothing at all, one cell at a time along
  that boundary. The crease now has a dark floor: it may not drive a pixel under the least light the level
  generator counts as a surface that is actually lit, and it applies only to the pixels it was already
  crushing. At the two headless seats that showed the defect, pixels arriving under that floor go from 600
  and 1076 down to none, and the frames do not get brighter to buy it — the light was redistributed, not
  added, and the sector's overall exposure lands where it shipped. The edge is now a continuous dark line
  rather than a hole. It still steps by whole cells at the far end of a long view, which is a resolution
  limit of the walk rather than a black gap, and that stays open on #941.

### What else is in this release

No other merged work moved a shipped pixel. What the two fixes above are measured with got stronger: a slow
turn can now be captured with a hostile half outside the edge of vision, so "he keeps his surface at every
heading" became a claim about the frame edge and not only about the centre (#942); a body walked from 8 m to
arm's length now prints his own structure at each range against his own 8 m reading, which is the number the
fix above is written in and had no row behind it (#945); and a storey's far edge is now counted by the
shipped picture itself — stepped columns, worst single step, and pixels landing under the dark floor —
instead of by a throwaway script rewritten per attempt (#947).

## [v1.4.36] - 2026-11-26

### Changed

- **ABATOIR CORE's ceiling stops being a dark lid** (#495, PR #935). That sector drops you into a tank room
  whose roof covers 42% of the opening frame, and the roof arrived at barely three quarters of the
  brightness of the floor you stand on. It now arrives at **0.80x** its own deck — ceiling 63.4 over a deck
  of 80.0, against **0.74x** (60.6 over 83.7) measured on the previous build in the same harness — and the
  range-bin median, the ratio at the distances the eye actually judges the roof at, goes **0.54 -> 0.59**.
  The light was traded, not added: the sector's ceiling dose was lifted and most of it paid back out of the
  deck that roof covers, so the room's overall brightness comes back at the number it shipped with: what
  changed is where the light sits inside the frame, not how much of it there is. The rule that a roof may
  never out-value the floor beneath it is untouched, and the ceiling-under-deck check stays green on all four
  sectors. THE STACK's roof is the one still short of its own deck — 0.67x at its arrival seat — and that is
  a ceiling with no surface of its own at range rather than a dark one, owned by #421.

- **An enemy at arm's length keeps his own surface** (#922, PR #938). Up close, a hostile's torso arrived as
  flat coloured sheets: his own seams carried about half the on-screen slope of the wall directly behind
  him, in exactly the range a fight happens in. The near-field seam that draws his form is now cut at the
  steepest level the renderer's own zero-mean rule can carry without tipping into a one-sided wash. Measured
  before and after in one harness at the same three seats, the inside of a torso delivers **0.83 / 0.99 /
  0.96** luma of slope per screen pixel against rooms of 1.58 / 1.81 / 3.58 — ratios **0.52 / 0.55 / 0.27**,
  up from 0.50 / 0.52 / 0.25 — while the check that catches a body paying for its structure with brightness
  instead of surface stays inside its floor on all three, and all 127 contrast rows stay clean. The distance
  at which his body stops being drawn this way moves with it, to roughly 11 m for a brute by the renderer's
  own crossover arithmetic; past that he is unchanged, and no pixel outside a silhouette moved. What is left
  in the busiest room, where the wall behind him is still the busier surface at 0.27, is his colour against
  that wall rather than his shading — that is #611.

### What else is in this release

No other merged work moved a shipped pixel. The live-page timing instrument behind the turn-cost question
grew up: it now prices the window that times the measurement as well as the frame, times only the frames in
which the view actually changes, splits the shadow pass into its two costs and says when a switch never
armed, runs every ablation beside an inert control that switches nothing, and refuses to attribute anything
from a sector whose gap has already closed or from a run that had nothing to measure (#728, PRs #933, #936,
#937). The recorded reference digests were re-derived against the build that ships (PR #935).

### Still open after this release

- **Turning on the spot is still dear** (#728). The instrument to price it is now in place; no single heading
  has been shown to account for the ~4x spread across a circle, so the turn itself remains the cost.
- **An enemy is painted in his room's colours at 10-16 m** (#611, PR #809 in rework) — the other half of why
  he arrives a beat late in the busiest rooms.
- **THE STACK's roof** at 0.67x, and **ABATOIR CORE's far bins** at a 0.59x median inside the now-green 0.80x
  aggregate: past the draw radius the roof has no light of its own to spend, and #495 was closed on that as
  named debt rather than a fourth dose.
- **The front page's screenshots predate both changes above.** The shipped-bytes bind in the front-page check
  now names one build whose pixels paint differently, so a re-take off the deployed build is owed (#931).

## [v1.4.35] - 2026-11-25

### Changed

- **A hostile at fighting range keeps the light his room keeps** (#922, PRs #924, #930). An enemy four to
  eight metres away used to arrive dimmer than the wall directly behind him — his own lit/shaded form was
  also scaling the room's light down to roughly three quarters of itself, so he resolved a beat late as a
  flat coloured card rather than as a body, in exactly the range a fight happens in. Two numbers in the
  character renderer moved. The form ramp is now centred on the room's light instead of multiplying it, so
  the lit/shaded spread stays and the room's light arrives whole; and the torso seam's near-field gate now
  sits at the distance where that shading law crosses over on its own, where it had been parked at a
  distance borrowed from a list of saved screenshots — 4.4 m, i.e. inside combat range, which is where his
  surface had been flattening out. Measured at the four sectors' spawn seats at 8 m, his delivered brightness
  against the surface behind him at the same pixels went from -27.1 / -26.5 / -9.7 / -10.9 lumas to
  -15.8 / -19.6 / +8.0 / +7.9 across ARCHIVE SUBLEVEL, RING TRANSPORT, ABATOIR CORE and THE STACK, against a
  20-luma bar, with every moved pixel inside his own silhouette and the room behind him unchanged. The gun
  in your hands keeps its own shading and props keep theirs, so this is his body and nothing else.

### What else is in this release

The rest of the merged work moved no shipped pixel, and is listed so nothing here reads as more than it
is: a gate and a live-page instrument behind the pickup relight, so a health kit's own pixels can be
isolated from a running frame and a later change cannot quietly flatten it back into a card (#862, PRs
#926, #928, #929); a turn-cost read that re-tests its own timer and its own sampling order (#728, PR
#932); and the front page's eight frames re-keyed against the build that ships (#925, PR #927).

### Still open after this release

- **ABATOIR CORE at 16 m** still reads 22.7 lumas under the surface behind it against the 20 bar. The light
  path is now paid at that seat; what is left is the enemy's own colour against that wall, which #611 owns
  and PR #809 has in rework.
- **Turning on the spot is still dear.** The merged read found no single heading that pays for it — what a
  turn costs is the turn itself — and it contradicts an earlier reading of the same sweep, so the ~4x
  spread across a circle is unreduced and still owned by #728, with PR #933 open on the method.
- **The front page's screenshots predate this change.** They are pinned to the build before the body
  centring; a re-take off the new deploy is owed (#931).

## [v1.4.34] - 2026-11-24

### Changed

- **The lip of the floor you are standing on reads as an edge** (#517, PRs #915, #918). Stand on a raised
  band — an upstairs reached by steps — and look off its edge. That line used to be painted as a slab face at
  the boundary's own distance, while a ray landing on it actually arrives up to 3 m farther away: the lip
  looked like a near wall hanging in the air, and a body standing just past it lost a scan-line to the depth
  buffer. The deck now runs up to the lip and whatever is honestly behind it runs past, with a lit crease
  marking where walkable surface stops — for a drop of any height, not just a one-quantum stair tread. The
  crease also keeps its depth when the room is bright: measured at THE STACK's face lip the edge had thinned
  to 43% contrast in a lit room against 84% in a dim one, and it is now lit independently of the deck, so
  "where can I shoot over" and "where will I fall" stay readable with the lamps on. A step up, a flat room
  and a dark deck are unchanged.

- **ABATOIR CORE's ceiling stops being a lid** (#495, PR #794). In the sector that drops you into its tank
  room, the surface over your head read 0.63x the brightness of the floor you stand on and covers 42% of the
  frame — nearly half the picture was a black sheet. It now reads 0.74x, arriving as a lit material with its
  own shading. The rule it is graded against is unchanged and still asserted — a roof may not out-value the
  deck it covers — and the other three sectors are byte for byte what they shipped: this is one authored
  number on one sector.

### Fixed

- **A descending staircase stops striping inside its own faces** (#904, PR #907). Looking down a flight, the
  staircase's own area was combed with thin vertical light/dark bars repeating down the treads while the
  silhouette was already correct. Down a flight, the depth answer for a face was decided by which way an
  identical distance happened to round when stored as a 32-bit float, and the answer flipped from column to
  column. The tie is now settled in one comparison; the flight reads as one continuous surface from the top
  tread to the bottom, and the dealt-room and moving-body censuses are unchanged.

- **Past a deck's edge you see the floor your ray arrives at** (#518, PR #912). Near the edge of a raised
  deck, the ground just past the drop was the deck itself stretched to the horizon — same texture, same
  brightness, at the deck's distance — which made a platform's edge stop being somewhere you can fall off and
  made a pit read like a table seen from above. The floor march now applies its own arrival test when it runs
  out of reach instead of handing back the plane the pixel was queued on, so a column past a lip is painted at
  the surface and distance it actually reaches. A flat level cannot satisfy the test, so it costs two compares
  and moves no pixel.

- **The project page now shows the build that ships** (#910, PRs #911, #913, #914, #919). Each of the eight
  frames carries the build its pixels were shot from, the check that keeps that claim honest covers every file
  the page actually serves — `index.html` and the eleven scripts it loads, twelve blobs in all — and a file
  that changed without moving a single pixel no longer forces the whole set to be re-shot. The set has been
  re-taken in one pass off the deployed build, so on the game this release ships `node tools/recap.js check`
  answers `SHIP-BIND`: those twelve painting files are byte-identical to the build these eight frames came
  from, and no re-take is owed.
  When a page and a build do disagree, the page now says which side is behind instead of quietly agreeing with
  itself.

### Known limitations

- Looking **up** at a raised floor from the deck below is still the weakest frame in the game: that slab's
  underside wears the level's ceiling material, so from below the second storey can still read as a lid with
  no visible floor over it. That is #421 and #495's remaining sector — THE STACK still arrives with its roof
  at 0.67x the deck under it, the last one under the bar.
- This release fixes the floor half of the past-the-edge case only. Ceilings past a lip still answer the
  plane they were queued on (#518's ceiling half).

## [v1.4.33] - 2026-11-23

### Changed

- **The level keeps going behind a pit's lip** (#829, PRs #898, #903). Walk up to a pit, a raised deck or a
  mezzanine and look at it. Past the edge the frame used to stop answering: the wall standing behind the lip
  was simply absent, so you saw open deck where a room went on, and a body on the far side was inside geometry
  you could shoot through. Two changes fix it. The march that finds faces was spending a slot on every lip a
  column crosses, and on a step-dense column the second and later lips land in screen rows the first lip
  already owns — those faces are now marched past without taking a slot, so the slots go to faces that can
  actually change the column. And the face budget goes from four to eight. On ABATOIR CORE's two dealt cameras
  that is 3,860 and 4,332 pixels changed near the centre of frame, and 6,834 across a band of THE STACK where
  the far wash used to answer; the other six dealt cameras are byte for byte what they shipped. In RING
  TRANSPORT, the sector that paid for extra faces and got nothing, columns hitting the old cap go 59 → 0 and
  the frame is unchanged. What stands behind a lip is now part of the picture rather than a gap in it; the
  overlook-a-storey-up aiming case the same issue filed is still open there.

- **Jumping clears a lip the body is already flying over** (#893, PR #902). The game's one movement test took
  no altitude, so a riser blocked a body whose feet were half a metre above it exactly as it blocked a walker.
  A jump therefore cleared nothing at any width. Now, for a body the physics has lifted off the ground, a
  cliff stops being a stop when the feet are within one step of the far side's floor and that column is one a
  body can stand in. Measured: 1-, 2- and 3-cell pits whose floor is 1.00 m down are crossed at sprint and
  1- and 2-cell pits at a walk, landing on the far deck, where every one of those cases previously ended with
  you on the pit floor. Walking, stepping, falling, fall damage, bot movement and the generator's own
  reachability walk are answered exactly as before — 2,152 directed boundary crossings of a dealt level agree
  with the grounded answer, 0 disagreements.
- **A half-wall is now a handhold at the height a crate is** (#893, PR #908). Jump at a ledge whose deck stands
  0.75 m above the one you are on and you land on it. It used to stop you at the lip, while a crate with exactly
  the same top could be vaulted — the game priced "how high can I lift myself" twice and the two prices differed
  by 3.6 cm. One number now prices both, read off the same window props already used. A full 1.00 m storey still
  refuses and a 1.00 m pit still cannot be jumped out of: the arc tops out at 0.464 m and a storey is deliberately
  left off the jump. Walking, stepping and every pit row that was already gating are unchanged.

- **A fall moves the eye instead of teleporting it** (#894, PR #905). The camera's height was re-derived from
  the body and clamped into the band of whichever column you were over, and a pit's ceiling is the neighbouring
  deck's floor — so the frame your feet crossed the lip, the view dropped about half a metre in one frame and
  then sat completely still while the rest of the fall happened (for a 1 m drop, motionless through the first
  ~0.35 s of a ~0.45 s fall). The top of every jump on a normal deck was flat for 9 frames for the same reason.
  While the feet are unsupported the eye now takes the body's altitude with the floor guard still on. Jumping
  and going over a lip read as a curve. Standing still in a room is byte-identical.

- **The rifle's fore-end and magazine are round** (#780, PR #901). The rifle is the gun the off hand actually
  grips, and its fore-end was a flat polymer plate with the fingers painted out behind it and the magazine a
  dark slab, so the weapon stopped reading as the thing being held. Both parts are now eight-sided prisms
  inside the envelopes they already occupied, with two polymer rails along the handguard's flanks putting back
  the width the round section hands over. Same silhouette, different surface: the facets catch the light at
  different angles, so the mass the fingers wrap has a near side and a far side. The census that prices exactly
  this — render the rifle at the hip, then again with every round part deleted — went 188 px → 1,172 px against
  its own 1,117 px bar, so the rifle's held-parts row reads MET for the first time. The sight picture is
  unchanged. Pistol and shotgun are untouched.

- **Walls hold their grain instead of shuffling at range** (#889, PR #900). The last four wall textures whose
  slow mottle was authored finer than a 128-texel sheet can hold — brick, concrete, the tech panel and the
  slab — now carry that detail at the sheet's own ceiling, at unchanged amplitude, octaves and gain. This is
  the remainder of the rule applied to the other wall tiles in v1.4.32: the shimmer that sat directly behind
  whatever you were reading at six metres is gone, and every tile keeps its brightness, its grain and its place
  in the room's light.

- **The front page shows the build that ships** (#895, PR #906). All eight screenshots are re-taken off the
  deployed game after the wall march landed, and every caption figure re-measured off those frames. Where a
  frame barely moved, its caption says so.

### Fixed

- **A shallow pit is no longer a one-way hole** (#893, PR #902). Jumping out of a 0.50 m pit returns you to the
  deck instead of leaving you standing on the pit floor.

Not in this release, and known: a descending staircase stripes inside its own faces (#904, PR #907 in
review); the pistol's carried parts are still painted out, at 15 px against an 845 px bar, because that envelope
holds no round geometry at all (#780); and three older look items — a room
with no wall inside its own rect, a prop reading as a hole in its own deck, and an enemy wearing his room's
hue — remain in rework (#860, #695, #611).

## [v1.4.32] - 2026-11-21

### Changed

- **A floor above you now looks like a floor** (#421, PRs #886, #890). Walk under a mezzanine and look
  up. The surface over your head used to wear the level's roof sheet — same material, same grain, one
  straight edge — so a storey somebody could stand on above you was indistinguishable from a ceiling, and
  you could not see where that floor ended. It now has its own material: plate over joists, baked into the
  texture chain so the joists stay legible at the 1.5–4 m a second storey is actually seen from instead of
  dissolving into flat plate. And the slab's end is no longer a soft fade you cannot point at — the same
  darkness is folded to one side of a split, so what you get is a shadow gap, a lit lip, then the roof. The
  steepest edge in the frame now sits on the boundary you shoot over. Measured on this build, the median
  step across that edge reads 58.8 / 72.8 / 29.9 / 67.7 lumas at the four sectors' look-up seats, against
  that row's 15-luma bar. The band's own average brightness is held by construction, so an overhead surface
  still cannot out-light the deck you stand on: this is structure, not a brighter ceiling.
- **Stone floors stop streaking toward the horizon** (#19, PR #885). Crossing a stone deck — ARCHIVE
  SUBLEVEL and THE STACK especially — used to lay thin comb-lines across it running back to the vanishing
  point. The floor textures carried detail finer than their own sheets can hold, and a shallow-angle fetch
  smears that leftover alias into spokes. Every deck term is now painted inside its sheet's own limit at the
  same strength, so a bay reads as one continuous surface. Nothing got blurrier or brighter: on this build
  the floor streak measures 30 / 33 / 60 / 38 against a worse 34 / 40 / 73 / 42 from the plain
  one-dimensional mip control, and the room light is what it was.
- **A wall keeps its grain instead of crawling when you back off** (#889, PR #891). At six or seven metres
  the walls used to shimmer and shuffle as you strafed, sitting directly behind whatever you were trying to
  read. The grain was authored into the wall textures finer than a 128-texel sheet can hold, worst on metal,
  grate and the tech panels. Thirteen of those terms, in nine of the ten wall tiles, are now painted inside
  that limit at their original strength, so every wall keeps its brightness, its grain and its place in the
  room's light. This is the rule the roofs got in v1.4.31, applied to the walls.
- **The front page shows the game that ships** (#882, PR #887). All eight screenshots are re-taken off the
  deployed build, so they carry the slab-edge band, the joist spacing and the deck repaint. Where a frame
  barely moved, its caption says so, with the percentage of pixels that differ from the frame it replaces.

### Fixed

- **The shotgun's pump is no longer hidden by the hand holding it** (#780, PR #892). At the hip — the pose
  almost every second of play is in — the pump handle sat at the same depth as the fist gripping it and was
  painted out, so the weapon read as a solid block rather than a pump-action. It now comes 6 mm nearer the
  eye, arm and hand together. On this build the row that measures whether a carried part is actually drawn
  clears its bar for the shotgun: 999 px against a 992-px bar. At the shoulder nothing changes — aiming
  down the sights builds exactly the pixels it built before.
- **The fist holding your gun has knuckles** (#780, PR #897). The widest thing about the hand was the smooth
  barrel of its back, so one surface stood in front of every finger and the hand read as a flat plate
  pressed against the weapon. Four knuckle heads now sit on the eye side of that barrel, on the same pitch
  as the fingers they belong to, and the part being gripped shows in the gaps between them. Under one light
  the hand breaks into separate masses instead of being one edge with lines drawn on it. Hip only — the
  sight picture is untouched.
- **A release that waits in review no longer lands on an already-red main** (#884, PR #888). The clock on an
  outstanding publication step was started from the commit that authored the release files, which sits on
  the release branch and only reaches main when its PR merges — so a release PR held in review for over an
  hour went red ten seconds after merging. The clock now starts at the merge, and the guard and the tracker
  describe the same debt the same way.

Not in this release, and known: looking past a pit still stops at the lip on some seats — the march beyond
the fourth face is in rework (#829, PR #898), though the measurement that filed it is now a gate that can
fail (#896); the streak in the first four metres of a floor is magnified detail rather than minification,
so this repaint does not address it (#19); four wall mottle calls share a helper with the floor sheets and
remain past the resolution limit (#889); the pistol and the rifle still have their carried parts painted
out, at 15 px and 188 px against bars of 845 and 1167 — on those two guns it is the weapon's own housing
doing the hiding, which is a placement problem and not another pass at the hand (#780); a prop standing in
its own light pool can still read as a hole in its deck (#695, in rework); and an enemy at range can still
take on his room's hue (#809, in rework). Two merged PRs changed no pixel: #896 added a census row, and
#888 changed release timing only.

## [v1.4.31] - 2026-11-20

### Added

- **A floor above you now reads as a floor** (#421, PRs #879, #880). Walk under a raised deck and look
  up. The underside used to be a flat sheet with one hairline where it ended, and it had the same
  flatness as the ceiling over the rest of the level, so "there is a storey over my head" was something
  you had to remember rather than see. The slab's end now carries a shadow band about the width of a
  hand, which puts the darkness exactly where the floor stops: the step across that edge measured
  10.4 / 13.6 / 2.7 lumas at the three seats that can score it, against a 15-luma bar, and reads
  19.4 / 19.1 / 25.9 now. And the joists under the plate are spaced at 0.77 m, a real joist's pitch, so
  the lining is still legible at the 1.5-4 m a second storey is actually seen from instead of dissolving
  into a flat panel. Neither change dims anything: the luma the shadow band takes off the edge is paid
  back onto the rest of the plate, and the rib's own shadow area is unchanged, so no lamp pool and no
  room's average brightness moved.

### Changed

- **Your own gun's faces turn instead of sitting flat** (#824, PRs #873, #874). The weapon in your hands
  is the closest object in every frame and until now it was the flattest thing on screen: the slide, the
  frame and the grip each read as one value, so in a close fight the biggest mass in the lower right
  looked stuck over the room rather than standing in it. Each part now carries one slow ramp across its
  own face — lighter toward the side that faces the lamp, darker toward the side that faces away — so the
  top of the slide reads ahead of its flank. The gun is no brighter: the same average light arrives, it
  is only moved inside each face, and the ratio under a lamp and while firing is unchanged. The hands,
  the sleeve and the muzzle flash are untouched. The issue now carries a before/after pair of the resting
  pose taken at the same seat, with the recipe to re-take it.
- **Health kits, ammo, armour and grenades answer the room's light like everything else does** (#862,
  PR #868). Pickups were the one class the scenery lighting law never covered, so a health kit on the
  RING TRANSPORT deck was the loudest object in the room — 142 lumas of itself against a floor of 63 —
  and its near-white shell was pinned to pure white before any light reached it, which means no lamp
  could answer it at all. They now pay the same four terms as a crate: the room's fill, face shading,
  the clip and a rank. A kit is still the brightest prop you can find across a room — about the
  brightness of the deck it stands on, instead of blown out — and the orb and the portal, which make
  their own light, are unchanged.
- **A roof reads as one surface instead of a fan of stripes** (#19, PR #881). Standing under a low roof,
  the ceiling came back as light and dark wedges running to the vanishing point, in every frame with a
  ceiling in it. The ceiling textures were painted with detail finer than the sheet they are drawn on can
  hold — up to 280 repetitions across a sheet that can carry 64, and one of them with louvre slats a
  pixel and a half apart — and a fetch across a floor or roof at a shallow angle smears that leftover
  alias into spokes. Every ceiling term is now painted inside the sheet's own limit at the same strength.
  You give up a little grit on the roof and get back a ceiling with readable bays; each tile keeps its
  own colour, brightness and place in the room's light, so no room got brighter or darker. The same
  spoking over open FLOORS is still there and needs its own fix.
- **The front page shows the game that ships** (#876, PRs #877, #878). All eight screenshots are
  re-taken off the current build, so the held weapon carries its new face shading and the wall fittings
  appear where they now stand. Where a frame barely moved the caption says so, with the percentage of
  pixels that differ from the frame it replaces; the pit-floor caption's contradictory numbers are
  replaced with what actually changed in that frame.

Not in this release, and known: the spokes over a level's wide open floors are still there — the roof half
of that defect is fixed here and the floor half is not (#19); a prop standing in its own light pool can
still read as a hole in its deck (#695, in rework); and an enemy at range can still take on his room's hue
(#809, in rework). One merged PR in this release changed no pixel: #860's wall fitting gained a check row that fails
when the pass that places it is switched off, so that fixture can no longer silently stop being dealt.

## [v1.4.30] - 2026-11-19

### Added

- **A room now has a light on its own wall** (#860, PR #869). Every light in the game used to stand on
  the floor — a post in the middle of a room, or a pendant over the circulation — so everything above
  shoulder height was bare paint under a dark roof, and ARCHIVE SUBLEVEL and THE STACK arrived as a wide
  lit deck, a band of unlit wall and a lid. There is now a bolted mounting plate high on a room's own
  wall with a cove over a warm lens you can see, and the wall under it reads lit instead of bare. It is a
  drawn object, not a brighter square: the plate, bolts and the spill running down the face are painted at
  boot like the other wall fixtures, and the light it carries is an ordinary source that states which
  floor it stands on, so it cannot brighten a column it is not standing in. One per room, two on a wide
  perimeter, and no lamp that was already dealt was moved to make room for it.

### Changed

- **ABATOIR CORE wakes you facing the storey its own generator raised** (#353, PR #859). That sector's
  arrival heading used to be a constant pointing down an empty corridor — nothing inside 6 m, the nearest
  geometry 9.5 m away — while the other three sectors derive theirs and arrive looking at a volume above
  them. It now derives the same way, and the dealt seat sits with a deck 3.0 m in front of it, so the
  first frame is a room with a floor you can see the edge of instead of a tunnel. Three of the four
  sectors now arrive looking up at something. THE STACK's own gap is a separate open issue.
- **An enemy at the far end of a room stays standing on his deck** (#353, PR #859). His contact
  darkening is authored in metres, so its footprint on screen shrinks with range; once ABATOIR's arrival
  fight moved out to 16 m it had collapsed to 6 px of deck against the 8 the eye needs to read a body as
  a thing with weight, and he looked pasted over the floor. The growth is now sized per caster — a body's
  own, a crate's kept at the number every prop was measured at — which puts it at 17 px there without
  smearing a crate past its own width. Within 4 m the frame is byte-identical to what shipped.
- **The joist grain under a raised deck resolves instead of shimmering** (#353, PR #859). The rib is a
  0.5 m repetition drawn per pixel rather than fetched from a texture, so where one pixel's own footprint
  on the ceiling was wider than that period the value it showed was a draw between rib and field, not a
  sample of either. Such a pixel is now given a share of the rib's own area, which is mean-preserving:
  every seeded exposure median reproduces to the digit and no lamp pool under the plate moved. It is a
  correctness fix for a grain sampled below its own period, not a brightness change, and it is not what
  moved the ceiling-streak row — that row's floor was re-recorded from the shipped build, which is stated
  in the issue rather than cropped out.
- **Every upper deck a sector authors now has someone standing on it** (#353, PR #865). The generator
  puts up to three overlooks per sector and a lamp on every one, but posted a body to the first deck only
  and returned, so on the shipped dice one lit, reachable upper floor per generated sector had nobody on
  it. A mezzanine the level lit and furnished is now a fight: ARCHIVE, RING and ABATOIR read 2 of 2
  authored decks garrisoned. The bodies moved are the ones furthest from your arrival seat, so the frames
  the game delivers are byte-identical — no geometry, prop, lamp or light changed.
- **The front-page frames are re-taken off the build that ships** (#844, PR #867). The first-person hand
  in all eight was the one from before the support hand's fingers stopped painting through the part they
  hold; the deployed page has drawn the current hand since, so the eight screenshots — same eight sectors,
  same eight poses — were describing an older game.

### Fixed

- **The check that judges the gun's own pixels actually runs** (#824, PR #870). The comparison that
  isolates the view model's pixels — a frame with the gun drawn against one without — sat inside an
  unterminated block comment, so it exited successfully while printing nothing, and both the issue and its
  comments quoted a baseline that had never been printed. With the comment closed the row runs, and the
  numbers it reports change what the shading work has to prove: the "steps land outside flat runs"
  criterion is already true today, so the remaining gap is luminance variation inside those runs. Nothing
  on screen changed in this release; the first-person rig is still flat, and that work is the next one.

Not in this release, and known: the floors and ceilings still read as a fan of spokes meeting at the
vanishing point (#19) — the mechanism tried this round, a term for how much of a far pixel's strip the
texture fetch's own taps stand for, was measured against the shipped look and shipped switched off, since
on that arm the gate barely opens; the gun in the corner of your view carries no shading of its own yet
(#824); the wall fitting has no probe that can fail with the placement pass switched off, so its lit band
is shown in a rendered frame rather than asserted by a gate (#860); and two sectors' arrival roofs still
read under 0.7x the deck under them (#616, #495).

## [v1.4.29] - 2026-11-18

### Added

- **A crate is one object: it stops your feet, your rounds and a hostile's sight** (#833, PR #855). A
  crate used to stop only your feet. You could put a round straight through it, an enemy standing behind
  it could see you through it, and jumping at one dropped you onto the deck underneath. Now a round dies
  on a crate, a lamp post or a live barrel with sparks on the face it hit, so a hostile taking cover
  behind a box is genuinely in cover and his sight line stops at that same box; and you can stand on a
  crate. Jump into one and your feet land on the top surface, and from up there your own view, your
  muzzle, your contact shadow and how much of you an enemy can see all follow that altitude, so climbing
  a crate is a way to see over a low wall rather than a way to get stuck. Walk off the edge and you fall,
  keeping the speed gravity gave you, so the landing kick, the knee bend and fall damage still read the
  way they did. A barrel that explodes stops being solid for all three at once, in the frame it dies.
  Pickups, the portal and the orb stay walk-through.

### Changed

- **A prop standing in the pool of light from its own fitting reads as a solid with sides** (#695,
  PR #861). The worst cases were a lamp whose metal painted 40-48 while the deck under it painted
  120-123, a barrel at 29 against a deck of 106 and a crate at 28 against 105 — a prop that dark against
  the floor it is standing on looks burnt into the deck, and you cannot judge where it ends. That matters
  now that a crate stops your feet and you can stand on one. A prop's paint now scales with how far the
  light at its own cell stands above the deck value the prop textures are authored for, bounded so a prop
  cannot become the loudest thing in the room. Props standing outside a light pool are unchanged byte for
  byte, and this is not another push on overall brightness.
- **Nothing gets dealt on a staircase** (#834, PRs #856, #858). In ARCHIVE SUBLEVEL a barrel stood at the
  head of a one-cell flight with no way past it, so that stair was ugly for a second and impassable the
  next, and a lamp post in ABATOIR CORE was parked where a flight lands. Both now stand one cell clear,
  off the route, so a flight reads as a flight. The arrival frame in ARCHIVE SUBLEVEL is a shade brighter
  as a result (spawn mean 73 -> 74): the deck behind the barrel shows. Fixtures were being left there
  because the deck's own height was written *after* the fixtures were placed, so the check that refuses a
  climb cell was answered by stale data; it now runs once at the end, after the last height write. The
  level check no longer just tolerates one fixture per staircase — it names the one that remains with two
  facts you can disagree with, so a barrel dropped on a tread for no reason can no longer print the same
  ok as the lamp that *is* that deck's light.

### Fixed

- **A flight you can actually walk** (#834, PR #856). The unusable case above was a blocker, not a
  cosmetic complaint: on a one-cell flight with a barrel at its head there is no route past it.

Not in this release, and known: enemies still path around a crate rather than climbing onto it; the flat
light-and-splash ray stays deliberately prop-blind, so a knee-high crate does not darken the room behind
it; standing on a crate in a one-unit room puts your eye close to the ceiling plane, which renders
correctly but reads cramped; and one overlook's deck lamp still stands on its landing, because walking
that one off the deck moves a light source rather than an object and leaves the deck lit by nothing you
can see — the real answer is a deck-edge or wall fitting.

## [v1.4.28] - 2026-11-17

### Added

- **A body that walks off a deck now falls** (#830, PRs #848, #850). Chase a grunt onto a mezzanine and
  it used to reach the lip and simply be on the floor below in the next frame — no drop, no landing, no
  change in how big it is on the way down. It now steps off, gains speed under gravity for about half a
  second, and lands with a puff of dust, a thud that fades with distance and a small camera kick scaled
  by how hard it hit; the same rule runs on a corpse knocked off a ledge, and a body chased up a step it
  cannot walk up still cannot take it. The altitude was never only cosmetic: it is the body's hit volume
  and its occlusion, so a body standing on the deck above while drawn on the deck below was hittable in
  the wrong place and depth-tested against the wrong band — which is also how a body could look like it
  was standing in a room it was not in. Draw height, the contact shadow, a shot's height window and the
  AI's eye now read the body's own altitude, and a body in mid-drop keeps moving to where it last saw you
  instead of handing back a search it had already earned.

### Fixed

- **A corner where two walls meet is no longer a dead end** (#832, PR #849). Walk or fall into a 90-degree
  corner and every direction used to refuse — left, right, forwards, backwards — so the only way back into
  the fight was restarting the level. Enemies froze in the same place: a body that dropped into a stepped
  corner stood there doing nothing for the rest of the level, and you won a fight without ever seeing why.
  A mover that no direction can move is now stepped clear of the faces it is standing inside and walks on.
  Nothing about what may be crossed changed — the corner stops you exactly as before, it just no longer
  keeps you — and a body sliding past a lamp in a doorway still slides. Sweeping every open cell of all
  four sectors for seats where all eight directions are refused: 24 / 20 / 26 / 22 wedges found with the
  release off, none still wedged with it on, and a body seated in one now moves where before it moved
  0 m in 240 frames.

### Changed

- **Up close an enemy keeps turning** (#727, PR #846). At arm's length a hostile's chest used to be one
  flat field of a single colour with nothing on it saying which way he was facing, even though at combat
  range the same body already reads as one lit flank and one shaded flank — the information existed and
  then vanished as you closed. The near-side cap that caused it was a shading wave whose brightness was
  frozen at its combat-range value all the way to the eye; past a projected-size gate the wave now keeps
  its slope instead of its ceiling, bounded by the existing byte clip so it cannot lift the brightness the
  room's light is charged against. At the pinned 2 m seat the PR measured the torso interior going from
  53-87 luma with no run on the body crossing a 2x contrast step to 37-105 luma with one such run per
  row: a left-to-right ramp instead of one value, so you can tell a chest-on brute from one showing you
  his back before he moves. At the ordinary combat seat the frame is byte-identical, props and your own
  weapon never enter the new branch, and no light or exposure value moved.
- **A brute at arm's length carries a weapon, not a plank** (#847, PR #853). Held out in front of him, his
  arms and the weapon drew as one dark horizontal slab standing out past his own silhouette — wider than
  his chest, darker than anything else on him, no break between the two arms and no hint of what he was
  holding, because the weapon was laid level so every pixel of it landed on one screen row. The cant is
  turned over rather than shortened, so the same length arrives as a diagonal from shoulder toward far
  hip; each forearm now wears the suit value the legs already wear and ends in a fist, so each arm has a
  value of its own and an end the eye can find; and the weapon's four parts are painted by what each one
  is instead of sharing one number. All of it is authored geometry and per-part paint — no light,
  threshold or exposure term moved.
- **A crate standing at a hostile's post stops out-shining him** (#695, PRs #845, #851). In the sectors
  where a body is dealt standing in front of bright furniture, the box no longer wins the argument. A crate
  or barrel within about 1.75 m of the square a body spawns on — on his own deck, no nearer to you than he
  is, and inside sight-line range — now wears the quiet hazard rank the game already pays elsewhere: same
  amber-on-charcoal hue, same chevron, same black contrast, at 0.74x of the delivered light. It still reads
  as a hazard band at 10 m; it just stops being the brightest thing in the frame he is standing in front of.
  Everywhere else the level's props are byte-identical, a sector whose bodies stand clear of the loud paint
  deals exactly what it dealt before, and the census that found this now names the props it charged instead
  of printing a bare count. At this head the row reads no prop over the +25 bar on all four sectors.
- **A dealt lamp, crate or barrel no longer stands on a stair** (#834, PRs #852, #854). 15 of 77 lamps and
  14 of 108 props used to be dealt onto a tread or a stair landing, and on a one-cell-wide flight that ends
  the route through a level. Fixture placement now asks the same climb question the spawn seat has always
  asked, and the pick moves without touching the dice: a sector whose rooms are flat deals exactly the
  props it dealt before, and fixtures per deal are unchanged. An authored lamp on a stair is counted
  separately as a decision rather than a defect. Measured at this head: ARCHIVE SUBLEVEL 2 of 25 dealt
  fixtures on a climb, RING TRANSPORT 1 of 37, ABATOIR CORE 2 of 41, THE STACK 0 dealt plus 4 authored.
- **At the hip, the fingers stop painting through the part they hold** (#780, PR #807). The support hand's
  finger prisms ran right across the tube they grip, so a finger covered the very part the player is
  holding and the thing being held stopped reading as that thing. The tips now stop short of the far side
  and each finger gives up a millimetre of girth, so the row wraps the near face of the tube and the pump,
  magazine or cylinder reads between the fingers rather than under them. Re-read at this head: the shotgun
  puts 965 round-part pixels into its hip paint against a bar of 996; the pistol and the rifle still do
  not, which is the remaining half of the issue. Aiming down sights is untouched.
- **The workflow guard is a Node script now** (#840, PR #843). The check that stops a malformed workflow
  file from silently producing zero jobs was this repository's only Ruby program, and it only ever ran on
  the CI runner that happens to ship Ruby; `node tools/wfyaml.js --dir .github/workflows` runs on any
  machine with the repo checked out. Nothing in the game moves.

### Known limitations

- **#834 ships as a rule, not a zero.** Five fixtures per four-sector deal still land on a climb — one
  blocking barrel in ARCHIVE SUBLEVEL at 22,10 and four lamps — placed by passes that choose a cell outside
  the prop pool: the arrival sight-line walk-out and the overlook deck bodies. The census prints each one
  by name and by which pass stood it there, and the issue stays open for that remainder.
- **The quiet prop rank is keyed to where a body is dealt, not where he walks.** A hostile who crosses the
  room and stops in front of a different crate carries no rank with him. That issue's opposite tail is also
  still open: props that sit a whole 25-luma band *under* the deck they stand on read as a dark footprint in
  the floor rather than a solid with sides — at this head 10 of 15 charged props on THE STACK, worst a lamp
  at -80.6.
- **A crate still stops your feet and nothing else** (#833): you cannot climb onto one and your round passes
  straight through it. That fix is in review on PR #855; it is not in this build.
- **On the pistol and the rifle the part being gripped is still almost entirely hidden at the hip** — 15 px
  and 188 px of round-part paint against bars of 840 and 1167 at this head, where the shotgun now reaches
  965 of 996. That is a question about where the round sits, not about the hand, and #780 stays open for it.
- Unchanged and still open: the authored mezzanine whose slab draws as a plain ceiling, so an arrival frame
  can show a floor over you (#421, held for a maintainer decision); ABATOIR CORE's ceiling lead (#495);
  figures arriving wearing their room's hue (#611); rooms the generator leaves as empty hangars (#631); and
  what stands behind a pit lip is now drawn, while the far lip's own texture still takes the deck's plane
  past a crossing (#829).
- Most sectors a seed deals are still one storey deep. Multi-storey navigation is open design work, not
  something this release changes.

## [v1.4.27] - 2026-11-16

### Added

- **What stands past a pit lip or a platform edge is now drawn** (#829, PR #831). Looking across a
  drop, the ray march stopped at the first lip it met, so everything behind it — the far wall, a
  stair, the enemy you were shooting at — painted as the same void as the pit itself. The march now
  carries past the lip and keeps solving the columns behind it, so a room with a drop in it stops
  losing half its geometry the moment you line up with the edge. This is the first half of #829; that
  issue stays open because the far lip's own texture still takes the deck's plane past a crossing.

### Changed

- **A note in the contributor guide about checking a tree that is not moving under you.** A long gate
  spawned against a harness being edited mid-run dies on a parse error in no time at all, and the
  verdict it prints — most rows failing at 0.0 s — reads exactly like a regression in the change under
  test. The guide now says to run long gates in a tree pinned to a commit nothing is editing, and to
  read the wall-clock beside each row before believing a sweep in which many rows cost nothing
  (PR #835).

### Known limitations

- The pixel change this release ships is the pit-lip march above (#829, PR #831), and it is half of
  #829: what stands behind a lip is drawn, the far lip's own texture still takes the deck's plane.
  Everything else that moves a picture is still in flight: the authored mezzanine that stands above
  the ceiling plane, so the arrival frame shows a floor over you (#421, PR #823 in rework); the hip
  hand whose fists paint out the part they grip (#780, PR #807 in rework); ABATOIR CORE's ceiling lead
  (#495, PR #794, still on a stale base).
- Unchanged and still open: a corner where two walls meet can be a dead end you leave only by
  restarting (#832); a crate stops your feet and nothing else — you cannot jump onto one and a shot
  passes straight through it (#833); lamps and crates are dealt onto stairs and landings and can block
  the route through a level (#834); a body dropped off a deck has no altitude state, so its drawn
  height snaps to the floor below in a single frame (#830); a hazard-striped crate still out-shines a
  body at 9 m (#695); and up close an enemy is still a flat card (#727).
- Most sectors a seed deals are still one storey deep. Multi-storey navigation is open design work,
  not something this release changes.

## [v1.4.26] - 2026-11-13

### Changed

- **The far band now says how far it is looking** (#616, PR #818). Past the draw radius the strip of picture at eye height was one flat colour: a ray that flew 25 metres off the level's edge and one that flew 90 painted the identical pixel, because fog has saturated out there and none of the surface a column crossed survives into the air. The distance each column's ray actually flew was already computed every frame and read by nothing. It is read now — a column that left the grid nearby wears the material it crossed, one that flew a long way washes out — so the horizon stops being a slab bolted across the middle of the frame and starts carrying distance. Measured at the RING TRANSPORT arrival seat, the neighbouring-pixel step in that band goes 0.743 → 1.078 and the whole frame mean moves 62.14 → 62.24, so this is structure appearing where there was none, not a relight.
- **Paint stops arriving brighter than the wall it is painted on** (#669, PR #821). On ARCHIVE SUBLEVEL the painted wall foot and slab lip landed 12 lumas *above* the wall carrying them — a rust room with a pale teal seam, which reads as a light leak — and that same brightness broke what is geometrically one continuous 229-pixel line into 37 dashes of at most 13 pixels. ABATOIR CORE had the same defect in milder form. Both sectors now author paint that lands *below* the surface it sits on at the same delivered hue: ARCHIVE's mark reads 35.2 against the same 57.6 face and that eye line reads 10 runs with a longest of 178 pixels, so the wall reads as standing on painted concrete rather than glowing at its foot. The value step is one-way down, so no level's average exposure moves; no lamp colour was changed, and THE STACK authors no accent and is byte-for-byte the sector it was.

### Fixed

- **A body standing just past a deck lip is no longer cut in half** (#518, PR #822). The one row where your own deck stopped was painted with the drop face's distance and stored in the depth buffer as nearer than any ray arriving there can get — 3.50 m recorded where an arriving ray reaches 5.28 m — so an enemy at the bottom of a stair or a drone over the pit lost exactly that scan-line at that moment, culled behind a surface that was not there. That row is now yielded to the ground pass, which answers at the honest distance, and the dark seam that makes the edge read as an object still paints. Every step-up lip, every flat level and every drop taller than one quantum is byte-identical: no arithmetic runs where the deck does not already own the row.

### Known limitations

- **#616 is a partial, stated plainly.** The far band is no longer the flattest region of the frame, which is what this buys; its step of 1.078 is still under the 2.0–2.7 the near deck shows, so distance reads as grain rather than as surface. The issue stays open for that gap.
- **#518 shipped as the depth half of one row.** A staircase seen from across a room still takes its tread tops from an infinite-plane solve — #515's shear is out there — and a pit seen from the deck still paints its far lip with the deck's plane past the crossing, which is the part of #516 this does not reach. Making that row's depth honest is not the same as making its texture honest, and it is not claimed as such.
- **RING TRANSPORT's amber lip is 20 % dimmer than before.** Its accent already arrived at the concrete's own luma, so the one-way value cap now takes a step off it. Hue is unchanged; whether that reads better at every lip is a call the deployed page can settle.
- Rooms the generator still leaves open, and figures arriving wearing their room's hue, remain open work (#631, #611) and are untouched here.

## [v1.4.25] - 2026-11-12

### Changed

- **The deck you are standing on now has an edge** (#517, #518, PR #817). Look down at a pit or a staircase from the deck above and the surface under your feet used to simply stop. The drop's own face reached the frame as one borrowed row of pixels and the rows above it were your floor's plane stretched out to the horizon, so the place you can fall off read as a texture suggestion rather than an edge. The floor pass now paints its own last rows before any face you can walk off — a nosing, the mirror of the tread mark that already marks the step you have just climbed. It keys on the edge kind the level already authors, a one-quantum tread or a taller drop, so a flat level runs none of it and a wall, cliff, ramp or ladder grows no mark. Paint only: no geometry, no added light, no column's distance changes, and the sector you were dealt is the sector you get.

### Fixed

- **The front page's brightness figures were reading red as blue** (#394, PR #811). Frames saved as RGBA were decoded with their channels one place round, so every mean luma quoted from such a frame came from a rotated picture — and the checker still printed `ok`, because the captions were quoted back through the same rotation. The pixels were never wrong in a browser; the arithmetic underneath them was, which is exactly the case a gate is for. Red now goes in the red slot and the decoder is tested on bytes it writes itself, whose channel order is known by construction, so a rotation cannot pass quietly again. Every figure on the front page was re-measured from the committed bytes and the eight frames were re-taken off the build that ships, so the page shows today's picture rather than last week's (#797).
- **Two CI checks stopped judging the game against a picture the game no longer draws** (PRs #816, #813). The arrival-frame brightness gate was reading its ceiling off an anchor last rendered at the end of September; rendered today that anchor is dimmer than the ordinary arrival frames it exists to bound, which left almost no operating room on RING TRANSPORT and let two runs of one tree disagree by a single luma. The band is now derived inside the run that judges it — same level, its own spawn pose, the same seeded rolls — with the old window printed beside it as drift instead of being absorbed into a pass. Separately, the release-artifact step's outstanding-tag exemption is now shown to fail a tag that exists and is wrong (lightweight, mis-pointed, mis-pinned, or stamped by another identity) rather than only being argued to. Neither moves a pixel; both stop the gate burning a branch on a number that was never about the build under test.

### Known limitations

- The deck edge is a **mark, not yet depth**. The straddle row the wall pass lends the drop is still there, so the renderer's own depth census still reports a platform edge as a phantom and #518 stays open for that half. What shipped is the legibility half: the edge is on screen, and the census now names which pass painted the pixel it is complaining about (#815) instead of blaming the floor half in general. The sampled arrival seats have no step down in frame, so the mark shows up where you walk to one, not in the first frame you see.
- Rooms the generator still leaves completely open, and figures that can arrive wearing their room's hue in the opening sector, are untouched here (#631, #611). Most dealt sectors are still one storey deep; that is open work, not a regression introduced by this build.
- The per-sector lighting budget question (#505) is parked as a printed debt with a named trigger rather than shipped. Nothing that reads badly today is waiting on it.

## [v1.4.24] - 2026-11-11

### Added

- **The gun is visible at your hip again, and the hand holding it looks like a hand** (#780, PR #803). At the hip — the pose the game is in almost all the time — the support hand was one flat slab that covered the part it was gripping: the pump, magazine or grip was largely not drawn at all. The hand is now four separate fingers laid across the part with the part showing between them, and the fist's own tube gives up some of its width so there is something behind the fingers to see. Aiming down sights is untouched, pixel for pixel. This is the first pass on that defect; the fingers still paint through the part they wrap on one weapon, which stays open as #780.

### Changed

- **Near edges are hard pixels now, not a blur** (#784, PR #804). The raster was enlarged onto your window with a smoothing filter on every tier except the lowest, so every edge the renderer had just paid for was averaged away on the last mile: the floor under your feet was a soft mush while the far half of the room stayed crisp. The last mile is now a stated decision per tier. PERFORMANCE and BALANCED draw small and enlarge with no filter at all — crisp texels end to end — whenever the window is at least twice the raster's height, which is the other half of the rule: below a 2x enlargement nearest leaves texels one screen pixel wide beside ones two wide, which reads as broken rather than as a look. ULTRA keeps the filter, because its buffer is already 62 % of the window and nearest there crawls while you strafe. Softening in the picture is now deliberate: it comes from the CRT curtain and the bloom, not from the upscale. Nothing about resolution or frame cost changed.
- **Fewer rooms you can see straight through** (#631, PRs #801, #806). Two gaps in the generator closed. A room whose sight line from your seat was too short to be crossed is now asked for its break along the deepest march the room actually offers, so ARCHIVE SUBLEVEL's arrival room gains a break crossing your view instead of a run off to one side of it; and a room big enough to be one open plan that no column rule could stand anything in now gets a one-quantum tread across it — a low step with a real lip, no new wall, nothing deleted. In that change's own census the rooms it left with nothing in them fell from 54 to 29 on ARCHIVE SUBLEVEL, 62 to 31 on RING TRANSPORT and 43 to 13 on ABATOIR CORE. THE STACK's authored layout is byte-for-byte the level it was. No dice are drawn by either pass, so the props, lamps, enemies and spawn seat you were dealt are the ones you already had.
- **A deck overhead stops out-lighting the ceiling** (#781, PR #810). Look straight up under a raised deck and the surface order used to invert: before this change the surface overhead filled the top of the frame brighter than the floor you are standing on — 95.4 luma against 61.2 on one generated sector, 81.4 against 57.4 on another — so the thing overhead read as the brightest surface in the level. The underside now dims with the angle you read it at, so it darkens where it is a sea of plate overhead and stays as it was where it is the thin horizon sliver an arrival roof is made of. Re-measured on the same two sectors it lands at 58.2 and 56.4 against floors of 61.2 and 57.4, and the arrival roof keeps its value on all four sectors. It adds no light and changes nothing on a flat level.

### Fixed

- **A merged release stops blocking its own publication** (#792, PR #805). The build of a release commit was red on "this commit must carry its own tag", a thing it cannot do because the tag is cut after that build goes green — so the release sat merged, deployed and unpublished. The outstanding tag is now a named, known row instead, and publication proceeds once the merged commit's checks are green. Two earlier releases were affected by this.

### Known limitations

- Rooms that still stand completely open in that same census: 29 on ARCHIVE SUBLEVEL, 31 on RING TRANSPORT and 13 on ABATOIR CORE. The hangar look is much reduced, not gone.
- On the pistol and the rifle the part being gripped is still almost entirely hidden at the hip — 9 and 188 px of round-part paint against bars of 840 and 1170, where the shotgun now reaches 918 of 997. The hand is no longer the thing covering it there; the round needs to sit nearer the eye than the box carrying it, which is still open as #780.
- Figures can still arrive wearing their room's hue in the opening sector (#611), and one sector's ceiling lead is still authored rather than derived (#495); both are open and neither was touched here.

## [v1.4.23] - 2026-11-09

### Added

- **Every deck you can climb onto is lit now** (#199, PR #750). The generator only ever put a lamp on the raised
  decks it had authored as a deliberate overlook pair, at most three per sector, while a dealt sector hands you far
  more decks than that. The unserved ones were black rectangles you could still walk onto: no grain on the floor,
  nothing readable behind you, no lamp anywhere in the level reaching up there. Each deck that no other source
  serves now gets a lamp of its own, chosen by the same reachability rules the rest of the lighting pass uses, and
  kept clear of the arrival seat so a fixture cannot stand in your face on spawn (#154). The pass draws no dice and
  writes no floor heights, so the rooms, props, enemies and spawn point you were dealt are the ones you already had
  — only the light is new. Measured on this build: the four sectors' own deals put you on 3, 18, 20 and 1 overlook
  decks and none of them reads dark.

### Changed

- **A deck's edge reads as an edge** (#669, PRs #793, #795). The one deliberate colour a sector authors used to
  climb a wall foot and a slab side and nothing else, so a raised deck could stop in front of you with no mark on
  it at all. That accent now also lies flat on the deck against every boundary that ends it — a wall, a cliff, a lip
  you can walk off — and it is painted in value as well as hue: the stripe sits 20 % under the albedo of the deck it
  lies on (`ACC_DECK_L` in `js/40_render.js`), where it used to be pinned about 3 % above the surface behind it and
  was only findable by its colour. The change's own A/B at the three sectors that author an accent put the mark's
  own pixels at +0.3 / +1.3 / +4.1 luma against their decks before, and -8.9 / -17.9 / -14.0 after: darker, never
  brighter, so nothing in the room was lit by the change. THE STACK authors no accent and is byte-for-byte the level
  it was; `DECKACC = 0` in `js/40_render.js` reproduces the previous frame exactly.
- **The room you wake in has a step you can walk over** (#631, PR #796). The one-quantum break that splits the
  spawn room shipped *dashed* — tread, gap, tread — and a dashed lip is a trip hazard rather than an edge, so the
  arrival frame still read as one open bay. The pass that authors it was asking a column's question of a step (does
  every neighbour stay floor at the datum?), which a step always fails on its own previous cell; it now asks the
  question the walk rule actually uses, whether a height difference appeared where none existed, with a reachability
  sweep refusing any line that would put a storey out of reach. The break authors whole across its line. No dice
  are drawn by that pass, so no prop, lamp, enemy or spawn seat moved.
- **RING TRANSPORT has doorways** (#631, PR #791). Its rooms are narrower than the inset at which the crossing wall
  could stand, so that sector dealt no doorway anywhere and every opening read as a panel at the end of a wall.
  Where the inset shape cannot reach, the same line is now authored at the room's own width, keeping two cells of
  wall either side of the opening so it reads as a doorway you walk through rather than the end of a wall, and the
  reachability proof afterwards rejects the one shape that could strand a corridor behind it. The generator's census
  now deals a doorway wall in that sector too (line x=12, an opening with two cells of wall past it on each side).

### Fixed

- **A release that shipped without being tagged is reported now** (#759, PR #763). Nothing on screen. Both release
  guards asked GitHub whether a tag existed and read only one of its two "no" answers, so a merged-but-unpublished
  release crashed them instead of recording the debt — which is how one release sat finished and unpublished with
  nothing saying so.

### Verification

Nothing visible changed in these two; each replaces a claim that could not fail with one that can.

- A prop that the arrival sight-line rule walks off the picture is now priced at the frame the player is actually
  dealt rather than at the cell the prop landed in, so a move that changed nothing shows up as waste. On this build
  that row reads 12 actions spent over 16 deals, 0 of them changing no pixel (#772, PR #798). The two generator
  clauses behind that zero — an occluder on another storey, and one with a wall or slab face between it and the
  dealt eye — were already shipping.
- The eight frames on the front page were re-shot off the deployed build, with the caption figures re-derived using
  the estimator they name (#616, #766, PR #789).

### Known limitations

- The deck-edge mark still does not reach the far end of a long room — out there the stripe is absent rather than
  faint — and the ruling on #669 is to buy that reach on the vertical accent faces rather than by stretching the
  flat band. THE STACK authors no accent at all, so it gets none of this mark (#669).
- Seen at eye height in ARCHIVE SUBLEVEL and RING TRANSPORT, mid-frame is still darker than the room you are
  standing in. That is the open half of #616: the light carried by the distant answer is attenuated by the same fog
  term that stands for that air, so it is charged twice.
- Still one interior wall per sector, rooms past that first wall remain open plans, and THE STACK runs no crossing
  line at all (#631). The far ceiling at a level's own edge is still darker than the room it hangs over (#375).

## [v1.4.22] - 2026-11-08

### Added

- **You can stand under the floor above you** (#421, PR #752). The raised decks were slabs one metre thick, so
  walking under a mezzanine put its underside at your eye line and the second storey read as a ceiling. The decks
  the generator raises are now a full storey — head height plus a metre of clearance — so you walk *under* them,
  and the landing up there now has a lamp standing on it, a fixture you can see throwing light across the deck it
  is fought from. The staircase that reaches it climbs two units instead of one and its treads are sized for that
  climb, so you go up it exactly as you always did. Three sectors deal a stand-under storey today (ARCHIVE
  SUBLEVEL, RING TRANSPORT, ABATOIR CORE); on ARCHIVE SUBLEVEL the walkable decks within reach of the arrival seat
  go from 7 to 29, the nearest at 3 m — close enough to shoot over the edge of. THE STACK is authored by hand and
  is unchanged.

- **Rooms get an interior wall with a doorway in it** (#631, PR #767). Every sector used to deal one open box you
  could see straight across. One room per sector is now broken by a solid wall that crosses the room and carries
  on past it on both sides, with one opening — the lit room and its hanging lamps visible through it, so there is
  an opening you see yourself walking through instead of an empty hall. RING TRANSPORT declines the wall and keeps
  its free-standing columns rather than end a wall stub in mid-air.

### Changed

- **The distance past the level's edge wears a surface** (#616, PR #754). Past about 22 m every ground pixel used
  to be filled with one number, the level's air colour, so a far wall, a raised deck and open space were the same
  flat stripe and a hostile out there arrived with no surface under him. A ray that leaves the level now answers
  with the surface it actually crossed on the way out — that surface's own material, read coarse enough to cost
  the same single lookup as before, lit by the row's own light and fogged at the distance it crossed. Nothing pops
  when you walk across the radius, because no boundary moves; `DEV.set('farcross', 0)` puts the old flat slab back
  for a side-by-side.

- **Walking up a step glides the eye** (#765, PR #777). Walking *down* has eased the view for a while; walking up
  still jumped a whole tread in one frame, so a short staircase hiccupped once per step. The horizon now rises
  over about a third of a second per tread in both directions. Where you can go is untouched — step-up height, the
  block on a rise taller than one step, fall damage, the landing dip and the ladder rate are all exactly where they
  were.

- **At the hip, the fists sit on the gun** (#741, PR #776). The resting pose in the lower-right corner was a weapon
  with two tan tabs glued beside it — up to half the hand surface landing on open air, with a visible gap of room
  between it and the metal. The hands now sit on the receiver, the pump and the grip, so the thing you hold the
  weapon with is part of the weapon. Aiming down sights is unchanged.

- **A hostile's wall stops out-shouting him** (#416, PRs #786, #787). Two sectors' walls were busier than the
  bodies standing in front of them: at ten metres on the dealt seat, the paint behind a hostile was delivering more
  edge per screen pixel than he was (on ABATOIR CORE, 3.93 luma of slope against his 2.51), so the sharpest thing in
  the frame was the wallpaper. ARCHIVE SUBLEVEL's brick growth and ABATOIR CORE's meat fibre have been brought to
  parity with a body at that range — same brick, same courses, same mortar groove, same growth in the same places,
  same folds and wet seams — with the value step and the coarsened grain gone. His silhouette is now the edge the
  eye takes.

### Fixed

- **One lighting rule for a floor pixel your ray never found a room in** (#375, PRs #773, #785). A pixel whose ray
  had left the level was lit two different ways by the two copies of the ground pixel body — one sampled the light of
  the place the ray actually landed, the other painted bare ambient. Wherever the two disagree, the level's own
  footprint draws: a flat region with a one-pixel straight edge at any distance, the kind of hard-edged trapezoid
  that had been showing up in the far ceiling. There is now one rule, applied in both copies. The check that was
  supposed to prove the two copies agree had itself been reporting "nothing to compare", because its off-map test
  was one cell wrong on the far side; that is corrected too. Being straight about the visible result: on the four
  sectors as they are dealt today this moves no pixel at all — the frame digests are byte-identical before and
  after — because no dealt level yet puts a *lit* cell on its own boundary ring for the rule to disagree about. It
  removes the machinery that could draw the level's outline, it does not make the edge of a level read brighter.
  That part is still open and tracked on #375.

### Known limitations

- Decks that are still dark (#199). Merged work put a source on the decks the lighting pass reaches; walkable
  decks with no lamp anywhere inside its coverage radius are still dealt, and the fix that bounds the rule by
  geography is not merged yet.
- The far field now shows a material but is still fogged darker than the deck under your feet (#199's remaining
  half), and only the ray-crossing answer landed — a genuinely distant authored surface can still read flat.
- One interior room wall per sector, and RING TRANSPORT has none; the other three sectors' rooms are still open
  plans past that first wall (#631).
- Two materials out of seventeen have been brought to a body's edge parity; the rest of the albedo and grain band
  is untouched (#416), and THE STACK still has no stand-under storey (#421).
- The far ceiling at a level's own edge is still darker than the room it hangs over. The lighting rule is now
  identical in both pixel copies, but how bright that far wash should be is an unresolved value decision (#375,
  #616), and no dealt level currently has a lit cell on its boundary ring to expose the difference.

## [v1.4.21] - 2026-11-06

### Changed

- **A deck edge wears the sector's things all the way along** (#400, PR #751). The side of a raised deck is the
  longest unbroken wall a level can hand you, and it was still dressed the old way: one object at its middle and
  metres of blank concrete either side. Deck faces are now furnished at the same pitch as a corridor wall — the
  sector's own shelving, duct collar or drum about every four metres, cycling kind along the face — so RING
  TRANSPORT's deck edge reads as a run of drums instead of one drum on a band, and the archive's shelf faces as a
  run of fittings rather than one rack. A deck edge too short to reach one spacing looks exactly as it did.

- **Furniture stops standing where you walk in** (#695, PRs #757, #768, #771). A hazard-banded crate or barrel
  could be dealt dead-centre in the frame a level loads with, clear deck behind it — an open pocket for an enemy
  to stand in while the box held your eye. Such a prop is now walked off the centre of the picture, sideways and
  one cell at a time, onto the deck it was authored on and never onto the storey above, where it read as reachable
  storage. A prop that genuinely has nowhere to go — pinned by a wall, a lamp and its neighbours — gives up the
  game's loudest paint instead: it keeps its chevron stripe, its black contrast and its amber hue, so it still
  reads as a hazard at 10 m, delivered at the quieter of the two hazard ranks, which is the rank a wall's service
  run already wears. On the deal that pays it, that crate's own region reads 27.1 luma against the hostile's 27.4,
  where it had sat seven luma above him. Nothing anywhere got dimmer, and on a deal with nothing on the sight line
  the room is exactly the room you had before.

### Fixed

- **Walking down a step stops skipping** (#634, PR #756). The frame you crossed the lip was the problem. The feet
  were told to cover 27 % of the remaining gap at once, so a 25 cm tread moved the eye 6.7 cm in a single frame and
  a 75 cm ramp crossing moved it 20 cm — that one frame was the "little skip, then a natural drop" players
  described; the drop itself was always fine. A walked step-down is now followed the way a fall already is: the
  feet speed up at the game's own gravity and brake so they still stop on the floor, and walking off a plain lip
  keeps the speed you had instead of restarting the descent from zero. Jump height, step height, ladder rate, fall
  damage and every damage number are unchanged.

- **An enemy stays a body when you get in his face** (#727, PR #769). At 4–8 m a hostile reads well — one solid
  figure with a lit flank — but inside about 5 m the shading gave up: his chest was one flat field of one colour,
  with nothing on it saying which way he faces. The face-on part of the body shading was one fixed amplitude while
  every other part of it holds brightness *per screen pixel*, so the bigger he got on screen the flatter he got.
  That floor now rises with how wide the body's own seam projects, capped by the ceiling a grazing edge already
  uses, so a chest at arm's length turns inside its own silhouette — a lit side and a shaded side. Everything past
  roughly 5 m is byte-for-byte as it shipped. **Still open:** his arms, hips and the rifle laid across his chest
  carry no shading at any range; that needs the model's own vertex data and is its own change.

### Verification

No picture changed in these three, but each was a check that had been reporting a pass it could not earn.

- The separation sweep can now be dealt the exact rooms the deployed page measures (#611, PR #753). The two tools
  had been calling the same question green and red at once — up to 13x apart on the colour axis for one deal,
  because "twelve deals per level" meant two different sets of twelve. Which dice a row cut is now printed.
- A close-up body scan now requires a run of pixels to cross brightness to count as a shaded face (#727, PR #760),
  so a chest painted one value can no longer print as "one solid" — the row that was supposed to catch the flat
  close-up above was itself the reason it stayed hidden.
- The raised-band pose, red since October, was comparing two cameras whose eyes sat 0.56 m apart instead of two
  surfaces (#517, PR #770). With one camera the remainder is a real renderer defect, now attributed to a specific
  code path rather than to a row near the horizon.

## [v1.4.20] - 2026-11-02

### Added

- **Long walls wear the sector's fittings all the way down** (#400, PR #742). The generator furnished each
  wall run with a single object at its middle, so ARCHIVE SUBLEVEL's far wall was twenty metres of brick with
  two shelves in it and RING TRANSPORT was one concrete band with a drum. Fittings are now placed per metre of
  face rather than per face, about every four metres — shelving, then a duct collar, then a drum, down the
  whole length. Every object is a kind that sector already authored and takes the light of the wall it stands
  on, so nothing new is lit; a doorway inside a run costs one fixture and not the spacing, and authored hazard
  stripes and pipe runs survive as paint instead of being converted into objects. Fittings per sector moved
  61 → 76, 52 → 76, 72 → 95 and 42 → 60, and every frame showing those walls came out slightly *darker*, which
  is the direction geometry that shades a wall has to go.

### Changed

- **The far distance wears a surface instead of one flat colour** (#616, PR #739). Look across ABATOIR CORE:
  near ground had grain, the roof had grain, the wall bases had grain, and then at a hard line across the frame
  at eye height all of it stopped. Past that radius a far wall, a raised deck and empty space were the same
  stripe, and walking toward it resolved nothing. Each far pixel now reads one texel of its own material at the
  mip level its own distance selects, ramping in over the same span the haze already uses so no boundary moves
  when you cross it. A hostile standing at 30 m arrives with a surface under him instead of as a cut-out on a
  painted slab. Brightness is held, not raised: the far band's mean is unchanged.
- **Where the level ends is haze now, not a black band** (#199, PR #746). Down a long view the world ended in a
  full-width strip of pure black at eye height — the renderer's answer for a ray that leaves the level. A closed
  building has no "out": such a ray has crossed the level's own rooms, through air holding the light of their
  fixtures. It now answers with the level's own mean delivered light, read once a frame off the same lightmap
  every other surface reads, so an explosion still fades it. ABATOIR CORE's arrival seat drops from 7.2 % of the
  frame below luma 24 to 0.7 %; a hostile standing out there is in the picture before he is close.
- **A floor near a height change answers the surface you actually reach** (#518, PR #737). The ground pass
  solved an infinite plane and could adopt a *lower* plane further along the ray, painting the pixel with it.
  That one clause is the shared cause of three separate reports: treads down a staircase looked sheared and
  tilted, a pit seen from the deck read as a table top because its far lip was painted with the deck's texture
  at the deck's distance, and the edge of the platform you were standing on stopped being a place you could see.
  A floor pixel now answers the surface its own ray arrives at. A flat level's arithmetic is bit-for-bit
  unchanged, and the row-drawn half of the frame keeps its existing contract, so no farther surface is invented
  where none is hit.
- **An enemy holds apart from the wall behind him** (#611, PR #738). The rule that pays a body's shortfall
  against the surface he is framed by aimed at 6 luma of separation; the step a player needs before a hostile
  reads as a thing rather than a bump in the wall is 8, so an enemy who hit his own target exactly still arrived
  a beat late. The target is 9. Worst-deal separation per sector reads 9.6 / 10.7 / 8.3 / 9.8 against 6.5 / 5.3
  / 5.3 / 8.1 before. No light, background or exposure window moved.
- **The storey above you is put where the room you wake in can see it** (#421, PR #733). The generator could
  author a raised deck and had a preference to pull it toward the entry room, but the preference only consulted
  distance when nothing at all lay within 12 m — so any deal with a deck *somewhere* nearby skipped it entirely.
  In ARCHIVE SUBLEVEL that meant a deck near enough to count and too far to see: zero columns inside the range
  at which an underside still reads as a storey. The trigger is now the range an underside is actually legible
  at, and a near pick has to show the column it was bought for or it is handed back. In ARCHIVE's spawn frame
  the slab underside covers 1605 pixels instead of 633, the nearest column with somebody's floor over its head
  comes from 7.1 m to 5.1 m, and the ceiling separates into two storeys instead of one flat sheet. The staircase
  that reached that deck used to run its treads straight through the arrival room, so the floor you wake on
  arrived stepped; it now refuses that room's cells.
- **The ceiling light in the room you wake in is in front of you** (#413, PR #731). One fitting over the entrance
  of the entry room has always been promised, but it was placed on the first open square of a ring swept about
  the *world's* axes while you wake facing the room's nearest deck face. On three of the four sectors that
  fitting hung off-frame and the top half of the first frame was an empty sheet. A fitting the frame already
  shows is untouched — those sectors keep their picture and their exposure — and one sitting outside the
  delivered view is swung into it along its own ring, by the fewest degrees that land inside the view, so its
  pool turns rather than travels.

### Fixed

- **A kill ends on a body that goes down and stays solid** (#688, PR #721). A corpse toppled for half a second,
  then stood completely still for nearly two seconds, then spent its last 1.4 s see-through — the wall behind it
  readable through it — before popping out of existence at 3.8 s. The topple is unchanged; when the torso
  reaches the deck it now kicks dust off that surface and leaves a scuff placed from the direction it fell, and
  from there it keeps sinking into the deck it landed on instead of holding a statue pose. It is gone at 1.55 s.
  There is no frame in which a room surface reads through a body. This is checked at range as well as up close,
  from the longest clear sight line each level offers: four looks a quarter of a second apart at 4–10 m are four
  different pictures, and against the previous build the same check reports a body frozen in all four.

### Known limitations

- Two sectors still let a body arrive late. Measured through the compositor at a 10 m seat, ARCHIVE SUBLEVEL and
  THE STACK deliver a figure-ground step of −2.2 and +1.5 where RING and ABATOIR clear the bar. The paint is now
  paying 9 and the probe's own silhouette pixels read 8.3–10.7, so the shortfall lives between the paid step and
  the delivered one, not in the target — and in ARCHIVE at one seed every camera offset the driver can try puts a
  prop on the line to the body, so that sector has no quotable seat at all yet (#611).
- From the upper band, that band's own edge is still not a depth step, so one of the three acceptance poses this
  floor fix is written against remains red; the two others now pass (#517, #518, PR #737).
- The sinking corpse has not been watched in the deployed build at 6 m or 14 m. The headless numbers say it keeps
  moving at every distance the harness can set up; whether it reads as settling rather than as clipping through
  the floor is a judgement only a person at the page can give (#688).
- A raised deck is the darkest surface the material family has, so putting one above the arrival room costs the
  first frame light: ARCHIVE's seated frame reads 70 / 63 against 69 / 59 before, still inside the exposure band
  (#413, #421).
- Riser faces still hard-code concrete instead of the level's own material, and a deck more than one cell
  overhead is still classified as plain ceiling, so the lit slab edge never fires on it (#518, PR #737).
- The front page's screenshots bind an older build than this release, so they still show one fitting per wall
  even though this release spaces them every four metres (#748).

## [v1.4.19] - 2026-11-01

### Added

- **Two more sectors have a surface that was put there on purpose** (#669, PR #719). The one deliberate
  accent in the game was authored on RING TRANSPORT alone, so at the ARCHIVE SUBLEVEL and ABATOIR CORE
  arrival seats an A/B of the accent against no accent painted *zero* pixels — two of four sectors were one
  uninterrupted colour from floor to ceiling. ARCHIVE now ends its walls at the deck in a teal line along
  the junction its far wall and crate runs sit on; ABATOIR puts the same mark on its column bases against
  the room's red. Neither room is brighter for it, and THE STACK, which authors no accent, is byte-identical.
- **The storey above you stops being a void when you get up there** (#353, PR #676). A raised band only
  receives light from a source that stands on it, and both the lamp budget and the coverage top-up rank by
  floor area, so a two-cell overlook lip lost every contest: 1 / 4 / 8 of the three generated sectors'
  overlook decks were dark and the floor you are shot down onto read black. The deck of every pair the
  overlook rule authors now carries a source, and only where that deck's own band would still sit under the
  existing "a floor that is actually lit" floor. It draws no random numbers, so the rooms, props and enemies
  are exactly the ones your seed dealt; only the light is new. From the seat below it is still a lip and a
  slab face — what changed is the floor you take the stairs onto.
- **The light up on the overlook deck now has something casting it** (#353, PR #730). Stand on a mezzanine in
  ARCHIVE SUBLEVEL or ABATOIR CORE: the floor under you was lit in this release by the overlook rule's own
  source (#353, PR #676), but nothing in the room cast it - the overlook lamp was a number in the lightmap,
  so the upper storey read as a bright void. A lamp fixture now stands on the deck at the exact spot the
  light comes from, using the same floor-fixture mesh you see in every corridor downstairs. No lumen was
  added, moved or re-banded, and the deck is still reached by the stairs; this is geometry where the light
  already was.

### Changed

- **The storey above you is nearer, and it has an edge** (#421, PRs #706, #732). On RING TRANSPORT the
  mezzanine's near edge comes from 6.4 m to 5.0 m, with four columns inside arm's reach, and the slab
  underside in your spawn frame nearly doubles (2787 → 4874 pixels at the heading you wake facing);
  ARCHIVE's nearest deck edge comes from 9.2 m to 7.1 m. The slab's own side — the strip you see when you
  walk up to where the floor above stops — was the darkest thing in the frame, a full-width near-black band
  at eye level with nothing on it. Its top 16 cm now read as a machined nosing, a bright cool line, so the
  deck above has a visible near edge you can aim over and the dark band under it outlines it instead of
  hiding it. Deck edges on RING TRANSPORT lift by about 30 luma on average and no pixel anywhere gets
  darker.
- **A room stops announcing its crate before its threat** (#695, PR #722). Hazard-striped paint had one
  brightness, worn identically by a barrel you can detonate and by a stripe that only means "service run".
  It now has two ranks: a barrel keeps its yellow byte for byte — that colour is information, not
  decoration — while hazard bands on walls and shelves and the plain crate drop to 0.74× the luma at the
  same hue and chevron geometry. At the ARCHIVE arrival seat the barrels are now the loudest surfaces in the
  room and they are the ones that react when you shoot them; at THE STACK the crate sits below the deck's
  own brightness for the first time. No enemy got brighter.
- **A staircase reads as steps** (#515, PRs #700, #707). Each step's vertical face now takes a smaller share
  of the room's light than the tread above it, so a flight of three quarter-metre steps stops presenting as
  one low band with a hard top edge — legible as a kerb, not as a way up — and the tread you are about to
  step on carries a thin dark nosing line where the floor crosses into the higher step. Close to the flight
  the treads stop blending into a warped plane and read as separate surfaces you can count. Drop faces,
  cliff faces, walls and every flat level are byte-identical, and where a step meets a lip the crease keeps
  the pixel rather than the new line.
- **The long guns are held at the hip, not parked in the corner** (#632, PR #705). Carrying the shotgun or
  the rifle without aiming, the support fist now sits on the pump or handguard it was meant to be wrapping
  — it floated 14–16 mm below it — and the gripping hand has come up out of the bottom edge of the picture
  onto the grip it is authored beside. About 21,000 pixels of the hip frame change on each gun. The pistol
  is byte-identical and the aimed picture is untouched: both terms ramp to zero the instant you aim down
  sights.
- **A dark mezzanine now reports why it is dark** (#353, PR #729). Nothing on screen: the light pass keeps a
  receipt for every overlook deck it was handed, so a deck that stays dark is now either a named condition
  (the lamp was placed, the deck's own band already carries the light, a prop took the cell) or geography
  the three-lamp-per-sector budget never asked about. Previously both printed the same "4 of 17 decks DARK".
  One real bug came out of it: an authored sector reported the *previous* sector's overlook pairs.

### Fixed

- **An enemy is one body, not a fan of cards stood on end** (#655, PR #715). The seam wave that paints armour
  was counted ten seams per authored body height whatever mass it was shading, so a brute's chest carried 26
  hard-edged brightness steps across 3.8 px of surface — six whole periods, six faces alternately turning
  toward and away from the key light — over a silhouette that was already good. The wave now takes its
  density from the box it shades, one period across the torso, so a brute is one lit flank and one shadowed
  flank (2.4 steps a row over 43 px runs). The brightness range is unchanged at 21 → 74: the ramp got
  longer, not dimmer, and no lamp behind him dimmed.

### Known limitations

- The lit slab edge is only where a storey edge is actually in frame. At the graded arrival seats of ARCHIVE
  SUBLEVEL, ABATOIR CORE and THE STACK the picture is byte-identical — those frames contain no step-up slab
  face to paint — so the near-black region in ARCHIVE's arrival frame turns out to be overhead geometry,
  which is the ceiling half of the same issue, not a riser (#421, PR #732).
- Stairs are legible close and still read as a ramp past about 6.5 m: the nosing is painted on the rows the
  ground pass owns, and at distance the flight is only a few rows tall (#515, PR #707).
- Putting a floor above the arrival room costs the first frame light. The three generated arrival frames read
  4–5 lumas below their previous values (69 / 76 / 68) because a ceiling underside is the darkest surface the
  material family has. No lamp was moved, placed, scaled or re-weighted; the delivered-light check is
  unchanged to the digit (#421, PR #706).
- The overlook lamp is a plain floor fixture, not a ceiling fitting with a glow: it deliberately carries no
  bloom disc, because a disc centred on a one-cell lip spills off its own surface past the glow gate. Up
  close it is the corridor lamp stood on a deck, and there is no vantage yet whose frame proves the deck's
  pixels changed - the recorded cameras never contain a deck (#353, PR #730).
- The grown deck on RING TRANSPORT still runs past the last lamp — its give-back found nothing to hand back,
  so that sector's band stands inside a lamp's reach while ARCHIVE's does not (#421, PR #706).
- Shotgun and rifle wrists still leave the bottom edge of the frame on their way to a body behind the gun;
  closing the rest means authoring the forearm's own seat, which this pass does not attempt (#632, PR #705).
- No arrival frame yet shows a doorway you can see yourself walking through. Naming the opening a room's wall
  break belongs to has been fixed for walls that run alongside the view, but standing the two columns a door
  frame needs costs ABATOIR CORE five lumas at the spawn seat and puts it outside the exposure band, at every
  depth, cladding and orientation tried (#631, PR #701).

## [v1.4.18] - 2026-10-29

### Added

- **A landing now bends your knees** (#634, PR #694). Arriving on the floor used to stop the camera dead on
  one frame and pile screen-shake on top of the stop. The eye now dips with the fall's own downward speed and
  springs back over about a fifth of a second, and the dip is sized by how far you fell: dropping off a kerb
  nudges you, dropping down a shaft takes the wind out of you.

### Changed

- **The gun at your hip reads as carried, not glued to the camera** (#632, PRs #690, #693). While walking, the
  muzzle now points back inboard across the body, turned further in the longer the barrel, so pistol, shotgun
  and rifle are three silhouettes instead of one shape with three textures; the pistol's support hand comes
  onto the gripping hand instead of floating in the air holding nothing. The aimed picture is untouched — both
  terms ramp to zero the instant you aim down the sights. The carry also rides shallower than first reviewed:
  at the deeper pose the barrel crossed the centre of the frame and painted over the lit lip of the step you
  were about to take.
- **Where you wake now turns toward the storey above you** (#421, PR #698). When a sector has a deck over the
  entry room but no deck edge the arrival rule could admit, it gave up and faced a fixed 0.6 radians — a
  number left over from before the levels had height at all. It now sweeps sixteen bearings and takes the one
  that frames the widest slab underside, but only when that underside is inside the range the rule itself
  scores, so a heading never swings the frame at a ceiling too far away to see.
- **An edge stores one answer** (#633, PR #692). Every floor boundary now records what kind of edge it is —
  room, step, drop, rail or cliff — and the walk test, the renderer and the diagnostic probes all read that one
  record instead of each re-solving the question from the two heights. A rim now behaves the same way from
  whichever side you come at it; previously one level could show four different answers at one edge. Guard
  rails exist as a recognised kind but no level authors one yet, so there is no lip you can be refused at.
- **The columns you walk between finally wear the room's fittings** (#400, PR #685). Free-standing piers are
  raised by a later pass than the one that furnishes walls, so they were the last faces in a generated level
  that were bare concrete from floor to ceiling — measured at 27 of 35 furnished faces in the archive, 6 of 14
  on the transport ring, 39 of 65 in the abattoir. Walking past a pier now tells you which sector you are in:
  shelving in the archive, a drum on the transport deck, a duct collar in the abattoir.

### Fixed

- **Going down a staircase is walked, not fallen** (#634, PR #694). The eased step down left the feet about a
  millimetre above the floor they were settling onto, and the airborne test read that lag as free fall, so a
  straight walk down three treads was 13 airborne frames out of 54 and read as "step, fall, fall". A descent
  the level was built as a climb — a stair, a ramp, a ladder — is now walked down.
- **The first frame of a sector is no longer an empty box** (#631, PR #689). The wake room's bay break was
  dealt at a fixed number of cells along a grid axis, which is only "so far down the view" if you face that
  axis; you wake at roughly 45 degrees, and in a shallow room the candidate rows all fell outside the room and
  the fallback stood the break off to one side of the view. Depth is now measured as ray travel, so the break
  lands where the first view actually reaches.
- **A heading rule stopped swinging the camera at a deck it had already called too far away** (#421, PR #698).
  The underside sweep scored where a sight line *entered* a cell rather than where the column it draws
  actually is, so a slab just past the scoring range could win on a hairline, turn the arrival frame by 20
  luma and then show zero pixels of the underside it claimed to frame. Reach is now measured to the column
  that draws, and a sweep that frames nothing answers with the heading the level would have used anyway.

### Known limitations

- A dealt staircase reaches the screen but still does not read as steps: its risers and its treads shade
  identically, so a flight reads as a ramp with texture on it. The vertical faces are being separated from
  their own treads now (#515, measured in PR #699).
- The furnishing work (#400) now covers every generated face measured by the fixture census, but the issue
  stays open while authored surfaces are checked against the same rule, and the arrival-deck framing work
  (#421) is still under measurement rather than closed.
- The new landing spring is set from measurement (about 0.2 s, critically damped) and has not been tuned by
  feel; how heavy a fall *should* feel is still open for a human call (#634).

## [v1.4.17] - 2026-10-28

### Added

- **Surfaces that never carried anything now carry something** (#400, PRs #679, #681). The exposed side of
  a raised deck is the longest unbroken sheet of wall in a generated level — 12 to 16 m — and it used to
  carry exactly one object, dropped at its middle, with up to eleven metres of blank concrete either side. It
  now carries one every six metres, so a long slab side reads as a service run instead of one drum in a
  field of concrete. A free-standing one-cell pillar or the stub end of a wall sat below every fixture
  pass's minimum wall length and could be circled on all four sides as a clean sheet from floor to ceiling;
  those faces now take an object from the sector's own vocabulary — shelving in the archive, a drum on the
  transport deck, a duct collar in the abattoir — so a free-standing wall tells you what the room is for
  from whichever side you come at it. Nothing was brightened: fixtures borrow the wall's own light, and no
  material, lamp or threshold moved.

### Changed

- **The gun at your hip is carried, not bolted to the camera** (#632, PR #661). Pistol, shotgun and rifle
  used to share one hip anchor, so the standing frame could not tell you which weapon you were holding. Each
  now has its own seat: the pistol rides high and inboard near the armpit, the shotgun sits wider and lower
  with the muzzle canted in, and the rifle is carried furthest out and lowest of the three. Bringing a gun
  onto the sight line is untouched — the pose ramps to the shouldered anchors, so the aimed picture is
  pixel-for-pixel what it was.
- **The room you arrive in is arranged around where you are looking** (#631, PR #671). The break that splits
  a big room into two bays was placed a fixed number of cells along a grid axis, which is only "so far down
  the view" when you face that axis — and you wake facing roughly 45 degrees on every generated sector, so
  the break often landed in the half of the room the first frame never looks at. It is now placed four, five
  or six cells down the actual line of sight, and the gap you walk through sits on the cell that line
  crosses. Those gaps are now framed too: the two columns either side of an opening in a pier line carry a
  door frame, so a row of columns says *where you go* and not only *where the room stops*. Paint only — no
  cell was opened, closed or re-levelled.
- **The object you wake facing stands on the wall you actually see** (#400, PRs #672, #677). The generator
  furnished the two grid directions nearest the spawn heading, which on the deals the probes deal could put
  the furnished face 42 degrees outside a 71-degree frame, and could walk straight over the lip of a raised
  deck to bolt a rack to the solid wall *behind* it while the face filling your view stayed bare. It now
  marches the heading itself and stops at the first face the eye stops at — a solid wall, or the side of a
  deck that steps up out of reach.
- **Hostiles separate from their background in the last room where they did not** (#611, PR #682). The
  value step shipped in v1.4.16 measured a body against the pixels his own draw produced, but a crate nearer
  than the body is drawn after him and painted over part of that silhouette, so the correction was being
  fitted to pixels the frame never kept. It is paid at the end of the frame now, over the pixels he really
  covers. At the worst dealt seat on level 0 a grunt 10 m down a clear line went from 2.5 luma of separation
  from the surface directly behind him to 5.2 — the same class as the other three levels' worst cases — and
  the standing contrast debt row for this is gone.

### Fixed

- **Looking off the edge of a deck no longer stretches a floor to the horizon** (#518, PR #680). A deferred
  floor column whose ray ran out of the level without ever reaching a surface still reported "the ray
  arrived", so the pixel kept the last authored floor height it had been handed — measured at 23 m where the
  same ray's own band answers at 7.7 m — and read as a flat grey smear of deck lit by a lamp in a room you
  never entered. Such a pixel now answers with the height of the band you are standing on, the way that
  row's own far fill already did. A ray that stops inside the level paints exactly what it painted before.
- **A pit's near lip stopped counting as a rendering defect** (#518, PR #678 — no pixels changed). Looking
  down a pit, the pixels along its near edge are the deck's own drop face, a real surface nearer than the
  far lip behind it. The acceptance pose judged them against a floor-only reference that cannot see that
  face, so correctly drawn pixels were being logged as phantom geometry and pointing the fix at the wrong
  solver. They are now explained by that face or the row fails on them.

### Known limitations

- A few short faces still carry nothing — 8 / 8 / 26 / 0 on the four sectors — every one of them a face the
  placement bookkeeping already counts as owned by a neighbouring face of the same one-cell wall (#400).
- From a standing arrival seat a framed pier gap still does not read unambiguously as a doorway, and a room
  too shallow to be crossed — ARCHIVE SUBLEVEL's 9x8 arrival room — still has no room for a break four to
  six cells out (#631).
- Whether the carried gun *looks* held is a human call. Nothing measures hand surface against weapon surface
  at the hip yet, so the hands move to where they were authored rather than to a measured grip (#632).
- The flat dark band above a deck's drop face is unchanged here; that is the deck-underside work (#421,
  #517) and will still show in any frame of that area.

## [v1.4.16] - 2026-10-27

### Added

- **Every room you walk into has something to walk past** (#631, PR #644). A dealt sector used to open on
  one long empty box: a lid, a floor, a strip of wall, and nothing between the crate line and the far
  surface. Each room now carries a **pier run** — a line of single columns across the room's longer view,
  one cell of gap between piers — so the room breaks into bays and you see *past* the line instead of into
  it. Piers wear the room's minority wall face rather than its primary one, so they read as columns
  standing in a bay and not as a slab of the deck. In the room you wake in the line is placed from your own
  facing: four to six cells down the view, with a gap on your centre line, so the first frame looks
  *through* the columns at the room beyond. A pier can only ever remove openness, so nothing you could
  reach before is unreachable now. Authored THE STACK is untouched.
- **The wall you walk toward carries a thing** (#400, PR #649). The face exposed where a deck steps up used
  to be one uninterrupted sheet of concrete. Where an axis sight line from your spawn met a wall carrying
  only paint, that face now mounts an object for its sector — a drum or tank in RING TRANSPORT, shelving in
  ARCHIVE SUBLEVEL and THE STACK — in up to two directions per sector. Each stands well off the face, so it
  keeps a flank and an edge when you look along the wall at an angle instead of reading as paint. On a deal
  whose arrival walls are already furnished the pass places nothing and the level's bytes do not move.

### Changed

- **Hostiles resolve a beat earlier at the ranges this game is actually fought at** (#611, PR #657). A
  body's delivered colour was *predicted*: background samples taken around his silhouette, and his own
  value re-computed from a shading model. Every term of that model was right and the mean of his pixels
  still was not, so in unfavourable rooms he landed within a point or two of the wall directly behind him —
  no silhouette at all at 8-16 m. His value step is now measured at the pixels he really takes over: colour
  and depth inside his projected box are saved before he draws, and only a pixel whose depth his draw
  lowered counts as his. The push is paid against the surface that was provably behind him, the same pixel
  in the same frame under the same lamps.
- **The front page's frames describe the build they came from** (#597, PR #666). All eight screenshots were
  re-taken from the deployed build and each caption now carries that build's own numbers.

### Fixed

- **Looking off the edge of a deck no longer stretches that floor to the horizon** (#518, #515, #516, #517,
  PR #670). Deferred floor columns — the ones a row hands to a second solver because a height boundary
  crossed under them — could adopt a *lower* plane further along the ray and then paint with it, even when
  the ray never arrived at any surface. A deck's altitude was then solved out to the horizon: warped stairs,
  a pit that read as a table when viewed from the deck above, and the edge of the band you were standing on
  turning into a texture suggestion instead of a place. A march that reaches nothing now says so, and those
  pixels answer the floor you are actually standing on or the far band. The march's crossing budget also
  stopped hiding a second, shorter reach inside the one it declares, so a ray that used to run out of tries
  now finishes its own walk.

### Known limitations

- **Standing under a mezzanine still reads flat** (#421, PRs #660, #663). Every pose the census measures
  today clears its underside luma floor — `node tools/view.js` prints the per-level rows — but a frame that
  shows the storey above you from directly beneath it is still the sheet this work was filed from. A new
  census row now says whether the limit is your heading or the deal itself; on the first generated sector it
  is the deal, not the lens.
- **A rim can still disagree with itself** (#633, PR #673). An edge that stops your feet while painting
  nothing, or a painted kerb that turns out to be a wall, is still possible: the per-boundary *kind* is not
  stored yet. This window removed two edge words that were documented but implemented nowhere, so the three
  places that ask "what is this edge" can no longer give different answers. The issue stays open.
- **The ceiling's radial streak is unchanged** (#19, PR #667). The texture-carried fan sits inside 4 m,
  where the pixel is magnified; the far-field walk measures zero on the fetch that ships, so that knob stays
  a one-constant A/B instead of becoming a seventeenth filter. The acceptance target it was gated against
  sat below the streak of a ceiling with its texture removed — a bar no fetch change could have met — and is
  now verdicted against the shipped look.
- No crash- or stall-class fixes landed in this window.

## [v1.4.15] - 2026-10-26

### Added

- **THE STACK has a floor above you, and it reads as a floor** (#421, PR #656). The west hall now carries a
  four-cell mezzanine a metre over the deck, reached by a three-tread stair that shows on the minimap, and
  you can stand on it. Two lamps make it legible: one standing on the deck above, so the raised floor is lit
  by something that is actually on it, and one in the hall below, so the aisle under the slab is lit too.
  Before this, a raised floor left both the deck and the space beneath it unlit, so a floor overhead was a
  flat black sheet you could not tell apart from the level's own ceiling. The stair and the slab are on the
  sector's minimap bands, so the map still tells you which storey you are on.

### Changed

- **A crate 8-16 m away stands on the deck instead of floating over it** (#18, PRs #650, #654). The contact
  shadow that grounds a hostile's feet grew with distance on purpose, because a patch drawn in metres
  collapses to a pixel or two by the time he is 12 m out — but the growth only applied to bodies, so at the
  ranges a fight actually starts a crate's bottom edge was as bright as its top edge and it looked like a
  decal pasted on the floor. Props now get the same rule. It removes light rather than adding any, so it
  still works in the dark rooms where a brightened rim used to floor to nothing. The near field inside 4 m
  is unchanged, byte for byte. The check behind it now judges the ink by *where it lands* — every far dark
  pixel has to fall inside the footprint of a shadow that could have cast it, and the pool's width is
  measured against the crate rather than against its own disc — so a cue that has smeared into a smudge
  fails instead of passing with the same pixel count.
- **The front page describes the frames it shows** (#597, PR #651). All eight screenshots were re-taken from
  the deployed build and each caption now carries that build's own numbers instead of figures from an older
  one. The pit-lip frame was the worst offender: the darkest frame on the page, with 149 of 763 rows under
  luminance 34 and a 142-row dark run from row 255, captioned as two dark rows and a 2-row run.

### Fixed

- No crash- or stall-class fixes landed in this window.

### Known limitations

- The mezzanine deck is deliberately four cells, not a wing. The minimap takes the sector's modal floor band
  as its datum, and a deck of six or more cells would flip that band, at which point the map's colour stops
  telling you which storey you are on — so the deck that fixes one cue would break another. Dealt (randomly
  generated) sectors still never raise a floor over another, so this reads in THE STACK's authored layout
  only; #421 stays open for the rest.
- The crate's contact pool is honestly loose at long range: the sanctioned growth alone puts a 0.27 m crate's
  patch at 0.88 m by 13 m, so the width bar catches gross widening rather than a few centimetres, and the
  final read on crates at 8, 12 and 16 m in lit and unlit rooms still needs an eye on a running frame.
- One front-page frame — the pit lip — came off a cleared load, and its HUD reads 0 LEFT where the same
  sector's arrival seat reads 8. Its caption now says so instead of hiding it. A clean re-take needs an
  instrument that re-deals the same layout, and has to take all five level-0 frames in one go, so it is not
  done here; #597 stays open.

## [v1.4.14] - 2026-10-25

### Added

- **Something is mounted on the wall you wake up facing** (#400, PR #624). RING TRANSPORT used to open on
  one long grey face with nothing on it while the other three sectors put a thing on your arrival wall. The
  generator now reads the four sight lines out from the spawn square and requires the first wall one of them
  meets to carry an *object* — a rack, a tank, a vent plate or a doorway, each standing far enough off the
  face to show a flank and hold a silhouette at 8 m. A wall that already carries one is left alone; a wall
  carrying only paint has that paint turned into the object. Rooms also try their object kinds before their
  paint kinds, so the fixture every room is guaranteed to have is a thing rather than a stripe.
- **Racks and duct collars stand off the long walls** (#400, PR #647). THE STACK's six long straight runs
  that owned nothing but a hazard stripe now have an object at the point down the wall your eye lands on
  when you look along it; the six that already owned one keep it, so all twelve of that level's qualifying
  runs carry an object. The other three sectors look exactly as they did — the new rule found their runs
  already furnished and says so rather than painting over them.
- **A hanging ceiling lamp shows its lamp** (#629, PR #630). In a tall room a pendant was a dark three-metre
  rod with a two-pixel lens on the end, so the roof of the frame carried a black column and none of the four
  arrival frames showed the light itself. The fitting now has a shallow cone reflector with its own glow at
  the mouth, the drawn stem is capped at 1.6 m so a rod is never the longest line in its own fitting, and a
  rod is no longer drawn at all when a wall or slab hides the lamp at the end of it. No light source moved,
  so no light pool changed.

### Changed

- **A hostile reads against the wall that frames him** (#611, PR #626). In a room that lit an enemy to the
  same brightness as the surface behind him, he arrived a beat late — you were finding him rather than
  seeing him. The game now checks four pixels just inside his silhouette that the depth buffer says are
  *behind* him, and if his own paint would land him less than four luminance under that surface it darkens
  his albedo until he does not. The push is a grey scale, so his colour is untouched, and it adds no light —
  the room is not made brighter to make him visible. At each sector's 10 m seat the value step is now
  10.9 / 12.7 / 6.0 / 15.2 lumas against a 4-luma bar; with the term disarmed in the same build the first of
  those falls to 3.2, which is the defect.
- **A grunt's head sits on his shoulders** (#80, PR #628). The band of neck between shoulder line and head
  was 6.1 % of his height and it was the side of a tube — the one face whose brightness depends on the
  room's light — which is why a head that was geometrically closed still read as floating in a dim cell. The
  exposed column is capped, so the top of the shoulders carries the head's weight visually; the band is now
  4.8 % of body height. The visor rides the skull, so a lower head cannot leave it behind. Hounds and brutes
  draw identical pixels — only the grunt's geometry was long.
- **Close up, the ceiling stops combing into streaks** (#19, PR #645). A ceiling tile near you is tens of
  screen pixels wide, so a pixel there covers *less* than one texel of the material and the fetch answered
  with that single texel — whose value depends on where the pixel sits, which drew as a family of lines
  through the vanishing point. Such a pixel now takes part of its material's average in proportion to how
  little of the material it can see; one that covers a whole texel is unchanged. THE STACK's roof near-field
  streak drops 119 -> 78, and along-row grain on the shipped frames moves at most one point from the previous
  build (27 / 28 / 29 / 24), so the roof still reads as a surface rather than porridge. The floor is
  untouched — the term is gated to ceiling rows.

### Fixed

- **A floor above you stops wearing the ceiling's paint** (#421, PR #641). Look up under a mezzanine and you
  saw the level's own ceiling material — same grain, one straight edge, no depth — so the storey directly
  above you looked like the roof over your head everywhere else and you could not tell where the slab's edge
  was, which is the edge you shoot over. It now reads as a floor seen from below: painted plate over joists,
  a joist shadow every half metre along the span, and a lit near edge where the deck above stops. Under RING
  TRANSPORT's raised deck that near edge steps 18 lumas instead of 7.5. Nothing was lit harder: the change is
  four shape constants on a surface the renderer already drew, so the room below still decides how bright the
  plate gets and the underside still cannot out-light the deck you stand on.
- **An enemy standing next to a crate keeps his own contact shadow** (#18, PR #646). Where his shadow patch
  and a crate's overlapped, the floor took whichever disc was registered last — and props are registered
  after bodies, so it was always the crate's. A crate's disc is small and tight, so on the deck the two share
  his grounding simply stopped and he floated on the one patch of floor where he was closest to something. The
  floor now answers a pixel with the darkest disc covering it, which is what the wall-face pass has always
  done, so the two agree and the overlap belongs to whoever occludes more.
- **The generator's paint-to-object conversion ran on no deal, ever** (#400, PR #647). The rule that claims a
  face wearing only a hazard band or pipe run and bolts a thing to it in place compared a stored face
  orientation against the wrong numbering and returned false every time it was called — three separate passes
  asked for it and all three got nothing, on every deal. It is fixed, and the probe that covers it has been
  run against the broken arithmetic to confirm the new row can actually go red.

### Known limitations

- A crate more than about 4 m away still casts no contact shadow of its own; it grounds nothing at the ranges
  enemies are actually engaged at. That gap is now measured per caster so a red row names it instead of
  averaging it away (PR #648), and the fix is in review (PR #650) — giving props the same range growth the
  bodies got made an enemy's own far band collapse in the test that measures him, so the two need separating
  before it lands.
- Sector 1's long sight line is still one concrete band with tanks standing in front of it (#400). Its runs do
  carry objects, so this is not the same defect; what that frame needs is a fixture whose shape survives being
  seen nearly edge-on, which is a renderer question, not a placement one.
- Ceiling streaking is fixed where it was worst but not everywhere: sectors 0 and 1 stay above the streak bar
  at the shipped baseline, and the measurements on #19 put that residue on the light ramp and the slab geometry
  rather than on the texture fetch.
- Past about 22 m the game still stops drawing a surface, so the horizon stays a flat band and distance tells
  you nothing there (#616, still open).
- Several of this release's items keep their own issue open because only part of the acceptance landed: #400,
  #421 and #80 are visible improvements, not closed work.

## [v1.4.13] - 2026-10-23

### Changed

- **You arrive facing the storey the level built over you** (#421, PR #482). Every sector used to drop you at
  one fixed bearing whatever the generator had laid out. On ARCHIVE SUBLEVEL and RING TRANSPORT a raised deck
  already stands within twelve metres of the arrival cell — 19 and 26 columns of the first frame have a floor
  over their head — so the level opened on an empty stretch of deck with its best geometry off to one side.
  The arrival heading is now read from the map the loader just built: you walk in looking at the nearest deck
  overhead, at its lit underside, the lip where that underside ends, and whatever stands on top of it. RING
  TRANSPORT's opening frame stops being dim for that reason (its shipped frame mean goes 44.2 -> 94.3), not
  because it was relit — the same room, turned towards itself. ABATOIR CORE declares the bearing it always had
  and arrives identically on every deal; THE STACK still falls through to the shipped heading, because bringing
  its authored plateau into the seat's reach is the open half of this work.
- **The space past a room's far wall is air, not that room's own paint** (#19, PR #636). Looking beyond the
  last wall gave you a flat grey sheet, cut top and bottom by a dead-straight line and the same colour whether
  what lay out there was deck thirty metres away or nothing at all: the engine had no surface out there but
  answered anyway, with the room's material averaged to its own mean and lit only by ambient. Those rays now
  take the level's air at full fog — the value the horizon line is already filled with — mixed in by how much
  of the row left the map and ramped from the far radius, so the band reads as distance and nothing switches on
  as you walk past 22 m. Three of the four arrival views sit 1.5-3.3 luminance darker in that band and hold
  their overall exposure; `DEV.set('farvoid', 0)` puts the old sheet back for a side-by-side.
- **An enemy keeps his footing as he walks away** (#18, PR #638). The dark contact patch under a hostile is
  authored in metres, so the further he got the fewer screen pixels of it survived, and at 16 m it painted
  nothing at all on all four sectors — he became a cut-out pasted on the wall behind him, which took away the
  one separation cue that was supposed to work without any lamp. His patch now grows with range past a 4 m dead
  range, continuously, so a hostile walking away keeps a base instead of lifting off the floor. Inside 4 m
  every pose renders the same pixels as before, and a crate's or barrel's contact band is untouched.

### Fixed

- **THE STACK's upper floor is lit** (#199, PR #637). One fixture now stands at the north end of the storey the
  finale builds over you — the one band of that level no lamp's disc ever reached, its nearest fitting having
  stood 8.9 m away against a 7.2 m disc. Cells of the sector under no light at all drop from 336 to 156 of 3072
  (10.9 % to 5.1 % over the same twelve deals), and looking south from that storey reads lit to the far wall
  instead of going near-black by mid range (frame mean 61.9 -> 94.5 at that seat). What stays dark stays dark
  because it sits near the edge of a lamp's own falloff, not because nothing was ever placed to reach it.

### Known limitations

- **The far field is half fixed** (#19). The change above covers rays that leave the level. A far ray that
  stays *inside* the map still ignores the fog law, so a room forty metres out reads as bright as one at
  twenty-two (#616) — the band's brightness for those rays is the next thing to correct.
- **The gun in your hands is still mostly silhouette** (#587). A carried pistol's barrel, magazine and grip
  contribute no pixels at the hip and the shotgun and rifle a few hundred each; what should be rounded parts is
  one flat slab, and two of the three guns' parts turn out to sit behind the rig's own near plane rather than
  behind other geometry. Lowering the tubes and raking the grips were measured and do not help. The per-weapon
  shortfall is printed by `tools/view.js viewmodel` instead of being argued from prose, and closing it is open.
- **A hostile ten metres out can still lose to the wall behind him** (#416, #611). The separation check gained
  two arms that price what the room is doing: on ARCHIVE SUBLEVEL wall grain accounts for only 11 % of the
  busyness delivered behind his outline, and flattening the lamp field makes that region *busier* rather than
  quieter, so no surface or lighting change buys him the edge — it has to come from his own edge. The
  deal-by-deal sweep now reports the deal closest to failing rather than the last one measured, which surfaced
  an ABATOIR CORE deal at a tenth of the brightness bar. That deal is now measurable; it is not fixed yet.
- **The glow overlay still carries no altitude term** (#221), so a conspicuously dark frame can survive a
  correct lightmap, and no placement pass is planned for it — the fix belongs to the shade side.

## [v1.4.12] - 2026-10-21

### Changed

- **A generated sector has more than one ceiling height** (#548, PRs #564, #612). Every room-shaped space a
  level deals now authors ceiling of its own: the big room reads tall, the small room reads low, and the
  corridor between them is the thing you duck through. Before, every room on a dealt level carried the same
  four units of air, so the roof was one continuous plane with no seam and no end anywhere in the frame, and a
  six-cell room wore the same lid as the atrium — which is why "the frame is floor, roof and a sliver of wall"
  survived the change that was supposed to answer it. Every dealt sector now puts at least two room ceilings in
  the world, so the eye gets a second plane to measure the first one against, and the wall you can walk up to
  runs well above your eyeline instead of sitting in a band over your head. Corridors, doorways, crawlways and
  ladder columns keep exactly the air they had, and no floor, step, slab or stair moved: the level deals the
  same geometry cell for cell.
- **Stairs, pits and platform edges show the surface your ray actually reaches** (#518, PR #584). A floor pixel
  whose ray slipped under a slab used to be painted at the distance of the plane *beyond* the crossing, so the
  far deck stretched across a hole, the bottom landing was painted over the first treads, and the surface past
  a raised band's edge smeared out to the horizon. That one wrong distance was the shared cause of three
  separate complaints — stairs looking warped (#515), a pit reading as a table from the deck above it (#516),
  and a platform's own edge not being a place you could read (#517). All three are gone with the one fix; the
  ordinary case, a floor you can see straight down onto, is unchanged pixel for pixel.
- **The corner of every frame is a hand, not a crate** (#562, PRs #567, #613). The mass under the gun finished
  in a flat right-angled cap with the back of the hand a plate aimed straight at the lens — two flat faces at
  one depth is what a crate is made of — and it was painted the same tan as a crate. It is now a tapered fist
  with a knuckle end and a wrist end, a lit side and a shaded side, wearing worn dark leather that reads
  clearly cooler and darker than a crate at the same light; the cuff block is gone and what leaves the bottom
  edge of the picture is fist, wrist, forearm, with no rectangle in the outline. The forearm takes the same
  size ramp the fists do when you bring the gun up, so the wrist doesn't stay put while the hand shrinks to
  the grip. The gun's size, position and sway are unchanged.
- **An enemy keeps his own colours in a tinted room** (#611, PR #615). His paint used to have the dealt room's
  lamp hue multiplied over it, so in a room whose hue sat close to his kind's — a blue-grey grunt on a
  blue-grey wall, a maroon brute on pink — he was the wall's colour family with a bump in it and resolved a
  beat late. The room's cast on a body is now cancelled in his pigment, so at 8-16 m what reaches the eye is
  his own material while the wall behind him keeps the room's hue. He separates from his background in every
  dealt room rather than only in the favourable ones. In the strongest tint this also lifts him a little in
  brightness, which is the useful direction: he was darker than the wall behind him.

### Fixed

- **A room is lit as one space, not as a chain of pools** (#199, PR #585). Lamps read as isolated tables of
  light with a near-black plain between them, because the falloff curve's tail puts the deck at 0.04 of a
  source at four fifths of its radius — and nearly all of the dark floor in a dealt sector sits *inside* a
  lamp's own disc, so it was the curve, not a coverage gap. The floor a curve leaves under the floor level now
  sits at that level instead: a lit cell keeps its exact value, so nothing gains light for being near two
  lamps. Dark open floor roughly halves — 2.8 → 1.6, 9.6 → 7.2, 5.7 → 4.3, 16.8 → 10.9 % of open floor on the
  four sectors — while the overall lightmap mean barely moves, so a lamp still reads as a lamp and the room's
  size is readable from its ground.
- **The front page shows the build that ships** (#578, #533, PRs #604, #609, #614). All eight frames on the
  project page were re-taken from the deployed build rather than from a diagnostic render, and the two
  crate-distance frames the barrel work asked for are in place, so the pictures describe this game.

### Known limitations

- A camera that faces a raised band with no lamp standing on it still shows black floor there. The deck lift
  is deliberately band-aware and will not spill the floor's light up a riser, so this half of #199 is lamp
  *placement* on raised bands, not another falloff term.
- THE STACK, the hand-built finale, authors one room clearance: its ceilings come from plan glyphs and the
  new per-room rule never runs there, so the last sector still reads flatter in height than the three dealt
  sectors before it. (#548)
- Nothing you can stand on is an underside over the room you wake in — a raised step is one unit up while a
  room's ceiling sits four units over its own floor, so no step placement can be a ceiling above you. A real
  second storey (#353) is owed before that reads. (#548)
- More air per room puts more roof in the frame, so the roof's own brightness work (#495) matters more after
  this, not less. Measured here, no sector's roof share rose and one ratio moved 0.80 → 0.77, still above its
  bar — but the pressure is now in the same direction twice.
- The magnified ceiling term for the near-band hairline comb ships switched off (#19, PR #610). It is sound
  and free, and an earlier claim that it fixed the comb was wrong: measured against the shipped build, one
  sector moved for real and three moved by nothing to one point, because the near band is owned by the light
  gradient and the slab geometry, not by the texel. The term stays in the build behind a development switch
  with a probe row that can fail if it stops reaching, so the next take starts from a measurement.
- A hostile's separation is now shown by existing contrast rows rather than gated by its own per-sector pair
  of bars, and the front-page hero frame has not been re-taken for it. (#611)

## [v1.4.11] - 2026-10-20

### Changed

- **Looking up reads a ceiling now** (#495, PRs #589, #599, #600, #601). The roof covers 40-50 % of a standing
  frame and was the flattest, darkest thing in it: a flat sheet with a fan of aliased speckle near the horizon.
  Its detail was simply too fine to survive — a ceiling is drawn at tens of centimetres per pixel, so the
  distance filtering averaged the texel speckle away and delivered a mean. Every ceiling material is now broken
  into slab bays about 0.45 m across, which are two, four and eight pixels wide at the near, mid and far
  distances a roof is actually seen at, so a joint stays a joint: panel seams read as bays, rock strata read as
  slabs, the hide in ABATOIR CORE reads as stretched sheets. The bays are laid out to average exactly zero, so
  no ceiling gains brightness for being detailed. Each sector's roof was then re-valued against its own deck and
  the decks give part of it back, so the frame is traded rather than brightened: ARCHIVE SUBLEVEL's roof moves
  from 0.49 to 0.68 of the floor you walk on, RING TRANSPORT 0.45 to 0.70, ABATOIR CORE 0.59 to 0.65, and
  THE STACK's vault keeps its own paler instance of the same rock. Ceiling brightness still cannot out-shine the
  deck it spans, lamps and geometry are untouched, and no sector's overall exposure moved out of its window.
- **The gun's rounded parts stop being one flat value when you aim down the sights** (#587, PRs #594, #595).
  Two separate faults. The surface added to the weapon last release was computed and then thrown away by the
  mesh builder, so the barrels, magazine tubes, stocks, grips and trigger guards still left the builder with no
  shading at all and painted flat. And the wrap-around shading that makes a pipe look round had been switched
  off for the whole weapon on the reasonable-but-wrong grounds that its pipes are too thin to carry it. They are
  too thin for *stripes*; they are not too thin for one wave around the part, which is what a faceted barrel
  reads as at this art scale. The pistol's grip, the shotgun's pump, grip and stock and the rifle's grip and
  stock now read as turned wood and polymer instead of slab. Thin parts — barrel crowns, magazine tubes, trigger
  guards — deliberately keep their lengthwise machined rings and no circumferential band, so they don't shimmer.
  The weapon's silhouette, size and brightness are unchanged and hip-fire frames are pixel-for-pixel identical;
  the roundness arrives when you bring it up.

### Fixed

- **There is one crate in the game** (#386, PR #596). The hand-built finale placed its cover at the scale its
  plan was drawn at, while every generated sector places crates 28 % smaller. Same prop, a third taller on
  screen and a wider obstruction to walk into — so the last sector's cover was not the cover you spent three
  sectors learning to shoot around and squeeze past. Both placement paths now read one scale, the one you
  actually learn. Lamps and barrels already agreed and are untouched.

### Known limitations

- The weapon's thin tubes still read flat in their second dimension; only their lengthwise machining is
  present. Giving them a circumferential band needs the shading amplitude split per term, which is not done yet.
  Parts emitted later also still repaint the hip pose's tubes wholesale. (#587)
- ABATOIR CORE's arrival frame reaches 0.65 roof-to-deck, just under the 0.7 the roof work set out for. Its paint
  is now at full parity with its own deck; the remaining deficit is the additive half of the delivered pixel —
  exposure lift and bloom compress a ratio — and that frame sits close to an exposure gate, so buying the last
  0.05 there is a different problem than painting. (#495, #505)
- Crates are now consistent in size but still one design; the finale reads as the same prop repeated.

## [v1.4.10] - 2026-10-19

### Changed

- **Your rifle finally has a surface** (#587, PR #588). Holding the gun at the hip, the receiver, dust
  cover, magazine and grip now read as machined metal with a legible light direction, the way a crate
  already does. Until now the viewmodel was the one object in the game painted flat — a grey solid in the
  bottom-right of every frame, in front of a world whose walls wear one of twenty detailed materials. Each
  face carries a shallow gradient with a few discrete steps of grain, and the detail is built to average
  out to nothing: the gun's overall brightness does not move, and the fists, sleeve and muzzle flash are
  pixel-for-pixel unchanged.
- **A barrel is no longer three flat bands of colour** (#533, PRs #579, #581). Grain now runs *around* the
  drum, at about the order of detail of the deck it stands on, and it stays put as you walk past. The
  cause was geometric: a barrel's structure coordinate was the ring vertex's linear position, which is
  constant on the two diagonal side faces of the drum, so half of every barrel in the world was being fed
  no detail at all while the crate next to it carried three times as much per pixel. Faces are now paired
  pixel-for-pixel at both levels of the distance coarsening, so barrels gain no light for being detailed —
  a barrel's mean is 26.3 here against 26.4 before.
- **The roof gets its brightness back on two sectors** (#495, PR #586). Roughly half of a standing frame is
  ceiling, and RING TRANSPORT and THE STACK had their whole sector dimmed by about five lumas to hold up one
  corridor's wall-to-roof corner. That corner is now held where it actually lives — at the junction, whose
  local cap was paying rows past its band nothing and, worse, multiplying them *up* — so the sector-wide
  dim was rolled back to its authored values. THE STACK's arrival roof reads 0.72 of the deck under it
  (was 0.59), RING TRANSPORT 0.46 (was 0.39), ARCHIVE SUBLEVEL 0.48 (was 0.45); ABATOIR CORE is unchanged.
  You read the panel grid and the rock instead of a dark wash, and no ceiling out-shines the surface it
  lands on: all six graded poses on all four levels stay at least 15 lumas under.

### Fixed

- **A raised floor's edge is now drawn at its edge** (#517, PR #583). Standing on a raised deck and looking
  down its lip, the crease belonging to the *far* floor — the one at the foot of the slab, a floor you are
  not standing on — was multiplied onto the deck a step short of the edge, so the place you are about to
  walk over was marked by a band of shade lying on flat floor. At THE STACK's face-lip frame that band sat
  96 rows below the last pixel of the slab's face, and 190 of 240 columns carried their strongest edge there
  instead of at the lip. One edge now marks the lip, and a down-lip crease on a dark deck gets its strength
  back through the same authored edge term a lit deck already uses. Movement is untouched — a one-quantum
  crossing stays walkable.
- **Looking up at a step no longer crashes the renderer** (#517, PR #583). When a lip sat above the top of
  the frame, the row the lip clip kept came back negative, the wall row loop started off the top of the
  screen, and on a level that authors no accent colour the first test to hit that path threw a
  null-colour TypeError inside `castWalls`. Found by running the full probe roster rather than part of it;
  such a lip now keeps every visible row on the deck you stand on.

### Known limitations

- **The floor beside a height change still stores depth your ray never reaches** (#518, PRs #580, #582).
  Nothing on screen changed for this one, and that is the honest state: two renderer fixes have now been
  built against the acceptance poses and neither moved them. What shipped is the instrument the fix needs —
  the poses had been handing their own reference march *your own footing*, so anything farther away always
  fell back to the row's own distance and counted as wrong no matter what was drawn. With that corrected,
  the phantom counts drop to 1817 / 3240 / 1952 pixels (from 3001 / 3240 / 4380) at the staircase, the pit
  and the band's edge, and every phantom pixel now names which pass wrote it — the row's own fill, the
  deferred copy, or both. Three different fixes, and this build is the first that can say which is which.
- **The roof is still under-bright at three of the four arrival seats** (#495, PR #586): 0.72 of the deck at
  THE STACK, 0.48, 0.46 and 0.54 elsewhere. The junction is no longer the reason; exposure headroom is. The
  ceiling is 41-49 % of the frame, so lifting it to 0.7x costs about +5 lumas of frame median, and the
  exposure gate leaves ARCHIVE and RING 9.7 and 9.5 lumas under its top anchor and ABATOIR 4.3. That is
  #505's call, not a number to move here. ABATOIR CORE authors no ceiling lift at all, so its 0.54 is the
  derived cap's ceiling, not a dose.
- **A floor above you still reads as a ceiling, not a floor** (#421). This build fixes the from-above half
  of #517 — the lip you stand on — but a slab seen from underneath is still open work. **The fan of radial
  streaks on distant floors and ceilings is still there too** (#19); neither is changed in this build.
- **Prop brightness is still out of the room band at seven seats across the four sectors** (#371), and the
  README's eight frames are still bound to an older build than this one (#578).

## [v1.4.9] - 2026-10-18

### Changed

- **A lamp now reads as metal standing in the light it throws** (#371, PRs #566, #570). A lamp's painted
  post, foot and shade were brightened as if they were part of the bulb, so in a dim room the fixture was
  the brightest solid in its part of the frame and the pool of light on the floor under it was *dimmer*
  than the metal standing in it — which is backwards, and it made a row of lamps read as a row of glowing
  sticks. The bulb itself is untouched, byte for byte; the fixture's metal is now dark enough that the
  order reads post < base < bulb. On the four sectors, lamps over the brightness bar went from six to
  one, and the one left is named below.
- **A barrel no longer earns extra light for being round** (#371, PR #574). Prop shading was centred on
  the flat faces of a box, but a drum's curved side always shows *some* face to the key light, so every
  barrel in the game collected about 10% more light per pixel than the crate standing next to it in the
  same light. Drums keep their lit side and their shaded side — only the average moved — and barrels and
  crates now sit in the same band as the rest of the room's props.
- **Three more sectors put their ceiling under the walls it covers** (#369, PRs #571, #576). Looking up
  in ARCHIVE SUBLEVEL, RING TRANSPORT and THE STACK gave you a roof that read *brighter* than the walls
  rising into it, which erases the one junction the eye sorts a room by: you could not tell where the
  room ended and the storey above began. Each of those levels now carries a deliberate value order for
  its surfaces, so the wall-to-roof corner holds and a lit vault reads as a lit vault instead of a wash.

### Fixed

- **A single step now looks like a step** (#517, PR #558). A one-quantum rise — a low mezzanine, a
  poked flight of treads, a kerb — drew no riser face at all, because the renderer asked a walkability
  question ("can I step up this?") where it should have asked a drawing question ("is there a face
  here?"). So a step you could walk up had no visible edge, no side face, and the deck beyond its lip
  appeared to solve *through* the step's own volume. Every step you can walk up now draws its face and
  its edge. Levels with no height changes are byte-for-byte unchanged.
- **Enemies sit on the deck instead of floating above it** (#18, PR #569). The shading that separates a
  body from the floor was painted as a disc centred under the silhouette — where the body itself covers
  it — so at any useful distance a grunt looked pasted onto the floor. That shading now lands just
  outside the feet, lighter where it spreads over more floor, and reads as a contact band you can see
  even when an enemy is edge-on. A grunt now looks like he is standing on something.

### Known limitations

- **Looking at the floor still shows a fan of radial streaks toward the vanishing point**, most obviously
  on floors and ceilings at distance (#19). This build adds the measurement that rules texture tiling out
  as the cause — coarsening the ceiling tile four-fold moved the streak score 27 → 30 and made the
  picture mushier, so the shipped tiling stays — which means the cause is still unidentified, not
  narrowed.
- **Looking down at a raised band, three views still answer the wrong distance** (#518, PR #559). Up a
  staircase, 3001 of 4620 sampled floor pixels store a depth farther than their own ray arrives at
  (walked 3.2 m against the adopted plane's 10.4 m); at the lip of a pit, the far riser's rows answer at
  3.5 m where the authored geometry says 8.5 m; and at a band's drop face the stored depth does not step
  where the face ends. These three are one defect seen from three seats, and the poses that measure them
  are now in the harness so the fix has something to be graded against.
- **One lamp still sits just over the brightness bar** (#371, PRs #557, #560, #565). The fixture in
  ARCHIVE SUBLEVEL is metal standing inside the brightest pool in its room, so the one value that makes a
  crate read right in an open hall leaves that lamp over the line — brightening the room's props as a
  group cannot fix it without dimming every crate. What changed this build is *how it is charged*: every
  prop is now measured against the deck beside itself rather than a room average, so the remaining
  offender is a named seat with a number instead of an argument.
- **Contact shading is one ring shape for every body** (#18). A grunt, a drone and a heavy all cast the
  same soft band; only its radius differs.

## [v1.4.8] - 2026-10-17

### Changed

- **A staircase now looks like a staircase** (#515, PRs #539, #540). Walking up to a flight, the deck
  read as a warped flat plane and the floor of the room *beyond* appeared to solve up through the steps
  themselves, so a staircase set in a wall line read as a ramp that is not there. The treads and side
  risers are now solid geometry with an edge you can see, and they wear the level's own wall material
  rather than a concrete no level is built from. Reported from live play: "stairs do not render and look
  like some weird warped view."
- **The floor you see is the floor your ray arrives at** (#518, PR #534). The ground pass answered a
  floor pixel by solving an infinite plane and painting whichever cell the solve landed in, so it
  adopted any *lower* floor further along the ray. Down a staircase you were shown the bottom floor's
  surface at the distance of a solve past the stairs; looking into a pit from the deck, the far lip's
  side was painted with the far deck's texture, at the far deck's distance, under the far deck's light;
  and the band you stand on lost its own far edge, because past that edge its surface was the deck plane
  run out to the horizon. The floor now walks the ray and stops at the first surface genuinely in the
  way — the question the ceiling half has asked since #170.
- **The face that caps a raised deck wears the room's own stone** (#518, PR #538). Every drop face in
  the game wore the same grey concrete — a material in no level's palette — so THE STACK read as ashlar
  walls meeting concrete edges. A drop face in an ashlar room is ashlar now, a drop face in a metal room
  is metal, and the joint between a deck and the face rising out of it is two materials that belong to
  the same room. Levels with no height changes are byte-for-byte unchanged.
- **Where the roof meets the side of a raised band, there is now a corner** (#369, PR #541). That
  junction was the one place in a vertical level where the roof ran straight into a slab side with no
  edge between them, so the frame could not say where the room ended and the storey above it began. The
  roof's junction band was skipped on exactly those columns, and its width was solved from the raised
  band's *floor* rather than the ceiling above it, which collapsed it to a pixel or two. The face-minus-
  roof gap at the lip reads +3.9 → +10.9 on RING TRANSPORT's main pose and -24.2 → -14.6 on ARCHIVE
  SUBLEVEL's. Every other pose, including all four look-up poses, is byte-identical.
- **The line where a room stops and its roof starts now holds across the whole corner** (#369, PRs
  #542, #543). In ARCHIVE SUBLEVEL and RING TRANSPORT a roof could read brighter than the wall it lands
  on, which erases the one junction the eye sorts the frame by: the bound that is supposed to keep the
  roof under the wall applied to a single screen row, while that corner is read over the eight rows
  nearest it. Median face-minus-roof gap is now ARCHIVE 22.6 / 19.5 / 14.9 / 21.2 / 24.7 (was
  14.4 / 0.3 / 3.2 / 13.0 / 17.4) and RING 15.0 and 11.2 (were -0.1 and 4.7). A roof already sitting
  below the line is written by the crease alone, byte for byte.
- **A crate and a barrel have a surface now, not three flat colours** (#533, PR #535). Props were fed no
  surface structure at all, and where they did get some it ran in one screen direction only, so a crate
  read as corrugated — ridges running straight down the box — rather than grained. Up close a crate's
  faces now break into 6 levels where they broke into 3, and that structure varies in both screen
  directions at the same brightness.
- **A crate stops outshining the room it stands in** (#371, PR #554). Furniture was lit through the
  branch that draws enemies, which adds a directionless fill whose only job is to stop a hostile
  arriving as a black cut-out at engagement range; no wall, floor or ceiling in the game carries it. A
  crate in a dim corridor therefore arrived as a lit card — brighter than the wall behind it and brighter
  than the deck under it, with no side of it in shadow. Enemies keep the fill. Furniture is now lit by
  the room it is standing in, and nothing was dimmed to get there.

### Documentation

- **The front page's eight frames now say when they have gone stale** (#536, PRs #545, #550, #553). The
  claim "this is the game as it ships" went false four times without anyone noticing, because a frame
  records a build and render work keeps landing. The frames have been re-taken off the build that ships,
  and a blocking check now compares the files that draw a frame against the files those frames were
  taken from, naming the one that moved. Nothing on the screen changes.

### Fixed

- **A storey that stands over a room without touching it is recognised as a floor above you** (#518,
  PR #547). The test for "is the ceiling over my head somebody else's floor" looked at the eight
  touching cells and stopped; it now looks up to four cells out, and refuses a floor that merely equals
  the plane already drawn there. No level dealt today stands a deck over a lower room, so the four
  sectors are unchanged as they ship — that is the measurement, not an omission, and a new `planes` row
  prints the count per deal so the claim stays a tool rather than a sentence. A synthetic overhang is
  classified correctly where the old rule left it plain ceiling.

### Known limitations

- A slab's side still presents one band where a tread face, a soffit and a void are three different
  spans, so a pit still reads wrong when seen from the deck above it (#518).
- THE STACK's own spawn pose still reads its roof-to-wall gap at 10.3 against the 15 bar. Three
  formulations of that bound all leave it near 10, so what inverts there is the deck's delivered light,
  not the corner term (#369).
- The generator raises a band by exactly one clearance, so nothing yet stands a floor *over* a lower
  room: the way up is visible from where you start, but you do not still see a second storey from
  beneath it (#518).
- Whether a staircase reads right on the live page is an open look verdict, not a passing row (#515).

## [v1.4.7] - 2026-10-15

### Changed

- **The ceiling stopped being a black sheet** (#495, PR #502). The roof is the largest surface in a
  standing frame — 41–50 % of what you see — and it was drawn at a third to a half of the brightness of
  the deck it covered, with no material in it. It now reads as a surface: panel grid, rock and its own
  shading are visible, and it sits at 0.56–0.74 of the floor under it instead of 0.41–0.57. THE STACK got
  its own rock paint so its vault lifts against a pale deck without washing out. Nothing got brighter
  overall: the lift is paid per sector out of that sector's own headroom.
- **The line where a room stops and its roof starts is drawn** (#369, PR #526). In ABATOIR CORE the wall
  used to run up and become its own roof — one red, three surfaces, no edge. A crease now runs along that
  junction, 0.6 m of ceiling deep, keeping its metres at any distance so it thins to a line far off
  instead of smearing. A high room reads as high. This spends no brightness to say it.
- **THE STACK's finale stopped looking like an overexposed photograph** (#503, PR #509). The floor you
  spawn on delivered 148 luma with 13.3 % of it past the clip point, so a lamp's pool could only blow out
  further and a body in the open read as a dark speck on white. A lamp's colour may no longer add
  brightness it isn't entitled to: that deck now delivers 98 luma with nothing clipping, in the same band
  as the other three sectors, so a lamp has room to rise above the floor it lands on.
- **A crack in a wall reads as a groove instead of a black hairline** (#416, PR #527). ARCHIVE
  SUBLEVEL's brick carried its cracks as a one-texel line about 110 luminance below the brick face, which
  is a crack up close and per-pixel noise past a metre — and, being the sharpest thing in the frame, it
  made a body at 10 m look flat by comparison. The groove is now wider than the texel that samples it and
  its dark is a shadowed brown. Surface relief is untouched; it is still the darkest thing on the face.
- **Enemies, crates and barrels now sit on the deck instead of floating over it** (#18, PRs #511, #531).
  A crate's base carries a visible dark contact band (6.4 % of its silhouette area against 1.6–2.6 %
  before), and an enemy's base band is 25–28 % deeper on every sector, so at combat range a hostile reads
  as an object standing in the room rather than a dark cutout pasted on the far wall. It is a multiply on
  the lit ground, so the cue survives the lamps going out.
- **An enemy at the far end of a march keeps his surface** (#416, PR #513). A grunt at 10 m arrived with
  one luminance per face — less local structure than the deck behind him — because the seam term was
  switched off just inside combat range to avoid shimmer. He now draws one coarser level of the same
  pattern instead of dropping it: his own surface reads 2.93 luma per screen pixel where it read 1.40, at
  the same brightness, so a body walking through that range boundary changes which seams he wears, not how
  bright he is.
- **The raised storey a level builds now reaches the room you wake in** (#421, PR #514). The generator
  used to place its plateau wherever a quadrant boundary happened to fall, usually the far side of the
  map. On ABATOIR CORE the number of columns within 12 m of your spawn that have a floor over their head
  goes from 0 to 14: the riser, the lip you can shoot over and the floor above it are now inside the
  distance the frame can actually resolve, and the way up starts near where you begin. Deals that already
  put something over the entry room are unchanged, byte for byte.
- **RING TRANSPORT has one deliberate mark on it** (#466, PR #500). That sector was so consistent a
  cold blue-grey that nothing in it looked placed on purpose. Every deck lip and stair nosing now carries
  a painted amber edge — a continuous warm line tracing where the platform actually is, at 1.5–2.1 % of
  the frame's coloured pixels.

### Added

- **Every room says what it is for, even in one open hall** (#422, PR #463). Rooms now get a wall fixture
  that names them — shelving, a tank with a sight glass, an arrow board by a doorway. RING TRANSPORT is
  dealt as one hall with no interior walls at several generator seeds, so the per-room pass found no wall
  to mount on and placed none anywhere; it now mounts on the first wall that room looks straight at, and
  places five on each of those seeds where it used to place zero. A fixture too small for the face it
  landed on is swapped for one that fits.
- **There is a hand on the gun** (#499, PR #508). The weapon is no longer one grey slab: a cool steel
  upper over a warm polymer lower with a parting seam between them, and a fist that reaches the frame at
  hip — the lower right of a spawn frame used to hold no skin-toned pixels at all.

### Fixed

- **A verdict that depended on which machine ran it** (#505, PR #512). The first-frame brightness check
  compares your arrival frame against a band, and one sector sat 1.5 lumas under its top — close enough
  that the same build passed on one runner and failed on another. The film-grain phase is now pinned on
  every measured frame (worth up to a luma of runner, not of code) and the gate renders its own failure
  anchors instead of trusting a transcript, so the budget it is operating on is printed with the verdict.
- **The finale's exit was scored against somebody else's map** (#421, PR #514). THE STACK's reachability
  check was reading the previous level's distance field at the wrong stride and had been printing `ok` by
  arithmetic luck; it now scores each level from its own field, seeded at the square the player actually
  stands on rather than the generator's own centre cell.

### Documentation

- All eight README frames are recaptured from the build that ships (#468, #431, PRs #532, #530), each
  served file byte-compared against the deployed build before the shutter, with a provenance row per frame
  in `docs/screens/provenance.json`. ABATOIR CORE's pair is a different room now — the level work above
  re-dealt that seed — and THE STACK's frame is a step dimmer than the one it replaces.

### Known limitations

- **Two sectors' roofs are still short of where we want them.** RING TRANSPORT reads at 0.583 of its deck
  and ABATOIR CORE at 0.530; lifting them further costs about 5 lumas of frame median at 41–50 % coverage,
  which is the entire distance from their arrival frames to the top of the brightness window. Getting them
  up means either something else in those frames giving way or re-deriving the window from its anchors —
  both bigger than a paint commit. #495 stays open.
- **The arrival frame has very little room under its ceiling.** The four sectors' first frames now sit with
  1.4 to 15.8 lumas to spare under the top anchor. That number is now printed instead of discovered in a
  failed run, but it has not been bought back: #505 stays open, and re-deriving what the top anchor means
  is a review decision, not a paint decision.
- **An enemy's grounding band is deeper, not wider.** Widening his radius is measured and does not fit the
  sanctioned shadow-area cap (1.3–1.7× at the next step up). The cap has to be re-derived from each
  caster's own footprint before a wide ring can ship, so #18 stays open with the prop half landed.
- **One long-range readability row is still debt.** ARCHIVE's 10 m body misses its bar by well under one
  luma of outline step, and no material pays it: flattening that seat's deck grain moves the background
  busyness by 0.01 and its light field moves the other way. #416 stays open.
- **A staircase near a lamp is the loudest thing in its room** (#466, PR #500). The painted lip band covers
  every riser on the level, stair nosings included. Excluding stairs is a one-clause follow-up if wanted.
- **THE STACK's plateau is where it always was.** That level is a hand-authored plan, so moving its raised
  band is an edit to the plan's altitude rows, not to the generator. And you still do not arrive *facing*
  the storey above you — that is the arrival-heading half of #421, still open.
- **Not every overlook deck is lit.** 4/5, 3/5, 7/8 and 1/1 overlook decks on the four sectors read lit
  from a source on their own band, and none of them is lit by a rule — every lit deck is the deal's
  accident. The count is now measured and printed (#353, PR #520); lighting those decks is not done.

## [v1.4.6] - 2026-10-13

### Fixed

- **Floors stopped throwing bright wedges out of the vanishing point** (#19, PRs #493, #494, #498).
  Every screenshot of this game showed a fan of pale lines running away from the camera across the
  deck. Three separate causes were found and fixed, each in the band where it actually lived. Deep
  in the frame, a minified floor pixel was handing most of its own area to a *single* texel of a
  coarser material — one stretched, hard-edged sample — and it now averages the area it really
  covers; that alone takes the floor streak from 52 / 66 / 64 / 69 down to 43 / 56 / 55 / 60 across
  the four sectors. Close up, within a metre or two, a floor pixel covered less than one texel and
  was reading one texel with a hard edge; it now takes the same four-tap fetch every wall and body
  in the game has always used, so the lines under your feet are gone without the picture going
  soft. And on RING TRANSPORT the deck's diamond plate and the panel ceiling's grid repeat faster
  than the far texture levels can honestly carry, so those levels now fade toward the material's
  own average instead of keeping a broken copy of the pattern — that sector's floor streak goes 55
  to 42, and its deck stops strobing along the sight line. Ridges are exactly as sharp as they were
  directly below you: level-zero texture is never mixed. The remaining streak is measured, bounded
  and still open on #19 — see *Known limitations*.

### Changed

- **Crates and barrels stopped being the loudest thing in a dim room** (#371, PR #491). Painted
  prop faces are 12% darker, so a wooden box reads as a solid standing in its room rather than as a
  saturated orange card in front of a dark wall. Sweeping every seat in each sector — not just the
  four arrival cameras the earlier pass looked at — the count of seats where a prop outshines the
  deck it stands on falls from 3 to 0 (ARCHIVE SUBLEVEL), 1 to 0 (RING TRANSPORT), 3 to 0 (ABATOIR
  CORE) and 1 to 1 (THE STACK). Lamps are untouched: a lamp is still the warm thing that says *that
  room is lit, you can walk there*.
- **The stone decks of ARCHIVE SUBLEVEL and THE STACK lost their green** (#466, PR #492). Those two
  sectors are grimy stone under an amber lamp, and their floor was the one surface wearing a damp
  vegetation green nothing else in the room has. The flagstone mottle is now a dry lichen brown at
  the same brightness: at ARCHIVE's arrival seat the deck-to-wall hue gap closes from 27 degrees to
  12 and the room reads as one interior. No exposure moved and the other two sectors are unchanged.
- **ABATOIR CORE's floor is no longer the same colour as its walls** (#466, PR #497). The deck's
  authored hue sat nine tenths of a degree from the wall's, so the only thing telling you which side
  of a lip you were on was whether a lamp happened to be shining on it. The floor now reads cooler
  and drain-dark against the wet muscle of the walls — floor band h10 to h358 with the wall held at
  h8, at identical luminance — so the room reads as built rather than wrapped.
- **Every screenshot in the README is now a picture of the game that actually ships** (#468, #478,
  PRs #489, #501). All eight frames were re-taken in one pass from the deployed build, with every
  served file byte-compared against that build before the shutter, and each now carries a provenance
  row (bytes, build, level deal, pose, frame statistics) in `docs/screens/provenance.json` instead of
  a caption that may or may not describe it. Two capture bugs were fixed on the way: a page left
  painting while a harness polled silently re-dealt the generated levels, and the pulsing exit-portal
  overlay made the frame's brightness a function of wall-clock time. Captions were rewritten where
  this build no longer produces the thing they counted, and still say plainly what reads flat.
- **The texture-streak check can now say which distance band a streak lives in, and can fail a
  build** (#19, PR #496). Earlier passes reported one number per surface, which is direction- and
  distance-blind, so six rounds of this fix argued about *where* the defect sat. The streak is now
  bucketed by each pixel's own solved distance, and the census now blocks the build when it stops
  accounting for its own frame instead of printing a tidy table over the failure.

### Known limitations

- **The fan is quieter, not gone.** The residual on floors and ceilings sits inside about four
  metres of the player, where the fetch magnifies a single texel and what varies across a row is
  *which* texel it stands in. Two further mechanisms were built and measured against that band —
  reading the whole footprint up the texture chain (#504) and fading a distant ceiling toward its
  material's own average (#506) — and neither carried the case, so both shipped switched off and
  change no pixels at the default. #19 stays open with the residual bounded by measurement rather
  than by argument.
- **One prop seat is still over the bar** (#371, PR #491). At THE STACK seat 2,2 props read +45.7
  luma over their own deck. That is a lamp's light cell, not the crate's colour, and a second paint
  cut was deliberately not applied — it would have dimmed every prop in the game to fix one cell.
- **A pale hard-edged wedge can still appear at a level's outer edge** (#375). How far away the
  renderer should *believe* ground past the level's boundary is is a separate open problem, and part
  of what looked like floor streaking belongs to it rather than to #19.
- **The README's generated-sector frames are still deal-bound** (#431). The level you arrive in is
  dealt from the random stream, so a caption naming a particular stair or lamp describes one boot of
  one build; the provenance table now states that rather than promising reproducibility it cannot
  offer. Captures record a null sample rate because the capture host exposes no audio device, so the
  deal they bind is device-scoped until #404 lands.

## [v1.4.5] - 2026-10-12

### Added
- **A crate now has a sunny side and a shady one** (#476, issue #371). Walk round a crate, a barrel or a
  dropped lamp and the bright face moves to whichever flank the room is actually lighting. Before this the
  two faces you could see of the same box sat only 18 luma apart: a prop's light was the room's ambient
  floor plus a lamp ramp, so the ambient half could never fall into shadow no matter which way the box was
  turned. Props now pay the same orientation tax a wall face has always paid - the whole light, ambient
  included, is scaled by which way the face points - centred so a prop's average brightness is unchanged.
  Face separation on a crate goes 94.8 -> 126.2 luma apart and on a barrel 73.9 -> 98.7. A prop is still
  lit by its room rather than glowing on its own: the lit/unlit control still reads x0.44.

### Changed
- **Props stopped outshining the rooms they stand in** (#371). Crate wood and two barrel materials were
  authored so bright that, after the sprite lift every prop gets, the lit face of a box sat *above* the
  deck it stands on - at ABATOIR CORE's arrival camera prop pixels read 153.7 against a deck of 89.2, and
  at THE STACK's the loudest thing in frame was a barrel, not the floor. The four loudest poses now sit
  +23.0 / +10.2 / +23.5 / -7.9 relative to their own deck, and no prop face pixel sits at a channel
  ceiling in any of them, so props take the room's light instead of clipping it away.
- **The rock ceiling above you stops being the rock under you** (#466). ARCHIVE SUBLEVEL and THE STACK
  painted their ceiling with the same moss that paints their decks, so those levels' ceilings read as
  damp concrete 9 degrees of hue away from the floor and the STACK's ceiling sat at saturation 0.02.
  Growth needs standing water at the foot of a wall; what reaches a ceiling is water that ran and dried,
  so the ceiling now carries a pale, cool mineral film stretched along the strata it already draws, with
  no growth at all. Ceiling-to-deck hue separation is 9 -> 28 degrees on ARCHIVE and 85 -> 169 on the
  STACK. The film is brightness-neutral, so no room's exposure moved and the other two levels are
  byte-identical.
- **ABATOIR CORE's ceiling is now part of ABATOIR CORE** (#466). Overhead in the abattoir was a mauve
  hide (hue 314) which, under the level's green lamp field, rendered as a silt-yellow slab - 41 degrees of
  hue away from the wall it meets, in the one level whose whole theme is a single red interior. It is a
  tanned membrane in that family now (hue 7.5), and the arrival seat reads ceiling hue 31 against wall 9:
  overhead still reads as overhead because it is *darker*, not because it is a different colour. Both paint
  terms were authored at the exact brightness of what they replace, so this is a colour change and not an
  exposure one - every seeded exposure median is unchanged - and the other three levels' ceilings come back
  byte-identical. With this tile repainted, all four sectors put their surfaces in one colour family at
  their own seat.
- **The README says which of its screenshots can actually be re-taken** (#431). Five frames of generated
  levels have been stale since one particular build, because the level you arrive in is dealt from wherever
  the random stream happens to have reached - so the stair flight or lamp a caption names belongs to a
  different world. The capture record now states both real terms (one boot per page load, and the build),
  names the build each stale frame was dealt from, and no longer promises a row is reproducible when it is
  not. No gameplay or rendering code is involved.

### Fixed
- **THE STACK's floor stops burning past the picture** (#369). The finale deck's extra floor light
  overcorrected: at the level's own arrival camera it delivered 121 luma with 0.09% of the frame past the
  showable top, so the largest surface in the shot lost its tread, its staining and its tile joints. It
  reads 118.3 now with 0.03% blown, and the rule that a vault may not outshine the floor it covers still
  holds. THE STACK is the only level that authors that term, so the other three levels are byte-identical.
- **THE STACK's screenshot matches the game** (#369, #431). The frame the README printed for the finale was
  one build behind once its deck was repainted; it is re-taken from the deployed build and its caption's
  numbers now describe those bytes.

### Known limitations
- Some props still read brighter than the deck they stand in. Grading a whole sector instead of four
  arrival cameras (#371) finds props over their deck by up to +28.0 (ARCHIVE SUBLEVEL), +55.7 (RING
  TRANSPORT), +32.1 (ABATOIR CORE) and +52.5 (THE STACK) at seats the earlier probe never aimed at. That
  sweep is a census and is not charged against any budget, so the paint there is still wrong.
- You still arrive without seeing the storey above you. Grading the frame the game actually hands the
  player - not a purpose-built look-up camera - measures 0 / 0 / 0 / 25 soffit pixels within reach across
  the four sectors against a bar of 8,000, with 19 and 28 soffit columns in reach of the ARCHIVE and RING
  seats. The undersides render; the arrival camera is not placed where they show, and that placement is
  the open part of #421.
- Five README frames of generated levels remain stale by build and cannot be re-taken to match their
  captions until #420 settles how a shipped capture pins its level.

## [v1.4.4] - 2026-10-11

### Added
- **A floor above you now reads as a floor, and it ends somewhere** (#461, #472, issue #421). Walk under a
  raised deck and look up. The plate over your head used to be the same flat dark sheet with one straight edge
  that is over your head everywhere else in the level, so you could neither tell the level had a second storey
  directly above you nor see where that slab stopped - the first thing you need before you try to shoot over
  it. The underside is now its own surface: a paler plated soffit with a joist rib every half metre running up
  toward the deck, a lit lip along the side the deck stands on, and a shadow gap where the underside stops
  against the ceiling. Across the slab's edge in the frames this was filed from the step goes from 3.4 and
  11.5 luma to 62.9 and 59.1, so the edge is the loudest thing about that boundary instead of a coincidence of
  lighting. Nothing about geometry, movement or the light budget changed, and a flat level draws byte-identical
  frames.
- **A tall room shows what lights it** (#456, #462, issue #413). A ceiling fitting let down on its stem now
  reads as one object: a single lit panel hanging a little above head height, on a rod that is brightest at its
  foot and fades up into the dark of the slab it disappears into, with the lens's own uplight reaching back onto
  that slab as a warm ring so the fitting's foot shows against a dark ceiling too. Before this the frame carried
  a bright panel and a flat black tick above it, with nothing at all on the slab it bolts through. A room's
  height now reads from what hangs in it. A low corridor's flush plate is untouched, and no light source moved,
  so no room's exposure moved either.

### Changed
- **ABATOIR CORE stops wearing a colour from another level** (#474, issue #466). Standing at its arrival camera,
  the room is a wet red interior - salmon fibre walls, a red cracked deck, a pale tendon ceiling - and then one
  face in five was quilted violet panelling with a magenta seam. Turn a corner and a fibre face meets a purple
  one. That face is now an oxblood panel with an amber seam, authored at the violet tile's own brightness so
  nothing gets lighter or darker and the quilt, the drainage and the darkness stay. The sector reads as one grimy
  interior with exactly one deliberate thing in it: the green lamp field overhead, which is the accent the level
  was written with.
- **The README describes the game** (#460, issues #395 and #401). Half of it had become a running account of
  every recapture of six screenshots, with the md5 of the page that served each shutter - none of it a
  description of the game, and every number in it rotted on the next merge. It is now 261 lines with a 60-line
  "How it looks", the capture record lives beside it, **ABATOIR CORE** is shown for the first time (#469), and
  THE STACK's frame is re-taken from the build that actually serves it, so the wall in the picture is the
  blockwork in the game rather than the masonry family four releases ago (#471).

### Fixed
- **An enemy at combat range keeps his room's light** (#458, issue #407). Every surface here composes its pixel
  the same way - texture times light, with the coloured air wash added on top - but one path multiplied its light
  by the haze *and* added the wash, so a body paid for the air twice while the wall two metres behind it paid
  once. That is why a hostile on the far side of a lit room arrived as a black cut-out with no front and no
  species. A body 16 m away now keeps about three times the light he kept, and at 8 m about one and a half times;
  five of the seven measurable distance seats are inside the visibility bar where one was. Distance is still
  paid for - by the wash, by the lamp field's own falloff and by the body's fill term - it is simply no longer
  booked twice on the one surface in the game that mattered. Close-range silhouettes and torso shading are
  unchanged.
- **Floors stop breaking into wedges in the near and mid field** (#467, issue #19). The deck's two-tap
  anisotropic fetch had its spacing truncated toward zero in one copy of the ground pixel instead of rounded, so
  over the band from half a texel to one texel of footprint it loaded the same texel three times, averaged
  nothing, and kept the point fetch's radial wedge - a filter that was on and inert, in exactly the band the
  distance blend hands off at. Two lines change, in both copies of the pixel body. Floor streak counts fall on
  all four sectors (56 / 71 / 72 / 75 to 52 / 66 / 63 / 69) and the ceiling's worst region with them. Mip
  *selection* is untouched: the deck directly under you is still full resolution and fine detail stays 3-5x its
  blur control, which is the difference between averaging an area and blurring the floor.
- **A lit prop face answers the lamp again** (#450, issue #371). A crate in a lit room had 75.6% of the pixels on
  its lit flank pinned at maximum red while the wall behind it pinned none, and a pinned channel cannot carry a
  gradient - so that face returned one number no matter where you stood or how bright the room was, the flat
  orange card floating in front of the wall. A prop face turned into the key was being lit up to 1.28x what the
  same light does to a wall. The over-bright part of that ramp now approaches full scale without reaching it:
  nothing is pinned, the face has a range again, and the mean moves by about one luma. A prop in a dim room is
  unchanged to the byte, and a lamp's aperture is still a light source.

### Known limitations
- An enemy at 16 m in ARCHIVE SUBLEVEL is still 22-23 luma *below* the surface behind him against a 20 bar, and
  one seat in RING TRANSPORT now reads 19 luma *above* it: a body does not pay the wall's own face falloff, which
  is the opposite complaint to the one just fixed. Neither is settled (#458).
- A slab's far edge, where it is in the frame at all, is now unmistakable - but you only see it in 1 of 6 standing
  poses on ABATOIR CORE and on THE STACK, because from most seats under a deck that edge is not on screen. That is
  a pose-coverage gap, not a shading gap, and no further term on that plane can put it there (#421).
- Near-field floor streaks fell by 3-9 points, not to zero (#19), and the wedge pattern in the far field is
  unchanged.
- In a low corridor the ceiling fitting is still a plate flush on the slab and only enters the frame from about
  1.5 m out, so up close you are inside it (#413).
- The rule "every room says what it is for" is still unmet in the open-hall level class; the work is written and
  on hold pending a design decision (#422).

## [v1.4.3] - 2026-10-10

### Added
- **A ceiling with a cause of light on it** (#437, #446, #448, issue #413). Every room now carries a
  light fitting on its own ceiling - a surface-mounted strip with a housing tray, recessed rim, warm
  diffuser and corner bolts - and the pool overhead comes from that fitting rather than from nowhere.
  Room height finally reads: a vault puts its fitting 4 m over your head, a low passage keeps it near
  the top of the frame. One fitting is also hung three to five metres ahead of the square you start a
  level in, so the deck in front of the arrival point is lit and the frame opens somewhere.
- **The wall you are facing has something on it** (#439, issue #400). Wall fixtures are mounted about
  every six metres down a face you can see down, instead of one object at the far edge of the map. A
  long wall now carries pipe runs, vent plates, shelving or a hazard band at eye height, and a room big
  enough to see into carries a second thing that says what it is for.

### Changed
- **Equally lit rooms read alike** (#438, issue #416). Every material was painted with its own albedo
  constants and nothing bounded one against another, so two rooms under the same lamp could be a glaring
  near-white tile and a murky dark panel. The brightest faces come down 15-20% and the darkest few come
  up about 10%, and the noisiest backgrounds - the meat and mossy-stone families - are quieter, so a
  body's silhouette does the separating rather than the floor behind it.
- **A lit floor stops arriving as one white sheet** (#440, #444, issue #377). The top of the frame's
  range now ends below the line where a pixel stops carrying a level, so a lamp pool on a pale deck keeps
  its gradient across the band that used to go flat white. The bright pass also can no longer push an
  already-bright pixel across that line at all, whatever a level author does. Standing by a lamp in THE
  STACK, the wall around the lamp keeps its surface; ARCHIVE SUBLEVEL's spawn frame goes from 1.22% of
  pixels clipped to 0.12%. Mid-tones, shadows and the muzzle flash are unchanged to within a luma.
- **THE STACK's walls stop being the same grey as their floor** (#442, issue #369). Wall faces now carry
  slightly more of the room's own light than the deck does, so a pit lip, a step and a ledge edge read as
  edges instead of continuing the surface you are standing on. A slab's exposed side still wears the deck,
  so a step still reads as floor - and the three generated levels do not change by a single pixel.
- **ABATOIR CORE's floor stops lighting itself** (#449, issue #416). Its vein network was painted as
  emissive texels, which the renderer counts as light sources: 5.6% of the deck sat at a fixed brightness
  in a dark room exactly as in a lit one, brighter than every wall face in the game. The veins are now
  raises in the hide - a paler, drier surface with a small crest - so the highlight sits where the lamp
  actually is and the deck dims when the room does.

### Fixed
- **THE STACK's dark down-step is visible** (#435, issue #385). The crease that gives every step its edge
  was purely a fraction of the pixel's own brightness, so on the one level that authors no lamps at all it
  bought half the depth it buys elsewhere and the step you can walk into read flat. It now carries a few
  lumas of absolute depth as well, fading out as the deck's own light rises; that lip now measures 53%
  contrast against the 45% the game asks for, and every lit step in the campaign draws as it did before.

### Known limitations
- The strip fitting sits flush with the ceiling slab, so in a tall room it leaves the frame roughly twice
  its headroom in metres out. At the ARCHIVE start the entrance fitting reads as a brighter wash on the
  sheet and a pool on the deck ahead of you rather than as an object, and ABATOIR CORE still delivers no
  ceiling pool its own cameras can measure (#413).
- Crates and barrels are still drawn square to the grid, so no face of a box ever falls in shadow and they
  read flatter and more saturated than the walls behind them (#371, fix in review).
- A hostile ten metres away still loses the unlit half of his silhouette to the wall behind him. The
  distance rows that price that half landed in this release; the shading half is still open (#407).
- A room whose every face is already a doorway or opens into another room can still receive no purpose
  fixture, so the RING's arrival wall stays the barest of the four (#400, #422).
- One material's grain is still busier than the band aims for, and the bound that keeps glowing paint from
  going back underfoot is a probe you run rather than a gate CI enforces (#416, #451).

## [v1.4.2] - 2026-10-09

### Added
- **Two storeys can fight each other now** (#397, #423, issue #353). Dealt levels pair a tall room with a
  mezzanine one floor up and put a hostile standing on it - up to three pairs per level - and THE STACK's
  finale authors its own overlook: a pit floor with a grunt on the lip a metre above it. The riser still
  blocks walking, so you still take the stairs, but shots pass through the opening. An enemy on a raised
  band is now a tactical fact rather than scenery.
- **Rooms say what they are for** (#414, issue #400). Three new wall fixtures built at boot - a stock rack,
  a tank with a sight glass and its two plumbing stubs, and an arrow board beside a doorway - and each
  sector authors its own pair: shelving in the ARCHIVE, tanks on the RING, vats and shelving in the
  ABATOIR, one of each in THE STACK's three rooms. Every room now gets one; previously a room whose
  first-choice face was already a door frame got nothing at all.

### Changed
- **Floors and ceilings stop drawing a fan of spokes** (#409, issue #19). A ground or ceiling pixel now
  averages the strip of material it actually covers instead of reading two texels about one texel apart,
  so the streaking that converged on the vanishing point is gone through the mid field - the largest area
  on screen. The floor under your feet keeps its finest detail. `DEV.set('gndfade', 0)` shows the old fetch.
- **A hostile 10 m away keeps his room's light** (#415, issue #407). The baked lamp field was being
  attenuated a second time on bodies and props only, so a grunt standing well inside a lit room read as a
  black cut-out with no lit flank. Distance is now carried by the haze alone, the way walls and floors
  already paid it.
- **No level paints its walls in its own floor's material** (#426, #428, issue #369). ABATOIR CORE's walls
  are now meat with fibre bundles under broad folds rather than its floor's flesh; THE STACK's wear new
  ashlar blockwork over their flagstone deck, authored at the same brightness, so a lip reads as a lip at
  any distance; the ARCHIVE's minority face is form-panelled concrete and the RING's is a grate. Edges that
  used to join two things agreeing in both colour and texture now separate.
- **ABATOIR CORE's roof stops out-lighting the floor you stand on** (#410, issue #369). The lift that keeps
  a 4 m vault from going black is capped by the surface order that level already states: its ceiling band
  falls 66 to 27 against a deck of 49, so the room reads as three surfaces and a tall room reads as *high*
  rather than as *bright*.
- **THE STACK's lamp pools stop bleaching the deck** (#419, issue #408). Six lamps on a 20-cell plan
  overlapped into a plateau above the renderer's ceiling, where the metal's studs had nothing to modulate
  against. The baked field now has a soft knee, so the deck keeps its shading right up to the lamp's base
  and the finale stays as bright as it was (its spawn pair holds at 49/53).
- **The floor past a level's edge belongs to the depth cue** (#396, issue #385). Off-map floor pixels kept
  whichever lamp the ray's walk had passed, at full strength, and ended on a hard line. They now read the
  level's own ambient the way far walls do, so the far field ramps into the fog wash instead of drawing a
  second hard edge where the footprint ends.

### Fixed
- **A shot fired down from a mezzanine hits what you aimed at** (#425, issue #353). Every overlook in the
  game was one-way: the shot from the room up to a body on a band landed, and the return shot flew over his
  head and slapped the floor behind him, because the hit test sampled the ray's height at the near edge of
  the body rather than along it. A grunt firing down from the edge can now be answered.
- **THE STACK's frame in the README is drawn by the build that ships** (#411, issue #388), re-taken from
  the deployed page after the lamp and lighting work above.

### Known in this build
- Only THE STACK authors an overlook; the dealt levels get 0-3 pairs from the generator's pairing pass, and
  the row that proves one is aimable is gated on the authored level only (#353).
- Radial structure is still faintly legible on bright far-ceiling panels. That residual is a level's own
  edge landing on the ceiling plane, not the texture fetch (#19, #375).
- The very core of THE STACK's lamp pool still sits just past the clamp, so the brightest few pixels at a
  lamp's base are flatter than the deck around them (#408).
- ABATOIR CORE still fails its own surface sweep at one pose, and long walls stay bare between fixtures
  (`surface L2 SWEEP`, #369, #400).
- No probe measures a body at 8-16 m yet, so the range lighting above is not pinned by a distance row
  (#407 stays open).
- Two merged increments move no pixels: the surface census now names which face repeats a level's own deck
  material (#424), and the off-map floor fix gains a rendered before/after of the level's outline (#429).

## [v1.4.1] - 2026-10-08

### Added
- **Walls have things mounted on them now** (#403, #412, issue #400). Door frames, pipe runs, vent
  collars and hazard bands sit on long walls, and each stands a little way off the face it is bolted to
  - 12 cm of door reveal, 10 cm of pipe bracket, 8 cm of duct collar, a thin striped plate - so it keeps
  a shape when you look along the corridor instead of collapsing into the wall. Doorways are now marked
  at the mouths of rooms rather than lining every passage, so a corridor reads as a passage and a room
  reads as a room. Each level has its own vocabulary: pipework and ducts in the archive, hazard stripes
  on the transport ring, ducting in the abattoir, and all three in THE STACK's finale rooms.
- **The finale plays the difficulty you chose** (#360, issues #354 and #355). On THE STACK the enemy
  count now follows the difficulty setting the way the dealt levels already did, and its explosive
  barrels take damage and detonate instead of absorbing fire forever - Recruit and Nightmare no longer
  ship an identical four-enemy ending with indestructible drums.

### Changed
- **Crates, barrels and lamps read as objects, not cards** (#373, issue #371). Props are turned off the
  grid, so one face catches the key light and the other falls into shadow: the crate in THE STACK's
  arrival view is now about 40 luminance brighter on its lit face than on its flank, where the previous
  build showed both faces within 6 of each other. Two crates in a row are no longer mirror-image clones
  of the same box.
- **A lit level is no longer a white sheet** (#379, issue #377). Bloom now lifts only pixels above a
  brightness threshold instead of adding the same flat push to everything from mid-grey up. Point the
  gun at a lamp in Sector 2 - RING TRANSPORT and the metal deck is metal again: the studs, the shadow
  between them, the line where floor meets far wall, and the bottom edges of crates are all visible.
  On the previous build that frame had 9% of its pixels clipped to white. The light the old pass was
  accidentally supplying comes back as one black-point exposure lift on the room, shouldered at luma 200
  so it cannot re-clip the highlights the bright pass has just un-clipped.
- **The rifle in your hands stops changing colour when you change rooms** (#389, issue #376). It still
  brightens as you walk up to a lamp and still washes warm when you fire, but it is no longer re-tinted
  by the hue of whichever room you are standing in, which read as the gun being made of the walls.
- **THE STACK's walls are no longer washed near-white** (#403). A grime wash was painting an opaque
  sheet across the lower half of every wall and fixture there, which flattened the level's own material
  along with it.

### Fixed
- **The far ceiling stops drawing the level's edge as a flat bright wedge** (#406, issue #375). Rays
  that reach no ceiling at all were still being paid a tall ceiling's bounce light, so the region beyond
  the level's footprint read as an opening in the roof with a hard straight lower edge. It now sits
  darker than the ceiling above your head and falls off, so the same sight line reads as depth.

### Still open in this build
- Long walls are still mostly bare between the fixtures, and small rooms get none at all (#400).
- Some ceilings still show a faint radial structure toward the vanishing point (#19), and the far
  ceiling is now a falloff rather than a solved surface, so its boundary can still be traced (#375).
- A hostile standing well inside a lit room is still one of the darkest things in the frame: the room's
  light field is attenuated a second time on bodies and props, once on the world (#407). The contact
  shadow that grounds a body on the floor IS drawn now; this is a light problem, not a missing patch.
- ABATOIR CORE's vault can still out-light the floor you stand on at one arrival pose, and two of the
  four levels author no surface value order at all (#369).
- Two merged changes here are diagnostics only and move no pixels: a screenshot now states the route that
  bound its seed (#344), and the scene render can look around one level instead of dealing four (#384).

## [v1.4] - 2026-10-07

### Added
- **A fourth level: THE STACK** (#304). The first hand-authored map, and the first you climb through —
  two storeys you can stand on and look up into. It is smaller than the dealt levels and its layout is the
  same every run, while the other three are still dealt from a seed.
- **Every dealt level digs a reachable sunken floor** (#288) — a pit in the room furthest from the spawn
  that you can drop into and climb back out of.
- **No level deals you a one-unit ceiling any more** (#283): tall air is authored first, so a room is never
  too low to stand in.
- **The arrival room opens upward** (#300) — four units of air above the spawn seat, with the far ceiling
  lit so you can tell there is one.
- **Big rooms get a lamp standing in them** (#337); a wide band of floor is no longer left unlit.
- **Grenades come back from the fight** (#362). Kills and grenade crates restock the pouch, so the grenade
  counter can rise during a level instead of only falling. Grenade crates have a body of their own now
  instead of borrowing the ammo box (#361).
- **The deploy screen lists jump and climb** (#363), so the vertical controls are discoverable before the
  first level, not after a failed attempt at one.

### Changed
- **Light stops at floors and walls** (#252). A lamp's glow no longer bleeds through a slab into the room
  above or below it, so a lit room reads as a lit room.
- **Levels author which surface is brightest** (#380): walls lead, the floor you stand on sits mid, the
  ceiling sits lowest, so a ceiling stops out-shading the room under it. Two levels author the order; the
  rest render byte-identical.
- **Enemies learn a room and keep a chase** (#364). An alerted room stays alerted, a chase continues when
  you break line of sight and come back, and the later levels trade hits harder.
- **Enemies stop shooting through slabs they cannot see through** (#261), and a melee swing now asks which
  floor it is standing on at the moment of the swing (#365) rather than the one it remembered.
- **Bodies read as bodies.** The grunt's torso carries its own surface structure instead of a flat gradient
  (#240), a body that comes down lays its weapon along its own axis (#359), the walk cycle is driven by the
  step's phase and shape (#339), and your own viewmodel's shoulders now sit under the head with the neck
  filled in (#326, #341).
- **Frame cost came down on the paths that were paying per pixel**: one ceiling march per row and cell
  instead of per queued pixel (#294), one deferred paint per coalesced ceiling run instead of per column
  (#297), and the viewmodel's geometry cache key quantized per term so a steady aim stops rebuilding
  geometry it already has (#342).

### Fixed
- **Floors and ceilings stopped drawing a fan of spokes** (#370, #383). The radial comb that appeared across
  any distant floor or ceiling was the sampler reaching outside its own texture; it filters now, and the
  far field takes the same washed answer in every copy of the ground pixel. The far ceiling also stopped
  drawing the level's own outline as a bright wedge (#392).
- **A prop on the floor above no longer draws through the slab** between you and it (#331).
- **A bullet hole in a step is drawn in the step** (#269) instead of floating above it, and a shot fired
  upward stops at the ceiling of the column it actually entered (#258).
- **Light no longer smears where a ground ray crosses a cell boundary** (#311).
- **An authored doorway lamp was standing in the door jamb and sealing the doorway** (#351). Doors open
  again.
- **Props no longer spawn on the spawn seat** (#329) — you arrive with two metres of clearance.
- **The title screen stopped printing its own separator as escape text** (#390).

### Still open in this build
- Some floor between lamps is still darker than the lamps imply; the graded reach that would have fixed it
  was measured and rejected (#368), so the dark floor is mapped but not cured.
- Enemy bodies still read as dark cut-outs against a lit wall — the contact shadow shipped as a measurement,
  not as pixels (#271, #179).
- Every wall in the game is still one unbroken sheet of one material with nothing mounted on it (#400).
- THE STACK is authored, so it does not change between runs; only the dealt levels do.
