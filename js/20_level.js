'use strict';
/* ==================================================================
   20_level.js — procedural level generation, lights, occupancy
   ================================================================== */
const LEVELS = [
  {
    // #369: `wall2` used to be WT.STONE, which is this level's own deck (`floor: 'STONE'`) - the minority
    // face, 22% of faces by pickWallTex, and every one of them an edge that goes nowhere. CONCRETE is the
    // same grey masonry family to the eye - form-panelled, dusty, cracked - over flagstones, so the wall
    // keeps the archive's colour and stops repeating the floor it stands on.
    // #369 THE VAULT CAP. ARCHIVE authored no surface order at all, which left it on the renderer's flat
    // default lead (js/40_render.js CEILGM 0.9): a ceiling plane more than CEILHI 3 m above the eye gained
    // up to +0.90 of BASE light, so the far end of its tall rooms - the rows that meet a wall face at the
    // ceiling junction - arrived brighter than the face they meet. `surface`'s SEAM row read that junction
    // at 9.8 / -1.7 / -3.8 luma on this level's three arrival poses while its whole-band order was already
    // fine (ceiling 72.2 against floor 99.6 at cam0), which is the signature of a term that only pays in
    // the far half: near rows take CEILFL 0.10 and read dark, far rows take the whole 0.9 and read as the
    // brightest thing overhead. Height is already said by the riser seam and the minimap band cue (#164),
    // so the lift was buying nothing the geometry does not say better. 0.30 is a CAP, not a re-light: the
    // ramp is untouched (CEILG/CEILHI/CEILFL unchanged, js/40_render.js:403) and only its ceiling moved,
    // so a vault still lifts off black by up to 0.30 of base and every ceiling within CEILHI of the eye is
    // byte-identical. It is DARKENING ONLY, which is the direction #369's product decision requires - the
    // arrival frames sit under an absolute exposure top with no room to go up (#505).
    name: 'ARCHIVE SUBLEVEL', size: 26, rooms: 7, maxRoom: 9, wall: WT.BRICK, wall2: WT.CONCRETE,
    // #495 SECOND WAVE: ceilBias -0.08 -> -0.04. The lead cap above stays exactly as #369 set it; what
    // changed is that the roof no longer pays for a junction it wins by other means. With the seam cap's
    // reach fixed (js/40_render.js, the `cn2` span) every ARCHIVE seam reads 23-29 luma against a bar of 15
    // at six poses, and the arrival seat's ceiling band goes 45.1 -> 47.5 against a deck of 99.6.
    // #495 THIRD WAVE: ceilBias -0.04 -> 0.00. That -0.04 is the residue of the same overcorrection the
    // SECOND WAVE reversed on RING and THE STACK — a tax left over from buying a junction the seam cap now
    // buys locally (`cn2`). ARCHIVE's own arrival seat measured 0.68x its deck in `surface`'s ORDER row,
    // under this issue's 0.7 bar, while its seams carry 19-28 luma of margin over the bar of 15 and its
    // spawn median sits ~7 lumas under assert.js's top — so here the margin is in the seams and in the
    // exposure band, which is the case the bar was written for. The cap above is untouched: `ceilLead`
    // stays 0.30, still an authored value that wins outright, so a vault still cannot out-light the deck
    // it spans and the ramp's near half is byte-identical. The roof is brighter by 2.4 luma of BASE on
    // every ceiling row of this sector alone; no lamp, no plane, no material, no floor term moved.
    // #669 THE ACCENT, SOLVED AT RENDERED LIGHT. `accent` is an ALBEDO (js/40_render.js RISER_ACC): the
    // painted pixel is `accent x this face's light + fog`, so the colour the player sees is not the colour
    // authored here. This sector's lamp [255, 196, 120] eats blue first, and the previous teal
    // [92, 176, 160] - 169 deg in the authored channels - arrives at the frame at 81 deg, only 52 deg off
    // the sector's own RENDERED family hue of 29. Criterion 1 of #669 is a floor on the RENDERED offset, so
    // the authored colour was solving the wrong space. Solved here instead on the delivered pixels: with
    // this sector's measured per-channel delivery (`accent` 0 -> 31.6/19.9/12.9, 255 -> 119.7/95.1/72.6 at
    // the arrival seat, i.e. gains 0.345/0.295/0.234), this teal lands at 37.0/77.4/57.5 - mark hue 149,
    // 120 deg off the family, at a mark luma of 67.4 against the 68.5 the authored teal delivered and the
    // same 5,504 px of the arrival frame. Same delivered light, more than twice the disagreement. ABATOIR's
    // mark below arrives at 182, so the two sectors' paint is 33 deg and fourteen lumas apart, not one colour.
    /* #669 TAKE FOUR: THE PAINT NOW ARRIVES BELOW THE SURFACE IT LANDS ON. The teal above was solved
       for hue at HELD luma, which left the mark +12 lumas BRIGHTER than the wall it is painted on
       (ARCHIVE cam1, framebuffer row 192: face 57.6, mark 69.6). A mark that only out-shines its room
       reads as a light leak, and at the 12-luma run census it shattered a 229-px eye-line into 37
       dashes of at most 13 px. Solved again on the same delivered basis (this sector's own per-channel
       delivery, lamp [255, 196, 120]) with ONE change of premise: the mark's luma goes UNDER the face's
       instead of beside it, at the same delivered hue. At that seat this teal delivers mark 35.2 against
       the same 57.6 face - a step of 23 lumas DOWN - hue 161 against the room's rendered 17, so 144 deg
       of disagreement, and the eye line now reads 10 runs / 337 fb px / longest 178 px where main reads
       37 / 155 / 13. Frame mean 72.7 -> 72.5: a mark can only get darker, which is why no exposure
       median and no `surface` ORDER row moves. js/40_render.js `ACC_DECK_L` holds the one-way rule. */
    accent: [7, 88, 86],
    floor: 'STONE', ceil: 'ROCK', amb: 0.19, lampCol: [255, 196, 120], fogCol: [17, 13, 10], ceilLead: 0.30, ceilBias: 0,
    lamps: 6, crates: 7, barrels: 7, spawn: { grunt: 5, hound: 3, brute: 0 }, pick: { health: 3, ammo: 4, armor: 1 },
    fixtures: ['PIPE', 'VENT'],           // #400: the archive is a place with old pipework in it
    purpose: ['RACK', 'BOARD']            // #400: and it is where they KEPT things - shelving and signage
  },
  {
    // #369: `wall2` used to be WT.METAL, the deck material again. A transport ring is plated AND gratted,
    // so the minority face is now WT.GRATE - same grey-blue, and its dark gaps say "wall" against a deck
    // you walk on rather than continuing the floor up the face.
    // #466 THE ACCENT HALF. This level now reads as ONE family: TECH's blue-grey plating carries it, the
    // GRATE minority face is the same grey-blue at a different scale, METAL is the deck under it and the
    // cold lamp ties all three together — and that is the problem the family rule leaves behind: a level
    // that agrees with itself perfectly has nothing in it that was put there on purpose. Measured at this
    // seat, RING's chromatic pixels are 98.7% / 99.0% inside the single 210-degree family, and the only
    // thing in the frame that disagrees is the edge stripe of WFIX.STRIPE under 1% wide. So this level
    // authors the one thing the other three get from their lamps: a surface that disagrees.
    // `accent` is the colour PAINTED ON THE EXPOSED EDGE of a floor slab — see js/40_render.js RISER_ACC
    // for the term and js/466's issue thread for why the deck edge and not a wall tile or a mounted
    // object. It is authored HERE and on no other level, so the term is dead code elsewhere and the other
    // three levels render byte-identical. The rgb is not free: it is solved so its LAMP-WEIGHTED luma
    // (Rec.709 against this level's own lamp weights 0.261 / 0.347 / 0.392) equals WTEX.CONCRETE's own
    // mean albedo 129.4, which is what the riser face wears today. That is the whole reason the frame
    // mean holds: the band trades hue for hue at the same delivered light. Its own Rec.709 luma is
    // deliberately NOT 129.4 — under a cold lamp a colour cannot hold both (issue #466, the dose table).
    // #369 THE VAULT CAP, same rule as ARCHIVE and the same reason: RING authored no order, so its tall
    // rooms paid the flat CEILGM 0.9 and its ceiling junction read -11.4 / -5.4 / 7.2 luma against the face
    // it meets on three of six poses while its band order held (ceiling 56.5 against floor 81.9 at cam1).
    // Cap the lead, do not touch the ramp, darken only.
    // #369 take seventeen: the cap alone left ONE pose under the bar. RING cam1 looks down a long room and
    // its ceiling junction read 10.6 luma against the face under it (ceiling band 37.6, that face 48.2) —
    // the one seat on this sector where the roof closes on the wall. Cause: the LEAD was capped and the BIAS
    // was not. This level's ceiling base is `amb + ceilBias + lift` = 0.185 - 0.08 + 0.30 = 0.405 at a vault
    // against a deck base of 0.185, so the deck stays on top only because a lamp pool hits it; where a long
    // sight line puts no pool under the roof the two meet at the junction with nothing between them. So the
    // bias came down with the lead, -0.08 -> -0.20, and every ceiling row on the sector went ~5 luma
    // quieter with it.
    // #495 SECOND WAVE: that dose is REVERSED, -0.20 -> -0.08, because it was a level-wide tax on one
    // pose. The corner it was bought for is now held locally: the seam cap reaches the eight rows the
    // junction is actually judged over (js/40_render.js `cn2`), so cam1 reads a 16.7-luma seam with the
    // roof 6 luma brighter and the other five poses stay 18-112. One number per sector stopped being the
    // price of one corridor. No lamp, no floor term, no ramp constant and no threshold moves.
    name: 'RING TRANSPORT', size: 32, rooms: 9, maxRoom: 10, wall: WT.TECH, wall2: WT.GRATE,
    floor: 'METAL', ceil: 'PANEL', amb: 0.185, lampCol: [170, 226, 255], fogCol: [10, 14, 21], ceilLead: 0.30, ceilBias: -0.08,
    accent: [198, 123, 53],           // #466: a painted deck lip; amber, 178 deg off this sector's 210
    lamps: 8, crates: 8, barrels: 9, spawn: { grunt: 6, hound: 5, brute: 1 }, pick: { health: 4, ammo: 5, armor: 2 },
    fixtures: ['STRIPE', 'PIPE'],         // #400: a transport ring is striped and stencilled
    purpose: ['TANK', 'BOARD']            // #400: a transfer ring is tanks and directions
  },
  {
    // #369: floorBias / ceilBias / ceilLead are the authored SURFACE VALUE ORDER - see js/40_render.js
    // :15. Walls already carry the highest value (the wall kernel multiplies its light by 1.05 and the
    // ground kernel does not), so what a level authors here is where the FLOOR and the CEILING sit under
    // them. Absent means 0 / the old 0.9 vault lead, which is every level that already reads right.
    // This level's ceiling is pushed down rather than re-materialised only in part: CEILS.SINEW got its
    // own albedo (js/10_assets.js:443) and ceilBias takes 0.12 off every ceiling row on top, which is
    // what puts the overhead band 23.4 below the wall it meets at `scene 2 1` (it was 5.0 below) and
    // 17-23 below at a second camera. Its first frame sits at the COMPOSITED band's upper anchor (75,
    // tools/ci/assert.js exposure, where main reads 74), which is the reason this is the level that
    // needed the bias and not only the texture: with -0.06 that frame measured 77.7 and went red.
    // #369, the material half: `wall` used to be WT.FLESH, which is the SAME GENERATOR as this level's
    // `floor: 'FLESH'` (js/10_assets.js), so ABATOIR CORE painted its deck and 78% of its wall faces with
    // one pattern in one red and the level read as one material seen from three angles. The walls are now
    // WT.MUSCLE - fibre bundles under folds, same mean albedo so no exposure term moves, no emissive
    // texels. The deck could not be the face that moved: darkening it is measured to break `exposure`'s
    // worst-roll floor at ceilBias terms (see the #369 note on this level in the issue) and lightening it
    // runs into the composited upper anchor above, so the deck keeps its light and the walls change.
    name: 'ABATOIR CORE', size: 36, rooms: 11, maxRoom: 11, wall: WT.MUSCLE, wall2: WT.TECH2,
    // #353: this sector DERIVES its arrival heading like the other three. It used to declare `seatAng: 0.6`
    // (#421 DECISION 1), which was authored against a grid with no deck inside the frame's reach - the
    // sector's own `SEAT-CEILING` row then read 0 px in every direction, so a constant was the only
    // honest answer. The candidate region in `authorVolume` removes that premise, and with it the constant's
    // only remaining effect: holding the lens away from a storey the generator can now stand 3 m from the
    // seat. This is the ABATOIR half of #421 DECISION 1 retired; `seatFacing` is unchanged, and a deal whose
    // grid offers no deck still falls back to the shipped 0.6 there.
    // #669 THE ACCENT, SOLVED AT RENDERED LIGHT - see the ARCHIVE note above for the mechanism. Authored
    // [86, 140, 81] arrives at 88 deg against this sector's rendered family hue of 11: a 77 deg offset,
    // under #669's 90 deg floor, because the green-white lamp [190, 255, 150] drags an already-green mark
    // back toward the room it is supposed to disagree with. Going ACROSS the lamp instead of along it - blue
    // up, green down - delivers 67.7/85.6/86.5 at the seat: mark hue 182, 172 deg off the family, at a mark
    // luma of 81.8, which is the luma the previous green delivered to the tenth and the same 11,060 px. So
    // the mark spends only its hue and buys no brightness, which is why `exposure`'s ABATOIR spawn pair
    // still reads its recorded 73 / 73 (72.68 / 73.00 exact). A brighter-green variant ([60, 215, 105])
    // reached 121 deg off by putting +5 luma on 50 % more pixels and pushed that centre-half mid to 76 - the
    // same offset bought with exposure, so it is not what ships. The lamp itself is untouched: the measured
    // family-hue lamp repaints 80 % of the frame and lands the room on 343 (see #669).
    /* #669 TAKE FOUR: same re-solve as ARCHIVE's, same premise - the paint sits BELOW the face it is
       painted on. The blue-grey above arrived at ABATOIR's own rendered luma (mark 53.8 against a 64.7
       face at cam1's wall-foot line), so it disagreed in hue and barely in value: 42 dashes, longest
       14 framebuffer px at the 12-luma bar. This one delivers mark 42.6 against that same 64.7 face -
       22 lumas down - hue 166 against the room's rendered 11, 155 deg, and the line reads 28 runs / 298
       px at >12 with the >0.5 geometry unchanged (3 runs / 398 px / longest 270). The lamp is untouched,
       per the ruling on this issue: `lampCol` stays [190, 255, 150], and the oxblood minority wall stays
       as #466 left it. This sector's ONE accent is this paint, spent on geometry. */
    accent: [28, 52, 63],
    // #495 SIXTH WAVE (review round): THE ROOF IS PAID FOR OUT OF THIS SECTOR'S OWN SURPLUS, not added
    // to the frame. ABATOIR CORE is the one sector whose `surface` ROOF row passed inside a coin-flip of
    // the 0.7x bar (0.74x, margin +0.04, and a RANGE-bin MEDIAN of 0.54 - the majority of ranges still
    // read the roof at just over half its deck, which is this issue's own title defect living inside a
    // green row) while carrying the most exposure headroom of any sector (17.3 lumas under its derived
    // top). So the luma is TRADED, not bought: `ceilBias` -0.12 -> -0.08 raises every ceiling row's base
    // and a NEW `floorBias: -0.04` gives part of it back on the deck that roof covers, so the sector's
    // composited spawn median and its operating room come back at MAIN'S digits (69.4 and 17.3 lumas) and
    // the ratio moves because the two surfaces SWAPPED value inside one frame.
    // WHY THIS DOSE AND NOT THE FIRST ONE: the first cut of this line spent the whole surplus (-0.12 ->
    // -0.02 with the deck paying -0.06) and reached 0.87x at the seat. Two rows priced that purchase and
    // the review sent it back, MEASURED with main's js beside it in one tree (`JSDIR=`): `mip`'s L2
    // ceiling fan, which is the #19 radial streak normalised by the frame's own mean luma, went 32 -> 34
    // against `accepted <=29+4`, and `bands`' L2 far-band step across the FARB boundary went 7.18 -> 9.14
    // against `<= 8`. Both terms grow with the ceiling's share of a frame whose mean is fixed - a brighter
    // roof and a darker deck each raise that ratio, and the streak is read AFTER that normalisation - so
    // the honest size of the trade is the one those two rows still call the accepted look: 0.80x at the
    // seat (ceiling 63.4 over a deck of 80.0) with the fan back at 33 and the far-band step at 6.96. The
    // rest of the surplus is left in the frame rather than spent on a roof that buys its look with streak.
    // #369's value order and PR #380's derived cap are untouched and still bind the WHOLE lift term: the
    // ceiling's base is still `AMB + CEILB + min(ceilLead, CEILFL + CEILG*max(0, dz-CEILHI))` and an
    // authored `ceilLead` is still the level's own word; no second light field, no per-pixel ceiling
    // array, no lamp, no height, no threshold moved. Height is still said by the riser seam and the
    // minimap band cue (#164), not by light.
    floor: 'FLESH', ceil: 'SINEW', amb: 0.3, lampCol: [190, 255, 150], fogCol: [21, 8, 11], ceilBias: -0.08, floorBias: -0.04, ceilLead: 0.30,
    lamps: 16, crates: 9, barrels: 12, spawn: { grunt: 8, hound: 7, brute: 3 }, pick: { health: 5, ammo: 6, armor: 2 },
    fixtures: ['VENT', 'STRIPE'],         // #400: the abattoir breathes; everything here is a duct
    purpose: ['TANK', 'RACK']             // #400: what it breathes and what it drains
  },
  {
    // M6 (#16): the hand-authored two-storey level - `authored` means genLevel loads AUTHORED
    // instead of rolling rooms, so lamps/crates/barrels/pick/spawn are placed by the plan's marks.
    // #369: this level authors `lamps: 0`, so the light delivered to its walkable floors is near zero
    // while its 4 m vault clears the CEILHI threshold and picks up the vault lift - the brightest region
    // of the frame was its roof and its floors the darkest. The three numbers are authored to one rule:
    // a VAULT may not lead the floor it covers. The ceiling's base is amb + ceilBias + ceilLead and the
    // floor's is amb + floorBias, so the rule is ceilLead <= floorBias - ceilBias, and here that is
    // 0.12 <= 0.18 - (-0.04) = 0.22. The vault is still lifted off black; it just cannot out-light the
    // surface you stand on. At the seat the player spawns in, the order is wall 71.8, floor 47.2,
    // ceiling 37.7, where main read wall 65.8, floor 32.3, ceiling 68.6.
    // One caveat, so nobody "fixes" the finale: the rule authored here constrains the VAULT against the
    // FLOOR it covers, not the floor against the walls. At the finale seat (`view.js scene 3 0`) the lit
    // floor near the camera reads ABOVE the far wall faces (floor rows 87-90, wall faces 71-73, Rec.601
    // over screen rows - the ceiling band stays lowest in the frame), and it is left that way on purpose:
    // in a level whose idea is a walkable surface over your head, the last room reading floor-brightest is
    // the read we want. Walls lead floors at the spawn seat above. Say it here because the entry's rule
    // sentence does not cover it.
    // Height is already said by the riser seam and the minimap band cue (#164).
    // #369's FAMILY rule. This level USED to keep `wall: WT.STONE` over its STONE deck, and the ruling on
    // that came back: a level's wall may not name its own deck's material, because the edge between them is
    // the one edge the player has to see in order to know which side of a lip they are on - and THE STACK
    // is a level whose whole idea is a lip. The old defence of the collision was that light already
    // separates the two faces here, and the measurement says why that is not enough: `surface`'s WALL row
    // (the deck-vs-the-face-meeting-it census, added with this change) reads that gap at 54.0 / 38.2 /
    // 26.6 luma across 96 / 96 / 79% of the frame's width in three of its four poses and NOTHING
    // measurable in the fourth. A gap that lives in the LAMP rather than in the surface collapses wherever
    // the deck sits outside a pool - which is most of a level that authors `lamps: 0`. So the wall now
    // wears WT.SLAB: rectified ashlar, a different family from the flagstone deck, at WTEX.STONE's own mean
    // albedo on purpose. The first attempt here used WT.CONCRETE: it moved the family and LOST the
    // separation (26.6 across 79% of the width down to 16.2 across 57% at cam3), because CONCRETE's 130-
    // grey base is darker than the stone it replaced while the deck under this level's floorBias did not
    // move. Same brightness, different structure: the family rule paid for without spending the luminance
    // seam the level already had, which is the order the top of this file authors and `surface` reads.
    // `wall2` stays TECH: already another family, and the room-scale face the finale's fit-out is made of.
    name: 'THE STACK', size: 20, authored: true, wall: WT.SLAB, wall2: WT.TECH,
    /* #952 THE STACK'S OWN DECK TILE, DECLARED AND HELD AT 1.15 m. Until this line the authored path
       declared NOTHING (`buildAuthored` built its own `MAP` with no `floorTile`), so the finale took
       `renderWorld`'s default and a reader could not tell an authored choice from an inherited one. It is
       authored now, at the inherited number, because the arm was measured and the measurement does not fund
       it: the three GENERATED sectors came down to 0.75 m in PR #1037, and running the same tile on this
       deck at `mip`'s own pitch-0 grazing seat (14.50,6.50 heading 1.18) moves the sector's near-band floor
       excess over a textureless roof DOWN +57 -> +49 and its 4-12 m band +7 -> +0, while the FIGURE THIS
       ISSUE IS ABOUT - the grazing floor streak - goes the WRONG WAY on the one sector the acceptance names,
       39 -> 41 against an accepted <=39+4. The mush control moves with it (17 -> 21), so a finer sheet on a
       level that authors `lamps: 0` is buying near-band grain and paying for it in the strings #952 exists
       to remove. That is the fifth shape on this surface falsified by its own currency, and the same
       arithmetic priced four times before it (walk depth, the tap box, the tap reach, the bilinear quartet)
       was priced on the FETCH; this one is the authored-material axis, and on this deck it does not pay.
       So the number stays 1.15 and the declaration stays, inert by construction - `renderWorld`'s
       `MAP.floorTile || 1.15` computes the same value either way, which `flatparity`, `heights`, `bands` and
       the CZBAND lane confirm to the byte. The arm itself is commit ed61e76 on this branch; re-run it by
       editing the 1.15 below, and read the two digits beside this comment before funding it again. No
       light, height, bias, lamp, threshold or authored geometry is touched here, and no recorded reference
       moves, because no pixel does. */
    floorTile: 1.15,
    floor: 'STONE', ceil: 'VAULT', amb: 0.2, lampCol: [255, 196, 120], fogCol: [17, 13, 10],    /* #369 the DECK half: 0.18 -> 0.12. The rule this level authors is that a vault may not lead the
       floor it covers, and the term that fixed it overcorrected: at the finale's own scene seat the deck
       delivered 121 luma with its own pool past the showable top, so the largest surface in the shot lost
       its tread, its stains and its joints and became a hole in the picture. 0.12 is the lowest term that
       still keeps the authored rule true without a second change - the vault's lead must satisfy
       ceilLead <= floorBias - ceilBias, i.e. 0.16 <= 0.12 + 0.04 - so the roof stays lifted off black and
       cannot come back up into the frame's emphasis. #495 moved the LEAD from 0.12 to 0.16, which is the
       rule's OWN ceiling - `ceilLead <= floorBias - ceilBias` is 0.16 <= 0.12 + 0.04, so the vault now
       spends the whole allowance the authored order gives it and still cannot reach the deck's base; the
       roof was reading at 0.33-0.41x the deck under it (`surface` ORDER) because the tile was dark, not
       because the order was shy, and its tile is `CEILS.VAULT` now. `wallBias` 0.10 is left exactly as #442 authored it:
       moving it to 0.14 would restore the arithmetic order (face base above deck base) and buy cam3 two
       more lumas of separation, but it puts the level's median back to 93 - one glyph ABOVE the number
       this change exists to bring down - so the separation stays where it is measured rather than being
       bought with exposure. Measured at that seat below and in `surface`; the moved records are named in
       the PR. */
    // #495 SECOND WAVE: ceilBias -0.16 -> -0.04, the same reversal as RING and for the same measured
    // reason — that dose was paid at every seam to buy cam0, and cam0 is now bought by the seam cap's own
    // reach instead (js/40_render.js `cn2`): cam0 reads a 19.1-luma junction, all six poses are ok, and the
    // arrival band sits at 51.9 against a deck of 71.7, which is 0.72 - this issue's own bar, met.
    // The authored order still holds as written: `ceilLead <= floorBias - ceilBias` is 0.16 <= 0.12 + 0.04,
    // exactly the rule's boundary, so the vault is lifted off black without leading the floor it spans.
    floorBias: 0.12, ceilBias: -0.04, ceilLead: 0.16, wallBias: 0.10,   // #369 take seventeen: ceilBias -0.04
    // -> -0.16, the same dose as RING and for the same measured reason — cam0, the level's OWN spawn seat,
    // read a 7.1-luma ceiling junction (ceiling band 52.1 against the 59.2 face under it) while its band
    // ORDER held at ceiling 52.1 under deck 71.7. The order constrains the vault against the DECK it spans
    // and that is still true with this number — `ceilLead <= floorBias - ceilBias` is 0.16 <= 0.12 + 0.16 =
    // 0.28, and the rule is why the dose is taken on the bias rather than by cutting `ceilLead` again: the
    // variant that moved the lead (0.16 -> 0.10) left cam0 at 7.1, because the roof at that seat is mostly
    // ceiling inside CEILHI, which the lead cannot reach and the bias can. Darken only: the deck's 0.12,
    // the walls' 0.10, every lamp and every ramp constant are exactly as authored.
    // #385: the absolute half of the step crease, in luma (js/40_render.js SEAMA). This level authors
    // `lamps: 0`, so its decks are the darkest in the game and a MULTIPLY-only crease is 6 luma deep on
    // the pit lip against 13 on a lit one - the same edge, half the legibility. It is authored HERE and
    // nowhere else: the three generated levels keep 0, so their recorded frames do not move at all, and
    // this level's own lit walk lip (deck 77) is past the term's fade and stays byte-identical too.
    stepEdge: 10,
    lamps: 0, crates: 0, barrels: 0, spawn: { grunt: 0, hound: 0, brute: 0 }, pick: {},
    fixtures: ['PIPE', 'STRIPE', 'VENT'], // #400: three rooms, three kinds - the finale should look BUILT
    purpose: ['RACK', 'TANK', 'BOARD']    // #400: three rooms, three PURPOSES - one thing per room that
                                         // reads as storage, fluid, or a way to go
  }
];

let MAP = { w: 0, h: 0, cell: null, light: null, rooms: [] };
let MW = 0, MH = 0;
let LIGHTS = [], PROPS = [], PICKUPS = [], ENEMIES = [], PROJ = [], PARTS = [];
/* The carried light is deliberately outside LIGHTS: it must not participate in generation,
   lamp placement, glow rendering, or lamp dousing. It is added to the one existing light field
   only while on, and the same kernel removes it when toggled off. */
let playerFlashlight = null;
/* decals are stored per cell so the wall/floor loops can skip cells with none */
let DECALS = [], DECAL_GRID = [], DECAL_MASK = null;
/* #400: wall-mounted decor, PART OF THE LEVEL the way PROPS are. It deliberately does not ride the
   transient decal list above: addDecal entries default to life 40 and the list is capped at 180 with
   the oldest evicted, so a door frame placed there would fade out and be pushed off by bullet hits. */
let DECOR = [], DECOR_GRID = [], DECOR_MASK = null;
let exitX = 0, exitY = 0, explored = null, bfsDist = null;   // read by an assertion in tools/smoke.js
/* #353: the overlook pairs authorVolume actually authored, as [lowIdx, upIdx] cell indices. A module
   global rather than a return value because genLevel RETRIES the whole layout up to 80 times and the
   list must be rebuilt by the attempt that ships - it is reset at the top of authorVolume for exactly
   that reason. The placement pass below reads it to garrison the mezzanine. */
let overlookPairs = [];
/* #353 THE PAIRING PASS'S OWN LEDGER, one entry per pair it was asked to light, in `overlookPairs` order:
   {low, deck, at, own, why}. It exists because the deck census in `tools/view.js` counts a WIDER
   population than this rule authors - every tall column beside a band at least half a metre up, while
   the pairing pass keeps at most OVERLOOK_MAX pairs spaced OVERLOOK_SPACING apart - so "4 decks DARK"
   could not tell a deck the rule never reached from one it reached and failed to light. `why` is the
   condition the pass itself stopped on: 'lit' (a source stands here, placed by this pass), 'own-band'
   (the deck's own band already delivers OWN_MIN, so the deal garrisons it), 'lit-no-body' (the source
   stands on a lip cell that a prop or a garrison stands on too, so the light is there and the mesh is
   not - #421: a dark upper floor is the defect, a missing fixture is not), 'no-band-cell' (the deck's
   band has no open cell to hang anything on), 'solid' (the up cell is not air after all).
   Draws no RNG and writes no height, so it cannot move a pixel: it is a receipt, not a feature. */
let overlookLamps = [];
/* #709: the cells the #421 hall-deck growth pass raised, in the order it raised them, as cell indices.
   A module global for the same reason as the list above - genLevel RETRIES the layout and the list must
   belong to the attempt that ships, so it is reset at the top of authorVolume. It exists because the
   growth pass runs inside authorVolume, BEFORE any fixture is placed, so the one thing its score cannot
   see (does a lamp stand on the band it just raised?) is only knowable after the lamp pass has run; the
   give-back pass near the end of genLevel reads this list and nothing else. */
let grownDeck = [];
/* #421 THE PLACEMENT CENSUS, one record per deal: what each of feature 2's eight candidate regions would
   have put over the arrival room, scored before any of them is committed. `surface`'s SEAT-PLACE row reads
   it; nothing in the renderer does. Null until a level is generated. */
let bandCand = null;
/* #631 THE DOORWAY-WALL CENSUS, one record per wall this pass stands: which room, which line, which cell of
   it is the opening, how many cells of wall it wrote. It exists so a probe can ask the one question a
   rendered frame cannot answer on its own - did this pass put anything in the world at all? `fixtures` reads
   it and a generated sector that deals none is a FAILURE there, not an ok. Null until a generated level
   runs the pass; an authored plan never sets it, which the row reads as its own exclusion. */
let doorWalls = null;
/* #631 WHY THIS SECTOR DEALS NONE. The census above says what a wall went where; it cannot say why a sector
   stands none, which is the answer `fixtures` has to print now that a one-cell jamb is a rejection instead of
   an outcome. One string per generated sector that ran the doorway-wall pass and accepted nothing, naming the
   rejection that killed the most candidates. Null on an authored plan and empty on a sector that dealt one. */
let doorDecline = null;
/* #154: metres of clear ground the prop passes keep off the spawn seat. A `let` rather than a literal
   so a probe can A/B it the way it reassigns topUpEnabled and groundPixel (`SPAWN_CLEAR = 0` is the
   shipped behaviour, no clearance), and so smoke's spawn-clearance row can name what it moved.
   It is a RADIUS measured from the seat, which is the same number the row asserts. */
let SPAWN_CLEAR = 2;

/* #695 take two WHERE A LOUD PROP MAY STAND. take two of #695 was a RANK, not a dim: #722 gave the
   hazard paint two ranks so scenery stops out-shining a detonable barrel, and the look that came back
   was that the paint was never the whole defect. THE STACK's arrival frame still CENTRES a crate with
   the hostile behind it, and ARCHIVE still puts hazard barrels on the centre line, because the pass that
   places props answers only to `takeNear` (a distance band from the last pick) and `clearSpot` (a disc
   around the seat). Nothing anywhere asked what the player is supposed to look at FIRST, and the frame
   is ~72 deg wide: a crate 6 m out and 20 deg off the arrival heading sits dead centre and owns the
   frame, and the one figure-ground law in the renderer (`fgPay`, js/13_mesh.js) pays separation from
   the room's AVERAGE, so a body behind that crate separates from the fog and not from the box.
   The rule is therefore about PLACEMENT, and it is a rank rule in the sense the issue asked for: the
   prop keeps every luma it has and gives up the CENTRE. A crate or barrel that is an OCCLUDER on the
   arrival sight line - inside the centre band, nearer than the frame's mid distance, with clear ground
   past it for a body to be hidden by - is walked SIDEWAYS off that line. Props that merely wear the
   hazard paint and hide nothing are left alone, so this cannot empty a level of bright furniture; it
   only stops that furniture standing in the doorway of the player's attention on the frame he is shown
   when the level loads. Lamps are exempt: a lamp IS a light source, its cell is asserted by the lamp
   census, and moving one is a relight.
   The move draws NO RNG and rolls no dice, for the #96 reason `clearSpot` already states: an extra draw
   re-rolls every world downstream of the same SEED, and three rows of `view.js props` went red once for
   exactly that. The walk is a fixed lateral spiral, left first, deterministic in cell order, so a deal
   that has nothing to move is byte-identical to the deal main built.
   A `let` knob, the way SPAWN_CLEAR is one: `propSightEnabled = false` is the shipped behaviour, and
   `view.js props` uses it as the control that says this row can fail. */
let propSightEnabled = true;
/* The second half of the same ruling, and its own knob for the same reason: with `propQuietEnabled = false`
   a prop that has nowhere to walk keeps the loud hazard rank, which is the shipped behaviour this increment
   is measured against. `view.js props` A/Bs the rank by flipping `p.quiet` on the SAME prop in the SAME deal
   (no re-deal, so no question about whether a re-deal replays); this knob is the control that says the rank
   is a rule and not a coincidence of where the prop happens to stand. */
let propQuietEnabled = true;
const SIGHT_BAND = 20 * Math.PI / 180;   // half-width of the centre of a 71.7 deg frame (00_core.js plane)
const SIGHT_NEAR = 2.5;                  // metres: inside this SPAWN_CLEAR and the frame edge already own it
const SIGHT_FAR = 14;                    // metres: past this a prop is a detail, not the thing you look at
const SIGHT_OPEN = 3;                    // metres of clear ground PAST the prop that make it an occluder
const SIGHT_REACH = 4;                   // cells the sideways walk may go: a prop cannot teleport
/* #695 take four: the BODY'S BACKDROP. The two rules above guard the frame the player is DEALT; neither
   says anything about the frame where a hostile walks into view standing in front of a crate. That is the
   case the issue's own table measures - "second body, behind that crate", 50.1 luma against the crate's
   90.9 - and it is the one case no luma rule can buy, because the box is nearer the eye than the man. So
   the rule is about PLACEMENT again, and it is narrow: a crate or barrel standing within BODY_BACK metres
   of the post a hostile is dealt at, and no nearer to the player than that post, is the surface that body
   will be read against, so it pays the rank the wall's service runs and the walled-in occluders already
   pay (js/40_render.js PROP_RANK_QUIET) - same hue, same chevron, still a hazard band at 10 m. Nothing is
   dimmed anywhere else in the level, `FG_PUSH` is untouched, and a sector whose bodies stand clear of the
   bright furniture runs byte-identical. */
const BODY_BACK = 1.75;                  // metres: a body's own silhouette plus the deck he is read on
/* #1077 THE LAMP HAS NEVER BEEN ASKED. `loud` above is a list - crate or barrel - so the corridor rule
   that keeps a prop off the sight line the player is dealt simply never tests a lamp, and the one pass
   that does mention fixtures against that line (`PROPSOFF`) acts only on footprints the stair walk had
   already relocated. A lamp is the worst prop to stand there, because it carries its own light: its lit
   shade is the brightest small object near the middle of the frame and it wins the eye from the body
   behind it. This increment does NOT move a lamp - it counts the question. `view.js props` reads the
   counters and prints them per sector, so the population a future move rule has to serve is on the
   record instead of in a paragraph, and the two cases the file already treats differently are separated:
   an authored plan mark (`plan`), which stands where the plan says and is named, not moved (#951's
   ruling), and an overlook deck body (`ovl`), which IS its light's fixture and cannot leave its own
   cell without moving a source (#353's ruling). The same rule's own silhouette figure, LAMP_W, is the
   shade's half-width read off js/13_mesh.js `lamp`: the fixture tube's 0.17 m radius at the 0.95 scale
   every lamp is pushed at. It is a footprint, not a new band: a post grazing a body's edge is not this
   defect, a shade sitting across him is. */
const LAMP_W = 0.17 * 0.95;              // metres: the lit shade's own half-width, js/13_mesh.js lamp() x scale
let PROPSIGHT = { loud: 0, occl: 0, moved: 0, stuck: 0, quiet: 0, band: 0, cross: 0, stuckAt: [], seat: [0, 0, 0], log: [],
  lamp: 0, lampBand: 0, lampOpen: 0, lampBody: 0, lampAuth: 0, lampDeck: 0, lampAt: [], lampFound: 0, lampMoved: 0, lampStuck: 0, lampStuckAt: [] };   // read by `view.js props`; nothing renders it
/* #834 REWORK (PR #852 review): the counters for the SECOND corridor the stair walk can drop a footprint
   into - the arrival sight line. `view.js vert` reads these; nothing renders them. */
let PROPSOFF = { cand: 0, moved: 0, stuck: 0, at: [] };
/* #834: the counters for the clause that asks the climb question LAST, once the grid is final. See the
   block at the end of genLevel's attempt. `view.js vert` reads these; nothing renders them. */
let PROPSCLIMB = { cand: 0, moved: 0, stuck: 0, at: [] };
/* #951: the same counters for the AUTHORED plan's marks, which the generated path's `PROPSCLIMB` clause
   never sees because `buildAuthored` returns before it. `view.js vert` reads these; nothing renders them. */
let AUTHCLIMB = { cand: 0, moved: 0, stuck: 0, at: [] };

const cellIdx = (x, y) => (y | 0) * MW + (x | 0);

/* ================= the vertical grid =================
   One walkable band per column, altitudes quantised into ZQ steps:
     fz    floor altitude of the column, in quanta (0 = today's ground, -4 = a pit)
     cz    this column's own ceiling, in quanta above its own floor
     vb    the four boundary crossings, four bits per side in DIR order (16 bits per
           column) described from the point of view of LEAVING this cell that way
     feat  what the column is, for the minimap
   Everything is flat while fz is all zeros: cz is CZ_DEF, the one-unit room the
   raycaster hard-codes today, and vb holds only VB_BLOCK, on the boundaries isSolid
   already implies. Each formula below is written to collapse to the flat world's
   exactly - that is this milestone's backwards-compatibility test. */
const ZQ = 0.25;
/* The ONE crossing threshold: a floor change of up to STEP_Q quanta is a STEP - walkable, and taken
   by the feet without a fall. It used to exist twice, once in quanta in `linkBoundaries`' blocker and
   once in metres in the player's airborne test, and the two were free to disagree: a crossing one
   file called walkable the other called a free fall, which is what a player felt as a ledge where the
   level meant a ramp (#634). #633 then moved the QUANTUM half of that answer into the stored kind -
   these four readers are now the whole list:
     - `linkBoundaries`, which decides STEP / DROP / CLIFF and therefore what blocks and what draws;
     - the auto-step and the step-down in js/30_entities.js, which lift and settle the feet;
     - the airborne threshold in the same file, which asks "has the floor left the feet";
     - `view.js drop`, which measures the smallest drop that falls against the smallest rise that
       blocks and requires one number.
   STEP_Z is the same quantity for code that carries an altitude instead of a grid index. */
const STEP_Q = 1;
const STEP_Z = STEP_Q * ZQ;
/* The TOLERANCE of that comparison, not a fourth threshold - 4% of a quantum, and the kAir/kWall row
   in `view.js drop` is what keeps it a tolerance rather than a threshold in disguise. The eased
   step-down leaves the feet a little ABOVE the floor they are settling onto, so a crossing of exactly
   one step trips a strict comparison on that residue alone: measured on a 1-quantum stair at this
   head, the first tread was walked and the second and third were FALLEN (13 airborne frames out of
   54), which is the report's "sometimes it reads as a step, sometimes as a fall", in the feet. The
   residue is 1.3 mm at a walking pace and grows as the crossing comes sooner after the last one, so
   the slack is a centimetre - still 25 times inside a quantum, so a two-quantum drop is a fall by a
   wide margin and kAir stays where the block rule puts it. */
const STEP_EPS = ZQ * 0.04;
const CZ_DEF = 4;                                        // 4 quanta = one unit of ceiling
const LHOVER = 0.78;                     // a lamp light's authored hover above its own floor (:845)
/* #199 asked whether the band gate below should RAMP instead of cutting off - a graded reach, full
   weight to +-ZQ then a linear fade to zero one metre past it, for lamps only. It was built, measured on
   that head (review of PR #368: pooled dark ground 8.7% -> 7.0% of open cells, 12 rolls x 4 levels) and
   REJECTED: `alt`'s
   `no column is lit from a band ABOVE/BELOW it` and `w(+/-2q) <= 0.02` rows exist because #203, #205,
   #206 and #209 chose to make a band boundary a LIGHT boundary, and a ramp is that decision reversed,
   not a reference refresh. The gate below stays binary. Where the dark floor actually is, `exposure`'s
   coverage census now prints beside its own row: only 2-6% of the dark cells it counts sit on bands under
   MIN_BAND cells, so placement is already nearly exhausted (#337 leaves no big band all dark) and the
   residual is the disc's own falloff inside served bands - what #206 reclassified on purpose. */
/* #213: a coverage TOP-UP source is scaled by the band it was placed to cover, because a 16-cell pit
   and a 300-cell floor otherwise receive identical sources - which is why standing inside a lit pit
   read DEV.lum 168 mean / 229 mid (a white box) while the big floor stayed under-lit. str is
   TOPUP_BASE * clamp(coveredCells / TOPUP_TARGET, TOPUP_MINF, 1), coveredCells being the count the
   placement score already computes. TARGET is the pit knob (cov/32 = 0.5 exactly for a 5x3 hole, so a
   pit gets a dim fill and a >=32-cell band keeps a full lamp); MINF only bites on bands under 16 cells,
   where a proportional source would be a dark cell with a lamp prop on it. The knobs live here and not
   behind an env var on purpose: a row gated on a knob a human must remember is the failure mode. */
const TOPUP_BASE = 1.05, TOPUP_TARGET = 32, TOPUP_MINF = 0.5;
/* #633: what one boundary IS, stored. `VB_THRU` used to occupy nibble bit 8 and was read by nothing;
   `FEAT_RAIL` was coined and authored by nothing. Both were deleted (PR #673) because an unspellable
   word is how an undecided concept survives, and the disagreement that issue is about came from
   answering "what kind of edge is this" three times - the blocker in linkBoundaries, a clause copied
   into the renderer's wall march, and a probe that infers the answer at run time and then judges
   identical pixels by different numbers. One kind is now STORED per directed boundary in `MAP.ek`,
   written only by linkBoundaries, and the two hot consumers read the ANSWER the kind implies instead
   of re-solving the height: VB_BLOCK is the kind's WALK column and VB_FACE is its DRAWN column. Both
   are derived bits (absent from VB_KEEP), so a relink that moves a floor re-derives them while the
   authored RAMP/LADDER nibbles still survive it unchanged. */
const VB_BLOCK = 1, VB_RAMP = 2, VB_LADDER = 4, VB_FACE = 8;
const VB_KEEP = 0x6666;      // VB_RAMP|VB_LADDER in each of the four side nibbles: the AUTHORED bits,
//   the only ones a relink must survive. VB_BLOCK and VB_FACE are derived from the stored kind, so a
//   relink that moves a floor clears and re-derives them - which is the repo invariant this file keeps.
/* Six kinds for an air->air edge, plus WALL for a boundary that touches a solid column. STORED ONE-HOT
   so the two failure modes are arithmetic: 0 = nobody answered, `k & (k-1)` = two answers. RAIl and
   COVERED have no author yet (see docs/VERTICALITY.md); they exist because the table needs them, and
   the census prints their population, which is the row that stays at zero until someone authors one. */
const EK_ROOM = 1, EK_STEP = 2, EK_DROP = 4, EK_RAIL = 8, EK_CLIFF = 16, EK_COVERED = 32, EK_WALL = 64;
/* The two columns consumers ask for. SEE is not a bit: an edge that blocks and draws nothing is the
   only way to be invisible-and-solid, and VB_FACE/VB_BLOCK together already say it - so the SEE column
   lives in the DRAWN column's rule ("if you can walk it, something draws that you can"). */
const EK_WALK = EK_ROOM | EK_STEP | EK_DROP;              // WALK: your feet go this way
/* #421: RAIl is in the DRAWN column and NOT in the WALK column. It is in DRAWN because that column is a
   MEMBERSHIP TEST - `bits |= VB_FACE` reads `k & EK_FACEQ` - so a guard kind left out of it silently
   un-draws the slab side under the rail: the riser face, the deck's down-edge mark and every decal that
   clamps into that span would disappear the moment an edge was authored as a guard instead of a drop.
   `CLIFF` is already in it for the same reason (#518): a tall crossing whose face is a floor slab's side,
   which is exactly what a guarded deck edge is. It is not in WALK because the guard IS the stop: an edge
   the feet cross into a fall of more than one quantum is a walk-off, and #421's ruling is that such an
   edge is either guarded or a deliberate drop. */
const EK_FACEQ = EK_STEP | EK_DROP | EK_CLIFF | EK_RAIL;  // DRAWN: a riser face exists at this crossing
const EK_NAMES = { 1: 'ROOM', 2: 'STEP', 4: 'DROP', 8: 'RAIL', 16: 'CLIFF', 32: 'COVERED', 64: 'WALL' };
const ekName = k => EK_NAMES[k] || (k ? 'AMBIGUOUS' : 'NONE');   // the census prints the word, never a bit
/* The legal MIRROR PAIRS. A crossing is ONE edge with two directed answers, so the pair of kinds has
   to be a combination this table recognises - and the one asymmetric pair in it, DROP on the high
   side and CLIFF on the low side, IS the one-way descent the generator authors on purpose
   (js/20_level.js' pit rule: "dropping into a pit is free, so the only way out is the climb"). WALK
   is therefore directional and the kind is stored per DIRECTED boundary: a rim that lets you step off
   it is the same rim that refuses to lift you back up, and saying "one kind per boundary" in the
   symmetric sense would have to call a pit kerb either walkable both ways (you would climb a two-metre
   wall) or blocked both ways (falling would stop being a mechanic). What is symmetric, and what the
   census asserts, is that the pair is legal: an answer invented for one side only shows up here. */
/* #421: CLIFF/RAIL is the guarded deck edge - the high side carries the guard, the low side sees a rise
   it cannot climb - and it is the mirror a authored RAIL actually produces, because the low half of that
   crossing is written by the rise clause above as a CLIFF and never as a RAIL. `RAIL/RAIL` alone says
   "no author yet"; with an author in place the first rail printed `illegal pair(s) FAIL` before anything
   about the guard itself could be judged. */
const EK_PAIRS = { 'ROOM/ROOM': 1, 'STEP/STEP': 1, 'CLIFF/DROP': 1, 'CLIFF/CLIFF': 1,
  'RAIL/RAIL': 1, 'CLIFF/RAIL': 1, 'COVERED/COVERED': 1, 'WALL/WALL': 1 };
function ekPairOk(a, b) {
  const x = ekName(a), y = ekName(b);
  return !!EK_PAIRS[x < y ? x + '/' + y : y + '/' + x];
}
const ekPairName = (a, b) => { const x = ekName(a), y = ekName(b); return x < y ? x + '/' + y : y + '/' + x; };
/* One-hot kind of the crossing that leaves cell (x,y) in direction d. 0 means linkBoundaries never
   ran on this grid, which is a bug the census row fails on, not an answer. */
const ekAt = (x, y, d) => MAP.ek[(((y | 0) * MW + (x | 0)) << 2) + (d & 3)];
const FEAT_NONE = 0, FEAT_STAIR = 1, FEAT_LADDER = 2, FEAT_PIT = 3;
/* Leaving a cell in direction d steps by (DIRX[d], DIRY[d]); d ^ 2 is the way back in. */
const DIRX = [1, 0, -1, 0], DIRY = [0, 1, 0, -1];
/* Side order used by the breadth-first walks; +x, -x, +y, -y, as the old index
   arithmetic visited them, so nearestOpen still finds the same cell. */
const BFS_SIDES = [0, 2, 1, 3];

/* Floor altitude of a column in world units; the void outside the map is the ground. */
const floorAt = (x, y) => {
  const ix = x | 0, iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= MW || iy >= MH) return 0;
  return MAP.fz[iy * MW + ix] * ZQ;
};
/* Is the descent the feet just took authored as a STEP? #634's airborne test asks this of the level
   instead of re-solving a height difference, because #633 stores one kind per directed boundary: a
   stair tread, a ladder and an authored ramp are EK_STEP at BOTH their ends, while the low end of an
   unauthored lip is EK_CLIFF. So the byte answers the question that used to be answered twice - once
   in quanta by the generator's blocker and once in metres by the fall - and a stair stopped being a
   climb to the level and a free fall to the player.
   The scan is over the neighbours whose floor is at the altitude the feet are LEAVING, which is the
   deck they just stood on. A cell can be joined to a stair at one edge and to an unauthored lip at
   another; the crossing the feet took is not carried into this branch (movement happens after the z
   solve), so the row prints which branch it saw and `view.js vert`'s feet-vs-kind census is what keeps
   the stored kind and the feet telling the same story. */
function steppedDownInto(x, y, z) {
  if (!MAP.ek) return false;                        // no kind store yet: answer as a fall, the old rule
  const xi = x | 0, yi = y | 0, i = yi * MW + xi;
  if (MAP.cell[i]) return false;
  for (let d = 0; d < 4; d++) {
    const nx = xi + DIRX[d], ny = yi + DIRY[d];
    if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
    const n = ny * MW + nx;
    if (MAP.cell[n]) continue;
    if (MAP.fz[n] * ZQ < z - 1e-6) continue;        // not the deck the feet just left
    if (MAP.ek[(i << 2) + d] === EK_STEP) return true;
  }
  return false;
}
/* #834: does this cell belong to a CLIMB - a tread, or the landing your feet reach first?
   A lamp post or a crate is a footprint of FOOT.* metres, and a flight is one cell wide, so a fixture
   dealt on a tread does not uglify the route, it ends it: the level becomes unusable rather than ugly.
   The question is answered off the SAME two stores the renderer and the feet already read, so
   placement cannot disagree with movement about which cells are a climb: `MAP.feat` carries the authored
   tread/ladder cells and `MAP.ek` carries the stored crossing kind (#633), which is EK_STEP at BOTH
   ends of a tread, a ladder and an authored ramp, and at a one-quantum lip either way. Checking the
   kind on BOTH sides of the crossing is what makes the top and bottom landing count as part of the
   climb: the landing cell is not a tread, but the crossing into the flight is an EK_STEP from it.
   Flat levels store EK_ROOM everywhere and no feat, so this answers false on every cell and the
   placement predicate below is inert where there is nothing to climb. */
function climbCellAt(x, y) {
  const xi = x | 0, yi = y | 0;
  if (xi < 0 || yi < 0 || xi >= MW || yi >= MH) return false;
  const i = yi * MW + xi;
  if (MAP.cell[i]) return false;                    // a column is not a route; openness answers it
  if (MAP.feat[i] === FEAT_STAIR || MAP.feat[i] === FEAT_LADDER) return true;
  if (!MAP.ek) return false;                        // no kind store yet: nothing is a climb, the old rule
  for (let d = 0; d < 4; d++) {
    if (MAP.ek[(i << 2) + d] === EK_STEP) return true;
    const nx = xi + DIRX[d], ny = yi + DIRY[d];
    if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
    const n = ny * MW + nx;
    if (MAP.cell[n]) continue;                      // a WALL is EK_WALL, never a climb
    if (MAP.ek[(n << 2) + (d ^ 2)] === EK_STEP) return true;
  }
  return false;
}
/* The underside of whatever stands above: the tallest neighbouring floor, but never
   lower than one unit over this column's own. Flat, this is exactly 1. */
function ceilAt(x, y) {
  const ix = x | 0, iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= MW || iy >= MH) return 1;
  const i = iy * MW + ix, f = MAP.fz[i] * ZQ;
  let c = f + Math.max(ZQ, MAP.cz[i] * ZQ);
  for (let d = 0; d < 4; d++) {
    const nx = ix + DIRX[d], ny = iy + DIRY[d];
    if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
    const nf = MAP.fz[ny * MW + nx] * ZQ;
    if (nf > c) c = nf;
  }
  return c;
}
/* Bottom of the face that the solid column in direction d shows into the air of cell (x,y).
   A solid column is solid from its own floor upward, so the boundary plane starts being
   material at the higher of the two floors; its top is ceilAt(x,y) of the air side, where the
   ceiling pass takes over. Flat, that is the pair the raycaster hard-coded: 0 and 1. */
const faceZ0 = (x, y, d) => Math.max(floorAt(x, y), floorAt(x + DIRX[d], y + DIRY[d]));
/* Ceiling plane of every column in world units, derived from the grid wherever the grid is derived
   (linkBoundaries). The ground pass reads this instead of calling ceilAt at every cell crossing:
   identical numbers, but ~1300 calls once per level instead of ~5000 per frame inside the pixel
   loop, which was the difference between the flat world paying nothing for the per-cell solver and
   paying 5% of it. It is filled by CALLING ceilAt, so the formula exists once, and it hangs off the
   same hook as MAP.vb because a stamp that says "the grid moved" is one forgotten write away from
   drawing last frame's ceilings - which is why tools/view.js planes checks it against ceilAt. */
function buildCeilPlanes() {
  const cp = MAP.ceilPlane;
  for (let y = 0, i = 0; y < MH; y++) for (let x = 0; x < MW; x++, i++) cp[i] = ceilAt(x, y);
  buildCeilSlab();                                     // WHICH plane that is is derived in the same breath
  return cp;
}
/* Which columns have somebody's FLOOR over their head (#421).
   `ceilAt` answers a column's overhead altitude as max(own floor + own clearance, the tallest
   neighbouring floor), and both answers land in `MAP.ceilPlane` at the same type - so a slab's
   underside arrives at the renderer indistinguishable from the level's own ceiling sheet, which is
   the whole of issue #421: walk under a deck, look up, and the frame says "ceiling".
   This is a classification, not an altitude: it reads the SAME two authored arrays `ceilAt` reads
   (fz, cz) plus the cell grid, writes nothing the movement code reads, and hangs off
   `buildCeilPlanes` so it can never disagree with the plane it describes - the same one-source rule
   that keeps `planes` able to catch a forgotten `linkBoundaries()`.
   One SHORT per column: bit 0 says the overhead plane is a slab's underside; bits 1..4 say on WHICH
   side(s) the deck that owns it stands, which is where its NEAR edge is - the renderer lights that side
   so the edge you would shoot over is in the frame; bits 5..8 say on which side(s) the UNDERSIDE ENDS,
   which is the other boundary the slab has and the only one in frame when you are already standing
   under it (issue #421's remaining defect: the plate and the sheet it stops against came back the same
   luma, so the far edge of a mezzanine was one straight line with nothing on it). A raised SOLID column
   is deliberately not evidence: its floor is a mound's base, not a deck you can stand on, and
   plating a corridor's ceiling because a rock stands beside it is a new bug, not this one.
   Nine bits need a 16-bit cell, so the array widened; nothing reads it as bytes (the probes read it
   with `& 1` / `& 30` and count nonzero), and the derived-only rule is unchanged - it still writes
   nothing the movement code reads.
   Flat levels answer 0 everywhere - no neighbour's floor reaches own floor + clearance - so a flat
   frame runs no part of the term and stays bit-identical (flatparity).

   #518 item C asked whether the eight neighbours are the whole of the question. They are not, and
   the trace below is the part of the answer that is geometry rather than a shading claim: a column is
   also under a slab when a floor that stands STRICTLY ABOVE the plane this column draws sits up to
   SLAB_REACH cells away with nothing solid in between - a storey that overhangs the room without
   touching it. A floor found further out that merely EQUALS the plane is refused: at one cell that is
   today's deck a band up, whose underside is the column's own ceiling altitude, but two cells out it
   is a deck BESIDE this column at head height, and plating a corridor's sheet because a band stands
   four cells away is the same fault the solid-mound rule above already refuses. The distinction is
   `f > here`, not a distance knob.
   MEASURED, and it is the number this issue asked for: on all four dealt levels ZERO columns have a
   drawn ceiling plane strictly above own floor + clearance (`planes`' `overhang` row prints it per
   level), because the generator raises a band by exactly one clearance (`BAND_UP`), so the trace
   finds nothing to add and every dealt frame stays byte-identical (flagged columns and the full bit
   sum of `ceilSlab` are the same eight numbers before and after: 34/8934, 40/11626, 35/10471,
   10/2648). So the missing second storey is NOT a classifier that stops at one cell - it is a grid
   that never stands a floor over a lower room. Widening the rule instead to accept coplanar floors
   at reach is the change that would repaint the shipped picture, and it is a lie about what is
   overhead: measured to flag 38 / 64 / 55 / 3 extra columns and to move RING TRANSPORT's frames while
   ARCHIVE SUBLEVEL's and ABATOIR's do not move at all. */
const SLAB_REACH = 4;
function buildCeilSlab() {
  const cs = MAP.ceilSlab, cell = MAP.cell, fz = MAP.fz, cz = MAP.cz, cp = MAP.ceilPlane, N = MW;
  if (!cs) return null;
  for (let y = 0, i = 0; y < MH; y++) for (let x = 0; x < N; x++, i++) {
    cs[i] = 0;
    if (cell[i]) continue;                              // no air, so nothing can be over its head
    const own = fz[i] * ZQ + Math.max(ZQ, cz[i] * ZQ);   // the ceiling this column would have on its own
    const here = cp && cp[i] > own ? cp[i] : own;        // the plane the renderer actually draws here
    let m = 0;
    for (let d = 0; d < 4; d++) {
      for (let k = 1; k <= SLAB_REACH; k++) {            // #518 C: a storey may stand clear of this column
        const nx = x + DIRX[d] * k, ny = y + DIRY[d] * k;
        if (nx < 0 || ny < 0 || nx >= N || ny >= MH) break;
        const j = ny * N + nx;
        if (cell[j]) break;                              // a mound between here and there blocks the trace
        const f = fz[j] * ZQ;
        if (f < own - 1e-9) continue;                    // still under the plane: keep walking
        if (k === 1 || f > here + 1e-9) m |= 1 << (d + 1);   // adjacent, or genuinely OVER the drawn plane
        break;                                           // the first floor in this direction answers it
      }
    }
    if (m) cs[i] = 1 | m;
  }
  /* Second pass: where the underside region STOPS. It is a region, not a cell property - a boundary is
     an end when the column beyond it has no underside over its own head (a plain ceiling), is solid, or
     is off the map. Derived off the first pass rather than off `fz`, so the two halves cannot disagree
     about which columns are under a deck, and a poke that re-decides floors re-decides both together. */
  for (let y = 0, i = 0; y < MH; y++) for (let x = 0; x < N; x++, i++) {
    if (!(cs[i] & 1)) continue;
    let e = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRX[d], ny = y + DIRY[d];
      if (nx < 0 || ny < 0 || nx >= N || ny >= MH) { e |= 1 << (d + 5); continue; }
      if (!(cs[ny * N + nx] & 1)) e |= 1 << (d + 5);
    }
    cs[i] |= e;
  }
  return cs;
}
/* Which band of the column (x,y) an altitude belongs to. A column has one walkable band
   in this representation, so the answer is 0 inside it and -1 in the slabs and void
   around it - enough to make "is this upstairs from that" a real question by M4. */
function bandOf(x, y, z) {
  if (isSolid(x, y)) return -1;
  return (z >= floorAt(x, y) && z < ceilAt(x, y)) ? 0 : -1;
}
/* Flags of the crossing that leaves cell (x,y) in direction d. */
const vbAt = (x, y, d) => (MAP.vb[(y | 0) * MW + (x | 0)] >> ((d & 3) << 2)) & 15;
/* A ladder is either what a column IS or how a crossing is flagged, and only these two say so:
   the up/down controls move P.z here and nowhere else. */
function onLadder(x, y) {
  const i = (y | 0) * MW + (x | 0);
  if (!MAP.cell[i] && MAP.feat[i] === FEAT_LADDER) return true;
  const b = MAP.vb[i];
  for (let d = 0; d < 4; d++) if (b & (VB_LADDER << (d << 2))) return true;
  return false;
}
/* Derive every crossing from the grid: a wall blocks, and so does a step up taller than
   one quantum unless something ramps or ladders it. A drop is never a wall - you take it.
   Setting the flag here is what makes "blocking, walkable and drawn" one byte later. */
let LINK_STAMP = 0;                                       // monotonic across level rebuilds, so a
/* Reachability over open cells, shared by the occupancy gate and the `vert` probe. A boundary is
   crossable when the two floors are within one quantum, or when something lets you climb the step
   (see linkedClimb); on an all-flat grid the first test is always true and the second is never
   reached, which is what keeps this a no-op on a flat level. vbArr/featArr are optional so a probe
   that hands in a synthetic grid keeps the quantum-only rule it was written against. */
function bfsReach(cellArr, fzArr, N, start, vbArr, featArr) {
  const dist = new Int16Array(N * N).fill(-1);
  const q = [start];
  dist[start] = 0;
  for (let head = 0; head < q.length; head++) {
    const idx = q[head], x = idx % N, y = (idx / N) | 0, d = dist[idx];
    const nb = [[x + 1, y, 0], [x - 1, y, 2], [x, y + 1, 1], [x, y - 1, 3]];
    for (const [nx, ny, dd] of nb) {
      if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
      const ni = ny * N + nx;
      if (cellArr[ni] !== 0 || dist[ni] >= 0) continue;
      if (Math.abs(fzArr[ni] - fzArr[idx]) <= 1 || linkedClimb(vbArr, featArr, idx, ni, dd)) { dist[ni] = d + 1; q.push(ni); }
    }
  }
  return dist;
}
/* A crossing taller than one quantum still LINKS the two bands when something lets you climb it: a
   RAMP or LADDER nibble on either side - the pair linkBoundaries refuses to block - or a column that
   IS a ladder. Without this half the occupancy gate calls every banded layout unreachable and the
   generator ships its flat fallback box while the code looks correct (#152). */
function linkedClimb(vbArr, featArr, i, j, d) {
  if (featArr && (featArr[i] === FEAT_LADDER || featArr[j] === FEAT_LADDER)) return true;
  if (!vbArr) return false;
  return !!(vbArr[i] & (VB_RAMP | VB_LADDER) << (d << 2)) ||
    !!(vbArr[j] & (VB_RAMP | VB_LADDER) << ((d ^ 2) << 2));
}

/* The "can you get back" test #633 asks for, in the ONE form that is cheap enough to run inside a
   relink: the connected components of the graph whose edges are the crossings bfsReach already admits -
   a floor difference within one quantum, or something authored that lets you climb (linkedClimb). Two
   cells in the same component can trade places on foot without falling, so a drop whose landing cell
   shares your component is a DROP (you take it, and the way back is authored) while a drop into a
   different component lands somewhere with no route back and is a CLIFF. This is bfsReach's own
   crossing rule, so it is not a second opinion about reachability - it is the same rule read as
   components instead of distances, and it is CONSERVATIVE: a rim over a basin you could only reach by
   falling further is called a CLIFF even if a longer fall-chain happened to lead back. The law is
   worth that asymmetry: the player can never walk off a rim into somewhere they cannot leave. */
function edgeBasins(cellArr) {
  const n = MW * MH, par = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (!cellArr[i]) par[i] = i;
  const find = i => { let r = i; while (par[r] !== r) r = par[r]; while (par[i] !== r) { const p = par[i]; par[i] = r; i = p; } return r; };
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x;
    if (par[i] < 0) continue;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRX[d], ny = y + DIRY[d];
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const j = ny * MW + nx;
      if (par[j] < 0 || find(i) === find(j)) continue;
      if (Math.abs(MAP.fz[j] - MAP.fz[i]) <= 1 || linkedClimb(MAP.vb, MAP.feat, i, j, d)) par[find(j)] = find(i);
    }
  }
  for (let i = 0; i < n; i++) if (par[i] >= 0) par[i] = find(i);      // compacted: equal ids == same basin
  return par;
}

function linkBoundaries() {                               // read before one cannot look fresh
  const cell = MAP.cell, fz = MAP.fz;
  /* The kind store: one byte per DIRECTED boundary, so the two sides of one crossing are two stored
     answers a probe can demand agree. Sized here because MAP is rebuilt by three paths (authored plan,
     generator, empty-map stub) and every one of them calls this function next. */
  if (!MAP.ek || MAP.ek.length !== MW * MH * 4) MAP.ek = new Uint8Array(MW * MH * 4);
  const ek = MAP.ek;
  let steps = 0;            // does ANY column boundary in this level have a step at it? (#100)
  let tallStep = 0;         // ... or ONLY boundaries taller than one quantum? The two are different
  //   questions and #517 is the cost of asking one of them twice - see the pair of lines below.
  const seenF = new Uint8Array(256); let bands = 0;   // distinct floor quanta over open columns (#152)
  const cntF = new Int32Array(256);                   // their histogram: the band cue's datum (#164)
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x;
    if (!cell[i]) { const k = fz[i] + 128; cntF[k]++; if (!seenF[k]) { seenF[k] = 1; bands++; } }
    let bits = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRX[d], ny = y + DIRY[d];
      const ei = (i << 2) + d;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) { ek[ei] = EK_WALL; continue; }
      const n = ny * MW + nx;
      /* A boundary onto a solid column (or off the map) is a WALL: it blocks, it draws the solid
         face the DDA already paints, and it needs no height rule. Out-of-map crossings still get a
         kind so the census total is exactly MW*MH*4 - a boundary the census never reached is the
         same "answered by nobody" bug wearing a bounds check. */
      if (cell[i] || cell[n]) { bits |= VB_BLOCK << (d << 2); ek[ei] = EK_WALL; continue; }
      const dq = fz[n] - fz[i];
      /* #517 DRAW and BLOCK are two thresholds and one byte carries both. The blocker below keeps
         `dq > 1` - a one-quantum step stays walkable and auto-stepped (#100) - but `steps` gates the
         renderer's step branch, and that branch's own stop test is ANY height difference (#192,
         js/40_render.js: the `if (dq && !(VB_RAMP|VB_LADDER))` clause) because the generator authors
         every tread exactly one quantum from the last. Deriving the DRAW flag from the BLOCK threshold
         took the branch away from any grid whose only step is one quantum - a single-quantum mezzanine,
         a poked flight of treads - and with it both halves of a band edge: no riser face from the deck
         below it and no edge from the band you stand on, plus no floor-plane march in the ground pass
         (`gndSteps` is the same flag), so the deck beyond the lip solved through the band's own volume.
         `view.js cull`'s stair row has been forcing `MAP.steps = 1` after its poke to render the very
         geometry it claims to measure; that forcing was the defect, stated as a probe. A flat level has
         no `dq != 0` anywhere and still derives 0, so a flat frame stays bit-identical (#170). */
      if (dq) steps = 1;                                  // a face exists to draw, up or down (#517)
      /* The SECOND census is the crossing, not the face: a slab whose side is more than one quantum tall
         is the only overhead geometry whose OWN underside is a surface above the eye's head. The ground
         pass's ceiling occluder pulls (#170) write a distance into zbuf for rows they do not solve, and
         they are entitled to do that only where such a slab exists: on a one-quantum tread the slab's
         underside IS the ceiling plane the row already solves, so pulling a second distance there
         overwrites the row's own answer with somebody else's (#163, and `view.js heights` calls it
         CEILING-DEPTH). So `steps` reads the DRAW threshold - any dq - and `tallStep` reads the BLOCK
         threshold, |dq| > 1, exactly what the VB_BLOCK clause below refuses to let you walk through. */
      if (dq > STEP_Q || dq < -STEP_Q) tallStep = 1;     // a multi-quantum riser exists, up or down
      /* THE KIND, decided once, here. A crossing something authored a climb over is a STEP in both
         directions (that is what a stair or a ladder IS); otherwise the height difference alone says
         ROOM, STEP, CLIFF-up, or - and this is the half that used to be undecided - DROP or CLIFF-down
         by whether the band below has a way back. RAIl/COVERED are not derived from height at all:
         they need an author, and nothing authors one yet, which the census prints as a zero row. */
      const climb = !!(MAP.vb[i] & (VB_RAMP | VB_LADDER) << (d << 2)) ||
        !!(MAP.vb[n] & (VB_RAMP | VB_LADDER) << ((d ^ 2) << 2)) ||
        MAP.feat[i] === FEAT_LADDER || MAP.feat[n] === FEAT_LADDER;
      let kind;
      /* The ONE number these four lines read is STEP_Q (js/20_level.js, #634): what counts as a step
         rather than a climb is the same quantity the generator's blocker, the auto-step and the
         player's fall already read, so the byte stored here cannot disagree with the feet about which
         crossings are a step. Reading the literal 1 here instead is how a stair came to be a STEP to
         the level and a DROP to the player (#634). */
      if (dq === 0) kind = EK_ROOM;
      else if (dq > STEP_Q) kind = climb ? EK_STEP : EK_CLIFF;   // a rise: a climb over it, or a cliff
      else if (dq < -STEP_Q) kind = climb ? EK_STEP : EK_DROP;   // a drop you take; the way back is a CENSUS
      else kind = EK_STEP;                                       // a one-quantum tread, either way
      ek[ei] = kind;
      /* The two consumer answers, from the stored kind and nowhere else. WALK reproduces today's rule
         exactly - only CLIFF blocks, so a rise over one quantum is a wall and a drop of any height is
         free - which is what makes this change inert on the picture. DRAWN is "a riser face exists":
         every non-flat kind except a climb, which is precisely the `dq && !(RAMP|LADDER)` clause the
         renderer used to re-solve for itself.
         WHY THE DOWNWARD LAW IS A CENSUS AND NOT A BLOCKER YET: edgeBasins says which drops land in a
         band with no route back, and on every dealt level and on the authored plan that population is
         zero, so the `vert` census row can demand zero and be seen to fail. Making a no-return DROP a
         CLIFF here is the same line's next edit, and it is not free: `vert`'s ledge poke and the `drop`
         probe's pit poke both RAISE a cell and then expect the player to fall into the pocket they
         made, which is an authored no-return drop - the row goes red on the probe's own geometry before
         it can say anything about a deal. Those pokes have to be re-authored to leave a way out, and
         that is the remainder of #633 rather than a line to flip. */
      const k = ek[ei];
      if (!(k & EK_WALK)) bits |= VB_BLOCK << (d << 2);
      if ((k & EK_FACEQ) && !climb) bits |= VB_FACE << (d << 2);
    }
    // blocking is derived from the grid, so a relink must be able to REMOVE it: OR-ing leaves a
    // wall behind when a boundary is lowered or flattened. The authored bits survive via VB_KEEP.
    MAP.vb[i] = (MAP.vb[i] & VB_KEEP) | bits;
  }
  /* #421 THE GUARD AT AN OPEN DECK EDGE, DERIVED AFTER THE GRID IS THE GRID.
     An edge your FEET cross into a fall of more than one quantum is a walk-off, and on every shipped
     layout every one of them was: `view.js vert`'s guard row counted 56 / 60 / 78 / 25 tall drop edges
     and printed `0 rail`, because nothing authored the kind that stops them. This is that author, and it
     is a DERIVATION, not a height edit: the two tests it applies are the two that already decide what a
     fall IS, read off the byte and the basin rather than off a new constant.
       (1) NOT THE AUTHORED ROUTE DOWN. A pit cell is authored as a descent on purpose (this file's pit
           rule: "dropping into a pit is free, so the only way out is the climb"), so the rim that drops
           INTO a FEAT_PIT column stays a DROP. Guarding it would delete the mechanic.
       (2) THE WAY BACK EXISTS. `edgeBasins` is bfsReach's own crossing rule read as components, and it
           is the same predicate `vert`'s LAW row already asserts ("a crossing you can walk that falls
           more than one quantum must land in the SAME step-or-climb basin it left"). Where the landing
           shares the basin, the level offers a climb, so the drop is a convenience and the edge is an
           open deck - guard it. Where it does not, falling IS the descent the level authored, and a
           guard would strand the player on the deck: that is a DROP. It is also the case the probes
           author on purpose - `vert`'s ledge poke and `drop`'s pit poke both RAISE a cell and then walk
           the player off it into the pocket they made, and that pocket has no route back, so those rows
           keep the fall they are measuring.
     It runs AFTER the loop because the basin test reads `MAP.vb`'s authored RAMP/LADDER nibbles, and
     inside the loop the array is half-written: a climb authored on this pass would be invisible to the
     kind authored on the same pass. `tallStep` gates it for cost - a flat or one-quantum grid has no
     tall edge to re-decide and pays one branch.
     Only `MAP.ek` and the derived VB_BLOCK change here. The face still draws (RAIL is in EK_FACEQ), the
     riser's span is still [min floor, max floor], the nosing still fires (`stepEdgeDownLum` accepts the
     kind), no light, no height and no authored bit moves, and a WALL / RAMP / LADDER / one-quantum
     tread crossing is never reached by the filter - so the frame is the frame and the feet get a stop.
     What the player feels at a deck edge from here is the stop; what they SEE standing there is the
     drawn post, which is this increment's second commit on the same branch. */
  if (tallStep) {
    const par = edgeBasins(cell);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      if (cell[i]) continue;
      for (let d = 0; d < 4; d++) {
        const ei = (i << 2) + d;
        if (ek[ei] !== EK_DROP) continue;               // only a tall, unclimbed, non-pit descent
        const nx = x + DIRX[d], ny = y + DIRY[d];
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const j = ny * MW + nx;
        if (MAP.feat[j] === FEAT_PIT) continue;         // the descent the level authored
        if (par[i] !== par[j]) continue;                // no way back: falling IS the descent
        ek[ei] = EK_RAIL;
        MAP.vb[i] |= VB_BLOCK << (d << 2);              // VB_FACE is already set by the DRAWN column
      }
    }
  }
  // The wall pass asks this once per frame instead of testing every ray against the height grid:
  // every level the generator makes is flat, so the riser branch is never even reached there, which
  // is what keeps a flat frame bit-identical (#100). A grid with a step in it must come through this
  // function to be visible at all, so `view.js planes` asserts the flag tracks the grid.
  MAP.steps = steps;
  MAP.tallStep = tallStep;      // the crossing census: what #170's ceiling occluder pulls are gated by
  MAP.bands = bands;
  /* The band cue's datum: the floor most of the level's open columns sit on. Using the mode rather
     than the minimum means a flat level maps EVERY cell to index 0, which is the colour the minimap
     already used, so a flat minimap stays byte-identical and only a stepped level adds an ink. */
  let bQu = 0, bCnt = -1;
  for (let k = 0; k < 256; k++) if (cntF[k] > bCnt) { bCnt = cntF[k]; bQu = k - 128; }
  MAP.fzBase = bQu;
  buildCeilPlanes();                                      // ceilings are derived from the same grid
  MAP.linkStamp = ++LINK_STAMP;                           // a relink that never ran is then assertable
}
/* Which side of its own cell a mover at (fx,fy) crosses to reach (tx,ty); -1 when the
   two are the same column, or only touch at a corner that the other probes already see. */
const sideFrom = (fx, fy, tx, ty) => {
  const dx = (tx | 0) - (fx | 0), dy = (ty | 0) - (fy | 0);
  if (dx === 1 && !dy) return 0;
  if (dy === 1 && !dx) return 1;
  if (dx === -1 && !dy) return 2;
  if (dy === -1 && !dx) return 3;
  return -1;
};
/* #893 THE TWO NUMBERS THE ALTITUDE TERM READS.
   feetZEnabled is this issue's ONE knob, a `let` global the way propSightEnabled above is one: with it
   false the predicate is altitude-blind again, which is the pre-#893 build, and `view.js jump`'s
   anti-knob arm runs both ways in one tree to show the new rows fail at the numbers the report
   measured (0/6 crossed, never escapes). Shipped behaviour is true.
   The term reads NO new number. What a crossing costs the feet is STEP_Q/STEP_Z (above, #634: the one
   quantity the blocker, the auto-step and the fall already agree on), and what a column costs a body is
   cfg.eye - the same standability law the ladder clamp reads as `ceilAt - cfg.eye` (#765). */
let feetZEnabled = true;
/* The one movement test, and the only one: an open column reached through a crossing
   that is not blocked. Height lives in the flag rather than in a second comparison here,
   so while the grid is flat this is exactly !isSolid(tx, ty). A mover standing inside
   geometry answers to openness alone - the flags of a wall say every way out is blocked,
   and taking them at face value is a permanent lock.
   The optional fifth argument is the mover's FEET (#893). It is OPTIONAL in the strong sense: every
   caller that does not hand one - the generator's `nearestOpen` and `bfsReach`, the reachability walk
   at js/20_level.js, the bot AI, and a player who is standing on something - is answered exactly as
   this function answered before it existed, because the altitude clause below is not reached. That is
   what keeps a walker's answers byte-identical while an arc is obeyed (#893.4). */
/* #959 A BODY FITS THE COLUMN IT STANDS IN, OR IT IS NOT PUT IN IT.
   A hostile draws the span [z, z + scale] (js/40_render.js centres the body at z + scale * 0.5) and its
   head is the top of that span (`hitObj.head` at scale * 0.78, js/30_entities.js:205). `ceilAt` is the
   governing ceiling of the column, so `floorAt + scale > ceilAt` is not a rendering fault - the ceiling
   is drawn correctly - it is a BODY IN A COLUMN SHORTER THAN ITSELF, and the frame shears the top off
   along the ceiling line while the body keeps walking. The player has a fit rule (`eyeH` clamps the eye
   to `ceilAt - 0.06`, js/40_render.js:937) and `canEnter` has one for the feet it is handed
   (`df + cfg.eye <= ceilAt(tx, ty)`, below); NOTHING asked the same question of a body being placed.
   BODY_FIT is the same 2 cm slack the hitscan window already keeps at a body's top
   (`hi = Math.min(ez + e.scale, ceilAt(...))`, js/30_entities.js:195) - it is not a tolerance, and no
   placement candidate is refused for less.
   The rule is applied WHERE BODIES ARE PUT (the deal's spawn loop, and the extra body difficulty adds to
   an authored plan), by the shipped no-draw ring walk, so a moved body costs one more comparison and no
   extra `Math.random` draw (#96: a rejected candidate inside `takeNear` re-rolls every world downstream
   of the same SEED). It is deliberately NOT a movement rule: measured at SEED 12345 only 345 of 885 open
   cells on level 1 stand 1.04 m or taller, so refusing a walk into every `CZ_DEF` column would wall the
   tallest hostile out of most of the map it is meant to patrol - see issue #959.
   `bodyFitEnabled` is the anti-knob `view.js vert` flips IN ONE TREE to print the numbers this rule
   prevents, exactly as `view.js jump` runs `feetZEnabled` both ways. Shipped behaviour is true. */
const BODY_FIT = 0.02;
let bodyFitEnabled = true;
function bodyFits(x, y, h) {
  return !bodyFitEnabled || ceilAt(x, y) - floorAt(x, y) >= h + BODY_FIT;
}
/* #959 THE OTHER HALF: a body already PLACED in a column it fits can WALK into one it does not, and
   the frame then paints the part of it that is inside the deck. The hitscan window clips a body's top
   to its own column (`hi = Math.min(ez + e.scale, ceilAt(...))`, js/30_entities.js:195) and `losZ`
   refuses a ray that leaves the band on the way up (`bandExitT`, kind 1), so the shipped picture
   already shows a head the game will neither let you shoot nor see through. `bodyTopClip` says the
   frame should agree with those two answers: the part of a body above the ceiling of the column it
   stands in is simply not painted - the room's own roof keeps its pixels, and nothing under the
   ceiling line moves. It is a COVERAGE clip, not a resize: the body keeps its height, its silhouette
   below the ceiling line is byte-identical, and no depth is written for a pixel that is refused.
   It is deliberately NOT a movement rule - see `bodyFits` above and the walk census on issue #959,
   where refusing a CZ_DEF crossing leaves a brute 31 of 572 / 39 of 893 / 106 of 1145 / 22 of 256 of
   the cells a player can reach, with the level exit unreachable on every level. Flipping it off is
   the anti-knob `view.js vert` runs both ways in one tree; shipped behaviour is true. */
let bodyTopClip = true;
/* The walk: the pick when it fits, else the nearest open cell that does, Chebyshev rings first and scan
   order inside a ring - `ringSpot`'s shape, at module scope because the two placement paths that need it
   are not in the same scope as that one. `reach` is the CALLER's reachability fact, never a new one: the
   deal passes its own BFS field, the authored path passes none (a plan's cells are connected by plan). */
/* THE FINAL PLACEMENT CLAUSE, run after the LAST height write. The deal's spawn loop asks the fit
   question when the body is put down, and `authorOverlooked`, the overlook-deck pass and the plateau
   grows all write `fz`/`cz` AFTER it - so a body can be right at its own placement and wrong by the
   finished level. This is `PROPSCLIMB`'s shape for a body: one pass at the end, the same walk, and a
   count of what it moved and what it could not. A move costs four field writes and NO RNG draw, so the
   world downstream of a moved body is the world main built from the same SEED (#96). */
function seatHostilesToGrid(reach) {
  const r = { cand: 0, moved: 0, stuck: 0, at: null };
  if (!bodyFitEnabled) return r;
  for (const e of ENEMIES) {
    if (e.state === 'dead' || bodyFits(e.x, e.y, e.scale)) continue;
    r.cand++;
    const cx = e.x | 0, cy = e.y | 0;
    const s = bodySeat([cx, cy], e.scale, reach);
    if (s[0] === cx && s[1] === cy) { r.stuck++; r.at = r.at || [cx, cy]; continue; }
    e.x = s[0] + 0.5; e.y = s[1] + 0.5; e.z = floorAt(e.x, e.y); e.lx = e.x; e.ly = e.y;
    r.moved++;
  }
  return r;
}
/* #181: a dealt upper-deck landing must offer one usable cross-band encounter. This final,
   generated-level-only pass moves ONE existing, settled lower-band grunt, never a spawn count or a
   geometry write. It first leaves any naturally visible lower grunt alone; otherwise it scans cells
   in deterministic order and commits the first position that the shipped sight and shot solvers both
   answer as a hit. The temporary player/body poses used by those queries are restored in finally.
   No Math.random call is made, so the deal stream and every other body stay exactly as dealt. */
function seatEncounterToGrid(seat) {
  const r = { cand: 0, moved: 0, stuck: 0, at: null };
  const sx = seat[0] | 0, sy = seat[1] | 0, N = MW;
  if (sx < 1 || sy < 1 || sx >= MW - 1 || sy >= MH - 1) return r;
  const start = sy * N + sx;
  const reach = bfsReach(MAP.cell, MAP.fz, N, start, MAP.vb, MAP.feat);
  const landings = [];
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
    const si = y * N + x;
    if (MAP.feat[si] !== FEAT_STAIR) continue;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRX[d], ny = y + DIRY[d];
      if (nx < 1 || ny < 1 || nx >= MW - 1 || ny >= MH - 1) continue;
      const ni = ny * N + nx;
      if (MAP.cell[ni] || reach[ni] < 0 || MAP.feat[ni] === FEAT_STAIR) continue;
      const lz = floorAt(nx + .5, ny + .5), sz = floorAt(x + .5, y + .5);
      if (lz <= sz || (Math.abs(MAP.fz[ni] - MAP.fz[si]) > STEP_Q &&
        !linkedClimb(MAP.vb, MAP.feat, si, ni, d))) continue;
      landings.push([nx, ny, lz]);
    }
  }
  landings.sort((a, b) => b[2] - a[2] || a[1] - b[1] || a[0] - b[0]);
  if (!landings.length) return r;

  const shot = (landing, e, tx, ty) => {
    const ps = { x: P.x, y: P.y, z: P.z, crouch: P.crouch, air: P.air, vz: P.vz };
    const es = { x: e.x, y: e.y, z: e.z, air: e.air, vz: e.vz };
    try {
      e.x = tx; e.y = ty; e.z = floorAt(tx, ty); e.air = false; e.vz = 0;
      P.x = landing[0] + .5; P.y = landing[1] + .5; P.z = floorAt(P.x, P.y);
      P.crouch = 0; P.air = false; P.vz = 0;
      const az = eyeH(), bz = e.z + e.scale * .5, d = Math.hypot(e.x - P.x, e.y - P.y);
      if (d < 1 || d > 20 || !losZ(P.x, P.y, az, e.x, e.y, bz)) return false;
      const hit = hitscan(Math.atan2(e.y - P.y, e.x - P.x), (bz - az) / d, d + 2);
      return hit.enemy === e;
    } finally {
      Object.assign(P, ps); Object.assign(e, es);
    }
  };
  const lower = (e, lz) => e.kind === 'grunt' && e.state !== 'dead' && !e.air && floorAt(e.x, e.y) < lz;
  const occupied = (x, y, skip) => PROPS.some(p => (p.x | 0) === x && (p.y | 0) === y) ||
    PICKUPS.some(p => (p.x | 0) === x && (p.y | 0) === y) ||
    ENEMIES.some(e => e !== skip && (e.x | 0) === x && (e.y | 0) === y);

  // A natural encounter already present is not a placement defect.
  for (const l of landings) for (const e of ENEMIES) {
    if (!lower(e, l[2])) continue;
    r.cand++;
    if (shot(l, e, e.x, e.y)) { r.at = [e.x, e.y]; return r; }
  }

  for (const l of landings) for (const e of ENEMIES) {
    if (!lower(e, l[2])) continue;
    for (let ty = 1; ty < MH - 1; ty++) for (let tx = 1; tx < MW - 1; tx++) {
      const ti = ty * N + tx;
      if (reach[ti] < 0 || MAP.cell[ti] || MAP.feat[ti] !== FEAT_NONE || ti === start ||
          ti === ((exitY | 0) * N + (exitX | 0)) || floorAt(tx + .5, ty + .5) >= l[2] ||
          !bodyFits(tx + .5, ty + .5, e.scale) || occupied(tx, ty, e)) continue;
      if (!shot(l, e, tx + .5, ty + .5)) continue;
      e.x = tx + .5; e.y = ty + .5; e.z = floorAt(e.x, e.y); e.lx = e.x; e.ly = e.y;
      r.moved++; r.at = [tx, ty, l[0], l[1]];
      return r;
    }
  }
  r.stuck = 1;
  return r;
}
function bodySeat(c, h, reach) {
  if (!bodyFitEnabled || bodyFits(c[0] + 0.5, c[1] + 0.5, h)) return c;
  // One pass over the grid, nearest-first by Chebyshev distance with scan order breaking a tie: the
  // same shape as the ring walk, but it cannot run out of rings. A raised ROOM whose whole deck is
  // authored at CZ_DEF has no fitting cell within six squares of the pick, and the ring walk kept the
  // pick there - the body stayed sheared. One scan of at most MW*MH comparisons runs on a body that
  // had to move and on no body that did not.
  let bx = -1, by = -1, bd = 1e9;
  for (let ny = 1; ny < MH - 1; ny++) for (let nx = 1; nx < MW - 1; nx++) {
    if (isSolid(nx + 0.5, ny + 0.5) || (reach && !reach(nx, ny)) || !bodyFits(nx + 0.5, ny + 0.5, h)) continue;
    const d = Math.max(Math.abs(nx - c[0]), Math.abs(ny - c[1]));
    if (d < bd) { bd = d; bx = nx; by = ny; }
  }
  return bx < 0 ? c : [bx, by];        // nowhere in the level fits this body: keep the deal's pick
}
function canEnter(fx, fy, tx, ty, fz) {
  if (isSolid(tx, ty)) return false;
  if (isSolid(fx, fy)) return true;
  const d = sideFrom(fx, fy, tx, ty);
  /* ONE predicate, and the stored kind is it (#633). An earlier draft of #634 added a rise test here
     read through STEP_Q; it answered nothing VB_BLOCK did not already answer - a rise past one step
     with no climb is EK_CLIFF, and EK_CLIFF is exactly the kind that sets VB_BLOCK - and `view.js
     vert`'s feet-vs-kind census is the row that proves the two answers are the same one. A second
     predicate for a stored answer is how the two halves get to disagree.
     #893 keeps that shape and adds the one thing the stored kind CANNOT know, which is how high the
     body asking is. A CLIFF stops a pair of FEET that have to climb it; it does not stop a body the
     game's own gravity has already lifted over it. So the kind stays the stored answer and the altitude
     enters only as the condition under which a CLIFF stops being a stop - and a climb (RAMP/LADDER) is
     excluded, because there the stored kind already offers an up that is not an arc. This is not the
     #634 draft: that read a RISE (what the level authored, which VB_BLOCK already said) where this
     reads FEET (what the mover is doing, which no byte in MAP.vb can carry). */
  if (d < 0) return true;
  const b = vbAt(fx, fy, d);
  /* A RAIL is answered by this clause and by no other: it is not in EK_WALK, so VB_BLOCK is its stop, and
     the altitude term below is exactly the answer #421 asks for - a pair of feet standing on the deck has
     no `fz` and is refused, a body the game's own gravity has lifted above the far deck crosses, so a jump
     still gets you down and a walk does not get you off. No new number and no second predicate: the guard
     reads STEP_Z and standability, the same two a CLIFF already reads (#893). */
  if (!(b & VB_BLOCK)) return true;
  /* #421 A GUARDED EDGE ANSWERS FEET, NOT CALLING CONVENTION. EK_RAIL is outside EK_WALK, so the stop is
     VB_BLOCK - and that is where this head went wrong: the stop then differed between the two readings of
     the optional fifth argument. A walker handing no `z` was refused by VB_BLOCK; the SAME walker handed
     its own column's floor was ALLOWED, because on a tall DROP the far deck is below and the rise clause
     below is never reached, leaving only standability. `view.js drop`'s #893.4 row is the law that those
     two calls are one fact - it is the only gate keeping the generator's `nearestOpen` / `bfsReach`
     census from moving - and it counted 4 directed boundaries of a dealt level disagreeing. So the guard
     yields to a body the game's own gravity has taken OFF THE DECK IT STANDS ON (`fz > floorAt(fx,fy)`),
     which is the same sentence #421 publishes - a jump gets you down, a walk does not get you off - and
     refuses a grounded pair of feet spelled either way. No new number: the guard reads the stored kind,
     the deck and the arc, the three a CLIFF already reads (#633, #893). */
  if (ekAt(fx, fy, d) === EK_RAIL &&
      (!feetZEnabled || fz === undefined || fz <= floorAt(fx, fy))) return false;
  if (!feetZEnabled || fz === undefined || (b & (VB_RAMP | VB_LADDER))) return false;
  const df = floorAt(tx, ty);
  if (fz + STEP_Z < df) return false;              // still more than a step BELOW the far deck: the grounded answer
  return df + cfg.eye <= ceilAt(tx, ty);           // and the far column is one a body can stand in
}

/* #893 THE SAME HANDHOLD WINDOW, OFFERED BY TERRAIN. `propMount` (js/30_entities.js) says a prop whose
   top stands within PROP_STEP_UP of the feet is a handhold and the caller pays the climb in VERTICAL
   SPEED; terrain used to offer no such thing, so the game priced "how high can I lift myself" twice and
   the two prices differed by 3.6 cm - a player could vault a 0.63 m crate but not a half-wall of the very
   same height. This is the terrain half of that ONE window, and it reads no new number: PROP_STEP_UP is
   the reach, STEP_Z/canEnter is still the crossing, cfg.eye is still standability.
   WHY IT IS NOT A SECOND PREDICATE (#633): this decides no crossing. It answers only "is there a deck on
   the far side of a face this body is pressed against that it could stand on", and it asks `canEnter`
   whether that face is a stop at these feet BEFORE offering anything - so a boundary the one predicate
   already crosses (flat deck, a one-quantum tread, a ramp or a ladder, whose stored kind already offers an
   up that is not an arc) offers nothing here, and the crossing itself stays canEnter's alone. The window
   is measured from the FLOOR THE BODY STANDS OVER, not from the feet, for the same reason a prop's top is
   measured from its own floor: the reach is a property of the climb, not of how far into the arc the body
   happens to be. It is consulted only from the airborne branch of updatePlayer, so a walker - the player on
   foot, every bot at rest, and the generator's own walkers - never reaches it. */
function terrainMount(x, y, rad, fz) {
  if (!feetZEnabled || fz === undefined) return -1;
  const gx = x | 0, gy = y | 0, cf = floorAt(x, y);
  let top = -1;
  for (let d = 0; d < 4; d++) {
    const nx = gx + DIRX[d], ny = gy + DIRY[d];
    if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || MAP.cell[ny * MW + nx]) continue;
    // Pressed against THAT face: the gap from the body to the face plane must be inside the collision
    // radius, which is the same margin `slide` probes with (`x + dx + sign(dx) * rad`), so "against a
    // face" cannot drift from "the face stops the slide". Read off the plane, not off a cell index: a
    // body may stand as close as exactly rad, and a cell-index test would miss that frame.
    const gap = DIRX[d] ? (DIRX[d] > 0 ? nx - x : x - (nx + 1)) : (DIRY[d] > 0 ? ny - y : y - (ny + 1));
    // rad PLUS one frame of the fastest speed the game ships (sprint 5.7 m/s at 1/60 s = 0.095 m): a
    // body resting against a face sits a frame's travel BEYOND rad, because the slide advances only when
    // its probe `x + dx + sign(dx) * rad` is clear. Without the frame term the body that is actually
    // stopped by the face is never "against" it.
    if (gap > rad + 0.0951) continue;
    if (canEnter(x, y, nx + 0.5, ny + 0.5, fz)) continue;      // not a stop at these feet: nothing to offer
    const df = floorAt(nx + 0.5, ny + 0.5);
    const rise = df - cf;
    if (rise <= 0 || rise > PROP_STEP_UP + 1e-9) continue;     // the prop's own window, read off the deck
    if (df <= fz) continue;                                    // already up there: the arc answers this one
    if (df + cfg.eye > ceilAt(nx + 0.5, ny + 0.5)) continue;   // and the far column is one a body can stand in
    if (df > top) top = df;
  }
  return top;
}

/* Nearest cell with a walkable floor, by breadth-first search from a starting point:
   four-neighbour, over exactly the crossings the player is allowed to make, so a sealed
   band can never be mistaken for a way out. */
function nearestOpen(x, y) {
  if (!isSolid(x, y)) return [x, y];
  const seen = new Uint8Array(MAP.cell.length), q = [(y | 0) * MW + (x | 0)];
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % MW, cy = (c / MW) | 0;
    if (!isSolid(cx + 0.5, cy + 0.5)) return [cx + 0.5, cy + 0.5];
    for (const d of BFS_SIDES) {
      const nx = cx + DIRX[d], ny = cy + DIRY[d];
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || seen[ny * MW + nx]) continue;
      // Inside geometry the search is only looking for the nearest floor, so it may step
      // through walls - a corner cell has no other way out. Once it is on open ground it
      // takes the crossings the player does, so a sealed band cannot answer as a rescue.
      if (!MAP.cell[c] && !canEnter(cx + 0.5, cy + 0.5, nx + 0.5, ny + 0.5)) continue;
      seen[ny * MW + nx] = 1; q.push(ny * MW + nx);
    }
  }
  return [x, y];
}
const isSolid = (x, y) => {
  const ix = x | 0, iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= MW || iy >= MH) return true;
  return MAP.cell[iy * MW + ix] !== 0;
};
const cellLightAt = (x, y) => {
  const ix = x | 0, iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= MW || iy >= MH) return 0;
  return MAP.light[iy * MW + ix];
};
/* Only a pool made dark by a shot lamp changes sight. Naturally dark lanes keep their existing
   acquisition rules; another lamp still lighting the cell also keeps the player visible. */
function inDousedPool(x, y) {
  const doused = MAP.dousedLights;
  if (!doused || !doused.length || cellLightAt(x, y) > 0.05) return false;
  const gx = x | 0, gy = y | 0;
  for (const L of doused) {
    if (Math.hypot(gx + 0.5 - L.x, gy + 0.5 - L.y) >= L.r) continue;
    if (Math.abs(lightBand(L) - floorAt(x, y)) > ZQ + 1e-9) continue;
    return true;
  }
  return false;
}
/* A shot lamp keeps its post, but its source no longer contributes to the field. Rebuild from the
   LIVE sources rather than subtracting after the generator's blur/floor/knee passes: those passes are
   nonlinear, and a late negative splat cannot restore the ambient baseline or preserve other lamps.
   Transient lights are re-splatted at their current contribution, after the static field is rebuilt. */
function rebakeLightField() {
  removeFlashlightLight();
  const authored = !!MAP.lightAuthored, transient = [];
  for (const a of [MAP.light, MAP.lw]) a.fill(0);
  for (const a of [MAP.lR, MAP.lG, MAP.lB]) a.fill(authored ? 0.6 : 0);
  for (const L of LIGHTS) {
    if (L.fade !== undefined) { transient.push(L); continue; }
    if (!L.doused) splatLight(L, L.str);
  }
  if (authored) {
    kneeLampField(); floorLampField();
  } else {
    blurLight(); floorLampField();
  }
  for (const L of transient) splatLight(L, L.lit === undefined ? L.str : L.lit);
  syncFlashlight();
  buildTint();
}
function douseLamp(p) {
  if (!p || p.kind !== 'lamp' || p.doused) return false;
  let L = p.light;
  if (!L && p.lightIndex !== undefined) L = LIGHTS[p.lightIndex];
  if (!L) {
    let best = Infinity;
    for (const q of LIGHTS) {
      if (q.doused || q.fade !== undefined) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < best && d <= 1.5) { best = d; L = q; }
    }
  }
  if (!L) return false;
  p.doused = true;
  L.doused = true;
  (MAP.dousedLights || (MAP.dousedLights = [])).push(L);
  L.str = 0;
  rebakeLightField();
  return true;
}
/* #833: ONE predicate answers a prop. Movement, the shot solver and the sight march used to carry three
   separate opinions about whether a prop is there, and only one of them (`propBlocks`) said yes: a crate
   stopped your feet, let your round through and hid nothing from a hostile's eye. These three reads are the
   single answer, and every caller below asks THEM. The numbers come from the art, never from a caller:
   `MESH.foot` is the footprint half-extent (#212) and `MESH.top` is the top the geometry is DRAWN to, so
   the solid is the box the frame shows - [floor, drawn top] over the footprint square. Both are scaled by
   `p.scale`, and both read the LIVE floor the way js/40_render.js draws a prop, so a prop standing on a
   raised band blocks and is hit at the altitude you can see. `dead` covers the burnt barrel in all three
   at once; a kind with no footprint (a pickup, the portal, the orb) is not in this set and stays
   non-blocking by construction. */
const propFootR = p => MESH.foot(p.kind) * (p.scale || 1);
const propTopZ = p => floorAt(p.x, p.y) + MESH.top(p.kind) * (p.scale || 1);
const propSolid = p => !p.dead && propFootR(p) > 0;
/* The footprint test, grown by the mover's radius - the Minkowski square #218 built, unchanged (#633's
   one-predicate rule: this is the SAME square tryMove slides on, so the block and the support cannot
   drift apart). rad 0 asks the bare box, which is the question "can feet rest here". */
const propOver = (p, x, y, rad) => {
  const r = propFootR(p) + rad;
  return Math.abs(p.x - x) < r && Math.abs(p.y - y) < r;
};
/* The band term #218 shipped, read live so a probe that raises a cell's floor moves the answer with it: a
   prop on a band that is not the mover's own hangs in the air over the datum and stops no one (#189's
   band-blind family, #772's flat ray that wrongly counted a prop on the deck above). */
const propBand = (p, gz) => Math.abs(floorAt(p.x, p.y) - gz) < ZQ;
/* A prop's top within this distance ABOVE the feet is a handhold, not a wall: press into it and the feet
   are lifted onto it. PRICED, not tuned - the shipped crate's drawn top is 0.875 * 0.72 = 0.63 m and no
   motion the game ships reaches it (the jump peaks at 0.489 m, the auto-step takes one 0.25 m quantum),
   so a smaller window leaves criterion 2 unmet and a window that reaches 1.00 m would let a body climb
   the room's own geometry. `view.js props` prints the two numbers this window is priced between. */
const PROP_STEP_UP = 0.75;
/* Where the feet rest in this column: the column's own floor, or the top of a prop standing on it that is
   no more than PROP_STEP_UP above where the feet already are. Only a surface at/below the feet (plus the
   2 cm the shipped step-down residue already uses) supports a GROUNDED mover - lifting onto a crate is
   the mantle below, never a walk-through. */
function propStand(x, y, rad, fz) {
  const gz = floorAt(x, y);
  let top = gz;
  for (let i = 0; i < PROPS.length; i++) {
    const p = PROPS[i];
    if (!propSolid(p) || !propBand(p, gz) || !propOver(p, x, y, rad)) continue;
    const t = propTopZ(p);
    if (t > top && t - fz <= STEP_Z) top = t;
  }
  return top;
}
/* Where a ray first enters a prop's box, or -1. A slab intersection against the SAME square footprint and
   the SAME [floor, drawn top] span, so the round answers to the object the feet answer to and the #98 z
   test that only the barrel branch ever had becomes the general rule: a round aimed OVER a crate's top
   carries on past it. */
function propRayT(p, ox, oy, dx, dy, oz, tanP) {
  const f = propFootR(p), z0 = floorAt(p.x, p.y), z1 = propTopZ(p);          // f > 0 and !dead checked by the caller

  let t0 = 0, t1 = 1e9;
  if (Math.abs(dx) < 1e-9) { if (Math.abs(ox - p.x) >= f) return -1; }
  else { let a = (p.x - f - ox) / dx, b = (p.x + f - ox) / dx; if (a > b) { const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
  if (Math.abs(dy) < 1e-9) { if (Math.abs(oy - p.y) >= f) return -1; }
  else { let a = (p.y - f - oy) / dy, b = (p.y + f - oy) / dy; if (a > b) { const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
  if (Math.abs(tanP) < 1e-9) { if (oz < z0 || oz > z1) return -1; }
  else { let a = (z0 - oz) / tanP, b = (z1 - oz) / tanP; if (a > b) { const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
  return t1 > t0 && t0 > 0 ? t0 : -1;
}
function blocked(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
  if (d < 1e-4) return false;
  const st = 0.14, n = (d / st) | 0;
  for (let i = 1; i < n; i++) { const t = i * st / d; if (isSolid(ax + dx * t, ay + dy * t)) return true; }
  return false;
}
/* #953 THE EDGE QUESTION FOR A BODY THAT WALKS NOWHERE. The eye asks an edge through `bandExitT`, the
   feet through `canEnter`, and both read the ONE stored kind `linkBoundaries` writes to `MAP.ek` (#633).
   The two consumers added last never asked at all: `updateProjectiles` tested `isSolid(nx, ny)` - two
   dimensions, and a raised band is not solid - and `explode` gated damage on a floor DELTA, a height
   comparison no byte in `MAP.vb` or `MAP.ek` makes. Both answers disagreed with the face the frame
   paints (measured on the deploy at a 1.00 m riser: eye blocked, feet blocked, round stops at t 0.80,
   grenade crosses at 8.03 and its blast is cancelled both ways by the 2*ZQ window).
   This is the same stored kind, asked by a body that has no radius and no gait: the boundary the step
   crosses is read from `MAP.ek`, and it stops the body unless the body is already ABOVE the higher
   lip - which is exactly `bandExitT`'s riser rule (the round stops when its z is under the entered
   column's floor and carries on over it) and `canEnter`'s airborne arm lifted into one line. It reads
   no new number and it does NOT test solidity: the callers keep their own wall terms, so on a generated
   level - every floor 0, every boundary EK_ROOM, nothing above anything - both terms are inert and the
   answers are the ones those callers already gave. That inertness is the control, not a tolerance.
   A GUARDED EDGE ANSWERS FEET AND NOTHING ELSE (#421's ruling, and the reason this line reads the kind
   and not the height). EK_RAIL now has an author on main - linkBoundaries' tallStep pass re-spells a
   tall EK_DROP with a route back as the guard, 41/45/63/16 directed edges on the four dealt levels
   (`view.js vert` counts them) - so a footless body meets it on dealt maps, not only in a probe. It is
   OUTSIDE EK_WALK because the question it answers is "do your feet go this way", and that question is
   `canEnter`'s, where the guard yields to a body the game has lifted over the deck and refuses one
   that is standing on it. A body with no feet - an arc, an orb, a shock - is not that question's
   subject, so this line lets it by, exactly as it lets a walk-off lip of the same height: the shock
   would otherwise be switched off by a post that the eye sees through, the round crosses and the arc
   goes over. No guard height is read here; what a guard looks like and how tall it stands is #421's
   picture call, drawn in PR #974. */
function edgeStop(fx, fy, tx, ty, z) {
  const gx = fx | 0, gy = fy | 0;
  if ((tx | 0) === gx && (ty | 0) === gy) return false;            // no boundary inside the step
  if (!MAP.ek) return false;                                      // no kind store: isSolid is the whole story
  const dx = (tx | 0) - gx, dy = (ty | 0) - gy;
  for (let d = 0; d < 4; d++) {
    const ad = DIRX[d] ? DIRX[d] : DIRY[d], sgn = DIRX[d] || DIRY[d];
    const delta = DIRX[d] ? dx : dy;
    if (!delta || (delta > 0) !== (sgn > 0)) continue;             // this axis did not cross this edge
    const k = ekAt(gx, gy, d);
    // deck, tread, an edge you step off: go. And a guard: go, for a body with no feet (#421).
    if (!k || (k & EK_WALK) || k === EK_RAIL) continue;
    const nx = gx + DIRX[d], ny = gy + DIRY[d];
    const lip = Math.max(floorAt(gx + 0.5, gy + 0.5), floorAt(nx + 0.5, ny + 0.5));
    if (!(z > lip)) return true;                                  // at or under the higher lip: the face
  }
  return false;
}
/* #1054 THE SHOCK'S OWN ANSWER, AND WHY IT IS NOT `edgeStop`. A blast has no feet and no altitude of
   its own: its shock travels the DECK THE BLAST STANDS ON, so what it needs from a boundary is "is there
   a wall in the way of this slab of air", and the only two things in this world that are - a solid column
   and the face of a deck that stands ABOVE the blast's own floor. Reusing `edgeStop` asked a different
   question instead. That predicate is about FEET at an altitude, and it carries the walk/rail exemption
   only; a body with no feet falls through to its `!(z > lip)` arm, which `shockClear` feeds the BLAST's
   floor - at a tall edge that floor IS `lip`, so every kind outside WALK+RAIL cancelled the shock from
   the high side. The one tall kind outside that set is EK_CLIFF, which records that a drop has no route
   BACK - a traversal fact, not a wall - so the same 2.00 m of open air answered two ways on two
   staircases and nothing on screen said which kind you were standing on (measured at origin/main, one
   blast radius 3.2 dmg 90, one grunt one cell below: RAIL 100 -> 29.7, CLIFF 100 -> 100).
   This asks the SAME stored kind with the shock's own question: WALK and RAIL carry, a CLIFF you fall
   OVER carries (its far floor is below the deck the shock runs along, so there is nothing between them),
   an EK_WALL or a solid column stops, and a kind whose far floor stands ABOVE the blast's deck stops.
   #1068 RULES THAT LAST ONE, so it is stated here beside the arithmetic instead of left to be
   re-discovered: THE FACE OF A RAISED DECK IS A WALL TO A BLAST. A shock travels the deck the blast
   stands on, drops off ledges, and climbs nothing - blowing something up at the foot of a staircase
   never touches a body standing on the deck above, however close he is overhead. Two reasons, both
   asked of shipped geometry:
   1. ONE EDGE, ONE ANSWER. That same boundary already refuses the eye (`losZ`), the round, the feet
      (`canEnter`) and the grenade's own ARC (`edgeStop`, which the arc asks at its own altitude and is
      byte-unchanged by any of this) - `sight`'s "a grenade and its blast stop at the band the eye, feet
      and round stop at" asserts `crossed 0` with the nose at or short of the plane on every level. A
      shock that climbed the face would be the one thing in this world that walks through a slab every
      other consumer walks into, which is the incoherence #953 and #1054 were filed to remove, arriving
      from the opposite side of the same edge.
   2. THE ASYMMETRY IS A TACTIC, AND IT POINTS THE PLAYER AT THE STAIRS. A blast lit on the upper deck
      drops to whoever stands one cell below it (#1054, on every kind of edge: guarded, walk-off, or an
      unguarded cliff with no route back), and a blast lit at the bottom of a climb does not reach the
      man standing over it. Height is therefore worth taking and the game's only splash weapon rewards
      taking it. Make the shock bidirectional and a stacked encounter resolves by lighting a fuse at the
      foot of the climb instead of climbing it.
   So the answer is a rule, not a parked question: smoke V4 asserts it as behaviour that must not regress
   (no longer debt filed under #105), and `sight`'s unguarded-drop row carries the same read as its third
   term. Reaching the deck above stays an aiming problem - the arc's own `edgeStop` rule (#953) decides
   whether a lob clears a lip, and that is not this rule's to bend. If upward coupling is ever wanted it
   should arrive with the delivery problem solved, getting the explosion itself up there, rather than
   handing anyone the floor overhead. Flat and even: every boundary EK_ROOM and every floor equal, so both
   arms here are inert and the answer is the one it gave. */
function shockStop(fx, fy, tx, ty, z) {
  const gx = fx | 0, gy = fy | 0;
  if ((tx | 0) === gx && (ty | 0) === gy) return false;            // no boundary inside the step
  if (!MAP.ek) return false;                                      // no kind store: isSolid is the whole story
  const dx = (tx | 0) - gx, dy = (ty | 0) - gy;
  for (let d = 0; d < 4; d++) {
    const sgn = DIRX[d] || DIRY[d];
    const delta = DIRX[d] ? dx : dy;
    if (!delta || (delta > 0) !== (sgn > 0)) continue;             // this axis did not cross this edge
    const k = ekAt(gx, gy, d);
    if (!k) continue;                                             // nobody answered: not this edge's business
    if (k === EK_WALL) return true;                                // a solid column is a wall (#953's law)
    if ((k & EK_WALK) || k === EK_RAIL) continue;                  // deck, tread, step-off, guard: carried
    const nx = gx + DIRX[d], ny = gy + DIRY[d];
    if (floorAt(nx + 0.5, ny + 0.5) > z + 1e-6) return true;      // a deck ABOVE the shock: its slab's face
  }
  return false;
}
/* The walk the shock makes: one `shockStop` per boundary between the blast and the body, at the BLAST's
   floor - never a delta between two floors, which is the window a 1.00 m riser fell straight through
   (#105's fix, right in intent, wrong in arithmetic). */
function shockClear(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
  if (d < 1e-4) return true;
  const z = floorAt(ax, ay), st = 0.14, n = (d / st) | 0;
  let px = ax, py = ay;
  for (let i = 1; i <= n; i++) {
    const t = Math.min(i * st, d) / d, x = ax + dx * t, y = ay + dy * t;
    if (shockStop(px, py, x, y, z)) return false;
    px = x; py = y;
  }
  return true;
}
function los(ax, ay, bx, by) { return !blocked(ax, ay, bx, by); }
/* A raised band is not SOLID, so the march above walks straight through a slab of floor whose riser the
   wall pass paints and whose boundary byte makes it impassable: an enemy behind a platform saw through
   it and shot the player across it (#118, measured on the deployed build - los() true across a +1.0 m
   plateau in the middle of a 9 m run, floorAt at the midpoint 1.0). The decision belongs to the sight
   LINE's own altitude: a sample whose floor is above the line is a ceiling from that end of the ray,
   and one below it is ground you look over. On a generated (flat) level every floor is 0 and every eye
   is above it, so the second test never fires and this answers exactly what los answers. */
/* #259 closes the other half of that rule by ASKING the shot solver the same question instead of
   re-deriving it: bandExitT answers "where does this line leave the band it travels through", and an
   eye is a line. It had the ceiling of the band being flown AND, since #189, the ceiling of the column
   being entered; the loop below had only the floor-above-the-line test, so an eye at 0.55 on the datum
   that rises into a column whose own ceiling plane is 1.00 was walking through that column's slab
   unseen - the enemy saw a player the renderer refuses to draw and #189's table calls a [1.00, 1.00]
   opening. Sharing the solver is the point: two copies of a rule drift, and #189 opened with exactly
   that asymmetry (shots stopped, the eye did not). Flat it is inert, and structurally so: every column
   is floor 0 and ceiling 1.00, an eye lives at 0.55 on its own floor or on the band at 1.00, and a line
   between two points inside [floor, ceilAt] of every column it crosses never reaches a plane, so
   bandExitT returns kind 0 at maxT and the verdict is the loop's alone. An exit at t <= 1e-3 is IGNORED:
   that is an eye sitting above the ceiling of its own cell - a seat bug the spawn-altitude rows own -
   and blinding the AI for it would hide the bug rather than fix it. */
function losZ(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
  if (d < 1e-4) return true;
  const ex = bandExitT(ax, ay, dx / d, dy / d, az, (bz - az) / d, d);
  if (ex.kind !== 0 && ex.t > 1e-3) return false;
  /* #833: the same box the feet answer to and the round answers to. Until this line the AI's sight
     marched grid cells alone, so a hostile saw - and shot - a player standing behind a crate the frame
     plainly hides from him. The altitude is the LINE's, not a cell's: a prop whose top is below the sight
     line is floor the eye looks over, and one whose floor is above it is furniture on the deck overhead,
     which is the #772 case the flat ray got wrong.
     PRICED ONCE PER CALL, not once per sample. The first version asked `does a prop cover this point`
     inside the march below, which is PROPS.length reads at every 0.14 m sample - measured on SEED 12345
     / L0 ARCHIVE SUBLEVEL at 767 us/frame against smoke's 0.6 ms AI floor, a regression this row gates.
     The slab intersection below is both cheaper (one box solve per prop per call, ~30, instead of ~30 x
     65) and EXACT: a 14 cm sample grid steps over a lamp post 0.16 m wide, a box solve cannot. An entry
     at t = 0 is the eye INSIDE the box - a body standing on a crate or inside a barrel's footprint - and
     is not a block, exactly as the march's own first sample is skipped. */
  const ux = dx / d, uy = dy / d, tanP = (bz - az) / d;
  for (let i = 0; i < PROPS.length; i++) {
    const p = PROPS[i];
    if (!propSolid(p)) continue;
    const ex = p.x - ax, ey = p.y - ay, f = propFootR(p);
    const proj = ex * ux + ey * uy;                       // cheap reject first: the box cannot be in
    if (proj < -f || proj - f > d) continue;              // front of the eye within this segment
    const th = propRayT(p, ax, ay, ux, uy, az, tanP);
    if (th > 0 && th < d) return false;
  }
  const st = 0.14, n = (d / st) | 0;
  for (let i = 1; i < n; i++) {
    const t = i * st / d, sx = ax + dx * t, sy = ay + dy * t, sz = az + (bz - az) * t;
    if (isSolid(sx, sy)) return false;
    // 1e-3 because a floor level with the line is the floor the eye stands on, not a wall in front of it
    if (floorAt(sx, sy) > sz + 1e-3) return false;
  }
  return true;
}

/* #125: how far along a shot's ray it stays inside the band it is travelling through. A wall has no altitude
   test - castRayDist is a 2D march - so before this a ray pitched past its own ceiling kept travelling and
   punched a hole along the TOP EDGE of whatever wall was behind it (measured on the deployed build: hit z
   2.50 against a face spanning 0.00..1.00, one mark stored at 0.856, which is the face top minus the decal
   inset). The planes are re-keyed at every SAMPLED cell rather than fixed at the origin, because through a
   ramp or stair opening the ceiling genuinely changes midway - a solver that used the origin's ceiling would
   also stop the legitimate upward shot at an enemy standing on a raised band, which is the shot view.js
   sight aims. Inside a solid cell the answer is the caller's own wall distance: ceilAt of a wall cell answers
   floor+0.25 (a fiction - a solid column has no air), so comparing against it would stop the shot mid-wall and
   un-mark every hit. Returns maxT when the ray never leaves its band. Only the CEILING term is here; see the
   floor note in the loop - the riser case is a wall hit and needs its own pass (#125 deferred half). */
/* Where a shot's ray leaves the band it travels through (#125 ceiling, #128 riser, #131 floor). Returns
   {t, kind, side}: kind 0 = stays in its band for maxT; kind 1 = rose through the CEILING plane of the cell it
   is in, which is not a face, so the caller stops the shot there with no wall verdict and no mark; kind 2 =
   stepped BELOW the floor of the cell it entered, which is a RISER - a drawn face - so the caller reports a wall
   hit at t on boundary `side` and the mark belongs to the riser rather than to whatever stands behind the drop;
   kind 3 = descended through the FLOOR plane of the cell it is in (#131), also not a face, so the caller stops
   the shot at the ground with a splat rather than letting it fly through the slab it is standing on. Both planes
   are re-keyed per SAMPLED cell, so a shot travelling through a ramp or an atrium opening is stopped neither by
   the ceiling it started under nor by a step it flies over, and a shot aimed down at a PIT re-keys to the pit's
   lower floor at the lip and keeps flying into the pit band - which is the behaviour view.js sight's band -1
   rows have asserted since before this term existed. A solid cell returns maxT, because ceilAt there is
   floor + 0.25 - a fiction, a solid column has no air - and comparing against it stops the shot mid-wall.
   t is solved exactly at the crossing (the cell boundary is an integer line, the ceiling plane is constant
   inside a cell), not the sample distance, so a riser mark lands on the plane instead of 14 cm inside the cell.
   #189 adds the other half of that first sentence: the CEILING of the column being ENTERED, not only the ceiling
   the ray started under. One test was half a rule, and it read the generator's tall rooms as free line of fire: a
   ray inside a TALL ROOM's air (ceiling 2.00, which #181's TALL ROOM feature authors) crossed into a one-unit
   corridor at 1.107 without re-keying and without a riser, so it flew inside that corridor's ROOF and hit a body
   standing on the band beyond it (measured on main: hit at 5.58 m, hz 1.867, from a seat whose eye sees a ceiling
   plane at 1.00, and cull's own row says a prop one band up is hidden). Flat, the two tests are the SAME plane -
   every column is floor 0 and ceiling 1 - and the sample test above runs first, so a flat level answers with the
   identical kind and the identical solved t: this term is inert on the backwards-compat gate. */
function bandExitT(ax, ay, dx, dy, az, tanP, maxT) {
  const out = { t: maxT, kind: 0, side: 0 };
  if (!(maxT > 0)) return out;
  const st = 0.14, n = (maxT / st) | 0;                      // losZ's resolution: a 1-unit band cannot be crossed unseen
  let pxi = ax | 0, pyi = ay | 0;
  let cz = ceilAt(ax, ay), fl = floorAt(ax, ay);             // the GOVERNING band: the one the ray is inside
  for (let i = 1; i <= n; i++) {
    const t = i * st, x = ax + dx * t, y = ay + dy * t;
    if (isSolid(x, y)) return out;                           // the caller's own wall governs (see header)
    const z = az + tanP * t;
    if (z >= cz) {                                           // rose out of the band it is travelling in
      out.kind = 1;
      out.t = tanP > 0 ? (cz - az) / tanP : t;
      return out;
    }
    /* #131: the same solver's other wall it cannot see. The floor plane of the GOVERNING band is what the ray
       stands on, so a descending ray crosses it INSIDE one cell and a boundary test can never notice - that is
       how a shot aimed at the ground kept flying through the slab and marked the wall 20 m away. Solved exactly
       rather than on the sample, and only when the ray starts ABOVE that plane: a ray already below its own
       floor (a seat bug, see the spawn-altitude rows) keeps the old unmodelled flight instead of dying at the
       first sample 0.14 m from the muzzle. */
    if (z <= fl && tanP < 0 && az > fl) {
      out.kind = 3;
      out.t = (fl - az) / tanP;
      return out;
    }
    const ix = x | 0, iy = y | 0;
    if (ix !== pxi || iy !== pyi) {
      const nfl = floorAt(x, y), ncz = ceilAt(x, y);
      if (z < nfl && z >= fl) {          // a band whose floor is above a ray that is STILL IN its own band: a riser.
                                                             // The second term is load-bearing: a shot pitched down has
                                                             // already left its band through its own floor plane,
                                                             // and hitscan models no ground at all, so that ray
                                                             // keeps flying - and reaches an enemy standing in a
                                                             // pit below - instead of inventing a slab it cannot see.
        out.kind = 2;
        if (ix !== pxi) { out.side = 0; out.t = dx !== 0 ? ((dx > 0 ? ix : ix + 1) - ax) / dx : t; }
        else { out.side = 1; out.t = dy !== 0 ? ((dy > 0 ? iy : iy + 1) - ay) / dy : t; }
        if (!(out.t > 0)) out.t = t;
        return out;
      }
      if (ncz > z) { cz = ncz; fl = nfl; }                   // the ray steps INTO that band: re-key the planes
      else if (nfl >= fl) {                                 // #189: the entered column's OWN ceiling is below the
                                                             // ray and that column is not BELOW the band being flown,
                                                             // so the space at this altitude is not a hole in the
                                                             // floor the ray is over - it is that column's slab.
                                                             // A same-floor boundary draws no face (dz = 0), and the
                                                             // ceiling pass paints the plane, which is exactly what
                                                             // the eye refuses to see through: the shot stops on the
                                                             // boundary line, with no wall verdict and no mark, the
                                                             // same way the ceiling of its own band stops it.
        out.kind = 1;
        if (ix !== pxi) out.t = dx !== 0 ? ((dx > 0 ? ix : ix + 1) - ax) / dx : t;
        else out.t = dy !== 0 ? ((dy > 0 ? iy : iy + 1) - ay) / dy : t;
        if (!(out.t > 0)) out.t = t;
        return out;
      }
    }                                                        // else the band lies wholly below the ray - a hole in
                                                             // the floor it is flying over - so the governing
                                                             // ceiling stays, and the shot keeps descending
                                                             // until it enters that band for real
    pxi = ix; pyi = iy;
  }
  return out;
}

/* Why the three cases above are the whole rule, learned the hard way in #128. The naive form - test the planes
   of whatever cell the sample lands in - is wrong twice, and both wrongnesses were measured:
   - a cell LOWER than the shooter (a pit, or a poke of -1 unit) has a derived ceiling equal to the surrounding
     floor plane, which is ABOVE the ray as it descends: a state test sees "z >= ceilAt" and stops the shot at
     the boundary. But the ray is not through a ceiling, it is passing OVER a hole, and the ceiling that governs
     it is the one it is still inside (measured: view.js sight's band -1 rows turned into `MISS t 1.8 into wall`).
   - a cell whose floor is above the ray is not a plane crossing either, it is an EDGE: the boundary itself is
     the face, which is why the stop distance is solved from the integer boundary line, not from the sample.
   A floor crossing inside one cell (walking a shot down through its own floor plane) is unreachable by a shot
   from eye height in a level cell, so the governing planes only ever change at a boundary - and `fl` is kept
   for that reason, not because anything reads it here. */

function pickWallTex(cfgL) { return Math.random() < 0.78 ? cfgL.wall : cfgL.wall2; }

/* #371: which way a prop FACES. Every prop used to be drawn square to the grid, which is the one
   thing that makes a solid read as a sticker: the key light (js/12_sprites.js:8 KEY) runs at
   (-0.42, -0.60, +0.68), so an axis-aligned box presents two faces to any camera with the SAME
   |N·KEY|, and no face of it can ever fall in shadow. Turning the box a dozen-odd degrees buys a lit
   side and a shaded side for one field on the entry (js/13_mesh.js rotates the cached verts by it, and
   the yaw is deliberately NOT in the geometry cache key, so this costs a rotation per vertex and no
   memory), and it stops two crates in a row being mirror-image clones of the same box.
   WHERE the angle comes from is the whole design, and it is not a dice roll. #90/#96: a generator pass
   whose Math.random draw COUNT moves re-rolls every world downstream of the same seed, and #154 was
   bitten by exactly that - so this takes its angle from a hash of the prop's OWN cell. Zero draws, so
   every level downstream of a prop is bit-for-bit the level main built; deterministic per layout, so a
   probe can name a prop's yaw and a save/restore of the entry keeps it; and different cells disagree
   by construction, which is the tiling tell being paid as a side effect.
   The hash lands in [PROP_YAW_LO, 90deg - PROP_YAW_LO], not in [0, 90deg). A box's faces repeat every
   quarter turn, so one quadrant holds every distinct orientation - and the two ends of that quadrant
   ARE the axis-aligned case this exists to kill. PROP_YAW_LO is the margin: at 18deg the worst-oriented
   crate in a level still shows a lit face and a shaded one, while a uniform 0..90 would put ~40% of
   the game's props back within a few degrees of the tell. The extra `+ k*90deg` is free variety: it
   cannot change a box's silhouette, but it does turn the asymmetric props (a barrel's bung, a crate's
   lid seam) differently. */
const PROP_YAW_LO = 18 * Math.PI / 180;
/* #386: THE ONE CRATE SCALE. Both placement paths read this, so "a crate" cannot mean two sizes again -
   the authored finale used to carry the scale its plan was drawn at (1) while the generator used 0.72,
   which made the same prop taller on screen and a wider obstruction in the collision ghost. The value is
   the generator's, because that is the crate the player spends three sectors learning. Lamps and barrels
   are named where they are placed; they already agreed. */
const CRATE_SCALE = 0.72;
function propYaw(x, y) {
  let h = (Math.imul(x | 0, 0x9E3779B1) ^ Math.imul(y | 0, 0x85EBCA6B)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7FEB352D) >>> 0; h ^= h >>> 15;
  const t = (h & 0xFFFF) / 65536;                 // low bits: the angle within the band
  return ((h >>> 30) * Math.PI * 0.5) + PROP_YAW_LO + t * (Math.PI * 0.5 - 2 * PROP_YAW_LO);
}

/* #152 put bands in the grid; #181 is about what that grid then contains. Raising `rooms>>1`
   scattered room interiors one unit up leaves a histogram that is 78% datum, off-datum cells too
   scattered to stand ON, and MAP.cz at one unit in every column - multi-storey in MAP.fz, a crawlway
   on screen. So this authors three named FEATURES per level instead of a scatter, each a shape the
   probes already know how to read - and in THIS order, which #282 had to fix: the tall-air feature
   used to run last and disqualified any room a floor feature had already stepped, so a deal could
   author no volume at all. Being first also means the ceiling feature and the floor features write
   different fields of the grid, which is why adding volume cannot move the occupancy gate.

     TALL ROOM    the largest rooms get CZ_TALL quanta of their own, which is the only way a column
                  can be looked UP in, and the mouths into them get it too: an open doorway draws no
                  face at all, so its lintel IS the ceiling you see through it, and a one-unit lintel
                  would hide a three-unit room from the corridor you entered it from.
     RAISED SIDE  every open cell on one side of the map sits a unit above the datum, so the altitude
                  difference is legible from the rooms that touch it. Room 0's cells stay down (the
                  spawn), and each stranded part of the side gets its own stair or ladder.
     SUNKEN ROOM  the room furthest from spawn drops a unit, with the bases of the walls around it
                  carried down with it - the cheapest "down there" a player can see. Its own cells take
                  their ceiling back to one unit, so a pit that lands in a room feature 1 made tall is
                  still a hole under a lip and not a shaft.

   Three rules this pass is written against, all of them already paid for:
   - NO draw from Math.random anywhere in here. The scatter pass downstream takes its places from
     that stream, and #90/#96 learned that a generator whose draw count moves makes every downstream
     measurement incomparable with the previous build. Every choice below is a property of the layout:
     a side ranked by area, a BFS distance, a scan order.
   - Every write is logged and reverted WHOLE when it costs a reachable cell its reach, so generation
     can never be the reason the occupancy gate fails (#152's rule, kept).
   - A SUNKEN cell's surrounding wall must have its base carried down with it, or that face spans from
     z0 = max(floor) = the datum to z1 = ceilAt(air) = the datum: span 0, a column the DDA stops at
     that draws nothing (the generator-fault family of #120). Raising needs no such carry - a raised
     cell's wall face already starts at the raised floor.
   Writes the grid only: genLevel calls linkBoundaries(), which derives the blocking bits (masked by
   VB_KEEP, so the authored ladder nibbles survive a relink) and the ceiling planes from it. */
/* #421 TWO UNITS, NOT ONE. A deck raised by a single unit puts its soffit one unit over the floor the
   eye is on, which is ceiling height: standing under it the player's head is in the slab's own volume and
   the underside reads as a low lid, not as somebody else's floor. Two units of headroom is the difference
   between "duck under" and "walk under and shoot over", so the raised side lifts to 8 quanta. The sunken
   side deliberately does NOT follow it: a pit's legibility is the lip seen from above, one unit is enough
   for that, and a 8-quantum hole needs its wall bases carried two units down plus a second link, which is
   a different feature with its own reachability risk. Keeping BAND_DOWN at one unit is also what keeps
   `alt`'s "off the datum is reachable up AND down" row about a pit rather than about this deck. */
const BAND_UP = 8;                                          // two units above the datum, in quanta
const BAND_DOWN = -4;                                       // one unit below it
/* #421 THE TWO RANGES THE ARRIVAL FRAME CAN SHOW, hoisted out of `authorVolume` so the AUTHORED plan can
   ask its own volume the same question with the same numbers (see `authoredBandCand`). The reach is what
   `surface`'s SEAT row scores within; the near range is how far a one-quantum underside still projects a
   readable band above the horizon. Values and meaning are exactly what `authorVolume` local-held. */
const SEAT_REACH_M = 12;
const SEAT_NEAR_M = 6;
const CZ_TALL = 12;                                         // three units of headroom; the gate is 2
const CZ_SPAWN_TALL = 16;                                   // 4 units: the rung the #15 M4 shape ladder
//   measured to fit the 16 ms raster gate at the arrival seat (+0.9 ms paired, N=8); CZ_TALL's 3 units
//   over the same cells cost +2.7 and do not, and 2 units cost +5.1 - see feature 1's note.
/* #548 THE ROOM'S OWN CEILING. Feature 1 handed CZ_TALL to the two or three largest rooms, which is why
   everywhere but those rooms the frame is a plain with a lid on it: a wall's screen height is its
   clearance over its distance, so a CZ_DEF = 4 wall at the distances these plans put one is a band above
   the eyeline and the other nine tenths of the frame is the two surfaces the player looks ALONG. CZ_ROOM
   gives that air to every room-shaped plan instead of the biggest few, at the rung the shape ladder
   already measured as the CHEAPEST tall ceiling (+0.9 at the arrival seat against CZ_TALL's +2.7, with the
   march counter falling as the ceiling rises - 460 -> 270 -> 46 quanta of 2/3/4 units): a taller ceiling
   costs less to solve than a short one, so the frame buys its walls with the term that is not expensive.
   Corridors, mouths, crawlways and ladder columns keep CZ_DEF - the complaint is about the rooms, and the
   tall/flat boundary is the term that costs milliseconds, so it stays where feature 1 already pays it. */
const CZ_ROOM = CZ_SPAWN_TALL;
/* #548 TAKE TWO - A LEVEL HAS MORE THAN ONE ROOM HEIGHT. CZ_ROOM gave EVERY room four units, which is
   the fix the issue asked for and also the thing it warned about: a dealt sector then authors exactly
   ONE room ceiling, repeated over a plan forty cells wide, so the roof is one continuous plane with no
   seam and no end anywhere in frame, and a six-cell room and a fifty-cell atrium wear the same lid.
   Height that is constant is not legible as height, and there is no second plane for the roof to end
   against - which is why the frame still reads as floor and roof with a band of wall between.
   So the room's air is a function of the ROOM: four units stays the room default, and a room whose
   plan is big enough to be the level's main space stands at CZ_ROOM_TALL. The ladder's height axis
   runs BACKWARDS (2 units +5.1, 3 +2.7, 4 +0.9, 6 -0.7 ms at the arrival seat, march counter falling
   in the same order), so a taller FLAT ceiling is the cheap end of this - what costs milliseconds is a
   tall/flat BOUNDARY, and the only new boundaries here are tall-room to taller-room, between two
   columns whose floors are equal. The `|| k === 0` clause is the guarantee the acceptance asks for -
   the largest qualifying room always takes the rung, so a deal can never author one single room
   height - and on the plans this generator deals (5..maxRoom-1 a side) it is also nearly always the
   same room the area test picks. Corridors, mouths, crawlways and ladder columns are untouched: the
   mouth setter stays pinned at CZ_ROOM so a big room's doorway does not become the expensive tall
   mouth (+8.2 ms for two cells, feature 1's table), and no floor, band or slab is written here.
   The ceiling LIGHT term keys on the plane, not on a room test (js/40_render.js CEILHI/CEILG, capped
   by the #369 vault rule), so the taller rung arrives as more lit roof per column, not as a darker
   one, and `surface`'s ROOF row is what says whether that is true. */
const CZ_ROOM_TALL = 24;                                    // six units: the rung above the room default
const ROOM_TALL_AREA = 56;                                  // open plan cells that make a room the level's main space
const LINK_STEPS = 40;                                      // link-or-give-back rounds per band, per pass
const STAIR_CELLS = 4;                                      // cells a 1-unit climb needs: 3 steps + 1
/* How many rooms get tall air on a map that does not need more: at least TWO, so a deal is never one
   filter term away from authoring no volume at all (the old rule was `rooms.length >= 8 ? 2 : 1` and
   rooms.length runs 4..7 on this generator, so every deal in the game had a single candidate). */
const TALL_WANT_MIN = 2;
/* #353's overlook pass: the minimum STEP (in floor quanta) that counts as "a band above it" - 2 quanta
   is the 0.50 m the acceptance row counts - how many pairs a level may grow, and how far apart they
   must sit (Chebyshev, in cells) so three pairs do not become one continuous canyon. */
const OVERLOOK_STEP_Q = 2, OVERLOOK_MAX = 3, OVERLOOK_SPACING = 5;
const OVERLOOK_STEP_MAX = 4;               // #421: one unit - the tallest riser the pair's shot geometry states
const PIT_W = 5, PIT_H = 4, PIT_MIN = 6;                    // sunken cells: see feature 2's budget note
/* #284's rect pass. LOWER bound: the coverage top-up below serves a band only from MIN_BAND = 8
   reachable cells, and a hole it refuses to put a lamp on is a DARK pit floor - which is alt's "a pit
   reads lit, not blown" row, FAILed at 1 of 229 cells on the first version of this code, where a 3x2
   rect was legal. UPPER bound: feature 2's note prices a sunken block at ~+5 ms of a 16 ms frame, so a
   hole that exists only because a bigger one was impossible stays small - the deal keeps the DOWN and
   does not buy the frame cost of a full-size pit on top of it. */
const PIT_RECT_MIN = 8, PIT_RECT_MAX = 12;
const DIG_BUDGET = 12;                                // linkBand calls the #284 rect hunt may spend

function authorVolume(cell, N, rooms, fz, vb, feat, cz, atSeat) {
  const open = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && cell[y * N + x] === 0;
  const roomAt = (x, y) => {
    for (const r of rooms) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r;
    return null;
  };
  const spawnR = rooms[0], start = spawnR.cy * N + spawnR.cx;
  const inSpawn = (x, y) => x >= spawnR.x && x < spawnR.x + spawnR.w && y >= spawnR.y && y < spawnR.y + spawnR.h;
  const reach = () => bfsReach(cell, fz, N, start, vb, feat);
  const lost = (d0, d) => { let n = 0; for (let i = 0; i < N * N; i++) if (d0[i] >= 0 && d[i] < 0) n++; return n; };

  // The undo log is a stack with checkpoints: a feature is made of attempts, and an attempt that
  // does not help must rewind without taking the band write with it.
  const log = [];
  const mark = i => { log.push([i, fz[i], feat[i], vb[i], cz[i]]); return i; };
  const cut = () => log.length;
  const rewind = n => { while (log.length > n) { const u = log.pop(); fz[u[0]] = u[1]; feat[u[0]] = u[2]; vb[u[0]] = u[3]; cz[u[0]] = u[4]; } };
  const keeps = d0 => lost(d0, reach()) === 0;

  /* tools/smoke.js V14/V15 aim a shot down the FIRST straight 8-cell run whose first cell answers
     floorAt 0 - their own scan, their own pick - and both pokes are RELATIVE (three quanta up, one
     quantum down per cell), so that lane has to stay on the datum eight cells deep or the row
     measures a staircase it did not build. Reserve exactly those cells here rather than discovering
     it in the VERT lane: the reservation costs a band eight cells, not a level its volume. */
  const flat = new Uint8Array(N * N);
  for (let y = 2, got = false; y < N - 2 && !got; y++) for (let x = 2; x < N - 9 && !got; x++) {
    let n = 0;
    for (let k = 0; k < 8; k++) if (open(x + k, y)) n++;
    if (n !== 8 || fz[y * N + x] !== 0) continue;
    for (let k = 0; k < 8; k++) flat[y * N + x + k] = 1;
    got = true;
  }

  /* Crossings of a selected region with a cell that is still on the datum, in scan order: each one is
     a mouth a link can be authored at. `sel` is authoritative - a mouth whose region side was never
     raised is not a link into the band. */
  const mouthsOf = sel => {
    const out = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      if (!sel[i] || cell[i] || fz[i] === 0) continue;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRX[d], ny = y + DIRY[d];
        if (!open(nx, ny)) continue;
        const j = ny * N + nx;
        if (sel[j] || fz[j] !== 0 || flat[j]) continue;
        out.push([i, d]);
      }
    }
    return out;
  };
  /* Author one link at mouth (mi, direction md), `band` quanta being the region's floor. The four
     cells going away from the region must be open and on the datum; the first three become the steps
     (each one quantum from the last, so the auto-step in js/30_entities.js:376 is the only lift in
     the level and the fourth cell is the flat landing the row solver needs) and the fourth stays
     put. A run shorter than that takes a ladder instead: a shaft tall enough that the climb tops out
     above the band, flagged on BOTH nibbles of the crossing - the pair linkBoundaries refuses to
     block and the pair linkedClimb reads, so a nibble on one side alone is a climb you can fall into
     but not out of. */
  /* `noSpawn` is #421's arrival-room rule for the LINK, not just for the band. `maskOf` and the candidate
     ranking already refuse the arrival room's cells, so the DECK never covers the seat's own floor - but
     the stair run this function writes starts on the datum side of a mouth and can walk straight through
     those same cells, and a tread there steps the floor the player wakes on. `vert`'s control row caught
     it at level 0, cell 1,1: with the ladder flag cleared, the up key still raised the player a whole
     metre, which is a deck floor, not a quantum - the room's floor had become a staircase. Refusing the
     cell here costs that mouth its run, so the link moves to the NEXT mouth, then to a ladder, and where
     the band then takes no link at all `pickBand` hands the whole candidate back. The flag is passed only
     by the near-seat preference below, so every deal that never takes the near pick links exactly as it
     did before. */
  const linkAt = (sel, band, mi, md, ladder, noSpawn) => {
    const mx = mi % N, my = (mi / N) | 0, line = [];
    /* The MOUTH is a datum cell, and it carries a nibble of its own when the link ends up a ladder (the
       pair `linkBoundaries` refuses to block, kept across a relink by VB_KEEP). A mouth inside the arrival
       room would therefore flag the room's own floor as a climb even with `feat` cleared - which is what
       `vert`'s control row reads: with no ladder flag on the cell the up key still raised the player to
       the underside of the deck. `onLadder` reads those nibbles, so the refusal has to name the mouth as
       well as the run. */
    if (noSpawn && inSpawn(mx, my)) return false;
    /* #421: the run is sized for the CLIMB, not for a one-unit climb. `STAIR_CELLS` is 4 because a unit
       needs 3 treads + a landing; ask the same four cells to carry two units and the last tread sits
       1.25 m over the walker's cell, the crossing rules refuse it, the pocket stays unreachable, and
       `linkBand`'s give-back erases the whole raised band before the ladder pass is ever consulted
       (measured at main 00cbd04: bands {0:389,1:160} -> {0:566,0.25:1}, step faces 51 -> 0). One cell
       per quantum is what the auto-step in js/30_entities.js accepts, so the run is max(STAIR_CELLS,|band|). */
    const run = Math.max(STAIR_CELLS, Math.abs(band));
    for (let k = 1; k <= run; k++) {
      const x = mx + DIRX[md] * k, y = my + DIRY[md] * k;
      if (!open(x, y) || sel[y * N + x] || fz[y * N + x] !== 0 || flat[y * N + x]) break;
      if (noSpawn && inSpawn(x, y)) break;              // the arrival room's floor is not a stair tread
      line.push(y * N + x);
    }
    const up = band > 0 ? 1 : -1;
    if (line.length >= run) {
      for (let k = 0; k < run - 1; k++) { const i = mark(line[k]); fz[i] = band - up * (k + 1); feat[i] = FEAT_STAIR; }
      return true;
    }
    if (!line.length || !ladder) return false;
    const i = mark(line[0]);
    feat[i] = FEAT_LADDER; cz[i] = Math.max(cz[i], Math.abs(band) + 2);   // never take tall air back down
    vb[i] |= VB_LADDER << ((md ^ 2) << 2);
    vb[mi] |= VB_LADDER << (md << 2);
    return true;
  };
  /* Links, only where the band strands something. The anchor for choosing a mouth is the first
     stranded cell in scan order, so the stair goes where a player is already walking; the pass order
     is stair-then-ladder for the reason #152 states - alt's staircase row and smoke V19 must be a
     property of the layout, not of candidate order. A link that does not reduce the stranded count
     is rewound, which is what stops six stairs being authored where one does the job. */
  const linkBand = (sel, band, d0, ladder, noSpawn) => {
    const passes = ladder ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      for (let step = 0; step < LINK_STEPS; step++) {
        const d = reach();
        let want = -1;
        for (let i = 0; i < N * N; i++) if (d0[i] >= 0 && d[i] < 0) { want = i; break; }
        if (want < 0) return true;
        const wx = want % N, wy = (want / N) | 0;
        const mouths = mouthsOf(sel).sort((a, b) => {
          const da = Math.abs(a[0] % N - wx) + Math.abs(((a[0] / N) | 0) - wy);
          const db = Math.abs(b[0] % N - wx) + Math.abs(((b[0] / N) | 0) - wy);
          return da - db || a[0] - b[0] || a[1] - b[1];
        });
        let moved = false;
        for (const m of mouths) {
          const cp = cut();
          if (!linkAt(sel, band, m[0], m[1], ladder && pass === 1, noSpawn) || !keeps(d0)) { rewind(cp); continue; }
          if (lost(d0, reach()) === lost(d0, d)) { rewind(cp); continue; }
          moved = true; break;
        }
        if (!moved) {
          /* #421: a pocket is handed back only once BOTH passes have failed on it. The stair pass used to
             give up here, so on a two-unit band - where no four-cell run is long enough - every pocket was
             erased before pass 1's ladder was ever offered, and the feature vanished whole. On a one-unit
             band this is a no-op: whatever the stair links, pass 0 already linked. */
          if (pass + 1 < passes) break;
          /* This pocket of the band takes no link - a mouth whose run is 3 cells, a component that
             touches the datum only through a diagonal. Hand the pocket back to the datum and keep
             the rest of the band: losing one corner's altitude is a smaller lie than losing the
             feature, and a cell that goes back to the datum cannot strand anything, since that is
             where it already is. */
          const d2 = reach();
          let gave = 0;
          for (let i = 0; i < N * N; i++) {
            if (!sel[i] || d0[i] < 0 || d2[i] >= 0) continue;
            sel[i] = 0; mark(i); fz[i] = 0; feat[i] = FEAT_NONE; gave++;
          }
          if (!gave) return false;
        }
      }
    }
    return lost(d0, reach()) === 0;
  };

  const d0 = reach();
  const authored = [];
  overlookPairs = [];                       // #353: the retry loop above must not inherit the last attempt
  grownDeck = [];                           // #709: same reason - the give-back pass reads the shipped attempt

  /* ---- feature 1: rooms you can stand up in ------------------------------
     FIRST, before any floor has been stepped - and that ordering is the #282 fix. TALL ROOM used to run
     LAST and required the WHOLE room to sit on one floor; the raised band and the pit had already
     stepped floors through these rooms by then, so the binding term of the candidate filter was
     uniformity, not size, and a deal could find no candidate at all. Measured on 17e83ba across SEED
     1..12 x 3 levels (tools/view.js volume, BOOT=1): 33 deals authored volume and 3 authored NONE -
     SEED 2 levels 0 and 2, SEED 7 level 2 - with big rooms in the maps that authored nothing (SEED 7 L0
     dims 9x5,7x6,6x6,5x5), and `keeps(d0)` true on every deal that chose a room, so the filter, not the
     occupancy gate, was what came back empty. `SEED=7 node tools/view.js alt` prints
     "0 open column(s) ... tallest 1.00" and exits 1 on exactly that deal.
     Run first, every room is uniform by construction, so the filter cannot come back empty, and the tall
     air lands on WHOLE rooms instead of on whatever uniform sliver a staircase left behind. The
     uniformity test stays as a guard (tall air across two bands would make the mouth rule below author a
     half-open doorway), but it no longer chooses the rooms.

     MORE THAN ONE CANDIDATE, because one shot at one room is one way to author nothing: the two largest
     rooms, three on a map of eight or more (TALL_WANT_MIN), where the rule was `rooms.length >= 8 ? 2 : 1`
     and rooms.length runs 4..7 - so every deal in the game had exactly one candidate.

     AND NOT ROOM 0 - measured, not assumed (#282's second half is therefore NOT closed here). The
     arrival row aims one quantum under the target's own ceiling plane, so the ray must climb over the
     ceiling of whatever room the seat stands in: with a flat spawn room it crosses that 1-unit plane
     about a fifth of the way to the target and dies there, which is why the recorded baseline is
     0 of 86/45/100 columns seen from the seat (nearest cast stopping on a CEILING 7..12 m away).
     Giving the spawn room tall air does move that row to green on every deal - and costs the frame more
     than the raster budget has left. Measured with tools/smoke.js' own batches (SEED 12345, L0, spawn
     pose, 601x338, load average ~2.4), median ms/frame against 12.30 for this commit's parent:
       spawn room tall, 2 cells of tall mouth            20.5 ms   (+8.2)  arrival 0 blind deals
       spawn room tall, mouths only, CZ_TALL 8 (2 units)  23.4 ms  (+11.1) arrival 0 blind deals
       tall air hugging the spawn room, 6 cells of run    21.3 ms   (+9.0)  arrival 2 blind deals
       one doorway's run of 6 tall corridor cells         18.3 ms   (+6.0)  arrival 25 blind deals
       EVERY open cell at two units (no boundary at all)  17.4 ms   (+5.1)  the floor this costs
     so the +5 ms is the ceiling distance itself and the rest is the tall/flat boundary feeding the
     deferred pixel body (the same mechanism as the sunken block's +42 ms note above); 16 ms is the
     gate. The shapes that buy arrival were tried and are not in this file. What IS here - the ordering,
     the pillar fix, two candidates instead of one - authors volume in every deal for no frame cost at
     all (12.35 ms), and the row that asks for arrival stays a reported debt until the ground pass can
     afford a taller ceiling: see tools/view.js volume's arrival row and alt's krow. */
  const tallWant = rooms.length >= 8 ? 3 : TALL_WANT_MIN;
  /* The room's ONE floor, or null if it does not have one. Two ways a room is not one room: a floor
     feature stepped part of it (a straddling room is two bands at once, and the mouth rule below would
     author a half-open doorway), and a pillar inside it - which is NOT a reason to refuse the room its
     ceiling, because the wall pass paints the pillar under the tall air like any other column. The old
     filter answered `!open(x,y)` with "not a candidate", and pillars only ever appear in rooms of 8x8
     or more, so that term is why the spawn room still had a one-unit ceiling on ~30% of deals: the
     arrival row stayed at 0 while the volume row went green. */
  const roomFloor = r => {
    let f = null;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (cell[y * N + x]) continue;                        // a pillar in a room is still in that room
      const q = fz[y * N + x];
      if (f === null) f = q; else if (q !== f) return null;
    }
    return f;
  };
  /* #548: the pass runs over EVERY room that has a plan worth calling a room, not over the largest two
     or three, and it gives them CZ_ROOM rather than CZ_TALL. Two separate knobs live here and they are
     deliberately not the same list:
       OWN CELLS   every qualifying room, at CZ_ROOM. Tall AREA is the cheap axis - the ladder priced the
                   whole 54-cell spawn room at +2.7 at 3 units and +0.9 at 4, and 12 cells at +3.1 - so
                   covering five rooms instead of two buys plan, not milliseconds.
       MOUTHS      the FIRST tallWant rooms only, still at CZ_TALL. A tall mouth is the expensive axis
                   (+8.2 ms for two cells), and the boundary it moves is the term the ladder blames for
                   everything above the +5.1 that a taller ceiling costs on its own. So the doorway run
                   stays rationed to the rooms it was rationed to; a room behind an unlifted mouth reads
                   through a soffit, which is a room seen through a doorway and not a plain with a lid.
     The spawn room is excluded here and served by the spawnAtrium pass below at the same height, so the
     room the player wakes in and the rooms he walks into are the same volume. */
  const tallRooms = [];
  for (const [k, r] of rooms.filter(r => r !== spawnR && r.w >= 5 && r.h >= 5 && roomFloor(r) !== null)
                            .sort((a, b) => b.w * b.h - a.w * a.h || a.cx - b.cx || a.cy - b.cy).entries()) {
    tallRooms.push([r, roomFloor(r), k < tallWant,
                    (r.w * r.h >= ROOM_TALL_AREA || k === 0) ? CZ_ROOM_TALL : CZ_ROOM]);
  }
  for (const [r, f, mouth, hgt] of tallRooms) {
    const cp = cut();
    const set = i => { mark(i); cz[i] = hgt; };
    const setMouth = i => { mark(i); cz[i] = CZ_ROOM; };   // mouths keep what they had (#548 take two)
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!cell[y * N + x]) set(y * N + x);
    if (mouth) for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
      if (!open(x, y) || fz[y * N + x] !== f || roomAt(x, y) !== null) continue;   // corridor cells only
      const i = y * N + x;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRX[d], ny = y + DIRY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx;
        if (!cell[j] && fz[j] === f && roomAt(nx, ny) === r) { if (cz[i] !== CZ_TALL) setMouth(i); break; }
      }
    }
    if (keeps(d0)) authored.push('tallRoom'); else rewind(cp);
  }

  /* ---- the SPAWN ROOM's own ceiling: volume the seat can look up into on arrival --------
     Feature 1 deliberately skips room 0, and that exclusion is why `volume`'s arrival row is blind on
     every deal: from a seat under a one-unit ceiling the ray to any tall column crosses that plane a
     fifth of the way out and dies on it (control's own nearest blocked cast stops on a CEILING 8 m
     away). Giving the spawn room its own air is therefore the smallest shape that answers the row -
     and the shape ladder priced its two axes at the arrival seat, paired A/B/A against these bytes:
     the number of tall CELLS barely moves the frame (12 cells +3.1 ms, the whole 54-cell room +2.7),
     the ceiling's HEIGHT moves it the other way (2 units +5.1, 3 units +2.7, 4 units +0.9, 6 units
     -0.7, with the march counter falling in the same order 609 -> 460 -> 270 -> 46). So this authors
     CZ_SPAWN_TALL over the room's OWN cells: tall mouths measured worse (+8.2 for two cells of tall
     mouth in feature 1's table) for no arrival gain, and a smaller disc than the room buys nothing at
     CZ_TALL while costing more boundary. roomFloor's #283 rule is the same test here: a pillar is not
     a second band, but a spawn room a floor feature stepped keeps its one-unit ceiling rather than
     authoring a half-open room. `bfsReach` reads fz/vb/feat and never cz, so this cannot cost the
     occupancy gate a cell, and it writes no floor, so the flat 8-cell lane V14/V15 aim down is
     untouched. */
  {
    const cp = cut();
    const f = roomFloor(spawnR);
    if (f !== null) {
      for (let y = spawnR.y; y < spawnR.y + spawnR.h; y++) for (let x = spawnR.x; x < spawnR.x + spawnR.w; x++) {
        const i = y * N + x;
        if (!cell[i] && cz[i] < CZ_SPAWN_TALL) { mark(i); cz[i] = CZ_SPAWN_TALL; }
      }
      if (keeps(d0)) authored.push('spawnAtrium'); else rewind(cp);
    }
  }

  /* ---- feature 2: a QUADRANT or SIDE of the level stands a unit up --------
     Eight candidate regions - the four quadrants first, then the four half-planes. A quadrant goes
     first because it leaves three quarters flat for the pit, the tall rooms, the exit and the flat
     lane the VERT lane aims its gun down, and its seam is no longer than a half-plane's: two
     half-lines against one full one. Ranked within each group by the cells it owns, so the plateau is
     the bigger piece of the floorplan and the altitude difference is legible from the rooms that touch
     it. Room 0's cells never join the region: the spawn has to stay on the datum.

     #421 HALF TWO - THE SEAM HAS TO REACH THE ROOM YOU WAKE IN. Cells-owned alone drops the plateau
     wherever the quadrant boundary happens to fall, which on most deals is the far side of the map, and
     then no heading can look at a storey 30 m away: `surface`'s SEAT census counts the columns inside
     the ARRIVAL frame's own reach (12 m, where `visAt` still delivers 44 % of a surface) that have a
     floor over their head, and it reads 19 and 28 on ARCHIVE/RING but 0 on ABATOIR CORE - a level with
     volume and a player who can never see it, which is #353's adjacency gap rather than a shading gap
     (three underside/lighting terms have already moved zero pixels of that frame).
     So this is a FALLBACK, not a re-rank, and that difference is a measurement and not a preference:
     cycle 8 ordered the eight candidates by nearness outright and the in-reach count went BACKWARDS
     (ARCHIVE 19 -> 1, RING 28 -> 0), because a near-but-thin band covers less of the seat's reach than
     the big quadrant the shipped order picks. The shipped order therefore runs first and is KEPT
     whenever its band leaves at least one column in reach of the seat under a deck - those deals stay
     byte for byte what they were. Only a deal that would put nothing at all over the entry room re-tries
     the same eight candidates, same >= 8-cell filter, same legality (`linkBand`'s reachability pass is
     untouched), ranked by how much of that reach they cover. A fallback that finds no legal band puts
     the shipped one back: this term can change WHICH plateau rises, never WHETHER the level has one,
     and it authors no new geometry rule and no new paint. */
  const SEAT_REACH = SEAT_REACH_M;        // metres = cells: the reach `surface`'s SEAT row scores within
  /* The range a one-quantum underside can still project into. A BAND_UP deck puts its soffit one unit over
     the datum, so the band it throws above the horizon is (underside - eye) / distance: at 12 m that is a
     couple of rows, at 4 m it is thousands. `surface`'s SEAT-RANGE row calls the same horizon SEATNEAR and
     measures it from the frame; this is the authoring side asking the same question of the candidate set. */
  const SEAT_NEAR = SEAT_NEAR_M;
  const N2 = N >> 1;
  const rects = [];
  for (const q of [[0, 0], [1, 0], [0, 1], [1, 1]]) rects.push({
    tag: 'q' + (q[0] + q[1] * 2), quad: 1, x0: q[0] ? N2 : 1, x1: q[0] ? N - 2 : N2 - 1,
    y0: q[1] ? N2 : 1, y1: q[1] ? N - 2 : N2 - 1 });
  for (const h of [[1, 0], [0, 0], [0, 1], [1, 1]]) rects.push({
    tag: 'h' + (h[0] + h[1] * 2), quad: 0, x0: h[0] ? N2 : 1, x1: N - 2, y0: h[1] ? N2 : 1, y1: N - 2 });
  /* #353 THE NINTH REGION - A SEAM AT THE ARRIVAL ROOM'S OWN NEIGHBOURHOOD. The eight above are four
     quadrants and four half-planes, so every seam this feature can author is a line through the MAP
     CENTRE, and `surface`'s SEAT-PLACE prints `best 0 near` for all eight on ABATOIR CORE: a seat deep
     in a quadrant has no candidate that can stand a deck inside the 6 m a one-quantum soffit needs, at
     ANY ranking - which is why two rounds of re-ranking that candidate set moved zero census pixels.
     This region is the same shape (a rect, same `maskOf`, same >= 8-cell floor, same `linkBand` proof,
     same `noSpawn` stair rule, no dice drawn) with ONE difference: its two edges are anchored on the
     SPAWN RECT, `SEAT_SEAM` cells off its outer faces and always on the map-interior side, so the deck
     it raises starts beside the arrival room instead of across the map from it. Interior-side matters:
     a region that swallowed the spawn rect would leave the arrival room as a pit ringed by a 2 m deck
     with no mouth outside the room to link from (#421's arrival-floor rule), and `pickBand` would hand
     it back - which it still does if it cannot link here.
     It is LAST in the shipped order (`last: 1` sorts after both groups and is 0 for the eight, so the
     eight keep their exact order) and it is only ever CHOSEN by the near/reach fallback below, so a
     deal whose shipped band already puts a column inside 6 m - ARCHIVE, RING - never spends it and
     stays byte for byte what it was. `surface`'s SEAT-PLACE row scores it beside the eight. */
  const SEAT_SEAM = 2;                      // cells between the region's edge and the spawn rect's faces
  /* THE FOOTPRINT CAP. A candidate here does not ADD a plateau, it takes one's place, so its area is
     load-bearing and both extremes have been measured on the graded deal: with the far edges at the map's
     own edges the region is a slab over most of a 36-cell map and the dealt census doubles (315 cells off
     datum -> 666, step faces 64 -> 84, with the dark-ground and glow rows red beside it); capped to a
     4-cell shelf it UNDER-fills (58 cells off datum, largest walkable patch 32 against a floor of 138).
     So the span is the one the `h*` rects already take - half the map - which is the footprint of the
     candidate this one replaces, measured from the seam rather than from the map centre. */
  const SEAT_SPAN = N >> 1;
  if (seatRegionEnabled()) {
    const ex = spawnR.cx >= N2, ey = spawnR.cy >= N2;
    const xNear = ex ? Math.max(1, spawnR.x - 1 - SEAT_SEAM)
      : Math.min(N - 2, spawnR.x + spawnR.w + SEAT_SEAM);
    const yNear = ey ? Math.max(1, spawnR.cy - 1 - SEAT_SEAM)
      : Math.min(N - 2, spawnR.y + spawnR.h + SEAT_SEAM);
    rects.push({
      tag: 'r' + ((ex ? 1 : 0) + (ey ? 2 : 0)), quad: 0, last: 1,
      x0: ex ? Math.max(1, xNear - SEAT_SPAN) : xNear,
      x1: ex ? xNear : Math.min(N - 2, xNear + SEAT_SPAN),
      y0: ey ? Math.max(1, yNear - SEAT_SPAN) : yNear,
      y1: ey ? yNear : Math.min(N - 2, yNear + SEAT_SPAN) });
  }
  /* The region a candidate WOULD raise, as a mask and with no other write: the reach census below has
     to ask that question of all eight candidates before any of them is committed, and the only honest
     way to ask it is to build exactly the mask the committed pass builds. */
  const maskOf = r => {
    const sel = new Uint8Array(N * N);
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      const i = y * N + x;
      if (cell[i] || fz[i] !== 0 || flat[i] || inSpawn(x, y)) continue;
      sel[i] = 1;
    }
    return sel;
  };
  /* Columns this band would stand a DECK over, inside the reach the arrival frame can show. It is the
     predicate `buildCeilSlab` sets bit 0 with - a column whose own ceiling a raised 4-neighbour's floor
     reaches - read off the mask because the band is not authored yet, and over the spawn room's own
     cells too: they are the floor the player is standing on, the band may not cover them but it CAN
     overhang them, which is the whole point. Derived off heights and clearance only, so it cannot
     disturb `vb`/`steps`, and it reads nothing the movement code writes.
     THE SECOND ARGUMENT IS THE MEASURE, NOT A LABEL. Review of `27a43ba` found the first version of this
     function taking one parameter while the placement record called `overSeat(m, SEAT_NEAR)`: both loop
     bounds read `SEAT_REACH`, so `near` was the reach count copied and every candidate printed `X/X`. A
     range argument that the bounds ignore is the same bug as a format string with no argument. The default
     is `SEAT_REACH`, which is what the two ranking call sites want and what they got before. */
  const overSeat = (sel, range) => {
    const RR = range === undefined ? SEAT_REACH : range;
    let n = 0;
    for (let y = Math.max(1, spawnR.cy - RR); y <= Math.min(N - 2, spawnR.cy + RR); y++)
      for (let x = Math.max(1, spawnR.cx - RR); x <= Math.min(N - 2, spawnR.cx + RR); x++) {
        const i = y * N + x;
        if (sel[i] || cell[i]) continue;                       // no air, or THIS band is under its feet
        const own = fz[i] * ZQ + Math.max(ZQ, cz[i] * ZQ);
        for (let d = 0; d < 4; d++) {
          const nx = x + DIRX[d], ny = y + DIRY[d];
          if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
          const j = ny * N + nx;
          if ((sel[j] ? BAND_UP : fz[j]) * ZQ >= own - 1e-9) { n++; break; }
        }
      }
    return n;
  };
  const ranked = rects.map(r => {
    let n = 0;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      const i = y * N + x;
      if (!cell[i] && fz[i] === 0 && !flat[i] && !inSpawn(x, y)) n++;
    }
    return { r, n };
  }).sort((a, b) => b.r.quad - a.r.quad || (a.r.last | 0) - (b.r.last | 0) || b.n - a.n ||
    a.r.tag.localeCompare(b.r.tag));
  const cpBand = cut();                               // all of feature 2, for the fallback's undo
  let bandTag = null;
  /* `noSpawn` goes to `linkAt` through `linkBand`: the near-seat preference is the only caller that asks
     for it, so a band placed for the ARRIVAL sector buys its link without spending the arrival room's own
     cells as stair treads (#421, `vert`'s control row). Every other call links exactly as it did. */
  const pickBand = (list, noSpawn) => {
    for (const cand of list) {
      if (cand.n < 8) continue;                       // fewer than 8 cells is not a band, it is a corner
      const cp = cut(), sel = maskOf(cand.r);
      for (let i = 0; i < sel.length; i++) if (sel[i]) { mark(i); fz[i] = BAND_UP; }
      // No wall write here on purpose: a wall between the band and the datum must stay at the datum,
      // or the face it shows the flat side starts above that side's ceiling plane and draws nothing.
      // Bases are carried down once, at the end, where both directions of the fault are one rule.
      if (linkBand(sel, BAND_UP, d0, true, noSpawn)) { bandTag = cand.r.tag; return sel; }
      rewind(cp);
    }
    return null;
  };
  let selBand = pickBand(ranked);
  /* #421 WHAT THE CANDIDATE SET COULD HAVE PUT NEAR THE SEAT, on the record (#421, cycle 17). The eight
     candidates are four quadrants and four half-planes, so every seam this feature can author is a line
     through the MAP CENTRE: a seat in a corner or deep in a quadrant can never have a deck near it, at any
     ranking, and `SEAT-RANGE`'s "nearest 12.0 m" cannot tell that case apart from one where a different
     rect would have put a flagged column inside the 6 m a one-quantum soffit needs to project. The table
     below scores all eight on the grid feature 2 has not touched and hands it to `surface`'s SEAT-PLACE
     row. It reads heights and clearance only, writes no geometry, and sets no `vb`/`steps` bit, so every
     frame after it is the frame it was before; `bandCand` is a plain record, not an input to anything. */
  bandCand = rects.map(r => {
    const m = maskOf(r), c = { tag: r.tag, n: 0, reach: 0, near: 0 };
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++)
      if (!cell[y * N + x] && fz[y * N + x] === 0 && !flat[y * N + x] && !inSpawn(x, y)) c.n++;
    c.reach = overSeat(m); c.near = overSeat(m, SEAT_NEAR);
    return c;
  });
  /* WHICH GAP THIS PREFERENCE IS FOR (#421, cycle 18). It used to ask the question at 12 m:
     `overSeat(selBand) === 0`, whose default range is `SEAT_REACH`. A deal with a band ANYWHERE inside
     12 m therefore never consulted the preference at all, and ARCHIVE SUBLEVEL's dealt seat is exactly
     that deal: `SEAT-PLACE` scores all eight candidates on the untouched grid and reads `best 12 near /
     26 in reach`, while `SEAT-RANGE` reads the BUILT grid at `21 in reach, 0 within 6 m, nearest 7.1 m`,
     633 underside pixels. The band is near enough to count and too far to SEE - a one-quantum soffit at
     7 m projects a couple of rows above the horizon. So the trigger is now the range an UNDERSIDE is
     legible at, `SEAT_NEAR`, with the 12 m question kept as the second, weaker one: a deal whose band is
     not even in reach still gets the reach-ranked retry it got before. That ordering is what makes this a
     trigger change and not a re-rank of everything. Where the shipped band already puts a column inside
     6 m (RING TRANSPORT: 4 at 5.0 m) `near > 0` implies `reach > 0`, both tests are skipped, and the level
     is byte-identical to what it was; THE STACK is authored, so no pass here runs on it at all. Where NO
     candidate can author a near column (ABATOIR CORE: all eight regions read 0 near, their seams are map
     centre lines) the near ranking has nothing to offer, the reach ranking runs exactly as it did, and
     that level is byte-identical too. Only a deal like ARCHIVE's - near possible, never tried - moves.
     Still a preference and never a veto: a near-ranked candidate that will not link hands the band back
     and the shipped pick goes in. No dice are drawn, no threshold, window, reach or bound moves, and the
     shape authored is still one of the same eight rects. */
  const nearDelivered = atSeat && selBand ? overSeat(selBand, SEAT_NEAR) : -1;
  const reachDelivered = selBand ? overSeat(selBand) : 0;      // BOTH read the committed band, before the rewind
  if (selBand && (nearDelivered === 0 || reachDelivered === 0)) {
    /* Score the candidates on the grid feature 2 did NOT touch. `maskOf` skips any cell whose `fz` is
       nonzero, so scoring while the shipped pick is still committed measures each candidate with the
       shipped band's cells punched out of it - and `pickBand`, after the rewind below, then commits the
       FULL rect. Measured on the variant that inherited that mismatch: ARCHIVE SUBLEVEL lost 1545 soffit
       px (2384 -> 859) and ABATOIR CORE's deck left the arrival reach altogether (14 in-reach columns ->
       0), which turned its vacuity FAIL into an ok reporting a WORSE deal. On the four dealt seats the
     fallback never fires, so this rewind changes no pixel there; it makes the fallback honest where it
     does. */
    rewind(cpBand);
    /* CENTRE-LINE FIRST, ALWAYS. A candidate here REPLACES the plateau rather than adding to one, so the
       ninth region is offered ONLY where the eight centre-line seams offer nothing at all at the range
       being asked - which is the gap it was authored for, and the one `SEAT-PLACE` prints as "its seams
       are centre lines, so this is PLACEMENT". Where any centre-line rect can deliver, the shipped
       candidate set runs exactly as it did before this region existed, so ARCHIVE and RING keep their
       bytes on EVERY roll and not just the dealt one. The first version of this region scored all nine
       together and cost RING TRANSPORT its recorded `exposure` medians and spawn pair on the rolls where
       its centre-line band happened to deliver no near column: a region bought for one sector's empty
       reach must not re-deal another sector's arrival frame. */
    const rankBy = range => {
      const scored = ranked.map(c => ({ c, v: overSeat(maskOf(c.r), range) })).filter(o => o.v > 0);
      const centre = scored.filter(o => !o.c.r.last);
      return (centre.length ? centre : scored)
        .sort((a, b) => b.v - a.v || b.c.r.quad - a.c.r.quad || b.c.n - a.c.n ||
          a.c.r.tag.localeCompare(b.c.r.tag));
    };
    /* One list, and the near one wins wherever it has a candidate, because that is the term the eye can
       read. A near-ranked list is built ONLY for a band that delivered no near column, so a deal that
       already stands a deck inside 6 m never reaches this line at all. Where NO candidate can author a near
       column the weaker question runs - but only for a band that also delivered nothing in reach, which is
       the case main ran: asking it of a band that is in reach would swap that band for another one, and on
       the graded deal that is ABATOIR CORE, whose deck left the arrival reach altogether (14 in-reach
       columns -> 0) the one time this was tried. */
    /* ONE question at a time, and the near one first, because that is the term the eye can read. A
       near-ranked list is built ONLY for a band that delivered no near column, so a deal that already
       stands a deck inside 6 m never reaches this line at all. The near pick is then VERIFIED on the grid
       it just wrote: `rankBy` scores the FULL rect, whereas the candidate table `surface`'s SEAT-PLACE
       prints is scored with the shipped band still committed, so a rect can predict near columns it cannot
       deliver - ABATOIR CORE does exactly that, and the first version of this trigger swapped its deck out
       for one that painted nothing over the arrival room (14 in-reach columns -> 0, its VERT staircase
       gone, its frame record red). A near pick that delivers none is therefore handed back, the weaker
       12 m question runs for a band that is not even in reach - the case main ran - and failing both the
       shipped pick goes back in. A preference, never a veto, and now a preference that has to show the
       column it was bought for. */
    const tries = [];
    if (nearDelivered === 0) tries.push({ list: rankBy(SEAT_NEAR), tag: '+near', near: true });
    if (reachDelivered === 0) tries.push({ list: rankBy(), tag: '+seat', near: false });
    let moved = false;
    for (const t of tries) {
      if (!t.list.length) continue;
      const sel2 = pickBand(t.list.map(o => o.c), t.near);
      if (sel2 && (!t.near || overSeat(sel2, SEAT_NEAR) > 0)) {
        selBand = sel2;                 // feature 2b grows the DECK that is actually committed
        bandTag += t.tag; moved = true; break;
      }
      rewind(cpBand);
    }
    if (!moved) { rewind(cpBand); pickBand(ranked); }   // keep the shipped band exactly as it was
  }
  if (bandTag) authored.push('raisedSide:' + bandTag);
  else rewind(cpBand);

  /* ---- feature 2b (#421): the deck has to GROW toward the room you wake IN --
     Feature 2 can only CHOOSE among eight quadrants and half-planes, and on a 26- to 36-cell map every one
     of them puts its seam on a half-map line, so the plateau is never near: `surface`'s SEAT-RANGE reads
     `0 within 6 m, nearest 9.2 / 6.4 / 12.0 m` on the three generated sectors at 69f6f54, while THE STACK -
     authored, so no generator pass runs - reads 4 columns at 3.6 m. Two shapes were tried here before this
     one and both moved exactly zero census pixels, which is why the deck is GROWN rather than placed:
       * the cells touching the arrival hall's own air. A deck reads as a DECK over a column only where its
         floor reaches that column's own ceiling - `ceilAt` takes a neighbour's floor only where it is
         HIGHER and `buildCeilSlab` flags on the same inequality - and the arrival hall is a tall atrium, so
         one band against CZ_ROOM air stands inside the ceiling thickness: 22-31 cells authored on every
         graded deal, no slab, no riser face, every SEAT row byte-identical to main.
       * the cells touching low-clearance air near the seat, carried up by `linkBand`. Every one of them was
         handed back: an unlinked pocket is stranded, `linkBand`'s give-back returns it to the datum and the
         call reports success having linked nothing (`link=true`, 0 of 24 cells still raised, four deals).
         It cannot be linked because the only four-cell run that reaches such a mouth crosses the arrival
         room, and the arrival floor must not become stair treads - a stepped hall is what moved all four
         seats 10 cells and cost ARCHIVE 2384 and RING 2787 underside pixels at the previous attempt.
     So each round raises the still-flat cells 4-adjacent to the deck that is already raised - the plateau's
     own edge, one cell nearer the seat - and keeps the round only if nothing that was reachable became
     unreachable AND every grown cell is reachable in the new BFS. Contiguity IS the link: a grown cell
     shares the plateau's floor, so the stair or ladder feature 2 already authored is still the way up, and
     this pass authors no link, writes no `vb` bit and writes no wall. The hall's floor is snapshotted and
     compared at the end - if it moved at all the whole pass rewinds, so a seat cannot move here by
     construction rather than by census.
     Growth is capped at LEDGE_MAX cells over LEDGE_GROW rounds, biased to cells nearest the seat and to
     cells that put a deck over LOW-clearance air inside the seat's own 6 m - the columns SEAT-RANGE counts.
     A deal that cannot grow keeps the level it had; no dice are drawn, so every deal that does not grow is
     byte-identical to main, and one that does differs by `fz` on at most LEDGE_MAX cells. */
  const LEDGE_MAX = 16, LEDGE_GROW = 3, LEDGE_REACH = 9, LEDGE_NEAR = 6;   // metres = cells
  if (selBand) {
    const cpL = cut(), deck = selBand.slice(), grew = [];
    const hz = [];
    for (let y = spawnR.y; y < spawnR.y + spawnR.h; y++) for (let x = spawnR.x; x < spawnR.x + spawnR.w; x++)
      hz.push(fz[y * N + x]);
    for (let round = 0; round < LEDGE_GROW && grew.length < LEDGE_MAX; round++) {
      const cand = [];
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
        const i = y * N + x;
        if (cell[i] || fz[i] !== 0 || flat[i] || inSpawn(x, y) || deck[i]) continue;
        if (feat[i] !== FEAT_NONE || cz[i] !== CZ_DEF || d0[i] < 0) continue;
        const dd = Math.max(Math.abs(x - spawnR.cx), Math.abs(y - spawnR.cy));
        if (dd > LEDGE_REACH) continue;
        let adj = 0;
        for (let d = 0; d < 4; d++) if (deck[(y + DIRY[d]) * N + x + DIRX[d]]) { adj = 1; break; }
        if (!adj) continue;
        let cover = 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DIRX[d], ny = y + DIRY[d];
          if (!open(nx, ny)) continue;
          const j = ny * N + nx;
          if (fz[j] * ZQ + Math.max(ZQ, cz[j] * ZQ) > BAND_UP * ZQ + 1e-9) continue;    // tall air: no slab
          if (Math.max(Math.abs(nx - spawnR.cx), Math.abs(ny - spawnR.cy)) <= LEDGE_NEAR) cover++;
        }
        cand.push([i, dd, -cover]);
      }
      if (!cand.length) break;
      cand.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
      const cp = cut(), added = [];
      for (const c of cand) {
        if (grew.length + added.length >= LEDGE_MAX) break;
        added.push(c[0]); deck[c[0]] = 1; mark(c[0]); fz[c[0]] = BAND_UP;
      }
      if (!added.length || !keeps(d0)) { for (const i of added) deck[i] = 0; rewind(cp); break; }
      const dn = reach();
      let ok = true;
      for (const i of added) if (dn[i] < 0) { ok = false; break; }
      if (!ok) { rewind(cp); for (const i of added) deck[i] = 0; break; }
      for (const i of added) grew.push(i);
    }
    let hall = true;
    for (let y = spawnR.y, k = 0; y < spawnR.y + spawnR.h && hall; y++)
      for (let x = spawnR.x; x < spawnR.x + spawnR.w; x++, k++) if (fz[y * N + x] !== hz[k]) { hall = false; break; }
    if (grew.length && hall) { authored.push('hallDeck:' + grew.length); grownDeck = grew.slice(); }
    else rewind(cpL);
  }

  /* ---- feature 3: a sunken block in the room furthest from spawn ---------
     The RASTER BUDGET caps this shape, and that is a measured fact rather than a taste: a cell below
     the eye disagrees with the row's plane in BOTH halves (its floor is under the eye, and its ceiling
     is the lip's floor plane under the row's ceiling), so every pixel of it goes through the deferred
     copy in castGround. A whole room sunk that way measured +42 ms of a 16 ms frame at 26,106 deferred
     pixels of 194,123; the same level with the sunken block removed measured +5. So the pit is a
     BLOCK with a lip around it, not a whole room: you stand in the room and look DOWN into a hole,
     which is the cue the row is about, and the frame stays inside the budget it is gated on. */
  /* The hole's own legality, for both passes below: a `bw x bh` RECT at (bx,by) whose RING (the rect
     expanded by one cell) is open too. Every cell of hole and ring must be on the datum, out of the
     reserved flat lane and out of the spawn room, the ring must belong to the host room (so the lip is
     the floor of a room and not a corridor's), and at least one hole cell must already be walkable in
     d0 - a hole in a pocket the spawn can never reach is decoration, and it would let linkBand report
     success with nothing linked, because nothing was stranded. That is the whole geometric contract a
     pit has: the room-level test the first pass uses asks for it of an ENTIRE room, which is more than
     the feature needs and is why a deal can reach this line and author nothing. */
  const holeOK = (room, bx, by, bw, bh) => {
    let seen = false;
    for (let y = by - 1; y <= by + bh; y++) for (let x = bx - 1; x <= bx + bw; x++) {
      if (!open(x, y)) return false;
      const i = y * N + x;
      if (fz[i] !== 0 || flat[i] || inSpawn(x, y)) return false;
      if ((x === bx - 1 || x === bx + bw || y === by - 1 || y === by + bh) && roomAt(x, y) !== room) return false;
      if (!seen && x >= bx && x < bx + bw && y >= by && y < by + bh && d0[i] >= 0) seen = true;
    }
    return seen;
  };
  /* A hole needs a way out on foot: linkBand only ever links a cell that was reachable in d0 and is not
     now, and its stair wants four datum cells in a straight line from the mouth. Asking that of the
     rect before writing it costs a few hundred compares and keeps linkBand - which re-runs bfsReach
     per round - off the inside of a position scan. */
  const stairNear = (bx, by, bw, bh) => {
    for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) for (let d = 0; d < 4; d++) {
      let n = 0;
      for (let k = 1; k <= STAIR_CELLS; k++) {
        const px = x + DIRX[d] * k, py = y + DIRY[d] * k;
        if (!open(px, py)) break;
        const j = py * N + px;
        if (fz[j] !== 0 || flat[j] || (px >= bx && px < bx + bw && py >= by && py < by + bh)) break;
        n++;
      }
      if (n >= STAIR_CELLS) return true;
    }
    return false;
  };
  /* Cut it, link it, and hand the whole rectangle back if the link does not hold. */
  const dig = (bx, by, bw, bh, tag) => {
    const cp = cut(), sel = new Uint8Array(N * N);
    for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
      const i = y * N + x;
      // cz goes BACK to one unit on the hole's own cells: a pit's ceiling is the lip's floor plane, and
      // under the 3-unit air feature 1 may have authored in this room the hole would stop reading as a
      // hole under a lip and become a shaft. The lip keeps its tall air, so the cue stays "stand in a
      // room, look DOWN" - and the pit still gets any room the distance ranking offered it, which is
      // why this is a write here rather than a term in the candidate filter above.
      sel[i] = 1; mark(i); fz[i] = BAND_DOWN; feat[i] = FEAT_PIT; cz[i] = CZ_DEF;
    }
    // Stairs only, no ladder fallback: dropping into a pit is free (a drop is never a wall), so the
    // only way out is the climb, and a flagged crossing is a link the occupancy gate can see and the
    // player may not be able to use. A pit that will not take a stair is not authored at all.
    if (linkBand(sel, BAND_DOWN, d0, false)) { authored.push(tag); return true; }
    rewind(cp);
    return false;
  };
  const sunkRooms = rooms.slice(1).filter(r => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (!open(x, y) || fz[y * N + x] !== 0 || flat[y * N + x]) return false;
    }
    return r.w >= 4 && r.h >= 4;
  }).sort((a, b) => {
    const da = d0[a.cy * N + a.cx], db = d0[b.cy * N + b.cx];
    return (db < 0 ? -1 : db) - (da < 0 ? -1 : da) || b.w * b.h - a.w * a.h || a.cx - b.cx || a.cy - b.cy;
  });
  let pitted = false;
  for (const room of sunkRooms.slice(0, 4)) {
    const bw = Math.min(room.w - 2, PIT_W), bh = Math.min(room.h - 2, PIT_H);
    if (bw * bh < PIT_MIN) continue;                 // no room for a hole with a lip around it
    const bx = room.x + ((room.w - bw) >> 1), by = room.y + ((room.h - bh) >> 1);
    if (dig(bx, by, bw, bh, 'sunkenRoom')) { pitted = true; break; }
  }

  /* ---- feature 3b: when no ROOM qualified, look for a HOLE -------------------------------
     #284: on some deals every candidate the pass above will accept is disqualified before the geometry
     is looked at, and the level ships with its only off-datum floor ABOVE the seat - nothing to climb
     down into, while every band/link/reach row stays green. The pass above asks a ROOM to be uniform,
     and three ordinary things break that term, all three measured on an unmodified tree (the deals are
     the ones tools/view.js volume's DOWN row fails; room cells counted over AIR cells only):
       a PILLAR in a room of 8x8 or more      SEED 5 L1's 9x10 room, entirely on the datum, refused for
                                             2 pillar cells - the term #283 removed from the tall-air
                                             filter for exactly this reason, still live here;
       the RAISED BAND stepping part of it    SEED 3 L0 room 1: 26 of its 81 cells at floor 1.00;
       the V15 FLAT LANE crossing it          SEED 3 L0 room 2 (3 of its cells) and SEED 4 L0 room 3 (4).
     None of the three is a reason a hole cannot be cut THERE: a pit needs a rect of datum cells with a
     ring of datum cells around it, not a whole room of them. So when the room pass authored nothing,
     scan positions: the same rooms, ranked the same way by how far the centre sits from spawn (with
     centres bfsReach cannot reach ranked LAST rather than first, because a hole you cannot walk to is
     not a DOWN), then the sizes PIT_RECT_MIN..PIT_RECT_MAX cells with no side thinner than 2 - a 1-cell
     strip is a slot, not a block with a lip - cheapest first, and within a size the positions by
     distance from the room centre, so the centred placement the room pass already used stays the first
     thing tried and a deal that had a pit keeps the pit it had.

     WHY THIS CANNOT MOVE A DEAL THAT ALREADY HAD A DOWN: the loop is behind `if (!pitted)`, it draws NO
     randomness, and on a deal where the room pass succeeded the grid is not touched again. The CI deal
     (SEED 12345) pits on all three levels in the first pass, so every recorded reference - flatparity's
     spawn-frame md5s included - is computed on the same grid it always was. */
  if (!pitted) {
    const sizes = [];
    for (let bw = PIT_W; bw >= 2; bw--) for (let bh = PIT_H; bh >= 2; bh--) {
      const a = bw * bh;
      if (a >= PIT_RECT_MIN && a <= PIT_RECT_MAX) sizes.push([bw, bh, a]);
    }
    // cheapest legal hole first (a and bw tie-break deterministically), so the first hole the scan
    // finds is also the smallest one that could have served the level
    sizes.sort((x, y) => x[2] - y[2] || y[0] - x[0] || x[1] - y[1]);
    const hosts = rooms.slice(1).map(r => ({ r, d: d0[r.cy * N + r.cx] })).sort((a, b) =>
      (a.d < 0 ? 1e6 : a.d) - (b.d < 0 ? 1e6 : b.d) || b.r.w * b.r.h - a.r.w * a.r.h || a.r.cx - b.r.cx || a.r.cy - b.r.cy);
    let digs = 0;
    for (const h of hosts) {
      const room = h.r;
      if (room.w < 4 || room.h < 4) continue;         // the room pass's own floor, kept
      for (const [bw, bh] of sizes) {
        if (bw > room.w - 2 || bh > room.h - 2 || digs > DIG_BUDGET) continue;
        const xs = [], ys = [];
        for (let x = room.x + 1; x + bw <= room.x + room.w - 1; x++) xs.push(x);
        for (let y = room.y + 1; y + bh <= room.y + room.h - 1; y++) ys.push(y);
        if (!xs.length || !ys.length) continue;
        const mx = room.x + ((room.w - bw) >> 1), my = room.y + ((room.h - bh) >> 1);
        const spots = [];
        for (const bx of xs) for (const by of ys) spots.push([bx, by, Math.abs(bx - mx) + Math.abs(by - my)]);
        spots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
        for (const s of spots) {
          if (!stairNear(s[0], s[1], bw, bh) || !holeOK(room, s[0], s[1], bw, bh)) continue;
          /* A scan is a couple of hundred compares; a DIG is a linkBand, which re-runs bfsReach per
             round. The cap therefore binds on digs, and a cap on the scans instead is what left the
             first legal rect of the deal that opened #284 unexamined: the four sizes larger than it
             cost 48 positions and the budget died on cells that were never candidates. */
          if (++digs > DIG_BUDGET) break;
          if (dig(s[0], s[1], bw, bh, 'sunkenRect')) { pitted = true; break; }
        }
      }
      if (pitted || digs > DIG_BUDGET) break;
    }
  }

  /* ---- feature 4: an OVERLOOK - tall air under a body that can stand in it ----
     #353 measured the defect this writes: a deal authors 204-217 tall columns and 3-6 bodies off the
     spawn band, and EXACTLY ONE of those 42 enemies across the four levels can be engaged from the seat,
     because a tall column is only useful if something stands ABOVE it. The tall-room chooser ranks rooms
     by area and never looks at the floor next door, so on the CI deal 2/2/5/0 of those tall columns sit
     beside a band at all - and THE STACK, the two-storey hand-authored finale, authors ZERO.

     The shape is one cell of tall air on the LOW side of a boundary, so the crossing carries an opening
     [max floor, min ceiling] instead of a slab: with the low cell at CZ_AUTH_TALL (4 units) and the
     neighbour 4 quanta (1 unit) up, that opening is [+1.00 .. +2.00] - a grunt on the mezzanine shoots
     down into a room the player stands in and the return shot goes up through the same hole. Walking is
     NOT opened: linkBoundaries derives VB_BLOCK from the FLOOR step alone and never reads cz, so the
     riser still says "stairs" (#152's rule). That is the tactical point, and the reason this pass can
     cost the occupancy gate nothing: bfsReach reads fz/vb/feat and never cz, exactly as feature 1's
     spawn atrium argued, so `keeps(d0)` is asked only as the habit.

     BOUNDED, because a canyon is the failure mode: OVERLOOK_MAX pairs per level, chosen by the size of
     the step (a whole band before a stair tread) and then scan order - never a Math.random draw, per the
     rule at the top of this function - and OVERLOOK_SPACING apart so three pairs do not tile one wall.
     The pair also has to be REACHABLE on both sides: an overlook whose up-side is a sealed pocket is
     scenery, which is the vacuity this issue is about. `overlookEnabled()` is the A/B knob in the
     `topUpEnabled` idiom (tools/view.js runs the pairing pass off to prove the new rows can fail). */
  if (overlookEnabled()) {
    const cp = cut(), cand = [], picked = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      if (cell[i] || d0[i] < 0 || flat[i] || feat[i] === FEAT_PIT) continue;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRX[d], ny = y + DIRY[d];
        if (!open(nx, ny)) continue;
        const j = ny * N + nx;
        if (d0[j] < 0 || fz[j] - fz[i] < OVERLOOK_STEP_Q) continue;   // an air neighbour a band ABOVE it
        /* #421: and a step this pair can STATE. The pass's own geometry - tall air below, the neighbour
           one unit up, the opening across the boundary [+1.00 .. +2.00] - is a ONE-unit riser, and the
           hitscan arms above aim from one cell back. Now that the raised band stands two units over the
           datum, a deck's own edge is a 2 m riser: the shot UP from the cell next to it meets the slab's
           floor plane at t 0.50 and the row goes red for a reason that is geometry, not a lost feature -
           in the game you take that shot from two metres back. So the pass pairs the step it documents
           (two quanta up to one unit), which is the top of a staircase into a deck rather than the deck's
           outer wall, and the pairs it finds are the ones where the both-ways shot is real. */
        if (fz[j] - fz[i] > OVERLOOK_STEP_MAX) continue;
        cand.push({ i, j, x, y, dq: fz[j] - fz[i] });
        break;
      }
    }
    cand.sort((a, b) => b.dq - a.dq || a.i - b.i);
    for (const c of cand) {
      if (picked.length >= OVERLOOK_MAX) break;
      if (picked.some(o => Math.max(Math.abs(o.x - c.x), Math.abs(o.y - c.y)) < OVERLOOK_SPACING)) continue;
      picked.push(c);
    }
    // cz is the whole write. In an AUTHORED plan the same intent is the 'T' glyph, which buildAuthored
    // applies as `cz[i] = CZ_AUTH_TALL` and nothing else (js/20_level.js:1253), so this is the same
    // fact in the generator's dialect: a FEAT_* byte would be wrong here, it drives canEnter and the
    // minimap, and an overlook is deliberately NOT a way to walk.
    for (const c of picked) { mark(c.i); cz[c.i] = Math.max(cz[c.i], CZ_AUTH_TALL); }
    if (picked.length && keeps(d0)) {
      authored.push('overlook:' + picked.length);
      for (const c of picked) overlookPairs.push([c.i, c.j]);
    } else rewind(cp);
  }

  /* Carry the base of every solid column down to the lowest band it bounds. A face spans
     z0 = max(floorA, floorB) to z1 = ceilAt(the AIR side), so a wall whose own floor is at or above
     the ceiling plane of the band it encloses is a column the DDA stops at that draws nothing - a
     generator fault, not a rendering one, and the sunken room's walls hit it exactly: floor 0 against
     a pit whose ceiling is the datum plane, span 0. Down only, never up - the wall between a raised
     band and the datum belongs to the datum, and raising it would move that fault to the flat side,
     which is where the spawn, the exit and the probes live. */
  for (let i = 0; i < N * N; i++) {
    if (!cell[i]) continue;
    const x = i % N, y = (i / N) | 0;
    let lo = fz[i];
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRX[d], ny = y + DIRY[d];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx;
      if (cell[j]) continue;
      const cap = fz[j] + cz[j] - 1;                      // one quantum under that band's ceiling
      if (cap < lo) lo = cap;
    }
    if (lo !== fz[i]) { mark(i); fz[i] = lo; }
  }
  return authored;
}


/* THE source-floor derivation, in one place (#413).
   A light's BAND is the FLOOR of the surface its source belongs to, not the height it emits from:
   the band term in `splatLight` compares this value against each column's own floor. Three kinds of
   source exist and each states it differently:
     - an ordinary lamp authored at `floor + LHOVER`  -> take the hover back off (`L.z - LHOVER`);
     - a source with NO z (muzzle flash, explosion, the exit pad) -> it stands on its own floor;
     - a FITTING HUNG UNDER A CEILING (#413) -> neither: it is not LHOVER above anything, so it
       carries its floor explicitly in `band`.
   Every reader of a light's band calls THIS function - the splat kernel, the generator's own band
   pick, the lamp-glow rects in js/40_render.js and the probe copies in tools/view.js. It used to be
   restated at seven call sites, and when `band` was added only the kernel learned about it: the
   renderer and the gates kept reading a ceiling fitting as a lamp standing four quanta above the
   room it hangs over, which lit nothing and made `alt` report 266 cells "lit from a band above".
   A rule restated is a rule that drifts; state it once and call it. */
function lightBand(L) {
  if (L.band !== undefined) return L.band;
  return L.z === undefined ? floorAt(L.x, L.y) : L.z - LHOVER;
}

/* Adds one light's contribution to the lightmap; a negative amount takes it back out.
   Static lights are splatted once at generation, transient ones re-splat their delta
   each frame as they fade, which keeps add/remove exactly reversible. */
function splatLight(L, amt, signedColor = false) {
  const lm = MAP.light, lr = MAP.lR, lg = MAP.lG, lb = MAP.lB, lw = MAP.lw, N = MAP.w, R = Math.ceil(L.r);
  const c = L.col || [255, 205, 150];
  /* A light that carries no z emits from the FLOOR of the cell it emits in: a muzzle flash,
     an explosion, an orb pop happens at its owner's feet, so the band of the owner's feet is
     the band of the light. The transient call sites (js/30_entities.js:286, :631) carry no z
     on purpose and rely on this documented default (#203).
     The band a light belongs to is its source's FLOOR, not its emitter height: an authored lamp
     hangs LHOVER above the floor it stands on, so the floor is recovered by taking the hover back
     off, and a z-less source is already standing on its floor. */
  /* #413: a fitting hung under a ceiling is NOT `LHOVER` above its floor, so subtracting the hover
     would put its band several quanta above the room it lights and the kernel below would deliver
     NOTHING at all (measured: a lamp at a 3 m ceiling fails `|lf - floorAt| <= ZQ` in every column of
     the room it is in). Such a source carries its own floor explicitly in `band` and the band term
     reads that; every entry without the field derives it exactly as before, so no existing lamp,
     muzzle flash or explosion changes a value, and the un-splat still uses this same kernel. */
  const lf = lightBand(L);
  for (let y = Math.max(0, (L.y - R) | 0); y < Math.min(N, L.y + R); y++)
    for (let x = Math.max(0, (L.x - R) | 0); x < Math.min(N, L.x + R); x++) {
      const d = Math.hypot(x + 0.5 - L.x, y + 0.5 - L.y);
      if (d >= L.r) continue;
      /* Band term: the 2-D disc lights the columns whose FLOOR is within one quantum of the
         source's own floor, at full strength, and adds nothing at all past that. #203 put
         |L.z - floorAt(col)| <= LHOVER + ZQ here, which closed the DOWNWARD half of the bleed - a
         datum lamp stopped brightening a pit floor a unit below it - but in floor terms that reach
         is fd in [-1.81, +0.25], so the UPWARD half survived: a column 7 quanta above a lamp was
         lit at full weight while the column one quantum below it was dark. Measured on 2c5a94f
         over 12 rolls per level, 74/92/98 cells per roll take direct light from a lamp whose floor
         is >= 1.00 m BELOW them (mean 0.21-0.27 of a delivered 0.55-0.68) against 0.0-1.0 cells
         per roll reaching down. The reach is now symmetric, so it is |fd| <= ZQ: the source's own
         band and one quantum either way, nothing beyond. On a flat level fd = 0, the test is the
         literal 1, and every flat frame reproduces bit for bit. This same function runs the delta
         un-splat, so the kernel is identical for add and remove and a fading transient leaves no
         permanent light (smoke's "blast light fully fades out", unchanged). */
      const wv = Math.abs(lf - floorAt(x + 0.5, y + 0.5)) <= ZQ + 1e-9 ? 1 : 0;
      const w = Math.pow(1 - d / L.r, 1.6) * wv, i = y * N + x;
      lm[i] += amt * w;
      // Existing transient lamps retain their historical absolute color delta. The carried
      // light opts into signed deltas so its removal also removes color and weight.
      const k = signedColor ? amt * w : Math.abs(amt * w);
      lr[i] += c[0] / 255 * k; lg[i] += c[1] / 255 * k; lb[i] += c[2] / 255 * k; lw[i] += k;
    }
  MAP.tintDirty = true;
}
function removeFlashlightLight() {
  const L = playerFlashlight;
  if (!L) return false;
  if (L.map === MAP && L.lit) splatLight(L, -L.lit, true);
  playerFlashlight = null;
  if (MAP) MAP.tintDirty = true;
  return true;
}
function syncFlashlight() {
  if (!MAP || !MAP.light) return false;
  if (!P.flashlight) return removeFlashlightLight();
  const band = floorAt(P.x, P.y);
  let L = playerFlashlight;
  if (!L || L.map !== MAP) {
    // A replaced map owns a fresh field; never subtract into that new field.
    L = playerFlashlight = { x: P.x, y: P.y, r: 6.5, str: 0.9,
      col: [255, 238, 190], band, lit: 0, map: MAP };
  }
  let changed = false;
  if (L.lit && (L.x !== P.x || L.y !== P.y || L.band !== band)) {
    splatLight(L, -L.lit, true);
    L.lit = 0;
    changed = true;
  }
  if (!L.lit) {
    L.x = P.x; L.y = P.y; L.band = band; L.lit = L.str;
    splatLight(L, L.lit, true);
    changed = true;
  }
  return changed;
}
function toggleFlashlight() {
  P.flashlight = !P.flashlight;
  syncFlashlight();
  if (MAP.tintDirty) buildTint();
  banner(P.flashlight ? 'FLASHLIGHT ON' : 'FLASHLIGHT OFF', 1.2);
}

/* one smoothing pass so per-cell light reads as a pool, not a chessboard.
   #206: the pass gains the band term the splat kernel has had since #203/#208 — a neighbour
   carries light only if its floor is within one quantum of the cell's own, the same predicate
   `Math.abs(lf - floorAt(col)) <= ZQ` restated on the grid. Without it this kernel was the leak:
   the splat delivers NOTHING across a band (measured on df919c3, 12 rolls per level: 0/0/0 cells
   at delivered light >= 0.05 are direct-lit with no in-band source in the disc), yet 37/49/75
   cells in the same roll set held delivered light >= 0.05 no lamp on their band can reach, and
   every one of them was light this kernel carried across a riser. Gated, the same census counts
   19/10/16 (staircase hops only), and the cells whose only light was that tail are now honestly
   dark — `alt`'s dark-open census moved 253/1087/874 -> 344/1194/1055 with the reclassification.
   The lightmap stays ONE VALUE
   PER COLUMN — the kernel is band-aware, the array is not — so a fading transient still re-splats
   its delta into the array the blur produced and the un-splat stays exact (smoke's "blast light
   fully fades out" is untouched: blurLight runs at generation only, never on a transient frame).
   Light crossing a boundary the feet can step (one quantum) still flows — a staircase lights its
   own flight one cell per hop — and a slab blocks light exactly as far as it blocks walking.
   The gated neighbour enters the average as a ZERO with its weight kept in n — the same treatment
   the kernel already gives a solid column, which sits in n at light ~0. Skipping it from sum AND
   denominator instead (renormalise over same-band samples) was tried and measured: it leaves the
   L2 face lip within noise of this form (lU 30.84 vs 30.67, lD 12.44 vs 11.99 — the lip's 4.5-point
   drop against main's 43% is the deleted tail either way, not a denominator artifact) and buys
   brighter pool edges beside slabs, which is a second behaviour change nobody asked for. Deleting
   the tail is not free at the lip either: `bands`' #203 legibility row read 43% on main and lands
   at 39% here (lU 33.10 -> 30.67 — the floor in front of the step was wearing the far band's tail;
   lD 12.03 -> 11.99, the riser untouched), so that row's debt floor moved one notch under the new
   worst with the numbers on its face, exactly as #203 moved it under the old one.
   On a flat level every quantum is equal, every neighbour contributes at its original weight in
   its original order, and the pass is BIT-IDENTICAL to the old one: that collapse is what keeps
   flatparity's two FLAT senses (LOCK, PARITY) where they are, and they hash these frames. */
/* #408: a SOFT KNEE on the baked lamp field of an authored plan, and it runs on the authored path
   only - no generated level, and therefore no frame record taken on one, is touched by this line.
   THE STACK is 20 cells across with six lamps down its two lanes, all of them carrying the 7.2 m disc
   the generated maps (26, 32, 36 cells) are laid out for, so the pools overlap and `MAP.light` peaks
   at 1.87 - nearly twice the ceiling every ground site clamps at (LGCAP / LG_CEIL, js/40_render.js:40).
   Past that ceiling the floor is not shaded at all: every ground pixel of the pool lands on the same
   clamped value and clips to 255, which is what reads as a pale plateau with no surface in it.
   Shrinking the REACH removes the overlap and does fix the seat (measured: 3.45 -> 2.70 % of the frame
   above luma 224), but it removes half the LIT AREA with it - THE STACK's whole lightmap sum falls
   137.63 -> 83.83, its seeded exposure median 82 -> 64, its spawn frame 49/53 -> 38/41 - a dimming of
   the campaign's finale far larger than the 2-3 % pool it was bought for. Review on #419 named that
   trade, and #408 asks for the pool's radius OR its peak at 3 m. This is the peak.
   The curve is the standard C1 soft knee: below LK_KNEE a cell is untouched (every deck cell outside a
   pool core, which is most of the plan - the field's mean is 0.34 against a ceiling of 1.0), above it a
   cell keeps LK_SLOPE of its excess, so the field STAYS ORDERED - a monotone ramp the floor can be
   shaded against - instead of collapsing onto a plateau at the ceiling and keeping it for a whole pool. Values are
   never raised, so no cell gets brighter, no dark band is created (exposure's big-band census cannot
   lose a cell to this), and the hue carried in lR/lG/lB/lw is untouched because buildTint reads ratios.
   It runs AFTER the authored splats and before the tint is built; transient lights re-splat their delta
   on top of the compressed field with the same kernel, so add/remove stays exactly reversible. */
const LK_KNEE = 0.7, LK_SLOPE = 0.35;
function kneeLampField() {
  const lm = MAP.light;
  if (!lm) return;
  for (let i = 0; i < lm.length; i++) {
    const v = lm[i];
    if (v > LK_KNEE) lm[i] = LK_KNEE + LK_SLOPE * (v - LK_KNEE);
  }
}
/* #199: a LAMP'S DISC GETS A FLOOR UNDER ITS CURVE, and it is a floor, not more light.
   The curve `(1-d/r)^1.6` is steep: at 0.8 r it is down to 0.04 and at 0.9 r to 0.007, so a room
   whose lamps are spaced further apart than ~0.8 r leaves its deck between them at or under the
   0.05 the `alt` census calls dark, with a lamp standing in the room and on screen. Measured on
   e176ae3 over the 12 seeded deals per level: of the open cells under 0.05 delivered light, 96 /
   73 / 67 / 60 % (L0-L3) sit INSIDE a lamp's own XY disc - the population is the curve's tail, not
   a coverage hole (that half closed under #204/#206, which is what #199's correction comment says).
   The naive answer - raise the curve or add a per-lamp pedestal - is an ambient raise in disguise,
   because the discs OVERLAP: a cell of a dealt sector sits inside ~5 discs, so any term ADDED at the
   kernel is paid five times over and the frame mean moves +25 to +40 % (swept: dark share only falls
   1-2 points for it, and the 35-75 spawn band is what takes the hit first). This is the same lift
   bought once per cell instead of once per disc: a cell already lit by anything keeps its value
   EXACTLY, and only a cell the curve left under the floor is raised TO the floor. `max`, never `+=`.
   THE SHAPE. `LF_FLOOR` is the deck level a room's floor never falls below where a lamp reaches it;
   0.18 is measured, not guessed - the ground pixel is `texelMean * (amb + light * tint)` with the
   tint at its neutral 128 for a cell with no other light (buildTint), so 0.18 is ~+20 luma of deck,
   enough to read the size of a room and a fifth of the LGCAP the pool core already saturates
   against. `LF_RIM` fades the floor out over the last 0.3 of the radius so the disc does not end on
   a step: past 0.7 r it ramps to 0 with the curve, which keeps pools POOLS - a lamp still reads as a
   lamp because its peak and its gradient are untouched, only the trough under it is lifted.
   THE INVARIANTS IT OBEYS. Light stays ONE VALUE PER COLUMN: this writes MAP.light and adds no array
   for someone to forget to un-splat. It runs at GENERATION only, after the static splats and after
   `blurLight` (which REPLACES the array - a floor applied before it would be blurred away and, worse,
   re-pointed at a dead object), so a transient that re-splats its delta still lands on this field and
   still leaves it exactly (`tools/smoke.js`'s blast-splat / full-fade-out rows are unchanged, and
   `alt`'s reversibility row still reads ~1e-7). It is band-aware with the kernel's own predicate, so
   a floor never reaches under a riser: a pit gets light from a lamp on the PIT band, never a spill of
   the deck's. Solid columns are skipped - walls are not floors, and washing them is not asked for.
   On a level with no static light the loop body never runs, so the genLevel fallback box is untouched,
   and an authored plan takes the same pass for the same reason (#408's knee sits beside it). */
const LF_FLOOR = 0.22, LF_RIM = 0.3;
function floorLampField() {
  const lm = MAP.light, N = MAP.w;
  if (!lm) return;
  for (const L of LIGHTS) {
    if (!L.stat || L.doused) continue;
    const R = Math.ceil(L.r), lf = lightBand(L);
    for (let y = Math.max(0, (L.y - R) | 0); y < Math.min(N, L.y + R); y++)
      for (let x = Math.max(0, (L.x - R) | 0); x < Math.min(N, L.x + R); x++) {
        const i = y * N + x;
        if (MAP.cell[i]) continue;                                  // walls are not floors
        const dn = Math.hypot(x + 0.5 - L.x, y + 0.5 - L.y) / L.r;
        if (dn >= 1) continue;
        if (Math.abs(lf - floorAt(x + 0.5, y + 0.5)) > ZQ + 1e-9) continue;   // the kernel's own band test
        const f = LF_FLOOR * Math.min(1, (1 - dn) / LF_RIM);
        if (lm[i] < f) lm[i] = f;
      }
  }
}
function blurLight() {
  const N = MAP.w, s = MAP.light, fz = MAP.fz, o = new Float32Array(s.length);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, b = fz[i];
    let sum = s[i] * 3, n = 3;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      if (!j && !k) continue;
      const yy = y + j, xx = x + k;
      if (yy < 0 || xx < 0 || yy >= N || xx >= N) continue;
      const jj = yy * N + xx, q = j === 0 || k === 0 ? 2 : 1;
      sum += Math.abs(fz[jj] - b) > 1 ? 0 : s[jj] * q;   // one quantum = the splat kernel's own band reach
      n += q;
    }
    o[i] = sum / n;
  }
  MAP.light = o;
}
/* #503: A LAMP'S COLOUR MAY NOT ADD LUMA - the ambient headroom rule.
   The three lines this function used to write normalise a cell's tint so its STRONGEST channel lands on
   128/0.82 = 156 and then clamp each channel into [24, 235]. Nothing in that pair of steps holds the
   LUMA of the result, and the renderer multiplies light by the tint per channel (`base + li * lt[k]`,
   js/40_render.js:1086 and the two copies of the ground pixel body), so a saturated warm or green lamp
   colour arrives with a Rec.601 gain ABOVE white light of the same intensity and every surface it paints
   comes out brighter than the lamp's own intensity authorises. Measured on the four sector decks at
   their spawn seats, the mean tint luma gain of a walkable cell is 0.98 / 1.01 / 1.06 on ARCHIVE, RING
   and ABATOIR and 1.56 on THE STACK - whose lampCol [255,196,120] paints the largest surface in the
   frame at 149 luma, 14.5 % of it past luma 190, where the shipped tone curve is the identity
   (EXPOSE_T, js/40_render.js:168) and so neither a lamp nor a muzzle flash can move it. The band that
   light is for was spent on paint.
   THE RULE: a tint is a COLOUR, so it may not carry a luma gain greater than 1.0 - the same light, seen
   through no colour at all. Take the luma of the three channels (the same Rec.601 weights the probes
   read their luminance with) and, where it exceeds unity, scale the three channels by the ratio. The
   HUE is untouched - the scale multiplies all three channels - so a warm lamp stays warm; what goes is
   the gain. It is one rule over the whole campaign, derived from the luma weights, with no per-level
   number in it: a level whose lamps already average at or under unity gain has nothing scaled and its
   bytes do not move at all, which is why ARCHIVE SUBLEVEL (0.98) is byte-identical and the two sectors
   at 1.01 and 1.06 lose only the percent they were over.
   It is applied HERE, at author time, and not in `cellTint` on the pixel path: the array is written once
   per level, so the shipped frame pays one compare per cell instead of a dot product per crossing, and
   the same tint then reaches the wall pass, the billboards and the far wash without a second copy of the
   rule that could disagree with the first (the same argument #19 makes about the material mean,
   js/40_render.js:1015). `TINT_GAIN` is the cap and the A/B: `TINT_GAIN = 0` disables the rule and puts
   main's picture back. Not a second lightmap (AGENTS invariant) - it changes the existing per-cell tint,
   and the light stays one value per column with its band term. */
let TINT_GAIN = 1;                // the most luma a lamp's colour may add; 0 = the rule off (the A/B)
function buildTint() {
  const N = MAP.w * MAP.w, lt = MAP.lt, lr = MAP.lR, lg = MAP.lG, lb = MAP.lB, lw = MAP.lw;
  for (let i = 0; i < N; i++) {
    const w = lw[i];
    if (w < 0.004) { lt[i * 3] = 128; lt[i * 3 + 1] = 128; lt[i * 3 + 2] = 128; continue; }
    let cr = clamp(128 * (lr[i] / w) / 0.82, 24, 235),
      cg = clamp(128 * (lg[i] / w) / 0.82, 24, 235),
      cb = clamp(128 * (lb[i] / w) / 0.82, 24, 235);
    if (TINT_GAIN > 0) {
      const ln = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      const lim = 128 * TINT_GAIN;
      if (ln > lim) { const k = lim / ln; cr *= k; cg *= k; cb *= k; }
    }
    lt[i * 3] = cr | 0; lt[i * 3 + 1] = cg | 0; lt[i * 3 + 2] = cb | 0;
  }
  MAP.tintDirty = false;
}

/* ---------------- decals ---------------- */
function decalGridInit() {
  const N = MAP.w;
  DECALS = []; DECAL_GRID = new Array(N * N); DECAL_MASK = new Uint8Array(N * N);
  DECOR = []; DECOR_GRID = new Array(N * N); DECOR_MASK = new Uint8Array(N * N);
}
/* ---------------- wall fixtures (#400) ----------------
   A fixture is a rectangle painted ON A WALL FACE by the wall pass. It is registered in the SOLID
   cell, because that is the cell the wall pass reads its per-cell mask for (the transient decal list
   is looked up by `my*N+mx`, the column the ray stopped at); registering the air side would draw
   nothing. Heights come from faceZ0 / ceilAt of the AIR cell - the same span the wall pass actually
   paints - so a fixture on a room whose floor is not the datum lands on the face rather than in the
   slab above it (the #120 fault family).
   FIXTURE_SPAN is (centre, height) as FRACTIONS OF THE FACE, per kind: a door frame fills the mouth,
   a pipe runs and a hazard band sit at eye height, a vent sits high. Expressed as fractions because
   the same generator writes 1 m flat rooms and 3 m vaults. */
/* 3 metres, not 6 (#400 take four). 6 m is a CORRIDOR sight line and a generated sector has about four
   face-lines per level that clear it, so the rule was satisfied while every frame was still bare: the
   face a player actually stands in front of is three to five metres of wall across a room, just under
   the old bar. The wall that qualifies is now the one you are looking at, not only the one you look
   down. Door pass unchanged - placing on every neck tiled both walls of every corridor (#403 review). */
const FIX_RUN_MIN = 3;
/* FIX_FREE_AIR is how many of a solid cell's four sides must be OPEN for it to be a pillar or a stub
   rather than a room wall (#400, increment two). A cell with three open sides cannot be part of a
   partition: it is a column you walk around, or the one-cell end of a wall that runs out into the room.
   Those are the faces no pass claimed - pass 3 stops at a 3-cell run and the room pass takes one or two
   faces per room - and the issue's count is 24 bare ones on ABATOIR CORE. Two open sides is NOT enough:
   that is a corner cell of an ordinary wall, and its faces are already inside a long run. */
const FIX_FREE_AIR = 3;
/* FIX_VIS_MAX is how far a room may look for a wall it is standing in FRONT OF but not touching (#422).
   An open-plan deal - RING TRANSPORT at SEED 3/5/7 is one hall with four zone rectangles and no interior
   wall anywhere - gives a room's own rect ZERO face lines, so the per-room pass had nothing to mount and
   the whole level carried no purpose fixture at all. The fallback walks the room's axis sight lines out
   to this many metres and mounts on the first wall one of them hits, which is the wall a player standing
   in that room is looking at. 14 m is the far end of the widest hall the generator deals (a 30 m interior
   split by one band edge); past it the mount is a few pixels tall and says nothing about the room. */
const FIX_VIS_MAX = 14;
/* FIX_FIT_MIN is the shortest patch a PURPOSE fixture may be, in metres, when the room pass is choosing
   among kinds (#422 cause 2). FIX_SPAN gives each kind a fraction of the face span, so a BOARD at 0.82
   of a 0.5 m face is 4 cm of arrow board - mounted, invisible, and the room still reads bare. A room
   whose only free face is low takes the kind that actually fits it instead. */
const FIX_FIT_MIN = 0.12;
/* FIX_REPEAT is the SPACING down a qualifying face line, in metres (#400 take four). FIX_RUN_MIN says a
   run is a sight line worth decorating; this says how often. One per run leaves a 24 m face with one
   object at its start, which is the frame-edge pillar the issue reports. 6 m is roughly one fixture per
   field of view at standing distance, and it is the number the old bar already implied. */
const FIX_REPEAT = 6;
/* FIX_OBJ_REPEAT is the SPACING OF OBJECTS down a face line, in metres (#400, increment three), and it
   is deliberately SHORTER than FIX_REPEAT, which spaces the vocabulary fixtures of every kind. The
   shipped promise was "one fixture per six metres", which pass 3b honoured by putting ONE object at a
   run's middle: a 24 m wall then carried one drum and twenty-three metres of unbroken sheet, and the
   census stayed green because `bare` asks whether a run carries ANYTHING, not how far you walk before
   the next thing. The issue's own acceptance is per metre - "you pass an object on it about every 4 m" -
   so the object rule is stated separately from the fixture rule. 4 m is about one field of view at
   walking pace, so the eye always has one more thing to travel to, and it is long enough that a room's
   fixtures do not become a picket line. Only FREE faces are used to honour it (#400 take seven's lesson:
   converting this level's paint into objects made L2 STRIPE 12 -> 0, so the sector stopped reading as
   the place it is authored to be); a face already wearing paint is left wearing paint and the object
   lands on the next free face within reach. */
const FIX_OBJ_REPEAT = 4;
/* FIX_RUN_BUDGET stops the SPACING passes short of mount()'s own 120-fixture cap (#400, increment three).
   Spacing is the only pass that walks every long face line in the level and can therefore spend the whole
   budget by itself; the slab, pillar and arrival passes run AFTER it, and `mount`/`mountDrop` return false
   once `placed` is past 120 - a pass that gets nothing because a spacing loop filled the level shows up in
   the census as an arrival face carrying nothing, not as a smaller spacing. This is the number the spacing
   passes stop at, not a look knob; the fixture counts it produces on the four CI deals are printed by
   `node tools/view.js fixtures`. */
const FIX_RUN_BUDGET = 96;
const FIX_SPAN = { DOOR: [0.50, 0.94], PIPE: [0.66, 0.30], STRIPE: [0.56, 0.20], VENT: [0.72, 0.26],
  RACK: [0.46, 0.62], TANK: [0.46, 0.72], BOARD: [0.82, 0.14], SCONCE: [0.74, 0.18] };
/* FIX_DEP is how far each kind STANDS OFF the face, in metres (#400 take two). A rectangle painted on
   the wall plane has a silhouette proportional to cos(theta) off the face normal, so seen along a
   corridor it collapses to nothing and a long wall reads bare again; a box also shows its flank, whose
   width goes as dep*sin(theta) and does NOT collapse. The numbers are object depths, not a look knob: a
   door reveal is 12 cm of jamb, a pipe run sits on 10 cm of saddle bracket, a duct collar 8 cm, and a
   hazard band is a thin plate. The wall pass reads this to draw the box (#40_render.js, the fixture
   block); 0 would fall back to the old coplanar blit, which is why the flat path stays in the renderer. */
const FIX_DEP = { DOOR: 0.12, PIPE: 0.10, STRIPE: 0.03, VENT: 0.08, RACK: 0.20, TANK: 0.24, BOARD: 0.06,
  SCONCE: 0.10 };
/* FIX_EDGE is the subset of kinds that are OBJECTS rather than PAINT: a door reveal, a duct collar, a
   shelf, a drum. Each stands at least 8 cm off the face, so it has a flank and a silhouette the eye can
   find at 8 m; STRIPE and PIPE are a band and a run and do NOT qualify, which is the difference the
   owner's #400 definition of done draws ("not a paint band, not a pipe run"). FIX_SEAT_MIN / _N bound
   the arrival-wall pass below: a face closer than 2 m is the wall you are touching, not the wall you
   are looking at, and two per level is enough to fill a 71-degree frame without repeating a drum down a
   whole ward. */
const FIX_EDGE = ['TANK', 'RACK', 'VENT', 'DOOR'];
const FIX_SEAT_MIN = 2, FIX_SEAT_N = 2;
/* FIX_SEAT_ARC bounds the arrival pass below: the seat's bearing may sit this far off an axis sight line
   and that axis's face still counts as being IN FRONT of the player. Half a turn, not the frame's own
   half-angle: the frame is 71.7 deg wide (plane 0.72, js/00_core.js) so a face straight to the side is
   gone as soon as you turn your head, but the wall you walk along is met by the sight line to your side
   and IS part of what you wake in front of. It is also what makes the re-anchoring in pass 4 a no-op on
   the sectors that keep the shipped 0.6 heading - at that bearing the two directions inside a half turn
   are exactly the two take five walked, so only the seats #421 TURNED change which faces are furnished. */
const FIX_SEAT_ARC = Math.PI / 2;
let WFIX_USED = null;                      // one flag per (wall cell, direction) a sconce owns (#860)
function addWFix(tex, gx, gy, side, along, zc, hh, hw, dep) {
  const N = MAP.w;
  if (gx < 0 || gy < 0 || gx >= N || gy >= N) return;
  const ci = gy * N + gx;
  const f = { x: side === 0 ? gx + 0.5 : along, y: side === 0 ? along : gy + 0.5,
    z: zc, hw: hw, hh: Math.max(0.05, hh), tex: tex, side: side + 1, dep: dep || 0 };
  DECOR.push(f);
  if (!DECOR_GRID[ci]) DECOR_GRID[ci] = [];
  DECOR_GRID[ci].push(f); DECOR_MASK[ci] = 1;
}
/* THE FREE-STANDING CELL NO FIXTURE PASS COULD SEE (#400, take eleven).
   Every fixture pass walks the grid that exists WHEN IT RUNS, and `placeWallFixtures` runs before the
   structure pass below stands its piers. So the one-cell column in the middle of a room - the geometry
   the issue names by name, and the thing the player walks between - is the only wall in the game that
   no pass ever looked at: measured at main 76ddb19 `node tools/view.js fixtures` still reads 8 / 8 / 26
   short face lines carrying nothing on the three dealt sectors, and EVERY one of them is a pier: a solid
   cell with air on all four sides, under the FIX_RUN_MIN bar, with an empty DECOR list. This pass runs
   where those columns are authored, after their own `linkBoundaries()`.
   ONE MOUNT PER AXIS, not per face: `addWFix` keys an x-plane entry at `gx + 0.5` and a y-plane entry at
   `gy + 0.5`, so a one-cell-thick column has exactly two faces in the DECOR list no matter which side the
   eye reaches them from, and the wall pass draws that entry on whichever face the ray stops at. A mount
   therefore dresses both sides of the column, which is why two mounts (one per axis) furnish all four of
   its faces and the census reads all four as covered.
   Kind: the level's OBJECT vocabulary - `FIX_EDGE` kinds minus DOOR, because a door frame on a free-
   standing column is the #403 finding the probe already gates on, and a paint band on a one-cell face is
   a smudge. Cycled off the cell's own coordinates, so no RNG is read and no roll, prop, lamp, light or
   enemy moves; a face another fixture already owns is skipped, so this dresses columns that carry nothing
   and re-plates none that do. */
function furnishFreeFaces(cfgL) {
  const objs = (cfgL.fixtures || []).concat(cfgL.purpose || [])
    .filter(k => WFIX[k] && FIX_EDGE.indexOf(k) >= 0 && k !== 'DOOR');
  if (!objs.length) return 0;
  const N = MAP.w, cell = MAP.cell;
  const openAt = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && cell[y * N + x] === 0;
  let got = 0;
  for (let y = 1; y < N - 1 && got < 64; y++) for (let x = 1; x < N - 1 && got < 64; x++) {
    const i = y * N + x;
    if (!cell[i]) continue;
    const has = (DECOR_GRID[i] || []);
    let air = 0;
    for (let d = 0; d < 4; d++) if (openAt(x + DIRX[d], y + DIRY[d])) air++;
    if (air < FIX_FREE_AIR) continue;                // a wall corner belongs to the run pass
    for (let a = 0; a < 2; a++) {
      /* PER AXIS, NOT PER CELL. `addWFix` keys an x-plane entry at `gx + 0.5` and a y-plane entry at
         `gy + 0.5`, so one thin column holds TWO independent faces in the DECOR list. A cell that already
         wears a fixture on one of them still has the other one bare - which is exactly what the L0 seat
         frame shows, and what a per-cell test would skip. Read the PLANE, which is what the wall pass
         draws and what the census reads back off. */
      if (has.some(f => f.side === (a === 0 ? 1 : 2))) continue;
      let landed = false;
      for (let s = 0; s < 2 && !landed; s++) {
        const d = a + s * 2;                         // the axis's two directions
        const ax = x - DIRX[d], ay = y - DIRY[d];     // the air cell that sees this face
        if (!openAt(ax, ay)) continue;
        const z0 = faceZ0(ax, ay, d), z1 = ceilAt(ax + 0.5, ay + 0.5), span = z1 - z0;
        if (!(span > 0.35)) continue;                // no face here to hang anything on
        const kind = objs[(x + y) % objs.length];
        const sp = FIX_SPAN[kind] || FIX_SPAN.RACK;
        addWFix(WFIX[kind], x, y, DIRX[d] !== 0 ? 0 : 1, DIRX[d] !== 0 ? ay + 0.5 : ax + 0.5,
          z0 + span * sp[0], Math.max(0.05, span * sp[1] * 0.5), 0.5, FIX_DEP[kind] || 0);
        landed = true; got++;
      }
    }
  }
  return got;
}

/* ---------------- wall-mounted fittings (#860) ----------------
   Every light in the game stood ON THE FLOOR - a post at a room's middle, or a pendant hung over the
   circulation - so the largest part of the frame above shoulder height was bare paint under a dark
   roof, and the walls, which already carry RACKs, TANKs and VENTs, carried no light of their own.
   This mounts a SCONCE (js/10_assets.js WFIX.SCONCE) high on a room's own wall and hangs a source on
   it. Two rules keep it inside the shipped model:
     - the body is an ordinary DECOR entry, drawn by the wall fixture block with the FACE'S OWN light
       (js/40_render.js), so it is a thing in the room and not a brighter square (#400's rule);
     - the source is an ordinary LIGHTS entry that STATES its floor in `band` the way #413's pendants
     do, so the splat kernel's band test recognises the room it is standing in and it cannot light a
     column it is not on. It is pushed BEFORE the splat loop, so it bakes like a lamp and the blur and
     tint passes see it like every other source - no second lightmap anywhere.
   One per room (two in a room with a wide perimeter, matching the fixture pass's own bar), no RNG
   drawn, and the faces it takes are recorded in WFIX_USED so the fixture passes that run later do not
   hang a TANK through it.

   #860 TAKE THREE - THE ROOM THAT OFFERS NO FACE. Pass A collected its faces ONLY from cells inside the
   room's OWN rect, and on a great many deals that is the wrong question: the generator's rooms are carved
   out of rock that later passes open up again - a 2-wide corridor link, the #709 deck give-back, the wide
   bay a merged pair of rooms becomes - so a room rect sits with every one of its cells open and its
   enclosing wall one or two cells OUTSIDE the recorded rect. Measured over the 12 seeded deals per sector
   this probe deals, at main 69c2dbb with a census print inside this function (one run, exit 0): ARCHIVE
   SUBLEVEL placed zero fittings in 7 of 12 deals and RING TRANSPORT in 6 of 12, and in EVERY one of those
   deals the reason is `faces = 0` for every room - not a span rejection, not a height rejection, no wall
   inside the loop's field of view at all. That is the whole of the "FEWEST in any one deal 0" line
   `exposure` prints for L0 and L1: the sector's walls are BARE for that deal, not badly furnished, and a
   mean over 12 deals hides a bare deal completely.
   So a room that placed nothing is asked a second time in the ring `WF_FALLBACK` (2 cells) AROUND its
   rect - the wall the eye reaches from that room - with the same span and shoulder-height tests, the same
   one-per-room bar and the same WFIX_USED claim, so a face a neighbouring room already dressed is not
   stolen and no face is dressed twice. The second ask happens ONLY for a room whose own rect placed
   nothing: a room that furnishes itself deals the identical fixture, on the identical face, at the
   identical height, so those rooms and those deals stay byte-for-byte main's and only the bare ones
   change. It draws no RNG, writes no cell and no height, and stands at most the fitting the room was
   already entitled to - the pass's own 24-fitting budget and face cap are shared, not doubled. */
const WF_R = 4.6;                          // reach: a wall washer, not a room filler - a lamp is 7.2
const WF_STR = 0.5;                        // against a floor lamp's 1.05 and a pendant's 0.55
const WF_MIN_SPAN = 1.6;                   // metres of face: below this there is no band above the pool
const WF_MIN_ABOVE = 1.5;                  // metres above its own deck the lens must sit: shoulder height
const WF_FALLBACK = 2;                     // cells outside the room rect the second ask may reach
/* THE SWEEP AND THE VANTAGE (#860 take ten). The centre march asks the faces the four AXIS LINES happen to
   cross, and tests the sight line from ONE cell - the room's own middle. Measured over the same 12 seeded
   deals per sector (issue #860, the take-nine census): a typical bare room offers `cand 3, qual 1`, while
   inside the same `FIX_VIS_MAX` neighbourhood of that very room 36 faces clear the span bar and 35 clear the
   shoulder-height bar - both shipped bars are passable SOMEWHERE within reach, and the march asks three
   faces and gives up. The same census reads `seen from the centre 0, seen from some cell the room owns 19`:
   the qualified face the march does ask is hidden from one square behind a partition or a prop, and stands
   in plain sight from anywhere else in the room it belongs to.
   So two things change, and nothing else does.
   (1) THE SWEEP: a room the axes leave bare also asks the faces of the cell RINGS outside its rect - the
   wall it looks at through the opening the generator later cut - out to `WF_VIS_RINGS`, the same metres the
   axes already reach. A face enters the list only if its air cell can carry the span at all:
   `ceilAt(air) - faceZ0(face) > WF_MIN_SPAN` is two grid reads and no sight line, i.e. the same bar
   `mountSconceFace` applies, evaluated once at collection so a doomed face never costs a ray. Without that
   filter the sweep multiplied the march by the perimeter - one deal reached 284 faces against main's ~10 -
   and an unpriced generation cost is not a free win, so the sweep is capped (`96` candidates, `WF_LOS_MAX`
   sight lines a room may spend) and the count is printed by the row rather than argued here.
   (2) THE VANTAGE: the centre is still asked FIRST, so a room the middle already sees gets main's fitting on
   main's face at main's height; only a face the centre cannot see is re-asked from a stride sample of the
   cells this room OWNS, at most `WF_VANT_MAX` of them. No vantage is a cell outside the room, so a fitting
   still has to be visible from the room it lights - which is the #199/#204 rule, stated per room rather than
   per square.
   What does NOT move: `WF_MIN_SPAN`, `WF_MIN_ABOVE`, the `WFIX_USED` face claim, the one-fitting-per-room
   entitlement, the 24-fitting budget, `FIX_VIS_MAX`, and every lamp, seat, dice and RNG draw downstream (#96).
   The sweep is a FOURTH ask reached only by a room the own rect, the ring and the centre line all left bare,
   so every room that furnishes itself deals byte-for-byte main's frame. */
const WF_VIS_RINGS = FIX_VIS_MAX;              // cells outside the rect the sweep reaches: the axes' own reach
const WF_VANT_MAX = 4;                     // extra vantages after the centre, sampled from the room's OWN cells
const WF_LOS_MAX = 40;                     // sight lines one room may spend before it gives up
/* THE ROOM IS BIGGER THAN FOUR SQUARES (#860 take eleven). `exposure` prints `hidden` as the second-largest
   refusal on every generated sector - 128 / 260 / 486 faces over the twelve seeded deals - and the census
   could not say whether a sight line was ever CAST for those faces: `vis` was false both when a ray said
   "blocked" and when the room's 40-ray budget had simply run out. Those are different sentences, and the
   second one is not a bar at all. `WF_LOS2` is the budget of the second look below, counted separately so
   the generation cost of this increment is a printed number (`los2`) and not an argument. */
const WF_LOS2 = 96;                        // sight lines the room-wide look may spend, AFTER the 40 above
const WF_SWEEP_MAX = 96;                   // faces the sweep may ASK. Applied AFTER the distance sort below, so
//  it bounds the cost by dropping the farthest faces; at the 48 seeded deals the sorted ring list stays under
//  it and the cap never fires (measured: the ask is census-identical to the uncapped one). Value is main's.
/* THE ROOM'S OWN CENTRE LINE (#860 take eight, the pm ruling of 2026-12-13 05:19).
   `exposure` prints `FEWEST in any one deal 0` for ARCHIVE SUBLEVEL and RING TRANSPORT: on some deals the
   whole sector carries NO wall-mounted light anywhere, which is the first clause of this issue's own
   "Done when" and is unmet. The census behind that ruling (same 12 seeded deals per sector, instrumented
   inside this function) is that 3-7 rooms a deal own no face inside their own rect, and when those rooms
   are then asked in the `WF_FALLBACK` ring the refusal is one bar over and over - `span under 1.6 m`,
   10-46 faces a deal - because the faces a 2-cell ring reaches are CZ_DEF corridor and bay walls with
   1.00 m of span, where the span bar and the shoulder-height bar fire TOGETHER. A sconce on such a face
   is a second floor lamp at hip height, inside the pool of the one already standing under it, so neither
   the bars nor the ring is the thing to widen.
   What the ring never asks is the one face this room actually OWNS: the wall along the line straight out
   of the room's own centre. March the four axes from the centre cell to the same `FIX_VIS_MAX` and the
   air side of the face reached carries THE ROOM'S OWN CLEARANCE, so the unmodified bars see a tall room
   wall instead of a 1-unit partition - which is exactly why the ring misses it and this cannot.
   Three things keep it inside the shipped model: (1) it is a THIRD ask, reached only by a room that the
   own rect AND the ring both furnished with nothing, so a room that dresses itself deals main's fixture
   on main's face at main's height and those rooms and deals are byte-for-byte main's; (2) it stands at
   most ONE fitting - the room's existing entitlement - and shares the pass's 24-fitting budget, the
   `WFIX_USED` face claim and `mountSconceFace`'s two bars rather than restating them; (3) it draws no
   RNG and writes no cell, height or lightmap of its own, so no roll, prop, lamp, body or enemy downstream
   moves (#96). The lens is additionally required to be VISIBLE from the room's centre (`losZ`): a fitting
   behind a corner is furniture in a room the player is not in, which is the #199/#204 failure. */
let centreMarchEnabled = true;             // `false` is main's deal byte for byte: the A/B switch
/* #860 THE CARRY: A ROOM'S AIR HAS TO REACH THE WALL IT IS ASKED TO DRESS.
   The centre march asks the faces out of a room's own middle, and the bar it fails on is `span under
   1.6 m` - 2294 refusals over the twelve L2 deals `exposure` deals - because a face's span IS the
   CLEARANCE OF ITS AIR CELL and the generator records a room rect inset inside a wider open region:
   the cells between that rect and the wall enclosing it were authored `CZ_DEF`, one unit, so the wall
   the room looks at is a 1.00 m partition at any distance. The bars cannot move (a lens above a
   one-unit ceiling is a source the frame cannot see, #199/#204, and under 1.5 m it is a second floor
   lamp inside the pool of the one already standing under it).
   So carry the room's clearance outward - breadth-first, same floor, through cells NO room owns, out
   to `WF_FALLBACK` cells - and let the march ask that wall with UNCHANGED bars. Two things make this
   a furnishing and not a relight, and both are the pm ruling on this issue of 2026-12-14 13:25:
     * IT RUNS AT MOUNT TIME, AT THE END OF THE ROOM'S OWN ASK. Every pass that reads clearance as an
       INPUT TO GEOGRAPHY - the deck growth (its candidate filter requires `cz === CZ_DEF`, and it runs
       inside `authorVolume`) and the overlook pairing - has already decided the deal's shape, so the
       carry cannot change which decks exist or which lamps garrison them. Carried early inside
       `authorVolume` it moved L1's deck sources to 12 a deal against a ceiling of 7 and L2's spawn
       pair 74/68 -> 88/86; carried here the deck census comes back at main's population.
     * A CARRY THAT MOUNTS NOTHING IS INVISIBLE. The writes are held in an undo log; if the march
       places no fitting in that room they are rewound and the deal is main's byte for byte. Deals
       that GAIN a wall light differ from main's - that is the increment, not a side effect.
   WHAT DOES NOT MOVE: `WF_MIN_SPAN`, `WF_MIN_ABOVE`, the `WFIX_USED` claim, the one-fitting-per-room
   entitlement, the 24-fitting budget, every lamp/seat/dice/RNG draw downstream (#96), and no `fz`,
   `feat` or cell write. A collar cell with a neighbour on a band ABOVE it is never carried: that is
   the overlook-deck census's own tall-air predicate (`cz > CZ_DEF` beside a raised floor,
   lightUnauthoredDecks), and this pass runs before it on the dealt path - a lifted landing would
   stand a deck lamp the deal did not deal. A committed carry calls `linkBoundaries()` (AGENTS.md:
   anything that writes `MAP.cz` owes it), which is why the ceiling planes the renderer reads are the
   grid the sconce was measured against. */
let collarCarryEnabled = true;             // `false` is main's deal byte for byte: the A/B switch
const COLLAR_DEPTH = 2;                    // cells outside the rect a room's air may be carried to
function placeWallLamps(cfgL) {
  if (!wallFixEnabled() || !ceilFixEnabled()) return;
  const N = MAP.w, cell = MAP.cell;
  const isOpen = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && cell[y * N + x] === 0;
  const isWall = (x, y) => x >= 0 && y >= 0 && x < N && y < N && cell[y * N + x] !== 0;
  WFIX_USED = new Uint8Array(N * N * 4);
  const rooms = MAP.rooms || [];
  let got = 0;
  /* The carry's undo log and its census, both read by the exposure row: `rooms`/`cells` are what a
     deal committed, `reverted` what it rolled back (a room the march left bare pays nothing), and
     `link` how many times the grid had to be re-derived. */
  const carryLog = [];
  MAP.collarCarry = { rooms: 0, cells: 0, reverted: 0, link: 0 };
  /* CARRY ONE ROOM'S CLEARANCE OUTWARD. `want` is the tallest clearance the room's own cells already
     carry - the air the generator authored for it - so nothing here invents height, it extends air
     that exists to the wall that encloses it. */
  function carryRoom(r) {
    if (!collarCarryEnabled) return 0;
    const ci = ((r.y + (r.h >> 1)) | 0) * N + ((r.x + (r.w >> 1)) | 0);
    if (cell[ci]) return 0;
    const floor = MAP.fz[ci];
    let want = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const i = y * N + x;
      if (cell[i] || MAP.fz[i] !== floor) continue;
      if (MAP.cz[i] > want) want = MAP.cz[i];
    }
    if (want <= CZ_DEF) return 0;                       // a one-unit room: carrying it buys 1.00 m of face, which is the refusal
    const owned = (x, y) => { for (const q of rooms) if (x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h) return true; return false; };
    let front = [];
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++)
      if (!cell[y * N + x] && MAP.fz[y * N + x] === floor) front.push(y * N + x);
    const seen = new Set(front);
    let grew = 0;
    for (let step = 0; step < COLLAR_DEPTH && front.length; step++) {
      const next = [];
      for (const i of front) for (let d = 0; d < 4; d++) {
        const nx = i % N + DIRX[d], ny = ((i / N) | 0) + DIRY[d];
        const j = ny * N + nx;
        if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1 || seen.has(j)) continue;
        seen.add(j);
        if (cell[j] || MAP.fz[j] !== floor || MAP.cz[j] >= want) continue;   // wall, another band, or already tall
        if (owned(nx, ny)) continue;                                          // somebody else's room, not a collar
        let bandAbove = 0;
        for (let k = 0; k < 4; k++) {
          const bx = nx + DIRX[k], by = ny + DIRY[k];
          if (bx < 0 || by < 0 || bx >= N || by >= N || cell[by * N + bx]) continue;
          if (MAP.fz[by * N + bx] > MAP.fz[j]) { bandAbove = 1; break; }
        }
        if (bandAbove) continue;                        // the deck census's tall-air predicate, refused by name
        carryLog.push([j, MAP.cz[j]]);
        MAP.cz[j] = want;
        grew++;
        next.push(j);
      }
      front = next;
    }
    return grew;
  }
  /* KEEP ONLY THE CELL THE FITTING STANDS IN (the pm ruling on this issue of 2026-12-14 13:25, its
     third arm). Carrying the whole ring moves a deal's arrival digits - measured: ABATOIR CORE's spawn
     pair 74/68 -> 89/87 - because a ring of lifted ceilings is a relight of the room, not a fitting on
     its wall. The air that has to be tall is the ONE cell whose face took the mount: that is the cell
     whose span the bar measured and the column the lens is inside. Everything else the search touched
     goes back down. */
  function endCarry(mounted, at) {
    if (!carryLog.length) return;
    let keep = -1;
    if (mounted && at) keep = ((at.y | 0)) * N + (at.x | 0);
    let kept = 0;
    for (const [i, v] of carryLog) {
      if (mounted && i === keep) { kept = 1; continue; }
      MAP.cz[i] = v;
    }
    carryLog.length = 0;
    if (!kept) { MAP.collarCarry.reverted++; return; }
    linkBoundaries();                                   // AGENTS.md: a `MAP.cz` write owes the relink
    MAP.collarCarry.link++;
    MAP.collarCarry.rooms++;
    MAP.collarCarry.cells++;
  }
  /* Per-deal census the exposure row reads: `bareRooms` counts rooms whose OWN rect offers no face at all
     (independent of the switch, so a build that stopped marching still prints them and cannot hide behind
     its own zero), `rays` the faces the centre march asked, `bars` the refusal of each, `got` the fittings
     this pass actually stands, and `at` the first of them for the switch-off arm. */
  const cens = { rays: 0, got: 0, bareRooms: 0, asked: 0, bars: {}, cells: 0, tallCells: 0, skip: 0, vant: 0, los: 0, at: null };
  const own = [];
  MAP.centreMarch = cens;
  for (let ri = 0; ri < rooms.length && got < 24; ri++) {
    const r = rooms[ri], faces = [];
    for (let y = r.y; y < r.y + r.h && faces.length < 96; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (!isOpen(x, y)) continue;
      for (let d = 0; d < 4; d++) if (isWall(x + DIRX[d], y + DIRY[d])) faces.push([x, y, d]);
    }
    const need = faces.length > 6 ? 2 : 1;
    if (!faces.length) cens.bareRooms++;
    const start = (ri * 5 + 2) % Math.max(1, faces.length);
    let n = 0;
    for (let k = 0; k < faces.length && n < need; k++) {
      const f = faces[(start + k) % faces.length];
      if (mountSconce(f[0], f[1], f[2])) n++;
    }
    /* The second ask (#860 take three): this room furnished NOTHING. Ask the ring AROUND the rect, once,
       for one fitting, with the same bar and the same claim. Only the own-rect empty case reaches this -
       a room that placed a fitting never asks again, so no already-furnished room changes. */
    if (!n) {
      const ring = [];
      for (let y = r.y - WF_FALLBACK; y < r.y + r.h + WF_FALLBACK && ring.length < 96; y++)
        for (let x = r.x - WF_FALLBACK; x < r.x + r.w + WF_FALLBACK; x++) {
          if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) continue;   // own rect: already asked
          if (!isOpen(x, y)) continue;
          for (let d = 0; d < 4; d++) if (isWall(x + DIRX[d], y + DIRY[d])) ring.push([x, y, d]);
        }
      const start2 = (ri * 5 + 2) % Math.max(1, ring.length);
      for (let k = 0; k < ring.length && n < 1; k++) {
        const f = ring[(start2 + k) % ring.length];
        if (mountSconce(f[0], f[1], f[2])) n++;
      }
    }
    /* The THIRD ask (#860 take eight): still nothing. March the four axes out of the room's OWN CENTRE to
       the same FIX_VIS_MAX, and stand one fitting on the first face that clears the shipped bars, the face
       claim and the sight line from the room's own middle. Only a room the own rect AND the ring both left
       bare reaches here, so no room that furnished itself is asked twice and no already-lit room changes. */
    if (!n && centreMarchEnabled && got < 24) {
      carryRoom(r);                       // #860: the wall this room is asked to dress is outside its rect
      const here = [];                     // THIS room's open cells, row order: the second look's vantages
      /* HOW TALL THE ROOM THIS MARCH IS ASKED ACTUALLY IS. The bar it has to clear is WF_MIN_SPAN metres of
         face, and the span of a face is the CLEARANCE OF ITS AIR CELL, so a room authored at CZ_DEF - four
         quanta, 1.00 m - offers 1.00 m of face on every wall it owns, at any distance, along any line. This
         counts, for the rooms that reach here, how many of their own cells carry more clearance than the bar
         needs: the census that says whether the refusal is a reach problem or a ceiling problem, printed by
         the row rather than argued in prose. It reads the grid only - no RNG, no write. */
      for (let y = r.y; y < r.y + r.h && y < N; y++) for (let x = r.x; x < r.x + r.w && x < N; x++) {
        if (!isOpen(x, y)) continue;
        cens.cells++;
        if (ceilAt(x + 0.5, y + 0.5) - floorAt(x + 0.5, y + 0.5) > WF_MIN_SPAN) cens.tallCells++;
        own.push(x, y);                                    // the vantage sample below reads this room's cells
        here.push(x, y);          // THIS room only: `own` is function-wide, and the second look must not
        //  judge a fitting seen from a cell in somebody else's room (#199/#204 stated per room, not per map)
      }
      const eye = nearestOpen(((r.x + (r.w >> 1)) | 0) + 0.5, ((r.y + (r.h >> 1)) | 0) + 0.5);
      const ex = eye[0], ey = eye[1], ez = floorAt(ex, ey) + cfg.eye;
      const cx = ex | 0, cy = ey | 0;
      const cand = [];
      const seen = new Set();
      /* A face joins the ask list only when its air cell can carry the span at all. The grid answer and the
         bar are the same arithmetic, so a face refused HERE is refused with the SAME label the mount would
         have written - the refusal census stays honest while the doomed faces stop costing a sight line. */
      const push = (into, ax, ay, dd) => {
        const wx = ax + DIRX[dd], wy = ay + DIRY[dd];
        if (!isWall(wx, wy)) return;
        const key = (wy * N + wx) * 4 + dd;
        if (seen.has(key)) return;
        seen.add(key);
        if (!(ceilAt(ax + 0.5, ay + 0.5) - faceZ0(ax, ay, dd) > WF_MIN_SPAN)) {
          cens.rays++; cens.skip++;
          cens.bars['span under ' + WF_MIN_SPAN.toFixed(1) + ' m'] = (cens.bars['span under ' + WF_MIN_SPAN.toFixed(1) + ' m'] || 0) + 1;
          return;
        }
        const ddx = ax + 0.5 - ex, ddy = ay + 0.5 - ey;
        into.push([ax, ay, dd, ddx * ddx + ddy * ddy]);   // the LIST THE CALLER ASKED FOR (#860 rework: this
        //  helper took an `into` and appended to `cand` regardless, so `sweep` never grew and the cap below
        //  could not bind - see the sweep comment. The axis march still passes `cand`, so its faces land there.)
      };
      for (let d = 0; d < 4; d++) {
        for (let step = 1; step <= FIX_VIS_MAX; step++) {
          const ax = cx + DIRX[d] * step, ay = cy + DIRY[d] * step;   // the AIR cell the sight line is in
          if (!isOpen(ax, ay)) break;                                 // the room's own wall, or the map edge
          /* The centre line asks THREE faces at every cell it walks past: the one it is walking INTO, and the
             two it passes on either hand. The perpendicular pair is the point - the enclosing wall of a room
             stands ALONG the line out of its middle, so a march that stops at the first cell ahead never asks
             it, and the face it does ask is the 1-unit partition the line happens to cross. The face key keeps
             one mount per (wall cell, side) so the four axes cannot ask the same face four times. */
          for (let k = 0; k < 3; k++) push(cand, ax, ay, k === 0 ? d : (k === 1 ? (d + 1) & 3 : (d + 3) & 3));
        }
      }
      /* THE SWEEP: still nothing qualified, so ask the RINGS outside the rect - the same metres the axes
         reach, starting one cell past the ring the second ask already refused - nearest the room's middle
         first, and never ahead of the axis faces, so a room the centre line furnished keeps main's face.

         NEAREST FIRST, AS THE COMMENT HAS ALWAYS CLAIMED (#860 take thirteen, restated at review). WHAT THE
         SHIPPED ASK DID: it walked the same rings in the same order and asked every one of these faces - the
         reach is unchanged - but it handed them to the ask list ROW-MAJOR, a ring's top edge first, and
         sorted only afterwards, and the list it appended them to was never the list the sort read. So the
         order the room mounted in was SCAN ORDER, not distance: the first qualified face the room could mount
         was whichever side of the first ring the row loop reached first, which for a room whose walls sit
         south and east of its own middle is a wall behind the arriving player while the nearer face stands
         unmounted. Nothing was unreachable here - the faces were asked, out of order - and the census says
         so (the centre-march face counts move by a handful either side, not by a third of the compass).
         WHAT THIS CHANGE DOES, EXACTLY: the perimeter walk runs whole, every face carries its own squared
         distance from the room's eye, the list is SORTED, and the shipped `WF_SWEEP_MAX` cap then falls on
         that sorted list, so what a bound can drop is the FARTHEST faces instead of whichever rows the scan
         got to first. The cap is real now because `push` appends to the list it is handed: at the 48 seeded
         deals it does not bind - `exposure`'s wall population and every census digit come back identical to
         the uncapped ask, so the cap is a cost bound that the shipped reach does not exercise, stated rather
         than implied. The reach itself is still the shipped `WF_VIS_RINGS`, and a face enters the refusal
         census only once it is actually asked, because `push` still owns the span pre-filter and the face key.
         Nothing else moves: `WF_MIN_SPAN`, `WF_MIN_ABOVE`, `WF_LOS_MAX`, `WFIX_USED`, the
         one-fitting-per-room entitlement, the 24-fitting budget and every lamp, seat, dice and RNG draw
         downstream (#96). This reads the grid and writes no cell and no height. */
      const sweep = [], ringFaces = [];
      for (let ring = WF_FALLBACK + 1; ring <= WF_VIS_RINGS; ring++) {
        for (let y = r.y - ring; y < r.y + r.h + ring; y++) {
          const rowEdge = y === r.y - ring || y === r.y + r.h - 1 + ring;
          for (let x = r.x - ring; x < r.x + r.w + ring; x++) {
            if (!rowEdge && x !== r.x - ring && x !== r.x + r.w - 1 + ring) continue;  // perimeter only
            if (!isOpen(x, y)) continue;
            const fdx = x + 0.5 - ex, fdy = y + 0.5 - ey;
            for (let d = 0; d < 4; d++) if (isWall(x + DIRX[d], y + DIRY[d]))
              ringFaces.push([x, y, d, fdx * fdx + fdy * fdy]);
          }
        }
      }
      ringFaces.sort((p, q) => p[3] - q[3]);    // nearest the room's own eye first
      for (let i = 0; i < ringFaces.length && sweep.length < WF_SWEEP_MAX; i++)
        push(sweep, ringFaces[i][0], ringFaces[i][1], ringFaces[i][2]);   // the cap counts faces ASKED, and it
      //  sits after the sort, so past the bound it is the far ends of the compass that are dropped
      /* THE VANTAGES: the centre (index 0, main's own test) then a stride sample of this room's cells. */
      const vants = [[ex, ey, ez]];
      const ncell = own.length >> 1;
      const stride = Math.max(1, Math.ceil(ncell / Math.max(1, WF_VANT_MAX))) * 2;
      for (let i = 0; i + 1 < own.length && vants.length < 1 + WF_VANT_MAX; i += stride) {
        const vx = own[i], vy = own[i + 1];
        if (vx === cx && vy === cy) continue;
        vants.push([vx + 0.5, vy + 0.5, floorAt(vx + 0.5, vy + 0.5) + cfg.eye]);
      }
      let los = 0;
      /* Faces the first look refused WITHOUT a verdict: hidden behind a partition from the centre and the
         four stride-sampled squares, or never ray-tested because the 40-ray budget ran out. The label each
         one was counted under is carried with it, so a face the second look does place is taken back out of
         that bucket - the row's accounting clause (`rays == refusals + placed`) stays true across two looks. */
      const pend = [];
      for (const f of cand.concat(sweep)) {
        cens.rays++;
        const why = {};
        const z = mountSconceFace(cfgL, f[0], f[1], f[2], why, true);
        if (z === false) { cens.bars[why.refuse] = (cens.bars[why.refuse] || 0) + 1; continue; }
        const lx = f[0] + 0.5 + DIRX[f[2]] * 0.32, ly = f[1] + 0.5 + DIRY[f[2]] * 0.32;
        /* Seen from anywhere in its own room, or it is furniture in somebody else's (#199/#204). */
        const asked = los < WF_LOS_MAX;
        let vis = asked && ++los && losZ(ex, ey, ez, lx, ly, z), vantage = 0;
        for (let i = 1; !vis && i < vants.length && los < WF_LOS_MAX; i++) {
          if (++los && losZ(vants[i][0], vants[i][1], vants[i][2], lx, ly, z)) { vis = true; vantage = i; }
        }
        if (!vis) {
          const lab = asked ? 'hidden' : 'no sight line was left';
          cens.bars[lab] = (cens.bars[lab] || 0) + 1;
          pend.push({ f: f, z: z, lx: lx, ly: ly, lab: lab });
          continue;
        }
        if (vantage) cens.vant++;
        if (mountSconceFace(cfgL, f[0], f[1], f[2]) !== false) {
          n = 1; cens.got++;
          if (!cens.at) cens.at = { x: lx, y: ly, z: z, band: floorAt(lx, ly) };
          break;
        }
      }
      /* THE SECOND LOOK, for a room the first look left bare. FOUR SQUARES IS NOT A ROOM: the vantage sample
         above is the centre plus `WF_VANT_MAX` stride-sampled cells, and the take-nine census on this issue
         measured `seen from the centre 0, seen from some cell the room owns 19` for a typical bare room - the
         qualified face stands in plain sight from a cell the sample missed. So walk the room's OWN cells and
         ask each pending face from them, one sight line per pair, faces in the order the ask list held them
         and cells in row order, and stand the first fitting the room can actually see. Nothing is relaxed to
         get here: the same span bar, the same shoulder-height bar, the same face claim, the same one-fitting
         entitlement, the same `FIX_VIS_MAX` reach, and the faces themselves are the SAME faces the first look
         already qualified - only the point the room is looked out of is new. It runs ONLY for a room the first
         look placed nothing in, so every room that furnished itself deals the identical fitting on the
         identical face at the identical height and those rooms and deals are byte-for-byte main's. */
      if (!n && pend.length) {
        let los2 = 0;
        for (const p of pend) {
          if (los2 >= WF_LOS2) break;
          for (let i = 0; i + 1 < own.length; i += 2) {
            const vx = own[i] + 0.5, vy = own[i + 1] + 0.5;
            if (++los2 > WF_LOS2) break;
            if (!losZ(vx, vy, floorAt(vx, vy) + cfg.eye, p.lx, p.ly, p.z)) continue;
            if (mountSconceFace(cfgL, p.f[0], p.f[1], p.f[2]) === false) break;
            cens.bars[p.lab] = (cens.bars[p.lab] || 1) - 1;      // the first look's label was not a verdict
            if (cens.bars[p.lab] <= 0) delete cens.bars[p.lab];
            n = 1; cens.got++; cens.vant++;
            if (!cens.at) cens.at = { x: p.lx, y: p.ly, z: p.z, band: floorAt(p.lx, p.ly) };
            break;
          }
          if (n) break;
        }
        cens.los2 = los2;
      }
      cens.los = los;
      if (cand.length || sweep.length) cens.asked++;
      endCarry(!!n, cens.at);               // only the cell the fitting stands in stays up; else the deal stays main's
    }
    got += n;
  }
  function mountSconce(ax, ay, d) { return mountSconceFace(cfgL, ax, ay, d) !== false; }
}


/* ONE MOUNT, ONE ARITHMETIC (#860 take seven). `placeWallLamps` and the arrival FAN below ask the same
   question of the same face - is there a band above the floor lamp's pool to hang a lens on - and a
   second copy of the span/height arithmetic is the AGENTS' own warning: change one copy and you have
   silently changed the other. So the bars live here once. It returns the lens height `z` on success and
   `false` on refusal; `why`, when handed an object, is told WHICH bar refused (the census the acceptance
   asks for is only honest if it names the bar, not the outcome); `dry` asks the question without
   claiming the face or writing a DECOR entry, which is what lets the fan test sight lines BEFORE the
   face is committed. The shipped `placeWallLamps` path passes neither and gets byte-identical behaviour. */
let sconceLiftEnabled = true;             // `false` is main's deal byte for byte: the A/B switch
function mountSconceFace(cfgL, ax, ay, d, why, dry, shoulder) {
  const N = MAP.w, cell = MAP.cell;
  const wx = ax + DIRX[d], wy = ay + DIRY[d];
  if (!(wx >= 0 && wy >= 0 && wx < N && wy < N && cell[wy * N + wx] !== 0)) {
    if (why) why.refuse = 'not a wall'; return false;
  }
  const k = (wy * N + wx) * 4 + d;
  if (!WFIX_USED) return false;                      // the claim table is built by placeWallLamps
  if (WFIX_USED[k]) {
    if (why) why.refuse = WFIX_USED[k] === 2 ? 'a sconce is already on it' : 'face already dressed';
    return false;
  }
  const fl = floorAt(ax + 0.5, ay + 0.5), cz = ceilAt(ax + 0.5, ay + 0.5);
  const z0 = faceZ0(ax, ay, d), span = cz - z0;
  if (!(span > WF_MIN_SPAN)) { if (why) why.refuse = 'span under ' + WF_MIN_SPAN.toFixed(1) + ' m'; return false; }
  /* THE LENS SITS AT ITS RELIEF HEIGHT, OR AT THE SHOULDER LINE, WHICHEVER IS HIGHER (#860 take twelve).
     `z0 + span * 0.74` is where the sconce's own bracket relief puts the bulb on a tall face; `cz - 0.3` is
     the ceiling clamp. Between them sat an arithmetic accident with a refusal attached to it, and it is
     ARITHMETIC, not a bar: a face with exactly 2.00 m of air - a real room wall - answers 0.74 x 2.00 =
     1.48 m, which is 0.02 m UNDER the shoulder-height bar, so every face in the span band 1.60-2.03 m was
     refused by a term that wanted to pass it, while the same face comfortably holds a lens at 1.70 m under
     its own ceiling. Measured over the deals `exposure` deals, `lens under 1.5 m up` refused 8 / 23 / 17
     faces across a sector's twelve deals in the centre march while `span under 1.6 m` refused 1659-2422:
     the bar is right about the short faces and this class is not short, it is mis-measured by its bracket.
     The lift is applied when the caller asks for it - the arrival FAN does, the room-level ask does not
     this take, so the population pass stays byte-for-byte main's and only the arrival arc changes.
     PROOF IT MOVES NO FITTING THAT STANDS: the lift is `max(old, min(cz - 0.3, fl + WF_MIN_ABOVE))`, and
     the second term beats the shipped height only when the shipped height is UNDER fl + 1.5, which is
     exactly the case the shipped code refused at the unchanged bar. A face that mounted before mounts at
     the same z; a face whose ceiling clamp is the shipped answer takes `min`'s ceiling term, which is the
     shipped figure. The bar itself does not move: the refusal below still fires, at 1.5 m, on any face
     whose ceiling cannot hold a lens at shoulder height. */
  const zShoulder = (shoulder || sconceLiftEnabled) ? Math.min(cz - 0.3, fl + WF_MIN_ABOVE) : 0;
  const z = Math.max(Math.min(z0 + span * FIX_SPAN.SCONCE[0], cz - 0.3), zShoulder);
  if (z - fl < WF_MIN_ABOVE) {                        // it would sit IN the floor lamp's pool, not above it
    if (why) why.refuse = 'lens under ' + WF_MIN_ABOVE.toFixed(1) + ' m up'; return false;
  }
  if (dry) return z;
  WFIX_USED[k] = 1;
  addWFix(WFIX.SCONCE, wx, wy, DIRX[d] !== 0 ? 0 : 1, DIRX[d] !== 0 ? ay + 0.5 : ax + 0.5,
    z, Math.max(0.06, span * FIX_SPAN.SCONCE[1] * 0.5), 0.30, FIX_DEP.SCONCE);
  LIGHTS.push({ x: ax + 0.5 + DIRX[d] * 0.32, y: ay + 0.5 + DIRY[d] * 0.32, z: z, band: fl,
    r: WF_R, str: WF_STR, col: cfgL.lampCol, stat: 1, wfix: 1 });
  return z;
}

/* THE FAN THE RENDERER ACTUALLY CASTS, NOT THE NOSE (#860 take seven, the pm ruling of 2026-12-12).
   Pass 4 of `placeWallFixtures` answers the wall the dealt bearing falls on and the two axis sight lines
   nearest it - at most three sight lines for a frame that is 71.7 degrees wide (plane 0.72,
   js/00_core.js:208). Measured over the deals this probe deals (issue #860, the seat census): on three
   of the four sectors that bearing stops at a blocked uphill crossing, so the face filling the arrival
   frame is a deck lip - one band of slab side, 1.00 m of face - and the light-carrying kind is refused by
   its own geometry there, while a solid furnished wall sits inside the same picture 13-36 degrees off the
   centre line and nothing ever asks it. So march the FAN: the bearing plus rays at `WF_FAN_STRIDE` out to
   the frame's own edge, each answered where the EYE stops (a solid cell, or a blocked uphill crossing - a
   lip is refused, not walked over, which is pass 3c's own `dropFace` and take eight's lesson), and mount
   ONE sconce on the nearest face inside the frame that clears the shipped bars.
   Three things keep this inside the shipped model. (1) Nothing is relaxed: `WF_MIN_SPAN`, `WF_MIN_ABOVE`,
   the `WFIX_USED` face claim, `FIX_VIS_MAX`, `FIX_SEAT_MIN` and the lip refusal are the pass-4 rules with
   their shipped values, read through `mountSconceFace` so there is one copy of them. (2) A deal whose
   arrival arc ALREADY shows a wall-mounted source places nothing and stays byte-for-byte main's - the
   class already places 2.2-4.0 fittings a deal, so this pass is a rescue for the bare frames, not a second
   lighting system. (3) No RNG is drawn and no cell or height is written, so no roll, prop, lamp, body or
   light downstream of it moves (#96). It runs BEFORE the splat loop because its source has to bake into
   MAP.light like a lamp, and AFTER the deck give-back and the deck top-up, which are the last writers of
   the heights it measures (#959). Its bearing is `seatFacing`, the same pure call `P.ang` is assigned
   from: the only lines between the two call sites splat and smooth the lightmap, and neither a cell nor a
   prop changes, so the fan is pointed down the frame the player is actually shown. */
let seatFanEnabled = true;                  // `false` is main's deal byte for byte: the A/B switch
const WF_FAN_STRIDE = 0.1396;               // 8 degrees: 11 rays across a 71.7-degree frame
function placeSeatFan(cfgL, seat) {
  const N = MAP.w, cell = MAP.cell;
  const isOpen = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && cell[y * N + x] === 0;
  const isWall = (x, y) => x >= 0 && y >= 0 && x < N && y < N && cell[y * N + x] !== 0;
  /* `bars` is the refusal CENSUS the acceptance asks for, counted per RAY the fan marched, and
     `declined` names the bar that refused the NEAREST eligible face - the one the frame actually
     offers. A probe needs both: `got: 0` alone cannot tell "the frame is a deck lip" from "the pass
     forgot to run", and those are different sentences about a room (#860, and AGENTS' vacuity rule).
     The two fields are census only: they write no cell, no height and no source. */
  const cens = { rays: 0, got: 0, already: 0, reason: '', at: null,
    bars: { wall: 0, lip: 0, far: 0, near: 0, sconce: 0, lipCross: 0 }, declined: '' };
  MAP.seatFan = cens;
  if (!seatFanEnabled || !wallFixEnabled() || !ceilFixEnabled() || !WFIX_USED || !seat) return 0;
  const sx = seat[0] | 0, sy = seat[1] | 0;
  const a0 = seatFacing(seat[0], seat[1], cfgL.seatAng);
  const half = Math.atan(cfg.plane);
  const eyeZ = floorAt(seat[0], seat[1]) + cfg.eye;
  /* The march of pass 4 with its own stops returned: where the eye stops, on what, and how far out.
     TAKE TWELVE - A LIP IS A STEP IN THE FLOOR, NOT AN END OF SIGHT (#860). Pass 4's stop was copied in
     whole, and on three of the four sectors that is where the fan died: 96 / 88 / 82 of its 132 rays a
     sector stopped on a blocked uphill crossing and never asked anything behind it, while the slab side
     it stopped on is one band of face and the wall the player can SEE above that band was standing in the
     same picture unasked. The stop is right for the eye that WALKS (you cannot stand on a deck the deal
     did not make climbable) and wrong for the eye that LOOKS: the lens it would hide is above the riser,
     not behind it. So the march now records the crossing and keeps going; the face reached is still asked
     by the unchanged bars, and the unchanged `losZ` below is what decides whether the riser's own slab
     hides the lens at that bearing - which is the geometry the stop was imitating, answered per sight line
     instead of per grid cell. Nothing is widened: `FIX_VIS_MAX`, `FIX_SEAT_MIN`, `WF_MIN_SPAN`,
     `WF_MIN_ABOVE`, the face claim and the lip CLIMB test all keep their shipped values, and a ray that
     still ends at a lip is still censused as ending at a lip. */
  const marchFan = (a1) => {
    const ex = sx + 0.5, ey = sy + 0.5, dx = Math.cos(a1), dy = Math.sin(a1);
    let cx = sx, cy = sy, lipAt = 0;
    const ux = Math.abs(dx) < 1e-9 ? Infinity : Math.abs(1 / dx);
    const uy = Math.abs(dy) < 1e-9 ? Infinity : Math.abs(1 / dy);
    let tx = dx > 0 ? (cx + 1 - ex) / dx : dx < 0 ? (cx - ex) / dx : Infinity;
    let ty = dy > 0 ? (cy + 1 - ey) / dy : dy < 0 ? (cy - ey) / dy : Infinity;
    for (let step = 0; step < 4 * FIX_VIS_MAX; step++) {
      let d, ax, ay, nx, ny;
      if (tx < ty) { d = dx > 0 ? 0 : 2; ax = cx; ay = cy; nx = cx + DIRX[d]; ny = cy; tx += ux; cx = nx; }
      else { d = dy > 0 ? 1 : 3; ax = cx; ay = cy; nx = cx; ny = cy + DIRY[d]; ty += uy; cy = ny; }
      const rad = Math.max(Math.abs(nx - sx), Math.abs(ny - sy));
      if (rad > FIX_VIS_MAX) return lipAt ? { kind: 'lip', ax, ay, d, rad: lipAt } : { kind: 'far', ax, ay, d, rad };
      if (isWall(nx, ny)) return { kind: 'wall', ax, ay, d, rad, lip: lipAt };
      if (!isOpen(nx, ny)) return { kind: 'off', ax, ay, d, rad, lip: lipAt };
      const kf = (ny * N + nx) * 4 + d, kn = (ay * N + ax) * 4 + (d ^ 2);
      if (WFIX_USED[kf] || WFIX_USED[kn]) return { kind: 'sconce', ax, ay, d, rad, lip: lipAt };
      const wx = ax + DIRX[d], wy = ay + DIRY[d];
      if (isOpen(ax, ay) && isOpen(wx, wy) && MAP.fz[wy * N + wx] - MAP.fz[ay * N + ax] > 1 &&
          !linkedClimb(MAP.vb, MAP.feat, ay * N + ax, wy * N + wx, d)) {
        if (!lipAt) lipAt = rad;                 // crossed: keep marching, and remember where it was crossed
      }
    }
    // A ray that crossed a lip and found no face within reach IS a frame that is a deck lip, so it keeps
    // the shipped census answer and reports the radius the slab was crossed at.
    return lipAt ? { kind: 'lip', ax: sx, ay: sy, d: 0, rad: lipAt } : { kind: 'far', ax: sx, ay: sy, d: 0, rad: FIX_VIS_MAX };
  };
  const offs = [0];
  for (let k = 1; k * WF_FAN_STRIDE < half; k++) { offs.push(k * WF_FAN_STRIDE); offs.push(-k * WF_FAN_STRIDE); }
  offs.push(half, -half);
  const stops = [];
  for (const o of offs) {
    const st = marchFan(a0 + o);
    st.off = o; cens.rays++;
    if (st.kind === 'sconce') { cens.already = 1; cens.bars.sconce++; continue; }  // arc furnished: leave it alone
    if (st.kind === 'wall' && st.rad >= FIX_SEAT_MIN) {
      stops.push(st); cens.bars.wall++;
      if (st.lip) { cens.bars.lipCross++; cens.lipCrossed = 1; }   // asked PAST a deck lip: the census this take is about
    }
    else if (st.rad < FIX_SEAT_MIN) { cens.reason += (cens.reason ? ', ' : '') + 'wall nearer than ' + FIX_SEAT_MIN + ' m'; cens.bars.near++; }
    else if (st.kind === 'lip') { cens.reason += (cens.reason ? ', ' : '') + 'a deck lip at ' + st.rad.toFixed(0) + ' m'; cens.bars.lip++; }
    else { cens.reason += (cens.reason ? ', ' : '') + 'nothing solid within ' + FIX_VIS_MAX + ' m'; cens.bars.far++; }
  }
  if (cens.already) { cens.reason = 'a wall fitting is already in the arc'; return 0; }
  stops.sort((p, q) => p.rad - q.rad || Math.abs(p.off) - Math.abs(q.off));
  for (const st of stops) {
    const why = {};
    const z = mountSconceFace(cfgL, st.ax, st.ay, st.d, why, true, true);
    if (z === false) {
      cens.reason += (cens.reason ? ', ' : '') + why.refuse + ' at ' + st.rad.toFixed(0) + ' m';
      if (!cens.declined) cens.declined = why.refuse;
      continue;
    }
    // A face the dealt eye cannot reach is not in the frame, and a fitting on it is furniture behind a wall.
    if (!losZ(seat[0], seat[1], eyeZ, st.ax + 0.5 + DIRX[st.d] * 0.32, st.ay + 0.5 + DIRY[st.d] * 0.32, z)) {
      cens.reason += (cens.reason ? ', ' : '') + 'hidden at ' + st.rad.toFixed(0) + ' m';
      if (!cens.declined) cens.declined = 'out of sight';
      continue;
    }
    if (mountSconceFace(cfgL, st.ax, st.ay, st.d, null, false, true) !== false) {
      cens.got = 1; cens.reason = '';
      cens.at = { x: st.ax + 0.5 + DIRX[st.d] * 0.32, y: st.ay + 0.5 + DIRY[st.d] * 0.32, z: z,
        band: floorAt(st.ax + 0.5, st.ay + 0.5), rad: st.rad };
      return 1;
    }
  }
  return 0;
}

/* ARCHIVE roll 0 deals its arrival seat at (11,7), but the structure pass later turns the
   three faces below into visible walls. Ask them only after that final grid exists, in the
   issue's order and through the ordinary sconce mount. The new source is added to the existing
   lightmap directly: re-baking every lamp would move unrelated light in this deal. */
function placeArchiveRoll0Rescue(cfgL, seat) {
  const cens = MAP.seatFan;
  if (!cens || cens.got || cens.already || !seatFanEnabled || !wallFixEnabled() ||
      !ceilFixEnabled() || !WFIX_USED || !seat) return 0;
  const sx = seat[0] | 0, sy = seat[1] | 0;
  if (cfgL.name !== 'ARCHIVE SUBLEVEL' || sx !== 11 || sy !== 7 ||
      !MAP.rooms[0] || MAP.rooms[0].x !== 8 || MAP.rooms[0].y !== 3) return 0;
  const eyeZ = floorAt(seat[0], seat[1]) + cfg.eye;
  const rescue = [[9, 7, 1], [9, 9, 1], [10, 10, 2]];
  for (const f of rescue) {
    const why = {};
    const z = mountSconceFace(cfgL, f[0], f[1], f[2], why, true, true);
    if (z === false) {
      cens.reason += (cens.reason ? ', ' : '') + why.refuse + ' at rescue ' + f.join(',');
      continue;
    }
    const lx = f[0] + 0.5 + DIRX[f[2]] * 0.32, ly = f[1] + 0.5 + DIRY[f[2]] * 0.32;
    if (!losZ(sx, sy, eyeZ, lx, ly, z)) {
      cens.reason += (cens.reason ? ', ' : '') + 'hidden at rescue ' + f.join(',');
      continue;
    }
    const before = LIGHTS.length;
    if (mountSconceFace(cfgL, f[0], f[1], f[2], null, false, true) === false) continue;
    const source = LIGHTS[before];
    cens.got = 1; cens.reason = ''; cens.fallback = f.join(',');
    cens.at = { x: lx, y: ly, z: z, band: floorAt(f[0] + 0.5, f[1] + 0.5),
      rad: Math.hypot(f[0] - sx, f[1] - sy) };
    splatLight(source, source.str);
    buildTint();
    return 1;
  }
  return 0;
}

function placeWallFixtures(cfgL, seat, ang) {
  const kinds = (cfgL.fixtures || ['PIPE', 'STRIPE', 'VENT']).filter(k => WFIX[k]);
  if (!kinds.length) return;
  /* #400 take three: the level's VOCABULARY (`fixtures`) says what a place is MADE of; its PURPOSE
     list says what a room is FOR. Rooms draw from `purpose` when the level authors one, so sector 0
     is a place with shelving in it and sector 1 is a place with tanks in it, and the long-run pass
     keeps drawing the vocabulary kinds down the corridors. */
  const purposes = (cfgL.purpose || []).filter(k => WFIX[k]);
  /* The level's OBJECT vocabulary: every kind the level authors that stands off the wall far enough to
     throw a flank (#400 take five). A long run and a room that carry only STRIPE and PIPE are covered by
     the walk and still read bare from any seat - sector 1's census is literally 12 stripes, 11 pipes and
     zero doors, vents or racks - so the long-run pass cycles THIS list, paint and object together, and the
     seat pass below has a kind to hang that is a thing rather than a band. If a level authors no object
     kind at all the list is empty and every pass behaves exactly as before. */
  const objects = kinds.concat(purposes).filter(k => FIX_EDGE.indexOf(k) >= 0);
  const N = MAP.w, cell = MAP.cell;
  const isOpen = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && cell[y * N + x] === 0;
  const isWall = (x, y) => x >= 0 && y >= 0 && x < N && y < N && cell[y * N + x] !== 0;
  const used = new Uint8Array(N * N * 4);           // one flag per (wall cell, direction), so a face
  const kindOf = new Array(N * N * 4).fill('');     // ... and which kind is on it, for the seat pass
  let placed = 0;                                   // never gets two fixtures
  const mount = (kind, ax, ay, d) => {
    const wx = ax + DIRX[d], wy = ay + DIRY[d];
    if (placed > 120 || !isWall(wx, wy)) return false;
    const k = (wy * N + wx) * 4 + d;
    if (used[k] || (WFIX_USED && WFIX_USED[k])) return false;
    const z0 = faceZ0(ax, ay, d), z1 = ceilAt(ax + 0.5, ay + 0.5), span = z1 - z0;
    if (!(span > 0.35)) return false;               // no face here to hang anything on
    used[k] = 1; kindOf[k] = kind;
    const sp = FIX_SPAN[kind] || FIX_SPAN.PIPE;
    addWFix(WFIX[kind], wx, wy, DIRX[d] !== 0 ? 0 : 1, DIRX[d] !== 0 ? ay + 0.5 : ax + 0.5,
      z0 + span * sp[0], span * sp[1] * 0.5, 0.5, FIX_DEP[kind] || 0);
    placed++;
    return true;
  };
  /* CLAIM: the one thing the room pass and the seat pass were not allowed to do (#400 take five) - take a
     face that already carries PAINT. A room whose every face is owned by a hazard band or a pipe run got
     nothing, which is the half of "one fixture per room" that still reads as a blank sheet. This may only
     ever overwrite a paint kind (STRIPE/PIPE): a face carrying a door, vent, rack, tank or sign keeps what
     it has, because replacing an object with another object is churn, not coverage. The DECOR entry is
     edited in place, so the fixture count, the lightmap and every other pass see exactly the same list -
     one kind becomes another kind on the same face at the same height. */
  const claim = (kind, ax, ay, d) => {
    const wx = ax + DIRX[d], wy = ay + DIRY[d];
    if (placed > 120 || !isWall(wx, wy)) return false;
    const k = (wy * N + wx) * 4 + d;
    if (kindOf[k] !== 'STRIPE' && kindOf[k] !== 'PIPE') return false;
    const z0 = faceZ0(ax, ay, d), z1 = ceilAt(ax + 0.5, ay + 0.5), span = z1 - z0;
    if (!(span > 0.35)) return false;
    const sp = FIX_SPAN[kind] || FIX_SPAN.PIPE;
    for (const f of DECOR_GRID[wy * N + wx] || []) {
      const along = DIRX[d] !== 0 ? ay + 0.5 : ax + 0.5;
      const fx = DIRX[d] !== 0 ? wx + 0.5 : along, fy = DIRX[d] !== 0 ? along : wy + 0.5;
      /* THE SIDE COMPARISON IS THE BUG THIS TAKE FIXES (#400 take seven, MEASURED). addWFix stores
         `side: side + 1` - 1 for an x-plane face, 2 for a y-plane face - and the DECOR census in
         tools/view.js reads that 1-based convention (`f.side === 1 ? x : y`). This line compared the
         stored value against the 0-based one, so `f.side !== 0` was TRUE FOR EVERY ENTRY, every candidate
         was skipped and claim() returned false on every call: the room pass's fallback, the seat pass's
         `mount(...) || claim(...)` and the long-run pass below all asked for a claim and all got nothing,
         while the census still printed green because claim() never moved a texture and never dropped a
         count. DBG run at this head: the long-run pass tried 6 claims on the authored level and landed 0,
         and tried 0 elsewhere because those runs already own an object. `side: side + 1` is the truth, so
         the comparison is 1 for an x-plane face and 2 for a y-plane one. */
      if (Math.abs(f.x - fx) > 0.01 || Math.abs(f.y - fy) > 0.01 || f.side !== (DIRX[d] !== 0 ? 1 : 2)) continue;
      f.tex = WFIX[kind]; f.dep = FIX_DEP[kind] || 0;
      f.z = z0 + span * sp[0]; f.hh = Math.max(0.05, span * sp[1] * 0.5);
      kindOf[k] = kind;
      return true;
    }
    return false;
  };
  /* THE SLAB SIDE, AS ONE TEST OWNED IN ONE PLACE (#400 take seven, and take eight reads it too).
     A deck edge is an air->air boundary the wall pass paints with the level's own wall family over
     [min floor, max floor] (js/40_render.js, the `riser` branch) and `canEnter` refuses, because the
     crossing is more than one quantum with no climb bit on either side (linkBoundaries' VB_BLOCK
     clause). That is the ONLY test dropFace() applies, and BOTH passes that have to answer "is the
     face in front of me a drop?" call it - the run pass below and the arrival walk in pass 4 - so the
     question is not answered twice with two predicates (#633). Read UPHILL: VB_BLOCK is set on the
     LOW side, which is the side that cannot walk it and the side that meets the face SQUARE ON at the
     end of a sight line; the downhill side sees the low deck and the geometry past it, so it is
     excluded by the predicate itself and both faces of the boundary are marked used for whoever comes
     after. Three things make a mount land rather than look correct:
     (1) KEY IT TO THE FAR CELL. The wall pass looks decor up at the cell the ray STOPPED IN, and at an
         air->air stop that is the cell the ray crossed INTO (js/40_render.js reads DECOR_MASK[my*N+mx]
         after advancing mx,my), not the cell it came from. Registering the near cell draws nothing.
     (2) SPAN FROM THE TWO FLOORS, not faceZ0/ceilAt: those describe a solid column's face and this is a
         slab side, so the span is [min(fz), max(fz)] * ZQ - 1.00 m for a one-band deck.
     (3) The >1-quantum bar is `canEnter`'s own. A one-quantum crossing is a 0.25 m kerb you walk over -
         half of it is #466's painted lip - and the fixtures probe asserts that no fixture is mounted on
         one, so the bar cannot drift down later under exposure pressure.
     Kind is always the level's PURPOSE object (RACK or TANK), never a paint band, because the face being
     furnished is the one that says what the room is FOR. Spans and stand-off are the shipped FIX_SPAN /
     FIX_DEP values; on a 1.00 m face a TANK tops out at 0.82 m, clear of the deck lip. No RNG is read. */
  const dropObjs = purposes.filter(k => k === 'RACK' || k === 'TANK');
  const dropFace = (ax, ay, d) => {
    const wx = ax + DIRX[d], wy = ay + DIRY[d];
    if (!isOpen(ax, ay) || !isOpen(wx, wy)) return 0;
    const i = ay * N + ax, j = wy * N + wx;
    return MAP.fz[j] - MAP.fz[i] > 1 && !linkedClimb(MAP.vb, MAP.feat, i, j, d);
  };
  const mountDrop = (kind, ax, ay, d) => {
    const wx = ax + DIRX[d], wy = ay + DIRY[d];
    if (placed > 120 || !dropFace(ax, ay, d)) return false;
    const kf = (wy * N + wx) * 4 + d, kn = (ay * N + ax) * 4 + (d ^ 2);   // both faces of one slab edge
    if (used[kf] || used[kn]) return false;
    const i = ay * N + ax, j = wy * N + wx;
    const z0 = MAP.fz[i] * ZQ, span = (MAP.fz[j] - MAP.fz[i]) * ZQ;      // the slab's own side
    if (!(span > 0.35)) return false;
    const sp = FIX_SPAN[kind] || FIX_SPAN.TANK;
    used[kf] = 1; used[kn] = 1; kindOf[kf] = kindOf[kn] = kind;
    addWFix(WFIX[kind], wx, wy, DIRX[d] !== 0 ? 0 : 1, DIRX[d] !== 0 ? ay + 0.5 : ax + 0.5,
      z0 + span * sp[0], span * sp[1] * 0.5, 0.5, FIX_DEP[kind] || 0);
    placed++;
    return true;
  };
  /* 1. DOOR FRAMES at the mouths the player walks through. A neck - an open cell open on exactly one
     pair of opposite sides - is the jambs' location, but it is ALSO the definition of a straight
     corridor cell, and mounting on every neck plated both walls of every corridor in steel: L0's
     spawn seat read as one pale band with a seam every metre and L0's fixCount was DOOR 56 of 59,
     which is what starved the long-run pass (#403 review). The difference is whether the PASSAGE
     CONTINUES. Along the axis of the opening, a room's doorway has a room cell on at least one side
     - a cell open perpendicular too, so the space opens up and the passage is over - while a cell in
     the middle of a straight corridor has a narrow cell on both sides and goes on forever. So: mount
     only where the passage runs out. A corridor therefore gets a frame at each mouth and nothing down
     its length, and a room-to-room door gets one at the door itself. */
  const narrowOn = (x, y, across) => isOpen(x, y) && !isOpen(x + DIRX[across], y + DIRY[across])
    && !isOpen(x - DIRX[across], y - DIRY[across]);   // open along the passage, walled across it
  for (let y = 1; y < N - 1 && placed < 56; y++) for (let x = 1; x < N - 1; x++) {
    if (!isOpen(x, y)) continue;
    const we = isOpen(x - 1, y) && isOpen(x + 1, y), ns = isOpen(x, y - 1) && isOpen(x, y + 1);
    if (we === ns) continue;                        // a room, a corner, or a dead end
    const along = we ? 0 : 1, across = we ? 1 : 0;  // the passage axis, and the axis it is walled on
    if (!narrowOn(x, y, across)) continue;          // a room's own edge cell is open on three sides
    if (narrowOn(x + DIRX[along], y + DIRY[along], across)
      && narrowOn(x - DIRX[along], y - DIRY[along], across)) continue;
    const out = narrowOn(x + DIRX[along], y + DIRY[along], across) ? along ^ 2 : along;
    if (we) { mount('DOOR', x, y, 1); mount('DOOR', x, y, 3); }
    else { mount('DOOR', x, y, 0); mount('DOOR', x, y, 2); }
    /* A sign BESIDE the mouth, on the first wall past the jambs on the side the space opens up to -
       where a "this way to the coolant" board actually goes. It is attempted, never required: a
       mount that finds no face there (or a face another fixture already owns) simply places nothing. */
    if (WFIX.BOARD) {
      const bx = x + DIRX[out], by = y + DIRY[out];
      if (isOpen(bx, by)) mount('BOARD', bx, by, 1) || mount('BOARD', bx, by, 3);
    }
  }
  /* 2. ONE FIXTURE PER ROOM, cycling the level's own kinds so sector 0 is a place with pipework and
     sector 2 is a place with vents. Faces come out in scan order, so the pick is deal-deterministic
     and no RNG is consumed: adding this pass moves no roll, no light and no prop. */
  const rooms = MAP.rooms || [];
  for (let ri = 0; ri < rooms.length; ri++) {
    const r = rooms[ri], faces = [];
    for (let y = r.y; y < r.y + r.h && faces.length < 96; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (!isOpen(x, y)) continue;
      for (let d = 0; d < 4; d++) if (isWall(x + DIRX[d], y + DIRY[d])) faces.push([x, y, d]);
    }
    /* NOT `if (!faces.length) continue` (#422): that line is what made a whole level place nothing. A
       room whose rect presents no face line still exists, still gets walked, and still has walls it is
       looking at - the visibility walk below is what mounts on them. */
    /* THE FIRST FACE TRIED IS UNCHANGED and that is deliberate: the face this pass occupies is what
       pass 3 later treats as already used, so re-picking would move long-run coverage and turn this
       increment into a placement change instead of a material one. What was MISSING was that a room
       whose first-choice face is already owned by a door frame got NOTHING - so on most deals only
       two or three rooms carried a purpose fixture at all. The walk now continues around the room's
       own faces until one takes; the starting face is the same deal-deterministic pick, so no roll,
       light or prop moves and the long-run pass still sees the same first-choice faces occupied. */
    /* A ROOM YOU CAN SEE INTO IS NEVER A BLANK SHEET (#400 take four): `faces` lists every open cell's
       wall-facing side, so its length is the room's usable perimeter. A room with more than six of them
       is a room whose far face is in view from the doorway, and one fixture on one face leaves the other
       five uninterrupted - which is exactly the frame the issue complains about. So such a room gets a
       SECOND, from the same walk and the same kind cycle. The FIRST placement is untouched (same start
       face, same walk order, same kind index), so a room that qualifies for one mounts byte-identically
       to before and pass 3 still sees the first-choice face occupied. */
    const pk0 = purposes.length ? purposes : kinds;
    /* AN OBJECT BEFORE A BAND (#400 take five): the room's own kind cycle now tries its OBJECT kinds
       first, so the fixture every room is guaranteed to carry is a rack, a tank or a vent plate rather
       than a hazard band or a sign. Order is a stable partition, so a level whose purpose list is already
       all objects (sector 2's TANK/RACK) is untouched byte for byte. */
    const pk = pk0.filter(k => FIX_EDGE.indexOf(k) >= 0).concat(pk0.filter(k => FIX_EDGE.indexOf(k) < 0));
    let got = 0;
    const need = faces.length > 6 ? 2 : 1;
    if (faces.length) {
      const start = (ri * 7 + 3) % faces.length;
      for (let k = 0; k < faces.length && got < need; k++) {
        const f = faces[(start + k) % faces.length];
        if (mount(pk[(ri + k) % pk.length], f[0], f[1], f[2])) got++;
      }
    }
    /* EVERY ROOM SAYS WHAT IT IS FOR, OR THE PASS LOOKS FURTHER (#422).
       A room's OWN rect can present no face at all: on an open deal the generator's room list is a set
       of ZONES inside one hall, so every cell on the room's perimeter is open into open and `faces`
       comes back empty. Measured at main 2941980, level 1 (RING TRANSPORT, purpose TANK/BOARD) placed
       ZERO purpose fixtures on generator seeds 3, 5 and 7 - not a thin deal, a level with the feature
       absent - and the `fixtures` vacuity row could not see it because the four deals CI walks happen
       to have interior walls. The same walk therefore continues along the room's own AXIS SIGHT LINES:
       for radius 1..FIX_VIS_MAX, every room cell whose neighbour at that radius is solid and whose
       between cells are open is a wall face the room is looking straight at, and a fixture mounted on
       it is on the wall the player standing in that room sees. Radius 1 IS the own-face case, so the
       walk costs nothing on a deal that already had faces and cannot re-place one.
       Kind choice: the room's own kind cycle first, but a kind whose patch would come out shorter than
       FIX_FIT_MIN on that face's span is swapped for the kind that fits the face, which is cause 2 of
       the issue - a BOARD on a low face is 4 cm of paint. No RNG is read, so no roll, prop or light
       moves, and a room that already took a fixture from its own faces is untouched byte for byte. */
    if (got < need) {
      const fits = (kind, ax, ay, d) => {
        const sp = FIX_SPAN[kind] || FIX_SPAN.PIPE;
        return (ceilAt(ax + 0.5, ay + 0.5) - faceZ0(ax, ay, d)) * sp[1] * 0.5 >= FIX_FIT_MIN;
      };
      for (let rad = 1; rad <= FIX_VIS_MAX && got < need; rad++) {
        for (let y = r.y; y < r.y + r.h && got < need; y++) for (let x = r.x; x < r.x + r.w && got < need; x++) {
          if (!isOpen(x, y)) continue;
          for (let d = 0; d < 4; d++) {
            let clear = true;
            for (let s = 1; s <= rad; s++) {
              const sx = x + DIRX[d] * s, sy = y + DIRY[d] * s;
              if (!isOpen(sx, sy) && s < rad) { clear = false; break; }
              if (s === rad && !isWall(sx, sy)) clear = false;
            }
            if (!clear) continue;
            const ax = x + DIRX[d] * (rad - 1), ay = y + DIRY[d] * (rad - 1);
            let kind = pk[(ri + got) % pk.length];
            if (!fits(kind, ax, ay, d)) {
              for (const alt of pk.concat(kinds)) if (fits(alt, ax, ay, d)) { kind = alt; break; }
            }
            if (mount(kind, ax, ay, d)) got++;
          }
        }
      }
    }
    /* EVERY ROOM CARRIES AN OBJECT (#400 take five, the half the walk cannot reach). If the own-face walk
       and the sight-line walk both placed nothing - every face of this room is owned, or the room rect
       presents no face and no axis sight line within FIX_VIS_MAX took a mount - the room still gets ONE
       fixture by CLAIMING a paint face: a hazard band or a pipe run on a face this room looks at becomes
       an object on that face, at the same height and the same one entry in DECOR. Replacing paint with a
       thing is this issue's remaining criterion ("not a paint band, not a pipe run"); replacing another
       OBJECT is not, and claim() refuses it. Deterministic, reads no RNG. */
    if (got < need && objects.length) {
      const own = [];
      for (let y = r.y; y < r.y + r.h && own.length < 96; y++) for (let x = r.x; x < r.x + r.w; x++) {
        if (!isOpen(x, y)) continue;
        for (let d = 0; d < 4; d++) if (isWall(x + DIRX[d], y + DIRY[d])) own.push([x, y, d]);
      }
      const st = (ri * 7 + 3) % own.length;      // the room pass's own deal-deterministic pick
      for (let k = 0; k < own.length && got < need; k++) {
        const f = own[(st + k) % own.length];
        if (claim(objects[ri % objects.length], f[0], f[1], f[2])) got++;
      }
      for (let rad = 1; rad <= FIX_VIS_MAX && got < need; rad++) {
        for (let y = r.y; y < r.y + r.h && got < need; y++) for (let x = r.x; x < r.x + r.w && got < need; x++) {
          if (!isOpen(x, y)) continue;
          for (let d = 0; d < 4; d++) {
            let clear = true;
            for (let s = 1; s <= rad; s++) {
              const sx = x + DIRX[d] * s, sy = y + DIRY[d] * s;
              if (!isOpen(sx, sy) && s < rad) { clear = false; break; }
              if (s === rad && !isWall(sx, sy)) clear = false;
            }
            if (clear && claim(objects[ri % objects.length], x + DIRX[d] * (rad - 1), y + DIRY[d] * (rad - 1), d)) { got++; break; }
          }
        }
      }
    }
  }
  /* 3. ONE ALONG EVERY LONG RUN: a straight wall you can see down for more than six metres is the
     sight line the issue names, and it is today one unbroken repeat across the whole frame.
     WHAT THIS PASS ACTUALLY DID BEFORE, MEASURED (#400 take four): a face line is a maximal stretch of
     air cells with solid on one side, and on a generated level those stretches do NOT stop at a room
     corner - a corridor leaving the room keeps the same side solid, so the run CONTINUES. The run-length
     histogram of L0's 4 x 24 face lines is {0: 2276, 1: 12, 24: 4}: every interior run is 0 or 1 cells
     and the only long ones are the four lines that run the whole 24-cell map edge to edge. So "drop one
     fixture wherever a run that long ends" placed FOUR objects per level, at the FIRST cell of a
     map-length run - i.e. at the far edge of the map, which is exactly why the owner's seven seats read
     "a fixture on a pillar at the edge of the frame" and nothing in the middle, and why lowering
     FIX_RUN_MIN from 6 m to 3 m moved the qualifying-run count not at all on L0-L2 (4, 4, 4, unchanged:
     there are no 3-5 m runs to gain). The bar was never the binding constraint; the SPACING was.
     So: walk the run and mount every FIX_REPEAT metres of it, starting once the run qualifies. A run of
     24 now carries four rather than one, and they are spread down the face the player is standing in
     front of instead of parked at the map edge. Doors and room fixtures still win the face: `used` is
     consulted per face and a mount that finds the face owned places nothing and does not consume the
     slot, so a run passing a doorway still gets its next one further along. No RNG is read anywhere in
     this pass, so the placement stays deal-deterministic and no roll, prop or light moves. */
  for (let d = 0; d < 4 && placed < 112; d++) {
    const face = DIRX[d] !== 0 ? 0 : 1;
    for (let a = 1; a < N - 1; a++) {
      let run = 0, at = null, since = 0;
      for (let b = 1; b < N - 1; b++) {
        const ax = face === 0 ? a : b, ay = face === 0 ? b : a;
        const wx = ax + DIRX[d], wy = ay + DIRY[d];
        const ok = isOpen(ax, ay) && isWall(wx, wy);
        if (!ok) {
          if (run >= FIX_RUN_MIN && at && !used[(at[1] * N + at[0]) * 4 + d])
            mount(kinds[(a + d) % kinds.length], at[0], at[1], d);
          run = 0; at = null; since = 0; continue;
        }
        if (!run) at = [ax, ay];
        run++; since++;
        /* one every FIX_REPEAT metres once the run is long enough to be a sight line at all. The
           spacing advances only when the mount PLACED something (#400 review): a face already owned by
           a doorway or a room fixture does not cost the slot, so a run that passes a door still gets
           its next fixture six metres on rather than six metres past the door. */
        if (run >= FIX_RUN_MIN && since >= FIX_REPEAT && mount(kinds[(a + d) % kinds.length], ax, ay, d))
          since = 0;
      }
      if (run >= FIX_RUN_MIN && at && !used[(at[1] * N + at[0]) * 4 + d])
        mount(kinds[(a + d) % kinds.length], at[0], at[1], d);
    }
  }
  /* 3b. AN OBJECT DOWN THE RUN, NOT ONLY PAINT (#400 take seven).
     Pass 3 covers every long run in the census, and pass 4 furnishes the two walls inside the arrival
     frame. Neither of them says what the wall DOWN A CORRIDOR is made of: pass 3 fills a run with the
     level's VOCABULARY kinds, and for L1 that vocabulary is STRIPE and PIPE - so sector 1's own
     acceptance frame, taken down the longest sight line in the level, reads "one concrete band with a
     hazard stripe on it" while the census is green, because coverage is not the same claim as an edge.
     THE PREVIOUS ATTEMPT AT THIS CYCLED THE KINDS (`runKinds = kinds.concat(objects)`) and it is the
     wrong shape: every six metres of a 24-cell run then drew an object instead of the paint the level
     was authored to wear, which measured L2 STRIPE 12 -> 0 and L0 VENT 9 -> 4 - the sector stopped
     reading as the place it is authored to be, in exchange for a taller silhouette. So this pass does
     the minimum: it looks at each qualifying run ONCE, and if the run carries no object at all it turns
     ONE of its paint faces - the one nearest the middle of the run, which is where the eye lands when
     you look down it - into an object, in place, through claim(). One kind swap per bare run: the run
     keeps its stripes and pipes, gains an edge, and the level's own vocabulary still dominates the
     count. DOOR is excluded from the pick: a run is by construction a passage that KEEPS GOING, and a
     doorway in the middle of one is the #403 finding this probe already gates on. No RNG is read, so no
     roll, prop, light or enemy moves; DECOR is edited in place, so the fixture list, the lightmap and
     every other pass see the same entries they did before with one texture swapped.
     INCREMENT THREE MAKES THAT RULE PER METRE (#400). "One object per run" was satisfied by a 24 m wall
     carrying one drum at 12 m and twenty-three metres of unbroken sheet either side of it, which is what
     the owner's own read of the four seat frames found: three of four sectors are "a long run of one wall
     material with exactly one small object on it", and the census stayed green because `bare` and
     `with an object` both ask WHETHER a run carries something, never HOW FAR YOU WALK BEFORE THE NEXT
     ONE. So the pass now walks the run and holds the OBJECT spacing at FIX_OBJ_REPEAT metres: one object
     every FIX_OBJ_REPEAT cells of face, on a FREE face (`mount`, never `claim`) so the level's own paint
     stays paint and take seven's L2 STRIPE 12 -> 0 regression cannot come back. A slot whose face is
     already owned simply does not reset the counter, so the next free face within the run takes the slot -
     the same rule pass 3 follows for vocabulary fixtures. The claim-the-middle path below stays as the
     fallback for a run that ends having gained nothing, so no run that is furnished today stops being
     furnished; a run shorter than the spacing takes it and is placed byte-identically to before. Kinds
     cycle with POSITION down the face, so a long sight line reads as a run of the sector's things rather
     than the same drum repeated every four metres. No RNG is read anywhere in this pass. */
  const runObjs = objects.filter(k => k !== 'DOOR');
  if (runObjs.length) {
    for (let d = 0; d < 4; d++) {
      const face = DIRX[d] !== 0 ? 0 : 1;
      for (let a = 1; a < N - 1; a++) {
        let run = 0, at = 0, hasObj = false, paint = [], since = 0;
        const flush = () => {
          if (run >= FIX_RUN_MIN && !hasObj) {
            const mid = at + (run >> 1);
            let best = paint.length ? paint[0] : mid;
            for (const p of paint) if (Math.abs(p - mid) < Math.abs(best - mid)) best = p;
            const want = runObjs[(a + d) % runObjs.length];
            const ax = face === 0 ? a : best, ay = face === 0 ? best : a;
            /* CLAIM FIRST: a face already wearing this level's paint takes the object in place, so the
               run keeps its fixture COUNT and only one texture moves. MOUNT is the fallback for a run
               whose faces are all free, or own only a SIGN BOARD - claim cannot fire on either. */
            if (!claim(want, ax, ay, d)) mount(want, ax, ay, d);
          }
          run = 0; at = 0; hasObj = false; paint = []; since = 0;
        };
        for (let b = 1; b < N - 1; b++) {
          const ax = face === 0 ? a : b, ay = face === 0 ? b : a;
          const wx = ax + DIRX[d], wy = ay + DIRY[d];
          if (!(isOpen(ax, ay) && isWall(wx, wy))) { flush(); continue; }
          if (!run) at = b;
          run++;
          const kd = kindOf[(wy * N + wx) * 4 + d];
          if (FIX_EDGE.indexOf(kd) >= 0) { hasObj = true; since = 0; continue; }
          if (kd === 'STRIPE' || kd === 'PIPE') paint.push(b);
          /* An object every FIX_OBJ_REPEAT metres of face. `since` counts cells since the last object,
             whether that object was placed here or already owned the face, and it advances past a slot
             whose face is taken rather than resetting, so a doorway or a room fixture inside the run
             costs the slot but not the spacing. The KIND cycles with position so the run reads as the
             sector's things rather than one thing repeated. */
          since++;
          if (run >= FIX_OBJ_REPEAT && since >= FIX_OBJ_REPEAT && placed < FIX_RUN_BUDGET
            && mount(runObjs[(a + d + b) % runObjs.length], ax, ay, d)) { hasObj = true; since = 0; }
        }
        flush();
      }
    }
  }
  /* 3c. A SLAB'S DROP FACE IS A WALL, SO IT GETS A PURPOSE OBJECT (#400, the owner's decision).
     THE MEASUREMENT THIS PASS EXISTS FOR: RING TRANSPORT's own spawn-seat sight line marches 11.5 m and
     the floor steps from 0.00 to 1.00 m at 7 m out. Every cell on that line is AIR, so `isWall(wx, wy)` -
     the predicate mount(), claim() and every walk above use to decide a face exists - is FALSE on the
     whole sight line, and the largest face in the frame carried nothing but its painted lip while
     `view.js fixtures` printed `bare 0`, because the census asks the same solid-neighbour question.
     The face is the exposed SIDE OF A FLOOR SLAB: an air->air boundary the wall stop paints with the
     level's own wall family over [min floor, max floor] (js/40_render.js, the `riser` branch), and
     `canEnter` refuses it because the crossing is more than one quantum with no climb bit on either
     side (js/20_level.js, linkBoundaries' VB_BLOCK clause). That is the ONLY test this pass uses.
     THREE THINGS MAKE IT LAND RATHER THAN LOOK CORRECT.
     (1) KEY IT TO THE FAR CELL. The wall pass looks decor up at the cell the ray STOPPED IN, and at an
         air->air stop that is the cell the ray crossed INTO (js/40_render.js reads DECOR_MASK[my*N+mx]
         after advancing mx,my), not the cell it came from. Registering the near cell draws nothing.
     (2) SPAN FROM THE TWO FLOORS, not faceZ0/ceilAt: those describe a solid column's face and this is a
         slab side, so the span is [min(fz), max(fz)] * ZQ - 1.00 m for a one-band deck.
     (3) WALK UPHILL ONLY. VB_BLOCK is set on the LOW side of a crossing (linkBoundaries tests
         fz[neighbour] - fz[cell] > 1), which is the side that cannot walk it and the side that SEES THE
         FACE SQUARE ON at the end of a sight line - the most favourable angle a 20 cm stand-off has. A
         downhill walk of the same slab edge would register the other cell and draw the same object from
         the wrong side of the deck, so the downhill direction is excluded by the predicate itself and
         both faces of the boundary are marked used for whoever comes after.
     Kind: the level's PURPOSE object kinds - RACK or TANK, never a paint band, a pipe run, a vent plate
     or a sign board, because the face being furnished is the one that says what the room is FOR. The
     span fractions and stand-off are the shipped FIX_SPAN / FIX_DEP values, unchanged; on a 1.00 m face
     a TANK tops out at 0.82 m, which keeps #466's painted deck lip (RISER_ACC_H = 0.12 m below the lip)
     clear of the object - the fixtures probe asserts that arithmetic instead of trusting it.
     One object per qualifying run at the run's middle, same FIX_RUN_MIN bar as the corridor pass, and
     no RNG read anywhere, so no roll, prop, lamp, light or enemy moves. DECOR gains entries; no existing
     entry is edited, so every fixture the other passes placed stays exactly where it was. */
  if (dropObjs.length) {
    for (let d = 0; d < 4 && placed < 112; d++) {
      const face = DIRX[d] !== 0 ? 0 : 1;
      for (let a = 1; a < N - 1; a++) {
        let run = 0, at = 0;
        const flush = () => {
          if (run >= FIX_RUN_MIN) {
            const kind = dropObjs[(a + d) % dropObjs.length];
            const mid = at + (run >> 1);                     // the middle of the run, where the eye lands
            const ax = face === 0 ? a : mid, ay = face === 0 ? mid : a;
            /* ONE OBJECT PER RUN WAS THE WHOLE PASS, AND IT IS HALF THE CLAIM (#400, take ten). The
               middle mount is the face at the END of a sight line - the one pass 4 also serves - but a
               slab side is the longest uninterrupted face a generated level has: RING TRANSPORT's spawn
               sight line marches 11.5 m of deck edge and the pass put ONE drum at its middle, leaving
               eleven metres of unbroken sheet to either side of it. The corridor pass above solved the
               same problem with FIX_REPEAT spacing (#400 take four) and this face needs it more, because
               the corridor runs it decorates are two cells wide and this one is the map edge. So: the
               middle mount FIRST, unchanged - a level whose slab side is shorter than FIX_REPEAT mounts
               byte-identically to the shipped build and keeps every record it has - and then one more
               every FIX_REPEAT metres from that middle, in both directions, each one only if mountDrop
               takes it (a face a doorway or a room fixture already owns does not consume the slot, the
               same rule the spacing in pass 3 follows). Forward before backward so the order of `used`
               claims is deterministic; no RNG is read, so no roll, prop, lamp or enemy moves. */
            /* INCREMENT FOUR PUTS THIS FACE ON THE OBJECT PITCH (#400). The spacing below ran at
               FIX_REPEAT - the spacing of ALL vocabulary fixtures, 6 m - while the corridor pass above
               was moved to FIX_OBJ_REPEAT, the shorter spacing of the level's OBJECTS, last increment.
               The same sentence is being honoured on one geometry and not the other: measured at main
               2e2907a the four CI deals hold 6 / 6 / 5 / 3 slab runs that are too short to hold two
               objects at 6 m, and the census could only gate 0 / 0 / 2 / 0 of them, so a 7 m slab side
               with one drum at 3.5 m and nothing else was green everywhere but the frame. A slab side is
               also the LONGEST face a generated level has, so it is the face where a 2 m gap between the
               pitch and the promise shows. So the step is FIX_OBJ_REPEAT here too - middle mount FIRST,
               unchanged, then one every FIX_OBJ_REPEAT metres in both directions, the KIND cycling with
               position exactly as the corridor spacing does so a deck edge reads as a run of the
               sector's things rather than one drum repeated. The budget guard is FIX_RUN_BUDGET, the
                 same stop the corridor spacing uses: the pillar and arrival passes run AFTER this one and
               an unbounded slab pass would spend the cap they need. No RNG is read, so no roll, prop,
               lamp, light or enemy moves; a slab side shorter than one object spacing still takes only
               its middle mount and is placed byte-identically to the shipped build. */
            if (mountDrop(kind, ax, ay, d)) {
              for (let s = mid + FIX_OBJ_REPEAT; s < at + run; s += FIX_OBJ_REPEAT) {
                if (placed >= FIX_RUN_BUDGET) break;
                mountDrop(dropObjs[(a + d + s) % dropObjs.length], face === 0 ? a : s, face === 0 ? s : a, d);
              }
              for (let s = mid - FIX_OBJ_REPEAT; s >= at; s -= FIX_OBJ_REPEAT) {
                if (placed >= FIX_RUN_BUDGET) break;
                mountDrop(dropObjs[(a + d + s) % dropObjs.length], face === 0 ? a : s, face === 0 ? s : a, d);
              }
            }
          }
          run = 0; at = 0;
        };
        for (let b = 1; b < N - 1; b++) {
          const ax = face === 0 ? a : b, ay = face === 0 ? b : a;
          if (!dropFace(ax, ay, d)) { flush(); continue; }
          if (!run) at = b;
          run++;
        }
        flush();
      }
    }
  }
  /* 3d. A PILLAR OR A STUB IS FURNISHED TOO (#400, increment two). Every pass above stops at a face line
     of FIX_RUN_MIN cells, so the side of a one-cell column and the end face of a stub wall - the two
     geometries the issue names by name - carry nothing at all: measured at main 4fdc0d7 the four CI deals
     hold 35 / 14 / 65 / 6 face lines under that bar and only 20 / 4 / 24 / 0 of them own anything, so on
     RING TRANSPORT ten faces the player walks past were never looked at by a pass that could place one.
     The bar this pass uses is GEOMETRY, not length: a solid cell with FIX_FREE_AIR open sides cannot be a
     partition, it is a thing standing in the room, and every one of its faces is then a face the player
     circles. A corner cell of a normal wall has two open sides and is left to pass 3, which already owns
     the run it belongs to, so this adds faces and does not re-plate a wall that is already furnished.
     One object per face line at its middle, kind cycling the level's OBJECT vocabulary (runObjs - paint
     kinds excluded, because a band on a one-cell face is a smudge and the issue's own definition of done
     says "not a paint band"), claim before mount so a face already wearing this level's paint gains an
     edge instead of a second fixture. No RNG is read, so no roll, prop, lamp, light or enemy moves. */
  const freeStanding = (x, y) => {
    let air = 0;
    for (let q = 0; q < 4; q++) if (isOpen(x + DIRX[q], y + DIRY[q])) air++;
    return air >= FIX_FREE_AIR;
  };
  if (runObjs.length) {
    for (let d = 0; d < 4 && placed < 112; d++) {
      const face = DIRX[d] !== 0 ? 0 : 1;
      for (let a = 1; a < N - 1; a++) {
        let run = 0, at = 0;
        const flush = () => {
          if (run > 0 && run < FIX_RUN_MIN) {
            const mid = at + (run >> 1);
            const ax = face === 0 ? a : mid, ay = face === 0 ? mid : a;
            const wx = ax + DIRX[d], wy = ay + DIRY[d];
            const kind = runObjs[(a + d) % runObjs.length];
            /* TWO FACES, ONE BAR. A short face line is either the side of a solid column that stands free
               (FIX_FREE_AIR open sides, so it is not a partition) or the side of a floor slab the run pass
               has no other way to reach - the slab side is furnished by `dropFace`, the test pass 3c owns,
               and it needs no open-side test because a slab side is free-standing by construction. */
            if (isWall(wx, wy)) {
              if (freeStanding(wx, wy)) mount(kind, ax, ay, d);
            } else if (dropFace(ax, ay, d)) {
              mountDrop(dropObjs.length ? dropObjs[(a + d) % dropObjs.length] : kind, ax, ay, d);
            }
          }
          run = 0; at = 0;
        };
        for (let b = 1; b < N - 1; b++) {
          const ax = face === 0 ? a : b, ay = face === 0 ? b : a;
          const wx = ax + DIRX[d], wy = ay + DIRY[d];
          if (!(isOpen(ax, ay) && (isWall(wx, wy) || dropFace(ax, ay, d)))) { flush(); continue; }
          if (!run) at = b;
          run++;
        }
        flush();
      }
    }
  }
  /* 4. THE WALL YOU ARRIVE FACING (#400 take five; TAKE SIX re-anchors it on the heading the seat
     actually gets). Every pass above answers the WALL a player walks past; none of them answers the wall a
     player WAKES IN FRONT OF. Sector 1's own seat frame is one long grey face and the census is green
     because the coverage it counts is the walk, not the picture. This pass stands at the deal's own spawn
     square, walks the axis sight lines out to FIX_VIS_MAX and requires the first wall each one meets to
     carry an OBJECT. If it already carries one (a doorway, a vent plate, a rack, a tank) the direction is
     satisfied and nothing is placed - so on a deal whose arrival walls are already furnished this pass is a
     no-op and the level's bytes do not move. If the face carries only paint the pass CLAIMS it; if the
     face is free it mounts one. FIX_SEAT_MIN skips the wall the seat is touching (half a metre from the
     eye, it fills the frame and reads as a wall, not as an object). Two directions per level is enough to
     fill a 71-degree frame without lining a ward with drums. No RNG is read, so no roll, prop or light
     moves - the pass reads the grid, the seat square and the seat's own heading, all of which exist before
     it runs.
     TAKE SIX, AND WHY THE ORDER IS NOW DERIVED AND NOT FIXED. #421 turned the arrival seat: `P.ang` is
     `seatFacing(...)`, the atan2 from the seat to the face of the nearest deck in reach, and that is not
     generally an axis direction. Walking the four axes in the fixed order 0,1,2,3 then furnished the two
     walls the OLD literal 0.6 faced, which on the two turned sectors are not the walls inside the frame
     the player wakes in - the guarantee this pass exists to give had come unanchored from the heading the
     generator actually uses. So the four directions are now sorted by how far the seat's OWN bearing sits
     off them, and the walk takes the face the bearing falls in FIRST, then the next one inside the frame.
     The best direction is always within 45 degrees of the bearing, so the primary face is never skipped;
     a direction further off the frame than FIX_SEAT_ARC is outside the picture and is left to the long-run
     pass, which is what keeps a wall behind the player from being furnished for a camera that cannot see
     it. With no heading handed in (a caller that predates #421) the errors are 0.6 rad and so the order is
     the order take five walked - the old behaviour is this function's fallback, not a second code path. */
  if (seat && objects.length) {
    const sx = seat[0] | 0, sy = seat[1] | 0;
    const dirAng = [0, Math.PI / 2, Math.PI, -Math.PI / 2];   // the bearing of DIRX/DIRY direction d
    const a0 = typeof ang === 'number' ? ang : 0.6;
    /* TAKE NINE: MARCH THE BEARING INSTEAD OF APPROXIMATING IT WITH FOUR AXES. The order below is the
     best an AXIAL walk can do with a turned camera, and it is still an approximation of the picture.
     `seatFacing` turns the arrival seat to the face of the nearest deck in reach, which is generally not
     an axis direction, so the nearest axis can sit 42 degrees off what the player is shown: on the deal
     the probe deals, L0's furnished lip is inside FIX_SEAT_ARC and OUTSIDE the 71-degree frame (its
     arrival frame came back byte-identical to main's at PR #672), and L3's four axis lines meet no
     furnishable face at all even though its own bearing crosses a 1.00 m lip at 4 m. So walk the bearing
     itself. This is the SAME walk with the SAME stops and no third one: a solid cell (mount, or claim a
     face that carries only paint) and a blocked uphill crossing (`dropFace`, mounted on the slab side at
     the far cell). The one difference is that the direction mounted on is the axis of the boundary the
     ray actually crossed, which is what the renderer looks decor up for at that stop. FIX_SEAT_MIN still
     declines a face the seat is standing against and FIX_VIS_MAX still bounds the sight line, with the
     same meanings as in the axis walk below, and it runs only when a heading is handed in, so the
     documented no-heading fallback stays exactly the walk it was. No RNG is read. */
    const marchSeat = (a1, want) => {
      const ex = sx + 0.5, ey = sy + 0.5, dx = Math.cos(a1), dy = Math.sin(a1);
      let cx = sx, cy = sy;
      const ux = Math.abs(dx) < 1e-9 ? Infinity : Math.abs(1 / dx);
      const uy = Math.abs(dy) < 1e-9 ? Infinity : Math.abs(1 / dy);
      let tx = dx > 0 ? (cx + 1 - ex) / dx : dx < 0 ? (cx - ex) / dx : Infinity;
      let ty = dy > 0 ? (cy + 1 - ey) / dy : dy < 0 ? (cy - ey) / dy : Infinity;
      for (let step = 0; step < 4 * FIX_VIS_MAX; step++) {
        let d, ax, ay, nx, ny;
        if (tx < ty) { d = dx > 0 ? 0 : 2; ax = cx; ay = cy; nx = cx + DIRX[d]; ny = cy; tx += ux; cx = nx; }
        else { d = dy > 0 ? 1 : 3; ax = cx; ay = cy; nx = cx; ny = cy + DIRY[d]; ty += uy; cy = ny; }
        const rad = Math.max(Math.abs(nx - sx), Math.abs(ny - sy));
        if (rad > FIX_VIS_MAX) break;                    // further than the frame can resolve a face
        if (isWall(nx, ny)) {
          if (rad < FIX_SEAT_MIN) return false;          // the face the seat is standing against
          if (FIX_EDGE.indexOf(kindOf[(ny * N + nx) * 4 + d]) >= 0) return true;
          return mount(want, ax, ay, d) || claim(want, ax, ay, d);
        }
        if (!isOpen(nx, ny)) return false;               // off the map: nothing seen
        if (dropFace(ax, ay, d)) {
          if (rad < FIX_SEAT_MIN) return false;
          const kf = (ny * N + nx) * 4 + d, kn = (ay * N + ax) * 4 + (d ^ 2);
          if (FIX_EDGE.indexOf(kindOf[kf] || kindOf[kn]) >= 0) return true;
          return dropObjs.length > 0
            && mountDrop(dropObjs[(d + sy) % dropObjs.length], ax, ay, d);
        }
      }
      return false;
    };
    /* The march does NOT draw on the axis walk's budget: the budget is "two directions of the picture are
       answered", and spending it on the bearing face would drop the side face the walk already furnished
       (measured: L0's fixCount fell 39 -> 38 and L1's 37 -> 36, i.e. a denser frame bought by a sparser
       room). Where the two meet the SAME face the dedupe below collapses them into one mount, so the only
       level that gains a fixture is the one whose bearing meets a face no axis line reached. */
    if (typeof ang === 'number') marchSeat(a0, objects[sy % objects.length]);
    const order = [0, 1, 2, 3].map(d => {
      let e = a0 - dirAng[d];
      while (e > Math.PI) e -= 2 * Math.PI;
      while (e < -Math.PI) e += 2 * Math.PI;
      return { d: d, e: Math.abs(e) };
    }).sort((p, q) => p.e - q.e || p.d - q.d);
    let seatGot = 0;
    for (let oi = 0; oi < order.length && seatGot < FIX_SEAT_N; oi++) {
      if (order[oi].e > FIX_SEAT_ARC) break;        // sorted: everything past this is out of frame
      const d = order[oi].d;
      for (let rad = 1; rad <= FIX_VIS_MAX; rad++) {
        const ax = sx + DIRX[d] * rad, ay = sy + DIRY[d] * rad;
        if (!isOpen(ax, ay)) break;                      // blocked: nothing past this is seen from here
        if (!isWall(ax + DIRX[d], ay + DIRY[d])) {
          /* TAKE EIGHT (#400 pm decision): THE FACE IN FRAME CAN BE A SLAB SIDE, NOT A SOLID COLUMN.
             `continue` above walked the sight line OVER a deck edge and furnished the solid wall BEHIND
             the raised deck, so the pass counted the direction satisfied while the face filling the
             frame stayed bare - measured on the deal this probe deals, three of the four sectors' arrival
             lines cross a blocked 1.00 m drop (L0 ~9.5 m, L1 ~7 m, L3 ~4 m). So the walk asks dropFace(),
             the test pass 3c already owns, and STOPS where it says the ray stops: past a lip the eye
             resolves the slab side, not the wall a ray reaches after walking over the deck. Where the
             level authors no purpose object kind this pass has nothing to mount and the old walk-on is
             kept, so no level loses the fixture it already had; where 3c's run middle already landed on
             this face the direction counts satisfied and NO byte moves. */
          if (dropFace(ax, ay, d)) {
            if (rad >= FIX_SEAT_MIN) {
              const kf = ((ay + DIRY[d]) * N + (ax + DIRX[d])) * 4 + d;
              const kn = (ay * N + ax) * 4 + (d ^ 2);           // the same slab edge, other side
              if (FIX_EDGE.indexOf(kindOf[kf] || kindOf[kn]) >= 0) seatGot++;
              else if (dropObjs.length
                && mountDrop(dropObjs[(d + sy) % dropObjs.length], ax, ay, d)) seatGot++;
            }
            break;
          }
          continue;
        }
        if (rad >= FIX_SEAT_MIN) {
          const k = ((ay + DIRY[d]) * N + (ax + DIRX[d])) * 4 + d;
          const want = objects[(d + sy) % objects.length];
          if (FIX_EDGE.indexOf(kindOf[k]) >= 0) seatGot++;
          else if (mount(want, ax, ay, d) || claim(want, ax, ay, d)) seatGot++;
        }
        break;
      }
    }
  }
  MAP.fixCount = placed;                            // read by view.js fixtures
}
/* ---------------- ceiling fittings (#413) ----------------
   Half the delivered frame is ceiling and NOTHING was on it: every static light in the game hung
   LHOVER (0.78 m) above its own floor, so nothing above head height ever emitted and the largest
   surface a player sees was also the emptiest. This puts a source ON the ceiling over each room's
   main circulation, and one above any floor lamp the room list does not already cover.
   It rides the existing splat path rather than adding an array to forget to un-splat: the entry is
   an ordinary static lamp LIGHTS entry, at the ceiling plane, carrying `band` = the floor it hangs
   over so the kernel's band test still recognises its own room (see splatLight). The renderer needs
   no new pass - drawLightGlow projects the light's OWN altitude, so the glow now lands on the sheet
   instead of at knee height, and the per-column light every ceiling pixel already reads falls off
   around the fitting instead of only around a lamp standing on the deck.
   No RNG is drawn here, so adding this moves no roll, no prop and no enemy. */
const CFIX_HANG = 0.12;                    // a fitting's lens sits under the slab, not inside it
const CFIX_TRAY_H = 2.35;                  // metres above its own deck a hanging lens comes down to:
                                           // eye height 1.62 + 0.7 of clearance. Higher and a fitting in
                                           // a 6 m vault is above the top row of the frame (the ceiling
                                           // pass draws no pixel steeper than ~26 deg, so nothing closer
                                           // than ~2x the headroom appears at all); lower and it is an
                                           // obstacle you walk into.
const CFIX_DROP_MIN = 0.6;                 // below this the pendant and a flush plate are the same
                                           // picture, so the cheap flush plate draws instead
const CFIX_MIN_CLEAR = 1.7;                // a ceiling this low is above your hairline, not your eye
const CFIX_SEP = 3.0;                      // metres between fittings, so a room is not a grid of them
const CFIX_ENTRY_MIN = 3.0;                // metres AHEAD of the seat the entry fitting goes
const CFIX_ENTRY_MAX = 5.5;                // ...and its reach. Neither end is taste, see pass 0.
function placeCeilFixtures(cfgL, seatX, seatY) {
  if (!ceilFixEnabled()) return;
  const N = MAP.w, cell = MAP.cell;
  const isOpen = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && cell[y * N + x] === 0;
  /* The renderer needs to know WHICH cell has a fitting overhead, not just that one exists somewhere
     in the level: the ceiling pass reads one byte per cell, exactly like DECAL_MASK, and draws the
     plate (js/10_assets.js CFIX.STRIP) on that cell's own ceiling plane. Allocated here so a level
     built with the fittings suppressed (LAMPS=off, see ceilFixEnabled) has no array at all and the
     ceiling pass costs it nothing - which is also what keeps flatparity's PARITY counterfactual
     byte-identical. */
  MAP.ceilFix = new Uint8Array(N * N);
  /* The hanging ones, as a list rather than a grid: a level carries 3-8 of them, and the pendant pass
     wants to iterate fittings, not cells. Positions only - no light value lives here, so there is
     nothing to un-splat and nothing to forget (AGENTS.md: light stays one value per column). */
  MAP.ceilPanes = [];
  const hung = [];
  let entry = null;                             // pass 0's fitting, the one the SWING may turn toward the door
  const hang = (x, y, sep) => {
    const cz = ceilAt(x, y), fl = floorAt(x, y);
    if (!(cz - fl >= CFIX_MIN_CLEAR)) return false;
    for (let k = 0; k < hung.length; k++)
      if (Math.hypot(hung[k][0] - x, hung[k][1] - y) < (sep || CFIX_SEP)) return false;
    hung.push([x, y]);
    const gx = x | 0, gy = y | 0;                       // BOTH axes tested before the index: one cell
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return false;
    const ci = gy * N + gx;
    /* FLUSH in a low room, HUNG in a tall one. A plate painted on the slab is one the frame can only
       draw from about 2x the headroom away, because the ceiling pass solves each row against the slab
       and no ray steeper than the frame's top row reaches it sooner; in a 2.6 m corridor that is 1.5 m
       and the fitting is on screen the moment you walk in, and in a 6 m vault it is 9 m, which is why
       ABATOIR CORE's POOL row reads n/a while the other three levels answer it. A tall room therefore
       gets the lens let down on its own stem to CFIX_TRAY_H above the deck (js/40_render.js
       drawCeilPendants draws that rod and panel from MAP.ceilPanes), and a low room keeps the flush
       plate, byte for byte what it was.
       The ceiling byte says WHICH of the two the cell has, because the flush draw sites read it:
       1 = the full plate (housing AND lit diffuser) on the slab, 2 = the CANOPY ONLY. A hanging
       fitting's lens is drawn by the pendant pass on the panel plane, so painting the diffuser on the
       slab as well would be one fitting as two bright rectangles joined by a stem - the #456 review
       found exactly that on every tall-room frame. Byte 2 keeps the mount the stem bolts to and drops
       the lens; byte 1 is the picture a low room has always drawn. */
    const pz = fl + Math.min(cz - fl - CFIX_HANG, CFIX_TRAY_H);
    const hungDown = cz - pz >= CFIX_DROP_MIN;
    MAP.ceilFix[ci] = hungDown ? 2 : 1;        // 1 = plate on the slab, 2 = canopy only (lens hangs)
    if (hungDown) MAP.ceilPanes.push({ x: x, y: y, z: pz, gx: gx, gy: gy, top: cz, cell: ci });
    LIGHTS.push({ x: x, y: y, z: pz, band: fl, r: 5.4, str: 0.55, col: cfgL.lampCol, stat: 1, ceil: 1 });
    return true;
  };
  /* 0. OVER THE ENTRANCE, and AHEAD of it. `rooms` and the lamp list both miss the square a player
     first stands in on some deals - and on ABATOIR CORE the spawn sweep delivered no fitting at all in
     any pose (`surface`'s POOL row reads n/a there), so the level whose ceiling is 47 % of its frame
     is the one whose fittings you never see. The entry is circulation by definition, so guarantee it.
     AHEAD rather than ON: the ceiling sheet is only drawn past the row its own height projects, so a
     fitting directly overhead enters the frame from about 2x the ceiling-headroom metres out - a
     plate at the seat's own cell is a fitting you stand under and never look at. The ring is therefore
     3.0-5.5 m from the seat, on the seat's OWN band (a fitting two storeys up is not the entry room's),
     and it carries a source of its own like every other fitting, so `surface`'s POOL census - which
     reads the `ceil` entries on LIGHTS - can see it and its counterfactual can un-author it. */
  if (isFinite(seatX) && isFinite(seatY)) {
    const sband = floorAt(seatX, seatY);
    let pick = null;
    for (let r = CFIX_ENTRY_MIN; r <= CFIX_ENTRY_MAX + 1e-9 && !pick; r += 0.5) {
      for (let a = 0; a < 8; a++) {
        const ang = a * Math.PI / 4;
        const x = seatX + Math.cos(ang) * r, y = seatY + Math.sin(ang) * r;
        if (!isOpen(x | 0, y | 0)) continue;
        if (Math.abs(floorAt(x, y) - sband) > 0.01) continue;
        pick = [x + 0.5, y + 0.5];
      }
    }
    /* ...but a fitting the arriving player cannot SEE is the defect this issue was raised against, not
       the fix for it. The ring above is swept about the WORLD axes while the seat is delivered facing
       `seatFacing(seat, cfgL.seatAng)` - the same call `P.ang` is assigned from further down this file,
       which draws no RNG and reads only the grid and the risers, so asking it here moves no roll, prop
     * or light. About that heading the eight compass rays sit at -0.60, +0.19 and +0.97 rad and the lens
     spans atan(cfg.plane) = 0.62 rad, so a pick on the far side of the ring hangs the entry room's
     fitting behind the player's right shoulder: PR #480 measured 1.15 rad off-axis on three of the four
     sectors, which is why those arrival frames show a bare sheet.
     THE RULE, and it is the smallest one that meets the criterion: a fitting the frame ALREADY shows is
     not touched - that sector keeps main's bytes and main's arrival exposure with it - and a fitting that
     sits outside the delivered view is SWUNG INTO IT along its own ring, by the fewest degrees that land
     inside the lens. Same ring because a splat is a radial disc: a source slid along its own ring leaves
     the light AT THE SEAT where it was and only turns the pool, while a source moved inward or outward
     moves the pool's centre, which measured 5-11 lumas on the deck the player wakes in (two variants,
     one of which also cost `surface`'s ROOF row a sector). The SWING HAPPENS AT THE END of this function,
     after every other pass has hung what it wants, and that ordering is not cosmetic: pass 1 skips a room
     centre already inside CFIX_SEP of a fitting, so an entry fitting moved BEFORE pass 1 silently deletes
     a different room's fitting - measured on THE STACK, where the deal went from 4 fittings to 3 and its
     arrival deck went down 11 lumas with it. Asking the question last means every other fitting is
     already placed, `hung` is complete, and this relocation can move exactly one source and no other. */
    if (pick) { if (hang(pick[0], pick[1], CFIX_SEP)) entry = [pick[0], pick[1]]; }
  }
  /* 1. ONE OVER EVERY ROOM, at its centre. `rooms` is the generator's own list, and a room centre is
     the room's circulation by construction - where a fixture and a wire would actually run. A pillar
     can sit on the centre (the scatter pass allows it), so walk out in rings to the first open cell
     INSIDE that room rather than hanging a fitting inside a slab. */
  for (const r of (MAP.rooms || [])) {
    if (isOpen(r.cx, r.cy) && hang(r.cx + 0.5, r.cy + 0.5)) continue;
    const span = Math.max(r.w, r.h);
    outer: for (let rad = 1; rad <= span; rad++) {
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
        const x = r.cx + dx, y = r.cy + dy;
        if (x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h) continue;
        if (isOpen(x, y) && hang(x + 0.5, y + 0.5)) break outer;
      }
    }
  }
  /* 2. ABOVE THE CIRCULATION THE ROOM LIST DOES NOT COVER. Corridors, authored plans like THE STACK
     (which has no `rooms` at all) and any room whose centre is too low for a fitting are reached
     here: walk the static lamps the generator and the authored plan already placed - lamps are put on
     walkable ground by construction - and hang a fitting over the ones no room fitting is near. The
     separation is wider than pass 1's so this FILLS GAPS rather than stacking a second lamp on the
     first: two sources in one column is the double-lighting that would move the exposure window. */
  const nLights = LIGHTS.length;
  for (let i = 0; i < nLights; i++) {
    const L = LIGHTS[i];
    if (!L.stat || L.ceil) continue;
    hang(L.x, L.y, 7.0);
  }
  MAP.ceilFixCount = hung.length;                  // read by view.js surface / fixtures
  /* THE SWING, run last - see pass 0's note for why it cannot run first. One fitting per entry room is
     hung before this point, exactly where main hung it; this block can only move that one, and only when
     the delivered frame could not see it. Nothing here draws a die or writes a height. */
  if (entry && isFinite(seatX) && isFinite(seatY)) {
    const sband = floorAt(seatX, seatY);
    const faceAng = seatFacing(seatX, seatY, cfgL.seatAng);
    const half = Math.atan(cfg.plane);
    const offAxis = (x, y) => {
      let e = Math.atan2(y - seatY, x - seatX) - faceAng;
      while (e > Math.PI) e -= Math.PI * 2;
      while (e < -Math.PI) e += Math.PI * 2;
      return Math.abs(e);
    };
    // Line of sight as well as bearing: a square around a corner is inside the lens and behind a wall,
    // and the criterion is a fitting you can SEE above the room you wake in, not a byte in `ceilFix`.
    const inFrame = (x, y) => offAxis(x, y) <= half && los(seatX, seatY, x, y);
    if (!inFrame(entry[0], entry[1])) {
      const r0 = Math.hypot(entry[0] - seatX, entry[1] - seatY);
      // `hang`'s spacing refusal, asked WITHOUT its writes, and EXCLUDING the square being swung: the
      // entry fitting is about to leave that square, so it must not veto its own replacement.
      const clearOf = (x, y) => {
        for (let k = 0; k < hung.length; k++) {
          const h = hung[k];
          if (Math.abs(h[0] - entry[0]) < 1e-6 && Math.abs(h[1] - entry[1]) < 1e-6) continue;
          if (Math.hypot(h[0] - x, h[1] - y) < CFIX_SEP) return false;
        }
        return true;
      };
      let best = null, bestJ = 99;
      for (let j = -4; j <= 4; j++) {
        const ang = faceAng + j * (half / 4);
        const x = seatX + Math.cos(ang) * r0, y = seatY + Math.sin(ang) * r0;
        if (Math.abs(j) >= bestJ) continue;           // the nearest in-view bearing wins
        if (!isOpen(x | 0, y | 0)) continue;
        if (Math.abs(floorAt(x, y) - sband) > 0.01) continue;
        if (!inFrame(x + 0.5, y + 0.5)) continue;
        if (!(ceilAt(x + 0.5, y + 0.5) - floorAt(x + 0.5, y + 0.5) >= CFIX_MIN_CLEAR)) continue;
        if (!clearOf(x + 0.5, y + 0.5)) continue;
        best = [x + 0.5, y + 0.5]; bestJ = Math.abs(j);
      }
      if (best) {
        /* MOVE, do not add, and do it by UNMAKING what `hang` wrote and calling `hang` once on the new
           square: the byte on the old ceiling goes back to bare slab, the old pane comes out of the
           pendant list, the LIGHTS entry it pushed comes out too, and its square comes out of `hung` so
           `hang`'s own spacing refusal cannot veto the replacement over a fitting that is no longer there.
           One code path writes a fitting - `hang` - so the object, its light and its mount cannot drift
           apart, which is the invariant #462 was paid for. This all runs BEFORE the splat loop that bakes
           LIGHTS into MAP.light (js/20_level.js:3231, :4090), so there is nothing to un-splat and no
           second light array to forget (AGENTS.md). */
        const oi = (entry[1] | 0) * N + (entry[0] | 0);
        if (oi >= 0 && oi < MAP.ceilFix.length) MAP.ceilFix[oi] = 0;
        for (let k = MAP.ceilPanes.length - 1; k >= 0; k--)
          if (Math.abs(MAP.ceilPanes[k].x - entry[0]) < 1e-6 && Math.abs(MAP.ceilPanes[k].y - entry[1]) < 1e-6) MAP.ceilPanes.splice(k, 1);
        for (let k = LIGHTS.length - 1; k >= 0; k--)
          if (LIGHTS[k].ceil && Math.abs(LIGHTS[k].x - entry[0]) < 1e-6 && Math.abs(LIGHTS[k].y - entry[1]) < 1e-6) LIGHTS.splice(k, 1);
        for (let k = hung.length - 1; k >= 0; k--)
          if (Math.abs(hung[k][0] - entry[0]) < 1e-6 && Math.abs(hung[k][1] - entry[1]) < 1e-6) hung.splice(k, 1);
        // NEVER FEWER, whatever else this decides: a deal that carried a fitting before this block ran
        // carries one after it. If the new square refuses `hang` for any reason this did not predict, the
        // old one is hung back - the picture stays main's, which is the worse-looking outcome only for
        // this issue, and never a room that lost its ceiling light on the way.
        if (!hang(best[0], best[1], CFIX_SEP)) hang(entry[0], entry[1], CFIX_SEP);
      }
    }
  }
}
function addDecal(o) {
  const N = MAP.w, cx = clamp(o.x | 0, 0, N - 1), cy = clamp(o.y | 0, 0, N - 1), ci = cy * N + cx;
  o.cell = ci; o.life = o.life || 40; o.a = o.a === undefined ? 1 : o.a;
  // the floor sampler maps world offsets to texels with inv; without it every splat
  // sampled texel (0,0) - a transparent corner - so ground decals never drew
  if (o.inv === undefined) o.inv = 1 / (2 * (o.r || 0.1));
  DECALS.push(o);
  if (!DECAL_GRID[ci]) DECAL_GRID[ci] = [];
  DECAL_GRID[ci].push(o); DECAL_MASK[ci] = 1;
  while (DECALS.length > 180) removeDecal(DECALS[0]);
}
function removeDecal(o) {
  const i = DECALS.indexOf(o);
  if (i >= 0) DECALS.splice(i, 1);
  const g = DECAL_GRID[o.cell];
  if (g) { const j = g.indexOf(o); if (j >= 0) g.splice(j, 1); if (!g.length) { DECAL_GRID[o.cell] = null; DECAL_MASK[o.cell] = 0; } }
}
function updateDecals(dt) {
  for (let i = DECALS.length - 1; i >= 0; i--) {
    const d = DECALS[i];
    d.life -= dt;
    if (d.life < 6) d.a = d.a0 === undefined ? (d.a0 = d.a) * Math.max(0, d.life / 6) : d.a0 * Math.max(0, d.life / 6);
    if (d.life <= 0) removeDecal(d);
  }
}
/* A hole punched in a wall face carries ABSOLUTE altitude (#120). The old clamp to [0.12, 0.88] meant
   "the middle of the face" only while every face spanned 0..1; the renderer solves dc.z as a world height
   (js/40_render.js: syTop = horizon + (eyeZ - (dc.z + dc.r)) * hpx), so above the datum the hole was
   painted into the floor slab of a room whose floor was higher than 0.88 - and the caller's h.z < 0.96
   window, testing an absolute altitude against the same flat window, usually dropped the mark first.
   A face against a SOLID column spans from the higher of the two floors to the ceiling plane of the AIR
   side; a face between two OPEN cells is the side of a floor slab and spans [min floor, max floor]. Those
   are the two windows below, each inset by the mark's own radius so a disc cannot hang over a band it was
   not punched in. The hit point lies on the boundary, so the face is the pair of cells sharing the integer
   line it hit; isSolid reads an off-map cell as solid, so the map edge resolves to the cell that exists. */
function addWallMark(x, y, z, side, kind) {
  if (side === undefined) return;
  const r = 0.11 + Math.random() * 0.04;
  const b = Math.round(side ? y : x);
  const c1 = side ? [x | 0, b - 1] : [b - 1, y | 0];
  const c2 = side ? [x | 0, b] : [b, y | 0];
  const air = isSolid(c1[0] + 0.5, c1[1] + 0.5) ? c2 : c1;
  const wall = air === c1 ? c2 : c1;
  const fAir = floorAt(air[0] + 0.5, air[1] + 0.5), fWall = floorAt(wall[0] + 0.5, wall[1] + 0.5);
  /* The air->air case had the WRONG rule until #15's last item, and the reason it was invisible is
     arithmetic: ceilAt of the LOWER cell is floor + max(1 unit, the slabs above) = the UPPER cell's floor,
     so "min of the two ceilings" equals max floor exactly, the window [max floor, min ceiling] has zero
     height on every riser, and clamp pinned every mark to maxFloor + r - above the strip the wall pass
     paints (js/40_render.js:864 draws an air->air boundary as the slab side [min, max], #100 and #192,
     gated by `cull`'s step rows). A shot reaches this line: hitscan reports a riser as a wall hit
     (js/30_entities.js:149, `wall: riser || ...`, `side: riser ? bx.side : wall.side`), so a bullet hole
     in a step has been drawn above the step, on the band's own wall, not on the riser. A strip thinner
     than the disc is CENTRED rather than pinned to its bottom edge - a one-quantum tread is 0.25 m and
     the disc is 0.22-0.30 m, so no centre-free position exists inside it. */
  const bothAir = !isSolid(c1[0] + 0.5, c1[1] + 0.5) && !isSolid(c2[0] + 0.5, c2[1] + 0.5);
  const z0 = bothAir ? Math.min(fAir, fWall) : Math.max(fAir, fWall);
  const z1 = bothAir ? Math.max(fAir, fWall) : ceilAt(air[0] + 0.5, air[1] + 0.5);
  const zLo = z0 + r, zHi = z1 - r;
  addDecal({ x, y, z: zHi >= zLo ? clamp(z, zLo, zHi) : (z0 + z1) * 0.5, r, side: side + 1,
    tex: kind === 'scorch' ? DECAL.scorch : DECAL.bullet, a: 0.9 });
}
function addGroundSplat(x, y, r, kind) {
  const tex = kind === 'goo' ? DECAL.goo : kind === 'scorch' ? DECAL.scorch : kind === 'dust' ? DECAL.dust : DECAL.blood;
  if (kind === 'dust') { addDecal({ x: x + rnd(0.1, -0.1), y: y + rnd(0.1, -0.1), z: 0.01, r, tex, a: 0.3, life: 12 }); return; }
  addDecal({ x: x + rnd(0.14, -0.14), y: y + rnd(0.14, -0.14), z: 0.01, r, tex, a: kind === 'scorch' ? 0.85 : 0.8, life: 55 });
}

/* Whether the coverage top-up may author lamps at all (#204). The shipped answer is yes, always; the
   ONE reason it exists is tools/view.js's LAMPS=off knob, which runs the generator with the top-up
   suppressed so the flat-parity triple can mean what it claims (see flatparity's header). It is a
   function rather than a constant so the probe can reassign the global - the same handle style the
   probes already use on groundPixel and castGround - and it is read ONCE per level, at author time,
   so the suppression removes lamps from the record rather than deleting them after the world was
   built around them. Nothing else in the generator consults it. */
function topUpEnabled() { return true; }
/* #353's pairing pass, in the same idiom: ONE call site so `OVERLOOK=off node tools/view.js alt|sight`
   runs the deal without it and the overlook rows are seen to fail. A row that has never been seen to
   fail has not been tested (AGENTS.md). */
function overlookEnabled() { return true; }
/* #353's ninth candidate region, in the same idiom as the two above: ONE call site, so
   `SEATREGION=off node tools/view.js surface` deals the level with only the eight centre-line regions
   and `surface`'s SEAT-RANGE row can be SEEN to fall back to main's `0 within 6 m / nearest 9.5 m`.
   Nothing else in feature 2 reads it. */
function seatRegionEnabled() { return true; }
/* #631's interior-column pass, in the same idiom as the two above: ONE call site, so
   `PIER=off node tools/view.js surface|scene` deals the level with the rooms but not the columns and
   `surface`'s ROOF row becomes a measurement rather than a reading of one arm (#665). */
function pierEnabled() { return true; }
/* #353's deck-light pass, in the same idiom as the two above and for the reason review asked for: the
   deck row's falsifier named the AUTHORS (OVERLOOK=off removes the pair, so the row goes red for want of
   a pair, not for want of a lamp). ONE call site so `DECKLIGHT=off node tools/view.js alt` builds the SAME
   rooms, bands, pairs, props and bodies and drops only the lamp standing on the deck - the picture
   A/B that says the row is load-bearing on LIGHT. Unset, it is `return true` and moves no byte. */
function deckLightEnabled() { return true; }
/* #353's THIRD control, the deck's lamp BODY, in the same idiom as the two above. The deck light carries
   `noglow` (a bloom disc on a one-cell lip pays #221's off-band alpha), which left the deck lit by nothing
   visible: up on the mezzanine you stand in a lit room with no lamp in it. ONE call site so
   `DECKBODY=off node tools/view.js alt` deals the SAME rooms, bands, pairs and sources with no fixture
   standing on the deck, which is what makes `alt`'s body row capable of failing for want of a BODY rather
   than for want of a pair or of light. Unset it is `return true` and moves no byte of the shipped path
   other than the pixels the fixture paints. */
function deckBodyEnabled() { return true; }
/* #413's ceiling fittings, in the same idiom as the two above: ONE call site, so
   `LAMPS=off node tools/view.js flatparity` builds a level with NO generator-added fill light and
   flatparity's PARITY sense stays a COUNTERFACTUAL rather than becoming a second picture. The row's
   claim is "the flattened frame with the top-up never authored reproduces the pre-#204 byte", which
   is a formula-collapse proof; a fitting in every room is authored fill light of exactly the kind
   that proof subtracts, so the knob that removes the top-up has to remove these too or the row stops
   being able to fail. It is NOT a threshold: the shipped path is unchanged, and the fittings are
   still lit, hashed and gated on the LAMPS-unset (LOCK/DEALT) senses of the same probe. */
function ceilFixEnabled() { return true; }
/* #860's wall-mounted fitting, in the same idiom as the three above: ONE call site, so
   `WFIX=off node tools/view.js fixtures` deals the SAME rooms, lamps, props and bodies with no sconce
   on any wall, which is what makes the new fixtures row capable of failing for want of a WALL LIGHT
   rather than for want of a room. The sconce's own source is also gated on `ceilFixEnabled()`, NOT
   only on this knob, because it is generator-added fill light: flatparity's PARITY sense is a
   formula-collapse proof that runs the deal with no generator-added light at all, and a fitting that
   survived that knob would quietly make the proof describe a build the probe never dealt (#413's
   lesson, stated at ceilFixEnabled above). */
function wallFixEnabled() { return true; }


/* ---- M6: the hand-authored level (#16) -------------------------------------------------
   Everything in this file above is a generator: it rolls rooms and hopes altitude falls out. This
   is the opposite - a plan written cell by cell whose single job is to read, from the seat the
   player spawns in, as a building with two walkable storeys. Being multi-storey in MAP.fz was never
   the same thing as being perceivable: a staircase is ~2.6% of a generated floorplan and no column
   is authored hollow, so the levels still read as crawlways. Authoring a level by hand also removes
   the excuse: a regression in how a level reads can no longer be blamed on the seed stream.

   Three layers of equal-length rows, because a cell carries three independent facts:
     geo  '#' wall  '.' open  'P' spawn seat  'E' exit pad  'L' lamp  'B' barrel  'C' crate
          'A' ammo  'H' health  'g' grunt  'h' hound  'b' brute
     alt  one digit, q = MAP.fz + 4, so '4' is the datum, '8' is one unit up and '0' would be a -4
          pit floor. No negatives, nothing to reinterpret.
     feat '.' none  'S' stair tread (FEAT_STAIR: the cell the minimap draws and findability counts)
          'P' pit cell (FEAT_PIT)  'T' tall air - this cell's OWN ceiling is CZ_AUTH_TALL quanta
          rather than CZ_DEF, which is what makes a storey read as a room and not a crawlway.
          'V' an OVERLOOK (#353): tall air, written through overlookEnabled() - the authored route to
          the same switch the generator's pairing pass reads, so alt's overlook row can be shown to
          fail on THIS level too. cz only: it opens a SHOT across the riser, never a walk.
   A lamp is placed where the SEAT cannot see it, not merely where the room needs light: the seat is
   (1,2) at P.ang 0.6, and the camera plane 0.72 puts the frame edge atan(0.72) = 0.624 rad to either
   side of the heading, so the lens covers bearings -0.02..1.22 from that cell. A lamp with line of
   sight inside that wedge composites as an emissive billboard 4 m away: bloom took the centre-half of
   the first frame to 181 and the composited spawn median to 120, against a band whose upper anchor is
   the dimmest lamp-in-the-lens, 79.4 (#304). In geo the datum lamp therefore sits at (2,9), not at
   (4,5) on the axis: same band, so the same band-scaled strength and the same 6-yaw median (those rolls
   are unchanged), but bearing 1.43 from the seat, 0.21 rad past the frame edge - out of frame. The two
   lamps whose bearing is nearly on the axis, (12,9) on the stair tread and (15,12) on the upper band,
   are already hidden by the wall cell (9,7) the axis ray stops at, and the pit lamp at (2,16) is
   0.9 rad off axis.
   Altitude is deliberately NOT derived from neighbours here. If the plan and a derivation could
   disagree, the probe would end up testing the derivation instead of the level. The plan is one
   storey up plus the datum: two bands joined by a four-tread stair, no pit, because a pit needs a
   flagged climb to be reachable by bfsReach and this increment is about volume you can SEE. */
const CZ_AUTH_TALL = 16;                              // four units, the constant #300 gives the spawn room
/* #421: the authored plan's SECOND room height - the clearance a storey carries over its own raised floor.
   Eleven quanta = two and three-quarter units, so a deck at +1.25 m tops out at 4.00 m, the plane the
   datum hall's four units reach from 0.00 m. Same roof line, two room heights: the level's ceiling stops
   being one plane with no seam, and `buildCeilPlanes` still derives every plane from these two numbers
   alone.
   WHY THE DECK STANDS AT +1.25 AND NOT +1.00 (#421, the decision priced on 21 Nov): `ceilAt` answers
   `max(own floor + own clearance, tallest neighbouring floor)`, and a datum hall cell's own clearance is
   `CZ_DEF` = 4 quanta = 1.00 m. A deck at +1.00 m is therefore NUMERICALLY the hall's own ceiling plane -
   the neighbour's floor never wins, the columns around it draw the hall roof, and `buildCeilSlab`'s
   "a neighbour's floor is OVER the plane drawn here" predicate fires on 6 columns within 12 m of the seat
   instead of 23. That is why four paint increments (#879 #880 #886 #890) had almost nothing to paint on
   and THE STACK's arrival frame still read as one flat sheet. One quantum higher the neighbour's floor
   beats 1.00 m, the slab becomes a plane of its own, and the underside is geometry the eye can read
   rather than a label. The deck's own roof is held at 4.00 m by the 12 -> 11 clearance below. */
const CZ_AUTH_STOREY = 11;
/* #421 WHY THIS DECK IS FOUR CELLS AND NOT A WING. `linkBoundaries` takes the minimap's band datum to be
   the MODAL open-cell band (js/20_level.js `cntF` -> MAP.fzBase), and THE STACK's east wing already stands
   108 cells at +1.00 m against 122 on the datum. A mezzanine lifted out of the west hall therefore moves
   TWO cells of that census per cell authored - one off the datum, one onto +1.00 - so a deck of D cells
   with a three-tread stair leaves the datum modal only while 2D + 3 < 14. At five cells the margin is one
   cell; at six the modal band flips to +1.00 m and every MMBAND index (js/40_render.js, 4 + fz - fzBase,
   clamped to +-4) shifts a band: the west hall floor paints in the pit's ink and the four pit bands
   collapse onto it, which is `bands`' minimap row going red for a real reason - the cue stops telling you
   which band you are on. Four cells is the largest deck that keeps the cue honest, and the underside it
   puts over the arrival aisle is what the SEAT / UNDERSIDE rows measure. */
const AUTHORED = {
  size: 20,
  rects: [{ x: 1, y: 1, w: 8, h: 18, cx: 5, cy: 9 }, { x: 13, y: 1, w: 6, h: 18, cx: 16, cy: 9 }],
  geo: [
    "####" + "####" + "####" + "####" + "####",   //  0
    "#..." + "...." + ".###" + "#..." + "...#",   //  1
    "#P.." + "...." + ".###" + "#..." + "L..#",   //  2   // #199: a fixture on the upper storey's north end - the one band of THE STACK no disc reached
    "#..." + "...." + ".###" + "#.B." + "...#",   //  3   // #421 the hall lamp that was here at (7,3) moved to (5,7); see the row-7 note. The room under a slab needs a source of its own or its underside reads as black - but this cell put the source in the one line of sight the `mip` wall-fetch row samples AND in the row the arrival lens looks down
    "#..." + "...." + ".###" + "#..." + "...#",   //  4
    "#..." + "L..." + ".###" + "#..." + "...#",   //  5   // #421 the fixture ON the storey: a band no lamp stands on is dark ground to the coverage census
    "#.A." + "...." + ".###" + "#..." + "...#",   //  6
    "#..." + ".L.." + ".###" + "#..." + "g..#",   //  7   // #421 the west hall's own fixture, SOUTH of the deck. Two things had to be true at once and only this side of the slab satisfies both: it must light the aisle the slab's underside stands over (so the slab stops being a dark sheet - the whole point of the increment), and it must not stand in a line of sight some other row is already measuring. At (7,3) it was 1.5 m in front of the east wall the `mip` wall-fetch row samples, and its disc raised that face's scene light from 0.06 to 0.59 - all-opaque mean 101 -> 143, emissive-vs-opaque gap 50 -> 8 against a floor of 20 - and it sat in the arrival row, which is how the same move took THE STACK's first frame to 77.9, outside the 35-75 band. Here it is 5.7 m off that face and 6.4 m from the seat, on the same datum band, still under the slab it is there to light.
    "#..." + "...." + ".###" + "#..." + "...#",   //  8   // #631 THIS ROW WAS TRIAL AND WITHDRAWN: the jamb north of the row-9 crossing stood at (8,8), and it turned `mip` red on THE STACK twice over - the ceiling-fan figure went 16 -> 52 against an accepted 25+4 and the #952 grazing-deck negative control landed inside its own ceiling - because the fan census seats at 8.50,6.50 and looks INTO that face, so a wall standing there replaces most of the roof the census measures with a wall it does not. A look census going red is a picture change, not a re-record, so the authored doorway form stays with the generated sectors (PR #1058) and this row is main's. The hall's own break is the pier on row 11.
    "#.L." + "...." + "...." + ".L.." + "...#",   //  9   // #318: this lamp x12 -> x13, out of the doorway (see PROP COLLISION note in tools/view.js)
    "#..." + "...." + ".###" + "#..." + "...#",   // 10   // #631 the jamb south of the row-9 crossing, withdrawn with its twin above for the same measured reason.
    "#..." + "pppp" + "B###" + "#..." + "C..#",   // 11   // #631/#1184 THE WEST HALL'S OWN BREAK: the pier now reaches x=7, leaving a one-cell east shortcut at x=8 with a live barrel and a longer west detour around the pier. The barrel is the route choice, not a new explosive mechanic; both aisles remain on the datum band through the shared destination at (8,12).
    "#.L." + "...." + ".###" + "#..L" + "...#",   // 12
    "#..." + "...." + ".###" + "#..." + "...#",   // 13
    "#..." + "L.B." + ".###" + "#..." + "...#",   // 14
    "#..." + "...g" + ".###" + "#..." + "...#",   // 15  #353: the overlook body, on the pit lip
    "#.L." + "...." + ".###" + "#..." + "...#",   // 16
    "#..." + "...." + ".###" + "#..." + ".h.#",   // 17
    "#..." + "...." + "E###" + "#..." + "b..#",   // 18
    "####" + "####" + "####" + "####" + "####",   // 19
  ],
  alt: [
    "4444" + "4444" + "4444" + "4444" + "4444",   //  0
    "4444" + "4444" + "4444" + "4888" + "8884",   //  1
    "4444" + "4444" + "4444" + "4888" + "8884",   //  2
    "4444" + "4444" + "4444" + "4888" + "8884",   //  3
    "4444" + "7654" + "4444" + "4888" + "8884",   //  4   // #421 treads up westbound, 0.25 m each, into the deck at (4,5)
    "4444" + "8944" + "4444" + "4888" + "8884",   //  5   // #421 the mezzanine's south row. (4,5) stays the FOURTH TREAD at +1.00 m and (5,5) is the deck at +1.25 m: the climb turns here instead of running four collinear quanta along row 4, because `VERT`'s staircase row scans for exactly that - four +1-quanta cells in a LINE walked from the datum - and walks it for 150 frames, so a straight five-quantum run that hands you onto a 2x2 deck walks you off its far side and the row prints airborne. A bent run is the same stair the player walks; it is simply not the one that scan matches.
    "4444" + "9944" + "4444" + "4888" + "8884",   //  6   // #421 the mezzanine's north row at +1.25 m, one quantum ABOVE the datum hall's own ceiling plane (CZ_DEF = 1.00 m), which is what makes its underside a plane of its own instead of the hall roof
    "4444" + "4444" + "4444" + "4888" + "8884",   //  7
    "4444" + "4444" + "4444" + "4888" + "8884",   //  8
    "4444" + "4444" + "4456" + "7888" + "8884",   //  9
    "4444" + "4444" + "4444" + "4888" + "8884",   // 10
    "4444" + "4444" + "4444" + "4888" + "8884",   // 11
    "4444" + "4444" + "4444" + "4888" + "8884",   // 12
    "0333" + "4444" + "4444" + "4888" + "8884",   // 13
    "0222" + "4444" + "4444" + "4888" + "8884",   // 14
    "0111" + "4444" + "4444" + "4888" + "8884",   // 15
    "0000" + "0000" + "4444" + "4888" + "8884",   // 16
    "0000" + "0000" + "4444" + "4888" + "8884",   // 17
    "4444" + "4444" + "4444" + "4888" + "8884",   // 18
    "4444" + "4444" + "4444" + "4444" + "4444",   // 19
  ],
  feat: [
    "...." + "...." + "...." + "...." + "....",   //  0
    "...." + "...." + "...." + ".TTT" + "TTT.",   //  1
    "..T." + "...." + "...." + ".TTT" + "TTT.",   //  2
    "..T." + "...." + "...." + ".TTT" + "TTT.",   //  3
    "..T." + "SSS." + "...." + ".TTT" + "TTT.",   //  4   // #421 FEAT_STAIR on the treads, so the climb is on the minimap
    "..T." + "UU.." + "...." + ".TTT" + "TTT.",   //  5   // #421 'U' = the storey's own air; the slab under it is derived
    "..T." + "UU.." + "...." + ".TTT" + "TTT.",   //  6
    "..T." + "...." + "...." + ".TTT" + "TTT.",   //  7
    ".TTT" + "...." + "...." + ".TTT" + "TTT.",   //  8
    ".TTT" + "...." + "..SS" + "STTT" + "TTT.",   //  9
    ".TTT" + "...." + "...." + ".TTT" + "TTT.",   // 10
    ".TTT" + "...." + "...." + ".TTT" + "TTT.",   // 11
    ".TTT" + "...." + "...." + ".TTT" + "TTT.",   // 12
    ".SSS" + "TTTT" + "...." + ".TTT" + "TTT.",   // 13
    ".SSS" + "TTTT" + "...." + ".TTT" + "TTT.",   // 14
    ".SSS" + "TTTT" + "...." + ".TTT" + "TTT.",   // 15
    ".PPP" + "PPPV" + "...." + ".TTT" + "TTT.",   // 16  #353: V = the overlook column, tall air under the lip
    ".PPP" + "PPP." + "...." + ".TTT" + "TTT.",   // 17
    "...." + "...." + "...." + ".TTT" + "TTT.",   // 18
    "...." + "...." + "...." + "...." + "....",   // 19
  ]
};

/* #354: one source of truth for barrel hit points. The authored plan parser used to push barrels with no
   hp at all, so hurtBarrel's `p.hp -= dmg` produced NaN, `NaN <= 0` is never true, and THE STACK's barrels
   absorbed shots and splash forever while index.html promises "Barrels are not your friends." */
const BARREL_HP = 26;

/* #421 WHAT THE AUTHORED PLAN PUTS OVER ITS OWN ARRIVAL SEAT. `bandCand` is the placement census
   `surface`'s SEAT-PLACE row reads, and it used to exist on one code path only: `authorVolume` fills it
   from the eight candidate rects, and an authored plan returns from `buildAuthored` before that pass runs,
   so THE STACK - the one sector in the game that authors a second storey by hand - printed "NO placement
   record on this deal, so nothing was measured" while the same run read 8 flagged columns within 6 m of
   its seat. A row that measures nothing is a FAILURE, not a debt (AGENTS.md), and the fix is the record,
   not the grid: nothing here writes a floor, a wall, a `vb` or a `steps` bit and it draws no RNG, so no
   frame and no deal moves.
   A PLAN HAS NO CANDIDATE SET, so this record carries ONE region: the deck the plan places, taken as the
   open cells that stand a full unit or more above the band the arrival seat is on - the authored form of
   "a floor you can stand on over somebody else's head". The height is read off the PLAN's own authored
   digits (`MAP.fz`), NOT off `MAP.ceilSlab`, which is what the row measures as delivered: prediction and
   delivery must be able to disagree, or the row cannot fail. The reach test is the same one `authorVolume`
   scores its rects with - a column whose own ceiling a raised 4-neighbour's floor reaches - applied to the
   cells that already carry their height in `fz` instead of a not-yet-committed mask, and over the seat
   room's own cells too, which is the whole point: the band may not cover the arrival floor but it CAN
   overhang it. */
function authoredBandCand(seatX, seatY) {
  const N = MAP.w, cell = MAP.cell, fz = MAP.fz, cz = MAP.cz;
  const d0 = fz[(seatY | 0) * N + (seatX | 0)];      // the band the player arrives on
  const sel = new Uint8Array(N * N);
  let n = 0;
  for (let i = 0; i < N * N; i++)
    if (!cell[i] && fz[i] >= d0 + 4) { sel[i] = 1; n++; }   // one unit up: a storey, not a tread
  const overSeat = (range) => {
    const RR = range === undefined ? SEAT_REACH_M : range;
    let k = 0;
    for (let y = Math.max(1, (seatY | 0) - RR); y <= Math.min(N - 2, (seatY | 0) + RR); y++)
      for (let x = Math.max(1, (seatX | 0) - RR); x <= Math.min(N - 2, (seatX | 0) + RR); x++) {
        const i = y * N + x;
        if (sel[i] || cell[i]) continue;                  // no air, or the deck is under its feet
        const own = fz[i] * ZQ + Math.max(ZQ, cz[i] * ZQ);
        for (let d = 0; d < 4; d++) {
          const nx = x + DIRX[d], ny = y + DIRY[d];
          if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
          if (sel[nx + ny * N] && fz[nx + ny * N] * ZQ >= own - 1e-9) { k++; break; }
        }
      }
    return k;
  };
  return [{ tag: 'plan', n, reach: overSeat(), near: overSeat(SEAT_NEAR_M) }];
}

function buildAuthored(li) {
  const authSeats = {};   // #355: the plan's own enemy seats per kind, so difficulty can scale the count
  const cfgL = LEVELS[li], A = AUTHORED, N = A.size;
  const bad = m => { console.warn('AUTHORED REJECTED (level ' + li + '): ' + m); return false; };
  for (const pair of [['geo', A.geo], ['alt', A.alt], ['feat', A.feat]]) {
    if (pair[1].length !== N) return bad(pair[0] + ' has ' + pair[1].length + ' rows, size says ' + N);
    for (let y = 0; y < N; y++) if (pair[1][y].length !== N)
      return bad(pair[0] + ' row ' + y + ' is ' + pair[1][y].length + ' chars, not ' + N);
  }
  const cell = new Uint8Array(N * N), fz = new Int8Array(N * N),
    cz = new Uint8Array(N * N).fill(CZ_DEF), feat = new Uint8Array(N * N);
  const spots = [];
  let sx = -1, sy = -1, ex = -1, ey = -1, openCells = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, g = A.geo[y][x], q = A.alt[y][x].charCodeAt(0) - 48, f = A.feat[y][x];
    if (q < 0 || q > 9) return bad('alt row ' + y + ' col ' + x + ' is not a digit 0..9');
    if (y === 0 || y === N - 1 || x === 0 || x === N - 1) {
      if (g !== '#') return bad('the border must be wall, found ' + JSON.stringify(g) + ' at ' + x + ',' + y);
      // The border ring is a wall column like any other. Where the plan carries it down to a pit
      // band, its base has to go down too, or the face between it and the pit spans [0.00..0.00]:
      // a column the DDA stops at that paints nothing (the #120 fault family, authored rather dealt).
      cell[i] = pickWallTex(cfgL); fz[i] = q - 4; continue;
    }
    // A solid column's floor comes from the plan too: "solid from its floor up" means its base
    // must reach the lowest band it bounds, or the face it shows spans to the air side's ceiling
    // plane and has zero height - the #120 generator-fault family, authored rather than dealt.
    if (g === '#') { cell[i] = pickWallTex(cfgL); fz[i] = q - 4; continue; }
    /* 'p' = AN AUTHORED PIER: a solid column whose face the plan authors, not one it deals. It is a
       distinct glyph from '#' for one measured reason: `pickWallTex` draws Math.random once per SOLID
       cell, so an authored plan's WALL-CELL COUNT is a draw count, and standing three more cells of wall
       here moved every sector dealt later in the same process down the stream. The game cannot see that
       (THE STACK is dealt last and nothing is dealt after it), but `props`' sight-line census deals all
       four sectors and then re-deals, and at this plan's cell count its 16 deals stopped containing a
       single centre-band occluder - a census reading 0 is vacuous, not a pass. So the break column takes
       the room's MINORITY family as a CONSTANT and draws nothing, exactly as the generated path's own
       break pass does for the same two reasons: #369's family rule (a surface wearing the cladding of the
       wall behind it does not read as a surface, and 78% of dealt faces ARE that wall), and the dice.
       The column is still a wall column: same `fz` from the plan's altitude digit, same DDA, same faces
       to the minimap. Only the family is authored and the draw is gone. */
    if (g === 'p') { cell[i] = cfgL.wall2; fz[i] = q - 4; continue; }
    cell[i] = 0; openCells++; fz[i] = q - 4;
    if (f === 'T') cz[i] = CZ_AUTH_TALL;
    /* #421: 'U' = the OWN CLEARANCE of an authored upper storey. A deck stands on its own floor, so the
       air it carries is authored one rung below the hall it stands in (12 quanta against CZ_AUTH_TALL's
       16) and reaches the same roof plane: floor +1.00 m plus three units = 4.00 m, the hall's own ceiling.
       The storey is therefore a ROOM with its own height rather than a lifted band, which is what
       `surface`'s ROOM-HEIGHTS census counts (distinct OWN clearances over room cells), and the authored
       plan now authors two rungs by hand where the generator deals them. It is a distinct glyph from 'T'
       precisely because the number is different, not the kind of thing. */
    else if (f === 'U') cz[i] = CZ_AUTH_STOREY;
    else if (f === 'P') feat[i] = FEAT_PIT;
    else if (f === 'S') feat[i] = FEAT_STAIR;
    /* #353: an OVERLOOK, authored. cz is the whole write, exactly as in the generator's pairing pass
       (js/20_level.js feature 4): a tall column whose OWN ceiling clears the band next door, so the
       crossing carries an opening instead of a slab, and a FEAT_* byte would be WRONG here - those
       drive canEnter and the minimap, and an overlook is deliberately not a way to walk. It is a
       separate glyph from 'T' because it is the authored route to the SAME A/B knob the pairing pass
       reads, `overlookEnabled()`: genLevel's passes never run on an authored plan, so without this the
       overlook row on THIS level could never be red, and a row that has never been seen to fail has
       not been tested. tools/view.js runs the deal with OVERLOOK=off to show it. */
    else if (f === 'V') { if (overlookEnabled()) cz[i] = CZ_AUTH_TALL; }
    if (g === 'P') { sx = x; sy = y; }
    else if (g === 'E') { ex = x; ey = y; }
    else if (g !== '.') spots.push([x, y, g]);
  }
  if (sx < 0) return bad('the plan has no spawn seat');
  if (ex < 0) return bad('the plan has no exit pad');
  MAP = {
    w: N, h: N, cell, light: new Float32Array(N * N), rooms: A.rects, lightAuthored: true,
    lR: new Float32Array(N * N).fill(0.6), lG: new Float32Array(N * N).fill(0.6),
    lB: new Float32Array(N * N).fill(0.6), lw: new Float32Array(N * N),
    lt: new Uint8Array(N * N * 3).fill(128), amb: cfgL.amb, tintDirty: false,
    floorBias: cfgL.floorBias || 0, ceilBias: cfgL.ceilBias || 0, ceilLead: cfgL.ceilLead,
    wallBias: cfgL.wallBias || 0,                // #369: the wall half of the same order; 0 unless authored
    stepEdge: cfgL.stepEdge || 0,                    // #385: the authored absolute crease, 0 unless the level authors one
    accent: cfgL.accent || null,            // #466: a level's one deliberate accent, painted on a slab edge
    wallFam: cfgL.wall || 0,                // #518: the level's PRIMARY wall family, worn by a slab's drop face
    floorTex: FLOORS[cfgL.floor], ceilTex: CEILS[cfgL.ceil],
    // #952: an authored plan declares its OWN deck spacing. Undefined here falls through to `renderWorld`'s
    // single default (js/40_render.js `tileF`), which is the one place that number lives - the authored path
    // used to declare nothing at all, which is how THE STACK stayed on 1.15 m after the rest of the game moved.
    floorTile: cfgL.floorTile,
    fz, cz, vb: new Uint16Array(N * N), feat, ceilPlane: new Float64Array(N * N),
    ceilSlab: new Uint16Array(N * N)
  };
  // the same finalisation every path through this file ends with: the derived arrays are derived,
  // never authored, and anything that wrote MAP.fz/MAP.cz without this would ship last frame's ceilings
  MW = N; MH = N; linkBoundaries(); decalGridInit(); explored = new Uint8Array(N * N); S.revealed = 0;
  LIGHTS = []; PROPS = []; PICKUPS = []; PROJ = []; PARTS = []; ENEMIES = [];
  for (const s of spots) {
    const px = s[0] + 0.5, py = s[1] + 0.5, fl = floorAt(px, py);
    if (s[2] === 'L') {
      /* #213's band rule, now applied to AUTHORED lamps as well as the generator's top-up: strength by
         the number of open columns in the lamp's OWN band. Before this an authored lamp was a fixed
         str 1 / r 7.2 source, so the 15-cell pit and the 300-cell datum floor received identical light -
         the exact asymmetry #213 recorded as a white box in a hole (DEV.lum 168 mean / 229 mid) while the
         big floor stayed under-lit. A pit lamp therefore lands on cov/TARGET = 15/32 = 0.47, clamped to
         TOPUP_MINF = 0.5, which is what a generated pit of that size already gets; the flood is over
         columns at the same fz and runs once per lamp at build on a 20x20 grid. */
      const f0 = fz[(s[1] | 0) * N + (s[0] | 0)];
      let cov = 0;
      { const seen = new Uint8Array(N * N), st = [(s[1] | 0) * N + (s[0] | 0)];
        seen[st[0]] = 1;
        while (st.length) { const c = st.pop(); cov++; const cx = c % N, cy = (c / N) | 0;
          for (let d = 0; d < 4; d++) { const nx = cx + DIRX[d], ny = cy + DIRY[d]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
            const ni = ny * N + nx; if (seen[ni] || fz[ni] !== f0 || cell[ni]) continue;
            seen[ni] = 1; st.push(ni); } } }
      const lstr = Math.max(TOPUP_MINF, Math.min(1, cov / TOPUP_TARGET));
      const lampLight = { x: px, y: py, z: fl + LHOVER, r: 7.2, str: lstr, col: cfgL.lampCol, stat: 1 };
      LIGHTS.push(lampLight);
      // #834 criterion 4: a plan's mark is a DESIGN decision, so the census names it as authored and
      // does not count it against the dealt population. THE STACK's lamps come from here.
      PROPS.push({ tex: PROP.lamp, x: px, y: py, scale: 0.95, z: fl, kind: 'lamp', yaw: propYaw(px, py), plan: 1, light: lampLight });
    } else if (s[2] === 'B') PROPS.push({ tex: PROP.barrel, x: px, y: py, scale: 0.86, z: fl, kind: 'barrel', hp: BARREL_HP, dead: false, yaw: propYaw(px, py), plan: 1 });
    /* #386: one crate in the game. The plan glyph carried the scale THE STACK was DRAWN at, so the
       authored crate shipped at 1 while every generated crate ships at 0.72 - the same prop, a third
       taller on screen, and a wider obstruction in the collision ghost (FOOT.crate*scale + 0.28 =
       0.655 m against 0.55 m), so the finale's crate was cover the player never learned. Nothing about
       the authored room makes a bigger crate mean anything; the two placement paths now carry one
       literal. Lamps (0.95) and barrels (0.86) already agreed between the paths and are untouched. */
    else if (s[2] === 'C') PROPS.push({ tex: PROP.crate, x: px, y: py, scale: CRATE_SCALE, z: fl, kind: 'crate', yaw: propYaw(px, py), plan: 1 });
    else if (s[2] === 'A' || s[2] === 'H') PICKUPS.push({ type: s[2] === 'A' ? 'ammo' : 'health', x: px, y: py, bob: 0, dead: false });
    else if (s[2] === 'g' || s[2] === 'h' || s[2] === 'b') {
      const ak = s[2] === 'g' ? 'grunt' : s[2] === 'h' ? 'hound' : 'brute';
      /* #959: a plan's seat is a DESIGN decision, and on the one authored level in the game it already
         fits (every seat on THE STACK stands in 4.00-5.00 m of air, so this walk returns the seat). It
         is here because a future plan can author a brute under a 1.00 m duct and nothing else would say
         so before the frame shears its head off. */
      const sc = bodySeat([s[0], s[1]], ETYPE[ak].scale);
      ENEMIES.push(makeEnemy(ak, sc[0] + 0.5, sc[1] + 0.5));
      (authSeats[ak] = authSeats[ak] || []).push([px, py]);
    }
  }
  /* #355: DIFFS[S.diff].cnt reached only the generator's placement loop, so the authored finale shipped an
     identical 2 grunt + 1 hound + 1 brute on Recruit and on Nightmare. hp and incoming damage DO scale
     (makeEnemy reads DIFFS.hp at js/30_entities.js:37, damagePlayer reads DIFFS.dmg at :294), so the last
     level was the one place difficulty had no say in how many bodies stood up. Marine (cnt 1.0) asks for
     exactly the authored count, so the shipped default is unchanged here, and a plan's body is a designed
     beat, so rounding can never remove the last one of a kind.
     An extra gets a cell NO OTHER BODY OWNS - the guard DEV.tick's openAlong already keeps for spawned
     crowds, whose originating failure (#93) was a HUD counting two bodies the frame drew as one. The plan
     marks four enemy squares and Nightmare wants a fifth body, so the pool is: any authored seat a lower
     count has vacated, then the nearest free open square an authored seat REACHES - cell by cell through
     canEnter, the one movement test, so the extra is reachable by construction and not by hope. The first
     version of this cycled the plan's seats and put the added grunt in the hound's own square: 0.000 m
     apart, and the separation term at js/30_entities.js:596 is skipped when two centres coincide
     (sd > 1e-6), so the pair stayed overlapped while idle and one body's pixels just changed species.
     makeEnemy draws from the level's own xorshift, so this count shifts that stream - harmless on an
     authored map, where every seat comes from the plan and no layout roll follows it. */
  { const cnt = DIFFS[S.diff].cnt, all = [], used = new Set(), cellOf = (x, y) => ((y | 0) * N + (x | 0));
    for (const k in authSeats) for (const s of authSeats[k]) { all.push(s); used.add(cellOf(s[0], s[1])); }
    // every crossing of an L-path between two squares, one cell at a time - a two-cell straight hop would
    // test only its end square, and canEnter is a CROSSING test, not a ray
    const reaches = (ax, ay, bx, by) => {
      const walk = (st, dx, dy) => {                       // one axis, one cell per canEnter
        if (!dx && !dy) return true;
        while (dx ? st.x !== bx : st.y !== by) {
          if (!canEnter(st.x + 0.5, st.y + 0.5, st.x + dx + 0.5, st.y + dy + 0.5)) return false;
          st.x += dx; st.y += dy;
        }
        return true;
      };
      const legs = (xfirst) => {                           // x-then-y, or y-then-x: either way round counts
        const st = { x: ax, y: ay }, xs = Math.sign(bx - ax), ys = Math.sign(by - ay);
        const l1 = xfirst ? [xs, 0] : [0, ys], l2 = xfirst ? [0, ys] : [xs, 0];
        return walk(st, l1[0], l1[1]) && walk(st, l2[0], l2[1]);
      };
      return legs(true) || legs(false);
    };
    const freeSeat = () => {
      for (const s of all) if (!used.has(cellOf(s[0], s[1]))) return [s[0], s[1]];   // a seat a lower count vacated
      for (let r = 1; r <= 2; r++)            // Manhattan rings: nearest first, and every leg of a path is one step
        for (const s of all) { const cx = s[0] | 0, cy = s[1] | 0;
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) + Math.abs(dy) !== r) continue;
            const nx = cx + dx, ny = cy + dy;
            if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
            const i = ny * N + nx;
            if (cell[i] || used.has(i) || (nx === sx && ny === sy)) continue;   // open, unowned, never the spawn square
            if (reaches(cx, cy, nx, ny)) return [nx + 0.5, ny + 0.5];
          }
        }
      return null;
    };
    // DROP first, so a square a lower count vacates is on the table for the kinds below it
    for (const k in authSeats) {
      const seats = authSeats[k], want = Math.max(1, Math.round(seats.length * cnt));
      for (let i = seats.length - 1; i >= want; i--) {
        const s = seats[i]; used.delete(cellOf(s[0], s[1]));
        for (let j = ENEMIES.length - 1; j >= 0; j--) if (ENEMIES[j].kind === k && Math.hypot(ENEMIES[j].x - s[0], ENEMIES[j].y - s[1]) < 0.01) { ENEMIES.splice(j, 1); break; }
      }
    }
    for (const k in authSeats) {
      const seats = authSeats[k], want = Math.max(1, Math.round(seats.length * cnt));
      for (let i = seats.length; i < want; i++) {
        const s = freeSeat();
        if (!s) break;                        // no free reachable square: keep the authored beat rather than overlap it
        ENEMIES.push(makeEnemy(k, s[0], s[1])); used.add(cellOf(s[0], s[1]));
      }
    }
  }
  /* #959: the final placement clause for an AUTHORED plan, same pass the deal runs, with no reach
     predicate - a plan's rooms are connected by plan, not by a BFS field the generator never sets. */
  globalThis.BODYFIT = seatHostilesToGrid(null);
  // The exit pad is a static, Z-LESS light in the generator path (:1352); an authored level that
  // skips it ships a pad with no glow and leaves alt's wrong-band census with no population at all.
  // It has to be pushed BEFORE the splat loop below to be baked into MAP.light like the lamps.
  LIGHTS.push({ x: ex + 0.5, y: ey + 0.5, r: 5.5, str: 0.75, col: [140, 225, 255], stat: 1 });
  // #413: before the splat, so a ceiling source is baked like every lamp. The plan's own spawn square
  // goes in as well, so the entry room is guaranteed a fitting above it (see pass 0).
  placeCeilFixtures(cfgL, sx + 0.5, sy + 0.5);
  placeWallLamps(cfgL);                         // #860: and a fitting on the wall, before the same splat
  placeSeatFan(cfgL, nearestOpen(sx + 0.5, sy + 0.5));   // #860 take seven: the authored finale's own frame
  for (const L of LIGHTS) splatLight(L, L.str);
  kneeLampField();                              // #408: the authored pool's PEAK, its radius untouched
  floorLampField();                             // #199: and its TROUGH, in the authored plan too
  const sp = nearestOpen(sx + 0.5, sy + 0.5);          // never spawn inside geometry: the collision
  /* #400 take five: the seat AND its heading are computed HERE and handed to the fixture pass, because
     pass 4 decorates the wall this seat is looking at, and #421 turned that heading. nearestOpen is a BFS
     and seatFacing reads the grid without drawing RNG; both sat below with nothing between reading the
     map (placeWallFixtures writes DECOR entries only, and seatFacing's losZ test is geometry), so hoisting
     them moves no roll, prop or light and the byte `P.ang` gets is the byte #421 writes. */
  const sang = seatFacing(sp[0], sp[1], cfgL.seatAng);   // #421: derived UNLESS the level declares seatAng
  placeWallFixtures(cfgL, sp, sang);              // #400: the authored finale gets walls too
  rankLoudProps(sp[0], sp[1], sang);              // #695 take two: no occluding crate on the finale's centre line
  /* #951: AN AUTHORED MARK MAY NOT SEAL A ROUTE, AND THE LIGHT MAY STAY WHERE THE PLAN PUT IT.
     A flight in this level is ONE cell wide and a lamp post is `FOOT.lamp * 0.95 + the player's 0.28`
     = 0.442 m across, wider than the 0.22 m the two walls leave for a mover centre, so a post standing
     inside a stairwell does not decorate the climb, it ENDS it: `tryMove` stops at the cell boundary and
     the deck above is unreachable, and `propTopZ` 0.80 against PROP_STEP_UP 0.75 makes the post too tall
     to mantle, so it is a wall and not a handhold. Measured on the released bytes at the four `L` marks
     (4,5) (13,9) (2,12) (2,16) at every seed, because a plan's marks are plan marks (#834's table).
     The fix is the dealt path's own `bodySpot` walk (#834) applied to `p.plan` props: a CHEBYSHEV RING
     WALK OUTWARD FROM THE MARK'S OWN CELL that draws nothing and rolls no dice, so the level downstream
     of a moved post is the level the plan describes and the level is not re-dealt. It runs HERE, after
     every pass that can move a body and after the grid is final, for the same reason `PROPSCLIMB` runs
     last in the generated path: a walk that runs earlier can be undone by a later write or a later
     relocation, and a climb question asked in the middle of the build answers the middle, not the game.
     WHAT MOVES IS THE FOOTPRINT, NOT THE SOURCE. `LIGHTS` blocks nothing - it is a value in a lightmap -
     and a stairwell whose treads are lit is the picture the lighting passes were written to deliver, so
     the pool keeps standing in the stairwell the plan lit while the post steps onto the nearest deck
     that is not part of the route. That is the split #834 already ships for dealt lamps (`clearSpot`
     for the source, `bodySpot` for the body), and it is why `alt`, `exposure` and `contrast` cannot see
     this change: no source, strength, radius or band rule is touched.
     The destination refuses a wall, a cell another fixture / pickup / body already owns, the spawn
     square and the exit pad, so a walk buys a route without plugging another one. */
  {
    AUTHCLIMB = { cand: 0, moved: 0, stuck: 0, at: [], log: [] };
    const claimed = new Set([sy * N + sx, ey * N + ex]);
    for (const q of PROPS) claimed.add((q.y | 0) * N + (q.x | 0));
    for (const q of PICKUPS) claimed.add((q.y | 0) * N + (q.x | 0));
    for (const q of ENEMIES) if (!q.dead) claimed.add((q.y | 0) * N + (q.x | 0));
    for (const p of PROPS) {
      if (!p.plan || !climbCellAt(p.x, p.y)) continue;
      AUTHCLIMB.cand++;
      const cx = p.x | 0, cy = p.y | 0;
      let dest = null;
      for (let r = 1; r <= 6 && !dest; r++)
        for (let dy = -r; dy <= r && !dest; dy++) for (let dx = -r; dx <= r && !dest; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
          const i = ny * N + nx;
          if (cell[i] || claimed.has(i) || climbCellAt(nx, ny)) continue;
          dest = [nx, ny];
        }
      if (!dest) { AUTHCLIMB.stuck++; AUTHCLIMB.at.push([cx, cy, p.kind]); continue; }
      claimed.add(dest[0] * N + dest[1]);
      p.x = dest[0] + 0.5; p.y = dest[1] + 0.5; p.z = floorAt(p.x, p.y);
      p.yaw = propYaw(p.x, p.y); p.climbFixed = 1;
      AUTHCLIMB.log.push([cx, cy, dest[0], dest[1], p.kind]);
      AUTHCLIMB.moved++;
    }
  }
  exitX = ex + 0.5; exitY = ey + 0.5;
  P.x = sp[0]; P.y = sp[1]; P.ang = sang; P.vx = P.vy = 0; P.z = floorAt(sp[0], sp[1]);  // probes read P
  bandCand = authoredBandCand(sp[0], sp[1]);   // #421: the plan's own record, read by probes only
  buildTint();
  return true;
}
/* #421: WHERE the player arrives facing. The literal was `P.ang = 0.6` on every sector and every deal,
   and `surface`'s own SEAT row measures what a fixed heading throws away: on two sectors the raised band
   the generator authored stands inside the 12 m the frame can show (19 and 28 columns with a floor over
   their head) and the arrival frame carries zero pixels of it, because 0.6 rad points elsewhere. So aim
   the seat at the face of the nearest deck it can actually see, preferring a face whose own cell already
   reads as a soffit - that is the picture this issue was filed from: a floor over your head, and the lip
   that says so. Deterministic (scan order, then distance, then the soffit preference) and it draws
   NOTHING from Math.random, so no deal re-rolls (#90/#96: a generator whose draw count moves makes every
   downstream measurement incomparable). With no deck in reach the shipped 0.6 stands and the level
   arrives exactly as it did - which is what keeps the flat senses' fallback path unchanged.
   The candidate is an air-to-air riser, not a wall: the far cell must be a full unit up AND the near cell
   must be on the seat's own plane, so a mound or a pit lip two bands away cannot win the seat, and the
   aim point is the middle of the face the wall pass actually draws ([min floor, max floor] of the pair).
   #421 DECISION 1: a level that AUTHORS its arrival bearing wins outright - `authored` is `LEVELS[li].seatAng`
   and the grid is never read for that sector. Without this the derived look is deal-dependent (ABATOIR CORE
   read 0.600 on the pinned deal and -0.882 on another), which is not a bearing anyone authored. This is a
   per-level opt-out rather than "any authored plan wins", so the hand-authored finale can still be turned by
   the plateau move that is this issue's remaining half. */
const SEAT_LOOK = 12;                                   // metres: the reach `surface`'s SEAT row grades
/* #421 HALF THREE - LOOK ALONG THE UNDERSIDE, NOT ONLY AT AN EDGE.
   The rule below is a NEAREST-FACE rule: it can only reach a bearing that has an air-to-air riser inside
   SEAT_LOOK. That is right when the deck's lip is the thing worth arriving at, and wrong when it is not,
   which `surface`'s SEAT rows measure on `main` at this head: on RING TRANSPORT the best of 12 azimuths
   from the shipped seat paints 8463 underside pixels at 4.71 rad and the shipped heading paints 2787, 13
   riser faces exist inside the same reach, and NONE of them is within 0.52 rad of that azimuth. The view
   that shows most of the storey overhead is one with no lip in it at all - a deck running AWAY from the
   eye, its underside seen along its length - and a nearest-edge rule cannot name it.
   So ask the generator's own question instead: which bearing FRAMES the most underside? Score a bearing
   by what the ground pass will paint along it. An underside at distance d answers the screen row
   f*(z-eye)/d above the horizon, so a RUN of flagged columns from d_near to d_far occupies a band
   f*(z-eye)*(1/d_near - 1/d_far) tall: looking down the length of a deck (3 m out to 12 m) is seven times
   the height of looking across one at 9 m (8.5 to 9.5). That difference - not the count of columns inside
   the frame - is the 8463-vs-2787 the sweep measures. Two proxies were tried and rejected before this one,
   both on the L1 seat: a projected-area sum over the flagged columns in the frame (1/d^2 each) scored every
   bearing within 1 % of the shipped heading, so the heading never moved; and a candidate list of the flagged
   columns that pass `losZ` aimed at the underside plane, which is blind to exactly the view this rule is for
   - a deck seen along its length lies under the deck's own footprint, whose cell floor IS the underside
   plane, so `losZ` reports the sight line blocked by a floor it is correctly travelling under, eleven
   flagged columns became three, and the sweep's 4.71-rad azimuth never entered as a candidate. What is
   marched instead is depth: seven rays across the frame's own horizontal half-angle (`cfg.plane` is 0.72,
   so 0.62 rad either side), stepped 1 m to SEAT_LOOK, stopping at solid or where the flag or the overhead
   height stops.
   That is compared with the band at the face bearing the pass below found, and the wide view wins ONLY if
   it beats that by SEAT_WIDE. The margin is the whole design: a heading with a legible edge in it is never
   traded for a bigger flat sheet, because an underside with no edge in the frame is the defect this issue
   was filed from, not its fix. Where the face pass finds nothing the sweep answers on its own; where the
   sweep finds nothing - any FLAT level, where `ceilSlab` is zero everywhere - the face pass answers exactly
   as it did and the frames stay byte-identical (flatparity). No geometry write, no RNG draw, nothing that
   touches `vb`/`steps`: this picks a heading, not a level.
   MEASURED DEAL BY DEAL, because the honest answer is deal-dependent. On the four sectors at `surface`'s
   own deal the face rule wins wherever a bearing is derived - 1.02x to 1.27x of the best of 16 swept
   bearings against the 1.5x the margin asks for - so those four arrival frames are byte-identical and
   `surface`'s SEAT rows print ARCHIVE 2.32, RING -0.63, THE STACK 0.88 before and after this term (ABATOIR
   CORE authors its bearing and is never consulted). On the sixteen seeded deals `exposure` deals, ONE
   heading moves: RING TRANSPORT's roll-2 seat ships 0.39 rad where the pass had admitted a face at -0.96,
   and the swept bearing paints 1803 px of slab underside within 12 m against the face's 962 - the wide view
   beating an edge by more than the margin, which is exactly the trade the margin exists for. That deal's
   frame is not the one recorded: `exposure`'s L1 spawn median still reads the recorded 79.70/64.09 at this
   tree, so a heading moved inside the noise of a four-roll median. What the two clauses below confine is
   the OTHER way this term can fire - a seat whose sweep answered on a column outside the reach it scores,
   turning an arrival for a band that paints 0 underside pixels while changing the frame by 20 luma. */
const SEAT_WIDE = 1.5;                                  // band ratio needed to leave the edge bearing
const SEAT_SWEEP = 16;                                   // bearings scored, half a frame apart
function seatFacing(px, py, authored) {
  if (typeof authored === 'number') return authored;    // the level says what you arrive looking at
  const N = MAP.w, cs = MAP.ceilSlab, sf = floorAt(px, py), az = sf + cfg.eye;
  let faceAng = null;
  for (let wantSoffit = 1; wantSoffit >= 0; wantSoffit--) {
    let bx = 0, by = 0, best = Infinity;
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      if (MAP.cell[i]) continue;
      const f = MAP.fz[i] * ZQ;
      if (f < sf + 1 - 1e-9) continue;                  // a deck, not a step: one unit up at least
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRX[d], ny = y + DIRY[d];
        if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= MH - 1) continue;
        const j = ny * N + nx;
        if (MAP.cell[j] || MAP.fz[j] * ZQ > sf + ZQ) continue;   // the face must look down on the seat's band
        if (wantSoffit && !(cs && cs[j] & 1)) continue;          // does that face have a soffit over ITS head?
        const fx = (x + nx + 1) * 0.5, fy = (y + ny + 1) * 0.5;
        const dd = Math.hypot(fx - px, fy - py);
        if (dd > SEAT_LOOK || dd < 1 || dd >= best) continue;
        // The TEST POINT sits 0.2 m this side of the boundary, at the face's own mid-height. Aimed AT
        // the boundary the solver reports a RISER exit at that t and `losZ` calls the face invisible -
        // measured: the first version of this function returned the fallback on all four sectors, and
        // aimed at the raised cell's CENTRE it fails the same way one step earlier, because the target
        // point is then below that cell's own floor. One fifth of a metre back is the cheapest point
        // that is unambiguously in the air the eye can occupy and still on the face's bearing.
        const ux = (fx - px) / dd, uy = (fy - py) / dd;
        if (!losZ(px, py, az, fx - ux * 0.2, fy - uy * 0.2, (sf + f) * 0.5)) continue;
        best = dd; bx = fx; by = fy;
      }
    }
    if (best < Infinity) {
      faceAng = Math.atan2(by - py, bx - px);
      wantSoffit = -2;                                   // found: do not try the looser pass
      break;
    }
  }
  let under = false;
  if (cs) for (let i = 0, L = cs.length; i < L; i++) if (cs[i] & 1) { under = true; break; }
  if (under) {
    const half = Math.atan(cfg.plane);
    /* An underside at distance d answers the screen row f*(z-eye)/d above the horizon, so a run of flagged
       columns from d0 to d1 occupies f*(z-eye)*(1/d0 - 1/d1) of screen height. `d` starts at 1 m because
       closer than that a plane 0.5 m over the eye is off the top of the frame, not on it. */
    const depth = ang => {
      let v = 0;
      for (let k = -3; k <= 3; k++) {
        const a = ang + k * half / 3, cx = Math.cos(a), cy = Math.sin(a);
        let d0 = 0, d1 = 0;
        for (let d = 1; d <= SEAT_LOOK; d += 0.25) {
          const sx = px + cx * d, sy = py + cy * d;
          if (sx < 0 || sy < 0 || sx >= N || sy >= N || isSolid(sx, sy)) break;
          const i = (sy | 0) * N + (sx | 0);
          // REACH IS THE COLUMN'S, NOT THE RAY'S: a cell the ray enters at 11.7 m has its CENTRE at
          // 12.4 m, and `surface`'s census (`sCells`) counts a slab column by the distance of its centre.
          // Scoring the entry point instead let a column the renderer paints past its 12 m reach move an
          // arrival on a band worth 0 underside pixels, which is how this head red `exposure`'s L1 spawn
          // row on a deal whose seat had nothing in reach at all.
          if (Math.hypot((sx | 0) + 0.5 - px, (sy | 0) + 0.5 - py) > SEAT_LOOK) break;
          const z = MAP.ceilPlane ? MAP.ceilPlane[i] : ceilAt(sx | 0, sy | 0);
          if (z > az + 0.05 && (cs[i] & 1)) { if (!d0) d0 = d; d1 = d; }
          else if (d0) break;                            // the underside stopped: the band ends here
        }
        if (d0) v += 1 / d0 - 1 / Math.max(d1, d0 + 0.5);
      }
      return v;
    };
    const faceV = faceAng === null ? 0 : depth(faceAng);
    let best = faceAng === null ? null : { v: faceV, a: faceAng };
    for (let k = 0; k < SEAT_SWEEP; k++) {               // a sweep, not a candidate list - see above
      const a = -Math.PI + k * 2 * Math.PI / SEAT_SWEEP, v = depth(a);
      if (!best || v > best.v) best = { v, a };
    }
    /* The two clauses that decide when the sweep may answer at all.
       `best.v > 0`: the sweep moved a heading only if it framed an underside at all.
       The centre test inside `depth`: the REACH BELONGS TO THE COLUMN, NOT TO THE RAY. A cell the march
       enters at 11.7 m has its CENTRE at 12.4 m, and `surface`'s census counts a slab column by the
       distance of its centre, so scoring the entry point let a column the renderer paints past its own
       reach move an arrival. Measured on `exposure`'s RING TRANSPORT roll-3 deal: 26 flagged columns, not
       one of them within 12 m of the seat, and the unconfined sweep still scored the hairline
       1/12.25 - 1/12.75, beat a face-less pass by beating zero, and repainted the arrival frame by 20 luma
       to show 0 px of underside. A rule may not move a frame on a deck it has already called too far away
       to score. */
    if (best && best.v > 0 && (faceAng === null || best.v > faceV * SEAT_WIDE)) return best.a;
  }
  return faceAng === null ? 0.6 : faceAng;               // nothing in reach: the shipped heading
}

/* #353: an overlook is only a fight if somebody stands above it. The pairing pass finds the geometry;
   this puts a body on it. Placement above is a `takeNear` draw and cannot be asked for a specific cell
   without drawing from Math.random a second time (#90/#96: a generator whose draw count moves makes
   every downstream measurement incomparable), so this is a POST-HOC relocation of an enemy that is
   already on the list - the same number of bodies, the same draws, one of them standing on the
   mezzanine instead of wherever the stream put it. Deterministic (scan order, then BFS distance), and
   it only fires when NOTHING stands above an authored pair, so a deal that already garrisons one keeps
   the placement it had.
   The cell it moves to is reachable by construction: the pairing pass required both cells of the pair
   to answer `d0[i] >= 0`, so this cannot strand a body the occupancy gate is counting. */
/* #353's SECOND half: an overlook whose deck is dark is a mezzanine you can shoot into but not see.
   A light reaches a column only if that column's floor is within one quantum of the SOURCE's own floor
   (the band term in splatLight, #203/#206), so a raised band carries light only from a source that
   STANDS on it - and both the lamp budget and the coverage top-up rank by floor AREA, so a two-cell lip
   loses every contest. Measured on the CI deal, 1 / 4 / 8 of the three generated levels' overlook decks
   read DARK (`alt`'s census, THE STACK's reads lit because its plan authors the lamp by hand).

   This places the source the area ranking cannot, on the deck of every overlook the pairing pass
   authored, and ONLY where that deck is still dark. Three things it has to get right:
   - it STATES its floor in `band` (the #413 shape) instead of deriving it from `z - LHOVER`. floorAt is
     bilinear, so on a cell that touches a riser the derived floor is not the deck's quantum; a plain
     lamp at deck floor + LHOVER lights the deck AND turns the wrong-band census on level 0 from 0 to 2
     cells, because the source claims a band one hover above the deck it stands on.
   - it carries `noglow`. This is the measured half. drawLightGlow admits a disc by the SURFACE's band
     (#206/#221) by sampling a disc's area, and a deck is one or two cells wide: a disc centred on a lip
     put 0.074 of its alpha on a surface that is not its band against the 0.05 this file has gated since
     #221, where main reads 0.009. That is #221's defect worn by a mezzanine lamp instead of a pit lamp.
     The deck's floor is what has to be lit - the bloom is what costs - so this source splats into the
     lightmap and is skipped by the glow pass. The fixture BODY that would make the source visible is
     the next increment: a prop is a footprint, and this cycle ships no footprint it cannot validate.
   - it draws NO RNG and runs after every pass that does, so the rooms, props and bodies are exactly the
     ones the seed dealt; only the light is new. "Dark" is the SHIPPED kernel's answer on a scratch
     lightmap (arrays swapped out and back, never cleared), pre-blur, at the top-up's OWN_MIN: counting
     DELIVERED light would let a datum lamp carried over the lip by blurLight answer for a lamp standing
     on the deck, which is the defect this pass exists to fix (#204 states the rule for the top-up).
   Switched by `overlookEnabled()` along with the pairing pass: with the pairing off there is no pair,
   no source, and `alt`'s deck row goes red for want of a pair rather than for want of a lamp. */
const OVL_LAMP_R = 3.6;                        // a lip is 1-8 cells: a hall-sized disc is what costs
/* #199 THE OTHER HALF OF THE DECK POPULATION: the dark decks the pairing pass never authored.
   `alt`'s census walks EVERY tall column beside a band at least half a metre up, which is a wider
   population than `overlookPairs`: the pairing pass keeps at most OVERLOOK_MAX pairs spaced
   OVERLOOK_SPACING apart, so on the gated deal 2 / 4 / 3 decks per generated level are overlooked
   geography that no rule ever put a source on (the census names them, and they are the whole of its
   DARK count - every pair the pass DID author already reads lit). This lights exactly that
   difference, by the same three rules #353 paid for and no fourth one:
     * the source STATES its floor in `band` (the #413 shape). Deriving it from `z - LHOVER` makes the
       source claim a band one hover above the deck it stands on and turns `alt`'s wrong-band census
       from 0 to 2 cells on level 0 - measured, not reasoned.
     * it carries `noglow` and a `PROP.lamp` BODY. A bloom disc centred on a one-or-two-cell lip puts
       0.074 of its alpha off-band against #221's 0.05 gate; the fixture is what makes the light visible
       instead, and it occludes rather than adds.
     * it draws NO RNG and writes NO `fz`. It is called AFTER #709's give-back on purpose: that pass
       decides which grown deck cells to hand back by whether a source stands on their band, so a lamp
       placed before it would change the grid, and with it the dealt geometry census every other row
       asserts is main's to the cell. Lit after it, the world is the world and only the light is new.
   "Dark" is the shipped kernel's answer on a scratch lightmap, pre-blur, at the top-up's OWN_MIN - the
   same test the pair pass uses, for the same reason: `blurLight` carries light over a lip, and a datum
   pool must not buy a deck a lamp never stood on. A deck the deal already garrisons is skipped by that
   same test, so this never doubles a source.
   #154 APPLIES TO THIS PASS AND DID NOT RUN HERE. The prop pool keeps `SPAWN_CLEAR` metres of the arrival
   seat out of its candidate list (`seatClear`, js/20_level.js), and the pass above chooses its cells from an
   AUTHORED pair; this one chooses them from a census that walks every tall column in the level, so it can
   decide to furnish the deck directly over the room the player wakes in - measured on one ABATOIR CORE deal
   as a lamp standing 1.00 m from the spawn seat, which is the arrival frame #154 exists to keep clear. The
   shipped test is applied here the same way, with the same `SPAWN_CLEAR`, and it binds the FIXTURE and not
   the light: a lamp is a value in a lightmap and blocks nothing, so the deck keeps its lumas, and only the
   mesh - the thing you can walk into - steps out of the ring. Where the deck has a second cell clear of the
   seat, source and fixture move there together (`alt`'s visible-source census asks for a body at the
   SOURCE's own x,y, so the two must agree), nearest the lip first, which is the pairing pass's own ordering.
   Where every cell of the deck is inside the ring the light stays at the lip and no mesh is stood, and the
   ledger says `lit-no-body` - the answer the pairing pass already gives when a deck is furnished out. */
function lightUnauthoredDecks(cfgL, seatXY) {
  if (!overlookEnabled() || !deckLightEnabled() || !topUpEnabled()) return 0;
  const N = MAP.w, cell = MAP.cell, fz = MAP.fz, cz = MAP.cz;
  const OWN_MIN = 0.25;                          // the pair pass's bar (:3009), not a new one
  const SC = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N),
    new Float32Array(N * N), new Float32Array(N * N)];
  const keep = [MAP.light, MAP.lR, MAP.lG, MAP.lB, MAP.lw];
  let placed = 0;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x;
    if (cell[i] || cz[i] <= CZ_DEF) continue;                  // tall air: the census's own predicate
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRX[d], ny = y + DIRY[d];
      if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
      const j = ny * N + nx;
      if (cell[j] || (fz[j] - fz[i]) * ZQ < 0.5) continue;      // a band at least half a metre above it
      const fl = fz[j] * ZQ;
      for (const a of SC) a.fill(0);
      MAP.light = SC[0]; MAP.lR = SC[1]; MAP.lG = SC[2]; MAP.lB = SC[3]; MAP.lw = SC[4];
      for (const L of LIGHTS) if (Math.abs(lightBand(L) - fl) <= ZQ + 1e-9) splatLight(L, L.str);
      const own = MAP.light[j];
      MAP.light = keep[0]; MAP.lR = keep[1]; MAP.lG = keep[2]; MAP.lB = keep[3]; MAP.lw = keep[4];
      if (own >= OWN_MIN) break;                                // already garrished - and it is a pair's deck
      const lx = j % N, ly = (j / N) | 0;                       // the lip cell itself: the deck is 1-2 cells
      const px = lx + 0.5, py = ly + 0.5;
      if (!PROPS.every(q => Math.hypot(q.x - px, q.y - py) > 0.6) ||
          !ENEMIES.every(q => Math.hypot(q.x - px, q.y - py) > 0.6)) { overlookLamps.push({ low: i, deck: j, at: -1, own: +own.toFixed(3), why: 'no-free-cell' }); break; }
      // #154: the seat's own ring, read off the shipped constant - `SPAWN_CLEAR = 0` is the A/B knob.
      const seatClear = (x, y) => !(SPAWN_CLEAR > 0) || !seatXY ||
        dist2(x, y, seatXY[0], seatXY[1]) >= SPAWN_CLEAR * SPAWN_CLEAR;
      let sx = px, sy = py, body = true;
      if (!seatClear(px, py)) {
        // the deck is 1-2 cells: walk ITS OWN band for a cell clear of the seat, nearest the lip first
        let pick = -1, bestD = Infinity;
        const seen = new Uint8Array(N * N), st = [j];
        seen[j] = 1;
        while (st.length) {
          const c = st.pop();
          const cx = (c % N) + 0.5, cy = ((c / N) | 0) + 0.5, d = Math.hypot(cx - px, cy - py);
          if (d < bestD && d > 0 && seatClear(cx, cy) &&
              PROPS.every(q => Math.hypot(q.x - cx, q.y - cy) > 0.6)) { pick = c; bestD = d; }
          for (let k = 0; k < 4; k++) {
            const nx = (c % N) + DIRX[k], ny = ((c / N) | 0) + DIRY[k];
            if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
            const ni = ny * N + nx;
            if (seen[ni] || cell[ni] || fz[ni] !== fz[j]) continue;
            seen[ni] = 1; st.push(ni);
          }
        }
        if (pick >= 0) { sx = (pick % N) + 0.5; sy = ((pick / N) | 0) + 0.5; }
        else body = false;                              // the whole deck is the seat's foreground
      }
      const si = (sy | 0) * N + (sx | 0);
      const lampLight = { x: sx, y: sy, z: fl + LHOVER, band: fl, r: OVL_LAMP_R, str: TOPUP_BASE * TOPUP_MINF,
        col: cfgL.lampCol, stat: 1, ovl: 1, noglow: 1 };
      LIGHTS.push(lampLight);
      if (deckBodyEnabled() && body)
        PROPS.push({ tex: PROP.lamp, x: sx, y: sy, z: floorAt(sx, sy), scale: 0.95, kind: 'lamp',
          yaw: propYaw(sx, sy), ovl: 1, light: lampLight });
      overlookLamps.push({ low: i, deck: j, at: si, own: +own.toFixed(3),
        why: body ? 'unserved-deck' : 'lit-no-body' });
      placed++;
      break;
    }
  }
  return placed;
}

function lightOverlookDecks(cfgL) {
  /* topUpEnabled() is the knob LAMPS=off flips in tools/view.js, and this pass sits under it because the
     control has to mean "no lamp this project chose to place". Measured ungated: flatparity's PARITY
     record - the build before lamps, 2c5a94f - moved on L0 and L1, and the gap row that attributes the
     shipped-vs-knob-off light delta to "the top-up lamps and nothing else" went red, because a rule
     outside the knob appends a lamp to BOTH lists at different indices. Gated, PARITY is main's again on
     all four levels and only the shipped senses (LOCK/DEALT) move. */
  overlookLamps = [];                        // #353: the ledger belongs to this level, knob-off included
  if (!overlookEnabled() || !deckLightEnabled() || !topUpEnabled() || !overlookPairs.length) return 0;
  const N = MAP.w, cell = MAP.cell, fz = MAP.fz;
  const OWN_MIN = 0.25;                        // :3009's "a floor that is actually LIT", not a new bar
  const SC = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N),
    new Float32Array(N * N), new Float32Array(N * N)];
  const keep = [MAP.light, MAP.lR, MAP.lG, MAP.lB, MAP.lw];
  let placed = 0, bodyPlaced = 0;
  const ledger = (p, at, own, why) =>
    overlookLamps.push({ low: p[0], deck: p[1], at: at, own: +own.toFixed(3), why: why });
  for (const p of overlookPairs) {
    if (cell[p[1]]) { ledger(p, -1, 0, 'solid'); continue; }
    const fl = fz[p[1]] * ZQ;
    for (const a of SC) a.fill(0);
    MAP.light = SC[0]; MAP.lR = SC[1]; MAP.lG = SC[2]; MAP.lB = SC[3]; MAP.lw = SC[4];
    for (const L of LIGHTS) if (Math.abs(lightBand(L) - fl) <= ZQ + 1e-9) splatLight(L, L.str);
    const own = MAP.light[p[1]];                        // what the deck's OWN band already delivers it
    MAP.light = keep[0]; MAP.lR = keep[1]; MAP.lG = keep[2]; MAP.lB = keep[3]; MAP.lw = keep[4];
    if (own >= OWN_MIN) { ledger(p, -1, own, 'own-band'); continue; }   // the deal already garrisons this deck
    // Strength by the deck band's own area - the #213 rule the authored lamps and the coverage top-up
    // both use - and the cell of that band nearest the lip that nothing else stands in, so the source is
    // at the edge the overlook is about rather than across the deck.
    const order = [];
    { const seen = new Uint8Array(N * N), st = [p[1]];
      seen[p[1]] = 1;
      while (st.length) {
        const c = st.pop(); order.push(c); const cx = c % N, cy = (c / N) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = cx + DIRX[d], ny = cy + DIRY[d];
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const ni = ny * N + nx;
          if (seen[ni] || cell[ni] || fz[ni] !== fz[p[1]]) continue;
          seen[ni] = 1; st.push(ni);
        } }
    }
    const jx = (p[1] % N) + 0.5, jy = ((p[1] / N) | 0) + 0.5;
    /* #421: a SOURCE needs no free cell; only the fixture BODY does. The scan below used to refuse the
       whole pair when every cell of the deck's band stood within 0.6 m of a prop or a garrison, which on
       a two-unit band is a real outcome - the pairing now picks the top of a staircase, so the deck it
       must light is a small landing that the deal has already furnished - and the result was a DARK
       upper floor, this issue's own defect wearing a different hat. A lamp is not a physical object: it
       is a static source with its glow disc off (#221's gate untouched), so the light goes on the lip
       cell either way and the mesh stands only where nothing else stands. Where a free cell does exist
       nothing changes at all, so the picture this pass shipped with stays the picture. */
    let at = -1, best = Infinity, atBody = -1, bestBody = Infinity;
    for (const c of order) {
      const cx = (c % N) + 0.5, cy = ((c / N) | 0) + 0.5, d = Math.hypot(cx - jx, cy - jy);
      if (d < best) { at = c; best = d; }
      if (d >= bestBody) continue;
      /* #421: the clearance that survives is the one about STANDING FURNITURE - a fixture must not be
         built inside a crate, which is permanent and visible from below. The ENEMIES test is dropped for
         this one case because a two-unit deck is a landing the deal garrisons, and a moving body standing
         in front of a lamp for a second is not the defect this pass exists to prevent; refusing the lamp
         outright was, which is the row above this scan already fails on. */
      if (!PROPS.every(q => Math.hypot(q.x - cx, q.y - cy) > 0.6)) continue;
      atBody = c; bestBody = d;
    }
    if (at < 0) { ledger(p, -1, own, 'no-band-cell'); continue; }        // the deck is not open air at all
    if (atBody >= 0) at = atBody;                                        // light and fixture agree where they can
    const x = (at % N) + 0.5, y = ((at / N) | 0) + 0.5;
    const tsc = Math.min(0.6, Math.max(TOPUP_MINF, order.length / TOPUP_TARGET));
    const lampLight = { x: x, y: y, z: fl + LHOVER, band: fl, r: OVL_LAMP_R, str: TOPUP_BASE * tsc,
      col: cfgL.lampCol, stat: 1, ovl: 1, noglow: 1 };
    LIGHTS.push(lampLight);
    /* #353: the source's BODY. This is not a second light and it draws no RNG: it is the shipped
       `PROP.lamp` mesh - the same footprint the generator stands in every corridor (js/12_sprites.js
       authors the sheet, js/13_mesh.js parts it) - put on the deck cell the pass just chose, at the same
       cell centre as the source, so the light and the fixture cannot disagree about where the lamp is.
       It is drawn by the prop/mesh pass and never by drawLightGlow, so #221's off-band ALPHA gate is
       untouched by construction: a body occludes, it does not add. The cell is free of props and bodies
       by the two `every` tests above, so this cannot stand a lamp inside a crate. */
    if (deckBodyEnabled() && atBody >= 0) {
      PROPS.push({ tex: PROP.lamp, x: x, y: y, z: floorAt(x, y), scale: 0.95, kind: 'lamp',
        yaw: propYaw(x, y), ovl: 1, light: lampLight });
      bodyPlaced++;
    }
    ledger(p, at, own, deckBodyEnabled() && atBody >= 0 ? 'lit' : 'lit-no-body');
    placed++;
  }
  return placed;
}

/* #353's last unfought half. The pairing pass authors up to OVERLOOK_MAX overlooks per sector and the
   deck-light pass puts a lamp on EVERY one of them, but this pass - the one that decides whether an
   overlook is a fight or a view - garrisoned `seats[0]` and returned. Measured on the CI deal: 2 pairs
   per generated sector, 1 body standing above them, so the second mezzanine is exactly the scenery this
   issue was filed about, one storey up and lit, with nobody on it. The row `alt` prints for the DECKS
   (`every overlook this rule authored has a source on its deck`) already insists on one source per pair;
   this is the same guarantee for the body you shoot at.
   WHICH body moves, and why it can be moved cheaply: the one FURTHEST from the seat that is not already
   on a deck, the rule this pass already used - it is simply applied per empty deck now instead of once.
   That choice is not a preference, it is what keeps the dealt frame the dealt frame. The bodies this pass
   relocates are chosen by descending distance from the arrival seat, so the first move is a body the
   arrival camera cannot contain, and the second is further out still; the frame `flatparity` hashes and
   the seats `exposure` samples are painted by what is NEAR the seat. No RNG is drawn here, so the dice
   downstream - props, lamps, fixtures, every height write - land where they landed before.
   #959 ADDS THE OTHER HALF OF THAT SENTENCE: A DECK YOU GARRISON IS NOT A CRAWLSPACE. This pass puts a
   body on a mezzanine and stops asking whether the body fits the air it was just put in, and the deck's
   OWN clearance is whatever the volume pass left it - measured CZ_DEF (1.00 m) on the CI deal's pairs,
   against a 1.02 m grunt. `seatHostilesToGrid`, which runs after the last height write for exactly that
   reason, then obligingly walks that body off the deck it is the garrison of: the deck stays lit and
   reachable with nobody on it, which is #353's defect re-opened by the row at `alt`. So the pass that
   stands a body on a deck now authors the air above it, ONE `cz` write on the deck cell itself, sized by
   the body's own height. That is the same claim `CZ_AUTH_TALL` makes for the LOW cell of the pair, in the
   deck's own dialect, and `heights`' CZ_PUNCH census is the bound: what is authored here is the tallest
   hostile plus the fit slack (a brute is 7 quanta, 1.75 m, under the 12-quanta punch), never a vault.
   No RNG is drawn and no body is picked differently: WHICH body goes on WHICH deck is unchanged from
   main, and a deck the deal already garrisons needs no write because `bodySeat` already put a fitting
   body there. */
function authorOverlooked(dist) {
  globalThis.BODYDECK = { seats: overlookPairs.length, raised: 0, at: null };
  if (!overlookPairs.length || !ENEMIES.length) return;
  const N = MAP.w;
  const seats = overlookPairs.map(p => [p[1] % N, (p[1] / N) | 0]);
  const onADeck = e => seats.some(s => (e.x | 0) === s[0] && (e.y | 0) === s[1]);
  const posted = new Set();
  for (let k = 0; k < seats.length; k++) {
    const s = seats[k];
    let who = ENEMIES.find(e => (e.x | 0) === s[0] && (e.y | 0) === s[1]);      // the deal garrisons it
    if (!who) {
      let pick = null, best = -1;
      for (const e of ENEMIES) {
        if (posted.has(e) || onADeck(e)) continue;    // never strip one deck to fill another
        const d = dist[(e.y | 0) * N + (e.x | 0)];
        if (d > best) { best = d; pick = e; }         // furthest from the seat: outside the dealt frame
      }
      if (!pick) break;
      posted.add(pick);
      pick.x = s[0] + 0.5; pick.y = s[1] + 0.5; pick.lx = pick.x; pick.ly = pick.y;
      who = pick;
    }
    // #959: the deck holds the body this pass stood on it. `cz` is the whole write - the tallest hostile
    // plus the fit slack, rounded up to a quantum, and NOTHING rewinds it: the authored pass's undo log
    // is long closed here. A `cz` write without the relink below ships last frame's ceilings (AGENTS).
    if (!bodyFits(s[0] + 0.5, s[1] + 0.5, who.scale)) {
      const i = s[1] * N + s[0];
      const need = Math.ceil((who.scale + BODY_FIT) / ZQ);
      if (MAP.cz[i] < need) {
        MAP.cz[i] = need;
        const L = globalThis.BODYDECK; L.raised++; L.at = L.at || [s[0], s[1], need];
      }
    }
  }
  if (globalThis.BODYDECK.raised) linkBoundaries();
}

/* #695 take two: the arrival sight line, applied. Called once per level from BOTH placement paths,
   after the seat and its heading exist and after every prop has been placed, so it sees the finished
   prop set. Reads the grid and PROPS; writes x, y, z, yaw of at most one prop per occluding pick, and
   calls no Math.random - the deal downstream of a level with nothing to move is the deal main built. */
function rankLoudProps(sx, sy, ang) {
  /* The census `view.js props` reads. `loud` counts the props this rule could ever act on, so a build
     that does not run the pass at all reads loud 0 while a build that runs it and finds nothing reads
     loud > 0 / occl 0 - the two cases a byte digest cannot tell apart. `seat` is the arrival seat and
     heading the census names in its A/B command, and `log` carries each move's from/to cell. No draw,
     no pixel: this is a counter with a name attached. */
  PROPSIGHT = { loud: 0, occl: 0, moved: 0, stuck: 0, quiet: 0, band: 0, cross: 0, plane: 0, slab: 0, body: 0, bodyAt: [], stuckAt: [], seat: [sx, sy, ang], log: [],
    lamp: 0, lampBand: 0, lampOpen: 0, lampBody: 0, lampAuth: 0, lampDeck: 0, lampAt: [], lampFound: 0, lampMoved: 0, lampStuck: 0, lampStuckAt: [],
    up: 0, upFix: 0, upAt: [], upEdge: 0 };
  if (!propSightEnabled) return;
  const N = MW;
  const loud = p => p.kind === 'crate' || p.kind === 'barrel';
  /* #421 AN OCCLUDER HAS TO BE A THING THE DEALT FRAME CAN CONTAIN AT ALL. Everything this rule tests
     is measured on the deck the player is dealt a seat ON: `openPast` walks ground, the sideways walk
     hands the prop to a cell on its own deck, and the whole point is that a body walking up the arrival
     sight line should not be hidden behind hazard-striped scenery. A crate standing on a deck two units
     above or below that plane is not on that walk - and, once a raised band is a full storey (#421), it
     is not in the dealt frame either: the slab it stands on hides it, so the pass was spending a move or
     a quiet rank on pixels the dealt seat draws none of (the pixel ground truth in `view.js props` reads
     that as zero differing pixels for that prop, which is #772's finding stated without a ray). The
     test is the SAME one the relocation already uses for its own destination - equality of `MAP.fz`, the
     authored floor quantum - applied to the seat instead of to the destination cell, so no new constant,
     tolerance or height rule enters the level: it says "the deck you are standing on", which is the
     plane the sight line this rule protects actually runs along. A prop on another storey is left
     exactly where the generator authored it, bright and unranked, and counted in `plane`. */
  const fzSeat = MAP.fz[(sy | 0) * N + (sx | 0)];
  /* ...AND NOTHING MAY STAND IN FRONT OF IT. The same rule reads the other half of #772's finding: a prop
     on the seat's own deck can still be out of the frame, because `MAP.cell` does not mark a raised band
     solid - the asymmetry `bandExitT`'s own note states, "a raised band is not SOLID, so the march above
     walks straight through a slab of floor whose riser the wall pass paints". At the one-unit band that
     asymmetry was invisible: a slab shoulder high still left a crate's head over the lip. At a two-unit
     storey (#421) the slab is taller than the eye line to that crate, so the wall pass paints a face over
     every pixel of it and the pass was moving, or dimming, a prop the dealt frame contains none of.
     This is the bounded query that question needs, and it is a floor-plane question, not a ray cast: the
     one playable band per column means everything BELOW a column's floor plane is slab, so the eye finds
     the prop if the straight line from the dealt eye to the TOP of the prop stays under every floor plane
     it crosses (and crosses no wall). `2 * cfg.eye` above the prop's own deck is the top: twice standing
     eye height, and taller than the tallest crate or barrel sprite js/13_mesh.js draws (a crate spans
     0.80 authored units), so the clause fires only when even an oversized prop would be wholly behind the
     slab - a prop with any chance of a pixel over the lip stays an occluder and still gets walked off. */
  const zEye = floorAt(sx, sy) + cfg.eye;
  const seenFromSeat = (px, py, pTop, d, ux, uy) => {
    for (let s = 0.5; s < d - 0.25; s += 0.25) {
      const gx = (sx + ux * s) | 0, gy = (sy + uy * s) | 0;
      if (gx < 1 || gy < 1 || gx >= N - 1 || gy >= N - 1) return false;
      const i = gy * N + gx;
      if (MAP.cell[i]) return false;                                  // a wall: the frame holds none of it
      if (MAP.fz[i] * ZQ > zEye + (pTop - zEye) * (s / d) - 1e-9) return false;   // inside that column's slab
    }
    return true;
  };
  // one BFS from the seat: a prop may not be walked into a pocket the player cannot reach, and a prop he
  // cannot reach cannot hide anything from him either, so one array answers both tests.
  const reach = bfsReach(MAP.cell, MAP.fz, N, (sy | 0) * N + (sx | 0), MAP.vb, MAP.feat);
  const occupied = (i, skip) => {
    for (const p of PROPS) if (p !== skip && ((p.y | 0) * N + (p.x | 0)) === i) return true;
    for (const p of PICKUPS) if ((p.y | 0) * N + (p.x | 0) === i) return true;
    for (const p of ENEMIES) if ((p.y | 0) * N + (p.x | 0) === i) return true;
    return false;
  };
  /* metres of clear ground PAST the prop along the seat's ray. A prop against a wall, a door jamb or a
     floor that steps up is a detail on a surface; a prop with open deck behind it is the thing a body
     would be hidden by, and only the second case is what this rule is about. */
  const openPast = (px, py, ux, uy, from) => {
    let clear = 0;
    for (let s = from + 0.75; clear < SIGHT_OPEN + 0.01; s += 0.25) {
      const qx = px + ux * s, qy = py + uy * s, gx = qx | 0, gy = qy | 0;
      if (gx < 1 || gy < 1 || gx >= N - 1 || gy >= N - 1) return clear;
      const i = gy * N + gx;
      if (MAP.cell[i] || reach[i] < 0) return clear;
      clear += 0.25;
      if (clear > SIGHT_OPEN + 8) return clear;                 // plenty: stop walking the whole level
    }
    return clear;
  };
  for (const p of PROPS) {
    if (!loud(p)) continue;
    PROPSIGHT.loud++;
    const dx = p.x - sx, dy = p.y - sy, d = Math.hypot(dx, dy);
    if (d < SIGHT_NEAR || d > SIGHT_FAR) continue;
    let da = Math.atan2(dy, dx) - ang;
    while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) > SIGHT_BAND) continue;      // off the frame's centre: scenery, not the first thing you see
    if (MAP.fz[(p.y | 0) * N + (p.x | 0)] !== fzSeat) { PROPSIGHT.plane++; continue; }   // another storey: not in this frame
    const ux = dx / d, uy = dy / d;
    if (!seenFromSeat(sx, sy, p.z + 2 * cfg.eye, d, ux, uy)) { PROPSIGHT.slab++; continue; }   // slab or wall in front: nothing of it is drawn
    if (openPast(sx, sy, ux, uy, d) < SIGHT_OPEN) continue;   // nothing behind it to hide
    PROPSIGHT.occl++;
    const fzAuth = MAP.fz[(p.y | 0) * N + (p.x | 0)];   // #695 item 1: the deck this prop was authored on
    /* Walk SIDEWAYS, left first, one then two then three then four cells: the shortest move that leaves
       the band. Left-first rather than hash-chosen, because the perpendicular's sign is a function of the
       bearing and a coin flip per prop would read as one more draw bolted onto the deal. */
    let nx = -1, ny = -1, fx = -1, fy = 0;           // fx,fy: where the walk STOPPED honouring the deck (#695 item 1)
    for (let step = 1; step <= SIGHT_REACH && nx < 0; step++) {
      for (let side = 0; side < 2 && nx < 0; side++) {
        const sgn = side ? 1 : -1;
        const qx = p.x - uy * sgn * step, qy = p.y + ux * sgn * step;
        const gx = qx | 0, gy = qy | 0, i = gy * N + gx;
        if (gx < 1 || gy < 1 || gx >= N - 1 || gy >= N - 1) continue;
        if (MAP.cell[i] || reach[i] < 0 || occupied(i, p)) continue;
        // the destination must be OUT of the band and out of the seat's own square
        const ddx = gx + 0.5 - sx, ddy = gy + 0.5 - sy, dd = Math.hypot(ddx, ddy);
        if (dd < SIGHT_NEAR) continue;
        let b = Math.atan2(ddy, ddx) - ang;
        while (b > Math.PI) b -= TAU; while (b < -Math.PI) b += TAU;
        if (Math.abs(b) <= SIGHT_BAND && dd <= SIGHT_FAR) continue;
        if (isSolid(gx + 0.5, gy + 0.5)) continue;
        /* #695 item 1: SAME DECK. Every test above is about the player's sight line and his ability to
           reach the cell; none of them reads a height, and a perpendicular walk of up to SIGHT_REACH cells
           crosses a stepped room's bands easily. A crate on the deck ABOVE the one it was authored on is a
           false statement about the level - it says that storey is reachable storage when it is the storey
           you cannot get to - which is worse than the sight-line defect this pass was written to fix, so a
           candidate standing on another floor is simply not a destination and the walk tries the next cell.
           `fzAuth` is the prop's OWN floor, read before anything moves, so this compares the relocation to
           what the generator authored rather than to whatever the walk was doing last. Recording `fx,fy`
           one line EARLIER - the first cell that satisfies every other test, which is exactly where the
           pre-item-1 walk would have parked the prop - is what lets `view.js props` price this test on the
           same deal instead of arguing that stepped rooms exist. */
        if (fx < 0) { fx = gx; fy = gy; }
        if (MAP.fz[i] !== fzAuth) { PROPSIGHT.band++; continue; }
        nx = gx; ny = gy;
      }
    }
    if (nx < 0) {
      /* #695 take three: the RANK pays when the CELL cannot. Everything above is a placement rule, and a
         prop walled in on its own deck has nowhere to be placed, so on that deal the shipped frame used to
         keep the defect this pass exists to remove: the loudest paint in the room standing dead centre on
         the sight line the player is dealt, with 3 m of open deck behind it to hide a body. The other half
         of the ruling is already in the game - js/10_assets.js gives the hazard paint two ranks, and the
         quiet one is what a wall's service run pays. A prop that cannot step off the line is scenery that
         has lost the argument, so it pays the same rank: same hue, same chevron, same black contrast, and
         0.74x of the delivered light (js/40_render.js PROP_RANK_QUIET). Nothing else in the room is
         touched, so this is a rank move on one object, not a dim: `quiet` counts how many props paid it and
         `view.js props` prices it on the pixels by flipping the flag on the same prop in the same deal.
         `p.quiet` is set here and nowhere else; props are rebuilt every deal, so it cannot leak between
         levels, and a prop demoted once is demoted by the same test on a re-run (the pass stays a fixed
         point). */
      if (propQuietEnabled) { p.quiet = 1; PROPSIGHT.quiet++; }
      PROPSIGHT.stuck++; PROPSIGHT.stuckAt.push([p.x | 0, p.y | 0, p.kind, fzAuth, PROPS.indexOf(p)]); continue;
    }
    if (fx >= 0 && MAP.fz[fy * N + fx] !== fzAuth) PROPSIGHT.cross++;   // the deck test is what moved THIS one
    PROPSIGHT.log.push([p.x, p.y, nx + 0.5, ny + 0.5, p.kind, PROPS.indexOf(p)]);
    p.x = nx + 0.5; p.y = ny + 0.5; p.z = floorAt(p.x, p.y); p.yaw = propYaw(p.x, p.y);
    PROPSIGHT.moved++;
  }
  /* #1077 THE CORRIDOR RULE, ASKED OF A LAMP. The census below is the population; this is the answer to
     it, added after the census landed (PR #1082) and measured there at 0.84 in-band lamps a deal and
     0.36 with open deck behind. The test is `rankLoudProps`'s OWN four, re-run on the one prop kind the
     `loud` list omits - `SIGHT_NEAR..SIGHT_FAR` metres out, inside `SIGHT_BAND` of the dealt bearing, on
     the seat's own floor plane, and actually drawn from the eye by `seenFromSeat` - plus the openness
     clause that makes an occluder an occluder (`openPast >= SIGHT_OPEN`), or a dealt body standing across
     the shade right now. A fixture against a wall is a detail on a surface and is left alone, exactly as
     a crate against a wall is left alone.
     WHERE IT GOES, and this is the one place a lamp is not a crate: the destination must clear the band
     by the WIDTH OF ITS OWN SHADE, not merely put the fixture's centre point outside it. A post is thin
     (LAMP_W, the shade's half-width off js/13_mesh.js `lamp`), so at 8 m the 20 deg band is ~2.9 m wide
     and a lamp parked one cell off the centre line still has half its shade in the frame's middle; the
     margin is `atan(LAMP_W / dd)`, which is a footprint read off the mesh, not a new band constant. The
     walk, the reachability BFS, the same-deck test and left-first ordering are the crate walk's, reused
     unchanged - and as in `PROPSOFF` (#834's rework) THE LIGHT IS NOT TOUCHED: the source stands at the
     cell the draw picked, so this moves a post and its shade and cannot relight, dim or re-rank anything,
     which is what `alt`'s coverage rows and `cull`'s lamp core census are there to prove.
     TWO KINDS ARE EXCLUDED, and both are named in the census rather than squeezed: an authored plan mark
     (`plan`) stands where the plan says (#951's ruling), and an overlook deck body (`ovl`) IS its own
     light's fixture, so moving it would move the lamp away from the source #353 pinned it to. A dealt
     fixture with nowhere legal to go is COUNTED (`lampStuck`, printed by name in `view.js props`) and
     left where it is: it is not demoted, because the quiet rank is hazard paint and a lamp wears none,
     and it is not pushed into a cell the rule cannot vouch for. No draw and no dice anywhere here, so the
     deal downstream is the deal main dealt. */
  if (propSightEnabled) {
    for (const p of PROPS) {
      if (p.kind !== 'lamp' || p.plan || p.ovl) continue;
      const dx = p.x - sx, dy = p.y - sy, d = Math.hypot(dx, dy);
      if (d < SIGHT_NEAR || d > SIGHT_FAR) continue;
      let da = Math.atan2(dy, dx) - ang;
      while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      if (Math.abs(da) > SIGHT_BAND) continue;
      if (MAP.fz[(p.y | 0) * N + (p.x | 0)] !== fzSeat) continue;      // another storey: out of this frame
      const ux = dx / d, uy = dy / d;
      if (!seenFromSeat(sx, sy, p.z + 2 * cfg.eye, d, ux, uy)) continue;
      let wants = openPast(sx, sy, ux, uy, d) >= SIGHT_OPEN;           // open deck behind: a body reads on it
      for (const e of ENEMIES) {
        if (wants) break;
        const bd = Math.hypot(e.x - sx, e.y - sy);
        if (bd <= d || bd > SIGHT_FAR) continue;
        if (MAP.fz[(e.y | 0) * N + (e.x | 0)] !== fzSeat) continue;
        if (Math.abs((e.x - p.x) * -uy + (e.y - p.y) * ux) < LAMP_W) wants = true;
      }
      if (!wants) continue;
      PROPSIGHT.lampFound++;
      let nx = -1, ny = -1;
      for (let step = 1; step <= SIGHT_REACH && nx < 0; step++) {
        for (let side = 0; side < 2 && nx < 0; side++) {
          const sgn = side ? 1 : -1;
          const qx = p.x - uy * sgn * step, qy = p.y + ux * sgn * step;
          const gx = qx | 0, gy = qy | 0, i = gy * N + gx;
          if (gx < 1 || gy < 1 || gx >= N - 1 || gy >= N - 1) continue;
          if (MAP.cell[i] || reach[i] < 0 || occupied(i, p)) continue;
          const ddx = gx + 0.5 - sx, ddy = gy + 0.5 - sy, dd = Math.hypot(ddx, ddy);
          if (dd < SIGHT_NEAR) continue;
          let b = Math.atan2(ddy, ddx) - ang;
          while (b > Math.PI) b -= TAU; while (b < -Math.PI) b += TAU;
          // the SHADE clear of the band, not its centre: the lamp-sized half of this rule
          if (dd <= SIGHT_FAR && Math.abs(b) <= SIGHT_BAND + Math.atan(LAMP_W / Math.max(dd, 0.5))) continue;
          if (isSolid(gx + 0.5, gy + 0.5)) continue;
          if (MAP.fz[i] !== fzSeat) continue;                          // same deck: #695 item 1, reused
          nx = gx; ny = gy;
        }
      }
      if (nx < 0) {
        PROPSIGHT.lampStuck++;
        if (PROPSIGHT.lampStuckAt.length < 4) PROPSIGHT.lampStuckAt.push([(p.x | 0) + 0.5, (p.y | 0) + 0.5, +d.toFixed(1)]);
        continue;                                                     // counted, not squeezed
      }
      PROPSIGHT.log.push([p.x, p.y, nx + 0.5, ny + 0.5, p.kind, PROPS.indexOf(p)]);
      p.x = nx + 0.5; p.y = ny + 0.5; p.z = floorAt(p.x, p.y); p.yaw = propYaw(p.x, p.y);
      PROPSIGHT.lampMoved++;
    }
  }
  /* #1077 THE COUNT THAT WAS NEVER TAKEN, read at the same seat and with the same four tests the crate
     and barrel rule uses - distance, the centre band, the seat's own deck plane, and seen from the eye -
     so the number it prints is the same quantity the corridor rule polices, just of the prop kind the
     list omits. It now runs AFTER the lamp walk above, so what it prints is the frame the player is
     actually dealt: `in-band` is the residual, and the walk's own spend is `found / moved / stuck`.
     The census itself writes no position: no rank, no draw, no dice. */
  if (propSightEnabled) {
    for (const p of PROPS) {
      if (p.kind !== 'lamp') continue;
      PROPSIGHT.lamp++;
      const dx = p.x - sx, dy = p.y - sy, d = Math.hypot(dx, dy);
      if (d < SIGHT_NEAR || d > SIGHT_FAR) continue;
      let da = Math.atan2(dy, dx) - ang;
      while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      if (Math.abs(da) > SIGHT_BAND) continue;
      if (MAP.fz[(p.y | 0) * N + (p.x | 0)] !== fzSeat) continue;    // another storey: not in this frame
      const ux = dx / d, uy = dy / d;
      if (!seenFromSeat(sx, sy, p.z + 2 * cfg.eye, d, ux, uy)) continue;
      PROPSIGHT.lampBand++;
      let why = p.plan ? 'authored plan mark' : p.ovl ? 'deck body, it is its own light' : 'dealt fixture';
      if (p.plan) PROPSIGHT.lampAuth++;
      else if (p.ovl) PROPSIGHT.lampDeck++;
      // Could a body be hidden behind it? The corridor rule's own test, re-run for this kind.
      const hid = openPast(sx, sy, ux, uy, d) >= SIGHT_OPEN;
      if (hid) PROPSIGHT.lampOpen++;
      // ...and is one standing there NOW? The lamp's own silhouette across a dealt body, not the 20 deg band.
      let across = 0;
      for (const e of ENEMIES) {
        const bd = Math.hypot(e.x - sx, e.y - sy);
        if (bd <= d || bd > SIGHT_FAR) continue;
        if (MAP.fz[(e.y | 0) * N + (e.x | 0)] !== fzSeat) continue;
        if (Math.abs((e.x - p.x) * -uy + (e.y - p.y) * ux) < LAMP_W) { across = 1; break; }
      }
      if (across) { PROPSIGHT.lampBody++; why += ', a dealt body across its silhouette'; }
      if (hid || across) {
        if (PROPSIGHT.lampAt.length < 4)
          PROPSIGHT.lampAt.push([(p.x | 0) + 0.5, (p.y | 0) + 0.5, +d.toFixed(1), why].join(' '));
      }
    }
  }
  /* #1083 WHAT STANDS ABOVE THE DECK YOU ARE DEALT ON. `plane` above counts the props this rule REFUSES
     because they are on another storey; it says nothing about the ones the dealt frame paints anyway, and
     the complaint this issue is written about is exactly that picture - a hostile at the top of the frame
     with no floor under him, because the near edge of the deck he stands on is a strip a few pixels high at
     that distance and its top surface is hidden by its own front edge. Nothing has ever counted that
     population at the seat the player is dealt, which is the number that decides whether the fix is an
     arrival-frame cue or a cue paid only in the rooms the player walks into. So ask the corridor rule's own
     question with the storey test INVERTED, at the same seat and with the same geometry it already uses:
     `SIGHT_NEAR..SIGHT_FAR` metres out, inside the frame's OWN horizontal half-extent (`atan(cfg.plane)`,
     js/00_core.js - the whole frame, not the centre band, because "is he above me or on my floor?" is asked
     about a hostile anywhere in the picture, not only at the crosshair), on a cell whose floor plane is
     strictly ABOVE the seat's (`MAP.fz > fzSeat`, the same authored byte `plane` reads), and drawn: the
     march is `seenFromSeat` aimed at the TOP of the standing thing, which is the clause that says the slab
     between the two decks hides ALL of it (`2*cfg.eye` above its own deck is that file's own convention for
     the top of a standing object, and it is the generous end - see the note above `seenFromSeat`). A body or
     a fitting that fails it is genuinely behind the slab and paints nothing, so it is not in this picture.
     `upEdge` is the cue's carrier priced in buffer pixels: march from the seat to that object and take the
     first cell whose floor plane is above the seat's - the near edge of the deck he is on - and project it
     with the renderer's own row law, `(z - eyeZ) * BH / depth` (js/40_render.js:277). That is how many
     pixels of picture the deck's own top edge delivers at the seat, which is how much room a cue has.
     No draw, no dice, no position written, no pixel: `flatparity`'s bytes are the proof, which is why this
     can land before the cue it prices. */
  if (propSightEnabled) {
    const HALF = Math.atan(cfg.plane);                    // the frame's own half-extent: 35.7 deg
    const upTally = (ox, oy, oz, what) => {
      const dx = ox - sx, dy = oy - sy, d = Math.hypot(dx, dy);
      if (d < SIGHT_NEAR || d > SIGHT_FAR) return;
      let da = Math.atan2(dy, dx) - ang;
      while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      if (Math.abs(da) > HALF) return;
      const ci = (oy | 0) * N + (ox | 0);
      if (MAP.fz[ci] <= fzSeat) return;                   // same deck or below: not above you
      const ux = dx / d, uy = dy / d;
      if (!seenFromSeat(sx, sy, oz + 2 * cfg.eye, d, ux, uy)) return;   // the slab hides all of it
      if (what === 'body') PROPSIGHT.up++; else PROPSIGHT.upFix++;
      let edge = 0;
      for (let s = 0.5; s < d; s += 0.25) {
        const gx = (sx + ux * s) | 0, gy = (sy + uy * s) | 0;
        if (gx < 1 || gy < 1 || gx >= N - 1 || gy >= N - 1) break;
        const i = gy * N + gx;
        if (MAP.cell[i]) break;
        if (MAP.fz[i] > fzSeat) { edge = Math.round((MAP.fz[i] * ZQ - zEye) * BH / Math.max(0.5, s)); break }
      }
      if (edge > PROPSIGHT.upEdge) PROPSIGHT.upEdge = edge;
      if (PROPSIGHT.upAt.length < 4) PROPSIGHT.upAt.push(what + '@' + (ox | 0) + ',' + (oy | 0) + ' ' +
        d.toFixed(1) + ' m, deck +' + (MAP.fz[ci] - fzSeat) + 'q, edge ' + edge + ' px');
    };
    for (const e of ENEMIES) upTally(e.x, e.y, bodyAlt(e), 'body');
    for (const p of PROPS) if (p.kind === 'lamp') upTally(p.x, p.y, p.z, 'fitting');
  }
  /* #695 take four: THE BODY'S BACKDROP, paid after the relocation so the two spends stay disjoint and the
     census identity `quiet === stuck` keeps meaning what #757 and #768 made it mean. Every prop the walk
     has just moved is tested at the cell it NOW stands in, which is the cell the dealt frame will draw. A
     prop already wearing the quiet rank is skipped, so nothing is ranked twice and `body` counts props the
     sight-line pass never touched. */
  if (propQuietEnabled) {
    for (const p of PROPS) {
      if (!loud(p) || p.quiet) continue;
      for (const e of ENEMIES) {
        const bd = Math.hypot(e.x - sx, e.y - sy);
        if (bd > SIGHT_FAR) continue;                       // out of the frame the dealt seat shows
        if (Math.hypot(p.x - sx, p.y - sy) < bd - 0.5) continue;   // the prop is in FRONT of him: he owns the frame
        if (Math.hypot(p.x - e.x, p.y - e.y) > BODY_BACK) continue;
        if (MAP.fz[(p.y | 0) * N + (p.x | 0)] !== MAP.fz[(e.y | 0) * N + (e.x | 0)]) continue;
        p.quiet = 1; PROPSIGHT.body++; PROPSIGHT.bodyAt.push([p.x | 0, p.y | 0, p.kind, PROPS.indexOf(p), e.x | 0, e.y | 0]);
        break;
      }
    }
  }
}

function genLevel(li) {
  /* #421 THE PLACEMENT RECORD IS PER LEVEL, not per volume pass. `bandCand` is only assigned inside
     `authorVolume`, and an authored plan returns from `buildAuthored` before that pass runs, so leaving the
     previous level's table in place let `surface`'s SEAT-PLACE row print ABATOIR CORE's candidate table as
     THE STACK's own - a 400-cell grid reporting a region of 826 owned cells. An authored sector now has no
     record, which the row reads as its own vacuity FAILURE rather than as a prediction it did not make. */
  bandCand = null;
  globalThis.ENCOUNTER = null;   // per deal: never inherit a previous generated or authored level's ledger
  PROPSOFF = { cand: 0, moved: 0, stuck: 0, at: [] };   // #834: per level, same reason as bandCand
  doorWalls = null;                                 // #631: the doorway-wall census is per level too
  doorDecline = null;                               // #631: and so is the reason a sector dealt none
  /* #353, same trap as the record above and it is live: `overlookPairs` is reset inside `authorVolume`,
     which an authored plan returns past before the pairing pass runs, so THE STACK inherited level 2's
     three pairs. Nothing on the authored path reads them - `authorOverlooked` and `lightOverlookDecks`
     sit below this return - but a probe asking "which pairs did THIS sector author?" got the previous
     sector's answer, and the ledger below is asked exactly that. Both lists belong to the level that
     ships, so both are cleared here and not only in the pass that fills them. */
  overlookPairs = [];
  overlookLamps = [];
  const cfgL = LEVELS[li];
  /* An authored plan is data, so it is validated rather than hoped for: if the layers disagree the
     loader says so loudly and the generator's own path still ships a playable level, and `alt`'s
     rows on this level then fail because a generated box has no authored bands in it. Silently
     falling back and reporting the fallback as the authored level is the trap this comment is for. */
  if (cfgL.authored) {
    if (buildAuthored(li)) return true;
    console.warn('genLevel: authored plan for level ' + li + ' was rejected, generating instead');
  }
  if (cfgL.fogCol) { FOGC[0] = cfgL.fogCol[0]; FOGC[1] = cfgL.fogCol[1]; FOGC[2] = cfgL.fogCol[2]; }
  for (let attempt = 0; attempt < 80; attempt++) {
    const N = cfgL.size, cell = new Uint8Array(N * N);
    for (let x = 0; x < N; x++) { cell[x] = pickWallTex(cfgL); cell[(N - 1) * N + x] = pickWallTex(cfgL); }
    for (let y = 0; y < N; y++) { cell[y * N] = pickWallTex(cfgL); cell[y * N + N - 1] = pickWallTex(cfgL); }
    const rooms = [];
    for (let i = 0; i < cfgL.rooms * 6 && rooms.length < cfgL.rooms; i++) {
      const rw = 5 + rndi(Math.max(1, cfgL.maxRoom - 4)), rh = 5 + rndi(Math.max(1, cfgL.maxRoom - 4));
      const rx = 1 + rndi(Math.max(1, N - rw - 2)), ry = 1 + rndi(Math.max(1, N - rh - 2));
      let ok = true;
      for (const r of rooms) {
        if (rx <= r.x + r.w + 1 && rx + rw >= r.x - 1 && ry <= r.y + r.h + 1 && ry + rh >= r.y - 1) { ok = false; break; }
      }
      if (!ok) continue;
      for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) cell[y * N + x] = 0;
      rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + (rw >> 1), cy: ry + (rh >> 1) });
    }
    if (rooms.length < 4) continue;

    const carveH = (x0, x1, y, wid) => {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
        for (let k = 0; k < wid; k++) if (y + k > 0 && y + k < N - 1 && x > 0 && x < N - 1) cell[(y + k) * N + x] = 0;
    };
    const carveV = (y0, y1, x, wid) => {
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
        for (let k = 0; k < wid; k++) if (y > 0 && y < N - 1 && x + k > 0 && x + k < N - 1) cell[y * N + x + k] = 0;
    };
    const link = (a, b, wid) => {
      if (Math.random() < 0.5) { carveH(a.cx, b.cx, a.cy, wid); carveV(a.cy, b.cy, b.cx, wid); }
      else { carveV(a.cy, b.cy, a.cx, wid); carveH(a.cx, b.cx, b.cy, wid); }
    };
    for (let i = 1; i < rooms.length; i++) link(rooms[i - 1], rooms[i], li >= 1 ? 2 : 1);
    for (let i = 0; i < (rooms.length >> 1) + 1; i++) {
      const a = pick(rooms), b = pick(rooms);
      if (a !== b) link(a, b, 1);
    }
    // pillars & alcoves inside big rooms
    for (const r of rooms) {
      if (r.w >= 8 && r.h >= 8) {
        for (let y = r.y + 2; y < r.y + r.h - 2; y += 2)
          for (let x = r.x + 2; x < r.x + r.w - 2; x += 2)
            if (Math.random() < 0.42) cell[y * N + x] = pickWallTex(cfgL);
      }
    }

    /* occupancy from room 0. fzTry is the grid the BFS actually walks, and it is the same array
       MAP.fz becomes below, so a band written before this point cannot be invisible to the gate. */
    const fzTry = new Int8Array(N * N), czTry = new Uint8Array(N * N).fill(CZ_DEF);
    const vbTry = new Uint16Array(N * N), featTry = new Uint8Array(N * N);
    /* #421 scoped the near-seat preference to the sector the player WAKES IN, because a wide flag would
       re-pick the deck in every sector on the dice stream the probe gates lock. #353 WIDENS IT, and the
       widening is a measurement rather than a preference: the question the preference asks - did the
       committed band leave any column inside `SEAT_NEAR`? - is asked of every level, and a deal that
       answers "yes" (ARCHIVE 30, RING 17) never enters the retry at all, so its bytes do not move. Only
       a band that delivered NOTHING near re-tries the candidate set, which on the graded deals is
       ABATOIR CORE alone. The ninth region above is what gives that retry something to pick: on the
       eight centre-line regions every candidate answers `0 near` on ABATOIR CORE, so widening the scope
       without it would change nothing there either. Locked frames for any sector this does move are
       re-recorded by name in the same commit, which is what #421 asked this step to arrive with. */
    authorVolume(cell, N, rooms, fzTry, vbTry, featTry, czTry, true);

    const dist = bfsReach(cell, fzTry, N, rooms[0].cy * N + rooms[0].cx, vbTry, featTry);
    let reachable = 0, far = -1, farIdx = -1, total = 0;
    // the exit stays on the datum band: a portal at the top of a staircase you cannot see from the
    // spawn is a navigation defect, and room 0's own cells are all band 0, so this always has a answer
    for (let i = 0; i < N * N; i++) if (dist[i] >= 0) { reachable++; total++; if (dist[i] > far && fzTry[i] === 0) { far = dist[i]; farIdx = i; } }
    let openCells = 0; for (let i = 0; i < N * N; i++) if (cell[i] === 0) openCells++;
    if (reachable < openCells * 0.9) continue;              // too much of the map sealed off

    MAP = { w: N, h: N, cell, light: new Float32Array(N * N), rooms, lightAuthored: false,
      lR: new Float32Array(N * N), lG: new Float32Array(N * N), lB: new Float32Array(N * N), lw: new Float32Array(N * N),
      lt: new Uint8Array(N * N * 3), amb: cfgL.amb === undefined ? 0.13 : cfgL.amb, tintDirty: true,
      floorBias: cfgL.floorBias || 0, ceilBias: cfgL.ceilBias || 0, ceilLead: cfgL.ceilLead,
      wallBias: cfgL.wallBias || 0,                  // #369: as above; the generator authors none
      /* #385: as above. THE GENERATOR AUTHORS ONE NOW, and it is 20 luma, and #517 is why.
         `stepEdge` -> SEAMA is the crease's ABSOLUTE half: it subtracts lumas from the same rows the
         `seamCrease` multiply already darkens, faded out by the DECK's light above SEAMK so a lip on a
         lit deck runs no arithmetic at all. Until #517 a step-down lip also wore the crease of the far
         floor at the foot of its drop face; that face is back-facing from the deck you stand on, the
         seam's rows there were multiplying the deck short of the edge, and the clip in `castWalls`/`seamCrease`
         stops it (measured at THE STACK's face-lip frame: anchor row 313, drawn span [217, 217], 96 of
         16 band rows below the last pixel the wall pass paints). With that band gone the eye-side crease
         is ALL a down lip has, and on a deck at 30 luma a 0.62 multiply is not an edge: `view.js bands`
         read the L1 walk lip at 27% and the L2 walk lip at 20% against a 45% floor - the lip was still
         in the right place (60 of 60 columns, within 0.5 m of the grid's lip) and simply too faint. This
         number is the measured payback. The same probe, one tree, `JSDIR=` swapping only `js`: 18 -> L2
         walk lip 44% FAIL, 19 -> 45% (the floor itself, no margin), 20 -> L1 walk 120% / L2 walk 47% and
         `BANDS ok`. So 20 is the smallest value that clears with a row's worth of margin; 24 and 32 were
         also measured and harden lips that already read (L2 face lip 196% and 229%) without being asked
         to. The lit-deck control is unchanged: L3's authored walk lip (deck 41, THE STACK authors 10) is
         the same byte it has always been, and no `bands` threshold, tolerance, bound or vacuity floor
         moved to get here. Raising `SEAMD` globally was the measured, declined alternative (#385) - it
         hardens every lip in the game to pay for the dark ones. */
      stepEdge: cfgL.stepEdge || 20,
      accent: cfgL.accent || null,              // #466: as above; RING TRANSPORT is the only level that does
      wallFam: cfgL.wall || 0,                  // #518: as above; the generator's rooms all wear cfgL.wall
      floorTex: FLOORS[cfgL.floor] || FLOORS.CONCRETE, ceilTex: CEILS[cfgL.ceil] || CEILS.CONCRETE,
      /* #19 THE SPACING DECLARATION. `ceilTile` is world metres per ceiling tile - the spacing of the
         sheet, not the amplitude of anything inside it - and the generator path is the ONLY path that
         reads it, so an authored ceiling cannot be reached by it. Nothing ships a value: the sweep on
         #19 take seventeen coarsened 0.9 -> 1.8 / 2.7 / 3.6 and level 0-2's ceiling streak went
         27/35/30 -> 30/34/32 while `detail` fell 23/24/32 -> 22/21/30 toward the mush floor, so the fan
         is NOT a spacing artifact and the shipped picture keeps 0.9 untouched. `view.js mip` runs the
         declaration at 4x every frame and reports the number as a KNOWN row, with THE STACK's authored
         ceiling as the byte-identical control; that row retires the day the fan is actually gone. */
      /* #952 THE DECK'S AUTHORED TILE COMES DOWN TO 0.75 m (was 1.15). The fetch has now been priced
         four times on this surface - walk depth, the tap box, the tap reach, and the coarse pair read as
         bilinear quartets - and every arm moved the streak by a point or left it alone, because all four
         change HOW a fixed sheet is fetched and none changes what the sheet carries per metre of world.
         `mip` says the consequence plainly: at 1.15 m the deck's own grain octave is a twelfth of a tile,
         so within arm's reach a deck feature is metres across and the surface reads as a smeared wash.
         One tile = 0.75 m puts a FLOORS.STONE flagstone at ~0.25 m and a grain feature under a decimetre,
         which is the axis no earlier arm touched. Measured with `node tools/view.js mip`, shipped side
         this tree's own js, the four named seats: the near-band FLOOR excess over a textureless roof comes
         down +36 -> +29 on ARCHIVE SUBLEVEL and +107 -> +88 on ABATOIR CORE - the two sectors this issue
         names - and the floor streak at the pitch-0 grazing seat comes down 35 -> 31 and 50 -> 45, with
         along-row detail HELD (16/24/27/19 against 16/23/27/19) and the textureless `mush` frame rising
         rather than falling (17/16/16/18 -> 20/17/17/18), so what quietened the deck is detail the fetch
         can carry, not a blur that beats the shipped frame. THE STACK comes back byte-identical (its
         authored path keeps the shipped scale through `renderWorld`'s own default), which is the
         level-scoped control on the run; `mip` exits 0 with its ceiling fan, 1-D control, mush margin and
         band census clauses all unmoved, and no threshold, seat, seed or reference tolerance moved here. */
      floorTile: 0.75, ceilTile: cfgL.ceilTile || 0.9,
      fz: fzTry, cz: czTry,
      vb: vbTry, feat: featTry,
      ceilPlane: new Float64Array(N * N), ceilSlab: new Uint16Array(N * N) };
    MW = N; MH = N; linkBoundaries(); decalGridInit();

    bfsDist = dist;
    explored = new Uint8Array(N * N); S.revealed = 0;
    const px0 = rooms[0].cx + 0.5, py0 = rooms[0].cy + 0.5;
    exitX = (farIdx % N) + 0.5; exitY = ((farIdx / N) | 0) + 0.5;

    const freeCells = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (cell[y * N + x] === 0) freeCells.push([x, y]);
    /* #154: the seat, taken HERE rather than at the spawn line below - nearestOpen reads no RNG and
       touches no grid, so this costs the draw stream nothing, and it is the only way the prop passes
       can subtract the cell the player will actually stand in. The defect was that the prop pool and
       the seat were chosen by passes that do not know about each other (#149's shape), so a deal could
       hand the player a crate at arm's length (measured on main, 12 seeded rolls x 3 levels: 6 of 36
       deals had a prop under 2.00 m, min 1.00 m, and on two of those it sat in the spawn heading's
       cone with the wall behind it open at 10-12 m).
       WHERE the clearance sits is the whole design. It is NOT a rejected candidate inside takeNear: a
       `continue` there costs one more rndi draw, and #96's rule is that a pass which spends extra draws
       re-rolls every world built downstream of the same SEED. That is not hypothetical - the first
       version of this change did exactly that and moved a level whose props were ALREADY clear: at the
       props probe's ambient stream (SEED 12345, level 0, nearest prop 2.00 m) generation consumed 1424
       draws and seated the player at 19.5,6.5 on main against 343 draws at 11.5,8.5 on that branch,
       because one rejected lamp candidate shifted every draw after it - and three rows of
       `view.js props` went red for a level the clearance had no business touching. So the draw still
       picks the cell exactly as it always did (takeNear is untouched below) and a pick inside the disc
       is walked OUT of it by clearSpot, which draws nothing and rolls no dice: the level downstream of
       a prop that had to move stays bit-for-bit the level main built, and the only thing that changes
       is the prop's own square metre.
       The predicate is the same shape as inSpawn one level up - a rule over candidate cells, consulted
       by the passes that opt in. Lamps, crates and barrels opt in; pickups and enemies do not: a
       pickup floats and blocks nothing, and enemies already keep takeNear(7+) metres. */
    const seat = nearestOpen(px0, py0);
    const seatClear = (x, y) => dist2(x + 0.5, y + 0.5, seat[0], seat[1]) >= SPAWN_CLEAR * SPAWN_CLEAR;
    /* #834: THE FIXTURE MAY NOT STAND WHERE YOUR FEET CLIMB. This predicate is the second half of the
       one question #154 added here - "where may a prop stand?" - and it is asked of the SAME walk, not
       of a second one, for the #96 reason stated above: a `continue` inside takeNear costs one more
       rndi draw and re-rolls every world downstream of the same SEED, so the fix cannot be a rejected
       candidate. It is a MOVED pick, found by the ring walk below, which draws nothing and rolls no
       dice: the level downstream of a fixture that had to move stays bit-for-bit the level main built
       and only that fixture's own square metre changes.
       Why the climb and not just the room: a flight is ONE cell wide and a lamp post is FOOT.lamp wide,
       so a fixture dealt on a tread does not make the stair ugly, it ends the route - measured on the
       four sectors at 15 of 77 lamps and 14 of 108 props sitting on a climb (issue #834's table), and
       on the narrow flights that is an unusable level. `climbCellAt` answers it off MAP.feat and the
       stored EK_STEP kind, the same two stores the feet and the renderer read, so placement cannot
       disagree with movement about what counts as a climb; it is true of the treads AND of the cells
       whose only claim is the crossing into the flight, which is what "landing" means here.
       The candidate set shrinks by the climb cells only, and the walk still prefers the pick itself
       whenever the pick is legal, so a sector whose rooms are mostly flat deals exactly main's props.
       Light is NOT resolved apart from the body: the LIGHTS entry and the PROPS entry come off the same
       cell, and a source is a value in a lightmap that blocks nothing - what the predicate moves is the
       pick, and it moves by the shipped no-draw ring walk.
       REWORK (PR #852 review): THAT SENTENCE WAS THE BUG. One walk feeding both entries means a lamp
       dealt on a tread takes its 7-10 m pool with it when it steps off the flight, and the first head
       paid for the clear tread with light - measured at 428d79b against current main, in one tree each:
       `view.js alt` sector 0 dark ground 113 -> 170 cells (1.6% -> 2.5% against the recorded 1.7 +/- 0.6)
       with the covered share 61.1% -> 51.8% and sector 1's seat-reach 4.8% -> 5.7%; `exposure` two
       sources 1.41 m apart at sector 1 and 1.00 m at sector 2 against the 2.00 m floor main holds at
       5.00/6.00 - #149 item 2, one pool paid for twice while the place neither one landed in stayed
       dark; `contrast` sector 0's 10 m paint row down to 26 coverage px under its 40 px floor. A level
       you can walk up but cannot see is not a better level, so the two questions are now asked by two
       walks of different depth:
         clearSpot  WHERE A SOURCE STANDS. #154's walk unchanged - same predicate (the seat's disc), same
                    three rings. It does not consult `climbCellAt`, because light is a value in a
                    lightmap and blocks nothing, and a stairwell whose treads are lit is the picture the
                    lighting passes were written to deliver. On every deal the lightmap is therefore
                    main's, band for band: `alt`, `exposure` and `contrast` cannot see this change.
         bodySpot   WHERE A FOOTPRINT STANDS. The climb clause lives here, because the footprint is the
                    thing that ends a one-cell flight. Six rings rather than three, because a climb is
                    LONGER than a point obstacle - a flight of treads is five cells and every one of
                    them plus both landings fails - and it walks outward FROM THE SOURCE'S OWN CELL, so a
                    displaced post lands beside the pool it lights (r 7.2-10 m) instead of up to six
                    cells of grid away from it.
       The two agree on every cell of a level with no stairs, and on every lamp whose pick is already
       legal, which is most of a deal; they differ only where a lamp was dealt onto a climb, and there
       the post steps onto the nearest deck while the light stays over the flight. */
    const seatOk = (x, y) => !(SPAWN_CLEAR > 0) || seatClear(x, y);
    const bodyOk = (x, y) => seatOk(x, y) && !climbCellAt(x, y);
    // the shipped no-draw ring walk: Chebyshev rings first, scan order within a ring, predicate and
    // depth from the caller. It draws nothing and rolls no dice (#96), so a moved cell costs arithmetic
    // and the level downstream of it stays bit-for-bit the level main built.
    const ringSpot = (c, ok, rings) => {
      if (ok(c[0], c[1])) return c;
      for (let r = 1; r <= rings; r++)
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = c[0] + dx, ny = c[1] + dy;
          if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
          const i = ny * N + nx;
          if (cell[i] || dist[i] < 0 || !ok(nx, ny)) continue;
          return [nx, ny];
        }
      return c;
    };
    const clearSpot = c => ringSpot(c, seatOk, 3);   // main's walk: where a SOURCE stands
    const bodySpot = c => ringSpot(c, bodyOk, 6);    // #834: where a FOOTPRINT stands
    const takeNear = (minD, maxD) => {
      for (let tries = 0; tries < 200; tries++) {
        const c = freeCells[rndi(freeCells.length)], d = dist[c[1] * N + c[0]];
        if (d < 0) continue;
        if (d >= minD && (!maxD || d <= maxD)) {
          // require some openness (not a 1x1 pocket)
          let open = 0;
          for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (!cell[(c[1] + oy) * N + (c[0] + ox)] && c[1] + oy > 0 && c[0] + ox > 0) open++;
          if (open >= 6) return c;
        }
      }
      return freeCells[rndi(freeCells.length)];
    };

    LIGHTS = []; PROPS = []; PICKUPS = []; PROJ = []; PARTS = []; ENEMIES = [];
    for (let i = 0; i < cfgL.lamps; i++) {
      // #154: a lamp is a prop - it draws, and FOOT.lamp blocks. The light stands at the cell the draw
      // picked (walked out of the seat's disc, #154's rule); the POST stands at that cell too whenever it
      // is legal, and at the nearest deck that is not a climb whenever the draw landed on a tread. Both
      // come off the same pick, so no deal can seat a lamp's light and its body in different worlds.
      const c = clearSpot(takeNear(1));
      const b = bodySpot(c);
      const lampLight = { x: c[0] + 0.5, y: c[1] + 0.5, z: floorAt(c[0] + 0.5, c[1] + 0.5) + LHOVER, r: 7.2 + Math.random() * 2.8, str: 1.05, col: cfgL.lampCol, stat: 1 };
      LIGHTS.push(lampLight);
      PROPS.push({ tex: PROP.lamp, x: b[0] + 0.5, y: b[1] + 0.5, scale: 0.95, z: floorAt(b[0] + 0.5, b[1] + 0.5), kind: 'lamp', yaw: propYaw(b[0] + 0.5, b[1] + 0.5), bodyMoved: b[0] !== c[0] || b[1] !== c[1], light: lampLight });
    }
    /* The pad light deliberately carries NO z: it is drawn as a glow AT the floor, so it
       emits from the floor of its own cell - the documented splatLight default, the same
       rule the transients use (#203). Its band is thereby defined (the exit is datum-pinned),
       which was the issue with "undefined rather than zero"; an authored hover offset would
       tax the pools under the stair and pit cells around the exit, and the L2 lip rows of
       bands measured that cost (pad at floorAt+0.55 or +0.78 puts the L2 face-lip contrast
       46% -> 43% against the 45% floor - the pool a floor glow casts across its lip is
       load-bearing legibility, not bleed). */
    LIGHTS.push({ x: exitX, y: exitY, r: 5.5, str: 0.75, col: [140, 225, 255], stat: 1 });
    /* #204's coverage half, with the target corrected from "bands that hold no lamp" to "bands that
       are not covered", because #208's kernel makes the difference matter: a lamp now lights the band
       it STANDS on, so a raised band the budget happened to reach with one lamp keeps main's coverage
       of nothing while the datum light it used to borrow stops arriving - that is the whole of why the
       kernel term alone spends level 0's face-lip row. A band is served when a source standing ON it
       lights its cells, and "lights" is the kernel's own test (|srcFloor - bandFloor| <= ZQ), so
       coverage is measured by running the shipped splatLight for that band's sources onto a scratch
       lightmap and reading what arrives, rather than by restating the disc here and drifting from it.
       The pre-blur direct term is the right thing to author against: delivered MAP.light is post-blur,
       and blurLight carries light across a lip, so counting it would let a datum lamp stand in for a
       pit lamp - which is #209's complaint about the exit pad's z-less reach, stated as a placement
       rule. A band under MIN_BAND reachable interior cells is decoration rather than a place a player
       can be lost in, and that floor is also a budget guard. OWN_MIN is 0.25 rather than the 0.05 the
       dark-cell counters use, and that gap is the finding: at 0.05 a band counts as covered when a
       lamp's disc merely reaches its edge at 5% strength, which is 0/0/0 dark pit cells and a level 0
       face lip that still reads 43% (main 61, the kernel term alone 43), while 0.25 asks for a floor
       that is actually LIT and the lip comes back to 54% - the row stops being a debt row. The cost is
       measured, not assumed: MAX_ADD binds on all three levels (10/12/19-20 lamps against main's
       7/9/17, i.e. +3.0 per level where #207's lampless-band rule spent +0.9), so the rule wants more
       lamps than it is allowed and the guard is load-bearing. Draws come from a PRIVATE LCG and no grid
       is written - one global draw here would re-roll the world under every probe seed (#96), and
       MAP.fz is smoke's V15 flat lane. */
    if (topUpEnabled()) {                                // LAMPS=off in tools/view.js runs the kernel without this
      const MIN_BAND = 8, PER_BAND = 2, MAX_ADD = 3, OWN_MIN = 0.25, COV_TARGET = 0.75;
      /* #149: the guarantee this pass owes the player, and the two rules that make it real.
         SPACING  LAMPGAP cells from every source standing on the same quantum, the exit pad included.
                  2 cells is > hypot(1,1), so the diagonal neighbour fails too: two lamps in touching
                  cells are one pool of light paid for twice while the place neither one landed in stays
                  dark. Measured on main over 12 seeded deals x 3 levels, the minimum same-band lamp-to-
                  lamp distance a deal can deal is 1.00 m (two budget draws in adjacent cells).
         RESERVE  a band with NO source standing in it is served before any band gets a second lamp.
                  The loop this replaces could spend all three adds on the datum floor (PER_BAND is 2)
                  while a 20-cell room stayed dark, which is the "18 of 24 rolls carry an unlit room" of
                  the issue body, restated in the unit the coverage test actually uses.
         SEAT     the cell whose disc DELIVERS the most light that nothing delivers today, scored by
                  running the shipped kernel (below), with the cheapest test first and no dice - a dark
                  deal must stop being a dice accident, and #320 showed the score has to be the band's
                  OWN cells or a stair tread wins the seat from the room it borders.
         The budget loop above this block is untouched: its seats are drawn from the world's own stream,
         so moving them would re-roll props and enemies under every probe seed (#96) and move the
         LAMPS=off record flatparity's PARITY sense hashes. Nothing here draws from that stream. */
      const LAMPGAP = 2;
      const SEAT_ANG = 0.6, LENS_HALF = 0.66, LENS_R = 8, SEAT_FLOOR = 4;   // :1489's heading, #304's cone
      let ps = ((li * 7919 + rooms.length * 104729 + ((exitX * 1000) | 0) * 13 + 12345) >>> 0) || 1;
      const prnd = () => { ps = (Math.imul(ps, 1664525) + 1013904223) >>> 0; return ps / 4294967296; };
      // the source's own FLOOR - the ONE derivation, see lightBand
      const srcFloor = lightBand;
      const OPENAT = (cx, cy) => {
        let n = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (!cell[(cy + oy) * N + (cx + ox)] && cy + oy > 0 && cx + ox > 0) n++;
        return n;
      };
      /* Reachable open interior cells grouped by PLACE-BAND: (room rect or LANE) x floor quantum.
         The quantum alone is the unit the KERNEL lights in, but it is not the unit a player reads as one
         place: a datum corridor and a datum room are the same quantum and different places, and a lamp
         whose disc merely CLIPS one cell of a room's floor counts as covering that quantum while the room
         stays dark - the definition gap this issue argued in prose for three attempts (#149's census
         correction). Naming the place is what turns "the quantum is covered" into "no room is dark", and
         it is the same grouping tools/view.js exposure's coverage census measures, so the promise and the
         row cannot drift apart. LANE = the cells that are in no room rect, and on a generated level that
         is 55-71% of the floor, which is why the lane is a band and not a remainder. */
      const roomAt = (x, y) => {
        for (let k = 0; k < rooms.length; k++) { const r = rooms[k];
          if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return k; }
        return -1;
      };
      const BANDS = []; const bOf = new Int16Array(N * N).fill(-1);
      for (let i = 0; i < N * N; i++) {
        if (cell[i] || dist[i] < 0) continue;
        const x = i % N, y = (i / N) | 0;
        if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) continue;
        const ri = roomAt(x, y), q = fzTry[i];
        let id = -1;
        for (let k = 0; k < BANDS.length; k++) if (BANDS[k].ri === ri && BANDS[k].q === q) { id = k; break; }
        if (id < 0) { id = BANDS.length; BANDS.push({ ri: ri, q: q, cells: [] }); }
        BANDS[id].cells.push(i); bOf[i] = id;
      }
      const bandOrder = BANDS.map((b, k) => k).sort((a, b) =>
        BANDS[b].cells.length - BANDS[a].cells.length || a - b);      // biggest place first (the datum)
      const taken = new Set();
      for (const L of LIGHTS) taken.add(((L.y | 0) * N) + (L.x | 0));
      /* How many sources STAND IN each place-band - the strict definition of served, the one this
         guarantee is written against. A source on the same quantum whose disc merely reaches the band is
         TOUCH and does not count here; that asymmetry is the finding, not an oversight. */
      const standIn = () => {
        const s = new Int32Array(BANDS.length);
        for (const L of LIGHTS) { const i = ((L.y | 0) * N) + (L.x | 0); if (bOf[i] >= 0) s[bOf[i]]++; }
        return s;
      };
      const spaced = (i, q) => {
        const x = (i % N) + 0.5, y = ((i / N) | 0) + 0.5;
        for (const L of LIGHTS) {
          if (Math.abs(srcFloor(L) - q * ZQ) > ZQ + 1e-9) continue;
          if (Math.hypot(L.x - x, L.y - y) < LAMPGAP) return false;
        }
        return true;
      };
      /* A bulb inside the first frame's lens is not a light source in that frame, it is the sun in the
         player's eye: the composited spawn median lands past the 35-75 band whose upper anchor is the
         dimmest lamp-1-m-in-the-lens render (tools/ci/assert.js's SPAWN block, #304). The utility likes
         the middle of the spawn room, which is where the player wakes, so the seat test asks. Two clauses,
         because a bulb that is NOT in the cone still lifts the frame by lighting the walls inside it: a
         seat 5 m off the axis with a clear sight of the room took level 2's spawn mean 64 -> 85 (raster),
         above the band's 75, without ever being in the cone. So there is also a distance floor - #319's
         gap, applied here because a reserve pass that reaches into the spawn room makes it every pass.
         A cell behind a wall is not in the lens - it is dark on both sides - hence the los test. */
      const inLens = (i) => {
        const x = (i % N) + 0.5, y = ((i / N) | 0) + 0.5;
        const dx = x - px0, dy = y - py0, d = Math.hypot(dx, dy);
        if (d < SEAT_FLOOR) return true;                          // the seat's own room, however far off axis
        if (d > LENS_R) return false;
        let e = Math.atan2(dy, dx) - SEAT_ANG;
        while (e > Math.PI) e -= TAU;
        while (e < -Math.PI) e += TAU;
        return Math.abs(e) < LENS_HALF && los(px0, py0, x, y);
      };
      const seatOK = i => !taken.has(i) && dist[i] >= 2 && OPENAT(i % N, (i / N) | 0) >= 3;
      /* What the sources standing on band b deliver to b's own cells, through the shipped kernel, on a
         scratch lightmap put back exactly as found. It is all zeros at this point and the real splat
         runs below, so this leaves no residue behind - the arrays are swapped out rather than cleared. */
      const SC = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N),
        new Float32Array(N * N), new Float32Array(N * N)];
      const SC2 = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N),
        new Float32Array(N * N), new Float32Array(N * N)];
      /* Direct light per QUANTUM from the sources standing on that quantum, through the shipped kernel,
         on a scratch map swapped out and back exactly as found (the arrays are the game's, and leaving
         one of them swapped would light the world from a choice that was never made). Cached per
         placement - qOwn is rebuilt when LIGHTS grows, so a band's dark share costs one splat per source
         per added lamp instead of one per candidate. */
      let qOwn = null;
      const ownMaps = () => {
        if (qOwn) return qOwn;
        const m = new Map(), keep = [MAP.light, MAP.lR, MAP.lG, MAP.lB, MAP.lw];
        for (const bd of BANDS) {
          if (m.has(bd.q)) continue;
          for (const a of SC) a.fill(0);
          MAP.light = SC[0]; MAP.lR = SC[1]; MAP.lG = SC[2]; MAP.lB = SC[3]; MAP.lw = SC[4];
          for (const L of LIGHTS) if (Math.abs(srcFloor(L) - bd.q * ZQ) <= ZQ + 1e-9) splatLight(L, L.str);
          m.set(bd.q, MAP.light.slice());
          MAP.light = keep[0]; MAP.lR = keep[1]; MAP.lG = keep[2]; MAP.lB = keep[3]; MAP.lw = keep[4];
        }
        qOwn = m;
        return m;
      };
      const darkShare = bd => { const v = ownMaps().get(bd.q); let d = 0;
        for (const i of bd.cells) if (v[i] < OWN_MIN) d++; return d / bd.cells.length; };
      /* The cells a seat on a quantum can reach = the union of the place-bands standing on that quantum,
         concatenated in BANDS order so a band's own slice is contiguous (bd.off .. bd.off+bd.len) and one
         pass over the quantum can report both "how many dark cells did this lamp light" and "how many are
         left in the place the lamp stands in". */
      const qCells = new Map();
      for (const bd of BANDS) {
        let a = qCells.get(bd.q); if (!a) qCells.set(bd.q, a = []);
        bd.off = a.length;
        for (const i of bd.cells) a.push(i);
        bd.len = bd.cells.length;
      }
      /* What one lamp on cell i would DO: FIXED counts the cells on this quantum that are dark today and
         lit afterwards, AFTER counts the ones still dark in the place the seat stands in. The light each
         cell receives is the shipped kernel run for that seat, not a restatement of the disc (#204's
         rule), and the objective is PLACES FINISHED rather than LIGHT DELIVERED: a seat that empties a
         band's dark list buys the guarantee, a seat that nibbles 15% off a 500-cell lane buys a slightly
         brighter lane. Summing gains is the right rule for a brightness budget and the wrong one for a
         coverage promise, which is why this replaced #204's `score = cells covered * 16 + openness`. */
      const evalSeat = (i, bd, r) => {
        const x = (i % N) + 0.5, y = ((i / N) | 0) + 0.5;
        for (const a of SC2) a.fill(0);
        const keep = [MAP.light, MAP.lR, MAP.lG, MAP.lB, MAP.lw];
        MAP.light = SC2[0]; MAP.lR = SC2[1]; MAP.lG = SC2[2]; MAP.lB = SC2[3]; MAP.lw = SC2[4];
        splatLight({ x: x, y: y, z: floorAt(x, y) + LHOVER, r: r, str: TOPUP_BASE, col: cfgL.lampCol, stat: 1 }, 1);
        const lm = MAP.light, v = ownMaps().get(bd.q), cells = qCells.get(bd.q);
        let fixed = 0, inBd = 0, after = 0;
        for (let k = 0; k < cells.length; k++) {
          const a = v[cells[k]];
          if (a >= OWN_MIN) continue;                     // already lit: this seat buys nothing here
          const lit = a + lm[cells[k]] >= OWN_MIN;
          if (lit) fixed++;
          if (k >= bd.off && k < bd.off + bd.len) { inBd += lit ? 1 : 0; if (!lit) after++; }
        }
        MAP.light = keep[0]; MAP.lR = keep[1]; MAP.lG = keep[2]; MAP.lB = keep[3]; MAP.lw = keep[4];
        return { fixed: fixed, inBd: inBd, after: after };
      };
      /* The seat scan for one band: cheapest test first (a cell that is not seatable, sits within LAMPGAP
         of a source on this quantum, or is inside the first frame's lens costs three comparisons and no
         kernel run), determinism over cleverness (cell order breaks ties, no dice are drawn), and a stride
         on a band too big to scan whole - one disc is 15 cells across, so a stride of 4 over a contiguous
         lane cannot step over a place a whole disc would have lit. The lens is preferred, not required: a
         band whose only seat is in the frame gets a lamp rather than a dark room. */
      const bestSeat = (bd, r, lensOK, finishFirst) => {
        let bi = -1, be = null, bo = -1;
        const stride = bd.cells.length > 240 ? 4 : 1;
        for (let k = 0; k < bd.cells.length; k += stride) {
          const i = bd.cells[k];
          if (!seatOK(i) || !spaced(i, bd.q)) continue;
          if (lensOK && inLens(i)) continue;
          const e = evalSeat(i, bd, r), op = OPENAT(i % N, (i / N) | 0);
          const under = e.after * 4 <= bd.len ? 1 : 0;      // this seat finishes the place
          const sv = (finishFirst ? under * 1e6 : 0) + e.fixed;   // a RESERVE seat finishes the place first;
          if (!be || sv > be.sv || (sv === be.sv && op > bo)) { be = { under: under, fixed: e.fixed, after: e.after, sv: sv }; bo = op; bi = i; }
        }
        return bi < 0 ? null : { i: bi, e: be };
      };
      const perBand = new Map();
      for (let added = 0; added < MAX_ADD; added++) {
        const r = 7.2 + prnd() * 2.8;
        const stand = standIn();
        /* RESERVE BEFORE SPREAD, twice over: a place with NO source standing in it is served before any
           place gets a second lamp (PER_BAND then applies to the remainder), and within that the seat is
           taken from the place this one lamp can FINISH. The loop this replaces ranked the bands by dark
           share alone and asked 400 dice for a seat in the worst one, so three adds could all land on the
           datum floor - the median goes up, a room stays dark, and that is precisely the tail the median
           was introduced to hide (#87). Deterministic from here on, so a dark deal stops being a dice
           accident: the same seed always gets the same lamps. */
        let wb = -1, bs = -1, bfix = -1, bseat = -1, bds = -1;
        for (let reserve = 0; reserve < 2 && wb < 0; reserve++) {
          for (const id of bandOrder) {
            const bd = BANDS[id];
            if (bd.cells.length < MIN_BAND || (perBand.get(id) || 0) >= PER_BAND) continue;
            const ds = darkShare(bd);
            if (ds <= 1 - COV_TARGET) continue;                // a band needs >25% of its cells unserved
            if (reserve === 0 && (stand[id] > 0 || ds <= 0.9)) continue;   // nothing in it AND nothing on it
            let s = bestSeat(bd, r, true, reserve === 0);
            if (!s) s = bestSeat(bd, r, false, reserve === 0);
            if (!s) continue;
            /* The place that is darkest wins the slot, not the place a lamp helps most: ranked by dark
               share, an all-dark pit floor outranks a brightening corridor, and a greedy on FIXED cells
               starves exactly the small holes it is hardest to seat (measured: ranking by FIXED left
               4/9/6 all-dark bands over 12 deals x 3 levels where ranking by need left 1/0/0). The SEAT
               inside that place is then chosen to finish it. */
            /* Two objectives, one per pass, because the two passes answer different questions.
               RESERVE: a place with NO source standing in it AND more than half its floor dark wins the
               slot outright. Ranked by cells fixed instead, an all-dark 15-cell pit loses to a corridor
               and starves - measured 4/9/6 all-dark bands over 12 deals x 3 levels where ranking by need
               left 0/0/0; ranked by need at ANY dark share, the 25%-dark corridor outbids the half-dark
               hole and alt's dark-open-cell census grows (measured 555 dark cells on level 0 against the
               356 this row caps at). The SEAT inside that place is the one that finishes it.
               SPREAD (no place is left with nothing): the seat that FINISHES a place, else the one that
               lights the most dark cells - the density term #149's last comment identified as the only
               lever left once ordering is exhausted. */
            const sc = reserve === 0 ? ds * 1e6 + s.e.fixed : s.e.fixed;
            if (sc > bs || (sc === bs && s.e.fixed > bfix)) { bs = sc; bfix = s.e.fixed; wb = id; bseat = s; }
          }
        }
        if (wb < 0) break;
        const bd = BANDS[wb], best = bseat.i;
        let bcov = 0;
        {
          const v = ownMaps().get(bd.q);
          for (const j of bd.cells) if (v[j] < OWN_MIN &&
            Math.hypot((j % N) - (best % N), ((j / N) | 0) - ((best / N) | 0)) < r) bcov++;
        }
        taken.add(best);
        qOwn = null;                                          // the new source changes every band's own light
        perBand.set(wb, (perBand.get(wb) || 0) + 1);
        // #154: the coverage top-up drops a lamp too. Its draws come from the private LCG, so the
        // global stream is untouched either way, but the seat's clearance is a PLACEMENT rule, and a
        // lamp is FOOT.lamp wide to a player who walks into it: nudge the chosen cell, keep the
        // coverage score and intensity that selected it. #834: the LIGHT stands at the nudged seat, which
        // is the cell the coverage score was computed for, and only the FOOTPRINT walks further to get
        // off a tread - moving a coverage source would darken the very band this pass was called to fix.
        const bq = clearSpot([best % N, (best / N) | 0]);
        const bp = bodySpot(bq);
        const bx = bp[0], by = bp[1];
        const sx = bq[0], sy = bq[1];
        taken.add(sy * N + sx);           // the cell the SOURCE stands in is the one the pass scored
        taken.add(by * N + bx);           // and so is the cell the lamp STANDS in, when they differ
        const tsc = Math.min(1, Math.max(TOPUP_MINF, (bcov || 1) / TOPUP_TARGET));   // 0 coverage keeps a full lamp: a dim source that covers nothing would only darken the band
        const lampLight = { x: sx + 0.5, y: sy + 0.5, z: floorAt(sx + 0.5, sy + 0.5) + LHOVER, r, str: TOPUP_BASE * tsc, col: cfgL.lampCol, stat: 1 };
        LIGHTS.push(lampLight);
        PROPS.push({ tex: PROP.lamp, x: bx + 0.5, y: by + 0.5, scale: 0.95, z: floorAt(bx + 0.5, by + 0.5), kind: 'lamp', yaw: propYaw(bx + 0.5, by + 0.5), bodyMoved: bx !== sx || by !== sy, light: lampLight });
      }
    }
    // #834: the two kinds with a CRATE-SIZED footprint go through the same resolver. A crate on a
    // landing blocks the corridor that landing feeds, which is the second half of the issue's table.
    // #834 REWORK: `bodyMoved` marks the fixtures the STAIR WALK moved, as opposed to the ones the pick
    // placed. The corridor pass below acts on the marked set only, so a deal that never had to move a
    // footprint off a tread - which is every flat sector and most of a stepped one - deals main's props
    // to the cell and the pass measures nothing.
    for (let i = 0; i < cfgL.crates; i++) { const q = takeNear(2), c = bodySpot(q); PROPS.push({ tex: PROP.crate, x: c[0] + 0.5, y: c[1] + 0.5, scale: CRATE_SCALE, z: floorAt(c[0] + 0.5, c[1] + 0.5), kind: 'crate', yaw: propYaw(c[0] + 0.5, c[1] + 0.5), bodyMoved: c[0] !== q[0] || c[1] !== q[1] }); }
    for (let i = 0; i < cfgL.barrels; i++) {
      const q = takeNear(2), c = bodySpot(q);
      PROPS.push({ tex: PROP.barrel, x: c[0] + 0.5, y: c[1] + 0.5, scale: 0.86, z: floorAt(c[0] + 0.5, c[1] + 0.5), kind: 'barrel', hp: BARREL_HP, dead: false, yaw: propYaw(c[0] + 0.5, c[1] + 0.5), bodyMoved: c[0] !== q[0] || c[1] !== q[1] });
    }
    for (const k in cfgL.pick) for (let i = 0; i < cfgL.pick[k]; i++) {
      const c = takeNear(2);
      PICKUPS.push({ type: k, x: c[0] + 0.5, y: c[1] + 0.5, bob: Math.random() * TAU, dead: false });
    }
    let si = 0;
    for (const kind in cfgL.spawn) {
      const n = Math.round(cfgL.spawn[kind] * DIFFS[S.diff].cnt);
      for (let i = 0; i < n; i++) {
        const c0 = takeNear(7 + (si % 4) * 2);
        let ex = c0[0] + 0.5, ey = c0[1] + 0.5;
        if (dist[c0[1] * N + c0[0]] < 0) { ex = rooms[1].cx + 0.5; ey = rooms[1].cy + 0.5; }   // never seal an enemy away
        // #959: a body is put in a column it fits. The pick stands when it fits, and only a pick that
        // does not walks - by the ring walk, drawing nothing, so the world downstream of this draw is
        // still the world main built from the same SEED.
        const c = bodySeat([ex | 0, ey | 0], ETYPE[kind].scale, (x, y) => dist[y * N + x] >= 0);
        ex = c[0] + 0.5; ey = c[1] + 0.5;
        ENEMIES.push(makeEnemy(kind, ex, ey));
        si++;
      }
    }
    // #353: an overlook nobody stands above is scenery. See authorOverlooked below.
    authorOverlooked(dist);
    // #353's second half: an overlook nobody can SEE is scenery too. Runs after the props and bodies so
    // it takes a cell of the deck nothing occupies, and before the splat loop so it bakes like a lamp.
    // The AUTHORED path needs no call: the pairing pass never runs on a plan, so `overlookPairs` is empty
    // there, and THE STACK's one deck already reads lit from the lamp its plan authors by hand.
    lightOverlookDecks(cfgL);
    // #413: hung before the splat loop below, so a ceiling source bakes into MAP.light like a lamp.
    // `seat` is the #154 seat, chosen before any pass that draws, so the entry fitting is deterministic
    // and draws no RNG of its own.
    placeCeilFixtures(cfgL, seat[0], seat[1]);
    placeWallLamps(cfgL);                       // #860: the wall's own fixture, before the splat below
    /* ---- #709 THE DECK STOPS WHERE THE LIGHT DOES -----------------------------------------------
       The growth pass (feature 2b) raises floor it cannot score: it runs inside `authorVolume`, and the
       lamp loop BELOW this line places the first fixture of the deal, so at the moment a cell is chosen
       there is no lamp position, no lightmap and no band coverage to score it against. The cost of that
       ordering is measured, not suspected: over the 12 gated dice `alt`'s L0 dark-ground share goes
       1.6 -> 2.3 % and its attribution 92.9 -> 72.2 %, because 44 of the 158 dark cells are grown floor
       with no source standing on their band - a slab beside the seat that reads as a black shelf, which
       is the opposite of the criterion the deck exists to serve.
       So the choice is finished here, once the information exists: give back - return to the datum -
       every cell this level's growth pass raised whose OWN band no fixture reaches, in reverse growth
       order so the deck shortens from its far edge inward. "Its own band" is the shipped kernel's own
       predicate, not a restatement of it: `lightBand` for the source's floor and one quantum either way
       (the band term in `splatLight`), and the source's own disc radius for reach, so the deck keeps
       exactly the cells a lamp would have lit had it been raised and loses exactly the ones it would not.
       THREE THINGS THIS MAY NOT DO, each tested rather than assumed:
         * it may not strand a cell. The give-back is kept only if nothing that was reachable becomes
           unreachable AND every still-raised grown cell is still reachable, both read off a fresh
           `bfsReach` from the same seed genLevel gated the deal on. A deck with a hole punched in the
           middle is a plateau the stair no longer reaches.
         * it may not dig a pit. The given-back cell has to be reachable in the NEW search too: a cell
           handed back at the bottom of the deck is a one-metre pocket you can drop into and not climb
           out of, which is a navigation defect wearing a lighting fix.
         * it may not move a light. Nothing here writes `LIGHTS`, a lamp's `r`, `str` or `col`, `amb` or
           a tint - it reads their positions and writes `fz` only, and it runs BEFORE the splat loop so
           the lightmap is baked once from the grid the player finally stands on. The `flatparity` LOCK
           delivered-light clause is the census that says so.
       Writing `MAP.fz` means calling `linkBoundaries()` (AGENTS.md), and a cell handed back is byte-for-
       byte the cell main dealt: same floor, and therefore same derived boundary bits. A level that grew
       nowhere runs no cells through this loop, and an authored plan has an empty list, so THE STACK and
       every deal that could not grow are untouched. No random number is drawn. */
    const DECK_LIT = 0.05;   // the darkness line the dark-cell counters use - see OWN_MIN's note above
    if (grownDeck.length) {
      const raised = new Uint8Array(N * N);
      for (const i of grownDeck) raised[i] = 1;
      const bs = rooms[0].cy * N + rooms[0].cx;                 // the same seed the deal was gated on
      const reachNow = () => bfsReach(MAP.cell, MAP.fz, N, bs, MAP.vb, MAP.feat);
      /* Direct light read through the SHIPPED kernel on a scratch map that is swapped out and back
         exactly as found - the same device the coverage top-up pass above uses for its own `ownMaps`, for
         the same reason: restating the disc here is how this rule would drift from the one the renderer
         pays. FIVE arrays, not one aliased buffer: `splatLight` ADDS into all five, so a single shared
         buffer would make the number read below the sum of light, colour channels and weight. Measured
         that mistake rather than reasoning about it - one buffer and five agree on L0 and L1 over the
         gated dice (136 dark of 6872, 92 of them covered, both ways) and differ by 2 cells on L2
         (507 against 509), which is the size of the error here and no reason to keep arithmetic that is
         wrong on its face. The pre-blur direct term is the right thing to author against, which is the
         top-up pass's own argument and the reason a datum pool cannot buy a deck cell: blurLight carries
         light across a lip, so counting delivered light would let the floor below stand in for a lamp on
         the deck. */
      const SC = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N),
        new Float32Array(N * N), new Float32Array(N * N)];
      const litHere = i => {
        const keep = [MAP.light, MAP.lR, MAP.lG, MAP.lB, MAP.lw];
        for (const a of SC) a.fill(0);
        MAP.light = SC[0]; MAP.lR = SC[1]; MAP.lG = SC[2]; MAP.lB = SC[3]; MAP.lw = SC[4];
        for (const L of LIGHTS) splatLight(L, L.str);
        MAP.light = keep[0]; MAP.lR = keep[1]; MAP.lG = keep[2]; MAP.lB = keep[3]; MAP.lw = keep[4];
        return SC[0][i];
      };
      let dk = reachNow(), gave = 0;
      for (let k = grownDeck.length - 1; k >= 0; k--) {
        const i = grownDeck[k];
        if (litHere(i) >= DECK_LIT) continue;                   // the deck stays where the light stops
        const was = MAP.fz[i];
        MAP.fz[i] = 0; linkBoundaries();
        const d1 = reachNow();
        let ok = d1[i] >= 0;                                    // not a pit, and nothing lost...
        for (let j = 0; ok && j < N * N; j++) if (dk[j] >= 0 && d1[j] < 0) ok = false;
        for (let j = 0; ok && j < grownDeck.length; j++) if (raised[grownDeck[j]] && d1[grownDeck[j]] < 0) ok = false;
        if (ok) { raised[i] = 0; dk = d1; gave++; }
        else { MAP.fz[i] = was; linkBoundaries(); }
      }
      if (gave) MAP.deckGive = gave;                             // census only: a probe reads it off MAP
    }
    /* #199: the decks the 3-pair budget could not reach, AFTER #709 decided the grid and BEFORE the
       splat bakes it - see lightUnauthoredDecks. Order is the whole design: running it before the
       give-back would make a lamp change the deal's geometry. */
    lightUnauthoredDecks(cfgL, seat);
    // #860 take seven: the wall INSIDE the arrival frame, in front of the same splat (see placeSeatFan).
    placeSeatFan(cfgL, seat);
    /* #959: THE BODIES FIT THE GRID AS FINISHED. Run HERE, after the overlook pairing and the deck
       light pass and before the splat bakes the lightmap: those two passes are the last writers of
       `fz`/`cz` on a dealt level, so asking the fit question at the spawn loop alone leaves a body
       standing under a clearance a later pass authored. A move writes four fields and draws nothing
       (#96), so a level downstream of a moved body is the level main built from the same SEED. */
    globalThis.BODYFIT = seatHostilesToGrid((x, y) => dist[y * N + x] >= 0);
    // lightmap splat, then a smoothing pass and the per-cell tint
    for (const L of LIGHTS) splatLight(L, L.str);
    blurLight(); floorLampField(); buildTint();   // #199: the floor AFTER the blur, which replaces the array
    /* #400 take five + #421: the arrival heading is derived HERE, one line earlier than it used to be, and
       handed to the fixture pass, because pass 4 must decorate the wall INSIDE THE FRAME the player wakes
       in and #421 made that frame a derived bearing rather than the literal 0.6. seatFacing draws no RNG
       and reads only the grid and the risers (losZ), and placeWallFixtures writes DECOR entries that losZ
       does not read, so hoisting it here cannot re-roll the deal or move a light, and P.ang below is the
       same byte #421 wrote. */
    const seatAng = seatFacing(seat[0], seat[1], cfgL.seatAng);   // see seatFacing; THE STACK derives too
    placeWallFixtures(cfgL, seat, seatAng);      // #400: decor goes on the walls, after the walls exist
    /* #695 take two: the props are placed by distance from the last pick, so a crate can land dead centre
       in the frame the player is shown on load and spend the room's loudest paint on furniture. Runs after
       every PROPS.push in this function (lamps, crates, barrels all above) and after the seat and its
       heading exist; draws no RNG, so the deal below it is the deal main dealt. */
    rankLoudProps(seat[0], seat[1], seatAng);
    /* #834 REWORK (PR #852 review): THE FOOTPRINT THE STAIR WALK MOVED MAY NOT STEP INTO THE CORRIDOR
       THE ARRIVAL HEADING LOOKS DOWN. Measured at `93ac46a` against main in one tree each: `contrast`
       sector 0's 10 m census fell from 199 coverage px to 26, under its 40 px floor, because a lamp the
       climb clause relocated now stands on the dealt eye's own ray between him and the body the row
       poses - the object stopped being in the way of your feet and started being in the line of sight,
       which is the defect #695 and #772 were written to stop, arriving from the other direction.
       `rankLoudProps` owns that corridor for the props it RANKS, and its walk already refuses a band
       cell; the climb clause never looked at it, because at placement time the heading does not exist
       yet - `seatAng` is derived below, after the splat, and hoisting it above the prop loops would let
       `authorOverlooked` and the deck give-back change the grid it reads and so change the dealt frame.
       So this is the same question asked where the heading DOES exist, of the smallest set that can be
       blamed for it: the fixtures the climb clause itself moved (`bodyMoved`). A flat sector marks
       none, so the pass measures nothing there; a stepped sector marks the two or three it moved. The
       light is not touched - it stands at the source's cell, byte-identical to main's #154 walk - so
       this cannot relight anything, which is what `flatparity` and `alt` are there to prove.
       The predicate is `rankLoudProps`'s own corridor test, not a new constant: the seat's own floor
       plane, `SIGHT_NEAR..SIGHT_FAR` metres out, inside `SIGHT_BAND` of the dealt bearing, and actually
       seen from the eye by `losZ` (a post around a corner hides nothing and is not refused). The walk
       is `ringSpot` again - no draw, so the deal below is the deal main dealt. A footprint with nowhere
       to go is COUNTED, not squeezed into the corridor, and `vert` prints the count by name. */
    {
      const fzSeat = MAP.fz[((seat[1] | 0) * N) + (seat[0] | 0)];
      const eyeZ = floorAt(seat[0], seat[1]) + cfg.eye;
      const onSightLine = (x, y) => {
        const dx = x + 0.5 - seat[0], dy = y + 0.5 - seat[1], d = Math.hypot(dx, dy);
        if (d < SIGHT_NEAR || d > SIGHT_FAR) return false;
        if (MAP.fz[(y | 0) * N + (x | 0)] !== fzSeat) return false;   // another storey: out of this frame
        let b = Math.atan2(dy, dx) - seatAng;
        while (b > Math.PI) b -= TAU; while (b < -Math.PI) b += TAU;
        if (Math.abs(b) > SIGHT_BAND) return false;
        return losZ(seat[0], seat[1], eyeZ, x + 0.5, y + 0.5, floorAt(x + 0.5, y + 0.5) + 0.4);
      };
      for (const p of PROPS) {
        if (!p.bodyMoved || p.plan) continue;
        PROPSOFF.cand++;
        if (!onSightLine(p.x, p.y)) continue;
        const c = ringSpot([p.x | 0, p.y | 0], (x, y) => bodyOk(x, y) && !onSightLine(x, y), 6);
        if (c[0] === (p.x | 0) && c[1] === (p.y | 0)) { PROPSOFF.stuck++; PROPSOFF.at.push([p.x | 0, p.y | 0, p.kind, -1, -1]); continue; }
        p.x = c[0] + 0.5; p.y = c[1] + 0.5; p.z = floorAt(p.x, p.y); p.yaw = propYaw(p.x, p.y);
        PROPSOFF.moved++;
      }
    }
    // The scatter pass can drop a pillar on the room centre, and starting inside
    // geometry is unrecoverable - the collision probes would sample the player's own
    // cell - so walk out to the nearest open cell instead of spawning into a wall.
    const sp = seat;                    // #154: the same nearestOpen the prop passes subtracted
    // #421: derived arrival heading; see seatFacing. No draw, so the deal downstream is the deal it dealt.
    // THE STACK authors no `seatAng`, so the finale derives like the generated sectors.
    P.x = sp[0]; P.y = sp[1]; P.ang = seatAng; P.vx = P.vy = 0; P.z = floorAt(sp[0], sp[1]);
        /* #631 ONE THING WITH AN EDGE INSIDE EVERY ROOM. Rooms are dealt 5..maxRoom-1 cells a side off maps
       of 26/32/36, so a room is routinely forty-odd open cells under one lid: the arrival frame is a roof
       band, a floor band and a strip of wall somewhere in the middle, and between the crate line and the
       far surface there is nothing. The decor passes already cover the walls ("long runs 4-12, bare 0")
       and the frame still reads empty, because decor is paint on a surface and this is a question about
       the PLAN. So every room gets one interior edge: a PIER RUN, a line of single columns across the
       room's LONGER view with a one-cell gap between piers, so the plan is broken by something with a
       visible edge and you still see PAST the line instead of into it.

       Why PIERS and not a wall: #548 measured that it is tall flat BOUNDARIES, not geometry, that costs
       milliseconds, and `7063fb6` proved it on exactly this problem - a full-height cross-wall with a
       mouth in it improved the picture and cost the arrival seats 2.7-7.8 ms each. A pier is one column
       of wall with air on both sides of it, which breaks the room into bays without making a face that
       spans it. Cross the LONGER axis, because that is the twenty-metre view the frame is made of.

       Why HERE, after `authorVolume`, and not up with the pillar pass: the volume pass links a band to
       the datum through runs of four open datum cells (`linkAt`), and a structure pass that spends those
       cells before it runs does not just move a stair, it stops the stair being authored at all. That
       was the first version of this change measured: `V19 setup found a generated 4-step staircase` went
       vacuous on L1 and L2 and the two band rows downstream of it with it, while flat smoke stayed
       green. Author the volume, then put the furniture in what the volume left. The cells this pass may
       not spend are then explicit rather than lucky:

       - off the datum (`fzTry[i] !== 0`) - a column standing in a band is a hole in that band;
       - anything the volume flagged (`featTry[i]`): stair treads, ladder shafts, pits, rails;
       - anything ADJACENT to such a cell, which is the stair approach and the ladder mouth;
       - the reserved shot run, below;
       - and ANY cell whose eight neighbours are not all open floor on the datum. That last one is not a
         heuristic, it is the stranding proof, and it replaced a per-pier `bfsReach` that was wrong
         (#644's review): removing ONE vertex can only split the graph into parts that each touch that
         vertex, so a cell whose eight neighbours are open is provably not a cut vertex - the open ring
         N-NE-E-SE-S-SW-W-NW-N still joins every pair of its neighbours without going through it. And
         because the crossing rule both the generator's gate and `canEnter` use is "|d floor| <= 1 or a
         flagged climb", a ring of neighbours that are all open AND all on the datum cannot disagree with
         either walker: the pier can remove a cell from the walkable set and can sever nothing. A cell
         standing next to a band edge, a stair mouth or a 1-wide corridor fails the ring and is left
         alone, which is why the pier line reads as columns standing in a bay rather than as a wall.

       No RNG draw here, on purpose: one `Math.random` call re-rolls every prop, lamp and enemy downstream
       of the same SEED (#96). The phase comes from the room's own index, and the reachability test
       rewinds rather than re-rolls, so a world that needed no correction is the world main dealt with one
       line of columns added to it. */

    /* THE SHOT RUN, RESERVED BEFORE THE STRUCTURE GOES IN. tools/smoke.js V13 shoots down the LONGEST
       straight east run that stops on a face with one floor the whole way, and V14/V15 aim their relative
       pokes down the FIRST straight 8-cell run whose start answers floor 0 - the lane `authorVolume`
       reserves as `flat`, whose own scan is `for y=2.. x=2..N-9`. Because a pier only ever REMOVES
       openness, protecting the first candidate of each of those two scans protects the rows themselves:
       the final grid cannot pick a lane earlier than the one it picked before the piers went in. A
       structure pass that crossed the rows without looking was measured to shorten the longest run to
       3.6 m, which makes V13 VACUOUS - the level shot stops on nothing, so the row proves nothing (the
       failure `7063fb6` reported). Twelve cells deep covers the eight the rows scan plus the four-cell
       step they write into it. */
    const shotRun = new Uint8Array(N * N);
    for (let y = 2, got = false; y < N - 2 && !got; y++)
      for (let x = 2; x < N - 9 && !got; x++) {
        let n = 0;
        for (let k = 0; k < 8; k++) if (cell[y * N + x + k] === 0) n++;
        if (n !== 8 || fzTry[y * N + x] !== 0) continue;
        for (let k = 0; k < 12 && x + k < N - 1; k++) shotRun[y * N + x + k] = 1;
        got = true;
      }
    let v13best = 0, v13y = -1, v13x = 0;                       // V13's own pick: longest east run to a face
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 8; x++) {
      if (cell[y * N + x] || cell[y * N + x + 1]) continue;
      let k = 1;
      for (; k <= 12 && x + k < N - 1 && cell[y * N + x + k] === 0; k++) ;
      const run = k;                                             // open cells from x, then a face at x+run
      if (run <= 2 || x + run >= N - 1 || run > 12) continue;     // r.dist <= 2, or it flies off the map
      let mixed = 0;
      for (let t = 2; t <= Math.min(11, run); t++) if (fzTry[y * N + x + t] !== fzTry[y * N + x]) mixed = 1;
      if (!mixed && run > v13best) { v13best = run; v13y = y; v13x = x; }
    }
    if (v13y >= 0) for (let k = 0; k <= v13best && v13x + k < N - 1; k++) shotRun[v13y * N + v13x + k] = 1;

    /* THE VERTICAL LANE'S FIRING LANES, RESERVED THE SAME WAY. The row `an enemy on a band fires from
       its chest, not the datum` (tools/smoke.js V16) picks its ground with `vlane(7)`: the FIRST cell in
       ROOM ORDER - `for (const r of MAP.rooms) for ry then rx` - whose east run is 9 cells clear, with no
       live enemy within 14 east of it, and it then stands the shooter five cells down that run and raises
       the three cells under him. The scan asks nothing about the floor, so it is NOT the lane the block
       above reserves: a pier anywhere east of an earlier candidate shortens that candidate's run, the
       scan moves on to a later one, and the row is then measuring a different lane - measured at the
       first arrival-bearing attempt, where the orb popped in the frame it was spawned because the lane it
       had moved to runs over a band the poke does not raise. A pier can only ever REMOVE openness, so
       protecting every cell the scan tests up to and including its own pick keeps the pick identical to
       the one main's grid hands the same rows. In practice the first cell scanned in the first room
       already has a clear nine, so this reserves one ten-cell stripe and never a region. */
    {
      const VLEND = 9;                                    // smoke's longest `vlane(len)`; the rest are shorter
      const tested = (x, y) => {
        for (let k = 0; k <= VLEND && x + k < N - 1; k++) shotRun[y * N + x + k] = 1;
      };
      outer:
      for (const r of rooms)
        for (let ry = r.y + 1; ry < r.y + r.h - 1; ry++)
          for (let rx = r.x + 1; rx < r.x + r.w - 1; rx++) {
            if (cell[ry * N + rx]) continue;
            tested(rx, ry);
            let clear = true;
            for (let k = 1; k <= VLEND && rx + k < N - 1; k++) if (cell[ry * N + rx + k]) { clear = false; break; }
            if (rx + VLEND >= N - 1) clear = false;
            if (!clear) continue;
            let solo = true;
            for (const o of ENEMIES) { if (o.state === 'dead') continue;
              const ox = o.x - (rx + 0.5), oy = o.y - (ry + 0.5);
              if (ox > 0 && ox < 14 && Math.abs(oy) < 0.8) { solo = false; break; } }
            if (solo) break outer;                        // this is the cell the rows pick: everything tested stays
          }
    }

    // Nothing is parked in the cell this pass is about to make solid: a pier may not stand on a prop,
    // a lamp, a pickup or an enemy, because by now every one of those has been placed.
    let placed = 0;
    const PIER_VIEW = 4;                              // cells down the arrival view the line stands at
    const PIER_NEAR = 3;                              // never closer to the eye than this: a face, not an edge
    const occupied = new Uint8Array(N * N);
    for (const o of PROPS) occupied[((o.y | 0) * N) + (o.x | 0)] = 1;
    for (const o of LIGHTS) if (o.stat !== 1) occupied[((o.y | 0) * N) + (o.x | 0)] = 1;
    for (const o of PICKUPS) occupied[((o.y | 0) * N) + (o.x | 0)] = 1;
    for (const o of ENEMIES) occupied[((o.y | 0) * N) + (o.x | 0)] = 1;
    occupied[(((exitY | 0) * N) + (exitX | 0))] = 1;
    occupied[((P.y | 0) * N) + (P.x | 0)] = 1;
    /* #631 rework: a WALL-MOUNTED fitting's own cell. A sconce's source is `stat: 1`, so the line above
       deliberately skips it - a static lamp in an open cell is not a body in the way - and that is correct
       for the pier pass and for the doorway-wall that runs early, both of which run before the fittings are
       hung and so can never meet one. The LAST-CHANCE wall runs after them, and a rank that writes a cell a
       sconce stands in leaves a lamp inside rock, which is what `exposure`'s wall-fitting debt counts (the
       reviewed head read 2 against a measured baseline of 1). `wfixCell` is therefore asked of the last-chance
       offer only, so no line main already accepts changes cells because of it. */
    const wfixCell = new Uint8Array(N * N);
    for (const o of LIGHTS) if (o.wfix) wfixCell[((o.y | 0) * N) + (o.x | 0)] = 1;

    // A pier may stand only in a full ring of open datum floor: see the clause above.
    const ringOpen = (x, y) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const j = (y + dy) * N + x + dx;
        if (cell[j] !== 0 || fzTry[j] !== 0) return false;
      }
      return true;
    };
    /* CAN THIS CELL GO UP ONE QUANTUM? #631, and the question is stated on the CELL'S OWN PLANE.
       `ringOpen` is the right proof for a COLUMN, which removes a cell from the walkable set: an open
       ring of datum neighbours shows the cell is not a cut vertex. A TREAD removes nothing - the cell
       stays air and stays walkable, and its floor moves up one quantum - so what has to be proved is
       different, and it is this: no crossing that exists before the raise may stop existing after it.
       The crossing rule both walkers use is "|d floor| <= STEP_Q, or a flagged climb" (`bfsReach` above,
       `canEnter` below), so a raise of ONE quantum strands a neighbour only if that neighbour sits a
       quantum BELOW the cell being raised and nothing authored lets you climb it. Nothing else can
       disagree with either walker, because what makes a crossing is a height DIFFERENCE and not an
       absolute altitude (`STEP_Q`, js/20_level.js:341, and the kind clause in `linkBoundaries`).
       Why the datum-shaped version of this test was wrong: it asked all eight neighbours to be floor AT
       THE DATUM, so the first cell of a line it raised poisoned the next cell of the same line - the
       neighbour had just gone to +1 and stopped being spendable - and the arrival room's break shipped
       DASHED, one tread with a gap between it and the next. A dashed lip is not an edge, so the room you
       wake in still read as one open bay. This predicate is what makes the line continuous; the
       `bfsReach` before-and-after the write below is the same proof the wall path runs, kept as the
       belt because it also says a spent cell did not strand a storey above it. */
    const treadOk = (x, y) => {
      const i = y * N + x;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRX[d], ny = y + DIRY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) return false;
        const j = ny * N + nx;
        if (cell[j] !== 0) return false;                     // the open ring the proof needs
        const here = Math.abs(fzTry[j] - fzTry[i]) <= 1 || linkedClimb(vbTry, featTry, i, j, d);
        if (!here) continue;                                 // no crossing here to lose
        const up = Math.abs(fzTry[j] - (fzTry[i] + 1)) <= 1 || linkedClimb(vbTry, featTry, i, j, d);
        if (!up) return false;                               // the raise would strand THAT neighbour
      }
      return true;
    };
    /* THE GAP IN THE LINE IS A DOORWAY, SO IT GETS A FRAME (#631). A row of single columns breaks a plan
       but says nothing about where you go: the eye reads columns, not a way through them. Every gap in a
       pier line is one open cell with a solid column on each side of it, which is a doorway with jambs and
       the line running past it on both sides - the one thing no opening in this game did before (#631:
       "every door is set into a wall that stops there, so a door never reads as the way onward"). So mount
       a door frame on the two jamb faces that look at the gap along the line. This is PAINT ONLY: no cell
       is written, no height is authored, no face is added that the raycaster was not already drawing, so
       it cannot move the arrival frame's exposure the way a rank of columns did (#644), and it costs two
       quads in a level that already carries 30-50 fixtures.
       The gap chosen is the one the arrival view looks THROUGH in the room you wake in - the same ray as
       the candidate rule below - and the room's own centre everywhere else. A face another fixture already
       owns is left alone: this pass adds a doorway, it does not evict a vent. */
    /* WHERE THE OPENING IS. ONE RULE, THREE CUSTOMERS: the PHASE that decides which cells of a line are
       piers and which are gaps, `tryLine` (which stands the cells the phase picks), and `frameGap` (which
       paints a door frame on one gap). The rule used to live inside frameGap only, which is why the arrival
       room's gap could be framed but never stood: a low break is air over a one-quantum tread, so it has
       no jamb face to paint on and no column to walk past. Returning an INDEX ALONG THE LINE (not a cell)
       is what lets the three be served by ONE answer: `frameGap` takes `gapIndex`'s clamped value below,
       and a CROSSING candidate's phase is the parity of the same ray point (see the PHASE clause on the
       candidate loop), so the cell the frame is painted on is the cell the line calls its opening. An
       ALONG-view candidate's phase still comes from the room's ordinal - inert while no jamb face exists,
       and named where it is pushed for the step that stands them. For the room you wake in the opening is
       the cell the wake view reaches; elsewhere the room's own centre, which is what the framer picked. */
    /* THE INDEX ALONG THE LINE THE ARRIVAL VIEW REACHES, or -1 when the view never gets there.
       THE QUESTION IS ABOUT THE LINE, NOT ABOUT THE VIEW. A line either CROSSES the view (it is constant
       on the axis the frame looks down: `alongX === onX`) or runs ALONG it (`alongX !== onX`), and the two
       need different questions asked of the same ray:

       - CROSSING: the opening is the cell the ray walks THROUGH, so the index is where the ray reaches the
         line's own coordinate. This is the scan the rule has always made, unchanged.
       - ALONG: a row that runs beside the view is never reached by the view's own ray, so scanning for a
         crossing asks the wrong question - and the old code asked exactly that, comparing a coordinate on
         the OTHER axis against `pos`, so it matched nothing (the caller then fell back to the room's own
         centre, i.e. a gap chosen by where the room happens to sit) or matched by accident. A row standing
         alongside the view breaks the bay as well as one crossing it; what it could not do was say WHERE
         ITS OPENING IS. It is now the cell PIER_VIEW down the view - the depth the crossing pass already
         answers at - so both orientations name their opening from the seat instead of from where the room
         happens to sit (#631: "no doorway you can see yourself walking through"). This NAMES a cell; it
         stands nothing - the clause at the `fzTry`/`cell` write says what this head actually ships. */
    const gapIndex = (r, alongX, pos, ang) => {
      const vx = Math.cos(ang), vy = Math.sin(ang), onX = Math.abs(vx) >= Math.abs(vy);
      const base = alongX ? r.y : r.x;
      const pa = alongX ? P.x : P.y, va = alongX ? vx : vy;    // the axis the line is CONSTANT on
      const pb = alongX ? P.y : P.x, vb = alongX ? vy : vx;    // the axis the line RUNS ALONG
      if (alongX === onX) {                                    // crossing: where the ray reaches it
        for (let d = PIER_NEAR; d <= PIER_VIEW + 3; d++)
          if (Math.floor(pa + va * d) === pos) return Math.floor(pb + vb * d) - base;
        return -1;
      }
      return Math.floor(pb + vb * PIER_VIEW) - base;           // alongside: the cell ahead of the eye
    };
    const gapAt = (r, alongX, pos, inRoom, ang) => {
      const span = alongX ? r.h : r.w, base = alongX ? r.y : r.x;
      let want = (alongX ? r.cy : r.cx) - base;
      if (inRoom) { const w = gapIndex(r, alongX, pos, ang); if (w >= 0) want = w; }
      const top = span - 3 > 1 ? span - 3 : 1;
      return want < 1 ? 1 : (want > top ? top : want);
    };
    const frameGap = (r, alongX, pos, inRoom, ang) => {
      const span = alongX ? r.h : r.w;
      const want = gapAt(r, alongX, pos, inRoom, ang);
      let best = -1, bestd = 1e9;
      for (let k = 1; k < span - 2; k++) {
        const j1 = alongX ? (r.y + k - 1) * N + pos : pos * N + r.x + k - 1;
        const jg = alongX ? (r.y + k) * N + pos : pos * N + r.x + k;
        const j2 = alongX ? (r.y + k + 1) * N + pos : pos * N + r.x + k + 1;
        if (cell[jg] || !cell[j1] || !cell[j2] || fzTry[jg] !== 0) continue;   // a gap between two piers
        const dd = Math.abs(k - want);
        if (dd < bestd) { bestd = dd; best = k; }
      }
      if (best < 0) return 0;
      const gx = alongX ? pos : r.x + best, gy = alongX ? r.y + best : pos;
      let got = 0;
      for (const d of (alongX ? [1, 3] : [0, 2])) {
        const wx = gx + DIRX[d], wy = gy + DIRY[d];
        if (wx < 1 || wy < 1 || wx >= N - 1 || wy >= N - 1) continue;
        if ((DECOR_GRID[wy * N + wx] || []).length) continue;        // a face another fixture owns
        const z0 = floorAt(gx + 0.5, gy + 0.5), z1 = ceilAt(gx + 0.5, gy + 0.5), sp = FIX_SPAN.DOOR;
        const hh = (z1 - z0) * sp[1] * 0.5;
        if (!(hh > 0.06)) continue;
        addWFix(WFIX.DOOR, wx, wy, DIRX[d] !== 0 ? 0 : 1, DIRX[d] !== 0 ? gy + 0.5 : gx + 0.5,
          z0 + (z1 - z0) * sp[0], hh, 0.5, FIX_DEP.DOOR);
        got++;
      }
      return got;
    };
    /* ONE LINE PER ROOM, TRIED AT EVERY POSITION THE ROOM CAN HOLD. #644's review counted what the
       single-position version actually delivered at the shipped seed - piers in 4 rooms of 16 - and the
       census says why it is not the reservations: a dealt room is 5-10 cells a side, so ONE line across
       it offers two to four candidate cells, and in every skipped room all of them are off-datum (the
       room's own band edge crossing the line), with `shotRun` refusing two more lines and the feature
       ring and `occupied` a handful elsewhere. One unlucky row and a whole room got nothing. So the
       room's positions are now candidates, best first, and the first line that stands at least one
       column wins; a candidate that places nothing has mutated nothing, so there is nothing to unwind:

       - in the room you wake in, the eye-derived positions, FORWARD only (the clause below);
       - then the room's own 0.6 line - main's placement - so a room this pass has no reason to move is
         dealt exactly as main deals it;
       - then the positions beside it, nearest first, on the same (longer) axis;
       - then, only when the longer axis is spent all the way across, the shorter one. A run of columns
         standing ALONG a view still breaks one bay into two, which is the claim being made. */
    /* `pierEnabled()` is the A/B knob in the same idiom as `overlookEnabled()` and the lamp top-up:
       ONE call site, so `PIER=off node tools/view.js surface` deals the same rooms, the same lights and
       the same seed with NO pier anywhere in the level, and the ROOF row can be SEEN to move rather
       than argued about (#665: the row crossed its regression floor when this pass landed, and the only
       way to tell a census that changed SET from a ceiling that lost LIGHT is to deal the level both
       ways in one tree). It draws no RNG and guards nothing else, so with it true - the shipped case -
       the deal is the deal it was. */
    if (pierEnabled())
    { let levelWall = 0, wakeWall = 0;               // one solid doorway-wall per generated sector (#631)
    doorWalls = [];                                  // #631: this sector runs the pass, so it has a census
    /* #631 WHY NOTHING WAS ACCEPTED. Every rejection below is counted by name, so a sector that deals no wall
       can SAY why instead of just being silent, which is what `fixtures` needs now that a short jamb is a
       rejection: "declined" and "inert" have to be tellable apart. It is a tally of candidate rejections, not
       a new rule - it decides nothing, draws no RNG, and writes no cell. */
    const decl = {};
    /* THE STAGE IS PART OF THE ANSWER. A reason that killed 17 candidates at the FIRST test tells you less
       than a reason that killed two candidates nobody had to refuse for anything else, so the decline names
       the rejection that got FURTHEST before dying, and only uses the count to break a tie between two
       rejections at the same stage. Stage 1 shape, 2 a reservation, 3 the line's own length or holes, 4 the
       jamb bar, 5 the room's own views, 6 the stranding proof - later = closer to standing a wall. */
    const deny = (why, st) => {
      const d = decl[why] || (decl[why] = { n: 0, s: st });
      d.n++;
      return 0;
    };
    for (let ri = 0; ri < rooms.length; ri++) {
      const r = rooms[ri];
      if (r.w * r.h < 24) continue;                        // a 5x5 room is already one bay; give it nothing
      const loX = r.x + 1, hiX = r.x + r.w - 2, loY = r.y + 1, hiY = r.y + r.h - 2;
      /* THE SOLID MEMBER OF THIS PASS (#631): the same line, but a WALL with ONE doorway in it instead of
         a rank of columns. Columns you see straight past; an opening in a wall that carries on either side
         is the one thing the frame can say "go here" with. It is a new member and not a replacement: the
         pier line stays in every room it already stands in, and the wall is asked for in ONE room per
         generated sector, which is the placement `exposure` settled (see the offer site below).

         A solid line, unlike a pier, CAN sever: removing a whole row of cells is not removing one vertex,
         so the eight-neighbour ring proof does not apply and is replaced by the test it stood in for -
         `bfsReach` from the seat, before and after, and the wall is kept only if every cell that was
         reachable and stays open is still reachable. It rewinds rather than re-rolls, so a room that takes
         the wall keeps every other cell main dealt it. The doorway is the gap `gapAt` names - the cell the
         arrival view reaches - and it is left open on purpose: it is the way through.

         Every reservation the pier pass honours is honoured here as a REJECTION, not a skip: a wall with a
         see-through cell in it is the defect this is fixing, so a candidate that cannot be stood whole -
         one cell on a band, one on the reserved shot run, one beside a stair mouth, one with a prop parked
         in it - dies and the next position is asked. No RNG draw, same as the pier pass. The face is
         `cfgL.wall2`, the room's minority cladding, for the same #369 reason as the piers. */
      /* THE OPENING HAS TO BE SEEN BY SOMEBODY WHO IS IN THAT ROOM (#631, the product decision on the
         review). A wall whose doorway sits off the sight line its room gives a player buys a big near
         occluder and no place to go: at ABATOIR CORE's three probe seats this shape put an unbroken face
         across the left of frame with the opening behind the rank's near end, and `mip`'s near-band
         census (ceiling under 4 m: 39% -> 57%) and `contrast`'s cam-1 region are the same fact measured
         two other ways. `gapAt` names the ROOM CENTRE for a room the spawn is not in, which is a cell
         chosen by geometry with no reference to any view - so the axis the previous rework never swept
         was WHICH CELL OF THE LINE IS THE OPENING. A candidate is stood here only if the opening it would
         leave is ON SCREEN from a place a player stands inside that room, with wall carrying on past it on
         both sides and nothing already dealt standing between. The vantage is the room's own centre cell
         and its bearing is the direction that cell can see furthest in - the same longest-sight-line rule
         the probe cameras are derived by (`tools/view.js`'s `scene` camera), read off the grid this pass
         is working on. No RNG draw, so no prop, lamp, enemy or seat moves. A candidate that cannot show
         its opening dies like the reservations below, the next position is asked, and a room that can show
         nothing anywhere keeps main's pier line - which is the shipped behaviour when nothing is accepted,
         so it needs no per-sector switch, no level list and no knob. */
      let gotWall = 0;
      /* THE SEAT WHERE THAT ROOM OPENS UP. A dealt room gives a player one view more reliably than any
         other: stand in the open cell that has the most air in front of it and look down that air - the
         same longest-sight-line rule `tools/view.js` derives its own scene camera from, asked of the grid
         this pass is working on, drawing no RNG, so no prop, lamp, enemy or seat moves. The opening counts
         as SHOWN only if it lies inside the frame that view makes - either way along it, because a player
         can turn around - with the wall carrying on past it on both sides and inside the frame there too,
         at least PIER_NEAR away and with nothing already dealt standing between. `cfg.plane` is the
         renderer's own half-width (js/00_core.js 0.72 = 35.8 deg), so "inside the frame" is the engine's
         fact and not a tuned angle. A candidate that cannot show its opening dies like the reservations
         below and the room keeps main's pier line, which is the shipped behaviour when nothing is accepted:
         no per-sector switch, no level list, no knob. WHY THIS IS THE CLAUSE: `gapAt` names the ROOM CENTRE
         of the line for a room the spawn is not in - a cell chosen by geometry with no reference to any
         view - and at ABATOIR CORE that put the opening off the room's sight line, so the frame carried a
         4-cell solid face with no way through it visible anywhere, which is what that sector's `mip`
         near-band census (39% -> 57%) and `contrast` cam-1 region were measuring. */
      /* THE MARCHES THIS ROOM OFFERS, NOT ONE MARCH (#631, the review's second row). The head before this
         one took the SINGLE cell with the longest sight line in the room and answered BOTH of its questions
         from that one cell and that one bearing - does the wall CROSS the room, and is its OPENING on a
         screen a player in this room stands in. One view of a room answers neither question honestly: on
         the shipped seed every candidate died at one of those two clauses, so the pass stood no wall on
         any generated sector and a player saw nothing new anywhere in the game. A room is WALKED here, not
         sampled - the deepest clear march in each of the twelve bearings, measured from whichever open cell
         reaches furthest along it, kept when it reaches further than PIER_NEAR. That is the set of views
         standing in this room actually gives, at most twelve of them, read off the grid this pass is
         working on and drawing no RNG, so no prop, lamp, enemy or seat moves. */
      let marchGot = -1; const marches = [];
      const roomMarches = () => {
        if (marchGot >= 0) return marchGot;
        marchGot = 0;
        const bd = [], bc = [];
        for (let k = 0; k < 12; k++) { bd.push(-1); bc.push(-1); }
        for (let y = r.y + 1; y < r.y + r.h - 1; y++) for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
          if (cell[y * N + x]) continue;
          const ex = x + 0.5, ey = y + 0.5;
          for (let k = 0; k < 12; k++) {
            const a = -Math.PI + k * Math.PI / 6, vx = Math.cos(a), vy = Math.sin(a);
            let d = 0;
            for (; d <= SEAT_LOOK; d += 0.5) {
              const sx = ex + vx * d, sy = ey + vy * d;
              if (sx < 1 || sy < 1 || sx >= N - 1 || sy >= N - 1) break;
              if (cell[(sy | 0) * N + (sx | 0)]) break;
            }
            if (d > bd[k]) { bd[k] = d; bc[k] = y * N + x; }
          }
        }
        for (let k = 0; k < 12; k++) {
          if (bd[k] <= PIER_NEAR) continue;    // a bearing nothing in here marches down shows a doorway to nobody
          const a = -Math.PI + k * Math.PI / 6;
          marches.push({ x: (bc[k] % N) + 0.5, y: ((bc[k] / N) | 0) + 0.5,
            vx: Math.cos(a), vy: Math.sin(a), d: bd[k] });
        }
        if (marches.length) marchGot = 1;      // a room with no long march at all shows a doorway to nobody
        return marchGot;
      };
      /* THE OPENING HAS TO BE SEEN FROM SOMEWHERE IN THE ROOM. `cfg.plane` is the renderer's own half-width
         (js/00_core.js 0.72 = 35.8 deg), so "on screen" is the engine's fact and not a tuned angle, and the
         test is asked of EVERY view the room gives rather than of one of them: the opening lies inside some
         frame that room offers - either way along it, because a player can turn around - with the wall
         carrying on past it on both sides, in that same frame, at least PIER_NEAR from the eye, and with
         nothing already dealt standing between. A candidate no view shows dies like the reservations below
         and the room keeps main's pier line, which is the shipped behaviour when nothing is accepted: no
         per-sector switch, no level list, no knob. WHY THE CLAUSE EXISTS AT ALL: `gapAt` names the ROOM
         CENTRE for a room the spawn is not in - a cell chosen by geometry with no reference to any view -
         and at ABATOIR CORE that put the opening off the room's sight line, so the frame carried a 4-cell
         solid face with no way through it visible anywhere, which is what that sector's `mip` near-band
         census (39% -> 57%) and `contrast` cam-1 region were measuring. */
      const doorSeen = (alongX, pos, gap, put, span) => {
        const gx = (alongX ? pos : r.x + gap) + 0.5, gy = (alongX ? r.y + gap : pos) + 0.5;
        const half = Math.atan(cfg.plane);
        for (const v of marches) {
          const dx = gx - v.x, dy = gy - v.y, dd = Math.hypot(dx, dy);
          if (dd < PIER_NEAR) continue;                    // a face filling the frame is not a doorway
          const vang = Math.atan2(v.vy, v.vx);
          const edge = (x, y) => {                         // off both this frame and the one behind it
            let da = Math.atan2(y - v.y, x - v.x) - vang;
            while (da > Math.PI) da -= 2 * Math.PI;
            while (da < -Math.PI) da += 2 * Math.PI;
            return Math.min(Math.abs(da), Math.abs(Math.abs(da) - Math.PI));
          };
          if (edge(gx, gy) > half) continue;               // the opening is in no frame this room gives
          let carries = true;
          for (let s = -1; s <= 1 && carries; s += 2) {    // and the line CARRIES ON PAST it, on screen
            const k = gap + s;
            if (k < 1 || k > span - 2) { carries = false; break; }
            const ix = alongX ? pos : r.x + k, iy = alongX ? r.y + k : pos;
            if (put.indexOf(iy * N + ix) < 0) { carries = false; break; }   // air or a reserved gap: it stops there
            if (edge(ix + 0.5, iy + 0.5) > half) carries = false;
          }
          if (!carries) continue;
          let blocked = false;
          for (let d = 0.5; d < dd - 0.5 && !blocked; d += 0.25)   // and nothing already dealt is in the way
            if (cell[((v.y + dy * d / dd) | 0) * N + ((v.x + dx * d / dd) | 0)]) blocked = true;
          if (!blocked) return 1;
        }
        return 0;
      };
      /* `bandOk` (#631) relaxes ONE test - the rule that no cell of the line may stand on an off-datum
         deck - and is passed by exactly ONE call site, the last-chance offer below. WHY IT IS SOUND FOR A
         WALL AND NOT FOR A PIER: the datum rule exists for the members that DELETE an open cell (a pier
         column, `ringOpen`, and a full-height line). A solid member writes a cell where open floor was, so
         it cannot strand a column by taking it out of the walkable set any further than it already does,
         and the proof that actually governs it is the one this function already runs - `bfsReach` from the
         seat before and after the write, rewinding if any reachable open cell goes dark. So a wall may
         stand ON a room's own raised deck (a wall at a step, which is a shape a player reads as a wall)
         where a hole in that deck may not. Everything else the member proves - feature and prop cells, the
         shot lanes, two cells of wall on each side of the opening, an opening on a screen this room
         actually gives, no stranding - is asked of it unchanged. */
      const tryWall = (alongX, pos, bandOk) => {
        /* THE WALL CROSSES THE MARCH; IT DOES NOT RUN ALONGSIDE IT (#631, the review's third row). The
           candidate list this offer walks is built for the PIER pass, and a pier that runs along the room's
           sight line is still an edge the eye reads and walks past. A SOLID line that runs alongside the
           march is a face receding the whole length of the room: it fills the frame, it puts its own
           ceiling in the band the roof mip reads coarse, and the doorway it carries is somewhere off to
           one side rather than ahead. That is the shape ABATOIR CORE took here - a constant-y rank in a
           room whose seat marches along x, 4.5 m from that seat, and `mip`'s near-band ceiling census in
           that sector's shipped frame went 29,204 px -> 42,070 px while its ceiling fan went 22 -> 34
           against an accepted look of <=24+4. So the wall asks the same floors the arrival pass already
           asks of a crossing line (`crossX = |vx| >= |vy|`, the axis the FRAME looks down, read off this
           room's own march instead of the spawn's): a candidate that runs along the march rather than
           across it dies here like any other rejection, the next position is asked, and a room whose only
           long line runs with the view keeps main's pier line. Nothing about the shape criterion changes -
           a wall you walk UP to and THROUGH is the shape #631 asks for, and a wall you walk ALONG is not.
           WHICH MARCH THAT MEASURES IS THE ROOM'S DEEPEST ONE, read off the set above, not off whichever
           single cell happened to win the old one-cell scan - the criterion is the room's axis, and the
           room has more than one view along it. */
        if (!roomMarches()) return deny('no march past PIER_NEAR in this room', 1);   // nobody marches here
        let deep = marches[0];
        for (const m of marches) if (m.d > deep.d) deep = m;  // the room's OWN axis: its longest march
        if (alongX !== (Math.abs(deep.vx) >= Math.abs(deep.vy)))
          return deny('a line along the march, not across it', 1);
        const span = alongX ? r.h : r.w;
        const want = gapAt(r, alongX, pos, inRoom, seatAng);
        /* THE LINE, BUILT TWICE: INSIDE the room, then (only if that came up too short to carry a doorway)
           at the ROOM'S OWN WIDTH. The first shape is main's - a rank that stops one cell short of each
           room wall, so the eye sees a wall floating in the bay with open floor past both its ends. The
           second runs the rank into the room's own enclosing walls at both ends, which is the shape the
           issue's criterion two describes: an opening with wall carrying on past it that does not stop, it
           MEETS the room. It is asked ONLY as a repair for a decline, never in place of a line main already
           accepts, so a room that already stands a doorway-wall keeps main's geometry cell for cell and a
           sector's arrival frame cannot move because of it; the one deal that changes here is a room whose
           crossing axis is too short to carry two cells of wall either side of an opening at main's inset,
           which is the decline RING TRANSPORT printed at this head (`fixtures`: "DECLINED here (a line too
           short to leave two cells of wall either side of an opening (8 candidate line(s), stage 3 of 6))").
           Everything the narrow line had to prove is asked of the wide one, the two cells at the room's own
           ends included: open floor, no band edge, no feature, no prop or lamp, shot lanes kept air. And
           the reachability proof below is what catches the one thing a wide line can do that a narrow one
           cannot - close the room's own end cell, which is where a link doorway lands, and strand the
           corridor behind it. That rejection is stage 6 and it is counted, not argued with. */
        const build = (full) => {
          const put = [], ks = [];
          let open = 0, hard = '';                          // reserved cells the wall has to leave as openings
          for (let k = full ? 0 : 1, ke = full ? span : span - 1; k < ke; k++) {
            const x = alongX ? pos : r.x + k, y = alongX ? r.y + k : pos;
            if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) { hard = 'a line off the room'; break; }
            const i = y * N + x;
            if (cell[i]) { hard = 'a cell of the line is already solid'; break; }
            if (fzTry[i] !== 0 && !bandOk) { hard = 'a cell of the line stands on a band edge'; break; }
            if (shotRun[i]) { open++; continue; }                   // stays air: the shot lane still flies
            let near = featTry[i] !== FEAT_NONE;
            for (let d = 0; d < 4 && !near; d++) {
              const j = (y + DIRY[d]) * N + x + DIRX[d];
              if (j >= 0 && j < N * N && featTry[j] !== FEAT_NONE) near = true;
            }
            if (near) { hard = 'a feature cell'; break; }
            if (occupied[i]) { hard = 'a prop, lamp or enemy already owns the cell'; break; }
            // the late offer runs after the fittings are hung: see `wfixCell` above (#631 rework)
            if (bandOk && wfixCell[i]) { hard = 'a wall-mounted fitting stands in the cell'; break; }
            put.push(i); ks.push(k);
          }
          return { put: put, ks: ks, open: open, hard: hard, full: full ? 1 : 0 };
        };
        let line = build(false);
        if (line.hard) return deny(line.hard, 2);
        const short = line.open > 2 ? 'more than two shot-run reservations'
          : 'a line too short to leave two cells of wall either side of an opening';
        if (line.open > 2 || line.put.length < 5) {
          const wide = build(true);                         // the room's own width, ends included
          if (!wide.hard && wide.open <= 2 && wide.put.length >= 5) line = wide;
          else return deny(short, 3);
        }
        const put = line.put, ks = line.ks;
        /* THE LINE HAS TO BE LONG ENOUGH TO CARRY TWO CELLS OF WALL ON EACH SIDE OF ITS OPENING (#631's
           criterion two, at the length term). Five cells is the arithmetic of that: two + opening + two. A
           shorter line is not a wall with a doorway in it however the opening is chosen, so it dies here
           rather than after a gap has been looked for in it. */

        /* WHICH CELL OF THE LINE IS THE OPENING. `gapAt` names the room centre (or, in the room you wake
           in, the cell the wake view reaches), and for a room the spawn is not in that is a cell chosen by
           geometry alone - the head before this one asked a candidate to show THAT cell and, when it could
           not, threw the whole line away. The room centre is now the FIRST cell asked to be the doorway
           and the rest of the line is asked in order of how near it sits to that centre, so the opening
           lands as close to where the room puts it as the room's own views allow instead of wherever the
           room happens to sit. A line with no cell any view shows is still a rejection. */
        /* TWO CELLS OF THE LINE'S OWN WALL ON EACH SIDE OF THE OPENING (#631, the product decision on the
           review). An opening with one cell of wall past it is the END of a wall - #403's shape wearing this
           issue's clothes - and the build was only PRINTING that fact. It is now asked before a cell can be
           the doorway at all: `jambs` counts the cells of THIS LINE on each side of the candidate, so cells
           the wall did not write (a shot-run reservation that stays air, a room wall beyond the line) cannot
           be counted as carrying on past it. The wall may reach FURTHER along the line to afford its jambs -
           every cell of the line is still offered, and the ordering below asks the cells nearest the one the
           room shows first - it may not buy them by writing fewer cells. `JAMB` is criterion two, not a
           tuned margin: 2 = "wall on both sides", 1 = the stub this clause exists to refuse.
           The sort gained a term, and it is the shape criterion and not a taste term: of two cells equally
           near the one the room shows, the one with the longer wall on its SHORTER side is asked first, so a
           candidate that only just clears the bar loses to one that clears it comfortably. No new draw, so
           still no prop, lamp, enemy or seat moves. */
        let gap = -1, jambMiss = 0;
        const jambs = (k) => { let l = 0, r = 0;
          for (const j of ks) { if (j < k) l++; else if (j > k) r++; }
          return l < r ? l : r; };
        const JAMB = 2;
        const order = ks.slice().sort((a, b) => Math.abs(a - want) - Math.abs(b - want) ||
          jambs(b) - jambs(a) || a - b);
        for (const k of order) {
          if (jambs(k) < JAMB) { jambMiss++; continue; }  // a wall END here is not a doorway in one
          if (doorSeen(alongX, pos, k, put, span)) { gap = k; break; }
        }
        if (gap < 0) return deny(jambMiss === order.length ? 'no cell of the line leaves two cells of wall on each side' : 'no cell of the line is on a screen this room gives', jambMiss === order.length ? 4 : 5);   // an unseen doorway is not a destination
        const gi = (alongX ? r.y + gap : pos) * N + (alongX ? pos : r.x + gap);
        const gp = put.indexOf(gi);
        if (gp >= 0) put.splice(gp, 1);    // the opening is the one cell of the line this wall does NOT write
        const start = ((P.y | 0) * N) + (P.x | 0);
        const was = bfsReach(cell, fzTry, N, start, vbTry, featTry);
        for (const i of put) cell[i] = cfgL.wall2;
        const now = bfsReach(cell, fzTry, N, start, vbTry, featTry);
        for (let i = 0; i < N * N; i++) {
          if (was[i] < 0 || now[i] >= 0 || cell[i] !== 0) continue;
          for (const i2 of put) cell[i2] = 0;                       // the wall would strand walkable floor
          return deny('the wall would strand walkable floor', 6);
        }
        placed += put.length; gotWall++;
        if (doorWalls) doorWalls.push({ room: ri, x: r.x, y: r.y, w: r.w, h: r.h, alongX: alongX ? 1 : 0, pos: pos, gap: gap, cells: put.length, full: line.full });
        return 1;
      };
      /* THE WALL YOU WALK UP TO AND THROUGH (#631, pm's decision of 2026-12-12).
         The two members above break a room from the INSIDE: a rank of piers, or a one-quantum tread, or a
         solid line with a gap in it, all standing within the room's own rect. In the room you wake IN the
         solid member is refused - it measured past the spawn exposure band at every depth and cladding tried
         (#644, #505) - and what the dealt frame shows instead is the room's own enclosing boundary with a
         cell of open floor in it where a link was cut. That opening IS the way onward, and it carries no
         edge: with nothing standing on either side of it the eye reads a wider room, not a doorway, and the
         first thing a player learns about a sector is that it is one open plan (#631's opening paragraph).

         So this member adds the edge and takes nothing away. Walk the dealt view out of the wake room: the
         FIRST cell beyond `SPAWN_CLEAR` (js/20_level.js:337) that lies outside the room's own rect sits on
         that rect's enclosing line, and if the view reaches it through air, that cell is the way out. Leave
         it open, and stand wall along that same line until TWO cells of it carry on each side of the opening
         - cells already solid count, air cells are spent only where the wall may spend them - then dress the
         two jambs with the shipping `frameGap` mount geometry so the pair reads as a doorway and not as two
         piers. Three things it refuses rather than does: a view that stops on a face BEFORE the boundary is
         the room's own interior structure (ABATOIR CORE's 3.58 m) and that sector is out by the rule, not by
         exception; an opening with no reachable air on the far side is a niche, not a way onward; and the
         keep-out is read off EVERY cell it writes, not off the opening alone, because a jamb one cell along
         the line can stand in the spawn disc while the opening itself does not. The stranding proof is the
         one a solid member needs and a pier does not - `bfsReach` from the seat before and after, rewound
         whole if any reachable open cell goes dark - because the enclosing line is where a LINK is cut, and
         sealing one is a navigation defect, not a look.

         It draws no RNG, so no roll, prop, lamp, light, enemy or seat moves. It runs in the wake room, once
         per generated sector; every other room, and every sector whose crossing is already wall or already
         carries wall past the opening, keeps main's grid cell for cell. */
      const boundaryDoor = (r) => {
        const vx = Math.cos(seatAng), vy = Math.sin(seatAng);
        let bx = -1, by = -1;
        for (let d = SPAWN_CLEAR; d <= SEAT_LOOK; d += 0.25) {
          const cx = Math.floor(P.x + vx * d), cy = Math.floor(P.y + vy * d);
          if (cx < 1 || cy < 1 || cx >= N - 1 || cy >= N - 1) break;
          if (cell[cy * N + cx]) break;                     // interior structure owns this view: no crossing
          if (cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h) continue;
          bx = cx; by = cy; break;                          // the first cell outside the room: its own line
        }
        if (bx < 0) return deny('the dealt view meets no enclosing line beyond the spawn keep-out', 1);
        const row = (by === r.y - 1 || by === r.y + r.h), col = (bx === r.x - 1 || bx === r.x + r.w);
        if (row === col) return deny('the dealt view leaves the room at a corner', 1);   // no line to carry it
        const alongX = col;                                 // the pass's convention: a constant-x line
        const pos = alongX ? bx : by, k0 = alongX ? by - r.y : bx - r.x, span = alongX ? r.h : r.w;
        const can = (x, y) => {
          if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) return false;
          const i = y * N + x;
          if (cell[i] || fzTry[i] !== 0 || shotRun[i] || occupied[i] || wfixCell[i]) return false;
          if (featTry[i] !== FEAT_NONE) return false;
          for (let d = 0; d < 4; d++) {
            const j = (y + DIRY[d]) * N + x + DIRX[d];
            if (j < 0 || j >= N * N || featTry[j] !== FEAT_NONE) return false;
          }
          return dist2(x + 0.5, y + 0.5, seat[0], seat[1]) >= SPAWN_CLEAR * SPAWN_CLEAR;
        };
        const put = [];
        for (let s = -1; s <= 1; s += 2) {
          let carry = 0;
          for (let step = 1; step <= 4 && carry < 2; step++) {
            const k = k0 + s * step;
            if (k < 0 || k >= span) return deny('the line stops before two cells past the opening', 3);
            const x = alongX ? pos : r.x + k, y = alongX ? r.y + k : pos;
            if (cell[y * N + x]) { carry++; continue; }     // the line already carries wall here
            if (!can(x, y)) return deny('a cell the wall may not spend stands in the line', 2);
            put.push(y * N + x); carry++;
          }
        }
        const start = ((P.y | 0) * N) + (P.x | 0);
        const was = bfsReach(cell, fzTry, N, start, vbTry, featTry);
        for (const i of put) cell[i] = cfgL.wall2;
        const now = bfsReach(cell, fzTry, N, start, vbTry, featTry);
        const unwind = (why, st) => {
          for (const i of put) cell[i] = 0;
          return deny(why, st);
        };
        for (let i = 0; i < N * N; i++) {
          if (was[i] < 0 || now[i] >= 0 || cell[i] !== 0) continue;
          return unwind('the jambs would strand walkable floor', 6);
        }
        const nx = alongX ? bx + (bx < r.x ? -1 : 1) : bx, ny = alongX ? by : by + (by < r.y ? -1 : 1);
        if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1 || cell[ny * N + nx] || now[ny * N + nx] < 0)
          return unwind('the opening leads nowhere walkable', 6);
        placed += put.length;
        if (doorWalls) doorWalls.push({ room: ri, x: r.x, y: r.y, w: r.w, h: r.h, alongX: alongX ? 1 : 0,
          pos: pos, gap: k0, cells: put.length, full: 1 });
        for (const d of (alongX ? [1, 3] : [0, 2])) {        // the shipping frameGap mount, on these two jambs
          const wx = bx + DIRX[d], wy = by + DIRY[d];
          if (wx < 1 || wy < 1 || wx >= N - 1 || wy >= N - 1) continue;
          if ((DECOR_GRID[wy * N + wx] || []).length) continue;   // a face another fixture owns
          const z0 = floorAt(bx + 0.5, by + 0.5), z1 = ceilAt(bx + 0.5, by + 0.5), sp = FIX_SPAN.DOOR;
          const hh = (z1 - z0) * sp[1] * 0.5;
          if (!(hh > 0.06)) continue;
          addWFix(WFIX.DOOR, wx, wy, DIRX[d] !== 0 ? 0 : 1, DIRX[d] !== 0 ? by + 0.5 : bx + 0.5,
            z0 + (z1 - z0) * sp[0], hh, 0.5, FIX_DEP.DOOR);
        }
        return 1;
      };
      const tryLine = (alongX, pos, phase, low) => {
        const span = alongX ? r.h : r.w;
        let got = 0;
        /* #631 A TREAD IS ONLY AN EDGE IF IT IS CONTINUOUS. A pier line is dashed on purpose - air past
           every column is what makes a rank of columns cheap to look at and cheap to walk past - but a
           one-quantum step with a gap in it is a lip, not a break, and the frame the player wakes in read
           as one open bay. So a `low` line walks EVERY cell of the line and a full-height line keeps
           main's stride of two. This changes no dice and no candidate: the same line, the same phase, the
           same room; only the cells the write covers.
           The reachability belt for this branch is the `bfsReach` pair at the end of the loop: a tread is
           authored HEIGHT, so unwinding it means putting the quanta back, not clearing a cell. */
        const seat0 = ((P.y | 0) * N) + (P.x | 0);
        const wasReach = low ? bfsReach(cell, fzTry, N, seat0, vbTry, featTry) : null;
        const wrote = [], wroteCell = [];
        /* WHICH CELL OF A LOW LINE IS THE OPENING (#631, the half of the issue the tread could not pay).
           A one-quantum break is air over a step, so it has no jamb FACE: `frameGap` looks for a gap between
           two SOLID cells and in a low line it never finds one, which is why every arrival room kept showing
           a lip in the deck where the issue asks for a doorway you walk through. Standing the two cells that
           FLANK the line's opening is the cheap member - two columns, not a rank - and the opening stays air
           at its own floor so the frame has jambs to sit on.
           THE CHOICE COMES BEFORE THE WRITE, and that order is the whole reason this carrier places where the
           last three cycles could not make it. `ringOpen` - the stranding proof a column needs - demands
           every neighbour be floor AT THE DATUM. Stand the line first and the two cells flanking the gap are
           the treads that same loop has just raised by a quantum, so the member poisons the proof of its own
           jambs and the choice reads `doorK = -1` in six candidates over four sectors. Proving them against
           the grid as it was BEFORE this pass touches it is both correct (it is the grid `bfsReach` below is
           compared against) and the only version of the question that has an answer.
           The opening is asked for in the same order `tryWall` asks: nearest first to the cell `gapAt` names
           - the one the wake view reaches in the room you wake in, the room's centre elsewhere - so this
           moves no dice and relocates no prop, lamp, enemy or seat. Cells the pass may not spend (a shot
           run, a feature's approach, an authored height, a prop, a wall) are refused here exactly as the
           loop refuses them further down, and the two jambs additionally need `ringOpen`, because unlike a
           tread a jamb DELETES a walkable cell. */
        let doorK = -1;
        if (low) {
          const spendable = (x, y, needRing) => {
            if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) return false;
            const j = y * N + x;
            if (cell[j] || fzTry[j] !== 0 || shotRun[j] || occupied[j] || featTry[j] !== FEAT_NONE) return false;
            for (let d = 0; d < 4; d++) {
              const j2 = (y + DIRY[d]) * N + x + DIRX[d];
              if (j2 >= 0 && j2 < N * N && featTry[j2] !== FEAT_NONE) return false;
            }
            return !needRing || ringOpen(x, y);
          };
          const want0 = gapAt(r, alongX, pos, inRoom, seatAng);
          const ks = [];
          for (let k = 1; k < span - 2; k++) ks.push(k);
          ks.sort((a, b) => Math.abs(a - want0) - Math.abs(b - want0) || a - b);
          for (const k of ks) {
            const gx = alongX ? pos : r.x + k, gy = alongX ? r.y + k : pos;
            if (!spendable(gx, gy, 0)) continue;                    // the opening is air the pass may spend
            const jx = alongX ? pos : r.x + k - 1, jy = alongX ? r.y + k - 1 : pos;
            const kx = alongX ? pos : r.x + k + 1, ky = alongX ? r.y + k + 1 : pos;
            if (!spendable(jx, jy, 1) || !spendable(kx, ky, 1)) continue;   // wall must carry past on BOTH sides
            doorK = k; break;
          }
        }
        for (let k = phase; k < span - 1; k += low ? 1 : 2) {
          const x = alongX ? pos : r.x + k, y = alongX ? r.y + k : pos;
          if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) continue;
          const i = y * N + x;
          if (cell[i]) continue;
          /* A TREAD MAY STAND ON AUTHORED DECK (#631, product decision 1). `fzTry[i] !== 0` used to refuse
             every off-datum cell to this pass, which is the right rule for a COLUMN - a hole in a band is a
             hole in a band - but a tread is a one-quantum raise of the floor that is already there, so the
             only thing it can do to an authored deck is step it, and that is exactly what `treadOk` and the
             `bfsReach` pair below prove cannot strand a neighbour. Refusing it was what made the arrival
             room's break stop after three cells on a 9-cell line: the room's own march crosses its band
             deck, and a tread that dies halfway across is a nib, not an edge. Full-height piers keep the
             datum rule unchanged (`ringOpen` still demands `fzTry` at the datum): they DELETE a cell, and a
             deleted cell inside a band is a void with a lip. */
          if (fzTry[i] !== 0 && !low) continue;
          if (shotRun[i]) continue;
          // A tread, a ladder shaft, a pit lip or a rail is not structure's to spend - and neither is the
          // cell in front of it, which is the approach the climb is authored from (V19 walks four steps
          // from a datum cell, so blocking that cell loses the row even though the stair still exists).
          let near = featTry[i] !== FEAT_NONE;
          for (let d = 0; d < 4 && !near; d++) {
            const j = (y + DIRY[d]) * N + x + DIRX[d];
            if (j >= 0 && j < N * N && featTry[j] !== FEAT_NONE) near = true;
          }
          if (near) continue;
          if (occupied[i]) continue;
          /* A TREAD AND A COLUMN ARE PROVED APART, because they strand apart: a column deletes a cell, a
             tread moves one. `treadOk` is that proof and it is the only difference between the two
             branches of this loop - see the clause above it. */
          /* The four cells of the doorway are proved by the choice above, not again here: a jamb is a SOLID
             neighbour by definition so `treadOk` would refuse the tread standing beside it, and the two cells
             outside the jambs keep the tread line continuous up to the doorway - that continuity is the
             `bfsReach` pair's job to catch if it strands anything, same as every other cell of this line. */
          const isJamb = low && doorK >= 0 && (k === doorK - 1 || k === doorK + 1);
          const isGap = low && doorK >= 0 && k === doorK;
          const byJamb = low && doorK >= 0 && (k === doorK - 2 || k === doorK + 2);
          if (!(isJamb || isGap || byJamb || (low ? treadOk(x, y) : ringOpen(x, y)))) continue;
          /* THE PIER WEARS THE ROOM'S MINORITY FACE, NOT ITS PRIMARY ONE. #369's family rule is that a
             surface standing in the SAME cladding as the wall behind it does not read as a surface, which is
             why `pickWallTex` deals a room's faces 78% `cfgL.wall` / 22% `cfgL.wall2`. A pier written
             `cell[i] = cfgL.wall` was the worst exception available to that rule: the one object this pass
             adds to a room, wearing the family 78% of the faces around it already wear - maximum mass, no
             edge. So a column wears `wall2` now, and read off the level table that family is never the
             level's deck (STONE/CONCRETE, METAL/GRATE, FLESH/TECH2), so a pier never reads as a slab of
             floor stood up. #416 measured 3.8x of albedo across families, so this is also the only lever on
             this pass that takes lumas out of a column without taking the column out of the room.
             A CONSTANT, not a pick: `pickWallTex` draws Math.random and this pass draws none, and drawing
             one here would re-deal every downstream dice and re-key every frame in the table.
             WHAT IT BUYS, measured by `tools/ci/assert.js exposure` on the COMPOSITED first frame at each
             sector's spawn seat, this clause against the clean head in the same harness: 73 / 74 / 77.1 /
             59 lumas against 73 / 75.1 / 78.6 / 59 - about one luma and a half on the two sectors a line
             reaches. The raster-layer view.js measures is better (RING's spawn frame -4 on both its mean
             and its centre half), but that is not the number the gate reads. On its own this does NOT bring
             #505's 35-75 spawn band back inside; that is stated on the PR, not fixed by moving the band. */
          /* IN THE ROOM YOU WAKE IN THE BREAK IS LOW, NOT FULL-HEIGHT (#644's product decision).
             A full-height rank in the arrival frame put a bright face into the first frame the player
             ever sees and pushed that frame over #505's 35-75 spawn band at every count, distance and
             ordering tried - eleven seeded `exposure` trees say the arrival frame cannot take a new
             full-height surface. So the arrival room's break is the SAME LINE RULE wearing a different
             object: the floor under the line goes up ONE QUANTUM and the cell stays AIR.
             One quantum, not one unit: the crossing rule is a one-quantum step (`bfsReach`,
             js/20_level.js:423, and `linkBoundaries` below), and `BAND_UP` is FOUR quanta, so a
             unit-high band would be a wall you walk into unless a stair serves it. At one quantum the
             cell is auto-stepped (#100), `linkBoundaries` still sets `steps` because ANY nonzero dq is
             a face to draw (#517), so the row draws a riser and a floor-toned top and you walk over it.
             The eye sees PAST and OVER it: the room reads as two bays in the first frame without a face
             standing in it, which is both of #631's claims and #505's band at once.
             Authored height, so this still runs after `authorVolume`, still reserves datum/stair/
             feature/shot-run cells, and still needs the `linkBoundaries()` after it (AGENTS.md). */
          /* THE ARRIVAL BREAK STAYS LOW, AND THAT IS A REAL COST (#631, stated not hidden). The doorway
             this line names could be FRAMED - `frameGap` paints a jamb frame on a gap between two piers -
             but a gap in a LOW line has no jamb FACE, because a one-quantum tread is air with a riser, so
             the frame had nothing to sit on and the arrival room showed a lip in the deck where the issue
             asks for an opening you walk through. Standing the two flanking cells as real wall fixes that,
             and it was measured: ARCHIVE's arrival room then deals COL at 14,13 and 16,13 with a real gap
             at 15,13, and its arrival frame changes to the pixel. It also converts authored HEIGHT into
             CELLS, which is exactly what `flatparity`'s two flat senses hash - they flatten `MAP.fz` away,
             so a tread is invisible in them and a wall column is not. That re-keys two recorded reference
             bytes (L0 PARITY + L0 LOCK), and re-recording a reference is a gate input this cycle was not
             authorised to touch, so the doorway is NOT shipped here: the arrival room keeps main's low
             break, and the standing-jamb half is left as the next step WITH its measurement, rather than
             landed by editing a reference table behind the gate. Everything below this clause still runs:
             the line is now asked for at the depth the shallow room actually has, so the break lands INSIDE
             the frame instead of beside it, which is the half of #631 that does not need a new byte. */
          /* WHAT THIS WRITES IN THE ARRIVAL ROOM, AND WHAT IT DOES NOT (#631). In a `low` line the `else`
             never runs, so an arrival room gains NO wall cell: the break stays the one-quantum tread the
             clause above authors, which is main's shipped behaviour word for word. That is why all four
             arrival renders off this head are byte-identical to main and why `fixtures` still reads
             `DOOR on a continuing passage 0` in every sector - `frameGap` has no jamb FACE to paint on, so
             the doorway the issue asks for is not delivered here. What DID change at this call site is
             WHICH cell `i` is: the line asks for its gap at the depth the arrival view actually reaches
             (`gapIndex`), so in a room too shallow to be crossed the break lands inside the first frame
             instead of beside it. Standing the two cells that flank that gap is the NEXT step and was
             measured before being left out - at every depth, cladding and orientation tried it costs the
             ABATOIR CORE arrival frame five lumas and puts L2's spawn median at 76.0, outside #505's 35-75
             band (figures on #631); it also converts authored HEIGHT into CELLS, which `flatparity`'s flat
             senses cannot see in a tread and do see in a column, so it would re-key the L0 PARITY and L0
             LOCK references. No reference is re-recorded by this head because no byte moves. */
          if (isGap) continue;                     // the opening stays air, at the floor it already has
          if (isJamb) { cell[i] = cfgL.wall2; wroteCell.push(i); }
          else if (low) { fzTry[i] = fzTry[i] + 1; wrote.push(i); }
          else cell[i] = cfgL.wall2;
          placed++; got++;
        }
        /* THE PROOF THE PREDICATE CANNOT DO ALONE, #631 again, and it is the one the wall path already
           runs (`bfsReach` before, `bfsReach` after, rewind if a walkable cell went dark). Standing the
           whole line at once is a bigger change to the graph than standing one cell, so the run is proved
           as a run: if the continuous step would strand any cell that was reachable from the seat before
           it was authored, the quanta go back and this candidate is refused like any other. `placed` is
           given back with them, because `placed` is what says a `linkBoundaries()` is owed. */
        if (low && (wrote.length || wroteCell.length)) {
          const nowReach = bfsReach(cell, fzTry, N, seat0, vbTry, featTry);
          for (let c = 0; c < N * N; c++) {
            if (wasReach[c] < 0 || nowReach[c] >= 0 || cell[c] !== 0) continue;
            for (const w of wrote) fzTry[w] = 0;
            for (const w of wroteCell) cell[w] = 0;
            placed -= wrote.length + wroteCell.length;
            got -= wrote.length + wroteCell.length;
            return 0;
          }
        }
        return got;
      };
      const cands = [];
      const inRoom = P.x >= r.x && P.x < r.x + r.w && P.y >= r.y && P.y < r.y + r.h;
      const seen = (crossX, pos) => { for (const c of cands) if (c[0] === crossX && c[1] === pos) return true; return false; };
      /* THE ARRIVAL ROOM IS PLACED FROM THE EYE, NOT FROM THE ROOM. The 0.6 rule puts the line where the
         room's geometry says, which in the room you WAKE in is usually out of the frame: the four derived
         seats (js/20_level.js seatFacing) read 2.304 / 0.838 / 0.600 rad on the three dealt sectors, all
         of them with the seat near the room's CENTRE, so a line at 0.6 of the longer axis stood to one
         side of a diagonal view and the first thing the player sees was still an empty box - #644's
         eyeball pass found the bay break in one arrival frame of four. Here the axis comes from the same
         `seatAng` the rasterizer walks and the line stands PIER_VIEW cells DOWN THE VIEW, so it crosses
         the frame instead of running along it. Three floors on it, all measured:

         - PIER_NEAR of air, because a column two cells off the camera is a brick face filling the frame,
           not an edge you walk past: that is what `node tools/view.js exposure` caught at the first
           attempt (spawn-seat means +18/+12/+20 over the record). Clamped rooms give 3-4 cells.
         - the GAP, not the pier, on the seat's own perpendicular line, by choosing the phase from the
           seat rather than from the room index: the centre of the view always looks THROUGH the line at
           the room beyond it, which is the half of the issue that says "an opening you see yourself
           walking through". It also keeps the bright face out of the middle of the frame.
         - FORWARD, down the way the frame looks. The first version fell back to `sc - sgn * PIER_NEAR`
           when the room was too shallow ahead, and #644's review read what that ships: L0's spawn room
           got its one column 3.2 m away at -161.6 deg, behind the eye, so the arrival frame still opened
           on the empty box this pass exists to close. A room too shallow forward is handed to the sweep
           below, which puts the line where the room has room; nothing is ever stood at the player's back
           and called a win. */
      if (inRoom) {
        const vx = Math.cos(seatAng), vy = Math.sin(seatAng);
        const crossX = Math.abs(vx) >= Math.abs(vy);       // the axis the FRAME looks down; the line crosses it
        const lo = crossX ? loX : loY, hi = crossX ? hiX : hiY;
        const sc = (crossX ? P.x : P.y) | 0;               // the seat's cell on that axis
        const sgn = (crossX ? vx : vy) >= 0 ? 1 : -1;
        /* WHERE THE LINE STANDS IS THE RAY'S, NOT THE AXIS'S. `sc + sgn * d` measures d cells along the
           axis the line crosses, which is only the same thing as d cells DOWN THE VIEW when the view runs
           along that axis. The four derived seats read 2.304 / 0.838 / 0.600 rad, so they all look at
           roughly 45 deg, where `d` along x is d / 0.707 of travel: L0's arrival room took d=4 as column
           13, and the ray at column 13 is 6.3 m along the view, at a row the room does not have - so the
           candidate died on the room's own bounds, the sweep took over, and the shipped arrival frame is
           still the empty box. Taking the position from the ray point itself costs one multiply and makes
           the candidate the cell the frame is actually looking at.
           The PHASE follows the same point. `1 + (ks & 1)` put the gap at the seat's own row, which is the
           row the eye starts in, not the row the view arrives at; the gap has to sit where the ray crosses
           the line, because the gap is the place you can walk and the claim being made is that the frame
           shows one. Piers stand at r.y + phase + 2k, so a crossing cell is a gap when phase and its index
           differ in parity. */
        /* THE DEPTHS, IN ORDER, MEASURED AS RAY TRAVEL. Four, five, six cells down the view, then THREE -
           and the three is the whole of the shallow-room half of this issue. ARCHIVE SUBLEVEL's arrival
           room is 9x8 with the derived seat in its middle, facing out along 2.304 rad, so along that view
           the room runs out 3.4 cells ahead: no row inside the room exists at four cells of travel, the
           crossing candidates all died on the room's own bounds, and the sweep handed the room to the
           along-view fallback - which stands a run BESIDE the view, and left the first frame the player
           ever sees exactly the empty box #631 was filed about. An earlier pass measured that and called
           it geometry, not a missed candidate. It is a missed candidate: the depth was never asked for.
           What the near rule was really doing: `Math.abs(pos2 - sc) < PIER_NEAR` measures the floor along
           the axis the line crosses, and PIER_NEAR is a DISTANCE FROM THE EYE. At 45 deg the two disagree
           by 1/sin(ang): a row three cells of TRAVEL ahead sits two cells along y, so the axis test threw
           away the one candidate that fits a shallow room, while accepting an axial room's row at three
           cells of travel. `d >= PIER_NEAR` is the same promise, measured the way it is stated, and it
           costs nothing when the view is axial because then d IS the axis distance. */
        for (let di = 0; di < 4; di++) {
          const d = di === 3 ? PIER_NEAR : PIER_VIEW + di;  // 4, 5, 6, then 3 cells DOWN THE VIEW
          if (d < PIER_NEAR) continue;
          const rx = P.x + vx * d, ry = P.y + vy * d;
          const pos2 = Math.floor(crossX ? rx : ry);        // the line stands at the depth the view is at
          const along = Math.floor(crossX ? ry : rx);       // and this is the cell the view looks through
          const kc = along - (crossX ? r.y : r.x);
          if (pos2 < lo || pos2 > hi || seen(crossX, pos2)) continue;
          cands.push([crossX, pos2, (kc + 1) & 1]);
        }
        /* THE ROOM'S OWN DEEPEST VIEW AS A SECOND EYE (#631, product decision 1's other half). The seat's
           bearing is ONE view of the room, and in the arrival room it is usually a shallow one: ARCHIVE
           ends 2.4 cells ahead of its dealt seat, so all four crossing depths above die on the room's own
           bounds and the room is handed to the along-view fallback, which stands a run BESIDE the view.
           `roomMarches()` already builds the set of views this room actually gives - the deepest clear
           march in each of twelve bearings, from whichever open cell reaches furthest along it, the same
           longest-sight-line rule `tools/view.js` derives its own scene camera from. Ask the SAME crossing
           question of each of them, DEEPEST FIRST (ordering these anything else was measured inert: a
           1-cell nib from a shallow bearing displaces a line main already stands), at the same four depths.
           A room whose seat crossing already stands is untouched, because the seat candidates are tried
           first; this set only takes over where the seat had nothing to offer. No RNG draw, so no prop,
           lamp, enemy or seat moves. */
        if (roomMarches()) {
          const ms = marches.slice().sort((a, b) => b.d - a.d || a.x - b.x || a.y - b.y);
          for (const m of ms) {
            const mx = Math.abs(m.vx) >= Math.abs(m.vy);      // the axis THAT view looks down
            const mlo = mx ? loX : loY, mhi = mx ? hiX : hiY;
            for (let di = 0; di < 4; di++) {
              const d = di === 3 ? PIER_NEAR : PIER_VIEW + di;  // 4, 5, 6, then 3 cells DOWN THAT MARCH
              const rx = m.x + m.vx * d, ry = m.y + m.vy * d;
              const pos2 = Math.floor(mx ? rx : ry);
              const along = Math.floor(mx ? ry : rx);
              const kc = along - (mx ? r.y : r.x);
              if (pos2 < mlo || pos2 > mhi || seen(mx, pos2)) continue;
              if (Math.abs(pos2 - (mx ? (P.x | 0) : (P.y | 0))) < PIER_NEAR) continue;   // V_A guard
              cands.push([mx, pos2, (kc + 1) & 1]);
            }
          }
        }
        /* A ROOM TOO SHALLOW TO BE CROSSED IS BROKEN ALONG THE VIEW INSTEAD. A 9x8 room with the seat in
           its middle ends 4-5 cells along a 45 deg view, so no line crossing that view fits inside it at
           all - that is geometry, not a missed candidate, and the sweep would then stand a rank in the
           room's north half where the frame never goes. A run of columns standing ALONG the view, two or
           three cells off it, still breaks one bay into two and still gives the eye an edge to walk past. */
        const perp = (crossX ? (P.y | 0) : (P.x | 0));
        const plo = crossX ? loY : loX, phi = crossX ? hiY : hiX;
        for (let off = PIER_NEAR; off <= PIER_NEAR + 2; off++) for (let s = 0; s < 2; s++) {
          const pos2 = perp + (s ? off : -off);
          if (pos2 < plo || pos2 > phi || seen(!crossX, pos2)) continue;
          // PHASE STILL FROM THE ROOM'S ORDINAL, unlike the crossing push above. Inert while the arrival
          // break is a tread (no jamb face to frame); once the jambs stand, a gap `gapIndex` prefers can
          // share a pier's parity and `frameGap` settles one cell aside - owe this term a `gapIndex` read.
          cands.push([!crossX, pos2, 1 + (ri & 1)]);
        }
      }
      const sweep = (crossX) => {
        const lo = crossX ? loX : loY, hi = crossX ? hiX : hiY, len = crossX ? r.w : r.h;
        let base = (crossX ? r.x : r.y) + Math.max(1, Math.round(len * 0.6));   // main's own rule
        if (base === (crossX ? r.cx : r.cy)) base--;        // keep the line off the row the seats sit on
        if (base < lo) base = lo; else if (base > hi) base = hi;
        /* In the room you wake in, a position the view points TOWARDS beats one it points away from,
           whatever the 0.6 rule prefers: the claim being made is that the break is in the arrival frame,
           not merely in the room. `fwd` is the sign the view has on the axis the line crosses. And the
           PIER_NEAR floor applies to EVERY position in this room, not only to the eye-derived ones
           above: a column one cell off the camera is a brick face filling the frame, which is what
           `exposure` caught when the sweep first ran - L0's flat frame mean +50 lumas, its spawn camera
           two cells from a new face. */
        const fwd = inRoom ? ((crossX ? Math.cos(seatAng) : Math.sin(seatAng)) >= 0 ? 1 : -1) : 0;
        const ec = inRoom ? (crossX ? (P.x | 0) : (P.y | 0)) : 0;
        const order = [];
        for (let pos = lo; pos <= hi; pos++)
          if (!(inRoom && Math.abs(pos - ec) < PIER_NEAR)) order.push(pos);
        order.sort((a, b) => ((fwd && (a - ec) * fwd < 0) - (fwd && (b - ec) * fwd < 0)) ||
          Math.abs(a - base) - Math.abs(b - base) || a - b);
        for (const pos of order) if (!seen(crossX, pos)) cands.push([crossX, pos, 1 + (ri & 1)]);
      };
      sweep(r.w >= r.h);                                   // across the LONGER view first
      if (r.w !== r.h) sweep(r.w < r.h);
      /* WHICH ROOMS ARE OFFERED THE WALL (#631, measured placement). The arrival room is NOT offered one
         at this head, and that is a measurement, not an omission: standing a solid rank in the room the
         player wakes in put a face 3-5 m from the spawn camera and moved ARCHIVE's flattened PARITY/LOCK
         frames by +16 lumas and its `exposure` spawn pair 71/63 -> 78/66 at main 167a2eb, which is the
         cost the product decision named as the stop condition for this shape. The claim survives without
         the arrival frame paying for it: ONE room per generated sector - the first dealt room after the
         wake room that can hold the line - gets a doorway in a wall that carries on past it on both
         sides, which is the shape criterion two asks a player to see, and the wake room keeps the
         one-quantum break main already deals there (a way onward you can see over and walk through, not a
         new bright face in the first frame). Only CROSSING candidates are offered, same as the arrival
         pass: an along-view wall would be a long face beside the eye and would say nothing about where to
         go. Every other room keeps main's pier line exactly. */
      /* THE OPENING IN THE WALL THE SEAT IS LOOKING AT (#631, pm's decision of 2026-12-12). The wall member
         above stands a rank INSIDE a room the player is not in, because a rank in the wake room measured
         past the spawn exposure band (#644, #505). That left the arrival room exactly as the issue describes
         it: the way onward is THERE - the dealt sight line walks straight out of the room through a cell of
         the room's own enclosing boundary - and because that cell carries no wall on either side of it, the
         eye reads a wider room, not a doorway, and names no place to go. The gap is edgeless, so it is not
         read as an opening.

         This is the additive half of that shape and nothing else: take the FIRST crossing of the wake room's
         own enclosing line that lies beyond `SPAWN_CLEAR` (js/20_level.js:337) and, if the view reaches it
         through air, leave it open and stand wall along that same line until TWO cells carry past it on each
         side, then dress the gap with the shipping `frameGap` mount so it reads as a jamb pair and not two
         piers. Where the seat's ray stops on a face before it reaches the boundary - interior structure,
         which is ABATOIR CORE at 3.58 m - there is no crossing to frame and the sector is out by the rule.
         Everything else it must survive is a rejection, never a skip: the same reservations the wall member
         honours (a shot-run lane, a feature's approach, a prop/lamp/body, a wall fitting, authored height),
         plus two proofs. The first is the keep-out read of EVERY cell it writes, not of the opening alone -
         a jamb one cell along the line can sit inside the disc while the opening itself does not. The second
         is the one a solid member needs and a pier does not: `bfsReach` from the seat before and after, and
         any reachable open cell that goes dark unwrites the whole line, because the boundary line is where a
         LINK is cut and sealing one is a navigation defect, not a look. No RNG draw, so no prop, lamp, enemy
         or seat moves; one opening per generated sector, in its wake room; and every room that is not the
         wake room, and every sector whose crossing is already wall, keeps main's grid cell for cell. */
      if (inRoom && !wakeWall) wakeWall = boundaryDoor(r);
      let gotHere = 0;
      if (!inRoom && !levelWall)
        for (const c of cands) if (tryWall(c[0], c[1])) { frameGap(r, c[0], c[1], inRoom, seatAng); gotWall = 1; levelWall = 1; gotHere = 1; break; }
      if (!gotWall)
        for (const c of cands) if (tryLine(c[0], c[1], c[2], inRoom)) { frameGap(r, c[0], c[1], inRoom, seatAng); gotHere = 1; break; }
      /* A ROOM THIS PASS STOOD NOTHING IN IS STILL ONE OPEN PLAN (#631's third criterion: "every room's
         open plan is broken at least once inside the room's own bounds by something with a visible edge").
         A census of the dealt grid at main says which rooms those are: on the shipped seed three of
         ARCHIVE's nine rooms, three of RING's six and two of ABATOIR's seven stand no interior structure at
         all - their candidate lines all died at `ringOpen`, which needs every neighbour of a column to be
         floor AT THE DATUM, and a dealt room's own band edge crossing the line puts an off-datum cell in
         every one of its positions. Those rooms are exactly the frames #631 describes: a clear sight from
         one wall to the other with only props in it.

         So the SAME candidate list is asked a second time for the CHEAP member: the one-quantum tread the
         wake room already wears. That member is not a smaller favouritism, it is a different proof - a
         tread removes no cell, it moves one floor up by one quantum, so it is spendable on the off-datum
         deck `ringOpen` refuses (`treadOk` plus the `bfsReach` pair inside `tryLine` are that proof, and
         product decision 1 on this issue authorised spending authored deck that way). One quantum is a
         face to draw (`linkBoundaries` sets `steps` for any nonzero dq, #517) and an automatic step
         (#100), so the room gains an edge the eye can walk past and a lip the player walks over - and it
         gains no new bright WALL face, which is the cost that stopped full-height ranks in this pass
         (#505's spawn band). Raising a room's own band deck by one quantum cannot turn a step into a
         cliff either: `treadOk` refuses any neighbour whose existing crossing would be lost.

         Nothing here moves a room that already stands structure: `gotHere` is set by both members above,
         so this clause runs only in a room the pass would otherwise leave untouched. It draws no RNG, so
         no prop, lamp, enemy or seat moves.

         SCOPE THIS SENTENCE BEFORE READING THE CLAUSE BELOW IT. THE TREAD adds no CELL - it moves one floor
         up by one quantum and writes no `cell`, and the FLAT senses of `flatparity` flatten `fz`, so a tread
         alone leaves those two hashes at the recorded bytes (that is what the tread pass measured). THE
         WALL OFFERED BELOW IS NOT THAT MEMBER: a rank writes `cell` where open floor was, and flattening
         does not remove a cell, it removes a BAND. So where this pass stands a wall, `flatparity`'s PARITY
         and LOCK senses re-key and their frame means move by tenths, while DEALT - the level as DEALT, at a
         seat chosen from the grid - holds all four bytes, and the row's delivered-light sums are unmoved,
         which is the census that says no lamp, no seat and no deal moved underneath the new face." */
      /* A ROOM THE CHEAP MEMBER ALSO FAILED IN ASKS THE WALL, ON DECK THE PIER WAS REFUSED (#631's third
         criterion, and the room census that names it). A census of the dealt grid at this head says three
         rooms on the shipped seed stand NOTHING - ARCHIVE 6x8 at 2,4, RING TRANSPORT 7x5 at 17,16, ABATOIR
         CORE 8x5 at 3,9 - and every one of their candidate lines dies because the room's own band edge
         crosses it: an off-datum cell sits in the line, which `ringOpen` and `build` both refuse. That
         refusal is correct for a hole in a deck and wrong for a wall ON one, so this is the one place
         `tryWall` is offered with `bandOk`. The room's open plan is then broken by a face with an opening
         in it instead of by nothing at all, which is the difference between "an empty box" and a room with
         a way onward in it - the exact complaint in the issue.

         WHICH ORDER, AND WHY THE TREAD GOES FIRST (#631 rework, measured). The census that named those
         three rooms counted CELLS WRITTEN, and a tread writes no cell - it moves one floor up by one
         quantum. Read against `cell`, a room wearing a tread is indistinguishable from a room wearing
         nothing, and the truth on the shipped seed is that those rooms already wear their one-quantum
         break: `bands` finds 179 of 300 columns at 3.5 m crossing a walk lip in RING TRANSPORT where the
         wall-first ordering finds 0 of 300, because a rank asked FIRST does not fill an empty room, it
         REPLACES the lip the player steps over with a face in front of it. Nothing drawn where something
         was is a failure, not a debt to re-record. So the tread is dealt first, exactly as main deals it,
         and the wall is then asked as the room's SECOND member - on a candidate the tread did not raise,
         because a rank standing in its own tread's cells buries the one edge that row measures. A room
         that can hold both gets both: the step you walk over and the wall with an opening in you walk
         through. A room that holds only the tread keeps exactly main's geometry, which is why every
         `fz`-only lock - `heights`, `bands`' seam frames and `exposure`'s seeded medians - is read again
         below rather than assumed. It is NOT offered in the room the player wakes in: a solid rank there is
         a bright face 3-5 m from the spawn camera, the measured cost that keeps the wake room on its
         one-quantum break (#644, #505). No RNG draw, so no prop, lamp, enemy or seat moves, and `bfsReach`
         before/after inside `tryWall` is the stranding proof. One more proof belongs to this offer alone:
         the fitting cells marked below. A sconce is `stat: 1`, so `occupied` deliberately does not carry it
         and a rank asked this late can stand a lamp inside rock; `wfixCell` is the refusal main's earlier
         wall offer never needed, because it runs before the fittings are hung." */
      if (!gotHere && !inRoom) {
        let treadAx = -1, treadPos = -1;
        for (const c of cands) if (tryLine(c[0], c[1], c[2], 1)) { gotHere = 1; treadAx = c[0]; treadPos = c[1]; break; }
        /* The rank, and WHERE it may stand relative to the lip the tread just raised (#631 rework). A
           crossing wall hides everything behind it along the view, so a rank asked at a line NEARER the
           room's march than the lip deletes that lip from the frame without deleting it from the grid -
           which is exactly the `bands` failure this rework is about: 0 of 300 columns cross a walk lip at
           3.5 m in RING TRANSPORT where main finds 179. So where a tread was just dealt, the wall is
           offered only on a crossing the room's own deepest march reaches AFTER it - you step up over the
           lip and then through the doorway, and both members stay on screen. A room whose lip runs along
           the march is not offered a rank at all: a crossing anywhere hides some of that lip, and a member
           that costs an existing one is not the increment this issue asks for. Where no tread could be
           dealt the offer is unchanged, because there is nothing there to hide. */
        if (treadPos < 0) {
          for (const c of cands) if (tryWall(c[0], c[1], 1)) { frameGap(r, c[0], c[1], inRoom, seatAng); gotHere = 1; break; }
        } else if (roomMarches() && marches.length) {
          let deep = marches[0];
          for (const m of marches) if (m.d > deep.d) deep = m;
          const along = Math.abs(deep.vx) >= Math.abs(deep.vy);
          const sgn = (along ? deep.vx : deep.vy) >= 0 ? 1 : -1;
          if (along === !!treadAx)
            for (const c of cands) {
              if (!!c[0] !== treadAx || (c[1] - treadPos) * sgn <= 0) continue;    // not in front of the lip
              if (tryWall(c[0], c[1], 1)) { frameGap(r, c[0], c[1], inRoom, seatAng); gotHere = 1; break; }
            }
        }
      }
    }
    /* #631 THE DECLINE IS NAMED, NOT IMPLIED. If this sector ran the pass and stands no doorway-wall, the
       rejection that killed the most candidates is what a reviewer has to see: "it keeps main's pier line" is
       equally true when the geometry never offered a line long enough to carry two cells of wall either side
       of an opening and when every line it offered was refused for stranding floor, and those are different
       next moves. The busiest reason wins; it reports a tally, it decides nothing. */
    if (!levelWall) {
      let bestWhy = '', bestN = 0, bestS = -1;
      for (const w in decl) if (decl[w].s > bestS || (decl[w].s === bestS && decl[w].n > bestN)) {
        bestS = decl[w].s; bestN = decl[w].n; bestWhy = w;
      }
      doorDecline = bestN ? bestWhy + ' (' + bestN + ' candidate line(s), stage ' + bestS + ' of 6)'
        : 'no candidate line was ever offered';
    }
    // The grid changed, so the derived bits change with it (AGENTS.md): VB_BLOCK is read from the
    // neighbour grid, and a pier is a new neighbour of four cells.
    }                                        // end levelWall scope (#631)
    if (placed) linkBoundaries();
    placeArchiveRoll0Rescue(cfgL, seat);
    /* #400: and the new cells are walls, so they get furnished here - nowhere else can reach them, see
       furnishFreeFaces. It writes DECOR only, so it cannot move a boundary, a light or a roll. */
    if (placed) furnishFreeFaces(cfgL);

    /* #834 THE CLIMB QUESTION, ASKED LAST - AFTER THE GRID IS THE GRID.
       `bodyOk` already refuses a climb cell at the pick, and it holds for every fixture whose cell never
       changes. It cannot hold for a fixture whose CELL CHANGES UNDER IT: the give-back (#709) and the
       pier / arrival-break pass (#631) both write `MAP.fz` and call `linkBoundaries()` long after the prop
       loops, and a boundary that was EK_ROOM when the footprint was dealt becomes EK_STEP when the deck
       under it is handed back or a tread is authored beside it. The census blamed those on "the prop
       pool" by elimination - L0's barrel 22,10 at fz=8 and L2's lamp 12,22 are both fixtures the pick put
       on flat floor and a LATER height write turned into a step crossing. A predicate asked at placement
       time cannot see a write it runs before, so this is the same question asked where the answer exists:
       once, at the end of the attempt, of every dealt fixture, off the derived `MAP.ek` the feet read.
       It is a MOVED pick, never a rejected one - `ringSpot` again, so no RNG is drawn and the deal below
       it stays the deal main dealt - and it carries both clauses the two earlier walks own: `bodyOk` (the
       seat's disc AND the climb) and `!onSightLine`, because a footprint that steps off a tread into the
       arrival corridor just trades #834 for #695, which is what PR #852's review measured. It also refuses
       a cell another fixture already stands in: this pass runs after every push, so unlike the walks
       above it can collide.
       WHAT IT DOES NOT MOVE, and why that is stated rather than hidden: a deck body (`ovl`) stands at its
       OWN SOURCE's cell by construction (#353 - "the light and the fixture cannot disagree about where
       the lamp is"), and `alt`'s visible-source clause counts a `noglow` source as visible only when a
       body stands within 0.35 m of it (`view.js:865`). Moving one of those off the deck would darken the
       deck it exists to light, which is the exact trade PR #852's review rejected. So a deck body is
       EXCLUDED here and NAMED by the census instead, under its own clause, with its cell printed. That is
       #834's "a prop that must sit on a climb for a reason" answered the only way this one can be: the
       reason is the light, the row says so, and the tread-blocking case the issue is about - a crate or a
       barrel dealt by a distance rule - is what this clause removes. */
    {
      PROPSCLIMB = { cand: 0, moved: 0, stuck: 0, at: [] };
      AUTHCLIMB = { cand: 0, moved: 0, stuck: 0, at: [] };   // #951: this deal has no plan marks; do not report the last authored sector's
      const fzSeat = MAP.fz[((seat[1] | 0) * N) + (seat[0] | 0)];
      const eyeZ = floorAt(seat[0], seat[1]) + cfg.eye;
      const onSightLine = (x, y) => {
        const dx = x + 0.5 - seat[0], dy = y + 0.5 - seat[1], d = Math.hypot(dx, dy);
        if (d < SIGHT_NEAR || d > SIGHT_FAR) return false;
        if (MAP.fz[(y | 0) * N + (x | 0)] !== fzSeat) return false;   // another storey: out of this frame
        let b = Math.atan2(dy, dx) - seatAng;
        while (b > Math.PI) b -= TAU; while (b < -Math.PI) b += TAU;
        if (Math.abs(b) > SIGHT_BAND) return false;
        return losZ(seat[0], seat[1], eyeZ, x + 0.5, y + 0.5, floorAt(x + 0.5, y + 0.5) + 0.4);
      };
      const takenAt = (x, y) => {
        const i = (y | 0) * N + (x | 0);
        if (i === (((exitY | 0) * N) + (exitX | 0))) return true;      // never plug the exit
        for (const q of PROPS) if (((q.y | 0) * N + (q.x | 0)) === i) return true;
        for (const q of PICKUPS) if (((q.y | 0) * N + (q.x | 0)) === i) return true;
        for (const q of ENEMIES) if (!q.dead && ((q.y | 0) * N + (q.x | 0)) === i) return true;
        return false;
      };
      for (const p of PROPS) {
        if (p.plan || p.ovl) continue;            // authored stands where the plan says; a deck body IS its light
        if (!climbCellAt(p.x, p.y)) continue;
        PROPSCLIMB.cand++;
        const c = ringSpot([p.x | 0, p.y | 0], (x, y) =>
          bodyOk(x, y) && !onSightLine(x, y) && !takenAt(x, y), 6);
        if (c[0] === (p.x | 0) && c[1] === (p.y | 0)) { PROPSCLIMB.stuck++; PROPSCLIMB.at.push([p.x | 0, p.y | 0, p.kind]); continue; }
        p.x = c[0] + 0.5; p.y = c[1] + 0.5; p.z = floorAt(p.x, p.y); p.yaw = propYaw(p.x, p.y);
        p.climbFixed = 1;
        PROPSCLIMB.moved++;
      }
      MAP.climbFix = PROPSCLIMB;                  // census only, same idiom as MAP.deckGive
    }

    globalThis.ENCOUNTER = seatEncounterToGrid(seat);
    // A layout without a usable upper-landing encounter is not a valid deal. Retry the deterministic
    // generator instead of shipping a stuck placement; the encounter pass itself draws no randomness.
    if (globalThis.ENCOUNTER.stuck) continue;

    return true;
  }
  // extremely unlikely fallback: reuse a smaller successful layout
  console.warn('genLevel FALLBACK: every attempt for level ' + li + ' failed the occupancy gate - shipping a flat lit box with no enemies');
  const N = LEVELS[li].size;
  const cell = new Uint8Array(N * N).fill(0);
  for (let x = 0; x < N; x++) { cell[x] = cell[(N - 1) * N + x] = WT.TECH; }
  for (let y = 0; y < N; y++) { cell[y * N] = cell[y * N + N - 1] = WT.TECH; }
  MAP = { w: N, h: N, cell, light: new Float32Array(N * N).fill(0.7), rooms: [{ x: 1, y: 1, w: N - 2, h: N - 2, cx: N >> 1, cy: N >> 1 }],
    lR: new Float32Array(N * N).fill(0.6), lG: new Float32Array(N * N).fill(0.6), lB: new Float32Array(N * N).fill(0.6), lw: new Float32Array(N * N).fill(0.7),
    lt: new Uint8Array(N * N * 3).fill(128), amb: 0.14, tintDirty: false, floorTex: FLOORS.CONCRETE, ceilTex: CEILS.CONCRETE, floorTile: 1.15, ceilTile: 0.9,
    fz: new Int8Array(N * N), cz: new Uint8Array(N * N).fill(CZ_DEF),
    vb: new Uint16Array(N * N), feat: new Uint8Array(N * N), ceilPlane: new Float64Array(N * N),
    ceilSlab: new Uint16Array(N * N) };
  MW = N; MH = N; linkBoundaries(); decalGridInit(); explored = new Uint8Array(N * N); S.revealed = 0;
  LIGHTS = []; PROPS = []; PICKUPS = []; PROJ = []; PARTS = []; ENEMIES = [];
  exitX = N - 2.5; exitY = N - 2.5; P.x = 2.5; P.y = 2.5; P.z = floorAt(P.x, P.y);
  buildTint();
  globalThis.ENCOUNTER = { cand: 0, moved: 0, stuck: 1, at: null };
  return true;
}
