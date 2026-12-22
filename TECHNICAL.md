# Technical Architecture — 2026 Salsa Music Award

## 1. 系統架構總覽
本專案採用 **Cloudflare Pages（靜態資源）＋ Pages Functions（`/api/ballot`、`/api/stats`）＋ Cloudflare D1（APAC SQLite）** 的單倉全端無伺服器架構，免除外部資料庫憑證與跨網域 CORS 複雜度。

```text
Browser ──GET /──────────────▶ Cloudflare Pages CDN (public/)
Browser ──GET /results───────▶ Cloudflare Pages CDN (public/results.html)
Browser ──GET /api/ballot────▶ Pages Function (functions/api/ballot.js) ──▶ D1 (ballots)
Browser ──POST /api/ballot───▶ Pages Function (HttpOnly Cookie + UNIQUE) ─▶ D1 (ballots)
Browser ──GET /api/stats─────▶ Pages Function (functions/api/stats.js)  ──▶ D1 (去識別化聚合查詢)
Browser ──/api/nominations───▶ Pages Function (functions/api/nominations.js) ─▶ D1 (nominations + nomination_supporters)
Admin   ──./scripts/tally.sh─▶ wrangler d1 execute --remote (唯讀統計)
Admin   ──scripts/discover-2026.mjs ─▶ Deezer / iTunes / Solar Latin Club / NewGenSalsa ─▶ data/candidates-2026.*
```

## 2. 關鍵設計決策

### 2.1 無登入匿名防重投機制（HttpOnly Cookie + D1 UNIQUE + Edge Geo）
- **HttpOnly Cookie**：`POST /api/ballot` 成功寫入後核發 `sma2026_voter`（`HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`），前端 JS 無法讀取或偽造既有 token，重新整理頁面時一律以伺服器 `GET /api/ballot` 為準。
- **資料庫唯一約束**：`ballots.voter_token` 設為 `UNIQUE`，即使遇到併發重送，SQLite 仍能保證單一 token 僅寫入一筆，並由 API 回傳 `409 DUPLICATE_BALLOT`。
- **連線地區透明化**：利用 Cloudflare 邊緣提供的 `request.cf.country` 記錄 `cf_country` 並回傳至前端顯示，輔助管理者比對投票者填選地區分布（不寫入個人 IP 或個資）。
- **伺服器端白名單驗證**：`VALID_TRACK_IDS` 在後端驗證恰好 3 首不重複且屬於本屆 32 首入圍名單的 ID，防止繞過前端寫入無效資料。

### 2.2 Vinyl Club Editorial 獨立 UI/UX 與效能策略
- **視覺區隔**：不同於參考站點 BBMA 的森林綠與雙欄文字清單，本專案採用「午夜黑膠炭灰 `#14110f`＋陶紅 `#e54d35`＋暖銅金 `#eab349`」視覺，並以底部 **3 格黑膠選票槽（Crate Dock）**、探出式黑膠碟片與曲風篩選膠囊強化 Salsa 選碟體驗。
- **預設 YouTube 全首非阻塞浮動迷你播放器 ＋ 次要 30 秒速聽（取代原先阻塞畫面的彈窗）**：
  - 由於舞者選歌時常需要聽完超過 30 秒的副歌或 Solo 段落，改以 **YouTube 全首播放作為預設主體驗**：
    1. **`封面一鍵播 / YouTube 全首`**：每張卡片封面本身（`.cover-play-btn`）與卡片第一顆主按鈕皆可一鍵開啟／停止右下角（手機版靠底）的非阻塞浮動迷你播放器 `#yt-mini-player`，動態掛載單一 `https://www.youtube-nocookie.com/embed/<youtubeId>?autoplay=1&playsinline=1&rel=0`（明確設定 `referrerPolicy = 'strict-origin-when-cross-origin'` 避免嵌入錯誤 153）。使用者可一邊聽完整首曲目、一邊捲動清單、切換曲風篩選或勾選 Top 3 而不中斷；影片區支援「縮小收合」（以 `max-height: 0; overflow: hidden` 裁切，不設 `display: none` 以免瀏覽器暫停 iframe 音訊），關閉時立即清空 `ytEmbedSlot` 卸載停播。
    2. **`Spotify 30s` / `30s 試聽`（次要輔助）**：保留原生 HTML5 `audio.play()` 單實例 30 秒即時試聽與底部輕量音訊列，供網路或情境不適合看影片時快速瀏覽（與 YouTube 迷你播放器互斥，切換時自動停播另一軌）。
  - 初始 HTML 維持零 `<iframe>`，兼顧首屏速度與最佳試聽手感。
