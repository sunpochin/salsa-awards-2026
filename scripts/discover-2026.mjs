#!/usr/bin/env node
/**
 * 2026 Salsa / Timba 多源自動探索與去重腳本
 * 為什麼不只看單一串流榜單：
 * 1. Spotify Web API 並未公開累計播放次數，且單一熱度榜極易被跨界流行巨星與舊歌 2026 合輯洗榜。
 * 2. 改採 Deezer 全球 2026 歌單共現度、iTunes 多國發片庫、Solar Latin Club / NewGenSalsa 專業樂評、
 *    MusicBrainz（以及可選的 Spotify / Discogs 憑證）交叉計分，才能兼顧舞池共識與 7–12 月下半年新發行。
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const USER_AGENT = 'SalsaAwards2026Discovery/1.0 (+https://salsa-awards-2026.pages.dev)';

const REMASTER_KEYWORDS_RE = /\b(remaster(?:ed)?|reissue|greatest hits|best of|anthology|anniversary edition|deluxe classics?|super ?exito?s?|exitos?|clasicos?|karaoke|tribute to|instrumental version|8d audio|slowed|reverb)\b/i;
const COMPILATION_ALBUM_RE = /\b(100%|mega mix|lo mejor de|las mejores|coleccion|collection|compilation|recopilatorio|grandes exitos|historia musical|leyendas de la salsa|top \d+ salsa|salsa clasica)\b/i;
const HISTORICAL_YEAR_RE = /\b(19[5-9]\d|20[01]\d|202[0-5])\b/;
const NOISE_GENRE_RE = /\b(bachata|reggaeton|cumbia|merengue|vallenato|champeta|urbano|zumba|fitness|workout)\b/i;

/**
 * 去除重音符號、HTML 實體與多餘標點，讓同一首歌在不同平台的大小寫或重音差異可以正確合併。
 */
export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*(feat|ft|con|version|salsa|remix|edit|live|en vivo)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * 產生跨來源去重鍵值（藝人首位 + 正規化歌名），避免 feat. 寫法不同造成重複列。
 */
