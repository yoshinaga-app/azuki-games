// Azuki Shooter — versus mode room (Durable Object + WebSocket)
// One room per 4-digit code, separate namespace from the dot-shooter rooms.
// The server generates one shared spawn table for the whole 5-stage ride
// (same stage data / target rules as the solo game, minus the penguin
// penalty target), judges hits by message arrival order, and tracks each
// player's score / combo / fever with the solo game's rules. During play
// the server never broadcasts either player's total score; each player
// only receives their own stats in a private "you" message. Both totals
// are revealed in the final "end" message.

interface ShooterVersusEnv {
  VERSUS_ROOM_SHOOTER: DurableObjectNamespace;
}

interface StageDef {
  time: number;
  spawn: number;
  max: number;
  speed: number;
  targets: { kind: string; pts: number; r: number; w: number; hp?: number }[];
}

// Mirrors STAGES in games/azuki-shooter/index.html (name/colors are client-side).
const STAGES: StageDef[] = [
  { time: 20, spawn: 0.62, max: 5, speed: 0.75, targets: [
    { kind: 'balloon', pts: 100, r: 34, w: 4 }, { kind: 'ball', pts: 200, r: 29, w: 3 },
    { kind: 'cupcake', pts: 300, r: 27, w: 2.4 }, { kind: 'bone', pts: 500, r: 23, w: 1.6 } ] },
  { time: 20, spawn: 0.56, max: 6, speed: 1.0, targets: [
    { kind: 'star', pts: 200, r: 28, w: 3.4 }, { kind: 'bone', pts: 300, r: 25, w: 2.6 },
    { kind: 'gem', pts: 500, r: 22, w: 2 }, { kind: 'rocket', pts: 1000, r: 20, w: 1.1 } ] },
  { time: 20, spawn: 0.54, max: 6, speed: 1.05, targets: [
    { kind: 'coin', pts: 200, r: 27, w: 3.4 }, { kind: 'shell', pts: 300, r: 26, w: 2.6 },
    { kind: 'barrel', pts: 800, r: 40, w: 1.5, hp: 3 }, { kind: 'gem', pts: 1000, r: 20, w: 1.1 } ] },
  { time: 20, spawn: 0.5, max: 7, speed: 1.15, targets: [
    { kind: 'heart', pts: 200, r: 26, w: 2.4 }, { kind: 'star', pts: 300, r: 26, w: 3 },
    { kind: 'firework', pts: 500, r: 24, w: 2.2 }, { kind: 'bell', pts: 1000, r: 20, w: 1.1 } ] },
  { time: 22, spawn: 0.44, max: 8, speed: 1.25, targets: [
    { kind: 'balloon', pts: 200, r: 30, w: 2.6 }, { kind: 'coin', pts: 300, r: 26, w: 2.6 },
    { kind: 'firework', pts: 500, r: 24, w: 2.2 }, { kind: 'barrel', pts: 800, r: 38, w: 1.2, hp: 3 },
    { kind: 'bell', pts: 1000, r: 20, w: 1.2 } ] },
];

// Canonical play-field size (the solo game designs around 390x560 and
// scales targets into each device's actual stage size on the client).
const FIELD_W = 390;
const FIELD_H = 560;
const READY_FIRST = 2.1;
const READY_NEXT = 1.5;
const MOVE_TIME = 3.0;
const COUNTDOWN_MS = 3500;

// Absolute offset (seconds from match start) at which each stage's play begins.
const PLAY_START: number[] = (() => {
  const out: number[] = [];
  let t = READY_FIRST;
  for (let i = 0; i < STAGES.length; i++) {
    out.push(t);
    t += STAGES[i].time + MOVE_TIME + READY_NEXT;
  }
  return out;
})();
const TOTAL_SECONDS = PLAY_START[STAGES.length - 1] + STAGES[STAGES.length - 1].time;

