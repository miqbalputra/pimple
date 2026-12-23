import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:8788';
const playerId = randomUUID();
const secondPlayerId = randomUUID();
const suffix = randomUUID().slice(0, 6);
const firstName = `P<b>${suffix}</b>`;
const secondName = `Player Two ${suffix}`;
const baseScore = 800000 + Math.floor(Math.random() * 100000);

async function getLeaderboard(limit = 10) {
  const response = await fetch(`${baseUrl}/api/leaderboard?limit=${limit}`, {
    cache: 'no-store',
  });
  assert.equal(response.status, 200);
  return response.json();
}

async function postScore(payload, origin = baseUrl) {
  return fetch(`${baseUrl}/api/scores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: origin,
      'Sec-Fetch-Site': origin === baseUrl ? 'same-origin' : 'cross-site',
    },
    body: JSON.stringify(payload),
  });
}

function scorePayload(score, id = playerId) {
  return {
    playerId: id,
    playerName: id === playerId ? firstName : secondName,
    score,
    lengthMm: 42.5,
    pimpleType: 'cystic',
    combo: 3.5,
    rating: 'A',
  };
}

const initial = await getLeaderboard();
assert.ok(Array.isArray(initial.entries));

let response = await postScore(scorePayload(baseScore));
assert.equal(response.status, 200);
assert.equal((await response.json()).bestScore, baseScore);

response = await postScore(scorePayload(baseScore - 50));
assert.equal(response.status, 200);
assert.equal((await response.json()).bestScore, baseScore);

response = await postScore(scorePayload(baseScore + 50));
assert.equal(response.status, 200);
assert.equal((await response.json()).bestScore, baseScore + 50);

response = await postScore(scorePayload(baseScore + 100, secondPlayerId));
assert.equal(response.status, 200);

const leaderboard = await getLeaderboard(25);
const firstIndex = leaderboard.entries.findIndex((entry) => entry.playerName === firstName);
const secondIndex = leaderboard.entries.findIndex((entry) => entry.playerName === secondName);
assert.ok(firstIndex >= 0);
assert.ok(secondIndex >= 0);
assert.ok(secondIndex < firstIndex);
assert.equal(leaderboard.entries[firstIndex].score, baseScore + 50);
assert.equal(leaderboard.entries[firstIndex].lengthMm, 42.5);
assert.equal(leaderboard.entries[secondIndex].score, baseScore + 100);

const limited = await getLeaderboard(1);
assert.equal(limited.entries.length, 1);

response = await postScore(scorePayload(-1));
assert.equal(response.status, 400);

response = await postScore({ ...scorePayload(500), pimpleType: 'unknown' });
assert.equal(response.status, 400);

response = await postScore(scorePayload(500), 'https://evil.example');
assert.equal(response.status, 403);

response = await fetch(`${baseUrl}/api/scores`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{invalid',
});
assert.equal(response.status, 400);

console.log('Pages + D1 API smoke test passed');
