const PIMPLE_TYPES = new Set([
  'blackhead',
  'whitehead',
  'pustule',
  'cystic',
  'dilated-pore',
]);
const RATINGS = new Set(['S', 'A', 'B', 'C', 'D']);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

function cleanName(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 24);
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return json({ error: 'D1 binding DB belum dikonfigurasi' }, 503);
  }

  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (origin && origin !== url.origin) {
    return json({ error: 'Origin tidak diizinkan' }, 403);
  }
  if (fetchSite && !['same-origin', 'none'].includes(fetchSite)) {
    return json({ error: 'Permintaan lintas situs ditolak' }, 403);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) {
      return json({ error: 'Payload terlalu besar' }, 413);
    }
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'JSON tidak valid' }, 400);
  }

  if (!body || typeof body !== 'object') {
    return json({ error: 'Payload tidak valid' }, 400);
  }

  const playerId = typeof body.playerId === 'string' ? body.playerId : '';
  const playerName = cleanName(body.playerName);
  const score = Number(body.score);
  const lengthMm = Number(body.lengthMm);
  const combo = Number(body.combo);
  const pimpleType = typeof body.pimpleType === 'string' ? body.pimpleType : '';
  const rating = typeof body.rating === 'string' ? body.rating : '';

  if (!/^[A-Za-z0-9-]{8,64}$/.test(playerId) || !playerName) {
    return json({ error: 'Identitas pemain tidak valid' }, 400);
  }
  if (!Number.isInteger(score) || score <= 0 || score > 1000000) {
    return json({ error: 'Skor tidak valid' }, 400);
  }
  if (!Number.isFinite(lengthMm) || lengthMm < 0 || lengthMm > 500) {
    return json({ error: 'Panjang tidak valid' }, 400);
  }
  if (!Number.isFinite(combo) || combo < 1 || combo > 5) {
    return json({ error: 'Combo tidak valid' }, 400);
  }
  if (!PIMPLE_TYPES.has(pimpleType) || !RATINGS.has(rating)) {
    return json({ error: 'Data ekstraksi tidak valid' }, 400);
  }

  try {
    await env.DB.prepare(
      `INSERT INTO leaderboard (
         player_id, player_name, score, length_mm, pimple_type, combo, rating, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(player_id) DO UPDATE SET
         player_name = excluded.player_name,
         score = excluded.score,
         length_mm = excluded.length_mm,
         pimple_type = excluded.pimple_type,
         combo = excluded.combo,
         rating = excluded.rating,
         updated_at = CURRENT_TIMESTAMP
       WHERE excluded.score > leaderboard.score`,
    ).bind(
      playerId,
      playerName,
      score,
      lengthMm,
      pimpleType,
      combo,
      rating,
    ).run();

    const best = await env.DB.prepare(
      'SELECT score FROM leaderboard WHERE player_id = ?',
    ).bind(playerId).first();

    return json({ ok: true, bestScore: best?.score ?? score });
  } catch {
    return json({ error: 'Skor gagal disimpan' }, 500);
  }
}
