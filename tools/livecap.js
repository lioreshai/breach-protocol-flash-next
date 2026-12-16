'use strict';
/*
 * tools/livecap.js - take a frame off a RUNNING page, and read the figure-ground step the frame
 * actually delivered (#611's third acceptance bullet: "verified on the deployed page, four sectors").
 *
 * Every other instrument in tools/ renders off a page: view.js boots the js/ files in a stub DOM and
 * hashes the buffer. That is the right instrument for geometry, lighting and budgets, and it is the
 * wrong one for the question "#611 is closed when a player can name what they are looking at" - the
 * deployed page is the picture, and a probe that re-implements the page can only ever agree with
 * itself. This tool drives the real page over CDP (Chrome DevTools Protocol, plain WebSocket, no
 * dependencies) and then measures the pair of bars the issue asks for off the delivered pixels.
 *
 *   node tools/livecap.js cap  --url <page> [--seed 60] [--level 0] [--out DIR] [--name shot]
 *   node tools/livecap.js fg   <with.png> <without.png>          # value + hue step at the kept px
 *   node tools/livecap.js both --url <page> [--out DIR]          # cap both arms, print one fg row
 *
 * The page must be a ?dev=1 build: js/90_dev.js is inert without the flag, and everything below goes
 * through DEV (DEV.boot/freeze/tick/cam/spawn/state/lum), so this tool never reaches into the game's
 * internals and never changes what it measures. No --virtual-time-budget: the game loop never goes
 * idle, so that flag hangs; this tool drives the loop itself with DEV.tick and returns when the shutter
 * is taken, with a wall-clock deadline.
 *
 * What "fg" measures is #611's own pair, from the other side of the glass: the pixels that differ
 * between a frame with one body in it and the SAME frame with that body removed (same seed, same deal,
 * same pinned clock, grain off) are that body's delivered silhouette plus the contact patch that
 * reaches outside his feet. Their mean colour against the colour that was behind them is the step the
 * eye gets - a value step (luma) and a chroma step (saturation and hue angle), which is the pair the
 * issue's Done-when asks for. It is a read of the picture, not a gate: nothing here exits non-zero on
 * a colour, and it deliberately re-samples the shipped build rather than a model of it.
 *
 * One thing DOES exit non-zero, and it is not a colour: a row whose kept-pixel mask is under
 * MIN_KEEP_FRAC of the frame is VACUOUS - the steps in it are arithmetic on dither rather than on a
 * body (see the KEEP note below). Vacuity is a failure, not a debt; a weak colour is a result.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const net = require('net');
const zlib = require('zlib');
const { spawn } = require('child_process');

const CHROME = process.env.CHROME || '/usr/local/bin/sandmox-chromium';
const LR = 0.2126, LG = 0.7152, LB = 0.0722;      // Rec.709, the same rule DEV.lum uses

/* KEEP - the smallest kept-pixel mask that can be a body, and the only thing that makes this tool
 * exit non-zero. Grounds, both measured off the deployed 1440x620 build (#683 review, 2026-10-31):
 * a body ~10 m out keeps 4268 px (grunt, RING TRANSPORT), 6323 px (grunt, THE STACK) or 7376 px
 * (brute, ABATOIR CORE) - 0.5% to 0.8% of the frame. A seat whose body an offset has parked BEHIND
 * geometry keeps 22 px inside the centre box and 367 px frame wide: grade dither and bloom spread,
 * 0.0025% of the frame, two orders of magnitude under the weakest real body. The floor goes in that
 * gap at 0.15% of the delivered pixels - 1339 px at 1440x620, an order under the weakest legitimate
 * row and sixty times over the noise. Keyed on frame area, not a raw count, so a --res or a window
 * change moves the floor with the pixels it measures. A row under it is VACUOUS; a row over it is a
 * result whatever it says about the paint. */
const MIN_KEEP_FRAC = 0.0015;

/* MIN_COV_FRAC - the same vacuity question asked of the RENDERER's mask instead of of a frame
 * difference: did a body's draw take any pixels at all? Keyed on the raster area the mask lives in,
 * so a --res or a tier change moves the floor with the pixels it counts. MEASURED on the deployed
 * build at seed 60 with COV armed (676x291 raster, brute at the ABATOIR 10 m seat): 445 px stamped.
 * A seat whose line is blocked stamps none, because the mask is last-writer-wins and geometry nearer
 * than him erases him instead of leaving a rim. The floor sits an order under the weakest body. */
const MIN_COV_FRAC = +(process.env.COVFRAC || 0.0006);

/* ---------------------------------------------------------------- tiny helpers */

let VIEWPORT = '';
function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : dflt;
}
function flag(name) { return process.argv.indexOf('--' + name) > 0; }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function get(url, timeoutMs) {
  return new Promise((res, rej) => {
    const req = http.get(url, r => {
      let b = ''; r.setEncoding('utf8');
      r.on('data', c => { b += c; }); r.on('end', () => res(b));
    });
    req.setTimeout(timeoutMs || 5000, () => req.destroy(new Error('timeout ' + url)));
    req.on('error', rej);
  });
}

function portOpen(port, tries) {
  return new Promise(res => {
    let n = tries || 1;
    const sock = net.connect(port, '127.0.0.1');
    sock.on('connect', () => { sock.destroy(); res(true); });
    sock.on('error', () => { sock.destroy(); res(false); });
    sock.setTimeout(1500, () => { sock.destroy(); res(false); });
    void n;
  });
}

/* ---------------------------------------------------------------- the CDP client */

