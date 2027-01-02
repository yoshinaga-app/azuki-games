// Azuki Air Hockey — versus room (Durable Object + WebSocket)
// The server is the authority: it owns puck physics, goals, the timer,
// sudden death, items, the Azuki intrusion and the last-10s fever.
// Clients send only their mallet target (30/s) and render the broadcast
// state, predicting their own mallet hits locally.
// Coordinates are canonical: host defends the bottom goal, guest the
// top goal. Guests mirror coordinates on their own screen.
// Physics constants MUST match the client CONFIG in
// apps/web/public/games/azuki-air-hockey/index.html.

interface AirHockeyEnv {
  AIRHOCKEY_ROOM: DurableObjectNamespace;
}

type Role = 'host' | 'guest';
type Phase = 'lobby' | 'countdown' | 'playing' | 'suddenDeath' | 'finished';
type ItemKind = 'goal' | 'puck';

const W = 390;
const H = 650;
const PUCK_R = 15;
const MALLET_R = 32;
const GOAL_HALF_W = 62;
const FRICTION = 0.06;
const WALL_RESTITUTION = 0.98;
const HIT_RESTITUTION = 1.0;
const MIN_HIT_SPEED = 300;
const MAX_PUCK_SPEED = 1500;
const MALLET_MAX_SPEED = 5000;
const SERVE_SPEED = 200;
const SERVE_WAIT_SEC = 0.6;
const STALL_SPEED = 25;
const STALL_SEC = 1.2;
const MATCH_SEC = 60;
const MAX_SUBSTEPS = 48;
const MAX_PUCKS = 10; // fever maximum (client CONFIG.maxPucks)
const BROADCAST_MS = 33;
const WATCHDOG_MS = 250;
// STEP4 (values marked as provisional in SPEC.md, kept in one place)
const ITEM_INTERVAL_SEC = 8;
const ITEM_R = 26;
const GOAL_EXPAND_SEC = 5;
const GOAL_EXPAND_MUL = 1.5;
const INTRUDE_MIN = 1;
const INTRUDE_MAX = 2;
const INTRUDE_WARN_SEC = 0.8;
const INTRUDE_SPEED = 380;
const AZUKI_R = 26;
const FEVER_SEC = 20;
const FEVER_INTERVAL_SEC = 1;
const FEVER_RESPAWN_WAIT_SEC = 0.3;
const FEVER_INTRUDE_MIN = 2;
const FEVER_INTRUDE_MAX = 3;
// Azuki latch-on (jaretsuki): freezes one mallet briefly
const LATCH_MIN = 1;
const LATCH_MAX = 2;
const LATCH_WARN_SEC = 0.8;
const LATCH_HOLD_SEC = 1.5;
// Giant Azuki descent: once per match, warning, paw slam, pucks scatter
const GIANT_COUNT = 1;
const GIANT_AT_MIN = 15; // elapsed seconds (remaining 45)
const GIANT_AT_MAX = 35; // elapsed seconds (remaining 25)
const GIANT_WARN_SEC = 1.5;
const GIANT_PUCK_TOTAL = 5;
const GIANT_IMPULSE = 1200;

