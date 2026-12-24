'use strict';
/* あずきの世界一周 - ステージ1 JAPAN
   前作「あずきの大冒険」の作りを引き継ぐ：背景は景色だけの絵、床はプログラム製、
   操作はボタン／スワイプ切替式、あずきは前作ドット絵、基本アクションに「ワン！」。 */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);

/* ---------------- assets ---------------- */
const IMG = {};
const ASSETS = [
  'azuki-idle','azuki-jump','azuki-fall','azuki-bark','azuki-hurt','azuki-belly','azuki-surprise',
  'azuki-run0','azuki-run1','azuki-run2','azuki-run3','azuki-run4','azuki-run5','azuki-run6','azuki-run7',
  'bone','bone-gold','extra-01','torii','flag',
  'sparrow-fly0','sparrow-fly1','sparrow-fly2','sparrow-stand','bg-stage1','mole','mole-gold'
];
let loadedCount = 0;
function loadAssets(done){
  ASSETS.forEach(name => {
    const img = new Image();
    img.onload = img.onerror = () => { if(++loadedCount >= ASSETS.length) done(); };
    img.src = 'assets/' + name + (name.startsWith('bg-') ? '.webp' : '.png');
    IMG[name] = img;
  });
}

/* ---------------- audio (WebAudio synth) ---------------- */
let AC = null, soundOn = true, bgmTimer = null, bgmStep = 0;
function initAudio(){
  if(AC) { if(AC.state === 'suspended') AC.resume(); return; }
  try{
    AC = new (window.AudioContext || window.webkitAudioContext)();
    startBgm();
  }catch(e){ AC = null; }
}
function tone(f0, f1, dur, type, vol, when){
  if(!AC || !soundOn) return;
  const t = (when || AC.currentTime);
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(AC.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
/* noise burst, ported from the previous game (for the bark sound) */
function noiseBurst(dur, vol, freq){
  if(!AC) return;
  const t = AC.currentTime, len = Math.floor(AC.sampleRate * dur);
  const buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  const atkS = Math.floor(AC.sampleRate * 0.014);
  for(let i = 0; i < len; i++){
    let aw = Math.min(1, i / atkS); aw = aw * aw * (3 - 2 * aw);
    d[i] = (Math.random() * 2 - 1) * (1 - i / len) * aw;
  }
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900; f.Q.value = 1.1;
  const g = AC.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(AC.destination);
  src.start(t);
}
/* gentle original loop: music-box melody over soft bass (C major) */
const MEL = [523,587,659,784, 659,587,523,0, 440,523,587,659, 587,523,0,0,
             523,587,659,784, 880,784,659,587, 523,587,659,587, 523,0,0,0];
const BASS = [131,0,196,0, 110,0,165,0, 131,0,196,0, 147,0,196,0];
function startBgm(){
  if(bgmTimer || !AC) return;
  bgmTimer = setInterval(() => {
    if(!soundOn || state !== 'play' && state !== 'title' && state !== 'select') return;
    const i = bgmStep % 32;
    const t = AC.currentTime + 0.03;
    if(MEL[i]) tone(MEL[i], MEL[i], 0.34, 'triangle', 0.055, t);
    if(MEL[i]) tone(MEL[i] * 2, MEL[i] * 2, 0.18, 'sine', 0.018, t);
    if(i % 2 === 0 && BASS[i / 2]) tone(BASS[i / 2], BASS[i / 2], 0.5, 'sine', 0.05, t);
    bgmStep++;
  }, 300);
}
const SE = {
  jump(){ tone(300, 620, 0.16, 'square', 0.05); },
  cookie(){ tone(880, 880, 0.09, 'sine', 0.09); setTimeout(()=>tone(1318,1318,0.14,'sine',0.09), 55); },
  gold(){ [660,880,1108,1318].forEach((f,i)=>setTimeout(()=>tone(f,f,0.16,'triangle',0.1), i*70)); },
  bark(){ noiseBurst(0.13, 0.30, 1100); tone(620, 240, 0.14, 'square', 0.10); },
  splash(){ tone(500, 90, 0.35, 'sine', 0.14); },
  checkpoint(){ [523,659,784].forEach((f,i)=>setTimeout(()=>tone(f,f,0.15,'triangle',0.1), i*80)); },
  clear(){ [523,659,784,1046,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,f,0.22,'triangle',0.11), i*110)); },
  over(){ [392,330,262].forEach((f,i)=>setTimeout(()=>tone(f,f,0.25,'triangle',0.1), i*160)); }
};

