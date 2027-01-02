import { neon } from '@neondatabase/serverless';
import { ICON_180_BASE64 } from './icon180';
import { ICON_512_BASE64 } from './icon512';
import { VersusRoom } from './versus';
import { ShooterVersusRoom } from './shooter-versus';
import { KartVersusRoom } from './kart-versus';
import { AirHockeyRoom } from './airhockey-versus';

export { VersusRoom, ShooterVersusRoom, KartVersusRoom, AirHockeyRoom };

interface Env {
  DATABASE_URL?: string;
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  VERSUS_ROOM: DurableObjectNamespace;
  VERSUS_ROOM_SHOOTER: DurableObjectNamespace;
  KART_ROOM: DurableObjectNamespace;
  AIRHOCKEY_ROOM: DurableObjectNamespace;
}

function pngFromBase64(b64: string): Response {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Response(bytes, {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' },
  });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

const KNOWN_GAMES: Record<string, { title: string; description: string }> = {
  'azuki-runner': { title: 'あずきのいたずら大作戦', description: '三人称視点コース型ランナー。' },
  'azuki-tsumitsumi': { title: 'あずきつみつみ', description: '犬種を合体させて大きく育てる落下パズル。' },
  'azuki-rhythm': { title: 'あずきリズム', description: 'ジャズバー風スネアリズムゲーム。' },
  'azuki-roguelite': { title: 'あずきのぷにぷに大冒険', description: 'ヴァンサバ系ローグライトRPG。' },
  'azuki-block': { title: 'あずきブロック', description: '落下型ブロックパズル。' },
  'azuki-coin': { title: 'あずきコイン落とし', description: 'コインプッシャー＋スロット。' },
  'azuki-shooter': { title: 'あずきシューター', description: 'ライドで5つのエリアを巡る長押し連射シューティング。' },
  'azuki-sweet-shooter': { title: 'あずきスウィートシューター', description: 'お菓子の国を巡る相棒シューティング。' },
};

async function handleScores(request: Request, env: Env): Promise<Response> {
  if (!env.DATABASE_URL) return json({ error: 'database_not_configured' }, 503);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const gameId = body.gameId;
  const anonymousId = body.anonymousId;
  const nickname =
    typeof body.nickname === 'string' && body.nickname.trim()
      ? body.nickname.trim().slice(0, 24)
      : 'あずきファン';
  const score = body.score;
  const maxCombo = body.maxCombo ?? 0;
  const metadata =
    body.metadata && typeof body.metadata === 'object' ? body.metadata : {};
  if (typeof gameId !== 'string' || !/^[a-z0-9-]{1,64}$/.test(gameId)) {
    return json({ error: 'invalid_game_id' }, 400);
  }
  if (typeof anonymousId !== 'string' || anonymousId.length < 8 || anonymousId.length > 128) {
    return json({ error: 'invalid_anonymous_id' }, 400);
  }
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 10_000_000) {
    return json({ error: 'invalid_score' }, 400);
  }
  if (typeof maxCombo !== 'number' || !Number.isInteger(maxCombo) || maxCombo < 0 || maxCombo > 100_000) {
    return json({ error: 'invalid_max_combo' }, 400);
  }
  try {
    const sql = neon(env.DATABASE_URL);
    const known = KNOWN_GAMES[gameId];
    if (!known) return json({ error: 'game_not_found' }, 404);
    await sql`
      insert into games (id, title, description)
      values (${gameId}, ${known.title}, ${known.description})
      on conflict (id) do nothing
    `;
    const users = await sql`
      insert into users (anonymous_id, nickname)
      values (${anonymousId}, ${nickname})
      on conflict (anonymous_id) do update
        set nickname = excluded.nickname, updated_at = now()
      returning id
    `;
    const inserted = await sql`
      insert into scores (user_id, game_id, score, max_combo, metadata)
      values (${users[0].id as string}, ${gameId}, ${score}, ${maxCombo}, ${JSON.stringify(metadata)}::jsonb)
      returning id, created_at
    `;
    return json({ ok: true, id: inserted[0].id, createdAt: inserted[0].created_at }, 201);
  } catch (error) {
    console.error('Failed to save score', error);
    return json({ error: 'internal_error' }, 500);
  }
}

async function handleRanking(gameId: string, env: Env): Promise<Response> {
  if (!env.DATABASE_URL) return json({ error: 'database_not_configured', entries: [] }, 503);
  if (!/^[a-z0-9-]{1,64}$/.test(gameId)) {
    return json({ error: 'invalid_game_id', entries: [] }, 400);
  }
  try {
    const sql = neon(env.DATABASE_URL);
    const rows = await sql`
      select u.nickname, s.score, s.max_combo, s.created_at
      from scores s
      join users u on u.id = s.user_id
      where s.game_id = ${gameId}
      order by s.score desc, s.created_at asc
      limit 50
    `;
    return json({
      gameId,
      entries: rows.map((row) => ({
        nickname: row.nickname as string,
        score: Number(row.score),
        maxCombo: Number(row.max_combo),
        createdAt: row.created_at as string,
      })),
    });
  } catch (error) {
    console.error('Failed to load ranking', error);
    return json({ error: 'internal_error', entries: [] }, 500);
  }
}

async function handleVersus(request: Request, env: Env): Promise<Response> {
  if (request.headers.get('Upgrade') !== 'websocket') {
    return json({ error: 'expected_websocket' }, 426);
  }
  const url = new URL(request.url);
  const roomParam = url.searchParams.get('room') ?? '';
  let code: string;
  let role: string;
  if (roomParam === 'new') {
    code = String(1000 + Math.floor(Math.random() * 9000));
    role = 'host';
  } else if (/^\d{4}$/.test(roomParam)) {
    code = roomParam;
    role = 'guest';
  } else {
    return json({ error: 'invalid_room' }, 400);
  }
  // game=shooter / game=kart use their own Durable Object namespaces so
  // rooms of different games can never collide on the same 4-digit code.
  const gameParam = url.searchParams.get('game');
  const namespace =
    gameParam === 'shooter'
      ? env.VERSUS_ROOM_SHOOTER
      : gameParam === 'kart'
        ? env.KART_ROOM
        : gameParam === 'airhockey'
          ? env.AIRHOCKEY_ROOM
          : env.VERSUS_ROOM;
  const stub = namespace.get(namespace.idFromName(code));
  const doUrl = new URL(request.url);
  doUrl.searchParams.set('role', role);
  doUrl.searchParams.set('code', code);
  return stub.fetch(new Request(doUrl.toString(), request));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/apple-touch-icon.png' || url.pathname === '/favicon.png') {
      return pngFromBase64(ICON_180_BASE64);
    }
    if (url.pathname === '/icons/icon-512.png') {
      return pngFromBase64(ICON_512_BASE64);
    }
    if (url.pathname === '/api/versus') {
      return handleVersus(request, env);
    }
    if (url.pathname === '/api/scores' && request.method === 'POST') {
      return handleScores(request, env);
    }
    const rankingMatch = url.pathname.match(/^\/api\/rankings\/([a-z0-9-]+)$/);
    if (rankingMatch && request.method === 'GET') {
      return handleRanking(rankingMatch[1], env);
    }
    if (url.pathname.startsWith('/api/')) {
      return json({ error: 'not_found' }, 404);
    }
    return env.ASSETS.fetch(request);
  },
};