- **CORS 安全的 IG 限動 9:16 分享圖卡**：投後使用 Canvas 1080×1920 繪製專屬 Top 3 分享卡；若外部專輯封面拒絶跨域讀取造成 tainted canvas，自動改用向量黑膠碟徽章重繪，確保 PNG 下載永遠不會失敗。

### 2.3 多源平衡收錄（50 首）與動態曲數架構
- 從原本 32 首擴編為 **50 首**（保留既有全部 32 個 ID 確保 D1 選票回執相容，並補入 **18 首**經 iTunes / YouTube / 樂評庫四重驗證的 2026 代表作，特別補齊 7–12 月下半年、古巴 Timba、哥倫比亞 Cali 與秘魯場景）：
  1. **現場播歌年度歌單**（20 首基線）
  2. **第 27 屆 Latin Grammy（2026）Salsa / Tropical 入圍與得獎代表作**（4 首）
  3. **2026 新曲樂評庫代表作**（8 首）
  4. **2026 下半年與多源探索補完（+18 首）**：補齊 La Excelencia、Don Perignon、Víctor Manuelle & El Canario、Maykel Blanco、Alain Pérez、Aymée Nuviola、Eduardo Moreno、Guayacán Orquesta 40 週年、La Llave、Daniela Darcourt 等。
- **不依賴會過期的試聽直鏈，並提供 Spotify 搜尋降級連結**：部分 2026 年底新曲因無公開 Spotify Web API 憑證而未取得精確 Track ID 時，`spotifyId` 設為 `null`；30 秒試聽改採不會過期的 iTunes AAC 音訊（`previewUrl`）與 600×600 專輯封面，前端卡片右上角連結則自動降級為 Spotify 藝人＋歌名搜尋頁（按鈕顯示 `30s 試聽` / `30s Preview`）。
- 8 首與本屆 Latin Grammy 入圍或得獎相關之曲目在卡片內以低調暖銅金小標籤（`.award-badge`）與跨曲風篩選膠囊（`✦ Latin Grammy '26`）呈現，並納入搜尋索引（支援搜尋 `grammy` / `葛萊美`）。
- 前端 `public/app.js` 與 `public/results.js` 依 `state.tracks.length` 動態渲染總首數文案，日後在 `tracks.json` 增減曲目僅需同步後端 `VALID_TRACK_IDS` 與 `OFFICIAL_TRACK_REFS`。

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

### 2.7 2026 多源探索管線（`scripts/discover-2026.mjs`）與下半年補完調查
- **為什麼不單靠 Spotify 播放次數 Top 50**：Spotify Web API 並未公開累計點播總數，且單純依熱度排序會讓 1 月新歌因累積天數優勢碾壓 11–12 月發片，同時把跨界流行巨星與「掛著 2026 日期的老歌 Remaster / 合輯」推到前排。
- **多源交叉探索與日期過濾**：`scripts/discover-2026.mjs` 採零外部相依 ESM 實作，串接 Deezer 公開 2026 歌單共現度＋專輯精確發行日反查、iTunes Search 多國門市（US/CO/PE/MX）與種子藝人庫、Solar Latin Club 與 NewGenSalsa WordPress REST API（含月度榜單表格解析），並支援 MusicBrainz（禮貌退避）及選填的 `SPOTIFY_CLIENT_ID`/`DISCOGS_TOKEN`。
- **嚴格除雜與公平計分**：透過 `isRemasterOrReissue()` 攔截 `Remastered` / `Greatest Hits` / `Éxitos` / 歷史年份標記與非 2026 發行日，以「跨來源數 + DJ 歌單共現度 + 平台熱度 + 樂評出現度 + 下半年時間補償」計算綜合分數，輸出 `data/candidates-2026.json` 與 `data/candidates-2026.md` 供策展複核；下半年（7–12 月）區域調查則整理於 `docs/2026-h2-salsa-report.md`。

