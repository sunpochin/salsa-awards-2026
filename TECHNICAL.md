# Technical Architecture — 2026 Salsa Music Award

## 1. 系統架構總覽
本專案採用 **Cloudflare Pages（靜態資源）＋ Pages Functions（`/api/ballot`、`/api/stats`）＋ Cloudflare D1（APAC SQLite）** 的單倉全端無伺服器架構，免除外部資料庫憑證與跨網域 CORS 複雜度。

```text
Browser ──GET /──────────────▶ Cloudflare Pages CDN (public/)
Browser ──GET /results───────▶ Cloudflare Pages CDN (public/results.html)
Browser ──GET /api/ballot────▶ Pages Function (functions/api/ballot.js) ──▶ D1 (ballots)
Browser ──POST /api/ballot───▶ Pages Function (HttpOnly Cookie + UNIQUE) ─▶ D1 (ballots)
Browser ──GET /api/stats─────▶ Pages Function (functions/api/stats.js)  ──▶ D1 (去識別化聚合查詢)
Admin   ──./scripts/tally.sh─▶ wrangler d1 execute --remote (唯讀統計)
```

## 2. 關鍵設計決策

### 2.1 無登入匿名防重投機制（HttpOnly Cookie + D1 UNIQUE + Edge Geo）
- **HttpOnly Cookie**：`POST /api/ballot` 成功寫入後核發 `sma2026_voter`（`HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`），前端 JS 無法讀取或偽造既有 token，重新整理頁面時一律以伺服器 `GET /api/ballot` 為準。
- **資料庫唯一約束**：`ballots.voter_token` 設為 `UNIQUE`，即使遇到併發重送，SQLite 仍能保證單一 token 僅寫入一筆，並由 API 回傳 `409 DUPLICATE_BALLOT`。
- **連線地區透明化**：利用 Cloudflare 邊緣提供的 `request.cf.country` 記錄 `cf_country` 並回傳至前端顯示，輔助管理者比對投票者填選地區分布（不寫入個人 IP 或個資）。
- **伺服器端白名單驗證**：`VALID_TRACK_IDS` 在後端驗證恰好 3 首不重複且屬於本屆 32 首入圍名單的 ID，防止繞過前端寫入無效資料。

### 2.2 Vinyl Club Editorial 獨立 UI/UX 與效能策略
- **視覺區隔**：不同於參考站點 BBMA 的森林綠與雙欄文字清單，本專案採用「午夜黑膠炭灰 `#14110f`＋陶紅 `#e54d35`＋暖銅金 `#eab349`」視覺，並以底部 **3 格黑膠選票槽（Crate Dock）**、探出式黑膠碟片與曲風篩選膠囊強化 Salsa 選碟體驗。
- **雙軌一鍵直播試聽（取代原本需點兩次的 Spotify Embed）**：
  - Spotify Embed iframe 會刻意忽略 `autoplay` 參數，導致使用者點完卡片播放後還要在懸浮視窗內再點一次播放。
  - 改在每張卡片直接提供兩顆按鈕：
    1. **`Spotify 30s`**：使用從 Spotify 預覽資訊驗證取得的 32 筆 `https://p.scdn.co/mp3-preview/...` 直鏈，在點擊事件當下同步呼叫原生 HTML5 `audio.play()`，達成真正「按一下立刻出聲」並顯示即時進度細條與浮動控制列（零 iframe）。
    2. **`YouTube`**：點擊後暫停 `<audio>` 並開啟 `<dialog>` 動態掛載 `https://www.youtube-nocookie.com/embed/<youtubeId>?autoplay=1&playsinline=1&rel=0`，按一下即可於頁內自動播放完整官方音軌／MV；關閉立即移除 `<iframe>` 停播。
  - 初始 HTML 維持零 `<iframe>`，兼顧首屏速度與最佳試聽手感。
- **CORS 安全的 IG 限動 9:16 分享圖卡**：投後使用 Canvas 1080×1920 繪製專屬 Top 3 分享卡；若外部專輯封面拒絶跨域讀取造成 tainted canvas，自動改用向量黑膠碟徽章重繪，確保 PNG 下載永遠不會失敗。

### 2.3 三源平衡收錄（32 首）與動態曲數架構
- 不受限於固定 20 首上限，結合三大來源建構更貼近不同舞圈與國際視角的 **32 首**入圍名單，並保留既有全部 ID 確保已寫入 D1 的選票回執相容：
  1. **現場播歌年度歌單**（20 首基線）
  2. **第 27 屆 Latin Grammy（2026）Salsa / Tropical 入圍與得獎代表作**（補入 4 首缺席大作：Luis Enrique《Nombre y Apellido》、Grupo Niche《Realidad-Es》、Charlie Cruz《Invicto》、Yeisy Rojas《Latino》）
  3. **2026 新曲樂評庫代表作**（補入 8 首，大幅拉升 Timba / Son 與獨立 Salsa 比例：La-33、Cuba Libre Son Band、Eduardo Moreno & Okocán、Sergio George、Dj Moreno salsa、Mariana y La Makynaria、Leslie Cartaya、Mandinga）
- 8 首與本屆 Latin Grammy 入圍或得獎相關之曲目在卡片內以低調暖銅金小標籤（`.award-badge`）與跨曲風篩選膠囊（`✦ Latin Grammy '26`）呈現，並納入搜尋索引（支援搜尋 `grammy` / `葛萊美`）。
- 前端 `public/app.js` 依 `state.tracks.length` 動態渲染總首數文案，日後在 `tracks.json` 增減曲目僅需同步後端 `VALID_TRACK_IDS`。

