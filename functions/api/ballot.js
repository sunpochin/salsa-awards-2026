/*
 * Cloudflare Pages Functions — /api/ballot
 * 關鍵設計決策：
 * 1. 使用 HttpOnly + SameSite=Lax Cookie (sma2026_voter) 搭配 D1 UNIQUE(voter_token)，
 *    讓使用者無須登入也能維持「每支瀏覽器限投一票」。
 * 2. 嚴格在伺服器端驗證 3 首曲目皆存在於合法名單且不重複，防止直接打 API 灌票或寫入無效 ID。
 * 3. 一律回傳 Cache-Control: no-store，避免 CDN 快取某位投票者的個人已投回執。
 * 4. 透過 Cloudflare 邊緣屬性 request.cf.country 記錄連線地區，並回傳給前端透明顯示。
 */

export const VOTER_COOKIE_NAME = 'sma2026_voter';
// 投票截止於台灣時間 2026/12/31 23:59:59，因此以 2027-01-01T00:00:00+08:00 作為「>= 即截止」臨界點，避免 23:59:59 毫秒縫隙
export const DEFAULT_VOTING_CLOSES_AT = '2027-01-01T00:00:00+08:00';

// 保留原本 20 首、Latin Grammy 4 首、站內新曲樂評 8 首與 2026 下半年／區域舞圈擴編 18 首（共 50 首），確保既有 D1 選票回執仍可正常對應
export const VALID_TRACK_IDS = new Set([
  '5-minutos',
  'aqui-se-baila-de-to',
  'arquitectura-salsa-version',
  'azucar',
  'besame-bonito-salsa-version',
  'borracho',
  'cambiare',
  'cepillo-y-pasta',
  'charangueando-con-la-orquesta-fuego',
  'como-en-el-idilio',
  'cronica-de-un-viejo-amor',
  'de-cali-pegao',
  'demasiado-fuerte',
  'elegia-para-un-corazon',
  'escucha-este-son-montuno',
  'everybody-wants-salsa',
  'fantasia',
  'gitana',
  'goza-mi-ritmo',
  'idilio',
  'invicto',
  'la-lucha',
  'la-piragua',
  'la-reina-del-tambor',
  'latino',
  'llego-la-puertorriquena',
  'mambo-zambo',
  'me-quede',
  'mi-buen-amor',
  'mi-melao',
  'mia-salsa-version',
  'moonlit-caribbean-night',
  'nada-que-me-pagan',
  'no-es-tarde-pal-son',
  'noche-de-amor',
  'nombre-y-apellido',
  'oiga-mire-vea-guayacan',
  'pasion-mundial',
  'periodico-de-ayer',
  'que-le-digo-al-amor',
  'quien',
  'quiero-parranda',
  'realidad-es',
  'sincronia',
  'son-go',
  'sonerito-guarachero',
  'te-voy-a-dar-candela',
  'toki-no-nagare-ni-mi-o-makase',
  'un-consejo',
  'yo-te-sigo'
]);

export function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

