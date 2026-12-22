/*
 * 品牌識別 Favicon 契約測試（使用 Node 內建 node:test，零外部依賴）
 * 目的：確保 favicon.svg 維持純向量繪製（不依賴系統 Emoji 或 <text>）、保留品牌三色，
 * 且主票選頁與戰況頁皆掛載 ?v=2 快取清除參數，避免使用者看到舊版 💃 圖示。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const faviconSvg = fs.readFileSync(path.join(ROOT, 'public/favicon.svg'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
const resultsHtml = fs.readFileSync(path.join(ROOT, 'public/results.html'), 'utf8');

test('public/favicon.svg uses pure vector graphics and Vinyl Club brand palette without emoji text', () => {
  assert.match(faviconSvg, /<svg\b[^>]*viewBox="0 0 64 64"/i);
  assert.equal(/<text\b/i.test(faviconSvg), false, 'favicon.svg must not rely on OS font <text> rendering');
  assert.equal(faviconSvg.includes('💃'), false, 'favicon.svg must not fall back to generic dancer emoji');

  // 驗證黑膠底色、Salsa 陶紅與暖銅金三個核心品牌色皆存在
  for (const hex of ['#14110f', '#e54d35', '#eab349']) {
    assert.ok(faviconSvg.toLowerCase().includes(hex), `Expected brand color ${hex} in favicon.svg`);
  }
});

test('both index.html and results.html reference favicon.svg?v=2 for cache busting', () => {
  assert.match(indexHtml, /<link\b[^>]*rel="icon"[^>]*href="favicon\.svg\?v=2"/i);
  assert.match(resultsHtml, /<link\b[^>]*rel="icon"[^>]*href="favicon\.svg\?v=2"/i);
});