async function openPage(url, profileDir, deadline) {
  const vp = VIEWPORT ? String(VIEWPORT).split(/[x,]/).map(Number) : null;
  const port = +(process.env.CDP_PORT || 9377);
  let up = await portOpen(port);
  let chrome = null;
  if (!up) {
    chrome = spawn(CHROME, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
      '--remote-debugging-port=' + port, '--window-size=' + (process.env.CAP_WIN || '1440,763'),
      '--user-data-dir=' + profileDir, 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    chrome.on('error', e => console.log('NOTE chrome spawn: ' + e.message));
    while (Date.now() < deadline && !(await portOpen(port))) await sleep(400);
    up = await portOpen(port);
  }
  if (!up) throw new Error('no CDP endpoint on 127.0.0.1:' + port + ' - set CHROME=<path to a chromium build>');

  const list = JSON.parse(await get('http://127.0.0.1:' + port + '/json/list', 8000));
  const page = list.find(t => t.type === 'page') || list[0];
  if (!page || !page.webSocketDebuggerUrl) throw new Error('CDP target list has no page: ' + JSON.stringify(list).slice(0, 200));

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('CDP websocket open failed')); });

  let id = 0;
  const pending = new Map();
  const pageErrors = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails || {};
      pageErrors.push(((d.exception || {}).description || d.text || 'exception').split('\n')[0]);
    }
  };
  const send = (method, params) => new Promise(res => {
    const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  async function evaluate(expr) {
    const m = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (m.result && m.result.exceptionDetails) {
      const d = m.result.exceptionDetails;
      throw new Error('page threw: ' + (((d.exception || {}).description || d.text || '').split('\n')[0]));
    }
    return m.result && m.result.result ? m.result.result.value : undefined;
  }
  await send('Runtime.enable'); await send('Page.enable');
  /* --vp pins the DISPLAY surface, which is not the same thing as --window-size: this chromium build
   * reports innerHeight 620 for every --window-size tried, and js/40_render.js resize() sizes the
   * canvas off innerWidth/innerHeight, so a capture run comes out 1440x620 while every committed
   * frame in docs/screens is 1440x763 (their canvas row and their aspect are gated on that). The
   * override is capture-time only and reaches no shipped byte; it makes the raster and the aspect the
   * committed frames carry instead of the ones this particular chromium happens to report. */
  if (vp && vp.length === 2 && vp[0] && vp[1]) {
    await send('Emulation.setDeviceMetricsOverride', { width: vp[0], height: vp[1], deviceScaleFactor: 1, mobile: false });
  }
  return {
    evaluate, pageErrors,
    async goto(u) {
      await send('Page.navigate', { url: u });
      for (let i = 0; i < 60 && Date.now() < deadline; i++) {
        if ((await evaluate('document.readyState')) === 'complete') break;
        await sleep(300);
      }
      await sleep(1200);                            // the boot-time bake runs on the first frames
    },
    close() { try { ws.close(); } catch (e) { void e; } if (chrome) chrome.kill('SIGKILL'); }
  };
}

/* ---------------------------------------------------------------- the eight front-page frames (#882)
 *
 * The pose table below is the whole capture plan for docs/screens/*.png, lifted out of the `note`
 * field of each row of docs/screens/provenance.json so that a re-take is ONE command instead of a
 * transcript. Every number here is a seat the page that drew the committed frame read back, not a
 * guess: `DEV.cam` coordinates as written in those notes, the dealt seats by leaving the camera
 * where the deal put it, and the one body by the route's own spawn-and-search. recap's rows then
 * check the result against the file: if a seat drifted the layout signature or the canvas row moves
 * and the row says so, so a pose that no longer matches the note cannot pass quietly.
 *
 *   node tools/livecap.js frames --out DIR [--url <dev page>] [--vp 1440x763] [--name level0-spawn]
 */
const FRAMES = [
  { name: 'level0-spawn', level: 0 },
  { name: 'level0-facing-wall', level: 0, cam: '1.5, 8.5, undefined, Math.PI/2' },
  { name: 'level0-enemies', level: 0, body: { kind: 'grunt', dist: 6 } },
  { name: 'level0-props', level: 0, cam: '20.5, 11.5, undefined, Math.PI/2' },
  { name: 'level0-pitfloor', level: 0, cam: '19.5, 14.5, undefined, 1.1071' },
  { name: 'level3-stack', level: 3 },
  { name: 'level2-abatoir', level: 2 },
  { name: 'level2-abatoir-ceiling', level: 2, cam: 'P.x, P.y, undefined, P.ang, BH*0.25' },
];

/* THE FORCED POPULATION (#959's closing clause).
 *
 * The shipped placement rule (`seatHostilesToGrid` / `bodyFits`, js/20_level.js) refuses a column
 * shorter than the body, so on any build that carries the fix a DEALT level never puts a brute under
 * a one-metre ceiling. That is the fix working, and it is also why `cap --body` cannot photograph the
 * state the issue is about: the dealt population no longer contains it. So this route manufactures it
 * the way `tools/view.js vert` does, and says so in its own row: pick the LOWEST-clearance walkable
 * column on the map that the chosen kind does NOT fit, put one body there by hand, then march the
 * camera outward until the shipped sight rule says he is visible and his own draw paints a real
 * silhouette. Nothing here changes a level: no height, no dice, no seat of the deal is touched, and
 * the body is removed with the load. The row prints FORCED beside the cell and the column's clearance
 * so a reader cannot mistake the frame for one the generator dealt.
 */
function lowBlock(o) {
  const kind = o.low.kind || 'brute';
  const rad = (o.low.dist || '3,4,5,6,8,10').split(',').map(s => +s).filter(v => isFinite(v));
  return `DEV.spawn('${kind}',1,3);
  var e=ENEMIES[0];
  if(!e){e=makeEnemy('${kind}',P.x+1.5,P.y);ENEMIES.push(e);}   // openAlong refused a body on the view line: take one anyway
  var H=e.scale,VIS=Math.max(8,Math.round(BW*BH*${MIN_COV_FRAC})),
      cand=[],seat=null,tried=[],RAD=[${rad.join(',')}];
  for(var c=0;c<MAP.cell.length;c++){
    if(MAP.cell[c])continue;
    var bx=(c%MAP.w)+0.5, by=((c/MAP.w)|0)+0.5, air=ceilAt(bx,by)-floorAt(bx,by);
    // a column he FITS is not the picture; a slot under 0.6 m of air is a pipe, not a room
    if(air>=H-0.02||air<0.6)continue;
    cand.push({x:bx,y:by,air:air});
  }
  cand.sort(function(a,b){return a.air-b.air;});
  var low=null;
  for(var ci=0;ci<Math.min(cand.length,12)&&!seat;ci++){
    best=cand[ci];
    e.x=best.x;e.y=best.y;e.z=floorAt(best.x,best.y);e.air=false;
    e.state='sleep';e.movingAmt=0;e.anim=0.25;   // he stands still: the clock is frozen anyway
    out.low={cell:[best.x|0,best.y|0],air:+best.air.toFixed(2),
      floor:+floorAt(best.x,best.y).toFixed(2),ceil:+ceilAt(best.x,best.y).toFixed(2),
      top:+(floorAt(best.x,best.y)+e.scale).toFixed(2)};
    for(var r=0;r<RAD.length&&!seat;r++)for(var d=0;d<16&&!seat;d++){
      var a2=d*Math.PI/8, sx=best.x+Math.cos(a2)*RAD[r], sy=best.y+Math.sin(a2)*RAD[r], why='ok';
      if(isSolid(sx,sy))why='solid cell';
      else if(blocked(sx,sy,best.x,best.y))why='geometry on the line';
      else{
        DEV.cam(sx,sy,undefined,Math.atan2(best.y-sy,best.x-sx));
        e.ang=Math.atan2(sy-best.y,best.x-sx);
        COV=new Uint8Array(BW*BH);DEV.tick(1);
        var v2=0,x0=BW,y0=BH,x1=0,y1=0;
        for(var z=0;z<BW*BH;z++)if(COV[z]){v2++;var zx=z%BW,zy=(z/BW)|0;
          if(zx<x0)x0=zx;if(zx>x1)x1=zx;if(zy<y0)y0=zy;if(zy>y1)y1=zy;}
        COV=null;
        if(v2<VIS)why='only '+v2+' px of him painted';
        else{out.cropf=[x0/BW,y0/BH,(x1+1)/BW,(y1+1)/BH];
          seat={x:+sx.toFixed(2),y:+sy.toFixed(2),d:+Math.hypot(sx-best.x,sy-best.y).toFixed(2),vis:v2};}
      }
      tried.push({r:RAD[r],b:d,why:why});
    }
  }
  if(!seat){ENEMIES.length=0;out.body=null;out.noSeat=tried;}
  else{out.body={x:seat.x,y:seat.y,d:seat.d,off:0,vis:seat.vis};out.kind=e.kind;out.tried=tried;}`;
}

/* ---------------------------------------------------------------- the DEV route */

/* One page load is one deal (js/90_dev.js refuses a second DEV.boot() on the same load), so every
   shot opens the url again. The pose is the same one docs/screens/provenance.json records: boot,
   freeze the clock so two arms of the same frame agree, tick so the world settles, then the camera.
   `body` places one enemy ~dist metres down the view line and slides him sideways off any prop that
   would stand between the camera and him - a body hidden behind a crate measures zero and reads as
   nothing, which is a different bug (#611 is about the paint, not the occlusion). */
function devRoute(o) {
  const pose = o.cam ? 'DEV.cam(' + o.cam + ');' : '';
  return `(function(){
  var out={};
  DEV.boot(); DEV.freeze(true); DEV.tick(30);
  startLevel(${o.level | 0}, true); DEV.tick(2);
  DEV.set('grain',0);
  ${pose}
  DEV.clear();
  ${o.low ? lowBlock(o) : o.body ? `DEV.spawn('${o.body.kind}',1,${+o.body.dist || 10});
  /* A seat is usable when the cell he stands in is air AND the LINE from the camera to him is air.
     Testing only the candidate cell accepts a seat behind a wall or a shelving run: the arm then draws
     no enemy, the two arms differ by grade dither alone, and fg reports that dither as a figure-ground
     step (deployed build, an ARCHIVE seat at 22 kept px, #683 review). So the line is marched by the
     shipped sight rule - js/20_level.js blocked(), a 0.14 m march on isSolid - and a candidate with
     geometry on it is rejected and recorded instead of becoming the seat.

     WHY THE SEARCH TURNS THE BEARING INSTEAD OF SLIDING HIM SIDEWAYS. The first version tried
     off = [0, +-0.9, +-1.8, +-2.7] metres along the perpendicular through the seat he was dealt. Two
     failures, both measured on the deployed build at seed 60: at ARCHIVE SUBLEVEL all seven had a
     prop on the line, so the row printed NO CLEAR SEAT and the sector had no quotable seat at all;
     and a fixed metre slide is a bigger ANGLE the deeper the seat is (2.7 m at 22 m is 7 degrees), so
     the arm that did place was measuring a body seen from a bearing the deal never shows. Turning the
     bearing keeps the realised range equal to the --dist the row is written at, which is the whole
     point of an "8-16 m" acceptance bar, and it samples the arc the camera can actually see instead of
     one line across it. Least-turned first, so a seat that needs no turn is never turned. */
  var e=ENEMIES[0],pick=null,tried=[],vis=0,
      KB=[0,0.06,-0.06,0.12,-0.12,0.18,-0.18,0.24,-0.24,0.30,-0.30,0.40,-0.40],
      RF=[1,0.94,1.06],D=${+o.body.dist || 10},
      VIS=Math.max(8,Math.round(BW*BH*${MIN_COV_FRAC}));
  /* AND THE CELL/LINE TEST IS NOT ENOUGH, SO THIS ASKS THE RENDERER. blocked() is an XY march: it
     cannot see a lip, a slab edge or a mezzanine deck between the eye and a body standing on the band
     under it, and THE STACK is exactly that level. The first version placed a grunt at a clean-looking
     THE STACK seat and the coverage mask came back with 20 px of him - a hand and a shoulder over a
     slab edge, at a seat the search had just certified as clear. So a candidate is only a seat when
     his own draw actually takes VIS raster pixels, which is the same floor the fg row gates on below.
     One extra rendered frame per candidate is the whole cost, and it buys a mask that cannot disagree
     with the frame it is measuring. */
  for(var i=0;i<KB.length && !pick;i++)for(var q=0;q<RF.length;q++){
    var a=P.ang+KB[i], cx=P.x+Math.cos(a)*D*RF[q], cy=P.y+Math.sin(a)*D*RF[q], why='ok';
    var d0=Math.hypot(cx-P.x,cy-P.y);
    if(isSolid(cx,cy))why='solid cell';
    else if(blocked(P.x,P.y,cx,cy))why='geometry on the line';
    else{for(var j=0;j<PROPS.length;j++){var p=PROPS[j];
      var t=((p.x-P.x)*(cx-P.x)+(p.y-P.y)*(cy-P.y))/(d0*d0);t=Math.max(0,Math.min(1,t));
      if(Math.hypot(p.x-(P.x+(cx-P.x)*t),p.y-(P.y+(cy-P.y)*t))<0.85){why='prop on the line';break;}}}
    if(why==='ok'){                                    // he passed the XY rule: does the frame agree?
      e.x=cx;e.y=cy;e.ang=Math.atan2(P.y-cy,P.x-cx);
      COV=new Uint8Array(BW*BH);DEV.tick(1);
      vis=0;for(var z=0;z<BW*BH;z++)if(COV[z])vis++;COV=null;
      if(vis<VIS)why='only '+vis+' px of him painted';
    }
    tried.push({off:+(KB[i]*D*RF[q]).toFixed(2),why:why});
    if(why==='ok'){pick={x:+cx.toFixed(2),y:+cy.toFixed(2),off:+(KB[i]*D*RF[q]).toFixed(2),
      d:+d0.toFixed(2),vis:vis};break;}
  }
  if(!pick){ENEMIES.length=0;out.body=null;out.noSeat=tried;}  // no seat to measure: say so, do not place him anyway
  else{e.x=pick.x;e.y=pick.y;e.ang=Math.atan2(P.y-e.y,P.x-e.x);out.body=pick;out.kind=e.kind;out.tried=tried;}` : 'out.body=null;'}
  /* --turn <rad>: turn the EYE after he has been seated, leaving his feet where the search put them.
     The bearing search above turns the BEARING, so it always parks him inside the frustum - which is
     right for a figure-ground row and wrong for "do the flat sheets come back at the edge of vision",
     because the clipped body that frame describes is the one the report was filed against. One look()
     after the seat is the difference, and it moves no pixel of the room: the camera stays on its cell. */
  ${o.turn ? 'DEV.look(' + (+o.turn) + ');' : ''}
  DEV.tick(1);
  try{resume();}catch(err){out.resumeErr=String(err);}
  DEV.tick(1);
  var st=DEV.state();
  out.mode=st.mode;out.level=st.level;out.name=st.levelName;out.layout=st.layout;
  out.live=st.enemies.length;out.p=st.p;out.lum=DEV.lum({stride:97});
  out.canvas=cv.width+'x'+cv.height;
  /* The deal's audio term (#404): a seeded boot advances the generator through SND.init's noise buffer,
   * so the sample rate is part of the instrument a frame's layout signature was dealt on. Read off the
   * page that drew the frame, never carried forward from the row being replaced. */
  out.sampleRate=(window.SND&&SND.ac)?SND.ac.sampleRate:null;
  /* THE OVERLOOK POSE (#421's last acceptance row: a frame off the build a player actually runs, at the
     seat where a deck ends over your head). Two things are searched for here rather than assumed: a
     column a body can stand in with somebody's FLOOR over it, and one of the four bearings whose run of
     MAP.ceilSlab STOPS inside 12 m - because criterion 3 is about seeing WHERE the slab ends, and a
     bearing whose underside never stops has no edge in the frame to see. Candidates are scored by the
     height of frame that run occupies: a soffit at distance d answers row f*(z-eye)/d above the horizon,
     so a run to a lip at de covers (zU-eye)*(1/0.75 - 1/de); a lip nearer than 0.75 m is the deck's END
     FACE and not a soffit, which is the failure a hand-aimed camera of an earlier pass ran into (it
     posted two byte-identical frames as a before/after). This is the same search tools/view.js's surface
     census uses for its own SHOT pair, so the picture and the census cannot disagree about where the
     camera was; the search only ever runs when the caller asked for a soffit frame. Distance to the
     dealt seat breaks ties only. Index bounds are checked on gx and gy SEPARATELY - "gy*N+gx" with
     gx === -1 is a valid index into the row above (AGENTS.md).
     The arms are THREE frames of ONE load: the shipped frame, the same load with the slab-underside
     fetch off (SLABUND = 0 - the picture #421 was filed against, where a floor above you wears the
     level's ceiling sheet), then the shipped frame again with nothing changed. That third frame is the
     weather control: one load disagrees with itself by several thousand pixels - the rig, the dither,
     the lamp flicker - so a pair that beats nothing but its own weather is not a pair. */
  ${o.soffit ? `out.sof=null;
  var N=MAP.w,n=MAP.cell.length,DX=[1,-1,0,0],DY=[0,0,1,-1],best=null;
  for(var i4=0;i4<n;i4++){
    if(!(MAP.ceilSlab[i4]&1))continue;
    var cx4=i4%N,cy4=(i4/N)|0,px4=cx4+0.5,py4=cy4+0.5,dd4=Math.hypot(px4-P.x,py4-P.y);
    if(isSolid(px4,py4)||dd4>24)continue;
    var zU=ceilAt(px4,py4),dz=zU-(floorAt(px4,py4)+cfg.eye);
    if(dz<0.2)continue;
    for(var s4=0;s4<4;s4++){var dx4=DX[s4],dy4=DY[s4],de=0,stop=0;
      for(var t4=0.25;t4<=12;t4+=0.25){
        var gx=Math.floor(px4+dx4*t4),gy=Math.floor(py4+dy4*t4);
        if(gx<0||gy<0||gx>=N||gy>=N)break;
        if(MAP.cell[gy*N+gx])break;                       // a wall ends the view, not the deck
        if(!(MAP.ceilSlab[gy*N+gx]&1)){de=t4;stop=1;break;}
      }
      if(!stop||de<0.75)continue;
      var sc=dz*(1/0.75-1/de)-0.004*dd4;
      if(!best||sc>best.sc)best={x:cx4,y:cy4,dx:dx4,dy:dy4,de:de,zU:zU,dd:dd4,sc:sc};
    }
  }
  if(best){
    P.x=best.x+0.5;P.y=best.y+0.5;P.z=floorAt(P.x,P.y);
    P.vx=P.vy=P.vz=0;P.air=false;P.crouch=0;P.recoil=0;P.bob=0;
    P.ang=Math.atan2(best.dy,best.dx);
    P.pitch=Math.min(1.1*BH,Math.max(0.25*BH,(best.zU-eyeH())*BH/Math.max(0.75,best.de)));
    DEV.tick(2);
    out.sof={x:best.x,y:best.y,z:+best.zU.toFixed(2),d:+best.de.toFixed(2),
             side:best.dx>0?'+x':best.dx<0?'-x':best.dy>0?'+y':'-y',hdg:+P.ang.toFixed(4),
             pitch:+(P.pitch/BH).toFixed(2),dd:+best.dd.toFixed(1)};
  }` : ''}
  out.png=cv.toDataURL('image/png').split(',')[1];
  ${o.soffit ? `var SB=SLABUND;SLABUND=0;DEV.tick(1);
  out.off=cv.toDataURL('image/png').split(',')[1];
  SLABUND=SB;DEV.tick(1);
  out.again=cv.toDataURL('image/png').split(',')[1];` : ''}
  /* THE CLEAR ARM COMES FROM THIS SAME LOAD (#611). The two arms used to be two page loads of one url
     - same seed, clock frozen, grain off. They are NOT the same frame: two loads of ARCHIVE SUBLEVEL
     with no body in either one differ by 3814 kept px (Rec.709 summed |dRGB| > 18), boxed at
     x 911-1123, y 408-533. That box is the first-person rig, and its pose is the one thing two loads
     of a running loop never agree on. THE STACK's fg row then read +3.12 luma over 3916 kept px - a
     mask the size of the noise, in the region of the gun, on a sector whose body sits centre-frame.
     So the paid-vs-delivered gap #611 still carries was, at those seats, a measurement of the harness.
     One tick after the body is removed the camera, the deal, the bake and the rig are identical by
     construction, so what is left in the mask is the body and the contact patch that reaches outside
     his feet. The third frame (same load, nothing changed since the clear arm) is the identity arm:
     it measures what one load refuses to agree on with ITSELF, and the fg row prints it, so a mask
     that is noise says so in its own line instead of looking like a weak colour. */
  ${o.pair ? `out.b=[];out.m=null;
  /* WHICH PIXELS ARE HIM, FROM THE RENDERER AND NOT FROM THE FRAME DIFFERENCE (#611). A difference
     mask cannot carry a paint verdict: one page load disagrees with ITSELF by ~4k kept px (the rig,
     dither, lamp flicker), and a difference mask at a 10 m seat is 9-13k px - so a third to two
     thirds of the mask is weather, and the weather that survives the k-frame mean sits in the rig's
     box, which is the part of the frame that is NOT the body. The renderer already knows the answer:
     js/00_core.js COV is an opt-in coverage mask, stamped 1 by a body's own mesh draw and 0 by every
     other writer - props, decals, billboards and the view model all stamp 0 (js/40_render.js stamps
     body:0 for the gun, #183), and last-writer-wins so a crate nearer than him takes the pixel and
     stops being silhouette. It is write-only: nothing in the shipped frame reads it, so arming it
     moves no pixel and costs nothing the player pays. So the mask is that mask, read out of the same
     frame as the arm it measures, and the frame difference becomes the cross-check it always should
     have been. */
  COV=new Uint8Array(BW*BH);
  for(var u=0;u<${ARMS};u++){DEV.tick(1);out.b.push(cv.toDataURL('image/png').split(',')[1]);
    if(!out.m){var nb=(BW*BH+7)>>3,by=new Uint8Array(nb);for(var q=0;q<BW*BH;q++)if(COV[q])by[q>>3]|=1<<(q&7);
      var s='';for(var q2=0;q2<nb;q2++)s+=String.fromCharCode(by[q2]);
      out.m=btoa(s);out.buf=[BW,BH];out.dims=[cv.width,cv.height];COV=null;}}
  ENEMIES.length=0;out.c=[];for(var u2=0;u2<${ARMS}*2;u2++){DEV.tick(1);out.c.push(cv.toDataURL('image/png').split(',')[1]);}
  out.png=null;` : ''}
  /* THE PICKUP ARM (#862's last acceptance row). A pickup is not a PROPKIND and it is not a body, so
     js/00_core.js COV stamps NOTHING for it: props, pickups and the view model all stamp 0. There is
     therefore no renderer mask to read a pickup's own pixels out of, and a bounding box carried over from
     the deal the defect was filed on measures whatever stands in that part of THIS frame - measured on
     the deployed build, the same rectangle returned identical digits in the shipped and the falsifier arm
     (issue #862, 2026-11-24), which is the signature of a box with no kit in it. The only honest pickup
     mask left is a PARK-AND-RESTORE inside ONE page load: draw the frame, empty PICKUPS, draw it again,
     put them back. Same load, same frozen clock, same bake, same rig pose, and updatePickups (js/30_entities.js)
     is inside the gated update(), so the bob phase is pinned by DEV.freeze and cannot make the two arms
     disagree about where the tin stands. Frames: K parked, 2K own - the own arm's two halves are the
     identity control, so a mask that is weather says so in its own row.
     The camera turns toward the nearest live pickup when the dealt heading leaves it out of the frustum:
     the row is about the object, and a row with no object in it measures the harness. The realised range
     and whether the turn happened are printed beside the digits.

     THE BOX IS THE KIT'S OWN SILHOUETTE, NOT A REGION (#862 Done-when 1, second pass). A park-and-restore
     difference also contains everything the kit was HIDING: measured on the Pages build, 15235 kept px
     with the OWN arm 6.99 luma DARKER than the parked arm at those pixels, which is the far wall the tin
     occludes, not the tin. So the mask is now intersected with the projected extent of the kit's own
     authored box, computed by the page's OWN project() (js/40_render.js:5704) at the eight corners of
     that box as the renderer places it: the draw entry lifts z to floorAt(x,y) + 0.16 + sin(bob)*0.05 at
     scale 0.42 (js/40_render.js:1013) and pickParts authors the extents - the wrap band reaches 0.315 in
     x/z and the case spans body-y 0.25..0.74 (js/13_mesh.js:895-900), so 0.132 m of half-width and
     0.105..0.311 m above that anchor. What falls INSIDE the box is the object; what falls outside it is
     the wash and the occlusion, printed beside the row rather than averaged into it. The box is a clip,
     not a second mask: it cannot add a pixel the park-and-restore difference did not already light up, and
     it is computed by the same project() the overlay uses, so it cannot disagree with where the kit drew. */
  ${o.pickup ? `out.pk={};
  var nk=null,nd=1e9,ni9=-1;
  /* THE PICKUP IS THE NEAREST ONE THE EYE CAN ACTUALLY REACH, not the nearest one in XY. Chosen by XY -
     how this arm shipped - the row can pick a tin standing behind a pillar: the parked arm then changes
     nothing at the tin's own screen position and everything in the light pool it spills, and the row
     reports a kit while measuring a deck. blocked() is the same line test the body seat search uses. */
  for(var pi=0;pi<PICKUPS.length;pi++){var k=PICKUPS[pi];if(k.dead)continue;
    var dd=Math.hypot(k.x-P.x,k.y-P.y);
    if(dd<nd && !blocked(P.x,P.y,k.x,k.y)){nd=dd;nk=k;ni9=pi;}}
  if(!nk){for(var p2b=0;p2b<PICKUPS.length;p2b++){var kb=PICKUPS[p2b];if(kb.dead)continue;
    var d2b=Math.hypot(kb.x-P.x,kb.y-P.y);if(d2b<nd){nd=d2b;nk=kb;ni9=p2b;out.pk.blind=1;}}}
  out.pk.count=PICKUPS.length;
  if(!nk){out.pk.why='no live pickup in the level';}
  else{var aim=Math.atan2(nk.y-P.y,nk.x-P.x),dA=aim-P.ang;
    while(dA>Math.PI)dA-=TAU;while(dA<-Math.PI)dA+=TAU;
    out.pk.type=nk.type;out.pk.range=+nd.toFixed(2);
    /* Every live pickup, where the page's own projection puts it, and whether the camera can see it: the
     * row claims ONE object, and the census is how the row can say which one it measured. */
    out.pk.list=[];
    for(var p9=0;p9<PICKUPS.length && out.pk.list.length<10;p9++){var k9=PICKUPS[p9];if(k9.dead)continue;
      var z9=floorAt(k9.x,k9.y)+0.16+Math.sin(k9.bob)*0.05,s9=project(k9.x,k9.y,z9+0.2);
      out.pk.list.push({t:k9.type,d:+Math.hypot(k9.x-P.x,k9.y-P.y).toFixed(2),
        x:s9?Math.round(s9.x):-1,y:s9?Math.round(s9.y):-1,los:blocked(P.x,P.y,k9.x,k9.y)?0:1});}
    if(Math.abs(dA)>0.55){P.ang=aim;out.pk.turned=+dA.toFixed(3);DEV.tick(1);}
    /* The kit's own projected extent, in the SAME display pixels the delivered PNG is read at. */
    var pkz=floorAt(nk.x,nk.y)+0.16+Math.sin(nk.bob)*0.05,pkx=0.132,bb=null;
    for(var c1=0;c1<2;c1++)for(var c2=0;c2<2;c2++)for(var c3=0;c3<2;c3++){
      var pp=project(nk.x+(c1?pkx:-pkx),nk.y+(c2?pkx:-pkx),pkz+(c3?0.311:0.105));
      if(!pp)continue;
      if(!bb)bb=[pp.x,pp.x,pp.y,pp.y];
      if(pp.x<bb[0])bb[0]=pp.x; if(pp.x>bb[1])bb[1]=pp.x;
      if(pp.y<bb[2])bb[2]=pp.y; if(pp.y>bb[3])bb[3]=pp.y;}
    out.pk.box=bb?bb.map(function(v){return Math.round(v);}):null;
    var PS=PICKUPS[ni9];PICKUPS.splice(ni9,1);out.c=[];
    for(var u3=0;u3<${ARMS};u3++){DEV.tick(1);out.c.push(cv.toDataURL('image/png').split(',')[1]);}
    PICKUPS.splice(ni9,0,PS);
    out.b=[];for(var u5=0;u5<${ARMS}*2;u5++){DEV.tick(1);out.b.push(cv.toDataURL('image/png').split(',')[1]);}}
  out.png=null;` : ''}
  return out;})()`;
}

/* ---------------------------------------------------------------- PNG read/write */

function decodePNG(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32BE(0) !== 0x89504E47) throw new Error(file + ' is not a PNG');
  let o = 8, w = 0, h = 0, ct = 6;
  const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8), d = b.slice(o + 8, o + 8 + len);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
    else if (t === 'IDAT') idat.push(d);
    else if (t === 'IEND') break;
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const ch = ct === 6 ? 4 : ct === 2 ? 3 : 1, br = w * ch;
  const rgb = Buffer.alloc(w * h * 3);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[p++], line = raw.slice(p, p + br); p += br;
    const prev = y > 0 ? raw.slice(p - br, p) : null;
    for (let x = 0; x < br; x++) {
      let v = line[x];
      const left = x >= ch ? line[x - ch] : 0, up = prev ? prev[x] : 0, ul = (x >= ch && prev) ? prev[x - ch] : 0;
      if (ft === 1) v = (v + left) & 255;
      else if (ft === 2) v = (v + up) & 255;
      else if (ft === 3) v = (v + ((left + up) >> 1)) & 255;
      else if (ft === 4) {
        const pp = left + up - ul, pa = Math.abs(pp - left), pb = Math.abs(pp - up), pc = Math.abs(pp - ul);
        v = (v + (pa <= pb && pa <= pc ? left : pb <= pc ? up : ul)) & 255;
      }
      line[x] = v;
    }
    for (let x = 0; x < w; x++) {
      rgb[(y * w + x) * 3] = line[x * ch];
      rgb[(y * w + x) * 3 + 1] = line[ch >= 3 ? x * ch + 1 : 0];
      rgb[(y * w + x) * 3 + 2] = line[ch >= 3 ? x * ch + 2 : 0];
    }
  }
  return { w, h, d: rgb };
}

/* Crop by fractions of the frame (the form the page can hand back without knowing the canvas size),
 * padded by 45 % of the box's own height so the ceiling line the body is cut against is IN the crop.
 * Decoded and re-encoded here rather than in the page: toDataURL gives the composited canvas and the
 * padding is a question about the artifact, not about the render. */
function cropPNG(src, dst, f, pad) {
  const im = decodePNG(src);
  let x0 = Math.floor(f[0] * im.w), y0 = Math.floor(f[1] * im.h);
  let x1 = Math.ceil(f[2] * im.w), y1 = Math.ceil(f[3] * im.h);
  const p = pad === undefined ? Math.max(48, Math.round(0.45 * (y1 - y0))) : pad;
  x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p);
  x1 = Math.min(im.w, x1 + p); y1 = Math.min(im.h, y1 + p);
  const w = x1 - x0, h = y1 - y0, d = Buffer.alloc(w * h * 3);
  if (w < 1 || h < 1) throw new Error(src + ': the crop box is empty');
  for (let y = 0; y < h; y++) {
    const row = (y0 + y) * im.w;
    im.d.copy(d, y * w * 3, (row + x0) * 3, (row + x1) * 3);
  }
  writePNG(dst, d, w, h);
  return [w, h, [x0, y0]];
}

function writePNG(file, rgb, w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const chunk = (t, d) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const tb = Buffer.from(t), buf = Buffer.concat([tb, d]);
    let crc = ~0;
    for (let i = 0; i < buf.length; i++) { crc ^= buf[i]; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & (crc & 1) ? 0xEDB88320 : 0); }
    const cb = Buffer.alloc(4); cb.writeUInt32BE((~crc) >>> 0);
    return Buffer.concat([len, tb, d, cb]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

/* ---------------------------------------------------------------- the fg read */

/* Per-pixel mean of k frames of ONE arm. A frame of this page is not a fixed picture even with the
 * clock frozen and grain off: two frames of the SAME load, nothing changed between them, differ by
 * 7286 kept px on ARCHIVE (summed |dRGB| > 18) - the rig's pose, the lamp flicker, the dither. At a
 * 10 m seat the whole body mask is 8-12k px, so a one-frame difference is a third signal and two
 * thirds weather, and it dilutes the mean toward the background's own colour - which is the whole of
 * the "the paint pays 9 and the frame delivers 3" row #611 still carries. Averaging is unbiased where
 * an SNR gate would not be: a body pixel that matches the background still contributes a zero step
 * here, because that is what the player is being asked to see. */
function avgPNG(files) {
  const f0 = decodePNG(files[0]);
  /* A Buffer IS a byte array, so `acc[k] += f.d[k]` on one stores the sum mod 256 and the "mean of k
   * frames" comes out as (sum mod 256)/k - the true mean folded into 0..255/k. Measured on frames
   * this tool itself captured (#740 review): four frames whose true mean luma is 87.5 averaged to
   * 22.3, with 943309 of 2678400 channels off by more than 1, and two of the four sectors' value
   * steps changed SIGN. The accumulator has to be wider than a byte; the Buffer is only the output. */
  const acc = new Float64Array(f0.d.length);
  acc.set(f0.d);
  let want = 0;
  for (let k = 0; k < acc.length; k++) want += f0.d[k];
  want /= acc.length;
  for (let i = 1; i < files.length; i++) {
    const f = decodePNG(files[i]);
    if (f.w !== f0.w || f.h !== f0.h) throw new Error('arm frames differ in size: ' + files[0] + ' vs ' + files[i]);
    let s = 0;
    for (let k = 0; k < acc.length; k++) { acc[k] += f.d[k]; s += f.d[k]; }
    want = (want * i + s / acc.length) / (i + 1);   // running mean of the frames' own channel mean
  }
  const d = Buffer.alloc(acc.length);
  let got = 0;
  for (let k = 0; k < acc.length; k++) { const v = Math.round(acc[k] / files.length); d[k] = v; got += v; }
  got /= acc.length;
  /* The canary, so this bug cannot come back inside a green row: the mean of the mean has to be the
   * mean of the frames. Rounding accounts for well under 1/256 of a frame; a byte accumulator is off
   * by tens. Throw rather than print - a folded image makes every step in the row arithmetic on
   * something that was never on screen. */
  if (Math.abs(got - want) > 0.75) throw new Error('avgPNG: the mean of the ' + files.length + '-frame mean is ' +
    got.toFixed(2) + ' but those frames average ' + want.toFixed(2) + ' - the accumulator is losing value '
    + '(a byte array sums mod 256). Fix the accumulator; do not re-record the row.');
  return { w: f0.w, h: f0.h, d };
}

/* The body's OWN pixels, from the coverage mask the renderer stamped (#611). COV lives at raster
 * resolution (js/00_core.js BW x BH, 676x291 at the shipped tier) and the arm PNG is the composited
 * display canvas (1440x620), so each stamped raster pixel is read at the centre of the display pixel
 * it lands in - one sample per body pixel, no block doubling, and the sample is the delivered colour
 * at that spot including whatever bloom bled into it. */
function covSamples(mask, dims, D) {
  const bits = Buffer.from(mask, 'base64'), bw = dims[0], bh = dims[1];
  const ix = [];
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = y * bw + x;
    if (!(bits[i >> 3] & (1 << (i & 7)))) continue;
    const dx = Math.min(D[0] - 1, Math.round((x + 0.5) * D[0] / bw));
    const dy = Math.min(D[1] - 1, Math.round((y + 0.5) * D[1] / bh));
    ix.push((dy * D[0] + dx) * 3);
  }
  return ix;
}

