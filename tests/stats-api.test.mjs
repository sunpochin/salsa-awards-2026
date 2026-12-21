/*
 * /api/stats 單元測試（使用 Node 內建 node:test，零外部依賴）
 * 目的：驗證公開即時戰況端點的聚合計算（總票數、曲目得票、地區分布、每日節奏）、合法名單過濾，以及隱私欄位零外洩。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet } from '../functions/api/stats.js';

function createAggregateMockD1(rows = []) {
  return {
    prepare(sql) {
      return {
        async first() {
          if (sql.includes('COUNT(*) AS total_ballots')) {
            return { total_ballots: rows.length };
          }
          return null;
        },
        async all() {
          if (sql.includes('UNION ALL SELECT track_2')) {
            const counts = new Map();
            for (const row of rows) {
              for (const id of [row.track_1, row.track_2, row.track_3]) {
                counts.set(id, (counts.get(id) || 0) + 1);
              }
            }
            const results = Array.from(counts.entries())
              .map(([track_id, votes]) => ({ track_id, votes }))
              .sort((a, b) => b.votes - a.votes || a.track_id.localeCompare(b.track_id));
            return { results };
          }

          if (sql.includes('GROUP BY country')) {
            const counts = new Map();
            for (const row of rows) {
              counts.set(row.country, (counts.get(row.country) || 0) + 1);
            }
            const results = Array.from(counts.entries())
              .map(([country, ballots]) => ({ country, ballots }))
              .sort((a, b) => b.ballots - a.ballots || a.country.localeCompare(b.country));
            return { results };
          }

          if (sql.includes('substr(created_at, 1, 10)')) {
            const counts = new Map();
            for (const row of rows) {
              const day = row.created_at.slice(0, 10);
              counts.set(day, (counts.get(day) || 0) + 1);
            }
            const results = Array.from(counts.entries())
              .map(([day, ballots]) => ({ day, ballots }))
              .sort((a, b) => a.day.localeCompare(b.day));
            return { results };
          }

          return { results: [] };
        }
      };
    }
  };
}

test('GET /api/stats returns 500 DB_NOT_BOUND when DB binding is missing', async () => {
  const res = await onRequestGet({ env: {} });
  assert.equal(res.status, 500);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const data = await res.json();
  assert.deepEqual(data, { ok: false, error: 'DB_NOT_BOUND' });
});

test('GET /api/stats handles empty ballots table cleanly', async () => {
  const db = createAggregateMockD1([]);
  const res = await onRequestGet({ env: { DB: db } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.totalBallots, 0);
  assert.equal(data.totalVotes, 0);
  assert.equal(data.regionCount, 0);
  assert.deepEqual(data.tracks, []);
  assert.deepEqual(data.countries, []);
  assert.deepEqual(data.daily, []);
  assert.ok(typeof data.updatedAt === 'string' && data.updatedAt.length > 0);
});

test('GET /api/stats aggregates tracks, countries, daily counts without leaking voter tokens or cf_country', async () => {
  const db = createAggregateMockD1([
    {
      voter_token: 'secret-token-1',
      track_1: '5-minutos',
      track_2: 'idilio',
      track_3: 'azucar',
      country: 'TW',
      cf_country: 'TW',
      created_at: '2026-12-22T01:00:00.000Z'
    },
    {
      voter_token: 'secret-token-2',
      track_1: '5-minutos',
      track_2: 'nombre-y-apellido',
      track_3: 'unknown-legacy-id',
      country: 'JP',
      cf_country: 'US',
      created_at: '2026-12-22T03:00:00.000Z'
    },
    {
      voter_token: 'secret-token-3',
      track_1: 'idilio',
      track_2: 'realidad-es',
      track_3: 'invicto',
      country: 'TW',
      cf_country: 'TW',
      created_at: '2026-12-23T05:00:00.000Z'
    }
  ]);

  const res = await onRequestGet({ env: { DB: db } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const rawText = await res.text();
  const data = JSON.parse(rawText);

  assert.equal(data.ok, true);
  assert.equal(data.totalBallots, 3);
  // 排除 unknown-legacy-id 後，有效累計曲次應為 8
  assert.equal(data.totalVotes, 8);
  assert.equal(data.regionCount, 2);

  assert.deepEqual(data.tracks, [
    { id: '5-minutos', votes: 2 },
    { id: 'idilio', votes: 2 },
    { id: 'azucar', votes: 1 },
    { id: 'invicto', votes: 1 },
    { id: 'nombre-y-apellido', votes: 1 },
    { id: 'realidad-es', votes: 1 }
  ]);
  assert.deepEqual(data.countries, [
    { code: 'TW', ballots: 2 },
    { code: 'JP', ballots: 1 }
  ]);
  assert.deepEqual(data.daily, [
    { date: '2026-12-22', ballots: 2 },
    { date: '2026-12-23', ballots: 1 }
  ]);

  // 嚴格確保不外洩任何投票者個資或內部 token
  assert.ok(!rawText.includes('secret-token'));
  assert.ok(!rawText.includes('voter_token'));
  assert.ok(!rawText.includes('cf_country'));
});
