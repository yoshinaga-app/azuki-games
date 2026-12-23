// Stitch Kart — Grand Prix versus room (Durable Object + WebSocket)
// Two human players race the 3-course Grand Prix together. Each client
// simulates its own kart plus the two CPU karts locally; the opponent is
// rendered as a non-colliding ghost from relayed positions. The server
// owns the lobby, the roster (humans pick unique characters, leftover
// characters go to CPU), race start timing, and the official standings:
// humans report their finish times, the host reports CPU finish data,
// and the server merges all four racers and accumulates GP points.

interface KartEnv {
  KART_ROOM: DurableObjectNamespace;
}

type Role = 'host' | 'guest';

interface RacerResult {
  char: string;
  elapsedMs: number | null; // null = did not finish before race end
  progress: number; // centerline progress 0..1 (used to rank non-finishers)
}

const CHARACTERS = ['azuki', 'rabbit', 'hamster', 'penguin'];
const POINTS = [10, 6, 4, 2];
const COURSES = 3;
const RACE_END_GRACE_MS = 45_000;

export class KartVersusRoom {
  private ctx: DurableObjectState;
  private roles = new Map<WebSocket, Role>();
  private names = new Map<Role, string>();
  private picks = new Map<Role, string>();
  private phase: 'lobby' | 'racing' | 'results' | 'finished' = 'lobby';
  private course = 0; // 0-based
  private roster: { char: string; kind: 'human' | 'cpu'; role?: Role }[] = [];
  private points = new Map<string, number>(); // char -> total GP points
  private finishes = new Map<string, RacerResult>(); // char -> result this race
  private firstFinishAt = 0;
  private raceGen = 0; // increments per race, guards stale alarms

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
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