export function buildDedupKey(artist, title) {
  const primaryArtist = String(artist || '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\by\b/i)[0]
    .trim();
  const normArtist = normalizeText(primaryArtist || artist);
  const normTitle = normalizeText(title);
  return `${normArtist}::${normTitle}`;
}

/**
 * 判斷曲目是否為老歌 Remaster、精選輯或非 2026 年發行。
 * 為什麼這步至關重要：Salsa 曲庫充斥大量掛著 2026 年發行日的舊歌精選或重混，不擋掉會直接淹沒新歌。
 */
export function isRemasterOrReissue(title, album = '', releaseDate = '') {
  const rawDate = String(releaseDate || '').trim();
  if (rawDate && !rawDate.startsWith('2026')) {
    return true;
  }

  const combined = `${title || ''} ${album || ''}`;
  const normCombined = normalizeText(combined);

  if (REMASTER_KEYWORDS_RE.test(normCombined)) {
    return true;
  }
  if (COMPILATION_ALBUM_RE.test(normalizeText(album || ''))) {
    return true;
  }
  // 標題或專輯明確出現 1950–2025 年份字樣時，多半為舊作紀念版或合輯再發
  if (HISTORICAL_YEAR_RE.test(combined)) {
    return true;
  }
  return false;
}

/**
 * 根據歌名、專輯與來源提示推斷曲風標籤，對齊網站現有的 5 大風格。
 */
export function inferStyle(text = '', genreHint = '') {
  const bag = normalizeText(`${text} ${genreHint}`);
  if (/\b(timba|cuban|cubana|habana|cuba|son cubano|songo|reparto)\b/.test(bag)) return 'timba';
  if (/\b(charanga|pachanga|flute|flauta|violin|danzon|orquesta aragon)\b/.test(bag)) return 'charanga';
  if (/\b(dura|guaguanco|mambo|montuno|descarga|brava|calena|cali|boogaloo|trombon)\b/.test(bag)) return 'dura';
  if (/\b(romantica|bolero|amor|corazon|beso|idilio|querer|nostalgia)\b/.test(bag)) return 'romantica';
  return 'modern';
}

/**
 * 計算綜合探索分數（滿分約 100+）。
 * 為什麼不直接用單一串流播放量排序：
 * 1 月發片比 12 月多累積 11 個月播放量，改採「跨來源印證 + DJ 歌單共現數 + 平台熱度 + 樂評加權」更公平。
 */
export function computeDiscoveryScore(candidate) {
  const sourceCount = Array.isArray(candidate.sources) ? candidate.sources.length : 1;
  const playlistCount = Number(candidate.playlistCount || 0);
  const deezerRank = Number(candidate.deezerRank || 0);
  const spotifyPop = Number(candidate.spotifyPopularity || 0);
  const editorialHits = Number(candidate.editorialHits || 0);
  const releaseDate = String(candidate.releaseDate || '');

  // Deezer rank 常見範圍約 100,000 ~ 900,000
  const normalizedRank = deezerRank > 0 ? Math.min(25, (deezerRank / 1000000) * 25) : 0;
  const normalizedPop = spotifyPop > 0 ? Math.min(25, (spotifyPop / 100) * 25) : 0;
  const playlistScore = Math.min(35, playlistCount * 8);
  const sourceScore = sourceCount * 14;
  const editorialScore = editorialHits * 12;
  // 給 2026 下半年（7–12 月）小幅時間補償，避免年底新歌吃虧
  const h2Bonus = releaseDate >= '2026-07-01' ? 6 : 0;

  return Number((sourceScore + playlistScore + normalizedRank + normalizedPop + editorialScore + h2Bonus).toFixed(2));
}

/**
 * 合併來自多平台的原始項目、去重、標記是否已在現有 32 首名單中，並依分數排序。
 */
export function mergeAndRankCandidates(rawItems, existingTracks = []) {
  const existingKeys = new Set();
  const existingSpotifyIds = new Set();

  for (const track of existingTracks) {
    if (!track) continue;
    existingKeys.add(buildDedupKey(track.artist, track.title));
    if (track.spotifyId) existingSpotifyIds.add(String(track.spotifyId).trim());
  }

  const merged = new Map();

  for (const item of rawItems) {
    if (!item || !item.title || !item.artist) continue;
    const releaseDate = String(item.releaseDate || '').slice(0, 10);
    if (isRemasterOrReissue(item.title, item.album, releaseDate)) continue;

    // 過濾純 Bachata / Reggaeton / Zumba 雜訊，但若明確標記 salsa/timba 則保留
    const metaBag = normalizeText(`${item.title} ${item.album || ''} ${item.sourceContext || ''}`);
    if (NOISE_GENRE_RE.test(metaBag) && !/\b(salsa|timba|charanga|guaguanco|son montuno)\b/.test(metaBag)) {
      continue;
    }

    const key = buildDedupKey(item.artist, item.title);
    if (!key || key === '::') continue;

    const existing = merged.get(key);
    if (!existing) {
      const candidate = {
        key,
        title: String(item.title).trim(),
        artist: String(item.artist).trim(),
        album: String(item.album || '').trim(),
        releaseDate: releaseDate || '2026',
        style: item.style || inferStyle(`${item.title} ${item.album || ''} ${item.sourceContext || ''}`, item.genre),
        sources: item.source ? [item.source] : [],
        sourceUrls: item.url ? [item.url] : [],
        playlistCount: Number(item.playlistCount || 0),
        deezerRank: Number(item.deezerRank || 0),
        spotifyPopularity: Number(item.spotifyPopularity || 0),
        editorialHits: Number(item.editorialHits || 0),
        previewUrl: item.previewUrl || null,
        cover: item.cover || null,
        spotifyId: item.spotifyId || null,
        isH2: Boolean(releaseDate && releaseDate >= '2026-07-01'),
        alreadyInBallot: false,
        score: 0
      };
      merged.set(key, candidate);
    } else {
      if (item.source && !existing.sources.includes(item.source)) {
        existing.sources.push(item.source);
      }
      if (item.url && !existing.sourceUrls.includes(item.url)) {
        existing.sourceUrls.push(item.url);
      }
      existing.playlistCount = Math.max(existing.playlistCount, Number(item.playlistCount || 0));
      if (item.playlistIncrement) {
        existing.playlistCount += Number(item.playlistIncrement);
      }
      existing.deezerRank = Math.max(existing.deezerRank, Number(item.deezerRank || 0));
      existing.spotifyPopularity = Math.max(existing.spotifyPopularity, Number(item.spotifyPopularity || 0));
      existing.editorialHits += Number(item.editorialHits || 0);
      if ((!existing.releaseDate || existing.releaseDate === '2026') && releaseDate.length === 10) {
        existing.releaseDate = releaseDate;
        existing.isH2 = releaseDate >= '2026-07-01';
      }
      if (!existing.album && item.album) existing.album = String(item.album).trim();
      if (!existing.previewUrl && item.previewUrl) existing.previewUrl = item.previewUrl;
      if (!existing.cover && item.cover) existing.cover = item.cover;
      if (!existing.spotifyId && item.spotifyId) existing.spotifyId = item.spotifyId;
    }
  }

  const results = [];
  for (const candidate of merged.values()) {
    candidate.alreadyInBallot =
      existingKeys.has(candidate.key) ||
      Boolean(candidate.spotifyId && existingSpotifyIds.has(candidate.spotifyId));
    candidate.score = computeDiscoveryScore(candidate);
    results.push(candidate);
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.releaseDate !== a.releaseDate) return b.releaseDate.localeCompare(a.releaseDate);
    return a.artist.localeCompare(b.artist);
  });

  return results;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonSafe(url, options = {}, timeoutMs = 10000) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(timeoutMs)
  });
  return res;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 來源 1：Deezer 公開歌單共現度＋專輯發行日反查（免金鑰）
 * 策略：先掃多組 2026 Salsa / Timba / Peru / Cali 公開歌單統計重複出現次數，再對熱門候選查 album release_date。
 */