/* The colour read over a fixed set of pixel indices: what the two arms delivered there, as luma and
 * as chroma. Used for the body mask AND for the identity control, so both sides of the comparison
 * are the same estimator over the same pixels. */
function colourAt(A, B, ix) {
  const mB = [0, 0, 0], mA = [0, 0, 0];
  let dsum = 0;
  for (const i of ix) {
    for (let c = 0; c < 3; c++) { mB[c] += B.d[i + c]; mA[c] += A.d[i + c]; }
    dsum += Math.abs(A.d[i] - B.d[i]) + Math.abs(A.d[i + 1] - B.d[i + 1]) + Math.abs(A.d[i + 2] - B.d[i + 2]);
  }
  const n = ix.length || 1;
  for (let c = 0; c < 3; c++) { mB[c] /= n; mA[c] /= n; }
  const luma = m => LR * m[0] + LG * m[1] + LB * m[2];
  const sat = m => { const s = m.slice().sort((a, b) => a - b); return s[2] ? (1 - s[0] / s[2]) * 100 : 0; };
  const hue = m => {
    const r = m[0] / 255, g = m[1] / 255, b = m[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return NaN;
    return 60 * (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
  };
  /* The COLOUR axis in the dialect tools/view.js's contrast sweep row already gates on (SEP_C there):
     distance in the luma-normalised opponent plane, so it is a hue/chroma step that neither his nor the
     wall's brightness can buy, and so a live row and a harness row can be read against one another
     instead of against two dialects of the same idea. sat/hue below stay: they are what a person reads
     off the row, this is what it is scored in. */
  const opp = m => { const L = Math.max(luma(m), 1); return [(m[0] - m[1]) / L, ((m[0] + m[1]) * 0.5 - m[2]) / L]; };
  const pB = opp(mB), pA = opp(mA);
  return {
    n: ix.length, delta: +(dsum / n).toFixed(2),
    plane: +(100 * Math.hypot(pB[0] - pA[0], pB[1] - pA[1])).toFixed(1),
    hueGap: null,
    body: mB.map(v => +v.toFixed(1)), bg: mA.map(v => +v.toFixed(1)),
    lumaBody: +luma(mB).toFixed(2), lumaBg: +luma(mA).toFixed(2), valueStep: +(luma(mB) - luma(mA)).toFixed(2),
    satBody: +sat(mB).toFixed(1), satBg: +sat(mA).toFixed(1), chromaStep: +(sat(mB) - sat(mA)).toFixed(1),
    hueBody: +hue(mB).toFixed(1), hueBg: +hue(mA).toFixed(1), hueStep: +(hue(mB) - hue(mA)).toFixed(1)
  };
}

/* The frame centre only: the four HUD corners carry a kill counter and a minimap dot that differ
   between the two arms for reasons that have nothing to do with paint. */
function fg(withBody, without, mask) {
  const A = Array.isArray(without) ? avgPNG(without) : decodePNG(without);
  const B = Array.isArray(withBody) ? avgPNG(withBody) : decodePNG(withBody);
  if (A.w !== B.w || A.h !== B.h) throw new Error('the two arms are different sizes: ' + A.w + 'x' + A.h + ' vs ' + B.w + 'x' + B.h);
  const x0 = (A.w * 0.22) | 0, x1 = (A.w * 0.78) | 0, y0 = (A.h * 0.10) | 0, y1 = (A.h * 0.86) | 0;
  let n = 0, bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1;
  const mB = [0, 0, 0], mA = [0, 0, 0];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * A.w + x) * 3;
    const dr = Math.abs(A.d[i] - B.d[i]) + Math.abs(A.d[i + 1] - B.d[i + 1]) + Math.abs(A.d[i + 2] - B.d[i + 2]);
    if (dr <= 18) continue;
    n++;
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    for (let c = 0; c < 3; c++) { mB[c] += B.d[i + c]; mA[c] += A.d[i + c]; }
  }
  const minKeep = Math.max(1, Math.round(A.w * A.h * MIN_KEEP_FRAC));
  /* With a cov mask in hand the difference mask is a cross-check, not the verdict: its size says how
   * much of the frame this load disagrees about, which includes the rig. Vacuity is then asked of the
   * pixels the renderer says are a body. Without a mask this is the old read, unchanged. */
  const res = { n, minKeep, vacuous: mask ? false : n < minKeep };
  if (!n && !mask) return Object.assign(res, { note: 'no pixel differs - the body contributed nothing the frame delivered' });
  for (let c = 0; c < 3; c++) { mB[c] /= n; mA[c] /= n; }
  const luma = m => LR * m[0] + LG * m[1] + LB * m[2];
  const sat = m => { const s = m.slice().sort((a, b) => a - b); return s[2] ? (1 - s[0] / s[2]) * 100 : 0; };
  const hue = m => {
    const r = m[0] / 255, g = m[1] / 255, b = m[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return NaN;
    return 60 * (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
  };
  res.diff = {
    box: [bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1],
    body: mB.map(v => +v.toFixed(1)), bg: mA.map(v => +v.toFixed(1)),
    lumaBody: +luma(mB).toFixed(2), lumaBg: +luma(mA).toFixed(2), valueStep: +(luma(mB) - luma(mA)).toFixed(2),
    satBody: +sat(mB).toFixed(1), satBg: +sat(mA).toFixed(1), chromaStep: +(sat(mB) - sat(mA)).toFixed(1),
    hueBody: +hue(mB).toFixed(1), hueBg: +hue(mA).toFixed(1), hueStep: +(hue(mB) - hue(mA)).toFixed(1)
  };
  /* The primary read, when the frame came with the renderer's own mask: the pair of bars over the
   * pixels a body's draw took, and the mean delivered delta at those pixels - which is also what the
   * identity control is measured in, so the two are comparable. */
  if (mask) {
    const ix = covSamples(mask.b64, mask.dims, [A.w, A.h]);
    res.cov = colourAt(A, B, ix);
    /* Hue is an angle: the signed difference between two hue angles is meaningless past half a circle,
     * and the raw subtraction put a -3 luma row at "hueStep 266.1". Print the short way round. */
    if (isFinite(res.cov.hueBody) && isFinite(res.cov.hueBg)) {
      let g = Math.abs(res.cov.hueBody - res.cov.hueBg) % 360;
      res.cov.hueGap = +(g > 180 ? 360 - g : g).toFixed(1);
    }
    res.maskEmpty = res.cov.n === 0;         // nothing stamped: either no body, or COV was never armed
  }
  return res;
}

/* The one verdict this tool prints. TWO masks are reported and they mean different things:
 * `cov` is the body's OWN pixels as the geometry pass stamped them (#611's primary), and `diff` is
 * every pixel the two arms disagree about - the body PLUS whatever else this load refuses to agree on
 * with itself, the first-person rig first. A cov mask under MIN_COV_FRAC of the raster is VACUOUS, and
 * so is one whose mean delivered delta does not beat the mean delta the SAME pixels show between two
 * halves of one arm. Neither clause is a colour bar: a weak colour over the floor is a result. */
function fgLine(tag, r, idn, k) {
  const c = r.cov, i = idn && idn.cov;
  return 'FG ' + tag + ' MASK ' + (c ? JSON.stringify(c) : '(no coverage mask came back)') +
    '\n   cross-check, frame-difference mask: ' + (r.diff ? JSON.stringify(r.diff) : '{}') +
    (i ? '\n   IDENTITY ' + i.n + ' of the SAME masked px, both sides ' + (k || 1) + '-frame means, nothing between the '
      + 'halves of one clear arm but ticks; mean delivered delta there ' + i.delta + ' against ' + c.delta +
      ' between the arms. ' + (c.delta > i.delta ? 'The body clears its own floor.'
        : 'The mask does not clear its own floor, so the steps above are not a body.')
      : idn ? '\n   IDENTITY ' + idn + ' kept px between two halves of one arm (the difference mask; no cov mask came back).' : '') +
    (c && c.n < r.covMin ? '\n   VACUOUS: a body\'s draw took ' + c.n + ' px of the ' + r.buf + ' raster, under the '
      + r.covMin + ' px floor (' + (MIN_COV_FRAC * 100).toFixed(3) + '%). Nothing was painted there, so the steps '
      + 'above are arithmetic on nothing. A seat with geometry on the camera-to-body line reads this way, and so '
      + 'does a page whose COV was never armed.' : '') +
    (c && i && !(c.delta > i.delta) ? '\n   VACUOUS BY ITS OWN CONTROL: the same masked px move ' + c.delta +
      ' between the arms and ' + i.delta + ' between two halves of one arm with nothing changed. This load does not '
      + 'agree with itself any less than it disagrees about the body, so the row measures the harness and not the '
      + 'paint. Vacuity is a FAILURE, not a debt.' : '');
}

/* ---------------------------------------------------------------- the live frame cost (#529) */

/* One page load, one level, four arms of the SAME seat, all timed in the same page:
     dealt   the heading this build's seatFacing handed the player when the level loaded
     pinned  the literal 0.6 rad every seat used before arrival bearings were derived (#421),
             which is the heading tools/view.js's `seat price` row times its ratio against
     up      the dealt heading with the eye tilted at the storey the level built overhead
     hold    the DEALT POSE AGAIN, timed in a different slot of the same round. It is the timer's
             mirror: one pose timed twice, so its ratio against `dealt` has to be 1.00 and any
             drift is the harness, not the room. Before #728 the only self-check the read had was
             the accident of a sector whose dealt heading equals the pinned literal, and on the
             build that ships none of the four does - so the table printed with no self-check at
             all. `hold` makes the check unconditional.
     circle  the same seat through a full turn sampled at --yawSamples headings (8 by default), so
             a swing that is really "any heading costs about the same" cannot hide behind the two
             named ones. The headings are visited in a DIFFERENT PERMUTATION every round (a seeded
             shuffle, so the read is reproducible). Rotating the start of a cyclic sweep is not a
             control: in a sweep heading h always follows h - step, so the price of that TRANSITION
             is confounded with the heading and lands on the same heading in every round - which is
             indistinguishable from that heading costing more. Shuffling leaves a bearing that really
             costs more standing out while a transition cost averages onto every heading.
 * The clock is frozen (DEV.freeze) so every arm renders the same world: what varies between the
 * arms is what the eye contains, which is exactly the quantity #529 argues about. The frame is
 * timed with the page's own performance.now() around DEV.tick, so it includes everything the
 * running game puts in a frame - the first-person rig included - which is the difference between
 * this read and the harness's: view.js times renderWorld() batches into a node-side stub buffer,
 * this times the frame a player actually gets. Both numbers are wanted, and they are allowed to
 * disagree; when they do, the ratio that reaches the player is this one.
 *
 * WHY THE ARMS RUN IN INTERLEAVED ROUNDS AND ARE TAKEN BY MEDIAN. The first version timed one arm
 * after another in a fixed order. On the two sectors whose dealt heading IS the pinned literal
 * (RING TRANSPORT and ABATOIR CORE, both 0.600 rad here) the SAME pose timed 41.84 ms in one arm and
 * 54.43 ms in the other - a 1.30x swing made by nothing but the order the arms ran in, on a shared
 * runner. A ratio taken off a drifting timer is not a measurement, so every arm is sampled once per
 * round, the round rotates which arm goes first, and each arm's number is the median of its rounds.
 * The `hold` arm is that instrument by construction rather than by luck: a ratio that cannot tell an
 * identical frame from itself cannot price a turned one, and it is printed as IDENTITY SPREAD on the
 * row and fails the read.
 *
 * WHY THE EXTREMES ARE RE-TIMED BEFORE ANY PASS IS NAMED. The two extremes of the circle get a pair of
 * arms of their own (`b_hi`, `b_lo`) in which the order ALTERNATES with the round, and that pair is the
 * reproducibility check on the circle: if the slow heading of the sweep is not still the slow heading
 * when it is timed in another slot of the run, with a different heading before it, then what spread is
 * real belongs to the sequence and not to the bearing, and naming a pass would be naming an artefact.
 * Measured on the deployed build before the shuffle existed (16 headings, 5 rounds, seed 60): the sweep
 * spread 3.4-4.4x and the same headings came out slow in all four sectors, while the same two extremes
 * re-timed as a pair came back with the sign REVERSED in all four (-19.1, -20.3, -19.1, -30.6 ms).
 *
 * NAMING THE PASS THAT PAYS (#728 Done-when 2). Once the circle says a heading pays, the route turns
 * the two extremes of it - the slowest and the fastest heading of the turn - into a second pair of
 * arms, and times each of them again once per candidate pass with that pass switched off through the
 * page's own DEV.set registers. The shipped value of every register is snapshotted off the page before
 * the first arm and restored after every one, so no ablation leaks into the next. A pass that costs
 * the same at both headings is not the swing; a pass whose OFF half closes the gap IS the swing.
 *
 * WHY EVERY ABLATION RUNS BESIDE AN INERT CONTROL, AND WHY "% CLOSED" IS A DIFFERENCE OF PAIRS. The
 * first version took closed as (seatGap - ablatedGap) / seatGap, with seatGap from the slot-trading
 * pair in its own loop and ablatedGap from the ablation loop. That mixed two places in the run, and a
 * reader proved the mix was the whole figure: an arm given the SHIPPED value of its own switch - so
 * the switch fires and changes nothing - closed 59-64% of a 47 ms gap, indistinguishable from the two
 * arms that really moved the page beside it (62/61, 62/60), and every arm on the line landed at 54-71%
 * of one gap, which cannot be additively true (#936 review). The floor is that the ablation pair is
 * timed later in the run than the b-pair, so the run's own drift rides on the numerator. So each arm
 * now runs with a CONTROL of its own, in the same round and one sample away: the identical switch,
 * armed the identical way, handed the value the page already holds, so it changes nothing at all. The
 * control is timed lo-then-hi exactly as its arm is, with the slot both trade by driven by the same
 * (q1+p)%2, so the two pairs sit at the same position in the run and the drift cancels in
 * (control - off). "% closed" is therefore (controlPair - offPair) / seatGap: 0% now means "this pass
 * is not it", not "this is where the run happens to be". It costs twice the ablation ticks, and the
 * seat's own gap stays the slot-trading b-pair's figure, because that is the sweep's number and the
 * sentence quoting it should still quote the sweep. */
const PASS_AB = [
  ['farband', 'gndtex', 0, () => GNDTX],        // the deferred far band's own texel fetch (#616)
  ['wash', 'gndfar', 0, () => GNDFB],           // the far answer: wash past FARB vs the textured field
  ['glow', 'glow', 0, q => q.glow],             // drawLightGlow
  ['bloom', 'bloom', false, q => q.bloom],      // the bloom pass
  ['decals', 'dmax', 0, q => q.dmax],           // the decal mask walk inside the wall span
  ['shadows', 'shadow', 0, () => SHADOW],       // buildShadowGrid + the contact darkening reads
  /* #728 Done-when 2, the shadow pass's OWN halves. `shadow` is one switch over two costs: a per-frame
     build (buildShadowGrid fills MAP.w^2 grid heads and distance-culls every body and prop, js/40_render
     :1994) and a per-PIXEL read (shadowFloor's chain walk, whose cost depends on which cells the eye is
     in and so CAN vary with heading). Naming "shadows" as the payer cannot say which; a seat that pays
     for its grid build pays at every heading, and a seat that pays for the walk pays by bearing, which is
     the shape this issue is about. There is no DEV register for either half - SHADOW_PROP and SHADOW_FAR
     are script-scope `let`s (js/40_render.js:446, :372), and a `let` at the top of a classic script lives
     in the global lexical environment, so a function built by `new Function` from the page's own global
     scope reaches it. That is the same mechanism DEV.set uses for the gnd* terms; here it is done without
     touching js/ so the read still runs against the shipped build. Both arms RESTORE the value they read
     off the page before the first arm, so neither leaks into the next. Each changes the PAINT as well as
     the milliseconds - an ablation always does - so its number is that term's cost, not a free win. */
  ['shbuild', null, 0, () => SHADOW_PROP, 'SHADOW_PROP'],  // the prop caster loop off: the grid is still
  ['shdisc', null, 0, () => SHADOW_FAR, 'SHADOW_FAR']      // filled and culled but registers no disc
];

function costRoute(o) {
  const N = +o.frames || 4, R = +o.rounds || 5, M = +o.yawFrames || 3;
  const S = Math.max(4, Math.min(32, +o.yawSamples || 8));
  const AB = o.passes === false ? '[]' : JSON.stringify(PASS_AB.map(p => [p[0], p[1], p[2], p[4] || null]));
  // one shuffle seed per (level, round), so the visit order varies across rounds and across sectors
  // but a re-run of the same command replays the same order.
  const SEED0 = 104729 * ((o.level | 0) + 1) + 13;
  return `(function(){
  var out={arms:{}};
  DEV.boot(); DEV.freeze(true); DEV.tick(30);
  startLevel(${o.level | 0}, true); DEV.tick(2);
  DEV.set('grain',0);
  DEV.clear();
  DEV.tick(1);
  try{resume();}catch(e){out.resumeErr=String(e);}
  DEV.tick(1);
  var st=DEV.state();
  out.name=st.levelName; out.layout=st.layout; out.mode=st.mode; out.p=st.p;
  var x=st.p.x, y=st.p.y, z=st.p.z, dealt=st.p.ang, acc={}, nsp={}, warm={}, posat={};
  /* IS THERE A DECK OVER THE SEAT AT ALL? The predicate is the BYTE THE UNDERSIDE PASS READS -
     MAP.ceilSlab[i] & 1 - not a height comparison invented here. js/40_render.js gates the underside on
     that bit in both copies of the pixel body (js/40_render.js:2406 for the ceiling pass, :3768 for
     groundPixel), and buildCeilSlab (js/20_level.js) sets it two ways: a floor genuinely over the plane
     the column draws, OR a floor in the immediately adjacent cell standing over it. An earlier take of
     this census asked ceilPlane > fz+cz instead, which discards that adjacent-cell case the renderer
     honours, and concluded "no deck" at every arrival seat on the shipped build while 68/180/105/30
     columns of the same four maps carry the bit (#1072 review). A census narrower than the pass it
     describes reports a clean bill because it cannot see its own subject. gx and gy bounds-checked
     SEPARATELY (AGENTS.md: gy*N+gx with gx === -1 is a valid index into the row above). */
  out.slab=0; out.slabNear=0; out.slabMap=0; out.zown=0; out.zU=0;
  if(MAP.ceilSlab){
    for(var qs=0;qs<MAP.ceilSlab.length;qs++) out.slabMap+=(MAP.ceilSlab[qs]&1);
    var gxs=Math.floor(x), gys=Math.floor(y);
    if(gxs>=0&&gys>=0&&gxs<MAP.w&&gys<MAP.w){
      var oi=gys*MAP.w+gxs;
      out.slab=MAP.ceilSlab[oi]&1;
      out.zown=+(ceilAt(x,y)-(MAP.fz[oi]*ZQ+Math.max(ZQ,(MAP.cz?MAP.cz[oi]:2)*ZQ))).toFixed(2);
      out.zU=+ceilAt(x,y).toFixed(2);
      for(var qy=gys-6;qy<=gys+6;qy++)for(var qx=gxs-6;qx<=gxs+6;qx++){
        if(qx<0||qy<0||qx>=MAP.w||qy>=MAP.w)continue;
        out.slabNear+=(MAP.ceilSlab[qy*MAP.w+qx]&1);
      }
    }
  }
  /* WHERE THE DECK ENDS OVER THE LENS (#529, and #421 criterion 3 before it). The seat is where the deal
     parked the player, not where a storey is best seen: a seat standing under a deck that goes on forever
     holds an underside but shows no edge of one. This is the soffit search from the cap route - same
     three criteria (a column a body can stand in, its ceiling flagged by the byte above, and one of the
     four bearings whose run of flagged columns STOPS inside 12 m, so the frame contains where the deck
     ends) and the same scoring, so the pose this read times and the picture tools/livecap.js soffit
     writes cannot disagree about where the camera was. */
  out.deck=null;
  if(MAP.ceilSlab){var ND=MAP.w,nc=MAP.cell.length,DXd=[1,-1,0,0],DYd=[0,0,1,-1],bd=null;
    for(var i4=0;i4<nc;i4++){
      if(!(MAP.ceilSlab[i4]&1))continue;
      var cx4=i4%ND,cy4=(i4/ND)|0,px4=cx4+0.5,py4=cy4+0.5,dd4=Math.hypot(px4-x,py4-y);
      if(isSolid(px4,py4)||dd4>24)continue;
      var zU=ceilAt(px4,py4),dz=zU-(floorAt(px4,py4)+cfg.eye);
      if(dz<0.2)continue;
      for(var s4=0;s4<4;s4++){var dx4=DXd[s4],dy4=DYd[s4],de=0,stop=0;
        for(var t4=0.25;t4<=12;t4+=0.25){
          var gx=Math.floor(px4+dx4*t4),gy=Math.floor(py4+dy4*t4);
          if(gx<0||gy<0||gx>=ND||gy>=ND)break;
          if(MAP.cell[gy*ND+gx])break;                    // a wall ends the view, not the deck
          if(!(MAP.ceilSlab[gy*ND+gx]&1)){de=t4;stop=1;break;}
        }
        if(!stop||de<0.75)continue;
        var sc=dz*(1/0.75-1/de)-0.004*dd4;
        if(!bd||sc>bd.sc)bd={x:cx4,y:cy4,dx:dx4,dy:dy4,de:de,zU:zU,dd:dd4,sc:sc};
      }
    }
    if(bd){var pzc=floorAt(bd.x+0.5,bd.y+0.5);
      out.deck={px:bd.x+0.5,py:bd.y+0.5,pz:pzc,hdg:Math.atan2(bd.dy,bd.dx),
        pitch:Math.min(0.6*BH,Math.max(0.25*BH,(bd.zU-(pzc+cfg.eye))*BH/Math.max(0.75,bd.de))),
        zU:+bd.zU.toFixed(2),de:+bd.de.toFixed(2),dd:+bd.dd.toFixed(1),
        side:bd.dx>0?'+x':bd.dx<0?'-x':bd.dy>0?'+y':'-y',
        slabAt:MAP.ceilSlab[(Math.floor(bd.y+0.5))*MAP.w+Math.floor(bd.x+0.5)]&1};
    }
  }
  /* pos = where in this round's visit order the sample ran; px/py/pz move the LENs off the seat (the
     deck pair below is posed where a deck ends overhead, not where the deal parked the body); off=1
     times the frames with the underside fetch switched off, the shipped build's own A/B back. */
  var SB0=SLABUND;
  function sample(tag,ang,pitch,n,pos,px,py,pz,off){
    if(off)SLABUND=0;
    DEV.cam(px===undefined?x:px,py===undefined?y:py,pz===undefined?z:pz,ang,pitch);
    var w0=performance.now(); DEV.tick(1);         // the RE-POSE term: what arriving at this view costs
    (warm[tag]=warm[tag]||[]).push(performance.now()-w0);
    DEV.tick(1);                                  // settle, exactly the second half of the old tick(2)
    var t0=performance.now();
    for(var i=0;i<n;i++) DEV.tick(1);
    (acc[tag]=acc[tag]||[]).push((performance.now()-t0)/n);
    if(pos!==undefined)(posat[tag]=posat[tag]||[]).push(pos);   // where in this round's visit order it ran
    (nsp[tag]=nsp[tag]||[]).push(DEV.stats().drawCalls);   // sprites actually drawn in that frame
    if(off)SLABUND=SB0;                             // restored before anything else can read it
  }
  /* A TURN whose PREDECESSOR pose is always a DIFFERENT pose. warm.dealt is not one: in the rotating arm
   * order hold sits immediately before dealt in EVERY round, and hold IS the dealt pose - so the first
   * tick the dealt arm times is a HELD frame wearing a turn's name, which is how the cross-sector row
   * priced the frame that turns at 0.53x a held frame for a term that was never a turn (#933 review).
   * PARK takes the camera a quarter turn away and ticks once, UNTIMED, so the timed frame always starts
   * from a view the frame before it did not have. Its held term is the dealt pose timed exactly as the
   * dealt arm times it, so a park leaking past the settle shows as a gap between arms.turn and arms.dealt. */
  function turnArm(tag,park,ang,pitch,n){
    DEV.cam(x,y,z,park,pitch); DEV.tick(1);
    DEV.cam(x,y,z,ang,pitch);
    var w0=performance.now(); DEV.tick(1);
    (warm[tag]=warm[tag]||[]).push(performance.now()-w0);
    DEV.tick(1);
    var t0=performance.now();
    for(var i=0;i<n;i++) DEV.tick(1);
    (acc[tag]=acc[tag]||[]).push((performance.now()-t0)/n);
    (nsp[tag]=nsp[tag]||[]).push(DEV.stats().drawCalls);
  }
  function med(a){var s=a.slice().sort(function(p,q){return p-q});var m=s.length>>1;
    return s.length%2?s[m]:0.5*(s[m-1]+s[m]);}
  /* THE STOREY AT A HEADING THAT IS NOT THE QUESTION (#529 Done-when 2).
     The up arm tilts the eye at the slab from the DEALT heading, so its ratio against the dealt arm
     carries two changes at once - the bearing the deal authored, and the pitch. What #529 still owes
     is the pitch ALONE: one frame containing a storey overhead and one not, at a heading held fixed.
     upPin is that arm - the pinned literal heading, which every sector takes identically, with the
     eye on the slab - and its twin is the pinned level arm. Their quotient is the price of a deck
     over the lens with no bearing in it, and no second js/ tree in it either. The hold arm stays the
     timer's mirror, so the read checks itself before it prices anything. */
  var UP=BH*${YAWUP}, arms=[['dealt',dealt,0],['pinned',${PINHEAD},0],['up',dealt,UP],['upPin',${PINHEAD},UP],['hold',dealt,0]];
  /* THE DECK PAIR (#529's question, posed where its subject actually is). Three arms at ONE pose - the
     column the search above flagged, facing along the bearing whose run of undersides stops inside 12 m:
       deckLvl   the eye level at that heading            - the frame without the underside in it
       deckUp    the SAME position, heading and deal, the eye on the underside - the frame WITH it
       deckSlab  deckUp's frame with SLABUND=0, the shipped build's own A/B back to the picture before
                 #421, where a floor over your head wears the level's ceiling sheet. Its quotient is the
                 underside's own drawing cost, with no geometry, camera or deal in it.
     All three rotate through the same slots as the seat arms, so they are timed in the same order and
     the same drift as every other arm in this read. */
  if(out.deck&&out.deck.slabAt){var D=out.deck;
    arms.push(['deckLvl',D.hdg,0,D.px,D.py,D.pz]);
    arms.push(['deckUp',D.hdg,D.pitch,D.px,D.py,D.pz]);
    arms.push(['deckSlab',D.hdg,D.pitch,D.px,D.py,D.pz,1]);
  }
  var PARK=dealt+Math.PI/2;     // a quarter turn away: the turn a sweeping player actually makes per frame
  for(var r=0;r<${R};r++){
    turnArm('turn',PARK,dealt,0,${N});
    for(var k=0;k<arms.length;k++){var a=arms[(k+r)%arms.length];
      sample(a[0],a[1],a[2],${N},undefined,a[3],a[4],a[5],a[6]);}
  }
  var S=${S}, step=2*Math.PI/S;
  function perm(n,seed){var a=[],i,j,t,s=(seed>>>0)||1;
    for(i=0;i<n;i++)a.push(i);
    for(i=n-1;i>0;i--){s=(Math.imul(s,1103515245)+12345)>>>0; j=s%(i+1); t=a[i]; a[i]=a[j]; a[j]=t;}
    return a;}
  for(var q=0;q<${R};q++){ var pm=perm(S,${SEED0}+q*7919);
    for(var k2=0;k2<S;k2++){ var h=pm[k2]; sample('c'+h,dealt+h*step,0,${M},k2); }
  }
  var cmed=[]; for(var k3=0;k3<S;k3++) cmed.push(med(acc['c'+k3]));
  var iHi=0,iLo=0;
  for(var k4=1;k4<S;k4++){ if(cmed[k4]>cmed[iHi]) iHi=k4; if(cmed[k4]<cmed[iLo]) iLo=k4; }
  out.circle=cmed; out.S=S; out.iHi=iHi; out.iLo=iLo;
  out.hiSpr=med(nsp['c'+iHi]); out.loSpr=med(nsp['c'+iLo]);
  // the two extremes get a baseline of their own, timed exactly like the ablations beside them
  var aHi=dealt+iHi*step, aLo=dealt+iLo*step;
  for(var q3=0;q3<${R};q3++){
    if(q3%2){ sample('b_lo',aLo,0,${M}); sample('b_hi',aHi,0,${M}); }
    else    { sample('b_hi',aHi,0,${M}); sample('b_lo',aLo,0,${M}); }
  }
  // DONE-WHEN 2: price every switchable pass at BOTH extremes. A pass that costs the same at each is
  // not the swing; a pass whose OFF half closes the gap between the headings IS the swing.
  var AB=${AB};
  var snap={gndtex:GNDTX,gndfar:GNDFB,shadow:SHADOW,glow:GQ.glow,bloom:GQ.bloom,dmax:GQ.dmax};
  /* A raw arm is switched by ASSIGNING a script-scope name, so its shipped value has to be read off the
     page the same way (AB[p][3] is the name, AB[p][4] the value read back before anything was touched). */
  function rawGet(e){ try { return (new Function('return ' + e))(); } catch (err) { return undefined; } }
  function armSet(p,v){ if(p[3]) { try { (new Function('v', p[3] + '=v'))(v); } catch (err) { out.abErr=String(err); } }
                         else DEV.set(p[1], v); }
  for(var pz=0;pz<AB.length;pz++) if(AB[pz][3]) AB[pz][4]=rawGet(AB[pz][3]);
  // a raw switch that reads back nothing did not arm, and an arm that never moved the page is a row about nothing
  out.rawErr=AB.filter(function(p){ return p[3] && p[4] === undefined; }).map(function(p){ return p[0]+':'+p[3]; });
  out.snap=snap;
  /* One arm's two headings plus its INERT control's two headings, interleaved so the pair and its
   * control occupy the same two slots of the same round. armSet(p,back) is the inert arm: for a DEV
   * register that re-writes the snapshot, for a raw one it re-assigns the value rawGet read off the
   * page, so the mechanism runs and the picture does not change. */
  for(var q1=0;q1<${R};q1++) for(var p=0;p<AB.length;p++){
    var nm=AB[p][0], reg=AB[p][1], offv=AB[p][2], first=(q1+p)%2, back=AB[p][3]?AB[p][4]:snap[reg];
    /* off and its inert control ALTERNATE at each heading (arm,control,arm,control) so both pairs have
     * the SAME two-sample separation and the same number of switch operations per sample: a drift that
     * is linear in position within the round then biases the two pairs by the same amount and cancels
     * in their difference, which is what makes "0% closed" mean the switch did nothing. */
    armSet(AB[p],offv); sample(nm+(first?'_lo':'_hi'),first?aLo:aHi,0,${M}); armSet(AB[p],back);
    armSet(AB[p],back); sample('nil_'+nm+(first?'_lo':'_hi'),first?aLo:aHi,0,${M});
    armSet(AB[p],offv); sample(nm+(first?'_hi':'_lo'),first?aHi:aLo,0,${M}); armSet(AB[p],back);
    armSet(AB[p],back); sample('nil_'+nm+(first?'_hi':'_lo'),first?aHi:aLo,0,${M});
  }
  for(var t in acc) out.arms[t]=acc[t];
  out.warm=warm; out.pos=posat;
  out.buf=[BW,BH]; out.tier=DEV.stats().tier; out.gfx=st.gfx;
  return out;})()`;
}

const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1]
  : 0.5 * (s[s.length / 2 - 1] + s[s.length / 2]); };