export function buildVoterCookieHeader(token, requestUrl) {
  let isHttps = true;
  try {
    isHttps = new URL(requestUrl).protocol === 'https:';
  } catch (_) {
    isHttps = true;
  }
  const parts = [
    `${VOTER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'Max-Age=31536000',
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function getConnectionCountry(request) {
  const raw = request && request.cf && request.cf.country;
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1') return null;
  return code;
}

// 統一由伺服器時間判定投票視窗是否已截止，防止前端時鐘誤差或直接呼叫 API 繞過
export function getVotingStatus(env = {}, now = new Date()) {
  const envCutoff = env && typeof env.VOTING_CLOSES_AT === 'string' ? env.VOTING_CLOSES_AT.trim() : '';
  const parsedEnvMs = envCutoff ? Date.parse(envCutoff) : NaN;
  const effectiveClosesAt = Number.isFinite(parsedEnvMs) ? envCutoff : DEFAULT_VOTING_CLOSES_AT;
  const closesAtMs = Number.isFinite(parsedEnvMs) ? parsedEnvMs : Date.parse(DEFAULT_VOTING_CLOSES_AT);

  let nowMs;
  if (now instanceof Date) {
    nowMs = now.getTime();
  } else if (typeof now === 'number') {
    nowMs = now;
  } else if (typeof now === 'string') {
    nowMs = Date.parse(now);
  } else {
    nowMs = Date.now();
  }
  if (!Number.isFinite(nowMs)) {
    nowMs = Date.now();
  }

  return {
    votingClosed: nowMs >= closesAtMs,
    votingClosesAt: effectiveClosesAt,
    serverNow: new Date(nowMs).toISOString()
  };
}

export async function onRequestGet({ request, env, now }) {
  const connectionCountry = getConnectionCountry(request);
  const cookies = parseCookies(request.headers.get('Cookie'));
  const voterToken = cookies[VOTER_COOKIE_NAME] || '';
  const votingStatus = getVotingStatus(env, now);

  if (!env || !env.DB) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND' }, 500);
  }

  if (!voterToken) {
    return jsonResponse({
      ok: true,
      submitted: false,
      ballot: null,
      connectionCountry,
      ...votingStatus
    });
  }

  try {
    const row = await env.DB
      .prepare('SELECT track_1, track_2, track_3, country, created_at FROM ballots WHERE voter_token = ? LIMIT 1')
      .bind(voterToken)
      .first();

    if (!row) {
      return jsonResponse({
        ok: true,
        submitted: false,
        ballot: null,
        connectionCountry,
        ...votingStatus
      });
    }

    return jsonResponse({
      ok: true,
      submitted: true,
      ballot: {
        choices: [row.track_1, row.track_2, row.track_3],
        country: row.country,
        submittedAt: row.created_at
      },
      connectionCountry,
      ...votingStatus
    });
  } catch (_) {
    return jsonResponse({ ok: false, error: 'SERVER_ERROR' }, 500);
  }
}

export async function onRequestPost({ request, env, now }) {
  if (!env || !env.DB) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND' }, 500);
  }

  const votingStatus = getVotingStatus(env, now);
  if (votingStatus.votingClosed) {
    return jsonResponse({ ok: false, error: 'VOTING_CLOSED', ...votingStatus }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const rawChoices = Array.isArray(body && body.choices) ? body.choices : [];
  const normalizedChoices = rawChoices.map((id) => String(id || '').trim());
  const uniqueChoices = Array.from(new Set(normalizedChoices));

  if (
    rawChoices.length !== 3 ||
    uniqueChoices.length !== 3 ||
    uniqueChoices.some((id) => !VALID_TRACK_IDS.has(id))
  ) {
    return jsonResponse({ ok: false, error: 'INVALID_CHOICES' }, 400);
  }

  const country = String((body && body.country) || '').trim().toUpperCase();
  if (!/^[A-Z]{2,8}$/.test(country)) {
    return jsonResponse({ ok: false, error: 'INVALID_COUNTRY' }, 400);
  }

  const rawLang = String((body && body.lang) || 'zh').trim().toLowerCase();
  const lang = rawLang === 'en' ? 'en' : 'zh';
  const cfCountry = getConnectionCountry(request);

  const cookies = parseCookies(request.headers.get('Cookie'));
  const existingToken = cookies[VOTER_COOKIE_NAME] || '';

  // 先檢查既有 Cookie 是否已完成投票，避免無謂寫入與產生錯誤日誌
  if (existingToken) {
    const existingRow = await env.DB
      .prepare('SELECT id FROM ballots WHERE voter_token = ? LIMIT 1')
      .bind(existingToken)
      .first();
    if (existingRow) {
      return jsonResponse({ ok: false, error: 'DUPLICATE_BALLOT' }, 409);
    }
  }

  const voterToken = existingToken || crypto.randomUUID();
  const submittedAt = new Date().toISOString();

  try {
    await env.DB
      .prepare(
        `INSERT INTO ballots (voter_token, choices_json, track_1, track_2, track_3, country, cf_country, lang, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        voterToken,
        JSON.stringify(uniqueChoices),
        uniqueChoices[0],
        uniqueChoices[1],
        uniqueChoices[2],
        country,
        cfCountry,
        lang,
        submittedAt
      )
      .run();
  } catch (err) {
    const msg = String((err && err.message) || err || '');
    if (msg.includes('UNIQUE') || msg.includes('constraint')) {
      return jsonResponse({ ok: false, error: 'DUPLICATE_BALLOT' }, 409);
    }
    return jsonResponse({ ok: false, error: 'SERVER_ERROR' }, 500);
  }

  return jsonResponse(
    {
      ok: true,
      submitted: true,
      ballot: {
        choices: uniqueChoices,
        country,
        submittedAt
      }
    },
    201,
    {
      'Set-Cookie': buildVoterCookieHeader(voterToken, request.url)
    }
  );
}
