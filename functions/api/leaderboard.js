function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return json({ error: 'D1 binding DB belum dikonfigurasi' }, 503);
  }

  const rawLimit = Number(new URL(request.url).searchParams.get('limit') ?? 10);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(25, Math.max(1, Math.trunc(rawLimit)))
    : 10;

  try {
    const result = await env.DB.prepare(
      `SELECT
         player_name AS playerName,
         MAX(score) AS score,
         length_mm AS lengthMm,
         combo,
         rating,
         updated_at AS updatedAt
       FROM leaderboard
       GROUP BY player_id
       ORDER BY score DESC, updated_at ASC
       LIMIT ?`,
    ).bind(limit).all();

    return json(
      { entries: result.results ?? [] },
      200,
      { 'Cache-Control': 'no-store' },
    );
  } catch {
    return json({ error: 'Leaderboard tidak tersedia' }, 500);
  }
}
