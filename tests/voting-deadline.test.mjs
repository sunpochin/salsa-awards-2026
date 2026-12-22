/*
 * 投票截止時間鎖定測試（使用 Node 內建 node:test，零外部依賴）
 * 目的：驗證台灣時間 2026/12/31 23:59:59 截止邊界、後端 403 硬擋、已投回執保留、遺珠提名持續開放與前端契約。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_VOTING_CLOSES_AT,
  getVotingStatus,
  onRequestGet as getBallot,
  onRequestPost as postBallot
} from '../functions/api/ballot.js';
import { onRequestGet as getStats } from '../functions/api/stats.js';
import { onRequestPost as postNomination } from '../functions/api/nominations.js';

const ROOT = process.cwd();

function createBallotMockD1() {
  const rowsByToken = new Map();
  let insertCount = 0;

  return {
    getInsertCount() {
      return insertCount;
    },
    prepare(sql) {
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          if (sql.includes('COUNT(*) AS total_ballots')) {
            return { total_ballots: rowsByToken.size };
          }
          if (sql.includes('WHERE voter_token = ?')) {
            return rowsByToken.get(params[0]) || null;
          }
          return null;
        },
        async all() {
          return { results: [] };
        },
        async run() {
          if (sql.startsWith('INSERT INTO ballots')) {
            insertCount += 1;
            const [voterToken, choicesJson, t1, t2, t3, country, cfCountry, lang, createdAt] = params;
            rowsByToken.set(voterToken, {
              id: rowsByToken.size + 1,
              voter_token: voterToken,
              choices_json: choicesJson,
              track_1: t1,
              track_2: t2,
              track_3: t3,
              country,
              cf_country: cfCountry,
              lang,
              created_at: createdAt
            });
          }
          return { success: true };
        }
      };
    }
  };
}

function createNominationsMockD1() {
  const nominations = [];
  const supporters = new Set();

  return {
    prepare(sql) {
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          if (sql.includes('FROM nominations WHERE nomination_key = ?')) {
            return nominations.find((n) => n.nomination_key === params[0]) || null;
          }
          if (sql.includes('SELECT COUNT(*) AS cnt FROM nominations WHERE voter_token = ?')) {
            return { cnt: nominations.filter((n) => n.voter_token === params[0]).length };
          }
          return null;
        },
        async all() {
          return { results: [] };
        },
        async run() {
          if (sql.startsWith('INSERT INTO nominations')) {
            const id = nominations.length + 1;
            nominations.push({ id, nomination_key: params[0], voter_token: params[12], support_count: 1 });
            return { success: true, meta: { last_row_id: id } };
          }
          if (sql.startsWith('INSERT INTO nomination_supporters')) {
            supporters.add(`${params[0]}::${params[1]}`);
            return { success: true };
          }
          return { success: true };
        }
      };
    }
  };
}

function makeCfRequest(url, options = {}, cfCountry = 'TW') {
  const req = new Request(url, options);
  Object.defineProperty(req, 'cf', { value: { country: cfCountry } });
  return req;
}

test('getVotingStatus enforces 2026-12-31 23:59:59 UTC+8 boundary and env override fallback', () => {
  assert.equal(DEFAULT_VOTING_CLOSES_AT, '2027-01-01T00:00:00+08:00');

  const lastSecondOpen = getVotingStatus({}, new Date('2026-12-31T23:59:59+08:00'));
  assert.equal(lastSecondOpen.votingClosed, false);
  assert.equal(lastSecondOpen.votingClosesAt, '2027-01-01T00:00:00+08:00');

  const exactMidnightClosed = getVotingStatus({}, new Date('2027-01-01T00:00:00+08:00'));
  assert.equal(exactMidnightClosed.votingClosed, true);

  const customOverride = getVotingStatus(
    { VOTING_CLOSES_AT: '2027-01-05T00:00:00+08:00' },
    new Date('2027-01-02T12:00:00+08:00')
  );
  assert.equal(customOverride.votingClosed, false);
  assert.equal(customOverride.votingClosesAt, '2027-01-05T00:00:00+08:00');

  const invalidEnvFallback = getVotingStatus(
    { VOTING_CLOSES_AT: 'not-a-valid-date' },
    new Date('2027-01-01T00:00:00+08:00')
  );
  assert.equal(invalidEnvFallback.votingClosed, true);
  assert.equal(invalidEnvFallback.votingClosesAt, DEFAULT_VOTING_CLOSES_AT);
});

test('POST /api/ballot allows 23:59:59 UTC+8, rejects 00:00:00 with 403 VOTING_CLOSED, and GET preserves receipt', async () => {
  const db = createBallotMockD1();
  const payload = {
    choices: ['5-minutos', 'fantasia', 'idilio'],
    country: 'TW',
    lang: 'zh'
  };

  // 截止前一秒仍可成功送出
  const openReq = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const openRes = await postBallot({
    request: openReq,
    env: { DB: db },
    now: new Date('2026-12-31T23:59:59+08:00')
  });
  assert.equal(openRes.status, 201);
  const cookiePair = openRes.headers.get('Set-Cookie').split(';')[0];
  assert.equal(db.getInsertCount(), 1);

  // 跨入 2027/01/01 00:00:00 UTC+8 後立即回傳 403 VOTING_CLOSED 且不寫入 D1
  const closedReq = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const closedRes = await postBallot({
    request: closedReq,
    env: { DB: db },
    now: new Date('2027-01-01T00:00:00+08:00')
  });
  assert.equal(closedRes.status, 403);
  const closedData = await closedRes.json();
  assert.equal(closedData.ok, false);
  assert.equal(closedData.error, 'VOTING_CLOSED');
  assert.equal(closedData.votingClosed, true);
  assert.equal(db.getInsertCount(), 1);

  // 已投票者於截止後查詢 GET /api/ballot 仍保留已投回執，同時得知投票已截止
  const receiptReq = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    headers: { Cookie: cookiePair }
  });
  const receiptRes = await getBallot({
    request: receiptReq,
    env: { DB: db },
    now: new Date('2027-01-01T00:00:00+08:00')
  });
  assert.equal(receiptRes.status, 200);
  const receiptData = await receiptRes.json();
  assert.equal(receiptData.votingClosed, true);
  assert.equal(receiptData.submitted, true);
  assert.deepEqual(receiptData.ballot.choices, payload.choices);
});

test('GET /api/stats reports votingClosed accurately before and after cutoff', async () => {
  const db = createBallotMockD1();

  const openStatsRes = await getStats({
    env: { DB: db },
    now: new Date('2026-12-31T23:59:59+08:00')
  });
  assert.equal(openStatsRes.status, 200);
  const openStats = await openStatsRes.json();
  assert.equal(openStats.votingClosed, false);
  assert.equal(openStats.votingClosesAt, DEFAULT_VOTING_CLOSES_AT);

  const closedStatsRes = await getStats({
    env: { DB: db },
    now: new Date('2027-01-01T00:00:00+08:00')
  });
  assert.equal(closedStatsRes.status, 200);
  const closedStats = await closedStatsRes.json();
  assert.equal(closedStats.votingClosed, true);
});

test('POST /api/nominations remains open even after voting deadline has passed', async () => {
  const db = createNominationsMockD1();
  const req = makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'After Midnight Timba',
      artist: 'Orquesta Nueva 2026',
      releaseYear: 2026,
      style: 'timba'
    })
  });

  // 即使 VOTING_CLOSES_AT 已過期，遺珠提名池依然保持開放
  const res = await postNomination({
    request: req,
    env: { DB: db, VOTING_CLOSES_AT: '2020-01-01T00:00:00+08:00' }
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.nomination.supportCount, 1);
});

test('Frontend deadline config and Scheme A closed UI contracts exist across public assets', () => {
  const configJs = fs.readFileSync(path.join(ROOT, 'public/config.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  const resultsJs = fs.readFileSync(path.join(ROOT, 'public/results.js'), 'utf8');

  assert.match(configJs, /votingClosesAt:\s*'2027-01-01T00:00:00\+08:00'/);
  assert.ok(indexHtml.includes('id="closed-banner"'), 'Expected #closed-banner in public/index.html');
  assert.ok(indexHtml.includes('id="crate-dock"'), 'Expected #crate-dock in public/index.html');
  assert.match(appJs, /VOTING_CLOSED/);
  assert.match(appJs, /previewClosed/);
  assert.match(appJs, /already?.*closedBanner|closedBanner:/);
  assert.match(resultsJs, /closedBadge/);
  assert.match(resultsJs, /is-closed/);
});
