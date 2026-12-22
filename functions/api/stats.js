/*
 * Cloudflare Pages Functions — /api/stats
 * 關鍵設計決策：
 * 1. 只回傳去識別化的聚合統計（總票數、曲目排行、宣告地區分布、每日節奏），絕不輸出 voter_token、id 或逐列明細。
 * 2. 直接複用 ballot.js 的 VALID_TRACK_IDS，避免兩邊名單不同步。
 * 3. 強制回傳 Cache-Control: no-store，確保訪客重新整理或點擊更新按鈕時永遠看到最新票數。
 */

import { VALID_TRACK_IDS, getVotingStatus } from './ballot.js';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

export async function onRequestGet({ env, now }) {
  if (!env || !env.DB) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND' }, 500);
  }

  const votingStatus = getVotingStatus(env, now);

  try {
    const [totalRow, trackRes, countryRes, dailyRes] = await Promise.all([
      env.DB.prepare('SELECT COUNT(*) AS total_ballots FROM ballots').first(),
      env.DB
        .prepare(
          `SELECT track_id, COUNT(*) AS votes FROM (
             SELECT track_1 AS track_id FROM ballots
             UNION ALL SELECT track_2 FROM ballots
             UNION ALL SELECT track_3 FROM ballots
           ) GROUP BY track_id ORDER BY votes DESC, track_id ASC`
        )
        .all(),
      env.DB
        .prepare(
          `SELECT country, COUNT(*) AS ballots FROM ballots
           GROUP BY country ORDER BY ballots DESC, country ASC`
        )
        .all(),
      env.DB
        .prepare(
          `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS ballots FROM ballots
           GROUP BY day ORDER BY day ASC`
        )
        .all()
    ]);

    const totalBallots = Number((totalRow && totalRow.total_ballots) || 0);

    // 僅納入仍在合法名單內且有票數的曲目，過濾測試或異常孤立 ID
    const trackRows = Array.isArray(trackRes && trackRes.results) ? trackRes.results : [];
    const tracks = trackRows
      .filter((r) => r && VALID_TRACK_IDS.has(r.track_id) && Number(r.votes) > 0)
      .map((r) => ({
        id: String(r.track_id),
        votes: Number(r.votes)
      }));

    const countryRows = Array.isArray(countryRes && countryRes.results) ? countryRes.results : [];
    const countries = countryRows
      .filter((r) => r && Number(r.ballots) > 0)
      .map((r) => ({
        code: String(r.country || 'OTHER').trim().toUpperCase() || 'OTHER',
        ballots: Number(r.ballots)
      }));

    const dailyRows = Array.isArray(dailyRes && dailyRes.results) ? dailyRes.results : [];
    const daily = dailyRows
      .filter((r) => r && typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && Number(r.ballots) > 0)
      .map((r) => ({
        date: r.day,
        ballots: Number(r.ballots)
      }));

    const totalVotes = tracks.reduce((sum, item) => sum + item.votes, 0);

    return jsonResponse({
      ok: true,
      updatedAt: new Date().toISOString(),
      votingClosed: votingStatus.votingClosed,
      votingClosesAt: votingStatus.votingClosesAt,
      totalBallots,
      totalVotes,
      regionCount: countries.length,
      tracks,
      countries,
      daily
    });
  } catch (_) {
    return jsonResponse({ ok: false, error: 'SERVER_ERROR' }, 500);
  }
}
