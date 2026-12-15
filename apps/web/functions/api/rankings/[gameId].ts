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
 * GET /api/rankings/:gameId
 * 上位50件を返す。
 */
export const onRequestGet = async (context: {
  params: { gameId?: string };
  env: Env;
}): Promise<Response> => {
  if (!context.env.DATABASE_URL) {
    return json({ error: 'database_not_configured', entries: [] }, 503);
  }

  const gameId = context.params.gameId ?? '';
  if (!/^[a-z0-9-]{1,64}$/.test(gameId)) {
    return json({ error: 'invalid_game_id', entries: [] }, 400);
  }

  try {
    const sql = neon(context.env.DATABASE_URL);
    const rows = await sql`
      select
        u.nickname,
        s.score,
        s.max_combo,
        s.created_at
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
};
