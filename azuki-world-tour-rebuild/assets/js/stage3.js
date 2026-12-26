"use strict";
/* ================================================================
   あずきの世界一周 ステージ3（ハワイ）作り直し
   共通の仕組み（物理・吠え・モグラ・収集・ライフ・無敵・入力・音・
   演出・文言・カメラ・HUD/結果枠組み・ランク計算・読み込み）は
   assets/js/common.js 側にだけあり、ここにはステージ3固有の
   地形・配置・背景3枚のフェード切替・噴気孔・ヤシの実・お腹滑りと
   溶岩・縦カメラの設定値・プルメリア・BGM曲データ・レイのアーチ・
   フラダンス・金モグラの出現条件（吠えた場所からの距離で気づく）
   だけを持つ。
   構成は4区間：①ビーチ（砂浜・ヤシの実）→ ②火山登り（黒い溶岩岩の
   テラスと岩の足場をジャンプで登る。危険は噴気孔の湯気と土のモグラ）
   → 山頂の眺望（火口・遠くの溶岩・海と虹、ご褒美プルメリアとハート）
   → ③下り（お腹滑りで高速滑降、後ろから溶岩が迫る。滑る間に夕方へ
   移行）→ ④夕方の浜辺（ゴールはレイのアーチだけ）。
   収集物はプルメリア100個（配置94＋モグラ6、金は金モグラの1個だけ）。
   ハートは2個とも火山の登りの岩の足場の上（2個目は噴気孔集中区間の途中）。
   落とし穴はなし。登りはテラス13段＋岩の足場11枚と長く高くしてあり、
   縦カメラが滑らかに追従して上方向を先読みする。
   ================================================================ */