/* ---------------- stage data ---------------- */
const STAGE_W = 12400, WORLD_H = 540;
const GROUND_PTS = [
  [0,440],[1400,440],[2200,415],[3400,415],[3600,445],[3900,445],[4000,468],[4400,468],
  [4500,445],[4600,445],[4750,420],[6200,420],[6600,450],[6960,450],[7060,520],[8180,520],
  [8300,450],[8700,400],[9000,400],[9800,412],[10600,400],[11200,400],[11400,430],[12400,430]
];
function groundY(x){
  if(x <= GROUND_PTS[0][0]) return GROUND_PTS[0][1];
  for(let i = 1; i < GROUND_PTS.length; i++){
    if(x <= GROUND_PTS[i][0]){
      const [x0,y0] = GROUND_PTS[i-1], [x1,y1] = GROUND_PTS[i];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
  }
  return GROUND_PTS[GROUND_PTS.length - 1][1];
}
const BRIDGE = { x0: 3860, x1: 4560, y: 442, peak: 404 };
function bridgeY(x){
  const t = (x - BRIDGE.x0) / (BRIDGE.x1 - BRIDGE.x0);
  return BRIDGE.y - Math.sin(t * Math.PI) * (BRIDGE.y - BRIDGE.peak);
}
const PLATFORMS = [
  {x:2920,y:388,w:110},{x:3080,y:358,w:110},{x:3240,y:328,w:110},{x:3420,y:368,w:120},
  {x:5200,y:352,w:120},{x:5380,y:306,w:120},{x:5560,y:262,w:120},
  {x:5780,y:306,w:120},{x:5960,y:352,w:120},
  {x:6860,y:452,w:200},{x:7120,y:452,w:200},{x:7380,y:452,w:200},
  {x:7640,y:452,w:200},{x:7900,y:452,w:200},{x:8160,y:452,w:200}
];
const POND = { x0: 6920, x1: 8200, surf: 452 };
const STREAM = { x0: 3960, x1: 4440, surf: 458 };
const CHECKPOINT_X = 4800, GOAL_X = 11960, TORII_X = 11980;

const cookies = [];
function groundRun(x0, x1, step){
  for(let x = x0; x <= x1; x += step){
    if(x > POND.x0 - 60 && x < POND.x1 + 60) continue;
    if(x > STREAM.x0 - 40 && x < STREAM.x1 + 40) continue;
    cookies.push({ x, y: groundY(x) - 58, got: false, gold: false });
  }
}
groundRun(450, 3800, 245);
groundRun(4650, 6800, 245);
groundRun(8450, 11850, 245);
for(let i = 0; i < 5; i++){
  const x = BRIDGE.x0 + 70 + i * 130;
  cookies.push({ x, y: bridgeY(x) - 58, got: false, gold: false });
}
PLATFORMS.forEach((p, i) => {
  if(i === 6) return; /* gold platform */
  cookies.push({ x: p.x + p.w / 2, y: p.y - 56, got: false, gold: false });
});
/* moles: bark at them and they ALWAYS drop a cookie (the golden one drops the secret) */
const MOLES = [
  { x: 1050, gold: false }, { x: 2650, gold: false }, { x: 5050, gold: false },
  { x: 8550, gold: false }, { x: 10900, gold: false },
  { x: 5575, gold: true, platY: 252 }
];
const COOKIE_TOTAL = cookies.length + MOLES.length;

/* ---------------- state ---------------- */
let state = 'title'; /* title | select | intro | play | pause | clear | over */
let controlMode = 'button';
try{ if(localStorage.getItem('azuki-world-tour-control') === 'swipe') controlMode = 'swipe'; }catch(e){}
let camX = 0, viewW = 960, scaleF = 1;
let startTime = 0, elapsed = 0, introT = 0;
let checkpoint = false, respawnX = 160;
const P = { x:160, y:0, vx:0, vy:0, w:54, h:62, face:1, onGround:false, dist:0,
            barkT:0, barkCd:0, hurtT:0, invT:0, dead:false };
let runTime = 0, lastRunFrame = -1, coyoteT = 0, jumpBufT = 0;
let dusts = [];
let lives = 3, gotCount = 0, gotGold = false;
let sparrows = [];
let moles = [];
let ripples = [], pops = [], splashes = [];
let toastTimer = null;

function resetStage(fromCheckpoint){
  for(let i = cookies.length - 1; i >= 0; i--) if(cookies[i].drop) cookies.splice(i, 1);
  cookies.forEach(c => c.got = false);
  moles = MOLES.map(m => ({ x: m.x, gold: m.gold, y: m.platY !== undefined ? m.platY : groundY(m.x),
                            up: false, pop: 0, done: false }));
  gotCount = 0; gotGold = false;
  lives = 3;
  checkpoint = !!fromCheckpoint ? checkpoint : false;
  respawnX = checkpoint ? CHECKPOINT_X : 160;
  P.x = respawnX; P.y = groundY(P.x) - P.h; P.vx = 0; P.vy = 0; P.face = 1;
  P.barkT = 0; P.barkCd = 0; P.hurtT = 0; P.invT = 0; P.dead = false; P.dist = 0;
  sparrows = [0,1,2].map(i => ({ x: P.x - 60 - i*46, y: P.y - 60 - i*14, vx:0, vy:0, leave:false, alpha:1, ph: i*1.7 }));
  ripples = []; pops = []; splashes = [];
  elapsed = 0; startTime = performance.now();
  updateHud();
}
function showToast(msg, ms){
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms || 1400);
}
function fmtTime(s){
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return m + ':' + String(ss).padStart(2, '0');
}
function updateHud(){
  $('boneCount').textContent = gotCount + '/' + COOKIE_TOTAL;
  $('hudLives').innerHTML = '';
  for(let i = 0; i < lives; i++){
    const im = document.createElement('img');
    im.src = 'assets/sparrow-stand.png'; im.alt = '';
    $('hudLives').appendChild(im);
  }
}

