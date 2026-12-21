#!/usr/bin/env node
/**
 * 2026 Salsa Music Award — IG Reel (9:16) 自動生成腳本
 * 為什麼改採「HTML/CSS + Chrome Headless 截圖 + FFmpeg 動態轉場」而非純 FFmpeg drawtext：
 * 1. 本機 FFmpeg 並未編譯 drawtext 濾鏡，且直接用文字濾鏡極難做出黑膠唱片質感、圓角專輯封面牆與中英雙語排版。
 * 2. 透過 Chrome Headless 渲染 1080×1920 靜態頁框（內嵌 Base64 真實專輯封面避開載入時序問題），
 *    再交由 FFmpeg 加上 2 倍超取樣 Ken Burns 縮放與 xfade 滑順轉場，能同時兼顧設計精細度與 IG 原生相容規格。
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROMO_DIR = path.join(ROOT_DIR, 'promo');
const TMP_DIR = path.join(PROMO_DIR, '.tmp');

const WALL_TRACK_IDS = [
  'realidad-es',
  'la-lucha',
  '5-minutos',
  'fantasia',
  'cepillo-y-pasta',
  'quien',
  'azucar',
  'como-en-el-idilio',
  'escucha-este-son-montuno',
  'la-reina-del-tambor',
  'oiga-mire-vea-guayacan',
  'sincronia'
];

const AUDIO_TRACK_IDS = ['azucar', 'la-lucha', 'cepillo-y-pasta', '5-minutos'];

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function downloadAsBase64DataUri(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Image fetch failed (${res.status}): ${url}`);
  const mime = res.headers.get('content-type') || 'image/jpeg';
  const buf = Buffer.from(await res.arrayBuffer());
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function downloadFile(url, destPath) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Audio fetch failed (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(destPath, buf);
}

/**
 * 所有畫面共用的 1080×1920 Vinyl Club Editorial CSS，並嚴守 IG Reels 安全邊距
 * （避開上方帳號列、右側愛心留言欄與下方字幕遮罩區）。
 */
