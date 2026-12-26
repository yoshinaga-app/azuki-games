"use strict";
/* ================================================================
   あずきの世界一周（作り直し統合版）共通ファイル
   全ステージ共通の仕組みはここにだけ実装する：
   - ステージ登録と現在のステージ文脈（AZUKI.cur）
   - 画面フィット（全ステージ共通 960×540）
   - 画像読み込み
   - スプライト描画ヘルパー（原寸・足元基準／中心基準）
   - 音の生成基盤（WebAudio）と共通効果音（ステージ1〜3用キット）
   - 入力キット（キーボード／ボタン／スワイプ／操作モード切替）
     ※全ステージ共通。ステージ固有の差（左右移動なし等）は hooks の
     設定値（noMove／controlHints）で切り替える
   - パーティクル／ポップアップ／トースト等の演出ヘルパー
   - モグラの描画（通常・金共通）と BARK! 看板
   - 吠えの衝撃波などの演出描画（drawFx）
   数値・挙動は各単体試作の確定値をそのまま移植したもの。
   ================================================================ */
window.AZUKI = (function(){
  var stages = {};   /* ステージ番号 -> {activate(view), deactivate()} */
  var cur = null;    /* 現在表示中のステージの文脈 {view,ctx,IMG,cam,particles,popups,barkPops,getRings,worldTransform} */
  var hintEl = null; /* 現在表示中のビューの rotateHint 要素 */

  function registerStage(n, def){ stages[n] = def; }
  function getStage(n){ return stages[n]; }

  /* ---------- 画面フィット（全ステージ共通：960×540） ---------- */
  function fitScreen(hint){
    var stageEl = document.getElementById('stage');
    if(!stageEl) return;
    var w = window.innerWidth, h = window.innerHeight;
    var s = Math.min(w/960, h/540);
    stageEl.style.width = Math.floor(960*s)+'px';
    stageEl.style.height = Math.floor(540*s)+'px';
    /* 縦持ちでは16:9のまま縮小し、横向き推奨を小さく出す */
    var he = hint || hintEl;
    if(he) he.style.display = (w<h) ? 'block' : 'none';
  }
  window.addEventListener('resize', function(){ fitScreen(null); });

  /* ---------- 画像読み込み ---------- */
  function loadImages(files, onProgress){
    var IMG = {}, loaded = 0;
    var total = Object.keys(files).length;
    Object.keys(files).forEach(function(n){
      var im = new Image();
      im.onload = function(){ IMG[n] = im; loaded++; onProgress(loaded, total); };
      im.onerror = function(){ loaded++; onProgress(loaded, total); };
      im.src = files[n];
    });
    return IMG;
  }

  /* ---------- 描画ヘルパー ---------- */
  function rr(x,y,w,h,r){
    var ctx = cur.ctx;
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  }
  /* ドット素材専用：素材ファイルのピクセル寸法そのまま（1ドット＝1px）で描く。
     足元（下端）基準・中央揃え・スムージングなし・座標は整数化 */
  function drawSpriteNat(name,cx,bottomY,flip,alpha){
    var ctx = cur.ctx, im = cur.IMG[name];
    if(!im || !im.naturalWidth) return;
    var w = im.naturalWidth, h = im.naturalHeight;
    var rcx = Math.round(cx), rby = Math.round(bottomY);
    ctx.save(); ctx.globalAlpha = (alpha==null?1:alpha);
    ctx.imageSmoothingEnabled = false;
    ctx.translate(rcx,rby); if(flip) ctx.scale(-1,1);
    ctx.drawImage(im,-Math.round(w/2),-h,w,h); ctx.restore();
  }
  /* 中心基準・原寸（1ドット＝1px）で描く（収集物用） */
  function drawSpriteCNat(name,cx,cy,rot){
    var ctx = cur.ctx, im = cur.IMG[name];
    if(!im || !im.naturalWidth) return;
    var w = im.naturalWidth, h = im.naturalHeight;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(cx),Math.round(cy)); ctx.rotate(rot||0);
    ctx.drawImage(im,-Math.round(w/2),-Math.round(h/2),w,h); ctx.restore();
  }
  function hash(n){ var x = Math.sin(n*127.1)*43758.5453; return x-Math.floor(x); }
  function tileRng(seed){ var s = seed>>>0; return function(){ s = (s*1664525+1013904223)>>>0; return s/4294967296; }; }
  /* パターンの原点をワールド座標に固定して塗る：模様が地面・足場と一緒に流れる。
     radius>0 の時は角丸の形でクリップしてから塗る。 */
  function fillWorldPattern(pat,sx,sy,w,h,worldX,tileW,radius){
    var ctx = cur.ctx;
    ctx.save();
    if(radius){ rr(sx,sy,w,h,radius); } else { ctx.beginPath(); ctx.rect(sx,sy,w,h); }
    ctx.clip();
    var offX = -(((worldX%tileW)+tileW)%tileW);
    ctx.translate(sx+offX,sy);
    ctx.fillStyle = pat;
    ctx.fillRect(-offX,0,w,h);
    ctx.restore();
  }
  function fmtTime(t){ var s = Math.floor(t); return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2); }

  /* ================================================================
     共通の土台（数値・文言・仕組みはここに1つだけ定義する。
     ステージ側は値を書き写さず、設定値として渡すだけにする）
     ================================================================ */
  /* 1. 物理・ジャンプの確定値 */
  var PHYS = {
    GRAVITY:1950, JUMP_VY:-800, MAX_SPEED:305, ACCEL:2400,
    FRICTION_GROUND:2600, FRICTION_AIR:500,
    COYOTE_TIME:0.11, JUMP_BUFFER_TIME:0.13,
    FALL_CAP:1050, FASTFALL_CAP:1300, FASTFALL_GRAVITY_MULT:2.3
  };
  /* 2. 吠えの確定値 */
  var BARK = { COOLDOWN:0.55, RING_BASE:26, RING_SPEED:560, RING_LIFE:0.38, ANIM_TIME:0.32, HIT_PAD:30 };
  /* 3. モグラの確定値（出現距離などはステージ側から設定値で上書き可） */
  var MOLE = { APPEAR_DIST:250, SIZE:43, SINK:8, HIT_Y_OFF:-19, DROP_Y_OFF:44 };
  /* 5. ハート／ライフの確定値 */
  var LIFE = { START:3, MAX:3 };
  /* 6. ダメージ・無敵の確定値 */
  var DAMAGE = { INVULN_TIME:2 };
  /* 10. 共通文言（英語表記を基本に、ここで1か所管理） */
  var TEXT = {
    FOUND:'FOUND!', GOLD_MOLE:'GOLD MOLE!', GOLD:'GOLD!',
    LIFE_UP:'LIFE +1', GOAL:'GOAL!', BARK:'BARK!', SURPRISE:'！？',
    HURT:'いたっ！'
  };
  /* 13. ランク計算（式と基準は共通の1組だけ） */
  var RANK_THRESHOLDS = { S:66, A:52, B:36 };
  function calcRank(collect, moles, goldMoles){
    var points = collect + moles*2 + goldMoles*2;
    var rank = points>=RANK_THRESHOLDS.S ? 'S' : (points>=RANK_THRESHOLDS.A ? 'A' : (points>=RANK_THRESHOLDS.B ? 'B' : 'C'));
    return { points:points, rank:rank };
  }
  /* 1. 物理処理そのもの（移動・摩擦・ジャンプ・コヨーテ・落下・足場着地）。
     S={player, coyote, jumpBuffer} を更新する。演出は hooks で受ける */
  function stepPhysics(S, dt, opts){
    var p = S.player, P = PHYS, move = opts.move||0;
    if(move !== 0){ p.face = move; p.vx += move*P.ACCEL*dt; }
    else { var fr = p.grounded ? P.FRICTION_GROUND : P.FRICTION_AIR;
           p.vx -= Math.sign(p.vx)*Math.min(Math.abs(p.vx), fr*dt); }
    p.vx = Math.max(-P.MAX_SPEED, Math.min(P.MAX_SPEED, p.vx));
    if(p.grounded) S.coyote = P.COYOTE_TIME;
    if(S.jumpBuffer > 0 && (p.grounded || S.coyote > 0)){
      p.vy = P.JUMP_VY; p.grounded = false; S.coyote = 0; S.jumpBuffer = 0;
      if(opts.onJump) opts.onJump(p);
    }
    var ff = !!opts.fastFall;
    p.vy += (ff ? P.GRAVITY*P.FASTFALL_GRAVITY_MULT : P.GRAVITY)*dt;
    var cap = ff ? P.FASTFALL_CAP : P.FALL_CAP; if(p.vy > cap) p.vy = cap;
    var prevBottom = p.y + p.h;
    p.x += p.vx*dt; p.y += p.vy*dt;
    p.x = Math.max(opts.minX!=null?opts.minX:10, Math.min(opts.worldW-80, p.x));
    var wasGrounded = p.grounded; p.grounded = false; p.standing = null;
    if(p.vy >= 0){
      var plats = opts.platforms||[];
      for(var i=0;i<plats.length;i++){
        var pl = plats[i];
        if(p.x+p.w-8 > pl.x && p.x+8 < pl.x+pl.w && prevBottom <= pl.y+12 && p.y+p.h >= pl.y){
          if(!wasGrounded && p.vy > 420 && opts.onLand) opts.onLand(p, pl);
          p.y = pl.y - p.h; p.vy = 0; p.grounded = true; p.standing = pl; break;
        }
      }
    }
    return S;
  }
  /* 11. カメラ：横追従（共通）＋縦追従（共通部品。ステージ3・4が使う） */
  function followCameraX(cam, p, dt, worldW, viewW, opts){
    opts = opts||{};
    var anchor = opts.anchor!=null?opts.anchor:0.40, lead = opts.lead!=null?opts.lead:36, ease = opts.ease!=null?opts.ease:5.5;
    var tcx = Math.max(0, Math.min(worldW-viewW, p.x+p.w/2-viewW*anchor+lead));
    cam.x += (tcx-cam.x)*Math.min(1, dt*ease);
  }
  function followCameraXY(cam, p, dt, world, view, opts){
    followCameraX(cam, p, dt, world.w, view.w, opts);
    opts = opts||{};
    var easeY = opts.easeY!=null?opts.easeY:5.5;
    /* 基準は通常は体の中心。footAnchor を渡すと足元基準になり、
       lookAheadY（速度の先読み係数）と minY/maxY（追従範囲）も
       設定値で差し替えられる（ステージ3の縦カメラ用） */
    var baseY, anchorY;
    if(opts.footAnchor!=null){ baseY = p.y+p.h; anchorY = opts.footAnchor; }
    else { baseY = p.y+p.h/2; anchorY = opts.anchorY!=null?opts.anchorY:0.5; }
    var ty = baseY-view.h*anchorY+(opts.lookAheadY!=null ? p.vy*opts.lookAheadY : 0);
    var loY = opts.minY!=null?opts.minY:0;
    var hiY = opts.maxY!=null?opts.maxY:Math.max(0, world.h-view.h);
    var tcy = Math.max(loY, Math.min(hiY, ty));
    cam.y = (cam.y||0) + (tcy-(cam.y||0))*Math.min(1, dt*easeY);
  }
  /* 2. 吠えの仕組み本体：クールダウン・波紋・円形判定・吠えポーズ・
     BARK!文字・キラキラ。モグラに触れた時の扱い（金モグラの出現条件など
     ステージ固有の判断）は hooks.onTouch に委ねる */
  function getMouthPos(p){ return { x:p.x+p.w/2+p.face*38, y:p.y+8 }; }
  /* opts はステージ固有の設定値（未指定なら従来通り）：
     ringSpeed＝波紋の広がる速度（ステージ4のクラクションは車速対応で800）、
     popText＝吠え文字の差し替え（ステージ4は「プップー！」）、
     mouth＝音の出る位置を返す関数（ステージ4は車の前方） */
  function createBarkSystem(opts){
    opts = opts||{};
    var ringSpeed = opts.ringSpeed!=null ? opts.ringSpeed : BARK.RING_SPEED;
    var popText = opts.popText!=null ? opts.popText : null;
    var mouthFn = opts.mouth || null;
    var bs = { cd:0, anim:0, rings:[] };
    bs.tryBark = function(player, sfxBarkFn){
      if(bs.cd > 0 || !player) return false;
      bs.cd = BARK.COOLDOWN; bs.anim = BARK.ANIM_TIME;
      if(sfxBarkFn) sfxBarkFn();
      var mp = mouthFn ? mouthFn(player) : getMouthPos(player);
      bs.rings.push({x:mp.x, y:mp.y, r:BARK.RING_BASE, t:0});
      cur.barkPops.push({x:mp.x+player.face*16, y:mp.y-24, t:0, face:player.face, text:popText});
      for(var i=0;i<12;i++){
        var sa = (Math.random()-0.5)*1.15, sp = 110+Math.random()*170;
        cur.particles.push({x:mp.x, y:mp.y, vx:Math.cos(sa)*sp*player.face, vy:Math.sin(sa)*sp-16,
          t:0, life:0.32+Math.random()*0.28, color:(Math.random()>0.45?'#ffd76a':'#fff3da'),
          size:1.6+Math.random()*2.0, grav:0, sparkle:true});
      }
      return true;
    };
    /* 波紋の更新とモグラへの円形判定（中心からの距離 < r+HIT_PAD で全方向）。
       hooks.touchPad を渡すと onTouch を呼ぶ範囲だけを広げられる
       （ステージ2の金モグラ：広めの範囲で気づく、という固有条件用。
       実際に当てるかどうかの最終判定は onTouch 側が HIT_PAD で行う） */
    bs.update = function(dt, moles, hooks){
      bs.cd = Math.max(0, bs.cd-dt); bs.anim = Math.max(0, bs.anim-dt);
      var touchPad = (hooks && hooks.touchPad!=null) ? hooks.touchPad : BARK.HIT_PAD;
      /* 配列は差し替えずインプレースで更新し、ステージ側の参照と一致させる */
      for(var i=bs.rings.length-1;i>=0;i--){
        var r = bs.rings[i];
        r.t += dt; r.r = BARK.RING_BASE + r.t*ringSpeed;
        if(r.t < BARK.RING_LIFE && moles){
          moles.forEach(function(m){
            if(m.found) return;
            var dx = m.x-r.x, dy = (m.baseY+MOLE.HIT_Y_OFF)-r.y;
            if(Math.sqrt(dx*dx+dy*dy) >= r.r+touchPad) return;
            if(hooks && hooks.onTouch) hooks.onTouch(m, r);
          });
        }
        if(r.t >= BARK.RING_LIFE) bs.rings.splice(i,1);
      }
      return bs.rings;
    };
    return bs;
  }
  /* 3. モグラの近接出現（離れると引っ込む）。出現距離は設定値で渡せる。
     個体差の任意項目：rise＝出てくる速さ、linger/holdT＝離れてから
     引っ込むまでの猶予、revealT＝吠えで気づいた間だけ顔を出すタイマー
     （ステージ3の金モグラ）。どれも無いモグラは従来通りの動きになる */
  function updateMoles(moles, player, dt, appearDist){
    var dist = appearDist!=null ? appearDist : MOLE.APPEAR_DIST;
    moles.forEach(function(m){
      var target = 0;
      if(m.revealT != null){
        if(m.revealT > 0){ m.revealT -= dt; if(!m.found) target = 1; }
      } else if(!m.found && m.revealed && player && Math.abs(player.x+player.w/2-m.x) < dist){
        target = 1;
        if(m.linger != null) m.holdT = m.linger;
      } else if(m.linger != null && m.holdT > 0 && !m.found && m.revealed){
        m.holdT -= dt; target = 1;
      }
      if(m.revealCd > 0) m.revealCd -= dt;
      var riseRate = (m.rise != null) ? m.rise : 7;
      m.up += (target-m.up)*Math.min(1, dt*(target > m.up ? riseRate : 11));
      if(Math.abs(m.up-target) < 0.01) m.up = target;
    });
  }
  /* 4. 収集物の取得判定（円形）。取得時の数え方・演出は onCollect 側 */
  function checkCollectibles(items, pcx, pcy, radius, onCollect){
    items.forEach(function(it){
      if(it.taken) return;
      var dx = it.x-pcx, dy = it.y-pcy;
      if(dx*dx+dy*dy < radius*radius){ it.taken = true; onCollect(it); }
    });
  }
  /* 5. ハート回復：満タンなら回復しない（ライフは増えない） */
  function heal(livesState){
    if(livesState.lives >= LIFE.MAX) return false;
    livesState.lives++; return true;
  }
  /* 5b. ハート取得の共通仕様：ライフ満タンかどうかに関わらず、触れたら
     「取った扱い」になりハートは消える。回復できる時だけライフが増える
     （満タン時は回復せず、スコア等にも影響しない）。戻り値は
     {taken:true（常に取得成立）, healed:回復したかどうか} で、ステージ側は
     取得音を taken の時点で常に鳴らし（満タンでも鳴る）、回復演出
     （ポップアップ・ハート粒子）は healed の時だけ出す */
  function collectHeart(livesState){
    var healed = heal(livesState);
    return { taken:true, healed:healed };
  }
  /* 6. ダメージ・無敵（2秒）と点滅 */
  function createDamageState(){ return { invuln:0 }; }
  function applyDamage(ds, livesState){
    if(ds.invuln > 0) return false;
    livesState.lives = Math.max(0, livesState.lives-1);
    ds.invuln = DAMAGE.INVULN_TIME; return true;
  }
  function updateDamage(ds, dt){ ds.invuln = Math.max(0, ds.invuln-dt); }
  function resetDamage(ds){ ds.invuln = 0; }
  function damageBlinkAlpha(ds){
    if(ds.invuln <= 0) return 1;
    return (Math.floor(ds.invuln*12)%2 === 0) ? 0.35 : 1;
  }
  /* 12. HUD（ハート表示）と結果画面の共通部品：結果項目は
     収集物／金モグラ／モグラ発見／ランク の4項目だけ */
  function renderHeartsHTML(lives, max){
    var hh = '';
    for(var i=0;i<max;i++) hh += '<span class="heart'+(i<lives?'':' off')+'">♥</span>';
    return hh;
  }
  function fillResult(el, d){
    var res = calcRank(d.collect, d.moles, d.goldMoles);
    el('rankVal').textContent = res.rank;
    el('stBone').textContent = d.collect+' / '+d.total;
    el('stGold').textContent = d.goldMoles > 0 ? ('★ '+d.goldMoles+' / '+d.goldTotal) : '―';
    el('stMole').textContent = d.moles+' / '+d.moleTotal;
    return res;
  }
  /* 8. BGM再生の仕組み（曲データ＝melody/bass はステージ側が渡す） */
  function createBgmPlayer(AU, song){
    var timer = null, step = 0;
    var stepDur = song.stepDur||0.42, perTick = song.stepsPerTick||4, bassEvery = song.bassEvery||8;
    function tick(){
      if(!AU.state.AC || AU.state.muted) return;
      var t = AU.state.AC.currentTime+0.06;
      for(var k=0;k<perTick;k++){
        var s = step+k, mel = song.melody[s%song.melody.length];
        if(mel) AU.pluck(AU.mf(mel), t+k*stepDur, song.melVol||0.045, song.melDur||0.55);
        if(song.bass && s%bassEvery === 0){
          var bi = Math.floor(s/bassEvery)%song.bass.length;
          AU.pluck(AU.mf(song.bass[bi]), t+k*stepDur, song.bassVol||0.05, song.bassDur||1.1);
          /* コードのストラム（任意・未指定の曲では鳴らない）：ベースと
             同じタイミングで和音を少しずつずらして重ねる
             （ステージ3のウクレレ風BGM用） */
          if(song.chords){
            var ch = song.chords[bi%song.chords.length];
            for(var ci=0;ci<ch.length;ci++)
              AU.pluck(AU.mf(ch[ci]), t+k*stepDur+ci*(song.chordStrum||0), song.chordVol||0.02, song.chordDur||0.5);
          }
        }
        if(song.bass && s%bassEvery === bassEvery/2) AU.pluck(AU.mf(song.bass[Math.floor(s/bassEvery)%song.bass.length]+12), t+k*stepDur, song.bassOctVol||0.02, song.bassOctDur||0.7);
      }
      step += perTick;
    }
    return {
      start:function(){ if(timer || !AU.state.AC) return; step = 0; tick(); timer = setInterval(tick, stepDur*perTick*1000-30); },
      stop:function(){ if(timer){ clearInterval(timer); timer = null; } },
      get playing(){ return !!timer; }
    };
  }
  /* 14. 読み込み・開始の仕組み：画像一式を読み、完了判定を返す */
  function loadStageImages(files){
    var loaded = 0, total = Object.keys(files).length;
    var IMG = loadImages(files, function(l){ loaded = l; });
    return { IMG:IMG, isReady:function(){ return loaded >= total; }, loaded:function(){ return loaded; }, total:total };
  }

  /* ---------- 演出ヘルパー（パーティクル等） ---------- */
  function burst(x,y,n,color,spd){
    var particles = cur.particles;
    for(var i=0;i<n;i++){
      var a = Math.random()*6.283, v = (0.3+Math.random()*0.7)*(spd||100);
      particles.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-40,t:0,life:0.4+Math.random()*0.35,
        color:color,size:2+Math.random()*2.6,grav:300});
    }
  }
  function hearts(x,y,n){
    var particles = cur.particles;
    for(var i=0;i<n;i++)
      particles.push({x:x+(Math.random()-0.5)*36,y:y,vx:(Math.random()-0.5)*36,vy:-46-Math.random()*44,
        t:0,life:0.8+Math.random()*0.3,color:'#ff8fab',size:3+Math.random()*2.4,grav:-30,heart:true});
  }
  function popup(x,y,text,color,size){ cur.popups.push({x:x,y:y,text:text,color:color||'#fff2da',t:0,size:size||0}); }
  var toastTimer = null;
  function showToast(text){
    var el = cur.view.querySelector('#toast');
    if(!el) return;
    el.textContent = text; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ el.classList.remove('show'); },1700);
  }
  /* パーティクル／ポップアップ／BARK!文字の更新（配列はインプレースで更新し、
     ステージ側が持つ配列参照と常に一致させる） */
  function updateFxCore(dt){
    var particles = cur.particles, i, p;
    for(i=particles.length-1;i>=0;i--){
      p = particles[i];
      p.t += dt;
      if(p.t >= p.life){ particles.splice(i,1); continue; }
      p.vy += (p.grav||0)*dt; p.x += p.vx*dt; p.y += p.vy*dt;
    }
    var popups = cur.popups;
    for(i=popups.length-1;i>=0;i--){
      p = popups[i];
      p.t += dt; p.y -= 34*dt;
      if(p.t >= 0.95) popups.splice(i,1);
    }
    var barkPops = cur.barkPops;
    for(i=barkPops.length-1;i>=0;i--){
      p = barkPops[i];
      p.t += dt; p.y -= 18*dt;
      if(p.t >= 0.48) barkPops.splice(i,1);
    }
  }
  /* 演出の描画：吠えの衝撃波（金〜クリーム色の二重の波紋）・BARK!文字・
     パーティクル・ポップアップ。ステージ3はワールド変換の中で描くため
     cam.y を引かない（worldTransform=true） */
  function drawFx(){
    var ctx = cur.ctx, cam = cur.cam;
    var yOff = cur.worldTransform ? 0 : (cam.y||0);
    var rings = cur.getRings();
    rings.forEach(function(r){
      var rcx = r.x-cam.x, rcy = r.y-yOff;
      var lifeA = Math.max(0,1-r.t/0.38);
      ctx.save(); ctx.lineCap = 'round';
      for(var k=0;k<2;k++){
        var rrk = r.r-k*22;
        if(rrk <= 4) continue;
        ctx.globalAlpha = lifeA*(k===0?0.95:0.78);
        ctx.strokeStyle = (k===0)?'#e0aa3e':'#fff3da';
        ctx.lineWidth = (k===0?5.5:3.5);
        ctx.beginPath(); ctx.arc(rcx,rcy,rrk,0,6.2832); ctx.stroke();
      }
      ctx.restore();
    });
    /* 吠えた瞬間の「BARK!」文字：口元で少し拡大しながら短時間で消える */
    cur.barkPops.forEach(function(b){
      var bsx = b.x-cam.x, bsy = b.y-yOff;
      var pr = b.t/0.48, sc = 0.65+pr*0.65;
      var ba = (pr<0.55)?1:Math.max(0,1-(pr-0.55)/0.45);
      ctx.save(); ctx.globalAlpha = ba;
      ctx.translate(bsx,bsy); ctx.scale(sc,sc);
      ctx.font = '800 22px "M PLUS Rounded 1c",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(90,55,10,.85)';
      ctx.strokeText(b.text||TEXT.BARK,0,0);
      ctx.fillStyle = '#ffe9b8'; ctx.fillText(b.text||TEXT.BARK,0,0);
      ctx.restore();
    });
    cur.particles.forEach(function(p){
      var a = Math.max(0,1-p.t/p.life), sx = p.x-cam.x;
      ctx.save(); ctx.globalAlpha = a;
      if(p.sparkle){
        var ss = p.size*1.7*a+0.6;
        ctx.strokeStyle = p.color; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx-ss,p.y); ctx.lineTo(sx+ss,p.y);
        ctx.moveTo(sx,p.y-ss); ctx.lineTo(sx,p.y+ss);
        ctx.stroke();
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(sx,p.y,1.3,0,6.29); ctx.fill();
      } else if(p.heart){
        ctx.fillStyle = p.color; ctx.font = '800 '+(p.size*3.4)+'px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('♥',sx,p.y);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(sx,p.y,p.size,0,6.29); ctx.fill();
      }
      ctx.restore();
    });
    cur.popups.forEach(function(p){
      var a = p.t<0.7?1:Math.max(0,1-(p.t-0.7)/0.25), sx = p.x-cam.x;
      ctx.save(); ctx.globalAlpha = a;
      ctx.font = '800 '+(p.size||21)+'px "M PLUS Rounded 1c",sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = p.size?6:4; ctx.strokeStyle = 'rgba(60,35,5,.75)';
      ctx.strokeText(p.text,sx,p.y); ctx.fillStyle = p.color; ctx.fillText(p.text,sx,p.y);
      ctx.restore();
    });
  }

  /* ---------- モグラの描画（ステージ1〜3共通。寸法は MOLE 定数を参照） ---------- */
  /* モグラの横に立てる小さい木の看板：木目調の板に、
     モグラの方を向く矢印と「BARK!」を描く。モグラが出ている間だけ表示 */
  function drawMoleSign(m,sx){
    var ctx = cur.ctx;
    var baseY = m.baseY;
    var signX = sx+82; /* モグラの右隣に立て、矢印は左（モグラ向き） */
    ctx.fillStyle = '#7d5a33'; ctx.fillRect(signX-3,baseY-34,6,34);
    var bw = 104, bh = 44, bx = signX-bw/2, by = baseY-34-bh;
    var g = ctx.createLinearGradient(0,by,0,by+bh);
    g.addColorStop(0,'#b0824f'); g.addColorStop(1,'#8a5a30');
    ctx.fillStyle = g; rr(bx,by,bw,bh,8); ctx.fill();
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 2.5; rr(bx,by,bw,bh,8); ctx.stroke();
    ctx.fillStyle = 'rgba(70,44,18,.8)';
    ctx.beginPath(); ctx.arc(bx+8,by+8,2,0,6.29); ctx.arc(bx+bw-8,by+8,2,0,6.29);
    ctx.arc(bx+8,by+bh-8,2,0,6.29); ctx.arc(bx+bw-8,by+bh-8,2,0,6.29); ctx.fill();
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff6df';
    ctx.font = '800 17px "M PLUS Rounded 1c",sans-serif';
    ctx.fillText('←',bx+20,by+bh/2+1);
    ctx.font = '800 14px "M PLUS Rounded 1c",sans-serif';
    ctx.fillText(m.signText||TEXT.BARK,bx+64,by+bh/2+1);
    ctx.restore();
  }
  function drawMole(m){
    var ctx = cur.ctx, cam = cur.cam;
    var sx = m.x-cam.x; if(sx < -220 || sx > 960+220) return;
    var baseY = m.baseY;
    if(m.up > 0.02 && !m.found){
      /* 新素材は土の盛り上がり込みで高さ43px。原寸で描く。
         境目の影は付けず、その分だけ本体を下へずらす（MOLE_SINK）ことで
         地面から出てきているように見せる。出現は沈めた位置より上だけを
         クリップしてせり上がらせる。クリップの上端は baseY 基準で十分
         上まで取る（ステージ3の山頂プラトーのような y<0 の場所でも
         本体が全部はみ出して見えなくならないように） */
      var sink = MOLE.SINK, mh = MOLE.SIZE;
      var bottomY = baseY+sink+(1-m.up)*(mh+8);
      ctx.save(); ctx.beginPath(); ctx.rect(sx-60,baseY+sink-600,120,600); ctx.clip();
      drawSpriteNat(m.gold?'mole-gold':'mole',sx,bottomY,false,1);
      ctx.restore();
      /* 出ている間は横の木の看板で合図する（金モグラは隠しキャラなので看板なし） */
      if(m.up > 0.6 && !m.gold) drawMoleSign(m,sx);
    }
  }

  /* ---------- 音の生成基盤＋共通効果音（ステージ1〜3用キット） ---------- */
  function createAudioKit(){
    var st = { AC:null, masterGain:null, sfxGain:null, muted:false, collectCombo:0, collectComboT:0 };
    function initAudio(){
      if(st.AC){ if(st.AC.state === 'suspended') st.AC.resume(); return; }
      try{
        st.AC = new (window.AudioContext||window.webkitAudioContext)();
        st.masterGain = st.AC.createGain(); st.masterGain.gain.value = st.muted?0:0.9; st.masterGain.connect(st.AC.destination);
        st.sfxGain = st.AC.createGain(); st.sfxGain.gain.value = 1; st.sfxGain.connect(st.masterGain);
      }catch(e){ st.AC = null; }
    }
    function tone(freq,dur,type,vol,when,slideTo){
      if(!st.AC || st.muted) return;
      var AC = st.AC;
      var t = (typeof when === 'number') ? when : AC.currentTime;
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type||'sine'; o.frequency.setValueAtTime(freq,t);
      if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo),t+dur);
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol||0.15,t+0.018);
      g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      o.connect(g); g.connect(st.sfxGain);
      o.start(t); o.stop(t+dur+0.05);
    }
    function noiseBurst(dur,vol,freq){
      if(!st.AC || st.muted) return;
      var AC = st.AC;
      var t = AC.currentTime, len = Math.floor(AC.sampleRate*dur), buf = AC.createBuffer(1,len,AC.sampleRate), d = buf.getChannelData(0);
      var atkS = Math.floor(AC.sampleRate*0.014);
      for(var i=0;i<len;i++){ var aw = Math.min(1,i/atkS); aw = aw*aw*(3-2*aw); d[i] = (Math.random()*2-1)*(1-i/len)*aw; }
      var src = AC.createBufferSource(); src.buffer = buf;
      var f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq||900; f.Q.value = 1.1;
      var g = AC.createGain(); g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(st.sfxGain); src.start(t);
    }
    function pluck(freq,t,vol,dur){ /* ことんと鳴る撥弦っぽい音 */
      if(!st.AC || st.muted) return;
      var AC = st.AC;
      var o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain();
      o.type = 'triangle'; o.frequency.value = freq;
      o2.type = 'sine'; o2.frequency.value = freq*2;
      var g2 = AC.createGain(); g2.gain.value = 0.35;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+0.006);
      g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(st.sfxGain);
      o.start(t); o.stop(t+dur+0.05); o2.start(t); o2.stop(t+dur+0.05);
    }
    function mf(m){ return 440*Math.pow(2,(m-69)/12); }
    function sfxJump(){ tone(420,0.18,'sine',0.10,0,880); }
    function sfxBark(){
      if(!st.AC || st.muted) return;
      var t0 = st.AC.currentTime;
      /* 以前の試作の「ノコギリ波の2連吠え（ワンワン！）」：短いノコギリ波を2回、音程を落としながら鳴らす */
      [0,0.17].forEach(function(off,i){
        var t = t0+off;
        tone(i===0?740:790,0.13,'sawtooth',0.13,t,i===0?300:320);
        tone(i===0?370:395,0.13,'triangle',0.06,t,i===0?180:190);
      });
    }
    function sfxCollect(){
      if(!st.AC) return;
      var scale = [0,2,4,7,9,12,14,16,19,21,24];
      var midi = 84+scale[Math.min(st.collectCombo,scale.length-1)];
      var t = st.AC.currentTime;
      pluck(mf(midi),t,0.055,0.4); pluck(mf(midi+7),t+0.03,0.028,0.3);
    }
    function sfxFriend(){ if(!st.AC) return; [1046,1318,1568,2093].forEach(function(f,i){ pluck(f,st.AC.currentTime+i*0.09,0.05,0.45); }); }
    function sfxSurprise(){ tone(880,0.12,'triangle',0.09,0,1320); tone(1320,0.16,'triangle',0.07,st.AC?st.AC.currentTime+0.09:0,1760); }
    function sfxBell(){ if(!st.AC) return; var t = st.AC.currentTime; tone(1568,0.35,'sine',0.10,t); tone(1175,0.5,'sine',0.09,t+0.16); }
    function sfxHurt(){ tone(300,0.35,'sawtooth',0.08,0,90); tone(196,0.3,'square',0.05,st.AC?st.AC.currentTime+0.05:0,80); }
    function sfxFanfare(){
      if(!st.AC) return;
      var t0 = st.AC.currentTime;
      [[62,66,69],[65,69,72],[67,71,74],[74,78,81]].forEach(function(chord,i){
        var t = t0+i*0.32;
        chord.forEach(function(m){ pluck(mf(m),t,0.075,0.8); });
        pluck(mf(chord[0]-12),t,0.08,0.5);
      });
      [74,78,81,86].forEach(function(m,i){ pluck(mf(m),t0+1.3+i*0.11,0.07,0.6); });
    }
    /* ステージ4の固有効果音（クラクション＝吠えの音の差し替え、樽の反射、
       ボスヒット、金アイテム、ゲームオーバー）。音の作りはステージ4試作の
       確定値をそのまま移植し、土台（tone/pluck）は共通キットを使う */
    function sfxHorn(){
      if(!st.AC || st.muted) return;
      var t = st.AC.currentTime;
      /* プップー：2音同時のクラクションを短く2回 */
      [0,0.19].forEach(function(off,i){
        var d = i===0?0.12:0.2, tt = t+off;
        tone(392,d,'square',0.055,tt); tone(494,d,'square',0.055,tt);
        tone(196,d,'triangle',0.05,tt);
      });
    }
    function sfxReflect(){
      if(!st.AC || st.muted) return;
      var t = st.AC.currentTime;
      tone(660,0.1,'square',0.07,t); tone(990,0.16,'square',0.07,t+0.07);
    }
    function sfxBossHit(){
      if(!st.AC || st.muted) return;
      var t = st.AC.currentTime;
      tone(520,0.14,'sawtooth',0.08,t,240); tone(180,0.22,'square',0.06,t+0.08,90);
      pluck(1318,t+0.05,0.06,0.3);
    }
    function sfxGold(){ if(!st.AC) return; var t = st.AC.currentTime; [1568,2093,2637].forEach(function(f,i){ pluck(f,t+i*0.07,0.07,0.4); }); }
    function sfxOver(){
      if(!st.AC) return;
      var t0 = st.AC.currentTime;
      [392,330,262,196].forEach(function(f,i){ pluck(f,t0+i*0.16,0.08,0.5); });
    }
    return { state:st, initAudio:initAudio, tone:tone, noiseBurst:noiseBurst, pluck:pluck, mf:mf,
             sfxJump:sfxJump, sfxBark:sfxBark, sfxCollect:sfxCollect, sfxFriend:sfxFriend, sfxHeart:sfxFriend,
             sfxSurprise:sfxSurprise, sfxBell:sfxBell, sfxHurt:sfxHurt, sfxFanfare:sfxFanfare,
             sfxHorn:sfxHorn, sfxReflect:sfxReflect, sfxBossHit:sfxBossHit, sfxGold:sfxGold, sfxOver:sfxOver };
  }

  /* ---------- 入力キット（全ステージ共通） ----------
     キーボード／操作ボタン／スワイプ／操作モード切替（ボタン／スワイプ、
     localStorageキー azuki-hd2d-control-mode）をまとめて実装する。
     ステージ固有の動作（吠え・急降下・開始・ポーズ・Enterの扱い）は
     hooks 経由でステージ側の関数を呼ぶ。ステージ固有の差は設定値で
     切り替える：hooks.noMove（左右移動なし＝スワイプは画面全体が
     アクション側）、hooks.controlHints（操作説明文の差し替え）。 */
  var CONTROL_MODE_KEY = 'azuki-hd2d-control-mode';
  function createInputKit(hooks){
    var IN = {
      keys:{left:false,right:false,up:false,down:false},
      swipeDir:0, swipeFastFall:false, jumpBuffer:0,
      controlMode:'button', controlsWanted:false
    };
    try{ if(window.localStorage && localStorage.getItem(CONTROL_MODE_KEY) === 'swipe') IN.controlMode = 'swipe'; }catch(e){}
    var el = hooks.el;
    function getState(){ return hooks.getState(); }

    function pressJump(){
      if(getState() === 'play'){ IN.jumpBuffer = PHYS.JUMP_BUFFER_TIME; if(hooks.onJumpPress) hooks.onJumpPress(); }
    }
    function clearAllInput(){
      IN.keys.left = false; IN.keys.right = false; IN.keys.up = false; IN.keys.down = false;
      IN.swipeDir = 0; IN.swipeFastFall = false; clearSwipePointers();
    }

    /* ---------- 操作モード（ボタン／スワイプ）：選択は端末に保存 ---------- */
    function applyControls(){
      var showUI = IN.controlsWanted && getState() !== 'pause';
      var cEl = el('controls'), sEl = el('swipeLayer');
      if(cEl) cEl.classList.toggle('on', showUI && IN.controlMode === 'button');
      if(sEl) sEl.classList.toggle('on', showUI && IN.controlMode === 'swipe' && getState() === 'play');
      if(!(showUI && IN.controlMode === 'swipe')) clearSwipePointers();
    }
    function setControlsVisible(on){ IN.controlsWanted = !!on; applyControls(); }
    function setControlMode(mode,save){
      IN.controlMode = (mode === 'swipe') ? 'swipe' : 'button';
      if(save){ try{ localStorage.setItem(CONTROL_MODE_KEY, IN.controlMode); }catch(e){} }
      var isBtn = (IN.controlMode === 'button');
      /* 説明文はステージ固有の文言を hooks.controlHints で差し替えられる
         （ステージ4は移動・急降下が無いので専用の文言を使う） */
      var hintText = hooks.controlHints
        ? (isBtn ? hooks.controlHints.button : hooks.controlHints.swipe)
        : (isBtn
          ? '画面のボタンで移動・ジャンプ・ワン！'
          : '左半分を押したまま左右にずらして移動 ／ 右半分：上スワイプでジャンプ・タップでワン！・下スワイプで急降下');
      /* ポーズ画面のボタン群・説明文を同期する（ステージ側に無い要素は飛ばす。
         操作モードの選択はステージ選択画面とポーズ画面で行う） */
      [['modeBtnButton',isBtn],['modeBtnSwipe',!isBtn],['pauseModeBtnButton',isBtn],['pauseModeBtnSwipe',!isBtn]].forEach(function(pair){
        var b = el(pair[0]); if(b) b.setAttribute('aria-pressed', pair[1]?'true':'false');
      });
      ['controlHint','pauseControlHint'].forEach(function(id){
        var h = el(id); if(h) h.textContent = hintText;
      });
      if(IN.controlMode === 'button'){ IN.swipeDir = 0; IN.swipeFastFall = false; }
      applyControls();
    }
    function syncControlMode(){
      var m = 'button';
      try{ if(window.localStorage && localStorage.getItem(CONTROL_MODE_KEY) === 'swipe') m = 'swipe'; }catch(e){}
      setControlMode(m, false);
    }
    var swipeHintsTimer = null;
    function showSwipeHints(){
      if(IN.controlMode !== 'swipe') return;
      var h = el('swipeHints');
      if(!h) return;
      h.classList.add('show');
      clearTimeout(swipeHintsTimer);
      swipeHintsTimer = setTimeout(function(){ h.classList.remove('show'); },4200);
    }

    /* ---------- スワイプ入力 ----------
       左半分：押した位置からの左右のずれで移動。
       右半分：上スワイプ＝ジャンプ／タップ＝ワン！／下スワイプ＝急降下。 */
    var swipePointers = {};
    function stagePoint(cx,cy){
      var stageEl = document.getElementById('stage');
      var r = stageEl.getBoundingClientRect();
      var fx = (cx-r.left)/r.width, fy = (cy-r.top)/r.height;
      return {fx:fx, fy:fy, x:fx*stageEl.clientWidth, y:fy*stageEl.clientHeight,
              scale:stageEl.clientWidth/r.width};
    }
    function makeSwipeInd(pt,side){
      var ind = document.createElement('div');
      ind.className = 'swipe-ind';
      ind.style.left = pt.x+'px'; ind.style.top = pt.y+'px';
      if(side === 'move') ind.innerHTML = '<span class="dir-hint"><span>◀</span><span>▶</span></span><span class="knob"></span>';
      el('swipeLayer').appendChild(ind);
      return ind;
    }
    function flashSwipeLabel(p,text){
      if(!p.ind) return;
      p.ind.textContent = text;
      clearTimeout(p.labelTimer);
      p.labelTimer = setTimeout(function(){ if(p.ind) p.ind.textContent = ''; },380);
    }
    function removeSwipePointer(id,keepIndMs){
      var p = swipePointers[id]; if(!p) return;
      delete swipePointers[id];
      clearTimeout(p.labelTimer);
      if(p.side === 'move') IN.swipeDir = 0;
      if(p.ind){
        if(keepIndMs){ var ind = p.ind; setTimeout(function(){ if(ind.parentNode) ind.parentNode.removeChild(ind); },keepIndMs); }
        else if(p.ind.parentNode) p.ind.parentNode.removeChild(p.ind);
      }
    }
    function clearSwipePointers(){
      Object.keys(swipePointers).forEach(function(id){ removeSwipePointer(id); });
      IN.swipeDir = 0;
    }
    function swipeSideTaken(side){
      return Object.keys(swipePointers).some(function(id){ return swipePointers[id].side === side; });
    }

    function bindBtn(id,on,off){
      var b = el(id);
      if(!b) return; /* そのステージに無いボタンは飛ばす（ステージ4は左右ボタン無し） */
      function start(e){ e.preventDefault(); hooks.initAudio(); b.classList.add('pressed'); on(); }
      function end(e){ e.preventDefault(); b.classList.remove('pressed'); if(off) off(); }
      b.addEventListener('pointerdown',start);
      b.addEventListener('pointerup',end);
      b.addEventListener('pointercancel',end);
      b.addEventListener('pointerleave',end);
      b.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    }

    function install(){
      var keyMap = {ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down'};
      document.addEventListener('keydown',function(e){
        if(!hooks.active()) return;
        if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].indexOf(e.code) >= 0) e.preventDefault();
        hooks.initAudio();
        if(keyMap[e.code]) IN.keys[keyMap[e.code]] = true;
        if((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) pressJump();
        if((e.code === 'KeyX' || e.code === 'KeyJ' || e.code === 'KeyK') && !e.repeat) hooks.doBark();
        if(e.code === 'Enter') hooks.enterAction();
        if((e.code === 'KeyP' || e.code === 'Escape') && (getState() === 'play' || getState() === 'pause')) hooks.togglePause();
      });
      document.addEventListener('keyup',function(e){ if(keyMap[e.code]) IN.keys[keyMap[e.code]] = false; });
      window.addEventListener('blur',clearAllInput);
      document.addEventListener('visibilitychange',function(){ if(document.hidden) clearAllInput(); });
      document.addEventListener('pointerdown',function(){ if(hooks.active()) hooks.initAudio(); });

      bindBtn('btnLeft',function(){ IN.keys.left = true; },function(){ IN.keys.left = false; });
      bindBtn('btnRight',function(){ IN.keys.right = true; },function(){ IN.keys.right = false; });
      bindBtn('btnJump',function(){ pressJump(); },function(){});
      bindBtn('btnBark',function(){ hooks.doBark(); },function(){});

      [['modeBtnButton','button'],['modeBtnSwipe','swipe'],['pauseModeBtnButton','button'],['pauseModeBtnSwipe','swipe']].forEach(function(pair){
        var b = el(pair[0]);
        if(b) b.addEventListener('click',function(){ hooks.initAudio(); setControlMode(pair[1],true); });
      });

      var swipeLayer = el('swipeLayer');
      swipeLayer.addEventListener('pointerdown',function(e){
        e.preventDefault(); hooks.initAudio();
        if(getState() !== 'play' || IN.controlMode !== 'swipe') return;
        var pt = stagePoint(e.clientX,e.clientY);
        /* hooks.noMove のステージ（ステージ4：自動走行で左右移動なし）は
           画面全体をアクション側として扱う（上スワイプ＝ジャンプ／タップ＝吠え） */
        var side = hooks.noMove ? 'action' : ((pt.fx < 0.5) ? 'move' : 'action');
        if(swipeSideTaken(side)) return;
        try{ swipeLayer.setPointerCapture(e.pointerId); }catch(err){}
        swipePointers[e.pointerId] = {side:side, startX:e.clientX, startY:e.clientY, anchorX:e.clientX, anchorY:e.clientY,
          fired:false, t0:performance.now(), ind:makeSwipeInd(pt,side), labelTimer:null};
      });
      swipeLayer.addEventListener('pointermove',function(e){
        var p = swipePointers[e.pointerId]; if(!p) return;
        e.preventDefault();
        if(p.side === 'move'){
          var dx = e.clientX-p.startX, DEAD = 14;
          IN.swipeDir = (dx > DEAD) ? 1 : ((dx < -DEAD) ? -1 : 0);
          if(p.ind){
            var knob = p.ind.querySelector('.knob');
            if(knob){
              var pt = stagePoint(e.clientX,e.clientY);
              var kx = Math.max(-34,Math.min(34,dx*pt.scale)), ky = Math.max(-20,Math.min(20,(e.clientY-p.startY)*pt.scale));
              knob.style.transform = 'translate('+kx+'px,'+ky+'px)';
            }
          }
        } else {
          var adx = e.clientX-p.anchorX, ady = e.clientY-p.anchorY, TH = 30;
          if(ady < -TH && Math.abs(ady) >= Math.abs(adx)*0.6){
            p.fired = true; p.anchorX = e.clientX; p.anchorY = e.clientY;
            pressJump(); flashSwipeLabel(p,'ジャンプ ↑');
          } else if(ady > TH && Math.abs(ady) >= Math.abs(adx)*0.6){
            p.fired = true; p.anchorX = e.clientX; p.anchorY = e.clientY;
            hooks.pressFastFall(); flashSwipeLabel(p,'急降下 ↓');
          }
        }
      });
      function swipePointerEnd(e,cancelled){
        var p = swipePointers[e.pointerId]; if(!p) return;
        e.preventDefault();
        var keepMs = 0;
        if(!cancelled && p.side === 'action' && !p.fired && performance.now()-p.t0 < 350){
          hooks.doBark(); flashSwipeLabel(p,'ワン！'); keepMs = 300;
        }
        removeSwipePointer(e.pointerId,keepMs);
      }
      swipeLayer.addEventListener('pointerup',function(e){ swipePointerEnd(e,false); });
      swipeLayer.addEventListener('pointercancel',function(e){ swipePointerEnd(e,true); });
    }

    IN.pressJump = pressJump;
    IN.clearAllInput = clearAllInput;
    IN.applyControls = applyControls;
    IN.setControlsVisible = setControlsVisible;
    IN.setControlMode = setControlMode;
    IN.syncControlMode = syncControlMode;
    IN.showSwipeHints = showSwipeHints;
    IN.install = install;
    return IN;
  }

  return {
    registerStage:registerStage, getStage:getStage,
    fitScreen:fitScreen, loadImages:loadImages,
    rr:rr, drawSpriteNat:drawSpriteNat, drawSpriteCNat:drawSpriteCNat,
    hash:hash, tileRng:tileRng, fillWorldPattern:fillWorldPattern, fmtTime:fmtTime,
    burst:burst, hearts:hearts, popup:popup, showToast:showToast,
    updateFxCore:updateFxCore, drawFx:drawFx,
    drawMoleSign:drawMoleSign, drawMole:drawMole,
    createAudioKit:createAudioKit, createInputKit:createInputKit,
    PHYS:PHYS, BARK:BARK, MOLE:MOLE, LIFE:LIFE, DAMAGE:DAMAGE, TEXT:TEXT,
    RANK_THRESHOLDS:RANK_THRESHOLDS, calcRank:calcRank,
    stepPhysics:stepPhysics, followCameraX:followCameraX, followCameraXY:followCameraXY,
    getMouthPos:getMouthPos, createBarkSystem:createBarkSystem, updateMoles:updateMoles,
    checkCollectibles:checkCollectibles, heal:heal, collectHeart:collectHeart,
    createDamageState:createDamageState, applyDamage:applyDamage,
    updateDamage:updateDamage, resetDamage:resetDamage, damageBlinkAlpha:damageBlinkAlpha,
    renderHeartsHTML:renderHeartsHTML, fillResult:fillResult,
    createBgmPlayer:createBgmPlayer, loadStageImages:loadStageImages,
    CONTROL_MODE_KEY:CONTROL_MODE_KEY,
    _setCur:function(c){ cur = c; },
    _getCur:function(){ return cur; },
    _setHintEl:function(e){ hintEl = e; }
  };
})();
