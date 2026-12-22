/*
 * /api/ballot 單元測試（使用 Node 內建 node:test，零外部依賴）
 * 目的：在不寫入正式 D1 資料庫的前提下，驗證欄位檢核、HttpOnly Cookie 防重投與回執查詢邏輯。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_VOTING_CLOSES_AT,
  onRequestGet,
  onRequestPost,
  VALID_TRACK_IDS,
  VOTER_COOKIE_NAME
} from '../functions/api/ballot.js';

// 固定於開放投票期間內的測試時間點，確保測試在 2026/12/31 截止後仍可穩定重跑
const OPEN_NOW = new Date('2026-12-25T12:00:00+08:00');

function createMockD1() {
  const rowsByToken = new Map();
  return {
    prepare(sql) {
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          if (sql.includes('WHERE voter_token = ?')) {
            return rowsByToken.get(params[0]) || null;
          }
          return null;
        },
        async run() {
          if (sql.startsWith('INSERT INTO ballots')) {
            const [voterToken, choicesJson, t1, t2, t3, country, cfCountry, lang, createdAt] = params;
            if (rowsByToken.has(voterToken)) {
              throw new Error('UNIQUE constraint failed: ballots.voter_token');
            }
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

test('GET /api/ballot returns unsubmitted state and connectionCountry', async () => {
  const db = createMockD1();
  const req = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {}, 'TW');
  const res = await onRequestGet({ request: req, env: { DB: db }, now: OPEN_NOW });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const data = await res.json();
  assert.deepEqual(data, {
    ok: true,
    submitted: false,
    ballot: null,
    connectionCountry: 'TW',
    votingClosed: false,
    votingClosesAt: DEFAULT_VOTING_CLOSES_AT,
    serverNow: OPEN_NOW.toISOString()
  });
});

test('POST /api/ballot rejects invalid choices and country codes', async () => {
  const db = createMockD1();
  const cases = [
    { choices: ['5-minutos', 'idilio'], country: 'TW' },
    { choices: ['5-minutos', '5-minutos', 'idilio'], country: 'TW' },
    { choices: ['5-minutos', 'fake-track', 'idilio'], country: 'TW' },
    { choices: ['5-minutos', 'fantasia', 'idilio'], country: '' },
    { choices: ['5-minutos', 'fantasia', 'idilio'], country: '1!' }
  ];

  for (const payload of cases) {
    const req = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const res = await onRequestPost({ request: req, env: { DB: db }, now: OPEN_NOW });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.ok, false);
  }
});

test('POST /api/ballot records vote, sets HttpOnly cookie, blocks duplicate, and syncs GET', async () => {
  const db = createMockD1();
  const payload = {
    choices: ['5-minutos', 'fantasia', 'idilio'],
    country: 'TW',
    lang: 'zh'
  };

  // 第一次送出成功
  const post1 = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'TW');
  const res1 = await onRequestPost({ request: post1, env: { DB: db }, now: OPEN_NOW });
  assert.equal(res1.status, 201);

  const setCookie = res1.headers.get('Set-Cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  assert.ok(setCookie.includes(`${VOTER_COOKIE_NAME}=`));
  assert.ok(setCookie.includes('HttpOnly'));
  assert.ok(setCookie.includes('Secure'));
  assert.ok(setCookie.includes('SameSite=Lax'));

  const cookiePair = setCookie.split(';')[0];

  // 同 Cookie 再次送出應被 409 攔截
  const post2 = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookiePair
    },
    body: JSON.stringify(payload)
  }, 'TW');
  const res2 = await onRequestPost({ request: post2, env: { DB: db }, now: OPEN_NOW });
  assert.equal(res2.status, 409);
  const dupData = await res2.json();
  assert.equal(dupData.error, 'DUPLICATE_BALLOT');

  // 後續 GET 應帶回已投狀態與原本 3 首曲目
  const getAfter = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    headers: { Cookie: cookiePair }
  }, 'TW');
  const resGet = await onRequestGet({ request: getAfter, env: { DB: db }, now: OPEN_NOW });
  assert.equal(resGet.status, 200);
  const getData = await resGet.json();
  assert.equal(getData.submitted, true);
  assert.deepEqual(getData.ballot.choices, payload.choices);
  assert.equal(getData.ballot.country, 'TW');
});

test('VALID_TRACK_IDS stays in sync with public/tracks.json (50 tracks with verified media fields)', () => {
  const data = JSON.parse(readFileSync(new URL('../public/tracks.json', import.meta.url), 'utf8'));
  const tracks = data.tracks;
  assert.equal(tracks.length, 50);
  assert.equal(VALID_TRACK_IDS.size, tracks.length);

  // 確保編號 01~50 唯一連號、依發行月與日期升冪排列，且每首曲目皆具備前後端一致的 ID 與試聽資訊
  const catalogNos = new Set();
  for (let i = 0; i < tracks.length; i += 1) {
    const t = tracks[i];
    assert.ok(VALID_TRACK_IDS.has(t.id), `Missing track ID in VALID_TRACK_IDS: ${t.id}`);
    assert.equal(t.catalogNo, String(i + 1).padStart(2, '0'));
    assert.ok(!catalogNos.has(t.catalogNo));
    catalogNos.add(t.catalogNo);
    assert.match(String(t.releaseDate), /^2026-\d{2}-\d{2}$/, `Invalid releaseDate on ${t.id}`);
    if (i > 0) {
      const prev = tracks[i - 1];
      const ordered = prev.releaseDate < t.releaseDate
        || (prev.releaseDate === t.releaseDate && prev.id.localeCompare(t.id) < 0);
      assert.ok(
        ordered,
        `Tracks out of chronological order at index ${i}: ${prev.id} (${prev.releaseDate}) -> ${t.id} (${t.releaseDate})`
      );
    }
    if (t.spotifyId !== null) {
      assert.match(String(t.spotifyId), /^[A-Za-z0-9]{22}$/, `Invalid spotifyId on ${t.id}`);
    }
    assert.ok(t.cover, `Missing cover on ${t.id}`);
    assert.ok(t.previewUrl, `Missing previewUrl on ${t.id}`);
    assert.ok(t.youtubeId, `Missing youtubeId on ${t.id}`);
  }
});

test('POST /api/ballot accepts newly added 2026 Latin Grammy tracks', async () => {
  const db = createMockD1();
  const payload = {
    choices: ['nombre-y-apellido', 'realidad-es', 'invicto'],
    country: 'TW',
    lang: 'zh'
  };
  const req = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'TW');
  const res = await onRequestPost({ request: req, env: { DB: db } });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.deepEqual(data.ballot.choices, payload.choices);
});

test('POST /api/ballot accepts newly added 2026 new-releases blog tracks', async () => {
  const db = createMockD1();
  const payload = {
    choices: ['nada-que-me-pagan', 'pasion-mundial', 'besame-bonito-salsa-version'],
    country: 'TW',
    lang: 'zh'
  };
  const req = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'TW');
  const res = await onRequestPost({ request: req, env: { DB: db } });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.deepEqual(data.ballot.choices, payload.choices);
});

test('POST /api/ballot accepts newly added 2026 H2 & regional expansion tracks', async () => {
  const db = createMockD1();
  const payload = {
    choices: ['la-lucha', 'cepillo-y-pasta', 'oiga-mire-vea-guayacan'],
    country: 'TW',
    lang: 'zh'
  };
  const req = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'TW');
  const res = await onRequestPost({ request: req, env: { DB: db } });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.deepEqual(data.ballot.choices, payload.choices);
});
