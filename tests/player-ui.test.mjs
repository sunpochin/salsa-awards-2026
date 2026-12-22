/*
 * 非阻塞浮動 YouTube 迷你播放器 UI 契約測試（使用 Node 內建 node:test，零外部依賴）
 * 目的：確保首屏維持零 iframe、封面與主按鈕預設觸發單例浮動 YouTube 播放器，
 * 且收合與效能防護（無 backdrop-filter、不以 display:none 隱藏 iframe）不被迴歸破壞。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const indexHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
const stylesCss = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');

test('public/index.html has zero initial iframes and uses floating #yt-mini-player instead of modal dialog', () => {
  assert.equal(/<iframe\b/i.test(indexHtml), false, 'Initial HTML must contain zero <iframe> elements');
  assert.equal(indexHtml.includes('id="youtube-dialog"'), false, 'Legacy #youtube-dialog modal should be removed');

  const asideMatch = indexHtml.match(/<aside\b[^>]*id="yt-mini-player"[^>]*>/i);
  assert.ok(asideMatch, 'Expected <aside id="yt-mini-player">');
  assert.ok(/\bhidden\b/i.test(asideMatch[0]), '#yt-mini-player should start hidden on initial load');

  for (const id of [
    'yt-embed-slot',
    'yt-player-collapse',
    'yt-player-close',
    'yt-player-pick-btn',
    'yt-player-ext-link'
  ]) {
    assert.ok(indexHtml.includes(`id="${id}"`), `Missing #${id} inside #yt-mini-player`);
  }
});

test('public/app.js sets YouTube cover click as default, enforces single iframe with safe referrerPolicy, and unloads on close', () => {
  assert.match(appJs, /coverPlayBtn\.className\s*=\s*'cover-play-btn'/);
  assert.match(appJs, /coverPlayBtn\.addEventListener\('click',\s*\(\)\s*=>\s*toggleYoutubePlayer\(track\)\)/);
  assert.match(appJs, /mediaRow\.append\(ytBtn,\s*spBtn\)/);
  assert.match(appJs, /https:\/\/www\.youtube-nocookie\.com\/embed\/\$\{track\.youtubeId\}/);
  assert.match(appJs, /iframe\.referrerPolicy\s*=\s*'strict-origin-when-cross-origin'/);
  assert.match(appJs, /function closeYoutubePlayer\(\)\s*\{[\s\S]*?el\.ytEmbedSlot\.innerHTML\s*=\s*''/);
});

test('public/styles.css styles .yt-mini-player without backdrop-filter and collapses via max-height: 0', () => {
  const miniPlayerBlock = stylesCss.match(/\.yt-mini-player\s*\{[\s\S]*?\}/);
  assert.ok(miniPlayerBlock, 'Expected .yt-mini-player rule in public/styles.css');
  assert.equal(/backdrop-filter/i.test(miniPlayerBlock[0]), false, '.yt-mini-player must not use backdrop-filter');

  const collapsedBlock = stylesCss.match(/\.yt-mini-player\.is-collapsed\s+\.yt-mini-stage\s*\{[\s\S]*?\}/);
  assert.ok(collapsedBlock, 'Expected .yt-mini-player.is-collapsed .yt-mini-stage rule');
  assert.match(collapsedBlock[0], /max-height:\s*0\b/);
  assert.equal(/display:\s*none/i.test(collapsedBlock[0]), false, 'Collapsed stage must not use display: none');
});

test('public/app.js displays full YYYY-MM-DD releaseDate on track cards without YYYY-MM truncation', () => {
  assert.match(appJs, /month\.textContent\s*=\s*track\.releaseDate\s*;/);
  assert.equal(/track\.releaseDate\.slice\(0,\s*7\)/.test(appJs), false, 'releaseDate should not be truncated to YYYY-MM');
  const releaseMonthBlock = stylesCss.match(/\.release-month\s*\{[\s\S]*?\}/);
  assert.ok(releaseMonthBlock, 'Expected .release-month rule in public/styles.css');
  assert.match(releaseMonthBlock[0], /white-space:\s*nowrap\b/);
});