### 2.8 社群「2026 遺珠提名池」（`/api/nominations` ＋ D1 `nominations`）
- **低門檻雙向打撈**：除了自動化腳本外，首頁新增「2026 遺珠提名池」，讓來投票的舞者直接貼上 Spotify / YouTube / Bandcamp / Apple Music 連結補齊漏網之魚，並支援一鍵 `+1` 附議其他舞友的提名。
- **SSRF 安全防護的 oEmbed 自動帶入**：`GET /api/nominations?resolve=...` 嚴格用正則萃取 22 碼 Spotify Track ID 或 11 碼 YouTube Video ID，再由伺服器端重新組裝成白名單官方 URL 去呼叫 oEmbed，絕不直接 `fetch()` 使用者傳入的任意網址；其他合法 `https://` 網址則僅保存連結不做伺服器端抓取。
- **防洗版與自動合併**：複用 `sma2026_voter` HttpOnly Cookie 與 `nomination_supporters(nomination_id, voter_token)` 複合主鍵，同一瀏覽器最多新增 5 筆提名且每首僅能 `+1` 一次；若重複提名官方 32 首曲目回傳 `409 ALREADY_IN_BALLOT`，若提名已被其他舞友提過的曲目則自動合併為 `+1` 附議。前端嚴格採用 `document.createElement` + `textContent` 渲染，杜絕社群輸入造成的 XSS。

### 2.9 社群宣傳影片自動化產線（`scripts/build-ig-reel.mjs`）
- **HTML/CSS + Chrome Headless + FFmpeg 管線**：由於本機 FFmpeg 未編譯 `drawtext` 且純命令列濾鏡難以呈現 Vinyl Club Editorial 黑膠光澤與繁中排版，改由腳本動態注入 Base64 專輯封面並以 Chrome Headless 輸出 7 張 1080×1920（預留 IG Reels 安全邊距）圖卡，再由 FFmpeg 以 2 倍超取樣 `zoompan` 與 `xfade` 合成 H.264 30fps MP4；同時輸出「2026 串燒混音有聲版」與「適合套用 IG 內建音樂的無聲版」，避免把大型二進位影片提交進 Git 歷史。

### 2.10 依發行月與日期時間軸排序（1 月 → 12 月）
- **單一事實來源順時序排列**：`public/tracks.json` 依 `releaseDate` 升冪排列（`2026-01-16` 至 `2026-12-18`，同日發行再依 `id` 字母序穩定平手），並同步重新編列 `catalogNo`（`NO.01`–`NO.50`），讓投票者從年初到年底順時序回顧整年 2026 作品；既有 D1 `ballots` 與後端 `VALID_TRACK_IDS`／`OFFICIAL_TRACK_REFS` 皆以 `id` 識別，調整順序與編號不影響任何既有選票或提名資料。
- **卡片顯示完整 `YYYY-MM-DD` 發行日**：`public/app.js` 卡片標頭由原先 `YYYY-MM` 改為顯示完整 `track.releaseDate`（並於 `public/styles.css` 設定 `white-space: nowrap`），讓同月份內各曲目的發行日先後順序一目了然。

