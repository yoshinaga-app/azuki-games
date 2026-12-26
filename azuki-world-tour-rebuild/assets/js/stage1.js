"use strict";
/* ================================================================
   あずきの世界一周 ステージ1（日本）作り直し
   単体試作（ステージ1作り直し試作）のコードと数値をそのまま移植。
   共通の仕組み（入力・音の基盤・演出・モグラ描画など）は
   assets/js/common.js 側にあり、ここにはステージ1固有の
   地形・配置・背景・BGM・進行だけを持つ。
   ================================================================ */
AZUKI.registerStage(1,(function(){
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
        <div class="lives hud-panel"><span class="lbl">LIFE</span><span id="hearts"><span class="heart">♥</span><span class="heart off">♥</span><span class="heart off">♥</span></span></div>
        <div class="scorebox hud-panel">
          <span class="score-item"><img src="assets/stage1/bone.png" alt=""><span id="boneVal">0 / 100</span></span>
          <span class="score-item"><span class="cap">TIME</span><span id="timeVal">0:00</span></span>
        </div>
        <div class="hud-right">
          <div class="stage-tag hud-panel">STAGE 1 · JAPAN</div>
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
        <div class="lead">鳥居に たどり着いた！</div>
        <img class="result-belly" src="assets/common/azuki-belly.png" alt="へそ天ポーズのあずき">
        <div class="rank-lbl">RANK</div>
        <div class="rank" id="rankVal">S</div>
        <div class="stats">
          <span><img src="assets/stage1/bone.png" alt="">骨クッキー</span><span class="v" id="stBone">0 / 100</span>
          <span><img src="assets/common/mole-gold.png" alt="">金モグラ</span><span class="v" id="stGold">―</span>
          <span><img src="assets/common/mole.png" alt="">モグラ発見</span><span class="v" id="stMole">0 / 5</span>
        </div>
        <div class="btn-col">
          <button class="sub-btn" id="againBtn">もう一度遊ぶ</button>
          <button class="sub-btn" id="toTitleBtn">ステージ選択へ</button>
        </div>
      </div>
    </div>

    <div class="screen hidden" id="pauseScreen">
      <div class="panel">
        <h2>ひとやすみ</h2>
        <div class="lead">田んぼの風の音に耳をすませて…</div>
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

  /* 動き・操作は前作「あずきの大冒険」の確定値をそのまま移植 */
  var VW=960, VH=540, GROUND_Y=462, WORLD_W=17600, GOAL_X=17160;
  var RIVER_X0=6900, RIVER_X1=7900; /* 川＋木の橋の区間 */
  var cv=el('cv'), ctx=cv.getContext('2d');
  var stageEl=document.getElementById('stage');

  function fitStage(){ AZUKI.fitScreen(el('rotateHint')); }
  window.addEventListener('resize',fitStage); fitStage();

  /* ---------- 画像（読み込み・完了判定は共通の仕組み） ---------- */
  var IMG_FILES={
    'bg':'assets/stage1/bg-stage1.webp',
    'azuki-idle':'assets/common/azuki-idle.png','azuki-jump':'assets/common/azuki-jump.png',
    'azuki-fall':'assets/common/azuki-fall.png','azuki-bark':'assets/common/azuki-bark.png',
    'azuki-run-ext':'assets/common/azuki-run-ext.png','azuki-run-mid':'assets/common/azuki-run-mid.png',
    'azuki-run-gat':'assets/common/azuki-run-gat.png',
    'azuki-belly':'assets/common/azuki-belly.png',
    'mole':'assets/common/mole.png','mole-gold':'assets/common/mole-gold.png',
    'bone':'assets/stage1/bone.png','bone-gold':'assets/stage1/bone-gold.png',
    'torii':'assets/stage1/torii.png','heart':'assets/common/heart.png'
  };
  var imgGate=AZUKI.loadStageImages(IMG_FILES);
  var IMG=imgGate.IMG;
  /* 読み込みの進捗は画面に出さない。完了判定は imgGate.isReady が行い、
     シェル側の共通「よみこみ中…」画面から自動でゲームが始まる */

  /* ---------- 音（共通キット。BGMの曲データはステージ固有） ---------- */
  var AU=AZUKI.createAudioKit();
  var initAudio=AU.initAudio;
  var sfxJump=AU.sfxJump, sfxBark=AU.sfxBark, sfxCollect=AU.sfxCollect,
      sfxFriend=AU.sfxFriend, sfxSurprise=AU.sfxSurprise, sfxFanfare=AU.sfxFanfare;
  /* BGM：都節音階（D F G A C）の穏やかなループ。曲データはステージ固有、
     再生の仕組みは共通プレイヤー（AZUKI.createBgmPlayer） */
  var BGM_MELODY=[69,0,67,0,62,0,65,67, 69,0,72,0,74,0,72,69,
                  67,0,65,0,62,0,0,0, 67,0,69,72, 74,0,69,0];
  var BGM_BASS=[50,50,55,57];
  var bgmPlayer=AZUKI.createBgmPlayer(AU,{melody:BGM_MELODY,bass:BGM_BASS,stepDur:0.42,stepsPerTick:4,bassEvery:8});
  function startBGM(){ bgmPlayer.start(); }
  function stopBGM(){ bgmPlayer.stop(); }

  /* ---------- 状態 ---------- */
  var state='title'; /* title | play | pause | clear */
  var player=null, cam={x:0,y:0};
  var fastFall=false;
  var runTime=0, lastRunFrame=-1;
  var playTime=0, clearWait=0;
  var particles=[], popups=[], barkPops=[];
  /* 吠え・物理・ライフ・無敵は共通の土台の状態オブジェクトで管理する */
  var barkSys=AZUKI.createBarkSystem();
  var rings=barkSys.rings;
  var physState={player:null, coyote:0, jumpBuffer:0};
  var livesState={lives:AZUKI.LIFE.START};
  var dmgState=AZUKI.createDamageState();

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
    enterAction:function(){ if(state==='title'&&imgGate.isReady()) startGame(); else if(state==='clear') startGame(); }
  });
  IN.install();

  var CTX={view:view, ctx:ctx, IMG:IMG, cam:cam, particles:particles, popups:popups, barkPops:barkPops,
           getRings:function(){ return rings; }, worldTransform:false};
  AZUKI._setCur(CTX);

  /* ---------- ステージ1の構成 ---------- */
  var platforms=[], bones=[], moles=[], pickups=[];
  var TOTAL_BONES=0, TOTAL_GOLD=0, TOTAL_MOLES=0, boneCount=0, goldCount=0, goldGot=false, moleCount=0, goldMoleGot=false;
  var PLATS=[ {x:9950,y:330,w:400}, {x:10450,y:292,w:400}, {x:10950,y:330,w:400}, /* 上の道の浮き足場3枚（二択） */
    /* 追加足場区間：段差は全て90px・足場どうしの水平間隔は130〜160px（ジャンプ到達範囲内） */
    {x:3460,y:372,w:240}, {x:3830,y:282,w:240}, {x:4230,y:192,w:240},   /* 区間1 田んぼ：登り階段3枚 */
    {x:6230,y:372,w:240}, {x:6630,y:282,w:240},                          /* 区間2 川の手前：低→高2枚 */
    {x:11460,y:372,w:240}, {x:11840,y:282,w:240}, {x:12220,y:192,w:240}, {x:12600,y:282,w:240}, /* 区間3 二択の後：登って下りる階段4枚（指定の9600〜10800は既存の二択足場・看板と重なるため、二択直後へずらして配置） */
    {x:14500,y:372,w:240}, {x:14880,y:282,w:240}, {x:15260,y:192,w:240}, /* 区間4：登り階段3枚 */
    {x:15920,y:372,w:220}, {x:16300,y:282,w:220} ];                      /* 区間5 ゴール手前：小さい跳び場2枚 */

  function buildLevel(){
    platforms=[{x:-200,y:GROUND_Y,w:WORLD_W+400,ground:true}];
    PLATS.forEach(function(p){ platforms.push({x:p.x,y:p.y,w:p.w,ground:false}); });

    bones=[];
    function row(x0,n,gap){ for(var i=0;i<n;i++) bones.push({x:x0+i*gap,y:GROUND_Y-44,taken:false,gold:false,ph:Math.random()*6.28}); }
    function arc(x0,n,gap,peak){ for(var i=0;i<n;i++){ var t=(n===1)?0.5:i/(n-1);
      bones.push({x:x0+i*gap,y:(GROUND_Y-44)-Math.sin(Math.PI*t)*peak,taken:false,gold:false,ph:Math.random()*6.28}); } }
    row(700,4,80);   arc(1500,4,80,120); row(2400,3,80);  arc(3200,4,80,120);
    row(4000,3,80);  row(4800,3,80);     arc(5500,4,80,120); row(6300,2,80); arc(6750,4,80,120);
    [7150,7400,7650].forEach(function(x){ bones.push({x:x,y:GROUND_Y-44,taken:false,gold:false,ph:Math.random()*6.28}); }); /* 橋の上 */
    row(8100,4,80);  arc(8650,4,76,120); row(9450,4,80);
    row(10060,3,80); row(10850,2,80);    /* 二択：地面の道 */
    [[10030,PLATS[0].y-42],[10190,PLATS[0].y-42],[10530,PLATS[1].y-42],[10690,PLATS[1].y-42]].forEach(function(pt){
      bones.push({x:pt[0],y:pt[1],taken:false,gold:false,ph:Math.random()*6.28}); }); /* 二択：上の道 */
    row(12100,3,80); arc(13400,4,80,120);
    row(14650,3,80); row(16700,3,80);    /* 区間4の足場の下（地面の道）と、ゴール手前の地面 */
    bones.push({x:11230,y:PLATS[2].y-42,taken:false,gold:false,ph:0}); /* 通常の骨クッキー（上の道） */
    /* 追加足場区間の骨：各足場の上に置く（yは既存の上の道と同じ PLATS.y-42）。総数は下の TOTAL_BONES 集計に自動で含まれる */
    function platBones(pi,offs){ offs.forEach(function(o){ bones.push({x:PLATS[pi].x+o,y:PLATS[pi].y-42,taken:false,gold:false,ph:Math.random()*6.28}); }); }
    platBones(3,[50,170]); platBones(4,[50,170]); platBones(5,[50]);       /* 区間1：5個（PLATS[5]の右側の骨はハートと被るため置かない） */
    platBones(6,[50,170]); platBones(7,[50,170]);                           /* 区間2：各2個＝4個 */
    platBones(8,[120]); platBones(9,[50,170]); platBones(10,[50,170]); platBones(11,[120]); /* 区間3：上段中心に計6個 */
    platBones(12,[50,170]); platBones(13,[50,170]); platBones(14,[50,170]); /* 区間4：各2個＝6個 */
    platBones(15,[45,155]); platBones(16,[45,155]);                          /* 区間5：各2個＝4個 */

    moles=[
      {x:1800, baseY:GROUND_Y, period:4.6, off:0.0, gold:false, found:false, up:0},
      {x:4200, baseY:GROUND_Y, period:5.2, off:1.3, gold:false, found:false, up:0},
      {x:6600, baseY:GROUND_Y, period:4.4, off:2.1, gold:false, found:false, up:0},
      {x:12500,baseY:GROUND_Y, period:5.0, off:0.7, gold:false, found:false, up:0},
      {x:15200,baseY:GROUND_Y, period:4.8, off:1.9, gold:false, found:false, up:0},
      {x:11030,baseY:PLATS[2].y, period:5.4, off:0.4, gold:true,  found:false, up:0} /* 金のモグラ（上の道） */
    ];
    /* 金モグラは隠しキャラ：最初は隠れていて看板も出ず、近づいても顔を出さない。
       その場所の近くで吠えると初めて顔を出す（revealed）。通常モグラは従来通り */
    moles.forEach(function(m){ m.revealed=!m.gold; m.revealCd=0; });
    /* 総数は「配置分＋モグラの落下分（通常5＋金1）」を含めた数にする */
    TOTAL_BONES=bones.length+moles.length;
    TOTAL_GOLD=bones.filter(function(b){ return b.gold; }).length+moles.filter(function(m){ return m.gold; }).length;
    TOTAL_MOLES=moles.filter(function(m){ return !m.gold; }).length;
    /* ハートは2つ：二択の上の道の最後の足場（PLATS[2]）の右端付近と、
       2匹目のモグラ（x=4200）付近で3枚連続で高く登る区間（区間1）の最後＝最も右で
       最も高い足場（PLATS[5]、x=4230）の右端付近に、足場の上に置く。
       触れるとライフ回復。満タンでも触れたら取った扱いで消える（回復はしない） */
    pickups=[
      {x:PLATS[2].x+PLATS[2].w-40, baseY:PLATS[2].y, taken:false},
      {x:PLATS[5].x+PLATS[5].w-40, baseY:PLATS[5].y, taken:false}
    ];
  }

  function resetLevel(){
    player={x:140,y:GROUND_Y-40,w:62,h:40,vx:0,vy:0,face:1,grounded:true,standing:null};
    physState.player=player;
    cam.x=0; particles.length=0; popups.length=0; rings.length=0; barkPops.length=0;
    IN.jumpBuffer=0; physState.coyote=0; physState.jumpBuffer=0; barkSys.cd=0; barkSys.anim=0; runTime=0; lastRunFrame=-1;
    playTime=0; boneCount=0; goldCount=0; goldGot=false; moleCount=0; goldMoleGot=false;
    livesState.lives=AZUKI.LIFE.START;
    AZUKI.resetDamage(dmgState);
    AU.state.collectCombo=0; AU.state.collectComboT=0; clearWait=0;
    buildLevel(); updateHUD();
  }
  function updateHUD(){
    el('boneVal').textContent=boneCount+' / '+TOTAL_BONES;
    el('timeVal').textContent=fmtTime(playTime);
    el('hearts').innerHTML=AZUKI.renderHeartsHTML(livesState.lives, AZUKI.LIFE.MAX);
  }

  /* ---------- ワン！（仕組み本体は共通の土台：AZUKI.createBarkSystem） ---------- */
  function doBark(){
    if(state!=='play'||!player) return;
    barkSys.tryBark(player, sfxBark);
  }
  /* 吠えの輪がモグラに当たった時：引っ込んで、必ず骨クッキーを1個その場に落とす */
  function hitMole(m){
    if(m.found) return;
    m.found=true; sfxSurprise();
    bones.push({x:m.x,y:m.baseY-AZUKI.MOLE.DROP_Y_OFF,taken:false,gold:m.gold,ph:Math.random()*6.28,dropped:true});
    if(m.gold){ goldMoleGot=true; popup(m.x,m.baseY-120,AZUKI.TEXT.GOLD_MOLE,'#ffd76a'); }
    else { moleCount++; popup(m.x,m.baseY-120,AZUKI.TEXT.FOUND,'#ffe9b8'); }
    burst(m.x,m.baseY-60,14,'#ffd76a',150);
  }
  /* 波紋がモグラに触れた時のステージ1固有の判断：隠れている金モグラは
     吠えが届くと初めて顔を出す（この輪では骨は落とさない） */
  function onBarkTouch(m){
    if(!m.revealed){
      m.revealed=true; m.revealCd=0.6; sfxSurprise();
      popup(m.x,m.baseY-120,AZUKI.TEXT.SURPRISE,'#ffd76a');
      burst(m.x,m.baseY-60,10,'#ffd76a',120);
      return;
    }
    if(m.revealCd>0||m.up<0.3) return;
    hitMole(m);
  }

  /* ---------- ゲームの流れ ---------- */
  function startGame(){
    initAudio(); resetLevel();
    state='play';
    el('resultScreen').classList.add('hidden');
    el('pauseScreen').classList.add('hidden');
    el('hud').classList.add('on');
    IN.setControlsVisible(true);
    startBGM(); IN.showSwipeHints();
  }
  /* 待機状態へ戻すだけ（表示するタイトル画面は無い。開始はシェル側の
     自動開始、離脱は backToSelect が担う） */
  function showTitle(){
    state='title'; stopBGM(); resetLevel(); IN.clearAllInput();
    el('resultScreen').classList.add('hidden');
    el('pauseScreen').classList.add('hidden');
    el('hud').classList.remove('on');
    IN.setControlsVisible(false);
  }
  /* 戻り先はタイトル画面ではなく、統合版のステージ選択画面へ直接 */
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
    burst(GOAL_X+30,GROUND_Y-160,26,'#ffd76a',240);
    burst(GOAL_X+30,GROUND_Y-160,18,'#ff8fab',200);
  }
  function showResult(){
    state='clear';
    el('toast').classList.remove('show');
    /* 結果画面は共通の4項目（収集物／金モグラ／モグラ発見／ランク）だけを
       共通部品で埋める。ランク計算も共通の式・基準 */
    AZUKI.fillResult(el,{collect:boneCount,total:TOTAL_BONES,
      goldMoles:goldCount,goldTotal:TOTAL_GOLD,moles:moleCount,moleTotal:TOTAL_MOLES});
    el('resultScreen').classList.remove('hidden');
  }
  el('againBtn').addEventListener('click',function(){ startGame(); });
  el('toTitleBtn').addEventListener('click',function(){ backToSelect(); });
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
  /* 物理処理そのものは共通の土台（AZUKI.stepPhysics）。ここはステージ1の
     演出（走り dust）とカメラ追従をつなぐ薄いラッパー */
  function stepPhysics(dt,move){
    physState.player=player;
    physState.jumpBuffer=IN.jumpBuffer;
    var ff=fastFall||IN.swipeFastFall;
    if(player.grounded){ IN.swipeFastFall=false; ff=fastFall; }
    AZUKI.stepPhysics(physState, dt, {
      move:move, fastFall:ff, platforms:platforms, worldW:WORLD_W,
      onJump:function(p){ sfxJump(); burst(p.x+31,p.y+p.h,7,'#e8dcc0',80); },
      onLand:function(p,pl){ burst(p.x+31,pl.y,6,'#e8dcc0',70); }
    });
    IN.jumpBuffer=physState.jumpBuffer;
    if(player.grounded&&Math.abs(player.vx)>30){
      runTime+=dt*Math.abs(player.vx)/29;
      var rf=Math.floor(runTime)%4;
      if(rf!==lastRunFrame){
        lastRunFrame=rf;
        if((rf===1||rf===3)&&Math.abs(player.vx)>200)
          burst(player.x+31-player.face*26,player.y+player.h-2,4,'#d9c9a3',60);
      }
    } else lastRunFrame=-1;
    AZUKI.followCameraX(cam, player, dt, WORLD_W, VW);
  }
  function updateFx(dt){
    AZUKI.updateFxCore(dt);
    /* 吠えの波紋の更新・モグラへの円形判定は共通の土台。
       金モグラの出現判断だけステージ1固有（onBarkTouch） */
    barkSys.update(dt, moles, {onTouch:onBarkTouch});
    /* モグラは近づくと顔を出し、離れると引っ込む（共通の仕組み）。
       ただし隠れている金モグラ（revealed=false）は近づいても出てこない */
    AZUKI.updateMoles(moles, player, dt);
  }
  function update(dt){
    playTime+=dt;
    IN.jumpBuffer=Math.max(0,IN.jumpBuffer-dt); physState.coyote=Math.max(0,physState.coyote-dt);
    AZUKI.updateDamage(dmgState, dt);
    AU.state.collectComboT-=dt; if(AU.state.collectComboT<=0) AU.state.collectCombo=0;
    fastFall=IN.keys.down&&!player.grounded;
    var move=((IN.keys.right||IN.swipeDir>0)?1:0)-((IN.keys.left||IN.swipeDir<0)?1:0);
    stepPhysics(dt,move);
    updateFx(dt);
    var pcx=player.x+player.w/2, pcy=player.y+player.h/2;
    /* 収集物の取得判定は共通の仕組み。数え方と演出はステージ側 */
    AZUKI.checkCollectibles(bones, pcx, pcy, 54, function(b){
      sfxCollect(); boneCount++;
      if(b.gold){ goldCount++; goldGot=true; popup(b.x,b.y-44,AZUKI.TEXT.GOLD,'#ffd76a'); burst(b.x,b.y,18,'#ffd76a',170); }
      else { AU.state.collectCombo++; AU.state.collectComboT=1.2; burst(b.x,b.y,8,'#ffe9b8',110); }
      updateHUD();
    });
    /* 足場の上のハート：取得は共通仕様（AZUKI.collectHeart）。
       満タンでも触れたら取った扱いで消える（回復はしない）。
       取得音は満タンでも鳴らす（共通仕様）。回復した時だけ
       ポップアップ・ハート粒子を出す。
       判定・ポップアップ・ハート粒子は、その足場の上面（s.baseY）を基準にする */
    pickups.forEach(function(s){
      if(s.taken) return;
      var sby=(s.baseY!=null?s.baseY:GROUND_Y);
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
    if(Math.random()<dt*3) burst(GOAL_X+30,GROUND_Y-190,8,'#ffd76a',170);
    if(clearWait<=0) showResult();
  }

  /* ---------- 描画 ---------- */
  var tNow=0;
  /* ---------- タイルパターン（地面・足場の質感） ----------
     小さいタイルをオフスクリーンCanvasにプログラム描画し、createPatternで敷き詰める。
     タイル内の斑点・粒は左右端でつながるよう ±タイル幅の位置にも描き、継ぎ目を見せない。
     乱数は固定シードで生成するので、タイルの見た目は毎回同じになる。 */
  var GTW=384, GTH=81;   /* 地面タイル：幅384 × 高さ81（=地面の描画高さ。草21＋土60） */
  var PTW=128, PTH=30;   /* 足場タイル：幅128 × 高さ30（=足場の高さ） */
  var WTW=192, WTH=80;   /* 川タイル：幅192 × 高さ80（=川の描画高さ） */
  var BTW=92, BTH=16;    /* 橋タイル：幅92（=板2枚分。板ピッチ46×2）× 高さ16（=板の高さ） */
  var groundPat=null, platPat=null, waterPat=null, woodPat=null;
  function makeGroundTile(){
    var c=document.createElement('canvas'); c.width=GTW; c.height=GTH;
    var t=c.getContext('2d');
    /* 土の層（下地グラデーション） */
    var sg=t.createLinearGradient(0,18,0,GTH);
    sg.addColorStop(0,'#9c6c3c'); sg.addColorStop(0.45,'#8a5a33'); sg.addColorStop(1,'#6e4525');
    t.fillStyle=sg; t.fillRect(0,0,GTW,GTH);
    /* 草の層（上部21px） */
    var gg=t.createLinearGradient(0,0,0,21);
    gg.addColorStop(0,'#95d571'); gg.addColorStop(0.65,'#6fb350'); gg.addColorStop(1,'#57a047');
    t.fillStyle=gg; t.fillRect(0,0,GTW,21);
    var R=tileRng(20261225), i, ox, x, y, r;
    /* 草の濃淡ムラ：小さな楕円を敷く（左右端は反対側にも描いて継ぎ目を消す） */
    var gcols=['rgba(76,138,60,','rgba(168,220,127,','rgba(190,228,140,','rgba(87,160,71,'];
    for(i=0;i<120;i++){
      x=R()*GTW; y=R()*19; r=2+R()*6.5;
      t.fillStyle=gcols[Math.floor(R()*gcols.length)]+(0.10+R()*0.20).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.55,0,0,6.29); t.fill(); }
    }
    /* 草の中の細い穂先 */
    for(i=0;i<44;i++){
      x=R()*GTW; y=5+R()*13; var gh=3+R()*5, gt=(R()-0.5)*3;
      t.strokeStyle='rgba(43,105,38,'+(0.15+R()*0.25).toFixed(3)+')'; t.lineWidth=1.4;
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.moveTo(x+ox*GTW,y+gh); t.lineTo(x+ox*GTW+gt,y); t.stroke(); }
    }
    /* 土の大きな濃淡の染み */
    for(i=0;i<26;i++){
      x=R()*GTW; y=27+R()*48; r=14+R()*32;
      t.fillStyle=(R()>0.5?'rgba(255,214,150,':'rgba(30,16,4,')+(0.04+R()*0.06).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.28,0,0,6.29); t.fill(); }
    }
    /* 土の地層っぽい波線（1タイルに整数周期入れるので左右端がつながる） */
    [42,64].forEach(function(by,li){
      t.strokeStyle=li?'rgba(255,220,170,.10)':'rgba(60,35,12,.14)'; t.lineWidth=3; t.beginPath();
      for(var wx2=0;wx2<=GTW;wx2+=16){ var wy2=by+Math.sin(wx2/GTW*6.283*2+li*2.1)*2.2;
        if(wx2===0) t.moveTo(wx2,wy2); else t.lineTo(wx2,wy2); }
      t.stroke();
    });
    /* 土の粒・斑点 */
    var scols=['rgba(93,58,30,','rgba(122,78,42,','rgba(185,138,86,','rgba(201,160,106,'];
    for(i=0;i<300;i++){
      x=R()*GTW; y=24+R()*(GTH-27); r=0.7+R()*1.6;
      t.fillStyle=scols[Math.floor(R()*scols.length)]+(0.18+R()*0.24).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*GTW,y,r,0,6.29); t.fill(); }
    }
    /* 土の中の小石 */
    for(i=0;i<10;i++){
      x=R()*GTW; y=32+R()*40; r=3.5+R()*4;
      for(ox=-1;ox<=1;ox++){
        t.fillStyle='rgba(70,48,24,.4)'; t.beginPath(); t.ellipse(x+ox*GTW,y+1.6,r,r*0.5,0,0,6.29); t.fill();
        t.fillStyle='#b8a88f'; t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.55,0,0,6.29); t.fill();
        t.fillStyle='rgba(255,250,235,.5)'; t.beginPath(); t.ellipse(x+ox*GTW-r*0.3,y-r*0.2,r*0.4,r*0.2,0,0,6.29); t.fill();
      }
    }
    /* 草と土の境界の影 */
    var bg2=t.createLinearGradient(0,19,0,27);
    bg2.addColorStop(0,'rgba(50,30,8,.28)'); bg2.addColorStop(1,'rgba(50,30,8,0)');
    t.fillStyle=bg2; t.fillRect(0,19,GTW,8);
    return c;
  }
  function makePlatTile(){
    var c=document.createElement('canvas'); c.width=PTW; c.height=PTH;
    var t=c.getContext('2d');
    /* 帯の描き分け：上面は明るい砂色、本体は砂色、下縁は土色 */
    t.fillStyle='#ecd3a0'; t.fillRect(0,0,PTW,13);
    t.fillStyle='#d9b77c'; t.fillRect(0,13,PTW,13);
    t.fillStyle='#8a6b42'; t.fillRect(0,26,PTW,4);
    var og=t.createLinearGradient(0,0,0,PTH);
    og.addColorStop(0,'rgba(255,255,255,.07)'); og.addColorStop(1,'rgba(60,35,5,.07)');
    t.fillStyle=og; t.fillRect(0,0,PTW,PTH);
    var R=tileRng(987654), i, ox, x, y, r;
    /* 石っぽい濃淡のムラ */
    var pcols=['rgba(178,140,82,','rgba(244,226,178,','rgba(194,160,97,'];
    for(i=0;i<42;i++){
      x=R()*PTW; y=1+R()*24; r=6+R()*13;
      t.fillStyle=pcols[Math.floor(R()*pcols.length)]+(0.12+R()*0.15).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*PTW,y,r,r*0.34,0,0,6.29); t.fill(); }
    }
    /* 細かい粒 */
    for(i=0;i<130;i++){
      x=R()*PTW; y=R()*25; r=0.6+R()*1.1;
      t.fillStyle=(R()>0.5?'rgba(138,107,66,':'rgba(255,246,220,')+(0.15+R()*0.2).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*PTW,y,r,0,6.29); t.fill(); }
    }
    /* 石の継ぎ目（縦の淡い線。x=0の線は右端にも描かれてつながる） */
    t.strokeStyle='rgba(138,107,66,.22)'; t.lineWidth=2;
    [0,64].forEach(function(sx2){ t.beginPath(); t.moveTo(sx2,14); t.lineTo(sx2,25); t.stroke();
      t.beginPath(); t.moveTo(sx2+PTW,14); t.lineTo(sx2+PTW,25); t.stroke(); });
    /* ステッチの目：本体に×印の縫い目を等間隔に */
    t.strokeStyle='rgba(138,107,66,.42)'; t.lineWidth=1.6;
    for(x=16;x<PTW;x+=32){
      t.beginPath();
      t.moveTo(x-3,17); t.lineTo(x+3,23); t.moveTo(x+3,17); t.lineTo(x-3,23);
      t.stroke();
    }
    /* 上面の小さな縫い穴（上面ステッチ点線の下地） */
    t.fillStyle='rgba(138,107,66,.20)';
    for(x=8;x<PTW;x+=16){ t.beginPath(); t.arc(x,10.5,1.1,0,6.29); t.fill(); }
    /* 下縁のハイライト */
    t.fillStyle='rgba(255,240,200,.18)'; t.fillRect(0,26,PTW,1);
    return c;
  }
  function makeWaterTile(){
    var c=document.createElement('canvas'); c.width=WTW; c.height=WTH;
    var t=c.getContext('2d');
    /* 水の下地グラデーション（従来の川と同じ色の流れ：浅い→深い） */
    var wg=t.createLinearGradient(0,0,0,WTH);
    wg.addColorStop(0,'#8fd0e8'); wg.addColorStop(0.4,'#5daed6'); wg.addColorStop(1,'#3d84ad');
    t.fillStyle=wg; t.fillRect(0,0,WTW,WTH);
    var R=tileRng(1357911), i, ox, x, y, r;
    /* 水色の濃淡ムラ：横に長い楕円を敷く（左右端は反対側にも描いて継ぎ目を消す） */
    var wcols=['rgba(38,110,150,','rgba(120,190,225,','rgba(70,150,195,','rgba(160,215,240,'];
    for(i=0;i<46;i++){
      x=R()*WTW; y=5+R()*(WTH-10); r=8+R()*22;
      t.fillStyle=wcols[Math.floor(R()*wcols.length)]+(0.05+R()*0.08).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*WTW,y,r,r*0.30,0,0,6.29); t.fill(); }
    }
    /* 流れの波線：1タイルに整数周期入れるので左右端がつながる */
    [13,29,46,62].forEach(function(by,li){
      t.strokeStyle=(li%2===0)?'rgba(255,255,255,.15)':'rgba(30,95,135,.17)';
      t.lineWidth=2; t.beginPath();
      for(var wx2=0;wx2<=WTW;wx2+=12){ var wy2=by+Math.sin(wx2/WTW*6.283*2+li*1.9)*1.8;
        if(wx2===0) t.moveTo(wx2,wy2); else t.lineTo(wx2,wy2); }
      t.stroke();
    });
    /* 明るい波のハイライト（短い曲線を決定的な位置に） */
    t.strokeStyle='rgba(255,255,255,.26)'; t.lineWidth=1.8;
    for(i=0;i<9;i++){
      x=R()*WTW; y=6+R()*(WTH-12); var wl=12+R()*14;
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.moveTo(x+ox*WTW,y);
        t.quadraticCurveTo(x+ox*WTW+wl*0.5,y-2.6,x+ox*WTW+wl,y); t.stroke(); }
    }
    /* 光の反射の粒 */
    for(i=0;i<90;i++){
      x=R()*WTW; y=2+R()*(WTH-4); r=0.6+R()*1.3;
      t.fillStyle='rgba(255,255,255,'+(0.12+R()*0.25).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*WTW,y,r,0,6.29); t.fill(); }
    }
    /* 反射の短い線 */
    t.strokeStyle='rgba(255,255,255,.20)'; t.lineWidth=1.6;
    for(i=0;i<16;i++){
      x=R()*WTW; y=3+R()*(WTH-6); var ln=5+R()*9;
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.moveTo(x+ox*WTW,y); t.lineTo(x+ox*WTW+ln,y); t.stroke(); }
    }
    /* 深みのある青の粒（少なめ） */
    for(i=0;i<40;i++){
      x=R()*WTW; y=2+R()*(WTH-4); r=0.6+R()*1.2;
      t.fillStyle='rgba(24,80,115,'+(0.08+R()*0.10).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*WTW,y,r,0,6.29); t.fill(); }
    }
    return c;
  }
  function makeWoodTile(){
    var c=document.createElement('canvas'); c.width=BTW; c.height=BTH;
    var t=c.getContext('2d');
    /* 板の下地（従来の板色 #b0824f を土台に、上下の陰影だけ足す） */
    var bg=t.createLinearGradient(0,0,0,BTH);
    bg.addColorStop(0,'#c49a63'); bg.addColorStop(0.55,'#b0824f'); bg.addColorStop(1,'#96693a');
    t.fillStyle=bg; t.fillRect(0,0,BTW,BTH);
    /* 板ごとの色味の差：左の板はわずかに明るく、右の板はわずかに濃く */
    t.fillStyle='rgba(255,230,180,.07)'; t.fillRect(0,0,46,BTH);
    t.fillStyle='rgba(90,58,26,.10)'; t.fillRect(46,0,46,BTH);
    var R=tileRng(246810), i, x;
    /* 木目：横の細い波線（1タイルに整数周期入れるので左右端がつながる） */
    [3.5,7,10.5,13.5].forEach(function(by,li){
      t.strokeStyle=(li===1)?'rgba(235,200,145,.22)':'rgba(122,84,40,.30)';
      t.lineWidth=1.1; t.beginPath();
      for(x=0;x<=BTW;x+=8){ var wy=by+Math.sin(x/BTW*6.283+li*2.3)*0.7;
        if(x===0) t.moveTo(x,wy); else t.lineTo(x,wy); }
      t.stroke();
    });
    /* 木目の細い線（決定的な位置に数本） */
    t.strokeStyle='rgba(122,84,40,.20)'; t.lineWidth=0.9;
    for(i=0;i<5;i++){
      var gy2=2+R()*12, gx=R()*30, gl=18+R()*26;
      t.beginPath(); t.moveTo(gx,gy2); t.lineTo(gx+gl,gy2+(R()-0.5)*1.6); t.stroke();
    }
    /* 節：左の板に大きめ1つ、右の板に小さめ1つ（同心の楕円） */
    function knot(kx,ky,kr){
      t.fillStyle='rgba(110,70,32,.45)'; t.beginPath(); t.ellipse(kx,ky,kr,kr*0.62,0,0,6.29); t.fill();
      t.fillStyle='rgba(84,50,20,.55)'; t.beginPath(); t.ellipse(kx,ky,kr*0.62,kr*0.4,0,0,6.29); t.fill();
      t.fillStyle='#5d3a1a'; t.beginPath(); t.ellipse(kx,ky,kr*0.3,kr*0.22,0,0,6.29); t.fill();
    }
    knot(24,8,4.6); knot(76,5,2.3);
    /* 板同士の継ぎ目：x=0・46（右端92にも描いてつなげる） */
    t.strokeStyle='rgba(80,52,22,.60)'; t.lineWidth=2;
    [0,46,92].forEach(function(sx2){ t.beginPath(); t.moveTo(sx2,0); t.lineTo(sx2,BTH); t.stroke(); });
    t.strokeStyle='rgba(255,225,170,.16)'; t.lineWidth=1;
    [2,48].forEach(function(sx2){ t.beginPath(); t.moveTo(sx2,0); t.lineTo(sx2,BTH); t.stroke(); });
    /* 釘の点：各板に2つ（従来の釘位置＝板の左から8・34、下から見て中央 y=8） */
    [8,34,54,80].forEach(function(nx){
      t.fillStyle='rgba(62,38,16,.80)'; t.beginPath(); t.arc(nx,8,1.8,0,6.29); t.fill();
      t.fillStyle='rgba(255,240,210,.50)'; t.beginPath(); t.arc(nx-0.6,7.4,0.7,0,6.29); t.fill();
    });
    return c;
  }
  function ensurePatterns(){
    if(groundPat&&platPat&&waterPat&&woodPat) return;
    if(!groundPat) groundPat=ctx.createPattern(makeGroundTile(),'repeat');
    if(!platPat) platPat=ctx.createPattern(makePlatTile(),'repeat');
    if(!waterPat) waterPat=ctx.createPattern(makeWaterTile(),'repeat');
    if(!woodPat) woodPat=ctx.createPattern(makeWoodTile(),'repeat');
  }
  function drawBackground(){
    ctx.fillStyle='#a8d8ea'; ctx.fillRect(0,0,VW,VH);
    var bg=IMG['bg'];
    if(bg&&bg.naturalWidth){
      /* 引き伸ばし禁止：比率を保ち高さ=VHに合わせ、1枚だけを視差で流す（タイリングなし）。
         表示幅は約2160。開始で左端、ゴールで右端がちょうど見える */
      var dispW=VH*bg.naturalWidth/bg.naturalHeight;
      var offX=cam.x*((dispW-VW)/(WORLD_W-VW));
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(bg,-offX,0,dispW,VH);
      ctx.imageSmoothingEnabled=false;
    }
  }
  function drawGround(){
    var gy=GROUND_Y;
    /* 地面タイルパターンをワールド座標固定で敷き詰める（草の層＋土の層入り） */
    ensurePatterns();
    fillWorldPattern(groundPat,0,gy-3,VW,VH-gy+3,cam.x,GTW,0);
    /* 草の穂 */
    ctx.strokeStyle='rgba(43,105,38,.5)'; ctx.lineWidth=2; ctx.beginPath();
    var startX=Math.floor(cam.x/46)*46;
    for(var wx=startX;wx<cam.x+VW+46;wx+=46){
      var sx=wx-cam.x, h1=5+hash(wx)*6;
      ctx.moveTo(sx,gy-2); ctx.lineTo(sx-2,gy-2-h1);
      ctx.moveTo(sx+5,gy-2); ctx.lineTo(sx+7,gy-2-h1*0.8);
    }
    ctx.stroke();
    /* 地面の模様：180pxごとにワールド座標固定で繰り返し（種類は位置で決定的に変える） */
    var decStart=Math.floor(cam.x/180)*180;
    for(var dwx=decStart;dwx<cam.x+VW+180;dwx+=180){
      var di=Math.round(dwx/180), dsx=dwx-cam.x+40+hash(di*3.1)*90;
      var dy=gy+36+hash(di*9.7)*30, kind=hash(di*5.3);
      if(kind<0.38){ /* 草の束 */
        ctx.strokeStyle='rgba(127,174,76,.85)'; ctx.lineWidth=2; ctx.beginPath();
        ctx.moveTo(dsx,dy); ctx.lineTo(dsx-4,dy-11);
        ctx.moveTo(dsx+4,dy); ctx.lineTo(dsx+4,dy-13);
        ctx.moveTo(dsx+8,dy); ctx.lineTo(dsx+12,dy-9);
        ctx.stroke();
      } else if(kind<0.7){ /* 小さい花 */
        ctx.strokeStyle='rgba(127,174,76,.9)'; ctx.lineWidth=2; ctx.beginPath();
        ctx.moveTo(dsx,dy); ctx.lineTo(dsx,dy-9); ctx.stroke();
        ctx.fillStyle=(di%2===0)?'#ffb3c1':'#fff3da';
        for(var pt=0;pt<5;pt++){ var pa=pt/5*6.283-1.57;
          ctx.beginPath(); ctx.arc(dsx+Math.cos(pa)*4.4,dy-12+Math.sin(pa)*4.4,3.1,0,6.29); ctx.fill(); }
        ctx.fillStyle='#f2b544'; ctx.beginPath(); ctx.arc(dsx,dy-12,2.6,0,6.29); ctx.fill();
      } else { /* 小石 */
        ctx.fillStyle='#b8a88f'; ctx.beginPath(); ctx.ellipse(dsx,dy,8,4.6,0,0,6.29); ctx.fill();
        ctx.fillStyle='rgba(90,70,45,.45)'; ctx.beginPath(); ctx.ellipse(dsx+2,dy+1.6,5,2.4,0,0,6.29); ctx.fill();
      }
    }
  }
  function drawRiverBridge(){
    var gy=GROUND_Y, rx0=RIVER_X0-cam.x, rx1=RIVER_X1-cam.x;
    if(rx1<-80||rx0>VW+80) return;
    ensurePatterns();
    /* 浅い川：水タイルパターンをワールド座標に固定して敷き詰める。
       流れが分かるよう、パターンの位相だけを時間でゆっくり横へずらす
       （位相は tNow から決定的に決まるので、チラつきは出ない） */
    var flow=tNow*0.018;
    fillWorldPattern(waterPat,rx0,gy-2,rx1-rx0,VH-gy+2,RIVER_X0+flow,WTW,0);
    /* 川岸の描き分け：両岸に土の縁（地面の土と同じ色味）を残し、水際を際立たせる */
    [rx0,rx1-8].forEach(function(ex){
      var eg=ctx.createLinearGradient(ex,0,ex+8,0);
      eg.addColorStop(0,'#6e4525'); eg.addColorStop(0.5,'#8a5a33'); eg.addColorStop(1,'#6e4525');
      ctx.fillStyle=eg; ctx.fillRect(ex,gy-2,8,VH-gy+2);
      ctx.fillStyle='rgba(255,220,170,.20)'; ctx.fillRect(ex+3,gy-2,1.6,VH-gy+2);
    });
    /* 水面の際の明るい線 */
    ctx.fillStyle='rgba(255,255,255,.32)'; ctx.fillRect(rx0,gy-2,rx1-rx0,2);
    /* 橋の下の影（水面に落として馴染ませる） */
    ctx.fillStyle='rgba(23,52,72,.30)';
    rr(rx0-60,gy+5,rx1-rx0+92,12,6); ctx.fill();
    /* 平らな木の板の橋：板ごとに木目タイルを敷く。
       タイルの原点は橋の始点に合わせ、継ぎ目・釘が板の位置と一致するようにする。
       橋の形・高さ・板の並びは従来どおり */
    for(var bx=RIVER_X0-64;bx<RIVER_X1+40;bx+=46){
      var sx2=bx-cam.x;
      fillWorldPattern(woodPat,sx2,gy-9,42,16,bx-(RIVER_X0-64),BTW,3);
      ctx.strokeStyle='#7d5a33'; ctx.lineWidth=2; rr(sx2,gy-9,42,16,3); ctx.stroke();
    }
  }
  function drawPlatforms(){
    PLATS.forEach(function(p){
      var sx=p.x-cam.x; if(sx<-p.w-40||sx>VW+40) return;
      /* 足場の下の柔らかい影（背景に馴染ませる） */
      ctx.save();
      ctx.translate(sx+p.w/2,p.y+37); ctx.scale(1,0.26);
      var shg=ctx.createRadialGradient(0,0,4,0,0,p.w*0.54);
      shg.addColorStop(0,'rgba(43,30,10,.30)'); shg.addColorStop(0.65,'rgba(43,30,10,.15)'); shg.addColorStop(1,'rgba(43,30,10,0)');
      ctx.fillStyle=shg; ctx.beginPath(); ctx.arc(0,0,p.w*0.54,0,6.29); ctx.fill();
      ctx.restore();
      /* 背景と離れた暖色（砂色#d9b77c／上面#ecd3a0／縁#8a6b42）を土台にした
         石っぽいタイルパターンを、足場のワールド座標に固定して敷き詰める */
      ensurePatterns();
      fillWorldPattern(platPat,sx,p.y,p.w,30,p.x,PTW,9);
      /* 足場ごとの決定的な色味の差（座標で決まるので同じ足場は毎回同じ見た目） */
      var th=hash(p.x*0.371+11.3);
      ctx.fillStyle=th>0.5?'rgba(255,248,225,'+((th-0.5)*0.16).toFixed(3)+')':'rgba(96,64,26,'+((0.5-th)*0.16).toFixed(3)+')';
      rr(sx,p.y,p.w,30,9); ctx.fill();
      ctx.strokeStyle='#8a6b42'; ctx.lineWidth=2.5; rr(sx,p.y,p.w,30,9); ctx.stroke();
    });
  }
  function drawBones(){
    bones.forEach(function(b){
      if(b.taken) return;
      var sx=b.x-cam.x; if(sx<-50||sx>VW+50) return;
      var y=b.y+Math.sin(tNow*0.004+b.ph)*4;
      ctx.save();
      ctx.shadowColor=b.gold?'rgba(255,200,40,.95)':'rgba(255,240,200,.8)';
      ctx.shadowBlur=b.gold?16:9;
      drawSpriteCNat(b.gold?'bone-gold':'bone',sx,y,Math.sin(tNow*0.003+b.ph)*0.14);
      ctx.restore();
    });
  }
  function drawPickups(){
    /* 足場の上のハート：足場の上面の少し上に浮かせて上下にゆらし、収集物と分かる見せ方。
       影も足場の上面に落とす */
    pickups.forEach(function(s){
      if(s.taken) return;
      var sx=s.x-cam.x; if(sx<-80||sx>VW+80) return;
      var sby=(s.baseY!=null?s.baseY:GROUND_Y);
      var bob=Math.sin(tNow*0.005+s.x)*4;
      ctx.fillStyle='rgba(60,40,10,.22)';
      ctx.beginPath(); ctx.ellipse(sx,sby+5,17,4.5,0,0,6.29); ctx.fill();
      ctx.save();
      ctx.shadowColor='rgba(255,120,150,.95)'; ctx.shadowBlur=12+Math.sin(tNow*0.006)*4;
      var him=IMG['heart'];
      if(him&&him.naturalWidth){
        ctx.imageSmoothingEnabled=false;
        var cy=Math.round(sby-46+bob);
        ctx.drawImage(him,Math.round(sx-him.naturalWidth/2),cy-Math.round(him.naturalHeight/2),him.naturalWidth,him.naturalHeight);
      }
      ctx.restore();
    });
  }
  function drawGoal(){
    /* 鳥居（ゴール）：新素材を原寸で描く */
    var tx=GOAL_X+30-cam.x;
    if(tx>-420&&tx<VW+420){
      ctx.fillStyle='rgba(60,40,10,.2)';
      ctx.beginPath(); ctx.ellipse(tx,GROUND_Y+6,120,9,0,0,6.29); ctx.fill();
      drawSpriteNat('torii',tx,GROUND_Y+4,false,1);
    }
  }
  function drawPlayer(){
    /* あずきは新ドット素材を原寸（1ドット＝1px）・足元基準で描く */
    var pcx=player.x+player.w/2-cam.x, pBottom=player.y+player.h-(cam.y||0);
    var baseY=player.standing?player.standing.y:GROUND_Y;
    var hgt=Math.max(0,baseY-(player.y+player.h));
    var shS=Math.max(0.45,1-hgt/620);
    /* 影は足の着地点の真下に寄せ、小さめ・濃いめに。ジャンプ中は高度で縮小 */
    ctx.fillStyle='rgba(46,30,8,'+(0.38*shS)+')';
    ctx.beginPath(); ctx.ellipse(pcx,baseY+3,26*shS+6,5*shS+1.5,0,0,6.29); ctx.fill();
    var name, lift=0;
    if(state==='goal'||state==='clear'){ name='azuki-belly'; }
    else if(barkSys.anim>0){ name='azuki-bark'; }
    else if(!player.grounded){ name=player.vy<60?'azuki-jump':'azuki-fall'; }
    else if(Math.abs(player.vx)>20){
      /* 走りは「伸び→つなぎ→閉じ→つなぎ」の4コマ循環 */
      var RUN_SEQ=['azuki-run-ext','azuki-run-mid','azuki-run-gat','azuki-run-mid'];
      var LIFT=[-3,0,-4,0];
      var rf=Math.floor(runTime)%4;
      name=RUN_SEQ[rf]; lift=LIFT[rf];
    }
    else { name='azuki-idle'; }
    drawSpriteNat(name,pcx,pBottom+lift+2,player.face<0,AZUKI.damageBlinkAlpha(dmgState));
  }
  function draw(){
    drawBackground();
    drawGround();
    drawRiverBridge();
    drawPlatforms();
    drawGoal();
    moles.forEach(AZUKI.drawMole);
    drawBones();
    drawPickups();
    drawPlayer();
    AZUKI.drawFx();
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
    else if(state==='title'||state==='clear') updateFx(dt);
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
  /* シェル側の自動開始用：画像読み込みが完了したかどうかと開始処理 */
  isReady:function(){ return INITED&&!!api.isImgReady&&api.isImgReady(); },
  start:function(){ if(INITED) api.startGame(); }
};
})());
