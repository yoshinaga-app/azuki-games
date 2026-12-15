import { neon } from '@neondatabase/serverless';

interface Env {
  DATABASE_URL?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

/**
 * POST /api/scores
 * body: { gameId, anonymousId, nickname?, score, maxCombo?, metadata? }
 */
export const onRequestPost = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  if (!context.env.DATABASE_URL) {
    return json({ error: 'database_not_configured' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = (await context.request.json()) as Record<string, unknown>;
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
  if (
    typeof maxCombo !== 'number' ||
    !Number.isInteger(maxCombo) ||
    maxCombo < 0 ||
    maxCombo > 100_000
  ) {
    return json({ error: 'invalid_max_combo' }, 400);
  }

  try {
    const sql = neon(context.env.DATABASE_URL);

    const games = await sql`select id from games where id = ${gameId} and is_published = true`;
    if (games.length === 0) {
      return json({ error: 'game_not_found' }, 404);
    }

    const users = await sql`
      insert into users (anonymous_id, nickname)
      values (${anonymousId}, ${nickname})
      on conflict (anonymous_id) do update
        set nickname = excluded.nickname, updated_at = now()
      returning id
    `;
    const userId = users[0].id as string;

    const inserted = await sql`
      insert into scores (user_id, game_id, score, max_combo, metadata)
      values (${userId}, ${gameId}, ${score}, ${maxCombo}, ${JSON.stringify(metadata)}::jsonb)
      returning id, created_at
    `;

    return json(
      { ok: true, id: inserted[0].id, createdAt: inserted[0].created_at },
      201,
    );
  } catch (error) {
    console.error('Failed to save score', error);
    return json({ error: 'internal_error' }, 500);
  }
};
