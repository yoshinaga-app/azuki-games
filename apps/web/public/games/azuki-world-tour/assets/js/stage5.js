"use strict";
/* ================================================================
   あずきの世界一周 ステージ5（パリ）新規作成
   共通の仕組み（物理・吠え・モグラ・収集・ライフ・無敵・入力・音・
   演出・文言・カメラ・HUD/結果枠組み・ランク計算・読み込み）は
   assets/js/common.js 側にだけあり、ここにはステージ5固有の
   地形（屋根の区間と谷間）・配置・背景1枚・泡バウンス・風・
   ネズミ（モグラの絵の差し替え）・マカロン・BGM曲データ・
   バラのアーチだけを持つ。
   構成は6区間：①屋根の散歩道 → ②泡の練習場 → ③谷間の泡つなぎ
   → ④煙突のぼり（泡と足場で高い屋根へ）→ ⑤風の高台（横風）→
   ⑥夕空の大ジャンプ（長い泡の連なりで下りてゴールのテラスへ）。
   泡：落ちて触れると自動で小さく跳ねる。落ちる直前〜触れた瞬間に
   ジャンプを押していると大きく跳ねる。踏んだ泡は割れて約1.2秒で
   復活する。下から当たった時はすり抜ける。
   谷間に落ちたらライフ-1で手前の屋根の端に戻る（ステージ2の穴と
   同じ扱い）。収集物はマカロン100個（配置94＋ネズミ6、金は
   金ネズミの1個だけ）。ハートは2個。開始ライフ3。
   ================================================================ */
