/*
 * Cloudflare Pages Functions — /api/nominations
 * 關鍵設計決策：
 * 1. 複用 ballot.js 的 HttpOnly Cookie (sma2026_voter) 作為免登入瀏覽器識別，讓每位舞者對每首遺珠僅能 +1 一次，
 *    並限制單一瀏覽器最多新增 5 筆新提名，避免濫用灌水。
 * 2. 連結自動帶入（oEmbed）採嚴格白名單 ID 萃取＋重新組裝標準 URL，絕不直接 fetch 使用者傳入的任意網址，徹底杜絕 SSRF。
 * 3. 若提名歌曲已在正式 32 首名單（比對 Spotify ID / YouTube ID / 正規化藝人與歌名），回傳 409 ALREADY_IN_BALLOT；
 *    若已被其他舞友提名過，則自動合併為 +1 附議並回傳 200 merged: true。
 */

import {
  VOTER_COOKIE_NAME,
  buildVoterCookieHeader,
  getConnectionCountry,
  parseCookies
} from './ballot.js';

export const VALID_NOMINATION_STYLES = new Set([
  'dura',
  'romantica',
  'timba',
  'charanga',
  'modern',
  'unknown'
]);

export const MAX_NOMINATIONS_PER_BROWSER = 5;

// 與 public/tracks.json 保持相同發行月與日期順序，讓測試能逐筆校對前後端官方曲目同步
export const OFFICIAL_TRACK_REFS = [
  { id: 'te-voy-a-dar-candela', artist: 'Dj Ricky Campanelli, Ariel Arguelles', title: 'TE VOY A DAR CANDELA', spotifyId: '3oOPMtHybDvgKqi1gqKYy6', youtubeId: 'g3dvMxo90uA' },
  { id: 'cambiare', artist: 'Luis Fonsi, Feid', title: 'CAMBIARÉ', spotifyId: '0DHkA97Q6SWz7uanmsCy8u', youtubeId: 'GjZ0Mr1awig' },
  { id: 'fantasia', artist: 'Alexander Abreu, Havana D’Primera', title: 'Fantasía', spotifyId: '65MTKBhgSvgFrp1WCQcM4p', youtubeId: 'PZiFfBwfID4' },
  { id: 'escucha-este-son-montuno', artist: 'La Maxima 79, DJ Fabrizio Zoro', title: 'Escucha Este Son Montuno', spotifyId: '7lb9jeaUxvf0dS3t6NEOSQ', youtubeId: 'sRzZlRT4tN8' },
  { id: 'quien', artist: 'Daniela Darcourt', title: 'Quién', spotifyId: null, youtubeId: 'eevUmmq2G8s' },
  { id: 'como-en-el-idilio', artist: 'Marc Anthony, NATHY PELUSO', title: 'Como en el Idilio', spotifyId: '3a4qpvbWmBF82u72x3nBOZ', youtubeId: 'OYtHvS7n7ic' },
  { id: 'azucar', artist: 'Tony Succar, Mimy Succar, Kenyi, Celia Cruz, Arturo Sandoval', title: 'Azúcar (feat. Arturo Sandoval)', spotifyId: '60lrbfoOGbDhSb9hfYrtdg', youtubeId: '4QiowqD5AXg' },
  { id: 'que-le-digo-al-amor', artist: 'El Niño y La Verdad & Lenier', title: 'QUE LE DIGO AL AMOR', spotifyId: null, youtubeId: '2vKOvxd2AJU' },
  { id: 'yo-te-sigo', artist: 'Timbalive & Jimmy Rodriguez', title: 'Yo Te Sigo', spotifyId: null, youtubeId: 'bN73UcBxAAM' },
  { id: 'mia-salsa-version', artist: 'Grupo Contento', title: 'Mia - Salsa Versión', spotifyId: '1PC1dH2irRRQ5bStuAeSgF', youtubeId: 'w7kiBiHyWZQ' },
  { id: 'noche-de-amor', artist: 'DJ Henrix', title: 'Noche De Amor', spotifyId: '6NWbAg55cLW2NoZ891XWSY', youtubeId: 'ul6l4FNv-Ms' },
  { id: 'periodico-de-ayer', artist: 'Niña Pastori', title: 'Periódico de ayer', spotifyId: '51ynmw58ulwFtMkQAwQSLK', youtubeId: 'NPkDWllvr10' },
  { id: 'everybody-wants-salsa', artist: 'Guayacán Orquesta', title: 'Everybody Wants Salsa', spotifyId: '0xhHN5slZEB4DUxXdtnnom', youtubeId: 'Mo1pw34-qPA' },
  { id: 'la-piragua', artist: 'ALBERTO PUERTO, Eduardo Moreno & Okocán', title: 'La Piragua', spotifyId: '58PHjSoDIJqTlvHhslaBEm', youtubeId: 'XqJnanyRiIM' },
  { id: 'moonlit-caribbean-night', artist: 'Mark Towns', title: 'Moonlit Caribbean Night', spotifyId: '41eWyFVzV7pxhnP9egqwQv', youtubeId: 'LygAPVW8hlE' },
  { id: 'realidad-es', artist: 'Grupo Niche', title: 'Realidad-Es', spotifyId: '6uVysg0pDcgNl4LOIpG8Kt', youtubeId: 'xZjQMLP-1MY' },
  { id: 'idilio', artist: "Neutro Shorty, Oscar D'León", title: 'Idilio', spotifyId: '3dk6l75ljYtal64pun5mtr', youtubeId: '9LJQ96l_Ap0' },
  { id: 'un-consejo', artist: 'Neutro Shorty, Gilberto Santa Rosa', title: 'Un Consejo', spotifyId: '2W4axaQ0cAiEYn9FFvrnXk', youtubeId: '1M8n391NE4M' },
  { id: 'goza-mi-ritmo', artist: 'Dj Moreno salsa', title: "GOZA MI RITMO (Salsa Pa'l Bailador)", spotifyId: '46DgXbvnnqJjrGCRJLwuUK', youtubeId: 'PysVNbmZ_nY' },
  { id: 'latino', artist: 'Yeisy Rojas, Manolito Simonet, Ricardo Amaray', title: 'Latino (feat. Manolito Simonet & Ricardo Amaray)', spotifyId: '6kJw701Yog0XbWzKrUpkEL', youtubeId: '8QONMd6NocQ' },
  { id: 'borracho', artist: 'Alexis Valdés, Alexander Abreu', title: 'Borracho', spotifyId: '7muOJSqoQ23H6bN0CmKjvj', youtubeId: '9ckdhVsOGDc' },
  { id: '5-minutos', artist: 'Luis Figueroa', title: '5 Minutos', spotifyId: '5lG4taz1TiWRzGgiMIwJaL', youtubeId: 'hr3BLzoI1F8' },
  { id: 'invicto', artist: 'Charlie Cruz', title: 'Invicto', spotifyId: '240Zxkdg3jdZbVeDLHnbAg', youtubeId: 'Do7B5XcXex4' },
  { id: 'mi-buen-amor', artist: 'Tony Succar, Jolie', title: 'Mi Buen Amor', spotifyId: '7Emo4ftcw5CceRmWWMSBTF', youtubeId: 'bnK9uCWMguM' },
  { id: 'toki-no-nagare-ni-mi-o-makase', artist: 'Tony Succar, Mimy Succar', title: 'Toki no Nagare ni Mi o Makase', spotifyId: '2lAgFL0Vh2UlcOimU8uaLZ', youtubeId: '4yGB2AKN3cQ' },
  { id: 'aqui-se-baila-de-to', artist: 'Leslie Cartaya, Anddy Caicedo', title: "Aquí Se Baila De To'", spotifyId: '23JudxIed8JfyhbyrPuHx5', youtubeId: 'dhOK3UB4lIw' },
  { id: 'gitana', artist: 'Niña Pastori', title: 'Gitana', spotifyId: '1hnzlNk3bQNkmGGJqkM7HD', youtubeId: 'zL-GVQUeHtU' },
  { id: 'nombre-y-apellido', artist: 'Luis Enrique, De La Ghetto', title: 'Nombre y Apellido', spotifyId: '0a89Geue5u7WVC0HnB6cOR', youtubeId: '2barD5vkRJs' },
  { id: 'besame-bonito-salsa-version', artist: 'Carmen DeLeon, Sergio George', title: 'Besame Bonito - Salsa Version', spotifyId: '4r1hTJRAH30yJdqMaLBpey', youtubeId: '3M80EVlKM0o' },
  { id: 'demasiado-fuerte', artist: 'MARIANA Y LA MAKYNARIA, Camilo Bonne', title: 'Demasiado Fuerte', spotifyId: '27lEpanrPk7rEbJxAM7WqJ', youtubeId: 'EsN773Y-TG0' },
  { id: 'pasion-mundial', artist: 'Cuba Libre Son Band', title: 'Pasión Mundial', spotifyId: '584jwpDZR3lxru6HFwMRer', youtubeId: 'kCgeiLmSuNs' },
  { id: 'nada-que-me-pagan', artist: 'La-33, Juan Pablo Vega', title: 'Nada Que Me Pagan', spotifyId: '4pH4hyu6sNdcZBCllIbo1u', youtubeId: 'ly2HdVWuZ_M' },
  { id: 'arquitectura-salsa-version', artist: 'Mandinga', title: 'Arquitectura - Salsa Version', spotifyId: '6DQXQ5ziHfMzgPcHQFN5Ro', youtubeId: 'SzPi7BQ5kaI' },
  { id: 'son-go', artist: 'Rafa Tena & Alain Pérez', title: 'SON & GO', spotifyId: null, youtubeId: 'TH9brvnh9MA' },
  { id: 'charangueando-con-la-orquesta-fuego', artist: 'Orchestra Fuego', title: 'Charangueando Con La Orquesta Fuego', spotifyId: '0G6asffOVFFqmLYBPQ4c40', youtubeId: '-MhZGPddmnY' },
  { id: 'cepillo-y-pasta', artist: 'Maykel Blanco y su Salsa Mayor', title: 'Cepillo y Pasta', spotifyId: null, youtubeId: '_B_Ye6owujE' },
  { id: 'no-es-tarde-pal-son', artist: 'Manana Club, Yosander Estevez', title: "No Es Tarde Pa'l Son'", spotifyId: '3StCo8bCVRDkgcv5KWBSPe', youtubeId: 'Zv2EZIi8KyQ' },
  { id: 'sincronia', artist: 'Nikki Alva', title: 'Sincronía', spotifyId: null, youtubeId: '68yUyAGOvI8' },
  { id: 'quiero-parranda', artist: 'Victor Manuelle & José Alberto "El Canario"', title: 'Quiero Parranda (Versión 2026)', spotifyId: null, youtubeId: 'MOcE4DIpHnE' },
  { id: 'oiga-mire-vea-guayacan', artist: 'Guayacán Orquesta', title: 'Oiga, Miré, Vea - Guayacán', spotifyId: null, youtubeId: 'xm9T4PbzTTs' },
  { id: 'mi-melao', artist: 'Dj Lindo', title: 'Mi Melao (feat. Nestor Pacheco)', spotifyId: null, youtubeId: 'mh1bENbyJxY' },
  { id: 'sonerito-guarachero', artist: 'Rafi Marrero y Su Orquesta', title: 'SONERITO GUARACHERO', spotifyId: null, youtubeId: '6ihbfJEW-II' },
  { id: 'llego-la-puertorriquena', artist: 'Don Perignon & La Puertorriqueña', title: 'Llegó La Puertorriqueña', spotifyId: null, youtubeId: 'NZk4FuO2JF0' },
  { id: 'mambo-zambo', artist: 'Carlos Pérez y Su Orquesta', title: 'MAMBO ZAMBO', spotifyId: null, youtubeId: 'Hw-fHs7xmUg' },
  { id: 'de-cali-pegao', artist: 'LA LLAVE', title: 'De Cali Pegao', spotifyId: null, youtubeId: '77n58u7pGtg' },
  { id: 'me-quede', artist: 'Colectivo Manteca', title: 'Me Quedé (feat. Jan Félix Quintana)', spotifyId: null, youtubeId: 'yKsMalKG64s' },
  { id: 'cronica-de-un-viejo-amor', artist: "Leo D'barrio", title: 'Crónica de un viejo amor', spotifyId: null, youtubeId: 'D0HaquCmJ1c' },
  { id: 'elegia-para-un-corazon', artist: 'Eduardo Moreno & Okocán', title: 'Elegía Para Un Corazón', spotifyId: null, youtubeId: 'ac_jIEGNREA' },
  { id: 'la-lucha', artist: 'La Excelencia, Mr Sonic & Eddy Zervigon', title: 'La Lucha', spotifyId: null, youtubeId: 'rJgktqc5hW4' },
  { id: 'la-reina-del-tambor', artist: 'Aymée Nuviola & QUEEN DAY', title: 'La Reina del Tambor', spotifyId: null, youtubeId: 'dlLPMuzNGpM' }
];