async function collectFromDeezer() {
  const queries = [
    'salsa 2026',
    'salsa nueva 2026',
    'timba 2026',
    'salsa dura 2026',
    'salsa romantica 2026',
    'estrenos salsa 2026',
    'salsa peru 2026',
    'feria de cali 2026'
  ];

  const playlistMap = new Map();
  for (const q of queries) {
    try {
      const res = await fetchJsonSafe(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(q)}&limit=5`);
      if (!res.ok) continue;
      const json = await res.json();
      for (const pl of json.data || []) {
        if (!pl || !pl.id) continue;
        const plTitle = normalizeText(pl.title);
        // 避開與 Salsa 無關的大型綜合健身或純 Reggaeton 歌單
        if (/\b(zumba|fitness|reggaeton only)\b/.test(plTitle) && !/\bsalsa\b/.test(plTitle)) continue;
        if (!playlistMap.has(pl.id)) {
          playlistMap.set(pl.id, pl);
        }
      }
    } catch (_) {
      // 單一關鍵字逾時不中斷整體收集
    }
  }

  const playlists = Array.from(playlistMap.values()).slice(0, 14);
  const trackAgg = new Map();

  for (const pl of playlists) {
    try {
      const res = await fetchJsonSafe(`https://api.deezer.com/playlist/${pl.id}/tracks?limit=100`);
      if (!res.ok) continue;
      const json = await res.json();
      const seenInThisPlaylist = new Set();

      for (const tr of json.data || []) {
        if (!tr || !tr.id || !tr.title || !tr.artist?.name) continue;
        const dedupKey = buildDedupKey(tr.artist.name, tr.title);
        if (seenInThisPlaylist.has(dedupKey)) continue;
        seenInThisPlaylist.add(dedupKey);

        const prev = trackAgg.get(dedupKey);
        if (!prev) {
          trackAgg.set(dedupKey, {
            title: tr.title,
            artist: tr.artist.name,
            album: tr.album?.title || '',
            albumId: tr.album?.id || null,
            rank: Number(tr.rank || 0),
            playlistCount: 1,
            previewUrl: tr.preview || null,
            cover: tr.album?.cover_big || tr.album?.cover_medium || null,
            url: tr.link || `https://www.deezer.com/track/${tr.id}`,
            sourceContext: pl.title || ''
          });
        } else {
          prev.playlistCount += 1;
          prev.rank = Math.max(prev.rank, Number(tr.rank || 0));
          prev.sourceContext = `${prev.sourceContext} ${pl.title || ''}`;
        }
      }
    } catch (_) {
      // 跳過單張失效歌單
    }
  }

  // 依「跨歌單共現數 × 熱度」挑出前 260 個專輯去查精確 release_date，避免數千次請求拖慢腳本
  const candidatesForAlbumLookup = Array.from(trackAgg.values())
    .filter((t) => !isRemasterOrReissue(t.title, t.album, ''))
    .sort((a, b) => (b.playlistCount * 1000000 + b.rank) - (a.playlistCount * 1000000 + a.rank))
    .slice(0, 260);

  const uniqueAlbumIds = Array.from(new Set(candidatesForAlbumLookup.map((t) => t.albumId).filter(Boolean)));
  const albumMeta = new Map();
  const CONCURRENCY = 8;

  for (let i = 0; i < uniqueAlbumIds.length; i += CONCURRENCY) {
    const batch = uniqueAlbumIds.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (albumId) => {
        try {
          const res = await fetchJsonSafe(`https://api.deezer.com/album/${albumId}`, {}, 7000);
          if (!res.ok) return;
          const album = await res.json();
          albumMeta.set(albumId, {
            releaseDate: String(album.release_date || '').slice(0, 10),
            genres: (album.genres?.data || []).map((g) => g.name).join(' '),
            title: album.title || ''
          });
        } catch (_) {
          // 單張專輯查詢失敗不阻斷流程
        }
      })
    );
  }

  const items = [];
  for (const t of candidatesForAlbumLookup) {
    const meta = t.albumId ? albumMeta.get(t.albumId) : null;
    const releaseDate = meta?.releaseDate || '';
    // 嚴格驗證必須為 2026 年發行，寧缺勿濫避免舊歌混入
    if (!releaseDate.startsWith('2026-')) continue;

    items.push({
      title: t.title,
      artist: t.artist,
      album: meta?.title || t.album,
      releaseDate,
      genre: meta?.genres || '',
      source: 'deezer',
      url: t.url,
      playlistCount: t.playlistCount,
      deezerRank: t.rank,
      previewUrl: t.previewUrl,
      cover: t.cover,
      sourceContext: t.sourceContext
    });
  }

  return {
    items,
    stats: {
      status: 'ok',
      playlistsScanned: playlists.length,
      albumsChecked: uniqueAlbumIds.length,
      verified2026: items.length
    }
  };
}

