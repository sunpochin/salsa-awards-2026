/*
 * /api/nominations 單元測試（Node 內建 node:test，使用記憶體 mock D1）
 * 目的：驗證遺珠提名欄位檢核、官方 32 首防重複、連結 SSRF 防護、跨瀏覽器合併附議與次數限制。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  OFFICIAL_TRACK_REFS,
  onRequestGet,
  onRequestPost,
  parseMusicUrl,
  resolveMusicMetadata
} from '../functions/api/nominations.js';
import { VOTER_COOKIE_NAME } from '../functions/api/ballot.js';

function createMockNominationsDB() {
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
          if (sql.includes('FROM nominations WHERE id = ?')) {
            const found = nominations.find((n) => n.id === Number(params[0]));
            return found ? { ...found } : null;
          }
          if (sql.includes('FROM nominations WHERE nomination_key = ?')) {
            const found = nominations.find((n) => n.nomination_key === params[0]);
            return found ? { ...found } : null;
          }
          if (sql.includes('SELECT COUNT(*) AS cnt FROM nominations WHERE voter_token = ?')) {
            const cnt = nominations.filter((n) => n.voter_token === params[0]).length;
            return { cnt };
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM nominations') && sql.includes("status != 'rejected'")) {
            const results = nominations
              .filter((n) => n.status !== 'rejected')
              .sort((a, b) => b.support_count - a.support_count || b.created_at.localeCompare(a.created_at))
              .slice(0, 50)
              .map((n) => ({ ...n }));
            return { results };
          }
          if (sql.includes('FROM nomination_supporters WHERE voter_token = ?')) {
            const token = params[0];
            const results = [];
            for (const key of supporters) {
              const [nid, tok] = key.split('::');
              if (tok === token) results.push({ nomination_id: Number(nid) });
            }
            return { results };
          }
          return { results: [] };
        },
        async run() {
          if (sql.startsWith('INSERT INTO nominations')) {
            const [
              nomination_key,
              title,
              artist,
              release_year,
              style,
              source_url,
              spotify_id,
              youtube_id,
              note,
              nominator_name,
              country,
              cf_country,
              voter_token,
              created_at,
              updated_at
            ] = params;
            if (nominations.some((n) => n.nomination_key === nomination_key)) {
              throw new Error('UNIQUE constraint failed: nominations.nomination_key');
            }
            const id = nominations.length + 1;
            nominations.push({
              id,
              nomination_key,
              title,
              artist,
              release_year,
              style,
              source_url,
              spotify_id,
              youtube_id,
              note,
              nominator_name,
              country,
              cf_country,
              voter_token,
              support_count: 1,
              status: 'pending',
              created_at,
              updated_at
            });
            return { success: true, meta: { last_row_id: id } };
          }
          if (sql.startsWith('INSERT INTO nomination_supporters')) {
            const [nominationId, voterToken] = params;
            const key = `${nominationId}::${voterToken}`;
            if (supporters.has(key)) {
              throw new Error('UNIQUE constraint failed: nomination_supporters');
            }
            supporters.add(key);
            return { success: true };
          }
          if (sql.startsWith('UPDATE nominations SET support_count = support_count + 1')) {
            const [updatedAt, id] = params;
            const row = nominations.find((n) => n.id === Number(id));
            if (row) {
              row.support_count += 1;
              row.updated_at = updatedAt;
            }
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

test('OFFICIAL_TRACK_REFS stays in sync with public/tracks.json', () => {
  const data = JSON.parse(readFileSync(new URL('../public/tracks.json', import.meta.url), 'utf8'));
  assert.equal(OFFICIAL_TRACK_REFS.length, data.tracks.length);
  for (let i = 0; i < data.tracks.length; i += 1) {
    assert.equal(OFFICIAL_TRACK_REFS[i].id, data.tracks[i].id);
    assert.equal(OFFICIAL_TRACK_REFS[i].spotifyId, data.tracks[i].spotifyId);
    assert.equal(OFFICIAL_TRACK_REFS[i].youtubeId, data.tracks[i].youtubeId);
  }
});

test('parseMusicUrl extracts Spotify/YouTube IDs and rejects dangerous protocols', () => {
  const sp = parseMusicUrl('https://open.spotify.com/intl-es/track/5lG4taz1TiWRzGgiMIwJaL?si=abc');
  assert.equal(sp.valid, true);
  assert.equal(sp.provider, 'spotify');
  assert.equal(sp.spotifyId, '5lG4taz1TiWRzGgiMIwJaL');
  assert.equal(sp.canonicalUrl, 'https://open.spotify.com/track/5lG4taz1TiWRzGgiMIwJaL');

  const yt = parseMusicUrl('https://youtu.be/hr3BLzoI1F8?t=30');
  assert.equal(yt.valid, true);
  assert.equal(yt.provider, 'youtube');
  assert.equal(yt.youtubeId, 'hr3BLzoI1F8');
  assert.equal(yt.canonicalUrl, 'https://www.youtube.com/watch?v=hr3BLzoI1F8');

  assert.equal(parseMusicUrl('javascript:alert(1)').valid, false);
  assert.equal(parseMusicUrl('http://example.com/track').valid, false);
});

test('resolveMusicMetadata reconstructs safe oEmbed URLs without SSRF', async () => {
  let calledUrl = '';
  const mockFetch = async (url) => {
    calledUrl = url;
    return new Response(
      JSON.stringify({
        title: 'La Excelencia - La Lucha (Official Audio)',
        author_name: 'La Excelencia',
        thumbnail_url: 'https://i.ytimg.com/vi/abc123def45/hqdefault.jpg'
      }),
      { status: 200 }
    );
  };

  const res = await resolveMusicMetadata('https://www.youtube.com/watch?v=abc123def45&evil=1', mockFetch);
  assert.equal(res.ok, true);
  assert.ok(calledUrl.startsWith('https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3Dabc123def45'));
  assert.equal(res.artist, 'La Excelencia');
  assert.equal(res.title, 'La Lucha');
});

test('POST /api/nominations validates input, blocks official tracks, creates & merges nominations cleanly', async () => {
  const db = createMockNominationsDB();

  // 1. 擋掉非 2026 年份與惡意 URL
  const badYear = await onRequestPost({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Old Hit', artist: 'Artist', releaseYear: 2024 })
    }),
    env: { DB: db }
  });
  assert.equal(badYear.status, 400);

  const badUrl = await onRequestPost({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Song', artist: 'Artist', releaseYear: 2026, sourceUrl: 'javascript:alert(1)' })
    }),
    env: { DB: db }
  });
  assert.equal(badUrl.status, 400);

  // 2. 擋掉已在正式 50 首名單內的曲目（含擴編新曲）
  const alreadyOfficial = await onRequestPost({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '5 Minutos',
        artist: 'Luis Figueroa',
        releaseYear: 2026,
        sourceUrl: 'https://open.spotify.com/track/5lG4taz1TiWRzGgiMIwJaL'
      })
    }),
    env: { DB: db }
  });
  assert.equal(alreadyOfficial.status, 409);
  assert.equal((await alreadyOfficial.json()).error, 'ALREADY_IN_BALLOT');

  const alreadyExpanded = await onRequestPost({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'La Lucha',
        artist: 'La Excelencia',
        releaseYear: 2026,
        sourceUrl: 'https://www.youtube.com/watch?v=rJgktqc5hW4'
      })
    }),
    env: { DB: db }
  });
  assert.equal(alreadyExpanded.status, 409);
  assert.equal((await alreadyExpanded.json()).error, 'ALREADY_IN_BALLOT');

  // 3. 瀏覽器 A 成功提名新遺珠
  const createRes = await onRequestPost({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Fantasía Urbana',
        artist: 'Orquesta Nueva',
        releaseYear: 2026,
        style: 'dura',
        sourceUrl: 'https://music.youtube.com/watch?v=xYz987AbC12',
        note: '2026 下半年超炸遺珠！',
        nominatorName: 'Taipei Salsero',
        country: 'TW'
      })
    }, 'TW'),
    env: { DB: db }
  });
  assert.equal(createRes.status, 201);
  const cookieA = createRes.headers.get('Set-Cookie').split(';')[0];
  assert.ok(cookieA.startsWith(`${VOTER_COOKIE_NAME}=`));
  const createdJson = await createRes.json();
  assert.equal(createdJson.nomination.supportCount, 1);

  // 4. 瀏覽器 A 再次對同首歌提名或按 +1 應回傳 409 ALREADY_SUPPORTED
  const dupSupportA = await onRequestPost({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ action: 'support', nominationId: createdJson.nomination.id })
    }),
    env: { DB: db }
  });
  assert.equal(dupSupportA.status, 409);

  // 5. 瀏覽器 B 送出相同 YouTube 連結應自動合併 +1
  const mergeB = await onRequestPost({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Fantasía Urbana',
        artist: 'Orquesta Nueva',
        releaseYear: 2026,
        sourceUrl: 'https://youtu.be/xYz987AbC12'
      })
    }, 'JP'),
    env: { DB: db }
  });
  assert.equal(mergeB.status, 200);
  const mergeJson = await mergeB.json();
  assert.equal(mergeJson.merged, true);
  assert.equal(mergeJson.nomination.supportCount, 2);

  // 6. GET /api/nominations 應不外洩 voter_token 或 cf_country 且包含 supportedByMe
  const getRes = await onRequestGet({
    request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
      headers: { Cookie: cookieA }
    }),
    env: { DB: db }
  });
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('Cache-Control'), 'no-store');
  const listData = await getRes.json();
  assert.equal(listData.nominations.length, 1);
  assert.equal(listData.nominations[0].supportCount, 2);
  assert.equal(listData.nominations[0].supportedByMe, true);
  assert.equal(listData.nominations[0].voter_token, undefined);
  assert.equal(listData.nominations[0].cf_country, undefined);
});

test('POST /api/nominations enforces per-browser max 5 new nominations', async () => {
  const db = createMockNominationsDB();
  let cookie = '';

  for (let i = 1; i <= 6; i += 1) {
    const res = await onRequestPost({
      request: makeCfRequest('https://salsa-awards-2026.pages.dev/api/nominations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cookie ? { Cookie: cookie } : {})
        },
        body: JSON.stringify({
          title: `Test Track ${i}`,
          artist: `Test Artist ${i}`,
          releaseYear: 2026
        })
      }),
      env: { DB: db }
    });

    if (i <= 5) {
      assert.equal(res.status, 201);
      if (!cookie) cookie = res.headers.get('Set-Cookie').split(';')[0];
    } else {
      assert.equal(res.status, 429);
      assert.equal((await res.json()).error, 'RATE_LIMITED');
    }
  }
});