const med = a => +median(a).toFixed(2);
const ID_TOL = 0.10;                              // how far one pose may time from itself, in x
const YAW_FLAT = +(process.env.YAW_FLAT || 1.35);  // at or below this, a whole turn at one seat is FLAT

async function cost(o) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'livecost-'));
  const deadline = Date.now() + (+o.timeout || 240) * 1000;
  const page = await openPage(o.url, profile, deadline);
  const rows = [];
  try {
    for (const lvl of o.levels) {
      if (Date.now() > deadline - 12000) { rows.push({ level: lvl, error: 'deadline' }); break; }
      await page.goto(o.url);
      if (!rows.length && !(await page.evaluate('!!(window.DEV && DEV.on)')))
        throw new Error(o.url + ' is not a ?dev=1 page (js/90_dev.js stayed inert)');
      const v = await page.evaluate(costRoute({ level: lvl, frames: o.frames, rounds: o.rounds,
        yawFrames: o.yawFrames, yawSamples: o.yawSamples, passes: o.passes !== false }));
      rows.push(Object.assign({ level: lvl }, v));
    }
  } finally {
    page.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }

  let swung = 0, ident = 0, drift = 0, paid = 0, flatN = 0, worst = null, spreadN = 0;
  /* HOW MANY HEADINGS PAY, AND WHICH END CARRIES THE SWING (#728 Done-when 1). The row has always
   * printed the circle's extremes, so "a 4x swing" has always read as if one direction were slow. It
   * can equally be one direction being FAST - a short sight line whose culled spans make the frame
   * cheap - and those two shapes have different fixes: a dear bearing says a pass pays there, a cheap
   * bearing says every OTHER bearing is the seat's real price and there is no payer to name. The seat's
   * own median is the only thing that tells them apart, so count headings against it. */
  let dearHead = 0, cheapHead = 0, headN = 0, dearEnd = 0, cheapEnd = 0;
  const shapeList = [];
  let pairHeld = 0, pairSwap = 0, pairFlat = 0;      // what the re-timed pair said, per sector
  const swapList = [];
  /* Every ablation, at every sector whose pair held. The closing row names ONE pass, and naming the
   * single biggest closure across four seats is how a small denominator (L2's gap can be 11 ms while
   * L0's is 28) gets reported as the answer - so the pass is chosen by the MEDIAN closure across the
   * seats and every seat's own figure is printed beside it. */
  const abAll = {};
  const ctlBad = [];          // arms whose inert control never got sampled: closed would be a bare difference
  const ctlSpread = [];       // how far the inert controls inside one sector disagree, in ms
  const ctlFloors = [];       // every inert control's paired gap, all sectors: this run's floor
  const nilAll = { hi: [], lo: [] };      // every inert SAMPLE, flat: the identity spread's raw material
  const nilSlot = { hi: [], lo: [] };   // per-ARM median ms of the SHIPPED frame, one entry per arm/sector
  let ctlSum = [];            // the sum of median closures, per sector: over 1.0 cannot be additively true
  /* How many sectors the pass split is actually allowed to speak from - `held` AND `ctlOk`. The named
   * pass is already gated on both (#936 review), but the additivity census was not: a sector that prints
   * "this sector attributes NOTHING below" still fed a share into "the arms sum to L2 33%", so the
   * closing sentence could read "this line over-attributes" about a sector that attributes nothing, and
   * "no switch closes a quarter" could be reported for a run in which NO switch was ever testable.
   * One counter, both gates. (#936 review, the two follow-ups it left open.) */
  let attributed = 0;
  /* #529: how many sectors the storey pair can actually speak from, and how many of those are over
   * the 1.5x bar the issue set as reproduce-or-retire. */
  let deckN = 0, deckOver = 0, armN = 0; const storeyList = [];
  for (const r of rows) {
    if (r.error) { console.log('COST L' + r.level + ' ERROR ' + r.error); continue; }
    const a = r.arms, dealt = r.p.ang, S = r.S || 8;
    const dms = med(a.dealt), pms = med(a.pinned), ums = med(a.up), hms = med(a.hold), oms = med(a.upPin);
    /* THE STOREY'S PRICE AT A HELD HEADING (#529): one position, one deal, one heading - the pinned
     * literal, which is the same number in every sector - and the only difference between the two
     * arms is whether the frame holds the deck overhead. upR above is the dealt-heading A/B and
     * carries the bearing in it; this one is the pitch term alone. */
    const storeyR = oms / Math.max(1e-6, pms);
    const circle = []; for (let k = 0; k < S; k++) circle.push(med(a['c' + k]));
    const differs = Math.abs(Math.atan2(Math.sin(dealt - PINHEAD), Math.cos(dealt - PINHEAD))) > 1e-6;
    const ratio = dms / Math.max(1e-6, pms);
    const upR = ums / Math.max(1e-6, dms);
    const lo = Math.min.apply(null, circle), hi = Math.max.apply(null, circle);
    if (differs && ratio >= LIVE_SWING) swung++;
    /* The timer checked against itself, in EVERY sector: `hold` is the dealt pose timed again in a
     * different slot of the same round, so the identity pair no longer depends on a sector happening
     * to face the pinned 0.6 rad - and on the build that ships none of the four does, which is how a
     * #728 circle table printed with no self-check behind it at all. */
    const idR = dms / Math.max(1e-6, hms), spread = hi / Math.max(1e-6, lo);
    ident++; if (!(Math.abs(idR - 1) <= ID_TOL)) drift++;
    if (spread >= YAW_FLAT) { paid++; spreadN++; } else flatN++;
    /* The same circle read against the seat's MEDIAN rather than against its own cheapest sample.
     * `spread` is hi/lo, so one cheap sample inflates it without any heading getting dearer. */
    const srt = circle.slice().sort((p, q) => p - q);
    const cmed = srt.length & 1 ? srt[srt.length >> 1] : (srt[srt.length / 2 - 1] + srt[srt.length / 2]) / 2;
    const dearR = hi / Math.max(1e-6, cmed), cheapR = cmed / Math.max(1e-6, lo);
    const payN = circle.filter(v => v >= YAW_FLAT * cmed).length;
    const cheapN = circle.filter(v => v * YAW_FLAT <= cmed).length;
    headN += S; dearHead += payN; cheapHead += cheapN;
    if (dearR > cheapR) dearEnd++; else cheapEnd++;
    shapeList.push('L' + r.level + ' median ' + cmed.toFixed(1) + ' ms, ' + payN + '/' + S +
      ' headings dear (max ' + dearR.toFixed(2) + 'x) and ' + cheapN + '/' + S + ' cheap (min ' +
      cheapR.toFixed(2) + 'x)');
    /* #728, the question the circle has never actually timed. Every arm above re-poses, SETTLES for two
     * frames, and then times the frames AFTER the settle - so every number in this read is the cost of a
     * HELD frame at some heading. A player sweeping a room does not get held frames: while the hand is
     * moving, EVERY frame is a first frame after a pose change. `warm` is that frame - the first tick
     * after DEV.cam, timed inside the same sample() call as the steady frames beside it, so the pair is
     * paired by construction, not by an ordering trick. If it costs what the frames after it cost, the
     * turn is free and the sweep's spread has to be a held-frame property; if it costs more, the hitch a
     * player feels while turning is priced, and the heading spread is beside the point. */
    const warm = r.warm || {}, posat = r.pos || {};
    const m2 = v => (v && v.length ? med(v) : NaN);
    const cat = (map, k) => (map['c' + k] || []);
    const wCircle = []; for (let k = 0; k < S; k++) wCircle.push(m2(cat(warm, k)));
    const allW = [], allS = [];
    for (let k = 0; k < S; k++) { allW.push.apply(allW, cat(warm, k)); allS.push.apply(allS, a['c' + k] || []); }
    const turnMs = m2(allW), steadyMs = m2(allS), turnR = turnMs / Math.max(1e-6, steadyMs);
    const wFin = wCircle.filter(isFinite);
    const wLo = wFin.length ? Math.min.apply(null, wFin) : NaN, wHi = wFin.length ? Math.max.apply(null, wFin) : NaN;
    const wSpread = wLo > 0 ? wHi / wLo : NaN;
    /* The ORDER effect, priced instead of argued. The sweep visits headings in a shuffled order, which
     * removes any systematic pairing of a heading with a transition, but it does not remove a drift that
     * belongs to the round itself. Split every sweep sample by where in its round's visit order it ran. */
    const h1 = [], h2 = [];
    for (let k = 0; k < S; k++) {
      const v = a['c' + k] || [], p = cat(posat, k);
      for (let i = 0; i < v.length; i++) { if (p[i] === undefined) continue; (p[i] < S / 2 ? h1 : h2).push(v[i]); }
    }
    const ord1 = m2(h1), ord2 = m2(h2), ordR = ord1 / Math.max(1e-6, ord2);
    /* ONE POSE, TWO WINDOWS. Heading 0 of the circle IS the dealt pose (the sweep starts at `dealt` and
     * steps by 0), so it is the same frame the `dealt` and `hold` arms time - but the circle samples it
     * through M frames per arm and the named arms through N. If ms/frame depends on how many frames a
     * sample averages, the two halves of this read are not comparable in absolute ms and the sweep's
     * figures cannot be set beside the dealt/pinned ratio. This prices that instead of leaving it to the
     * reader, and it is what made an earlier round of this issue compare a 4-frame window to a 24-frame
     * one and call the difference a bearing. */
    const winSame = m2(a.c0), winR = winSame / Math.max(1e-6, dms);
    /* frames PER SAMPLE in each half of this read - the two halves are allowed to differ, and when they do
     * no absolute ms/frame may be compared across them (#728: an earlier round set a 4-frame circle window
     * beside 12-frame arms and called the difference a bearing). */
    const winM = +o.yawFrames || 3, winN = +o.frames || 4;
    console.log('COST L' + r.level + ' ' + r.name + ' seat ' + r.p.x.toFixed(2) + ',' + r.p.y.toFixed(2) +
      ' dealt ' + dealt.toFixed(3) + ' rad (' + (differs ? 'a turned seat' : 'the pinned heading itself') +
      ')  dealt ' + dms + '  pinned ' + pms + '  up ' + ums + '  hold ' + hms + ' ms/frame | dealt/pinned ' + ratio.toFixed(2) +
      'x, turned up ' + upR.toFixed(2) + 'x, one pose twice ' + idR.toFixed(2) + 'x, yaw circle ' + S + ' headings '
      + lo.toFixed(2) + '-' + hi.toFixed(2) + ' ms/frame, spread ' + spread.toFixed(2) + 'x, median '
      + cmed.toFixed(2) + ' (' + dearR.toFixed(2) + 'x dear end, ' + cheapR.toFixed(2) + 'x cheap end)  [' +
      r.tier + '/' + r.gfx + ' ' + r.buf.join('x') + ', layout ' + r.layout + ', ' + a.dealt.length + ' round(s), headings visited in a fresh seeded order every round' +
      (Math.abs(idR - 1) <= ID_TOL ? '' : ', IDENTITY DRIFT ' + idR.toFixed(2) + 'x') + ']');
    /* THE DECK PAIR: one pose the census flagged, three arms, two quotients.
       pitchR  = deckUp / deckLvl   the same lens, heading and deal, the eye on the underside or level.
       fetchR  = deckUp / deckSlab  the identical frame with the underside fetch on and off (#421's own
                                   A/B), so this one carries NOTHING but drawing the deck overhead.
       The pair is only a storey read when the column under the lens has the underside bit set - which
       the search guarantees out of the box, and which is re-read off MAP.ceilSlab after the pose, so a
       pose that walked off the deck (DEV.cam snaps a solid target to the nearest open cell) is caught. */
    const dLms = m2(a.deckLvl), dUms = m2(a.deckUp), dSms = m2(a.deckSlab);
    const deckRan = !!(a.deckUp && a.deckUp.length && a.deckLvl && a.deckLvl.length);
    const pitchR = dUms / Math.max(1e-6, dLms), fetchR = dUms / Math.max(1e-6, dSms);
    const deckOn = deckRan && !!r.deck && !!r.deck.slabAt;
    if (a.upPin && a.upPin.length) armN++;
    if (deckOn) { deckN++; if (Math.max(pitchR, fetchR) >= STOREY_BAR) deckOver++; }
    storeyList.push('L' + r.level + ' ' + (deckOn
      ? pitchR.toFixed(2) + 'x pitched up / ' + fetchR.toFixed(2) + 'x fetch'
      : (deckRan ? 'POSED OFF DECK - EXCLUDED' : 'no deck edge found')));
    console.log('COST L' + r.level + '   DECK CENSUS (#529, keyed on MAP.ceilSlab bit 0, the byte the '
      + 'underside pass reads at js/40_render.js:2406 and :3768): the seat\'s own column '
      + (r.slab ? 'CARRIES a deck (drawn ceiling ' + r.zU + ' m, ' + r.zown
        + ' m above its own fz+cz clearance)' : 'carries no deck (' + r.zU + ' m drawn, ' + r.zown
        + ' m of clearance above the floor)') + '; ' + r.slabNear + ' flagged column(s) in the 13x13 '
      + 'around it, ' + r.slabMap + ' on the whole grid. '
      + (r.deck ? 'Pose the pair is timed at: ' + r.deck.px.toFixed(2) + ',' + r.deck.py.toFixed(2)
        + ' facing ' + r.deck.side + ', underside at z ' + r.deck.zU + ' m, its edge at ' + r.deck.de
        + ' m, ' + r.deck.dd + ' m from the seat, bit at that column = ' + r.deck.slabAt + '.'
        : 'NO COLUMN IN RANGE offers a flagged cell whose underside stops inside 12 m, so this sector '
          + 'cannot price a storey and is named as excluded in the verdict.'));
    console.log('COST L' + r.level + '   STOREY AT A HELD HEADING (#529): at the seat, level at the pinned '
      + 'heading ' + PINHEAD.toFixed(3) + ' rad ' + pms.toFixed(2) + ' ms/frame, the same seat turned up '
      + 'at what is over it ' + oms.toFixed(2) + ', ' + storeyR.toFixed(2) + 'x. At the deck pose: eye '
      + 'level ' + dLms.toFixed(2) + ', eye on the underside ' + dUms.toFixed(2) + ' - ' + pitchR.toFixed(2)
      + 'x for the pitch alone with a deck overhead - and the SAME frame with SLABUND=0 '
      + (isFinite(dSms) ? dSms.toFixed(2) : 'not timed') + ', ' + fetchR.toFixed(2)
      + 'x for the underside\'s own fetch. The bar is ' + STOREY_BAR.toFixed(2) + 'x.'
      /* A fetch A/B whose two arms differ by ONE BYTE and disagree by more than the timer's own tolerance
         is a term, not a price: it says the shipped underside pass and the pre-#421 ceiling sheet are not
         the same amount of work, which #421 never measured either way. Quote it as a term and keep the
         verdict on the bar; do not retire a cost on it. */
      + (deckOn && (fetchR < 1 - ID_TOL || fetchR > 1 + ID_TOL)
        ? ' THE ONE-BYTE FETCH A/B MOVED THE FRAME ' + fetchR.toFixed(2) + 'x, far outside the '
          + ID_TOL.toFixed(2) + 'x this run times one pose twice: the underside fetch and the ceiling sheet '
          + 'it replaces are NOT the same amount of work, and which of them is the dearer one is the next '
          + 'thing to attribute - until then it is a term this row reports and does not price.'
        : '') + (deckOn && pitchR < 1 - ID_TOL
        ? ' The pitched-up frame read CHEAPER than the level frame at the same pose (' + pitchR.toFixed(2)
          + 'x): under a deck, looking up lands on a flat far wash instead of floor and riser, so this '
          + 'sector reports no storey cost at all and no reason to go looking for one.' : ''));
    console.log('COST L' + r.level + '   THE TURN ITSELF: the first frame after a re-pose costs ' + turnMs.toFixed(2)
      + ' ms/frame against ' + steadyMs.toFixed(2) + ' for the frames that follow it (' + allW.length
      + ' re-pose frames timed beside ' + allS.length + ' held ones), ' + turnR.toFixed(2)
      + 'x (' + (turnR >= 1.15 ? 'a player mid-turn pays this on EVERY frame until the hand stops; the held-frame '
        + 'numbers above understate what a sweep costs' : 'turning is free: a frame in which the view changed costs '
        + 'what a frame in which it did not, so what this circle ranks is held-frame geometry')
      + '). The turn term by heading spans ' + wLo.toFixed(2) + '-' + wHi.toFixed(2) + ' ms, ' + wSpread.toFixed(2)
      + 'x, where the HELD term spans ' + lo.toFixed(2) + '-' + hi.toFixed(2) + ' ms, ' + spread.toFixed(2) + 'x.\n'
      + '   ONE POSE, TWO WINDOWS: heading 0 of the circle IS the dealt pose, timed here through '
      + winM + ' frames per sample and by the dealt arm through ' + winN + ' - ' + winSame.toFixed(2)
      + ' against ' + dms.toFixed(2) + ' ms/frame, ' + winR.toFixed(2) + 'x for the SAME frame. '
      + (winSame > 0 && winR >= 1 - ID_TOL && winR <= 1 + ID_TOL
        ? 'The two windows price one identical frame the same, so this read\'s ms/frame is window-insensitive '
          + 'at these two widths and arms timed through either one may be compared.'
        : winM === winN
          // equal windows: whatever is left is NOT a window effect, and saying so is the whole point
          ? 'Both halves used the SAME window (' + winN + ' frames), so this gap is not a window effect at '
            + 'all: one pose read ' + (winR < 1 ? 'cheaper' : 'dearer') + ' in the sweep than in the named-arm '
            + 'loop is a POSITION effect - the circle runs after the arms, and a run that is cheaper (or '
            + 'dearer) later in itself puts every absolute ms in this read at the mercy of where in the run it '
            + 'was taken. Only terms paired inside ONE sample - the turn term above, the slot-trading pair '
            + 'below - are free of it; ratios across the two halves are not. '
          : 'A sample that costs ' + (winR < 1 ? 'less' : 'more') + ' the fewer frames it averages is a sample '
            + 'whose cost ' + (winR < 1 ? 'RISES' : 'FALLS') + ' across it, so no absolute ms in this read may '
            + 'be set beside another arm\'s unless the two used the same window; ratios inside one window still '
            + 'mean what they say.')
      + '\n'
      + '   Visit-order control: the first half of each round\'s visit order costs ' + ord1.toFixed(2)
      + ' ms/frame and the second half ' + ord2.toFixed(2) + ' (ratio ' + ordR.toFixed(2)
      + 'x) - a round that drifts during itself can put a heading at the top of the table with no bearing '
      + 'behind it, which is what the pair below is for.');
    if (spread < YAW_FLAT) continue;
    const wr = v => ((v % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    /* PAIRED, not a difference of medians. `b_hi` and `b_lo` are one sample per round and the two trade
     * slots every round, so a cost that belongs to the SLOT - which half of the round you ran in -
     * cancels in the per-round difference and survives a difference of medians. With an odd round
     * count it survives the difference of medians badly: three of five rounds put one heading first and
     * the median of each arm then reports the slot, not the heading, which is exactly what the first
     * 16-heading read of #728 did (its pair came back NEGATIVE in all four sectors, -16.8 to -29.3 ms,
     * while the sweep it was meant to confirm had come back positive by 44-56 ms). */
    const pr = (a.b_hi || []).map((v, i) => v - (a.b_lo || [])[i]);
    const bhi = med(a.b_hi), blo = med(a.b_lo);
    const gap = pr.length ? pr.reduce((s, v) => s + v, 0) / pr.length : 0;
    const sgap = hi - lo;                                  // what the sweep claimed the gap was
    /* The FLOOR, pooled. Every nil_* sample below is the SAME frame - the shipped one at one of the two
     * headings - so all of one heading's inert samples are estimates of one quantity and belong in ONE
     * median over arms x rounds. Taken per arm the floor was as noisy as the gap it subtracts: one sector
     * put the eight inert paired gaps at 3.2-34.7 ms and the arm beside the 34.7 read "159% closed". That
     * is a subtraction of two noisy numbers, not a result. Pooled, the same samples give one floor per
     * sector with 8x the samples behind it; the per-arm paired gaps stay, but only as the noise band they
     * are. (#936 review: an inert switch read the same closure as the two shadow arms that moved the page.) */
    const nilHiA = [], nilLoA = [], armFloors = [];
    for (const p of PASS_AB) {
      const nh = a['nil_' + p[0] + '_hi'] || [], nl = a['nil_' + p[0] + '_lo'] || [];
      nilHiA.push.apply(nilHiA, nh); nilLoA.push.apply(nilLoA, nl);
      nilAll.hi.push.apply(nilAll.hi, nh); nilAll.lo.push.apply(nilAll.lo, nl);
      if (nh.length) nilSlot.hi.push(med(nh));      // ONE number per arm: the shipped frame as this slot
      if (nl.length) nilSlot.lo.push(med(nl));      // of the ablation loop timed it
    }
    const ctlGap = (nilHiA.length && nilLoA.length) ? med(nilHiA) - med(nilLoA) : NaN;
    const ab = PASS_AB.map(p => {
      const q = (a[p[0] + '_hi'] || []).map((v, i) => v - (a[p[0] + '_lo'] || [])[i]);
      const g = q.length ? q.reduce((s2, v) => s2 + v, 0) / q.length : NaN;
      /* The INERT control beside this arm: the same switch armed the same way with the value the page
       * already holds, so the picture is the shipped one. closed is (floor - off) / gap, NOT (b-pair -
       * off) / gap: the latter credits an arm with the milliseconds the run spent between its two loops,
       * which is how a switch that changes nothing closed 59-64% of a 47 ms gap in review (#936). A
       * missing control is vacuity, not a zero. */
      const nq = (a['nil_' + p[0] + '_hi'] || []).map((v, i) => v - (a['nil_' + p[0] + '_lo'] || [])[i]);
      const ng = nq.length ? nq.reduce((s2, v) => s2 + v, 0) / nq.length : NaN;
      armFloors.push(ng);
      return { name: p[0], gap: g, armFloor: ng, floor: ctlGap,
        closed: (gap > 0.5 && isFinite(ctlGap)) ? (ctlGap - g) / gap : 0 };
    }).filter(x => (a[x.name + '_hi'] || []).length && isFinite(x.gap));
    const noCtrl = ab.filter(x => !isFinite(x.armFloor)).map(x => 'L' + r.level + ' ' + x.name);
    ctlBad.push.apply(ctlBad, noCtrl);
    const floors = armFloors.filter(isFinite);
    if (isFinite(ctlGap)) ctlFloors.push(ctlGap);
    if (floors.length) ctlSpread.push(Math.max.apply(null, floors) - Math.min.apply(null, floors));
    /* The identity control for the ablation loop, built from what it already times. Every nil_* sample IS
     * the shipped frame, and the eight arms' controls are spread across the loop's slots, so the ratio
     * between the dearest and cheapest of them is the timer's own spread INSIDE the loop that decides
     * which pass pays - the thing `hold` prices for the named arms and the `one pose twice` column
     * reports. It costs no extra ticks: it is the same samples, grouped. */
    /* A control has to reproduce the gap it is being subtracted from. If every inert sample of the
     * ablation loop prices the two headings at the SAME money while the sweep and the b-pair say they
     * differ by 37 ms, the gap is simply not there any more by the time this loop runs - the run got
     * cheaper (measured on a 2-round config: the FIRST nil pair read 43 ms, the next seven read 0.6-2.0,
     * and the same pose also read 63.79 ms in the named-arm loop against 25.14 in the later sweep). Then
     * (floor - off) / gap is arithmetic on a term the run no longer contains, and the biggest closure on
     * the line is where in the loop the arm sat. Say so and refuse to attribute from this sector: an
     * unpriced sector is honest, a 98% closure made of drift is a fake result (#936 review). */
    const ctlOk = isFinite(ctlGap) && ctlGap >= 0.5 * gap && ctlGap <= 1.8 * gap;
    const held = gap >= Math.min(4, 0.25 * sgap), swapped = gap <= -0.25 * sgap;
    if (held) pairHeld++; else if (swapped) { pairSwap++; swapList.push('L' + r.level); } else pairFlat++;
    console.log('COST L' + r.level + '   ms/frame by heading: ' + circle.map((v, k) =>
      wr(dealt + k * 2 * Math.PI / S).toFixed(2) + ':' + v.toFixed(1)).join('  ')
      + '\n   the heading that pays is ' + wr(dealt + r.iHi * 2 * Math.PI / S).toFixed(3) + ' rad at '
      + hi.toFixed(2) + ' ms against ' + lo.toFixed(2) + ' at ' + wr(dealt + r.iLo * 2 * Math.PI / S).toFixed(3)
      + '; sprites drawn ' + r.hiSpr + ' vs ' + r.loSpr + '.\n   RE-TIMED as a PAIR that trades slots every '
      + 'round, paired difference of the two arms (a slot cost cancels in it; the two medians alone are '
      + bhi.toFixed(2) + '/' + blo.toFixed(2) + ' and are NOT the estimate): ' + gap.toFixed(2)
      + ' ms against the sweep\'s ' + sgap.toFixed(2) + ' -\u003e ' + (held
        ? 'the slow heading of the sweep is still slow beside the fast one: this is a bearing in the level'
        : swapped
          ? 'the two extremes SWAPPED places: what the sweep ranked was the visit, not the bearing'
          : 'the two extremes are the SAME PRICE beside each other: the sweep spread, the pair does not')
      + (held ? '.\n   Pass split at the two extremes (gap ' + gap.toFixed(2) + ' ms, and nothing off -> gap '
        + (isFinite(ctlGap) ? ctlGap.toFixed(1) + ' ms' : 'NOT TIMED') + ' for the ' + floors.length
        + ' inert control(s) run beside these arms' + (floors.length > 1 ? ', spread '
          + (Math.max.apply(null, floors) - Math.min.apply(null, floors)).toFixed(1) + ' ms' : '')
        + '): '
        + ab.map(x => x.name + ' off -> gap ' + x.gap.toFixed(1) + ' ms, '
          + (isFinite(x.armFloor) ? x.armFloor.toFixed(1) + ' nothing, ' : 'NO CONTROL, ')
          + (100 * x.closed).toFixed(0) + '% closed').join(', ')
        + (ctlOk ? '' : '\n   BUT THIS LINE PRICES NOTHING: the inert controls here land at ' + ctlGap.toFixed(1)
          + ' ms of paired gap while this seat\'s own pair is ' + gap.toFixed(1) + ' ms, so by the time the '
          + 'ablation loop ran the two headings cost the SAME money and there is no gap left to close. '
          + 'Every % above is then a share of drift, not of a pass, and this sector attributes NOTHING '
          + 'below. Raise --frames and --rounds so the run is warm and steady before it ablates.')
      : '.\n   No pass is named here: the sweep\'s two extremes do not reproduce as a gap when they are '
        + 'timed beside each other, so there is nothing to attribute.')
      );
    if (held && ctlOk) {
      attributed++;
      for (const x of ab) {
        if (!worst || x.closed > worst.closed) worst = Object.assign({}, x, { level: r.level, seatGap: gap });
        (abAll[x.name] = abAll[x.name] || []).push({ level: r.level, closed: x.closed, gap: gap });
      }
      /* Every arm on this line claims a share of ONE gap. Five shares that sum past a whole gap is
       * arithmetic that cannot be additively true, and it is what the #936 review found (farband 54,
       * glow 60, bloom 57, decals 55, shadows 67 of one 48 ms gap). With the control subtracted the
       * same claim should come down; if it still sums past 1.3 the row over-attributes and the reader
       * has to be told, because the closing sentence names only the biggest one. A sector whose own
       * control says the gap is gone is EXCLUDED here, not counted: a share of drift cannot sum to an
       * over-attribute, and a census about a refused sector is a census about nothing. */
      ctlSum.push({ level: r.level, sum: ab.reduce((s, x) => s + x.closed, 0), n: ab.length,
        floor: isFinite(ctlGap) ? ctlGap : NaN, gap: gap });
    }
  }
  if (page.pageErrors.length) console.log('NOTE page exceptions: ' + page.pageErrors.slice(0, 3).join(' | '));
  if (!ident) {
    console.log('LIVECOST nothing was timed, so the timer was never checked against itself - no ratio '
      + 'below means anything. FAILURE, not a clean bill.');
    process.exitCode = 1;
    return rows;
  }
  if (drift) {
    console.log('LIVECOST ' + drift + ' of ' + ident + ' sector(s) timed ONE POSE ' + ID_TOL.toFixed(2) +
      'x apart across its two arms - the timer is drifting, so the dealt/pinned ratios above are not ' +
      'measurements. Raise --rounds or --frames. Vacuity is a FAILURE: a ratio that cannot tell an ' +
      'identical frame from itself cannot price a turned one.');
    process.exitCode = 1;
    return rows;
  }
  console.log('LIVECOST ' + ident + ' sector(s) timed one pose to within ' + ID_TOL.toFixed(2) +
    'x, so the timer is steady; dealt/pinned reads ' +
    rows.filter(r => !r.error).map(r => (med(r.arms.dealt) / med(r.arms.pinned)).toFixed(2) + 'x').join(' ') +
    ' in the RUNNING game, ' + swung + ' of them at or over the ' + LIVE_SWING.toFixed(2) +
    'x that would put a player-visible swing behind the harness ratio (tools/view.js `seat price`). ' +
    (swung ? 'The swing reaches the frame.' : 'The swing does not reach the frame: the harness prices a ' +
      'buffer, the player gets this.'));
  /* #529's own verdict on the one question that issue still owns: does a frame that CONTAINS a storey
   * overhead cost more than the same frame that does not? It is now taken at a pose the RENDERER's own
   * census picked - a column whose MAP.ceilSlab bit 0 is set, facing along the bearing where that flagged
   * region stops inside 12 m, so the frame holds an underside AND the edge where it ends. The first take
   * of this row posed it at the arrival seat and keyed its census on a height comparison of its own
   * (ceilPlane over fz+cz), which discards the adjacent-cell rule buildCeilSlab honours: it printed "no
   * deck" at four seats whose maps carry 68/180/105/30 flagged columns and retired a cost it had never
   * looked at (#1072 review). Two quotients per sector now: the pitch alone at a column under a deck, and
   * the underside fetch alone (SLABUND=1 against SLABUND=0, one load, one frame). A sector with no flagged
   * column in range is EXCLUDED and named - that pair would price a plain ceiling and call it a storey
   * (AGENTS.md: vacuity is a FAILURE, not a debt). */
  if (!armN)
    console.log('STOREY PRICE no sector timed the turned-up arm at all, so nothing was priced - FAILURE, '
      + 'not a clean bill.');
  else if (!deckN)
    console.log('STOREY PRICE ' + deckN + ' of ' + armN + ' sector(s) offered a column the RENDERER flags '
      + 'as having a floor over its head with that region ending inside 12 m (' + storeyList.join(' ')
      + '), so no frame in this run held an underside at all and nothing was priced. That is a FAILURE of '
      + 'the census, not a clean bill: go and look at the MAP.ceilSlab map before believing it.');
  else if (deckOver)
    console.log('STOREY PRICE ' + deckOver + ' of ' + deckN + ' sector(s) posed UNDER a flagged deck read '
      + STOREY_BAR.toFixed(2) + 'x or worse against the SAME frame without it (' + storeyList.join(' ')
      + ') - REPRODUCE: a deck overhead is dear at a held camera, and #529\'s cost branch is a player fact.');
  else
    console.log('STOREY PRICE every one of the ' + deckN + ' sector(s) posed where MAP.ceilSlab flags a '
      + 'floor over the lens read under ' + STOREY_BAR.toFixed(2) + 'x against the same frame level and '
      + 'against the same frame with the underside fetch off (' + storeyList.join(' ')
      + '), every one with its own seat pose timed twice inside ' + ID_TOL.toFixed(2) + 'x. RETIRE: at a '
      + 'held camera the frame that holds a storey costs what the frame without it costs, and the ~2x the '
      + 'node harness reports lives in that harness\'s buffer. This is the row a later change can fail.');
  if (deckOver) process.exitCode = 1;
  const S0 = (rows.find(r => !r.error) || { S: 8 }).S;
  /* Was `ab.length` read here, a const declared INSIDE the per-sector loop: on any sweep that was not
   * flat the closing verdict row threw `ReferenceError: ab is not defined` and livecap cost exited 1
   * without ever printing a verdict - which is exactly the config #728 is about, so the read regressed
   * on the path it exists to measure (#933 review, falsified by deleting only that token). Hoisted. */
  const abRan = rows.some(r => !r.error && (r.arms.farband_hi || []).length);
  /* The two shadow-half arms are switched by ASSIGNING a renderer global from the page's global scope
   * (see PASS_AB). If that assignment cannot see the binding - a renamed `let`, a build where the name is
   * gone - every sample of those arms is a sample of the SHIPPED frame and the row would read "shbuild off
   * -> 0% closed" as if it had tested something. Say which switch never armed instead. (#933 left the same
   * shape of hole with `--passes 0`; AGENTS.md: a row that has never been able to fail is not a row.) */
  const rawBad = rows.filter(r => !r.error && (r.rawErr || []).length).map(r => 'L' + r.level + ' ' + r.rawErr.join(','));
  if (rawBad.length)
    console.log('LIVECOST the raw pass switches did NOT arm in ' + rawBad.length + ' sector(s) (' + rawBad.join('; ') +
      '): those arms timed the shipped frame, so their rows below say NOTHING about the pass they name. '
      + 'Vacuity is a FAILURE, not a debt.');
  /* Object.assign({level, gap}, x) used to let x's OWN gap overwrite the seat's, so the sentence that
   * reads "closes N% of that seat's G ms heading gap" printed G as the ablated residual - 1.9 ms shown for
   * an 11.2 ms gap. seatGap carries the seat's figure and is applied LAST so x cannot overwrite it. */
  /* The inert control is the denominator's floor. If an arm was timed without one there is nothing to
   * subtract, its `closed` is the bare difference the review showed to be position, and printing it
   * beside real controls would let a row about the run masquerade as a row about a pass. */
  if (ctlBad.length)
    console.log('LIVECOST ' + ctlBad.length + ' arm(s) were timed with NO inert control beside them (' +
      ctlBad.slice(0, 8).join(', ') + (ctlBad.length > 8 ? ', ...' : '') + '): their % closed is a bare '
      + 'difference of two loops and is NOT a price. Vacuity is a FAILURE, not a debt.');
  if (ctlFloors.length)
    console.log('LIVECOST the inert controls - every one of them switching NOTHING - land at a median '
      + median(ctlFloors).toFixed(1) + ' ms of paired gap (' + ctlFloors.length + ' sector(s), one pooled '
      + 'figure each), and '
      + (ctlSpread.length ? 'spread ' + median(ctlSpread).toFixed(1) + ' ms WITHIN one sector across the '
        + 'arms on the line' : 'were run') + '. That figure is this run\'s floor: it is what an arm reads '
      + 'when it changes nothing, so every % closed above is measured as (that floor - the arm) over the '
      + 'seat\'s own paired gap, not as (the b-pair - the arm). '
      + (median(ctlSpread) > 4 ? 'The within-sector spread is over 4 ms, so the floor itself wobbles by a '
        + 'real fraction of the gap and the small closures are inside it - raise --rounds.'
        : 'The floor is flat across the arms, so a closure above a few percent is the switch, not the slot.')
      + (nilSlot.hi.length > 2 ? '\n   ONE SHIPPED FRAME, EVERY SLOT: the ' + nilSlot.hi.length + ' inert '
        + 'hi-heading samples and ' + nilSlot.lo.length + ' inert lo-heading samples are all the SAME frame,'
        + ' timed one slot apart across the loop. Their own medians are ' + med(nilAll.hi) + ' and '
        + med(nilAll.lo) + ' ms/frame, and the ' + nilSlot.hi.length + ' per-arm medians beside them span '
        + (Math.max.apply(null, nilSlot.hi) / Math.max(1e-6,
          Math.min.apply(null, nilSlot.hi))).toFixed(2)
        + 'x at the slow heading and ' + (Math.max.apply(null, nilSlot.lo) / Math.max(1e-6,
          Math.min.apply(null, nilSlot.lo))).toFixed(2)
        + 'x at the fast one. That is the timer\'s spread inside the ablation loop itself - the noise band '
        + 'every % closed on this read sits in, timed against nothing switched at all.' : ''));
  if (ctlSum.length)
    console.log('LIVECOST additivity: the arms on one line claim shares of the SAME gap and they sum to '
      + ctlSum.map(x => 'L' + x.level + ' ' + (100 * x.sum).toFixed(0) + '%').join(' ') +
      (ctlSum.every(x => x.sum <= 1.3)
        ? ' - within one gap plus the noise, so the shares are allowed to overlap and the named pass is '
          + 'a share, not the whole swing.'
        : ' - PAST one gap. Two switches cannot each pay for milliseconds the other already paid for, so '
          + 'this line over-attributes: the terms ablate overlapping work (an off ground pass makes the '
          + 'wall pass cheaper too), and naming one pass as "where the milliseconds are" would be naming '
          + 'a share the row cannot add up to.'));
  const abNames = Object.keys(abAll);
  const abMed = abNames.map(n => ({ name: n, closed: median(abAll[n].map(x => x.closed)),
    at: abAll[n].map(x => 'L' + x.level + ' ' + (100 * x.closed).toFixed(0) + '% of ' + x.gap.toFixed(1)).join(', ') }))
    .sort((p, q) => q.closed - p.closed);
  /* A sweep spread is not yet a bearing. The pair of extremes is timed a second time trading slots every
   * round, and the PAIRED difference of those two arms is what says whether the sweep found a direction
   * that costs more or found the turn itself: `pairHeld` counted the sectors where the slow heading of
   * the sweep is still slow beside the fast one. On the deployed build at seed 60 all four sectors came
   * back the other way (pairSwap), which is the answer #728 asked for: the ~4x is what a re-pose costs,
   * in every direction, not what one direction costs. */
  /* The turn term, over all sectors: what the hand pays while it is moving. This used to read
   * warm.dealt, which is NOT a turn: in the rotating arm loop the sample before a dealt sample is
   * `hold`, and hold IS the dealt pose, so that figure was a held frame called a turn (and the park
   * arm below is what replaces it). `turn` parks the camera a quarter turn away, untimed, and times
   * the first frame back at the dealt seat against N held frames at that same seat in the same call. */
  const tw = rows.filter(r => !r.error && r.warm && (r.warm.turn || []).length).map(r => med(r.warm.turn)),
    ts = rows.filter(r => !r.error && (r.arms.turn || []).length).map(r => med(r.arms.turn));
  if (tw.length && ts.length) {
    const tr = median(tw) / Math.max(1e-6, median(ts));
    /* the park must not leak: arms.turn times the dealt pose exactly as the dealt arm does, so if the
     * quarter-turn detour is still being paid for in the HELD term these two disagree and the turn
     * figure is a park artefact, not a price. Same tolerance as the identity check. */
    const leak = rows.filter(r => !r.error && (r.arms.turn || []).length && (r.arms.dealt || []).length)
      .map(r => med(r.arms.turn) / Math.max(1e-6, med(r.arms.dealt)));
    const lk = median(leak), lkBad = Math.abs(lk - 1) > ID_TOL;
    const tRounds = (rows.find(r => r.warm && (r.warm.turn || []).length) || { warm: { turn: [] } }).warm.turn.length;
    console.log('LIVECOST turning at a stationary seat costs ' + median(tw).toFixed(2) + ' ms for the frame that '
      + 'turns against ' + median(ts).toFixed(2) + ' ms for a frame that holds - ' + tr.toFixed(2)
      + 'x, paired inside one sample and taken from a camera parked a quarter turn away first (' + tw.length
      + ' sector(s) x ' + tRounds + ' round(s); the park control reads ' + lk.toFixed(2)
      + 'x against the dealt arm' + (lkBad ? ' - THAT PARK IS LEAKING PAST THE SETTLE, so this turn figure is an '
        + 'artefact of the detour and means nothing: raise --frames.' : ', so the detour is paid for in the '
        + 'turn frame and in that frame only') + '.) '
      + (tr >= 1.15 || lkBad
        ? 'So a sweep of the room is NOT held frames averaged: every frame the hand is moving pays a re-pose '
          + 'the settled numbers above never time. That is the hitch #728 describes, and it is a cost of '
          + 'TURNING, not of any direction.'
        : 'So the frame a turning player gets is the frame a held camera gets: the circle above is the whole '
          + 'story, and there is no separate re-pose cost to name. The conclusion merged from #932 - that the '
          + '~4x is what a re-pose costs in every direction - is not supported either: a re-pose that costs '
          + 'nothing is not where the milliseconds are.'));
  }
  if (!paid) console.log('LIVECOST the yaw circle is FLAT: every sector read turned a full circle at ' + S0
    + ' headings, each round visiting them in a fresh seeded order, and the worst heading stayed under '
    + YAW_FLAT.toFixed(2) + 'x the fastest at a HELD camera. A coarse scan that printed a wide swing was '
    + 'measuring the scan - a slot in the round - not a bearing in the level.');
  else if (pairHeld === 0) {
    const how = pairSwap ? pairSwap + ' of them swapped places' : pairFlat + ' of them came back the same price';
    console.log('LIVECOST the yaw circle spreads but prices NOTHING: ' + paid + ' of ' + (paid + flatN)
      + ' sector(s) read ' + S0 + ' headings at or over ' + YAW_FLAT.toFixed(2) + 'x apart at a HELD camera '
      + '(one pose twice within ' + ID_TOL.toFixed(2) + 'x, so the timer is steady), and in ' + how + ' ('
      + swapList.join(' ') + ') the moment the two extremes were timed beside each other with the pair '
      + 'trading slots every round. A heading that costs more only when it is never compared with anything '
      + 'is not a heading: what the scan measured is the cost of SAMPLING, not of a direction, so no pass '
      + 'is named and no bearing is priced. The circle is FLAT in the only sense a player can check: which '
      + 'way you face does not change what a frame costs. Note this row no longer blames the TURN either: '
      + 'the re-pose term above times the frame in which the view changes beside the frames after it in the '
      + 'same sample, and on the build that was read it came back the CHEAPER one, so "the ~4x is what a '
      + 're-pose costs in every direction" (the conclusion merged from #932) is not supported by this read '
      + 'and the milliseconds belong somewhere else.');
  }
  else console.log('LIVECOST the yaw circle is NOT flat: ' + paid + ' of ' + (paid + flatN)
    + ' sector(s) spread at or over ' + YAW_FLAT.toFixed(2) + 'x across one slow turn at a held camera ('
    + S0 + ' headings, a fresh seeded visit order every round, ' + pairHeld + ' of them keeping the '
    + 'gap when the pair was re-timed beside each other, one pose twice within ' + ID_TOL.toFixed(2)
    + 'x) - a hitch in the hand while a player sweeps a room. '
    /* Which headings pay, in the issue's own words. "Spread 3.17x" is a difference of extremes; this
     * says how many of the headings inside it are actually outside the seat's own price, and whether
     * the swing is a slow direction or a fast one. */
    + 'WHICH HEADINGS PAY: across the ' + (paid + flatN) + ' sector(s) x ' + S0 + ' headings, '
    + dearHead + ' of ' + headN + ' headings cost at or over ' + YAW_FLAT.toFixed(2) + 'x their OWN seat '
    + 'median and ' + cheapHead + ' cost at or under 1/' + YAW_FLAT.toFixed(2) + ' of it - so the spread '
    + 'is carried by the ' + (cheapEnd >= dearEnd ? 'CHEAP end: most of a turn costs about the same and '
      + 'one or two bearings are FAST (a short sight line whose spans get culled), which is why no pass '
      + 'can be named: the dear headings are the seat\'s normal price, not an extra. A player reads this '
      + 'as one direction feeling snappy, not one direction hitching' : 'DEAR end, which is the shape a '
      + 'paying pass would make; name it with the pass split below') + '. Per seat: ' + shapeList.join('; ') + '. '
    + (!abRan
      ? 'No pass ablation ran (--passes 0), so NOTHING here is attributed to a pass: the gap is measured, '
        + 'not explained. Re-run without --passes 0 to name one.'
      : abMed.length && abMed[0].closed > 0.25
      ? 'The pass that pays is ' + abMed[0].name + ': turning it off closes a MEDIAN '
        + (100 * abMed[0].closed).toFixed(0) + '% of the heading gap across the ' + abAll[abMed[0].name].length
        + ' seat(s) whose pair held (' + abMed[0].at + ' ms), so that pass is where the swing lives; the '
        + 'rest is the cost of the geometry. No single switch pays everywhere - the spread across seats is '
        + 'the next thing to price.'
      : worst && worst.closed > 0.25
      ? 'One seat only: ' + worst.name + ' off at L' + worst.level + ' closes '
        + (100 * worst.closed).toFixed(0) + '% of that seat\'s ' + worst.seatGap.toFixed(1)
        + ' ms heading gap, but no pass clears a quarter of the gap across every seat, so no pass is named.'
      : attributed === 0
        // every sector refused: nothing was ever testable, which is NOT the same finding as "nothing pays"
        ? 'NOTHING WAS ATTRIBUTABLE IN THIS RUN. ' + pairHeld + ' sector(s) held a heading gap when the two '
          + 'extremes were re-timed beside each other, but in EVERY one the inert controls - switches handed'
          + ' the value the page already holds - priced the two headings at the SAME money, so by the time '
          + 'the ablation loop ran there was no gap left in the run to close and no switch was ever '
          + 'testable. That is a property of THIS RUN (it went cold or cheap between the sweep and the '
          + 'ablations), not of the build: it does NOT license "no pass pays", and the % closed figures '
          + 'above are shares of drift. Raise --frames and --rounds until at least one sector clears its '
          + 'own control.'
        : 'No single switch closes a quarter of the gap at any of the ' + attributed
          + ' attributable seat(s), so the swing is the geometry the eye contains - the wall columns and '
          + 'ground rows a long sight line marches - not one pass that can be turned off.'));
  return rows;
}

/* ---------------------------------------------------------------- commands */

let armsNote = false;      // the same-load arms note is printed once per run, not once per sector
const ARMS = +arg('arms', 4);   // frames averaged per arm; 1 reproduces the single-frame read

/* Every frame this run wrote for one arm, in tick order, stopping at the first gap. The clear arm of
 * the `both` route holds TWICE the frames of the body arm (#740 review): the first half is the arm
 * itself and the second half is the identity control, so a count fixed at ARMS would silently drop
 * the control and leave the floor uncomputable. */
function armFiles(dir, base) {
  const out = [];
  for (let i = 0; i < Math.max(1, ARMS) * 2; i++) {
    const f = path.join(dir, base + '-' + i + '.png');
    if (fs.existsSync(f)) out.push(f); else break;
  }
  return out;
}

/* The cov mask that belongs with a set of arm frames. The `both` route writes it beside the frames it
 * was stamped from, so a run's whole read - pixels, colours and the mask that says which of them are
 * the body - stays on disk together and can be re-read without a browser. dims are the RASTER size
 * the mask lives at, which is not the size of the PNG. */
function maskFor(dir, base, file, dims) {
  const f = file ? path.resolve(file) : path.join(dir, base + '-cov.b64');
  if (!fs.existsSync(f)) return null;
  let d = dims ? String(dims).split(/[x,]/).map(Number) : null;
  if (!d || d.length !== 2) { const s = fs.readFileSync(f.replace(/\.b64$/, '.dims'), 'utf8'); d = s.trim().split(/[x,]/).map(Number); }
  if (!d || d.length !== 2 || !d[0] || !d[1]) return { b64: fs.readFileSync(f, 'utf8').trim(), dims: null };
  return { b64: fs.readFileSync(f, 'utf8').trim(), dims: d };
}

/* One fg pair read: the body arm against the clear arm at the pixels the renderer says are his, plus
 * the identity control built from the two halves of the clear arm. Used by `both` (one deal) and by
 * `sweep` (many deals), so the two cannot drift into different measurements of the same thing. */
function pairRead(dir, base) {
  const all = armFiles(dir, base), allC = armFiles(dir, base.replace('-body', '-clear'));
  if (!all.length || !allC.length) return null;
  const k = Math.min(all.length, Math.floor(allC.length / 2));
  if (!k) return null;
  const m = maskFor(dir, base);
  const r = fg(all.slice(0, k), allC.slice(0, k), m);
  r.buf = m ? m.dims[0] * m.dims[1] : 0;
  r.covMin = Math.max(1, Math.round(r.buf * MIN_COV_FRAC));
  const idn = allC.length >= 2 * k ? fg(allC.slice(k, 2 * k), allC.slice(0, k), m) : null;
  if (r.cov) r.cov.vacuous = r.cov.n < r.covMin;
  if (r.cov && r.cov.vacuous) r.vacuous = true;
  if (r.cov && idn && idn.cov) { if (!(r.cov.delta > idn.cov.delta)) r.noisy = true; }
  else if (!r.cov && idn && r.n <= idn.n) r.noisy = true;
  return { r, idn, k };
}

/* One pickup read. `own` and `park` are K-frame means of the two arms of ONE load; `own2` is the second
 * half of the own arm, the identity control (#611's rule: a mask that the load disagrees about by itself
 * is weather, not the object). The mask is the pixels the two arms disagree about by more than the same
 * summed-|dRGB| 18 the fg read uses, MINUS the minimap box: js/40_render.js:6203 draws a 3-unit dot for
 * every explored pickup, so parking the kits also erases ink in the top-right panel, and that ink is not
 * the object standing in the room. Everything else - the deck mean, the share at or above 200 - is read
 * over the mask in the own arm, which is the delivered frame, not a model of it.
 *
 * `box` splits that mask in two, and the split is the whole point of the second pass at this row. A
 * difference mask answers the question "what did the kit CHANGE", which is the kit's faces PLUS every
 * pixel it was hiding plus the bloom its shell throws. Measured on the Pages build at the L1 seat: 15235
 * kept px whose own-arm mean is 6.99 luma DARKER than the parked arm - the far wall, not the tin. The
 * loudness question #862 asks is about the object, so the pixels INSIDE the kit's projected extent are
 * read as `in` and everything else as `out`; the deck and frame means are read over the whole delivered
 * frame either way. */
function pickupRead(dir, base, box) {
  const own = armFiles(dir, base), park = armFiles(dir, base.replace('-pick', '-parked'));
  if (own.length < ARMS * 2 || park.length < ARMS) return null;
  const A = avgPNG(own.slice(0, ARMS)), A2 = avgPNG(own.slice(ARMS)), C = avgPNG(park.slice(0, ARMS));
  const W = A.w, H = A.h, mmx = W * 0.76, mmy = H * 0.32, deck = H * 0.726;
  const bx0 = box ? Math.max(0, box[0]) : 0, bx1 = box ? Math.min(W - 1, box[1]) : W - 1;
  const by0 = box ? Math.max(0, box[2]) : 0, by1 = box ? Math.min(H - 1, box[3]) : H - 1;
  let n = 0, dsum = 0, weather = 0, lsum = 0, lmax = 0, hot = 0, dsum2 = 0, bsum = 0;
  let deckSum = 0, deckN = 0, frameSum = 0;
  let ni = 0, li = 0, bi = 0, di = 0, ei = 0, hoti = 0, maxi = 0, no = 0, lo = 0, bo = 0;
  let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9;   // where the difference mask actually IS
  let niAll = 0;                                    // d>18 inside the box BEFORE the identity filter
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    const L = LR * A.d[i] + LG * A.d[i + 1] + LB * A.d[i + 2];
    frameSum += L;
    if (y >= deck) { deckSum += L; deckN++; }
    const d = Math.abs(A.d[i] - C.d[i]) + Math.abs(A.d[i + 1] - C.d[i + 1]) + Math.abs(A.d[i + 2] - C.d[i + 2]);
    const e = Math.abs(A.d[i] - A2.d[i]) + Math.abs(A.d[i + 1] - A2.d[i + 1]) + Math.abs(A.d[i + 2] - A2.d[i + 2]);
    if (d > 18 && x >= bx0 && x <= bx1 && y >= by0 && y <= by1) niAll++;
    if (e > 18) { weather++; continue; }          // this load disagrees about this pixel with ITSELF
    if (d <= 18 || (x >= mmx && y <= mmy)) continue;
    n++; dsum += d; dsum2 += e;
    if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y;
    const bL = Math.max(0, LR * C.d[i] + LG * C.d[i + 1] + LB * C.d[i + 2]);
    bsum += bL;
    lsum += L; if (L > lmax) lmax = L; if (L >= 200) hot++;
    if (x >= bx0 && x <= bx1 && y >= by0 && y <= by1) {
      ni++; li += L; bi += bL; di += d; ei += e; if (L >= 200) hoti++; if (L > maxi) maxi = L;
    } else { no++; lo += L; bo += bL; }
  }
  if (!n) return { n: 0, frame: +(frameSum / (W * H)).toFixed(2), deck: +(deckSum / Math.max(1, deckN)).toFixed(2) };
  return {
    n, buf: W * H, frame: +(frameSum / (W * H)).toFixed(2), deck: +(deckSum / deckN).toFixed(2),
    own: +(lsum / n).toFixed(2), max: Math.round(lmax), hot: +(100 * hot / n).toFixed(2),
    bg: +(bsum / n).toFixed(2), step: +((lsum - bsum) / n).toFixed(2),
    delta: +(dsum / n).toFixed(2), idDelta: +(dsum2 / n).toFixed(2), weather,
    noisy: !(dsum / n > dsum2 / n),
    /* inside the kit's own projected extent, and everything the difference adds to it */
    ni, niAll, boxArea: (bx1 - bx0 + 1) * (by1 - by0 + 1),
    inOwn: ni ? +(li / ni).toFixed(2) : null, inBg: ni ? +(bi / ni).toFixed(2) : null,
    inStep: ni ? +((li - bi) / ni).toFixed(2) : null, inHot: ni ? +(100 * hoti / ni).toFixed(2) : null,
    inMax: ni ? Math.round(maxi) : null, inDelta: ni ? +(di / ni).toFixed(2) : null,
    inId: ni ? +(ei / ni).toFixed(2) : null,
    outOwn: no ? +(lo / no).toFixed(2) : null, outBg: no ? +(bo / no).toFixed(2) : null,
    bbox: n ? [mx0, mx1, my0, my1] : null
  };
}

