# 2026 Salsa Music Award Voting App

2026 年度 Salsa 音樂獎票選網站，部署於 **Cloudflare Pages + Pages Functions + D1 SQLite**。

- **正式網址**：https://salsa-awards-2026.pages.dev
- **公開即時戰況**：https://salsa-awards-2026.pages.dev/results
- **2026 遺珠提名池**：站內支援舞者貼上 Spotify / YouTube 連結提名漏網 2026 新曲並對既有提名按 `+1` 附議。
- **候選名單來源**：整合 2026 年 SunPoChin (Pachinko) 現場播歌歌單、站內 2026 新發行樂評精選、第 27 屆 Latin Grammy Awards（2026）入圍及得獎代表作，以及 2026 下半年與區域舞圈精選補完，共 **50 首** Salsa、Timba、Son 與 Charanga 曲目。

## 核心特色

- **單輪無須登入票選**：從 50 首 2026 新曲選出 3 首，送出後由 Cloudflare Pages Functions 寫入 D1，搭配 HttpOnly Cookie 與 `UNIQUE(voter_token)` 防止同一瀏覽器重複投票。
- **Vinyl Club Editorial 介面**：午夜黑膠炭灰＋陶紅＋暖銅金視覺風格，配備 3 格黑膠選票槽、曲風篩選膠囊、去除重音符號的即時搜尋，以及投後 9:16 IG 限動 Top 3 分享圖卡。
- **輕量頁內試聽**：初始 HTML 零 `<iframe>`，點擊封面播放後才動態掛載 Spotify Embed 抽屜，關閉立即卸載停播。
- **雙語切換與邊緣地區偵測**：支援繁體中文／English 即時切換，並顯示 Cloudflare 邊緣偵測的連線地區。
- **公開即時戰況頁（`/results`）**：提供 Top 3 黑膠頒獎台、50 首完整即時排行與 Top 10 入選線、全球舞圈地區分布、曲風熱度與每日投票節奏，全部透過 `/api/stats` 去識別化聚合讀取。

## 專案結構

```text
salsa-awards-2026/
├── public/                 # Cloudflare Pages 靜態前端
│   ├── index.html
│   ├── results.html        # 公開即時戰況頁 (/results)
│   ├── styles.css
│   ├── results.css         # 戰況頁專屬樣式
│   ├── app.js
│   ├── results.js          # 戰況頁互動與圖表渲染
│   ├── config.js
│   ├── tracks.json         # 50 首入圍曲目（可直接抽換）
│   └── favicon.svg
├── functions/
│   └── api/
│       ├── ballot.js       # GET/POST /api/ballot（D1 + HttpOnly Cookie）
│       ├── stats.js        # GET /api/stats（去識別化即時聚合統計）
│       └── nominations.js  # GET/POST /api/nominations（遺珠提名、+1 附議與安全 oEmbed）
├── migrations/
│   ├── 0001_init.sql       # D1 ballots 資料表 schema
│   └── 0002_nominations.sql# D1 nominations 與 nomination_supporters 資料表 schema
├── docs/
│   └── 2026-h2-salsa-report.md # 2026 下半年（7–12 月）區域漏網代表作調查
├── data/
│   ├── candidates-2026.json# 多源自動探索產出之去重候選 JSON
│   └── candidates-2026.md  # 多源自動探索產出之 Top 50 / 下半年焦點報告
├── promo/
│   └── ig-copy.md          # IG Reel 與限時動態宣傳文案套件（搭配 build-ig-reel.mjs 產出 mp4）
├── scripts/
│   ├── discover-2026.mjs   # 多源 2026 Salsa 自動探索腳本（Deezer/iTunes/樂評等）
│   ├── build-ig-reel.mjs   # IG Reel 9:16 宣傳影片與封面產生腳本（Chrome + FFmpeg）
│   └── tally.sh            # 管理者唯讀計票與遺珠提名查詢腳本
├── tests/
│   ├── ballot-api.test.mjs # /api/ballot API 單元測試
│   ├── stats-api.test.mjs  # /api/stats API 單元測試
│   ├── discover-2026.test.mjs # 探索腳本過濾與去重單元測試
│   └── nominations-api.test.mjs # /api/nominations API 單元測試
├── wrangler.jsonc
└── TECHNICAL.md
```

## 常用指令

```bash
# 執行 API 與探索腳本單元測試
node --test tests/*.test.mjs

# 執行 2026 多源新曲自動探索腳本（產出 data/candidates-2026.*）
node scripts/discover-2026.mjs --limit 150

# 產生 9:16 IG Reel 宣傳影片（有聲／無聲版）與封面（需本機 Chrome 與 ffmpeg）
node scripts/build-ig-reel.mjs

# 套用 D1 資料庫 Migration（首次啟用遺珠提名池前執行）
npx wrangler d1 migrations apply salsa-awards-2026-db --remote

# 部署至 Cloudflare Pages
npx wrangler pages deploy public --project-name salsa-awards-2026 --branch main

# 查詢 D1 即時總票數、曲目排行、地區分布與社群遺珠提名（唯讀）
./scripts/tally.sh
```

## 抽換入圍曲目

直接修改 `public/tracks.json` 中的曲目陣列，並同步更新 `functions/api/ballot.js` 中的 `VALID_TRACK_IDS` 後重新部署即可。
