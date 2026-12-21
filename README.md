# 2026 Salsa Music Award Voting App

2026 年度 Salsa 音樂獎票選網站，部署於 **Cloudflare Pages + Pages Functions + D1 SQLite**。

- **正式網址**：https://salsa-awards-2026.pages.dev
- **公開即時戰況**：https://salsa-awards-2026.pages.dev/results
- **候選名單來源**：整合 2026 年 SunPoChin (Pachinko) 現場播歌歌單、站內 2026 新發行樂評精選與第 27 屆 Latin Grammy Awards（2026）Best Salsa Album／Best Tropical Song 入圍及得獎代表作，共 32 首 Salsa、Timba、Son 與 Charanga 曲目。

## 核心特色

- **單輪無須登入票選**：從 32 首 2026 新曲選出 3 首，送出後由 Cloudflare Pages Functions 寫入 D1，搭配 HttpOnly Cookie 與 `UNIQUE(voter_token)` 防止同一瀏覽器重複投票。
- **Vinyl Club Editorial 介面**：午夜黑膠炭灰＋陶紅＋暖銅金視覺風格，配備 3 格黑膠選票槽、曲風篩選膠囊、去除重音符號的即時搜尋，以及投後 9:16 IG 限動 Top 3 分享圖卡。
- **輕量頁內試聽**：初始 HTML 零 `<iframe>`，點擊封面播放後才動態掛載 Spotify Embed 抽屜，關閉立即卸載停播。
- **雙語切換與邊緣地區偵測**：支援繁體中文／English 即時切換，並顯示 Cloudflare 邊緣偵測的連線地區。
- **公開即時戰況頁（`/results`）**：提供 Top 3 黑膠頒獎台、32 首完整即時排行與 Top 10 入選線、全球舞圈地區分布、曲風熱度與每日投票節奏，全部透過 `/api/stats` 去識別化聚合讀取。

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
│   ├── tracks.json         # 32 首入圍曲目（可直接抽換）
│   └── favicon.svg
├── functions/
│   └── api/
│       ├── ballot.js       # GET/POST /api/ballot（D1 + HttpOnly Cookie）
│       └── stats.js        # GET /api/stats（去識別化即時聚合統計）
├── migrations/
│   └── 0001_init.sql       # D1 ballots 資料表 schema
├── scripts/
│   └── tally.sh            # 管理者唯讀計票查詢腳本
├── tests/
│   ├── ballot-api.test.mjs # /api/ballot API 單元測試
│   └── stats-api.test.mjs  # /api/stats API 單元測試
├── wrangler.jsonc
└── TECHNICAL.md
```

## 常用指令

```bash
# 執行 API 單元測試
node --test tests/*.test.mjs

# 部署至 Cloudflare Pages
npx wrangler pages deploy public --project-name salsa-awards-2026 --branch main

# 查詢 D1 即時總票數、曲目排行與地區分布（唯讀）
./scripts/tally.sh
```

## 抽換入圍曲目

直接修改 `public/tracks.json` 中的曲目陣列，並同步更新 `functions/api/ballot.js` 中的 `VALID_TRACK_IDS` 後重新部署即可。