interface SpawnEntry {
  id: number;
  stage: number;
  t: number; // seconds into the stage's play phase
  kind: string;
  pts: number;
  r: number;
  hp: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  bobF: number;
  bobA: number;
  seed: number;
}

interface TargetState {
  id: number;
  stage: number;
  t: number;
  kind: string;
  pts: number;
  hp: number;
  dead: boolean;
  life: number;
}

interface PlayerStats {
  score: number;
  combo: number;
  maxCombo: number;
  kills: number;
  shots: number;
  hits: number;
  lastComboAt: number;
  fever: number; // gauge 0..100
  feverUntil: number; // epoch ms, 0 when inactive
  stageScores: number[];
}

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function generateSpawns(): SpawnEntry[] {
  const spawns: SpawnEntry[] = [];
  let id = 1;
  for (let s = 0; s < STAGES.length; s++) {
    const st = STAGES[s];
    let t = 0.35;
    while (t < st.time - 0.2) {
      // respect the solo game's on-screen cap so a perfect run stays possible
      let active = 0;
      for (const e of spawns) {
        if (e.stage === s && e.t <= t && t < e.t + e.life) active++;
      }
      if (active < st.max * 3) {
        const roll = Math.random();
        let def: { kind: string; pts: number; r: number; hp?: number };
        if (roll < 0.028) {
          def = { kind: 'paw', pts: 2000, r: 19 };
        } else {
          const totalW = st.targets.reduce((sum, d) => sum + d.w, 0);
          let pickW = Math.random() * totalW;
          def = st.targets[0];
          for (const d of st.targets) {
            pickW -= d.w;
            if (pickW <= 0) { def = d; break; }
          }
        }
        const margin = def.r + 8;
        const x = rand(margin, FIELD_W - margin);
        const y = rand(64 + def.r * 0.4, FIELD_H - 168);
        const fast = def.pts >= 1000 || def.kind === 'paw';
        const ang = rand(0, Math.PI * 2);
        const spd = (fast ? rand(46, 78) : rand(8, 34)) * st.speed;
        spawns.push({
          id: id++,
          stage: s,
          t: Math.round(t * 100) / 100,
          kind: def.kind,
          pts: def.pts,
          r: def.r,
          hp: def.hp || 1,
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          vx: Math.round(Math.cos(ang) * spd * 10) / 10,
          vy: Math.round(Math.sin(ang) * spd * 0.55 * 10) / 10,
          life: Math.round((fast ? rand(1.9, 2.5) : rand(2.6, 3.8)) * 100) / 100,
          bobF: Math.round(rand(2, 3.6) * 100) / 100,
          bobA: Math.round(rand(3, 8) * 10) / 10,
          seed: Math.round(rand(0, 20) * 10) / 10,
        });
      }
      t += (st.spawn / 3) * rand(0.75, 1.2);
    }
  }
  return spawns;
}

// ---- Course 2: Space Ride -------------------------------------------
// Same 5-stage flow as Course 1 (play -> ride move -> next stage), with a
// faster, space-themed target mix. The final stage is a co-op boss with
// shared HP; defeating it grants BOTH players the same flat bonus and
// turns the rest of the stage into a dense bonus-target festival.
const BOSS_HP = 300;
const GHOST_BOSS_HP = 225;
const BOSS_BONUS = 3000;
const BOSS_STAGE = 4;

