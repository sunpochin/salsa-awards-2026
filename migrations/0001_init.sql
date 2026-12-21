-- 2026 年度 Salsa 音樂獎選票資料表
-- 為什麼將 track_1/2/3 獨立欄位與 choices_json 並存：
-- 方便 SQL 直接 GROUP BY 統計得票排行榜，同時保留原始有序陣列與 Cloudflare 偵測國家供稽核。
CREATE TABLE IF NOT EXISTS ballots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  voter_token TEXT NOT NULL UNIQUE,
  choices_json TEXT NOT NULL,
  track_1 TEXT NOT NULL,
  track_2 TEXT NOT NULL,
  track_3 TEXT NOT NULL,
  country TEXT NOT NULL,
  cf_country TEXT,
  lang TEXT NOT NULL DEFAULT 'zh',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_ballots_country ON ballots(country);
CREATE INDEX IF NOT EXISTS idx_ballots_created_at ON ballots(created_at);