async function cap(o) {
  const out = path.resolve(o.out);
  fs.mkdirSync(out, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'livecap-'));
  const deadline = Date.now() + (+o.timeout || 120) * 1000;
  const page = await openPage(o.url, profile, deadline);
  const rows = [];
  let r_mask = null;                                // the cov mask of the shot being fetched right now
  try {
    for (const shot of o.shots) {
      if (Date.now() > deadline - 8000) { rows.push({ name: shot.name, error: 'deadline' }); break; }
      await page.goto(shot.url || o.url);
      if (shot.name === o.shots[0].name && !(await page.evaluate('!!(window.DEV && DEV.on)')))
        throw new Error(o.url + ' is not a ?dev=1 page (js/90_dev.js stayed inert)');
      r_mask = null;
      const v = await page.evaluate(devRoute(shot));
      if (!v || (!v.png && !v.b)) { rows.push(Object.assign({ name: shot.name }, v, { error: 'no png came back' })); continue; }
      const file = v.b ? path.join(out, shot.name + '-0.png') : path.join(out, shot.name + '.png');
      if (v.png) fs.writeFileSync(file, Buffer.from(v.png, 'base64'));   // the pair path puts it in b[0]
      delete v.png;
      /* The soffit arms ride along with the frame they belong to: same load, same dealt world, same
         frozen clock, so the only thing between the three files is the underside fetch and the load's
         own weather. */
      if (v.off) fs.writeFileSync(path.join(out, shot.name + '-off.png'), Buffer.from(v.off, 'base64'));
      if (v.again) fs.writeFileSync(path.join(out, shot.name + '-again.png'), Buffer.from(v.again, 'base64'));
      delete v.off; delete v.again;
      if (v.b) {                                      // the same-load arms (#611): K frames, not one
        if (!armsNote) {
          armsNote = true;
          console.log('NOTE arms: ' + v.b.length + ' body frames and ' + v.c.length + ' clear frames, all '
            + 'in ONE page load, averaged per pixel before the mask. One frame of this page differs from '
            + 'the next by ~7.3k px at a frozen clock - the rig, dither and lamp flicker - which is the '
            + 'same order as a body mask at 10 m, so single frames cannot carry the row. Twice as many '
            + 'clear frames as body frames: the second half is the IDENTITY control, so the floor is '
            + 'built from the same per-pixel mean as the mask it gates.');
        }
        v.b.forEach((p, i) => fs.writeFileSync(path.join(out, shot.name + '-' + i + '.png'), Buffer.from(p, 'base64')));
        v.c.forEach((p, i) => fs.writeFileSync(path.join(out, shot.clear + '-' + i + '.png'), Buffer.from(p, 'base64')));
        delete v.b; delete v.c;
        if (v.m) {                                  // the renderer's own body mask, kept with the frames it masks
          fs.writeFileSync(path.join(out, shot.name + '-cov.b64'), v.m);
          fs.writeFileSync(path.join(out, shot.name + '-cov.dims'), v.buf.join('x'));   // raster size the mask lives at
          r_mask = { b64: v.m, dims: v.buf, display: v.dims };
          delete v.m;
        }
      }
      /* --crop: the body's own box, from the coverage mask his draw stamped, padded out into the room
         around him. A full 1440x620 frame makes a 1.52 m body in a 1.00 m column a detail; the crop is
         the artifact the issue's acceptance names, and the mask (not a guess about where he is) sets it. */
      if (shot.crop && v.cropf && fs.existsSync(file)) {
        const cb = cropPNG(file, path.join(out, shot.name + '-crop.png'), v.cropf);
        v.crop = { file: path.join(out, shot.name + '-crop.png'), w: cb[0], h: cb[1] };
      }
      rows.push(Object.assign({ name: shot.name, file, mask: r_mask }, v));
    }
  } finally {
    page.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
  for (const r of rows) {
    console.log('CAP ' + r.name + (r.file ? ' ' + path.relative(process.cwd(), r.file) : ' ERROR ' + r.error) +
      (r.layout !== undefined ? '  layout ' + r.layout + ' mode ' + r.mode + ' canvas ' + r.canvas +
        (r.sampleRate ? ' audio ' + r.sampleRate + 'Hz' : '') +
        (r.p ? ' seat ' + r.p.x.toFixed(2) + ',' + r.p.y.toFixed(2) + ' hdg ' + r.p.ang.toFixed(4) : '') +
        (r.low ? ' FORCED body ' + r.kind + ' in the ' + r.low.air + ' m column at ' + r.low.cell.join(',') +
          ' (floor ' + r.low.floor + ', ceiling ' + r.low.ceil + ', top ' + r.low.top + ') placed by this tool'
          + (r.crop ? ' -> crop ' + path.relative(process.cwd(), r.crop.file) + ' ' + r.crop.w + 'x' + r.crop.h : '')
          : '') +
        ' lum ' + (r.lum ? r.lum.mean + '/' + r.lum.mid : '?') +
        (r.body ? ' body ' + r.kind + ' @ ' + r.body.d + ' m off ' + r.body.off + ' m, ' + r.body.vis +
          ' raster px of him painted' +
          (o.why && r.tried ? ' [tried ' + r.tried.map(t => t.off + ':' + t.why).join(' ') + ']' : '') :
          r.noSeat ? ' NO CLEAR SEAT - no bearing x range candidate has a clear camera-to-body line [' +
            r.noSeat.map(t => t.off + ':' + t.why).join(' ') + '] - body NOT placed' : '') : ''));
  }
  if (page.pageErrors.length) console.log('NOTE page exceptions: ' + page.pageErrors.slice(0, 3).join(' | '));
  return rows;
}