const SPACE_STAGES: StageDef[] = [
  { time: 20, spawn: 0.58, max: 6, speed: 0.95, targets: [
    { kind: 'robot', pts: 200, r: 28, w: 3.4 }, { kind: 'ship', pts: 300, r: 27, w: 2.8 },
    { kind: 'can', pts: 800, r: 38, w: 1.3, hp: 3 } ] },
  { time: 20, spawn: 0.55, max: 6, speed: 1.05, targets: [
    { kind: 'planet', pts: 300, r: 27, w: 3 }, { kind: 'star', pts: 200, r: 26, w: 2.8 },
    { kind: 'ship', pts: 500, r: 24, w: 2 } ] },
  { time: 20, spawn: 0.53, max: 6, speed: 1.1, targets: [
    { kind: 'robot', pts: 300, r: 27, w: 2.8 }, { kind: 'planet', pts: 500, r: 24, w: 2.2 },
    { kind: 'heart', pts: 200, r: 26, w: 1.8 }, { kind: 'goldstar', pts: 1000, r: 21, w: 0.9 } ] },
  { time: 20, spawn: 0.5, max: 7, speed: 1.2, targets: [
    { kind: 'robot', pts: 500, r: 25, w: 2.8 }, { kind: 'can', pts: 800, r: 36, w: 1.4, hp: 3 },
    { kind: 'ship', pts: 1000, r: 21, w: 1.2 } ] },
  { time: 34, spawn: 0.5, max: 7, speed: 1.2, targets: [
    { kind: 'robot', pts: 200, r: 26, w: 1 } ] },
];

// Absolute offset (seconds from match start) at which each space stage's
// play begins (same ready/move rhythm as the park course).
const PLAY_START_SPACE: number[] = (() => {
  const out: number[] = [];
  let t = READY_FIRST;
  for (let i = 0; i < SPACE_STAGES.length; i++) {
    out.push(t);
    t += SPACE_STAGES[i].time + MOVE_TIME + READY_NEXT;
  }
  return out;
})();
const SPACE_TOTAL_SECONDS = PLAY_START_SPACE[SPACE_STAGES.length - 1] + SPACE_STAGES[SPACE_STAGES.length - 1].time;

function spaceSpawn(id: number, stage: number, t: number, def: { kind: string; pts: number; r: number; hp?: number }, speed: number): SpawnEntry {
  const margin = def.r + 8;
  const x = rand(margin, FIELD_W - margin);
  const y = rand(64 + def.r * 0.4, FIELD_H - 168);
  const fast = def.pts >= 1000 || def.kind === 'goldstar' || def.kind === 'ship';
  const ang = rand(0, Math.PI * 2);
  const spd = (fast ? rand(52, 88) : rand(10, 36)) * speed;
  return {
    id, stage, t: Math.round(t * 100) / 100, kind: def.kind, pts: def.pts, r: def.r,
    hp: def.hp || 1,
    x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
    vx: Math.round(Math.cos(ang) * spd * 10) / 10,
    vy: Math.round(Math.sin(ang) * spd * 0.55 * 10) / 10,
    life: Math.round((fast ? rand(2.0, 2.6) : rand(2.6, 3.8)) * 100) / 100,
    bobF: Math.round(rand(2, 3.6) * 100) / 100,
    bobA: Math.round(rand(3, 8) * 10) / 10,
    seed: Math.round(rand(0, 20) * 10) / 10,
  };
}

function generateSpaceSpawns(): SpawnEntry[] {
  const spawns: SpawnEntry[] = [];
  let id = 1;
  for (let sIdx = 0; sIdx < SPACE_STAGES.length; sIdx++) {
    const st = SPACE_STAGES[sIdx];
    if (sIdx === BOSS_STAGE) {
      // Co-op boss first, then a slow trickle of small robots.
      spawns.push({
        id: id++, stage: sIdx, t: 1.0, kind: 'boss', pts: BOSS_BONUS, r: 56, hp: BOSS_HP,
        x: FIELD_W / 2, y: 210, vx: 26, vy: 10, life: st.time - 0.5,
        bobF: 1.2, bobA: 6, seed: 3,
      });
      for (let t = 4; t < st.time - 1; t += 1.5) {
        spawns.push(spaceSpawn(id++, sIdx, t, { kind: 'robot', pts: 200, r: 26 }, st.speed));
      }
      continue;
    }
    let t = 0.35;
    while (t < st.time - 0.2) {
      let active = 0;
      for (const e of spawns) {
        if (e.stage === sIdx && e.t <= t && t < e.t + e.life) active++;
      }
      if (active < st.max * 3) {
        const roll = Math.random();
        let def: { kind: string; pts: number; r: number; hp?: number };
        if (roll < 0.028) {
          def = { kind: 'goldstar', pts: 2000, r: 19 };
        } else {
          const totalW = st.targets.reduce((sum, d) => sum + d.w, 0);
          let pickW = Math.random() * totalW;
          def = st.targets[0];
          for (const d of st.targets) {
            pickW -= d.w;
            if (pickW <= 0) { def = d; break; }
          }
        }
        spawns.push(spaceSpawn(id++, sIdx, t, def, st.speed));
      }
      t += (st.spawn / 3) * rand(0.75, 1.2);
    }
  }
  return spawns;
}

