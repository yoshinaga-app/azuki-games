"use strict";
/* ================================================================
   あずきの世界一周 ステージ4（カリフォルニア）作り直し
   単体試作（ステージ4作り直し試作）のコードと数値をそのまま移植。
   共通の土台（common.js）へ移行済み：物理値・吠え本体（クラクション
   は名前・音・文字を差し替えた吠えとして共通仕組みに乗せる）・
   通常モグラ・ライフ／無敵2秒・入力キット・共通効果音と
   BGM再生・演出・共通文言・縦カメラ・HUD／結果の共通部品・ランク
   計算・読み込み／開始は全て AZUKI の共通定義を使う。このファイル
   に残るのはステージ4固有のものだけ：自動走行とスーパーカー、
   コース・地形・配置、分岐ルート、金門橋の描画、中ボス・ヘイヘイ
   戦、缶バッジの絵、金モグラの例外方式（上ルート通過で自動出現）。
   操作モードの保存キーは共通キットが管理し、全ステージで引き継がれる。
   ================================================================ */
AZUKI.registerStage(4,(function(){
var HTML = `
    <canvas id="cv" width="960" height="540"></canvas>

    <div id="swipeLayer" aria-hidden="true">
      <div class="swipe-hints" id="swipeHints">
        <span>↑ 上スワイプ：ジャンプ</span>
        <span>タップ：プップー！（クラクション）</span>
      </div>
    </div>

    <div id="hud">
      <div class="hud-top">
        <div class="lives hud-panel"><span class="lbl">LIFE</span><span id="hearts"><span class="heart">♥</span><span class="heart">♥</span><span class="heart">♥</span></span></div>
        <div class="scorebox hud-panel">
          <span class="score-item"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#f4b942" stroke="#a86e12" stroke-width="3"/><circle cx="20" cy="20" r="10.5" fill="none" stroke="#fff3cf" stroke-width="2"/><path d="M20 13l2.1 4.6 5 .6-3.7 3.4 1 4.9L20 24l-4.4 2.5 1-4.9-3.7-3.4 5-.6z" fill="#fff3cf"/></svg><span id="badgeVal">0 / 100</span></span>
          <span class="score-item"><span class="cap">TIME</span><span id="timeVal">0:00</span></span>
        </div>
        <div class="hud-right">
          <div class="stage-tag hud-panel">STAGE 4 · CALIFORNIA</div>
          <button class="icon-btn" id="muteBtn" aria-label="音のオン・オフ">♪</button>
          <button class="icon-btn" id="pauseBtn" aria-label="一時停止">❚❚</button>
        </div>
      </div>
      <div id="bossHud" style="display:none;position:absolute;top:64px;left:50%;transform:translateX(-50%);background:linear-gradient(180deg,rgba(52,32,20,.88),rgba(30,18,10,.92));border:2px solid #d9a94f;border-radius:999px;padding:6px 18px 7px;box-shadow:0 6px 18px rgba(0,0,0,.5);white-space:nowrap">
        <span style="font-size:12px;font-weight:800;letter-spacing:.18em;color:#ffe9b8;margin-right:8px">ヘイヘイ</span><span id="bossPips" style="font-size:17px;color:#ff5d7a;letter-spacing:2px">♥♥♥♥♥</span>
      </div>
    </div>

    <div id="controls">
      <div class="pad right">
        <button class="tbtn" id="btnBark" aria-label="クラクション"><span class="tx" style="font-size:14px">プップー</span><span class="tx">クラクション</span></button>
        <button class="tbtn big" id="btnJump" aria-label="ジャンプ"><span class="ic">⬆</span><span class="tx">ジャンプ</span></button>
      </div>
    </div>

    <div id="toast"></div>

    <div class="screen hidden" id="resultScreen">
      <div class="panel">
        <h2>STAGE CLEAR!</h2>
        <div class="lead">ヘイヘイをやっつけてゴール！ カリフォルニア制覇！</div>
        <img class="result-belly" src="assets/common/azuki-belly.png" alt="へそ天ポーズのあずき">
        <div class="rank-lbl">RANK</div>
        <div class="rank" id="rankVal">S</div>
        <div class="stats">
          <span><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#f4b942" stroke="#a86e12" stroke-width="3"/><path d="M20 13l2.1 4.6 5 .6-3.7 3.4 1 4.9L20 24l-4.4 2.5 1-4.9-3.7-3.4 5-.6z" fill="#fff3cf"/></svg>缶バッジ</span><span class="v" id="stBone">0 / 100</span>
          <span><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#ffd94d" stroke="#c9930a" stroke-width="3"/><path d="M20 13l2.1 4.6 5 .6-3.7 3.4 1 4.9L20 24l-4.4 2.5 1-4.9-3.7-3.4 5-.6z" fill="#fff8dc"/></svg>金の缶バッジ</span><span class="v" id="stGold">―</span>
          <span><img src="assets/common/mole.png" alt="">モグラ発見</span><span class="v" id="stMole">0 / 6</span>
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
          <span><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#f4b942" stroke="#a86e12" stroke-width="3"/><path d="M20 13l2.1 4.6 5 .6-3.7 3.4 1 4.9L20 24l-4.4 2.5 1-4.9-3.7-3.4 5-.6z" fill="#fff3cf"/></svg>缶バッジ</span><span class="v" id="ovBadge">0 / 100</span>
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
        <div class="lead">エンジンの音が遠くで聞こえる…</div>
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

    <div class="screen hidden" id="bossIntroScreen">
      <div class="panel">
        <canvas id="bossIntroCanvas" width="230" height="150" style="display:block;margin:2px auto 6px"></canvas>
        <div class="lead">HONKで跳ね返せ！</div>
        <div class="btn-col">
          <button class="start-btn" id="bossIntroOkBtn">OK</button>
        </div>
      </div>
    </div>

    <div id="rotateHint">横向きがおすすめです</div>
`;
var ACTIVE=false, INITED=false, api={};
function init(view){
  view.innerHTML=HTML;
  var el=function(id){ return view.querySelector('#'+id); };
  /* 演出・時刻表示は共通の土台を使う（パーティクル等の実体は CTX 経由） */
  var burst=AZUKI.burst, popup=AZUKI.popup, showToast=AZUKI.showToast, fmtTime=AZUKI.fmtTime;

  /* ================================================================
     あずきの世界一周 ステージ4（カリフォルニア）作り直し試作
     トロッコ形式のベース確認版：車・線路・背景は全てプログラム描画の
     仮の姿。あずきだけ既存ドット素材（azuki2系）を使う。
     仕組み：スーパーカーで自動走行（380px/s）、操作はジャンプだけ。
     物理値は共通の土台（AZUKI.PHYS：重力／ジャンプ初速／コヨーテ／
     ジャンプバッファ／落下上限）を参照する。
     舞台はカリフォルニア名所巡り：パームツリーの街並み→ハリウッド
     サインの丘→サンタモニカの桟橋と観覧車→金門橋（橋の上を走る）。
     コースはジェットコースター級の高低差：カメラが縦にも滑らかに
     追従し、ハリウッドの丘が最大の登り（頂上 y=148）と一気の下り。
     速度は坂で緩急が付く（下り最大1.5倍／登り最小0.92倍、平地380）。
     分岐は序盤から3回繰り返す：道が上下にはっきり分かれて合流する
     分岐2回（分岐2は上の道が下の道を跨ぐ立体交差で、高低差は最大
     360px超）と、切れ目3つを連続ジャンプで渡る難所の上ルート1回。
     上ルートは入口でジャンプして乗る。缶バッジ100個
     （配置93＋通常モグラ落下6＋金モグラの金1）。通常モグラ6匹は
     本線沿いの地面にいて、近づくと顔を出し「HONK!」の看板が出る。
     出ている間に近くでクラクションを鳴らすと驚いて缶バッジを落とす。
     金モグラは難所の上ルートの先のご褒美台で通りかかると自動で
     顔を出し、金の缶バッジを落とす（看板なし）。
     切れ目に落ちたらライフ-1で、切れ目の先の線路に戻って走り続ける。
     切れ目の区間は地面・橋桁も一緒に切って描く（見た目と判定の一致）。
     ハートは合計2個：本線の合流直後に1個、難所の上ルートの先の
     ご褒美台に1個（ライフ回復。共通仕様で満タンでも触れたら
     取った扱いで消えるが回復はしない。取得音は満タンでも鳴る）。
     缶バッジの取得判定は、車に乗ったあずきの描画範囲（drawSpriteInCar
     の描画位置・幅88px・現在のスプライトの高さ）に合わせた矩形＋
     バッジの円との重なり判定（ステージ4固有）。
     クラクションは共通の吠えの仕組みに「名前・音・文字を差し替えた
     吠え」として乗せる：クールダウンは吠えと同じで、車の前方から
     金／クリーム色の二重波紋が広がり、モグラ判定は広がる輪との円形
     判定。車速対応で波紋の広がる速度だけ上げ（設定値800）、届く範囲
     は最大で概ね360px相当にする。
     中ボス戦：金門橋を完全に渡り切った先（陸側 x=15900）まで来ると
     ヘイヘイが前方に現れる。その瞬間にゲームを止めて説明モーダル
     （ヘイヘイの絵・「HONKで跳ね返せ！」の一文・OKボタン）を出し、OKで
     戦闘が始まる。ボス戦区間に入る（橋の上にはヘイヘイも
     切れ目も出ない。バッジも置かない）。ボス区間の線路は「切れ目を
     含む塊（3種類）」を撃破まで順番に繰り返すループ型で、線路の端は
     存在しない。撃破するとループを抜けて、その先に牌坊ゴールが出現し
     到達でクリア。前方を走るヘイヘイ（木のトラック）が樽を転がして
     くる。樽はジャンプで回避でき、車の前方10〜260pxにある間に
     クラクションを鳴らすと前方へ跳ね返ってヘイヘイに1ダメージ
     （全ての樽が対象）。5ヒットで撃破。樽に当たるとライフ-1＋
     ノックバック＋共通の無敵2秒。切れ目ではヘイヘイが先に跳んで
     合図する。
     ================================================================ */
  var cv=el('cv'), ctx=cv.getContext('2d');
  var stageEl=document.getElementById('stage');
  var VW=960, VH=540, WORLD_W=100000000, GOAL_X=15100;
  /* 中ボス戦：金門橋（主塔12150／14350、主ケーブル端は約15500）を
     完全に渡り切った先の陸側から始まる。橋の見た目（橋桁・線路の
     橙色の太桁・水面）は主ケーブル端の x=15500 で打ち切り、その先は
     陸地に切り替わる。ボス開始位置は、開始時点で橋の見た目が画面から
     消えているようケーブル端より後ろ（15900）に置く。ゴールは
     ヘイヘイ撃破後に動的に出現する（goalSpawned/goalX）。ボス区間の
     線路はループ型に動的生成するため、ワールド長は実質無制限として扱う */
  var BOSS_START_X=15900;
  var MAIN_Y=436, UP_Y=306;

  /* ---------- コースの高低差（ジェットコースター級）プロファイル ----------
     線路の高さを制御点 [x, y] の折れ線で定義する（yが小さい＝高い）。
     カメラが縦にも追従するので、コースは画面の上下幅を超えてよい。
     本線：スタートの下りで加速し、分岐1では深い谷（y=515）へ落ち、
     分岐2では丘を登ってから谷（y=470）へ落ちる。分岐2の上ルートは
     最高 y=80 まで上がり、本線との高低差は最大360px超（立体交差）。
     サンタモニカでは難所の上ルート（y=248〜300）の下を本線が走る。
     金門橋の区間だけは橋らしく平坦のまま（地形・切れ目は従来通り）。
     上ルートは分岐の入口では本線の約115〜140px上（ジャンプで届く
     高さ）に置き、分かれてから合流まで距離を取って本線より高い
     位置を保ち、合流の手前で本線の高さ近くまで降りて1本に戻る。
     切れ目の両端はほぼ同じ高さにしてあり、その場所の速度でも従来の
     ジャンプで渡れる（全切れ目をシミュレーションで確認済み）。 */
  /* 本線：スタートの下り→切れ目→分岐1の下ルート（深い谷）→合流→
     切れ目→丘の登り→分岐2の下ルート（大きく落ち込む）→合流→切れ目→
     サンタモニカ（難所の上ルートの下を走る安全な本線）→金門橋（平坦）。
     金門橋（11180〜）の制御点・切れ目は従来のまま変えていない */
  var MAIN_PTS=[[0,436],[500,428],[900,452],[1150,460],[1310,460],[1600,452],[2000,505],[2600,515],
    [3200,480],[3600,436],[4000,436],[4170,430],[4700,320],[5300,380],[5900,470],[6500,460],
    [6900,436],[7450,436],[7630,430],[8100,436],[9000,452],[10200,436],[10700,428],[10980,436],
    [11180,436],[15300,436]];
  /* 上ルート：分岐1（谷の上を高く渡る）／分岐2（下ルートを跨ぐ立体交差。
     最高 y=80 で本線との高低差は最大360px超）／難所（切れ目3つを連続
     ジャンプで渡る短い足場の列。その先のご褒美台にハートと金モグラ）。
     各分岐とも入口は本線の約115〜140px上（ジャンプで届く高さ）に置き、
     合流の手前で本線の高さまで降りて1本に戻る */
  var UP_PTS=[[1700,347],[2100,250],[2700,228],[3200,310],[3500,428],
    [4800,215],[5400,110],[6000,80],[6600,180],[6880,420],
    [8200,300],[8580,292],[8740,282],[9120,274],[9280,264],[9660,256],[9820,248],[10300,250],[10400,380]];
  function profAt(pts,x){
    if(x<=pts[0][0]) return pts[0][1];
    for(var i=1;i<pts.length;i++){
      if(x<=pts[i][0]){
        var a=pts[i-1], b=pts[i];
        return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
      }
    }
    return pts[pts.length-1][1];
  }
  function mainYAt(x){ return profAt(MAIN_PTS,x); }
  function upYAt(x){ return profAt(UP_PTS,x); }
  /* ---------- 速度の緩急 ----------
     平地の基準速度は380px/s。下り坂（slope>0）では最大1.5倍まで加速し、
     登り坂（slope<0）では最小0.92倍まで減速する。接地中は現在の坂の
     傾きから目標速度を決め、滑らかに寄せる。空中は跳んだ時の速度を保つ */
  var BASE_SPEED=380;
  function speedForSlope(s){
    return BASE_SPEED*Math.max(0.92,Math.min(1.5,1+s*1.7));
  }
  function slopeAt(pts,x){ return (profAt(pts,x+12)-profAt(pts,x-12))/24; }
  /* セグメント上の x における線路の高さ（両端の線形補間） */
  function segY(s,x){
    var t=(x-s.x0)/Math.max(1,s.x1-s.x0);
    t=Math.max(0,Math.min(1,t));
    return s.y0+(s.y1-s.y0)*t;
  }

  function fitStage(){ AZUKI.fitScreen(el('rotateHint')); }
  window.addEventListener('resize',fitStage); fitStage();

  /* ---------- 画像（あずき系のみ実素材。読み込み・完了判定は共通の仕組み） ---------- */
  var IMG_FILES={
    'azuki-idle':'assets/common/azuki-idle.png','azuki-jump':'assets/common/azuki-jump.png',
    'azuki-fall':'assets/common/azuki-fall.png','mole':'assets/common/mole.png','mole-gold':'assets/common/mole-gold.png',
    'heart':'assets/common/heart.png'
  };
  var imgGate=AZUKI.loadStageImages(IMG_FILES);
  var IMG=imgGate.IMG;
  /* 読み込みの進捗は画面に出さない。完了判定は imgGate.isReady が行い、
     シェル側の共通「よみこみ中…」画面から自動でゲームが始まる */

  /* ---------- 音（共通キット。BGMの曲データはステージ固有） ---------- */
  var AU=AZUKI.createAudioKit();
  var initAudio=AU.initAudio;
  var sfxJump=AU.sfxJump, sfxCollect=AU.sfxCollect, sfxHeart=AU.sfxHeart,
      sfxSurprise=AU.sfxSurprise, sfxHurt=AU.sfxHurt, sfxFanfare=AU.sfxFanfare,
      sfxHorn=AU.sfxHorn, sfxReflect=AU.sfxReflect, sfxBossHit=AU.sfxBossHit,
      sfxGold=AU.sfxGold, sfxOver=AU.sfxOver;
  /* BGM：WebAudio生成のループ曲（再生の仕組みは共通プレイヤー
     AZUKI.createBgmPlayer。曲のステップ間隔はこの曲固有の0.38秒） */
  var BGM_MELODY=[72,0,76,0,79,0,76,72, 74,0,77,0,81,0,77,74,
                  72,0,76,0,79,0,84,0, 81,0,79,76, 74,0,72,0];
  var BGM_BASS=[48,55,53,55];
  var bgmPlayer=AZUKI.createBgmPlayer(AU,{melody:BGM_MELODY,bass:BGM_BASS,stepDur:0.38});
  function startBGM(){ bgmPlayer.start(); }
  function stopBGM(){ bgmPlayer.stop(); }

  /* ---------- コース定義 ---------- */
  /* 線路セグメント {x0,x1,top}。切れ目はセグメント間の空白（140〜240px） */
  var BOSS_TRACK_X=16200; /* ボス区間のループ線路が始まる x（橋を渡り切った陸側） */
  var MAIN_SEGS=[[0,1150],[1310,4000],[4170,7450],[7630,10980],[11180,11500],[11680,13200],[13440,14550],[14710,15300],
    [15300,16200]]; /* 16200 から先はボス区間のループ線路（下記 BOSS_CHUNKS を動的生成）。
    金門橋の切れ目（11500-11680／13200-13440／14550-14710）は従来のまま。
    本線の切れ目（4000-4170／7450-7630）は合流点から十分離してあり、
    合流の勢いでジャンプしても切れ目の手前に着地できる */
  var UP_SEGS=[[1700,3500],[4800,6880],[8200,8580],[8740,9120],[9280,9660],[9820,10400]];
  /* 難所の上ルートは切れ目160px×3（8580-8740／9120-9280／9660-9820）を
     連続ジャンプで渡る構成。ご褒美台は 9820-10400 で、末尾で下りて
     本線へ落ちて合流する（合流でジャンプしても本線に着地でき、
     その先の切れ目10980-11180まで余裕がある） */
  var SEGS=[];
  /* セグメントはプロファイルの制御点（折れ点）でも分割する。
     両端だけで作ると坂の区間（例：ハリウッドの丘 3900〜7600）では
     segY が平坦になり、地面・バッジ（プロファイル追従）と高さが
     ずれて車が地面に埋まる。分割すれば各小区間はプロファイルの
     直線区間と一致し、segY・傾き・線路描画が坂に沿う。 */
  function buildSegs(ranges,pts,yOf,upper){
    ranges.forEach(function(r){
      var xs=[r[0]];
      for(var i=0;i<pts.length;i++){
        if(pts[i][0]>r[0]&&pts[i][0]<r[1]) xs.push(pts[i][0]);
      }
      xs.push(r[1]);
      for(var j=1;j<xs.length;j++){
        SEGS.push({x0:xs[j-1],x1:xs[j],y0:yOf(xs[j-1]),y1:yOf(xs[j]),upper:upper});
      }
    });
  }
  buildSegs(MAIN_SEGS,MAIN_PTS,mainYAt,false);
  buildSegs(UP_SEGS,UP_PTS,upYAt,true);

  /* ---------- ボス区間のループ線路（項目12） ----------
     切れ目を含む適度な長さの塊を3種類用意し、ヘイヘイ撃破まで
     A→B→C→A…の順に繰り返して前方へ生成し続ける。線路の端は
     作らないので、戦闘が長引いても落下する構造にはならない。
     撃破したら生成を止め、最後尾にゴールのための直線をつなぐ。
     切れ目幅（160〜220）は平地速度380でのジャンプ到達範囲内。
     塊の中ではボス区間は平坦（y=436）で、プロファイルとも一致する */
  var BOSS_CHUNKS=[
    {len:1500,segs:[[0,700],[880,1500]]},          /* 塊A：切れ目180を1つ */
    {len:1700,segs:[[0,520],[680,1060],[1260,1700]]}, /* 塊B：切れ目160＋200 */
    {len:1700,segs:[[0,880],[1100,1700]]}          /* 塊C：切れ目220を1つ */
  ];
  var bossTrackEnd=BOSS_TRACK_X, bossChunkIdx=0, bossTrackDone=false;
  function ensureBossTrack(){
    /* 通り過ぎた生成済みセグメントを間引く（本線の固定分は残す） */
    if(player&&SEGS.length>140){
      var cutX=player.x-1600;
      SEGS=SEGS.filter(function(s){ return !s.gen||s.x1>=cutX; });
    }
    if(bossTrackDone||!player) return;
    var need=player.x+2800;
    while(bossTrackEnd<need){
      var ch=BOSS_CHUNKS[bossChunkIdx%BOSS_CHUNKS.length]; bossChunkIdx++;
      for(var i=0;i<ch.segs.length;i++){
        SEGS.push({x0:bossTrackEnd+ch.segs[i][0],x1:bossTrackEnd+ch.segs[i][1],
                   y0:436,y1:436,upper:false,gen:true});
      }
      bossTrackEnd+=ch.len;
    }
  }
  function finishBossTrack(){
    /* 撃破後：ループ生成を止め、ゴールの先まで届く直線をつなぐ */
    bossTrackDone=true;
    SEGS.push({x0:bossTrackEnd,x1:bossTrackEnd+2400,y0:436,y1:436,upper:false,gen:true});
    bossTrackEnd+=2400;
  }
  /* ---------- 缶バッジ配置（配置93個。内訳は配置93＋通常モグラ落下6
     ＋金モグラの金1＝100。モグラ近くの 7120〜7240 と 8720〜8840 の
     ライン6個分をモグラの落下分に振り替えた） ---------- */
  var badges=[];
  /* バッジの y は線路プロファイルから都度決める：坂で線路の高さが変わっても
     バッジが線路に沿った高さに付いてくる（配置の x と個数は従来通り） */
  function bLine(x0,x1,step,yOf){ for(var x=x0;x<=x1+0.5;x+=step) badges.push({x:Math.round(x),y:Math.round(yOf(x)),gold:false,taken:false}); }
  function bArc(gx0,gx1,yOf,n,pts){
    /* 弧の形はその切れ目での実際の速度（坂による緩急込み）に合わせる */
    var spd=speedForSlope(slopeAt(pts,gx0));
    var JV=-AZUKI.PHYS.JUMP_VY, GH=AZUKI.PHYS.GRAVITY/2;
    for(var i=1;i<=n;i++){
      var t=i/(n+1), d=t*(gx1-gx0), tau=d/spd;
      var h=JV*tau-GH*tau*tau; /* ジャンプの放物線（車中心の軌道）に沿せる */
      badges.push({x:Math.round(gx0+d),y:Math.round(yOf(gx0+d)-52-h+18),gold:false,taken:false});
    }
  }
  var LY=function(x){ return mainYAt(x)-46; }, UY=function(x){ return upYAt(x)-46; };
  var MT=function(x){ return mainYAt(x); }, UT=function(x){ return upYAt(x); };
  /* 新コースに沿って置き直した。分岐区間は上・下とも同数（6個ずつ）にし、
     難所区間は本線8個／上ルート17個（足場上6＋弧6＋ご褒美台5）。
     ルート配分の最終決定は後日のため、偏りはこの程度に抑えてある */
  bLine(420,660,60,LY);
  bLine(1400,1520,60,LY);
  bLine(2010,3160,230,LY); bLine(1900,3020,224,UY);   /* 分岐1：下6／上6 */
  bLine(3620,3800,60,LY);
  bLine(4180,4450,90,LY);
  bLine(5000,6500,300,LY); bLine(5050,6550,300,UY);   /* 分岐2：下6／上6 */
  bLine(6950,7175,75,LY);
  bLine(7700,10080,340,LY);                            /* 難所区間の本線 */
  /* 本線の切れ目（序盤3つ＋金門橋3つ）の弧バッジ。切れ目10980-11180には置かない */
  [[1150,1310],[4000,4170],[7450,7630],[11500,11680],[13200,13440],[14550,14710]]
    .forEach(function(g){ bArc(g[0],g[1],MT,2,MAIN_PTS); });
  /* 難所の上ルート：足場の上のラインと、切れ目3つの弧 */
  bLine(8320,8480,160,UY); bLine(8850,9010,160,UY); bLine(9380,9540,160,UY);
  bArc(8580,8740,UT,2,UP_PTS); bArc(9120,9280,UT,2,UP_PTS); bArc(9660,9820,UT,2,UP_PTS);
  bLine(9920,10400,120,UY);                            /* ご褒美台 */
  bLine(11240,11420,60,LY); bLine(12020,12200,60,LY); bLine(13820,14000,60,LY);
  /* 金モグラ（難所の上ルートの先のご褒美台。落とす金の缶バッジが
     周囲の配置バッジと重ならない位置） */
  var MOLE_X=10350;
  var goldBadge=null;

  /* ---------- 通常モグラ6匹（本線沿いの地面のみ。上ルートには置かない） ----------
     仕組み（近接出現・看板・吠え判定）は共通の土台。看板の文字だけ
     クラクション用に「HONK!」へ差し替える（signText）。
     車が速いので、顔を出す距離（430px）はステージ1〜3（250px）より
     広めにして取り逃しにくくする（車速対応の設定値として共通部品へ
     渡す）。クラクションの判定は広がる輪との円形判定（共通仕様）で、
     届く範囲は車速対応で最大概ね360px相当。
     出ている間に輪が届くと驚いて缶バッジを1個、真上に落とす。
     位置は切れ目・橋の塔・バッジのラインと重ならない場所を選んだ */
  var MOLE_XS=[1000,2550,4620,6750,9200,12500];
  var moles=[];
  MOLE_XS.forEach(function(x){ moles.push({x:x,baseY:Math.round(mainYAt(x)),found:false,up:0,revealed:true,signText:'HONK!'}); });
  var dropBadges=[]; /* モグラが落とした缶バッジ（その場で拾える） */
  var MOLE_REVEAL_DIST=430;
  /* ---------- ハート2個（ライフ回復） ----------
     合計2個のまま。1個は本線の合流直後（x=3550、分岐1の合流点の先。
     バッジライン3620〜・切れ目4000と重ならない）、もう1個は難所の
     上ルートの先のご褒美台（x=9980、upper:true で高さは上ルート基準。
     本線からは高さが離れていて届かない）。満タン時は共通仕様で、
     触れたら取った扱いで消えるが回復はしない */
  var heartPickups=[{x:3550,taken:false},{x:9980,taken:false,upper:true}];

  /* ---------- ゲーム状態 ---------- */
  var state='title'; /* title | play | pause | bossintro | clear | over */
  var player=null, cam={x:0,y:0};
  var camProxy={x:0,y:0,w:0,h:0,vy:0}; /* 共通カメラ部品へ渡す足元基準の代理 */
  var curSpeed=BASE_SPEED; /* 坂による緩急で実際に進む速度 */
  /* ライフ・無敵は共通の土台の状態オブジェクトで管理する */
  var livesState={lives:AZUKI.LIFE.START};
  var dmgState=AZUKI.createDamageState();
  var badgeCount=0, goldTaken=false, falls=0, playTime=0, moleCount=0;
  var coyote=0, runTime=0, wheelRot=0;
  /* クラクション＝共通の吠え仕組みに名前・音・文字を差し替えたもの。
     車速対応の設定値：波紋の広がる速度800（到達は最大概ね360px）。
     音の出る位置は車の前方（口元関数の差し替え） */
  var barkSys=AZUKI.createBarkSystem({
    ringSpeed:800, popText:'HONK!',
    mouth:function(p){ return {x:p.x+56, y:p.bottom-46}; }
  });
  var rings=barkSys.rings;
  var particles=[], popups=[], barkPops=[];
  var mole={mode:'wait',t:0}; /* wait | rise | show | gone */
  /* ---------- 中ボス（ヘイヘイ）戦の状態 ----------
     ヘイヘイはあずきの前方（HEIHEI_OFFSET先）を走り続け、樽を転がしてくる。
     樽は全部クラクションで跳ね返せる（反射範囲 REFLECT_MIN〜MAX）。
     5ヒットで撃破すると、その先に牌坊ゴールが出現する */
  var HEIHEI_OFFSET=460, REFLECT_MIN=10, REFLECT_MAX=260;
  var boss=null, barrels=[], goalSpawned=false, goalX=0;
  /* 樽の跳ね返し案内：初めて跳ね返しに成功するまで、樽が跳ね返し
     範囲（REFLECT_MIN〜MAX）に入るたび、車の上に「HONK!」のポップを
     出し、クラクションのボタンを点滅させる（点滅は guideBlinkT の間）。
     失敗しても次の樽でまた出す。成功したら以後は二度と出さない。
     スワイプモードではボタンが無いのでポップだけになる */
  var reflectLearned=false, guideBlinkT=0;
  function freshBoss(){
    return {active:false,defeated:false,hp:5,hits:0,throwTimer:1.4,doubleQueue:0,doubleTimer:0,stunTimer:0,
      hx:0,bottom:mainYAt(140),vy:0,grounded:true,levelTop:mainYAt(140),tilt:0,flee:false};
  }

  var CTX={view:view, ctx:ctx, IMG:IMG, cam:cam, particles:particles, popups:popups, barkPops:barkPops,
           getRings:function(){ return rings; }, worldTransform:true};
  AZUKI._setCur(CTX);

  /* ---------- 入力（共通キット） ----------
     自動走行で左右移動・急降下は無い（noMove）。ボタンは共通キットが
     btnJump／btnBark（クラクション）に結び、スワイプは画面全体で
     上スワイプ＝ジャンプ／タップ＝クラクションになる */
  var IN=AZUKI.createInputKit({
    el:el,
    active:function(){ return ACTIVE; },
    getState:function(){ return state; },
    initAudio:initAudio,
    doBark:function(){ pressHorn(); },
    pressFastFall:function(){},
    togglePause:function(){ togglePause(); },
    enterAction:function(){ if(state==='bossintro') closeBossIntro(); else if(state==='title'&&imgGate.isReady()) startGame(); else if(state==='clear'||state==='over') startGame(); },
    noMove:true,
    controlHints:{button:'画面のボタンでジャンプ・クラクション',
                  swipe:'上スワイプでジャンプ ／ タップでプップー（クラクション）'}
  });
  IN.install();

  function segAt(x,upper){
    for(var i=0;i<SEGS.length;i++){
      var s=SEGS[i];
      if(s.upper===upper&&x>=s.x0-4&&x<=s.x1+4) return s;
    }
    return null;
  }
  /* ---------- 缶バッジの取得判定（あずきの描画範囲に合わせる） ----------
     drawCar は drawSpriteInCar(aname,2,-16,88) であずきを描く：
     車の中心＋2px を中心に幅88px、下端は車の底面（player.bottom）から
     16px上。高さは車中スプライト3種（azuki-idle／azuki-jump／
     azuki-fall）のうち最大のものを使う：ポーズ切替のたびに判定が
     縮むと、接地ポーズの頭上に見えるバッジ（例：本線の切れ目
     10980-11180を跳んで上ルートに着地した直後の弧バッジ）が
     取れなくなるため。バッジは、その矩形とバッジの円（通常r14／
     金r17、drawBadge と同じ）が重なった時に取得する。
     車体の傾き・上下のバウンスは判定に含めない */
  function azukiDrawRect(p){
    var w=88, h=0;
    ['azuki-idle','azuki-jump','azuki-fall'].forEach(function(name){
      var im=IMG[name];
      if(im&&im.naturalWidth) h=Math.max(h, w*im.naturalHeight/im.naturalWidth);
    });
    if(!h) h=76;
    return {x0:p.x+2-w/2, x1:p.x+2+w/2, y0:p.bottom-16-h, y1:p.bottom-16};
  }
  function checkBadgesByAzuki(items, onCollect){
    if(!player) return;
    var r=azukiDrawRect(player);
    items.forEach(function(it){
      if(it.taken) return;
      var br=it.gold?17:14;
      var nx=Math.max(r.x0,Math.min(r.x1,it.x));
      var ny=Math.max(r.y0,Math.min(r.y1,it.y));
      var dx=it.x-nx, dy=it.y-ny;
      if(dx*dx+dy*dy<br*br){ it.taken=true; onCollect(it); }
    });
  }
  function resetGame(){
    /* w:0／face:1 は共通部品（モグラ出現・カメラ・吠え）が中心座標と
       向きを参照するためのもの。車は x を中心として扱う */
    player={x:140,w:0,face:1,bottom:mainYAt(140),vy:0,grounded:true,levelTop:mainYAt(140),upper:false,tilt:0,slope:0};
    cam.x=0; cam.y=Math.max(-320,Math.min(190,player.bottom-VH*0.60));
    curSpeed=BASE_SPEED;
    livesState.lives=AZUKI.LIFE.START; AZUKI.resetDamage(dmgState);
    badgeCount=0; goldTaken=false; falls=0; playTime=0; moleCount=0;
    coyote=0; runTime=0; wheelRot=0;
    AU.state.collectCombo=0; AU.state.collectComboT=0;
    rings.length=0; barkPops.length=0;
    mole={mode:'wait',t:0}; goldBadge=null;
    boss=freshBoss(); barrels=[]; goalSpawned=false; goalX=0;
    reflectLearned=false; guideBlinkT=0;
    var barkBtn0=el('btnBark'); if(barkBtn0) barkBtn0.classList.remove('pressed');
    /* ボス区間のループ線路を初期状態に戻す（生成済み塊を捨てる） */
    SEGS=SEGS.filter(function(s){ return !s.gen; });
    bossTrackEnd=BOSS_TRACK_X; bossChunkIdx=0; bossTrackDone=false;
    updateBossHud();
    moles.forEach(function(m){ m.found=false; m.up=0; });
    dropBadges=[];
    badges.forEach(function(b){ b.taken=false; });
    heartPickups.forEach(function(h){ h.taken=false; });
    particles.length=0; popups.length=0;
    updateHUD();
  }
  function updateHUD(){
    el('hearts').innerHTML=AZUKI.renderHeartsHTML(livesState.lives, AZUKI.LIFE.MAX);
    el('badgeVal').textContent=badgeCount+' / 100';
  }
  function updateBossHud(){
    var bh=el('bossHud'); if(!bh||!boss) return;
    bh.style.display=(boss.active&&!boss.defeated)?'block':'none';
    var pips='';
    for(var i=0;i<5;i++) pips+=(i<boss.hp)?'♥':'♡';
    el('bossPips').textContent=pips;
  }

  /* 通常モグラが驚いて缶バッジを落とす（落下物はモグラの真上。共通仕様） */
  function hitNormalMole(m){
    m.found=true; moleCount++; sfxSurprise();
    dropBadges.push({x:m.x,y:Math.round(mainYAt(m.x)-46),gold:false,taken:false});
    burst(m.x,m.baseY-40,12,'#ffd94d',130);
    popup(m.x,m.baseY-96,AZUKI.TEXT.FOUND,'#ffe9b8',19);
  }
  /* クラクションの輪がモグラに触れた時の扱い（共通の吠え本体から呼ばれる）。
     本線走行中のみ対象で、出ている間のモグラだけが驚く */
  function onHornTouch(m){
    if(!player||player.upper) return;
    if(m.up<0.3) return;
    hitNormalMole(m);
  }
  /* ---------- 中ボス戦ヘルパー ---------- */
  function spawnBarrel(){
    if(!boss||boss.defeated) return;
    barrels.push({x:boss.hx-56,y:mainYAt(boss.hx-56),vx:-115,state:'roll',rot:0,fallV:0,guideShown:false});
  }
  function findGoalX(fromX){
    var gx=fromX+950;
    if(segAt(gx,false)) return gx;
    for(var i=0;i<SEGS.length;i++){
      var s=SEGS[i];
      if(!s.upper&&s.x0>gx) return s.x0+220;
    }
    return gx;
  }
  function defeatBoss(){
    boss.defeated=true; boss.flee=true;
    finishBossTrack(); /* ループを抜けてゴール区間へつなぐ */
    barrels=[];
    goalX=findGoalX(player.x); goalSpawned=true;
    sfxFanfare();
    burst(boss.hx,boss.bottom-70,26,'#ffd94d',220);
    burst(boss.hx,boss.bottom-70,18,'#ff8fab',180);
    updateBossHud();
  }
  function hitHeihei(b){
    boss.hp--; boss.hits++;
    boss.stunTimer=0.95;
    boss.vy=-500; boss.grounded=false; /* トラックが跳ねる */
    sfxBossHit();
    burst(boss.hx,boss.bottom-80,18,'#ffe94d',170);
    updateBossHud();
    if(boss.hp<=0) defeatBoss();
  }
  function hitPlayerByBarrel(b){
    /* ダメージ・無敵は共通の土台（無敵2秒） */
    if(!AZUKI.applyDamage(dmgState, livesState)) return;
    sfxHurt();
    updateHUD();
    burst(player.x,player.bottom-50,14,'#ff9d5c',150);
    showToast('ライフ -1');
    if(livesState.lives<=0){ gameOver(); return; }
    /* ノックバック：少し後ろへ押し戻す */
    player.x=Math.max(140,player.x-70);
  }
  /* クラクション：仕組み本体は共通の吠え（AZUKI.createBarkSystem）。
     鳴らせたら、その場でボス戦の樽の反射判定も行う */
  function pressHorn(){
    if(state!=='play') return;
    if(!barkSys.tryBark(player, sfxHorn)) return;
    /* ボス戦：車の前方の範囲内にある一番近い樽を前方へ跳ね返す（全ての樽が対象） */
    if(boss&&boss.active&&!boss.defeated){
      var best=null,bestDx=1e9;
      for(var bi=0;bi<barrels.length;bi++){
        var bb=barrels[bi];
        if(bb.state!=='roll') continue;
        var dx=bb.x-player.x;
        if(dx>=REFLECT_MIN&&dx<=REFLECT_MAX&&dx<bestDx){ best=bb; bestDx=dx; }
      }
      if(best){
        best.state='fly'; best.vx=950;
        reflectLearned=true; guideBlinkT=0;
        var bb0=el('btnBark'); if(bb0) bb0.classList.remove('pressed');
        sfxReflect();
        burst(best.x,best.y-18,10,'#ffe9b8',130);
      }
    }
  }

  /* ---------- 画面遷移 ---------- */
  var hudEl=el('hud');
  function showScreen(id){
    ['resultScreen','overScreen','pauseScreen','bossIntroScreen'].forEach(function(s){
      el(s).classList.toggle('hidden',s!==id);
    });
    var inGame=(id===null);
    hudEl.classList.toggle('on',inGame||id==='pauseScreen');
    IN.setControlsVisible(inGame);
  }
  /* ---------- 中ボス登場の説明モーダル ----------
     ヘイヘイが登場した瞬間に開く。state='bossintro' の間は update が
     進まない（ポーズと同じ扱い）のでゲーム内時間は止まる。OKボタン
     （または Enter）で閉じると、そのまま戦闘が始まる */
  function drawBossIntroPortrait(){
    var c=el('bossIntroCanvas'); if(!c||!boss) return;
    var g=c.getContext('2d'); if(!g) return;
    g.clearRect(0,0,c.width,c.height);
    /* 現在のプログラム描画（drawHeihei）をそのまま流用して大きく描く。
       描画先 ctx と、ヘイヘイの足元・カメラ位置を一時的に差し替える */
    var savedCtx=ctx, savedBottom=boss.bottom, savedCamX=cam.x;
    ctx=g;
    boss.bottom=142;              /* 肖像キャンバス内の足元 */
    cam.x=boss.hx-c.width/2;      /* ヘイヘイを肖像の中央に置く */
    drawHeihei(0);
    ctx=savedCtx; boss.bottom=savedBottom; cam.x=savedCamX;
  }
  function openBossIntro(){
    state='bossintro';
    stopBGM();
    drawBossIntroPortrait();
    showScreen('bossIntroScreen');
  }
  function closeBossIntro(){
    if(state!=='bossintro') return;
    state='play';
    showScreen(null);
    startBGM();
  }
  function startGame(){
    initAudio();
    resetGame();
    state='play';
    showScreen(null);
    startBGM();
    IN.showSwipeHints();
    showToast('GO!');
  }
  function gameClear(){
    state='clear';
    stopBGM();
    sfxFanfare();
    /* 結果画面は共通の4項目（収集物／金モグラ／モグラ発見／ランク）だけを
       共通部品で埋める。ランク計算も共通の式・基準 */
    AZUKI.fillResult(el,{collect:badgeCount,total:100,
      goldMoles:goldTaken?1:0,goldTotal:1,moles:moleCount,moleTotal:moles.length});
    showScreen('resultScreen');
  }
  function gameOver(){
    state='over';
    stopBGM();
    sfxOver();
    el('ovBadge').textContent=badgeCount+' / 100';
    el('ovTime').textContent=fmtTime(playTime);
    showScreen('overScreen');
  }
  /* 待機状態へ戻すだけ（表示するタイトル画面は無い。開始はシェル側の
     自動開始、離脱は backToSelect が担う） */
  function toTitle(){
    stopBGM();
    resetGame();
    state='title';
    showScreen(null);
  }
  /* 戻り先はタイトル画面ではなく、統合版のステージ選択画面へ直接 */
  function backToSelect(){
    toTitle();
    if(AZUKI.goSelect) AZUKI.goSelect();
  }
  /* ポーズ（他ステージと同じ：ポーズ中はBGM停止、再開で再開） */
  function togglePause(){
    if(state==='play'){ state='pause'; showScreen('pauseScreen'); stopBGM(); }
    else if(state==='pause'){ state='play'; showScreen(null); startBGM(); }
  }
  el('bossIntroOkBtn').addEventListener('click',function(){ initAudio(); closeBossIntro(); });
  el('againBtn').addEventListener('click',startGame);
  el('overAgainBtn').addEventListener('click',startGame);
  el('toTitleBtn').addEventListener('click',backToSelect);
  el('overTitleBtn').addEventListener('click',backToSelect);
  el('pauseTitleBtn').addEventListener('click',backToSelect);
  el('restartBtn').addEventListener('click',startGame);
  el('resumeBtn').addEventListener('click',function(){ togglePause(); });
  el('pauseBtn').addEventListener('click',function(){
    initAudio();
    togglePause();
  });
  var muteBtn=el('muteBtn');
  muteBtn.addEventListener('click',function(){
    initAudio(); AU.state.muted=!AU.state.muted;
    muteBtn.classList.toggle('muted',AU.state.muted);
    if(AU.state.masterGain&&AU.state.AC) AU.state.masterGain.gain.setTargetAtTime(AU.state.muted?0:0.9,AU.state.AC.currentTime,0.03);
  });
  api.toTitle=toTitle;
  api.stopBGM=stopBGM;
  api.startGame=startGame;
  api.isImgReady=function(){ return imgGate.isReady(); };
  api.sync=function(){ AZUKI._setCur(CTX); IN.syncControlMode(); };

  /* ---------- 落下と復帰 ---------- */
  function fallOut(){
    falls++;
    /* 落下は無敵中でも必ずライフ-1（従来通り）。無敵は共通の2秒 */
    AZUKI.resetDamage(dmgState);
    AZUKI.applyDamage(dmgState, livesState);
    sfxHurt();
    updateHUD();
    if(livesState.lives<=0){ gameOver(); return; }
    /* 落ちた切れ目の「先」の線路に戻す（手前には戻さない） */
    var next=null;
    for(var i=0;i<SEGS.length;i++){
      var s=SEGS[i];
      if(s.upper===player.upper&&s.x1>player.x&&(!next||s.x0<next.x0)) next=s;
    }
    if(!next){
      var yOf=player.upper?upYAt:mainYAt;
      next={x0:player.x,x1:player.x+400,y0:yOf(player.x),y1:yOf(player.x+400),upper:player.upper};
    }
    player.x=next.x0+44;
    player.bottom=segY(next,player.x); player.vy=0; player.grounded=true; player.levelTop=player.bottom; player.tilt=0;
    player.slope=(next.y1-next.y0)/Math.max(1,next.x1-next.x0); curSpeed=BASE_SPEED;
    IN.jumpBuffer=0; coyote=0;
    burst(player.x,player.bottom-10,10,'#ffe9b8',120);
    showToast('ライフ -1');
  }

  /* ---------- 中ボス戦の更新 ---------- */
  function updateBoss(dt){
    var p=player;
    if(!boss) return;
    /* ボス戦開始：金門橋を渡り切った先まで来たらヘイヘイが前方に現れる */
    if(!boss.active&&!boss.defeated&&p.x>=BOSS_START_X){
      boss.active=true;
      boss.hx=p.x+HEIHEI_OFFSET;
      boss.bottom=mainYAt(boss.hx); boss.levelTop=boss.bottom;
      boss.grounded=true; boss.vy=0;
      boss.throwTimer=1.5;
      sfxSurprise();
      updateBossHud();
      /* 登場した瞬間に説明モーダルを出す（ゲームは止まる）。
         OKで閉じるまで戦闘は始まらない */
      openBossIntro();
      return;
    }
    if(!boss.active&&!boss.defeated) return;
    boss.stunTimer=Math.max(0,boss.stunTimer-dt);

    if(boss.defeated){
      /* 撃破後は前方へ逃げていく（画面外へ消える） */
      boss.hx+=720*dt;
      var ds=segAt(boss.hx,false);
      if(ds){ boss.bottom=segY(ds,boss.hx); boss.grounded=true; }
      return;
    }

    /* ヘイヘイの位置：あずきの前方に常に見える位置を保つ */
    boss.hx=p.x+HEIHEI_OFFSET;
    if(boss.grounded){
      var gs=segAt(boss.hx,false);
      if(!gs){ boss.grounded=false; boss.vy=0; }
      else{
        boss.bottom=segY(gs,boss.hx); boss.levelTop=boss.bottom;
        boss.tilt=Math.atan2(gs.y1-gs.y0,gs.x1-gs.x0);
        /* 切れ目が近づいたら先にジャンプして、あずきへの合図にする */
        if(!segAt(boss.hx+70,false)){ boss.vy=AZUKI.PHYS.JUMP_VY; boss.grounded=false; }
      }
    }
    if(!boss.grounded){
      var prevB=boss.bottom;
      boss.vy=Math.min(AZUKI.PHYS.FALL_CAP,boss.vy+AZUKI.PHYS.GRAVITY*dt);
      boss.bottom+=boss.vy*dt;
      if(boss.vy>=0){
        var land=null,landY=0;
        for(var i=0;i<SEGS.length;i++){
          var s=SEGS[i];
          if(s.upper) continue;
          if(boss.hx>=s.x0-4&&boss.hx<=s.x1+4){
            var sy=segY(s,boss.hx);
            if(prevB<=sy+0.5&&boss.bottom>=sy){
              if(!land||sy<landY){ land=s; landY=sy; }
            }
          }
        }
        if(land){ boss.bottom=landY; boss.vy=0; boss.grounded=true; boss.levelTop=landY;
          boss.tilt=Math.atan2(land.y1-land.y0,land.x1-land.x0); }
        else if(boss.bottom>=boss.levelTop){
          /* 切れ目の上では絶対に落ちない：線路の高さまで戻ってきたら
             必ず跳び直して越える。樽が当たって目を回している間の
             ホップで切れ目に差しかかった場合も同じ */
          boss.bottom=boss.levelTop; boss.vy=AZUKI.PHYS.JUMP_VY;
        }
      }
      if(boss.bottom>boss.levelTop+250){
        /* 万一落ちても次の線路の上に戻す（ヘイヘイは落下で消えない） */
        boss.bottom=mainYAt(boss.hx); boss.vy=0; boss.grounded=true; boss.levelTop=boss.bottom;
      }
    }

    /* 樽投げ：当たるほど間隔が短くなり、残りHP2以下では時々2個続ける */
    if(boss.doubleQueue>0){
      boss.doubleTimer-=dt;
      if(boss.doubleTimer<=0){ boss.doubleQueue--; spawnBarrel(); }
    } else if(boss.stunTimer<=0.25){
      boss.throwTimer-=dt;
      if(boss.throwTimer<=0){
        spawnBarrel();
        var interval=Math.max(1.2,2.3-boss.hits*0.22)+(Math.random()*0.3-0.15);
        boss.throwTimer=interval;
        if(boss.hp<=2&&Math.random()<0.45){ boss.doubleQueue=1; boss.doubleTimer=0.52; }
      }
    }

    /* 樽の更新 */
    for(var bi2=barrels.length-1;bi2>=0;bi2--){
      var b=barrels[bi2];
      if(b.state==='roll'){
        b.x+=b.vx*dt;
        if(segAt(b.x,false)){ b.y=mainYAt(b.x); b.fallV=0; }
        else{
          /* 切れ目の上では樽も落ちる */
          b.fallV=Math.min(AZUKI.PHYS.FALL_CAP,(b.fallV||0)+AZUKI.PHYS.GRAVITY*dt);
          b.y+=b.fallV*dt;
          if(b.y>mainYAt(b.x)+230){ barrels.splice(bi2,1); continue; }
        }
        b.rot-=dt*5.2;
        /* 跳ね返し案内：未成功の間だけ、樽が跳ね返し範囲に入った
           タイミングで車の上に「HONK!」を出しボタンを点滅させる */
        if(!reflectLearned&&!b.guideShown){
          var gdx=b.x-p.x;
          if(gdx>=REFLECT_MIN&&gdx<=REFLECT_MAX){
            b.guideShown=true;
            popup(p.x,p.bottom-132,'HONK!','#ffe9b8',23);
            guideBlinkT=1.1;
          }
        }
        /* あずきに当たった（ジャンプで高い位置にいる間は当たらない） */
        if(Math.abs(b.x-p.x)<42&&p.bottom>b.y-52){
          if(dmgState.invuln<=0){ barrels.splice(bi2,1); hitPlayerByBarrel(b); if(state!=='play') return; continue; }
        }
        if(b.x<p.x-150) barrels.splice(bi2,1);
      } else if(b.state==='fly'){
        b.x+=b.vx*dt;
        b.y=mainYAt(b.x);
        b.rot+=dt*13;
        if(b.x>=boss.hx-38){
          barrels.splice(bi2,1);
          hitHeihei(b);
          if(boss.defeated) return;
          continue;
        }
        if(b.x>boss.hx+260) barrels.splice(bi2,1);
      }
    }
  }

  /* ---------- 更新 ---------- */
  function update(dt){
    runTime+=dt;
    if(state!=='play'){ updateFx(dt); return; }
    playTime+=dt;
    el('timeVal').textContent=fmtTime(playTime);

    var p=player;
    ensureBossTrack(); /* ボス区間のループ線路を前方へ生成し続ける */
    /* 速度の緩急：接地中は坂の傾きに応じた目標速度へ滑らかに寄せる。
       空中は跳んだ時の速度のまま（ジャンプの物理は従来通り） */
    if(p.grounded) curSpeed+=(speedForSlope(p.slope||0)-curSpeed)*Math.min(1,dt*3.2);
    p.x+=curSpeed*dt;
    wheelRot+=curSpeed*dt/15;

    /* 接地チェック：同じルートの線路の上にいるか。接地中は坂に沿って
       車体の高さと傾きを線路に合わせる */
    if(p.grounded){
      var gs=segAt(p.x,p.upper);
      if(!gs){ p.grounded=false; coyote=AZUKI.PHYS.COYOTE_TIME; p.vy=0; }
      else{
        p.bottom=segY(gs,p.x); p.levelTop=p.bottom;
        p.tilt=Math.atan2(gs.y1-gs.y0,gs.x1-gs.x0);
        p.slope=(gs.y1-gs.y0)/Math.max(1,gs.x1-gs.x0);
      }
    }
    /* ジャンプ（バッファ＋コヨーテ。入力は共通キット、物理値は共通の土台） */
    if(IN.jumpBuffer>0&&(p.grounded||coyote>0)){
      p.vy=AZUKI.PHYS.JUMP_VY; p.grounded=false; coyote=0; IN.jumpBuffer=0;
      sfxJump();
      burst(p.x-30,p.bottom,6,'#e8dcc0',80);
    }
    if(!p.grounded){
      var prevBottom=p.bottom;
      p.vy=Math.min(AZUKI.PHYS.FALL_CAP,p.vy+AZUKI.PHYS.GRAVITY*dt);
      p.bottom+=p.vy*dt;
      if(p.vy>=0){
        /* 落下中に横切った線路のうち一番高いものに着地（高さは坂に沿って補間） */
        var land=null, landY=0;
        for(var i=0;i<SEGS.length;i++){
          var s=SEGS[i];
          if(p.x>=s.x0-4&&p.x<=s.x1+4){
            var sy=segY(s,p.x);
            if(prevBottom<=sy+0.5&&p.bottom>=sy){
              if(!land||sy<landY){ land=s; landY=sy; }
            }
          }
        }
        if(land){ p.bottom=landY; p.vy=0; p.grounded=true; p.levelTop=landY; p.upper=land.upper;
          p.tilt=Math.atan2(land.y1-land.y0,land.x1-land.x0);
          p.slope=(land.y1-land.y0)/Math.max(1,land.x1-land.x0);
          burst(p.x,p.bottom,5,'#d9c9a3',60); }
      }
      /* 切れ目に落ちた */
      if(p.bottom>p.levelTop+250){ fallOut(); }
    }
    IN.jumpBuffer=Math.max(0,IN.jumpBuffer-dt);
    coyote=Math.max(0,coyote-dt);
    AZUKI.updateDamage(dmgState, dt);
    AU.state.collectComboT-=dt; if(AU.state.collectComboT<=0) AU.state.collectCombo=0;

    /* 走行中の小さな土煙 */
    if(p.grounded&&Math.random()<dt*14) particles.push({x:p.x-52,y:p.bottom-2,vx:-60-Math.random()*40,vy:-20-Math.random()*30,life:0.4,t:0,color:'#e6d7b8',size:2+Math.random()*2,grav:300});

    /* 缶バッジ取得（判定はあずきの描画範囲に合わせた矩形。数え方と
       演出はステージ側）。pcy はハート判定用に残す */
    var pcx=p.x, pcy=p.bottom-52;
    checkBadgesByAzuki(badges, function(b){
      badgeCount++; sfxCollect(); AU.state.collectCombo++; AU.state.collectComboT=1.2; updateHUD();
      burst(b.x,b.y,8,'#ffd94d',110);
    });
    /* モグラが落とした缶バッジ取得 */
    checkBadgesByAzuki(dropBadges, function(db){
      badgeCount++; sfxCollect(); AU.state.collectCombo++; AU.state.collectComboT=1.2; updateHUD();
      burst(db.x,db.y,8,'#ffd94d',110);
    });
    if(goldBadge) checkBadgesByAzuki([goldBadge], function(gb){
      goldTaken=true; badgeCount++; sfxGold(); updateHUD();
      burst(gb.x,gb.y,16,'#ffe94d',160);
      popup(gb.x,gb.y-40,AZUKI.TEXT.GOLD,'#ffd76a',19);
    });

    /* ハート取得：共通仕様（AZUKI.collectHeart）。満タンでも触れたら
       取った扱いで消える（回復はしない）。取得音は満タンでも鳴らす
       （共通仕様）。回復した時だけポップアップと粒子を出す。
       高さはハートごとの基準（本線／難所の上ルート）で決める */
    for(var hj=0;hj<heartPickups.length;hj++){
      var hp2=heartPickups[hj];
      if(hp2.taken) continue;
      var hy2=Math.round((hp2.upper?upYAt(hp2.x):mainYAt(hp2.x))-46);
      if(Math.abs(hp2.x-p.x)<40&&Math.abs(hy2-pcy)<52){
        var hrt4=AZUKI.collectHeart(livesState);
        hp2.taken=true;
        sfxHeart();
        if(hrt4.healed){
          popup(hp2.x,hy2-44,AZUKI.TEXT.LIFE_UP,'#ffb3c1',19);
          burst(hp2.x,hy2,10,'#ff8fab',120);
        }
        updateHUD();
      }
    }

    /* 金モグラ：上のルートを通りかかると自動で顔を出す（ステージ4固有の例外方式） */
    if(mole.mode==='wait'&&p.grounded&&p.upper&&p.x>MOLE_X-260){
      mole.mode='rise'; mole.t=0; sfxSurprise();
    } else if(mole.mode==='rise'){
      mole.t+=dt;
      if(mole.t>=0.45){
        mole.mode='show'; mole.t=0;
        goldBadge={x:MOLE_X,y:Math.round(upYAt(MOLE_X)-46),taken:false}; /* 落下物はモグラの真上（共通仕様） */
        sfxGold();
        burst(MOLE_X,upYAt(MOLE_X)-60,10,'#ffe94d',120);
        popup(MOLE_X,Math.round(upYAt(MOLE_X))-120,AZUKI.TEXT.GOLD_MOLE,'#ffd76a',19);
      }
    } else if(mole.mode==='show'){
      mole.t+=dt;
      if(mole.t>1.6) mole.mode='gone';
    }

    /* 中ボス戦（開始判定・ヘイヘイ・樽） */
    updateBoss(dt);
    if(state!=='play') return;

    /* ゴール（ヘイヘイ撃破後に出現する牌坊アーチに到達でクリア） */
    if(goalSpawned&&p.x>=goalX){ gameClear(); return; }

    /* カメラ：横・縦とも共通部品。横は車の少し先（画面の36%位置）、
       縦はステージ3と同じ設定値（足元60%・係数4.2・先読み0.10・
       範囲-320〜190）を共通の縦カメラ部品へ渡す */
    camProxy.x=p.x; camProxy.y=p.bottom; camProxy.vy=p.vy;
    AZUKI.followCameraXY(cam, camProxy, dt, {w:WORLD_W,h:VH}, {w:VW,h:VH},
      {anchor:0.36, lead:0, ease:8, footAnchor:0.60, lookAheadY:0.10, easeY:4.2, minY:-320, maxY:190});

    updateFx(dt);
  }
  function updateFx(dt){
    /* 跳ね返し案内のボタン点滅（既存の .pressed の見た目を流用する。
       スワイプモードではボタン自体が表示されないのでポップのみ） */
    if(guideBlinkT>0){
      guideBlinkT-=dt;
      var barkBtn=el('btnBark');
      if(barkBtn) barkBtn.classList.toggle('pressed', guideBlinkT>0&&Math.floor(runTime*5)%2===0);
    }
    /* パーティクル／ポップアップ／吠え文字の更新は共通の土台 */
    AZUKI.updateFxCore(dt);
    /* クラクションの波紋の更新・モグラへの円形判定は共通の吠え本体。
       当たりの最終判断（本線走行中・出ている間）は onHornTouch 側 */
    barkSys.update(dt, moles, {onTouch:onHornTouch});
    /* 通常モグラ：近づくと顔を出し、離れると引っ込む（共通の仕組み）。
       出現距離430pxは車速対応の設定値として渡す */
    if(player) AZUKI.updateMoles(moles, player, dt, MOLE_REVEAL_DIST);
  }

  /* ================================================================
     描画（あずき以外は全てプログラム描画の仮の姿）
     ================================================================ */
  function hash(n){ var x=Math.sin(n*127.1)*43758.5453; return x-Math.floor(x); }
  function zoneAt(wx){
    if(wx<3800) return 0;         /* パームツリーの街並み */
    if(wx<7700) return 1;         /* ハリウッドの丘 */
    if(wx<11200) return 2;        /* サンタモニカ */
    return 3;                     /* 金門橋 */
  }
  var SKY=[[ '#7ec8f7','#ffe3ae' ],[ '#86c9f5','#ffdf9e' ],[ '#79bdf2','#ffd9a3' ],[ '#8fc7ef','#ffe0b0' ]];

  function drawSky(){
    /* カメラ範囲にかかる区間ごとに空の色を敷く */
    var x0=cam.x, x1=cam.x+VW;
    var bounds=[0,3800,7700,11200,WORLD_W];
    for(var z=0;z<4;z++){
      var a=Math.max(x0,bounds[z]), b=Math.min(x1,bounds[z+1]);
      if(b<=a) continue;
      var g=ctx.createLinearGradient(0,0,0,VH);
      g.addColorStop(0,SKY[z][0]); g.addColorStop(0.75,SKY[z][1]); g.addColorStop(1,SKY[z][1]);
      ctx.fillStyle=g;
      ctx.fillRect(Math.floor(a-x0),0,Math.ceil(b-a)+1,VH);
    }
    /* 太陽 */
    var sunX=VW*0.78-cam.x*0.02%200, sunY=86;
    ctx.fillStyle='rgba(255,236,170,.9)';
    ctx.beginPath(); ctx.arc(sunX,sunY,34,0,6.2832); ctx.fill();
    ctx.fillStyle='rgba(255,244,200,.35)';
    ctx.beginPath(); ctx.arc(sunX,sunY,52,0,6.2832); ctx.fill();
    /* 雲（遠景パララックス） */
    ctx.fillStyle='rgba(255,255,255,.85)';
    for(var i=0;i<14;i++){
      var cx=((i*613+hash(i)*180)-cam.x*0.15)%(VW+260);
      if(cx<-160) cx+=VW+260;
      var cyy=44+hash(i+40)*110-cam.y*0.12, s=0.7+hash(i+80)*0.7;
      ctx.beginPath();
      ctx.ellipse(cx,cyy,44*s,15*s,0,0,6.2832);
      ctx.ellipse(cx+30*s,cyy+4*s,32*s,12*s,0,0,6.2832);
      ctx.ellipse(cx-32*s,cyy+5*s,28*s,11*s,0,0,6.2832);
      ctx.fill();
    }
  }

  /* 遠景（パララックス0.35）：区間ごとの名所シルエット */
  function drawFar(){
    var f=0.35, off=cam.x*f;
    /* ハリウッドの丘とサイン（区間2の間ずっと見える位置に配置） */
    var hillFx=2350; /* 遠景座標：cam.x 3800〜7700 で画面内 */
    var hx=hillFx-off;
    if(hx>-900&&hx<VW+300){
      ctx.fillStyle='#b99b62';
      ctx.beginPath();
      ctx.moveTo(hx-520,VH); ctx.quadraticCurveTo(hx+60,196,hx+560,330);
      ctx.quadraticCurveTo(hx+760,392,hx+900,VH); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#cbb27a';
      ctx.beginPath();
      ctx.moveTo(hx-520,VH); ctx.quadraticCurveTo(hx+60,196,hx+560,330);
      ctx.quadraticCurveTo(hx+700,380,hx+820,VH); ctx.closePath(); ctx.fill();
      /* HOLLYWOOD の白文字 */
      ctx.save();
      ctx.translate(hx+96,268); ctx.rotate(-0.055);
      ctx.font='800 44px "M PLUS Rounded 1c",sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillStyle='#ffffff';
      ctx.shadowColor='rgba(90,60,10,.35)'; ctx.shadowBlur=3; ctx.shadowOffsetY=2;
      ctx.fillText('HOLLYWOOD',0,0);
      ctx.restore();
    }
    /* 街のビル群（区間1の遠景） */
    ctx.fillStyle='rgba(120,130,170,.55)';
    for(var i=0;i<10;i++){
      var bx=i*210+hash(i+7)*60-off;
      bx=((bx%(VW+300))+(VW+300))%(VW+300)-150;
      if(cam.x>3400) break;
      var bh=90+hash(i+21)*130;
      ctx.fillRect(bx,MAIN_Y-40-bh,86+hash(i+3)*50,bh+40);
    }
    /* サンタモニカの観覧車（区間3・遠景） */
    var wx2=3050-off;
    if(cam.x>6800&&cam.x<11800&&wx2>-320&&wx2<VW+320){
      var wcx=wx2, wcy=252, wr=118;
      ctx.strokeStyle='rgba(240,240,255,.9)'; ctx.lineWidth=5;
      ctx.beginPath(); ctx.arc(wcx,wcy,wr,0,6.2832); ctx.stroke();
      ctx.lineWidth=3;
      var rot=runTime*0.25;
      for(var k=0;k<8;k++){
        var a=rot+k*Math.PI/4;
        ctx.beginPath(); ctx.moveTo(wcx,wcy);
        ctx.lineTo(wcx+Math.cos(a)*wr,wcy+Math.sin(a)*wr); ctx.stroke();
        ctx.fillStyle=['#ff6b81','#ffd94d','#6bcBff','#7ee08a'][k%4];
        ctx.beginPath(); ctx.arc(wcx+Math.cos(a)*wr,wcy+Math.sin(a)*wr,10,0,6.2832); ctx.fill();
      }
      ctx.strokeStyle='rgba(200,205,220,.9)'; ctx.lineWidth=7;
      ctx.beginPath(); ctx.moveTo(wcx-52,MAIN_Y+30); ctx.lineTo(wcx,wcy); ctx.lineTo(wcx+52,MAIN_Y+30); ctx.stroke();
    }
    /* 金門橋の遠景の山（区間4） */
    if(cam.x>10200){
      ctx.fillStyle='rgba(110,140,120,.5)';
      ctx.beginPath();
      ctx.moveTo(-50,VH); ctx.quadraticCurveTo(VW*0.4,240,VW*0.75,330);
      ctx.quadraticCurveTo(VW*0.95,380,VW+50,VH); ctx.closePath(); ctx.fill();
    }
  }

  /* 中景（パララックス0.6）：パームツリーなど */
  function drawPalm(sx,baseY,s,flip){
    ctx.save(); ctx.translate(sx,baseY); ctx.scale(flip*-s||s,s);
    ctx.strokeStyle='#8a6b42'; ctx.lineWidth=7; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(7,-58,16,-104); ctx.stroke();
    ctx.strokeStyle='#3f9e4d'; ctx.lineWidth=5;
    for(var i=0;i<6;i++){
      var a=-0.25-i*0.42;
      ctx.beginPath(); ctx.moveTo(16,-104);
      ctx.quadraticCurveTo(16+Math.cos(a)*30,-104+Math.sin(a)*22-8,16+Math.cos(a)*52,-104+Math.sin(a)*40+12);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawMid(){
    var f=0.6, off=cam.x*f;
    var span=340;
    var startI=Math.floor(off/span)-1, endI=startI+Math.ceil(VW/span)+3;
    for(var i=startI;i<endI;i++){
      var sx=i*span+hash(i)*120-off;
      /* その画面位置に対応するワールド座標で区間を判定し、
         パームツリーは街並み（区間1）とビーチ（区間3）だけに出す */
      var zoneHere=zoneAt(cam.x+sx);
      if(zoneHere===0||zoneHere===2){
        drawPalm(sx,mainYAt(cam.x+sx)+58,0.9+hash(i+99)*0.35,i%2?1:-1);
      }
    }
  }

  /* 切れ目の区間（本線セグメントの無い範囲）。地面と橋桁はこの区間も
     一緒に切って描き、見た目と落下判定を一致させる（「道が続いて
     見えるのに落ちる」の解消）。金門橋の切れ目にも同じく適用する */
  function trackGaps(){
    var ms=SEGS.filter(function(s){ return !s.upper; }).slice().sort(function(p,q){ return p.x0-q.x0; });
    var gaps=[];
    for(var i=1;i<ms.length;i++){
      if(ms[i].x0-ms[i-1].x1>8) gaps.push([ms[i-1].x1,ms[i].x0]);
    }
    return gaps;
  }
  function inGap(gaps,x){ for(var i=0;i<gaps.length;i++){ if(x>gaps[i][0]&&x<gaps[i][1]) return true; } return false; }
  function subtractGaps(gaps,a,b){
    var subs=[[a,b]];
    gaps.forEach(function(g){
      var out=[];
      subs.forEach(function(s){
        if(g[1]<=s[0]||g[0]>=s[1]){ out.push(s); return; }
        if(g[0]>s[0]) out.push([s[0],g[0]]);
        if(g[1]<s[1]) out.push([g[1],s[1]]);
      });
      subs=out;
    });
    return subs.filter(function(s){ return s[1]-s[0]>1; });
  }

  /* 地面と水面（ワールド座標）。陸の区間は地面の表面が線路の坂に沿う */
  function groundPath(a,b){
    var yBot=cam.y+VH+60; /* 縦カメラ分だけ下へ余分に描く */
    ctx.beginPath();
    ctx.moveTo(a-cam.x,yBot);
    ctx.lineTo(a-cam.x,mainYAt(a)+16);
    for(var wx=a+24;wx<b;wx+=24) ctx.lineTo(wx-cam.x,mainYAt(wx)+16);
    ctx.lineTo(b-cam.x,mainYAt(b)+16);
    ctx.lineTo(b-cam.x,yBot);
    ctx.closePath();
  }
  function drawGround(){
    var x0=Math.floor(cam.x), x1=x0+VW;
    var gaps=trackGaps();
    var bounds=[0,3800,7700,8600,11200,15500,WORLD_W];
    var kinds=['street','dirt','sand','water','bridge','land'];
    for(var z=0;z<6;z++){
      var a=Math.max(x0,bounds[z]), b=Math.min(x1,bounds[z+1]);
      if(b<=a) continue;
      var sx=a-cam.x, w=b-a;
      if(kinds[z]==='street'){
        ctx.fillStyle='#9aa0a8';
        subtractGaps(gaps,a,b).forEach(function(s2){ groundPath(s2[0],s2[1]); ctx.fill(); });
        ctx.strokeStyle='#c9cdd2'; ctx.lineWidth=12; ctx.lineCap='round';
        subtractGaps(gaps,a,b).forEach(function(s2){
          ctx.beginPath();
          ctx.moveTo(s2[0]-cam.x,mainYAt(s2[0])+19);
          for(var qx=s2[0]+24;qx<s2[1];qx+=24) ctx.lineTo(qx-cam.x,mainYAt(qx)+19);
          ctx.lineTo(s2[1]-cam.x,mainYAt(s2[1])+19); ctx.stroke();
        });
        ctx.fillStyle='#f5f0e0';
        for(var wx=Math.ceil(a/90)*90;wx<b;wx+=90){ if(inGap(gaps,wx)) continue; ctx.fillRect(wx-cam.x,mainYAt(wx)+62,44,6); }
      } else if(kinds[z]==='dirt'){
        ctx.fillStyle='#c2a068';
        subtractGaps(gaps,a,b).forEach(function(s2){ groundPath(s2[0],s2[1]); ctx.fill(); });
        ctx.fillStyle='#a8843f';
        for(var wx2=Math.ceil(a/46)*46;wx2<b;wx2+=46){
          if(inGap(gaps,wx2)) continue;
          ctx.fillRect(wx2-cam.x+hash(wx2)*20,mainYAt(wx2)+34+hash(wx2+3)*70,16,5);
        }
      } else if(kinds[z]==='sand'){
        ctx.fillStyle='#f2d492';
        subtractGaps(gaps,a,b).forEach(function(s2){ groundPath(s2[0],s2[1]); ctx.fill(); });
        ctx.fillStyle='#e3c078';
        for(var wx3=Math.ceil(a/60)*60;wx3<b;wx3+=60){
          if(inGap(gaps,wx3)) continue;
          ctx.beginPath();
          ctx.ellipse(wx3-cam.x+hash(wx3+5)*26,mainYAt(wx3)+44+hash(wx3+9)*60,13,4,0,0,6.2832);
          ctx.fill();
        }
      } else if(kinds[z]==='land'){
        /* 橋を渡り切った先の陸地（草地）。表面は線路の坂に沿う。
           ボス区間の切れ目でも地面を一緒に切る */
        ctx.fillStyle='#a9b06b';
        subtractGaps(gaps,a,b).forEach(function(s2){ groundPath(s2[0],s2[1]); ctx.fill(); });
        ctx.fillStyle='#87954f';
        for(var wx4=Math.ceil(a/52)*52;wx4<b;wx4+=52){
          if(inGap(gaps,wx4)) continue;
          ctx.fillRect(wx4-cam.x+hash(wx4)*22,mainYAt(wx4)+36+hash(wx4+7)*64,15,5);
        }
      } else {
        /* 水面（桟橋の下・金門橋の下）。水面の高さは線路の坂に沿う */
        var g=ctx.createLinearGradient(0,340,0,cam.y+VH+60);
        g.addColorStop(0,'#57b6e8'); g.addColorStop(1,'#1f6fb4');
        ctx.fillStyle=g; groundPath(a,b); ctx.fill();
        ctx.strokeStyle='rgba(255,255,255,.5)'; ctx.lineWidth=2.5;
        for(var r=0;r<3;r++){
          ctx.beginPath();
          for(var d4=0;d4<w;d4+=34){
            var wy=mainYAt(a+d4)+44+r*30+Math.sin((a+d4)*0.05+runTime*2+r)*3;
            if(d4===0) ctx.moveTo(sx+d4,wy); else ctx.lineTo(sx+d4,wy);
          }
          ctx.stroke();
        }
      }
    }
    /* サンタモニカ桟橋の柱（水区間 8600〜11200）。柱の上端は坂に沿う */
    ctx.fillStyle='#7a5a36';
    var pa=Math.max(8600,x0), pb=Math.min(11200,x1);
    for(var px2=Math.floor(pa/150)*150;px2<pb;px2+=150){
      ctx.fillRect(px2-cam.x-6,mainYAt(px2)+10,12,(cam.y+VH+60)-mainYAt(px2));
    }
  }

  /* 金門橋（ワールド座標・線路の背後） */
  function drawBridge(){
    if(cam.x+VW<11000||cam.x>15800) return;
    var towers=[12150,14350];
    ctx.strokeStyle='#d8542e'; ctx.lineWidth=10; ctx.lineCap='round';
    /* 主ケーブル */
    ctx.beginPath();
    for(var i=0;i<towers.length;i++){
      var tx=towers[i]-cam.x;
      ctx.moveTo(tx-1150,MAIN_Y-6);
      ctx.quadraticCurveTo(tx,120,tx+1150,MAIN_Y-6);
    }
    ctx.stroke();
    /* 吊りケーブル */
    ctx.lineWidth=3;
    for(var d=-1000;d<=1000;d+=125){
      for(var j=0;j<towers.length;j++){
        var txx=towers[j]+d-cam.x;
        if(txx<-20||txx>VW+20) continue;
        var sag=120+(MAIN_Y-6-120)*(Math.pow(Math.abs(d)/1150,2));
        ctx.beginPath(); ctx.moveTo(txx,sag+8); ctx.lineTo(txx,MAIN_Y-2); ctx.stroke();
      }
    }
    /* 塔 */
    for(var k=0;k<towers.length;k++){
      var bx=towers[k]-cam.x;
      if(bx<-160||bx>VW+160) continue;
      ctx.fillStyle='#e05a30';
      ctx.fillRect(bx-52,96,26,(cam.y+VH+60)-96);
      ctx.fillRect(bx+26,96,26,(cam.y+VH+60)-96);
      ctx.fillStyle='#c94a24';
      ctx.fillRect(bx-58,150,116,20); ctx.fillRect(bx-58,262,116,20);
      ctx.fillStyle='#f0703f';
      ctx.fillRect(bx-52,96,26,10); ctx.fillRect(bx+26,96,26,10);
    }
    /* 橋桁（主ケーブル端 x=15500 で打ち切り、その先は陸地）。
       切れ目の区間（11500-11680／13200-13440／14550-14710）は橋桁も
       一緒に切って見せ、見た目と落下判定を一致させる。地形と切れ目の
       位置自体は従来のまま変えていない */
    ctx.fillStyle='#b8451f';
    [[11200,11500],[11680,13200],[13440,14550],[14710,15500]].forEach(function(iv){
      var a=Math.max(iv[0],cam.x)-cam.x, b=Math.min(iv[1],cam.x+VW)-cam.x;
      if(b>a) ctx.fillRect(a,MAIN_Y+14,b-a,16);
    });
  }

  /* 線路（坂に沿って傾けて描く） */
  function drawTrack(){
    for(var i=0;i<SEGS.length;i++){
      var s=SEGS[i];
      if(s.x1<cam.x-40||s.x0>cam.x+VW+40) continue;
      var x0=s.x0-cam.x, len=s.x1-s.x0;
      var ang=Math.atan2(s.y1-s.y0,len), segLen=Math.sqrt(len*len+(s.y1-s.y0)*(s.y1-s.y0));
      /* 支柱（縦の柱はワールド座標のまま、長さはその地点の線路高さから決める） */
      ctx.fillStyle=s.upper?'#a5793f':'#8a6b42';
      for(var px=Math.ceil(s.x0/170)*170;px<s.x1;px+=170){
        var py=segY(s,px);
        ctx.fillRect(px-cam.x-5,py+12,10,(s.upper?mainYAt(px)-py+30:(cam.y+VH+60)-py-12));
      }
      ctx.save();
      ctx.translate(x0,s.y0); ctx.rotate(ang);
      /* 枕木 */
      ctx.fillStyle='#7a5a36';
      for(var tx2=0;tx2<segLen;tx2+=26){
        ctx.fillRect(tx2-3,4,16,7);
      }
      /* 橋の区間は桁を太く（主ケーブル端 x=15500 で打ち切り） */
      if(!s.upper&&s.x0>=11200&&s.x0<15500){
        var gLen=(s.x1>15500)?segLen*(15500-s.x0)/(s.x1-s.x0):segLen;
        ctx.fillStyle='#c2502a'; ctx.fillRect(0,11,gLen,10);
      }
      /* レール（2本の鋼） */
      ctx.fillStyle='#5b6068'; ctx.fillRect(0,0,segLen,5);
      ctx.fillStyle='#c8ccd4'; ctx.fillRect(0,0,segLen,2);
      ctx.fillStyle='#4a4e55'; ctx.fillRect(0,8,segLen,3);
      ctx.restore();
    }
  }

  /* 缶バッジ */
  function drawBadge(b,now){
    var sx=b.x-cam.x;
    if(sx<-30||sx>VW+30) return;
    var bobY=b.gold?0:Math.sin(now*3+b.x*0.05)*2.5;
    var y=b.y+bobY, r=b.gold?17:14;
    ctx.save(); ctx.translate(sx,y);
    if(b.gold){ ctx.shadowColor='rgba(255,210,60,.95)'; ctx.shadowBlur=16; }
    ctx.fillStyle=b.gold?'#ffd94d':'#f4b942';
    ctx.strokeStyle=b.gold?'#c9930a':'#a86e12'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.arc(0,0,r,0,6.2832); ctx.fill(); ctx.stroke();
    ctx.shadowBlur=0;
    ctx.strokeStyle='rgba(255,243,207,.9)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,0,r-5.5,0,6.2832); ctx.stroke();
    ctx.fillStyle='#fff3cf';
    ctx.beginPath();
    var R=r-4.5, r2=R*0.45;
    for(var i=0;i<10;i++){
      var a=-Math.PI/2+i*Math.PI/5, rr=(i%2===0)?R:r2;
      var px3=Math.cos(a)*rr, py3=Math.sin(a)*rr;
      if(i===0) ctx.moveTo(px3,py3); else ctx.lineTo(px3,py3);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* 通常モグラ（本線沿いの地面）：描画は共通の土台（AZUKI.drawMole）。
     看板の文字はモグラ側の signText（HONK!）で差し替わる */
  function drawNormalMoles(now){
    for(var i=0;i<moles.length;i++) AZUKI.drawMole(moles[i]);
  }

  /* 金モグラ（看板なしの隠しキャラ。描画は通常モグラと共通の土台） */
  var goldMoleView={x:MOLE_X,baseY:0,up:0,gold:true,found:false};
  function drawMole(now){
    if(mole.mode==='wait'||mole.mode==='gone') return;
    var reveal=mole.mode==='rise'?Math.min(1,mole.t/0.45):1;
    var top=upYAt(MOLE_X);
    goldMoleView.baseY=top; goldMoleView.up=reveal;
    AZUKI.drawMole(goldMoleView);
    if(mole.mode==='show'){
      var sx=MOLE_X-cam.x;
      if(sx<-220||sx>VW+220) return;
      ctx.save();
      ctx.font='800 15px "M PLUS Rounded 1c",sans-serif';
      ctx.textAlign='center';
      ctx.fillStyle='#fff3cf';
      ctx.strokeStyle='rgba(90,55,10,.8)'; ctx.lineWidth=4;
      var ty=top-64+Math.sin(now*6)*2;
      ctx.strokeText('！',sx,ty); ctx.fillText('！',sx,ty);
      ctx.restore();
    }
  }

  /* ゴール：ヘイヘイ撃破後にだけ出現する牌坊（パイファン）アーチ */
  function drawGoal(){
    if(!goalSpawned) return;
    var gx=goalX-cam.x;
    if(gx<-260||gx>VW+260) return;
    var top=mainYAt(goalX);
    /* 柱（朱色） */
    ctx.fillStyle='#c23a24';
    ctx.fillRect(gx-96,top-188,16,188); ctx.fillRect(gx+80,top-188,16,188);
    ctx.fillStyle='#a02c1a';
    ctx.fillRect(gx-96,top-60,16,10); ctx.fillRect(gx+80,top-60,16,10);
    ctx.fillStyle='#7d1f12';
    ctx.fillRect(gx-102,top-8,28,8); ctx.fillRect(gx+74,top-8,28,8);
    /* 下段の屋根（青緑の瓦） */
    ctx.fillStyle='#2e7f76';
    ctx.beginPath();
    ctx.moveTo(gx-128,top-150); ctx.lineTo(gx+128,top-150); ctx.lineTo(gx+108,top-168); ctx.lineTo(gx-108,top-168);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle='#35958a';
    ctx.beginPath();
    ctx.moveTo(gx-128,top-150); ctx.lineTo(gx-108,top-168); ctx.lineTo(gx-96,top-150); ctx.closePath();
    ctx.moveTo(gx+128,top-150); ctx.lineTo(gx+108,top-168); ctx.lineTo(gx+96,top-150); ctx.closePath();
    ctx.fill();
    /* 上段の屋根 */
    ctx.fillStyle='#2e7f76';
    ctx.beginPath();
    ctx.moveTo(gx-84,top-196); ctx.lineTo(gx+84,top-196); ctx.lineTo(gx+66,top-214); ctx.lineTo(gx-66,top-214);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle='#35958a';
    ctx.beginPath();
    ctx.moveTo(gx-84,top-196); ctx.lineTo(gx-66,top-214); ctx.lineTo(gx-54,top-196); ctx.closePath();
    ctx.moveTo(gx+84,top-196); ctx.lineTo(gx+66,top-214); ctx.lineTo(gx+54,top-196); ctx.closePath();
    ctx.fill();
    ctx.fillStyle='#d9a94f'; ctx.fillRect(gx-4,top-228,8,16);
    /* 扁額（GOAL） */
    ctx.fillStyle='#8a2a18';
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(gx-52,top-192,104,34,6); else ctx.rect(gx-52,top-192,104,34);
    ctx.fill();
    ctx.strokeStyle='#d9a94f'; ctx.lineWidth=2.5; ctx.stroke();
    ctx.save();
    ctx.font='800 21px "M PLUS Rounded 1c",sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='#ffe9b8';
    ctx.fillText('GOAL',gx,top-174);
    ctx.restore();
    /* 提灯 */
    var sway=Math.sin(runTime*3)*2;
    [-84,84].forEach(function(off){
      ctx.strokeStyle='#7d1f12'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(gx+off,top-150); ctx.lineTo(gx+off+sway,top-138); ctx.stroke();
      ctx.fillStyle='#e0342c';
      ctx.beginPath(); ctx.ellipse(gx+off+sway,top-128,9,11,0,0,6.2832); ctx.fill();
      ctx.fillStyle='#d9a94f'; ctx.fillRect(gx+off+sway-5,top-140,10,3); ctx.fillRect(gx+off+sway-5,top-119,10,3);
    });
  }

  /* 樽（転がってくる／跳ね返されて飛ぶ） */
  function drawBarrels(){
    for(var i=0;i<barrels.length;i++){
      var b=barrels[i], sx=b.x-cam.x;
      if(sx<-50||sx>VW+50) continue;
      var cy=b.y-19;
      ctx.save(); ctx.translate(Math.round(sx),Math.round(cy)); ctx.rotate(b.rot);
      ctx.fillStyle='#a06a32';
      ctx.beginPath();
      if(ctx.roundRect) ctx.roundRect(-17,-18,34,36,7); else ctx.rect(-17,-18,34,36);
      ctx.fill();
      ctx.strokeStyle='#6e4525'; ctx.lineWidth=2.5; ctx.stroke();
      ctx.fillStyle='#7d4f22';
      ctx.fillRect(-17,-7,34,5); ctx.fillRect(-17,4,34,5);
      ctx.fillStyle='#c98d4b'; ctx.fillRect(-12,-15,7,30);
      ctx.restore();
      if(b.state==='fly'){
        ctx.save(); ctx.strokeStyle='rgba(255,255,255,.5)'; ctx.lineWidth=2; ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(sx-26,cy-6); ctx.lineTo(sx-52,cy-6);
        ctx.moveTo(sx-24,cy+7); ctx.lineTo(sx-44,cy+7); ctx.stroke(); ctx.restore();
      }
    }
  }

  /* 中ボス：木のトラックに乗ったヘイヘイ（プログラム描画）
     赤い大きな頭・ティールの体と尾羽・黄色いくちばし。
     樽が当たっている間は目を回す */
  function drawHeihei(now){
    if(!boss||(!boss.active&&!boss.defeated)) return;
    var sx=boss.hx-cam.x;
    if(sx<-220||sx>VW+260) return;
    var bottom=boss.bottom;
    var dizzy=boss.stunTimer>0;
    var tilt=boss.grounded?Math.max(-0.17,Math.min(0.17,(boss.tilt||0)*1.8)):Math.max(-0.2,Math.min(0.26,boss.vy*0.0003));
    if(dizzy) tilt+=Math.sin(now*30)*0.05;
    var bounce=boss.grounded?Math.sin(now*24)*1.1:0;
    ctx.save();
    ctx.translate(Math.round(sx),Math.round(bottom+bounce));
    ctx.rotate(tilt);
    /* 影 */
    ctx.fillStyle='rgba(60,35,10,.25)';
    ctx.beginPath(); ctx.ellipse(0,5,56,7,0,0,6.2832); ctx.fill();
    /* 木のトラック（荷台と車輪） */
    ctx.fillStyle='#8a5a30';
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(-56,-26,112,16,4); else ctx.rect(-56,-26,112,16);
    ctx.fill();
    ctx.fillStyle='#a5793f'; ctx.fillRect(-56,-26,112,5);
    ctx.strokeStyle='#6e4525'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(-56,-18); ctx.lineTo(56,-18); ctx.moveTo(-30,-26); ctx.lineTo(-30,-10);
    ctx.moveTo(4,-26); ctx.lineTo(4,-10); ctx.moveTo(34,-26); ctx.lineTo(34,-10); ctx.stroke();
    ctx.fillStyle='#7d5a33'; ctx.fillRect(-58,-34,8,10); ctx.fillRect(50,-34,8,10);
    drawWheel(-36,-8); drawWheel(38,-8);
    /* 尾羽（ティール） */
    ctx.fillStyle='#1f8a80';
    ctx.beginPath();
    ctx.moveTo(-16,-52); ctx.quadraticCurveTo(-42,-66,-48,-88);
    ctx.quadraticCurveTo(-34,-84,-30,-70); ctx.quadraticCurveTo(-28,-84,-20,-92);
    ctx.quadraticCurveTo(-18,-76,-12,-64); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#2aa198';
    ctx.beginPath(); ctx.moveTo(-16,-52); ctx.quadraticCurveTo(-30,-62,-34,-76);
    ctx.quadraticCurveTo(-24,-70,-18,-60); ctx.closePath(); ctx.fill();
    /* 体（ティール） */
    ctx.fillStyle='#23a08f';
    ctx.beginPath(); ctx.ellipse(-2,-46,21,19,-0.15,0,6.2832); ctx.fill();
    ctx.fillStyle='#35bfa9';
    ctx.beginPath(); ctx.ellipse(2,-42,13,11,-0.15,0,6.2832); ctx.fill();
    /* 足 */
    ctx.strokeStyle='#e8a13a'; ctx.lineWidth=3.5; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(-8,-30); ctx.lineTo(-8,-24); ctx.moveTo(6,-30); ctx.lineTo(6,-24); ctx.stroke();
    /* 頭（赤くて大きい） */
    var hx2=16, hy2=-78, hr=21;
    if(dizzy){ hx2+=Math.sin(now*26)*2; }
    ctx.fillStyle='#d8402e';
    ctx.beginPath(); ctx.arc(hx2,hy2,hr,0,6.2832); ctx.fill();
    ctx.fillStyle='#e85a41';
    ctx.beginPath(); ctx.arc(hx2-5,hy2-6,hr*0.62,0,6.2832); ctx.fill();
    /* とさか */
    ctx.fillStyle='#c23324';
    ctx.beginPath(); ctx.ellipse(hx2-2,hy2-hr-3,6,8,0.3,0,6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx2+7,hy2-hr-1,5,6.5,0.5,0,6.2832); ctx.fill();
    /* くちばし（黄色） */
    ctx.fillStyle='#f7b731';
    ctx.beginPath();
    ctx.moveTo(hx2+hr-4,hy2-3); ctx.lineTo(hx2+hr+15,hy2+2); ctx.lineTo(hx2+hr-4,hy2+8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle='#e09a1f';
    ctx.beginPath();
    ctx.moveTo(hx2+hr-4,hy2+8); ctx.lineTo(hx2+hr+11,hy2+3); ctx.lineTo(hx2+hr-2,hy2+13);
    ctx.closePath(); ctx.fill();
    /* 目：通常は前を見る目／当たった時は目を回す（××＋渦巻き星） */
    if(dizzy){
      ctx.strokeStyle='#fff'; ctx.lineWidth=2.6;
      [hx2+4,hx2+14].forEach(function(ex){
        ctx.beginPath();
        ctx.moveTo(ex-4,hy2-10); ctx.lineTo(ex+4,hy2-2);
        ctx.moveTo(ex+4,hy2-10); ctx.lineTo(ex-4,hy2-2);
        ctx.stroke();
      });
      ctx.fillStyle='#ffe94d';
      for(var si=0;si<3;si++){
        var sa=now*7+si*2.09, sr=30;
        var stx=hx2+Math.cos(sa)*sr, sty=hy2-14+Math.sin(sa)*9;
        ctx.save(); ctx.translate(stx,sty); ctx.rotate(sa);
        ctx.fillRect(-1.5,-5,3,10); ctx.fillRect(-5,-1.5,10,3);
        ctx.restore();
      }
    } else {
      ctx.fillStyle='#fff';
      ctx.beginPath(); ctx.arc(hx2+9,hy2-6,7.5,0,6.2832); ctx.fill();
      ctx.fillStyle='#26221f';
      ctx.beginPath(); ctx.arc(hx2+11.5,hy2-6,3.6,0,6.2832); ctx.fill();
      ctx.fillStyle='#fff';
      ctx.beginPath(); ctx.arc(hx2+12.5,hy2-7.5,1.3,0,6.2832); ctx.fill();
    }
    ctx.restore();
  }

  /* スーパーカー＋あずき（一体型） */
  function drawCar(now){
    var p=player; if(!p) return;
    var sx=p.x-cam.x, bottom=p.bottom;
    /* 無敵中の点滅は共通の土台 */
    var alpha=AZUKI.damageBlinkAlpha(dmgState);
    /* 接地中は坂の傾きに合わせて車体を少し傾ける（見た目を少しだけ強調）。
       空中は従来通り速度に応じた傾き */
    var tilt=p.grounded
      ? Math.max(-0.17,Math.min(0.17,(p.tilt||0)*1.8))
      : Math.max(-0.24,Math.min(0.30,p.vy*0.00032));
    var bounce=p.grounded?Math.sin(now*26)*1.1:0;
    ctx.save();
    ctx.globalAlpha=alpha;
    ctx.translate(Math.round(sx),Math.round(bottom+bounce));
    ctx.rotate(tilt);
    /* 影 */
    ctx.fillStyle='rgba(60,35,10,.28)';
    ctx.beginPath(); ctx.ellipse(0,5,58,7,0,0,6.2832); ctx.fill();
    /* あずき（座席から上半身） */
    var aname=p.grounded?'azuki-idle':(p.vy<40?'azuki-jump':'azuki-fall');
    drawSpriteInCar(aname,2,-16,88);
    /* 車体：いかついスーパーカー */
    var bodyGrad=ctx.createLinearGradient(0,-44,0,0);
    bodyGrad.addColorStop(0,'#ff5a3c'); bodyGrad.addColorStop(0.55,'#e0342c'); bodyGrad.addColorStop(1,'#a31d18');
    ctx.fillStyle=bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-58,-8);
    ctx.lineTo(-56,-24);            /* リア */
    ctx.lineTo(-38,-27);
    ctx.lineTo(-16,-40);            /* キャビン後端 */
    ctx.lineTo(14,-42);
    ctx.lineTo(34,-30);             /* フロントガラス〜ボンネット */
    ctx.lineTo(56,-20);
    ctx.lineTo(60,-10);
    ctx.lineTo(58,-4);
    ctx.lineTo(-54,-3);
    ctx.closePath(); ctx.fill();
    /* キャビン（ガラス） */
    ctx.fillStyle='#2b3a4a';
    ctx.beginPath();
    ctx.moveTo(-14,-39); ctx.lineTo(12,-41); ctx.lineTo(30,-30); ctx.lineTo(-4,-29);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(160,220,255,.55)';
    ctx.beginPath();
    ctx.moveTo(2,-40); ctx.lineTo(12,-40.5); ctx.lineTo(26,-31); ctx.lineTo(10,-30);
    ctx.closePath(); ctx.fill();
    /* リアスポイラー */
    ctx.fillStyle='#7d130e';
    ctx.fillRect(-62,-38,7,16);
    ctx.fillRect(-70,-44,26,6);
    /* サイドのラインとドア */
    ctx.strokeStyle='rgba(90,10,5,.6)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(-30,-26); ctx.lineTo(-28,-6); ctx.moveTo(24,-24); ctx.lineTo(30,-6); ctx.stroke();
    ctx.fillStyle='#ffd94d'; ctx.fillRect(38,-19,14,5);  /* ヘッドライト */
    ctx.fillStyle='#7d130e'; ctx.fillRect(-59,-16,5,7);  /* テール */
    /* 排気 */
    ctx.fillStyle='#3c4046'; ctx.fillRect(-63,-9,6,5);
    /* タイヤ */
    drawWheel(-36,-6); drawWheel(38,-6);
    ctx.restore();
    /* スピード感の風切り線（走行中のみ） */
    if(state==='play'&&p.grounded){
      ctx.strokeStyle='rgba(255,255,255,.35)'; ctx.lineWidth=2; ctx.lineCap='round';
      for(var i=0;i<3;i++){
        var ly2=bottom-24-i*16, lx=sx-86-((runTime*420+i*47)%70);
        ctx.beginPath(); ctx.moveTo(lx,ly2); ctx.lineTo(lx+30,ly2); ctx.stroke();
      }
    }
  }
  function drawSpriteInCar(name,cx,bottomY,w){
    var im=IMG[name]; if(!im||!im.naturalWidth) return;
    var h=w*im.naturalHeight/im.naturalWidth;
    ctx.save(); ctx.imageSmoothingEnabled=false;
    ctx.drawImage(im,Math.round(cx-w/2),Math.round(bottomY-h),w,h);
    ctx.restore();
  }
  function drawWheel(x,y){
    ctx.save(); ctx.translate(x,y);
    ctx.fillStyle='#1d1f24';
    ctx.beginPath(); ctx.arc(0,0,14,0,6.2832); ctx.fill();
    ctx.fillStyle='#9aa0a8';
    ctx.beginPath(); ctx.arc(0,0,7.5,0,6.2832); ctx.fill();
    ctx.strokeStyle='#565b63'; ctx.lineWidth=2.4;
    for(var i=0;i<3;i++){
      var a=wheelRot+i*Math.PI/3;
      ctx.beginPath(); ctx.moveTo(-Math.cos(a)*6.4,-Math.sin(a)*6.4);
      ctx.lineTo(Math.cos(a)*6.4,Math.sin(a)*6.4); ctx.stroke();
    }
    ctx.restore();
  }

  /* ハート（ライフ回復）：線路の少し上に浮かせて上下にゆらす（ステージ1と同じ見せ方） */
  function drawHearts(now){
    var him=IMG['heart'];
    for(var i=0;i<heartPickups.length;i++){
      var h=heartPickups[i];
      if(h.taken) continue;
      var sx=h.x-cam.x;
      if(sx<-80||sx>VW+80) continue;
      var top=h.upper?upYAt(h.x):mainYAt(h.x);
      var bob=Math.sin(now*3+h.x)*3;
      ctx.fillStyle='rgba(60,40,10,.22)';
      ctx.beginPath(); ctx.ellipse(sx,top+5,17,4.5,0,0,6.29); ctx.fill();
      if(him&&him.naturalWidth){
        ctx.save();
        ctx.shadowColor='rgba(255,120,150,.95)'; ctx.shadowBlur=12+Math.sin(now*6)*4;
        ctx.imageSmoothingEnabled=false;
        var cy2=Math.round(top-46+bob);
        ctx.drawImage(him,Math.round(sx-him.naturalWidth/2),cy2-Math.round(him.naturalHeight/2),him.naturalWidth,him.naturalHeight);
        ctx.restore();
      }
    }
  }

  function render(now){
    ctx.clearRect(0,0,VW,VH);
    drawSky();
    /* 遠景にも縦カメラのパララックスを付け、坂の上下動が背景からも
       伝わるようにする（中景・地面・線路はワールド変換で完全追従） */
    ctx.save();
    ctx.translate(0,-cam.y*0.35);
    drawFar();
    ctx.restore();
    /* ワールド描画は縦カメラ分だけずらす（ステージ3と同じ方式）。
       空と遠景は画面基準のまま */
    ctx.save();
    ctx.translate(0,-cam.y);
    drawMid();
    drawGround();
    drawBridge();
    drawTrack();
    for(var i=0;i<badges.length;i++) if(!badges[i].taken) drawBadge(badges[i],now);
    for(var j=0;j<dropBadges.length;j++) if(!dropBadges[j].taken) drawBadge(dropBadges[j],now);
    if(goldBadge&&!goldBadge.taken) drawBadge(goldBadge,now);
    drawHearts(now);
    drawNormalMoles(now);
    drawMole(now);
    drawGoal();
    drawBarrels();
    drawHeihei(now);
    drawCar(now);
    /* 波紋・吠え文字・パーティクル・ポップアップは共通の演出描画 */
    AZUKI.drawFx();
    ctx.restore();
  }

  /* ---------- メインループ ---------- */
  var lastT=0;
  function loop(ts){
    if(!ACTIVE){ lastT=0; requestAnimationFrame(loop); return; }
    var now=ts/1000;
    var dt=Math.min(0.033,lastT?now-lastT:0.016);
    lastT=now;
    update(dt);
    render(now);
    requestAnimationFrame(loop);
  }
  resetGame();
  showScreen(null);
  IN.syncControlMode();
  requestAnimationFrame(loop);
}
return {
  activate:function(view){
    if(!INITED){ init(view); INITED=true; }
    ACTIVE=true; api.sync(); api.toTitle();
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