### 2.4 謙遜文案規範
- 全站自我介紹、標題與說明統一使用「現場播歌」與「年度舞池歌單」，不自稱「DJ」；`public/tracks.json` 中外部藝人的官方藝名則忠實保留。

### 2.5 Firefox / WebRender 捲動與互動效能優化
- **移除高不透明度常駐層的 `backdrop-filter: blur()`**：`.masthead`、`.crate-dock`、`.audio-bar`、`.play-overlay-btn` 與 `dialog::backdrop` 原先底色已達 82%–96% 不透明，卻在 Firefox WebRender 捲動與重繪時每幀打破 Picture Cache 並重算大面積高斯模糊；改為 92%–98% 實感深底並移除跨層模糊。
- **卡片節點快取與原地局部更新（`trackCardCache`）**：`renderTracks()` 不再於每次點選、播放或語系切換時清空 `trackGrid` 重建 32 張卡片與 96 個 SVG，而是首次建立後快取 DOM 參照並僅更新狀態屬性；僅在篩選清單或順序改變時呼叫 `replaceChildren()`，並對搜尋框加入 120ms 防抖。
- **GPU 合成層動畫與視窗外繪製隔離**：
  - `.eq-bars` 與 `.cover-progress-fill` 改用 `transform: scaleY(...)`／`scaleX(...)` 取代 `height`／`width` 動畫，避免主執行緒連續 Reflow。
  - `.vinyl-turntable` 將 `box-shadow` 抽離至不旋轉的外框，且黑膠溝槽與探出碟片改用單層多色階 `radial-gradient` 取代高頻 `repeating-radial-gradient`。
  - `.track-card` 套用 `contain: layout style paint` 與 `content-visibility: auto; contain-intrinsic-size: auto 440px`，並將 `body` 裝飾性輻射漸層鎖定於首屏 720px。

### 2.6 公開即時戰況頁（`/results` ＋ `GET /api/stats`）
- **去識別化聚合端點**：`functions/api/stats.js` 並行執行 4 筆 SQL 聚合查詢（總票數、曲目累計得票、宣告國家／地區分布、每日投票節奏），並透過 `VALID_TRACK_IDS` 過濾非名單曲目，回傳 `Cache-Control: no-store` 且絕不暴露 `voter_token`、`id` 或 `cf_country` 逐列明細。
- **標準競爭排名與 Top 10 入選線**：前端 `public/results.js` 以標準競爭排名（同票並列名次，如 `1, 1, 3`）呈現 Top 3 黑膠頒獎台與 32 首完整排行，並在未篩選狀態下於第 10 名下方加入 `TOP 10 REVEAL CUTOFF` 虛線標示，方便舞友追蹤入榜門檻。
- **投後兩段式引導與個人化戰況**：送出選票後先開啟 `#thanks-dialog` 保留 9:16 IG 限動圖卡下載時刻（避免硬跳轉導致無法領卡），並將主行動鈕設為「前往即時戰況 →」（`/results?justVoted=1`）；戰況頁透過同源 `GET /api/ballot` 識別投票者選曲，顯示「你的 3 首目前排名」與 `✓ 你投的歌` 徽章，並提供 `./?share=1` 深連結隨時返回重新開啟 IG 分享卡。
- **視覺一致性與輕量圖表**：複用 `styles.css` 午夜黑膠 `:root` 設計語言，不引入外部圖表套件，以純 CSS 比例條與 Flex 柱狀圖繪製地區分布、曲風堆疊條與每日趨勢，同時支援頁內 30 秒 Spotify 試聽與零票數空狀態引導。

## 3. 排除的替代方案 (Rejected Alternatives)

| 替代方案 | 排除原因 (Why Rejected) |
| :--- | :--- |
| **GitHub Pages 純靜態 + 外部 Google Apps Script / Supabase** | 需額外管理外部試算表或第三方專案金鑰，且無法同網域核發 `HttpOnly` Cookie 與讀取 Cloudflare 邊緣 `request.cf.country`。 |
| **在戰況 API 回傳原始 `ballots` 逐列明細給前端統計** | 即使去掉 IP 仍可能暴露 `voter_token` 或時間序關聯，改由 Pages Function 在伺服器端先完成 SQL `GROUP BY` 聚合後僅回傳統計數字。 |
| **在戰況頁引入 Chart.js / ECharts 等前端圖表庫** | 增加首屏體積且難以與黑膠唱片編輯風完全融合；以純 CSS 比例條與 DOM API 即可達成高幀率、零依賴且 XSS 安全的視覺呈現。 |
| **在 32 張卡片上直接嵌入 32 個 Spotify `<iframe>`** | 會造成行動裝置首屏大量下載第三方播放器資源並拖慢互動體驗。 |
| **抽換既有 20 首中的重複藝人以維持 20 首上限** | D1 資料庫已有正式投票紀錄，移除既有 track ID 會破壞已投回執顯示與統計一致性；改採擴增為 32 首並動態計算前端首數，同時保留舞池常播曲目、新曲樂評精選與獎項代表作。 |
| **維持全站常駐 `backdrop-filter: blur()` 與每次全量 `innerHTML` 重繪** | 在 Firefox WebRender 上會於每幀捲動與點擊時造成大範圍離屏模糊重算與整批卡片重新排版；移除高不透明度條列的毛玻璃並改為 DOM 快取原地更新，在幾乎不影響視覺的前提下消除了捲動與互動卡頓。 |