function wrapSlideHtml(bodyHtml, slideIdx) {
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    background: #14110f;
    color: #f6f0e6;
    font-family: "PingFang TC", "Hiragino Sans CNS", "Heiti TC", "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .frame {
    position: relative;
    width: 1080px;
    height: 1920px;
    padding: 210px 128px 400px 76px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    background:
      radial-gradient(circle at 82% 18%, rgba(229, 77, 53, 0.24), transparent 44%),
      radial-gradient(circle at 18% 78%, rgba(234, 179, 73, 0.16), transparent 46%),
      linear-gradient(165deg, #1b1613 0%, #14110f 52%, #0e0b09 100%);
  }
  .grain {
    position: absolute;
    inset: 0;
    background-image: radial-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 0);
    background-size: 24px 24px;
    pointer-events: none;
  }
  .top-brand {
    position: absolute;
    top: 148px;
    left: 76px;
    right: 128px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: "SF Mono", Menlo, Monaco, monospace;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: #cbbba8;
  }
  .brand-left {
    display: inline-flex;
    align-items: center;
    gap: 14px;
  }
  .live-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #e54d35;
    box-shadow: 0 0 18px #e54d35;
  }
  .progress-dots {
    display: flex;
    gap: 8px;
  }
  .progress-dots span {
    width: 24px;
    height: 6px;
    border-radius: 99px;
    background: rgba(246, 240, 230, 0.18);
  }
  .progress-dots span.is-on {
    width: 44px;
    background: #eab349;
  }
  .kicker {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    align-self: flex-start;
    padding: 10px 22px;
    border-radius: 999px;
    background: rgba(229, 77, 53, 0.16);
    border: 1.5px solid rgba(229, 77, 53, 0.55);
    color: #ff9a88;
    font-family: "SF Mono", Menlo, monospace;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 0.09em;
    margin-bottom: 28px;
  }
  .kicker.is-gold {
    background: rgba(234, 179, 73, 0.14);
    border-color: rgba(234, 179, 73, 0.55);
    color: #f6cf77;
  }
  h1 {
    font-size: 82px;
    line-height: 1.16;
    font-weight: 900;
    letter-spacing: -0.02em;
    margin-bottom: 26px;
  }
  h2 {
    font-size: 64px;
    line-height: 1.18;
    font-weight: 900;
    margin-bottom: 22px;
  }
  .accent-salsa { color: #e54d35; }
  .accent-gold { color: #eab349; }
  .lead {
    font-size: 34px;
    line-height: 1.5;
    color: #d7c9b8;
    font-weight: 500;
  }
  .vinyl-stage {
    position: relative;
    margin: 46px auto 40px;
    width: 440px;
    height: 440px;
    border-radius: 50%;
    background:
      radial-gradient(circle at 50% 50%, #e54d35 0 18%, #14110f 18.5% 21%,
        #191513 21.5% 36%, rgba(255,255,255,0.08) 36.2% 37%,
        #151210 37.2% 54%, rgba(255,255,255,0.07) 54.2% 55%,
        #171311 55.2% 72%, rgba(255,255,255,0.08) 72.2% 73%,
        #120f0d 73.2% 96%, #2b231e 96.5% 100%);
    box-shadow: 0 28px 90px rgba(0, 0, 0, 0.72), 0 0 80px rgba(229, 77, 53, 0.25);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .vinyl-core {
    position: relative;
    width: 176px;
    height: 176px;
    border-radius: 50%;
    background: linear-gradient(145deg, #e54d35, #b83420);
    border: 4px solid #eab349;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 26px 0;
    text-align: center;
    box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.35);
  }
  .vinyl-core strong {
    font-size: 36px;
    font-weight: 900;
    color: #fff6ea;
    line-height: 1;
  }
  .vinyl-core span {
    font-family: "SF Mono", Menlo, monospace;
    font-size: 15px;
    letter-spacing: 0.12em;
    color: #ffe3a8;
    font-weight: 700;
  }
  .vinyl-hole {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #14110f;
    border: 2px solid rgba(255, 255, 255, 0.35);
  }
  .stat-row {
    display: flex;
    gap: 18px;
    margin-top: 12px;
  }
  .stat-pill {
    flex: 1;
    padding: 20px 22px;
    border-radius: 22px;
    background: rgba(34, 28, 24, 0.92);
    border: 1px solid rgba(234, 179, 73, 0.28);
  }
  .stat-pill .num {
    font-family: "SF Mono", Menlo, monospace;
    font-size: 40px;
    font-weight: 800;
    color: #eab349;
    line-height: 1.1;
  }
  .stat-pill .lbl {
    margin-top: 6px;
    font-size: 23px;
    color: #cbbba8;
    font-weight: 600;
  }
  .cover-wall {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 18px;
    margin: 30px 0 32px;
  }
  .cover-tile {
    aspect-ratio: 1 / 1;
    border-radius: 20px;
    overflow: hidden;
    border: 2px solid rgba(246, 240, 230, 0.14);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
  }
  .cover-tile img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .style-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
  }
  .style-tag {
    padding: 12px 22px;
    border-radius: 999px;
    font-size: 24px;
    font-weight: 700;
    background: rgba(41, 34, 29, 0.95);
    border: 1px solid rgba(246, 240, 230, 0.18);
    color: #f6f0e6;
  }
  .style-tag.is-hot {
    background: rgba(229, 77, 53, 0.2);
    border-color: rgba(229, 77, 53, 0.65);
    color: #ffb0a1;
  }
  .track-list {
    display: flex;
    flex-direction: column;
    gap: 22px;
    margin-top: 18px;
  }
  .track-row {
    display: flex;
    align-items: center;
    gap: 24px;
    padding: 20px;
    border-radius: 26px;
    background: rgba(31, 26, 22, 0.94);
    border: 1.5px solid rgba(246, 240, 230, 0.14);
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
  }
  .track-row img {
    width: 162px;
    height: 162px;
    border-radius: 18px;
    object-fit: cover;
    flex-shrink: 0;
  }
  .track-meta {
    flex: 1;
    min-width: 0;
  }
  .track-badge {
    display: inline-block;
    padding: 6px 14px;
    border-radius: 999px;
    font-size: 20px;
    font-weight: 700;
    margin-bottom: 10px;
    background: rgba(234, 179, 73, 0.18);
    border: 1px solid rgba(234, 179, 73, 0.55);
    color: #f6cf77;
  }
  .track-badge.is-dura {
    background: rgba(229, 77, 53, 0.2);
    border-color: rgba(229, 77, 53, 0.55);
    color: #ffa595;
  }
  .track-badge.is-timba {
    background: rgba(65, 184, 131, 0.18);
    border-color: rgba(65, 184, 131, 0.5);
    color: #93ecc2;
  }
  .track-name {
    font-size: 36px;
    font-weight: 800;
    color: #f6f0e6;
    line-height: 1.22;
    margin-bottom: 8px;
  }
  .track-artist {
    font-size: 26px;
    color: #c2b29f;
    font-weight: 600;
  }
  .step-cards {
    display: flex;
    flex-direction: column;
    gap: 24px;
    margin-top: 24px;
  }
  .step-card {
    display: flex;
    align-items: center;
    gap: 26px;
    padding: 28px 30px;
    border-radius: 28px;
    background: rgba(31, 26, 22, 0.94);
    border: 1.5px solid rgba(234, 179, 73, 0.28);
  }
  .step-num {
    width: 84px;
    height: 84px;
    border-radius: 22px;
    background: linear-gradient(135deg, #e54d35, #c43722);
    color: #fff8ef;
    font-family: "SF Mono", Menlo, monospace;
    font-size: 36px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .step-title {
    font-size: 36px;
    font-weight: 800;
    margin-bottom: 8px;
    color: #f6f0e6;
  }
  .step-sub {
    font-size: 26px;
    color: #cbbba8;
    line-height: 1.4;
  }
  .feature-box {
    margin-top: 24px;
    padding: 32px;
    border-radius: 28px;
    background: rgba(33, 27, 23, 0.95);
    border: 1.5px solid rgba(234, 179, 73, 0.35);
  }
  .feature-box h3 {
    font-size: 38px;
    font-weight: 800;
    color: #eab349;
    margin-bottom: 12px;
  }
  .feature-box p {
    font-size: 28px;
    line-height: 1.45;
    color: #e4d8c8;
  }
  .cta-url {
    margin-top: 24px;
    padding: 26px 32px;
    border-radius: 999px;
    background: linear-gradient(90deg, #eab349, #f5c969);
    color: #19130f;
    font-family: "SF Mono", Menlo, monospace;
    font-size: 34px;
    font-weight: 800;
    text-align: center;
    box-shadow: 0 18px 50px rgba(234, 179, 73, 0.35);
  }
  .cta-sub {
    margin-top: 24px;
    font-size: 30px;
    font-weight: 700;
    text-align: center;
    color: #f6f0e6;
  }
  .bottom-meta {
    position: absolute;
    left: 76px;
    right: 128px;
    bottom: 336px;
    display: flex;
    justify-content: space-between;
    font-family: "SF Mono", Menlo, monospace;
    font-size: 20px;
    color: #9e8e7b;
    border-top: 1px solid rgba(246, 240, 230, 0.12);
    padding-top: 16px;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="grain"></div>
    <div class="top-brand">
      <div class="brand-left">
        <span class="live-dot"></span>
        <span>SALSA MUSIC AWARD · 2026</span>
      </div>
      <div class="progress-dots">
        ${Array.from({ length: 7 }, (_, i) => `<span class="${i === slideIdx ? 'is-on' : ''}"></span>`).join('')}
      </div>
    </div>
    ${bodyHtml}
    <div class="bottom-meta">
      <span>1ST EDITION · 50 TRACKS</span>
      <span>VOTE 12.22 – 12.31</span>
    </div>
  </div>
</body>
</html>`;
}

function buildSlidesHtml(tracksById, coverDataUris) {
  const slide1 = `
    <div class="kicker">2026 年度 Salsa 音樂獎開投</div>
    <h1>2026 今年哪 <span class="accent-salsa">3 首</span> Salsa<br>讓你跳到不想下舞池？</h1>
    <p class="lead">50 首 2026 嚴選新曲 · 全球舞友單輪票選正式開跑！</p>
    <div class="vinyl-stage">
      <div class="vinyl-core">
        <strong>2026</strong>
        <span>TOP 3 VOTE</span>
      </div>
      <div class="vinyl-hole"></div>
    </div>
    <div class="stat-row">
      <div class="stat-pill">
        <div class="num">50</div>
        <div class="lbl">2026 精選入圍</div>
      </div>
      <div class="stat-pill">
        <div class="num">60s</div>
        <div class="lbl">免登入直接投票</div>
      </div>
      <div class="stat-pill">
        <div class="num">TOP 10</div>
        <div class="lbl">1/3 公開揭曉</div>
      </div>
    </div>
  `;

  const wallImgs = WALL_TRACK_IDS.map((id) => {
    const tr = tracksById.get(id);
    const src = coverDataUris.get(id);
    return `<div class="cover-tile"><img src="${src}" alt="${escapeHtml(tr.title)}"></div>`;
  }).join('');

  const slide2 = `
    <div class="kicker is-gold">JAN – DEC 2026 · 全年度涵蓋</div>
    <h2>橫跨 1–12 月<br><span class="accent-gold">50 首</span>年度代表作</h2>
    <p class="lead">從現場播歌年度歌單、Latin Grammy 入圍作到年底最新單曲一次聽完。</p>
    <div class="cover-wall">${wallImgs}</div>
    <div class="style-tags">
      <span class="style-tag is-hot">Salsa Dura · 17</span>
      <span class="style-tag">Timba / Son · 13</span>
      <span class="style-tag">Romántica · 9</span>
      <span class="style-tag">Modern · 7</span>
      <span class="style-tag">Charanga · 4</span>
    </div>
  `;

  const cardHtml = (id, badgeText, badgeClass) => {
    const tr = tracksById.get(id);
    const src = coverDataUris.get(id);
    return `
      <div class="track-row">
        <img src="${src}" alt="${escapeHtml(tr.title)}">
        <div class="track-meta">
          <span class="track-badge ${badgeClass}">${escapeHtml(badgeText)}</span>
          <div class="track-name">${escapeHtml(tr.title)}</div>
          <div class="track-artist">${escapeHtml(tr.artist)}</div>
        </div>
      </div>
    `;
  };

  const slide3 = `
    <div class="kicker">DURA &amp; LATIN GRAMMY '26</div>
    <h2>從 <span class="accent-gold">Latin Grammy</span><br>到 12 月最新硬派 Dura</h2>
    <p class="lead">下半年發片潮同步補齊，每一張點開都能直接試聽。</p>
    <div class="track-list">
      ${cardHtml('realidad-es', "✦ Latin Grammy '26 入圍", '')}
      ${cardHtml('la-lucha', '2026-12-18 · 紐約 20 週年大碟', 'is-dura')}
      ${cardHtml('5-minutos', "✦ Latin Grammy '26 入圍", '')}
    </div>
  `;

  const slide4 = `
    <div class="kicker is-gold">CUBA · CALI · PERU</div>
    <h2>古巴 Timba × Cali<br>× <span class="accent-salsa">秘魯 Salsa</span> 全收錄</h2>
    <p class="lead">不只主流串流榜，把世界各地舞池真正在跳的歌都找出來。</p>
    <div class="track-list">
      ${cardHtml('fantasia', '古巴 Havana D’Primera · Timba', 'is-timba')}
      ${cardHtml('cepillo-y-pasta', '2026-08 · Maykel Blanco 新單曲', 'is-timba')}
      ${cardHtml('quien', '秘魯 Salsa 女聲代表 · 2026', 'is-dura')}
    </div>
  `;

  const slide5 = `
    <div class="kicker">3 STEPS · 邊聽邊投</div>
    <h2>不用登入！<br><span class="accent-gold">三步驟</span>領取限動圖卡</h2>
    <div class="step-cards">
      <div class="step-card">
        <div class="step-num">01</div>
        <div>
          <div class="step-title">一鍵 30 秒試聽 ＋ YouTube</div>
          <div class="step-sub">按一下封面立刻出聲，切換歌曲不中斷挑選進度。</div>
        </div>
      </div>
      <div class="step-card">
        <div class="step-num">02</div>
        <div>
          <div class="step-title">把最愛放入 3 格黑膠槽</div>
          <div class="step-sub">依曲風篩選或搜尋歌名，選出今年最打動你的 3 首。</div>
        </div>
      </div>
      <div class="step-card">
        <div class="step-num">03</div>
        <div>
          <div class="step-title">生成 9:16 專屬 IG 限動圖卡</div>
          <div class="step-sub">送出選票立即下載 Top 3 分享圖片，Tag 舞友接力！</div>
        </div>
      </div>
    </div>
  `;

  const slide6 = `
    <div class="kicker is-gold">COMMUNITY RADAR + LIVE STATS</div>
    <h2>你的愛歌沒在上面？<br><span class="accent-salsa">直接去遺珠池提名！</span></h2>
    <div class="feature-box">
      <h3>＋ 2026 遺珠提名池</h3>
      <p>貼上 Spotify 或 YouTube 連結自動帶入歌名，還能幫其他舞友推薦的好歌按 +1 附議！</p>
    </div>
    <div class="feature-box">
      <h3>📊 即時戰況排行榜 (/results)</h3>
      <p>投完票立刻查看 Top 3 領先曲目、Top 10 入選線與全球舞圈地區分布。</p>
    </div>
  `;

  const slide7 = `
    <div class="kicker">FINAL ROUND · 12.22 – 12.31</div>
    <h2>現在就投下你的<br><span class="accent-gold">2026 年度 Top 3</span></h2>
    <p class="lead">2027.01.03 公開年度 Top 10 總榜，台灣＆全球舞友一起來投票！</p>
    <div class="vinyl-stage" style="width:340px;height:340px;margin:28px auto 24px;">
      <div class="vinyl-core" style="width:146px;height:146px;padding:20px 0;">
        <strong style="font-size:30px;">TOP 3</strong>
        <span style="font-size:12px;">VOTE NOW</span>
      </div>
      <div class="vinyl-hole"></div>
    </div>
    <div class="cta-url">salsa-awards-2026.pages.dev</div>
    <div class="cta-sub">點擊主頁 Bio 連結 / 留言「SALSA」領取網址 ↓</div>
  `;

  return [slide1, slide2, slide3, slide4, slide5, slide6, slide7].map((body, idx) =>
    wrapSlideHtml(body, idx)
  );
}

async function main() {
  if (!existsSync(CHROME_BIN)) {
    throw new Error(`Chrome binary not found at ${CHROME_BIN}`);
  }

  mkdirSync(TMP_DIR, { recursive: true });
  const tracksData = JSON.parse(readFileSync(path.join(ROOT_DIR, 'public', 'tracks.json'), 'utf8'));
  const tracksById = new Map(tracksData.tracks.map((t) => [t.id, t]));

  console.log('🎨 下載 12 張真實專輯封面（轉換為 Base64 確保離線渲染零缺圖）...');
  const coverDataUris = new Map();
  await Promise.all(
    WALL_TRACK_IDS.map(async (id) => {
      const tr = tracksById.get(id);
      if (!tr) throw new Error(`Missing track id in tracks.json: ${id}`);
      const dataUri = await downloadAsBase64DataUri(tr.cover);
      coverDataUris.set(id, dataUri);
    })
  );

  console.log('🖼️ 使用 Chrome Headless 渲染 7 張 1080×1920 高解析圖卡...');
  const slidesHtml = buildSlidesHtml(tracksById, coverDataUris);
  const pngPaths = [];

  for (let i = 0; i < slidesHtml.length; i += 1) {
    const htmlPath = path.join(TMP_DIR, `slide-${i + 1}.html`);
    const pngPath = path.join(TMP_DIR, `slide-${i + 1}.png`);
    writeFileSync(htmlPath, slidesHtml[i], 'utf8');
    execFileSync(
      CHROME_BIN,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--window-size=1080,1920',
        '--force-device-scale-factor=1',
        '--virtual-time-budget=2000',
        `--screenshot=${pngPath}`,
        `file://${htmlPath}`
      ],
      { stdio: 'pipe' }
    );
    pngPaths.push(pngPath);
  }

  copyFileSync(pngPaths[0], path.join(PROMO_DIR, 'reel-cover.png'));

  console.log('🎵 下載 4 段 2026 試聽音檔並混音串燒成 23 秒 Medley...');
  const audioFiles = [];
  for (let i = 0; i < AUDIO_TRACK_IDS.length; i += 1) {
    const id = AUDIO_TRACK_IDS[i];
    const tr = tracksById.get(id);
    if (!tr || !tr.previewUrl) throw new Error(`Missing previewUrl for ${id}`);
    const ext = tr.previewUrl.includes('.m4a') ? 'm4a' : 'mp3';
    const dest = path.join(TMP_DIR, `clip-${i + 1}.${ext}`);
    await downloadFile(tr.previewUrl, dest);
    audioFiles.push(dest);
  }

  const medleyPath = path.join(TMP_DIR, 'medley.m4a');
  const durations = [3.4, 3.6, 3.6, 3.6, 3.6, 3.4, 4.2];
  const fade = 0.35;
  const totalVideoSec = Number(
    (durations.reduce((a, b) => a + b, 0) - fade * (durations.length - 1)).toFixed(2)
  );

  // 每段取從第 2 秒起的 6.2 秒主節奏段，再以 0.55 秒三角交叉淡入串接並做響度標準化 (-14 LUFS)
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-ss', '2', '-t', '6.2', '-i', audioFiles[0],
      '-ss', '2', '-t', '6.2', '-i', audioFiles[1],
      '-ss', '2', '-t', '6.2', '-i', audioFiles[2],
      '-ss', '2', '-t', '6.2', '-i', audioFiles[3],
      '-filter_complex',
      `[0:a][1:a]acrossfade=d=0.55:c1=tri:c2=tri[a01];` +
      `[a01][2:a]acrossfade=d=0.55:c1=tri:c2=tri[a02];` +
      `[a02][3:a]acrossfade=d=0.55:c1=tri:c2=tri,atrim=0:${totalVideoSec},` +
      `afade=t=in:st=0:d=0.35,afade=t=out:st=${(totalVideoSec - 1.2).toFixed(2)}:d=1.2,` +
      `loudnorm=I=-14:TP=-1.5:LRA=11[aout]`,
      '-map', '[aout]',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '44100',
      medleyPath
    ],
    { stdio: 'pipe' }
  );

  console.log('🎬 合成動態轉場 9:16 IG Reel（有聲版 ＋ 無聲配樂版）...');
  const videoInputs = [];
  const filterParts = [];
  const fps = 30;

  durations.forEach((sec, i) => {
    // 單張 PNG 直接送入 zoompan，絕不搭配 -loop 1（否則每幀都會再乘以 d 造成影片暴增百倍）
    videoInputs.push('-i', pngPaths[i]);
    const frames = Math.round(sec * fps);
    const zoomExpr = i % 2 === 0
      ? `1+0.035*(on/${frames})`
      : `1.035-0.035*(on/${frames})`;
    filterParts.push(
      `[${i}:v]scale=1440:2560:flags=bilinear,zoompan=z='${zoomExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps},setsar=1[v${i}]`
    );
  });

  const transitions = ['fade', 'smoothleft', 'slideright', 'fade', 'smoothleft', 'fade'];
  let runningLen = durations[0];
  let prevTag = 'v0';
  for (let i = 1; i < durations.length; i += 1) {
    const offset = (runningLen - fade).toFixed(2);
    const outTag = i === durations.length - 1 ? 'vout' : `vx${i}`;
    filterParts.push(
      `[${prevTag}][v${i}]xfade=transition=${transitions[i - 1]}:duration=${fade}:offset=${offset}[${outTag}]`
    );
    runningLen = runningLen + durations[i] - fade;
    prevTag = outTag;
  }

  const nosoundMp4 = path.join(PROMO_DIR, 'salsa-awards-2026-reel-nosound.mp4');
  const soundMp4 = path.join(PROMO_DIR, 'salsa-awards-2026-reel.mp4');

  execFileSync(
    'ffmpeg',
    [
      '-y',
      ...videoInputs,
      '-filter_complex',
      filterParts.join(';'),
      '-map', '[vout]',
      '-an',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-profile:v', 'high',
      '-level', '4.1',
      '-preset', 'faster',
      '-crf', '20',
      '-movflags', '+faststart',
      nosoundMp4
    ],
    { stdio: 'pipe' }
  );

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i', nosoundMp4,
      '-i', medleyPath,
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      '-movflags', '+faststart',
      soundMp4
    ],
    { stdio: 'pipe' }
  );

  // 清除暫存檔，僅保留成品影片與封面
  rmSync(TMP_DIR, { recursive: true, force: true });

  console.log('✅ IG Reel 生成完成！');
  console.log(`   有聲混音版：${path.relative(ROOT_DIR, soundMp4)}`);
  console.log(`   無聲配樂版：${path.relative(ROOT_DIR, nosoundMp4)}`);
  console.log(`   Reel 封面 ：${path.relative(ROOT_DIR, path.join(PROMO_DIR, 'reel-cover.png'))}`);
}

main().catch((err) => {
  console.error('❌ IG Reel 生成失敗:', err);
  process.exitCode = 1;
});