  private lobbyState(): unknown {
    return {
      type: 'lobby',
      players: (['host', 'guest'] as Role[])
        .filter((r) => this.wsOf(r))
        .map((r) => ({ role: r, name: this.names.get(r) ?? '', char: this.picks.get(r) ?? null })),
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
    if (role === 'host') {
      this.send(server, { type: 'created', code, role });
    } else {
      this.send(server, { type: 'joined', code, role });
    }
    this.broadcast(this.lobbyState());
    return new Response(null, { status: 101, webSocket: client });
  }

  private startRace(): void {
    this.finishes.clear();
    this.firstFinishAt = 0;
    this.phase = 'racing';
    this.raceGen++;
    const startAt = Date.now() + 3500;
    this.broadcast({
      type: 'raceStart',
      course: this.course,
      roster: this.roster,
      startAt,
      gen: this.raceGen,
    });
  }

  private startGp(fromRole: Role): void {
    if (fromRole !== 'host' || this.phase === 'racing') return;
    if (!this.wsOf('host') || !this.wsOf('guest')) return;
    const hostChar = this.picks.get('host');
    const guestChar = this.picks.get('guest');
    if (!hostChar || !guestChar || hostChar === guestChar) return;
    const rest = CHARACTERS.filter((c) => c !== hostChar && c !== guestChar);
    this.roster = [
      { char: hostChar, kind: 'human', role: 'host' },
      { char: guestChar, kind: 'human', role: 'guest' },
      { char: rest[0], kind: 'cpu' },
      { char: rest[1], kind: 'cpu' },
    ];
    this.points = new Map(CHARACTERS.map((c) => [c, 0]));
    this.course = 0;
    this.startRace();
  }

  private maybeEndRace(): void {
    const humanChars = this.roster.filter((r) => r.kind === 'human').map((r) => r.char);
    const humansDone = humanChars.every((c) => this.finishes.has(c));
    const allDone = this.roster.every((r) => this.finishes.has(r.char));
    if (this.phase !== 'racing') return;
    if (allDone || (humansDone && this.finishes.size >= 2)) {
      // CPUs that have not reported by the time both humans finished are
      // ranked by their last reported progress (host sends a final field
      // report together with its finish, see 'finish' handling).
      if (allDone || humansDone) void this.endRace();
    }
  }

  private async endRace(): Promise<void> {
    if (this.phase !== 'racing') return;
    this.phase = 'results';
    const ranked = [...this.roster].map((r) => {
      const f = this.finishes.get(r.char);
      return {
        char: r.char,
        kind: r.kind,
        role: r.role ?? null,
        elapsedMs: f?.elapsedMs ?? null,
        progress: f?.progress ?? 0,
      };
    });
    ranked.sort((a, b) => {
      if (a.elapsedMs !== null && b.elapsedMs !== null) return a.elapsedMs - b.elapsedMs;
      if (a.elapsedMs !== null) return -1;
      if (b.elapsedMs !== null) return 1;
      return b.progress - a.progress;
    });
    const standings = ranked.map((r, i) => {
      const pts = POINTS[i] ?? 0;
      this.points.set(r.char, (this.points.get(r.char) ?? 0) + pts);
      return { ...r, place: i + 1, racePoints: pts, totalPoints: this.points.get(r.char) };
    });
    const isFinal = this.course >= COURSES - 1;
    this.broadcast({
      type: 'raceResult',
      course: this.course,
      standings,
      isFinal,
      gen: this.raceGen,
    });
    if (isFinal) this.phase = 'finished';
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
    switch (msg.type) {
      case 'hello': {
        const name = typeof msg.name === 'string' ? msg.name.slice(0, 16) : '';
        this.names.set(role, name);
        this.broadcast(this.lobbyState());
        return;
      }
      case 'pick': {
        const char = typeof msg.char === 'string' ? msg.char : '';
        if (!CHARACTERS.includes(char)) return;
        // unique picks: ignore if the other player already holds it
        const other: Role = role === 'host' ? 'guest' : 'host';
        if (this.picks.get(other) === char) return;
        this.picks.set(role, char);
        this.broadcast(this.lobbyState());
        return;
      }
      case 'startGp': {
        this.startGp(role);
        return;
      }
      case 'pos': {
        // relay the sender's kart position to the other player only
        const other = this.wsOf(role === 'host' ? 'guest' : 'host');
        if (other && this.phase === 'racing') {
          this.send(other, {
            type: 'pos',
            role,
            x: Number(msg.x) || 0,
            y: Number(msg.y) || 0,
            angle: Number(msg.angle) || 0,
            progress: Number(msg.progress) || 0,
            lap: Number(msg.lap) || 1,
            finished: !!msg.finished,
          });
        }
        return;
      }
      case 'item': {
        // cosmetic relay (barrier on/off etc.) to the other player
        const other = this.wsOf(role === 'host' ? 'guest' : 'host');
        if (other && this.phase === 'racing') {
          this.send(other, { type: 'item', role, barrier: !!msg.barrier });
        }
        return;
      }
      case 'finish': {
        if (this.phase !== 'racing') return;
        const myChar = this.picks.get(role);
        if (!myChar) return;
        const elapsedMs = typeof msg.elapsedMs === 'number' ? msg.elapsedMs : null;
        this.finishes.set(myChar, {
          char: myChar,
          elapsedMs,
          progress: typeof msg.progress === 'number' ? msg.progress : 1,
        });
        // host attaches the CPU field report to its finish message
        if (role === 'host' && Array.isArray(msg.cpu)) {
          for (const entry of msg.cpu.slice(0, 2)) {
            const e = entry as Record<string, unknown>;
            const char = typeof e.char === 'string' ? e.char : '';
            if (!CHARACTERS.includes(char) || this.finishes.has(char)) continue;
            this.finishes.set(char, {
              char,
              elapsedMs: typeof e.elapsedMs === 'number' ? e.elapsedMs : null,
              progress: typeof e.progress === 'number' ? e.progress : 0,
            });
          }
        }
        if (this.firstFinishAt === 0) {
          this.firstFinishAt = Date.now();
          await this.ctx.storage.setAlarm(this.firstFinishAt + RACE_END_GRACE_MS);
        }
        this.broadcast({
          type: 'peerFinished',
          role,
          char: myChar,
          elapsedMs,
        });
        this.maybeEndRace();
        return;
      }
      case 'cpuUpdate': {
        // host may refine CPU results while the guest is still racing
        if (role !== 'host' || this.phase !== 'racing') return;
        if (Array.isArray(msg.cpu)) {
          for (const entry of msg.cpu.slice(0, 2)) {
            const e = entry as Record<string, unknown>;
            const char = typeof e.char === 'string' ? e.char : '';
            if (!CHARACTERS.includes(char)) continue;
            if (typeof e.elapsedMs === 'number') {
              this.finishes.set(char, {
                char,
                elapsedMs: e.elapsedMs,
                progress: typeof e.progress === 'number' ? e.progress : 1,
              });
            }
          }
        }
        this.maybeEndRace();
        return;
      }
      case 'next': {
        if (role !== 'host') return;
        if (this.phase !== 'results') return;
        this.course++;
        if (this.course < COURSES) this.startRace();
        return;
      }
      case 'rematch': {
        if (this.phase !== 'finished' && this.phase !== 'results') return;
        this.startGp('host');
        return;
      }
      case 'abort': {
        this.phase = 'lobby';
        this.broadcast({ type: 'aborted' });
        this.broadcast(this.lobbyState());
        return;
      }
    }
  }

  async alarm(): Promise<void> {
    // grace period after the first finisher: close the race with whatever
    // results are in (non-finishers ranked by reported progress).
    if (this.phase === 'racing') await this.endRace();
  }

  private async peerGone(role: Role | null): Promise<void> {
    if (!role) return;
    this.roles.forEach((r, s) => {
      if (r === role) this.roles.delete(s);
    });
    this.picks.delete(role);
    this.names.delete(role);
    if (this.phase === 'racing' || this.phase === 'results') {
      this.phase = 'lobby';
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

export type { KartEnv };