export const OFFICIAL_SPOTIFY_IDS = new Set(OFFICIAL_TRACK_REFS.map((t) => t.spotifyId).filter(Boolean));
export const OFFICIAL_YOUTUBE_IDS = new Set(OFFICIAL_TRACK_REFS.map((t) => t.youtubeId).filter(Boolean));

export function normalizeNominationText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*(feat|ft|version|remix|official|video|audio)[^)]*\)/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildTextKey(artist, title) {
  const primaryArtist = String(artist || '').split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0].trim();
  return `${normalizeNominationText(primaryArtist || artist)}::${normalizeNominationText(title)}`;
}

export const OFFICIAL_TEXT_KEYS = new Set(
  OFFICIAL_TRACK_REFS.map((t) => buildTextKey(t.artist, t.title))
);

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

/**
 * 嚴格驗證外部音樂連結並萃取 Spotify / YouTube ID（防範 javascript: 與 SSRF）。
 */
export function parseMusicUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { valid: true, empty: true, provider: null, spotifyId: null, youtubeId: null, canonicalUrl: null };
  if (trimmed.length > 500) return { valid: false, error: 'INVALID_URL' };

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { valid: false, error: 'INVALID_URL' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'INVALID_URL' };
  }

  const host = parsed.hostname.toLowerCase();

  // Spotify track URL
  if (host === 'open.spotify.com') {
    const match = parsed.pathname.match(/^\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})(?:\/|$)/);
    if (match) {
      const spotifyId = match[1];
      return {
        valid: true,
        empty: false,
        provider: 'spotify',
        spotifyId,
        youtubeId: null,
        canonicalUrl: `https://open.spotify.com/track/${spotifyId}`
      };
    }
  }

  // YouTube / YouTube Music URL
  let youtubeId = null;
  if (host === 'youtu.be') {
    const candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) youtubeId = candidate;
  } else if (
    host === 'www.youtube.com' ||
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com'
  ) {
    if (parsed.pathname === '/watch') {
      const v = parsed.searchParams.get('v') || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(v)) youtubeId = v;
    } else {
      const shortMatch = parsed.pathname.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
      if (shortMatch) youtubeId = shortMatch[1];
    }
  }

  if (youtubeId) {
    return {
      valid: true,
      empty: false,
      provider: 'youtube',
      spotifyId: null,
      youtubeId,
      canonicalUrl: `https://www.youtube.com/watch?v=${youtubeId}`
    };
  }

  return {
    valid: true,
    empty: false,
    provider: 'external',
    spotifyId: null,
    youtubeId: null,
    canonicalUrl: parsed.toString()
  };
}

