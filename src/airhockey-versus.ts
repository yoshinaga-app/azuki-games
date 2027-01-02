// Azuki Air Hockey — versus room (Durable Object + WebSocket)
// The server is the authority: it owns puck physics, goals, the timer
// and sudden death. Clients send only their mallet target (30/s) and
// render the broadcast state, predicting their own mallet hits locally.
// Coordinates are canonical: host defends the bottom goal, guest the
// top goal. Guests mirror coordinates on their own screen.
// Physics constants MUST match the client CONFIG in
// apps/web/public/games/azuki-air-hockey/index.html.

interface AirHockeyEnv {
  AIRHOCKEY_ROOM: DurableObjectNamespace;
}

type Role = 'host' | 'guest';
type Phase = 'lobby' | 'countdown' | 'playing' | 'suddenDeath' | 'finished';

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
const MAX_PUCKS = 10; // fever (STEP4+) may raise the count up to this
const BROADCAST_MS = 33;
const WATCHDOG_MS = 250;

interface Puck {
  x: number; y: number; vx: number; vy: number;
  wait: number; // serve wait remaining (seconds)
  stall: number; // slow time accumulated (seconds)
}
interface Mallet {
  x: number; y: number; vx: number; vy: number; tx: number; ty: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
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
  private nextServeDir = 1; // 1 = toward bottom (host), -1 = toward top (guest)
  private firstServeToHost = true; // alternates each match for fairness
  private startAt = 0;
  private lastTickAt = 0;
  private lastBroadcastAt = 0;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
    this.resetPucks();
    // Eviction safety net: only phase/scores/time are persisted (on
    // goals and phase changes, never per-tick). A room that wakes up
    // mid-match resumes with the puck re-served from the center.
    ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.get<{
        phase: Phase; scoreHost: number; scoreGuest: number; timeLeft: number;
      }>('match');
      if (s && (s.phase === 'playing' || s.phase === 'suddenDeath')) {
        this.phase = s.phase;
        this.scoreHost = s.scoreHost;
        this.scoreGuest = s.scoreGuest;
        this.timeLeft = s.timeLeft;
        this.resetPucks();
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

  private resetPucks(): void {
    this.pucks = [{
      x: W / 2, y: H / 2, vx: 0, vy: 0, wait: SERVE_WAIT_SEC, stall: 0,
    }];
  }

  private startMatch(): void {
    if (!this.wsOf('host') || !this.wsOf('guest')) return;
    if (this.phase === 'countdown' || this.phase === 'playing' || this.phase === 'suddenDeath') return;
    this.scoreHost = 0;
    this.scoreGuest = 0;
    this.timeLeft = MATCH_SEC;
    this.nextServeDir = this.firstServeToHost ? 1 : -1;
    this.firstServeToHost = !this.firstServeToHost;
    this.resetPucks();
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
    this.broadcast({ type: 'end', scoreHost: this.scoreHost, scoreGuest: this.scoreGuest });
    this.broadcastState(true);
  }

  private onGoal(p: Puck, side: 'top' | 'bottom'): void {
    if (side === 'top') this.scoreHost++; else this.scoreGuest++;
    if (this.phase === 'suddenDeath') { this.finishMatch(); return; }
    // serve toward the player who conceded: top goal = guest conceded
    this.nextServeDir = side === 'top' ? -1 : 1;
    p.x = W / 2; p.y = H / 2; p.vx = 0; p.vy = 0;
    p.wait = SERVE_WAIT_SEC;
    p.stall = 0;
    this.save();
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

  private stepPuck(p: Puck, dt: number): void {
    if (p.wait > 0) {
      p.wait -= dt;
      if (p.wait <= 0) {
        p.vx = Math.sin(0.25) * SERVE_SPEED * this.nextServeDir;
        p.vy = Math.cos(0.25) * SERVE_SPEED * this.nextServeDir;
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
    const inGoalX = Math.abs(p.x - cx) < GOAL_HALF_W - 4;
    if (p.y < -PUCK_R) { this.onGoal(p, 'top'); return; }
    if (p.y > H + PUCK_R) { this.onGoal(p, 'bottom'); return; }
    if (!inGoalX) {
      if (p.y < PUCK_R && p.vy < 0) { p.y = PUCK_R; p.vy = Math.abs(p.vy) * WALL_RESTITUTION; }
      if (p.y > H - PUCK_R && p.vy > 0) { p.y = H - PUCK_R; p.vy = -Math.abs(p.vy) * WALL_RESTITUTION; }
    } else {
      const posts = [
        { x: cx - GOAL_HALF_W, y: 0 }, { x: cx + GOAL_HALF_W, y: 0 },
        { x: cx - GOAL_HALF_W, y: H }, { x: cx + GOAL_HALF_W, y: H },
      ];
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
        if (p.x < cx - GOAL_HALF_W + PUCK_R) p.x = cx - GOAL_HALF_W + PUCK_R;
        if (p.x > cx + GOAL_HALF_W - PUCK_R) p.x = cx + GOAL_HALF_W - PUCK_R;
      }
    }

    for (const role of ['host', 'guest'] as Role[]) {
      const m = this.mallets[role];
      const dx = p.x - m.x, dy = p.y - m.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDist = PUCK_R + MALLET_R;
      if (dist < minDist) {
        const nx = dist > 0 ? dx / dist : 0;
        const ny = dist > 0 ? dy / dist : role === 'host' ? -1 : 1;
        p.x = m.x + nx * minDist;
        p.y = m.y + ny * minDist;
        let rvx = p.vx - m.vx, rvy = p.vy - m.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          rvx -= (1 + HIT_RESTITUTION) * vn * nx;
          rvy -= (1 + HIT_RESTITUTION) * vn * ny;
          p.vx = rvx + m.vx;
          p.vy = rvy + m.vy;
        }
        const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (sp < MIN_HIT_SPEED) {
          const bx = sp > 1 ? p.vx / sp : nx;
          const by = sp > 1 ? p.vy / sp : ny;
          p.vx = bx * MIN_HIT_SPEED;
          p.vy = by * MIN_HIT_SPEED;
        }
      }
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
        p.wait = SERVE_WAIT_SEC; p.stall = 0;
        this.nextServeDir = 1;
      }
    } else {
      p.stall = 0;
    }
  }

  private stepOnce(dt: number): void {
    this.moveMallet(this.mallets.host, 'host', dt);
    this.moveMallet(this.mallets.guest, 'guest', dt);
    for (const p of this.pucks) this.stepPuck(p, dt);
    // puck vs puck (equal mass, elastic) — used once fever adds pucks
    for (let i = 0; i < this.pucks.length; i++) {
      for (let j = i + 1; j < this.pucks.length; j++) {
        const a = this.pucks[i], b = this.pucks[j];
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
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        if (this.scoreHost === this.scoreGuest) {
          this.phase = 'suddenDeath';
          this.save();
        } else {
          this.finishMatch();
          return;
        }
      }
    }

    let maxSpeed = 0;
    for (const p of this.pucks) {
      maxSpeed = Math.max(maxSpeed, Math.sqrt(p.vx * p.vx + p.vy * p.vy));
    }
    const mSpeed = Math.max(
      Math.sqrt(this.mallets.host.vx ** 2 + this.mallets.host.vy ** 2),
      Math.sqrt(this.mallets.guest.vx ** 2 + this.mallets.guest.vy ** 2),
    );
    let n = Math.ceil(((maxSpeed + mSpeed) * dt) / PUCK_R);
    if (n < 1) n = 1;
    if (n > MAX_SUBSTEPS) n = MAX_SUBSTEPS;
    const sub = dt / n;
    for (let i = 0; i < n; i++) this.stepOnce(sub);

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
        if (typeof msg.x === 'number' && typeof msg.y === 'number') {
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
      this.resetPucks();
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
