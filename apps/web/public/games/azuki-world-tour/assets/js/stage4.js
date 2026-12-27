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
   コース・地形・配置、分岐ルート、金門橋の描画、中ボス・ペリカン
   戦、缶バッジの絵、金モグラの例外方式（近づくと自動で顔を出す）。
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
          <span class="score-item" style="display:none"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#f4b942" stroke="#a86e12" stroke-width="3"/><circle cx="20" cy="20" r="10.5" fill="none" stroke="#fff3cf" stroke-width="2"/><path d="M20 13l2.1 4.6 5 .6-3.7 3.4 1 4.9L20 24l-4.4 2.5 1-4.9-3.7-3.4 5-.6z" fill="#fff3cf"/></svg><span id="badgeVal">0 / 100</span></span>
          <span class="score-item"><span class="cap">TIME</span><span id="timeVal">0:00</span></span>
        </div>
        <div class="hud-right">
          <div class="stage-tag hud-panel">STAGE 4 · CALIFORNIA</div>
          <button class="icon-btn" id="muteBtn" aria-label="音のオン・オフ">♪</button>
          <button class="icon-btn" id="pauseBtn" aria-label="一時停止">❚❚</button>
        </div>
      </div>
      <div id="bossHud" style="display:none;position:absolute;top:64px;left:50%;transform:translateX(-50%);background:linear-gradient(180deg,rgba(52,32,20,.88),rgba(30,18,10,.92));border:2px solid #d9a94f;border-radius:999px;padding:6px 18px 7px;box-shadow:0 6px 18px rgba(0,0,0,.5);white-space:nowrap">
        <span style="font-size:12px;font-weight:800;letter-spacing:.18em;color:#ffe9b8;margin-right:8px">ペリカン</span><span id="bossPips" style="font-size:17px;color:#ff5d7a;letter-spacing:2px">♥♥♥♥♥</span>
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
        <div class="lead">ペリカンをやっつけてゴール！ カリフォルニア制覇！</div>
        <img class="result-belly" src="assets/common/azuki-belly.png" alt="へそ天ポーズのあずき">
        <div class="rank-lbl">RANK</div>
        <div class="rank" id="rankVal">S</div>
        <div class="stats">
          <!-- ステージ4は缶バッジの個数を出さない（分岐で1回では全部取れないため、2026-12-27決定）。要素自体は共通の結果表示が使うので残し、見た目だけ隠す -->
          <span style="display:none"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#f4b942" stroke="#a86e12" stroke-width="3"/><path d="M20 13l2.1 4.6 5 .6-3.7 3.4 1 4.9L20 24l-4.4 2.5 1-4.9-3.7-3.4 5-.6z" fill="#fff3cf"/></svg>缶バッジ</span><span class="v" id="stBone" style="display:none">0 / 100</span>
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
          <!-- ステージ4は缶バッジの個数を出さない（分岐で1回では全部取れないため、2026-12-27決定）。要素自体は共通の結果表示が使うので残し、見た目だけ隠す -->
          <span style="display:none"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#f4b942" stroke="#a86e12" stroke-width="3"/><path d="M20 13l2.1 4.6 5 .6-3.7 3.4 1 4.9L20 24l-4.4 2.5 1-4.9-3.7-3.4 5-.6z" fill="#fff3cf"/></svg>缶バッジ</span><span class="v" id="ovBadge" style="display:none">0 / 100</span>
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
        <img src="assets/stage4/s4-boss-modal-800.webp" alt="ペリカンが投げた樽を、クラクションで跳ね返す" style="display:block;width:100%;max-width:330px;margin:2px auto 6px;border-radius:12px">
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
     背景（5枚）・「車に乗るあずき」・樽・ボス登場モーダルの絵・
     トラックとペリカン（3ポーズ）は本番素材（2026-12-27）。
     見た目は「背景＋道の帯だけ」に絞った（2026-12-27決定）。
     地面・柱・橋は描かない。
     仕組み：車で自動走行（380px/s）、操作はジャンプだけ。
     物理値は共通の土台（AZUKI.PHYS：重力／ジャンプ初速／コヨーテ／
     ジャンプバッファ／落下上限）を参照する。
     舞台はカリフォルニア名所巡り：パームツリーの街並み→ハリウッド
     サインの丘→サンタモニカの桟橋と観覧車→金門橋。
     コースはジェットコースター感を詰めた高低差（2026-12-27再設計、
     スーパーファミコンのドンキーコングのトロッココースがお手本）：
     単一コースで、全体は下り基調（y=80→2260、落下の合計が登りの
     3倍超）。急な落下を繰り返す：序盤の落下（520→980）、ハリウッド
     の頂上（y=1080）から谷（y=1750）への一気の下り、終盤の落下
     （1840→2280）。下りでは速度上限の1.5倍まで届く。カメラが縦に
     も滑らかに追従する。急な登りへの着地がすり抜けないよう、着地
     判定は前フレームの x での路面高さと比べる形に直してある。
     速度は坂で緩急が付く（下り最大1.5倍／登りは平地の1.0倍までしか落とさない、平地380）。
     上ルート・分岐は2026-12-27に廃止（クロスするコースが不評の
     ため）。単一コースにバッジ・ハート・金モグラを集約。缶バッジ100個
     （配置93＋通常モグラ落下6＋金モグラの金1）。通常モグラ6匹は
     本線沿いの地面にいて、近づくと顔を出し「HONK!」の看板が出る。
     出ている間に近くでクラクションを鳴らすと驚いて缶バッジを落とす。
     金モグラは本線沿い（x=10350）で、通りかかると自動で顔を出し、
     金の缶バッジを落とす（看板なし）。
     切れ目に落ちたらライフ-1で、切れ目の先の線路に戻って走り続ける。
     切れ目の区間は地面・橋桁も一緒に切って描く（見た目と判定の一致）。
     ハートは合計2個：本線の合流直後に1個、難所の上ルートの先の
     ご褒美台に1個（ライフ回復。共通仕様で満タンでも触れたら
     取った扱いで消えるが回復はしない。取得音は満タンでも鳴る）。
     缶バッジの取得判定は、車に乗るあずきの一体イラストの中で
     あずきが描かれている範囲に合わせた矩形＋バッジの円との
     重なり判定（ステージ4固有）。
     クラクションは共通の吠えの仕組みに「名前・音・文字を差し替えた
     吠え」として乗せる：クールダウンは吠えと同じで、車の前方から
     金／クリーム色の二重波紋が広がり、モグラ判定は広がる輪との円形
     判定。車速対応で波紋の広がる速度だけ上げ（設定値800）、届く範囲
     は最大で概ね360px相当にする。
     中ボス戦：金門橋を完全に渡り切った先（陸側 x=15900）まで来ると
     ペリカンが前方に現れる。その瞬間にゲームを止めて説明モーダル
     （ペリカンの絵・「HONKで跳ね返せ！」の一文・OKボタン）を出し、OKで
     戦闘が始まる。ボス戦区間に入る（橋の上にはペリカンも
     切れ目も出ない。バッジも置かない）。ボス区間の線路は「切れ目を
     含む塊（3種類）」を撃破まで順番に繰り返すループ型で、線路の端は
     存在しない。撃破するとループを抜けて、その先に牌坊ゴールが出現し
     到達でクリア。前方を走るペリカン（木のトラック）が樽を転がして
     くる。樽はジャンプで回避でき、車の前方10〜260pxにある間に
     クラクションを鳴らすと前方へ跳ね返ってペリカンに1ダメージ
     （全ての樽が対象）。5ヒットで撃破。樽に当たるとライフ-1＋
     ノックバック＋共通の無敵2秒。切れ目ではペリカンが先に跳んで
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
     ペリカン撃破後に動的に出現する（goalSpawned/goalX）。ボス区間の
     線路はループ型に動的生成するため、ワールド長は実質無制限として扱う */
  var BOSS_START_X=36200;
  var MAIN_Y=436, UP_Y=306;

  /* ---------- コースの高低差（ジェットコースター級）プロファイル ----------
     線路の高さを制御点 [x, y] の折れ線で定義する（yが小さい＝高い）。
     カメラが縦にも追従するので、コースは画面の上下幅を超えてよい。
     本線はDKC「マインカートコースター」の流れのトレース：
     スタートの下り→ジャンプなしで下の線路へ落ちる→登って穴を跳ぶ→
     大きな山と端の穴→小さい足場3連→急な下り→跳ぶたびに高い足場へ
     上がる段差2連→大きな山（ここだけ減速）→下って小さい穴→登って
     深い切れ目→大きな切れ目（真ん中に浮き島、モグラ付き）→
     でこぼこ直線（すぐ上に並行の線路、跳べば乗れる）→登って穴→
     斜めの小片のある大きな切れ目→急な下り→高い
     線路へ跳び上がる。後半は本物の後半の流れ：斜めの小片の
     大きな切れ目→でこぼこ直線と並行線路→深い切れ目の先の上下
     2択→下の線路へ落下→小さい穴の連続→斜めの小片の切れ目→
     浮き島2つの大きな切れ目→小さい穴4連。その最後に長い一本坂
     （x=32000→35000）で一気に下ってボス区間へ入る。金モグラは
     この坂の途中（x=33500）にいる。
     平地の通常速度は570px/s（従来の1.5倍、2026-12-27本人の決定）。
     後半には最初の坂と同じ上限速度まで出る急な下りが3か所ある。
     足場が細かい所（小さい足場3連・小さい穴の連続）だけは
     SLOW_ZONES で速度を抑えてある。モグラは15匹、缶バッジは
     配置143＋モグラ落下15＋金1＝総数159個（個数非表示なので
     ボーナスステージ扱いで多め）。
     切れ目の両端はほぼ同じ高さにしてあり、その場所の速度でも従来の
     ジャンプで渡れる（全切れ目をシミュレーションで確認済み）。 */
  /* 切れ目の位置（セグメントの区切り）は従来のまま。高さだけを
     ジェットコースター型に組み替えた（2026-12-27） */
  var MAIN_PTS=[
    [0,200],[500,190],[950,500],[1130,640],[1750,510],[1930,640],
    [2500,470],[2950,455],[3130,500],[3380,510],[3560,520],[3810,535],
    [3990,550],[4240,565],[4420,590],[4950,940],[5150,870],[5700,855],
    [5900,780],[6450,765],[7000,950],[7180,980],[7900,650],[8300,690],
    [8900,1020],[9060,1040],[9600,880],[9860,905],[10400,1000],[11200,1380],
    [11380,1280],[11680,1320],[11980,1350],[12400,1150],[12580,1180],[13100,1330],
    [13640,1580],[14300,1750],[14480,1670],[15000,1650],[15600,1470],[16200,1400],
    [16380,1440],[17000,1980],[17540,2130],[18300,2290],[18480,2310],[19000,2140],
    [19300,2090],[19600,1900],[20800,2010],[21400,1650],[21580,1690],[22300,1470],
    [22460,1900],[23200,2080],[23380,2100],[23900,1830],[24060,1860],[24330,1892],
    [24490,1917],[24760,1942],[24860,1960],[25400,2333],[25940,2473],[26100,2503],
    [26800,2050],[27600,2200],[28200,2620],[28800,2320],[28960,2390],[29600,2405],[29750,2415],[30390,2430],
    [30540,2440],[31180,2455],[31330,2465],[32000,2465],[35000,3865],[36500,3865]];
  /* 上ルート：分岐1（谷の上を高く渡る）／分岐2（下ルートを跨ぐ立体交差。
     最高 y=55 で本線との高低差は最大430px超）／難所（切れ目3つを連続
     ジャンプで渡る短い足場の列。その先のご褒美台にハートと金モグラ）。
     各分岐とも入口は本線の約115〜140px上（ジャンプで届く高さ）に置き、
     合流の手前で本線の高さまで降りて1本に戻る */
  var UP_PTS=[]; /* 上ルートは2026-12-27に廃止（単一コース化） */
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
  function upYAt(x){ return mainYAt(x); } /* 互換用（上ルート廃止後は本線と同じ） */
  /* ---------- 速度の緩急 ----------
     平地の基準速度は570px/s（2026-12-27に従来の380の1.5倍へ）。
     下り坂（slope>0）では最大2.0倍まで加速し、登り坂（slope<0）では
     平地の1.0倍までしか減速しない。接地中は現在の坂の傾きから目標
     速度を決め、滑らかに寄せる。空中は跳んだ時の速度を保つ */
  var BASE_SPEED=570; /* 2026-12-27：平地の通常速度を従来の1.5倍に（本人の決定） */
  /* 減速する登りはこの1か所だけ（大きな落下の前の登り） */
  var SLOW_CLIMBS=[[7180,7900]];
  /* 足場が細かい所（小さい足場3連と小さい穴の連続）は、通常速度を
     1.5倍に上げた分、ここだけ速度を抑えて渡れるようにする */
  var SLOW_ZONES=[[1800,4420,0.70],[22460,25400,0.75]];
  function speedForSlope(s){
    /* 登りでは平地の速度（1.0倍）までしか落とさない。下りは最大
       2.0倍まで伸びる（2026-12-27：2.5倍で一旦極端に速くしたが、
       少し難しくなりすぎたため本人の判断で2.0倍に下げた） */
    return BASE_SPEED*Math.max(1.0,Math.min(2.0,1+s*2.2));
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
    'mole':'assets/common/mole.png','mole-gold':'assets/common/mole-gold.png',
    'heart':'assets/common/heart.png',
    'bg-city':'assets/stage4/s4-bg-city.webp','bg-hollywood':'assets/stage4/s4-bg-hollywood.webp',
    'bg-pier':'assets/stage4/s4-bg-pier.webp','bg-bay':'assets/stage4/s4-bg-bay.webp',
    'bg-boss':'assets/stage4/s4-bg-boss.webp','car-azuki':'assets/stage4/s4-car-azuki-dot.png',
    'barrel':'assets/stage4/s4-barrel-dot.png',
    'road-ribbon':'assets/stage4/s4-road-ribbon.webp',
    'truck':'assets/stage4/s4-truck-dot.png','pelican-normal':'assets/stage4/s4-pelican-normal.png',
    'pelican-dizzy':'assets/stage4/s4-pelican-dizzy.png','pelican-tired':'assets/stage4/s4-pelican-tired.png'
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
  var BOSS_TRACK_X=36500; /* ボス区間のループ線路が始まる x（橋を渡り切った陸側） */
  var MAIN_SEGS=[
    [0,950],[1130,1750],[1930,2950],[3130,3380],[3560,3810],[3990,4240],
    [4420,4950],[5150,5700],[5900,7000],[7180,8900],[9060,9600],[9860,10400],
    [11200,12400],[12580,13100],[13640,15000],[15000,16200],[16380,17000],[17540,18300],[18480,19600],
    [19850,21400],[21580,22300],[22460,23200],[23380,23900],[24060,24330],[24490,24760],
    [24860,25400],[25940,26800],[27600,28800],[28960,29600],[29750,30390],[30540,31180],
    [31330,32000],[32000,35000],[35000,36500]]; /* ボス区間のループ線路（下記 BOSS_CHUNKS を動的生成）。
    金門橋の切れ目（11500-11680／13200-13440／14550-14710）は従来のまま。
    本線の切れ目（4000-4170／7450-7630）は合流点から十分離してあり、
    合流の勢いでジャンプしても切れ目の手前に着地できる */
  var UP_SEGS=[];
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
  /* 切れ目の中の小片（浮き島は本線プロファイルの延長線上、斜めの
     小片は緩やかな傾きで置き、乗り移ってそのまま転がり落ちても
     先の線路に届くようにしてある）と、本線のすぐ上に並行する線路
     （跳べば届く距離。乗っても乗らなくても進める） */
  SEGS.push({x0:10550,x1:10950,y0:mainYAt(10550),y1:mainYAt(10950),upper:false});
  SEGS.push({x0:13300,x1:13460,y0:mainYAt(13300),y1:mainYAt(13300)+20,upper:false});
  /* 後半の追加セグメント：斜めの小片・並行線路・上下2択・浮き島2つ */
  SEGS.push({x0:17200,x1:17360,y0:mainYAt(17200),y1:mainYAt(17200)+20,upper:false});
  SEGS.push({x0:18900,x1:19500,y0:mainYAt(18900)-150,y1:mainYAt(19500)-150,upper:true});
  SEGS.push({x0:19800,x1:20350,y0:mainYAt(19800)-140,y1:mainYAt(20350)-140,upper:true});
  SEGS.push({x0:25580,x1:25900,y0:mainYAt(25580),y1:mainYAt(25580)+20,upper:false});
  SEGS.push({x0:27050,x1:27400,y0:mainYAt(27050),y1:mainYAt(27400),upper:false});
  SEGS.push({x0:27480,x1:27595,y0:mainYAt(27480),y1:mainYAt(27595),upper:false});
  SEGS.push({x0:11280,x1:11880,y0:mainYAt(11280)-150,y1:mainYAt(11880)-150,upper:true});

  /* ---------- ボス区間のループ線路（項目12） ----------
     切れ目を含む適度な長さの塊を3種類用意し、ペリカン撃破まで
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
                   y0:mainYAt(BOSS_TRACK_X),y1:mainYAt(BOSS_TRACK_X),upper:false,gen:true});
      }
      bossTrackEnd+=ch.len;
    }
  }
  function finishBossTrack(){
    /* 撃破後：ループ生成を止め、ゴールの先まで届く直線をつなぐ */
    bossTrackDone=true;
    SEGS.push({x0:bossTrackEnd,x1:bossTrackEnd+2400,y0:mainYAt(BOSS_TRACK_X),y1:mainYAt(BOSS_TRACK_X),upper:false,gen:true});
    bossTrackEnd+=2400;
  }
  /* ---------- 缶バッジ配置（配置143個＋通常モグラ落下15＋金モグラ
     の金1＝総数159個。ステージ4は個数を表示しないのでボーナス
     ステージ扱いで多めに置く） ---------- */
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
  var LY=function(x){ return mainYAt(x)-46; };
  var MT=function(x){ return mainYAt(x); };
  var UY=function(x){ return mainYAt(x)-196; }; /* 並行の上の線路用（線路-150、さらに上に46） */
  /* トレースしたコースに沿って配置（配置143個。ステージ4は個数を表示しないのでボーナスステージ扱いで多め） */
  bLine(120,420,150,LY); bLine(560,920,90,LY); bLine(2560,2880,106,LY);
  bLine(3180,3330,150,LY); bLine(3610,3760,150,LY); bLine(4040,4190,150,LY);
  bLine(4480,4900,140,LY); bLine(5200,5560,120,LY);
  bLine(6500,6950,150,LY); bLine(7240,7840,200,LY);
  bLine(9120,9540,140,LY);
  bLine(11240,11940,233,LY); bLine(11340,11820,160,UY);
  bLine(11860,12360,166,LY); bLine(12640,13040,133,LY);
  bLine(13700,14240,180,LY); bLine(14540,14960,140,LY);
  /* 切れ目の弧バッジ（段差を跳び上がる所と斜めの小片の所） */
  [[950,1130],[1750,1930],[2950,3130],[3380,3560],[3810,3990],[4240,4420],
   [4950,5150],[5700,5900],[8900,9060],[9600,9860],[10400,11200],[12400,12580],[13100,13640],
   [25400,25940]]
    .forEach(function(g){ bArc(g[0],g[1],MT,2,MAIN_PTS); });
  /* 浮き島2つの大きな切れ目は、弧だと島の道路の下に潜るバッジが
     出るため、島の上に直接置く（2026-12-27） */
  bLine(27150,27250,100,LY); bLine(27500,27590,90,LY);
  /* 後半の配置 */
  bLine(15700,16100,200,LY); bLine(16450,16900,150,LY); bLine(17600,17950,350,LY);
  bLine(18840,19540,233,LY); bLine(18960,19440,160,UY); bLine(26500,26750,250,LY);
  /* 最後の長い坂とボス手前はボーナスステージ扱いで密に並べる。
     坂の上の段（-116）は車の届かない高さで取りこぼし感が出るため
     置かない（2026-12-27） */
  bLine(32300,33380,120,LY); bLine(33620,34700,120,LY); /* 33500は金モグラの落下バッジと重なるので空ける */
  bLine(35300,36200,100,LY);
  /* 金モグラ（本線沿い。落とす金の缶バッジが周囲の配置バッジと
     重ならない位置） */
  var MOLE_X=33500; /* 最後の長い坂の途中（2026-12-27：浮き島から移動、本人の提案） */
  var goldBadge=null;

  /* ---------- 通常モグラ15匹（本線沿いの地面のみ。上ルートには置かない） ----------
     仕組み（近接出現・看板・吠え判定）は共通の土台。看板の文字だけ
     クラクション用に「HONK!」へ差し替える（signText）。
     車が速いので、顔を出す距離（430px）はステージ1〜3（250px）より
     広めにして取り逃しにくくする（車速対応の設定値として共通部品へ
     渡す）。クラクションの判定は広がる輪との円形判定（共通仕様）で、
     届く範囲は車速対応で最大概ね360px相当。
     出ている間に輪が届くと驚いて缶バッジを1個、真上に落とす。
     位置は切れ目・橋の塔・バッジのラインと重ならない場所を選んだ */
  var MOLE_XS=[800,1500,2700,4650,5600,6700,8200,9300,10200,10750,12100,13900,19100,22100,27900];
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
  var heartPickups=[{x:3700,taken:false},{x:24180,taken:false}];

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
  /* ---------- 中ボス（ペリカン）戦の状態 ----------
     ペリカンはあずきの前方（PELICAN_OFFSET先）を走り続け、樽を転がしてくる。
     樽は全部クラクションで跳ね返せる（反射範囲 REFLECT_MIN〜MAX）。
     5ヒットで撃破すると、その先に牌坊ゴールが出現する */
  var PELICAN_OFFSET=460, REFLECT_MIN=10, REFLECT_MAX=260;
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
     drawCar は「車に乗るあずき」の一体イラスト（元素材200×96を
     150×72に縮小）を、中心＝player.x、タイヤの下端＝
     player.bottom+8 で描く。判定の矩形は絵全体（車全体）に
     合わせる（2026-12-27に本人が「車全体に広げる」と決定。
     あずきの範囲だけだとボンネットに触れて見えるバッジが
     取れなかったため）。バッジは、その矩形とバッジの円
     （通常r14／金r17、drawBadge と同じ）が重なった時に取得する。
     車体の傾き・上下のバウンスは判定に含めない */
  /* バッジ判定の矩形は、車に乗るあずきの一体イラスト全体
     （150×72表示の車全体。絵は中心＝p.x、タイヤの下端＝
     p.bottom+8 で描く） */
  function azukiDrawRect(p){
    return {x0:p.x-75, x1:p.x+75, y0:p.bottom-64, y1:p.bottom-6};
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
    cam.x=0; cam.y=Math.max(-300,Math.min(3900,player.bottom-VH*0.60));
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
     ペリカンが登場した瞬間に開く。state='bossintro' の間は update が
     進まない（ポーズと同じ扱い）のでゲーム内時間は止まる。OKボタン
     （または Enter）で閉じると、そのまま戦闘が始まる */
  function openBossIntro(){
    state='bossintro';
    stopBGM();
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
      var yOf=mainYAt;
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
    /* ボス戦開始：金門橋を渡り切った先まで来たらペリカンが前方に現れる */
    if(!boss.active&&!boss.defeated&&p.x>=BOSS_START_X){
      boss.active=true;
      boss.hx=p.x+PELICAN_OFFSET;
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

    /* ペリカンの位置：あずきの前方に常に見える位置を保つ */
    boss.hx=p.x+PELICAN_OFFSET;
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
        /* 万一落ちても次の線路の上に戻す（ペリカンは落下で消えない） */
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
    if(p.grounded){
      /* 加速は速く、減速はゆっくり：下りの勢いが登りでもしばらく残る */
      var spdT=speedForSlope(p.slope||0);
      /* 減速するのは特定の山だけ（大きな落下の前の登り2か所）。
         それ以外の登りは平地の速度のまま駆け上がる */
      if((p.slope||0)<0){
        for(var sz=0;sz<SLOW_CLIMBS.length;sz++){
          if(p.x>=SLOW_CLIMBS[sz][0]&&p.x<=SLOW_CLIMBS[sz][1]){ spdT=Math.min(spdT,BASE_SPEED*0.85); break; }
        }
      }
      for(var zz=0;zz<SLOW_ZONES.length;zz++){
        if(p.x>=SLOW_ZONES[zz][0]&&p.x<=SLOW_ZONES[zz][1]) spdT=Math.min(spdT,BASE_SPEED*SLOW_ZONES[zz][2]);
      }
      var spdR=(spdT>curSpeed)?3.2:1.8;
      curSpeed+=(spdT-curSpeed)*Math.min(1,dt*spdR);
    }
    var prevX=p.x;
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
            if(prevBottom<=segY(s,prevX)+0.5&&p.bottom>=sy){
              if(!land||sy<landY){ land=s; landY=sy; }
            }
          }
        }
        if(land){ p.bottom=landY; p.vy=0; p.grounded=true; p.levelTop=landY; p.upper=land.upper;
          p.tilt=Math.atan2(land.y1-land.y0,land.x1-land.x0);
          p.slope=(land.y1-land.y0)/Math.max(1,land.x1-land.x0);
          burst(p.x,p.bottom,5,'#d9c9a3',60); }
      }
      /* 切れ目に落ちた：今の x にある一番低い道より 250px 下まで
         落ちたら落下とする（道が無い場所では従来通り levelTop 基準）。
         急な下りの空中では真下に道があるので誤判定しない */
      var lowestSurf=null;
      for(var fi=0;fi<SEGS.length;fi++){
        var fs=SEGS[fi];
        if(p.x>=fs.x0-4&&p.x<=fs.x1+4){ var fsy=segY(fs,p.x); if(lowestSurf===null||fsy>lowestSurf) lowestSurf=fsy; }
      }
      if(lowestSurf!==null){ if(p.bottom>lowestSurf+250){ fallOut(); } }
      else{
        /* 切れ目の上では、着地先になる次の線路の始点の高さも基準に
           入れる。速いジャンプで手前の線路を飛び越えた時、着地前に
           落下扱いになる誤判定を防ぐ（2026-12-27） */
        var refY=p.levelTop, bestNX=Infinity;
        for(var ni=0;ni<SEGS.length;ni++){ var ns=SEGS[ni];
          if(ns.x0>=p.x-4&&ns.x0<bestNX){ bestNX=ns.x0; var ny0=segY(ns,ns.x0); if(ny0>refY) refY=ny0; } }
        if(p.bottom>refY+250){ fallOut(); }
      }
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
      var hy2=Math.round(mainYAt(hp2.x)-46);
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

    /* 金モグラ：本線を通りかかると自動で顔を出す（ステージ4固有の例外方式） */
    if(mole.mode==='wait'&&p.grounded&&p.x>MOLE_X-260){
      mole.mode='rise'; mole.t=0; sfxSurprise();
    } else if(mole.mode==='rise'){
      mole.t+=dt;
      if(mole.t>=0.45){
        mole.mode='show'; mole.t=0;
        goldBadge={x:MOLE_X,y:Math.round(mainYAt(MOLE_X)-46),taken:false}; /* 落下物はモグラの真上（共通仕様） */
        sfxGold();
        burst(MOLE_X,mainYAt(MOLE_X)-60,10,'#ffe94d',120);
        popup(MOLE_X,Math.round(mainYAt(MOLE_X))-120,AZUKI.TEXT.GOLD_MOLE,'#ffd76a',19);
      }
    } else if(mole.mode==='show'){
      mole.t+=dt;
      if(mole.t>1.6) mole.mode='gone';
    }

    /* 中ボス戦（開始判定・ペリカン・樽） */
    updateBoss(dt);
    if(state!=='play') return;

    /* ゴール（ペリカン撃破後に出現する牌坊アーチに到達でクリア） */
    if(goalSpawned&&p.x>=goalX){ gameClear(); return; }

    /* カメラ：横・縦とも共通部品。横は車の少し先（画面の36%位置）、
       縦はステージ3と同じ設定値（足元60%・係数4.2・先読み0.10・
       範囲-520〜1010）を共通の縦カメラ部品へ渡す */
    camProxy.x=p.x; camProxy.y=p.bottom; camProxy.vy=p.vy;
    AZUKI.followCameraXY(cam, camProxy, dt, {w:WORLD_W,h:VH}, {w:VW,h:VH},
      {anchor:0.36, lead:0, ease:8, footAnchor:0.60, lookAheadY:0.10, easeY:4.2, minY:-300, maxY:3900});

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
    if(wx<7600) return 0;         /* パームツリーの街並み */
    if(wx<15400) return 1;         /* ハリウッドの丘 */
    if(wx<22400) return 2;        /* サンタモニカ */
    return 3;                     /* 金門橋 */
  }
  /* 背景は本番素材5枚（街並み／ハリウッド／桟橋／橋の海／ボス戦の橋）。
     ステージ3と同じ方式：比率を保ち高さ=VHで敷き、区間の境目は
     カメラ中心の位置で次の絵を薄く重ねてフェードさせる */
  function drawBgLayer(im,alpha){
    if(!im||!im.naturalWidth||alpha<=0.001) return;
    var dispW=VH*im.naturalWidth/im.naturalHeight;
    var offX=cam.x*((dispW-VW)/(WORLD_W-VW));
    ctx.save(); ctx.globalAlpha=Math.min(1,alpha);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(im,-offX,0,dispW,VH);
    ctx.restore(); ctx.imageSmoothingEnabled=false;
  }
  function smooth01(t){ t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); }
  function drawBackground(){
    ctx.fillStyle='#8fc7ef'; ctx.fillRect(0,0,VW,VH);
    var camCx=cam.x+VW/2;
    var tHolly=smooth01((camCx-7600)/1200);  /* 街並み→ハリウッド */
    var tPier=smooth01((camCx-15400)/1200);   /* ハリウッド→桟橋 */
    var tBay=smooth01((camCx-22400)/1200);   /* 桟橋→橋の海 */
    var tBoss=smooth01((camCx-36200)/1400);  /* 橋の海→ボス戦の橋 */
    drawBgLayer(IMG['bg-city'],1);
    drawBgLayer(IMG['bg-hollywood'],tHolly);
    drawBgLayer(IMG['bg-pier'],tPier);
    drawBgLayer(IMG['bg-bay'],tBay);
    drawBgLayer(IMG['bg-boss'],tBoss);
  }

  /* 道（坂に沿って傾けて描く）。ステージ4の見た目は背景＋道だけに
     絞った（2026-12-27決定：要素を増やすほど切り貼り感が出たため）。
     地面・柱・橋は描かず、道の下の薄い影だけで背景から浮かせる。
     切れ目はセグメント自体が無いので道も切れる */
  function drawTrack(){
    for(var i=0;i<SEGS.length;i++){
      var s=SEGS[i];
      if(s.x1<cam.x-40||s.x0>cam.x+VW+40) continue;
      var x0=s.x0-cam.x, len=s.x1-s.x0;
      var ang=Math.atan2(s.y1-s.y0,len), segLen=Math.sqrt(len*len+(s.y1-s.y0)*(s.y1-s.y0));
      ctx.save();
      ctx.translate(x0,s.y0); ctx.rotate(ang);
      /* 道の下の薄い影（2段で落として柔らかく見せる） */
      ctx.fillStyle='rgba(45,55,70,.16)'; ctx.fillRect(-2,42,segLen+4,9);
      ctx.fillStyle='rgba(45,55,70,.07)'; ctx.fillRect(-2,51,segLen+4,8);
      /* 道の帯（水彩タイルをセグメント方向に繰り返す。位相は
         ワールド座標でそろえ、継ぎ目で柄がずれないようにする） */
      var rim=IMG['road-ribbon'];
      if(rim&&rim.naturalWidth){
        ctx.save();
        ctx.beginPath(); ctx.rect(-2,-3,segLen+4,45); ctx.clip();
        ctx.imageSmoothingEnabled=true;
        var tileW=512, ph=((s.x0%tileW)+tileW)%tileW;
        for(var rx=-ph;rx<segLen;rx+=tileW){
          ctx.drawImage(rim,0,0,1024,180,Math.round(rx),-3,tileW,45);
        }
        ctx.restore();
      } else {
        ctx.fillStyle='#8fa3b8'; ctx.fillRect(0,-3,segLen,45);
      }
      ctx.restore();
    }
  }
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
    var top=mainYAt(MOLE_X);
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

  /* ゴール：ペリカン撃破後にだけ出現する牌坊（パイファン）アーチ */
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
      var bim=IMG['barrel'];
      if(bim&&bim.naturalWidth){
        ctx.imageSmoothingEnabled=true;
        ctx.drawImage(bim,-20,-29,40,48);
      } else {
        ctx.fillStyle='#a06a32';
        ctx.beginPath();
        if(ctx.roundRect) ctx.roundRect(-17,-18,34,36,7); else ctx.rect(-17,-18,34,36);
        ctx.fill();
        ctx.strokeStyle='#6e4525'; ctx.lineWidth=2.5; ctx.stroke();
        ctx.fillStyle='#7d4f22';
        ctx.fillRect(-17,-7,34,5); ctx.fillRect(-17,4,34,5);
        ctx.fillStyle='#c98d4b'; ctx.fillRect(-12,-15,7,30);
      }
      ctx.restore();
      if(b.state==='fly'){
        ctx.save(); ctx.strokeStyle='rgba(255,255,255,.5)'; ctx.lineWidth=2; ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(sx-26,cy-6); ctx.lineTo(sx-52,cy-6);
        ctx.moveTo(sx-24,cy+7); ctx.lineTo(sx-44,cy+7); ctx.stroke(); ctx.restore();
      }
    }
  }

  /* 中ボス：木のトラックに乗ったペリカン（本番素材）
     体ごと後ろ（あずき側）を向いて樽を投げる絵。ヒット時の
     目回しは1枚絵では差し替えられないため、傾きの揺れで表す */
  function drawPelican(now){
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
    ctx.beginPath(); ctx.ellipse(4,6,88,7,0,0,6.2832); ctx.fill();
    var tim2=IMG['truck'];
    if(tim2&&tim2.naturalWidth){
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(tim2,-81,-72,170,78);
    }
    /* ペリカンはトラックと分けた絵を状態で差し替える：食らった
       直後は目回し、残りHPが少ないと疲れた顔、それ以外は投げる
       ポーズ */
    var pim=IMG[dizzy?'pelican-dizzy':(boss.hp<=2?'pelican-tired':'pelican-normal')];
    if(pim&&pim.naturalWidth){
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(pim,Math.round(-46-pim.naturalWidth/2),-30-pim.naturalHeight);
    }
    ctx.restore();
  }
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
    /* 車に乗るあずき（車と一体のイラスト1枚）。元の素材は200×96
       だが、元の車（幅130）の見た目に寄せて 150×72 で描く。
       中心＝p.x、タイヤの下端＝p.bottom+8 になる位置。
       影・傾き・上下の揺れは従来通りで、走行感はこの後の風切り線と
       背景・地面の流れで出す */
    var cim=IMG['car-azuki'];
    if(cim&&cim.naturalWidth){
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(cim,Math.round(-75),Math.round(-64),150,72);
    }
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
  function drawHearts(now){
    var him=IMG['heart'];
    for(var i=0;i<heartPickups.length;i++){
      var h=heartPickups[i];
      if(h.taken) continue;
      var sx=h.x-cam.x;
      if(sx<-80||sx>VW+80) continue;
      var top=mainYAt(h.x);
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
    drawBackground();
    /* ワールド描画は縦カメラ分だけずらす（ステージ3と同じ方式）。
       背景は画面基準のまま */
    ctx.save();
    ctx.translate(0,-cam.y);
    drawTrack();
    for(var i=0;i<badges.length;i++) if(!badges[i].taken) drawBadge(badges[i],now);
    for(var j=0;j<dropBadges.length;j++) if(!dropBadges[j].taken) drawBadge(dropBadges[j],now);
    if(goldBadge&&!goldBadge.taken) drawBadge(goldBadge,now);
    drawHearts(now);
    drawNormalMoles(now);
    drawMole(now);
    drawGoal();
    drawBarrels();
    drawPelican(now);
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