AZUKI.registerStage(5,(function(){
var HTML = `
    <canvas id="cv" width="960" height="540"></canvas>

    <div id="swipeLayer" aria-hidden="true">
      <div class="swipe-hints" id="swipeHints">
        <span>左半分：ずらして移動</span>
        <span>右半分：↑ ジャンプ ／ タップでワン！ ／ ↓ 急降下</span>
      </div>
    </div>

    <div id="hud">
      <div class="hud-top">
        <div class="lives hud-panel"><span class="lbl">LIFE</span><span id="hearts"><span class="heart">♥</span><span class="heart">♥</span><span class="heart">♥</span></span></div>
        <div class="scorebox hud-panel">
          <span class="score-item"><img src="assets/stage5/s5-macaron.png" alt=""><span id="macVal">0 / 100</span></span>
          <span class="score-item"><span class="cap">TIME</span><span id="timeVal">0:00</span></span>
        </div>
        <div class="hud-right">
          <div class="stage-tag hud-panel">STAGE 5 · PARIS</div>
          <button class="icon-btn" id="muteBtn" aria-label="音のオン・オフ">♪</button>
          <button class="icon-btn" id="pauseBtn" aria-label="一時停止">❚❚</button>
        </div>
      </div>
    </div>

    <div id="controls">
      <div class="pad left">
        <button class="tbtn" id="btnLeft" aria-label="左へ"><span class="ic">◀</span></button>
        <button class="tbtn" id="btnRight" aria-label="右へ"><span class="ic">▶</span></button>
      </div>
      <div class="pad right">
        <button class="tbtn" id="btnBark" aria-label="吠える"><span class="tx" style="font-size:14px">ワン！</span></button>
        <button class="tbtn big" id="btnJump" aria-label="ジャンプ"><span class="ic">⬆</span><span class="tx">ジャンプ</span></button>
      </div>
    </div>

    <div id="toast"></div>

    <div class="screen hidden" id="resultScreen">
      <div class="panel">
        <h2>STAGE CLEAR!</h2>
        <div class="lead">バラのアーチに たどり着いた！ テラスでマカロンのお茶会♪</div>
        <img class="result-belly" src="assets/common/azuki-belly.png" alt="へそ天ポーズのあずき">
        <div class="rank-lbl">RANK</div>
        <div class="rank" id="rankVal">S</div>
        <div class="stats">
          <span><img src="assets/stage5/s5-macaron.png" alt="">マカロン</span><span class="v" id="stBone">0 / 100</span>
          <span><img src="assets/stage5/s5-mouse-gold.png" alt="">金ネズミ</span><span class="v" id="stGold">―</span>
          <span><img src="assets/stage5/s5-mouse.png" alt="">ネズミ発見</span><span class="v" id="stMole">0 / 5</span>
        </div>
        <div class="btn-col">
          <button class="sub-btn" id="againBtn">もう一度遊ぶ</button>
          <button class="sub-btn" id="toTitleBtn">ステージ選択へ</button>
        </div>
      </div>
    </div>

    <div class="screen hidden" id="overScreen">
      <div class="panel">
        <h2>GAME OVER</h2>
        <div class="lead">あずきは おうちに かえりました…</div>
        <img class="result-belly" src="assets/common/azuki-belly.png" alt="へそ天ポーズのあずき">
        <div class="stats">
          <span><img src="assets/stage5/s5-macaron.png" alt="">マカロン</span><span class="v" id="ovMac">0 / 100</span>
          <span>◷ タイム</span><span class="v" id="ovTime">0:00</span>
        </div>
        <div class="btn-col">
          <button class="start-btn" id="overAgainBtn">もう一度遊ぶ</button>
          <button class="sub-btn" id="overTitleBtn">ステージ選択へ</button>
        </div>
      </div>
    </div>

    <div class="screen hidden" id="pauseScreen">
      <div class="panel">
        <h2>ひとやすみ</h2>
        <div class="lead">屋根の上で 風の音が聞こえる…</div>
        <div class="control-switch" style="margin:10px 0 16px">
          <div class="cs-label">CONTROL</div>
          <div class="cs-seg" role="group" aria-label="操作方法の切り替え">
            <button type="button" class="cs-btn" id="pauseModeBtnButton" aria-pressed="true">ボタン操作</button>
            <button type="button" class="cs-btn" id="pauseModeBtnSwipe" aria-pressed="false">スワイプ操作</button>
          </div>
          <div class="cs-hint" id="pauseControlHint"></div>
        </div>
        <div class="btn-col">
          <button class="start-btn" id="resumeBtn">つづける</button>
          <button class="sub-btn" id="restartBtn">最初から</button>
          <button class="sub-btn" id="pauseTitleBtn">ステージ選択へ</button>
        </div>
      </div>
    </div>

    <div id="rotateHint">横向きがおすすめです</div>
`;
var ACTIVE=false, INITED=false, api={};
function init(view){
  view.innerHTML=HTML;
  var el=function(id){ return view.querySelector('#'+id); };
  var drawSpriteNat=AZUKI.drawSpriteNat, drawSpriteCNat=AZUKI.drawSpriteCNat, rr=AZUKI.rr,
      tileRng=AZUKI.tileRng, hash=AZUKI.hash, fillWorldPattern=AZUKI.fillWorldPattern,
      fmtTime=AZUKI.fmtTime, burst=AZUKI.burst, hearts=AZUKI.hearts, popup=AZUKI.popup,
      showToast=AZUKI.showToast;

  var VW=960, VH=540, WORLD_W=17600, GOAL_X=16950;
  var cv=el('cv'), ctx=cv.getContext('2d');
  var stageEl=document.getElementById('stage');

  function fitStage(){ AZUKI.fitScreen(el('rotateHint')); }
  window.addEventListener('resize',fitStage); fitStage();

  /* ---------- 画像（読み込み・完了判定は共通の仕組み） ---------- */
  var IMG_FILES={
    'bg':'assets/stage5/s5-bg.webp',
    'ground-tile':'assets/stage5/s5-ground-tile.png','plat-tile':'assets/stage5/s5-plat-tile.png',
    'bubble':'assets/stage5/s5-bubble.png',
    'macaron':'assets/stage5/s5-macaron.png','macaron-gold':'assets/stage5/s5-macaron-gold.png',
    'chimney':'assets/stage5/s5-chimney.png','dormer':'assets/stage5/s5-dormer.png',
    'gate':'assets/stage5/s5-goal.png',
    'azuki-idle':'assets/common/azuki-idle.png','azuki-jump':'assets/common/azuki-jump.png',
    'azuki-fall':'assets/common/azuki-fall.png','azuki-bark':'assets/common/azuki-bark.png',
    'azuki-run-ext':'assets/common/azuki-run-ext.png','azuki-run-mid':'assets/common/azuki-run-mid.png',
    'azuki-run-gat':'assets/common/azuki-run-gat.png',
    'azuki-belly':'assets/common/azuki-belly.png',
    'mole':'assets/stage5/s5-mouse.png','mole-gold':'assets/stage5/s5-mouse-gold.png',
    'heart':'assets/common/heart.png'
  };
  var imgGate=AZUKI.loadStageImages(IMG_FILES);
  var IMG=imgGate.IMG;

  /* ---------- 音（共通キット。BGMの曲データはステージ固有） ---------- */
  var AU=AZUKI.createAudioKit();
  var initAudio=AU.initAudio, noiseBurst=AU.noiseBurst;
  var sfxJump=AU.sfxJump, sfxBark=AU.sfxBark, sfxCollect=AU.sfxCollect,
      sfxFriend=AU.sfxFriend, sfxSurprise=AU.sfxSurprise, sfxHurt=AU.sfxHurt,
      sfxFanfare=AU.sfxFanfare;
  /* BGM：カフェのワルツ風の穏やかなループ（Dメジャー）。
     曲データはステージ固有、再生の仕組みは共通プレイヤー */
  var BGM_MELODY=[74,78,81,0, 83,81,78,0, 79,81,78,76, 74,0,0,0,
                  73,76,78,0, 79,78,76,73, 74,0,71,0, 74,0,0,0];
  var BGM_BASS=[50,57,55,57];
  var BGM_CHORD=[[62,66,69],[57,61,64],[55,59,62],[57,61,64]];
  var bgmPlayer=AZUKI.createBgmPlayer(AU,{melody:BGM_MELODY,bass:BGM_BASS,chords:BGM_CHORD,
    stepDur:0.23,stepsPerTick:4,bassEvery:8,melVol:0.04,melDur:0.5,
    bassVol:0.045,bassDur:1.0,chordVol:0.018,chordDur:0.5,chordStrum:0.035,bassOctVol:0.018,bassOctDur:0.6});
  function startBGM(){ bgmPlayer.start(); }
  function stopBGM(){ bgmPlayer.stop(); }

  /* ---------- 状態 ---------- */
  var state='title'; /* title | play | pause | goal | clear | over */
  var player=null, cam={x:0,y:0};
  var fastFall=false;
  var runTime=0, lastRunFrame=-1;
  var playTime=0, clearWait=0;
  var particles=[], popups=[], barkPops=[];
  var barkSys=AZUKI.createBarkSystem();
  var rings=barkSys.rings;
  var physState={player:null, coyote:0, jumpBuffer:0};
  var livesState={lives:AZUKI.LIFE.START};
  var dmgState=AZUKI.createDamageState();
  var jumpPressT=99; /* ジャンプを押してからの経過時間（泡のタイミング判定用） */

  /* ---------- 入力（共通キット） ---------- */
  function pressFastFall(){
    if(state!=='play'||!player||player.grounded) return;
    IN.swipeFastFall=true; player.vy=Math.max(player.vy,980);
    burst(player.x+31,player.y+6,6,'#e8dcc0',70);
  }
  var IN=AZUKI.createInputKit({
    el:el,
    active:function(){ return ACTIVE; },
    getState:function(){ return state; },
    initAudio:initAudio,
    doBark:function(){ doBark(); },
    pressFastFall:pressFastFall,
    togglePause:function(){ togglePause(); },
    enterAction:function(){ if(state==='title'&&imgGate.isReady()) startGame(); else if(state==='clear'||state==='over') startGame(); }
  });
  IN.install();

  var CTX={view:view, ctx:ctx, IMG:IMG, cam:cam, particles:particles, popups:popups, barkPops:barkPops,
           getRings:function(){ return rings; }, worldTransform:true};
  AZUKI._setCur(CTX);

  /* ---------- ステージ5の地形：屋根の区間（セグメント）と谷間 ----------
     屋根は平らな区間の並びで、区間の間が谷間（落ちるとライフ-1で
     手前の屋根の端に戻る）。区間の高さの変化は谷間や泡・足場を
     挟む場所だけにし、歩いて登れない段差は作らない */
  var SEGMENTS=[
    {x0:-300,x1:1500,y:452},   /* ① 散歩道 */
    {x0:1620,x1:3400,y:452},   /* ①〜② 練習場の屋根 */
    {x0:3560,x1:4600,y:440},   /* ②〜③ */
    {x0:5350,x1:6100,y:420},   /* ③ 谷間1の先 */
    {x0:6750,x1:7500,y:400},   /* ③ 谷間2の先 */
    {x0:8350,x1:9000,y:380},   /* ③ 谷間3の先・④ のぼりの足元 */
    {x0:9450,x1:10100,y:180},  /* ④ 中段の屋根 */
    {x0:10600,x1:11300,y:-40}, /* ④ 上段の屋根 */
    {x0:11600,x1:12400,y:-260},/* ⑤ 風の高台 */
    {x0:12800,x1:13600,y:-260},/* ⑤ 風の高台 */
    {x0:14000,x1:14600,y:-200},/* ⑤〜⑥ 下りの出発点 */
    {x0:16400,x1:17800,y:452}  /* ⑥ ゴールのテラス */
  ];
  /* 谷間：連続する区間の間。killY より下まで落ちたら落下扱い。
     復帰先は手前の区間の右端の少し内側 */
  var GAPS=[];
  for(var gi=0;gi<SEGMENTS.length-1;gi++){
    var ga=SEGMENTS[gi], gb=SEGMENTS[gi+1];
    if(gb.x0>ga.x1) GAPS.push({x0:ga.x1, x1:gb.x0, killY:Math.max(ga.y,gb.y)+380, rx:ga.x1-90, ry:ga.y});
  }
  function segAt(x){
    for(var i=0;i<SEGMENTS.length;i++){ if(x>=SEGMENTS[i].x0&&x<SEGMENTS[i].x1) return SEGMENTS[i]; }
    return null;
  }
  function groundBaseAt(x){ /* 配置用：区間の中ではその高さ、谷間では先の区間の高さ */
    var s=segAt(x); if(s) return s.y;
    for(var i=0;i<SEGMENTS.length;i++){ if(SEGMENTS[i].x0>x) return SEGMENTS[i].y; }
    return SEGMENTS[SEGMENTS.length-1].y;
  }
  function groundTopAt(x){ /* 谷間では Infinity（地面なし） */
    var s=segAt(x); return s? s.y : Infinity;
  }

  /* ---------- ステージ5の構成 ---------- */
  var platforms=[], shells=[], moles=[], pickups=[], bubbles=[], props=[];
  var TOTAL_SHELL=0, TOTAL_GOLD=0, TOTAL_MOLES=0, shellCount=0, goldCount=0, goldGot=false, moleCount=0, goldMoleGot=false;
  /* 屋根の足場（小さい屋根の欠片）：のぼりの休憩、金ネズミの棚、
     風の高台の止まり木、下りの上のラインの出発点 */
  var PLATS=[
    {x:9030,y:345,w:110},   /* ④ のぼりの休憩 */
    {x:9850,y:330,w:120},   /* ④ 金ネズミの棚（中段の屋根の下） */
    {x:10250,y:90,w:110},   /* ④ 上段への休憩（ハート） */
    {x:12050,y:-140,w:120}, /* ⑤ 風の高台の止まり木 */
    {x:15050,y:-330,w:130}  /* ⑥ 上のラインの出発点 */
  ];
  /* 泡（中心座標）：踏むと跳ねる。配置は谷間・のぼり・下りの
     進路に沿って置き、マカロンの弧も同じ進路に沿わせる */
  var BUBBLE_SPOTS=[
    [2900,320],[3160,290],[3430,320],                 /* ② 練習（屋根の上と小さい谷間） */
    [4790,350],[4970,330],[5160,335],                 /* ③ 谷間1 */
    [6270,330],[6450,305],[6650,335],                 /* ③ 谷間2 */
    [7690,315],[7860,300],[8060,330],[8260,360],      /* ③ 谷間3 */
    [9150,350],[9330,240],                            /* ④ のぼり1（足元→中段） */
    [10430,40],[10560,-30],                           /* ④ のぼり2（休憩→上段） */
    [11410,-120],[11530,-200],                        /* ④ のぼり3（上段→高台） */
    [12560,-340],[12710,-330],                        /* ⑤ 風の谷間1 */
    [13760,-340],[13910,-330],                        /* ⑤ 風の谷間2 */
    [14850,-150],[15100,-80],[15350,0],[15600,90],[15850,180],[16100,270],[16320,350], /* ⑥ 下りの本道 */
    [15450,-300],[15850,-220],[16250,-120]            /* ⑥ 下りの上のライン */
  ];
  var WIND={x0:11700, x1:14100, period:6.5, warn:1.0, gustEnd:3.4, accel:360};
  function windPhase(){ return animTime%WIND.period; }
  function windState(){ /* 'warn' | 'gust' | 'calm' */
    var t=windPhase();
    if(t<WIND.warn) return 'warn';
    if(t<WIND.gustEnd) return 'gust';
    return 'calm';
  }

  function buildLevel(){
    platforms=PLATS.map(function(p){ return {x:p.x,y:p.y,w:p.w,ground:false}; });

    shells=[];
    function put(x,y){ shells.push({x:x,y:y,taken:false,gold:false,ph:Math.random()*6.28}); }
    function grow(x0,n,gap){ for(var i=0;i<n;i++){ var x=x0+i*gap; put(x,groundBaseAt(x)-44); } }
    /* 配置は全部で94個（＋ネズミの落下分6個＝総数100個）。
       泡の進路に沿う弧と、屋根の上の並び、足場の上で構成する。
       置いてある物同士（煙突・窓・ネズミ・ハート・泡）が重ならない
       位置に置く */
    grow(300,4,80);            /* ① 散歩道 */
    grow(1750,3,80);
    put(2900,240); put(3160,210); put(3430,240);   /* ② 練習の泡の上 */
    grow(2500,2,80);
    grow(3700,4,80);           /* ②〜③ */
    put(4790,270); put(4970,250); put(5160,255); put(5290,300); /* ③ 谷間1の弧 */
    grow(5500,2,80); put(5780,376);
    put(6270,250); put(6450,225); put(6650,255);   /* ③ 谷間2の弧 */
    grow(6900,3,80);
    put(7690,235); put(7860,220); put(8020,190); put(8060,250); put(8260,280); /* ③ 谷間3の弧 */
    grow(8500,2,80);
    put(9150,270); put(9330,160);                  /* ④ のぼり1の弧 */
    put(9085,305);                                 /* ④ 休憩足場の上 */
    grow(9600,3,80);           /* ④ 中段 */
    put(10430,-40); put(10560,-110);               /* ④ のぼり2の弧 */
    grow(10800,3,80);          /* ④ 上段 */
    put(11410,-200); put(11530,-280);              /* ④ のぼり3の弧 */
    grow(11750,3,80);          /* ⑤ 高台 */
    put(12110,-180);                               /* ⑤ 止まり木の上 */
    put(12560,-420); put(12710,-410);              /* ⑤ 風の谷間1の弧 */
    grow(12900,3,80);
    put(13760,-420); put(13910,-410);              /* ⑤ 風の谷間2の弧 */
    grow(14150,3,80);          /* ⑤〜⑥ */
    put(14850,-230); put(15100,-160); put(15350,-80); put(15600,10); put(15850,100); put(16100,190); put(16320,270); /* ⑥ 本道 */
    put(15050,-370);                               /* ⑥ 上のラインの出発点の上 */
    put(15450,-380); put(15850,-300); put(16250,-200); /* ⑥ 上のライン */
    grow(16520,4,90);          /* ⑥ テラス */
    /* 補充の単品（16個）：周囲に何もない屋根の上 */
    [[1000,452],[1480,452],[2300,452],[2650,452],[4150,440],[4400,440],[6050,420],
     [7300,400],[8850,380],[9950,180],[11200,-40],[12300,-260],[13500,-260],
     [14500,-200],[17100,452],[17350,452]].forEach(function(s){ put(s[0],s[1]-44); });

    /* ネズミ（モグラの仕組み・絵だけ差し替え）：全6匹（通常5＋金1）。
       屋根の煙突の鉢から顔を出し、吠えが当たるとマカロンを1個落とす。
       金ネズミは隠しキャラ：看板は出ず、近づいても顔を出さない。
       近くで吠えると初めて顔を出し、吠えが当たれば金のマカロンを落とす */
    moles=[
      {x:800,  baseY:452,  period:4.6, off:0.0, gold:false, found:false, up:0, linger:0.5, rise:7.0, holdT:0},
      {x:3050, baseY:452,  period:5.2, off:1.3, gold:false, found:false, up:0, linger:1.3, rise:5.5, holdT:0},
      {x:5700, baseY:420,  period:4.4, off:2.1, gold:false, found:false, up:0, linger:0.8, rise:8.5, holdT:0},
      {x:8700, baseY:380,  period:4.8, off:1.9, gold:false, found:false, up:0, linger:1.6, rise:6.0, holdT:0},
      {x:12000,baseY:-260, period:5.0, off:0.7, gold:false, found:false, up:0, linger:0.5, rise:7.0, holdT:0},
      {x:9910, baseY:330,  period:5.0, off:0.2, gold:true,  found:false, up:0} /* 金ネズミ（隠し）：中段の屋根の下の棚 */
    ];
    moles.forEach(function(m){ m.revealed=!m.gold; m.revealCd=0; if(m.gold) m.revealT=0; });
    TOTAL_SHELL=shells.length+moles.length;
    TOTAL_GOLD=shells.filter(function(d){ return d.gold; }).length+moles.filter(function(m){ return m.gold; }).length;
    TOTAL_MOLES=moles.filter(function(m){ return !m.gold; }).length;
    /* ハートは2個：④のぼりの休憩足場の上と、⑤風の高台の屋根の上 */
    pickups=[
      {x:10305, baseY:90, taken:false},   /* 足場 {x:10250,y:90,w:110} の中央 */
      {x:13200, baseY:-260, taken:false}  /* 風の高台の2つ目の屋根 */
    ];
    bubbles=BUBBLE_SPOTS.map(function(b){ return {x:b[0], y:b[1], r:48, state:'on', t:0, squash:0, ph:Math.random()*6.28}; });
    /* 屋根の飾り（煙突とドーマー窓）：歩く場所の景色。ネズミ・看板・
       マカロン・ハート・泡と重ならない位置に置く */
    props=[
      {img:'chimney', x:1150, baseY:452},
      {img:'dormer',  x:2150, baseY:452},
      {img:'chimney', x:4250, baseY:440},
      {img:'dormer',  x:5900, baseY:420},
      {img:'chimney', x:7450, baseY:400},
      {img:'chimney', x:10030, baseY:180},
      {img:'dormer',  x:11050, baseY:-40},
      {img:'chimney', x:13380, baseY:-260},
      {img:'dormer',  x:17450, baseY:452}
    ];
  }

  function resetLevel(){
    player={x:140,y:groundBaseAt(171)-40,w:62,h:40,vx:0,vy:0,face:1,grounded:true,standing:'ground'};
    physState.player=player;
    cam.x=0; cam.y=0; particles.length=0; popups.length=0; rings.length=0; barkPops.length=0;
    IN.jumpBuffer=0; physState.coyote=0; physState.jumpBuffer=0; barkSys.cd=0; barkSys.anim=0; runTime=0; lastRunFrame=-1;
    playTime=0; shellCount=0; goldCount=0; goldGot=false; moleCount=0; goldMoleGot=false;
    livesState.lives=AZUKI.LIFE.START;
    AZUKI.resetDamage(dmgState);
    AU.state.collectCombo=0; AU.state.collectComboT=0; clearWait=0; jumpPressT=99;
    buildLevel(); updateHUD();
  }
  function updateHUD(){
    el('macVal').textContent=shellCount+' / '+TOTAL_SHELL;
    el('timeVal').textContent=fmtTime(playTime);
    el('hearts').innerHTML=AZUKI.renderHeartsHTML(livesState.lives, AZUKI.LIFE.MAX);
  }

  /* ---------- ワン！（仕組み本体は共通の土台：AZUKI.createBarkSystem） ---------- */
  function doBark(){
    if(state!=='play'||!player) return;
    if(!barkSys.tryBark(player, sfxBark)) return;
    /* 金ネズミ（隠し）：吠えた場所の近くにいると気づいて顔を出す
       （ステージ5固有の出現方式：吠えた場所からの距離で判定する。
       棚が中段の屋根の下にあるため、縦の許容は少し広め） */
    var mp=AZUKI.getMouthPos(player);
    moles.forEach(function(m){
      if(m.gold&&!m.found&&Math.abs(m.x-mp.x)<360&&Math.abs((m.baseY+AZUKI.MOLE.HIT_Y_OFF)-mp.y)<250) m.revealT=1.4;
    });
  }
  /* 波紋がネズミに触れた時のステージ5固有の判断：通常ネズミは顔を
     出している時だけ当たるが、金ネズミは隠れている間も吠えが
     当たれば出現＋命中する（ステージ3の金モグラと同じ方式） */
  function onBarkTouch(m,r){
    if(!m.gold&&m.up<0.3) return;
    hitMole(m);
  }
  /* 吠えの輪がネズミに当たった時：引っ込んで、必ずマカロンを1個その場に落とす */
  function hitMole(m){
    if(m.found) return;
    m.found=true; sfxSurprise();
    shells.push({x:m.x,y:m.baseY-AZUKI.MOLE.DROP_Y_OFF,taken:false,gold:m.gold,ph:Math.random()*6.28,dropped:true});
    if(m.gold){ goldMoleGot=true; popup(m.x,m.baseY-120,AZUKI.TEXT.GOLD_MOLE,'#ffd76a'); }
    else { moleCount++; popup(m.x,m.baseY-120,AZUKI.TEXT.FOUND,'#ffe9b8'); }
    burst(m.x,m.baseY-60,14,'#ffd76a',150);
  }

  /* ---------- 泡バウンス ----------
     落ちている時に泡の上部に触れると跳ねる。小さい跳ねは自動、
     ジャンプを押した直後（0.16秒以内）なら大きい跳ね。踏んだ泡は
     割れて約1.2秒で復活する。下から当たった時はすり抜ける */
  var BUBBLE_SMALL=-615, BUBBLE_BIG=-1010, BUBBLE_RESPAWN=1.2;
  function updateBubbles(dt){
    bubbles.forEach(function(b){
      if(b.squash>0) b.squash=Math.max(0,b.squash-dt*5);
      if(b.state==='gone'){ b.t-=dt; if(b.t<=0){ b.state='on'; } }
    });
  }
  function checkBubbleBounce(){
    if(!player||player.vy<=0) return;
    var pcx=player.x+player.w/2, feet=player.y+player.h;
    for(var i=0;i<bubbles.length;i++){
      var b=bubbles[i];
      if(b.state!=='on') continue;
      var dx=pcx-b.x;
      if(Math.abs(dx)>b.r+18) continue;
      var dy=feet-b.y;
      if(dy>-b.r-16&&dy<b.r*0.6){
        var big=jumpPressT<0.16;
        player.y=(b.y-b.r*0.45)-player.h;
        player.vy=big?BUBBLE_BIG:BUBBLE_SMALL;
        player.grounded=false; player.standing=null;
        physState.coyote=0;
        b.state='gone'; b.t=BUBBLE_RESPAWN; b.squash=1;
        if(big){
          sfxJump();
          popup(b.x,b.y-84,'PON!','#bdeaff');
          burst(b.x,b.y-10,12,'#dff4ff',150);
        } else {
          noiseBurst(0.09,0.05,1100);
          burst(b.x,b.y-6,6,'#dff4ff',90);
        }
        break;
      }
    }
  }

  /* ---------- 風（⑤風の高台の危険） ----------
     周期6.5秒：花びらが流れる予告（1.0秒）→ 横風（2.4秒、左向き）
     → 静けさ。風は高台の区間（WIND.x0〜x1）にいる間だけ押す。
     予告と風の間は花びらが流れるので、見て分かる */
  function updateWind(dt){
    if(state!=='play'||!player) return;
    var pcx=player.x+player.w/2;
    if(pcx<WIND.x0-500||pcx>WIND.x1+500) return;
    var ws=windState();
    if(ws==='calm') return;
    var gust=(ws==='gust');
    if(Math.random()<dt*(gust?26:10)){
      particles.push({x:pcx+(Math.random()-0.3)*700, y:player.y-40-Math.random()*240,
        vx:gust?-330-Math.random()*120:-90-Math.random()*50, vy:14+Math.random()*22,
        t:0, life:1.1+Math.random()*0.5, color:'#ffc7dd', size:2.6+Math.random()*2.2, grav:26});
    }
  }
  function windAccel(){
    if(windState()!=='gust'||!player) return 0;
    var pcx=player.x+player.w/2;
    return (pcx>=WIND.x0&&pcx<=WIND.x1)? -WIND.accel : 0;
  }

  /* ---------- 谷間に落ちた：ライフ-1で手前の屋根の端へ（ステージ2の穴と同じ扱い） ---------- */
  function pitFall(){
    var pcx=player.x+player.w/2, gap=null;
    for(var i=0;i<GAPS.length;i++){ if(pcx>GAPS[i].x0-60&&pcx<GAPS[i].x1+60) gap=GAPS[i]; }
    if(dmgState.invuln<=0){ AZUKI.applyDamage(dmgState, livesState); sfxHurt(); }
    updateHUD();
    if(livesState.lives<=0){ gameOver(); return; }
    var rx=gap?gap.rx:140, ry=gap?gap.ry:452;
    player.x=rx; player.y=ry-player.h;
    player.vx=0; player.vy=0; player.grounded=true; player.standing='ground';
    dmgState.invuln=AZUKI.DAMAGE.INVULN_TIME;
    cam.x=Math.max(0,Math.min(WORLD_W-VW,player.x+player.w/2-VW*0.40+36));
    popup(player.x+31,player.y-34,AZUKI.TEXT.HURT,'#ffb3c1');
  }

  /* ---------- ゲームの流れ ---------- */
  function startGame(){
    initAudio(); resetLevel();
    state='play';
    el('resultScreen').classList.add('hidden');
    el('overScreen').classList.add('hidden');
    el('pauseScreen').classList.add('hidden');
    el('hud').classList.add('on');
    IN.setControlsVisible(true);
    startBGM(); IN.showSwipeHints();
  }
  function showTitle(){
    state='title'; stopBGM(); resetLevel(); IN.clearAllInput();
    el('resultScreen').classList.add('hidden');
    el('overScreen').classList.add('hidden');
    el('pauseScreen').classList.add('hidden');
    el('hud').classList.remove('on');
    IN.setControlsVisible(false);
  }
  function backToSelect(){
    showTitle();
    if(AZUKI.goSelect) AZUKI.goSelect();
  }
  function togglePause(){
    if(state==='play'){
      state='pause'; el('pauseScreen').classList.remove('hidden'); stopBGM(); IN.applyControls();
    } else if(state==='pause'){
      state='play'; el('pauseScreen').classList.add('hidden'); startBGM(); IN.applyControls();
    }
  }
  function reachGoal(){
    state='goal'; clearWait=1.2; stopBGM(); sfxFanfare();
    showToast(AZUKI.TEXT.GOAL);
    IN.setControlsVisible(false);
    var gy=groundBaseAt(GOAL_X+30);
    burst(GOAL_X+30,gy-160,26,'#ffd76a',240);
    burst(GOAL_X+30,gy-160,18,'#ff8fab',200);
  }
  function showResult(){
    state='clear';
    el('toast').classList.remove('show');
    AZUKI.fillResult(el,{collect:shellCount,total:TOTAL_SHELL,
      goldMoles:goldCount,goldTotal:TOTAL_GOLD,moles:moleCount,moleTotal:TOTAL_MOLES});
    el('resultScreen').classList.remove('hidden');
  }
  function gameOver(){
    state='over'; stopBGM(); IN.clearAllInput();
    IN.setControlsVisible(false);
    el('ovMac').textContent=shellCount+' / '+TOTAL_SHELL;
    el('ovTime').textContent=fmtTime(playTime);
    el('overScreen').classList.remove('hidden');
  }
  el('againBtn').addEventListener('click',function(){ startGame(); });
  el('toTitleBtn').addEventListener('click',function(){ backToSelect(); });
  el('overAgainBtn').addEventListener('click',function(){ startGame(); });
  el('overTitleBtn').addEventListener('click',function(){ backToSelect(); });
  el('pauseTitleBtn').addEventListener('click',function(){ backToSelect(); });
  el('restartBtn').addEventListener('click',function(){ startGame(); });
  el('resumeBtn').addEventListener('click',function(){ togglePause(); });
  el('pauseBtn').addEventListener('click',function(){ initAudio(); if(state==='play'||state==='pause') togglePause(); });
  el('muteBtn').addEventListener('click',function(){
    initAudio(); AU.state.muted=!AU.state.muted; this.classList.toggle('muted',AU.state.muted);
    if(AU.state.masterGain&&AU.state.AC) AU.state.masterGain.gain.setTargetAtTime(AU.state.muted?0:0.9,AU.state.AC.currentTime,0.03);
  });

  /* ---------- 更新 ---------- */
  var animTime=0;
  /* 物理処理そのもの（移動・摩擦・ジャンプ・重力・落下・足場着地）は
     共通の土台（AZUKI.stepPhysics）。ここはステージ5固有の着地
     （屋根の区間）・泡・風・カメラをつなぐラッパー */
  function stepPhysics(dt,move){
    var prevBottom=player.y+player.h;
    var prevStanding=player.standing;
    var wasGrounded=player.grounded;
    if(player.grounded&&Math.abs(player.vx)>30){
      runTime+=dt*Math.abs(player.vx)/29;
      var rf=Math.floor(runTime)%4;
      if(rf!==lastRunFrame){
        lastRunFrame=rf;
        if((rf===1||rf===3)&&Math.abs(player.vx)>200)
          burst(player.x+31-player.face*26,player.y+player.h-2,4,'#d9c9a3',60);
      }
    } else lastRunFrame=-1;
    physState.player=player;
    physState.jumpBuffer=IN.jumpBuffer;
    var ff=fastFall||IN.swipeFastFall;
    if(player.grounded){ fastFall=false; IN.swipeFastFall=false; ff=false; }
    AZUKI.stepPhysics(physState, dt, {
      move:move, fastFall:ff, platforms:platforms, worldW:WORLD_W,
      onJump:function(p){ sfxJump(); burst(p.x+31,p.y+p.h,7,'#e8dcc0',80); },
      onLand:function(p,pl){ burst(p.x+31,pl.y,6,'#e8dcc0',70); }
    });
    IN.jumpBuffer=physState.jumpBuffer;
    /* 風：突風の間だけ横の力を加える（共通物理の後に速度へ足す） */
    var wa=windAccel();
    if(wa) player.vx+=wa*dt;
    /* 泡の判定は物理の後（落ちている間のみ） */
    checkBubbleBounce();
    if(player.vy>=0&&!player.grounded){ /* 屋根の区間への着地 */
      var pcx=player.x+player.w/2;
      var gy=groundTopAt(pcx);
      if(isFinite(gy)&&prevBottom<=gy+14&&player.y+player.h>=gy){
        if(!wasGrounded&&player.vy>420) burst(player.x+31,gy,6,'#e8dcc0',70);
        player.y=gy-player.h; player.vy=0; player.grounded=true; player.standing='ground';
      } else if(wasGrounded&&prevStanding==='ground'&&isFinite(gy)){
        var diff=gy-(player.y+player.h);
        if(diff>=-24&&diff<=30){ player.y=gy-player.h; player.vy=0; player.grounded=true; player.standing='ground'; }
      }
    }
    /* カメラ：横・縦とも共通部品。縦はステージ3と同じ設定値の考え方で、
       高台（-260）まで追えるよう範囲だけ広げる */
    AZUKI.followCameraXY(cam, player, dt, {w:WORLD_W,h:VH}, {w:VW,h:VH},
      {anchor:0.40, footAnchor:0.60, lookAheadY:0.10, easeY:4.2, minY:-640, maxY:0});
  }
  function updateFx(dt){
    AZUKI.updateFxCore(dt);
    barkSys.update(dt, moles, {onTouch:onBarkTouch});
    AZUKI.updateMoles(moles, player, dt);
    updateBubbles(dt);
  }
  function update(dt){
    playTime+=dt;
    if(IN.jumpBuffer>0) jumpPressT=0; else jumpPressT+=dt;
    IN.jumpBuffer=Math.max(0,IN.jumpBuffer-dt); physState.coyote=Math.max(0,physState.coyote-dt);
    AZUKI.updateDamage(dmgState, dt);
    AU.state.collectComboT-=dt; if(AU.state.collectComboT<=0) AU.state.collectCombo=0;
    fastFall=IN.keys.down&&!player.grounded;
    var move=((IN.keys.right||IN.swipeDir>0)?1:0)-((IN.keys.left||IN.swipeDir<0)?1:0);
    stepPhysics(dt,move);
    updateWind(dt);
    updateFx(dt);
    var pcx=player.x+player.w/2, pcy=player.y+player.h/2;
    /* 谷間への落下：今いる谷間の killY より下まで落ちたら落下扱い */
    for(var gi2=0;gi2<GAPS.length;gi2++){
      var g2=GAPS[gi2];
      if(pcx>g2.x0-40&&pcx<g2.x1+40&&player.y>g2.killY){ pitFall(); if(state!=='play') return; pcx=player.x+player.w/2; pcy=player.y+player.h/2; break; }
    }
    AZUKI.checkCollectibles(shells, pcx, pcy, 54, function(d){
      sfxCollect(); shellCount++;
      if(d.gold){ goldCount++; goldGot=true; popup(d.x,d.y-44,AZUKI.TEXT.GOLD,'#ffd76a'); burst(d.x,d.y,18,'#ffd76a',170); }
      else { AU.state.collectCombo++; AU.state.collectComboT=1.2; burst(d.x,d.y,8,'#ffe9b8',110); }
      updateHUD();
    });
    pickups.forEach(function(s){
      if(s.taken) return;
      var sby=(s.baseY!=null?s.baseY:groundBaseAt(s.x));
      if(Math.abs(s.x-pcx)<72&&Math.abs((sby-30)-pcy)<120){
        var hrt=AZUKI.collectHeart(livesState);
        s.taken=true;
        sfxFriend();
        if(hrt.healed){
          popup(s.x,sby-120,AZUKI.TEXT.LIFE_UP,'#ffb3c1');
          hearts(s.x,sby-60,7);
        }
        updateHUD();
      }
    });
    if(Math.floor(playTime)!==Math.floor(playTime-dt)) updateHUD();
    if(pcx>=GOAL_X) reachGoal();
  }
  function goalUpdate(dt){
    stepPhysics(dt,0);
    updateFx(dt);
    clearWait-=dt;
    if(Math.random()<dt*3) burst(GOAL_X+30,groundBaseAt(GOAL_X+30)-190,8,'#ffd76a',170);
    if(clearWait<=0) showResult();
  }

  /* ---------- 描画 ---------- */
  var tNow=0;
  /* 背景は本番素材1枚（夕方のパリ）。比率を保ち高さ=VHに合わせ、
     視差で流す（タイリングなし）。ステージ3の drawBgLayer と同じ方式 */
  function drawBgLayer(im,alpha){
    if(!im||!im.naturalWidth||alpha<=0.001) return;
    var dispW=VH*im.naturalWidth/im.naturalHeight;
    var offX=cam.x*((dispW-VW)/(WORLD_W-VW));
    ctx.save(); ctx.globalAlpha=Math.min(1,alpha);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(im,-offX,0,dispW,VH);
    ctx.restore(); ctx.imageSmoothingEnabled=false;
  }
  function drawBackground(){
    ctx.fillStyle='#4a3a5e'; ctx.fillRect(0,0,VW,VH);
    drawBgLayer(IMG['bg'],1);
  }
  /* 屋根の下の本体（建物の壁面側）の質感：プログラム描画タイル。
     表面の帯は本番素材の屋根タイル（384×81）を別に貼る */
  var bodyPat=null;
  function makeBodyTile(){
    var c=document.createElement('canvas'); c.width=384; c.height=120;
    var t=c.getContext('2d');
    var ag=t.createLinearGradient(0,0,0,120);
    ag.addColorStop(0,'#454e63'); ag.addColorStop(0.5,'#39415a'); ag.addColorStop(1,'#2e3550');
    t.fillStyle=ag; t.fillRect(0,0,384,120);
    var R=tileRng(20261227), i, ox, x, y, r;
    var pcols=['rgba(140,150,175,','rgba(16,18,28,','rgba(100,110,140,'];
    for(i=0;i<60;i++){
      x=R()*384; y=R()*120; r=4+R()*11;
      t.fillStyle=pcols[Math.floor(R()*pcols.length)]+(0.07+R()*0.12).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*384,y,r,r*0.5,0,0,6.29); t.fill(); }
    }
    for(i=0;i<260;i++){
      x=R()*384; y=R()*120; r=0.6+R()*1.5;
      t.fillStyle=(R()>0.5?'rgba(190,198,220,':'rgba(10,12,20,')+(0.10+R()*0.18).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*384,y,r,0,6.29); t.fill(); }
    }
    return c;
  }
  function ensurePatterns(){
    if(!bodyPat) bodyPat=ctx.createPattern(makeBodyTile(),'repeat');
  }
  var platImgPat=null;
  function ensureImagePatterns(){
    if(!platImgPat&&IMG['plat-tile']&&IMG['plat-tile'].naturalWidth)
      platImgPat=ctx.createPattern(IMG['plat-tile'],'repeat');
  }
  function drawGround(){
    ensurePatterns(); ensureImagePatterns();
    var yBot=cam.y+VH+4;
    var tile=IMG['ground-tile'];
    SEGMENTS.forEach(function(s){
      var sx0=s.x0-cam.x, sx1=s.x1-cam.x;
      if(sx1<-30||sx0>VW+30) return;
      /* 本体：ワールド座標固定のパターンで区間の下を全部塗る */
      fillWorldPattern(bodyPat, sx0, s.y, s.x1-s.x0, yBot-s.y, s.x0, 384, 0);
      /* 表面の帯：本番素材の屋根タイルをワールド座標の6px格子で
         切り貼りし、タイル上端が常に屋根の上面に来るようにする */
      if(tile&&tile.naturalWidth){
        ctx.save(); ctx.imageSmoothingEnabled=true;
        var TW=384, TH=81;
        var wx0=Math.max(s.x0,Math.ceil((cam.x-24)/6)*6), wx1=Math.min(s.x1,cam.x+VW+24);
        for(var wx=wx0;wx<wx1;wx+=6){
          var srcX=((wx%TW)+TW)%TW, dx=Math.round(wx-cam.x), dy=Math.round(s.y-3);
          var w1=Math.min(6,TW-srcX,wx1-wx);
          if(w1>0) ctx.drawImage(tile,srcX,0,w1,TH,dx,dy,w1,TH);
          if(w1<6&&wx+6<=wx1) ctx.drawImage(tile,0,0,Math.min(6-w1,wx1-wx-w1),TH,dx+w1,dy,Math.min(6-w1,wx1-wx-w1),TH);
        }
        ctx.restore(); ctx.imageSmoothingEnabled=false;
      }
      /* 上縁のハイライト */
      ctx.fillStyle='rgba(255,244,214,.4)';
      ctx.fillRect(sx0,s.y-3,s.x1-s.x0,2);
    });
  }
  function drawPlatforms(){
    platforms.forEach(function(p){
      var sx=p.x-cam.x; if(sx<-p.w-40||sx>VW+40) return;
      ctx.save();
      ctx.translate(sx+p.w/2,p.y+37); ctx.scale(1,0.26);
      var shg=ctx.createRadialGradient(0,0,4,0,0,p.w*0.54);
      shg.addColorStop(0,'rgba(30,20,16,.30)'); shg.addColorStop(0.65,'rgba(30,20,16,.15)'); shg.addColorStop(1,'rgba(30,20,16,0)');
      ctx.fillStyle=shg; ctx.beginPath(); ctx.arc(0,0,p.w*0.54,0,6.29); ctx.fill();
      ctx.restore();
      ensurePatterns(); ensureImagePatterns();
      if(platImgPat) fillWorldPattern(platImgPat,sx,p.y,p.w,30,p.x,128,9);
      else { ctx.fillStyle='#5b657d'; rr(sx,p.y,p.w,30,9); ctx.fill(); }
      var th=hash(p.x*0.371+11.3);
      ctx.fillStyle=th>0.5?'rgba(255,250,240,'+((th-0.5)*0.14).toFixed(3)+')':'rgba(40,40,60,'+((0.5-th)*0.14).toFixed(3)+')';
      rr(sx,p.y,p.w,30,9); ctx.fill();
      ctx.strokeStyle='#232838'; ctx.lineWidth=2.5; rr(sx,p.y,p.w,30,9); ctx.stroke();
    });
  }
  function drawProps(){
    props.forEach(function(pr){
      var sx=pr.x-cam.x; if(sx<-200||sx>VW+200) return;
      ctx.fillStyle='rgba(40,26,10,.2)';
      ctx.beginPath(); ctx.ellipse(sx,pr.baseY+5,44,6,0,0,6.29); ctx.fill();
      drawSpriteNat(pr.img,sx,pr.baseY+4,false,1);
    });
  }
  /* 泡：本番素材（120px）を96pxで描く。踏まれた瞬間は少し潰れ、
     復活する時は小さく出てくる。ゆっくり上下に漂う */
  function drawBubbles(){
    var im=IMG['bubble']; if(!im||!im.naturalWidth) return;
    bubbles.forEach(function(b){
      var sx=b.x-cam.x; if(sx<-140||sx>VW+140) return;
      var cy=b.y+Math.sin(tNow*0.0016+b.ph)*5;
      var sc=1;
      if(b.state==='gone'){
        if(b.t>0.25) return;
        sc=Math.max(0.15,1-b.t/0.25); /* 復活の直前に小さく現れる */
      }
      var sq=b.squash;
      var w=96*sc*(1+0.16*sq), h=96*sc*(1-0.22*sq);
      ctx.save(); ctx.imageSmoothingEnabled=true;
      ctx.globalAlpha=(b.state==='gone')?0.55:0.96;
      ctx.drawImage(im,Math.round(sx-w/2),Math.round(cy-h/2),w,h);
      ctx.restore(); ctx.imageSmoothingEnabled=false;
    });
  }
  function drawMacarons(){
    shells.forEach(function(d){
      if(d.taken) return;
      var sx=d.x-cam.x; if(sx<-50||sx>VW+50) return;
      var y=d.y+Math.sin(tNow*0.004+d.ph)*4;
      ctx.save();
      ctx.shadowColor=d.gold?'rgba(255,200,40,.95)':'rgba(255,170,200,.85)';
      ctx.shadowBlur=d.gold?16:9;
      drawSpriteCNat(d.gold?'macaron-gold':'macaron',sx,y,Math.sin(tNow*0.003+d.ph)*0.14);
      ctx.restore();
    });
  }
  function drawPickups(){
    pickups.forEach(function(s){
      if(s.taken) return;
      var sx=s.x-cam.x; if(sx<-80||sx>VW+80) return;
      var sby=(s.baseY!=null?s.baseY:groundBaseAt(s.x));
      var bob=Math.sin(tNow*0.005+s.x)*4;
      ctx.fillStyle='rgba(60,40,10,.22)';
      ctx.beginPath(); ctx.ellipse(sx,sby+5,17,4.5,0,0,6.29); ctx.fill();
      ctx.save();
      ctx.shadowColor='rgba(255,120,150,.95)'; ctx.shadowBlur=12+Math.sin(tNow*0.006)*4;
      var him=IMG['heart'];
      if(him&&him.naturalWidth){
        ctx.imageSmoothingEnabled=false;
        var cy=Math.round(sby-30+bob);
        ctx.drawImage(him,Math.round(sx-him.naturalWidth/2),cy-Math.round(him.naturalHeight/2),him.naturalWidth,him.naturalHeight);
      }
      ctx.restore();
    });
  }
  function drawGoal(){
    var ax=GOAL_X+30, gy=groundBaseAt(ax);
    var sx=ax-cam.x;
    if(sx>-420&&sx<VW+420){
      ctx.fillStyle='rgba(60,40,10,.2)';
      ctx.beginPath(); ctx.ellipse(sx,gy+6,120,9,0,0,6.29); ctx.fill();
      drawSpriteNat('gate',sx,gy+4,false,1);
    }
  }
  function drawPlayer(){
    var pcx=player.x+player.w/2-cam.x, pBottom=player.y+player.h;
    var wcx=player.x+player.w/2;
    var baseY;
    if(player.standing==='ground') baseY=groundTopAt(wcx);
    else if(player.standing) baseY=player.standing.y;
    else baseY=groundTopAt(wcx);
    if(isFinite(baseY)){
      var hgt=Math.max(0,baseY-(player.y+player.h));
      var shS=Math.max(0.45,1-hgt/620);
      ctx.fillStyle='rgba(46,30,8,'+(0.38*shS)+')';
      ctx.beginPath(); ctx.ellipse(pcx,baseY+3,26*shS+6,5*shS+1.5,0,0,6.29); ctx.fill();
    }
    var name, lift=0;
    if(state==='goal'||state==='clear'){ name='azuki-belly'; }
    else if(barkSys.anim>0){ name='azuki-bark'; }
    else if(!player.grounded){ name=player.vy<60?'azuki-jump':'azuki-fall'; }
    else if(Math.abs(player.vx)>20){
      var RUN_SEQ=['azuki-run-ext','azuki-run-mid','azuki-run-gat','azuki-run-mid'];
      var LIFT=[-3,0,-4,0];
      var rf=Math.floor(runTime)%4;
      name=RUN_SEQ[rf]; lift=LIFT[rf];
    }
    else { name='azuki-idle'; }
    var alpha=AZUKI.damageBlinkAlpha(dmgState);
    drawSpriteNat(name,pcx,pBottom+lift+2,player.face<0,alpha);
  }
  function draw(){
    drawBackground();
    ctx.save();
    ctx.translate(0,-cam.y);
    drawGround();
    drawPlatforms();
    drawProps();
    drawGoal();
    moles.forEach(AZUKI.drawMole);
    drawBubbles();
    drawMacarons();
    drawPickups();
    drawPlayer();
    AZUKI.drawFx();
    ctx.restore();
  }

  /* ---------- メインループ ---------- */
  var lastT=0;
  function frame(ts){
    requestAnimationFrame(frame);
    if(!ACTIVE){ lastT=0; return; }
    tNow=ts;
    var now=ts/1000; if(!lastT) lastT=now;
    var dt=Math.min(0.033,now-lastT); lastT=now;
    animTime+=dt;
    if(state==='play') update(dt);
    else if(state==='goal') goalUpdate(dt);
    else if(state==='title'||state==='clear'||state==='over'){ updateFx(dt); }
    draw();
  }
  api.showTitle=showTitle;
  api.stopBGM=stopBGM;
  api.startGame=startGame;
  api.isImgReady=function(){ return imgGate.isReady(); };
  api.sync=function(){ AZUKI._setCur(CTX); IN.syncControlMode(); };
  resetLevel();
  IN.setControlMode(IN.controlMode,false);
  requestAnimationFrame(frame);
}
return {
  activate:function(view){
    if(!INITED){ init(view); INITED=true; }
    ACTIVE=true; api.sync(); api.showTitle();
  },
  deactivate:function(){
    ACTIVE=false;
    if(INITED) api.stopBGM();
  },
  isReady:function(){ return INITED&&!!api.isImgReady&&api.isImgReady(); },
  start:function(){ if(INITED) api.startGame(); }
};
})());