/* The swing that would make the harness ratio a player fact rather than a harness fact. Set from the
 * rework brief on #529, not from a wish: at or over 1.4x the frame a player gets at the dealt heading
 * is measurably worse than the heading the seats used to use, and a change that flattens it is worth
 * making. Under it, the ~2x the harness reports lives in the harness. */
const LIVE_SWING = +(process.env.LIVE_SWING || 1.40);
/* The reproduce-or-retire bar for the storey's own price, taken from #529's acceptance rather than
 * fitted: at or over 1.5x a frame that contains a deck overhead is measurably dearer than the same
 * frame at the same heading that does not, and the issue says that funds the cost branch. */
const STOREY_BAR = +(process.env.STOREY_BAR || 1.50);
const PINHEAD = 0.6;                        // the pre-#421 literal, and view.js's VMHEAD
const YAWUP = 0.25;                         // P.pitch as a fraction of BH: the eye on the slab overhead

/* ---------------------------------------------------------------- the deal sweep (#611 bullet 2)
 *
 * "The separation holds in every dealt room rather than in the favourable ones: a 12-deal sweep per
 * level prints the worst sector/seed pair, and the worst pair passes." The harness already runs that
 * sweep on its own dice (tools/view.js contrast, the `worst of 12 deals` row, bars SEP_V / SEP_C there),
 * and this is the same question asked of the build that SHIPS: one page load per deal, the body placed
 * at the 10 m seat the deal allows, and the pair of bars read off the delivered pixels. One page load is
 * one deal - js/90_dev.js installs its generator from the URL and a second DEV.boot() keeps drawing
 * from the advanced stream instead of re-cutting it - so the sweep costs deals x loads and takes
 * minutes, not seconds. That is the price of the row being about the deployed picture rather than about
 * a model of it.
 *
 * The bars are imported from that harness row rather than invented here (SEP_V luma of value step,
 * SEP_C of colour step in the luma-normalised opponent plane), so a deal that passes here and fails
 * there is a disagreement between the page and the harness worth reading, not two tools that quietly
 * mean different things. WORST means the deal with the smaller margin over its OWN bar on either axis -
 * the two axes do not share a unit, so margin-over-bar is the only honest comparison.
 */