function splitArtistTitleFromVideoTitle(rawTitle, fallbackAuthor) {
  const cleaned = String(rawTitle || '')
    .replace(/\((?:Official\s*)?(?:Music\s*)?(?:Video|Audio|Lyric\s*Video|Visualizer)[^)]*\)/gi, '')
    .replace(/\[(?:Official\s*)?(?:Music\s*)?(?:Video|Audio|Lyric\s*Video)[^\]]*\]/gi, '')
    .trim();

  const parts = cleaned.split(/\s+[–—-]\s+/);
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim(),
      title: parts.slice(1).join(' - ').trim()
    };
  }

  return {
    artist: String(fallbackAuthor || '').replace(/\s*-\s*Topic$/i, '').trim(),
    title: cleaned
  };
}

/**
 * 透過已白名單重組的官方 oEmbed 端點自動解析歌名與藝人。
 */
export async function resolveMusicMetadata(rawUrl, fetchImpl = fetch) {
  const parsed = parseMusicUrl(rawUrl);
  if (!parsed.valid || parsed.empty) {
    return { ok: false, status: 400, error: 'INVALID_URL' };
  }

  if (parsed.provider !== 'spotify' && parsed.provider !== 'youtube') {
    return { ok: false, status: 400, error: 'UNSUPPORTED_RESOLVE_URL' };
  }

  const endpoint =
    parsed.provider === 'spotify'
      ? `https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}`
      : `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}&format=json`;

  try {
    const res = await fetchImpl(endpoint, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) {
      return { ok: false, status: 502, error: 'RESOLVE_FAILED' };
    }
    const data = await res.json();
    let title = String(data.title || '').trim();
    let artist = '';

    if (parsed.provider === 'youtube') {
      const split = splitArtistTitleFromVideoTitle(title, data.author_name);
      title = split.title || title;
      artist = split.artist;
    }

    return {
      ok: true,
      provider: parsed.provider,
      spotifyId: parsed.spotifyId,
      youtubeId: parsed.youtubeId,
      canonicalUrl: parsed.canonicalUrl,
      title,
      artist,
      thumbnailUrl: data.thumbnail_url || null
    };
  } catch (_) {
    return { ok: false, status: 502, error: 'RESOLVE_FAILED' };
  }
}