// ---- Course 3: Ghost Hunt (hold-to-vacuum) ---------------------------
// Same 5-stage flow. Targets are ghosts; hp = vacuum ticks needed to
// capture (the client sends about 11 ticks/sec while the player holds
// the aim on a ghost). Capture progress is shared; whoever lands the
// final tick takes the points.
const GHOST_STAGES: StageDef[] = [
  { time: 20, spawn: 0.85, max: 6, speed: 0.85, targets: [
    { kind: 'ghostS', pts: 100, r: 22, hp: 2, w: 46 },
    { kind: 'ghost', pts: 200, r: 27, hp: 3, w: 36 },
    { kind: 'ghostF', pts: 300, r: 24, hp: 3, w: 18 } ] },
  { time: 20, spawn: 0.8, max: 7, speed: 0.95, targets: [
    { kind: 'ghostS', pts: 100, r: 22, hp: 2, w: 34 },
    { kind: 'ghost', pts: 200, r: 27, hp: 3, w: 34 },
    { kind: 'ghostF', pts: 300, r: 24, hp: 3, w: 20 },
    { kind: 'ghostB', pts: 800, r: 34, hp: 8, w: 12 } ] },
  { time: 20, spawn: 0.75, max: 8, speed: 1.05, targets: [
    { kind: 'ghost', pts: 200, r: 27, hp: 3, w: 30 },
    { kind: 'ghostF', pts: 300, r: 24, hp: 3, w: 34 },
    { kind: 'ghostS', pts: 150, r: 22, hp: 2, w: 20 },
    { kind: 'ghostB', pts: 800, r: 34, hp: 8, w: 16 } ] },
  { time: 20, spawn: 0.7, max: 8, speed: 1.12, targets: [
    { kind: 'ghost', pts: 300, r: 27, hp: 3, w: 30 },
    { kind: 'ghostF', pts: 300, r: 24, hp: 3, w: 28 },
    { kind: 'ghostB', pts: 800, r: 34, hp: 8, w: 24 },
    { kind: 'ghostS', pts: 150, r: 22, hp: 2, w: 18 } ] },
  { time: 34, spawn: 0.7, max: 8, speed: 1.1, targets: [
    { kind: 'ghost', pts: 200, r: 26, hp: 3, w: 1 } ] },
];

const PLAY_START_GHOST: number[] = (() => {
  const out: number[] = [];
  let t = READY_FIRST;
  for (let i = 0; i < GHOST_STAGES.length; i++) {
    out.push(t);
    t += GHOST_STAGES[i].time + MOVE_TIME + READY_NEXT;
  }
  return out;
})();
const GHOST_TOTAL_SECONDS = PLAY_START_GHOST[GHOST_STAGES.length - 1] + GHOST_STAGES[GHOST_STAGES.length - 1].time;