const SEP_V = +(process.env.SEP_V !== undefined ? +process.env.SEP_V : 4);     // tools/view.js contrast
const SEP_C = +(process.env.SEP_C !== undefined ? +process.env.SEP_C : 20);    // tools/view.js contrast

function dealUrl(base, seed) {
  return /[?&#]seed=-?\d+/.test(base) ? base.replace(/([?&#]seed=)-?\d+/, '$1' + seed)
    : base + (base.indexOf('?') >= 0 ? '&' : '?') + 'dev=1&seed=' + seed;
}

async function sweep(o) {
  const out = path.resolve(o.out);
  fs.mkdirSync(out, { recursive: true });
  const shots = [];
  for (const l of o.levels) for (let d = 0; d < o.deals; d++) {
    const seed = o.seed + d * o.step;
    shots.push({ name: 'w' + l + 'd' + d + '-body', clear: 'w' + l + 'd' + d + '-clear', level: l,
      pair: true, url: dealUrl(o.url, seed), seed: seed, deal: d, layout: null,
      body: { kind: o.kind || (l === 2 ? 'brute' : 'grunt'), dist: o.dist } });
  }
  const rows = await cap({ url: o.url, out, shots, timeout: o.timeout });
  const byLevel = {};
  let vacuous = 0, failed = 0;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    /* cap() merges the page's own state over the row, and DEV.state() carries a `name` (the level's),
       so a row cannot be found by shot name after the fact - zip by position instead, which is the
       order cap pushes in, and name the deal by the number this command asked the page for. */
    const r0 = rows[i] && rows[i].file && rows[i].file.indexOf(s.name) >= 0 ? rows[i] : {};
    const line = 'SWEEP L' + s.level + ' deal ' + s.deal + ' seed ' + s.seed + ' layout ' + (r0.layout || '?');
    if (r0.noSeat) {
      console.log(line + ' NO CLEAR SEAT at ' + o.dist + ' m - cannot be measured, counted as unposed');
      if (!flag('keep')) for (const f of armFiles(out, s.name).concat(armFiles(out, s.clear))) fs.unlinkSync(f);
      /* The group must have the SAME shape as a posed group. A level whose first deal cannot pose
         used to get `{ unposed: 0 }` here and then crash in the `rows.push` below the first time a
         LATER deal did pose - `Cannot read properties of undefined (reading 'push')`, which is how
         the deployed sweep died on ABATOIR's deal 3 having measured nothing at all. An unposed deal
         is still a deal of that level: it counts, it just has no row. */
      (byLevel[s.level] = byLevel[s.level] || { rows: [], unposed: 0 }).unposed++;
      continue;
    }
    const p = pairRead(out, s.name);
    if (!p || !p.r.cov) { console.log(line + ' NO READ (no frames or no coverage mask came back)'); vacuous++; continue; }
    const c = p.r.cov, row = { seed: s.seed, layout: r0.layout, kind: r0.kind, d: r0.body ? r0.body.d : null,
      n: c.n, dv: Math.abs(c.valueStep), dc: c.plane, sat: c.chromaStep, hue: c.hueGap,
      bad: p.r.vacuous || p.r.noisy };
    if (row.bad) { vacuous++; console.log(line + ' VACUOUS - ' + (p.r.vacuous ? 'a body painted ' + c.n + ' px, under the floor' : 'the mask does not clear its own identity floor') + '; not a measurement'); continue; }
    (byLevel[s.level] = byLevel[s.level] || { rows: [], unposed: 0 }).rows.push(row);
    const m = Math.min(row.dv / SEP_V, row.dc / SEP_C);
    console.log(line + ' ' + (row.kind || '?') + ' @ ' + row.d + ' m on ' + row.n + ' px  value ' + c.valueStep +
      ' colour ' + row.dc + (row.dc < SEP_C || row.dv < SEP_V ? '  ** under a bar' : '') +
      '  margin ' + m.toFixed(2) + ' (sat ' + row.sat + ', hue ' + row.hue + ')');
    if (!flag('keep')) for (const f of armFiles(out, s.name).concat(armFiles(out, s.clear))) fs.unlinkSync(f);
  }
  for (const l of Object.keys(byLevel)) {
    const g = byLevel[l];
    if (!g.rows || !g.rows.length) {
      console.log('SWEEP L' + l + ': ' + g.unposed + ' deal(s), NONE posed and measured - the sweep posed no '
        + 'body on this level, which is a FAILURE and not an ok.');
      failed++; continue;
    }
    const worst = g.rows.reduce((a, b) => (Math.min(b.dv / SEP_V, b.dc / SEP_C) < Math.min(a.dv / SEP_V, a.dc / SEP_C) ? b : a));
    const ok = worst.dv >= SEP_V && worst.dc >= SEP_C;
    if (!ok) failed++;
    console.log('SWEEP L' + l + ' WORST of ' + g.rows.length + ' dealt' + (g.unposed ? ' (' + g.unposed + ' could not pose)' : '') +
      ': seed ' + worst.seed + ' layout ' + worst.layout + ' ' + worst.kind + ' @ ' + worst.d + ' m on ' + worst.n +
      ' px - value ' + worst.dv.toFixed(1) + ' against ' + SEP_V + ', colour ' + worst.dc.toFixed(1) + ' against ' + SEP_C +
      (ok ? '  BOTH AXES CLEAR in the worst deal, so the separation holds in this level\'s rooms and not only in the favourable one'
        : '  THE WORST DEAL FAILS' + (worst.dv < SEP_V && worst.dc < SEP_C ? ' on both axes' : worst.dv < SEP_V
          ? ' on value - the right brightness is missing, which is the light path\'s half (#407), not the pigment\'s'
          : ' on colour - he is the right brightness in the wall\'s own colour family, the #611 defect in its original form')));
  }
  console.log('LIVESWEEP ' + Object.keys(byLevel).length + ' level(s) x ' + o.deals + ' deal(s) at ' + o.dist +
    ' m on ' + o.url.replace(/\?.*/, '') + ' - bars ' + SEP_V + ' luma / ' + SEP_C + ' opponent plane, the same two '
    + 'tools/view.js contrast gates (' + (flag('bars') ? 'overridden' : 'defaults there') + '); '
    + vacuous + ' vacuous row(s), ' + failed + ' level(s) whose worst deal fails.');
  if (vacuous || failed) process.exitCode = 1;
}

