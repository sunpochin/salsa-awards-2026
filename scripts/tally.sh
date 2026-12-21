#!/usr/bin/env bash
# scripts/tally.sh - 唯讀查詢 Cloudflare D1 即時總票數、曲目排行與地區分布
set -euo pipefail

DB_NAME="salsa-awards-2026-db"

echo "📊 1. 總選票數 (Total Ballots)"
npx --yes wrangler d1 execute "$DB_NAME" --remote --command \
  "SELECT COUNT(*) AS total_ballots FROM ballots;"

echo ""
echo "🏆 2. 曲目得票排行榜 (Track Leaderboard)"
npx --yes wrangler d1 execute "$DB_NAME" --remote --command \
  "SELECT track_id, COUNT(*) AS votes FROM (
     SELECT track_1 AS track_id FROM ballots
     UNION ALL SELECT track_2 FROM ballots
     UNION ALL SELECT track_3 FROM ballots
   ) GROUP BY track_id ORDER BY votes DESC, track_id ASC;"

echo ""
echo "🌏 3. 投票者填選地區分布 (Declared Country)"
npx --yes wrangler d1 execute "$DB_NAME" --remote --command \
  "SELECT country, COUNT(*) AS ballots FROM ballots GROUP BY country ORDER BY ballots DESC, country ASC;"

echo ""
echo "📡 4. Cloudflare 邊緣連線地區分布 (Connection Country)"
npx --yes wrangler d1 execute "$DB_NAME" --remote --command \
  "SELECT COALESCE(cf_country, 'UNKNOWN') AS cf_country, COUNT(*) AS ballots FROM ballots GROUP BY cf_country ORDER BY ballots DESC, cf_country ASC;"

echo ""
echo "💡 5. 社群 2026 遺珠提名排行 (Community Nominations)"
npx --yes wrangler d1 execute "$DB_NAME" --remote --command \
  "SELECT id, artist, title, style, support_count, status, country, created_at FROM nominations ORDER BY support_count DESC, created_at DESC LIMIT 30;" \
  || echo "（若尚未套用 migrations/0002_nominations.sql，可先執行 wrangler d1 migrations apply 後再查詢）"