function serializeNominationRow(row, supportedIdsSet) {
  return {
    id: Number(row.id),
    title: String(row.title || ''),
    artist: String(row.artist || ''),
    releaseYear: Number(row.release_year || 2026),
    style: String(row.style || 'unknown'),
    sourceUrl: row.source_url || null,
    spotifyId: row.spotify_id || null,
    youtubeId: row.youtube_id || null,
    note: row.note || null,
    nominatorName: row.nominator_name || null,
    country: String(row.country || 'OTHER'),
    supportCount: Number(row.support_count || 1),
    status: String(row.status || 'pending'),
    createdAt: String(row.created_at || ''),
    supportedByMe: supportedIdsSet.has(Number(row.id))
  };
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const resolveTarget = url.searchParams.get('resolve');
  if (resolveTarget !== null) {
    const resolved = await resolveMusicMetadata(resolveTarget);
    if (!resolved.ok) {
      return jsonResponse({ ok: false, error: resolved.error }, resolved.status);
    }
    return jsonResponse(resolved, 200);
  }

  if (!env || !env.DB) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND' }, 500);
  }

  const cookies = parseCookies(request.headers.get('Cookie'));
  const voterToken = cookies[VOTER_COOKIE_NAME] || '';

  try {
    const listRes = await env.DB
      .prepare(
        `SELECT id, title, artist, release_year, style, source_url, spotify_id, youtube_id,
                note, nominator_name, country, support_count, status, created_at
         FROM nominations
         WHERE status != 'rejected'
         ORDER BY support_count DESC, created_at DESC
         LIMIT 50`
      )
      .all();

    const supportedIds = new Set();
    if (voterToken) {
      const supRes = await env.DB
        .prepare('SELECT nomination_id FROM nomination_supporters WHERE voter_token = ?')
        .bind(voterToken)
        .all();
      for (const r of (supRes && supRes.results) || []) {
        supportedIds.add(Number(r.nomination_id));
      }
    }

    const rows = Array.isArray(listRes && listRes.results) ? listRes.results : [];
    const nominations = rows.map((row) => serializeNominationRow(row, supportedIds));

    return jsonResponse({
      ok: true,
      nominations
    });
  } catch (err) {
    const msg = String((err && err.message) || err || '');
    // 若尚未在遠端執行 0002_nominations.sql，不讓首頁整個報錯，改回傳友善等待建表訊號
    if (msg.includes('no such table')) {
      return jsonResponse({ ok: true, nominations: [], setupPending: true });
    }
    return jsonResponse({ ok: false, error: 'SERVER_ERROR' }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env || !env.DB) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND' }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const cookies = parseCookies(request.headers.get('Cookie'));
  const existingToken = cookies[VOTER_COOKIE_NAME] || '';
  const voterToken = existingToken || crypto.randomUUID();
  const extraHeaders = existingToken
    ? {}
    : { 'Set-Cookie': buildVoterCookieHeader(voterToken, request.url) };

  const action = String((body && body.action) || 'nominate').trim().toLowerCase();

  if (action === 'support') {
    const nominationId = Number(body && body.nominationId);
    if (!Number.isInteger(nominationId) || nominationId <= 0) {
      return jsonResponse({ ok: false, error: 'INVALID_NOMINATION' }, 400);
    }

    try {
      const existing = await env.DB
        .prepare('SELECT id, support_count, status FROM nominations WHERE id = ? LIMIT 1')
        .bind(nominationId)
        .first();

      if (!existing || existing.status === 'rejected') {
        return jsonResponse({ ok: false, error: 'NOT_FOUND' }, 404);
      }

      try {
        await env.DB
          .prepare('INSERT INTO nomination_supporters (nomination_id, voter_token, created_at) VALUES (?, ?, ?)')
          .bind(nominationId, voterToken, new Date().toISOString())
          .run();
      } catch (err) {
        const msg = String((err && err.message) || err || '');
        if (msg.includes('UNIQUE') || msg.includes('PRIMARY') || msg.includes('constraint')) {
          return jsonResponse({ ok: false, error: 'ALREADY_SUPPORTED' }, 409, extraHeaders);
        }
        throw err;
      }

      const now = new Date().toISOString();
      await env.DB
        .prepare('UPDATE nominations SET support_count = support_count + 1, updated_at = ? WHERE id = ?')
        .bind(now, nominationId)
        .run();

      return jsonResponse(
        {
          ok: true,
          nominationId,
          supportCount: Number(existing.support_count || 1) + 1
        },
        200,
        extraHeaders
      );
    } catch (_) {
      return jsonResponse({ ok: false, error: 'SERVER_ERROR' }, 500);
    }
  }

  // 新增遺珠提名流程
  const title = String((body && body.title) || '').trim();
  const artist = String((body && body.artist) || '').trim();
  const releaseYear = Number((body && body.releaseYear) ?? 2026);
  const rawStyle = String((body && body.style) || 'unknown').trim().toLowerCase();
  const style = VALID_NOMINATION_STYLES.has(rawStyle) ? rawStyle : 'unknown';
  const note = String((body && body.note) || '').trim().slice(0, 200) || null;
  const nominatorName = String((body && body.nominatorName) || '').trim().slice(0, 60) || null;

  if (!title || title.length > 120 || !artist || artist.length > 120) {
    return jsonResponse({ ok: false, error: 'INVALID_FIELDS' }, 400);
  }
  if (releaseYear !== 2026) {
    return jsonResponse({ ok: false, error: 'INVALID_YEAR' }, 400);
  }

  const urlInfo = parseMusicUrl(body && body.sourceUrl);
  if (!urlInfo.valid) {
    return jsonResponse({ ok: false, error: 'INVALID_URL' }, 400);
  }

  const textKey = buildTextKey(artist, title);
  const isOfficialDuplicate =
    (urlInfo.spotifyId && OFFICIAL_SPOTIFY_IDS.has(urlInfo.spotifyId)) ||
    (urlInfo.youtubeId && OFFICIAL_YOUTUBE_IDS.has(urlInfo.youtubeId)) ||
    OFFICIAL_TEXT_KEYS.has(textKey);

  if (isOfficialDuplicate) {
    return jsonResponse({ ok: false, error: 'ALREADY_IN_BALLOT' }, 409);
  }

  const nominationKey = urlInfo.spotifyId
    ? `spotify:${urlInfo.spotifyId}`
    : urlInfo.youtubeId
      ? `youtube:${urlInfo.youtubeId}`
      : `text:${textKey}`;

  const cfCountry = getConnectionCountry(request);
  const rawCountry = String((body && body.country) || '').trim().toUpperCase();
  const country = /^[A-Z]{2,8}$/.test(rawCountry) ? rawCountry : cfCountry || 'OTHER';
  const now = new Date().toISOString();

  try {
    // 先檢查是否已有同曲提名；若有則合併成附議 (+1)
    const duplicate = await env.DB
      .prepare(
        `SELECT id, title, artist, release_year, style, source_url, spotify_id, youtube_id,
                note, nominator_name, country, support_count, status, created_at
         FROM nominations WHERE nomination_key = ? LIMIT 1`
      )
      .bind(nominationKey)
      .first();

    if (duplicate) {
      if (duplicate.status === 'rejected') {
        return jsonResponse({ ok: false, error: 'NOMINATION_REJECTED' }, 409);
      }
      try {
        await env.DB
          .prepare('INSERT INTO nomination_supporters (nomination_id, voter_token, created_at) VALUES (?, ?, ?)')
          .bind(duplicate.id, voterToken, now)
          .run();
      } catch (err) {
        const msg = String((err && err.message) || err || '');
        if (msg.includes('UNIQUE') || msg.includes('PRIMARY') || msg.includes('constraint')) {
          return jsonResponse({ ok: false, error: 'ALREADY_SUPPORTED' }, 409, extraHeaders);
        }
        throw err;
      }

      await env.DB
        .prepare('UPDATE nominations SET support_count = support_count + 1, updated_at = ? WHERE id = ?')
        .bind(now, duplicate.id)
        .run();

      const updatedRow = {
        ...duplicate,
        support_count: Number(duplicate.support_count || 1) + 1
      };
      return jsonResponse(
        {
          ok: true,
          merged: true,
          nomination: serializeNominationRow(updatedRow, new Set([Number(duplicate.id)]))
        },
        200,
        extraHeaders
      );
    }

    // 限制單一瀏覽器最多新增 5 筆遺珠提名，防範洗版
    const countRow = await env.DB
      .prepare('SELECT COUNT(*) AS cnt FROM nominations WHERE voter_token = ?')
      .bind(voterToken)
      .first();
    if (Number((countRow && countRow.cnt) || 0) >= MAX_NOMINATIONS_PER_BROWSER) {
      return jsonResponse({ ok: false, error: 'RATE_LIMITED' }, 429, extraHeaders);
    }

    const insertRes = await env.DB
      .prepare(
        `INSERT INTO nominations (
          nomination_key, title, artist, release_year, style, source_url, spotify_id, youtube_id,
          note, nominator_name, country, cf_country, voter_token, support_count, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending', ?, ?)`
      )
      .bind(
        nominationKey,
        title,
        artist,
        2026,
        style,
        urlInfo.canonicalUrl,
        urlInfo.spotifyId,
        urlInfo.youtubeId,
        note,
        nominatorName,
        country,
        cfCountry,
        voterToken,
        now,
        now
      )
      .run();

    const newId = Number((insertRes && insertRes.meta && insertRes.meta.last_row_id) || 0);
    if (newId > 0) {
      await env.DB
        .prepare('INSERT INTO nomination_supporters (nomination_id, voter_token, created_at) VALUES (?, ?, ?)')
        .bind(newId, voterToken, now)
        .run();
    }

    const created = {
      id: newId,
      title,
      artist,
      release_year: 2026,
      style,
      source_url: urlInfo.canonicalUrl,
      spotify_id: urlInfo.spotifyId,
      youtube_id: urlInfo.youtubeId,
      note,
      nominator_name: nominatorName,
      country,
      support_count: 1,
      status: 'pending',
      created_at: now
    };

    return jsonResponse(
      {
        ok: true,
        merged: false,
        nomination: serializeNominationRow(created, new Set([newId]))
      },
      201,
      extraHeaders
    );
  } catch (_) {
    return jsonResponse({ ok: false, error: 'SERVER_ERROR' }, 500);
  }
}
