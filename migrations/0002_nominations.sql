-- 2026 年度 Salsa 音樂獎：社群「遺珠提名」與附議資料表
-- 為什麼將 nomination_supporters 拆成獨立關聯表並設複合主鍵 (nomination_id, voter_token)：
-- 讓同一支瀏覽器只能對同一首遺珠附議 (+1) 一次，防止灌水，同時維持免登入低門檻體驗。
CREATE TABLE IF NOT EXISTS nominations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nomination_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  release_year INTEGER NOT NULL DEFAULT 2026,
  style TEXT NOT NULL DEFAULT 'unknown',
  source_url TEXT,
  spotify_id TEXT,
  youtube_id TEXT,
  note TEXT,
  nominator_name TEXT,
  country TEXT NOT NULL DEFAULT 'OTHER',
  cf_country TEXT,
  voter_token TEXT,
  support_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS nomination_supporters (
  nomination_id INTEGER NOT NULL,
  voter_token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (nomination_id, voter_token)
);

CREATE INDEX IF NOT EXISTS idx_nominations_status_support
  ON nominations(status, support_count DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_nominations_voter_token
  ON nominations(voter_token);