function ghostSpawn(id: number, stage: number, t: number, def: { kind: string; pts: number; r: number; hp?: number }, speed: number): SpawnEntry {
  const margin = def.r + 8;
  const x = rand(margin, FIELD_W - margin);
  const y = rand(64 + def.r * 0.4, FIELD_H - 168);
  const fast = def.kind === 'ghostF' || def.kind === 'goldG';
  const ang = rand(0, Math.PI * 2);
  const spd = (fast ? rand(52, 88) : rand(10, 34)) * speed;
  return {
    id, stage, t: Math.round(t * 100) / 100, kind: def.kind, pts: def.pts, r: def.r,
    hp: def.hp || 1,
    x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
    vx: Math.round(Math.cos(ang) * spd * 10) / 10,
    vy: Math.round(Math.sin(ang) * spd * 0.55 * 10) / 10,
    life: Math.round((fast ? rand(3.2, 4.4) : rand(4.6, 6.4)) * 100) / 100,
    bobF: Math.round(rand(1.4, 2.4) * 100) / 100,
    bobA: Math.round(rand(6, 12) * 10) / 10,
    seed: Math.round(rand(0, 20) * 10) / 10,
  };
}

function generateGhostSpawns(): SpawnEntry[] {
  const spawns: SpawnEntry[] = [];
  let id = 1;
  for (let sIdx = 0; sIdx < GHOST_STAGES.length; sIdx++) {
    const st = GHOST_STAGES[sIdx];
    if (sIdx === BOSS_STAGE) {
      spawns.push({
        id: id++, stage: sIdx, t: 1.0, kind: 'gboss', pts: BOSS_BONUS, r: 56, hp: GHOST_BOSS_HP,
        x: FIELD_W / 2, y: 210, vx: 26, vy: 10, life: st.time - 0.5,
        bobF: 1.0, bobA: 8, seed: 5,
      });
      for (let t = 4; t < st.time - 1; t += 1.5) {
        const def = Math.random() < 0.5
          ? { kind: 'ghost', pts: 200, r: 27, hp: 3 }
          : { kind: 'ghostF', pts: 300, r: 24, hp: 3 };
        spawns.push(ghostSpawn(id++, sIdx, t, def, st.speed));
      }
      continue;
    }
    let t = 0.35;
    while (t < st.time - 0.2) {
      let active = 0;
      for (const e of spawns) {
        if (e.stage === sIdx && e.t <= t && t < e.t + e.life) active++;
      }
      if (active < st.max * 2) {
        const roll = Math.random();
        let def: { kind: string; pts: number; r: number; hp?: number };
        if (roll < 0.028) {
          def = { kind: 'goldG', pts: 2000, r: 21, hp: 2 };
        } else {
          const totalW = st.targets.reduce((sum, d) => sum + d.w, 0);
          let pickW = Math.random() * totalW;
          def = st.targets[0];
          for (const d of st.targets) {
            pickW -= d.w;
            if (pickW <= 0) { def = d; break; }
          }
        }
        spawns.push(ghostSpawn(id++, sIdx, t, def, st.speed));
      }
      t += (st.spawn / 2.5) * rand(0.75, 1.2);
    }
  }
  return spawns;
}

function freshStats(): PlayerStats {
  return {
    score: 0, combo: 0, maxCombo: 0, kills: 0, shots: 0, hits: 0, lastComboAt: 0,
    fever: 0, feverUntil: 0, stageScores: [0, 0, 0, 0, 0],
  };
}

