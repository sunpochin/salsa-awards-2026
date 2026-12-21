# Technical Architecture — 2026 Salsa Music Award

## 1. 系統架構總覽
本專案採用 **Cloudflare Pages（靜態資源）＋ Pages Functions（`/api/ballot`）＋ Cloudflare D1（APAC SQLite）** 的單倉全端無伺服器架構，免除外部資料庫憑證與跨網域 CORS 複雜度。

```text
Browser ──GET /──────────────▶ Cloudflare Pages CDN (public/)
Browser ──GET /api/ballot────▶ Pages Function (functions/api/ballot.js) ──▶ D1 (ballots)
Browser ──POST /api/ballot───▶ Pages Function (HttpOnly Cookie + UNIQUE) ─▶ D1 (ballots)
Admin   ──./scripts/tally.sh─▶ wrangler d1 execute --remote (唯讀統計)
```

## 2. 關鍵設計決策

### 2.1 無登入匿名防重投機制（HttpOnly Cookie + D1 UNIQUE + Edge Geo）
- **HttpOnly Cookie**：`POST /api/ballot` 成功寫入後核發 `sma2026_voter`（`HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`），前端 JS 無法讀取或偽造既有 token，重新整理頁面時一律以伺服器 `GET /api/ballot` 為準。
- **資料庫唯一約束**：`ballots.voter_token` 設為 `UNIQUE`，即使遇到併發重送，SQLite 仍能保證單一 token 僅寫入一筆，並由 API 回傳 `409 DUPLICATE_BALLOT`。
- **連線地區透明化**：利用 Cloudflare 邊緣提供的 `request.cf.country` 記錄 `cf_country` 並回傳至前端顯示，輔助管理者比對投票者填選地區分布（不寫入個人 IP 或個資）。
- **伺服器端白名單驗證**：`VALID_TRACK_IDS` 在後端驗證恰好 3 首不重複且屬於本屆 20 首入圍名單的 ID，防止繞過前端寫入無效資料。

### 2.2 Vinyl Club Editorial 獨立 UI/UX 與效能策略
- **視覺區隔**：不同於參考站點 BBMA 的森林綠與雙欄文字清單，本專案採用「午夜黑膠炭灰 `#14110f`＋陶紅 `#e54d35`＋暖銅金 `#eab349`」視覺，並以底部 **3 格黑膠選票槽（Crate Dock）**、探出式黑膠碟片與曲風篩選膠囊強化 Salsa 選碟體驗。
- **雙軌一鍵直播試聽（取代原本需點兩次的 Spotify Embed）**：
  - Spotify Embed iframe 會刻意忽略 `autoplay` 參數，導致使用者點完卡片播放後還要在懸浮視窗內再點一次播放。
  - 改在每張卡片直接提供兩顆按鈕：
    1. **`Spotify 30s`**：使用從 Spotify 預覽資訊驗證取得的 20 筆 `https://p.scdn.co/mp3-preview/...` 直鏈，在點擊事件當下同步呼叫原生 HTML5 `audio.play()`，達成真正「按一下立刻出聲」並顯示即時進度細條與浮動控制列（零 iframe）。
    2. **`YouTube`**：點擊後暫停 `<audio>` 並開啟 `<dialog>` 動態掛載 `https://www.youtube-nocookie.com/embed/<youtubeId>?autoplay=1&playsinline=1&rel=0`，按一下即可於頁內自動播放完整官方音軌／MV；關閉立即移除 `<iframe>` 停播。
  - 初始 HTML 維持零 `<iframe>`，兼顧首屏速度與最佳試聽手感。
- **CORS 安全的 IG 限動 9:16 分享圖卡**：投後使用 Canvas 1080×1920 繪製專屬 Top 3 分享卡；若外部專輯封面拒絶跨域讀取造成 tainted canvas，自動改用向量黑膠碟徽章重繪，確保 PNG 下載永遠不會失敗。

### 2.3 謙遜文案規範
- 全站自我介紹、標題與說明統一使用「現場播歌」與「年度舞池歌單」，不自稱「DJ」；`public/tracks.json` 中外部藝人的官方藝名則忠實保留。

## 3. 排除的替代方案 (Rejected Alternatives)

| 替代方案 | 排除原因 (Why Rejected) |
| :--- | :--- |
| **GitHub Pages 純靜態 + 外部 Google Apps Script / Supabase** | 需額外管理外部試算表或第三方專案金鑰，且無法同網域核發 `HttpOnly` Cookie 與讀取 Cloudflare 邊緣 `request.cf.country`。 |
| **公開即時排行榜與總票數 API** | 匿名公開票數容易引發從眾效應或針對特定曲目灌票；改由管理者透過 `scripts/tally.sh` 唯讀查詢並在揭曉日統一公布 Top 10。 |
| **在 20 張卡片上直接嵌入 20 個 Spotify `<iframe>`** | 會造成行動裝置首屏大量下載第三方播放器資源並拖慢互動體驗。 |