/**
 * 來源 2：iTunes Search API（US / CO / PE / MX 多國曲庫，免金鑰）
 * 為什麼加查多位關鍵藝人：單搜 "salsa 2026" 找不到許多主流或地域樂團單曲，必須用種子藝人名單補網。
 */
async function collectFromItunes(existingTracks = []) {
  const searchTerms = [
    { term: 'salsa 2026', country: 'us', limit: 40 },
    { term: 'timba 2026', country: 'us', limit: 30 },
    { term: 'salsa dura 2026', country: 'us', limit: 30 },
    { term: 'salsa 2026', country: 'co', limit: 35 },
    { term: 'salsa 2026', country: 'pe', limit: 35 },
    { term: 'salsa 2026', country: 'mx', limit: 30 }
  ];

  const seedArtists = [
    'Grupo Niche',
    'Guayacan Orquesta',
    'Willy Garcia',
    'La-33',
    'Havana D Primera',
    'Maykel Blanco',
    'Alain Perez',
    'Los Van Van',
    'El Gran Combo',
    'Gilberto Santa Rosa',
    'Victor Manuelle',
    'Marc Anthony',
    'Luis Figueroa',
    'Charlie Cruz',
    'Tony Succar',
    'Daniela Darcourt',
    'Yahaira Plasencia',
    'Brunella Torpoco',
    'Septeto Acarey',
    'La Excelencia',
    'La Maxima 79',
    'Tromboranga',
    'Don Perignon',
    'Aymee Nuviola',
    'Eduardo Moreno',
    'Spanish Harlem Orchestra'
  ];

  // 也自動把現有 32 首的主唱納入種子，確保能追到同一位藝人下半年發的其他新歌
  const artistSet = new Set(seedArtists);
  for (const t of existingTracks) {
    if (t?.artist) {
      const first = String(t.artist).split(',')[0].trim();
      if (first) artistSet.add(first);
    }
  }

  for (const artist of artistSet) {
    searchTerms.push({ term: artist, country: 'us', limit: 12 });
  }

  const items = [];
  let queriesDone = 0;

  for (let i = 0; i < searchTerms.length; i += 6) {
    const batch = searchTerms.slice(i, i + 6);
    await Promise.all(
      batch.map(async ({ term, country, limit }) => {
        try {
          const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&country=${country}&limit=${limit}`;
          const res = await fetchJsonSafe(url, {}, 8000);
          if (!res.ok) return;
          const json = await res.json();
          queriesDone += 1;
          for (const r of json.results || []) {
            const releaseDate = String(r.releaseDate || '').slice(0, 10);
            if (!releaseDate.startsWith('2026-')) continue;
            if (!r.trackName || !r.artistName) continue;

            items.push({
              title: r.trackName,
              artist: r.artistName,
              album: r.collectionName || '',
              releaseDate,
              genre: r.primaryGenreName || '',
              source: `itunes-${country}`,
              url: r.trackViewUrl || r.collectionViewUrl || '',
              previewUrl: r.previewUrl || null,
              cover: r.artworkUrl100 ? String(r.artworkUrl100).replace('100x100bb', '600x600bb') : null,
              sourceContext: `${r.primaryGenreName || ''} ${term}`
            });
          }
        } catch (_) {
          // 忽略單筆逾時
        }
      })
    );
  }

  return {
    items,
    stats: {
      status: 'ok',
      queriesAttempted: searchTerms.length,
      queriesSucceeded: queriesDone,
      verified2026: items.length
    }
  };
}

/**
 * 解析樂評標題常見格式：「Artist – “Title”」或「Title – Artist (2026)」
 */
function parseEditorialTitle(rawTitle, reverseOrder = false) {
  const cleaned = decodeHtmlEntities(rawTitle)
    .replace(/\(Video Oficial 2026\)|\(2026\)|Video Oficial 2026/gi, '')
    .trim();
  const parts = cleaned.split(/\s+[–—-]\s+/);
  if (parts.length < 2) return null;

  const left = parts[0].replace(/[“”"«»]/g, '').trim();
  const right = parts.slice(1).join(' - ').replace(/[“”"«»]/g, '').trim();
  if (!left || !right) return null;

  // 排除網站週報或榜單總覽文，這類文章另由 HTML 表格解析器處理
  if (/playlist|chart|review|news|announces|fest|concert/i.test(cleaned)) return null;

  return reverseOrder ? { title: left, artist: right } : { artist: left, title: right };
}

/**
 * 來源 3：專業樂評與 DJ 榜單（Solar Latin Club & NewGenSalsa WordPress REST API）
 */
async function collectFromEditorialFeeds() {
  const items = [];
  let solarPosts = 0;
  let newGenPosts = 0;

  // 3A. Solar Latin Club（整年 2026 兩頁）
  for (let page = 1; page <= 2; page += 1) {
    try {
      const res = await fetchJsonSafe(
        `https://www.solarlatinclub.com/wp-json/wp/v2/posts?per_page=50&page=${page}&after=2026-01-01T00:00:00&_fields=date,title,link`
      );
      if (!res.ok) break;
      const posts = await res.json();
      if (!Array.isArray(posts) || posts.length === 0) break;
      solarPosts += posts.length;

      for (const p of posts) {
        const parsed = parseEditorialTitle(p.title?.rendered, false);
        if (!parsed) continue;
        items.push({
          title: parsed.title,
          artist: parsed.artist,
          releaseDate: String(p.date || '').slice(0, 10),
          source: 'solar-latin-club',
          url: p.link,
          editorialHits: 1,
          sourceContext: 'salsa dura indie review'
        });
      }
    } catch (_) {
      break;
    }
  }

  // 3B. NewGenSalsa（2026 單曲＋每月 DJ 榜單表格）
  try {
    const res = await fetchJsonSafe(
      'https://www.newgensalsa.com/wp-json/wp/v2/posts?per_page=40&after=2026-06-01T00:00:00&_fields=date,title,link,content'
    );
    if (res.ok) {
      const posts = await res.json();
      if (Array.isArray(posts)) {
        newGenPosts = posts.length;
        for (const p of posts) {
          const postTitle = decodeHtmlEntities(p.title?.rendered || '');
          const postDate = String(p.date || '').slice(0, 10);

          if (/playlist/i.test(postTitle) && p.content?.rendered) {
            const styleHint = /dura/i.test(postTitle)
              ? 'dura'
              : /romantica|bolero/i.test(postTitle)
                ? 'romantica'
                : 'modern';
            const rowMatches = p.content.rendered.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
            for (const match of rowMatches) {
              const cells = Array.from(match[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)).map((c) =>
                decodeHtmlEntities(c[1])
              );
              // 榜單表格欄位為 [Pos, Song, Artist, Move, Status]
              if (cells.length >= 3 && /^\d+$/.test(cells[0]) && cells[1] && cells[2]) {
                items.push({
                  title: cells[1],
                  artist: cells[2],
                  releaseDate: postDate,
                  style: styleHint,
                  source: 'newgensalsa-chart',
                  url: p.link,
                  editorialHits: 1,
                  sourceContext: postTitle
                });
              }
            }
          } else {
            const parsed = parseEditorialTitle(postTitle, true);
            if (parsed) {
              items.push({
                title: parsed.title,
                artist: parsed.artist,
                releaseDate: postDate,
                source: 'newgensalsa',
                url: p.link,
                editorialHits: 1,
                sourceContext: 'newgensalsa release'
              });
            }
          }
        }
      }
    }
  } catch (_) {
    // 忽略編輯站單次錯誤
  }

  return {
    items,
    stats: {
      status: 'ok',
      solarPosts,
      newGenPosts,
      extractedItems: items.length
    }
  };
}

/**
 * 來源 4：MusicBrainz 開放曲庫（遵守每秒 1 次速率限制，遇 503 僅重試一次以免卡住）
 */
async function collectFromMusicBrainz() {
  const url =
    'https://musicbrainz.org/ws/2/release?query=(tag:salsa%20OR%20tag:timba%20OR%20tag:charanga)%20AND%20date:2026*&fmt=json&limit=40';

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const res = await fetchJsonSafe(url, {}, 9000);
      if (res.status === 503 && attempt === 1) {
        await sleep(1200);
        continue;
      }
      if (!res.ok) {
        return { items: [], stats: { status: 'degraded', httpStatus: res.status } };
      }
      const json = await res.json();
      const items = [];
      for (const rel of json.releases || []) {
        const date = String(rel.date || '').slice(0, 10);
        if (!date.startsWith('2026')) continue;
        const artist = (rel['artist-credit'] || []).map((a) => a.name).filter(Boolean).join(', ');
        if (!artist || !rel.title) continue;
        items.push({
          title: rel.title,
          artist,
          album: rel.title,
          releaseDate: date,
          source: 'musicbrainz',
          url: `https://musicbrainz.org/release/${rel.id}`,
          sourceContext: 'musicbrainz salsa timba'
        });
      }
      return { items, stats: { status: 'ok', count: items.length } };
    } catch (err) {
      if (attempt === 2) {
        return { items: [], stats: { status: 'degraded', error: err.message } };
      }
      await sleep(1100);
    }
  }
  return { items: [], stats: { status: 'degraded' } };
}