/* ---------------- input ---------------- */
const keys = { left:false, right:false };
const btn = { left:false, right:false };
let swipeMove = 0, fastFallT = 0;
function wantLeft(){ return keys.left || btn.left || swipeMove < 0; }
function wantRight(){ return keys.right || btn.right || swipeMove > 0; }

function bindHold(el, on, off){
  const start = e => { e.preventDefault(); initAudio(); el.classList.add('on'); on(); };
  const end = e => { el.classList.remove('on'); if(off) off(); };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', end);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindHold($('btnLeft'), () => btn.left = true, () => btn.left = false);
bindHold($('btnRight'), () => btn.right = true, () => btn.right = false);
bindHold($('btnJump'), () => doJump());
bindHold($('btnBark'), () => doBark());

window.addEventListener('keydown', e => {
  if(e.repeat) return;
  initAudio();
  if(e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if(e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if(e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space'){ doJump(); e.preventDefault(); }
  if(e.code === 'KeyB' || e.code === 'KeyX') doBark();
  if(e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
window.addEventListener('keyup', e => {
  if(e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if(e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});

/* swipe: left half = drag offset to move; right half = up-swipe jump / tap bark / down-swipe fast fall */
const pointers = new Map();
const swipeLayer = $('swipeLayer'), ring = $('fingerRing');
swipeLayer.addEventListener('pointerdown', e => {
  initAudio();
  swipeLayer.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
                              side: e.clientX < window.innerWidth / 2 ? 'L' : 'R', t: performance.now() });
  ring.classList.add('on');
  ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
});
swipeLayer.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId); if(!p) return;
  p.x = e.clientX; p.y = e.clientY;
  ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
  if(p.side === 'L'){
    const dx = p.x - p.sx;
    swipeMove = Math.abs(dx) < 9 ? 0 : (dx > 0 ? 1 : -1);
  } else if(p.y - p.sy > 44){
    fastFallT = 0.3;
  }
});
function swipeEnd(e){
  const p = pointers.get(e.pointerId); if(!p) return;
  pointers.delete(e.pointerId);
  if(pointers.size === 0){ ring.classList.remove('on'); swipeMove = 0; }
  if(p.side !== 'R') return;
  const dx = p.x - p.sx, dy = p.y - p.sy, dt = performance.now() - p.t;
  if(dy < -34 && dt < 450) doJump();
  else if(Math.abs(dx) < 14 && Math.abs(dy) < 14 && dt < 300) doBark();
  else if(dy > 34) fastFallT = 0.35;
}
swipeLayer.addEventListener('pointerup', swipeEnd);
swipeLayer.addEventListener('pointercancel', swipeEnd);

function setControlMode(mode, save){
  controlMode = mode === 'swipe' ? 'swipe' : 'button';
  if(save){ try{ localStorage.setItem('azuki-world-tour-control', controlMode); }catch(e){} }
  ['modeBtnButton','modeBtnButton2'].forEach(id => $(id).setAttribute('aria-pressed', controlMode === 'button' ? 'true' : 'false'));
  ['modeBtnSwipe','modeBtnSwipe2'].forEach(id => $(id).setAttribute('aria-pressed', controlMode === 'swipe' ? 'true' : 'false'));
  $('controlHint').textContent = controlMode === 'swipe'
    ? '左半分を押したまま左右にずらして移動 ／ 右半分：上スワイプでジャンプ・タップでワン！・下スワイプで急降下'
    : '◀ ▶ で移動、⬆ でジャンプ、ワン！ で吠える';
  applyControlsVisibility();
}
function applyControlsVisibility(){
  const playing = state === 'play' || state === 'intro';
  $('controls').classList.toggle('hidden', !(playing && controlMode === 'button'));
  swipeLayer.classList.toggle('on', playing && controlMode === 'swipe');
  if(controlMode !== 'swipe'){ pointers.clear(); ring.classList.remove('on'); swipeMove = 0; }
}
$('modeBtnButton').addEventListener('click', () => { initAudio(); setControlMode('button', true); });
$('modeBtnSwipe').addEventListener('click', () => { initAudio(); setControlMode('swipe', true); });
$('modeBtnButton2').addEventListener('click', () => { initAudio(); setControlMode('button', true); });
$('modeBtnSwipe2').addEventListener('click', () => { initAudio(); setControlMode('swipe', true); });

/* ---------------- actions ---------------- */
function doJump(){
  if(state !== 'play') return;
  jumpBufT = 0.12;
  tryJump();
}
function tryJump(){
  if(jumpBufT > 0 && (P.onGround || coyoteT > 0)){
    P.vy = -800; P.onGround = false; coyoteT = 0; jumpBufT = 0;
    SE.jump();
    burstDust(P.x + P.w / 2, P.y + P.h, 6);
  }
}
function burstDust(x, y, n){
  for(let i = 0; i < n; i++){
    dusts.push({ x: x + (Math.random() - 0.5) * 26, y: y - Math.random() * 3,
                 vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 45,
                 t: 0, life: 0.4 + Math.random() * 0.25, r: 2.5 + Math.random() * 3 });
  }
}
function doBark(){
  if(state !== 'play' || P.barkCd > 0) return;
  P.barkT = 0.35; P.barkCd = 0.45;
  const mx = P.x + (P.face > 0 ? P.w + 16 : -16), my = P.y + 16;
  ripples.push({ x: mx, y: my, r: 6, a: 1 });
  pops.push({ x: mx, y: my - 26, t: 0, txt: 'ワン！' });
  SE.bark();
  /* moles: bark near a popped-up mole and it retreats, always dropping a cookie */
  const pcx = P.x + P.w / 2;
  moles.forEach(m => {
    if(!m.done && m.pop > 0.6 && Math.abs(m.x - pcx) < 235){
      m.done = true; m.up = false;
      cookies.push({ x: m.x, y: m.y - 34, got: false, gold: m.gold,
                     drop: true, landed: false, vy: -370, vx: (Math.random() - 0.5) * 60 });
      pops.push({ x: m.x, y: m.y - 130, t: 0, txt: m.gold ? 'GOLD!' : 'COOKIE!' });
    }
  });
}
function loseLife(){
  lives--;
  updateHud();
  const s = sparrows.filter(s => !s.leave).pop();
  if(s) s.leave = true;
  if(lives <= 0){
    state = 'over'; SE.over();
    $('btnOverCheckpoint').style.display = checkpoint ? '' : 'none';
    showScreen('overScreen');
    applyControlsVisibility();
    return;
  }
  P.x = respawnX; P.y = groundY(P.x) - P.h; P.vx = 0; P.vy = 0;
  P.hurtT = 0.5; P.invT = 1.2;
}

/* ---------------- screens ---------------- */
const SCREENS = ['titleScreen','selectScreen','pauseScreen','clearScreen','overScreen'];
function showScreen(id){
  SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
  if(!id) SCREENS.forEach(s => $(s).classList.add('hidden'));
  $('hud').classList.toggle('hidden', !(id === null && (state === 'play' || state === 'intro' || state === 'pause')));
}
const STAGES = [
  { n:'STAGE 1', name:'JAPAN', playable:true },
  { n:'STAGE 2', name:'HONG KONG' }, { n:'STAGE 3', name:'HAWAII' },
  { n:'STAGE 4', name:'CALIFORNIA' }, { n:'STAGE 5', name:'PARIS' },
  { n:'STAGE 6', name:'SCOTLAND' }, { n:'STAGE 7', name:'ANTARCTICA' }
];
STAGES.forEach(st => {
  const d = document.createElement('button');
  d.type = 'button';
  d.className = 'stage-card' + (st.playable ? '' : ' soon');
  d.innerHTML = '<div class="s-num">' + st.n + '</div><div class="s-name">' + (st.playable ? st.name : 'COMING SOON') + '</div>';
  if(st.playable) d.addEventListener('click', () => { initAudio(); startStage(); });
  $('stageGrid').appendChild(d);
});
function startStage(){
  showScreen(null);
  resetStage(false);
  state = 'intro'; introT = 0;
  $('introCard').classList.remove('hidden');
  $('hud').classList.remove('hidden');
  applyControlsVisibility();
}
function togglePause(){
  if(state === 'play'){
    state = 'pause'; showScreen('pauseScreen');
    $('hud').classList.remove('hidden');
  } else if(state === 'pause'){
    state = 'play'; showScreen(null);
    $('hud').classList.remove('hidden');
    startTime = performance.now() - elapsed * 1000;
  }
  applyControlsVisibility();
}
$('btnStart').addEventListener('click', () => { initAudio(); state = 'select'; showScreen('selectScreen'); });
$('btnBackTitle').addEventListener('click', () => { state = 'title'; showScreen('titleScreen'); });
$('btnPause').addEventListener('click', () => { initAudio(); togglePause(); });
$('btnResume').addEventListener('click', togglePause);
$('btnRetry').addEventListener('click', () => startStage());
$('btnQuitTitle').addEventListener('click', () => { state = 'title'; showScreen('titleScreen'); applyControlsVisibility(); });
$('btnAgain').addEventListener('click', () => startStage());
$('btnClearTitle').addEventListener('click', () => { state = 'title'; showScreen('titleScreen'); applyControlsVisibility(); });
$('btnOverRetry').addEventListener('click', () => startStage());
$('btnOverCheckpoint').addEventListener('click', () => { resetStage(true); lives = 3; updateHud(); state = 'play'; showScreen(null); $('hud').classList.remove('hidden'); applyControlsVisibility(); });
$('btnOverTitle').addEventListener('click', () => { state = 'title'; showScreen('titleScreen'); applyControlsVisibility(); });
$('btnSound').addEventListener('click', () => {
  soundOn = !soundOn;
  $('btnSound').textContent = soundOn ? 'SOUND ON' : 'SOUND OFF';
  if(soundOn) initAudio();
});

/* ---------------- update ---------------- */
function surfaceAt(x, feetY){
  let g = groundY(x);
  if(x > BRIDGE.x0 && x < BRIDGE.x1){
    const by = bridgeY(x);
    if(feetY <= by + 26) g = Math.min(g, by);
  }
  return g;
}
function update(dt){
  if(state === 'intro'){
    introT += dt;
    if(introT > 1.6){ state = 'play'; $('introCard').classList.add('hidden'); startTime = performance.now(); applyControlsVisibility(); }
    return;
  }
  if(state !== 'play') return;
  elapsed = (performance.now() - startTime) / 1000;
  $('hudTime').textContent = fmtTime(elapsed);
  if(fastFallT > 0) fastFallT -= dt;
  if(P.barkT > 0) P.barkT -= dt;
  if(P.barkCd > 0) P.barkCd -= dt;
  if(P.hurtT > 0) P.hurtT -= dt;
  if(P.invT > 0) P.invT -= dt;

  /* movement: acceleration model from the previous game (accel 2400, friction 2600/500, max 305) */
  const MAXVX = 305;
  let mv = 0;
  if(wantLeft()) mv -= 1;
  if(wantRight()) mv += 1;
  if(mv !== 0){
    P.face = mv;
    P.vx = Math.max(-MAXVX, Math.min(MAXVX, P.vx + mv * 2400 * dt));
  } else {
    const fr = P.onGround ? 2600 : 500, s = Math.sign(P.vx);
    P.vx -= s * fr * dt;
    if(Math.sign(P.vx) !== s) P.vx = 0;
  }
  P.x += P.vx * dt;
  P.x = Math.max(30, Math.min(STAGE_W - 60, P.x));
  if(P.onGround && Math.abs(P.vx) > 30){
    runTime += dt * Math.abs(P.vx) / 29;
    const rf = Math.floor(runTime) % 8;
    if(rf !== lastRunFrame){
      lastRunFrame = rf;
      if((rf === 1 || rf === 5) && Math.abs(P.vx) > 90)
        burstDust(P.x + P.w / 2 - P.face * 20, P.y + P.h - 2, 3);
    }
  } else lastRunFrame = -1;

  const feetBefore = P.y + P.h;
  const vyBefore = P.vy;
  P.vy += (fastFallT > 0 ? 4290 : 1950) * dt;
  if(P.vy > 1100) P.vy = 1100;
  P.y += P.vy * dt;
  const feet = P.y + P.h;
  const cx = P.x + P.w / 2;

  let landed = false;
  const g = surfaceAt(cx, feetBefore);
  if(feet >= g && P.vy >= 0 && feetBefore <= g + 30){ P.y = g - P.h; P.vy = 0; landed = true; }
  for(const p of PLATFORMS){
    if(cx > p.x - 6 && cx < p.x + p.w + 6 && feet >= p.y && feetBefore <= p.y + 4 && P.vy >= 0){
      P.y = p.y - P.h; P.vy = 0; landed = true;
    }
  }
  if(!landed && feet < g - 2 && P.vy >= 0){
    /* walked off a ledge or slope rising: snap down to ground when close */
    if(feet >= g - 26){ P.y = g - P.h; P.vy = 0; landed = true; }
  }
  if(landed && !P.onGround && vyBefore > 430) burstDust(cx, P.y + P.h, 5);
  P.onGround = landed;
  if(P.onGround) coyoteT = 0.11; else coyoteT -= dt;
  if(jumpBufT > 0){ jumpBufT -= dt; tryJump(); }

  /* pond hazard */
  if(cx > POND.x0 && cx < POND.x1 && feet > POND.surf + 34){
    splashes.push({ x: cx, y: POND.surf, t: 0 });
    SE.splash();
    loseLife();
    return;
  }
  /* checkpoint */
  if(!checkpoint && cx >= CHECKPOINT_X){
    checkpoint = true; respawnX = CHECKPOINT_X;
    showToast('CHECKPOINT'); SE.checkpoint();
  }
  /* cookies */
  for(const c of cookies){
    if(c.got) continue;
    if(c.drop && !c.landed) continue;
    const dx = cx - c.x, dy = (P.y + P.h / 2) - c.y;
    if(dx * dx + dy * dy < 52 * 52){
      c.got = true; gotCount++;
      if(c.gold){ gotGold = true; SE.gold(); showToast('SECRET!'); }
      else SE.cookie();
      updateHud();
    }
  }
  /* goal */
  if(cx >= GOAL_X){
    state = 'clear'; SE.clear();
    $('clearStats').innerHTML = 'TIME ' + fmtTime(elapsed) + '<br>骨クッキー ' + gotCount + ' / ' + COOKIE_TOTAL;
    $('clearSecret').textContent = gotGold ? '★ SECRET 金の骨クッキーを見つけた！' : '★ SECRET はまだ見つかっていない…';
    showScreen('clearScreen');
    $('hud').classList.remove('hidden');
    applyControlsVisibility();
    return;
  }
  /* moles: pop up when azuki comes near, sink back if she leaves without barking */
  moles.forEach(m => {
    if(m.done){ m.pop = Math.max(0, m.pop - dt * 3.2); return; }
    const adx = Math.abs(m.x - cx);
    if(!m.up && adx < 320) m.up = true;
    else if(m.up && adx > 430) m.up = false;
    m.pop += ((m.up ? 1 : 0) - m.pop) * Math.min(1, dt * 6.5);
  });
  /* dropped cookies: fall and land, then behave like normal cookies */
  for(const c of cookies){
    if(!c.drop || c.landed || c.got) continue;
    c.vy += 1500 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    let landY = groundY(c.x);
    for(const p of PLATFORMS) if(c.x > p.x && c.x < p.x + p.w && p.y >= c.y - 60 && p.y < landY) landY = p.y;
    if(c.y >= landY - 14){ c.y = landY - 14; c.landed = true; }
  }
  /* sparrows follow (wave follow, like the previous game) */
  const t = performance.now() / 1000;
  sparrows.forEach((s, i) => {
    if(s.leave){
      s.x += 130 * dt; s.y -= 150 * dt; s.alpha = Math.max(0, s.alpha - dt * 0.8);
      return;
    }
    const tx = P.x + P.w / 2 - P.face * (62 + i * 50) - 24 + Math.sin(t * 1.4 + s.ph) * 10;
    const ty = P.y - 52 - i * 16 + Math.sin(t * 2.2 + s.ph) * 9;
    s.vx += (tx - s.x) * 5.2 * dt; s.vy += (ty - s.y) * 5.2 * dt;
    s.vx *= 0.86; s.vy *= 0.86;
    s.x += s.vx; s.y += s.vy;
  });
  ripples.forEach(r => { r.r += 260 * dt; r.a -= 2.6 * dt; });
  ripples = ripples.filter(r => r.a > 0);
  pops.forEach(p => { p.t += dt; p.y -= 34 * dt; });
  pops = pops.filter(p => p.t < 0.7);
  splashes.forEach(s => s.t += dt);
  splashes = splashes.filter(s => s.t < 0.5);
  dusts.forEach(d => { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 130 * dt; });
  dusts = dusts.filter(d => d.t < d.life);

  const targetCam = Math.max(0, Math.min(STAGE_W - viewW, P.x - viewW * 0.38));
  camX += (targetCam - camX) * Math.min(1, dt * 7);
  const prog = Math.max(0, Math.min(1, cx / GOAL_X));
  $('progressFill').style.width = (prog * 100) + '%';
  $('progressDog').style.left = (prog * 100) + '%';
}

/* ---------------- render ---------------- */
/* background: ONE painting for the whole stage, panned with progress — never tiled, never repeated */
function drawBackground(){
  const img = IMG['bg-stage1'];
  if(!img || !img.naturalWidth) return;
  const s = Math.max(WORLD_H / img.naturalHeight, viewW / img.naturalWidth);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  const maxOff = Math.max(0, dw - viewW);
  const prog = STAGE_W - viewW > 0 ? Math.max(0, Math.min(1, camX / (STAGE_W - viewW))) : 0;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, -maxOff * prog, WORLD_H - dh, dw, dh);
}
function drawWater(x0, x1, surf){
  const grd = ctx.createLinearGradient(0, surf, 0, WORLD_H);
  grd.addColorStop(0, 'rgba(120,190,225,0.85)');
  grd.addColorStop(1, 'rgba(50,110,165,0.95)');
  ctx.fillStyle = grd;
  ctx.fillRect(x0 - camX, surf, x1 - x0, WORLD_H - surf);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  const t = performance.now() / 600;
  ctx.beginPath();
  for(let x = Math.max(x0, camX); x < Math.min(x1, camX + viewW); x += 26){
    const y = surf + Math.sin(x / 40 + t) * 1.6;
    x === Math.max(x0, camX) ? ctx.moveTo(x - camX, y) : ctx.lineTo(x - camX, y);
  }
  ctx.stroke();
}
let dirtPat = null;
function drawGround(){
  if(!dirtPat){
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 96);
    grd.addColorStop(0, '#9a7850'); grd.addColorStop(1, '#77572f');
    g.fillStyle = grd; g.fillRect(0, 0, 96, 96);
    g.fillStyle = 'rgba(60,40,18,0.16)';
    [[14,20],[58,12],[82,38],[30,58],[66,74],[10,84],[46,34],[88,86]].forEach(([x,y]) => { g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); });
    g.fillStyle = 'rgba(255,235,200,0.10)';
    [[24,44],[74,58],[40,88],[90,16]].forEach(([x,y]) => { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); });
    dirtPat = ctx.createPattern(c, 'repeat');
  }
  const x0 = Math.max(0, camX - 60), x1 = Math.min(STAGE_W, camX + viewW + 60);
  ctx.save();
  ctx.translate(-camX, 0);
  ctx.beginPath();
  ctx.moveTo(x0, WORLD_H);
  for(let x = x0; x <= x1; x += 18) ctx.lineTo(x, groundY(x));
  ctx.lineTo(x1, WORLD_H);
  ctx.closePath();
  ctx.fillStyle = dirtPat; ctx.fill();
  ctx.restore();
  /* grass band */
  ctx.beginPath();
  ctx.moveTo(x0 - camX, groundY(x0) + 16);
  for(let x = x0; x <= x1; x += 18) ctx.lineTo(x - camX, groundY(x) + 16);
  for(let x = x1; x >= x0; x -= 18) ctx.lineTo(x - camX, groundY(x));
  ctx.closePath();
  const gg = ctx.createLinearGradient(0, 380, 0, 500);
  gg.addColorStop(0, '#8fce62'); gg.addColorStop(1, '#67ab42');
  ctx.fillStyle = gg; ctx.fill();
  ctx.strokeStyle = 'rgba(240,255,215,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for(let x = x0; x <= x1; x += 18){
    const y = groundY(x);
    x === x0 ? ctx.moveTo(x - camX, y) : ctx.lineTo(x - camX, y);
  }
  ctx.stroke();
}
function drawBridge(){
  ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  for(let x = BRIDGE.x0; x <= BRIDGE.x1; x += 22){
    const y = bridgeY(x);
    x === BRIDGE.x0 ? ctx.moveTo(x - camX, y) : ctx.lineTo(x - camX, y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#a9805a'; ctx.lineWidth = 4;
  ctx.beginPath();
  for(let x = BRIDGE.x0; x <= BRIDGE.x1; x += 22){
    const y = bridgeY(x) - 14;
    x === BRIDGE.x0 ? ctx.moveTo(x - camX, y) : ctx.lineTo(x - camX, y);
  }
  ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#8a6844';
  for(let x = BRIDGE.x0 + 30; x < BRIDGE.x1; x += 88){
    ctx.beginPath();
    ctx.moveTo(x - camX, bridgeY(x) - 2);
    ctx.lineTo(x - camX, bridgeY(x) - 16);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a5c38';
  ctx.fillRect(BRIDGE.x0 - camX - 4, bridgeY(BRIDGE.x0), 9, 34);
  ctx.fillRect(BRIDGE.x1 - camX - 4, bridgeY(BRIDGE.x1), 9, 34);
}
let stonePat = null;
function drawPlatforms(){
  if(!stonePat){
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#c7a06b'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(90,60,30,0.16)';
    [[8,10],[40,26],[22,48],[54,52],[30,8]] .forEach(([x,y]) => { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); });
    stonePat = ctx.createPattern(c, 'repeat');
  }
  for(const p of PLATFORMS){
    if(p.x + p.w < camX - 40 || p.x > camX + viewW + 40) continue;
    const sx = p.x - camX;
    ctx.fillStyle = stonePat;
    ctx.strokeStyle = '#7d6240'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx, p.y, p.w, 18, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(sx + 3, p.y, p.w - 6, 5);
  }
}
function drawImage(img, x, y, w, h, flip, alpha){
  ctx.save();
  if(alpha !== undefined) ctx.globalAlpha = alpha;
  if(flip){ ctx.translate(x + w / 2, 0); ctx.scale(-1, 1); ctx.translate(-(x + w / 2), 0); }
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}
/* the previous game's sprite method: fixed height, width from the image's own aspect,
   bottom-center anchored, pixel smoothing OFF (no squash, no clipping, no blur) */
function drawSprite(img, cx, bottomY, h, flip, alpha){
  if(!img || !img.naturalWidth) return;
  const w = h * img.naturalWidth / img.naturalHeight;
  ctx.save();
  if(alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(cx, bottomY);
  if(flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
}
function render(){
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save();
  ctx.scale(scaleF, scaleF);
  drawBackground();
  drawWater(STREAM.x0, STREAM.x1, STREAM.surf);
  drawWater(POND.x0, POND.x1, POND.surf);
  drawGround();
  drawBridge();
  drawPlatforms();
  /* torii + flag */
  const toriiH = 218, toriiW = toriiH * (IMG.torii.width / IMG.torii.height);
  drawImage(IMG.torii, TORII_X - camX - toriiW / 2, groundY(TORII_X) - toriiH, toriiW, toriiH);
  const flagH = 128, flagW = flagH * (IMG.flag.width / IMG.flag.height);
  drawImage(IMG.flag, CHECKPOINT_X - camX - 8, groundY(CHECKPOINT_X) - flagH, flagW, flagH);
  if(checkpoint){
    ctx.fillStyle = '#ffd94d';
    const t = performance.now() / 300;
    for(let i = 0; i < 5; i++){
      const a = t + i * 1.256, r = 12 + (i % 2) * 5;
      ctx.beginPath();
      ctx.arc(CHECKPOINT_X - camX + 26 + Math.cos(a) * r, groundY(CHECKPOINT_X) - flagH + 8 + Math.sin(a) * r * 0.5, 2.4, 0, 7);
      ctx.fill();
    }
  }
  /* moles (slide out of the ground; a "ワン！" bubble prompts the bark) */
  for(const m of moles){
    const img = IMG[m.gold ? 'mole-gold' : 'mole'];
    if(!img || !img.naturalWidth) continue;
    const sx = m.x - camX;
    if(sx < -180 || sx > viewW + 180) continue;
    const MH = 118, MW = MH * img.naturalWidth / img.naturalHeight;
    ctx.save();
    ctx.beginPath(); ctx.rect(sx - MW / 2 - 6, 0, MW + 12, m.y + 5); ctx.clip();
    ctx.drawImage(img, sx - MW / 2, m.y - MH + (1 - m.pop) * MH * 0.8, MW, MH);
    ctx.restore();
    if(!m.done && m.pop > 0.7){
      const bx = sx, by = m.y - MH - 26 + Math.sin(performance.now() / 300 + m.x) * 3;
      ctx.fillStyle = 'rgba(255,253,246,0.96)';
      ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(bx - 44, by - 20, 88, 38, 12); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 8, by + 17); ctx.lineTo(bx + 8, by + 17); ctx.lineTo(bx, by + 30); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c2503f';
      ctx.font = 'bold 21px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('ワン！', bx, by + 1);
    }
  }
  /* cookies */
  const t = performance.now() / 1000;
  for(const c of cookies){
    if(c.got || c.x < camX - 60 || c.x > camX + viewW + 60) continue;
    const bob = Math.sin(t * 2.4 + c.x) * 3.5;
    const s = c.gold ? 56 : 44;
    drawImage(c.gold ? IMG['bone-gold'] : IMG.bone, c.x - camX - s / 2, c.y - s / 2 + bob, s, s * 0.74);
  }
  /* sparrows */
  const flap = ['sparrow-fly0','sparrow-fly1','sparrow-fly2','sparrow-fly1'];
  sparrows.forEach((s, i) => {
    const fr = flap[Math.floor(t * 9 + i) % 4];
    drawSprite(IMG[fr], s.x - camX + 24, s.y + 36, 36, s.vx < -12, s.alpha);
  });
  /* azuki (previous game's pose heights and run lift table) */
  let azName = 'azuki-idle', azH = 64 + Math.sin(t * 4) * 1.4, azLift = 0;
  if(P.barkT > 0){ azName = 'azuki-bark'; azH = 68; }
  else if(P.hurtT > 0){ azName = 'azuki-hurt'; azH = 66; }
  else if(!P.onGround){ azName = P.vy < 0 ? 'azuki-jump' : 'azuki-fall'; azH = 66; }
  else if(Math.abs(P.vx) > 36){
    const rf = Math.floor(runTime) % 8;
    const LIFT = [-3, 0, -4, 0, -2, 0, -4, -1];
    azName = 'azuki-run' + rf; azLift = LIFT[rf];
    azH = 68 - ((rf === 1 || rf === 3 || rf === 5) ? 3.5 : 0);
  }
  const blink = P.invT > 0 && Math.floor(t * 14) % 2 === 0;
  azH *= 1.25; azLift *= 1.25; /* a little larger than the previous game, per the user's call */
  if(!blink) drawSprite(IMG[azName], P.x + P.w / 2 - camX, P.y + P.h + azLift, azH, P.face < 0);
  /* ripples + pops + splashes */
  for(const r of ripples){
    ctx.strokeStyle = 'rgba(255,255,255,' + (r.a * 0.9) + ')';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(r.x - camX, r.y, r.r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,180,235,' + (r.a * 0.6) + ')';
    ctx.beginPath(); ctx.arc(r.x - camX, r.y, r.r * 0.66, 0, 7); ctx.stroke();
  }
  ctx.font = '800 19px "Hiragino Maru Gothic ProN", sans-serif';
  ctx.textAlign = 'center';
  for(const p of pops){
    ctx.fillStyle = 'rgba(92,67,38,' + (1 - p.t / 0.7) + ')';
    ctx.fillText(p.txt, p.x - camX, p.y);
  }
  for(const s of splashes){
    ctx.fillStyle = 'rgba(190,225,250,' + (1 - s.t / 0.5) + ')';
    for(let i = 0; i < 7; i++){
      const dx = (i - 3) * 13, dy = -Math.sin(s.t * 9 + i) * 22 * (1 - s.t);
      ctx.beginPath(); ctx.arc(s.x - camX + dx, s.y + dy, 3.6, 0, 7); ctx.fill();
    }
  }
  for(const d of dusts){
    ctx.fillStyle = 'rgba(255,233,201,' + (0.75 * (1 - d.t / d.life)) + ')';
    ctx.beginPath(); ctx.arc(d.x - camX, d.y, d.r, 0, 7); ctx.fill();
  }
  ctx.restore();
}

/* ---------------- loop / resize ---------------- */
let lastT = performance.now();
function loop(now){
  const dt = Math.min(0.033, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  if(state !== 'title' && state !== 'select') render();
  requestAnimationFrame(loop);
}
function resize(){
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.floor(window.innerWidth * dpr);
  cv.height = Math.floor(window.innerHeight * dpr);
  scaleF = cv.height / WORLD_H;
  viewW = cv.width / scaleF;
}
window.addEventListener('resize', resize);

/* ---------------- init ---------------- */
loadAssets(() => {
  $('loading').style.display = 'none';
  setControlMode(controlMode, false);
  showScreen('titleScreen');
  resize();

/* debug/verification hook */
window.WT = { P, cookies, get moles(){ return moles; }, get state(){ return state; }, get camX(){ return camX; } };
  requestAnimationFrame(loop);
});
resize();
