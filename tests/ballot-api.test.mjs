/*
 * /api/ballot 單元測試（使用 Node 內建 node:test，零外部依賴）
 * 目的：在不寫入正式 D1 資料庫的前提下，驗證欄位檢核、HttpOnly Cookie 防重投與回執查詢邏輯。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost, VOTER_COOKIE_NAME } from '../functions/api/ballot.js';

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
  const res = await onRequestGet({ request: req, env: { DB: db } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const data = await res.json();
  assert.deepEqual(data, {
    ok: true,
    submitted: false,
    ballot: null,
    connectionCountry: 'TW'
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
    const res = await onRequestPost({ request: req, env: { DB: db } });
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
  const res1 = await onRequestPost({ request: post1, env: { DB: db } });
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
  const res2 = await onRequestPost({ request: post2, env: { DB: db } });
  assert.equal(res2.status, 409);
  const dupData = await res2.json();
  assert.equal(dupData.error, 'DUPLICATE_BALLOT');

  // 後續 GET 應帶回已投狀態與原本 3 首曲目
  const getAfter = makeCfRequest('https://salsa-awards-2026.pages.dev/api/ballot', {
    headers: { Cookie: cookiePair }
  }, 'TW');
  const resGet = await onRequestGet({ request: getAfter, env: { DB: db } });
  assert.equal(resGet.status, 200);
  const getData = await resGet.json();
  assert.equal(getData.submitted, true);
  assert.deepEqual(getData.ballot.choices, payload.choices);
  assert.equal(getData.ballot.country, 'TW');
});