/**
 * 來源 5（可選）：Spotify Web API（提供 SPOTIFY_CLIENT_ID + SPOTIFY_CLIENT_SECRET 時自動啟用）
 */
async function collectFromSpotify() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return { items: [], stats: { status: 'skipped_no_credentials' } };
  }

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await fetchJsonSafe('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    });
    if (!tokenRes.ok) {
      return { items: [], stats: { status: 'error', httpStatus: tokenRes.status } };
    }
    const { access_token: token } = await tokenRes.json();
    const items = [];
    for (const q of ['genre:salsa year:2026', 'salsa 2026', 'timba 2026']) {
      const r = await fetchJsonSafe(
        `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=50`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!r.ok) continue;
      const data = await r.json();
      for (const t of data.tracks?.items || []) {
        const releaseDate = String(t.album?.release_date || '').slice(0, 10);
        if (!releaseDate.startsWith('2026')) continue;
        items.push({
          title: t.name,
          artist: (t.artists || []).map((a) => a.name).join(', '),
          album: t.album?.name || '',
          releaseDate,
          spotifyId: t.id,
          spotifyPopularity: Number(t.popularity || 0),
          previewUrl: t.preview_url || null,
          cover: t.album?.images?.[0]?.url || null,
          source: 'spotify',
          url: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`
        });
      }
    }
    return { items, stats: { status: 'ok', count: items.length } };
  } catch (err) {
    return { items: [], stats: { status: 'error', error: err.message } };
  }
}

/**
 * 來源 6（可選）：Discogs API（提供 DISCOGS_TOKEN 時自動啟用，專撈黑膠 7 吋獨立發片）
 */
async function collectFromDiscogs() {
  const token = process.env.DISCOGS_TOKEN;
  if (!token) {
    return { items: [], stats: { status: 'skipped_no_token' } };
  }

  try {
    const items = [];
    for (const style of ['Salsa', 'Guaguancó', 'Charanga']) {
      const url = `https://api.discogs.com/database/search?style=${encodeURIComponent(style)}&year=2026&per_page=40`;
      const res = await fetchJsonSafe(url, { headers: { Authorization: `Discogs token=${token}` } });
      if (!res.ok) continue;
      const json = await res.json();
      for (const r of json.results || []) {
        const parts = String(r.title || '').split(' - ');
        if (parts.length < 2) continue;
        items.push({
          title: parts.slice(1).join(' - ').trim(),
          artist: parts[0].trim(),
          releaseDate: '2026',
          source: 'discogs',
          url: r.uri ? `https://www.discogs.com${r.uri}` : '',
          sourceContext: style
        });
      }
    }
    return { items, stats: { status: 'ok', count: items.length } };
  } catch (err) {
    return { items: [], stats: { status: 'error', error: err.message } };
  }
}

/**
 * 來源 7：Bandcamp 偵測（嚴格遵守不繞過反爬蟲驗證牆之規範）
 */
async function probeBandcamp() {
  try {
    const res = await fetchJsonSafe(
      'https://bandcamp.com/api/discover/1/discover_web',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category_id: 0,
          tag_norm_names: ['salsa'],
          geoname_id: 0,
          slice: 'new',
          size: 10
        })
      },
      6000
    );
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        items: [],
        stats: {
          status: 'skipped_anti_bot',
          note: 'Bandcamp 回傳反爬蟲/HTML 頁面，遵循合規規範不予繞過；歡迎透過網站「遺珠提名」貼上 Bandcamp 網址投稿。'
        }
      };
    }
    const json = await res.json();
    const items = (json.results || []).map((r) => ({
      title: r.title,
      artist: r.band_name,
      releaseDate: '2026',
      source: 'bandcamp',
      url: r.item_url || '',
      sourceContext: 'bandcamp salsa'
    }));
    return { items, stats: { status: 'ok', count: items.length } };
  } catch (err) {
    return { items: [], stats: { status: 'skipped_anti_bot', error: err.message } };
  }
}