AZUKI.registerStage(3,(function(){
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
          <span class="score-item"><img src="assets/stage3/plumeria.png" alt=""><span id="plumVal">0 / 100</span></span>
          <span class="score-item"><span class="cap">TIME</span><span id="timeVal">0:00</span></span>
        </div>
        <div class="hud-right">
          <div class="stage-tag hud-panel">STAGE 3 · HAWAII</div>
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
        <div class="lead">レイのアーチに たどり着いた！ お祝いにフラダンス♪</div>
        <div class="hula-stage">
          <span class="hula-note n1">♪</span><span class="hula-note n2">♫</span><span class="hula-note n3">♪</span>
          <div class="hula-dancer">
            <img class="hula-img pose-a" src="assets/stage3/s3-hula-alpha.png" alt="レイと草のスカートでフラダンスを踊るあずき">
            <img class="hula-img pose-b" src="assets/stage3/s3-hula2-alpha.png" alt="" aria-hidden="true">
          </div>
          <div class="hula-shadow"></div>
        </div>
        <div class="rank-lbl">RANK</div>
        <div class="rank" id="rankVal">S</div>
        <div class="stats">
          <span><img src="assets/stage3/plumeria.png" alt="">プルメリア</span><span class="v" id="stBone">0 / 100</span>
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
          <span><img src="assets/stage3/plumeria.png" alt="">プルメリア</span><span class="v" id="ovShell">0 / 100</span>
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
        <div class="lead">風の音が聞こえる…</div>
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

  var VW=960, VH=540, WORLD_W=17500, GOAL_X=16920;
  var cv=el('cv'), ctx=cv.getContext('2d');
  var stageEl=document.getElementById('stage');

  function fitStage(){ AZUKI.fitScreen(el('rotateHint')); }
  window.addEventListener('resize',fitStage); fitStage();

  /* ---------- 画像（読み込み・完了判定は共通の仕組み） ---------- */
  var IMG_FILES={
    'bg-beach':'assets/stage3/s3-bg-beach-volcano.webp',
    'bg-summit':'assets/stage3/s3-bg-summit.webp',
    'bg-dusk':'assets/stage3/s3-bg-dusk.webp',
    'palm':'assets/stage3/s3-palm.png',
    'vent':'assets/stage3/s3-vent.png',
    'lavaground':'assets/stage3/s3-lavaground.png','rockplat':'assets/stage3/s3-rockplat.png',
    'coconut':'assets/stage3/s3-coconut-grid.png','eruption':'assets/stage3/s3-eruption-grid.png',
    'lavaflow':'assets/stage3/s3-lavaflow.webp',
    'azuki-idle':'assets/common/azuki-idle.png','azuki-jump':'assets/common/azuki-jump.png',
    'azuki-fall':'assets/common/azuki-fall.png','azuki-bark':'assets/common/azuki-bark.png',
    'azuki-run-ext':'assets/common/azuki-run-ext.png','azuki-run-mid':'assets/common/azuki-run-mid.png',
    'azuki-run-gat':'assets/common/azuki-run-gat.png',
    'azuki-belly':'assets/common/azuki-belly.png',
    'gate':'assets/stage3/gate.png',
    'plumeria':'assets/stage3/plumeria.png','plumeria-gold':'assets/stage3/plumeria-gold.png',
    'mole':'assets/common/mole.png','mole-gold':'assets/common/mole-gold.png',
    'heart':'assets/common/heart.png'
  };
  var imgGate=AZUKI.loadStageImages(IMG_FILES);
  var IMG=imgGate.IMG;
  /* 読み込みの進捗は画面に出さない。完了判定は imgGate.isReady が行い、
     シェル側の共通「よみこみ中…」画面から自動でゲームが始まる */

  /* ---------- 音（共通キット。BGMの曲データはステージ固有） ---------- */
  var AU=AZUKI.createAudioKit();
  var initAudio=AU.initAudio, noiseBurst=AU.noiseBurst;
  var sfxJump=AU.sfxJump, sfxBark=AU.sfxBark, sfxCollect=AU.sfxCollect,
      sfxFriend=AU.sfxFriend, sfxSurprise=AU.sfxSurprise, sfxHurt=AU.sfxHurt,
      sfxFanfare=AU.sfxFanfare;
  /* BGM：ウクレレ風の明るいループ（Cメジャーペンタトニック、軽快なテンポ）。
     曲データはステージ固有、再生の仕組みは共通プレイヤー
     （AZUKI.createBgmPlayer）。8ステップごとにコードのストラム
     （3音の速い分散）を重ねるのがこの曲の固有の鳴らし方 */
  var BGM_MELODY=[72,76,79,76, 81,79,76,74, 72,76,79,81, 84,81,79,76,
                  77,81,84,81, 79,76,74,76, 72,0,76,79, 76,0,0,0];
  var BGM_BASS=[48,55,53,55];
  var BGM_CHORD=[[60,64,67],[55,59,62],[53,57,60],[55,59,62]];
  var bgmPlayer=AZUKI.createBgmPlayer(AU,{melody:BGM_MELODY,bass:BGM_BASS,chords:BGM_CHORD,
    stepDur:0.30,stepsPerTick:4,bassEvery:8,melVol:0.045,melDur:0.5,
    bassVol:0.05,bassDur:1.0,chordVol:0.02,chordDur:0.5,chordStrum:0.035,bassOctVol:0.02,bassOctDur:0.6});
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
           getRings:function(){ return rings; }, worldTransform:true};
  AZUKI._setCur(CTX);

  /* ---------- ステージ3の地形：ビーチ→火山登り→山頂→滑降→夕方の浜辺 ---------- */
  /* 地面の高さ（上面Y）の制御点。xの間の区間は直線でつなぐ。地面は全区間
     つながっていて落とし穴はない。
     ビーチ（〜2600）は砂浜。2950から岩場に変わり、火山区間（〜15050）は
     黒い溶岩岩：テラス（平らな段）と段差を繰り返して山頂（-54）まで
     登る。登りの段差は幅も高さもバラバラ（幅60〜120・高さ20〜48）で、
     テラスの長さも 260〜440 と変えてあり、途中には長めの休憩テラス
     （4940〜5380）もある。ビーチ（452）から約500pxの高さを登る。
     山頂は 9800〜11400 の眺望プラトー。その先は滑降用の急斜面で、
     15050 から先は夕方の砂浜（ゴール区間）に戻る */
  var FESTIVAL_X0=15500;           /* 夕方の浜辺の区間の始まり */
  var ROCK_X0=2950, ROCK_X1=15050; /* 溶岩岩の地面になる区間（この外は砂浜） */
  var VOLC_X0=2900, SUMMIT_X=9800; /* 背景の火山レイヤーが出る区間と山頂プラトーの始まり */
  var SLIDE_X0=11480, SLIDE_X1=14850; /* お腹滑りの区間（山頂プラトーの先〜斜面の下） */
  var GROUND_CTRL=[[-300,452],[700,446],[1500,458],[2200,450],[2600,452],
                   [2950,468],[3250,438],
                   [3620,438],[3710,392],[3990,392],[4050,344],
                   [4470,344],[4590,306],[4860,306],[4940,262],
                   [5380,262],[5470,216],[5730,216],[5790,168],
                   [6180,168],[6280,128],[6560,128],[6640,84],
                   [7060,84],[7130,44],[7410,44],[7530,8],
                   [7890,8],[7970,-34],[8380,-34],[8480,-54],
                   [11400,-54],
                   [11550,-46],[12100,44],[12700,134],[13300,224],[13900,314],[14450,404],[14850,450],
                   [15400,455],[16300,452],[16900,450],[17400,452],[17800,452]];
  /* 旧・火の輪の中心だった位置（3か所）。火の輪とトーチは全て削除し、
     ゴールはレイのアーチだけにした。中心にあったプルメリアだけは
     同じ場所（地面-108の高さ）にそのまま残す */
  var RING_PLUM_X=[16120,16420,16720];
  var festivalFade=0;
  /* 噴気孔（火山区間の危険）：地面の裂け目から湯気が周期的に噴き出す。
     噴く前は小さな湯気の予告があり、噴出中に触れるとライフ-1＋ノックバック＋共通の無敵2秒 */
  var VENT_SPOTS=[3350,4180,5105,5863,6820,7800,8290]; /* 間隔は不規則。噴気孔の素材は150×90で、描画範囲（x-73〜x+77）の
     地面が全幅にわたって完全に平らな場所にだけ置く（坂の途中や段差の端では素材が浮いたり
     切れて見えるため）。5105・5863 は登り中盤の区間で、ハート足場（5940〜6050）は 5863 の
     右隣に接する位置（重なりはなし）。モグラ本体・BARK!看板・足場・プルメリア・ハートとは
     看板を含めて一切重ならない位置に置く */
  var VENT_PERIOD=3.8, VENT_WARN=0.75, VENT_ERUPT=1.7; /* 周期内の予告／噴出の終了時刻 */
  /* 落とし穴はない：地面は全区間つながっている。
     危険要素はヤシの実の落下（ビーチの3か所）と噴気孔（火山区間の7か所） */
  var NUT_SPOTS=[800,1500,2350];   /* ヤシの木の位置（ヤシの実が落ちる場所・ビーチの3か所） */
  function groundBaseAt(x){ /* 地面の高さ（配置用） */
    var C=GROUND_CTRL;
    if(x<=C[0][0]) return C[0][1];
    for(var i=0;i<C.length-1;i++){
      if(x<=C[i+1][0]){ var t=(x-C[i][0])/(C[i+1][0]-C[i][0]); return C[i][1]+(C[i+1][1]-C[i][1])*t; }
    }
    return C[C.length-1][1];
  }
  function groundTopAt(x){ /* 落とし穴はないので、常に地面の高さマップと同一 */
    return groundBaseAt(x);
  }

  /* ---------- ステージ3の構成 ---------- */
  var platforms=[], shells=[], moles=[], pickups=[];
  var TOTAL_SHELL=0, TOTAL_GOLD=0, TOTAL_MOLES=0, shellCount=0, goldCount=0, goldGot=false, moleCount=0, goldMoleGot=false;
  /* 火山の登りの岩の足場：段差の横に置く「岩の階段」。場所ごとに段数・
     幅・高さ・間隔を変えてあり、同じ形の繰り返しにならないようにした。
     地面（斜面）に接してしまう足場は置かない（歩いて登れる場所の足場は
     不要なため）。プルメリアは足場の上と、足場どうしを結ぶジャンプの
     通り道の弧に沿って並べる（buildLevel 参照）。{x:5940,y:100} は
     噴気孔の集中区間の途中にある安全な足場で、ハートを置く */
  var PLATS=[
    {x:3780,y:330,w:100},                                             /* 最初の段差わき */
    {x:4700,y:240,w:130},                                             /* 幅広の段差わき（ハート1つ目） */
    {x:5530,y:138,w:88},{x:5640,y:76,w:88},                           /* 急な段差わき：細い2段 */
    {x:5940,y:100,w:110},                                             /* 噴気孔集中区間の途中の安全な足場（ハート2つ目） */
    {x:6340,y:58,w:96},{x:6460,y:6,w:120},                            /* 段差わき：幅の違う2段 */
    {x:7210,y:-24,w:140},                                             /* 段差わき：広い休憩足場 */
    {x:7580,y:-60,w:128},                                             /* 緩い段差わき */
    {x:8010,y:-84,w:84},{x:8110,y:-132,w:104}                         /* 最後の段差わき：細かい2段 */
  ];

  function buildLevel(){
    platforms=PLATS.map(function(p){ return {x:p.x,y:p.y,w:p.w,ground:false}; });

    shells=[];
    function grow(x0,n,gap){ for(var i=0;i<n;i++){ var x=x0+i*gap;
      shells.push({x:x,y:groundBaseAt(x)-44,taken:false,gold:false,ph:Math.random()*6.28}); } }
    function garc(x0,n,gap,peak){ for(var i=0;i<n;i++){ var x=x0+i*gap, t=(n===1)?0.5:i/(n-1);
      shells.push({x:x,y:(groundBaseAt(x)-44)-Math.sin(Math.PI*t)*peak,taken:false,gold:false,ph:Math.random()*6.28}); } }
    function parc(x0,y0,x1,y1,n,peak){ for(var i=0;i<n;i++){ var t=(i+1)/(n+1); /* 足場間のジャンプの通り道に沿う弧（両端は足場側で別に置く） */
      shells.push({x:x0+(x1-x0)*t,y:y0+(y1-y0)*t-Math.sin(Math.PI*t)*peak,taken:false,gold:false,ph:Math.random()*6.28}); } }
    function sline(x0,n,gap){ for(var i=0;i<n;i++){ var x=x0+i*gap; /* 滑降の進路上のライン（斜面の地面-48） */
      shells.push({x:x,y:groundBaseAt(x)-48,taken:false,gold:false,ph:Math.random()*6.28}); } }
    /* 配置は全部で94個（＋モグラの落下分6個＝総数100個）。
         ビーチ（〜2600）14／火山の登り（岩の足場の上9＋足場間の
         ジャンプの通り道の弧14＋山頂手前のテラス2）／山頂7／
         滑降ライン20／夕方の浜辺7／旧・火の輪の中心の位置3／空き地への補充18。
         置いてある物同士が重ならないのが原則：ハートのある足場には
         花を置かず、短い弧では花同士が触れないよう数を減らし、
         減らした分は空いた地面に補充して総数を保つ。モグラと
         噴気孔の周囲も空ける */
    /* ビーチ：14個 */
    grow(380,3,80);   garc(1000,3,80,90);
    grow(620,1,80);   grow(1700,2,80);
    garc(1980,3,80,100);
    grow(2520,2,80);
    /* 火山の登り：43個。岩の足場の上に1個ずつ（11個）と、テラス⇔足場・
       足場⇔足場のジャンプの通り道に沿う弧（30個）、山頂手前のテラスに2個。
       弧の両端の座標は「その地点でのプルメリアの高さ」（地面-44／足場の上面-40） */
    PLATS.forEach(function(p){
      if(p.x===4700||p.x===5940) return; /* ハートを置く足場には花を置かない（重なり防止） */
      shells.push({x:p.x+p.w/2,y:p.y-40,taken:false,gold:false,ph:Math.random()*6.28});
    });
    parc(3660,groundBaseAt(3660)-44, 3830,290, 2,26);   /* 段差→足場 */
    parc(3900,290, 4200,groundBaseAt(4200)-44, 1,16);   /* 足場→テラス */
    parc(4600,groundBaseAt(4600)-44, 4765,200, 2,26);   /* テラス→足場 */
    parc(4830,200, 4990,groundBaseAt(4990)-44, 2,20);   /* 足場→テラス */
    /* テラス→足場（5490→5574）の弧は置かない：着地点の足場の上の花と重なるため */
    parc(5574,98, 5684,36, 1,18);                       /* 足場→足場（短い弧は1個だけ） */
    /* 足場→ハート足場の弧は置かない：途中の噴気孔（5863）と重なるため */
    /* テラス→足場（6310→6388）の弧は置かない：着地点の足場の上の花と重なるため */
    parc(6388,18, 6520,-34, 1,18);                      /* 足場→足場（短い弧は1個だけ） */
    parc(6580,-34, 6790,groundBaseAt(6790)-44, 2,26);   /* 足場→テラス */
    parc(7150,groundBaseAt(7150)-44, 7280,-64, 1,22);   /* テラス→足場（短い弧は1個だけ） */
    parc(7350,-64, 7520,groundBaseAt(7520)-44, 1,20);   /* 足場→テラス */
    /* テラス→足場（7560→7644）の弧は置かない：着地点の足場の上の花と重なるため */
    /* 足場→テラス（7708→7860）の弧は置かない：途中の噴気孔（7800）と重なるため */
    /* テラス→足場（7990→8052）の弧は置かない：着地点の足場の上の花と重なるため */
    parc(8052,-124, 8162,-172, 1,16);                   /* 足場→足場（短い弧は1個だけ） */
    /* 足場→テラス（8214→8360）の弧は置かない：途中の噴気孔（8290）と重なるため */
    grow(8980,2,80);                                    /* 山頂手前のテラス */
    /* 山頂の眺望プラトー：7個（ご褒美の並び5＋弧2） */
    garc(10160,2,80,80);
    grow(10460,5,90);
    /* 滑降ライン：20個（お腹滑りのまま連続で取れる高さ。長くなった滑降に合わせた本道ライン） */
    sline(11750,20,150);
    /* 夕方の浜辺：7個 */
    grow(15250,4,80);
    grow(15880,3,80);
    /* 補充（18個）：重なり解消で減らした分（ハート足場の2個＋短い弧や
       着地点の花と重なる弧の13個＋噴気孔と重なる弧の3個）を、
       周囲に何もない地面に置く */
    grow(760,1,80);   grow(1400,1,80);  grow(2280,1,80);  grow(2850,1,80);
    grow(3100,1,80);  grow(5000,1,80);  grow(5220,1,80);  grow(8450,1,80);
    grow(9500,1,80);  grow(9200,1,80);  grow(9350,1,80);  grow(9650,1,80);
    grow(10000,1,80); grow(11000,1,80); grow(11200,1,80); grow(14725,1,80);
    grow(15000,1,80); grow(15600,1,80);
    /* 旧・火の輪の中心の位置に1個ずつ（3個）：輪は無くなったが、花は同じ場所に残す */
    RING_PLUM_X.forEach(function(rx){
      shells.push({x:rx,y:groundBaseAt(rx)-108,taken:false,gold:false,ph:Math.random()*6.28});
    });

    /* モグラ（全ステージ共通の要素）：全6匹（通常5＋金1）。火山区間の
       テラスの土の場所から出る。近づくと顔を出し、吠えの衝撃波が当たると
       引っ込んでプルメリアを1個落とす。金モグラが落とすのは金のプルメリア。
       金モグラは隠しキャラ：看板は出ず、近づいても顔を出さない。近くで
       吠えると初めて顔を出し、吠えが当たれば金のプルメリアを落とす */
    moles=[
      {x:3540, baseY:groundBaseAt(3540),  period:4.6, off:0.0, gold:false, found:false, up:0, linger:0.5, rise:7.0, holdT:0},
      {x:4330, baseY:groundBaseAt(4330),  period:5.2, off:1.3, gold:false, found:false, up:0, linger:1.3, rise:5.5, holdT:0},
      {x:5290, baseY:groundBaseAt(5290),  period:4.4, off:2.1, gold:false, found:false, up:0, linger:0.8, rise:8.5, holdT:0},
      {x:6600, baseY:groundBaseAt(6600),  period:4.8, off:1.9, gold:false, found:false, up:0, linger:1.6, rise:6.0, holdT:0}, /* 旧6360は足場の真下に近かったため移動 */
      {x:10900, baseY:groundBaseAt(10900), period:5.0, off:0.7, gold:true,  found:false, up:0}, /* 金モグラ（隠し）：山頂プラトーの平坦な道で、背景が山頂用に切り替わり虹が出てくるあたりの真ん中（周囲に何も置いていない場所）。看板なし・近づいても出てこない */
      {x:8600, baseY:groundBaseAt(8600),  period:5.4, off:0.4, gold:false, found:false, up:0, linger:0.3, rise:7.5, holdT:0} /* 旧7860は噴気孔（7800）と近かったため移動 */
    ];
    /* 共通の近接出現（AZUKI.updateMoles）は revealed フラグで出し分けするため、
       通常モグラは最初から revealed、金モグラは吠えで気づくまで未revealedにする。
       金モグラは revealT（吠えた場所からの距離で気づくステージ3固有の方式）で出す */
    moles.forEach(function(m){ m.revealed=!m.gold; m.revealCd=0; if(m.gold) m.revealT=0; });
    /* 総数は「配置分94＋モグラの落下分6」（合計100個） */
    TOTAL_SHELL=shells.length+moles.length;
    TOTAL_GOLD=shells.filter(function(d){ return d.gold; }).length+moles.filter(function(m){ return m.gold; }).length;
    TOTAL_MOLES=moles.filter(function(m){ return !m.gold; }).length;
    /* ハートは2つとも火山の登りの岩の足場の上：1つ目は登り前半の
       幅広の足場、2つ目は登り中盤の噴気孔（5105・5863）に近い区間の
       岩の足場の上（baseY＝足場の上面）。足場は噴気孔 5863 の右隣に
       接する位置にあり、噴出の柱（足場の左端まで届かない）も素材も
       重ならないので、苦しい区間の真ん中で安全に回復できる。触れると
       ライフ回復（共通仕様）。満タンでも触れたら取った扱いで消える（回復はしない） */
    pickups=[
      {x:4765, baseY:240, taken:false}, /* 足場 {x:4700,y:240,w:130} の中央 */
      {x:5995, baseY:100, taken:false}  /* 足場 {x:5940,y:100,w:110} の中央 */
    ];
    /* ヤシの実：ビーチのヤシの木3か所。あずきが近づくと予告（大きな揺れ＋真下の影）のあとに落ちてくる。
       予告が始まる距離と予告の長さは木ごとに少しずつ変えてあり、走ってくる
       あずきの進路に実が落ちてくるタイミングにしてある。
       実の位置はヤシの木の素材（263×430、中心=treeX+18・足元=gy+6）の中の実の房の
       中心（左から約147・上から約153）に合わせる：x=treeX+33、ぶら下がり高さは gy-271 */
    var NUT_VAR=[{warn:0.70,trig:390},{warn:0.95,trig:465},{warn:0.82,trig:425}];
    nuts=NUT_SPOTS.map(function(x,i){
      var nv=NUT_VAR[i%NUT_VAR.length];
      return {x:x+33, treeX:x, gy:groundBaseAt(x), state:'hang', t:0, y:0, vy:0, vx:0, warnDur:nv.warn, trig:nv.trig};
    });
    /* 噴気孔：周期の位相をずらして配置する */
    vents=VENT_SPOTS.map(function(x,i){
      return {x:x, gy:groundBaseAt(x), off:i*1.37, erupting:false};
    });
    /* 滑降を追う溶岩：滑り始めるまで眠っている。done は滑降を
       一番下まで滑り終わった印で、一度立ったら二度と溶岩は出ない */
    lava={active:false, x:-9999, done:false};
  }
  var nuts=[], vents=[], lava={active:false,x:-9999,done:false};

  function resetLevel(){
    player={x:140,y:groundBaseAt(171)-40,w:62,h:40,vx:0,vy:0,face:1,grounded:true,standing:'ground',sliding:false};
    physState.player=player;
    cam.x=0; cam.y=0; particles.length=0; popups.length=0; rings.length=0; barkPops.length=0;
    IN.jumpBuffer=0; physState.coyote=0; physState.jumpBuffer=0; barkSys.cd=0; barkSys.anim=0; runTime=0; lastRunFrame=-1;
    playTime=0; shellCount=0; goldCount=0; goldGot=false; moleCount=0; goldMoleGot=false;
    livesState.lives=AZUKI.LIFE.START;
    AZUKI.resetDamage(dmgState);
    AU.state.collectCombo=0; AU.state.collectComboT=0; clearWait=0;
    buildLevel(); updateHUD();
  }
  function updateHUD(){
    el('plumVal').textContent=shellCount+' / '+TOTAL_SHELL;
    el('timeVal').textContent=fmtTime(playTime);
    el('hearts').innerHTML=AZUKI.renderHeartsHTML(livesState.lives, AZUKI.LIFE.MAX);
  }

  /* ---------- ワン！（仕組み本体は共通の土台：AZUKI.createBarkSystem） ---------- */
  function doBark(){
    if(state!=='play'||!player) return;
    if(!barkSys.tryBark(player, sfxBark)) return;
    /* 金モグラ（隠し）：吠えた場所の近くにいると気づいて顔を出す
       （ステージ3固有の出現方式：吠えた場所からの距離で判定する） */
    var mp=AZUKI.getMouthPos(player);
    moles.forEach(function(m){
      if(m.gold&&!m.found&&Math.abs(m.x-mp.x)<360&&Math.abs((m.baseY+AZUKI.MOLE.HIT_Y_OFF)-mp.y)<200) m.revealT=1.4;
    });
  }
  /* 波紋がモグラに触れた時のステージ3固有の判断：通常モグラは顔を
     出している時だけ当たるが、金モグラは隠れている間も吠えが
     当たれば出現＋命中する（現行方式） */
  function onBarkTouch(m,r){
    if(!m.gold&&m.up<0.3) return;
    hitMole(m);
  }

  /* 吠えの輪がモグラに当たった時：引っ込んで、必ずプルメリアを1個その場に落とす */
  function hitMole(m){
    if(m.found) return;
    m.found=true; sfxSurprise();
    shells.push({x:m.x,y:m.baseY-AZUKI.MOLE.DROP_Y_OFF,taken:false,gold:m.gold,ph:Math.random()*6.28,dropped:true});
    if(m.gold){ goldMoleGot=true; popup(m.x,m.baseY-120,AZUKI.TEXT.GOLD_MOLE,'#ffd76a'); }
    else { moleCount++; popup(m.x,m.baseY-120,AZUKI.TEXT.FOUND,'#ffe9b8'); }
    burst(m.x,m.baseY-60,14,'#ffd76a',150);
  }

  /* ---------- 噴気孔（火山区間の危険） ----------
     地面の裂け目から湯気が周期的に噴き出す。周期（VENT_PERIOD秒）の
     最初は小さな湯気の予告（VENT_WARN秒まで）、続いて噴出（VENT_ERUPT秒まで）。
     噴出中に触れるとライフ-1＋ノックバック＋共通の無敵2秒（ヤシの実と同じ扱い） */
  function ventPhaseT(v){ return (animTime+v.off)%VENT_PERIOD; }
  function updateVents(dt){
    vents.forEach(function(v){
      var t=ventPhaseT(v);
      var erupting=(t>=VENT_WARN&&t<VENT_ERUPT);
      if(erupting&&!v.erupting&&state==='play'){
        var sx=v.x-cam.x;
        if(sx>-80&&sx<VW+80) noiseBurst(0.32,0.05,2300); /* シュッという噴出音 */
        for(var i=0;i<5;i++)
          particles.push({x:v.x+(Math.random()-0.5)*22,y:v.gy-8,vx:(Math.random()-0.5)*36,vy:-190-Math.random()*130,
            t:0,life:0.5+Math.random()*0.3,color:'#f4f8f8',size:3.4+Math.random()*3,grav:-160});
      }
      v.erupting=erupting;
      if(erupting&&state==='play'&&player&&dmgState.invuln<=0){
        var pcx=player.x+player.w/2;
        /* 湯気の柱の下部（地面-120まで）に体が入ったら吹き飛ばされる。
           しっかりジャンプすれば柱の上を越えられる */
        if(Math.abs(pcx-v.x)<32&&player.y+player.h>v.gy-120&&player.y<v.gy) hurtPlayer(v.x,false);
      }
    });
  }

  /* ---------- お腹滑りと溶岩（下り区間） ----------
     山頂プラトーを過ぎて斜面に入るとお腹滑りが始まる：滑降中は
     操作不能で、一定の速さ（650px/s）で自動で滑るだけ（左右も
     ジャンプも効かない）。後ろ上方からは溶岩の流れが迫るが、溶岩
     （600px/s）より滑りの方が速いので、普通に滑っていれば
     追いつかれない。追いつかれた時だけライフ-1で少し先へ押し出される。
     滑り終わった後は、坂の下（SLIDE_WALL_X）から左へは戻れない
     （見えない壁で坂を登り直せないようにする） */
  var SLIDE_SPEED=650, LAVA_SPEED=600;
  var SLIDE_WALL_X=14780; /* 滑降を終えた後の戻り止め：この中心Xより左へは進めない */
  function startSlide(){
    if(lava.done) return; /* 滑り終わった後は二度と滑降も溶岩も始まらない */
    player.sliding=true;
    lava.active=true; lava.x=player.x-330; /* 画面の左端に見える距離から迫る */
    noiseBurst(0.5,0.11,200); noiseBurst(0.8,0.06,120);
  }
  function endSlide(finished){
    player.sliding=false;
    lava.active=false;
    lava.x=-9999;
    if(finished) lava.done=true; /* 一番下まで滑り終わったら溶岩は完全に終わり */
    burst(player.x+31,player.y+player.h,12,'#ffd9a8',130);
  }
  function lavaCatch(){
    if(!AZUKI.applyDamage(dmgState, livesState)) return;
    sfxHurt(); updateHUD();
    popup(player.x+31,player.y-40,'あつっ！','#ffb3a0');
    burst(player.x+20,player.y+16,16,'#ff9a3c',190);
    if(livesState.lives<=0){ gameOver(); return; }
    player.x=Math.min(player.x+320,SLIDE_X1-80);
    player.vx=SLIDE_SPEED;
    lava.x=player.x-460;
  }
  function updateSlide(dt){
    if(state!=='play'||!player) return;
    var pcx=player.x+player.w/2;
    if(lava.done){ /* 滑降終了後は何も起こらない：左へ戻っても溶岩は出ず、滑りも再開しない */
      if(player.sliding) player.sliding=false;
      lava.active=false; lava.x=-9999;
      return;
    }
    if(!player.sliding){
      if(pcx>=SLIDE_X0&&pcx<SLIDE_X1&&player.grounded) startSlide();
      else if(lava.active&&pcx<SLIDE_X0-160) lava.active=false;
      return;
    }
    if(pcx>=SLIDE_X1){ endSlide(true); return; }
    if(pcx<SLIDE_X0-60){ endSlide(false); return; }
    /* 溶岩の速さ：通常は滑りより遅いが、離れすぎたら画面内に戻るよう少し速める。
       それでも普通に滑っていれば追いつかれない */
    var gap=player.x-lava.x;
    lava.x+=((gap>650)?725:LAVA_SPEED)*dt;
    if(Math.random()<dt*22) /* 溶岩の火の粉 */
      particles.push({x:lava.x+(Math.random()-0.5)*30,y:groundBaseAt(lava.x)-26-Math.random()*36,
        vx:60+Math.random()*90,vy:-40-Math.random()*70,t:0,life:0.5+Math.random()*0.4,
        color:(Math.random()>0.4?'#ffb347':'#ff7a2a'),size:1.8+Math.random()*2.2,grav:-60});
    if(player.grounded&&lava.x>=player.x+4){
      if(dmgState.invuln<=0) lavaCatch();
      else lava.x=player.x+4; /* 無敵の間は背後に留める */
    }
  }

  /* ---------- ヤシの実（危険要素・ビーチの3か所） ----------
     ビーチのヤシの木から落ちてくる。落下のきっかけは1つだけ：
     あずきが木の近く（木ごとに違う範囲：390〜465px）まで来ると予告が
     始まり、実が大きく揺れ＋真下にはっきりした影と収縮する輪が出て、
     木ごとに違う長さ（0.70〜0.95秒）の予告のあとに落ちる。予告＋落下の
     時間で、あずきが走り続ければちょうど進路に実が落ちてくる計算。
     揺れている間はまだ落ちない（茎についたまま揺れる）。
     範囲に入らなければ何秒待っても落ちない。
     実が当たるとライフ-1（ノックバック＋共通の無敵2秒）。
     地面に落ちた実は跳ねて消える。当たり判定は実の本体（半径14の円）だけ。
     噴気孔の湯気も同じ関数で処理する（isNut=false：文言が「あつっ！」になる） */
  function hurtPlayer(fromX,isNut){
    if(dmgState.invuln>0||state!=='play') return;
    if(!AZUKI.applyDamage(dmgState, livesState)) return;
    sfxHurt(); updateHUD();
    popup(player.x+31,player.y-34,isNut?'いたっ！':'あつっ！','#ffb3c1');
    burst(player.x+31,player.y+10,10,'#ffb3c1',120);
    if(livesState.lives<=0){ gameOver(); return; }
    var dir=(player.x+player.w/2<fromX)?-1:1;
    player.vx=dir*270; player.vy=-330; player.grounded=false; player.standing=null;
    player.sliding=false;
  }
  function updateNuts(dt){
    var pcx=player.x+player.w/2;
    nuts.forEach(function(n){
      var topY=n.gy-271; /* 木の素材の実の房の中心の高さ（drawPalm の素材配置から算出） */
      if(n.state==='hang'){
        n.y=topY;
        /* あずきが木ごとの範囲まで近づいた瞬間だけ予告が始まる */
        if(state==='play'&&Math.abs(pcx-n.x)<n.trig){ n.state='warn'; n.t=n.warnDur; popup(n.x,topY-44,'!','#ffd94d',52); }
      } else if(n.state==='warn'){
        n.y=topY;
        n.t-=dt;
        if(n.t<=0){ n.state='fall'; n.vy=0; n.vx=0; }
      } else if(n.state==='fall'||n.state==='bounce'){
        n.vy+=1700*dt; n.y+=n.vy*dt; n.x+=n.vx*dt;
        if(state==='play'&&dmgState.invuln<=0){
          var nx=Math.max(player.x,Math.min(n.x,player.x+player.w));
          var ny=Math.max(player.y,Math.min(n.y,player.y+player.h));
          var ddx=n.x-nx, ddy=n.y-ny;
          if(ddx*ddx+ddy*ddy<14*14){
            hurtPlayer(n.x,true);
            n.state='gone'; n.t=0.4;
            return;
          }
        }
        if(n.y+13>=n.gy){
          n.y=n.gy-13;
          if(n.state==='fall'){
            n.state='bounce'; n.t=0.5;
            n.vy=-Math.max(120,Math.min(260,n.vy*0.3)); n.vx=(Math.random()<0.5?-1:1)*40;
            burst(n.x,n.gy-4,6,'#7fae4c',80);
            noiseBurst(0.08,0.05,500);
          } else { n.state='gone'; n.t=0.3; }
        }
        if(n.state==='bounce'){ n.t-=dt; if(n.t<=0){ n.state='gone'; n.t=0.3; } }
      } else if(n.state==='gone'){
        n.t-=dt;
        if(n.t<=0){ n.state='hang'; n.t=0; n.x=n.treeX+33; n.y=topY; n.vy=0; n.vx=0; }
      }
    });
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
    player.sliding=false; lava.active=false;
    showToast(AZUKI.TEXT.GOAL);
    IN.setControlsVisible(false);
    var gy=groundBaseAt(GOAL_X+30);
    burst(GOAL_X+30,gy-160,26,'#ffd76a',240);
    burst(GOAL_X+30,gy-160,18,'#ff8fab',200);
  }
  function showResult(){
    state='clear';
    el('toast').classList.remove('show');
    /* 結果画面は共通の4項目（収集物／金モグラ／モグラ発見／ランク）だけを
       共通部品で埋める。ランク計算も共通の式・基準 */
    AZUKI.fillResult(el,{collect:shellCount,total:TOTAL_SHELL,
      goldMoles:goldCount,goldTotal:TOTAL_GOLD,moles:moleCount,moleTotal:TOTAL_MOLES});
    el('resultScreen').classList.remove('hidden');
  }
  function gameOver(){
    state='over'; stopBGM(); IN.clearAllInput();
    IN.setControlsVisible(false);
    el('ovShell').textContent=shellCount+' / '+TOTAL_SHELL;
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
     共通の土台（AZUKI.stepPhysics）。ここはステージ3固有の着地（坂の
     ある地面）・お腹滑りの動き・走り dust・カメラをつなぐラッパー。
     お腹滑り中は共通物理を通さず、固有の動き（操作不能・一定速度で
     自動で滑る。左ボタンで減速できると、後ろの溶岩の流れと速度が
     ずれて切り離れて見えるため）だけをここで進める。その場合も
     重力・落下上限は共通の物理値（AZUKI.PHYS）を参照する */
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
    if(player.sliding){
      player.face=1;
      IN.jumpBuffer=0; physState.jumpBuffer=0;
      player.vx+=(SLIDE_SPEED-player.vx)*Math.min(1,dt*7);
      player.vx=Math.max(-780,Math.min(780,player.vx));
      if(player.grounded&&Math.random()<dt*16)
        burst(player.x+10,player.y+player.h-2,1,'#cfc4ae',70);
      if(player.grounded) physState.coyote=AZUKI.PHYS.COYOTE_TIME;
      if(player.grounded){ fastFall=false; IN.swipeFastFall=false; }
      var sff=fastFall||IN.swipeFastFall;
      player.vy+=AZUKI.PHYS.GRAVITY*(sff?AZUKI.PHYS.FASTFALL_GRAVITY_MULT:1)*dt;
      var scap=sff?AZUKI.PHYS.FASTFALL_CAP:AZUKI.PHYS.FALL_CAP;
      if(player.vy>scap) player.vy=scap;
      var sPrevBottom=player.y+player.h;
      player.x+=player.vx*dt; player.y+=player.vy*dt;
      player.x=Math.max(10,Math.min(WORLD_W-80,player.x));
      player.grounded=false; player.standing=null;
      if(player.vy>=0){ /* 岩の足場への着地（判定条件は共通物理と同じ） */
        for(var si=0;si<platforms.length;si++){
          var sp=platforms[si];
          if(player.x+player.w-8>sp.x&&player.x+8<sp.x+sp.w&&sPrevBottom<=sp.y+12&&player.y+player.h>=sp.y){
            if(!wasGrounded&&player.vy>420) burst(player.x+31,sp.y,6,'#e8dcc0',70);
            player.y=sp.y-player.h; player.vy=0; player.grounded=true; player.standing=sp; break;
          }
        }
      }
    } else {
      physState.jumpBuffer=IN.jumpBuffer;
      var ff=fastFall||IN.swipeFastFall;
      if(player.grounded){ fastFall=false; IN.swipeFastFall=false; ff=false; }
      AZUKI.stepPhysics(physState, dt, {
        move:move, fastFall:ff, platforms:platforms, worldW:WORLD_W,
        onJump:function(p){ sfxJump(); burst(p.x+31,p.y+p.h,7,'#e8dcc0',80); },
        onLand:function(p,pl){ burst(p.x+31,pl.y,6,'#e8dcc0',70); }
      });
      IN.jumpBuffer=physState.jumpBuffer;
    }
    /* 滑り終わった後は坂を登って戻れない：坂の下に左向きの壁を置く */
    if(lava.done&&player.x+player.w/2<SLIDE_WALL_X){
      player.x=SLIDE_WALL_X-player.w/2;
      if(player.vx<0) player.vx=0;
    }
    if(player.vy>=0&&!player.grounded){ /* 坂のある地面（高さマップ） */
      var pcx=player.x+player.w/2;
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
    /* カメラ：横・縦とも共通部品。横は滑降中だけ少し後ろ寄り（迫る
       溶岩が見えるように）、縦はステージ3の設定値（足元60%・係数4.2・
       先読み0.10・範囲-430〜0）を共通の縦カメラ部品へ渡す */
    AZUKI.followCameraXY(cam, player, dt, {w:WORLD_W,h:VH}, {w:VW,h:VH},
      {anchor:player.sliding?0.47:0.40, footAnchor:0.60, lookAheadY:0.10, easeY:4.2, minY:-430, maxY:0});
  }
  function updateFx(dt){
    AZUKI.updateFxCore(dt);
    /* 吠えの波紋の更新・モグラへの円形判定は共通の土台。ステージ3固有の
       当たり条件（金モグラは隠れていても当たる）は onBarkTouch 側で行う */
    barkSys.update(dt, moles, {onTouch:onBarkTouch});
    /* モグラは近づくと顔を出し、離れると引っ込む（共通の仕組み）。
       出ている時間と出てくる速さの個体差（linger／rise）と、金モグラの
       revealT（吠えで気づいた間だけ出す）は共通部品の設定値として渡す */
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
    updateNuts(dt);
    if(state!=='play') return; /* ヤシの実でゲームオーバーになった場合 */
    updateVents(dt);
    if(state!=='play') return; /* 噴気孔でゲームオーバーになった場合 */
    updateSlide(dt);
    updateFx(dt);
    var pcx=player.x+player.w/2, pcy=player.y+player.h/2;
    /* 収集物の取得判定は共通の仕組み。数え方と演出はステージ側 */
    AZUKI.checkCollectibles(shells, pcx, pcy, 54, function(d){
      sfxCollect(); shellCount++;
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
  /* ---------- タイルパターン（地面・足場の質感） ----------
     小さいタイルをオフスクリーンCanvasにプログラム描画し、createPatternで敷き詰める。
     地面：砂浜の砂（ビーチと夕方の浜辺）と溶岩岩（火山区間）の2種。
     足場：火山の岩。周期的な明暗の帯は付けない（質感はタイルの中だけ）。 */
  var GTW=384, GTH=120;  /* 砂タイル：幅384 × 高さ120 */
  var RTW=384, RTH=120;  /* 岩タイル：幅384 × 高さ120 */
  var PTW=128, PTH=30;   /* 足場タイル：幅128 × 高さ30（=足場の高さ） */
  var groundPat=null, rockPat=null, platPat=null;
  function makeGroundTile(){
    var c=document.createElement('canvas'); c.width=GTW; c.height=GTH;
    var t=c.getContext('2d');
    /* 砂の下地：上は明るい乾いた砂、下に行くほど少し濃く湿った色に */
    var ag=t.createLinearGradient(0,0,0,GTH);
    ag.addColorStop(0,'#f2ddab'); ag.addColorStop(0.45,'#e8cb8d'); ag.addColorStop(1,'#d3ac6b');
    t.fillStyle=ag; t.fillRect(0,0,GTW,GTH);
    /* 表面のきらめき（ごく薄い白の帯） */
    var pg=t.createLinearGradient(0,0,0,14);
    pg.addColorStop(0,'rgba(255,252,238,.75)'); pg.addColorStop(1,'rgba(255,252,238,0)');
    t.fillStyle=pg; t.fillRect(0,0,GTW,14);
    var R=tileRng(20261225), i, ox, x, y, r;
    /* 砂の濃淡ムラ */
    var pcols=['rgba(255,244,205,','rgba(196,158,102,','rgba(224,192,130,'];
    for(i=0;i<70;i++){
      x=R()*GTW; y=R()*GTH; r=3+R()*9;
      t.fillStyle=pcols[Math.floor(R()*pcols.length)]+(0.08+R()*0.14).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.5,0,0,6.29); t.fill(); }
    }
    /* 砂粒の斑点 */
    var acols=['rgba(160,124,70,','rgba(255,250,230,','rgba(190,150,95,','rgba(230,205,150,'];
    for(i=0;i<420;i++){
      x=R()*GTW; y=R()*GTH; r=0.6+R()*1.5;
      t.fillStyle=acols[Math.floor(R()*acols.length)]+(0.14+R()*0.22).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*GTW,y,r,0,6.29); t.fill(); }
    }
    /* 砂の大きなムラ（ごく薄く） */
    for(i=0;i<14;i++){
      x=R()*GTW; y=10+R()*(GTH-20); r=16+R()*30;
      t.fillStyle=(R()>0.5?'rgba(255,248,220,':'rgba(150,110,60,')+(0.03+R()*0.04).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.3,0,0,6.29); t.fill(); }
    }
    /* 小石と小さな貝の欠片（決定的な位置に数個） */
    for(i=0;i<9;i++){
      x=R()*GTW; y=8+R()*(GTH-14); r=1.6+R()*2.2;
      t.fillStyle=R()>0.5?'rgba(150,140,128,.5)':'rgba(255,235,240,.55)';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*GTW,y,r,r*0.62,0.4,0,6.29); t.fill(); }
    }
    return c;
  }
  function makeRockTile(){
    var c=document.createElement('canvas'); c.width=RTW; c.height=RTH;
    var t=c.getContext('2d');
    /* 溶岩岩の下地：上は灰をかぶって少し明るく、下に行くほど黒く締まる */
    var ag=t.createLinearGradient(0,0,0,RTH);
    ag.addColorStop(0,'#4a4550'); ag.addColorStop(0.4,'#38343f'); ag.addColorStop(1,'#26232c');
    t.fillStyle=ag; t.fillRect(0,0,RTW,RTH);
    var pg=t.createLinearGradient(0,0,0,12);
    pg.addColorStop(0,'rgba(230,220,235,.32)'); pg.addColorStop(1,'rgba(230,220,235,0)');
    t.fillStyle=pg; t.fillRect(0,0,RTW,12);
    var R=tileRng(777001), i, ox, x, y, r, s2;
    /* 岩の濃淡ムラ */
    var pcols=['rgba(120,112,128,','rgba(16,14,20,','rgba(88,80,96,'];
    for(i=0;i<60;i++){
      x=R()*RTW; y=R()*RTH; r=4+R()*11;
      t.fillStyle=pcols[Math.floor(R()*pcols.length)]+(0.08+R()*0.13).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*RTW,y,r,r*0.5,0,0,6.29); t.fill(); }
    }
    /* 小石の斑点 */
    var acols=['rgba(170,160,175,','rgba(10,9,14,','rgba(140,130,145,'];
    for(i=0;i<300;i++){
      x=R()*RTW; y=R()*RTH; r=0.6+R()*1.6;
      t.fillStyle=acols[Math.floor(R()*acols.length)]+(0.13+R()*0.2).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*RTW,y,r,0,6.29); t.fill(); }
    }
    /* 冷えた溶岩のひび（細く暗く、ところどころ微かに赤い） */
    for(i=0;i<7;i++){
      x=R()*RTW; y=R()*RTH; var hot=R()>0.72;
      t.strokeStyle=hot?'rgba(255,110,40,.26)':'rgba(8,7,11,.4)'; t.lineWidth=hot?1.4:1.8;
      t.beginPath(); t.moveTo(x,y);
      var seg=3+Math.floor(R()*3);
      for(s2=0;s2<seg;s2++){ x+=(R()-0.5)*36; y+=6+R()*14; t.lineTo(x,y); }
      t.stroke();
    }
    /* 角ばった岩の欠け */
    for(i=0;i<10;i++){
      x=R()*RTW; y=6+R()*(RTH-12); r=2+R()*3.4;
      t.fillStyle=R()>0.5?'rgba(150,142,155,.4)':'rgba(12,11,16,.45)';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*RTW,y,r,r*0.6,0.5,0,6.29); t.fill(); }
    }
    return c;
  }
  function makePlatTile(){
    var c=document.createElement('canvas'); c.width=PTW; c.height=PTH;
    var t=c.getContext('2d');
    /* 岩の足場：上面は灰色く明るく、本体は黒い溶岩岩、下縁は濃く */
    t.fillStyle='#5b5563'; t.fillRect(0,0,PTW,10);
    t.fillStyle='#3a3641'; t.fillRect(0,10,PTW,15);
    t.fillStyle='#1d1a22'; t.fillRect(0,25,PTW,5);
    var og=t.createLinearGradient(0,0,0,PTH);
    og.addColorStop(0,'rgba(255,255,255,.07)'); og.addColorStop(1,'rgba(10,8,14,.12)');
    t.fillStyle=og; t.fillRect(0,0,PTW,PTH);
    var R=tileRng(555777), i, ox, x, y, r;
    var pcols=['rgba(130,122,140,','rgba(18,16,22,','rgba(96,90,105,'];
    for(i=0;i<34;i++){
      x=R()*PTW; y=1+R()*24; r=4+R()*10;
      t.fillStyle=pcols[Math.floor(R()*pcols.length)]+(0.10+R()*0.14).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.ellipse(x+ox*PTW,y,r,r*0.34,0,0,6.29); t.fill(); }
    }
    for(i=0;i<110;i++){
      x=R()*PTW; y=R()*25; r=0.6+R()*1.1;
      t.fillStyle=(R()>0.5?'rgba(14,13,18,':'rgba(215,208,220,')+(0.14+R()*0.2).toFixed(3)+')';
      for(ox=-1;ox<=1;ox++){ t.beginPath(); t.arc(x+ox*PTW,y,r,0,6.29); t.fill(); }
    }
    /* ひび（縦の暗い線） */
    t.strokeStyle='rgba(10,9,13,.4)'; t.lineWidth=1.6;
    [0,64].forEach(function(sx2){ t.beginPath(); t.moveTo(sx2,11); t.lineTo(sx2,24); t.stroke();
      t.beginPath(); t.moveTo(sx2+PTW,11); t.lineTo(sx2+PTW,24); t.stroke(); });
    t.fillStyle='rgba(255,245,220,.14)'; t.fillRect(0,25,PTW,1);
    return c;
  }
  function ensurePatterns(){
    if(groundPat&&rockPat&&platPat) return;
    if(!groundPat) groundPat=ctx.createPattern(makeGroundTile(),'repeat');
    if(!rockPat) rockPat=ctx.createPattern(makeRockTile(),'repeat');
    if(!platPat) platPat=ctx.createPattern(makePlatTile(),'repeat');
  }
  /* 本番素材（溶岩地面タイル／岩足場タイル）のパターン。画像が読み込めた
     時点で作り、それまではプログラム描画のタイルで代替する */
  var lavaPat=null, rockplatPat=null;
  function ensureImagePatterns(){
    if(!lavaPat&&IMG['lavaground']&&IMG['lavaground'].naturalWidth)
      lavaPat=ctx.createPattern(IMG['lavaground'],'repeat');
    if(!rockplatPat&&IMG['rockplat']&&IMG['rockplat'].naturalWidth)
      rockplatPat=ctx.createPattern(IMG['rockplat'],'repeat');
  }
  /* 背景は本番素材3枚（ビーチと火山の遠景／山頂の眺望／夕方の浜辺）。
     区間の境目ではパッと切り替えず、境目をまたぐ幅の中で下の絵の上に
     次の絵を薄く重ねてフェードさせる。ビーチ→山頂は山頂プラトー手前で、
     山頂→夕方はお腹滑りの滑降中に重なり、滑り降りる間に夕方へ移る */
  var bgSummitW=0, bgDuskW=0;
  function drawBgLayer(im,alpha){
    if(!im||!im.naturalWidth||alpha<=0.001) return;
    /* 引き伸ばし禁止：比率を保ち高さ=VHに合わせ、視差で流す（タイリングなし） */
    var dispW=VH*im.naturalWidth/im.naturalHeight;
    var offX=cam.x*((dispW-VW)/(WORLD_W-VW));
    ctx.save(); ctx.globalAlpha=Math.min(1,alpha);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(im,-offX,0,dispW,VH);
    ctx.restore(); ctx.imageSmoothingEnabled=false;
  }
  function drawBackground(){
    ctx.fillStyle='#2c3550'; ctx.fillRect(0,0,VW,VH);
    var camCx=cam.x+VW/2;
    var tSummit=smooth01((camCx-8700)/1100); /* 8700〜9800でビーチ→山頂 */
    var tDusk=smooth01((camCx-12400)/2300);   /* 12400〜14700（滑降中）で山頂→夕方 */
    bgSummitW=tSummit; bgDuskW=tDusk;
    drawBgLayer(IMG['bg-beach'],1);
    drawBgLayer(IMG['bg-summit'],tSummit);
    drawBgLayer(IMG['bg-dusk'],tDusk);
  }
  function smooth01(t){ t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); }
  function mixC(a,b,t){
    return 'rgb('+Math.round(a[0]+(b[0]-a[0])*t)+','+Math.round(a[1]+(b[1]-a[1])*t)+','+Math.round(a[2]+(b[2]-a[2])*t)+')';
  }
  function drawRidge(par,baseY,amp,color,seed){
    ctx.fillStyle=color;
    ctx.beginPath(); ctx.moveTo(-4,VH+4);
    for(var sx=-4;sx<=VW+16;sx+=16){
      var wx=cam.x*par+sx;
      var y=baseY+Math.sin(wx*0.004+seed)*amp+Math.sin(wx*0.0113+seed*2.7)*amp*0.45;
      ctx.lineTo(sx,y);
    }
    ctx.lineTo(VW+4,VH+4); ctx.closePath(); ctx.fill();
  }
  /* 隣の火口のある峰：山頂付近で奥に見える。火口の溶岩の光、斜面を伝う
     溶岩の筋、立ちのぼる煙つき */
  function drawCraterPeak(sx){
    var baseY=470, rimY=64, rimHW=86;
    ctx.fillStyle='#3a3342';
    ctx.beginPath();
    ctx.moveTo(sx-330,baseY);
    ctx.quadraticCurveTo(sx-190,baseY-190,sx-rimHW,rimY+18);
    ctx.quadraticCurveTo(sx-rimHW*0.45,rimY+34,sx,rimY+30);
    ctx.quadraticCurveTo(sx+rimHW*0.45,rimY+34,sx+rimHW,rimY+18);
    ctx.quadraticCurveTo(sx+190,baseY-190,sx+330,baseY);
    ctx.closePath(); ctx.fill();
    var gl=ctx.createRadialGradient(sx,rimY+26,4,sx,rimY+26,86);
    gl.addColorStop(0,'rgba(255,166,60,.8)');
    gl.addColorStop(0.5,'rgba(255,110,26,.35)');
    gl.addColorStop(1,'rgba(255,110,26,0)');
    ctx.fillStyle=gl; ctx.beginPath(); ctx.arc(sx,rimY+26,86,0,6.29); ctx.fill();
    ctx.fillStyle='#ffb347';
    ctx.beginPath(); ctx.ellipse(sx,rimY+27,rimHW*0.42,8,0,0,6.29); ctx.fill();
    ctx.fillStyle='#ff7a1a';
    ctx.beginPath(); ctx.ellipse(sx,rimY+28,rimHW*0.3,5.5,0,0,6.29); ctx.fill();
    /* 斜面を伝う溶岩の筋（遠くで光る） */
    ctx.save();
    ctx.strokeStyle='rgba(255,140,40,.85)'; ctx.lineWidth=3.4; ctx.lineCap='round';
    ctx.shadowColor='rgba(255,120,20,.9)'; ctx.shadowBlur=8;
    ctx.beginPath(); ctx.moveTo(sx+30,rimY+34);
    ctx.quadraticCurveTo(sx+86,rimY+130,sx+64,rimY+220);
    ctx.quadraticCurveTo(sx+52,rimY+280,sx+92,rimY+330);
    ctx.stroke(); ctx.restore();
    /* 煙：ゆっくり立ちのぼる灰色の丸 */
    for(var i=0;i<5;i++){
      var ph=((animTime*0.14)+i*0.21)%1;
      var px=sx+Math.sin(animTime*0.7+i*1.9)*10+ph*22;
      var py=rimY+8-ph*120;
      ctx.fillStyle='rgba(96,88,102,'+((1-ph)*0.4).toFixed(2)+')';
      ctx.beginPath(); ctx.arc(px,py,10+ph*24,0,6.29); ctx.fill();
    }
  }
  /* 火山の背景レイヤー：ビーチの背景画の上に重ねる。登るにつれて空が
     深くなり、遠くの海や稜線が下に沈んで小さくなっていく（高度感）。
     山頂では海の上に虹がかかり、隣の火口が見える。下りでは徐々に
     薄れて夕方の浜辺の背景に戻る */
  function drawVolcanoBg(){
    var camCx=cam.x+VW/2;
    var blend=smooth01((camCx-(VOLC_X0-500))/800)*(1-smooth01((camCx-13000)/1800));
    if(blend<0.02) return;
    var climbT=Math.max(0,Math.min(1,(camCx-VOLC_X0)/(SUMMIT_X-VOLC_X0)));
    var summitT=smooth01((camCx-10300)/700)*(1-smooth01((camCx-12400)/800));
    ctx.save(); ctx.globalAlpha=blend;
    /* 空：高度が上がるほど深い青紫へ */
    var sky=ctx.createLinearGradient(0,0,0,VH);
    sky.addColorStop(0,mixC([110,146,186],[40,46,92],climbT));
    sky.addColorStop(0.6,mixC([168,190,205],[104,92,138],climbT));
    sky.addColorStop(1,mixC([205,216,214],[150,120,140],climbT));
    ctx.fillStyle=sky; ctx.fillRect(0,0,VW,VH);
    /* 遠くの海：登るほど下へ下がり、薄く小さく見える（高くなった分、沈み込みを強める） */
    var seaY=428-380*climbT, seaH=44-16*climbT;
    var sg=ctx.createLinearGradient(0,seaY,0,seaY+seaH);
    sg.addColorStop(0,'rgba(126,186,226,.95)'); sg.addColorStop(1,'rgba(64,120,180,.9)');
    ctx.fillStyle=sg; ctx.fillRect(0,seaY,VW,seaH);
    ctx.fillStyle='rgba(255,255,255,.35)';
    for(var si=0;si<7;si++){
      var sxp=(si*173+((cam.x*0.12)%173))%(VW+60)-30;
      ctx.fillRect(sxp,seaY+6+((si*29)%Math.max(8,Math.round(seaH)-12)),16+((si*13)%20),1.6);
    }
    /* 遠くの小島（視差でゆっくり流れる） */
    ctx.fillStyle='rgba(52,74,86,.75)';
    var islX=VW*0.72-((cam.x*0.1)%(VW+300))+150;
    ctx.beginPath(); ctx.ellipse(islX,seaY+seaH*0.4,44-18*climbT,9-3*climbT,0,0,6.29); ctx.fill();
    /* 山肌の稜線（2層）：登るほど下へ沈んでいく */
    drawRidge(0.22,452+150*climbT,26,'#4c4353',3.1);
    drawRidge(0.42,486+185*climbT,20,'#332c3c',7.7);
    /* 山頂：海の上の虹 */
    if(summitT>0.02){
      ctx.save(); ctx.globalAlpha=blend*0.55*summitT; ctx.lineWidth=9;
      var rbCols=['#ff6b6b','#ffa94d','#ffe066','#69db7c','#4dabf7','#9775fa'];
      for(var ri=0;ri<rbCols.length;ri++){
        ctx.strokeStyle=rbCols[ri];
        ctx.beginPath(); ctx.arc(VW*0.66,545,428-ri*10,Math.PI*1.08,Math.PI*1.62); ctx.stroke();
      }
      ctx.restore();
    }
    /* 隣の火口のある峰（視差つきで山頂付近に現れる） */
    var craterSX=5650-cam.x*0.5;
    if(craterSX>-360&&craterSX<VW+360) drawCraterPeak(craterSX);
    ctx.restore();
  }
  function groundPath(topOnly){
    /* 地面の輪郭を6pxごとにサンプルしたパス（画面座標）。
       topOnly=false なら下まで閉じた塗り用、true なら縁の線用 */
    var p=new Path2D(), started=false, firstX=0, lastX=0, wx, gy;
    for(wx=cam.x-24;wx<=cam.x+VW+24;wx+=6){
      gy=groundTopAt(wx);
      if(!isFinite(gy)){ started=false; continue; }
      var sx=wx-cam.x;
      if(!started){ p.moveTo(sx,gy-3); firstX=sx; started=true; }
      else p.lineTo(sx,gy-3);
      lastX=sx;
    }
    if(!topOnly){ p.lineTo(lastX,cam.y+VH+4); p.lineTo(firstX,cam.y+VH+4); p.closePath(); }
    return p;
  }
  function drawGround(){
    ensurePatterns(); ensureImagePatterns();
    /* 地面の輪郭パスでクリップし、模様はワールド座標に固定したタイルで塗る。
       区間（砂浜／溶岩岩／砂浜）ごとに帯で区切って素材を変えるが、輪郭パスは
       1本なので坂や段差のつなぎ目に段差は出ない。溶岩岩の帯は本番素材の
       溶岩地面タイル（384×81）を使い、本体の繰り返しに加えて、地面の
       輪郭に沿った帯をタイル上端で描き直して表面の質感をそろえる */
    var yBot=cam.y+VH+4, yTop=cam.y-8;
    var full=groundPath(false), top=groundPath(true);
    var bands=[
      {x0:-100000,x1:ROCK_X0,pat:groundPat,tile:GTW,edge:'rgba(255,250,228,.55)'},
      {x0:ROCK_X0,x1:ROCK_X1,pat:(lavaPat||rockPat), tile:(lavaPat?384:RTW),edge:'rgba(216,200,208,.42)'},
      {x0:ROCK_X1,x1:100000, pat:groundPat,tile:GTW,edge:'rgba(255,250,228,.55)'}
    ];
    bands.forEach(function(b){
      var bx0=b.x0-cam.x, bx1=b.x1-cam.x;
      if(bx1<-30||bx0>VW+30) return;
      ctx.save();
      ctx.beginPath(); ctx.rect(bx0,yTop,bx1-bx0,(yBot+16)-yTop); ctx.clip();
      ctx.clip(full);
      var offX=-(((cam.x%b.tile)+b.tile)%b.tile);
      ctx.translate(offX,0);
      ctx.fillStyle=b.pat;
      ctx.fillRect(-offX-24,yTop,VW+96,(yBot+24)-yTop);
      ctx.restore();
      /* 地面の縁のハイライト（砂は明るい乾いた縁、岩は灰色の縁） */
      ctx.save();
      ctx.beginPath(); ctx.rect(bx0,yTop,bx1-bx0,(yBot+16)-yTop); ctx.clip();
      ctx.strokeStyle=b.edge; ctx.lineWidth=2; ctx.lineCap='round';
      ctx.stroke(top);
      ctx.restore();
    });
    drawGroundBlend(full,top,yBot);
    drawLavaSurface();
  }
  /* ---------- 地面の継ぎ目のぼかし ----------
     砂浜⇔溶岩岩の境目（ROCK_X0／ROCK_X1）で質感が線でパッと切り替わら
     ないよう、境目の前後 BLEND_W の範囲でぼかす：
     1) 帯全体をまず「元の質感」で不透明に塗り直し、土台の帯同士の縦の
        切り替わり（境目の縦線）を完全に隠す
     2)「先の質感」はオフスクリーンに描いて横グラデーションのマスクで
        抜いてから重ねる。帯の両端で透明度が必ず0→1へ連続に変わるので、
        帯の端にも境目にも縦の線は出ない
     3) 地面の縁ハイライトの色もグラデーションでつなぐ
     4) 境目付近に反対側の素材の斑点を、境目をまたいで広めに散らす
        （砂側には岩の小石、岩側には砂粒の名残）。位置は決定的乱数で固定 */
  var BLEND_W=260;
  var blendCv=null, blendCx=null;
  function drawGroundBlend(full,top,yBot){
    var rockPatCur=(lavaPat||rockPat), rockTile=(lavaPat?384:RTW), rockTileH=(lavaPat?81:RTH);
    var zones=[
      {cx:ROCK_X0, fromPat:groundPat, fromTile:GTW, fromTileH:GTH,
       toPat:rockPatCur, toTile:rockTile, toTileH:rockTileH,
       edgeFrom:'rgba(255,250,228,.55)', edgeTo:'rgba(216,200,208,.42)',
       inv:'rgba(40,36,46,', rem:'rgba(242,221,171,'},
      {cx:ROCK_X1, fromPat:rockPatCur, fromTile:rockTile, fromTileH:rockTileH,
       toPat:groundPat, toTile:GTW, toTileH:GTH,
       edgeFrom:'rgba(216,200,208,.42)', edgeTo:'rgba(255,250,228,.55)',
       inv:'rgba(242,221,171,', rem:'rgba(40,36,46,'}
    ];
    if(!blendCv){ blendCv=document.createElement('canvas'); blendCx=blendCv.getContext('2d'); }
    zones.forEach(function(z){
      var x0=z.cx-BLEND_W, x1=z.cx+BLEND_W, zw=x1-x0;
      var sx0=x0-cam.x, sx1=x1-cam.x;
      if(sx1<-40||sx0>VW+40) return;
      var yTop=cam.y-8, hgt=(yBot+16)-yTop;
      /* 1) 帯全体を「元の質感」で不透明に塗り直す（土台の縦線を隠す） */
      ctx.save();
      ctx.beginPath(); ctx.rect(sx0,yTop,zw,hgt); ctx.clip();
      ctx.clip(full);
      var offX=-(((cam.x%z.fromTile)+z.fromTile)%z.fromTile);
      ctx.translate(offX,0);
      ctx.fillStyle=z.fromPat;
      ctx.fillRect(sx0-offX,yTop,zw,hgt);
      ctx.restore();
      /* 2)「先の質感」をグラデーションマスク付きで重ねる */
      blendCv.width=zw; blendCv.height=Math.ceil(hgt);
      var c2=blendCx;
      var ox=-(((x0%z.toTile)+z.toTile)%z.toTile);
      var oy=-(((yTop%z.toTileH)+z.toTileH)%z.toTileH);
      c2.save();
      c2.translate(ox,oy);
      c2.fillStyle=z.toPat;
      c2.fillRect(-ox,-oy,zw,Math.ceil(hgt));
      c2.restore();
      c2.globalCompositeOperation='destination-out';
      var mg=c2.createLinearGradient(0,0,zw,0);
      mg.addColorStop(0,'rgba(0,0,0,1)');
      mg.addColorStop(1,'rgba(0,0,0,0)');
      c2.fillStyle=mg; c2.fillRect(0,0,zw,Math.ceil(hgt));
      c2.globalCompositeOperation='source-over';
      ctx.save();
      ctx.beginPath(); ctx.rect(sx0,yTop,zw,hgt); ctx.clip();
      ctx.clip(full);
      ctx.drawImage(blendCv,sx0,yTop);
      ctx.restore();
      /* 3) 縁ハイライトの色グラデーション */
      var eg=ctx.createLinearGradient(sx0,0,sx1,0);
      eg.addColorStop(0,z.edgeFrom); eg.addColorStop(1,z.edgeTo);
      ctx.save();
      ctx.beginPath(); ctx.rect(sx0,yTop,sx1-sx0,hgt); ctx.clip();
      ctx.strokeStyle=eg; ctx.lineWidth=2; ctx.lineCap='round';
      ctx.stroke(top);
      ctx.restore();
      /* 4) 境目付近の斑点（境目をまたいで広めに散らし、端では薄く消える） */
      var R=tileRng(z.cx*7+13);
      for(var i=0;i<170;i++){
        var fx=(R()*2-1)*1.7; /* 境目からの相対位置 -1.7..1.7（帯より広い） */
        var wx2=z.cx+fx*BLEND_W;
        var gy=groundTopAt(wx2); if(!isFinite(gy)) continue;
        var near=1-Math.abs(fx)/1.7;
        var a2=(0.08+0.32*near)*(0.4+0.6*R());
        ctx.fillStyle=(fx<0?z.inv:z.rem)+a2.toFixed(3)+')';
        var r2=0.8+R()*2.4*(0.6+near*0.7);
        ctx.beginPath();
        ctx.ellipse(wx2-cam.x,gy+2+Math.pow(R(),1.7)*90,r2,r2*0.55,R()*3,0,6.29);
        ctx.fill();
      }
    });
  }
  /* 溶岩地面タイルの表面帯：火山区間だけ、地面の輪郭に沿ってタイルを
     ワールド座標固定（x mod 384）で6pxずつ切り貼りし、タイル上端の
     表面が常に地面の上面に来るようにする。両端は継ぎ目のぼかし幅の
     中で薄く出し入れして、表面帯も線で切り替わらないようにする */
  function drawLavaSurface(){
    var im=IMG['lavaground']; if(!im||!im.naturalWidth) return;
    var TW=384, TH=81;
    var x0=Math.max(cam.x-24,ROCK_X0-BLEND_W), x1=Math.min(cam.x+VW+24,ROCK_X1+BLEND_W);
    ctx.save(); ctx.imageSmoothingEnabled=true;
    /* 切り貼りの格子はカメラ基準ではなくワールド座標の6px格子に固定する。
       カメラ基準だとカメラが動くたびに切り出す位置（位相）がずれ、斜面で
       表面の模様がモザイク状にチラついて見えた */
    for(var wx=Math.ceil(x0/6)*6;wx<x1;wx+=6){
      var gy=groundTopAt(wx); if(!isFinite(gy)) continue;
      var al=1;
      if(wx<ROCK_X0+BLEND_W) al=Math.min(al,smooth01((wx-(ROCK_X0-BLEND_W))/(2*BLEND_W)));
      if(wx>ROCK_X1-BLEND_W) al=Math.min(al,1-smooth01((wx-(ROCK_X1-BLEND_W))/(2*BLEND_W)));
      if(al<=0.01) continue;
      ctx.globalAlpha=al;
      var srcX=((wx%TW)+TW)%TW, dx=Math.round(wx-cam.x), dy=Math.round(gy-3);
      var w1=Math.min(6,TW-srcX);
      ctx.drawImage(im,srcX,0,w1,TH,dx,dy,w1,TH);
      if(w1<6) ctx.drawImage(im,0,0,6-w1,TH,dx+w1,dy,6-w1,TH);
    }
    ctx.restore(); ctx.imageSmoothingEnabled=false;
  }
  /* ヤシの木：本番素材（263×430）を原寸で描く。幹の根元が地面に来る
     よう足元基準で、木の中心は treeX+18 に置く。落ちる実は素材の中の
     実の房の中心（treeX+33・gy-271）から落ちてくる（buildLevel 参照）。
     素材が無い時だけ従来のプログラム描画 */
  function drawPalm(n){
    var sx=n.treeX-cam.x; if(sx<-340||sx>VW+340) return;
    var gy=n.gy;
    if(IMG['palm']&&IMG['palm'].naturalWidth){
      ctx.fillStyle='rgba(60,40,10,.22)';
      ctx.beginPath(); ctx.ellipse(sx+6,gy+5,30,6,0,0,6.29); ctx.fill();
      drawSpriteNat('palm',sx+18,gy+6,false,1);
      return;
    }
    var topX=sx+18, topY=gy-190;
    ctx.fillStyle='rgba(60,40,10,.22)';
    ctx.beginPath(); ctx.ellipse(sx+6,gy+5,26,5,0,0,6.29); ctx.fill();
    /* 幹（少し傾いた曲線） */
    ctx.strokeStyle='#8a6136'; ctx.lineCap='round'; ctx.lineWidth=10;
    ctx.beginPath(); ctx.moveTo(sx,gy+6);
    ctx.quadraticCurveTo(sx+4,gy-100,topX,topY+8); ctx.stroke();
    ctx.strokeStyle='rgba(90,58,24,.5)'; ctx.lineWidth=2;
    for(var ri=1;ri<=4;ri++){
      var ry=gy-ri*44, rx=sx+16*(ri/4.4);
      ctx.beginPath(); ctx.moveTo(rx-6,ry); ctx.lineTo(rx+6,ry-3); ctx.stroke();
    }
    /* 葉（放射状に垂れる） */
    var fronds=[[-64,-34],[-38,-52],[0,-60],[38,-52],[64,-34],[84,-12],[-84,-12]];
    ctx.strokeStyle='#3f9e4d'; ctx.lineWidth=5;
    fronds.forEach(function(f){
      ctx.beginPath(); ctx.moveTo(topX,topY+4);
      ctx.quadraticCurveTo(topX+f[0]*0.6,topY+f[1],topX+f[0],topY+f[1]+34);
      ctx.stroke();
    });
    ctx.strokeStyle='rgba(27,110,46,.75)'; ctx.lineWidth=2.4;
    fronds.forEach(function(f){
      ctx.beginPath(); ctx.moveTo(topX,topY+4);
      ctx.quadraticCurveTo(topX+f[0]*0.6,topY+f[1]+5,topX+f[0]*0.94,topY+f[1]+37);
      ctx.stroke();
    });
    /* 葉の下の実の房（飾りの2個。落ちる実は drawNut が描く） */
    ctx.fillStyle='#5f4520';
    ctx.beginPath(); ctx.arc(topX-11,topY+17,7.5,0,6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(topX+12,topY+19,7,0,6.29); ctx.fill();
  }
  /* ヤシの実：ぶら下がり→予告（大きく揺れる＋真下の影と収縮する輪）→落下→跳ねて消える。
     予告中は茎についたまま揺れるので「まだ落ちていない」ことが見て分かる */
  function drawNut(n){
    if(n.state==='gone') return;
    var sx=n.x-cam.x; if(sx<-90||sx>VW+90) return;
    if(n.state==='warn'){
      /* 予告：真下に最初からはっきりした影＋落ちるまでの残り時間を示す収縮リング */
      var pr=1-n.t/n.warnDur;
      ctx.fillStyle='rgba(40,26,6,.52)';
      ctx.beginPath(); ctx.ellipse(sx,n.gy+4,17,5.5,0,0,6.29); ctx.fill();
      ctx.strokeStyle='rgba(216,49,49,.85)'; ctx.lineWidth=3;
      ctx.beginPath(); ctx.ellipse(sx,n.gy+4,31-pr*14,10-pr*4,0,0,6.29); ctx.stroke();
    }
    if(n.state==='fall'){ /* 落下中も落ちてくる場所が分かるよう影を残す */
      ctx.fillStyle='rgba(40,26,6,.45)';
      ctx.beginPath(); ctx.ellipse(sx,n.gy+4,15,5,0,0,6.29); ctx.fill();
    }
    var jx=0, jy=0;
    if(n.state==='warn'){
      /* 予告の大きな揺れ：時間が進むほど振れ幅が増える（予告時間で3往復ほど） */
      var wp=1-n.t/n.warnDur;
      jx=Math.sin(tNow*0.022)*(5+6*wp);
      jy=-Math.abs(Math.sin(tNow*0.022))*2;
    }
    else if(n.state==='hang') jx=Math.sin(tNow*0.002+n.treeX)*1.2;
    var cxp=sx+jx, cyp=n.y+jy;
    /* 実の本体は本番素材（36×36）を中心基準で描く。ぶら下がっている間は
       木の素材の実の房の位置に重なり、そこから揺れて落ちていく */
    drawSpriteCNat('coconut',cxp,cyp,0);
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
      ensurePatterns(); ensureImagePatterns();
      /* 足場の質感は本番素材の岩タイル（256×64）をワールド座標固定で敷く。
         素材が無い時だけ従来のプログラム描画タイル */
      if(rockplatPat) fillWorldPattern(rockplatPat,sx,p.y,p.w,30,p.x,256,9);
      else fillWorldPattern(platPat,sx,p.y,p.w,30,p.x,PTW,9);
      var th=hash(p.x*0.371+11.3);
      ctx.fillStyle=th>0.5?'rgba(255,250,240,'+((th-0.5)*0.14).toFixed(3)+')':'rgba(40,40,60,'+((0.5-th)*0.14).toFixed(3)+')';
      rr(sx,p.y,p.w,30,9); ctx.fill();
      ctx.strokeStyle='#211e27'; ctx.lineWidth=2.5; rr(sx,p.y,p.w,30,9); ctx.stroke();
    });
  }
  /* ---------- 噴気孔の描画：地面の裂け目＋湯気 ----------
     予告中は小さな湯気が少しずつ強くなり、噴出中は白い湯気の柱が立つ。
     裂け目の内側は、噴出が近いほど赤く光る */
  function drawVent(v){
    var sx=v.x-cam.x; if(sx<-170||sx>VW+170) return;
    var gy=v.gy, t=ventPhaseT(v);
    var warn=(t<VENT_WARN), erupting=(t>=VENT_WARN&&t<VENT_ERUPT);
    /* 裂け目は本番素材（150×90）を地面に置く。素材の中の光る割れ目の
       中心（左から73・上から58）が、湯気の噴き出す位置（v.x, gy）に
       来るよう合わせる。予告の湯気はプログラム描画、噴出は本番素材 */
    var vim=IMG['vent'];
    if(vim&&vim.naturalWidth){
      ctx.save(); ctx.imageSmoothingEnabled=true;
      ctx.drawImage(vim,Math.round(sx-73),Math.round(gy-58));
      ctx.restore(); ctx.imageSmoothingEnabled=false;
    } else {
      ctx.strokeStyle='#17131c'; ctx.lineWidth=4; ctx.lineCap='round';
      ctx.beginPath();
      ctx.moveTo(sx-24,gy+3); ctx.lineTo(sx-12,gy-1); ctx.lineTo(sx-3,gy+3);
      ctx.lineTo(sx+6,gy-1); ctx.lineTo(sx+15,gy+3); ctx.lineTo(sx+25,gy);
      ctx.stroke();
      if(warn||erupting){
        var heat=erupting?0.85:(0.25+0.45*(t/VENT_WARN));
        ctx.strokeStyle='rgba(255,110,30,'+heat.toFixed(2)+')'; ctx.lineWidth=1.8;
        ctx.beginPath(); ctx.moveTo(sx-16,gy+2); ctx.lineTo(sx+16,gy+2); ctx.stroke();
      }
    }
    if(warn){ /* 予告：小さな湯気がだんだん強くなり、「！」マークも出る */
      var wp=t/VENT_WARN;
      for(var i=0;i<3;i++){
        var ph=((animTime*0.9)+i*0.37+v.off)%1;
        var px=sx+(i-1)*8+Math.sin(animTime*3+i*2.1)*2.5;
        var py=gy-6-ph*(16+16*wp);
        ctx.fillStyle='rgba(245,250,250,'+((1-ph)*(0.25+0.4*wp)).toFixed(2)+')';
        ctx.beginPath(); ctx.arc(px,py,3+ph*5+wp*2,0,6.29); ctx.fill();
      }
      /* 噴出予告の「！」：ヤシの実の落下予告の「！」と全く同じデザイン
         （黄色 #ffd94d・濃い茶色の縁取り6px・52px）に統一する。
         今後の危険の注意は全てこの「！」を使う。噴出が近いほど
         小さく跳ねて知らせる（噴出自体の大きさは変えない） */
      var bangY=gy-72-Math.abs(Math.sin(animTime*6+v.off))*4;
      ctx.save();
      ctx.globalAlpha=0.55+0.45*wp;
      ctx.font='800 52px "M PLUS Rounded 1c",sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.lineWidth=6; ctx.strokeStyle='rgba(60,35,5,.75)';
      ctx.strokeText('!',sx,bangY);
      ctx.fillStyle='#ffd94d';
      ctx.fillText('!',sx,bangY);
      ctx.restore();
      ctx.textBaseline='alphabetic';
    }
    if(erupting){ /* 噴出：本番素材（130×190、湯気の柱＋下部の溶岩の粒）を
       裂け目の位置から表示し、拡大とフェードで動きを付ける */
      var et=(t-VENT_WARN)/(VENT_ERUPT-VENT_WARN);
      var eim=IMG['eruption'];
      if(eim&&eim.naturalWidth){
        var grow=Math.min(1,et*3); /* 立ち上がり：最初にぐっと伸びる */
        var tail=et>0.82?Math.max(0.2,1-(et-0.82)*4):1; /* 終わりは萎んで消える */
        var esc=(0.45+0.55*grow)*tail;
        var eal=Math.min(1,et*8)*(et>0.82?Math.max(0,1-(et-0.82)*5):1);
        ctx.save(); ctx.globalAlpha=eal; ctx.imageSmoothingEnabled=true;
        ctx.translate(Math.round(sx),Math.round(gy+2));
        ctx.scale(esc,esc);
        ctx.drawImage(eim,-65,-190);
        ctx.restore(); ctx.imageSmoothingEnabled=false;
      } else { /* 素材が無い時だけ従来のプログラム描画 */
        var hgt=158*Math.min(1,et*3)*(et>0.82?Math.max(0.25,1-(et-0.82)*4):1);
        for(var j=0;j<9;j++){
          var fy=gy-12-j*(hgt/8.5);
          var fr=9+j*2.4, fa=0.5-j*0.045;
          if(fa<=0) continue;
          var fx2=sx+Math.sin(animTime*7+j*1.35+v.off)*3.5;
          ctx.fillStyle=(j%2)?'rgba(238,244,246,'+fa.toFixed(2)+')':'rgba(214,226,232,'+fa.toFixed(2)+')';
          ctx.beginPath(); ctx.arc(fx2,fy,fr,0,6.29); ctx.fill();
        }
        ctx.fillStyle='rgba(250,253,253,.75)';
        ctx.beginPath(); ctx.ellipse(sx,gy-4,24,6,0,0,6.29); ctx.fill();
      }
    } else if(!warn&&Math.random()<0.006){ /* 待機中もたまに小さく湯気が漏れる */
      particles.push({x:v.x+(Math.random()-0.5)*14,y:gy-6,vx:4,vy:-34-Math.random()*22,
        t:0,life:0.7,color:'#eef4f4',size:2.6,grav:-40});
    }
  }
  /* ---------- 追ってくる溶岩の描画 ----------
     本番素材（左上から右下へ斜めに流れる溶岩の川）を、坂の斜面に沿った
     帯として敷く合わせ技。帯のテクスチャは素材を川の向きが水平になる
     よう回して切り出したタイルで、時間で下流へずらし続けて「表面が
     流れ続ける」ように見せる。先端は素材の滴る先端部をそのまま置き、
     落ちる滴をプログラムで補う。追いつかれ判定は updateSlide 側で不変 */
  var LAVA_E={x:71,y:42}, LAVA_T={x:1047,y:484}; /* 素材内の川の入口中心と先端 */
  var LAVA_A=Math.atan2(LAVA_T.y-LAVA_E.y,LAVA_T.x-LAVA_E.x); /* 素材内の川の向き */
  var lavaTex=null, lavaTexMid=0;
  function buildLavaTex(){
    if(lavaTex) return;
    var im=IMG['lavaflow']; if(!im||!im.naturalWidth) return;
    var W=im.naturalWidth, H=im.naturalHeight;
    var cos=Math.cos(LAVA_A), sin=Math.sin(LAVA_A);
    var cw=Math.ceil(W*cos+H*sin), chh=Math.ceil(W*sin+H*cos);
    var c=document.createElement('canvas'); c.width=cw; c.height=chh;
    var g=c.getContext('2d');
    g.translate(cw/2,chh/2); g.rotate(-LAVA_A); g.drawImage(im,-W/2,-H/2);
    function rp(p){ var dx=p.x-W/2, dy=p.y-H/2;
      return {x:cos*dx+sin*dy+cw/2, y:-sin*dx+cos*dy+chh/2}; }
    var pe=rp(LAVA_E), pt=rp(LAVA_T), flowY=(pe.y+pt.y)/2;
    var x0=Math.max(0,Math.floor(pe.x)), x1=Math.min(cw,Math.ceil(pt.x));
    var y0=Math.max(0,Math.floor(flowY-175)), y1=Math.min(chh,Math.ceil(flowY+115));
    var tile=document.createElement('canvas'); tile.width=x1-x0; tile.height=y1-y0;
    tile.getContext('2d').drawImage(c,x0,y0,x1-x0,y1-y0,0,0,x1-x0,y1-y0);
    lavaTex=tile; lavaTexMid=flowY-y0;
  }
  function drawLava(){
    if(!lava.active||lava.x<-4000) return;
    var front=lava.x, fsx=front-cam.x, fgy=groundBaseAt(front);
    buildLavaTex();
    var slopeA=Math.atan2(groundBaseAt(front+50)-groundBaseAt(front-50),100);
    var LINE_Y=-70; /* 川の中心線を地面より少し上に置き、帯の底を斜面に接させる */
    ctx.save();
    ctx.translate(fsx,fgy); ctx.rotate(slopeA);
    if(lavaTex){
      /* 帯：斜面に沿って敷き、テクスチャだけを下流へ流し続ける */
      var tw=lavaTex.width, th=lavaTex.height;
      var bx0=-1280, bx1=-100, dy=LINE_Y-lavaTexMid;
      ctx.save();
      ctx.beginPath(); ctx.rect(bx0,LINE_Y-260,bx1-bx0,300); ctx.clip();
      ctx.imageSmoothingEnabled=true;
      var off=(animTime*300)%tw;
      for(var tx=bx0-tw+off;tx<bx1;tx+=tw) ctx.drawImage(lavaTex,Math.round(tx),Math.round(dy));
      ctx.restore();
    }
    var im=IMG['lavaflow'];
    if(im&&im.naturalWidth){
      /* 先端：素材の滴る先端部（右端300px）を、川の向きをそろえて先頭に重ねる */
      ctx.save();
      ctx.translate(0,LINE_Y); ctx.rotate(-LAVA_A);
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(im,850,0,300,560,850-LAVA_T.x,-LAVA_T.y,300,560);
      ctx.restore();
      /* 先端から落ちる滴（プログラム）：周期的に伸びながら落ちて消える */
      for(var i=0;i<3;i++){
        var cyc=((animTime*0.9)+i*0.37)%1;
        var dx2=-16+i*22+Math.sin(i*7.3)*5;
        var dy2=-8+cyc*cyc*62;
        var al=cyc<0.75?0.95:Math.max(0,0.95-(cyc-0.75)*3.8);
        ctx.fillStyle='rgba(255,'+(140+Math.round(60*(1-cyc)))+',30,'+al.toFixed(2)+')';
        ctx.beginPath(); ctx.ellipse(dx2,dy2,3.4,6.5+cyc*4,0,0,6.29); ctx.fill();
        ctx.fillStyle='rgba(255,214,110,'+(al*0.9).toFixed(2)+')';
        ctx.beginPath(); ctx.ellipse(dx2,dy2-2,1.7,3.2,0,0,6.29); ctx.fill();
      }
    }
    ctx.restore(); ctx.imageSmoothingEnabled=false;
  }
  /* ---------- 夕方オーバーレイ（画面座標で描く） ----------
     最後の島の祭り区間に入ると画面全体が夕方の色合い（紫〜橙の
     グラデーション）に変わる。festivalFade は区間への出入りで滑らかに変わる */
  function drawEvening(){
    if(festivalFade<0.01) return;
    /* 夕方背景へのフェード（bgDuskW）が進むほど、この色づけは役目を
       終えて薄くなる。滑降中の色移行が二重にかからないようにする */
    var a=festivalFade*(1-0.55*bgDuskW);
    if(a<0.01) return;
    var g=ctx.createLinearGradient(0,0,0,VH);
    g.addColorStop(0,'rgba(122,62,140,'+(0.20*a).toFixed(3)+')');
    g.addColorStop(0.42,'rgba(255,122,52,'+(0.13*a).toFixed(3)+')');
    g.addColorStop(0.75,'rgba(255,166,66,'+(0.10*a).toFixed(3)+')');
    g.addColorStop(1,'rgba(70,30,60,'+(0.16*a).toFixed(3)+')');
    ctx.fillStyle=g; ctx.fillRect(0,0,VW,VH);
    var sg=ctx.createRadialGradient(VW*0.72,VH*0.42,10,VW*0.72,VH*0.42,340);
    sg.addColorStop(0,'rgba(255,190,90,'+(0.20*a).toFixed(3)+')');
    sg.addColorStop(1,'rgba(255,190,90,0)');
    ctx.fillStyle=sg; ctx.fillRect(0,0,VW,VH);
  }
  function drawPlumerias(){
    shells.forEach(function(d){
      if(d.taken) return;
      var sx=d.x-cam.x; if(sx<-50||sx>VW+50) return;
      var y=d.y+Math.sin(tNow*0.004+d.ph)*4;
      ctx.save();
      ctx.shadowColor=d.gold?'rgba(255,200,40,.95)':'rgba(255,190,215,.85)';
      ctx.shadowBlur=d.gold?16:9;
      drawSpriteCNat(d.gold?'plumeria-gold':'plumeria',sx,y,Math.sin(tNow*0.003+d.ph)*0.14);
      ctx.restore();
    });
  }
  function drawPickups(){
    pickups.forEach(function(s){
      if(s.taken) return;
      var sx=s.x-cam.x; if(sx<-80||sx>VW+80) return;
      var sby=(s.baseY!=null?s.baseY:groundBaseAt(s.x));
      var bob=Math.sin(tNow*0.005+s.x)*4;
      /* ハートの下には地面の影を付ける */
      ctx.fillStyle='rgba(60,40,10,.22)';
      ctx.beginPath(); ctx.ellipse(sx,sby+5,17,4.5,0,0,6.29); ctx.fill();
      ctx.save();
      ctx.shadowColor='rgba(255,120,150,.95)'; ctx.shadowBlur=12+Math.sin(tNow*0.006)*4;
      var him=IMG['heart'];
      if(him&&him.naturalWidth){
        ctx.imageSmoothingEnabled=false;
        var cy=Math.round(sby-30+bob); /* 描画の中心＝取得判定の中心（baseY-30）に合わせる */
        ctx.drawImage(him,Math.round(sx-him.naturalWidth/2),cy-Math.round(him.naturalHeight/2),him.naturalWidth,him.naturalHeight);
      }
      ctx.restore();
    });
  }
  function drawGoal(){
    /* ゴールのゲート（花のレイのアーチ）：新素材を原寸（高さ190）で描く。
       最後の島の砂浜に立つ、ステージ3唯一のゴール */
    var ax=GOAL_X+30, gy=groundBaseAt(ax);
    var sx=ax-cam.x;
    if(sx>-420&&sx<VW+420){
      ctx.fillStyle='rgba(60,40,10,.2)';
      ctx.beginPath(); ctx.ellipse(sx,gy+6,110,9,0,0,6.29); ctx.fill();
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
    /* お腹滑り中はへそ天素材（azuki-belly）を斜面の角度に合わせて傾けて描く。
       頭が右（進行方向）を向いた素材なので、そのまま下り斜面に沿わせる */
    if(player.sliding&&state!=='goal'&&state!=='clear'){
      var bim=IMG['azuki-belly'];
      if(bim&&bim.naturalWidth){
        var sAlpha2=AZUKI.damageBlinkAlpha(dmgState);
        var slopeAng=Math.atan2(groundBaseAt(wcx+30)-groundBaseAt(wcx-30),60);
        ctx.save(); ctx.globalAlpha=sAlpha2; ctx.imageSmoothingEnabled=false;
        ctx.translate(Math.round(pcx),Math.round(pBottom+2));
        ctx.rotate(slopeAng*0.85);
        ctx.drawImage(bim,-Math.round(bim.naturalWidth/2),-bim.naturalHeight,bim.naturalWidth,bim.naturalHeight);
        ctx.restore();
      }
      return;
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
    /* 無敵時間中は点滅させる（共通の点滅） */
    var alpha=AZUKI.damageBlinkAlpha(dmgState);
    drawSpriteNat(name,pcx,pBottom+lift+2,player.face<0,alpha);
  }
  function draw(){
    drawBackground();
    ctx.save();
    ctx.translate(0,-cam.y); /* ワールド描画は縦カメラ分だけずらす */
    drawGround();
    drawPlatforms();
    nuts.forEach(drawPalm);
    drawGoal();
    vents.forEach(drawVent);
    moles.forEach(AZUKI.drawMole);
    nuts.forEach(drawNut);
    drawLava();
    drawPlumerias();
    drawPickups();
    drawPlayer();
    AZUKI.drawFx();
    ctx.restore();
    drawEvening(); /* 滑降から夕方の浜辺にかけて画面全体に夕方の色合いを重ねる */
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
    /* 夕方の色合い（festivalFade）は滑降の間にだんだん強くなり、
       下りきった浜辺では夕方（祭り区間）いっぱいになる */
    var festTarget=0;
    if(player) festTarget=Math.max(0,Math.min(1,((player.x+player.w/2)-12500)/(FESTIVAL_X0-12500)));
    festivalFade+=(festTarget-festivalFade)*Math.min(1,dt*3.5);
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