interface Puck {
  x: number; y: number; vx: number; vy: number;
  wait: number; // serve wait remaining (seconds)
  serveDir: number; // 1 = toward bottom (host), -1 = toward top (guest)
  stall: number; // slow time accumulated (seconds)
  lastHit: Role; // who hit this puck last (item ownership)
  hitCool: number; // cooldown so one contact counts once for rally/stats
}
interface Mallet {
  x: number; y: number; vx: number; vy: number; tx: number; ty: number;
}
interface Item {
  x: number; y: number; kind: ItemKind;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function rand(lo: number, hi: number): number {
  return lo + Math.random() * (hi - lo);
}

export class AirHockeyRoom {
  private ctx: DurableObjectState;
  private roles = new Map<WebSocket, Role>();
  private phase: Phase = 'lobby';
  private pucks: Puck[] = [];
  private mallets: Record<Role, Mallet> = {
    host: { x: W / 2, y: H - 110, vx: 0, vy: 0, tx: W / 2, ty: H - 110 },
    guest: { x: W / 2, y: 110, vx: 0, vy: 0, tx: W / 2, ty: 110 },
  };
  private scoreHost = 0;
  private scoreGuest = 0;
  private timeLeft = MATCH_SEC;
  private matchElapsed = 0;
  private firstServeToHost = true; // alternates each match for fairness
  private startAt = 0;
  private lastTickAt = 0;
  private lastBroadcastAt = 0;
  // STEP4 state
  private item: Item | null = null;
  private itemTimer = ITEM_INTERVAL_SEC;
  private expandTopUntil = -1; // matchElapsed at which the top goal shrinks back
  private expandBottomUntil = -1;
  private azuki = { mode: 0, x: 0, y: 0, vx: 0 }; // mode: 0 none, 1 warn, 2 run
  private warnEndsAt = 0; // Date.now() at which the warning turns into a run
  private intrudeSchedule: number[] = []; // matchElapsed times for warnings
  private intrudeIdx = 0;
  private feverActive = false;
  private feverTimer = 0;
  private feverAlt = 1;
  private feverElapsed = 0;
  private feverIntrudeSchedule: number[] = []; // seconds since fever start
  private feverIntrudeIdx = 0;
  private latch = { mode: 0, target: 'host' as 'host' | 'guest', warnEndsAt: 0, holdEndsAt: 0 };
  private latchSchedule: number[] = []; // matchElapsed seconds
  private latchIdx = 0;
  private latchCount = { host: 0, guest: 0 };
  private giant = { mode: 0, warnEndsAt: 0, x: W / 2, y: H / 2 };
  private giantSchedule: number[] = []; // matchElapsed seconds
  private giantIdx = 0;
  // STEP5 stats (shown on the result screen)
  private rally = 0;
  private maxRally = 0;
  private maxShot = 0;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
    this.resetPucks(1);
    // Eviction safety net: only phase/scores/time are persisted (on
    // goals and phase changes, never per-tick). A room that wakes up
    // mid-match resumes with the puck re-served from the center and
    // STEP4 state cleared.
    ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.get<{
        phase: Phase; scoreHost: number; scoreGuest: number; timeLeft: number;
      }>('match');
      if (s && (s.phase === 'playing' || s.phase === 'suddenDeath')) {
        this.phase = s.phase;
        this.scoreHost = s.scoreHost;
        this.scoreGuest = s.scoreGuest;
        this.timeLeft = s.timeLeft;
        this.matchElapsed = MATCH_SEC - s.timeLeft;
        this.resetPucks(1);
      }
    });
  }

  private save(): void {
    void this.ctx.storage.put('match', {
      phase: this.phase,
      scoreHost: this.scoreHost,
      scoreGuest: this.scoreGuest,
      timeLeft: this.timeLeft,
    });
  }

  private sockets(): WebSocket[] {
    return this.ctx.getWebSockets();
  }

  private roleOf(ws: WebSocket): Role | null {
    const att = ws.deserializeAttachment() as { role?: Role } | null;
    return att?.role ?? this.roles.get(ws) ?? null;
  }

  private wsOf(role: Role): WebSocket | null {
    for (const ws of this.sockets()) if (this.roleOf(ws) === role) return ws;
    return null;
  }

  private send(ws: WebSocket, body: unknown): void {
    try {
      ws.send(JSON.stringify(body));
    } catch {
      /* socket gone */
    }
  }

  private broadcast(body: unknown): void {
    const msg = JSON.stringify(body);
    for (const ws of this.sockets()) {
      try {
        ws.send(msg);
      } catch {
        /* socket gone */
      }
    }
  }

  private lobbyState(): unknown {
    return {
      type: 'lobby',
      players: (['host', 'guest'] as Role[]).filter((r) => this.wsOf(r)),
      phase: this.phase,
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const role = url.searchParams.get('role') as Role | null;
    const code = url.searchParams.get('code') ?? '';
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected websocket', { status: 426 });
    }
    const existing = this.sockets()
      .map((ws) => this.roleOf(ws))
      .filter(Boolean) as Role[];
    if (role === 'host' && existing.includes('host')) {
      return new Response('room already has a host', { status: 409 });
    }
    if (role === 'guest') {
      if (!existing.includes('host')) return new Response('room not found', { status: 404 });
      if (existing.includes('guest')) return new Response('room is full', { status: 409 });
    }
    if (role !== 'host' && role !== 'guest') {
      return new Response('invalid role', { status: 400 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role });
    this.roles.set(server, role);
    this.send(server, { type: role === 'host' ? 'created' : 'joined', code, role });
    this.broadcast(this.lobbyState());
    return new Response(null, { status: 101, webSocket: client });
  }

  /* ===== match flow ===== */

  private makePuck(serveDir: number, wait: number): Puck {
    return {
      x: W / 2, y: H / 2, vx: 0, vy: 0,
      wait, serveDir, stall: 0, lastHit: serveDir > 0 ? 'host' : 'guest', hitCool: 0,
    };
  }

  private resetPucks(serveDir: number): void {
    this.pucks = [this.makePuck(serveDir, SERVE_WAIT_SEC)];
  }

  private resetStep4(): void {
    this.item = null;
    this.itemTimer = ITEM_INTERVAL_SEC;
    this.expandTopUntil = -1;
    this.expandBottomUntil = -1;
    this.azuki = { mode: 0, x: 0, y: 0, vx: 0 };
    this.warnEndsAt = 0;
    this.feverActive = false;
    this.feverElapsed = 0;
    this.feverIntrudeSchedule = [];
    this.feverIntrudeIdx = 0;
    this.feverTimer = 0;
    // intrusion schedule: INTRUDE_MIN..INTRUDE_MAX runs per match
    const count = INTRUDE_MIN + Math.floor(Math.random() * (INTRUDE_MAX - INTRUDE_MIN + 1));
    const times = [rand(12, 28), rand(34, 48)].slice(0, count).sort((a, b) => a - b);
    this.intrudeSchedule = times;
    this.intrudeIdx = 0;
    // latch schedule: windows before fever starts (elapsed < 40)
    const latchCount = LATCH_MIN + Math.floor(Math.random() * (LATCH_MAX - LATCH_MIN + 1));
    this.latchSchedule = [rand(8, 20), rand(24, 36)].slice(0, latchCount).sort((a, b) => a - b);
    this.latchIdx = 0;
    this.latch = { mode: 0, target: 'host', warnEndsAt: 0, holdEndsAt: 0 };
    this.latchCount = { host: 0, guest: 0 };
    // giant azuki: GIANT_COUNT times within the remaining 45-25s window
    this.giantSchedule = Array.from({ length: GIANT_COUNT }, () => rand(GIANT_AT_MIN, GIANT_AT_MAX))
      .sort((a, b) => a - b);
    this.giantIdx = 0;
    this.giant = { mode: 0, warnEndsAt: 0, x: W / 2, y: H / 2 };
  }

  private startMatch(): void {
    if (!this.wsOf('host') || !this.wsOf('guest')) return;
    if (this.phase === 'countdown' || this.phase === 'playing' || this.phase === 'suddenDeath') return;
    this.scoreHost = 0;
    this.scoreGuest = 0;
    this.timeLeft = MATCH_SEC;
    this.matchElapsed = 0;
    this.rally = 0;
    this.maxRally = 0;
    this.maxShot = 0;
    const dir = this.firstServeToHost ? 1 : -1;
    this.firstServeToHost = !this.firstServeToHost;
    this.resetPucks(dir);
    this.resetStep4();
    this.mallets.host = { x: W / 2, y: H - 110, vx: 0, vy: 0, tx: W / 2, ty: H - 110 };
    this.mallets.guest = { x: W / 2, y: 110, vx: 0, vy: 0, tx: W / 2, ty: 110 };
    this.phase = 'countdown';
    this.startAt = Date.now() + 3000;
    this.lastTickAt = Date.now();
    this.save();
    this.broadcast({ type: 'start', startAt: this.startAt, t: Date.now() });
    this.broadcastState(true);
    void this.ctx.storage.setAlarm(Date.now() + WATCHDOG_MS);
  }

  private finishMatch(): void {
    this.phase = 'finished';
    for (const p of this.pucks) { p.vx = 0; p.vy = 0; }
    this.save();
    this.broadcast({
      type: 'end',
      scoreHost: this.scoreHost, scoreGuest: this.scoreGuest,
      maxShot: Math.round(this.maxShot), maxRally: this.maxRally,
      fever: this.feverActive ? 1 : 0,
    });
    this.broadcastState(true);
  }

  private gwTop(): number {
    return this.matchElapsed < this.expandTopUntil ? GOAL_HALF_W * GOAL_EXPAND_MUL : GOAL_HALF_W;
  }
  private gwBottom(): number {
    return this.matchElapsed < this.expandBottomUntil ? GOAL_HALF_W * GOAL_EXPAND_MUL : GOAL_HALF_W;
  }

  private onGoal(p: Puck, side: 'top' | 'bottom'): void {
    if (side === 'top') this.scoreHost++; else this.scoreGuest++;
    this.rally = 0;
    // both screens celebrate the goal at the same moment
    this.broadcast({ type: 'goalFx', side, fever: this.feverActive ? 1 : 0 });
    if (this.phase === 'suddenDeath') { this.finishMatch(); return; }
    // serve toward the player who conceded: top goal = guest conceded
    const dir = side === 'top' ? -1 : 1;
    if (this.feverActive) {
      // fever: the puck comes straight back from the center
      p.x = W / 2; p.y = H / 2; p.vx = 0; p.vy = 0;
      p.wait = FEVER_RESPAWN_WAIT_SEC; p.serveDir = dir; p.stall = 0;
    } else if (this.pucks.length > 1) {
      // several pucks on court: only the scored puck leaves the court,
      // the rest keep playing from where they are
      const idx = this.pucks.indexOf(p);
      if (idx >= 0) this.pucks.splice(idx, 1);
    } else {
      p.x = W / 2; p.y = H / 2; p.vx = 0; p.vy = 0;
      p.wait = SERVE_WAIT_SEC; p.serveDir = dir; p.stall = 0;
    }
    this.save();
    this.broadcastState(true);
  }

  private startFever(): void {
    this.latch.mode = 0; // no latch during fever
    this.feverActive = true;
    this.feverTimer = 0;
    this.feverElapsed = 0;
    // Azuki keeps intruding during fever (2-3 times)
    const count = FEVER_INTRUDE_MIN + Math.floor(Math.random() * (FEVER_INTRUDE_MAX - FEVER_INTRUDE_MIN + 1));
    this.feverIntrudeSchedule = [rand(3, 7), rand(9, 13), rand(14, 18)]
      .slice(0, count).sort((a, b) => a - b);
    this.feverIntrudeIdx = 0;
    this.item = null; // no items during fever
    this.expandTopUntil = -1; // active effects end
    this.expandBottomUntil = -1;
    this.broadcastState(true);
  }

  private startIntrudeWarning(now: number): void {
    const fromLeft = Math.random() < 0.5;
    this.azuki = {
      mode: 1,
      x: fromLeft ? -50 : W + 50,
      y: rand(H * 0.35, H * 0.65),
      vx: (fromLeft ? 1 : -1) * INTRUDE_SPEED,
    };
    this.warnEndsAt = now + INTRUDE_WARN_SEC * 1000;
    this.broadcastState(true);
  }

  private enterSuddenDeath(): void {
    this.phase = 'suddenDeath';
    // back to one puck, no items and no intrusions
    const dir = 1;
    this.resetPucks(dir);
    this.item = null;
    this.expandTopUntil = -1;
    this.expandBottomUntil = -1;
    this.azuki.mode = 0;
    this.latch.mode = 0; // no latch during sudden death
    this.feverActive = false;
    this.save();
    this.broadcastState(true);
  }

  /* ===== items ===== */

  private spawnItem(): void {
    const kind: ItemKind = Math.random() < 0.5 ? 'goal' : 'puck';
    this.item = {
      x: rand(70, W - 70),
      y: rand(H * 0.38, H * 0.62),
      kind,
    };
    this.broadcastState(true);
  }

  private acquireItem(p: Puck): void {
    if (!this.item) return;
    const owner = p.lastHit;
    const kind = this.item.kind;
    this.item = null;
    this.itemTimer = ITEM_INTERVAL_SEC;
    if (kind === 'goal') {
      // widen the OPPONENT's goal for GOAL_EXPAND_SEC
      if (owner === 'host') this.expandTopUntil = this.matchElapsed + GOAL_EXPAND_SEC;
      else this.expandBottomUntil = this.matchElapsed + GOAL_EXPAND_SEC;
    } else {
      // add a second puck, served toward the owner's opponent
      if (this.pucks.length < MAX_PUCKS) {
        this.pucks.push(this.makePuck(owner === 'host' ? -1 : 1, SERVE_WAIT_SEC));
      }
    }
    // both screens celebrate the pickup at the same moment
    this.broadcast({ type: 'itemFx', kind });
    this.broadcastState(true);
  }

  /* ===== physics (mirrors the client step logic) ===== */

  private moveMallet(m: Mallet, role: Role, dt: number): void {
    const lo = role === 'host' ? H / 2 + MALLET_R : MALLET_R;
    const hi = role === 'host' ? H - MALLET_R : H / 2 - MALLET_R;
    const tx = clamp(m.tx, MALLET_R, W - MALLET_R);
    const ty = clamp(m.ty, lo, hi);
    const dx = tx - m.x, dy = ty - m.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const maxStep = MALLET_MAX_SPEED * dt;
    const sx = d > 0 ? (dx / d) * Math.min(d, maxStep) : 0;
    const sy = d > 0 ? (dy / d) * Math.min(d, maxStep) : 0;
    m.vx = dt > 0 ? sx / dt : 0;
    m.vy = dt > 0 ? sy / dt : 0;
    m.x += sx; m.y += sy;
  }

  private collideCircle(p: Puck, cx: number, cy: number, cvx: number, cvy: number, r: number, by: Role | null): void {
    const dx = p.x - cx, dy = p.y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const minDist = PUCK_R + r;
    if (dist >= minDist) return;
    const nx = dist > 0 ? dx / dist : 0;
    const ny = dist > 0 ? dy / dist : -1;
    p.x = cx + nx * minDist;
    p.y = cy + ny * minDist;
    let rvx = p.vx - cvx, rvy = p.vy - cvy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      rvx -= (1 + HIT_RESTITUTION) * vn * nx;
      rvy -= (1 + HIT_RESTITUTION) * vn * ny;
      p.vx = rvx + cvx;
      p.vy = rvy + cvy;
    }
    const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (sp < MIN_HIT_SPEED) {
      const bx = sp > 1 ? p.vx / sp : nx;
      const by2 = sp > 1 ? p.vy / sp : ny;
      p.vx = bx * MIN_HIT_SPEED;
      p.vy = by2 * MIN_HIT_SPEED;
    }
    if (by) {
      p.lastHit = by;
      // STEP5 stats: rally and fastest shot (mallet hits only,
      // one count per contact via the hit cooldown)
      if (p.hitCool <= 0) {
        p.hitCool = 0.08;
        const sp2 = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (sp2 > this.maxShot) this.maxShot = sp2;
        this.rally++;
        if (this.rally > this.maxRally) this.maxRally = this.rally;
      }
    }
  }

  private stepPuck(p: Puck, dt: number): void {
    if (p.hitCool > 0) p.hitCool -= dt;
    if (p.wait > 0) {
      p.wait -= dt;
      if (p.wait <= 0) {
        p.vx = Math.sin(0.25) * SERVE_SPEED * p.serveDir;
        p.vy = Math.cos(0.25) * SERVE_SPEED * p.serveDir;
      }
      return;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const fr = Math.exp(-FRICTION * dt);
    p.vx *= fr; p.vy *= fr;

    if (p.x < PUCK_R) { p.x = PUCK_R; p.vx = Math.abs(p.vx) * WALL_RESTITUTION; }
    if (p.x > W - PUCK_R) { p.x = W - PUCK_R; p.vx = -Math.abs(p.vx) * WALL_RESTITUTION; }

    const cx = W / 2;
    if (p.y < -PUCK_R) { this.onGoal(p, 'top'); return; }
    if (p.y > H + PUCK_R) { this.onGoal(p, 'bottom'); return; }
    // goal mouths use the (possibly expanded) width of each side
    const gw = p.y < H / 2 ? this.gwTop() : this.gwBottom();
    const inGoalX = Math.abs(p.x - cx) < gw - 4;
    if (!inGoalX) {
      if (p.y < PUCK_R && p.vy < 0) { p.y = PUCK_R; p.vy = Math.abs(p.vy) * WALL_RESTITUTION; }
      if (p.y > H - PUCK_R && p.vy > 0) { p.y = H - PUCK_R; p.vy = -Math.abs(p.vy) * WALL_RESTITUTION; }
    } else {
      const posts = p.y < H / 2
        ? [{ x: cx - this.gwTop(), y: 0 }, { x: cx + this.gwTop(), y: 0 }]
        : [{ x: cx - this.gwBottom(), y: H }, { x: cx + this.gwBottom(), y: H }];
      for (const post of posts) {
        const px = p.x - post.x, py = p.y - post.y;
        const pd = Math.sqrt(px * px + py * py);
        const minD = PUCK_R + 4;
        if (pd > 0 && pd < minD) {
          p.x = post.x + (px / pd) * minD;
          p.y = post.y + (py / pd) * minD;
          const vn = p.vx * (px / pd) + p.vy * (py / pd);
          if (vn < 0) {
            p.vx -= 2 * vn * (px / pd);
            p.vy -= 2 * vn * (py / pd);
          }
        }
      }
      if (p.y < 0 || p.y > H) {
        if (p.x < cx - gw + PUCK_R) p.x = cx - gw + PUCK_R;
        if (p.x > cx + gw - PUCK_R) p.x = cx + gw - PUCK_R;
      }
    }

    for (const role of ['host', 'guest'] as Role[]) {
      const m = this.mallets[role];
      this.collideCircle(p, m.x, m.y, m.vx, m.vy, MALLET_R, role);
    }
    // Azuki intrusion body
    if (this.azuki.mode === 2) {
      this.collideCircle(p, this.azuki.x, this.azuki.y, this.azuki.vx, 0, AZUKI_R, null);
    }
    // item pickup
    if (this.item) {
      const dx = p.x - this.item.x, dy = p.y - this.item.y;
      if (Math.sqrt(dx * dx + dy * dy) < PUCK_R + ITEM_R) this.acquireItem(p);
    }

    const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (spd > MAX_PUCK_SPEED) {
      p.vx = (p.vx / spd) * MAX_PUCK_SPEED;
      p.vy = (p.vy / spd) * MAX_PUCK_SPEED;
    }
    if (spd < STALL_SPEED) {
      p.stall += dt;
      if (p.stall >= STALL_SEC) {
        p.x = W / 2; p.y = H / 2; p.vx = 0; p.vy = 0;
        p.wait = SERVE_WAIT_SEC; p.serveDir = 1; p.stall = 0;
      }
    } else {
      p.stall = 0;
    }
  }

  private stepOnce(dt: number): void {
    this.moveMallet(this.mallets.host, 'host', dt);
    this.moveMallet(this.mallets.guest, 'guest', dt);
    // Azuki crossing movement
    if (this.azuki.mode === 2) {
      this.azuki.x += this.azuki.vx * dt;
      if (this.azuki.x < -60 || this.azuki.x > W + 60) this.azuki.mode = 0;
    }
    for (const p of this.pucks) this.stepPuck(p, dt);
    // puck vs puck (equal mass, elastic)
    for (let i = 0; i < this.pucks.length; i++) {
      for (let j = i + 1; j < this.pucks.length; j++) {
        const a = this.pucks[i], b = this.pucks[j];
        if (a.wait > 0 || b.wait > 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const minDist = PUCK_R * 2;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist, ny = dy / dist;
          const half = (minDist - dist) / 2;
          a.x -= nx * half; a.y -= ny * half;
          b.x += nx * half; b.y += ny * half;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) {
            a.vx += vn * nx; a.vy += vn * ny;
            b.vx -= vn * nx; b.vy -= vn * ny;
          }
        }
      }
    }
  }

  private advance(now: number): void {
    if (this.phase === 'countdown') {
      if (now >= this.startAt) {
        this.phase = 'playing';
        this.lastTickAt = now;
        this.save();
        this.broadcastState(true);
      } else {
        return;
      }
    }
    if (this.phase !== 'playing' && this.phase !== 'suddenDeath') return;
    const rawDt = (now - this.lastTickAt) / 1000;
    this.lastTickAt = now;
    if (rawDt <= 0) return;
    /* the match clock runs on real elapsed time; physics uses a
       clamped step so a stalled connection cannot teleport the puck */
    const dt = Math.min(rawDt, 0.1);

    if (this.phase === 'playing') {
      this.timeLeft -= rawDt;
      this.matchElapsed += rawDt;
      if (!this.feverActive && this.timeLeft <= FEVER_SEC && this.timeLeft > 0) {
        this.startFever();
      }
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        if (this.scoreHost === this.scoreGuest) {
          this.enterSuddenDeath();
          return;
        }
        this.finishMatch();
        return;
      }
      // fever: +1 puck every second up to the maximum
      if (this.feverActive && this.pucks.length < MAX_PUCKS) {
        this.feverTimer += rawDt;
        if (this.feverTimer >= FEVER_INTERVAL_SEC) {
          this.feverTimer = 0;
          this.feverAlt = -this.feverAlt;
          this.pucks.push(this.makePuck(this.feverAlt, FEVER_RESPAWN_WAIT_SEC));
          this.broadcastState(true);
        }
      }
      // item spawning (not during fever)
      if (!this.feverActive && !this.item) {
        this.itemTimer -= rawDt;
        if (this.itemTimer <= 0) {
          this.itemTimer = ITEM_INTERVAL_SEC;
          this.spawnItem();
        }
      }
      // Azuki intrusion warnings (regular schedule)
      if (!this.feverActive && this.azuki.mode === 0 && this.giant.mode === 0 &&
          this.intrudeIdx < this.intrudeSchedule.length &&
          this.matchElapsed >= this.intrudeSchedule[this.intrudeIdx]) {
        this.intrudeIdx++;
        this.startIntrudeWarning(now);
      }
      // Azuki intrusions during fever (own schedule)
      if (this.feverActive) {
        this.feverElapsed += rawDt;
        if (this.azuki.mode === 0 &&
            this.feverIntrudeIdx < this.feverIntrudeSchedule.length &&
            this.feverElapsed >= this.feverIntrudeSchedule[this.feverIntrudeIdx]) {
          this.feverIntrudeIdx++;
          this.startIntrudeWarning(now);
        }
      }
      // Azuki latch-on: warning, then one mallet is frozen briefly.
      // Never during fever; target alternates fairly.
      if (this.latch.mode === 0 && !this.feverActive && this.azuki.mode === 0 && this.giant.mode === 0 &&
          this.latchIdx < this.latchSchedule.length &&
          this.matchElapsed >= this.latchSchedule[this.latchIdx]) {
        this.latchIdx++;
        if (this.latchCount.host === this.latchCount.guest) {
          this.latch.target = Math.random() < 0.5 ? 'host' : 'guest';
        } else {
          this.latch.target = this.latchCount.host < this.latchCount.guest ? 'host' : 'guest';
        }
        this.latch.mode = 1;
        this.latch.warnEndsAt = now + LATCH_WARN_SEC * 1000;
        this.broadcastState(true);
      } else if (this.latch.mode === 1 && now >= this.latch.warnEndsAt) {
        this.latch.mode = 2;
        this.latch.holdEndsAt = now + LATCH_HOLD_SEC * 1000;
        this.latchCount[this.latch.target]++;
        this.broadcastState(true);
      } else if (this.latch.mode === 2 && now >= this.latch.holdEndsAt) {
        this.latch.mode = 0;
        this.broadcastState(true);
      }
      // Giant Azuki descent: warning, then the paw slam scatters pucks and
      // tops the puck count up to GIANT_PUCK_TOTAL. Never overlaps
      // intrusions or latch-on.
      if (this.giant.mode === 0 && this.azuki.mode === 0 && this.latch.mode === 0 &&
          this.giantIdx < this.giantSchedule.length &&
          this.matchElapsed >= this.giantSchedule[this.giantIdx]) {
        this.giantIdx++;
        this.giant.mode = 1;
        this.giant.x = rand(W * 0.3, W * 0.7);
        this.giant.y = rand(H * 0.35, H * 0.65);
        this.giant.warnEndsAt = now + GIANT_WARN_SEC * 1000;
        this.broadcastState(true);
      } else if (this.giant.mode === 1 && now >= this.giant.warnEndsAt) {
        this.giant.mode = 0;
        // scatter the pucks already on court (positions unchanged)
        for (const p of this.pucks) {
          let dx = p.x - this.giant.x;
          let dy = p.y - this.giant.y;
          let d = Math.sqrt(dx * dx + dy * dy);
          if (d < 1) { const a = Math.random() * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
          const sp = GIANT_IMPULSE * (0.85 + Math.random() * 0.3);
          p.vx = (dx / d) * sp;
          p.vy = (dy / d) * sp;
          p.wait = 0;
        }
        // top up to the total: new pucks burst out of the slam point
        while (this.pucks.length < GIANT_PUCK_TOTAL) {
          const a = Math.random() * Math.PI * 2;
          const sp = GIANT_IMPULSE * (0.85 + Math.random() * 0.3);
          this.pucks.push({
            x: this.giant.x, y: this.giant.y,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            wait: 0, serveDir: 1, stall: 0, lastHit: 'host', hitCool: 0,
          });
        }
        this.broadcast({ type: 'giantFx', x: Math.round(this.giant.x), y: Math.round(this.giant.y) });
        this.broadcastState(true);
      }
    }

    let maxSpeed = 0;
    for (const p of this.pucks) {
      maxSpeed = Math.max(maxSpeed, Math.sqrt(p.vx * p.vx + p.vy * p.vy));
    }
    const mSpeed = Math.max(
      Math.sqrt(this.mallets.host.vx ** 2 + this.mallets.host.vy ** 2),
      Math.sqrt(this.mallets.guest.vx ** 2 + this.mallets.guest.vy ** 2),
      this.azuki.mode === 2 ? Math.abs(this.azuki.vx) : 0,
    );
    let n = Math.ceil(((maxSpeed + mSpeed) * dt) / PUCK_R);
    if (n < 1) n = 1;
    if (n > MAX_SUBSTEPS) n = MAX_SUBSTEPS;
    const sub = dt / n;
    for (let i = 0; i < n; i++) this.stepOnce(sub);

    // warning countdown happens in real time: promote warn -> run
    if (this.azuki.mode === 1 && this.warnEndsAt > 0 && now >= this.warnEndsAt) {
      this.azuki.mode = 2;
      this.warnEndsAt = 0;
      this.broadcastState(true);
    }

    if (now - this.lastBroadcastAt >= BROADCAST_MS) {
      this.broadcastState(false);
    }
  }

  private broadcastState(force: boolean): void {
    this.lastBroadcastAt = Date.now();
    this.broadcast({
      type: 's',
      t: Date.now(),
      ph: this.phase,
      pucks: this.pucks.map((p) => [
        Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10,
        Math.round(p.vx), Math.round(p.vy), p.wait > 0 ? 1 : 0,
      ]),
      mh: [Math.round(this.mallets.host.x), Math.round(this.mallets.host.y)],
      mg: [Math.round(this.mallets.guest.x), Math.round(this.mallets.guest.y)],
      sh: this.scoreHost,
      sg: this.scoreGuest,
      tl: Math.round(this.timeLeft * 10) / 10,
      itm: this.item
        ? [Math.round(this.item.x), Math.round(this.item.y), this.item.kind === 'goal' ? 0 : 1]
        : null,
      gw: [Math.round(this.gwTop()), Math.round(this.gwBottom())],
      az: [this.azuki.mode, Math.round(this.azuki.x), Math.round(this.azuki.y), this.azuki.vx > 0 ? 1 : -1],
      fv: this.feverActive ? 1 : 0,
      ry: this.rally,
      lt: [
        this.latch.mode,
        this.latch.target === 'guest' ? 1 : 0,
        this.latch.mode === 1 ? Math.max(0, (this.latch.warnEndsAt - Date.now()) / 1000)
          : this.latch.mode === 2 ? Math.max(0, (this.latch.holdEndsAt - Date.now()) / 1000) : 0,
      ],
      gt: [
        this.giant.mode,
        Math.round(this.giant.x),
        Math.round(this.giant.y),
      ],
    });
    void force;
  }

  /* ===== websocket events ===== */

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const role = this.roleOf(ws);
    if (!role) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }
    switch (msg.type) {
      case 'm': {
        const m = this.mallets[role];
        // Latched mallet cannot move (updates ignored)
        if (!(this.latch.mode === 2 && this.latch.target === role) &&
            typeof msg.x === 'number' && typeof msg.y === 'number') {
          m.tx = msg.x; m.ty = msg.y;
        }
        this.advance(Date.now());
        return;
      }
      case 'start': {
        if (this.phase === 'lobby' || this.phase === 'finished') this.startMatch();
        return;
      }
      case 'rematch': {
        if (this.phase === 'finished') this.startMatch();
        return;
      }
    }
  }

  async alarm(): Promise<void> {
    this.advance(Date.now());
    if (this.phase === 'countdown' || this.phase === 'playing' || this.phase === 'suddenDeath') {
      await this.ctx.storage.setAlarm(Date.now() + WATCHDOG_MS);
    }
  }

  private async peerGone(role: Role | null): Promise<void> {
    if (!role) return;
    this.roles.forEach((r, s) => {
      if (r === role) this.roles.delete(s);
    });
    if (this.phase !== 'lobby') {
      this.phase = 'lobby';
      this.resetPucks(1);
      this.resetStep4();
      this.save();
      this.broadcast({ type: 'peerLeft' });
    }
    this.broadcast(this.lobbyState());
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.peerGone(this.roleOf(ws));
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.peerGone(this.roleOf(ws));
  }
}

export type { AirHockeyEnv };