export class ShooterVersusRoom {
  private ctx: DurableObjectState;
  private roles = new Map<WebSocket, string>();
  private playing = false;
  private startAt = 0;
  private course: string = 'park';
  private bossDown = false;
  private nextId = 1;
  private targets = new Map<number, TargetState>();
  private stats: Record<string, PlayerStats> = { host: freshStats(), guest: freshStats() };

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<{
        playing: boolean;
        startAt: number;
        stats: Record<string, PlayerStats>;
        targets: [number, TargetState][];
        course?: string;
        bossDown?: boolean;
        nextId?: number;
      }>('game');
      if (saved) {
        this.playing = saved.playing;
        this.startAt = saved.startAt;
        this.stats = saved.stats;
        this.targets = new Map(saved.targets);
        this.course = saved.course ?? 'park';
        this.bossDown = saved.bossDown ?? false;
        this.nextId = saved.nextId ?? 1;
      }
    });
  }

  private sockets(): WebSocket[] {
    return this.ctx.getWebSockets();
  }

  private roleOf(ws: WebSocket): string | null {
    const att = ws.deserializeAttachment() as { role?: string } | null;
    return att?.role ?? this.roles.get(ws) ?? null;
  }

  private socketOf(role: string): WebSocket | null {
    for (const ws of this.sockets()) {
      if (this.roleOf(ws) === role) return ws;
    }
    return null;
  }

  private broadcast(body: unknown): void {
    const msg = JSON.stringify(body);
    for (const ws of this.sockets()) {
      try { ws.send(msg); } catch { /* socket gone */ }
    }
  }

  private send(ws: WebSocket, body: unknown): void {
    try { ws.send(JSON.stringify(body)); } catch { /* socket gone */ }
  }

  private async persist(): Promise<void> {
    await this.ctx.storage.put('game', {
      playing: this.playing,
      startAt: this.startAt,
      stats: this.stats,
      targets: [...this.targets.entries()],
      course: this.course,
      bossDown: this.bossDown,
      nextId: this.nextId,
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const code = url.searchParams.get('code') ?? '';
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected websocket', { status: 426 });
    }
    const existing = this.sockets()
      .map((ws) => this.roleOf(ws))
      .filter(Boolean) as string[];
    if (role === 'host' && existing.includes('host')) {
      return new Response('room already has a host', { status: 409 });
    }
    if (role === 'guest') {
      if (!existing.includes('host')) {
        return new Response('room not found', { status: 404 });
      }
      if (existing.includes('guest')) {
        return new Response('room is full', { status: 409 });
      }
    }
    if (role !== 'host' && role !== 'guest') {
      return new Response('invalid role', { status: 400 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role });
    this.roles.set(server, role);
    const color = role === 'host' ? '#ff4757' : '#35c4d8';
    if (role === 'host') {
      this.send(server, { type: 'created', code, role, color });
    } else {
      this.send(server, { type: 'joined', code, role, color });
      for (const ws of this.sockets()) {
        if (ws !== server) this.send(ws, { type: 'peerJoined' });
      }
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  private totalSeconds(): number {
    return this.course === 'ghost' ? GHOST_TOTAL_SECONDS : this.course === 'space' ? SPACE_TOTAL_SECONDS : TOTAL_SECONDS;
  }

  private async startGame(course: string): Promise<void> {
    this.course = course === 'space' || course === 'ghost' ? course : 'park';
    this.bossDown = false;
    this.stats = { host: freshStats(), guest: freshStats() };
    const spawns = this.course === 'ghost' ? generateGhostSpawns() : this.course === 'space' ? generateSpaceSpawns() : generateSpawns();
    this.nextId = spawns.reduce((mx, s) => Math.max(mx, s.id), 0) + 1;
    this.targets = new Map(
      spawns.map((s) => [s.id, {
        id: s.id, stage: s.stage, t: s.t, kind: s.kind, pts: s.pts, hp: s.hp, dead: false, life: s.life,
      }]),
    );
    this.playing = true;
    this.startAt = Date.now() + COUNTDOWN_MS;
    await this.persist();
    await this.ctx.storage.setAlarm(this.startAt + this.totalSeconds() * 1000 + 1500);
    this.broadcast({ type: 'start', course: this.course, startAt: this.startAt, duration: this.totalSeconds(), spawns });
  }

  // Fever state for a player at `now`; lazily resets the gauge once a
  // fever has expired, mirroring the solo game (fever gauge empties).
  private feverActive(st: PlayerStats, now: number): boolean {
    if (st.feverUntil > 0 && now >= st.feverUntil) {
      st.feverUntil = 0;
      st.fever = 0;
    }
    return st.feverUntil > 0;
  }

  private multFor(st: PlayerStats, now: number): number {
    const m = 1 + Math.min(2, Math.floor(st.combo / 15));
    return this.feverActive(st, now) ? m * 2 : m;
  }

  private sendYou(role: string): void {
    const ws = this.socketOf(role);
    if (!ws) return;
    const st = this.stats[role];
    const now = Date.now();
    const active = this.feverActive(st, now);
    this.send(ws, {
      type: 'you',
      score: st.score,
      combo: st.combo,
      maxCombo: st.maxCombo,
      shots: st.shots,
      hits: st.hits,
      fever: active ? 100 : Math.round(st.fever),
      feverLeft: active ? Math.round(((st.feverUntil - now) / 1000) * 10) / 10 : 0,
    });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const role = this.roleOf(ws);
    if (!role) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }
    if (msg.type === 'start') {
      if (role === 'host' && !this.playing && this.sockets().length >= 2) {
        await this.startGame(typeof msg.course === 'string' ? msg.course : 'park');
      }
      return;
    }
    if (msg.type === 'rematch') {
      if (!this.playing && this.sockets().length >= 2) {
        await this.startGame(this.course);
      }
      return;
    }
    if (msg.type === 'shot' && this.playing) {
      const nowS = Date.now();
      if (nowS >= this.startAt && nowS <= this.startAt + this.totalSeconds() * 1000 + 500) {
        this.stats[role].shots++;
      }
      return;
    }
    if ((msg.type === 'hit' || msg.type === 'vacuum') && this.playing) {
      const now = Date.now();
      if (now < this.startAt || now > this.startAt + this.totalSeconds() * 1000 + 500) return;
      const id = Number(msg.id);
      const target = this.targets.get(id);
      if (!target || target.dead) return;
      // the target must actually be on screen on the shooter's side
      const stageOffset = this.course === 'ghost' ? PLAY_START_GHOST[target.stage] : this.course === 'space' ? PLAY_START_SPACE[target.stage] : PLAY_START[target.stage];
      const spawnAbs = this.startAt + (stageOffset + target.t) * 1000;
      if (now < spawnAbs - 300 || now > spawnAbs + target.life * 1000 + 800) return;

      const st = this.stats[role];
      const isVacuum = msg.type === 'vacuum';
      if (now - st.lastComboAt > 2600) st.combo = 0;
      if (!isVacuum) {
        st.combo++;
        st.lastComboAt = now;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;
      }
      const mult = this.multFor(st, now);

      target.hp--;
      if (target.kind === 'boss' || target.kind === 'gboss') {
        if (target.hp > 0) {
          const pts = 10 * mult;
          st.hits++;
          st.score += pts;
          st.stageScores[target.stage] += pts;
          this.broadcast({ type: 'hp', id, hp: target.hp, by: role, pts });
          this.sendYou(role);
          await this.persist();
          return;
        }
        // Co-op boss down: BOTH players receive the same flat bonus.
        target.dead = true;
        this.bossDown = true;
        st.hits++;
        st.kills++;
        if (isVacuum) {
          st.combo++;
          st.lastComboAt = now;
          if (st.combo > st.maxCombo) st.maxCombo = st.combo;
        }
        for (const r of ['host', 'guest'] as const) {
          this.stats[r].score += BOSS_BONUS;
          this.stats[r].stageScores[target.stage] += BOSS_BONUS;
        }
        this.broadcast({ type: 'killed', id, by: role, pts: BOSS_BONUS });
        this.broadcast({ type: 'bossDown', bonus: BOSS_BONUS });
        this.sendYou('host');
        this.sendYou('guest');
        // Festival: dense, gorgeous bonus targets for the rest of the
        // boss stage.
        const isGhostCourse = this.course === 'ghost';
        const stageTime = (isGhostCourse ? GHOST_STAGES : SPACE_STAGES)[BOSS_STAGE].time;
        const tNow = (now - this.startAt) / 1000 - (isGhostCourse ? PLAY_START_GHOST : PLAY_START_SPACE)[BOSS_STAGE];
        const bonus: SpawnEntry[] = [];
        const festKinds = isGhostCourse
          ? [
              { kind: 'goldG', pts: 500, r: 21, hp: 2 }, { kind: 'ghostB', pts: 500, r: 34, hp: 6 },
              { kind: 'goldG', pts: 500, r: 21, hp: 2 }, { kind: 'ghostF', pts: 300, r: 24, hp: 3 },
            ]
          : [
              { kind: 'goldstar', pts: 500, r: 22 }, { kind: 'planet', pts: 500, r: 24 },
              { kind: 'goldstar', pts: 500, r: 22 }, { kind: 'star', pts: 300, r: 24 },
            ];
        const festSpawn = isGhostCourse ? ghostSpawn : spaceSpawn;
        let fi = 0;
        for (let t = tNow + 0.3; t < stageTime - 0.2; t += 0.1) {
          bonus.push(festSpawn(this.nextId++, BOSS_STAGE, t, festKinds[fi++ % festKinds.length], 1.15));
        }
        for (const b of bonus) {
          this.targets.set(b.id, {
            id: b.id, stage: b.stage, t: b.t, kind: b.kind, pts: b.pts, hp: b.hp, dead: false, life: b.life,
          });
        }
        if (bonus.length) this.broadcast({ type: 'bonus', spawns: bonus });
        await this.persist();
        return;
      }
      if (target.hp > 0) {
        if (isVacuum || target.kind.startsWith('ghost') || target.kind === 'goldG') {
          // Ghosts give no chip points: points only when captured.
          this.broadcast({ type: 'hp', id, hp: target.hp, by: role, pts: 0 });
          await this.persist();
          return;
        }
        // barrel chip: small points for every hit, like the solo game
        st.hits++;
        const pts = 100 * mult;
        st.score += pts;
        st.stageScores[target.stage] += pts;
        this.broadcast({ type: 'hp', id, hp: target.hp, by: role, pts });
        this.sendYou(role);
        await this.persist();
        return;
      }
      target.dead = true;
      st.hits++;
      if (isVacuum) {
        st.combo++;
        st.lastComboAt = now;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;
      }
      const pts = target.pts * (isVacuum ? this.multFor(st, now) : mult);
      st.score += pts;
      st.stageScores[target.stage] += pts;
      st.kills++;
      // fever gauge (solo rules: heart +16, big target (800+) +9, otherwise
      // +4.5; no gain while a fever is running). Reaching 100 starts an
      // 8-second fever with double points.
      if (target.kind === 'heart') {
        st.fever = Math.min(100, st.fever + 16);
      } else if (!this.feverActive(st, now)) {
        st.fever = Math.min(100, st.fever + (target.pts >= 800 ? 9 : 4.5));
      }
      if (st.fever >= 100 && st.feverUntil === 0) {
        st.feverUntil = now + 8000;
      }
      this.broadcast({ type: 'killed', id, by: role, pts });
      this.sendYou(role);
      await this.persist();
    }
  }

  async alarm(): Promise<void> {
    if (!this.playing) return;
    this.playing = false;
    await this.persist();
    const { host, guest } = this.stats;
    const winner =
      host.score === guest.score ? 'draw' : host.score > guest.score ? 'host' : 'guest';
    this.broadcast({
      type: 'end',
      course: this.course,
      bossDown: this.bossDown,
      winner,
      scores: { host: host.score, guest: guest.score },
      kills: { host: host.kills, guest: guest.kills },
      shots: { host: host.shots, guest: guest.shots },
      hits: { host: host.hits, guest: guest.hits },
      maxCombo: { host: host.maxCombo, guest: guest.maxCombo },
      stageScores: { host: host.stageScores, guest: guest.stageScores },
    });
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.roles.delete(ws);
    this.broadcast({ type: 'peerLeft' });
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.roles.delete(ws);
    this.broadcast({ type: 'peerLeft' });
  }
}

export type { ShooterVersusEnv };