### 2.11 品牌辨識 Favicon（黑膠唱片＋紅金拉丁沙鈴）
- **純向量幾何繪製與品牌色票統一**：`public/favicon.svg` 採用 `viewBox="0 0 64 64"` 純向量幾何繪製「午夜黑膠唱片＋交叉紅金拉丁沙鈴（Maracas）」，沿用 `:root` 核心三色（`#14110f`、`#e54d35`、`#eab349`），完全消除跨作業系統字體差異，並在 16×16 分頁中呈現無歧義的 Salsa 音樂獎辨識度。
- **雙環境對比與小尺寸可讀性設計**：黑膠外圈保留 2.2px 暖銅金環（`#eab349`）確保在深色與淺色瀏覽器分頁皆具高對比輪廓；兩支沙鈴的握柄於下方三分之一處 `(32, 44)` 交叉（`±37°`），並於前支交疊處加上深色隔離描邊，使兩顆鮮紅沙鈴頭在 16×16 尺寸下仍保有清楚間距。
- **全站快取強制更新**：`public/index.html` 與 `public/results.html` 的 `<link rel="icon">` 皆附加 `?v=2` 查詢參數，確保曾造訪過的瀏覽器立即淘汰舊版 `💃` Emoji 快取。

### 2.12 投票截止時間鎖定與方案 A 原頁唯讀化（`2026/12/31 23:59:59 UTC+8`）
- **伺服器單一事實來源截止門檻**：在 `functions/api/ballot.js` 統一以台灣時間 `2027-01-01T00:00:00+08:00` 作為截止臨界點（支援環境變數 `VOTING_CLOSES_AT` 覆寫），`POST /api/ballot` 超過截止時間立即回傳 `403 VOTING_CLOSED` 並阻止寫入 D1；`GET /api/ballot` 與 `GET /api/stats` 同步回傳 `votingClosed`、`votingClosesAt` 與 `serverNow`，前端據此校準裝置時鐘誤差並分段排程跨午夜自動鎖定（避免超過 32-bit `setTimeout` 24.8 天上限溢位）。
- **方案 A 原頁唯讀保留試聽、回執與遺珠提名池**：截止後首頁頂部呈現雙語「已經過了投票時間」橫幅引導至 `/results`，並鎖定所有選歌按鈕、地區選擇與底部送出槽（仍保留 `.crate-dock` DOM 結構以維持浮動播放器底距一致），同時保留 50 首入圍曲目全首／30 秒試聽、已投票者原 Cookie 回執與 IG 分享圖卡，以及 `/api/nominations` 遺珠提名池持續開放；支援 `?previewClosed=1` 預覽截止介面。

## 3. 排除的替代方案 (Rejected Alternatives)

