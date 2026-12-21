/*
 * 2026 年度 Salsa 音樂獎票選設定檔（Cloudflare Pages + D1 正式模式）
 * 為什麼使用同網域 /api/ballot：
 * 由 Cloudflare Pages Functions 同源核發 HttpOnly Cookie 並寫入 D1 SQLite，
 * 免除跨網域 CORS 限制與前端暴露資料庫金鑰的風險。
 */
window.SALSA_AWARDS_CONFIG = {
  // 'cloudflare-api' | 'demo'
  backendMode: 'cloudflare-api',
  apiUrl: '/api/ballot',
  statsApiUrl: '/api/stats',
  nominationsApiUrl: '/api/nominations',

  // 本機草稿與語系偏好鍵名（已送出回執在正式模式以伺服器 Cookie + D1 為準）
  storageKey: 'sma_2026_ballot_v1',
  draftKey: 'sma_2026_draft_v1',
  langKey: 'sma_2026_lang_v1',
  nominationsDemoKey: 'sma_2026_nominations_demo_v1'
};
