// Azuki Dot Shooter — versus mode room (Durable Object + WebSocket)
// One room per 4-digit code. The server generates one shared spawn table,
// judges first-to-kill by message arrival order, and tracks each player's
// combo/score with the same rules as the solo prototype.

interface VersusEnv {
  VERSUS_ROOM: DurableObjectNamespace;
}

interface PlayerStats {
  score: number;
  combo: number;
  maxCombo: number;
  kills: number;
  lastKillAt: number;
}

interface TargetState {
  id: number;
  score: number;
  hp: number;
  dead: boolean;
}

interface SpawnEntry {
  id: number;
  at: number;
  key: string;
  score: number;
  hp: number;
  scale: number;
  tough: boolean;
  gold: boolean;
  x: number;
  rail: number;
  stay: number;
}

const TYPES = [
  { key: 'donut', score: 100, hp: 1, scale: 1.1, rows: 17 },
  { key: 'candy', score: 100, hp: 1, scale: 1.1, rows: 18 },
  { key: 'gummy', score: 150, hp: 1, scale: 1.3, rows: 18 },
  { key: 'choco', score: 200, hp: 2, scale: 1.6, rows: 16 },
  { key: 'cake', score: 300, hp: 2, scale: 1.6, rows: 16 },
];
const RAILS = [92, 146, 200];
const GAME_SECONDS = 60;

function generateSpawns(): SpawnEntry[] {
  const spawns: SpawnEntry[] = [];
  let t = 0.4;
  let id = 1;
  while (t < GAME_SECONDS - 3) {
    const toughChance = t < 18 ? 0 : t < 38 ? 0.14 : 0.24;
    const goldChance = 0.05;
    const r = Math.random();
    let base = TYPES[(Math.random() * TYPES.length) | 0];
    let score = base.score;
    let hp = base.hp;
    let scale = base.scale;
    let tough = false;
    let gold = false;
    if (r < goldChance) {
      base = TYPES[0];
      score = 500; hp = 1; scale = 1.6; gold = true;
    } else if (r < goldChance + toughChance) {
      score = 800; hp = 4; scale = 2.2; tough = true;
    } else if (t < 10 && base.hp > 1) {
      base = TYPES[(Math.random() * 3) | 0];
      score = base.score; hp = base.hp; scale = base.scale;
    }
    const w = 20 * scale;
    const stay = gold ? 1.8 : tough ? 6.5 : 3.8 + Math.random() * 2.2;
    // respect the prototype's on-screen cap so a perfect run stays possible
    const maxOn = t < 20 ? 4 : t < 42 ? 5 : 6;
    let active = 0;
    for (const s of spawns) {
      if (s.at <= t && t < s.at + s.stay + 0.56) active++;
    }
    if (active < maxOn) {
      spawns.push({
        id: id++,
        at: Math.round(t * 100) / 100,
        key: base.key,
        score,
        hp,
        scale,
        tough,
        gold,
        x: Math.round((8 + Math.random() * Math.max(1, 160 - 16 - w)) * 10) / 10,
        rail: RAILS[(Math.random() * RAILS.length) | 0],
        stay: Math.round(stay * 100) / 100,
      });
    }
    const baseInterval = t < 20 ? 1.05 : t < 42 ? 0.85 : 0.68;
    t += baseInterval * (0.75 + Math.random() * 0.5);
  }
  return spawns;
}

function freshStats(): PlayerStats {
  return { score: 0, combo: 0, maxCombo: 0, kills: 0, lastKillAt: 0 };
}

export class VersusRoom {
  private ctx: DurableObjectState;
  private roles = new Map<WebSocket, string>();
  private playing = false;
  private targets = new Map<number, TargetState>();
  private stats: Record<string, PlayerStats> = { host: freshStats(), guest: freshStats() };

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<{
        playing: boolean;
        stats: Record<string, PlayerStats>;
        targets: [number, TargetState][];
      }>('game');
      if (saved) {
        this.playing = saved.playing;
        this.stats = saved.stats;
        this.targets = new Map(saved.targets);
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

  private send(ws: WebSocket, body: unknown): void {
    try {
      ws.send(JSON.stringify(body));
    } catch {
      /* socket gone */
    }
  }

  private async persist(): Promise<void> {
    await this.ctx.storage.put('game', {
      playing: this.playing,
      stats: this.stats,
      targets: [...this.targets.entries()],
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

  private async startGame(): Promise<void> {
    this.stats = { host: freshStats(), guest: freshStats() };
    const spawns = generateSpawns();
    this.targets = new Map(
      spawns.map((s) => [s.id, { id: s.id, score: s.score, hp: s.hp, dead: false }]),
    );
    this.playing = true;
    await this.persist();
    await this.ctx.storage.setAlarm(Date.now() + GAME_SECONDS * 1000 + 300);
    this.broadcast({ type: 'start', duration: GAME_SECONDS, spawns });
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
        await this.startGame();
      }
      return;
    }
    if (msg.type === 'rematch') {
      if (!this.playing && this.sockets().length >= 2) {
        await this.startGame();
      }
      return;
    }
    if (msg.type === 'hit' && this.playing) {
      const ids = Array.isArray(msg.ids) ? msg.ids.slice(0, 8) : [];
      const now = Date.now();
      let changed = false;
      for (const rawId of ids) {
        const id = Number(rawId);
        const target = this.targets.get(id);
        if (!target || target.dead) continue;
        target.hp--;
        changed = true;
        if (target.hp > 0) {
          this.broadcast({ type: 'hp', id, hp: target.hp, by: role });
          continue;
        }
        target.dead = true;
        const st = this.stats[role];
        if (now - st.lastKillAt > 2600) st.combo = 0;
        st.combo++;
        st.lastKillAt = now;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;
        const mult = 1 + Math.min(4, Math.floor(st.combo / 6));
        const pts = target.score * mult;
        st.score += pts;
        st.kills++;
        this.broadcast({
          type: 'killed',
          id,
          by: role,
          pts,
          combo: st.combo,
          maxCombo: st.maxCombo,
          scores: { host: this.stats.host.score, guest: this.stats.guest.score },
        });
      }
      if (changed) await this.persist();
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
      winner,
      scores: { host: host.score, guest: guest.score },
      kills: { host: host.kills, guest: guest.kills },
      maxCombo: { host: host.maxCombo, guest: guest.maxCombo },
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

export type { VersusEnv };