| 替代方案 | 排除原因 (Why Rejected) |
| :--- | :--- |
| **GitHub Pages 純靜態 + 外部 Google Apps Script / Supabase** | 需額外管理外部試算表或第三方專案金鑰，且無法同網域核發 `HttpOnly` Cookie 與讀取 Cloudflare 邊緣 `request.cf.country`。 |
| **在戰況 API 回傳原始 `ballots` 逐列明細給前端統計** | 即使去掉 IP 仍可能暴露 `voter_token` 或時間序關聯，改由 Pages Function 在伺服器端先完成 SQL `GROUP BY` 聚合後僅回傳統計數字。 |
| **在戰況頁引入 Chart.js / ECharts 等前端圖表庫** | 增加首屏體積且難以與黑膠唱片編輯風完全融合；以純 CSS 比例條與 DOM API 即可達成高幀率、零依賴且 XSS 安全的視覺呈現。 |
| **在 32/50 張卡片上直接嵌入多個 Spotify / YouTube `<iframe>`** | 首屏即載入大量第三方播放器 JS 與沙盒環境，會拖慢載入、暴增記憶體且在行動裝置上極易卡頓；改為點擊封面或按鈕時動態掛載唯一 1 個 YouTube iframe，關閉即卸載。 |
| **將 YouTube `<iframe>` 直接原地塞進單張 `.track-card` 內部** | 本站切換曲風、搜尋或篩選時會呼叫 `trackGrid.replaceChildren()` 重排卡片節點，一旦卡片移出 DOM 就會立刻斷歌，且往下滑瀏覽其他曲目時播放器控制項也會跟著捲出視窗外；改採頁面角落非阻塞浮動迷你播放器維持播放不斷線。 |
| **保留 `<dialog id="youtube-dialog">` 阻塞式彈窗播放 YouTube** | Modal 會鎖住背景捲動與其他卡片點擊，聽完整首歌曲期間無法同時繼續逛歌單或比較其他曲目；改為非阻塞浮動迷你播放器（並提供不中斷播放的縮小收合鈕）。 |
| **抽換既有 20 首中的重複藝人以維持 20 首上限** | D1 資料庫已有正式投票紀錄，移除既有 track ID 會破壞已投回執顯示與統計一致性；改採保留原有 ID 擴編為 50 首並動態計算前端首數。 |
| **一口氣擴編至 100 首入圍曲目** | 單輪「選 3 首」賽制下，100 首會造成嚴重選擇疲勞（投票者滑不到一半即流失）、票數過度分散導致 Top 10 出現大量 1 票並列，且被迫混入過多節慶／湊數曲目；50 首為覆蓋全年度與各舞圈的最佳甜蜜點。 |
| **維持全站常駐 `backdrop-filter: blur()` 與每次全量 `innerHTML` 重繪** | 在 Firefox WebRender 上會於每幀捲動與點擊時造成大範圍離屏模糊重算與整批卡片重新排版；移除高不透明度條列的毛玻璃並改為 DOM 快取原地更新，在幾乎不影響視覺的前提下消除了捲動與互動卡頓。 |
| **直接將遺珠提名寫入既有 32 首正式 `ballots` 票池** | 若未經策展確認發行年份就開放灌入正式選票，可能混入 2025 舊歌或非 Salsa 曲目並破壞現有 `VALID_TRACK_IDS` 統計一致性；改為獨立 `nominations` 池累積舞友 `+1` 附議，由策展人定期審核後再決定是否擴編入圍名單。 |
| **在 `GET /api/nominations?resolve=` 直接 fetch 任意使用者貼上的 URL 抓 `<title>`** | 會讓 Cloudflare Pages Function 暴露於 SSRF 風險與不穩定的網站反爬蟲阻擋；改為僅對白名單 Spotify / YouTube ID 重組官方 oEmbed 請求，其餘音樂連結保留安全超連結並由舞者手動填寫歌名。 |
| **維持 `public/tracks.json` 字母排序、僅於瀏覽器前端執行期依日期重排** | 僅在前端重排會讓卡片上的 `NO.01`–`NO.50` 編號與戰況頁 `results.js` 同票平手排序與視覺順序脫節；直接調整單一事實來源 `public/tracks.json` 可讓投票頁與戰況頁完全同步，且不影響以 `id` 儲存的 D1 選票。 |
| **沿用 `<text>💃</text>` Emoji 或在 16×16 favicon 中放入 `SALSA` 五字微縮文字** | 系統 Emoji 隨 OS 字體浮動且與主站 `sunpochin.github.io` 撞圖；五個英文字母縮至 16×16 分頁幾乎完全糊掉無法辨讀，改以純向量黑膠＋交叉紅金沙鈴圖徽實現零文字、一眼可辨的 Salsa 音樂主題。 |
| **僅在前端檢查系統時間或在截止後強制重導向至獨立靜態 `closed.html`** | 純前端時間檢查容易被使用者裝置時鐘誤差或直接呼叫 `/api/ballot` 繞過；而強制重導向至獨立頁面會中斷原網址並讓已投票者無法再開啟回執與 9:16 IG 分享圖卡，新訪客也無法繼續在首頁試聽 50 首 2026 精選歌單，因此改採「後端 403 硬擋＋方案 A 原頁唯讀橫幅」。 |
