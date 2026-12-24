'use strict';
/* あずきの世界一周 (Azuki Around the World)
   前作「あずきの大冒険」の作りを引き継ぐ：背景は景色だけの1枚絵、床はプログラム製、
   操作はボタン／スワイプ切替式、あずきは前作ドット絵、基本アクションに「ワン！」。
   エンジンはステージデータ駆動：STAGES の定義だけでステージが差し替わる。 */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);

/* ---------------- assets ----------------
   Common assets load at boot; each stage's own assets (background, follower,
   collectible, boss art) load when the stage is picked, per the spec memo. */
const IMG = {};
const COMMON_ASSETS = [
  'azuki-idle','azuki-jump','azuki-fall','azuki-bark','azuki-hurt','azuki-belly','azuki-surprise',
  'azuki-run0','azuki-run1','azuki-run2','azuki-run3','azuki-run4','azuki-run5','azuki-run6','azuki-run7',
  'bone','extra-01','flag'
];
function loadNamed(names, done){
  if(!names.length){ done(); return; }
  let n = 0;
  names.forEach(name => {
    if(IMG[name]){ if(++n >= names.length) done(); return; }
    const img = new Image();
    img.onload = img.onerror = () => { if(++n >= names.length) done(); };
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
/* per-stage gentle original loops (music-box melody over soft bass) */
const MUSIC = {
  japan: { ms: 300,
    mel: [523,587,659,784, 659,587,523,0, 440,523,587,659, 587,523,0,0,
          523,587,659,784, 880,784,659,587, 523,587,659,587, 523,0,0,0],
    bass: [131,0,196,0, 110,0,165,0, 131,0,196,0, 147,0,196,0] },
  hongkong: { ms: 270,
    mel: [587,659,784,880, 784,659,587,659, 523,587,659,587, 440,523,587,0,
          587,659,784,880, 1046,880,784,659, 587,659,784,587, 587,0,0,0],
    bass: [147,0,220,0, 131,0,196,0, 147,0,220,0, 165,0,220,0] },
  hawaii: { ms: 330,
    mel: [523,659,784,659, 880,784,659,587, 523,659,784,880, 784,659,587,0,
          523,659,784,659, 880,784,1046,880, 784,659,587,523, 523,0,0,0],
    bass: [131,0,196,0, 175,0,196,0, 131,0,196,0, 196,0,147,0] },
  california: { ms: 250,
    mel: [659,784,880,784, 659,587,523,587, 659,784,880,1046, 880,784,659,0,
          659,784,880,784, 659,587,659,784, 587,523,587,659, 659,0,0,0],
    bass: [165,0,247,0, 131,0,196,0, 165,0,247,0, 147,0,220,0] },
  paris: { ms: 340,
    mel: [587,698,880,784, 880,1046,880,784, 698,587,659,698, 587,523,587,0,
          587,698,880,784, 880,1046,1175,1046, 880,784,698,587, 587,0,0,0],
    bass: [147,0,175,0, 117,0,175,0, 147,0,175,0, 220,0,175,0] },
  scotland: { ms: 310,
    mel: [440,523,587,659, 587,523,440,392, 440,523,587,784, 659,587,523,0,
          440,523,587,659, 784,659,587,523, 587,523,440,392, 440,0,0,0],
    bass: [110,0,165,0, 98,0,147,0, 110,0,165,0, 131,0,165,0] },
  antarctica: { ms: 320,
    mel: [659,784,1046,880, 784,659,587,659, 523,587,659,784, 659,587,523,0,
          659,784,1046,1175, 1046,880,784,659, 587,659,784,587, 523,0,0,0],
    bass: [131,0,196,0, 110,0,165,0, 131,0,196,0, 147,0,165,0] }
};
let curMusic = MUSIC.japan;
function startBgm(){
  if(bgmTimer || !AC) return;
  bgmTimer = setInterval(() => {
    if(!soundOn || state !== 'play' && state !== 'title' && state !== 'select') return;
    const M = curMusic, i = bgmStep % 32;
    const t = AC.currentTime + 0.03;
    if(M.mel[i]) tone(M.mel[i], M.mel[i], 0.34, 'triangle', 0.05, t);
    if(M.mel[i]) tone(M.mel[i] * 2, M.mel[i] * 2, 0.18, 'sine', 0.016, t);
    if(i % 2 === 0 && M.bass[i / 2]) tone(M.bass[i / 2], M.bass[i / 2], 0.5, 'sine', 0.045, t);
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
  over(){ [392,330,262].forEach((f,i)=>setTimeout(()=>tone(f,f,0.25,'triangle',0.1), i*160)); },
  boing(){ tone(240, 700, 0.18, 'sine', 0.12); },
  hit(){ tone(220, 110, 0.2, 'sawtooth', 0.08); },
  bell(){ tone(1568, 1568, 0.3, 'sine', 0.07); setTimeout(()=>tone(1568,1568,0.4,'sine',0.06), 180); }
};

/* ---------------- stage definitions ---------------- */
const WORLD_H = 540;
let S = null, SIDX = 0;
let cookies = [], stageTotal = 0;

function groundY(x){
  const pts = S.ground;
  if(x <= pts[0][0]) return pts[0][1];
  for(let i = 1; i < pts.length; i++){
    if(x <= pts[i][0]){
      const [x0,y0] = pts[i-1], [x1,y1] = pts[i];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
  }
  return pts[pts.length - 1][1];
}
function bridgeY(x){
  const b = S.bridge, t = (x - b.x0) / (b.x1 - b.x0);
  return b.y - Math.sin(t * Math.PI) * (b.y - b.peak);
}
/* collectible layout helpers (used by each stage's build) */
function groundRun(x0, x1, step, avoid){
  for(let x = x0; x <= x1; x += step){
    if(avoid && avoid(x)) continue;
    cookies.push({ x, y: groundY(x) - 58, got: false, gold: false });
  }
}
function arcRun(cx, cy, r, a0, a1, n){
  for(let i = 0; i < n; i++){
    const a = a0 + (a1 - a0) * (n === 1 ? 0 : i / (n - 1));
    cookies.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, got: false, gold: false });
  }
}

const STAGES = [
/* ================= STAGE 1 JAPAN ================= */
{
  n: 'STAGE 1', name: 'JAPAN', music: 'japan', mode: 'walk', playable: true,
  assets: ['sparrow-fly0','sparrow-fly1','sparrow-fly2','sparrow-stand','bg-stage1','mole','mole-gold','torii','bone-gold'],
  bg: 'bg-stage1', width: 12400,
  ground: [
    [0,440],[1400,440],[2200,415],[3400,415],[3600,445],[3900,445],[4000,468],[4400,468],
    [4500,445],[4600,445],[4750,420],[6200,420],[6600,450],[6960,450],[7060,520],[8180,520],
    [8300,450],[8700,400],[9000,400],[9800,412],[10600,400],[11200,400],[11400,430],[12400,430]
  ],
  bridge: { x0: 3860, x1: 4560, y: 442, peak: 404 },
  platforms: [
    {x:2920,y:388,w:110},{x:3080,y:358,w:110},{x:3240,y:328,w:110},{x:3420,y:368,w:120},
    {x:5200,y:352,w:120},{x:5380,y:306,w:120},{x:5560,y:262,w:120},
    {x:5780,y:306,w:120},{x:5960,y:352,w:120},
    {x:6860,y:452,w:200},{x:7120,y:452,w:200},{x:7380,y:452,w:200},
    {x:7640,y:452,w:200},{x:7900,y:452,w:200},{x:8160,y:452,w:200}
  ],
  waters: [
    { x0: 3960, x1: 4440, surf: 458, hazard: false },
    { x0: 6920, x1: 8200, surf: 452, hazard: true }
  ],
  checkpoint: 4800, goal: 11960, goalArt: 'torii',
  collectImg: 'bone', collectLabel: '骨クッキー', collectH: 44,
  folFrames: ['sparrow-fly0','sparrow-fly1','sparrow-fly2','sparrow-fly1'], folStand: 'sparrow-stand', folH: 36,
  moles: [
    { x: 1050, gold: false }, { x: 2650, gold: false }, { x: 5050, gold: false },
    { x: 8550, gold: false }, { x: 10900, gold: false },
    { x: 5575, gold: true, platY: 252 }
  ],
  secretText: '金の骨クッキー',
  build(){
    const pond = S.waters[1], stream = S.waters[0];
    const avoid = x => (x > pond.x0 - 60 && x < pond.x1 + 60) || (x > stream.x0 - 40 && x < stream.x1 + 40);
    groundRun(450, 3800, 245, avoid);
    groundRun(4650, 6800, 245, avoid);
    groundRun(8450, 11850, 245, avoid);
    for(let i = 0; i < 5; i++){
      const x = S.bridge.x0 + 70 + i * 130;
      cookies.push({ x, y: bridgeY(x) - 58, got: false, gold: false });
    }
    S.platforms.forEach((p, i) => {
      if(i === 6) return; /* gold mole's platform */
      cookies.push({ x: p.x + p.w / 2, y: p.y - 56, got: false, gold: false });
    });
  }
},
/* later stages are appended below as they are built */
/* ================= STAGE 2 HONG KONG (tram, stop-and-go) ================= */
{
  n: 'STAGE 2', name: 'HONG KONG', music: 'hongkong', mode: 'tram', playable: true,
  assets: ['bg-stage2','fol-panda-0','fol-panda-1','fol-panda-2','fol-panda-stand','col-dimsum'],
  bg: 'bg-stage2', width: 12400,
  ground: [
    [0,448],[2400,448],[3600,428],[5600,428],[6800,452],[9000,452],[10200,432],[12400,432]
  ],
  bridge: null,
  platforms: [
    {x:2900,y:330,w:120},{x:3150,y:290,w:120},{x:3400,y:330,w:120},
    {x:7300,y:320,w:120},{x:7550,y:280,w:120},
    {x:9800,y:330,w:120}
  ],
  waters: [],
  checkpoint: 6100, goal: 12000, goalArt: 'arch', goalColor: '#d43d2a',
  collectImg: 'col-dimsum', collectLabel: '点心', collectH: 40,
  folFrames: ['fol-panda-0','fol-panda-1','fol-panda-2','fol-panda-1'], folStand: 'fol-panda-stand', folH: 40,
  palette: { dirt0:'#5d5d68', dirt1:'#40404a', grass0:'#9aa0ad', grass1:'#767c8a',
             plat:'#b08954', platLine:'#6e5230', platTop:'#8a6844' },
  moles: null,
  secretText: '金の点心',
  tram: null,
  setup(){
    S.tram = { x: 240, w: 540, deckH: 96, speed: 0, stopped: 0, stopIdx: 0,
               stops: [2500, 5300, 8100, 10700] };
    S.dynPlatforms = [{ x: 240, y: 352, w: 540 }];
  },
  reset(){ S.setup(); },
  deckY(){ const tr = S.tram; return groundY(tr.x + tr.w / 2) - tr.deckH; },
  folGroundFn(x, def){
    const tr = S.tram;
    if(tr && x > tr.x - 10 && x < tr.x + tr.w + 10) return Math.min(def, S.deckY());
    return def;
  },
  preUpdate(dt){
    const tr = S.tram; if(!tr) return;
    const front = tr.x + tr.w;
    /* speed plan: cruise, slow near a stop, pause, faster downhill; wait if azuki is left behind */
    let target = 175;
    const slope = groundY(front + 60) - groundY(front - 60);
    if(slope > 6) target = 208; else if(slope < -6) target = 148;
    const stopX = tr.stopIdx < tr.stops.length ? tr.stops[tr.stopIdx] : Infinity;
    const distStop = stopX - front;
    if(tr.stopped > 0){
      tr.stopped -= dt; target = 0;
    } else if(distStop <= 30){
      /* arrival: ease-in above creeps asymptotically, so dock the last stretch */
      tr.x = stopX - tr.w; tr.speed = 0; tr.stopped = 2.2; tr.stopIdx++;
      SE.bell(); showToast('TRAM STOP');
      target = 0;
    } else if(distStop < 430) target = Math.max(30, 175 * (distStop / 430));
    if(P.x + P.w / 2 < tr.x - 780) target = 0; /* wait for azuki */
    const wasOnDeck = P.onGround && Math.abs((P.y + P.h) - S.deckY()) < 4 &&
                      P.x + P.w / 2 > tr.x && P.x + P.w / 2 < tr.x + tr.w;
    if(tr.speed < target) tr.speed = Math.min(target, tr.speed + 130 * dt);
    else tr.speed = Math.max(target, tr.speed - 300 * dt);
    const dx = tr.speed * dt;
    if(dx !== 0){
      const before = tr.x;
      tr.x += dx;
      const dy = S.deckY();
      S.dynPlatforms = [{ x: tr.x, y: dy, w: tr.w }];
      if(wasOnDeck){ P.x += tr.x - before; P.y = dy - P.h; P.vy = 0; }
      for(const f of sparrows){
        if(f.mode === 'follow' && Math.abs(f.bottom - dy) < 4 && f.x > tr.x - 30 && f.x < tr.x + tr.w + 30)
          f.x += tr.x - before;
      }
    } else {
      S.dynPlatforms = [{ x: tr.x, y: S.deckY(), w: tr.w }];
    }
  },
  drawStage(){
    const tr = S.tram; if(!tr) return;
    /* rails */
    ctx.strokeStyle = 'rgba(50,50,60,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath();
    for(let x = Math.max(0, camX - 40); x <= Math.min(S.width, camX + viewW + 40); x += 24){
      const y = groundY(x) + 7;
      x === Math.max(0, camX - 40) ? ctx.moveTo(x - camX, y) : ctx.lineTo(x - camX, y);
    }
    ctx.stroke();
    /* station signs */
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for(const sx of tr.stops){
      if(sx < camX - 80 || sx > camX + viewW + 80) continue;
      const gy = groundY(sx);
      ctx.fillStyle = '#37414f'; ctx.fillRect(sx - camX - 3, gy - 128, 6, 128);
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.roundRect(sx - camX - 34, gy - 152, 68, 26, 6); ctx.fill();
      ctx.fillStyle = '#5c4517';
      ctx.font = '800 14px "M PLUS Rounded 1c", sans-serif';
      ctx.fillText('STOP', sx - camX, gy - 138);
    }
    /* the tram */
    const dx = tr.x - camX, dy = S.deckY();
    ctx.fillStyle = '#20242c';
    ctx.beginPath(); ctx.arc(dx + 70, dy + 96 - 8, 17, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(dx + tr.w - 70, dy + 96 - 8, 17, 0, 7); ctx.fill();
    const bodyG = ctx.createLinearGradient(0, dy - 62, 0, dy + 96);
    bodyG.addColorStop(0, '#f3e3bb'); bodyG.addColorStop(0.55, '#e8cf96'); bodyG.addColorStop(0.551, '#c8452c'); bodyG.addColorStop(1, '#a93322');
    ctx.fillStyle = bodyG;
    ctx.beginPath(); ctx.roundRect(dx, dy - 62, tr.w, 158, 12); ctx.fill();
    ctx.strokeStyle = '#7c2d1e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#bfe6f2';
    for(let i = 0; i < 5; i++){
      ctx.beginPath(); ctx.roundRect(dx + 26 + i * 102, dy - 46, 78, 44, 6); ctx.fill();
      ctx.strokeStyle = '#7c2d1e'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.fillStyle = '#37414f';
    ctx.beginPath(); ctx.roundRect(dx + 60, dy - 84, tr.w - 120, 24, 10); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 16px "M PLUS Rounded 1c", sans-serif';
    ctx.fillText('TRAM', dx + tr.w / 2, dy - 71);
    ctx.fillStyle = '#fff6da';
    ctx.fillRect(dx - 4, dy - 2, tr.w + 8, 5);
  },
  build(){
    groundRun(450, 11800, 260, null);
    for(const [a, b] of [[1200, 2400], [3400, 4600], [6400, 7600], [9200, 10400]]){
      for(let x = a; x <= b; x += 260)
        cookies.push({ x, y: groundY(x) - 196, got: false, gold: false });
    }
    S.platforms.forEach((p, i) => {
      cookies.push({ x: p.x + p.w / 2, y: p.y - 54, got: false, gold: i === 4 });
    });
  }
},
/* ================= STAGE 3 HAWAII (canoe, timing-boost waves) ================= */
{
  n: 'STAGE 3', name: 'HAWAII', music: 'hawaii', mode: 'canoe', playable: true,
  assets: ['bg-stage3','fol-turtle-0','fol-turtle-1','fol-turtle-2','fol-turtle-stand','col-shell'],
  bg: 'bg-stage3', width: 12400,
  ground: [
    [0,440],[700,440],[1000,545],[11500,545],[11800,440],[12400,440]
  ],
  bridge: null,
  platforms: [
    {x:2500,y:398,w:130},{x:5200,y:392,w:130},{x:6060,y:402,w:200},
    {x:7900,y:398,w:130},{x:10400,y:392,w:130}
  ],
  waters: [ { x0: 760, x1: 11740, surf: 452, hazard: true } ],
  checkpoint: 6160, flagY: 402, goal: 12060, goalArt: 'arch', goalColor: '#0e7d86',
  collectImg: 'col-shell', collectLabel: '貝殻', collectH: 40,
  folFrames: ['fol-turtle-0','fol-turtle-1','fol-turtle-2','fol-turtle-1'], folStand: 'fol-turtle-stand', folH: 34,
  palette: { dirt0:'#d9b878', dirt1:'#b8934f', grass0:'#f2e3b2', grass1:'#e0c88a',
             plat:'#8a8d90', platLine:'#5d6066', platTop:'#a8abad' },
  moles: null,
  secretText: '金の貝殻',
  canoe: null,
  waves: [1700, 3100, 4500, 5900, 7300, 8700, 10100, 11400],
  setup(){
    S.canoe = { x: 200, w: 430, speed: 0, boost: 1, boostT: 0, waveIdx: 0, ringT: -1 };
    S.dynPlatforms = [{ x: 200, y: 422, w: 430 }];
  },
  reset(){ S.setup(); },
  deckY(){ return S.waters[0].surf - 30 + Math.sin(performance.now() / 480) * 3; },
  folGroundFn(x, def){
    const w = S.waters[0];
    if(x > w.x0 && x < w.x1) return w.surf - 4; /* baby turtles swim at the surface */
    return def;
  },
  respawn(){
    const cn = S.canoe;
    cn.x = Math.max(200, Math.min(respawnX - 480, 11200));
    cn.speed = 0; cn.boostT = 0; cn.ringT = -1;
    while(cn.waveIdx < S.waves.length && S.waves[cn.waveIdx] < cn.x + cn.w + 300) cn.waveIdx++;
    P.x = cn.x + 180; P.y = S.deckY() - P.h;
    S.dynPlatforms = [{ x: cn.x, y: S.deckY(), w: cn.w }];
  },
  onJump(){
    const cn = S.canoe;
    if(!cn || cn.ringT <= 0) return;
    const prog = 1 - cn.ringT / 0.9;
    if(prog >= 0.5 && prog <= 0.82){
      cn.boost = 2.3; cn.boostT = 2.6;
      pops.push({ x: P.x + P.w / 2, y: P.y - 34, t: 0, txt: 'PERFECT!' });
      SE.checkpoint();
    } else {
      cn.boost = 1.5; cn.boostT = 1.8;
      pops.push({ x: P.x + P.w / 2, y: P.y - 34, t: 0, txt: 'GOOD!' });
      SE.cookie();
    }
    cn.waveIdx++; cn.ringT = -1;
  },
  preUpdate(dt){
    const cn = S.canoe; if(!cn) return;
    let target = 118;
    if(cn.boostT > 0){ cn.boostT -= dt; target = 118 * cn.boost; if(cn.boostT <= 0) cn.boost = 1; }
    const pcx = P.x + P.w / 2;
    const onDeck = P.onGround && Math.abs((P.y + P.h) - S.deckY()) < 5 && pcx > cn.x - 10 && pcx < cn.x + cn.w + 10;
    if(!onDeck && pcx < cn.x - 820) target = 0; /* wait for azuki */
    if(cn.x > 11050) target = Math.min(target, 55);
    const wasOnDeck = onDeck;
    if(cn.speed < target) cn.speed = Math.min(target, cn.speed + 90 * dt);
    else cn.speed = Math.max(target, cn.speed - 160 * dt);
    const before = cn.x;
    cn.x += cn.speed * dt;
    if(cn.x > 11300) cn.x = 11300;
    const dy = S.deckY();
    S.dynPlatforms = [{ x: cn.x, y: dy, w: cn.w }];
    if(wasOnDeck && cn.x !== before){
      P.x += cn.x - before; P.y = dy - P.h; P.vy = 0;
      for(const f of sparrows){
        if(f.mode === 'follow' && Math.abs(f.bottom - dy) < 5 && f.x > cn.x - 40 && f.x < cn.x + cn.w + 40)
          f.x += cn.x - before;
      }
    }
    /* wave timing windows */
    if(cn.waveIdx < S.waves.length){
      const wx = S.waves[cn.waveIdx], front = cn.x + cn.w;
      if(cn.ringT < 0 && front > wx - 300 && front < wx + 60) cn.ringT = 0.9;
      else if(cn.ringT > 0){
        cn.ringT -= dt;
        if(cn.ringT <= 0){ cn.ringT = -1; cn.waveIdx++; }
      }
    }
  },
  drawStage(){
    const cn = S.canoe; if(!cn) return;
    const surf = S.waters[0].surf, t = performance.now() / 1000;
    /* upcoming wave foam */
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
    for(const wx of S.waves){
      if(wx < camX - 60 || wx > camX + viewW + 60) continue;
      ctx.beginPath();
      ctx.arc(wx - camX, surf + 6, 26 + Math.sin(t * 3 + wx) * 4, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    /* outrigger canoe */
    const dx = cn.x - camX, dy = S.deckY();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(dx + 40, surf + 8, 60, 5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(dx + 60, dy + 16); ctx.lineTo(dx + 26, dy + 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dx + cn.w - 90, dy + 16); ctx.lineTo(dx + cn.w - 120, dy + 34); ctx.stroke();
    ctx.fillStyle = '#a9743f';
    ctx.beginPath(); ctx.roundRect(dx - 60, dy + 30, 190, 13, 6); ctx.fill();
    const hullG = ctx.createLinearGradient(0, dy - 6, 0, dy + 34);
    hullG.addColorStop(0, '#b9834c'); hullG.addColorStop(1, '#8a5a2e');
    ctx.fillStyle = hullG;
    ctx.beginPath();
    ctx.moveTo(dx - 8, dy - 4);
    ctx.lineTo(dx + cn.w + 26, dy - 10);
    ctx.lineTo(dx + cn.w - 24, dy + 30);
    ctx.lineTo(dx + 34, dy + 32);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#e8cf96';
    ctx.fillRect(dx + 2, dy - 8, cn.w - 4, 6);
    /* timing ring */
    if(cn.ringT > 0){
      const rx = dx + cn.w + 60, ry = dy - 66;
      ctx.strokeStyle = 'rgba(255,217,77,0.95)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(rx, ry, 30, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(rx, ry, 30 + (cn.ringT / 0.9) * 64, 0, 7); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '800 19px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('TAP!', rx, ry - 52);
    }
  },
  build(){
    groundRun(200, 640, 220, null);
    for(let x = 1150; x <= 11400; x += 240)
      cookies.push({ x, y: S.waters[0].surf - 92, got: false, gold: false });
    S.platforms.forEach((p, i) => {
      if(i === 2) return; /* checkpoint island */
      cookies.push({ x: p.x + p.w / 2, y: p.y - 54, got: false, gold: i === 3 });
    });
    groundRun(11860, 12200, 220, null);
  }
},
/* ================= STAGE 4 CALIFORNIA (RC car + Heihei mid-boss) ================= */
{
  n: 'STAGE 4', name: 'CALIFORNIA', music: 'california', mode: 'cart', playable: true,
  assets: ['bg-stage4','fol-squirrel-0','fol-squirrel-1','fol-squirrel-2','fol-squirrel-stand'],
  bg: 'bg-stage4', width: 12400,
  ground: [
    [0,448],[3000,448],[4200,436],[6600,436],[7600,450],[10000,450],[10900,442],[12400,442]
  ],
  bridge: null,
  platforms: [],
  waters: [],
  checkpoint: 10950, goal: 99999, goalArt: 'arch', goalColor: '#e07b2a',
  collectImg: 'col-badge', collectLabel: '缶バッジ', collectH: 38,
  folFrames: ['fol-squirrel-0','fol-squirrel-1','fol-squirrel-2','fol-squirrel-1'], folStand: 'fol-squirrel-stand', folH: 40,
  palette: { dirt0:'#b9bcc2', dirt1:'#8f939c', grass0:'#d7dade', grass1:'#b9bcc2',
             plat:'#c9a86a', platLine:'#7d6240', platTop:'#a8843f' },
  moles: null,
  secretText: '金の缶バッジ',
  car: null,
  segs: [ { x0: 3400, x1: 5600 }, { x0: 7800, x1: 9900 } ],
  setup(){
    /* the badge is drawn in code (gemini quota was out; drawn art matches the code-drawn vehicles) */
    if(!IMG['col-badge']){
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const g = cv.getContext('2d');
      g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fillStyle = '#d9d9de'; g.fill();
      g.lineWidth = 5; g.strokeStyle = '#9a9aa2'; g.stroke();
      g.save(); g.beginPath(); g.arc(64, 64, 50, 0, 7); g.clip();
      g.fillStyle = '#f3e3bb'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#d43d2a';
      for(let i = 0; i < 6; i++){ g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 3); g.fillRect(-7, -50, 14, 50); g.restore(); }
      g.fillStyle = '#f3e3bb'; g.beginPath(); g.arc(64, 64, 26, 0, 7); g.fill();
      g.fillStyle = '#ffb400';
      g.beginPath();
      for(let i = 0; i < 10; i++){
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 21;
        g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      }
      g.closePath(); g.fill(); g.strokeStyle = '#a86e00'; g.lineWidth = 2.5; g.stroke();
      g.restore();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath(); g.ellipse(46, 40, 16, 9, -0.6, 0, 7); g.fill();
      IMG['col-badge'] = cv;
      S.hudIcon = cv.toDataURL();
    }
    S.car = { x: 240, w: 300, speed: 0, upSeg: -1, done: false };
    S.dynPlatforms = [{ x: 240, y: 402, w: 300 }];
    boss = { name: 'HEIHEI', hp: 3, hpMax: 0, started: false, x: 12060,
             throwT: 1.4, counterT: 3.2, counter: null, barrels: [], hitT: 0, deadT: -1,
             onBark(pcx){
               if(!boss.started || boss.deadT >= 0) return;
               for(const b of boss.barrels){
                 if(!b.friendly && Math.abs(b.x - pcx) < 170){ b.friendly = true; b.vx = 300; }
               }
             } };
  },
  reset(){ S.setup(); },
  trackY(x){
    const car = S.car;
    let dy = 0;
    if(car && car.upSeg >= 0){
      const seg = S.segs[car.upSeg];
      if(x > seg.x0 - 180 && x < seg.x1 + 180){
        const fIn = Math.min(1, (x - (seg.x0 - 180)) / 180);
        const fOut = Math.min(1, ((seg.x1 + 180) - x) / 180);
        dy = -118 * Math.max(0, Math.min(fIn, fOut));
      }
    }
    return groundY(x) + dy;
  },
  deckY(){ const car = S.car; return S.trackY(car.x + car.w / 2) - 46; },
  folGroundFn(x, def){
    const car = S.car;
    if(car && x > car.x - 10 && x < car.x + car.w + 10) return Math.min(def, S.deckY());
    return def;
  },
  respawn(){
    P.x = 11150; P.y = groundY(11150) - P.h;
    if(boss){
      boss.hp = 3; boss.hpMax = 0; boss.started = false;
      boss.barrels = []; boss.counter = null; boss.throwT = 1.4; boss.counterT = 3.2; boss.deadT = -1;
    }
    if(S.car){ S.car.done = true; }
  },
  onJump(){
    const car = S.car; if(!car || car.done) return;
    const front = car.x + car.w;
    S.segs.forEach((seg, i) => {
      if(car.upSeg !== i && front > seg.x0 - 640 && front < seg.x0 - 120){
        car.upSeg = i;
        pops.push({ x: front + 60, y: S.deckY() - 60, t: 0, txt: 'UP!' });
        SE.checkpoint();
      }
    });
  },
  preUpdate(dt){
    const car = S.car; if(!car || car.done) return;
    let target = 208;
    const pcx = P.x + P.w / 2;
    const onDeck = P.onGround && Math.abs((P.y + P.h) - S.deckY()) < 5 && pcx > car.x - 10 && pcx < car.x + car.w + 10;
    if(!onDeck && pcx < car.x - 520) target = 0;
    if(car.x > 10400) target = Math.min(target, 110);
    if(car.speed < target) car.speed = Math.min(target, car.speed + 120 * dt);
    else car.speed = Math.max(target, car.speed - 200 * dt);
    const before = car.x;
    car.x += car.speed * dt;
    if(car.x >= 11080){ car.x = 11080; car.done = true; car.speed = 0; }
    const dy = S.deckY();
    S.dynPlatforms = [{ x: car.x, y: dy, w: car.w }];
    if(onDeck && car.x !== before){
      P.x += car.x - before; P.y = dy - P.h; P.vy = 0;
      for(const f of sparrows){
        if(f.mode === 'follow' && Math.abs(f.bottom - dy) < 5 && f.x > car.x - 40 && f.x < car.x + car.w + 40)
          f.x += car.x - before;
      }
    }
  },
  postUpdate(dt){
    if(!boss) return;
    const pcx = P.x + P.w / 2;
    if(!boss.started){
      if(pcx > 11260 && S.car && S.car.done){
        boss.started = true; boss.hpMax = 3;
        showToast('HEIHEI!'); SE.boss ? SE.boss() : SE.checkpoint();
      }
      return;
    }
    if(boss.deadT >= 0){
      boss.deadT += dt;
      if(boss.deadT > 1.1) stageClear();
      return;
    }
    P.x = Math.max(11120, Math.min(12330 - P.w, P.x));
    if(boss.hitT > 0) boss.hitT -= dt;
    /* barrel throws */
    boss.throwT -= dt;
    if(boss.throwT <= 0){
      boss.throwT = 1.55 + Math.random() * 0.5;
      const gy = groundY(boss.x);
      if(boss.barrels.length % 2 === 0)
        boss.barrels.push({ x: boss.x - 60, y: gy - 170, vx: -(250 + Math.random() * 80), vy: -(240 + Math.random() * 120), r: 21, roll: false, friendly: false, t: 0 });
      else
        boss.barrels.push({ x: boss.x - 60, y: gy - 21, vx: -255, vy: 0, r: 21, roll: true, friendly: false, t: 0 });
      SE.pop ? SE.pop() : SE.cookie();
    }
    for(const b of boss.barrels){
      b.t += dt;
      if(b.roll){ b.x += b.vx * dt; b.y = groundY(b.x) - b.r; }
      else {
        b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        const gy = groundY(b.x) - b.r;
        if(b.y > gy){ b.y = gy; b.vy *= -0.55; b.vx *= 0.86; if(Math.abs(b.vy) < 90){ b.roll = true; b.vy = 0; } }
      }
      if(!b.friendly && P.invT <= 0){
        const dx = (P.x + P.w / 2) - b.x, dyy = (P.y + P.h / 2) - b.y;
        if(dx * dx + dyy * dyy < 44 * 44){ loseLife(); return; }
      }
    }
    boss.barrels = boss.barrels.filter(b => b.t < 7 && b.x > 11040 && b.x < 12520);
    /* counter item */
    boss.counterT -= dt;
    if(boss.counterT <= 0 && !boss.counter){
      boss.counterT = 4.6;
      boss.counter = { x: 11340 + Math.random() * 520, state: 'wait', t: 0 };
    }
    const c = boss.counter;
    if(c){
      const gy = groundY(c.x);
      if(c.state === 'wait'){
        if(Math.abs(pcx - c.x) < 34 && Math.abs((P.y + P.h) - gy) < 16 && P.vy >= -10){
          c.state = 'fly'; c.t = 0; c.fx = c.x; c.fy = gy - 20; SE.gold();
        }
      } else if(c.state === 'fly'){
        c.t += dt;
        const k = Math.min(1, c.t / 0.35);
        c.x = c.fx + (boss.x - 30 - c.fx) * k;
        c.y = c.fy + ((groundY(boss.x) - 120) - c.fy) * k - Math.sin(k * Math.PI) * 60;
        if(k >= 1){
          boss.counter = null;
          boss.hp--; boss.hitT = 0.6;
          pops.push({ x: boss.x - 40, y: groundY(boss.x) - 170, t: 0, txt: 'HIT!' });
          SE.hurt ? SE.hurt() : SE.bark();
          if(boss.hp <= 0){
            boss.deadT = 0;
            pops.push({ x: boss.x - 60, y: groundY(boss.x) - 200, t: 0, txt: 'やった！' });
            SE.clear();
          }
        }
      }
    }
  },
  drawStage(){
    const car = S.car;
    /* raised toy-block roadway (both segments are physical structures) */
    for(const seg of S.segs){
      const y0 = groundY(seg.x0) - 118;
      for(let x = seg.x0 - 170; x < seg.x1 + 170; x += 56){
        const ty = S.trackY(x + 28);
        ctx.fillStyle = ['#e8834f','#4fa8e0','#f2c14e','#7bc47f'][(Math.round(x / 56) % 4 + 4) % 4];
        ctx.beginPath(); ctx.roundRect(x - camX, ty, 54, 16, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(90,60,30,0.35)'; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.fillStyle = '#8a6844';
      for(let x = seg.x0 + 60; x < seg.x1; x += 420)
        ctx.fillRect(x - camX, groundY(x) - 118 + 16, 18, 102);
      /* split sign */
      const sx = seg.x0 - 560;
      if(sx > camX - 80 && sx < camX + viewW + 80){
        const gy = groundY(sx);
        ctx.fillStyle = '#37414f'; ctx.fillRect(sx - camX - 3, gy - 104, 6, 104);
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath(); ctx.roundRect(sx - camX - 40, gy - 132, 80, 30, 6); ctx.fill();
        ctx.fillStyle = '#5c4517';
        ctx.font = '800 15px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('↑ JUMP!', sx - camX, gy - 116);
      }
    }
    if(!car) return;
    /* RC car */
    const dx = car.x - camX, dy = S.deckY();
    ctx.fillStyle = '#20242c';
    ctx.beginPath(); ctx.arc(dx + 52, dy + 44, 21, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(dx + car.w - 52, dy + 44, 21, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(dx + 52, dy + 44, 9, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(dx + car.w - 52, dy + 44, 9, 0, 7); ctx.fill();
    const bodyG = ctx.createLinearGradient(0, dy - 8, 0, dy + 46);
    bodyG.addColorStop(0, '#4fa8e0'); bodyG.addColorStop(1, '#2a6db0');
    ctx.fillStyle = bodyG;
    ctx.beginPath(); ctx.roundRect(dx, dy - 6, car.w, 52, 12); ctx.fill();
    ctx.strokeStyle = '#1d4e79'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(dx + 8, dy + 12, car.w - 16, 8);
    /* cargo bed at the back (squirrels ride here), seat at the front */
    ctx.fillStyle = '#8a6844';
    ctx.beginPath(); ctx.roundRect(dx + 8, dy - 22, 120, 18, 5); ctx.fill();
    ctx.fillStyle = '#37414f';
    ctx.beginPath(); ctx.roundRect(dx + car.w - 108, dy - 24, 84, 20, 6); ctx.fill();
    /* antenna */
    ctx.strokeStyle = '#37414f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(dx + car.w - 20, dy - 6); ctx.lineTo(dx + car.w - 6, dy - 56); ctx.stroke();
    ctx.fillStyle = '#d43d2a';
    ctx.beginPath(); ctx.arc(dx + car.w - 6, dy - 58, 6, 0, 7); ctx.fill();
    S.drawBoss();
  },
  drawBoss(){
    if(!boss || !S.car || !S.car.done) return;
    const bx = boss.x - camX, gy = groundY(boss.x);
    if(bx < -260 || bx > viewW + 260) return;
    const shake = boss.hitT > 0 ? Math.sin(performance.now() / 30) * 5 : 0;
    /* truck */
    ctx.fillStyle = '#20242c';
    ctx.beginPath(); ctx.arc(bx - 120, gy - 16, 24, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 90, gy - 16, 24, 0, 7); ctx.fill();
    ctx.fillStyle = '#7bc47f';
    ctx.beginPath(); ctx.roundRect(bx - 170 + shake, gy - 118, 300, 84, 10); ctx.fill();
    ctx.strokeStyle = '#49754e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#e8834f';
    ctx.beginPath(); ctx.roundRect(bx + 118 + shake, gy - 96, 74, 62, 8); ctx.fill();
    ctx.fillStyle = '#bfe6f2';
    ctx.beginPath(); ctx.roundRect(bx + 128 + shake, gy - 88, 40, 30, 4); ctx.fill();
    /* heihei in the truck bed: big red head, teal body (code-drawn) */
    const hx = bx - 60 + shake, hy = gy - 118;
    const bob = Math.sin(performance.now() / 240) * 3;
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath(); ctx.ellipse(hx + 26, hy - 22 + bob, 30, 20, 0.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + 6, hy - 34 + bob, 24, 17, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.arc(hx - 16, hy - 62 + bob, 25, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(hx - 30, hy - 84 + bob, 9, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(hx - 16, hy - 88 + bob, 10, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(hx - 2, hy - 84 + bob, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb400';
    ctx.beginPath();
    ctx.moveTo(hx - 38, hy - 58 + bob); ctx.lineTo(hx - 58, hy - 50 + bob); ctx.lineTo(hx - 38, hy - 44 + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(hx - 24, hy - 66 + bob, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#20242c';
    ctx.beginPath(); ctx.arc(hx - 26, hy - 66 + bob, 4, 0, 7); ctx.fill();
    /* barrels */
    for(const b of boss.barrels){
      const rx = b.x - camX;
      ctx.save(); ctx.translate(rx, b.y); ctx.rotate(b.x / 26);
      ctx.fillStyle = '#a9743f';
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-b.r, -7); ctx.lineTo(b.r, -7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-b.r, 7); ctx.lineTo(b.r, 7); ctx.stroke();
      ctx.restore();
    }
    /* counter item: sparkling gold badge */
    const c = boss.counter;
    if(c && c.state === 'wait'){
      const cxp = c.x - camX, cyp = gy - 24 + Math.sin(performance.now() / 200) * 3;
      const im = goldTintOf('col-badge');
      if(im) drawImage(im, cxp - 21, cyp - 21, 42, 42);
      ctx.fillStyle = '#fff3b0';
      for(let i = 0; i < 3; i++){
        const a = performance.now() / 300 + i * 2.1;
        ctx.beginPath(); ctx.arc(cxp + Math.cos(a) * 30, cyp + Math.sin(a) * 16, 2.6, 0, 7); ctx.fill();
      }
    } else if(c && c.state === 'fly'){
      const im = goldTintOf('col-badge');
      if(im) drawImage(im, c.x - camX - 21, c.y - 21, 42, 42);
    }
  },
  build(){
    /* street line (car deck height) */
    for(let x = 500; x <= 10800; x += 250){
      let onSeg = false;
      for(const seg of S.segs) if(x > seg.x0 - 100 && x < seg.x1 + 100) onSeg = true;
      if(!onSeg) cookies.push({ x, y: groundY(x) - 100, got: false, gold: false });
    }
    /* upper lines (branch reward) */
    for(const seg of S.segs){
      for(let x = seg.x0 + 100; x <= seg.x1 - 60; x += 240)
        cookies.push({ x, y: groundY(x) - 118 - 100, got: false, gold: false });
    }
    /* one gold badge on the second upper route */
    cookies.push({ x: 8850, y: groundY(8850) - 118 - 100, got: false, gold: true });
  }
},
/* ================= STAGE 5 PARIS (bubble bounce rooftops) ================= */
{
  n: 'STAGE 5', name: 'PARIS', music: 'paris', mode: 'walk', playable: true,
  assets: ['bg-stage5','fol-mouse-0','fol-mouse-1','fol-mouse-2','fol-mouse-stand','col-macaron'],
  bg: 'bg-stage5', width: 12400,
  ground: [ [0,470],[12400,470] ],
  bridge: null,
  platforms: [
    {x:1500,y:318,w:300},{x:3100,y:300,w:280},{x:4700,y:318,w:300},{x:6300,y:296,w:280},
    {x:6380,y:232,w:110},
    {x:7900,y:318,w:300},{x:9500,y:300,w:280},{x:11100,y:318,w:340},
    {bubble:true,x:2050,y:388,r:30},{bubble:true,x:2280,y:346,r:30},{bubble:true,x:2510,y:388,r:30},{bubble:true,x:2740,y:346,r:30},
    {bubble:true,x:3650,y:388,r:30},{bubble:true,x:3880,y:346,r:30},{bubble:true,x:4110,y:388,r:30},{bubble:true,x:4340,y:346,r:30},
    {bubble:true,x:5250,y:388,r:30},{bubble:true,x:5480,y:346,r:30},{bubble:true,x:5710,y:388,r:30},{bubble:true,x:5940,y:346,r:30},
    {bubble:true,x:6850,y:388,r:30},{bubble:true,x:7080,y:346,r:30},{bubble:true,x:7310,y:388,r:30},{bubble:true,x:7540,y:346,r:30},
    {bubble:true,x:8450,y:388,r:30},{bubble:true,x:8680,y:346,r:30},{bubble:true,x:8910,y:388,r:30},{bubble:true,x:9140,y:346,r:30},
    {bubble:true,x:10050,y:388,r:30},{bubble:true,x:10280,y:346,r:30},{bubble:true,x:10510,y:388,r:30},{bubble:true,x:10740,y:346,r:30},
    {bubble:true,x:1150,y:392,r:30},{bubble:true,x:1350,y:350,r:30}
  ],
  waters: [],
  checkpoint: 6200, goal: 12000, goalArt: 'arch', goalColor: '#e8e3f2',
  collectImg: 'col-macaron', collectLabel: 'マカロン', collectH: 36,
  folFrames: ['fol-mouse-0','fol-mouse-1','fol-mouse-2','fol-mouse-1'], folStand: 'fol-mouse-stand', folH: 36,
  palette: { dirt0:'#5d6472', dirt1:'#434956', grass0:'#8b93a5', grass1:'#6e7587',
             plat:'#7d8aa0', platLine:'#4a5468', platTop:'#a8b3c7' },
  moles: null,
  secretText: '金のマカロン',
  build(){
    groundRun(450, 11800, 420, null);
    for(const p of S.platforms){
      if(p.bubble){
        cookies.push({ x: p.x, y: p.y - 78, got: false, gold: false });
      } else {
        cookies.push({ x: p.x + p.w / 2, y: p.y - 54, got: false, gold: p.y === 232 });
        cookies.push({ x: p.x + 44, y: p.y - 54, got: false, gold: false });
        cookies.push({ x: p.x + p.w - 44, y: p.y - 54, got: false, gold: false });
      }
    }
  }
},
/* ================= STAGE 6 SCOTLAND (bark targets + thorn gates) ================= */
{
  n: 'STAGE 6', name: 'SCOTLAND', music: 'scotland', mode: 'walk', playable: true,
  assets: ['bg-stage6','fol-bear-0','fol-bear-1','fol-bear-2','fol-bear-stand'],
  bg: 'bg-stage6', width: 12400,
  ground: [
    [0,442],[2100,442],[2400,470],[3300,470],[3600,442],[5600,442],[6200,430],[6800,430],
    [7100,498],[7900,498],[8200,442],[12400,442]
  ],
  bridge: null,
  platforms: [
    {x:2320,y:446,w:170},{x:2620,y:446,w:170},{x:2920,y:446,w:170},{x:3220,y:446,w:170},
    {x:7160,y:478,w:160},{x:7460,y:478,w:160},{x:7760,y:478,w:160},
    {x:3900,y:330,w:130},{x:10500,y:330,w:130}
  ],
  waters: [
    { x0: 2220, x1: 3480, surf: 460, hazard: true },
    { x0: 7020, x1: 7980, surf: 490, hazard: true }
  ],
  checkpoint: 6600, goal: 12000, goalArt: 'arch', goalColor: '#7a5aa0',
  collectImg: 'col-wisp', collectLabel: '光の玉', collectH: 34,
  folFrames: ['fol-bear-0','fol-bear-1','fol-bear-2','fol-bear-1'], folStand: 'fol-bear-stand', folH: 42,
  palette: { dirt0:'#6d7a52', dirt1:'#4c5738', grass0:'#93a86e', grass1:'#74875a',
             plat:'#8a8d90', platLine:'#5d6066', platTop:'#a8abad' },
  moles: null,
  secretText: '金の光の玉',
  /* gate: 0 = first gate, 1 = second gate, -1 = bonus (gold drop) */
  targetDefs: [
    { x: 4350, dy: 150, gate: 0 }, { x: 4700, dy: 195, gate: 0 }, { x: 4980, dy: 140, gate: 0 },
    { x: 8550, dy: 160, gate: 1 }, { x: 8950, dy: 205, gate: 1 }, { x: 9300, dy: 150, gate: 1 }, { x: 9700, dy: 190, gate: 1 },
    { x: 7300, dy: 175, gate: -1 }, { x: 7650, dy: 150, gate: -1 }
  ],
  gatesDef: [ { x: 5200, need: [0,1,2] }, { x: 10100, need: [3,4,5,6] } ],
  targets: null, gates: null,
  setup(){
    if(!IMG['col-wisp']){
      const cv = document.createElement('canvas'); cv.width = cv.height = 96;
      const g = cv.getContext('2d');
      const rg = g.createRadialGradient(48, 48, 4, 48, 48, 46);
      rg.addColorStop(0, 'rgba(255,255,255,1)');
      rg.addColorStop(0.35, 'rgba(170,225,255,0.95)');
      rg.addColorStop(0.75, 'rgba(90,160,255,0.55)');
      rg.addColorStop(1, 'rgba(90,160,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(48, 48, 11, 0, 7); g.fill();
      IMG['col-wisp'] = cv;
      S.hudIcon = cv.toDataURL();
    }
    S.targets = S.targetDefs.map((d, i) => ({ x: d.x, y: groundY(d.x) - d.dy, gate: d.gate, hit: false, idx: i }));
    S.gates = S.gatesDef.map(gd => ({ x: gd.x, need: gd.need, open: false, hintT: 0 }));
  },
  reset(){ S.setup(); },
  onBark(pcx){
    if(!S.targets) return;
    const cy = P.y + P.h / 2;
    for(const t of S.targets){
      if(t.hit) continue;
      const dx = t.x - pcx;
      if(dx > -60 && dx < 320 && Math.abs(t.y - cy) < 175){
        t.hit = true;
        SE.gold();
        pops.push({ x: t.x, y: t.y - 30, t: 0, txt: 'HIT!' });
        const c = cookies.find(c => c.targetIdx === t.idx);
        if(c){ c.hidden = false; c.y = t.y; c.vy = -260; c.vx = 0; c.landed = false; }
        for(const g of S.gates){
          if(!g.open && g.need.every(i => S.targets[i].hit)){
            g.open = true;
            pops.push({ x: g.x, y: groundY(g.x) - 230, t: 0, txt: 'OPEN!' });
            SE.checkpoint();
          }
        }
      }
    }
  },
  postUpdate(dt){
    if(!S.gates) return;
    for(const g of S.gates){
      if(g.hintT > 0) g.hintT -= dt;
      if(g.open) continue;
      const gy = groundY(g.x);
      if(P.x + P.w > g.x - 4 && P.x + P.w < g.x + 46 && (P.y + P.h) > gy - 195){
        P.x = g.x - 4 - P.w;
        if(P.vx > 0) P.vx = 0;
        if(g.hintT <= 0){
          g.hintT = 2.5;
          const left = g.need.filter(i => !S.targets[i].hit).length;
          showToast('茨の門：青い光の的 あと' + left + 'つ');
        }
      }
    }
  },
  drawStage(){
    /* waterfall into the gorge pool */
    const wx = 7062;
    if(wx > camX - 120 && wx < camX + viewW + 120){
      const t = performance.now() / 90;
      ctx.fillStyle = 'rgba(230,245,255,0.5)';
      ctx.fillRect(wx - camX, 428, 30, 66);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for(let i = 0; i < 3; i++){
        const off = (t + i * 23) % 60;
        ctx.fillRect(wx - camX + 4 + i * 9, 428 + off, 4, 14);
      }
    }
    if(!S.targets) return;
    /* bark targets: glowing blue wisps */
    for(const tg of S.targets){
      if(tg.hit || tg.x < camX - 60 || tg.x > camX + viewW + 60) continue;
      const bob = Math.sin(performance.now() / 350 + tg.x) * 5;
      const im = IMG['col-wisp'];
      if(im) drawImage(im, tg.x - camX - 24, tg.y + bob - 24, 48, 48);
      ctx.strokeStyle = 'rgba(170,225,255,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(tg.x - camX, tg.y + bob, 30 + Math.sin(performance.now() / 200 + tg.x) * 3, 0, 7); ctx.stroke();
    }
    /* thorn gates */
    for(const g of S.gates){
      const gx = g.x - camX;
      if(gx < -80 || gx > viewW + 80) continue;
      const gy = groundY(g.x);
      if(g.open){
        ctx.strokeStyle = '#8a8378'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(gx - 8, gy); ctx.quadraticCurveTo(gx - 16, gy - 26, gx - 4, gy - 34); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(gx + 10, gy); ctx.quadraticCurveTo(gx + 18, gy - 20, gx + 8, gy - 28); ctx.stroke();
      } else {
        for(let i = 0; i < 3; i++){
          const ox = (i - 1) * 13;
          ctx.strokeStyle = i === 1 ? '#4c5738' : '#5d6b45'; ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(gx + ox, gy);
          ctx.quadraticCurveTo(gx + ox + (i - 1) * 16, gy - 110, gx + ox - (i - 1) * 8, gy - 208);
          ctx.stroke();
          ctx.fillStyle = '#e8e3f2';
          for(let k = 0; k < 4; k++){
            const ty = gy - 40 - k * 48;
            ctx.beginPath();
            ctx.moveTo(gx + ox - 8, ty); ctx.lineTo(gx + ox, ty - 7); ctx.lineTo(gx + ox + 2, ty + 2);
            ctx.closePath(); ctx.fill();
          }
        }
        ctx.fillStyle = '#9a6fc0';
        ctx.beginPath(); ctx.arc(gx - 10, gy - 196, 8, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(gx + 12, gy - 168, 7, 0, 7); ctx.fill();
      }
    }
  },
  build(){
    groundRun(450, 2050, 250, null);
    groundRun(3650, 6700, 250, null);
    groundRun(8300, 11800, 250, null);
    for(const sx of [2405, 2705, 3005, 3305, 7240, 7540, 7840])
      cookies.push({ x: sx, y: (sx < 4000 ? 446 : 478) - 56, got: false, gold: false });
    for(const p of S.platforms) if(p.w >= 130 && p.y === 330)
      cookies.push({ x: p.x + p.w / 2, y: p.y - 52, got: false, gold: false });
    S.targetDefs.forEach((d, i) => {
      cookies.push({ x: d.x, y: groundY(d.x) - d.dy, got: false, gold: d.gate === -1,
                     drop: true, landed: false, vy: 0, vx: 0, hidden: true, targetIdx: i });
    });
  }
},
/* ================= STAGE 7 ANTARCTICA (sled + penguin final boss) ================= */
{
  n: 'STAGE 7', name: 'ANTARCTICA', music: 'antarctica', mode: 'sled', playable: true,
  assets: ['bg-stage7','fol-seal-0','fol-seal-1','fol-seal-2','fol-seal-stand'],
  bg: 'bg-stage7', width: 12400,
  ground: [
    [0,446],[2400,446],[3400,432],[5200,432],[5800,448],[7000,448],
    [7400,540],[10200,540],[10600,446],[12400,446]
  ],
  bridge: null,
  platforms: [
    {x:7560,y:446,w:190},{x:7960,y:446,w:170},{x:8340,y:446,w:190},{x:8740,y:446,w:170},
    {x:9120,y:446,w:190},{x:9520,y:446,w:170},{x:9900,y:446,w:190},
    {x:7380,y:446,w:260},
    {x:9200,y:352,w:120}
  ],
  waters: [ { x0: 7280, x1: 10480, surf: 458, hazard: true } ],
  checkpoint: 7450, flagY: 446, goal: 99999, goalArt: 'arch', goalColor: '#bfe6f2',
  collectImg: 'col-crystal', collectLabel: '雪の結晶', collectH: 36,
  folFrames: ['fol-seal-0','fol-seal-1','fol-seal-2','fol-seal-1'], folStand: 'fol-seal-stand', folH: 34,
  palette: { dirt0:'#c9d9ec', dirt1:'#a8bedd', grass0:'#ffffff', grass1:'#e6f0fa',
             plat:'#bfe0f2', platLine:'#7aa7c7', platTop:'#eaf7ff' },
  groundFriction: 850, /* ice: slippery all stage, worst in the boss arena */
  moles: null,
  secretText: '金の雪の結晶',
  sled: null,
  setup(){
    if(!IMG['col-crystal']){
      const cv = document.createElement('canvas'); cv.width = cv.height = 96;
      const g = cv.getContext('2d');
      g.strokeStyle = '#dff2ff'; g.lineWidth = 6; g.lineCap = 'round';
      g.save(); g.translate(48, 48);
      for(let i = 0; i < 6; i++){
        g.save(); g.rotate(i * Math.PI / 3);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -38); g.stroke();
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(0, -24); g.lineTo(-9, -33); g.stroke();
        g.beginPath(); g.moveTo(0, -24); g.lineTo(9, -33); g.stroke();
        g.restore(); g.lineWidth = 6;
      }
      g.restore();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(48, 48, 6, 0, 7); g.fill();
      IMG['col-crystal'] = cv;
      S.hudIcon = cv.toDataURL();
    }
    S.sled = { x: 220, w: 340, speed: 0, t: 0, done: false };
    S.dynPlatforms = [{ x: 220, y: 406, w: 340 }];
    boss = { name: 'PENGUIN', hp: 12, hpMax: 0, started: false, sleeping: true, x: 12130, homeX: 12130,
             phase: 'sleep', phaseT: 0, atkIdx: 0, icicles: [], balls: [], minis: [], hitT: 0, barkCd: 0, deadT: -1,
             onBark(pcx){
               if(!boss || boss.deadT >= 0) return;
               if(boss.sleeping){
                 if(boss.x - pcx < 480 && boss.x - pcx > -80){
                   boss.sleeping = false; boss.started = true; boss.hpMax = 12;
                   boss.phase = 'pause'; boss.phaseT = 1.3;
                   showToast('PENGUIN!'); SE.checkpoint();
                 }
                 return;
               }
               for(const m of boss.minis) if(!m.flee && Math.abs(m.x - pcx) < 330){ m.flee = true; SE.boing(); }
               if(boss.barkCd > 0) return;
               if(Math.abs(boss.x - 60 - pcx) < 330){
                 boss.barkCd = 0.55;
                 const stunned = boss.phase === 'stun';
                 boss.hp -= stunned ? 4 : 1;
                 boss.hitT = 0.5;
                 pops.push({ x: boss.x - 60, y: groundY(boss.x) - 250, t: 0, txt: stunned ? 'BIG HIT!' : 'HIT!' });
                 SE.hit ? SE.hit() : SE.bark();
                 if(boss.hp <= 0){
                   boss.deadT = 0;
                   pops.push({ x: boss.x - 60, y: groundY(boss.x) - 290, t: 0, txt: 'やった！' });
                   SE.clear();
                 }
               }
             } };
  },
  reset(){ S.setup(); },
  deckY(){ const sl = S.sled; return groundY(sl.x + sl.w / 2) - 40; },
  folGroundFn(x, def){
    const sl = S.sled;
    if(sl && !sl.done && x > sl.x - 10 && x < sl.x + sl.w + 10) return Math.min(def, S.deckY());
    return def;
  },
  respawn(){
    if(boss && boss.started && !boss.sleeping){
      P.x = 10900; P.y = groundY(10900) - P.h;
      boss.phase = 'pause'; boss.phaseT = 1.2;
      boss.icicles = []; boss.balls = []; boss.minis = [];
      boss.x = boss.homeX;
    }
    if(S.sled && !S.sled.done && respawnX < 7000){
      const sl = S.sled;
      sl.x = Math.max(220, respawnX - 300);
      P.x = sl.x + 150; P.y = S.deckY() - P.h;
      S.dynPlatforms = [{ x: sl.x, y: S.deckY(), w: sl.w }];
    }
  },
  preUpdate(dt){
    const sl = S.sled; if(!sl || sl.done) return;
    sl.t += dt;
    let target = Math.min(338, 150 + sl.t * 7); /* gradually faster */
    const pcx = P.x + P.w / 2;
    const onDeck = P.onGround && Math.abs((P.y + P.h) - S.deckY()) < 5 && pcx > sl.x - 10 && pcx < sl.x + sl.w + 10;
    if(!onDeck && pcx < sl.x - 520) target = 0;
    if(sl.speed < target) sl.speed = Math.min(target, sl.speed + 60 * dt);
    else sl.speed = Math.max(target, sl.speed - 200 * dt);
    const before = sl.x;
    sl.x += sl.speed * dt;
    if(sl.x >= 6880){ sl.x = 6880; sl.done = true; sl.speed = 0; showToast('到着！'); }
    const dy = S.deckY();
    S.dynPlatforms = [{ x: sl.x, y: dy, w: sl.w }];
    if(onDeck && sl.x !== before){
      P.x += sl.x - before; P.y = dy - P.h; P.vy = 0;
      for(const f of sparrows){
        if(f.mode === 'follow' && Math.abs(f.bottom - dy) < 5 && f.x > sl.x - 40 && f.x < sl.x + sl.w + 40)
          f.x += sl.x - before;
      }
    }
  },
  postUpdate(dt){
    if(!boss || !boss.started || boss.sleeping) return;
    if(boss.deadT >= 0){
      boss.deadT += dt;
      if(boss.deadT > 1.3) stageClear();
      return;
    }
    const gy = groundY(boss.homeX);
    P.x = Math.max(10830, Math.min(12340 - P.w, P.x));
    if(boss.hitT > 0) boss.hitT -= dt;
    if(boss.barkCd > 0) boss.barkCd -= dt;
    boss.phaseT -= dt;
    const pcx = P.x + P.w / 2;
    const ATK = ['ice','ball','slide','summon','ice','slide','ball','summon'];
    if(boss.phase === 'pause' && boss.phaseT <= 0){
      boss.phase = ATK[boss.atkIdx % ATK.length]; boss.atkIdx++;
      boss.phaseT = 0; boss.spawned = 0; boss.spawnT = 0;
      if(boss.phase === 'slide'){ boss.phase = 'telegraph'; boss.phaseT = 0.65; }
    }
    else if(boss.phase === 'ice'){
      boss.spawnT -= dt;
      if(boss.spawned < 3 && boss.spawnT <= 0){
        boss.spawned++; boss.spawnT = 0.55;
        boss.icicles.push({ x: pcx + (Math.random() * 260 - 130), t: 0.8, state: 'warn', y: gy - 330, vy: 0 });
        SE.bell();
      }
      if(boss.spawned >= 3 && boss.icicles.length === 0){ boss.phase = 'pause'; boss.phaseT = 1.25; }
    }
    else if(boss.phase === 'ball'){
      boss.spawnT -= dt;
      if(boss.spawned < 2 && boss.spawnT <= 0){
        boss.spawned++; boss.spawnT = 0.85;
        boss.balls.push({ x: boss.x - 120, r: 16, vx: -218 });
        SE.pop ? SE.pop() : SE.cookie();
      }
      if(boss.spawned >= 2 && boss.balls.length === 0){ boss.phase = 'pause'; boss.phaseT = 1.25; }
    }
    else if(boss.phase === 'telegraph' && boss.phaseT <= 0){ boss.phase = 'slide'; }
    else if(boss.phase === 'slide'){
      boss.x -= 545 * dt;
      if(Math.abs(boss.x - 70 - pcx) < 74 && P.invT <= 0 && Math.abs((P.y + P.h) - gy) < 60){ loseLife(); return; }
      if(boss.x <= 11010){
        boss.x = 11010; boss.phase = 'stun'; boss.phaseT = 2.6;
        SE.hit ? SE.hit() : SE.bark();
        pops.push({ x: boss.x, y: gy - 240, t: 0, txt: 'チャンス！' });
      }
    }
    else if(boss.phase === 'stun' && boss.phaseT <= 0){ boss.phase = 'walkback'; }
    else if(boss.phase === 'walkback'){
      boss.x += 135 * dt;
      if(boss.x >= boss.homeX){ boss.x = boss.homeX; boss.phase = 'pause'; boss.phaseT = 1.1; }
    }
    else if(boss.phase === 'summon'){
      if(!boss.spawned){
        boss.spawned = 1;
        boss.minis.push({ x: boss.x - 130, vx: -96, flee: false, a: 1 });
        boss.minis.push({ x: boss.x - 200, vx: -96, flee: false, a: 1 });
        SE.checkpoint();
      }
      if(boss.minis.length === 0){ boss.phase = 'pause'; boss.phaseT = 1.1; }
    }
    /* icicles */
    for(const ic of boss.icicles){
      if(ic.state === 'warn'){ ic.t -= dt; if(ic.t <= 0){ ic.state = 'fall'; } }
      else {
        ic.vy += 2400 * dt; ic.y += ic.vy * dt;
        if(ic.y >= gy - 6){
          ic.state = 'gone';
          if(Math.abs(pcx - ic.x) < 34 && (P.y + P.h) > gy - 44 && P.invT <= 0){ loseLife(); return; }
          burstDust(ic.x, gy, 5);
        }
      }
    }
    boss.icicles = boss.icicles.filter(ic => ic.state !== 'gone');
    /* snowballs */
    for(const b of boss.balls){
      b.x += b.vx * dt;
      b.r = Math.min(31, b.r + 5.5 * dt);
      if(P.invT <= 0 && Math.abs(b.x - pcx) < b.r + 26 && (P.y + P.h) > gy - b.r - 40){ loseLife(); return; }
    }
    boss.balls = boss.balls.filter(b => b.x > 10840);
    /* mini penguins */
    for(const m of boss.minis){
      if(m.flee){ m.x += 390 * dt; m.a -= dt * 1.4; }
      else {
        m.x += m.vx * dt;
        if(P.invT <= 0 && Math.abs(m.x - pcx) < 36 && Math.abs((P.y + P.h) - gy) < 50){ loseLife(); return; }
      }
    }
    boss.minis = boss.minis.filter(m => m.a > 0 && m.x > 10820 && m.x < 12500);
  },
  drawStage(){
    const sl = S.sled;
    if(sl && !sl.done){
      const dx = sl.x - camX, dy = S.deckY();
      ctx.fillStyle = '#8a5a2e';
      ctx.beginPath(); ctx.roundRect(dx - 14, dy + 34, sl.w + 40, 9, 4); ctx.fill();
      ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(dx + sl.w + 26, dy + 38); ctx.quadraticCurveTo(dx + sl.w + 52, dy + 30, dx + sl.w + 54, dy + 8); ctx.stroke();
      const bedG = ctx.createLinearGradient(0, dy - 2, 0, dy + 36);
      bedG.addColorStop(0, '#c8452c'); bedG.addColorStop(1, '#a93322');
      ctx.fillStyle = bedG;
      ctx.beginPath(); ctx.roundRect(dx, dy - 2, sl.w, 38, 7); ctx.fill();
      ctx.strokeStyle = '#7c2d1e'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#f3e3bb';
      ctx.fillRect(dx + 6, dy + 4, sl.w - 12, 5);
    }
    S.drawBoss();
  },
  drawBoss(){
    if(!boss) return;
    const bx = boss.x - camX, gy = groundY(boss.homeX);
    if(bx < -320 || bx > viewW + 320) return;
    const t = performance.now() / 1000;
    /* ice throne */
    ctx.fillStyle = '#a8d4f0';
    ctx.beginPath(); ctx.roundRect(bx + 30, gy - 150, 150, 150, 8); ctx.fill();
    ctx.fillStyle = '#cdeafb';
    ctx.beginPath(); ctx.roundRect(bx + 52, gy - 196, 106, 52, 8); ctx.fill();
    ctx.fillStyle = '#8fc3e8';
    ctx.beginPath(); ctx.moveTo(bx + 66, gy - 196); ctx.lineTo(bx + 82, gy - 232); ctx.lineTo(bx + 98, gy - 196); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx + 112, gy - 196); ctx.lineTo(bx + 128, gy - 232); ctx.lineTo(bx + 144, gy - 196); ctx.closePath(); ctx.fill();
    /* the giant penguin */
    const slide = boss.phase === 'slide' || boss.phase === 'telegraph';
    const stun = boss.phase === 'stun';
    const bodyY = gy - (slide ? 96 : 168) + (boss.sleeping ? Math.sin(t * 1.6) * 3 : 0);
    const shake = boss.hitT > 0 ? Math.sin(performance.now() / 28) * 5 : 0;
    const cxp = bx - 60 + shake;
    ctx.save();
    if(slide){ ctx.translate(cxp, bodyY + 60); ctx.rotate(-0.12); ctx.translate(-cxp, -(bodyY + 60)); }
    /* feet */
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.ellipse(cxp - 30, gy - 6, 20, 8, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cxp + 30, gy - 6, 20, 8, 0, 0, 7); ctx.fill();
    /* body: gray back + white belly */
    ctx.fillStyle = '#5b6b7c';
    ctx.beginPath(); ctx.ellipse(cxp, bodyY + 62, 74, 74, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cxp + 6, bodyY + 78, 52, 56, 0, 0, 7); ctx.fill();
    /* flippers */
    ctx.fillStyle = '#48566a';
    ctx.beginPath(); ctx.ellipse(cxp - 76, bodyY + 66, 15, 40, 0.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cxp + 78, bodyY + 66, 15, 40, -0.5, 0, 7); ctx.fill();
    /* head top (black) + face */
    ctx.fillStyle = '#2b3442';
    ctx.beginPath(); ctx.ellipse(cxp, bodyY - 6, 46, 34, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cxp - 17, bodyY + 2, 15, 17, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cxp + 17, bodyY + 2, 15, 17, 0, 0, 7); ctx.fill();
    if(boss.sleeping || stun){
      ctx.strokeStyle = '#2b3442'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cxp - 25, bodyY + 2); ctx.lineTo(cxp - 9, bodyY + 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cxp + 9, bodyY + 2); ctx.lineTo(cxp + 25, bodyY + 2); ctx.stroke();
    } else {
      ctx.fillStyle = '#20242c';
      ctx.beginPath(); ctx.arc(cxp - 16, bodyY + 1, 5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cxp + 18, bodyY + 1, 5, 0, 7); ctx.fill();
    }
    /* beak */
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.moveTo(cxp - 9, bodyY + 10); ctx.lineTo(cxp + 11, bodyY + 10); ctx.lineTo(cxp + 1, bodyY + 22); ctx.closePath(); ctx.fill();
    /* ice crown (falls off when defeated) */
    if(boss.deadT < 0){
      ctx.fillStyle = '#aee6ff';
      const cy0 = bodyY - 34;
      ctx.beginPath();
      ctx.moveTo(cxp - 30, cy0); ctx.lineTo(cxp - 30, cy0 - 16); ctx.lineTo(cxp - 18, cy0 - 6);
      ctx.lineTo(cxp - 8, cy0 - 24); ctx.lineTo(cxp + 2, cy0 - 8); ctx.lineTo(cxp + 12, cy0 - 20);
      ctx.lineTo(cxp + 22, cy0 - 8); ctx.lineTo(cxp + 30, cy0 - 14); ctx.lineTo(cxp + 30, cy0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5aa7e8'; ctx.beginPath(); ctx.arc(cxp + 1, cy0 - 6, 4.5, 0, 7); ctx.fill();
    }
    ctx.restore();
    /* sleeping Zzz / stun stars */
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if(boss.sleeping){
      ctx.fillStyle = '#7aa7c7';
      ctx.font = '800 ' + (20 + Math.sin(t * 2) * 3) + 'px "M PLUS Rounded 1c", sans-serif';
      ctx.fillText('Z', cxp - 90, bodyY - 60 + Math.sin(t * 1.6) * 4);
      ctx.font = '800 15px "M PLUS Rounded 1c", sans-serif';
      ctx.fillText('Z', cxp - 108, bodyY - 40);
    }
    if(stun){
      ctx.fillStyle = '#ffd94d';
      for(let i = 0; i < 3; i++){
        const a = t * 3.4 + i * 2.1;
        ctx.beginPath(); ctx.arc(cxp + Math.cos(a) * 52, bodyY - 44 + Math.sin(a) * 10, 5, 0, 7); ctx.fill();
      }
    }
    /* icicles: warning rings + falling shards */
    for(const ic of boss.icicles){
      const ix = ic.x - camX;
      if(ic.state === 'warn'){
        ctx.strokeStyle = 'rgba(216,61,42,' + (0.55 + Math.sin(performance.now() / 60) * 0.35) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(ix, gy - 2, 30, 8, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = '#d83d2a';
        ctx.font = '800 22px "M PLUS Rounded 1c", sans-serif';
        ctx.fillText('!', ix, gy - 356);
      } else {
        ctx.fillStyle = '#cdeafb';
        ctx.beginPath();
        ctx.moveTo(ix - 11, ic.y - 44); ctx.lineTo(ix + 11, ic.y - 44); ctx.lineTo(ix, ic.y + 4);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#7aa7c7'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    /* snowballs */
    for(const b of boss.balls){
      const rx = b.x - camX;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(rx, gy - b.r, b.r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#b9d2e8'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#e6f0fa';
      ctx.beginPath(); ctx.arc(rx - b.r * 0.3, gy - b.r * 1.25, b.r * 0.32, 0, 7); ctx.fill();
    }
    /* mini penguins */
    for(const m of boss.minis){
      const mx = m.x - camX;
      ctx.save(); ctx.globalAlpha = Math.max(0, m.a);
      const wob = Math.sin(performance.now() / 90 + m.x) * 3;
      ctx.fillStyle = '#5b6b7c';
      ctx.beginPath(); ctx.ellipse(mx, gy - 30 + wob * 0.3, 24, 28, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(mx + 2, gy - 24 + wob * 0.3, 16, 19, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b3442';
      ctx.beginPath(); ctx.ellipse(mx, gy - 54 + wob * 0.3, 15, 11, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.moveTo(mx - 4, gy - 48 + wob * 0.3); ctx.lineTo(mx + 6, gy - 48 + wob * 0.3); ctx.lineTo(mx + 1, gy - 41 + wob * 0.3); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  },
  build(){
    for(let x = 500; x <= 6700; x += 250)
      cookies.push({ x, y: groundY(x) - 96, got: false, gold: false });
    for(let x = 1500; x <= 6300; x += 480)
      cookies.push({ x, y: groundY(x) - 196, got: false, gold: false });
    for(const sx of [7650, 8050, 8430, 8830, 9210, 9610, 9990])
      cookies.push({ x: sx, y: 446 - 56, got: false, gold: false });
    cookies.push({ x: 9260, y: 352 - 54, got: false, gold: true });
    groundRun(10750, 11800, 300, null);
  }
}
];

/* ---------------- state ---------------- */
let state = 'title'; /* title | select | intro | play | pause | clear | over | boss */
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
let moles = [];
let ripples = [], pops = [], splashes = [];
let toastTimer = null;
let clearedStages = [];
try{ clearedStages = JSON.parse(localStorage.getItem('azuki-wt-cleared') || '[]'); }catch(e){}

/* ---------------- followers ----------------
   The previous game's penguin-line system, ported faithfully.
   Slots sit on the ground behind azuki; tracking is velocity/acceleration capped
   with slot-velocity lookahead, so the line swings around smoothly when she turns.
   Height comes from a short history buffer: each follower samples azuki's height
   a little earlier than the one in front, so hops travel down the line as a wave.
   On the ground they only hop a little when azuki jumps; while she is airborne
   they fly at her (delayed) height. They never sink below their local ground. */
let sparrows = [];
let folHist = [], folClock = 0, folSlotFace = 1, folFaceTimer = 0;
let folPrevPcx = null, folPrevPBottom = null, folTakeoffBottom = null;
function folGround(x){
  let g = groundY(x);
  for(const w of S.waters || []) if(w.hazard && x > w.x0 && x < w.x1) g = Math.min(g, w.surf);
  if(S.folGroundFn) g = S.folGroundFn(x, g);
  return g;
}
function resetFol(){
  sparrows = [];
  folHist = []; folClock = 0; folTakeoffBottom = P.y + P.h;
  folSlotFace = P.face || 1; folFaceTimer = 0;
  folPrevPcx = P.x + P.w / 2; folPrevPBottom = P.y + P.h;
  for(let i = 0; i < lives; i++){
    sparrows.push({ mode:'follow', t:0, x: folPrevPcx - folSlotFace * (62 + i * 58),
      bottom: folGround(P.x), face: folSlotFace, alpha: 1,
      vx: 0, vy: 0, lift: 0, moving: false, airborne: false, ph: i * 1.7,
      fromX: 0, fromBottom: 0 });
  }
}
function syncFol(){
  const active = sparrows.filter(f => f.mode !== 'leave');
  const desired = Math.max(0, Math.min(3, lives));
  if(active.length > desired){
    let excess = active.length - desired;
    for(let i = active.length - 1; i >= 0 && excess > 0; i--, excess--){
      const f = active[i];
      f.mode = 'leave'; f.t = 0; f.vx = -(f.face || 1) * 230; f.vy = -280;
    }
  } else if(active.length < desired){
    for(let j = active.length; j < desired; j++){
      const sx = P.x + P.w / 2 - folSlotFace * (320 + (j - active.length) * 80);
      sparrows.push({ mode:'join', t:0, x: sx, bottom: folGround(sx), face: folSlotFace, alpha: 1,
        vx: 0, vy: 0, lift: 0, moving: true, airborne: false, ph: j * 1.7,
        fromX: sx, fromBottom: folGround(sx) });
    }
  }
}
function folSampleAt(t){
  const h = folHist;
  if(!h.length) return { hop: 0, bottom: P.y + P.h, air: false };
  let a = h[0], ai = 0;
  if(t > a.t){
    for(let i = h.length - 1; i >= 0; i--){ if(h[i].t <= t){ a = h[i]; ai = i; break; } }
    const b = h[ai + 1];
    if(b && b.t > a.t){
      const k = Math.min(1, (t - a.t) / (b.t - a.t));
      return { hop: a.hop + (b.hop - a.hop) * k,
               bottom: a.bottom + (b.bottom - a.bottom) * k,
               air: (a.air + (b.air - a.air) * k) > 0.5 };
    }
  }
  return { hop: a.hop, bottom: a.bottom, air: !!a.air };
}
function updateFol(dt){
  folClock += dt;
  const pBottom = P.y + P.h, pcx = P.x + P.w / 2;
  if(P.onGround || folTakeoffBottom === null) folTakeoffBottom = pBottom;
  const hop = Math.min(24, Math.max(0, folTakeoffBottom - pBottom) * 0.15);
  folHist.push({ t: folClock, hop, bottom: pBottom, air: P.onGround ? 0 : 1 });
  while(folHist.length > 2 && folHist[1].t < folClock - 0.85) folHist.shift();
  const pface = P.face || 1;
  if(pface === folSlotFace) folFaceTimer = 0;
  else { folFaceTimer += dt; if(folFaceTimer > 0.16){ folSlotFace = pface; folFaceTimer = 0; } }
  let slotVelX = 0;
  if(dt > 0 && folPrevPcx !== null) slotVelX = Math.max(-780, Math.min(780, (pcx - folPrevPcx) / dt));
  folPrevPcx = pcx;
  syncFol();
  let followIdx = 0;
  sparrows = sparrows.filter(f => {
    f.t += dt;
    if(f.mode === 'leave'){
      f.vy += 900 * dt; f.x += f.vx * dt; f.bottom += f.vy * dt;
      f.alpha = f.t > 0.65 ? Math.max(0, 1 - (f.t - 0.65) / 0.45) : 1;
      return f.t < 1.12;
    }
    const idx = followIdx++;
    const slotX = pcx - folSlotFace * (62 + idx * 58);
    const smp = folSampleAt(folClock - (0.05 + idx * 0.11));
    const myGround = folGround(f.x);
    const slotBottom = smp.air ? smp.bottom : myGround - smp.hop * Math.max(0.55, 1 - idx * 0.13);
    f.airborne = smp.air || f.bottom < myGround - 30;
    if(f.mode === 'join'){
      const k = Math.min(1, f.t / 0.85), e = 1 - Math.pow(1 - k, 3);
      f.x = f.fromX + (slotX - f.fromX) * e;
      f.bottom = f.fromBottom + (slotBottom - f.fromBottom) * e - Math.sin(k * Math.PI) * 54;
      if(f.bottom > myGround) f.bottom = myGround;
      if(k >= 1){ f.mode = 'follow'; f.vx = 0; f.vy = 0; }
    } else if(Math.abs(slotX - f.x) > 560 || Math.abs(slotBottom - f.bottom) > 440){
      f.x = slotX; f.bottom = slotBottom; f.vx = 0; f.vy = 0;
    } else {
      const maxVx = 460, maxVy = smp.air ? 1150 : 540;
      const desVx = Math.max(-maxVx, Math.min(maxVx, slotVelX + (slotX - f.x) * 5.5));
      const rate = smp.air ? Math.max(4.2, 7.2 - idx * 0.75) : Math.max(7.5, 10 - idx * 0.8);
      const desVy = Math.max(-maxVy, Math.min(maxVy, (slotBottom - f.bottom) * rate));
      const accX = 2400 * dt, accY = (smp.air ? 7200 : 5600) * dt;
      f.vx += Math.max(-accX, Math.min(accX, desVx - f.vx));
      f.vy += Math.max(-accY, Math.min(accY, desVy - f.vy));
      f.x += f.vx * dt; f.bottom += f.vy * dt;
      if(f.bottom > myGround){ f.bottom = myGround; if(f.vy > 0) f.vy = 0; }
      if(Math.abs(slotX - f.x) < 2 && Math.abs(f.vx) < 16){ f.x = slotX; f.vx = 0; }
      if(Math.abs(slotBottom - f.bottom) < 2 && Math.abs(f.vy) < 16){ f.bottom = slotBottom; f.vy = 0; }
    }
    if(Math.abs(f.vx) > 46) f.face = f.vx > 0 ? 1 : -1;
    else if(f.mode !== 'join' && Math.abs(slotX - f.x) < 28) f.face = folSlotFace;
    f.moving = Math.abs(f.vx) > 36;
    let liftTarget = 0;
    if(f.mode === 'follow' && (f.x < pcx) !== (slotX < pcx) && Math.abs(f.x - pcx) < 150)
      liftTarget = Math.sin((1 - Math.abs(f.x - pcx) / 150) * Math.PI * 0.5) * 30;
    f.lift += (liftTarget - f.lift) * Math.min(1, dt * 10);
    f.alpha = 1;
    return true;
  });
}

/* ---------------- stage setup ---------------- */
function buildStage(idx){
  SIDX = idx; S = STAGES[idx];
  boss = null; /* boss stages set their own in setup() */
  curMusic = MUSIC[S.music] || MUSIC.japan;
  bgmStep = 0;
  cookies = [];
  S.build();
  moles = (S.moles || []).map(m => ({ x: m.x, gold: m.gold, y: m.platY !== undefined ? m.platY : groundY(m.x),
                                       up: false, pop: 0, done: false }));
  stageTotal = cookies.length + moles.length;
  if(S.setup) S.setup();
}
function resetStage(fromCheckpoint){
  for(let i = cookies.length - 1; i >= 0; i--) if(cookies[i].drop) cookies.splice(i, 1);
  cookies.forEach(c => c.got = false);
  moles = (S.moles || []).map(m => ({ x: m.x, gold: m.gold, y: m.platY !== undefined ? m.platY : groundY(m.x),
                                       up: false, pop: 0, done: false }));
  gotCount = 0; gotGold = false;
  lives = 3;
  checkpoint = !!fromCheckpoint ? checkpoint : false;
  respawnX = checkpoint ? S.checkpoint : 160;
  P.x = respawnX; P.y = groundY(P.x) - P.h; P.vx = 0; P.vy = 0; P.face = 1;
  P.barkT = 0; P.barkCd = 0; P.hurtT = 0; P.invT = 0; P.dead = false; P.dist = 0;
  if(S.reset) S.reset();
  resetFol();
  ripples = []; pops = []; splashes = []; dusts = [];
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
  $('boneCount').textContent = gotCount + '/' + stageTotal;
  $('hudStage').textContent = S.n + ' ' + S.name;
  $('hudBoneImg').src = S.hudIcon || ('assets/' + S.collectImg + '.png');
  $('hudLives').innerHTML = '';
  for(let i = 0; i < lives; i++){
    const im = document.createElement('img');
    im.src = 'assets/' + S.folStand + '.png'; im.alt = '';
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
let boss = null; /* stage boss state (stages 4 and 7) */
function doJump(){
  if(state !== 'play') return;
  jumpBufT = 0.12;
  if(S.onJump) S.onJump();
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
  const pcx = P.x + P.w / 2;
  /* moles: bark near a popped-up mole and it retreats, always dropping a cookie */
  moles.forEach(m => {
    if(!m.done && m.pop > 0.6 && Math.abs(m.x - pcx) < 235){
      m.done = true; m.up = false;
      cookies.push({ x: m.x, y: m.y - 34, got: false, gold: m.gold,
                     drop: true, landed: false, vy: -370, vx: (Math.random() - 0.5) * 60 });
      pops.push({ x: m.x, y: m.y - 130, t: 0, txt: m.gold ? 'GOLD!' : (S.dropPop || 'COOKIE!') });
    }
  });
  if(S.onBark) S.onBark(pcx);
  if(boss && boss.onBark) boss.onBark(pcx);
}
function loseLife(){
  lives--;
  updateHud();
  if(lives <= 0){
    state = 'over'; SE.over();
    $('btnOverCheckpoint').style.display = checkpoint ? '' : 'none';
    showScreen('overScreen');
    applyControlsVisibility();
    return;
  }
  if(S.respawn) S.respawn();
  else { P.x = respawnX; P.y = groundY(P.x) - P.h; }
  P.vx = 0; P.vy = 0;
  P.hurtT = 0.5; P.invT = 1.2;
}

/* ---------------- screens ---------------- */
const SCREENS = ['titleScreen','selectScreen','pauseScreen','clearScreen','overScreen'];
function showScreen(id){
  SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
  if(!id) SCREENS.forEach(s => $(s).classList.add('hidden'));
  $('hud').classList.toggle('hidden', !(id === null && (state === 'play' || state === 'intro' || state === 'pause')));
}
function renderStageCards(){
  const grid = $('stageGrid');
  grid.innerHTML = '';
  STAGES.forEach((st, i) => {
    const d = document.createElement('button');
    d.type = 'button';
    d.className = 'stage-card' + (st.playable ? '' : ' soon');
    const star = clearedStages.includes(i) ? ' ★' : '';
    d.innerHTML = '<div class="s-num">' + st.n + star + '</div><div class="s-name">' + (st.playable ? st.name : 'COMING SOON') + '</div>';
    if(st.playable) d.addEventListener('click', () => { initAudio(); startStage(i); });
    grid.appendChild(d);
  });
}
function startStage(idx){
  if(idx === undefined) idx = SIDX;
  const st = STAGES[idx];
  $('loading').style.display = 'flex';
  loadNamed(st.assets || [], () => {
    $('loading').style.display = 'none';
    buildStage(idx);
    showScreen(null);
    resetStage(false);
    state = 'intro'; introT = 0;
    $('introStage').textContent = S.n;
    $('introName').textContent = S.name;
    $('introCard').classList.remove('hidden');
    $('hud').classList.remove('hidden');
    applyControlsVisibility();
  });
}
function stageClear(){
  state = 'clear'; SE.clear();
  if(!clearedStages.includes(SIDX)){
    clearedStages.push(SIDX);
    try{ localStorage.setItem('azuki-wt-cleared', JSON.stringify(clearedStages)); }catch(e){}
  }
  $('clearStats').innerHTML = 'TIME ' + fmtTime(elapsed) + '<br>' + S.collectLabel + ' ' + gotCount + ' / ' + stageTotal;
  $('clearSecret').textContent = gotGold ? '★ SECRET ' + (S.secretText || '金のアイテム') + 'を見つけた！' : '★ SECRET はまだ見つかっていない…';
  $('btnNext').style.display = (SIDX + 1 < STAGES.length && STAGES[SIDX + 1].playable) ? '' : 'none';
  showScreen('clearScreen');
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
$('btnStart').addEventListener('click', () => { initAudio(); state = 'select'; renderStageCards(); showScreen('selectScreen'); });
$('btnBackTitle').addEventListener('click', () => { state = 'title'; showScreen('titleScreen'); });
$('btnPause').addEventListener('click', () => { initAudio(); togglePause(); });
$('btnResume').addEventListener('click', togglePause);
$('btnRetry').addEventListener('click', () => startStage());
$('btnQuitTitle').addEventListener('click', () => { state = 'title'; showScreen('titleScreen'); applyControlsVisibility(); });
$('btnAgain').addEventListener('click', () => startStage());
$('btnNext').addEventListener('click', () => startStage(SIDX + 1));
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
  if(S.bridge && x > S.bridge.x0 && x < S.bridge.x1){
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
  if(S.preUpdate) S.preUpdate(dt);
  if(S.update) S.update(dt); else updateWalk(dt);
  if(S.postUpdate && state === 'play') S.postUpdate(dt);
  if(state !== 'play') return;
  updateCommon(dt);
}
function updateWalk(dt){
  /* movement: acceleration model from the previous game (accel 2400, friction 2600/500, max 305) */
  const MAXVX = 305;
  let mv = 0;
  if(wantLeft()) mv -= 1;
  if(wantRight()) mv += 1;
  if(mv !== 0){
    P.face = mv;
    P.vx = Math.max(-MAXVX, Math.min(MAXVX, P.vx + mv * 2400 * dt));
  } else {
    const fr = P.onGround ? (S.groundFriction || 2600) : 500, s = Math.sign(P.vx);
    P.vx -= s * fr * dt;
    if(Math.sign(P.vx) !== s) P.vx = 0;
  }
  P.x += P.vx * dt;
  P.x = Math.max(30, Math.min(S.width - 60, P.x));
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
  for(const p of (S.dynPlatforms ? S.platforms.concat(S.dynPlatforms) : S.platforms)){
    if(p.bubble){
      if(cx > p.x - p.r && cx < p.x + p.r && feet >= p.y - p.r * 0.4 && feetBefore <= p.y - p.r * 0.4 + 6 && P.vy >= 0){
        /* bubble bounce: tapping jump right at the landing moment bounces higher */
        const perfect = jumpBufT > 0.02;
        P.y = p.y - p.r * 0.4 - P.h;
        P.vy = perfect ? -1210 : -940;
        jumpBufT = 0;
        SE.boing();
        if(perfect) pops.push({ x: cx, y: P.y - 20, t: 0, txt: 'HIGH!' });
        burstDust(cx, p.y, 4);
        landed = false;
        break;
      }
      continue;
    }
    if(cx > p.x - 6 && cx < p.x + p.w + 6 && feet >= p.y && feetBefore <= p.y + 4 && P.vy >= 0){
      P.y = p.y - P.h; P.vy = 0; landed = true;
    }
  }
  if(!landed && P.onGround && P.vy >= 0 && feet < g && feet >= g - 26){
    /* slope snap: while running, stick to a surface that falls away gently
       (bridge arc, slopes) instead of micro-bouncing over it */
    P.y = g - P.h; P.vy = 0; landed = true;
  }
  if(landed && !P.onGround && vyBefore > 430) burstDust(cx, P.y + P.h, 5);
  P.onGround = landed;
  if(P.onGround) coyoteT = 0.11; else coyoteT -= dt;
  if(jumpBufT > 0){ jumpBufT -= dt; tryJump(); }

  /* water hazards */
  for(const w of S.waters || []){
    if(w.hazard && cx > w.x0 && cx < w.x1 && feet > w.surf + 34){
      splashes.push({ x: cx, y: w.surf, t: 0 });
      SE.splash();
      loseLife();
      return;
    }
  }
  /* checkpoint */
  if(!checkpoint && cx >= S.checkpoint){
    checkpoint = true; respawnX = S.checkpoint;
    showToast('CHECKPOINT'); SE.checkpoint();
  }
  /* goal */
  if(cx >= S.goal){ stageClear(); }
}
function updateCommon(dt){
  const cx = P.x + P.w / 2;
  /* collectibles */
  for(const c of cookies){
    if(c.got || c.hidden) continue;
    if(c.drop && !c.landed) continue;
    const dx = cx - c.x, dy = (P.y + P.h / 2) - c.y;
    if(dx * dx + dy * dy < 52 * 52){
      c.got = true; gotCount++;
      if(c.gold){ gotGold = true; SE.gold(); showToast('SECRET!'); }
      else SE.cookie();
      updateHud();
    }
  }
  /* moles: pop up when azuki comes near, sink back if she leaves without barking */
  moles.forEach(m => {
    if(m.done){ m.pop = Math.max(0, m.pop - dt * 3.2); return; }
    const adx = Math.abs(m.x - cx);
    if(!m.up && adx < 320) m.up = true;
    else if(m.up && adx > 430) m.up = false;
    m.pop += ((m.up ? 1 : 0) - m.pop) * Math.min(1, dt * 6.5);
  });
  /* dropped items: fall and land, then behave like normal items */
  for(const c of cookies){
    if(!c.drop || c.landed || c.got || c.hidden) continue;
    c.vy += 1500 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    let landY = groundY(c.x);
    for(const p of S.platforms) if(!p.bubble && c.x > p.x && c.x < p.x + p.w && p.y >= c.y - 60 && p.y < landY) landY = p.y;
    if(c.y >= landY - 14){ c.y = landY - 14; c.landed = true; }
  }
  const t = performance.now() / 1000;
  updateFol(dt);
  ripples.forEach(r => { r.r += 260 * dt; r.a -= 2.6 * dt; });
  ripples = ripples.filter(r => r.a > 0);
  pops.forEach(p => { p.t += dt; p.y -= 34 * dt; });
  pops = pops.filter(p => p.t < 0.7);
  splashes.forEach(s => s.t += dt);
  splashes = splashes.filter(s => s.t < 0.5);
  dusts.forEach(d => { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 130 * dt; });
  dusts = dusts.filter(d => d.t < d.life);

  camX = Math.max(0, Math.min(S.width - viewW, P.x + P.w / 2 - viewW * 0.38)); /* direct follow, like the previous game */
  const prog = Math.max(0, Math.min(1, cx / S.goal));
  $('progressFill').style.width = (prog * 100) + '%';
  $('progressDog').style.left = (prog * 100) + '%';
}

/* ---------------- render ---------------- */
/* background: ONE painting for the whole stage, panned with progress — never tiled, never repeated */
function drawBackground(){
  const img = IMG[S.bg];
  if(!img || !img.naturalWidth) return;
  const s = Math.max(WORLD_H / img.naturalHeight, viewW / img.naturalWidth);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  const maxOff = Math.max(0, dw - viewW);
  const prog = S.width - viewW > 0 ? Math.max(0, Math.min(1, camX / (S.width - viewW))) : 0;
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
const PAL_DEFAULT = { dirt0:'#9a7850', dirt1:'#77572f', grass0:'#8fce62', grass1:'#67ab42',
                      plat:'#c7a06b', platLine:'#7d6240', platTop:'#8a6844' };
let patCache = {};
function getPat(){
  const key = SIDX;
  if(patCache[key]) return patCache[key];
  const pal = Object.assign({}, PAL_DEFAULT, S.palette || {});
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 96);
  grd.addColorStop(0, pal.dirt0); grd.addColorStop(1, pal.dirt1);
  g.fillStyle = grd; g.fillRect(0, 0, 96, 96);
  g.fillStyle = 'rgba(60,40,18,0.16)';
  [[14,20],[58,12],[82,38],[30,58],[66,74],[10,84],[46,34],[88,86]].forEach(([x,y]) => { g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); });
  g.fillStyle = 'rgba(255,235,200,0.10)';
  [[24,44],[74,58],[40,88],[90,16]].forEach(([x,y]) => { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); });
  const dirt = ctx.createPattern(c, 'repeat');
  const c2 = document.createElement('canvas'); c2.width = c2.height = 64;
  const g2 = c2.getContext('2d');
  g2.fillStyle = pal.plat; g2.fillRect(0, 0, 64, 64);
  g2.fillStyle = 'rgba(90,60,30,0.16)';
  [[8,10],[40,26],[22,48],[54,52],[30,8]].forEach(([x,y]) => { g2.beginPath(); g2.arc(x, y, 4, 0, 7); g2.fill(); });
  const stone = ctx.createPattern(c2, 'repeat');
  patCache[key] = { dirt, stone, pal };
  return patCache[key];
}
function drawGround(){
  const { dirt, pal } = getPat();
  const x0 = Math.max(0, camX - 60), x1 = Math.min(S.width, camX + viewW + 60);
  ctx.save();
  ctx.translate(-camX, 0);
  ctx.beginPath();
  ctx.moveTo(x0, WORLD_H);
  for(let x = x0; x <= x1; x += 18) ctx.lineTo(x, groundY(x));
  ctx.lineTo(x1, WORLD_H);
  ctx.closePath();
  ctx.fillStyle = dirt; ctx.fill();
  ctx.restore();
  /* surface band */
  ctx.beginPath();
  ctx.moveTo(x0 - camX, groundY(x0) + 16);
  for(let x = x0; x <= x1; x += 18) ctx.lineTo(x - camX, groundY(x) + 16);
  for(let x = x1; x >= x0; x -= 18) ctx.lineTo(x - camX, groundY(x));
  ctx.closePath();
  const gg = ctx.createLinearGradient(0, 380, 0, 500);
  gg.addColorStop(0, pal.grass0); gg.addColorStop(1, pal.grass1);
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
  if(!S.bridge) return;
  const B = S.bridge;
  ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  for(let x = B.x0; x <= B.x1; x += 22){
    const y = bridgeY(x);
    x === B.x0 ? ctx.moveTo(x - camX, y) : ctx.lineTo(x - camX, y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#a9805a'; ctx.lineWidth = 4;
  ctx.beginPath();
  for(let x = B.x0; x <= B.x1; x += 22){
    const y = bridgeY(x) - 14;
    x === B.x0 ? ctx.moveTo(x - camX, y) : ctx.lineTo(x - camX, y);
  }
  ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#8a6844';
  for(let x = B.x0 + 30; x < B.x1; x += 88){
    ctx.beginPath();
    ctx.moveTo(x - camX, bridgeY(x) - 2);
    ctx.lineTo(x - camX, bridgeY(x) - 16);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a5c38';
  ctx.fillRect(B.x0 - camX - 4, bridgeY(B.x0), 9, 34);
  ctx.fillRect(B.x1 - camX - 4, bridgeY(B.x1), 9, 34);
}
function drawPlatforms(){
  const { stone, pal } = getPat();
  const t = performance.now() / 1000;
  for(const p of S.platforms){
    if(p.bubble){
      const sx = p.x - camX;
      if(sx < -90 || sx > viewW + 90) continue;
      const wob = Math.sin(t * 2 + p.x) * 2;
      const grd = ctx.createRadialGradient(sx - p.r * 0.3, p.y + wob - p.r * 0.3, p.r * 0.2, sx, p.y + wob, p.r);
      grd.addColorStop(0, 'rgba(255,255,255,0.25)');
      grd.addColorStop(0.7, 'rgba(170,220,255,0.30)');
      grd.addColorStop(1, 'rgba(140,190,250,0.45)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(sx, p.y + wob, p.r, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, p.y + wob, p.r, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(sx - p.r * 0.35, p.y + wob - p.r * 0.4, p.r * 0.16, 0, 7); ctx.fill();
      continue;
    }
    if(p.x + p.w < camX - 40 || p.x > camX + viewW + 40) continue;
    const sx = p.x - camX;
    ctx.fillStyle = stone;
    ctx.strokeStyle = pal.platLine; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx, p.y, p.w, 18, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.platTop;
    ctx.fillRect(sx + 3, p.y, p.w - 6, 5);
  }
}
function drawGoal(){
  const gx = S.goal + 20, gy = groundY(gx);
  if(S.goalArt === 'torii'){
    const toriiH = 218, toriiW = toriiH * (IMG.torii.width / IMG.torii.height);
    drawImage(IMG.torii, gx - camX - toriiW / 2, gy - toriiH, toriiW, toriiH);
    return;
  }
  /* generic goal arch in the stage color */
  const col = S.goalColor || '#c2503f';
  const sx = gx - camX, H = 190;
  ctx.fillStyle = col;
  ctx.fillRect(sx - 62, gy - H, 13, H);
  ctx.fillRect(sx + 49, gy - H, 13, H);
  ctx.beginPath(); ctx.roundRect(sx - 78, gy - H - 16, 156, 26, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,253,246,0.95)';
  ctx.font = '800 17px "M PLUS Rounded 1c", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('GOAL', sx, gy - H - 2);
  const t = performance.now() / 300;
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(sx + 62, gy - H - 16);
  ctx.lineTo(sx + 62 + 30 + Math.sin(t) * 3, gy - H - 8);
  ctx.lineTo(sx + 62, gy - H);
  ctx.closePath(); ctx.fill();
}
function drawImage(img, x, y, w, h, flip, alpha){
  if(!img) return;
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
function goldTintOf(name){
  const key = 'goldhi-' + name;
  if(IMG[key]) return IMG[key];
  const src = IMG[name];
  if(!src || !src.naturalWidth) return src;
  const bc = document.createElement('canvas');
  bc.width = src.naturalWidth; bc.height = src.naturalHeight;
  const bx2 = bc.getContext('2d');
  bx2.drawImage(src, 0, 0);
  bx2.globalCompositeOperation = 'multiply';
  bx2.fillStyle = '#ffb400'; bx2.fillRect(0, 0, bc.width, bc.height);
  bx2.globalCompositeOperation = 'screen';
  bx2.fillStyle = 'rgba(255,190,40,0.35)'; bx2.fillRect(0, 0, bc.width, bc.height);
  bx2.globalCompositeOperation = 'destination-in';
  bx2.drawImage(src, 0, 0);
  IMG[key] = bc;
  return bc;
}
function render(){
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save();
  ctx.scale(scaleF, scaleF);
  drawBackground();
  for(const w of S.waters || []) drawWater(w.x0, w.x1, w.surf);
  drawGround();
  drawBridge();
  drawPlatforms();
  if(S.drawStage) S.drawStage();
  drawGoal();
  /* checkpoint flag */
  const flagH = 128, flagW = flagH * (IMG.flag.width / IMG.flag.height);
  const flagBaseY = S.flagY !== undefined ? S.flagY : groundY(S.checkpoint);
  drawImage(IMG.flag, S.checkpoint - camX - 8, flagBaseY - flagH, flagW, flagH);
  if(checkpoint){
    ctx.fillStyle = '#ffd94d';
    const t = performance.now() / 300;
    for(let i = 0; i < 5; i++){
      const a = t + i * 1.256, r = 12 + (i % 2) * 5;
      ctx.beginPath();
      ctx.arc(S.checkpoint - camX + 26 + Math.cos(a) * r, flagBaseY - flagH + 8 + Math.sin(a) * r * 0.5, 2.4, 0, 7);
      ctx.fill();
    }
  }
  /* moles (slide out of the ground; a "ワン！" bubble prompts the bark) */
  for(const m of moles){
    const img = IMG[m.gold ? 'mole-gold' : 'mole'];
    if(!img || !img.naturalWidth) continue;
    const sx = m.x - camX;
    if(sx < -180 || sx > viewW + 180) continue;
    const MH = 66, MW = MH * img.naturalWidth / img.naturalHeight;
    const baseY = m.y + 3; /* mound sits 3px into the ground so it never floats */
    ctx.save();
    ctx.beginPath(); ctx.rect(sx - MW / 2 - 6, 0, MW + 12, baseY); ctx.clip();
    ctx.drawImage(img, sx - MW / 2, baseY - MH * m.pop, MW, MH);
    ctx.restore();
    if(!m.done && m.pop > 0.7){
      const bx = sx, by = m.y - MH - 24 + Math.sin(performance.now() / 300 + m.x) * 3;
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
  /* collectibles (gold ones are tinted deep gold at runtime and sparkle) */
  const t = performance.now() / 1000;
  const colImg = IMG[S.collectImg];
  for(const c of cookies){
    if(c.got || c.hidden || c.x < camX - 60 || c.x > camX + viewW + 60) continue;
    const bob = Math.sin(t * 2.4 + c.x) * 3.5;
    const s = c.gold ? S.collectH * 1.27 : S.collectH;
    const im = c.gold ? goldTintOf(S.collectImg) : colImg;
    if(im) drawImage(im, c.x - camX - s / 2, c.y - s / 2 + bob, s, s * (im === colImg && colImg ? colImg.naturalHeight / colImg.naturalWidth : 0.74));
    if(c.gold){
      ctx.save();
      for(let k = 0; k < 3; k++){
        const a = t * 2.2 + k * 2.1 + c.x;
        const px2 = c.x - camX + Math.cos(a) * 26, py2 = c.y + bob + Math.sin(a * 1.3) * 15;
        const r = 4.5 + Math.sin(t * 5 + k * 2.4) * 2.2;
        if(r <= 0.8) continue;
        ctx.fillStyle = 'rgba(255,236,160,0.95)';
        ctx.beginPath();
        ctx.moveTo(px2, py2 - r); ctx.quadraticCurveTo(px2, py2, px2 + r, py2);
        ctx.quadraticCurveTo(px2, py2, px2, py2 + r); ctx.quadraticCurveTo(px2, py2, px2 - r, py2);
        ctx.quadraticCurveTo(px2, py2, px2, py2 - r); ctx.fill();
      }
      ctx.restore();
    }
  }
  /* followers: drawn back-to-front, on the ground behind azuki like the previous game */
  for(let i = sparrows.length - 1; i >= 0; i--){
    const f = sparrows[i];
    const sx = f.x - camX;
    if(sx < -90 || sx > viewW + 90) continue;
    let img, bob = 0;
    if(f.mode === 'leave' || f.mode === 'join' || f.airborne){
      img = IMG[S.folFrames[Math.floor(t * 11 + f.ph * 2) % 4]];
    } else if(f.moving){
      img = IMG[S.folFrames[Math.floor(t * 7 + f.ph * 2) % 4]];
      bob = -Math.abs(Math.sin(t * 10.5 + f.ph * 3)) * 4.5;
    } else {
      img = IMG[S.folStand];
      bob = Math.sin(t * 3.5 + f.ph) * 1.6;
    }
    const by = Math.min(f.bottom + bob - f.lift, folGround(f.x));
    drawSprite(img, sx, by, S.folH, f.face < 0, f.alpha);
  }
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
  if(S.drawFront) S.drawFront();
  /* boss gauge */
  if(boss && boss.hpMax){
    const bw = 420, bx = (viewW - bw) / 2, by = 64;
    ctx.fillStyle = 'rgba(40,30,20,0.55)';
    ctx.beginPath(); ctx.roundRect(bx - 6, by - 20, bw + 12, 34, 10); ctx.fill();
    ctx.fillStyle = '#fff8ee';
    ctx.font = '800 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(boss.name || 'BOSS', viewW / 2, by - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(bx, by + 2, bw, 9);
    ctx.fillStyle = '#e2483d';
    ctx.fillRect(bx, by + 2, bw * Math.max(0, boss.hp / boss.hpMax), 9);
  }
  /* ripples + pops + splashes + dust */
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
  if(state !== 'title' && state !== 'select' && S) render();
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
loadNamed(COMMON_ASSETS, () => {
  $('loading').style.display = 'none';
  setControlMode(controlMode, false);
  showScreen('titleScreen');
  resize();
  requestAnimationFrame(loop);
});
resize();

/* debug/verification hook */
window.WT = { P, get cookies(){ return cookies; }, get moles(){ return moles; },
              get sparrows(){ return sparrows; }, get state(){ return state; },
              get camX(){ return camX; }, get stage(){ return SIDX; }, get S(){ return S; },
              get boss(){ return boss; },
              start(i){ startStage(i); } };