function formatMarkdownReport(payload, limit) {
  const newOnly = payload.candidates.filter((c) => !c.alreadyInBallot);
  const h2New = newOnly.filter((c) => c.isH2);
  const editorialNew = newOnly.filter((c) => c.editorialHits > 0);
  const overlaps = payload.candidates.filter((c) => c.alreadyInBallot);

  const lines = [
    '# 2026 Salsa / Timba 多源探索候選清單',
    '',
    `- **產生時間**：${payload.generatedAt}`,
    `- **現有投票名單曲數**：${payload.existingCount} 首（已自動標記重疊 ${overlaps.length} 首）`,
    `- **本次總探索去重後候選**：${payload.totalCandidates} 首（其中全新未入圍 **${newOnly.length}** 首，2026 下半年 7–12 月未入圍 **${h2New.length}** 首）`,
    '',
    '## 資料來源健康狀態',
    '',
    '| 來源 | 狀態 | 備註 |',
    '| :--- | :--- | :--- |'
  ];

  for (const [name, st] of Object.entries(payload.sources)) {
    lines.push(`| ${name} | \`${st.status}\` | ${JSON.stringify(st)} |`);
  }

  const pushTable = (title, rows) => {
    lines.push('', `## ${title}`, '');
    if (rows.length === 0) {
      lines.push('_目前無符合條件之曲目。_');
      return;
    }
    lines.push('| # | 發行日 | 藝人 | 曲名 | 風格 | 分數 | 來源 |');
    lines.push('| :---: | :--- | :--- | :--- | :--- | :---: | :--- |');
    rows.forEach((c, idx) => {
      const safeArtist = c.artist.replace(/\|/g, '/');
      const safeTitle = c.title.replace(/\|/g, '/');
      const link = c.sourceUrls[0] ? `[${safeTitle}](${c.sourceUrls[0]})` : safeTitle;
      lines.push(
        `| ${idx + 1} | \`${c.releaseDate}\` | ${safeArtist} | ${link} | \`${c.style}\` | ${c.score} | ${c.sources.join(', ')} |`
      );
    });
  };

  pushTable(`Top ${Math.min(limit, 50)} 全新遺珠（排除現有 32 首）`, newOnly.slice(0, Math.min(limit, 50)));
  pushTable('2026 下半年（7–12 月）重點新曲聚焦', h2New.slice(0, 40));
  pushTable('專業樂評與 DJ 榜單編輯精選（Solar Latin Club / NewGenSalsa）', editorialNew.slice(0, 35));

  return `${lines.join('\n')}\n`;
}

