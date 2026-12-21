/*
 * scripts/discover-2026.mjs 單元測試（純本地斷言，不發出外部網路請求）
 * 目的：確保老歌 Remaster 過濾、跨來源重音符號去重與現有 32 首重疊標記邏輯正確。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildDedupKey,
  inferStyle,
  isRemasterOrReissue,
  mergeAndRankCandidates
} from '../scripts/discover-2026.mjs';

test('isRemasterOrReissue rejects remasters, greatest hits, historical years, and non-2026 dates', () => {
  assert.equal(isRemasterOrReissue('Lloraras (Remastered)', 'Best Of', '2026-05-01'), true);
  assert.equal(isRemasterOrReissue('Idilio', 'Grandes Éxitos de la Salsa', '2026-04-12'), true);
  assert.equal(isRemasterOrReissue('La Rebelión 1986', 'Clásicos', '2026-08-01'), true);
  assert.equal(isRemasterOrReissue('Nueva Canción', 'Álbum 2025', '2025-11-20'), true);
  assert.equal(isRemasterOrReissue('Llegó La Puertorriqueña', 'Llegó La Puertorriqueña - Single', '2026-12-11'), false);
  assert.equal(isRemasterOrReissue('Guayacán 40 Años Después', 'Guayacán 40 Años Después', '2026-10-23'), false);
});

test('mergeAndRankCandidates deduplicates accents across sources and marks ballot overlaps', () => {
  const tracksData = JSON.parse(readFileSync(new URL('../public/tracks.json', import.meta.url), 'utf8'));
  const raw = [
    {
      title: '5 Minutos',
      artist: 'Luis Figueroa',
      album: 'El Relevo',
      releaseDate: '2026-05-28',
      source: 'itunes-us'
    },
    {
      title: 'Elegía Para Un Corazón',
      artist: 'Eduardo Moreno & Okocán',
      releaseDate: '2026-12-18',
      source: 'solar-latin-club',
      editorialHits: 1
    },
    {
      title: 'Elegia Para Un Corazon',
      artist: 'Eduardo Moreno',
      album: 'Elegía Para Un Corazón - Single',
      releaseDate: '2026-12-18',
      source: 'deezer',
      playlistCount: 3,
      deezerRank: 420000
    },
    {
      title: 'Pedro Navaja (Remastered)',
      artist: 'Rubén Blades',
      album: 'Salsa Clásica 2026',
      releaseDate: '2026-06-01',
      source: 'deezer'
    }
  ];

  const ranked = mergeAndRankCandidates(raw, tracksData.tracks);
  assert.equal(ranked.length, 2, 'Should filter remaster and merge accented duplicates');

  const top = ranked[0];
  assert.equal(top.artist, 'Eduardo Moreno & Okocán');
  assert.equal(top.alreadyInBallot, false);
  assert.equal(top.isH2, true);
  assert.deepEqual(top.sources, ['solar-latin-club', 'deezer']);

  const overlap = ranked.find((c) => c.key === buildDedupKey('Luis Figueroa', '5 Minutos'));
  assert.ok(overlap);
  assert.equal(overlap.alreadyInBallot, true);
});

test('inferStyle maps keywords to site styles cleanly', () => {
  assert.equal(inferStyle('Cepillo y Pasta - Timba Cubana'), 'timba');
  assert.equal(inferStyle('Charangueando con flauta y violin'), 'charanga');
  assert.equal(inferStyle('Salsa Dura y Guaguancó pa Cali'), 'dura');
  assert.equal(inferStyle('Crónica de un viejo amor romántica'), 'romantica');
});
