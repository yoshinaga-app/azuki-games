"use strict";
/* ================================================================
   あずきの世界一周 ステージ2（香港）作り直し
   共通の仕組み（物理・吠え・モグラ・収集・ライフ・無敵・入力・音・
   演出・文言・カメラ・HUD/結果枠組み・ランク計算・読み込み）は
   assets/js/common.js 側にだけあり、ここにはステージ2固有の
   地形・配置・トラム・落とし穴・坂・BGM曲データ・ゴール・看板・
   金モグラの出現条件（吠えの輪の広めの範囲で気づく）だけを持つ。
   街の地面は緩やかな坂のある高さマップ、トラムは乗れる移動足場、
   落とし穴4か所、点心100個（金の点心1個）。
   ================================================================ */
AZUKI.registerStage(2,(function(){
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
          <span class="score-item"><img src="assets/stage2/dimsum.png" alt=""><span id="dimsumVal">0 / 100</span></span>
          <span class="score-item"><span class="cap">TIME</span><span id="timeVal">0:00</span></span>
        </div>
        <div class="hud-right">
          <div class="stage-tag hud-panel">STAGE 2 · HONG KONG</div>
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
        <div class="lead">アーチに たどり着いた！</div>
        <img class="result-belly" src="assets/common/azuki-belly.png" alt="へそ天ポーズのあずき">
        <div class="rank-lbl">RANK</div>
        <div class="rank" id="rankVal">S</div>
        <div class="stats">
          <span><img src="assets/stage2/dimsum.png" alt="">点心</span><span class="v" id="stBone">0 / 100</span>
          <span><img src="assets/common/mole-gold.png" alt="">金モグラ</span><span class="v" id="stGold">―</span>
          <span><img src="assets/common/mole.png" alt="">モグラ発見</span><span class="v" id="stMole">0 / 5</span>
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
          <span><img src="assets/stage2/dimsum.png" alt="">点心</span><span class="v" id="ovDim">0 / 100</span>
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
        <div class="lead">トラムのベルの音が聞こえる…</div>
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

  var VW=960, VH=540, WORLD_W=12400, GOAL_X=12000;
  var cv=el('cv'), ctx=cv.getContext('2d');
  var stageEl=document.getElementById('stage');

  function fitStage(){ AZUKI.fitScreen(el('rotateHint')); }
  window.addEventListener('resize',fitStage); fitStage();

  /* ---------- 画像（読み込み・完了判定は共通の仕組み） ---------- */
  var IMG_FILES={
    'bg':'assets/stage2/bg-stage2.webp',
    'azuki-idle':'assets/common/azuki-idle.png','azuki-jump':'assets/common/azuki-jump.png',
    'azuki-fall':'assets/common/azuki-fall.png','azuki-bark':'assets/common/azuki-bark.png',
    'azuki-run-ext':'assets/common/azuki-run-ext.png','azuki-run-mid':'assets/common/azuki-run-mid.png',
    'azuki-run-gat':'assets/common/azuki-run-gat.png',
    'azuki-belly':'assets/common/azuki-belly.png',
    'tram':'assets/stage2/tram.png','arch':'assets/stage2/arch.png',
    'dimsum':'assets/stage2/dimsum.png','dimsum-gold':'assets/stage2/dimsum-gold.png',
    'mole':'assets/common/mole.png','mole-gold':'assets/common/mole-gold.png',
    'heart':'assets/common/heart.png'
  };
  var imgGate=AZUKI.loadStageImages(IMG_FILES);
  var IMG=imgGate.IMG;
  /* 読み込みの進捗は画面に出さない。完了判定は imgGate.isReady が行い、
     シェル側の共通「よみこみ中…」画面から自動でゲームが始まる */

  /* ---------- 音（共通キット。BGMの曲データはステージ固有） ---------- */
  var AU=AZUKI.createAudioKit();
  var initAudio=AU.initAudio;
  var sfxJump=AU.sfxJump, sfxBark=AU.sfxBark, sfxCollect=AU.sfxCollect,
      sfxFriend=AU.sfxFriend, sfxSurprise=AU.sfxSurprise, sfxBell=AU.sfxBell,
      sfxHurt=AU.sfxHurt, sfxFanfare=AU.sfxFanfare;
  /* BGM：中国風の五音階（Cペンタトニック）の穏やかなループ。曲データは
     ステージ固有、再生の仕組みは共通プレイヤー（AZUKI.createBgmPlayer） */
  var BGM_MELODY=[72,0,74,76, 79,0,76,74, 72,0,74,0, 69,0,67,69,
                  72,0,74,76, 79,0,81,79, 76,74,72,74, 69,0,0,0];
  var BGM_BASS=[48,43,45,43];
  var bgmPlayer=AZUKI.createBgmPlayer(AU,{melody:BGM_MELODY,bass:BGM_BASS,stepDur:0.38,stepsPerTick:4,bassEvery:8,melVol:0.045,melDur:0.55});
  function startBGM(){ bgmPlayer.start(); }
  function stopBGM(){ bgmPlayer.stop(); }

  /* ---------- 状態 ---------- */
  var state='title'; /* title | play | pause | goal | clear | over */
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
    enterAction:function(){ if(state==='title'&&imgGate.isReady()) startGame(); else if(state==='clear'||state==='over') startGame(); }
  });
  IN.install();

  var CTX={view:view, ctx:ctx, IMG:IMG, cam:cam, particles:particles, popups:popups, barkPops:barkPops,
           getRings:function(){ return rings; }, worldTransform:false};
  AZUKI._setCur(CTX);

  /* ---------- ステージ2の地形：緩やかな坂のあるストリート＋落とし穴4か所 ---------- */
  /* 地面の高さ（上面Y）の制御点。xの間の区間は直線でつなぐ */
  var GROUND_CTRL=[[-300,462],[1500,462],[2400,428],[3400,428],[4300,466],[5300,466],
                   [6200,434],[7200,434],[8100,470],[9100,470],[10000,436],[11000,436],[12700,436]];
  /* 落とし穴（地面の切れ目・幅150：全速ジャンプで渡れる）。全てトラムの走行ルート上にあり、
     トラムの屋根に乗っていれば落ちずに越えられる。穴1・穴4はトラム区間、穴2・穴3は徒歩区間 */
  var PITS=[{x0:4650,x1:4800},{x0:7950,x1:8100},{x0:8450,x1:8600},{x0:10700,x1:10850}];
  var STATION_XS=[4400,7300,10300];            /* トラムが実際に停まる駅だけ（A乗車4400・A到着7300・B乗車10300） */
  function streetTopAt(x){ /* 穴を無視した街の地面の高さ（トラム・弧の配置用） */
    var C=GROUND_CTRL;
    if(x<=C[0][0]) return C[0][1];
    for(var i=0;i<C.length-1;i++){
      if(x<=C[i+1][0]){ var t=(x-C[i][0])/(C[i+1][0]-C[i][0]); return C[i][1]+(C[i+1][1]-C[i][1])*t; }
    }
    return C[C.length-1][1];
  }
  function groundTopAt(x){ /* 穴の中は Infinity（地面なし） */
    for(var i=0;i<PITS.length;i++){ if(x>PITS[i].x0&&x<PITS[i].x1) return Infinity; }
    return streetTopAt(x);
  }

  /* ---------- ステージ2の構成 ---------- */
  var platforms=[], dimsums=[], moles=[], pickups=[];
  var TOTAL_DIM=0, TOTAL_GOLD=0, TOTAL_MOLES=0, dimCount=0, goldCount=0, goldGot=false, moleCount=0, goldMoleGot=false;
  /* このステージに浮いている足場はない。トラムが移動する足場の役割を担うため
     足場は全て撤去し、点心・モグラ・ハートは下の区間方針に沿って配置し直した */
  var PLATS=[];

  function buildLevel(){
    platforms=PLATS.map(function(p){ return {x:p.x,y:p.y,w:p.w,ground:false}; });

    dimsums=[];
    function grow(x0,n,gap){ for(var i=0;i<n;i++){ var x=x0+i*gap;
      dimsums.push({x:x,y:streetTopAt(x)-44,taken:false,gold:false,ph:Math.random()*6.28}); } }
    function garc(x0,n,gap,peak){ for(var i=0;i<n;i++){ var x=x0+i*gap, t=(n===1)?0.5:i/(n-1);
      dimsums.push({x:x,y:(streetTopAt(x)-44)-Math.sin(Math.PI*t)*peak,taken:false,gold:false,ph:Math.random()*6.28}); } }
    function troof(x0,n,gap){ for(var i=0;i<n;i++){ var x=x0+i*gap; /* トラムの屋根の高さのライン */
      dimsums.push({x:x,y:streetTopAt(x)-163,taken:false,gold:false,ph:Math.random()*6.28}); } }
    /* 配置は全部で94個（＋モグラの落下分6個＝総数100個）。
       コースは駅を境に「徒歩区間」と「トラム区間」を交互に分ける。
         徒歩区間1：スタート〜駅2（〜4400）／トラム区間1：駅2〜駅3（4400〜7300）
         徒歩区間2：駅3〜駅4（7300〜10300）／トラム区間2：駅4〜ゴール（10300〜12000）
       徒歩区間では点心とモグラを地面を歩いて取る配置（地面のラインと小さな弧）にし、
       トラム区間では点心をトラムの屋根の高さのラインだけに並べ、地面付近には
       点心もモグラも置かない（乗っているあずきの足で取れてしまう高さにも置かない）。
       モグラの周囲と駅看板の周囲は空けて、
       落とした点心や看板と置き点心が重ならないようにする */
    /* 徒歩区間1：地面の直線と小さな弧だけ */
    grow(180,2,80);
    grow(420,3,80);   garc(720,3,80,100);
    grow(960,2,80);   grow(1180,2,80);
    garc(1400,2,80,100); grow(1860,1,80);
    grow(1980,3,80);  grow(2240,2,80);  garc(2420,4,80,110);
    grow(2740,1,80);
    grow(3080,2,80);  grow(3240,1,80);  garc(3520,3,80,110);
    grow(3820,2,80);  grow(4240,1,80);
    /* トラム区間1：屋根の高さのラインだけ。穴1の上も屋根ラインで越える。
       近く（7120）の上空にはトラム専用のハート */
    troof(4520,5,110); troof(5070,2,110); troof(5300,5,110);
    troof(5880,4,110); troof(6360,5,105); troof(6860,3,110);
    /* 徒歩区間2：地面の直線と、穴2・穴3を歩いて跳び越える弧 */
    grow(7700,2,80);
    garc(7920,4,80,130); garc(8240,2,80,110); garc(8420,3,110,130);
    grow(8780,2,80);  grow(8940,1,80);  grow(9160,1,80);  garc(9280,3,80,100);
    grow(9540,1,80);  grow(9660,3,80);
    grow(9900,1,80);
    /* トラム区間2：屋根の高さのラインだけ。穴4の上も屋根ラインで越える */
    troof(10420,4,110); troof(10875,1,110); troof(11000,4,110); troof(11560,4,110);

    /* モグラ（ステージ1と共通の要素）：全6匹（通常5＋金1）とも徒歩区間の地面に置く。
       トラム区間には置かない（乗っている間は止まって相手ができないため）。
       近づくと顔を出し、吠えの衝撃波が当たると引っ込んで点心を1個落とす。
       金モグラが落とすのは金の点心。
       金モグラは隠しキャラ：看板はなく、近づいただけでは顔を出さない。
       その場所の近くで吠えて初めて顔を出し（revealed）、それ以降は通常モグラと
       同じく近づくと顔を出す。吠えが当たれば金の点心を落とすのは従来通り */
    moles=[
      {x:1660, baseY:streetTopAt(1660),  period:4.6, off:0.0, gold:false, found:false, up:0},
      {x:2900, baseY:streetTopAt(2900),  period:5.2, off:1.3, gold:false, found:false, up:0},
      {x:4080, baseY:streetTopAt(4080),  period:4.4, off:2.1, gold:false, found:false, up:0},
      {x:7460, baseY:streetTopAt(7460),  period:5.0, off:0.7, gold:false, found:false, up:0},
      {x:9050, baseY:streetTopAt(9050),  period:4.8, off:1.9, gold:false, found:false, up:0},
      {x:10060,baseY:streetTopAt(10060), period:5.4, off:0.4, gold:true,  revealed:false, found:false, up:0} /* 金モグラ：徒歩区間2の地面。隠しキャラ（看板なし・近くで吠えるまで顔を出さない） */
    ];
    /* 共通の近接出現（AZUKI.updateMoles）は revealed フラグで出し分けするため、
       通常モグラは最初から revealed、金モグラは吠えで気づくまで未revealedにする */
    moles.forEach(function(m){ m.revealed=!m.gold; m.revealCd=0; });
    /* 総数は「配置分＋モグラの落下分（通常5＋金1）」を含めた数にする（合計100個） */
    TOTAL_DIM=dimsums.length+moles.length;
    TOTAL_GOLD=dimsums.filter(function(d){ return d.gold; }).length+moles.filter(function(m){ return m.gold; }).length;
    TOTAL_MOLES=moles.filter(function(m){ return !m.gold; }).length;
    /* ハートは2つ。1つは徒歩区間1の地面付近（x=3350）のご褒美（baseYなし＝地面の高さ）。
       もう1つはトラム専用のご褒美：トラム区間1（x=7120）の上空、地面から-280の高さに
       浮かせる。地面からのジャンプ（最高点は中心で地面-184）でも、屋根の上に立っている
       だけ（中心は屋根-20＝地面-141）でも届かず、トラムの屋根からジャンプした時だけ
       取得判定（中心±120）に入る高さにしてある。
       触れるとライフ回復。満タンでも触れたら取った扱いで消える（回復はしない） */
    pickups=[
      {x:3350, taken:false},
      {x:7120, baseY:streetTopAt(7120)-280, taken:false, air:true}
    ];
    /* トラムは区間専用の2台。各台とも始点の駅に停車して乗車を待ち（READY表示）、
       あずきが屋根に乗ると発車し、終点までノンストップで走って、到着したら
       そこで停車したまま二度と動かない（READYも出さない）。
         トラムA：駅2（x=4400）→ 駅3（x=7300）
         トラムB：駅4（x=10300）→ ゴールの先（x=12200）
       トラムBの終点は、屋根の後ろの方に乗っているあずきでもゴールライン
       （GOAL_X=12000）を通過できるよう、車体全体がラインを通過しきる位置。
       徒歩区間（スタート〜4400、7300〜10300）にトラムは走らない */
    trams=[makeTram(4400,7300), makeTram(10300,12200)];
  }
  var trams=[];
  function makeTram(startX,endX){
    var t={cx:startX,dir:1,speed:0,mode:'wait',departT:null,startX:startX,endX:endX,dx:0,
           plat:{x:startX-164,y:0,w:329,ground:false}};
    t.plat.y=tramRoofY(t);
    return t;
  }
  function tramRoofY(t){ return streetTopAt(t.cx)-121; } /* 車体上面：地面+4-全高150+屋根ライン25 */

  function resetLevel(){
    player={x:140,y:streetTopAt(171)-40,w:62,h:40,vx:0,vy:0,face:1,grounded:true,standing:'ground',tram:null};
    physState.player=player;
    cam.x=0; particles.length=0; popups.length=0; rings.length=0; barkPops.length=0;
    IN.jumpBuffer=0; physState.coyote=0; physState.jumpBuffer=0; barkSys.cd=0; barkSys.anim=0; runTime=0; lastRunFrame=-1;
    playTime=0; dimCount=0; goldCount=0; goldGot=false; moleCount=0; goldMoleGot=false;
    livesState.lives=AZUKI.LIFE.START;
    AZUKI.resetDamage(dmgState);
    AU.state.collectCombo=0; AU.state.collectComboT=0; clearWait=0;
    buildLevel(); updateHUD();
  }
  function updateHUD(){
    el('dimsumVal').textContent=dimCount+' / '+TOTAL_DIM;
    el('timeVal').textContent=fmtTime(playTime);
    el('hearts').innerHTML=AZUKI.renderHeartsHTML(livesState.lives, AZUKI.LIFE.MAX);
  }

  /* ---------- ワン！（仕組み本体は共通の土台：AZUKI.createBarkSystem） ---------- */
  function doBark(){
    if(state!=='play'||!player) return;
    barkSys.tryBark(player, sfxBark);
  }

  /* 吠えの輪がモグラに当たった時：引っ込んで、必ず点心を1個その場に落とす */
  function hitMole(m){
    if(m.found) return;
    m.found=true; sfxSurprise();
    dimsums.push({x:m.x,y:m.baseY-AZUKI.MOLE.DROP_Y_OFF,taken:false,gold:m.gold,ph:Math.random()*6.28,dropped:true});
    if(m.gold){ goldMoleGot=true; popup(m.x,m.baseY-120,AZUKI.TEXT.GOLD_MOLE,'#ffd76a'); }
    else { moleCount++; popup(m.x,m.baseY-120,AZUKI.TEXT.FOUND,'#ffe9b8'); }
    burst(m.x,m.baseY-60,14,'#ffd76a',150);
  }
  /* 波紋がモグラに触れた時のステージ2固有の判断：金モグラは隠しキャラで、
     吠えの輪が広めの範囲（輪の半径+90）まで届くと初めて顔を出す（現行方式）。
     そのため共通の波紋更新には touchPad=90 で onTouch を広めに呼ばせ、
     実際に当てるかどうかは通常の範囲（半径+HIT_PAD）でここで判定する */
  function onBarkTouch(m,r){
    var dx=m.x-r.x, dy=(m.baseY+AZUKI.MOLE.HIT_Y_OFF)-r.y;
    var dist=Math.sqrt(dx*dx+dy*dy);
    if(m.gold&&!m.revealed&&dist<r.r+90){
      m.revealed=true; sfxSurprise();
      burst(m.x,m.baseY-60,10,'#ffd76a',120);
      return;
    }
    if(m.up<0.3) return;
    if(dist<r.r+AZUKI.BARK.HIT_PAD) hitMole(m);
  }

  /* ---------- トラム（区間専用×2台） ----------
     各トラムは自分の区間だけを走る片道専用。始点の駅に停車して乗車を待ち、
     あずきが屋根に乗るとベルが鳴って0.55秒の短い間隔で発車し、終点まで
     ノンストップで走る。到着したら mode='done' になり、そこで停車したまま
     二度と動かない（READY表示も出さない）。全線巡回・途中駅での停車・
     折り返し運転はしない。
     巡航175／下り坂208／上り坂148。終点への停車は、残り距離から決まる
     ブレーキ曲線（v=√(2·a·d)、a=72）に沿って減速するので、巡航速度から
     約2〜3秒で完全停車する（這うように近づく挙動はしない）。
     発車時の加速も速度変化の上限を大きめに取り、すんなり巡航速度まで上がる。
     停車中（乗車待ち）の間は、屋根の上に駅表示風の「READY」を出す。
     一度発車したら終点まで止まらない：途中であずきが屋根から降りても、
     そのまま終点まで進んで停車する。 */
  var TRAM_BRAKE_A=72; /* ブレーキの強さ：巡航175からは約210px・約2.4秒で停車 */
  function updateTram(dt){
    for(var i=0;i<trams.length;i++) updateOneTram(trams[i],dt);
  }
  function updateOneTram(t,dt){
    var oldCx=t.cx;
    if(t.mode==='wait'){
      t.speed=0;
      /* 発車条件：あずきがこのトラムの屋根に乗っている時だけ。乗った瞬間に
         ベルを鳴らし、0.55秒の短い間を置いて発車する。
         乗っていなければREADY表示のまま待つ */
      if(player&&player.standing==='tram'&&player.tram===t){
        if(t.departT==null){ sfxBell(); t.departT=0.55; }
        else{
          t.departT-=dt;
          if(t.departT<=0){ t.mode='run'; t.departT=null; }
        }
      } else {
        t.departT=null;
      }
    } else if(t.mode==='run'){
      var ahead=streetTopAt(t.cx+140), behind=streetTopAt(t.cx-140);
      var slope=ahead-behind; /* 正＝進む先の地面が低い（下り坂） */
      var target=(slope>10)?208:((slope<-10)?148:175);
      /* 終点までの距離でブレーキ曲線を引く：残り距離が縮むにつれて
         目標速度が下がり、終点で0になる */
      var stopD=t.endX-t.cx;
      var vProf=Math.sqrt(2*TRAM_BRAKE_A*Math.max(0,stopD));
      if(vProf<target) target=vProf;
      if(stopD<=6||(stopD<20&&t.speed<30)){
        /* 終点に到着：停車したまま二度と動かない */
        t.cx=t.endX; t.mode='done'; t.speed=0; t.departT=null;
      } else {
        /* 目標速度へ寄せる（1フレームの変化量に上限）：ブレーキ曲線にも
           発車の加速にも滑らかに追従し、カクつかない */
        var dv=target-t.speed, maxDv=340*dt;
        t.speed+=(dv>maxDv)?maxDv:((dv<-maxDv)?-maxDv:dv);
        if(t.speed<0) t.speed=0;
        t.cx+=t.speed*dt;
        if(t.cx>t.endX) t.cx=t.endX;
      }
    }
    /* mode==='done' は何もしない：その場に停車したまま */
    t.dx=t.cx-oldCx;
    t.plat.x=t.cx-164; t.plat.y=tramRoofY(t); t.plat.w=329;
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
  /* 待機状態へ戻すだけ（表示するタイトル画面は無い。開始はシェル側の
     自動開始、離脱は backToSelect が担う） */
  function showTitle(){
    state='title'; stopBGM(); resetLevel(); IN.clearAllInput();
    el('resultScreen').classList.add('hidden');
    el('overScreen').classList.add('hidden');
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
    var gy=streetTopAt(GOAL_X+30);
    burst(GOAL_X+30,gy-160,26,'#ffd76a',240);
    burst(GOAL_X+30,gy-160,18,'#ff8fab',200);
  }
  function showResult(){
    state='clear';
    el('toast').classList.remove('show');
    /* 結果画面は共通の4項目（収集物／金モグラ／モグラ発見／ランク）だけを
       共通部品で埋める。ランク計算も共通の式・基準 */
    AZUKI.fillResult(el,{collect:dimCount,total:TOTAL_DIM,
      goldMoles:goldCount,goldTotal:TOTAL_GOLD,moles:moleCount,moleTotal:TOTAL_MOLES});
    el('resultScreen').classList.remove('hidden');
  }
  function gameOver(){
    state='over'; stopBGM(); IN.clearAllInput();
    IN.setControlsVisible(false);
    el('ovDim').textContent=dimCount+' / '+TOTAL_DIM;
    el('ovTime').textContent=fmtTime(playTime);
    el('overScreen').classList.remove('hidden');
  }
  /* 落とし穴に落ちた：ライフ-1で穴の手前の地面へ（共通の無敵2秒付き） */
  function pitFall(){
    var pcx=player.x+player.w/2, pit=null;
    for(var i=0;i<PITS.length;i++){ if(pcx>PITS[i].x0-90&&pcx<PITS[i].x1+90) pit=PITS[i]; }
    if(dmgState.invuln<=0){ AZUKI.applyDamage(dmgState, livesState); sfxHurt(); }
    updateHUD();
    if(livesState.lives<=0){ gameOver(); return; }
    var rx=pit?(pit.x0-170):140; /* 穴が特定できない場合はスタート地点へ */
    player.x=rx; player.y=streetTopAt(rx+31)-player.h;
    player.vx=0; player.vy=0; player.grounded=true; player.standing='ground';
    dmgState.invuln=AZUKI.DAMAGE.INVULN_TIME; /* 復帰直後は必ず共通の無敵2秒（現行の2.0秒と同一） */
    cam.x=Math.max(0,Math.min(WORLD_W-VW,player.x+player.w/2-VW*0.40+36));
    popup(player.x+31,player.y-34,AZUKI.TEXT.HURT,'#ffb3c1');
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
  /* 物理処理そのもの（移動・摩擦・ジャンプ・重力・落下）は共通の土台
     （AZUKI.stepPhysics）。ここはステージ2固有の着地（トラム屋根の吸着と
     坂のある地面）・走り dust・カメラ追従をつなぐラッパー。
     足場リスト（platforms）は共通側の着地判定にそのまま渡す */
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
    if(player.vy>=0){
      var pcx=player.x+player.w/2;
      if(!player.grounded){ /* トラムの屋根（区間専用2台のどちらか） */
        for(var ti=0;ti<trams.length;ti++){
          var tt=trams[ti], tp=tt.plat;
          if(player.x+player.w-8>tp.x&&player.x+8<tp.x+tp.w&&prevBottom<=tp.y+12&&player.y+player.h>=tp.y){
            if(!wasGrounded&&player.vy>420) burst(player.x+31,tp.y,6,'#e8dcc0',70);
            player.y=tp.y-player.h; player.vy=0; player.grounded=true; player.standing='tram'; player.tram=tt;
            break;
          } else if(wasGrounded&&prevStanding==='tram'&&player.tram===tt){
            /* 屋根の上を歩いている間の吸着は、屋根の前後範囲の中にいる時だけ。
               前端・後端を越えたら足場から外れて通常の落下・接地に戻る
               （屋根の高さが前後に続くような判定にしない） */
            var onRoofX=(player.x+player.w-8>tp.x&&player.x+8<tp.x+tp.w);
            if(onRoofX){
              var tdiff=tp.y-(player.y+player.h);
              if(tdiff>=-24&&tdiff<=30){ player.y=tp.y-player.h; player.vy=0; player.grounded=true; player.standing='tram'; }
            }
            break;
          }
        }
      }
      if(!player.grounded){ /* 坂のある地面（高さマップ） */
        var gy=groundTopAt(pcx);
        if(isFinite(gy)&&prevBottom<=gy+14&&player.y+player.h>=gy){
          if(!wasGrounded&&player.vy>420) burst(player.x+31,gy,6,'#e8dcc0',70);
          player.y=gy-player.h; player.vy=0; player.grounded=true; player.standing='ground';
        } else if(wasGrounded&&prevStanding==='ground'&&isFinite(gy)){
          /* 坂の上り下りで地面に吸着させる（歩いて下る時に浮かないように） */
          var diff=gy-(player.y+player.h);
          if(diff>=-24&&diff<=30){ player.y=gy-player.h; player.vy=0; player.grounded=true; player.standing='ground'; }
        }
      }
    }
    AZUKI.followCameraX(cam, player, dt, WORLD_W, VW);
  }
  function updateFx(dt){
    AZUKI.updateFxCore(dt);
    /* 吠えの波紋の更新・モグラへの円形判定は共通の土台。ステージ2固有の
       金モグラ出現条件（広めの範囲で気づく）のため touchPad=90 で広めに
       onTouch を呼ばせ、最終判定は onBarkTouch 側で行う */
    barkSys.update(dt, moles, {onTouch:onBarkTouch, touchPad:90});
    /* モグラは近づくと顔を出し、離れると引っ込む（共通の仕組み）。
       金モグラは吠えで正体が分かる（revealed）までは近づいても顔を出さない */
    AZUKI.updateMoles(moles, player, dt);
  }
  function update(dt){
    playTime+=dt;
    IN.jumpBuffer=Math.max(0,IN.jumpBuffer-dt); physState.coyote=Math.max(0,physState.coyote-dt);
    AZUKI.updateDamage(dmgState, dt);
    AU.state.collectComboT-=dt; if(AU.state.collectComboT<=0) AU.state.collectCombo=0;
    fastFall=IN.keys.down&&!player.grounded;
    var move=((IN.keys.right||IN.swipeDir>0)?1:0)-((IN.keys.left||IN.swipeDir<0)?1:0);
    updateTram(dt);
    if(player.standing==='tram'&&player.tram) player.x+=player.tram.dx; /* 乗っている間はトラムに運ばれる */
    stepPhysics(dt,move);
    updateFx(dt);
    if(player.y>VH+150){ pitFall(); if(state!=='play') return; }
    var pcx=player.x+player.w/2, pcy=player.y+player.h/2;
    /* 収集物の取得判定は共通の仕組み。数え方と演出はステージ側 */
    AZUKI.checkCollectibles(dimsums, pcx, pcy, 54, function(d){
      sfxCollect(); dimCount++;
      if(d.gold){ goldCount++; goldGot=true; popup(d.x,d.y-44,AZUKI.TEXT.GOLD,'#ffd76a'); burst(d.x,d.y,18,'#ffd76a',170); }
      else { AU.state.collectCombo++; AU.state.collectComboT=1.2; burst(d.x,d.y,8,'#ffe9b8',110); }
      updateHUD();
    });
    /* ハート：取得は共通仕様（AZUKI.collectHeart）。
       満タンでも触れたら取った扱いで消える（回復はしない）。
       取得音は満タンでも鳴らす（共通仕様）。回復した時だけ
       ポップアップ・ハート粒子を出す */
    pickups.forEach(function(s){
      if(s.taken) return;
      var sby=(s.baseY!=null?s.baseY:streetTopAt(s.x));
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
    updateTram(dt);
    if(player.standing==='tram'&&player.tram) player.x+=player.tram.dx;
    stepPhysics(dt,0);
    updateFx(dt);
    clearWait-=dt;
    if(Math.random()<dt*3) burst(GOAL_X+30,streetTopAt(GOAL_X+30)-190,8,'#ffd76a',170);
    if(clearWait<=0) showResult();
  }

  /* ---------- 描画 ---------- */
  var tNow=0;
  /* ---------- タイルパターン（地面・足場の質感） ----------
     小さいタイルをオフスクリーンCanvasにプログラム描画し、createPatternで敷き詰める。
     街の地面：上部は石畳の歩道、下はアスファルト。足場：コンクリート。
     周期的な明暗の帯は付けない（質感はタイルの中だけ）。 */
  var GTW=384, GTH=120;  /* 地面タイル：幅384 × 高さ120 */
  var PTW=128, PTH=30;   /* 足場タイル：幅128 × 高さ30（=足場の高さ） */
  var groundPat=null, platPat=null;
  function makeGroundTile(){
    var c=document.createElement('canvas'); c.width=GTW; c.height=GTH;
    var t=c.getContext('2d');
    /* アスファルトの下地 */
    var ag=t.createLinearGradient(0,26,0,GTH);
    ag.addColorStop(0,'#55555f'); ag.addColorStop(0.5,'#45454f'); ag.addColorStop(1,'#33333c');
    t.fillStyle=ag; t.fillRect(0,0,GTW,GTH);
    /* 石畳の歩道（上部30px）：暖かいグレーの石畳 */
    var pg=t.createLinearGradient(0,0,0,30);
    pg.addColorStop(0,'#b3aa9c'); pg.addColorStop(0.7,'#989184'); pg.addColorStop(1,'#7e776c');
    t.fillStyle=pg; t.fillRect(0,0,GTW,30);
    t.fillStyle='rgba(52,48,44,.55)'; t.fillRect(0,29,GTW,2.4); /* 縁石の影 */
    var R=tileRng(20261225), i, ox, x, y, r;
    /* 石畳の継ぎ目（96pxピッチの縦線＋中央の横線） */
    t.strokeStyle='rgba(70,64,56,.5)'; t.lineWidth=2;
    [0,96,192,288].forEach(function(sx2){
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.moveTo(sx2+ox*GTW,1); t.lineTo(sx2+ox*GTW,29); t.stroke(); }
    });
    t.beginPath(); t.moveTo(0,15); t.lineTo(GTW,15); t.stroke();
    /* 石畳の濃淡ムラ */
    var pcols=['rgba(210,200,182,','rgba(120,113,102,','rgba(160,150,134,'];
    for(i=0;i<70;i++){
      x=R()*GTW; y=R()*28; r=3+R()*9;
      t.fillStyle=pcols[Math.floor(R()*pcols.length)]+(0.08+R()*0.14).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.5,0,0,6.29); t.fill(); }
    }
    /* アスファルトの斑点 */
    var acols=['rgba(20,20,26,','rgba(140,140,152,','rgba(96,96,108,','rgba(180,178,170,'];
    for(i=0;i<420;i++){
      x=R()*GTW; y=34+R()*(GTH-38); r=0.6+R()*1.5;
      t.fillStyle=acols[Math.floor(R()*acols.length)]+(0.14+R()*0.22).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*GTW,y,r,0,6.29); t.fill(); }
    }
    /* アスファルトの大きな染み（ごく薄く） */
    for(i=0;i<14;i++){
      x=R()*GTW; y=44+R()*64; r=16+R()*30;
      t.fillStyle=(R()>0.5?'rgba(200,200,205,':'rgba(12,12,18,')+(0.03+R()*0.04).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.3,0,0,6.29); t.fill(); }
    }
    /* ひび（決定的な位置に数本） */
    t.strokeStyle='rgba(18,18,24,.35)'; t.lineWidth=1.2;
    for(i=0;i<5;i++){
      x=R()*GTW; y=40+R()*60; var cl=14+R()*22, ca=(R()-0.5)*0.9;
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.moveTo(x+ox*GTW,y);
        t.lineTo(x+ox*GTW+Math.cos(ca)*cl,y+Math.sin(ca)*cl);
        t.lineTo(x+ox*GTW+Math.cos(ca)*cl*1.5,y+Math.sin(ca)*cl*1.5+4); t.stroke(); }
    }
    return c;
  }
  function makePlatTile(){
    var c=document.createElement('canvas'); c.width=PTW; c.height=PTH;
    var t=c.getContext('2d');
    /* コンクリート：上面は明るく、本体は中グレー、下縁は濃く */
    t.fillStyle='#c9c9cd'; t.fillRect(0,0,PTW,12);
    t.fillStyle='#a9a9b0'; t.fillRect(0,12,PTW,14);
    t.fillStyle='#6f6f78'; t.fillRect(0,26,PTW,4);
    var og=t.createLinearGradient(0,0,0,PTH);
    og.addColorStop(0,'rgba(255,255,255,.06)'); og.addColorStop(1,'rgba(20,20,30,.08)');
    t.fillStyle=og; t.fillRect(0,0,PTW,PTH);
    var R=tileRng(555777), i, ox, x, y, r;
    var pcols=['rgba(140,140,150,','rgba(225,225,230,','rgba(165,165,175,'];
    for(i=0;i<40;i++){
      x=R()*PTW; y=1+R()*24; r=5+R()*12;
      t.fillStyle=pcols[Math.floor(R()*pcols.length)]+(0.10+R()*0.14).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*PTW,y,r,r*0.34,0,0,6.29); t.fill(); }
    }
    for(i=0;i<120;i++){
      x=R()*PTW; y=R()*25; r=0.6+R()*1.1;
      t.fillStyle=(R()>0.5?'rgba(110,110,120,':'rgba(240,240,245,')+(0.14+R()*0.2).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*PTW,y,r,0,6.29); t.fill(); }
    }
    /* 継ぎ目（縦の淡い線） */
    t.strokeStyle='rgba(105,105,115,.30)'; t.lineWidth=2;
    [0,64].forEach(function(sx2){ t.beginPath(); t.moveTo(sx2,13); t.lineTo(sx2,25); t.stroke();
      t.beginPath(); t.moveTo(sx2+PTW,13); t.lineTo(sx2+PTW,25); t.stroke(); });
    t.fillStyle='rgba(255,245,220,.16)'; t.fillRect(0,26,PTW,1);
    return c;
  }
  function ensurePatterns(){
    if(groundPat&&platPat) return;
    if(!groundPat) groundPat=ctx.createPattern(makeGroundTile(),'repeat');
    if(!platPat) platPat=ctx.createPattern(makePlatTile(),'repeat');
  }
  function drawBackground(){
    ctx.fillStyle='#2c3550'; ctx.fillRect(0,0,VW,VH);
    var bg=IMG['bg'];
    if(bg&&bg.naturalWidth){
      /* 引き伸ばし禁止：比率を保ち高さ=VHに合わせ、1枚だけを視差で流す（タイリングなし） */
      var dispW=VH*bg.naturalWidth/bg.naturalHeight;
      var offX=cam.x*((dispW-VW)/(WORLD_W-VW));
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(bg,-offX,0,dispW,VH);
      ctx.imageSmoothingEnabled=false;
    }
  }
  function drawGround(){
    ensurePatterns();
    /* 坂に沿って48px幅の帯ごとに、タイルをその場所の地面の高さへ固定して敷く。
       帯ごとの段差は最大2px程度で目立たない */
    var startWx=Math.floor(cam.x/48)*48;
    for(var wx=startWx;wx<cam.x+VW+48;wx+=48){
      var gy=groundTopAt(wx+24);
      if(!isFinite(gy)) continue;
      fillWorldPattern(groundPat,wx-cam.x,gy-3,48,VH-gy+3,wx,GTW,0);
    }
    /* 地面の縁のハイライトと、路面に埋まったトラムの線路（2本）＋枕木 */
    var x, gy2, started;
    ctx.lineCap='round';
    started=false; ctx.beginPath();
    for(x=cam.x-16;x<=cam.x+VW+16;x+=12){
      gy2=groundTopAt(x);
      if(!isFinite(gy2)){ started=false; continue; }
      if(!started){ ctx.moveTo(x-cam.x,gy2+0.5); started=true; } else ctx.lineTo(x-cam.x,gy2+0.5);
    }
    ctx.strokeStyle='rgba(235,230,218,.45)'; ctx.lineWidth=2; ctx.stroke();
    [13,25].forEach(function(off){
      started=false; ctx.beginPath();
      for(x=cam.x-16;x<=cam.x+VW+16;x+=12){
        gy2=groundTopAt(x);
        if(!isFinite(gy2)){ started=false; continue; }
        if(!started){ ctx.moveTo(x-cam.x,gy2+off); started=true; } else ctx.lineTo(x-cam.x,gy2+off);
      }
      ctx.strokeStyle='rgba(18,18,24,.45)'; ctx.lineWidth=5; ctx.stroke();
      started=false; ctx.beginPath();
      for(x=cam.x-16;x<=cam.x+VW+16;x+=12){
        gy2=groundTopAt(x);
        if(!isFinite(gy2)){ started=false; continue; }
        if(!started){ ctx.moveTo(x-cam.x,gy2+off-1); started=true; } else ctx.lineTo(x-cam.x,gy2+off-1);
      }
      ctx.strokeStyle='rgba(205,212,220,.7)'; ctx.lineWidth=1.8; ctx.stroke();
    });
    /* 枕木：46pxごとの短い帯 */
    ctx.fillStyle='rgba(22,20,20,.30)';
    var tieStart=Math.floor(cam.x/46)*46;
    for(x=tieStart;x<cam.x+VW+46;x+=46){
      gy2=groundTopAt(x+23);
      if(!isFinite(gy2)) continue;
      ctx.fillRect(x-cam.x+18,gy2+8,5,22);
    }
  }
  function drawPlatforms(){
    PLATS.forEach(function(p){
      var sx=p.x-cam.x; if(sx<-p.w-40||sx>VW+40) return;
      ctx.save();
      ctx.translate(sx+p.w/2,p.y+37); ctx.scale(1,0.26);
      var shg=ctx.createRadialGradient(0,0,4,0,0,p.w*0.54);
      shg.addColorStop(0,'rgba(30,20,16,.30)'); shg.addColorStop(0.65,'rgba(30,20,16,.15)'); shg.addColorStop(1,'rgba(30,20,16,0)');
      ctx.fillStyle=shg; ctx.beginPath(); ctx.arc(0,0,p.w*0.54,0,6.29); ctx.fill();
      ctx.restore();
      ensurePatterns();
      fillWorldPattern(platPat,sx,p.y,p.w,30,p.x,PTW,9);
      var th=hash(p.x*0.371+11.3);
      ctx.fillStyle=th>0.5?'rgba(255,250,240,'+((th-0.5)*0.14).toFixed(3)+')':'rgba(40,40,60,'+((0.5-th)*0.14).toFixed(3)+')';
      rr(sx,p.y,p.w,30,9); ctx.fill();
      ctx.strokeStyle='#5d6068'; ctx.lineWidth=2.5; rr(sx,p.y,p.w,30,9); ctx.stroke();
    });
  }
  function drawStationSign(sx2){
    var gx=sx2-cam.x; if(gx<-140||gx>VW+140) return;
    var gy=streetTopAt(sx2);
    ctx.fillStyle='#37414a'; ctx.fillRect(gx-3,gy-104,6,104);
    var bw=104, bh=36, bx=gx-bw/2, by=gy-104;
    ctx.fillStyle='#0d5c46'; rr(bx,by,bw,bh,7); ctx.fill();
    ctx.strokeStyle='#d9a94f'; ctx.lineWidth=2; rr(bx,by,bw,bh,7); ctx.stroke();
    ctx.fillStyle='#fff6df'; ctx.font='800 14px "M PLUS Rounded 1c",sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('TRAM STOP',gx,by+bh/2+1);
    ctx.textBaseline='alphabetic';
  }
  function drawTram(){
    /* 架線：屋根の上のポール先端の高さに、地面の起伏へ沿わせて細く引く（全体で1回だけ） */
    ctx.strokeStyle='rgba(40,32,40,.4)'; ctx.lineWidth=1.6; ctx.beginPath();
    var started=false;
    for(var x=cam.x-20;x<=cam.x+VW+20;x+=24){
      var wy=streetTopAt(x)-146;
      if(!started){ ctx.moveTo(x-cam.x,wy); started=true; } else ctx.lineTo(x-cam.x,wy);
    }
    ctx.stroke();
    trams.forEach(function(t){
      var cx=t.cx-cam.x; if(cx<-420||cx>VW+420) return;
      var gy=streetTopAt(t.cx);
      /* 車体の影 */
      ctx.fillStyle='rgba(30,18,10,.28)';
      ctx.beginPath(); ctx.ellipse(cx,gy+7,168,8,0,0,6.29); ctx.fill();
      drawSpriteNat('tram',cx,gy+4,t.dir<0,1);
      /* 停車して乗車待ちの間は、屋根の上に駅表示風の小さな「READY」を出す。
         あずきが屋根に乗ると消え（ベルが鳴って短い間隔で発車）、走行中と
         終点到着後（done）は出ない */
      if(t.mode==='wait'&&!(player&&player.standing==='tram'&&player.tram===t)){
        var bw=118, bh=34, bx=cx-bw/2, by=t.plat.y-64+Math.sin(tNow*0.006)*2;
        ctx.fillStyle='rgba(13,92,70,.94)'; rr(bx,by,bw,bh,9); ctx.fill();
        ctx.strokeStyle='#ffe9b8'; ctx.lineWidth=2; rr(bx,by,bw,bh,9); ctx.stroke();
        ctx.fillStyle='#fff6df'; ctx.font='800 17px "M PLUS Rounded 1c",sans-serif';
        ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText('READY',cx,by+bh/2+1);
        ctx.textBaseline='alphabetic';
      }
    });
  }
  function drawDimsums(){
    dimsums.forEach(function(d){
      if(d.taken) return;
      var sx=d.x-cam.x; if(sx<-50||sx>VW+50) return;
      var y=d.y+Math.sin(tNow*0.004+d.ph)*4;
      ctx.save();
      ctx.shadowColor=d.gold?'rgba(255,200,40,.95)':'rgba(255,240,200,.8)';
      ctx.shadowBlur=d.gold?16:9;
      drawSpriteCNat(d.gold?'dimsum-gold':'dimsum',sx,y,Math.sin(tNow*0.003+d.ph)*0.14);
      ctx.restore();
    });
  }
  function drawPickups(){
    pickups.forEach(function(s){
      if(s.taken) return;
      var sx=s.x-cam.x; if(sx<-80||sx>VW+80) return;
      var sby=(s.baseY!=null?s.baseY:streetTopAt(s.x));
      var bob=Math.sin(tNow*0.005+s.x)*4;
      if(!s.air){ /* 上空に浮くハートには地面の影を付けない */
        ctx.fillStyle='rgba(60,40,10,.22)';
        ctx.beginPath(); ctx.ellipse(sx,sby+5,17,4.5,0,0,6.29); ctx.fill();
      }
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
    /* ゴールのアーチ（牌坊）：新素材を原寸（高さ190）で描く */
    var ax=GOAL_X+30, gy=streetTopAt(ax);
    var sx=ax-cam.x;
    if(sx>-420&&sx<VW+420){
      ctx.fillStyle='rgba(60,40,10,.2)';
      ctx.beginPath(); ctx.ellipse(sx,gy+6,130,9,0,0,6.29); ctx.fill();
      drawSpriteNat('arch',sx,gy+4,false,1);
    }
  }
  function drawPlayer(){
    var pcx=player.x+player.w/2-cam.x, pBottom=player.y+player.h-(cam.y||0);
    var wcx=player.x+player.w/2;
    var baseY;
    if(player.standing==='ground') baseY=groundTopAt(wcx);
    else if(player.standing==='tram'&&player.tram) baseY=player.tram.plat.y;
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
    /* 穴オチ直後の無敵時間は点滅させる（共通の点滅） */
    drawSpriteNat(name,pcx,pBottom+lift+2,player.face<0,AZUKI.damageBlinkAlpha(dmgState));
  }
  function draw(){
    drawBackground();
    drawGround();
    drawPlatforms();
    STATION_XS.forEach(drawStationSign);
    drawGoal();
    moles.forEach(AZUKI.drawMole);
    drawTram();
    drawDimsums();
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
    else if(state==='title'||state==='clear'||state==='over'){ updateTram(dt); updateFx(dt); }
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