async function main() {
  const cmd = process.argv[2];
  VIEWPORT = arg('vp', '');
  const url = arg('url', 'https://lioreshai.github.io/breach-protocol-flash-next/?dev=1&seed=' + arg('seed', '60') + '&boot=0');
  const out = arg('out', 'livecap');

  if (cmd === 'cap' || cmd === 'both') {
    const levels = (arg('levels', arg('level', '0,1,2,3')) + '').split(',').map(Number);
    const shots = [];
    /* --pose takes the ARGUMENTS of DEV.cam as written in an issue's own repro block, so "take the
       frame this issue asks for" is one command rather than a transcript. Same load, same freeze,
       same shutter as every other shot; only the seat comes from the page's repro notes instead of
       from the deal. An issue's pose is the seat its defect was reported at, which is the seat a
       dealt arrival will not necessarily visit - #517's two (on the band, and on the deck under it)
       are both seats the deal never hands the player. */
    const pose = arg('pose', '');
    const lowkind = arg('lowcell', '');
    if (lowkind) {
      for (const l of levels) {
        shots.push({ name: arg('name', 'l' + l + '-lowcell'), level: l,
          low: { kind: lowkind === '1' ? 'brute' : lowkind, dist: arg('dist', '3,4,5,6,8,10') },
          crop: flag('crop') });
      }
      const rows = await cap({ url, out, shots, timeout: arg('timeout', 180) });
      let nlow = 0;
      for (const r of rows) {
        if (r.error || !r.low) { if (!r.error) console.log('LOWCELL L' + r.level + ': no column shorter than the body has a seat that paints him - nothing was placed'); nlow++; }
        if (r.error) process.exitCode = 1;
      }
      if (nlow) process.exitCode = 1;
      console.log('LOWCELL ' + shots.length + ' sector(s) on ' + url.replace(/\?.*/, '') + ' - each frame shows a body THIS TOOL put in '
        + 'the lowest column on the map, which the shipped placement rule refuses to deal. The row prints the cell, the '
        + 'column clearance and the body top against the ceiling it is drawn under.');
      return;
    }
    if (pose) {
      for (const l of levels) shots.push({ name: arg('name', 'l' + l + '-pose'), level: l, cam: pose });
      const rows = await cap({ url, out, shots, timeout: arg('timeout', 180), why: flag('why') });
      for (const r of rows) if (r.error) process.exitCode = 1;
      return;
    }
    for (const l of levels) {
      if (cmd === 'both' || flag('body')) {
        if (cmd === 'both') {
          /* ONE load per sector, three arms, in the order that makes the mask the body: the body
             frame, then him removed, then the same frame again as the identity control. */
          shots.push({ name: 'l' + l + '-body', clear: 'l' + l + '-clear', level: l, pair: true, turn: arg('turn', ''),
            body: { kind: arg('kind', l === 2 ? 'brute' : 'grunt'), dist: +arg('dist', 10) } });
        } else {
          shots.push({ name: 'l' + l + '-clear', level: l });
          shots.push({ name: 'l' + l + '-body', level: l, turn: arg('turn', ''), body: { kind: arg('kind', l === 2 ? 'brute' : 'grunt'), dist: +arg('dist', 10) } });
        }
      } else {
        shots.push({ name: 'l' + l + '-arrival', level: l });
      }
    }
    const rows = await cap({ url, out, shots, timeout: arg('timeout', 180), why: flag('why') });
    if (cmd === 'both') {
      let vacuous = 0;
      for (const l of levels) {
        // the pair path writes l*-body-<i>.png, no single frame
        const p = pairRead(out, 'l' + l + '-body');
        if (!p) continue;
        if (p.r.vacuous || p.r.noisy) vacuous++;
        console.log(fgLine('L' + l, p.r, p.idn, p.k));
      }
      if (vacuous) {
        console.log('LIVECAP ' + vacuous + ' of ' + levels.length + ' FG row(s) VACUOUS - the floor note above each such row says why');
        process.exitCode = 1;
      }
    }
    return;
  }

  if (cmd === 'frames') {
    const only = arg('name', '');
    const shots = FRAMES.filter(s => !only || s.name === only);
    if (!shots.length) { console.log('LIVECAP-FAIL no front-page frame is named ' + only); process.exit(2); }
    const rows = await cap({ url, out, shots, timeout: arg('timeout', 300) });
    const bad = rows.filter(r => r.error || !r.png && !r.file).length;
    console.log('FRAMES ' + shots.length + ' pose(s) off ' + url.replace(/\?.*/, '') + ' at ' + (VIEWPORT || 'the page\'s own window size') +
      ' -> ' + out + ': ' + (rows.length - bad) + ' frame(s) written, ' + bad + ' failed. Commit each through '
      + 'tools/png_rgb.js (toDataURL hands back RGBA and the gate reads colour type 2), then re-measure with tools/recap.js.');
    if (bad) process.exitCode = 1;
    return;
  }

  if (cmd === 'cost') {
    /* kept separate from the usage text below so a reader who lands here sees what the flags mean */
    const levels = (arg('levels', '0,1,2,3') + '').split(',').map(Number);
    await cost({ url, levels, frames: arg('frames', 24), rounds: arg('rounds', 5),
      yawFrames: arg('yawFrames', 8), yawSamples: arg('yawSamples', 8),
      passes: arg('passes', '1') !== '0', timeout: arg('timeout', 240) });
    return;
  }

  if (cmd === 'fg') {
    const files = process.argv.slice(3).filter(a => a[0] !== '-' && /\.png$/.test(a));
    if (files.length !== 2) { console.log('usage: node tools/livecap.js fg <with-body.png> <without.png> [--mask COV.b64 --dims 676x291]'); process.exit(2); }
    if (!arg('mask', '')) console.log('NOTE no --mask given: this is the frame-difference read, which counts the first-person '
      + 'rig as figure-ground. The `both` command passes the coverage mask the renderer stamped.');
    const mm = maskFor(path.dirname(path.resolve(files[0])), path.basename(files[0]).replace(/-\d+\.png$/, ''), arg('mask', ''), arg('dims', ''));
    const r = fg(files[0], files[1], mm);
    if (r.cov) r.covMin = Math.max(1, Math.round(mm.dims[0] * mm.dims[1] * MIN_COV_FRAC));
    console.log(fgLine('', r));
    if (r.vacuous || (r.cov && r.cov.n < r.covMin)) process.exitCode = 1;
    return;
  }

  if (cmd === 'pickup') {
    /* #862 Done-when 1 and 4: is a pickup the loudest object in the frame the deal hands the player, and
     * does a build without the relight put the number back? Point --url at the deployed build for the
     * first question and at a served copy of a falsifier js/ for the second; nothing else changes. */
    const levels = (arg('levels', '0,1,2,3') + '').split(',').map(Number);
    const shots = [];
    for (const l of levels) shots.push({ name: 'l' + l + '-pick', clear: 'l' + l + '-parked', level: l, pickup: true });
    const rows = await cap({ url, out, shots, timeout: arg('timeout', 240) });
    let bad = 0;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i], r = rows[i] || {};
      const p = pickupRead(out, s.name, r.pk && r.pk.box);
      if (!r.pk || r.pk.why) { console.log('PICKUP L' + s.level + ' NOTHING TO MEASURE - ' + (r.pk ? r.pk.why : 'no arm ran')); bad++; continue; }
      if (!p || !p.n) { console.log('PICKUP L' + s.level + ' VACUOUS - parking ' + r.pk.count + ' pickup(s) left no pixel the load also agrees about with itself: no kit is in this frame'); bad++; continue; }
      /* An empty box is NOT raised to bad++ on purpose. The frame-wide vacuity floor MIN_KEEP_FRAC is the
       * gate this row ships with and it is cleared here (15k px is an order over it): the mask is real and
       * large, it is just not attributable to the tin, and a row that goes red on the build that ships
       * without a fix in the same hand is a red CI, not a finding. The honesty lives in the printed line. */
      const pp = p.ni ? '\n   WHERE THE DIFFERENCE ACTUALLY IS: ' + p.ni + ' of those ' + p.n + ' px fall inside the kit\'s own '
        + 'projected extent ' + JSON.stringify(r.pk.box) + ' (' + p.inOwn + ' luma there, against ' + p.inBg + ' with the kit parked); the other '
        + p.no + ' px sit in a box x ' + p.bbox[0] + '-' + p.bbox[1] + ', y ' + p.bbox[2] + '-' + p.bbox[3] + ' at ' + p.outOwn
        + ' - the light pool the tin spills and the pixels it was hiding. Read the line above this one off the inside number.'
        /* An EMPTY box is the interesting case, and it is the one this row shipped blind to. Parking a tin
         * that the frustum does not contain still changes the frame, because the frame's own exposure term
         * averages the whole room including that tin - so the difference lands on the BRIGHTEST pixels of
         * the deck, the own arm comes out DARKER than the parked arm, and the row reads as a kit while it
         * is measuring an exposure term. The census is where the level's live pickups actually are. */
        : '\n   NOT A READ OF A PICKUP: ' + p.n + ' px change, NONE of them inside the kit\'s projected extent '
        + JSON.stringify(r.pk.box) + ' - and before the identity filter ' + p.niAll + ' px of that box DID change, so where '
        + 'a kit is in the frame the load refuses to agree about it with ITSELF and the identity floor is what removes it. '
        + 'The surviving difference sits low and bright (x ' + p.bbox[0] + '-' + p.bbox[1] + ', y '
        + p.bbox[2] + '-' + p.bbox[3] + ') where the first-person rig and the deck pool are'
        + (r.pk.blind ? ' (and the chosen tin has geometry in the way of this camera)' : '')
        + '. No loudness claim about a pickup can be made from this row.'
        + (r.pk.list ? '\n   where the level\'s live pickups project (x -1 = not in the frustum): '
          + r.pk.list.map(k => k.t + ' @' + k.d + 'm x' + k.x + ',y' + k.y + (k.los ? '' : ' [geometry in the way]')).join('   ') : '');
      console.log('PICKUP L' + s.level + ' ' + r.pk.type + ' @ ' + r.pk.range + ' m' + (r.pk.turned ? ' (turned ' + r.pk.turned + ' rad to face it)' : '') +
        ' own ' + p.own + ' luma mean over ' + p.n + ' of ' + p.buf + ' px (max ' + p.max + ', ' + p.hot + '% at or above 200)' +
        ' against ' + p.bg + ' where the kit stands (' + p.step + ' of step), deck band ' + p.deck + ', whole frame ' + p.frame +
        '\n   mask delta ' + p.delta + ' against ' + p.idDelta + ' between two halves of the OWN arm (' + p.weather +
        ' of ' + p.n + ' px move that much on their own): ' + (p.noisy ? 'DOES NOT clear its own floor, not a measurement' : 'clears its own floor') +
        (p.own < p.bg
          ? '\n   NOT A SILHOUETTE: the kept pixels are ' + p.step + ' luma DARKER than the pixels they replaced, so this\n'
            + '   mask is a wash around the kit, not the kit. Read the deck comparison only as a region average.'
          : (p.own > p.deck ? ' - THE PICKUP IS LOUDER THAN THE DECK IT STANDS ON' : ' - quieter than the deck band it stands on')) + pp);
      if (!flag('keep')) for (const f of armFiles(out, s.name).concat(armFiles(out, s.clear))) fs.unlinkSync(f);
    }
    console.log('LIVECAP-PICKUP ' + (levels.length - bad) + ' of ' + levels.length +
      ' sector(s) measured the own pixels of a pickup off ' + url.replace(/\?.*/, '') + ' - ' + bad +
      ' sector(s) vacuous or weather-bound, and those rows are not measurements.');
    if (bad) process.exitCode = 1;
    return;
  }

  if (cmd === 'soffit') {
    /* #421 criterion 3, at the stage the player is served. The census pair in tools/view.js surface is
     * the raycaster's framebuffer BEFORE bloom, grade and grain; this writes the composited canvas - cv,
     * the display surface - at the same kind of pose, so the frames say what a screen shows rather than
     * what the world pass produced. Three frames of ONE page load: the shipped picture, the same load
     * with the slab-underside fetch off, and the shipped picture again. The third is the weather control,
     * and the verdict compares the pair against it: a pair that beats nothing but its own weather is not
     * a pair, which is the failure an earlier pass hit with two byte-identical frames. */
    const levels = (arg('levels', '0,1,2,3') + '').split(',').map(Number);
    const shots = levels.map(l => ({ name: 'l' + l + '-soffit', level: l, soffit: true }));
    const rows = await cap({ url, out, shots, timeout: arg('timeout', 300) });
    let bad = 0;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i], r = rows[i] || {};
      const fA = path.join(out, s.name + '.png'), fB = path.join(out, s.name + '-off.png'), fC = path.join(out, s.name + '-again.png');
      if (!fs.existsSync(fA) || !fs.existsSync(fB)) { console.log('SOFFIT L' + levels[i] + ' NO FRAMES - ' + (r.error || 'nothing came back')); bad++; continue; }
      if (!r.sof) { console.log('SOFFIT L' + levels[i] + ' NO OVERLOOK POSE in this deal - no standable column has a floor over its head whose underside ends inside 12 m'); bad++; continue; }
      const A = decodePNG(fA), B = decodePNG(fB), C = fs.existsSync(fC) ? decodePNG(fC) : null;
      let dAB = 0, dAC = 0, dsum = 0, n = Math.min(A.d.length, B.d.length);
      for (let k = 0; k < n; k += 3) {
        const e = Math.abs(A.d[k] - B.d[k]) + Math.abs(A.d[k + 1] - B.d[k + 1]) + Math.abs(A.d[k + 2] - B.d[k + 2]);
        if (e > 18) { dAB++; dsum += e; }
        if (C && k < C.d.length) { const f = Math.abs(A.d[k] - C.d[k]) + Math.abs(A.d[k + 1] - C.d[k + 1]) + Math.abs(A.d[k + 2] - C.d[k + 2]); if (f > 18) dAC++; }
      }
      const px = A.w * A.h, weather = C ? dAC : -1;
      const stronger = C ? dAB > dAC : dAB > 0;
      if (!dAB || !stronger) bad++;
      console.log('SOFFIT L' + levels[i] + ' ' + (r.name || '?') + ' seat ' + r.sof.x + ',' + r.sof.y + ' deck side ' + r.sof.side
        + ', edge ' + r.sof.d.toFixed(2) + ' m, underside z ' + r.sof.z.toFixed(2) + ', heading ' + r.sof.hdg
        + ', pitch ' + r.sof.pitch + ' BH - COMPOSITED ' + A.w + 'x' + A.h + ': ' + dAB + ' of ' + px + ' px differ'
        + ' from the same load with SLABUND=0 (mean ' + (dAB ? (dsum / dAB / 3).toFixed(1) : 0) + ' per channel), against '
        + (C ? weather + ' px of self-disagreement between two identical frames of one load' : 'no weather arm')
        + (dAB ? (stronger ? ' - the pair is a pair' : ' - THE PAIR IS WEATHER: the two arms differ by no more than the load differs from itself')
          : ' - THE PAIR IS IDENTICAL: the underside term painted nothing here, so this is not a before/after')
        + '\n   ' + path.relative(process.cwd(), fA) + ' (shipped)  ' + path.relative(process.cwd(), fB) + ' (SLABUND=0)'
        + (C ? '  ' + path.relative(process.cwd(), fC) + ' (weather)' : ''));
    }
    console.log('LIVECAP-SOFFIT ' + (levels.length - bad) + ' of ' + levels.length + ' sector(s) framed an overlooked deck on '
      + url.replace(/\?.*/, '') + ' at the COMPOSITED stage; ' + bad + ' sector(s) painted no edge, posed nothing, or came back weather.');
    if (bad) process.exitCode = 1;
    return;
  }

  if (cmd === 'sweep') {
    const levels = (arg('levels', '0,1,2,3') + '').split(',').map(Number);
    await sweep({ url, levels, deals: +arg('deals', 12), seed: +arg('seed', 60), step: +arg('seedstep', 1013),
      dist: +arg('dist', 10), kind: arg('kind', ''), out, timeout: arg('timeout', 900) });
    return;
  }

  console.log([
    'usage:',
    '  node tools/livecap.js cap  --url <dev page> [--levels 0,1,2,3] [--dist 10] [--out DIR]',
    '  node tools/livecap.js cap  --pose "11.5, 1.5, undefined, -Math.PI/2, 0.0" [--level 0] [--name shot]',
    '  node tools/livecap.js both --url <dev page> [--levels 0,1,2,3] [--dist 10] [--out DIR] [--why]',
    '  node tools/livecap.js fg   <with-body.png> <without.png>',
    '  node tools/livecap.js both --url <dev page> [--dist 5] [--turn <rad>]',
    '                              --turn rotates the EYE (DEV.look) AFTER the seat search has seated him,',
    '                              so he sits off-axis or half outside the frame edge - the heading a slow',
    '                              turn shows, and the seat #922 was reported from. atan(0.72) = 0.62 rad',
    '                              is half the frustum at res 1.0, so that is the edge of vision.',,
    '  node tools/livecap.js pickup --url <dev page> [--levels 0,1,2,3] [--out DIR] [--keep]',
    '  node tools/livecap.js cost [--url <dev page>] [--levels 0,1,2,3] [--frames 24] [--yawFrames 8]',
    '                              [--yawSamples 8] [--passes 1]   yawFrames = FRAMES PER SAMPLE; the',
    '                              circle heading count is --yawSamples, not --yawFrames (#728)',
    '  node tools/livecap.js sweep [--url <dev page>] [--levels 0,1,2,3] [--deals 12] [--seed 60] [--dist 10]',
    '  node tools/livecap.js soffit [--url <dev page>] [--levels 0,1,2,3] [--out DIR]',
    '',
    'soffit = #421 criterion 3 off the RUNNING page: find the seat where a deck ends over the lens, then',
    'write three frames of ONE load - shipped, SLABUND=0 (the build where a floor above you wears the',
    "level's own ceiling sheet), and shipped again. The full-frame differing-pixel count is printed beside",
    'the count two identical frames of the same load disagree by, because a pair that beats only its own',
    'weather is not a pair. These are COMPOSITED frames: cv after bloom/grade/grain, which is what the',
    'screen shows and what tools/view.js surface deliberately is not.',
    '',
    'sweep = #611 bullet 2 on the deployed build: 12 dealt rooms per level, one page load per deal (the',
    'generator is cut from the URL, so a deal costs a load), a body at the 10 m seat that deal allows, and',
    'the pair of bars read at his own pixels. Prints every deal and then the WORST one per level - the',
    'deal with the smallest margin over its own bar - and exits non-zero when a level\'s worst deal is',
    'under either bar or when a row is vacuous. The bars are the two tools/view.js contrast gates (SEP_V,',
    'SEP_C), overridable with the same names.',
    '',
    'cost = the running game\'s own frame, timed at one seat four ways: the heading the deal authored,',
    'the pinned literal 0.6 rad, the same heading turned up at the storey, and a yaw circle. The',
    'running-game A/B that tools/view.js\'s `seat price` row has to agree with (#529): the harness',
    'times renderWorld batches in node, this times the frame a player gets. A sector whose dealt',
    'heading IS the pinned one prices nothing; if no sector does, the row says so and exits non-zero.',
    '',
    'both = one page load per arm, same seed, clock frozen, grain off, one body ~dist m down the',
    'view line; then the fg row: the value (luma) and chroma (saturation / hue) step at the pixels',
    'the frame delivered for that body. cap alone leaves the frames on disk to look at.',
    'A seat is used only when neither a wall nor a prop is on the camera-to-body line (the shipped',
    'sight rule, js/20_level.js blocked); if no offset clears, the CAP row says NO CLEAR SEAT and no',
    'body is placed. An fg row whose mask is under ' + (MIN_KEEP_FRAC * 100).toFixed(2) + '% of the frame prints VACUOUS',
    'and exits non-zero - that mask is dither, not a body. A weak colour step over the floor is a',
    'result and exits 0.',
    'CHROME=<path> overrides the chromium binary; the page must be reachable (a deployed Pages',
    'build or any http(s) url serving this repo with ?dev=1).'
  ].join('\n'));
}

main().catch(e => { console.log('LIVECAP-FAIL ' + (e && e.message || e)); process.exit(1); });