function parseArgs(argv) {
  const opts = {
    outDir: 'data',
    h2Only: false,
    limit: 100,
    help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--h2-only') opts.h2Only = true;
    else if (arg === '--out-dir' && argv[i + 1]) {
      opts.outDir = argv[i + 1];
      i += 1;
    } else if (arg === '--limit' && argv[i + 1]) {
      opts.limit = Math.max(10, Number(argv[i + 1]) || 100);
      i += 1;
    }
  }
  return opts;
}

async function runCli() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('用法: node scripts/discover-2026.mjs [--out-dir data] [--h2-only] [--limit 100]');
    return;
  }

  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const tracksFile = path.join(rootDir, 'public', 'tracks.json');
  const existingData = JSON.parse(readFileSync(tracksFile, 'utf8'));
  const existingTracks = Array.isArray(existingData.tracks) ? existingData.tracks : [];

  console.log('🔎 開始多源撈取 2026 Salsa / Timba 曲目...');

  const [deezerRes, itunesRes, editorialRes, mbRes, spotifyRes, discogsRes, bandcampRes] = await Promise.all([
    collectFromDeezer(),
    collectFromItunes(existingTracks),
    collectFromEditorialFeeds(),
    collectFromMusicBrainz(),
    collectFromSpotify(),
    collectFromDiscogs(),
    probeBandcamp()
  ]);

  const rawItems = [
    ...deezerRes.items,
    ...itunesRes.items,
    ...editorialRes.items,
    ...mbRes.items,
    ...spotifyRes.items,
    ...discogsRes.items,
    ...bandcampRes.items
  ];

  let candidates = mergeAndRankCandidates(rawItems, existingTracks);
  if (opts.h2Only) {
    candidates = candidates.filter((c) => c.isH2);
  }

  const output = {
    generatedAt: new Date().toISOString(),
    existingCount: existingTracks.length,
    totalRawItems: rawItems.length,
    totalCandidates: candidates.length,
    sources: {
      deezer: deezerRes.stats,
      itunes: itunesRes.stats,
      editorial: editorialRes.stats,
      musicbrainz: mbRes.stats,
      spotify: spotifyRes.stats,
      discogs: discogsRes.stats,
      bandcamp: bandcampRes.stats
    },
    candidates: candidates.slice(0, opts.limit)
  };

  const outPath = path.resolve(rootDir, opts.outDir);
  mkdirSync(outPath, { recursive: true });
  const jsonFile = path.join(outPath, 'candidates-2026.json');
  const mdFile = path.join(outPath, 'candidates-2026.md');

  writeFileSync(jsonFile, JSON.stringify(output, null, 2), 'utf8');
  writeFileSync(mdFile, formatMarkdownReport(output, opts.limit), 'utf8');

  console.log(`✅ 探索完成！共整理 ${output.totalCandidates} 首去重候選（輸出前 ${output.candidates.length} 首）`);
  console.log(`   JSON: ${path.relative(rootDir, jsonFile)}`);
  console.log(`   MD  : ${path.relative(rootDir, mdFile)}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli().catch((err) => {
    console.error('❌ 探索腳本失敗:', err);
    process.exitCode = 1;
  });
}
