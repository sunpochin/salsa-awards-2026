/*
 * 2026 年度 Salsa 音樂獎公開即時戰況頁 — 前端互動程式
 * 關鍵設計決策：
 * 1. 所有動態文字（歌名、藝人、地區統計）一律使用 textContent 與 DOM API 建構，不拼裝未跳脫 HTML，杜絕 XSS。
 * 2. 採用標準競爭排名（同票並列名次，如 1, 1, 3），讓領先與並列狀態一目了然。
 * 3. 在正式模式下每次載入與手動更新皆以 cache: 'no-store' 呼叫 /api/stats，確保呈現 D1 即時戰況。
 */
(function () {
  'use strict';

  const CONFIG = window.SALSA_AWARDS_CONFIG || {
    backendMode: 'cloudflare-api',
    apiUrl: '/api/ballot',
    statsApiUrl: '/api/stats',
    storageKey: 'sma_2026_ballot_v1',
    langKey: 'sma_2026_lang_v1'
  };

  const I18N = {
    zh: {
      pageTitle: '2026 年度 Salsa 音樂獎即時戰況 | Live Standings',
      navBackBallot: '返回投票頁',
      demoBanner: '目前為前端預覽示範戰況（正式模式將即時讀取 Cloudflare D1 投票統計）。',
      errLoadStats: '目前無法讀取即時統計，請稍後再試。',
      retryBtn: '重新讀取',
      liveBadge: '即時統計中',
      closedBadge: '投票已截止',
      editionBadge: '1st Edition · 2026',
      heroTitleMain: '2026 年度 Salsa',
      heroTitleAccent: '即時投票戰況',
      heroSubtitle: (n) => `每位舞友可從 ${n} 首 2026 Salsa、Timba、Son 與 Charanga 新曲中選出 3 首最愛。以下為目前即時累計排行，最終 Top 10 名單將於 2027.01.03 正式揭曉。`,
      goVoteCta: '前往投票',
      browseNomineesCta: (n) => `瀏覽 ${n} 首入圍歌單`,
      refreshBtn: '立即更新',
      refreshingBtn: '更新中…',
      schedPeriodLabel: '投票期間',
      schedRevealLabel: '揭曉時間',
      kpiBallotsLabel: '總參與票數',
      kpiBallotsSub: '每支瀏覽器限投 1 張選票',
      kpiPicksLabel: '累計投出曲次',
      kpiPicksSub: '每張選票選出 3 首曲目',
      kpiRegionsLabel: '參與舞圈地區',
      kpiRegionsSub: '跨越城市與國家統計',
      kpiLeaderLabel: '第一名得票率',
      kpiLeaderSubDefault: '佔全體選票支持比例',
      kpiLeaderSubTrack: (title) => `目前領先：${title}`,
      emptyTitle: '投票剛開跑，尚待第一張黑膠選票投入！',
      emptyDesc: '目前尚未收到任何正式選票。搶先成為第一位投票的舞友，幫你最愛的 3 首 2026 Salsa 新曲搶下開門紅。',
      emptyCta: '立即投下第一票',
      podiumKicker: 'CURRENT PODIUM · TOP 3',
      podiumTitle: '目前前三名領先曲目',
      podiumNote: '依即時票數排序，同票並列名次',
      leaderboardKicker: (n) => `FULL STANDINGS · ${n} NOMINEES`,
      leaderboardTitle: (n) => `完整 ${n} 首即時排行`,
      styleAll: (n) => `全部 ${n} 首`,
      styleLatinGrammy: "✦ Latin Grammy '26",
      onlyVoted: '僅看已獲票',
      summaryCount: (shown, total) => (shown === total ? `共 ${total} 首` : `顯示 ${shown} / ${total} 首`),
      cutoffLabel: '✦ TOP 10 年度揭曉入選線 · TOP 10 REVEAL CUTOFF ✦',
      emptyFiltered: '目前篩選條件下尚無符合或獲票的曲目。',
      insightsKicker: 'COMMUNITY PULSE',
      insightsTitle: '舞圈投票輪廓',
      regionsTitle: '全球舞圈地區分布',
      regionsBadge: (n) => `${n} 個地區`,
      stylesTitle: '曲風熱度分布',
      stylesBadge: (n) => `${n} 票次`,
      dailyTitle: '每日投票節奏',
      dailyBadge: (n) => `${n} 天`,
      footerVote: '返回投票頁',
      footerSalsa: 'Salsa 專區',
      footerPlaylists: '現場播歌紀錄',
      footerCredit: '名單彙整自 SunPoChin (Pachinko) 現場播歌年度歌單與 2026 Latin Grammy Salsa 候選 · 音樂版權歸各發行藝人與廠牌所有',
      awardWinnerBadge: "★ Latin Grammy '26 得獎",
      awardNomineeBadge: "✦ Latin Grammy '26 入圍",
      playSpotifyBtn: 'Spotify 30s',
      playPreviewBtn: '30s 試聽',
      pauseSpotifyBtn: '暫停試聽',
      errPreviewFailed: '這首歌的 30 秒試聽暫時無法播放，請直接開啟 Spotify 聆聽。',
      votesUnit: (n) => `${n} 票`,
      ballotsUnit: (n) => `${n} 張`,
      supportPct: (pct) => `佔 ${pct}% 選票`,
      updatedAtLabel: (timeStr) => `最後更新：${timeStr}`,
      toastRefreshed: '已更新最新投票戰況！',
      toastRefreshFailed: '更新失敗，請檢查網路後再試。',
      justVotedTitle: '你的選票已計入即時排行！以下已為你標出 3 首選曲目前名次：',
      alreadyVotedTitle: '你已完成本屆投票，下方已標出你的 3 首選曲目前排名：',
      myShareCardBtn: '查看我的 IG 分享卡',
      myPickBadge: '✓ 你投的歌'
    },
    en: {
      pageTitle: 'Salsa Music Award 2026 | Live Standings',
      navBackBallot: 'Back to Ballot',
      demoBanner: 'Preview demo standings: live mode queries aggregated Cloudflare D1 results.',
      errLoadStats: 'Unable to load live standings right now. Please try again.',
      retryBtn: 'Retry',
      liveBadge: 'LIVE STANDINGS',
      closedBadge: 'VOTING CLOSED',
      editionBadge: '1st Edition · 2026',
      heroTitleMain: 'Salsa Music Award',
      heroTitleAccent: 'Live Standings',
      heroSubtitle: (n) => `Each voter picks 3 favorites from ${n} curated 2026 Salsa, Timba, Son, and Charanga tracks. Track the live race below ahead of the official Top 10 reveal on Jan 3, 2027.`,
      goVoteCta: 'Cast Your Vote',
      browseNomineesCta: (n) => `Browse All ${n} Nominees`,
      refreshBtn: 'Refresh',
      refreshingBtn: 'Refreshing…',
      schedPeriodLabel: 'Voting Period',
      schedRevealLabel: 'Top 10 Reveal',
      kpiBallotsLabel: 'Total Ballots',
      kpiBallotsSub: '1 ballot per browser',
      kpiPicksLabel: 'Track Picks',
      kpiPicksSub: '3 tracks per ballot',
      kpiRegionsLabel: 'Regions Voted',
      kpiRegionsSub: 'Dance communities worldwide',
      kpiLeaderLabel: 'Leader Support',
      kpiLeaderSubDefault: 'Share of all ballots',
      kpiLeaderSubTrack: (title) => `Leading: ${title}`,
      emptyTitle: 'The crate is open — waiting for the very first ballot!',
      emptyDesc: 'No official ballots have been cast yet. Be the first dancer to drop 3 vinyl picks on the turntable.',
      emptyCta: 'Cast the First Ballot',
      podiumKicker: 'CURRENT PODIUM · TOP 3',
      podiumTitle: 'Current Top 3 Leaders',
      podiumNote: 'Ranked by live votes · ties share rank',
      leaderboardKicker: (n) => `FULL STANDINGS · ${n} NOMINEES`,
      leaderboardTitle: (n) => `Full ${n}-Track Standings`,
      styleAll: (n) => `All ${n}`,
      styleLatinGrammy: "✦ Latin Grammy '26",
      onlyVoted: 'With Votes Only',
      summaryCount: (shown, total) => (shown === total ? `${total} tracks` : `${shown} / ${total} tracks`),
      cutoffLabel: '✦ TOP 10 REVEAL CUTOFF · FINAL LIST LINE ✦',
      emptyFiltered: 'No tracks match the current filter.',
      insightsKicker: 'COMMUNITY PULSE',
      insightsTitle: 'Community Pulse',
      regionsTitle: 'Global Dance Communities',
      regionsBadge: (n) => `${n} region${n === 1 ? '' : 's'}`,
      stylesTitle: 'Style Breakdown',
      stylesBadge: (n) => `${n} picks`,
      dailyTitle: 'Daily Voting Momentum',
      dailyBadge: (n) => `${n} day${n === 1 ? '' : 's'}`,
      footerVote: 'Back to Ballot',
      footerSalsa: 'Salsa Hub',
      footerPlaylists: 'Social Playlists',
      footerCredit: 'Compiled from SunPoChin (Pachinko) social floor playlists & 2026 Latin Grammy Salsa nominees · Rights belong to respective artists & labels',
      awardWinnerBadge: "★ Latin Grammy '26 Winner",
      awardNomineeBadge: "✦ Latin Grammy '26 Nominee",
      playSpotifyBtn: 'Spotify 30s',
      playPreviewBtn: '30s Preview',
      pauseSpotifyBtn: 'Pause',
      errPreviewFailed: '30s preview failed to play here. Try opening the track on Spotify.',
      votesUnit: (n) => `${n} vote${n === 1 ? '' : 's'}`,
      ballotsUnit: (n) => `${n} ballot${n === 1 ? '' : 's'}`,
      supportPct: (pct) => `${pct}% of ballots`,
      updatedAtLabel: (timeStr) => `Updated ${timeStr}`,
      toastRefreshed: 'Live standings refreshed!',
      toastRefreshFailed: 'Could not refresh standings. Please try again.',
      justVotedTitle: 'Your ballot is live! Here is where your 3 picks stand right now:',
      alreadyVotedTitle: 'You have voted — your 3 picks are highlighted below:',
      myShareCardBtn: 'My IG Share Card',
      myPickBadge: '✓ Your Pick'
    }
  };

  const COUNTRIES = [
    { code: 'TW', flag: '🇹🇼', zh: '台灣', en: 'Taiwan' },
    { code: 'HK', flag: '🇭🇰', zh: '香港', en: 'Hong Kong' },
    { code: 'MO', flag: '🇲🇴', zh: '澳門', en: 'Macau' },
    { code: 'JP', flag: '🇯🇵', zh: '日本', en: 'Japan' },
    { code: 'KR', flag: '🇰🇷', zh: '韓國', en: 'South Korea' },
    { code: 'SG', flag: '🇸🇬', zh: '新加坡', en: 'Singapore' },
    { code: 'MY', flag: '🇲🇾', zh: '馬來西亞', en: 'Malaysia' },
    { code: 'TH', flag: '🇹🇭', zh: '泰國', en: 'Thailand' },
    { code: 'VN', flag: '🇻🇳', zh: '越南', en: 'Vietnam' },
    { code: 'PH', flag: '🇵🇭', zh: '菲律賓', en: 'Philippines' },
    { code: 'ID', flag: '🇮🇩', zh: '印尼', en: 'Indonesia' },
    { code: 'CN', flag: '🇨🇳', zh: '中國', en: 'China' },
    { code: 'IN', flag: '🇮🇳', zh: '印度', en: 'India' },
    { code: 'AU', flag: '🇦🇺', zh: '澳洲', en: 'Australia' },
    { code: 'NZ', flag: '🇳🇿', zh: '紐西蘭', en: 'New Zealand' },
    { code: 'US', flag: '🇺🇸', zh: '美國', en: 'United States' },
    { code: 'CA', flag: '🇨🇦', zh: '加拿大', en: 'Canada' },
    { code: 'MX', flag: '🇲🇽', zh: '墨西哥', en: 'Mexico' },
    { code: 'PR', flag: '🇵🇷', zh: '波多黎各', en: 'Puerto Rico' },
    { code: 'CU', flag: '🇨🇺', zh: '古巴', en: 'Cuba' },
    { code: 'DO', flag: '🇩🇴', zh: '多明尼加', en: 'Dominican Republic' },
    { code: 'CO', flag: '🇨🇴', zh: '哥倫比亞', en: 'Colombia' },
    { code: 'PE', flag: '🇵🇪', zh: '秘魯', en: 'Peru' },
    { code: 'VE', flag: '🇻🇪', zh: '委內瑞拉', en: 'Venezuela' },
    { code: 'BR', flag: '🇧🇷', zh: '巴西', en: 'Brazil' },
    { code: 'AR', flag: '🇦🇷', zh: '阿根廷', en: 'Argentina' },
    { code: 'CL', flag: '🇨🇱', zh: '智利', en: 'Chile' },
    { code: 'ES', flag: '🇪🇸', zh: '西班牙', en: 'Spain' },
    { code: 'IT', flag: '🇮🇹', zh: '義大利', en: 'Italy' },
    { code: 'FR', flag: '🇫🇷', zh: '法國', en: 'France' },
    { code: 'DE', flag: '🇩🇪', zh: '德國', en: 'Germany' },
    { code: 'GB', flag: '🇬🇧', zh: '英國', en: 'United Kingdom' },
    { code: 'NL', flag: '🇳🇱', zh: '荷蘭', en: 'Netherlands' },
    { code: 'CH', flag: '🇨🇭', zh: '瑞士', en: 'Switzerland' },
    { code: 'PL', flag: '🇵🇱', zh: '波蘭', en: 'Poland' },
    { code: 'PT', flag: '🇵🇹', zh: '葡萄牙', en: 'Portugal' },
    { code: 'SE', flag: '🇸🇪', zh: '瑞典', en: 'Sweden' },
    { code: 'NO', flag: '🇳🇴', zh: '挪威', en: 'Norway' },
    { code: 'DK', flag: '🇩🇰', zh: '丹麥', en: 'Denmark' },
    { code: 'FI', flag: '🇫🇮', zh: '芬蘭', en: 'Finland' },
    { code: 'BE', flag: '🇧🇪', zh: '比利時', en: 'Belgium' },
    { code: 'AT', flag: '🇦🇹', zh: '奧地利', en: 'Austria' },
    { code: 'AE', flag: '🇦🇪', zh: '阿聯酋', en: 'United Arab Emirates' },
    { code: 'IL', flag: '🇮🇱', zh: '以色列', en: 'Israel' },
    { code: 'TR', flag: '🇹🇷', zh: '土耳其', en: 'Turkey' },
    { code: 'ZA', flag: '🇿🇦', zh: '南非', en: 'South Africa' },
    { code: 'OTHER', flag: '🌍', zh: '其他國家 / 地區', en: 'Other Country / Region' }
  ];

  const COUNTRY_MAP = new Map(COUNTRIES.map((c) => [c.code, c]));

  const STYLE_ORDER = ['dura', 'romantica', 'timba', 'charanga', 'modern'];
  const STYLE_LABELS = {
    dura: 'Salsa Dura',
    romantica: 'Romántica',
    timba: 'Timba / Son',
    charanga: 'Charanga',
    modern: 'Modern / Pop'
  };

  function resolveInitialLang() {
    const params = new URLSearchParams(window.location.search);
    const paramLang = params.get('lang');
    if (paramLang === 'en' || paramLang === 'zh') return paramLang;
    try {
      const saved = localStorage.getItem(CONFIG.langKey);
      if (saved === 'en' || saved === 'zh') return saved;
    } catch (_) {
      // 忽略私密模式限制
    }
    return navigator.language && navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  }

  const initialParams = new URLSearchParams(window.location.search);
  const initialJustVoted = initialParams.get('justVoted') === '1';
  const initialPreviewClosed = initialParams.get('previewClosed') === '1';
  if (initialJustVoted) {
    initialParams.delete('justVoted');
    const cleanedUrl = `${window.location.pathname}${initialParams.toString() ? `?${initialParams.toString()}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanedUrl);
  }

  const state = {
    lang: resolveInitialLang(),
    edition: null,
    tracks: [],
    stats: null,
    myChoices: [],
    justVoted: initialJustVoted,
    previewClosed: initialPreviewClosed,
    votingClosed: false,
    activeStyle: 'all',
    onlyVoted: false,
    playingTrackId: null,
    isAudioPlaying: false,
    isRefreshing: false
  };

  const el = {};

  function t(key, ...args) {
    const dict = I18N[state.lang] || I18N.zh;
    const val = dict[key] !== undefined ? dict[key] : I18N.zh[key];
    return typeof val === 'function' ? val(...args) : val;
  }

  function formatCountry(code) {
    const upper = String(code || 'OTHER').toUpperCase();
    const item = COUNTRY_MAP.get(upper);
    if (!item) return `🌐 ${upper}`;
    return `${item.flag} ${state.lang === 'zh' ? item.zh : item.en}`;
  }

  function formatPercent(part, total) {
    if (!total || total <= 0) return '0.0';
    return ((part / total) * 100).toFixed(1);
  }

  function formatSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const whole = Math.floor(sec);
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function formatUpdatedTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(state.lang === 'zh' ? 'zh-TW' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2600);
  }

  // ── HTML5 Audio 30 秒試聽播放控制 ──
  const audio = new Audio();
  audio.preload = 'none';

  // 若暫無精確 Spotify Track ID，改連至 Spotify 搜尋結果頁，避免產生無效網址
  function getSpotifyUrl(track) {
    if (track && track.spotifyId) {
      return `https://open.spotify.com/track/${track.spotifyId}`;
    }
    return `https://open.spotify.com/search/${encodeURIComponent(`${(track && track.artist) || ''} ${(track && track.title) || ''}`.trim())}`;
  }

  function syncAudioBar(trackOverride) {
    const track = trackOverride || state.tracks.find((item) => item.id === state.playingTrackId);
    if (!track) return;
    el.audioBarCover.src = track.cover;
    el.audioBarCover.alt = track.title;
    el.audioBarTitle.textContent = track.title;
    el.audioBarArtist.textContent = track.artist;
    el.audioBarSpotifyLink.href = getSpotifyUrl(track);
    el.audioBarToggle.textContent = state.isAudioPlaying ? '❚❚' : '▶';
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
    el.audioBarSeek.max = String(dur);
    el.audioBarSeek.value = String(audio.currentTime || 0);
    el.audioBarCurrent.textContent = formatSeconds(audio.currentTime || 0);
    el.audioBarDuration.textContent = formatSeconds(dur);
  }

  function stopAndCloseAudioBar() {
    audio.pause();
    audio.removeAttribute('src');
    state.isAudioPlaying = false;
    state.playingTrackId = null;
    el.audioBar.hidden = true;
    document.body.classList.remove('has-drawer');
    renderStandings();
  }

  function playSpotifyPreview(track) {
    if (!track || !track.previewUrl) {
      showToast(t('errPreviewFailed'));
      return;
    }

    if (state.playingTrackId === track.id) {
      if (audio.paused) {
        audio.play().catch(() => showToast(t('errPreviewFailed')));
        state.isAudioPlaying = true;
      } else {
        audio.pause();
        state.isAudioPlaying = false;
      }
      syncAudioBar(track);
      renderStandings();
      return;
    }

    state.playingTrackId = track.id;
    state.isAudioPlaying = true;
    audio.src = track.previewUrl;
    audio.currentTime = 0;

    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        state.isAudioPlaying = false;
        showToast(t('errPreviewFailed'));
        syncAudioBar(track);
        renderStandings();
      });
    }

    syncAudioBar(track);
    el.audioBar.hidden = false;
    document.body.classList.add('has-drawer');
    renderStandings();
  }

  audio.addEventListener('timeupdate', () => {
    if (!state.playingTrackId) return;
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
    el.audioBarSeek.max = String(dur);
    el.audioBarSeek.value = String(audio.currentTime || 0);
    el.audioBarCurrent.textContent = formatSeconds(audio.currentTime || 0);
    el.audioBarDuration.textContent = formatSeconds(dur);
  });

  audio.addEventListener('ended', () => {
    state.isAudioPlaying = false;
    syncAudioBar();
    renderStandings();
  });

  audio.addEventListener('error', () => {
    if (!state.playingTrackId) return;
    state.isAudioPlaying = false;
    showToast(t('errPreviewFailed'));
    syncAudioBar();
    renderStandings();
  });

  // ── 競爭排名與聚合資料整理 ──
  function buildRankedTracks() {
    const voteMap = new Map();
    if (state.stats && Array.isArray(state.stats.tracks)) {
      state.stats.tracks.forEach((item) => {
        voteMap.set(item.id, Number(item.votes) || 0);
      });
    }

    const totalBallots = state.stats ? Number(state.stats.totalBallots || 0) : 0;
    const merged = state.tracks.map((track) => ({
      track,
      votes: voteMap.get(track.id) || 0
    }));

    // 票數高者在前，同票依收錄編號排序保持穩定
    merged.sort((a, b) => {
      if (b.votes !== a.votes) return b.votes - a.votes;
      return String(a.track.catalogNo).localeCompare(String(b.track.catalogNo));
    });

    // 標準競爭排名（1, 1, 3...），零票曲目在已有投票時以 null 標示暫無名次
    let currentRank = 0;
    let lastVotes = null;
    merged.forEach((entry, idx) => {
      if (totalBallots === 0) {
        entry.rank = idx + 1;
        return;
      }
      if (entry.votes === 0) {
        entry.rank = null;
        return;
      }
      if (entry.votes !== lastVotes) {
        currentRank = idx + 1;
        lastVotes = entry.votes;
      }
      entry.rank = currentRank;
    });

    return merged;
  }

  function buildDemoStats() {
    const baseCounts = {
      '5-minutos': 24,
      'idilio': 21,
      'aqui-se-baila-de-to': 18,
      'azucar': 16,
      'nombre-y-apellido': 15,
      'realidad-es': 14,
      'la-piragua': 12,
      'fantasia': 11,
      'invicto': 10,
      'latino': 9,
      'gitana': 8,
      'cambiare': 7,
      'borracho': 6,
      'te-voy-a-dar-candela': 5
    };

    // 合併本機 demo 試投票，讓預覽者投完後切來戰況頁也能立刻看到自己那一票
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.choices)) {
          parsed.choices.forEach((id) => {
            baseCounts[id] = (baseCounts[id] || 0) + 1;
          });
        }
      }
    } catch (_) {
      // 忽略本機讀取錯誤
    }

    const tracks = Object.entries(baseCounts)
      .map(([id, votes]) => ({ id, votes }))
      .sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id));

    const totalVotes = tracks.reduce((s, x) => s + x.votes, 0);
    const totalBallots = Math.ceil(totalVotes / 3);

    return {
      ok: true,
      updatedAt: new Date().toISOString(),
      totalBallots,
      totalVotes,
      regionCount: 6,
      tracks,
      countries: [
        { code: 'TW', ballots: Math.max(1, Math.round(totalBallots * 0.48)) },
        { code: 'JP', ballots: Math.max(1, Math.round(totalBallots * 0.16)) },
        { code: 'HK', ballots: Math.max(1, Math.round(totalBallots * 0.12)) },
        { code: 'SG', ballots: Math.max(1, Math.round(totalBallots * 0.10)) },
        { code: 'US', ballots: Math.max(1, Math.round(totalBallots * 0.08)) },
        { code: 'KR', ballots: Math.max(1, Math.round(totalBallots * 0.06)) }
      ],
      daily: [
        { date: '2026-12-22', ballots: Math.max(1, Math.round(totalBallots * 0.35)) },
        { date: '2026-12-23', ballots: Math.max(1, Math.round(totalBallots * 0.40)) },
        { date: '2026-12-24', ballots: Math.max(1, Math.round(totalBallots * 0.25)) }
      ]
    };
  }

  async function fetchStats() {
    if (CONFIG.backendMode === 'demo') {
      return buildDemoStats();
    }
    const endpoint = CONFIG.statsApiUrl || '/api/stats';
    const res = await fetch(endpoint, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP_' + res.status);
    const data = await res.json();
    if (!data || !data.ok) throw new Error((data && data.error) || 'SERVER_ERROR');
    return data;
  }

  // 非阻塞讀取個人選票回執，讓剛投完票或回訪的舞友能直接在排行榜看到自己選的 3 首歌
  async function fetchMyBallot() {
    if (CONFIG.backendMode === 'demo') {
      try {
        const raw = localStorage.getItem(CONFIG.storageKey);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return parsed && Array.isArray(parsed.choices) ? parsed.choices : [];
      } catch (_) {
        return [];
      }
    }
    try {
      const res = await fetch(CONFIG.apiUrl || '/api/ballot', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!res.ok) return [];
      const data = await res.json();
      if (data && data.submitted && data.ballot && Array.isArray(data.ballot.choices)) {
        return data.ballot.choices;
      }
    } catch (_) {
      // 忽略個人回執讀取失敗，避免影響公開戰況顯示
    }
    return [];
  }

  // ── 畫面渲染函式（全部採安全 DOM API） ──
  function applyI18n() {
    document.documentElement.lang = state.lang === 'zh' ? 'zh-TW' : 'en';
    document.title = t('pageTitle');

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.lang === state.lang ? 'true' : 'false');
    });

    const trackCount = state.tracks.length || 50;
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      node.textContent = t(node.dataset.i18n, trackCount);
    });

    if (state.edition) {
      el.schedPeriod.textContent = state.edition.votingPeriod[state.lang] || state.edition.votingPeriod.zh;
      el.schedReveal.textContent = state.edition.announcementDate[state.lang] || state.edition.announcementDate.zh;
    }

    renderStandings();
  }

  function renderKpis(rankedTracks) {
    const stats = state.stats;
    if (!stats) return;

    const totalBallots = Number(stats.totalBallots || 0);
    const totalVotes = Number(stats.totalVotes || 0);
    const regionCount = Number(stats.regionCount || 0);

    el.kpiBallots.textContent = totalBallots.toLocaleString();
    el.kpiPicks.textContent = totalVotes.toLocaleString();
    el.kpiRegions.textContent = regionCount.toLocaleString();

    const leader = rankedTracks[0];
    if (totalBallots > 0 && leader && leader.votes > 0) {
      el.kpiLeaderRate.textContent = `${formatPercent(leader.votes, totalBallots)}%`;
      el.kpiLeaderSub.textContent = t('kpiLeaderSubTrack', leader.track.title);
    } else {
      el.kpiLeaderRate.textContent = '—';
      el.kpiLeaderSub.textContent = t('kpiLeaderSubDefault');
    }

    const timeStr = formatUpdatedTime(stats.updatedAt);
    el.lastUpdatedText.textContent = timeStr ? t('updatedAtLabel', timeStr) : '';
  }

  function renderPodium(rankedTracks) {
    const totalBallots = Number((state.stats && state.stats.totalBallots) || 0);
    const topThree = rankedTracks.filter((item) => item.votes > 0).slice(0, 3);

    if (totalBallots === 0 || topThree.length === 0) {
      el.podiumSection.hidden = true;
      el.podiumGrid.innerHTML = '';
      return;
    }

    el.podiumSection.hidden = false;
    el.podiumGrid.innerHTML = '';
    const maxVotes = topThree[0].votes || 1;

    topThree.forEach((entry, idx) => {
      const slot = idx + 1;
      const track = entry.track;
      const rankNum = entry.rank || slot;
      const isPlaying = state.playingTrackId === track.id && state.isAudioPlaying;

      const card = document.createElement('article');
      const isMyPick = state.myChoices.includes(track.id);
      card.className = `podium-card is-slot-${slot}${isMyPick ? ' is-my-pick' : ''}${isPlaying ? ' is-playing' : ''}`;

      // 頂部名次膠囊與目錄編號
      const topRow = document.createElement('div');
      topRow.className = 'podium-top-row';

      const rankPill = document.createElement('span');
      rankPill.className = `podium-rank-pill rank-${Math.min(rankNum, 3)}`;
      rankPill.textContent = rankNum === 1 ? `★ #${rankNum}` : `#${rankNum}`;

      const catSpan = document.createElement('span');
      catSpan.className = 'catalog-no';
      catSpan.textContent = `NO.${track.catalogNo}`;
      topRow.append(rankPill, catSpan);

      // 專輯封面 + 探出黑膠碟
      const coverWrap = document.createElement('div');
      coverWrap.className = 'podium-cover-wrap';
      const peek = document.createElement('div');
      peek.className = 'cover-peek-disc';
      peek.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.className = 'cover-img';
      img.src = track.cover;
      img.alt = `${track.title} — ${track.artist}`;
      img.loading = 'eager';
      coverWrap.append(peek, img);

      // 曲名、藝人與標籤
      const meta = document.createElement('div');
      meta.className = 'podium-meta';
      const titleEl = document.createElement('h3');
      titleEl.className = 'podium-title';
      titleEl.textContent = track.title;
      const artistEl = document.createElement('div');
      artistEl.className = 'podium-artist';
      artistEl.textContent = track.artist;

      const badges = document.createElement('div');
      badges.className = 'podium-badges';
      const styleTag = document.createElement('span');
      styleTag.className = 'style-tag';
      styleTag.dataset.style = track.style;
      styleTag.textContent = STYLE_LABELS[track.style] || track.style;
      badges.appendChild(styleTag);

      if (track.latinGrammy) {
        const awardBadge = document.createElement('span');
        awardBadge.className = 'award-badge';
        awardBadge.dataset.status = track.latinGrammy.status || 'nominee';
        awardBadge.textContent = track.latinGrammy.status === 'winner'
          ? t('awardWinnerBadge')
          : t('awardNomineeBadge');
        badges.appendChild(awardBadge);
      }

      if (isMyPick) {
        const myBadge = document.createElement('span');
        myBadge.className = 'my-pick-badge';
        myBadge.textContent = t('myPickBadge');
        badges.appendChild(myBadge);
      }

      meta.append(titleEl, artistEl, badges);

      // 票數與百分比進度條
      const statsBox = document.createElement('div');
      statsBox.className = 'podium-stats-box';

      const votesLine = document.createElement('div');
      votesLine.className = 'podium-votes-line';
      const votesNum = document.createElement('span');
      votesNum.className = 'podium-votes-num';
      votesNum.textContent = t('votesUnit', entry.votes);
      const pctSpan = document.createElement('span');
      pctSpan.className = 'podium-share-pct';
      pctSpan.textContent = t('supportPct', formatPercent(entry.votes, totalBallots));
      votesLine.append(votesNum, pctSpan);

      const barTrack = document.createElement('div');
      barTrack.className = 'podium-bar-track';
      const barFill = document.createElement('div');
      barFill.className = 'podium-bar-fill';
      barFill.style.width = `${Math.max(6, Math.round((entry.votes / maxVotes) * 100))}%`;
      barTrack.appendChild(barFill);
      statsBox.append(votesLine, barTrack);

      // 試聽與 Spotify 連結
      const actions = document.createElement('div');
      actions.className = 'podium-actions';

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = `media-btn media-btn-spotify${isPlaying ? ' is-active' : ''}`;
      const previewLabel = track.spotifyId ? t('playSpotifyBtn') : t('playPreviewBtn');
      playBtn.textContent = isPlaying ? `❚❚ ${t('pauseSpotifyBtn')}` : `▶ ${previewLabel}`;
      playBtn.addEventListener('click', () => playSpotifyPreview(track));

      const extLink = document.createElement('a');
      extLink.className = 'spotify-ext-link';
      extLink.href = getSpotifyUrl(track);
      extLink.target = '_blank';
      extLink.rel = 'noopener noreferrer';
      extLink.setAttribute('aria-label', `Open ${track.title} on Spotify`);
      extLink.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

      actions.append(playBtn, extLink);
      card.append(topRow, coverWrap, meta, statsBox, actions);
      el.podiumGrid.appendChild(card);
    });
  }

  function renderLeaderboard(rankedTracks) {
    const totalBallots = Number((state.stats && state.stats.totalBallots) || 0);
    const maxVotes = rankedTracks.reduce((m, item) => Math.max(m, item.votes), 0) || 1;

    const filtered = rankedTracks.filter((entry) => {
      if (state.onlyVoted && entry.votes === 0) return false;
      if (state.activeStyle === 'latin-grammy') return Boolean(entry.track.latinGrammy);
      if (state.activeStyle !== 'all' && entry.track.style !== state.activeStyle) return false;
      return true;
    });

    el.lbSummaryPill.textContent = t('summaryCount', filtered.length, rankedTracks.length);
    el.leaderboardList.innerHTML = '';

    if (filtered.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'empty-state';
      emptyEl.textContent = t('emptyFiltered');
      el.leaderboardList.appendChild(emptyEl);
      return;
    }

    const showCutoffLine = state.activeStyle === 'all' && !state.onlyVoted && totalBallots > 0;

    filtered.forEach((entry, idx) => {
      const { track, votes, rank } = entry;
      const isTop10 = totalBallots > 0 && votes > 0 && idx < 10;
      const isMyPick = state.myChoices.includes(track.id);
      const isPlaying = state.playingTrackId === track.id && state.isAudioPlaying;

      const row = document.createElement('article');
      row.className = `lb-row${isTop10 ? ' is-top10' : ''}${isMyPick ? ' is-my-pick' : ''}${isPlaying ? ' is-playing' : ''}`;

      // 名次
      const rankEl = document.createElement('div');
      let rankClass = 'lb-rank';
      if (rank !== null && rank <= 3 && totalBallots > 0) {
        rankClass += ` rank-${rank}`;
      } else if (isTop10) {
        rankClass += ' is-top10';
      }
      rankEl.className = rankClass;
      rankEl.textContent = rank !== null ? `#${rank}` : '—';

      // 可點擊試聽的專輯封面
      const coverBtn = document.createElement('button');
      coverBtn.type = 'button';
      coverBtn.className = 'lb-cover-btn';
      const previewLabel = track.spotifyId ? t('playSpotifyBtn') : t('playPreviewBtn');
      coverBtn.setAttribute('aria-label', `${isPlaying ? t('pauseSpotifyBtn') : previewLabel} — ${track.title}`);
      coverBtn.addEventListener('click', () => playSpotifyPreview(track));

      const coverImg = document.createElement('img');
      coverImg.className = 'lb-cover-img';
      coverImg.src = track.cover;
      coverImg.alt = `${track.title} — ${track.artist}`;
      coverImg.loading = 'lazy';
      coverImg.decoding = 'async';

      const coverOverlay = document.createElement('span');
      coverOverlay.className = 'lb-cover-overlay';
      coverOverlay.textContent = isPlaying ? '❚❚' : '▶';
      coverBtn.append(coverImg, coverOverlay);

      // 曲目資訊
      const meta = document.createElement('div');
      meta.className = 'lb-track-meta';
      const titleLine = document.createElement('div');
      titleLine.className = 'lb-title-line';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'lb-title';
      titleSpan.textContent = track.title;
      titleLine.appendChild(titleSpan);
      if (isMyPick) {
        const myBadge = document.createElement('span');
        myBadge.className = 'my-pick-badge';
        myBadge.textContent = t('myPickBadge');
        titleLine.appendChild(myBadge);
      }

      const subLine = document.createElement('div');
      subLine.className = 'lb-sub-line';
      const artistSpan = document.createElement('span');
      artistSpan.className = 'lb-artist';
      artistSpan.textContent = track.artist;

      const styleTag = document.createElement('span');
      styleTag.className = 'style-tag';
      styleTag.dataset.style = track.style;
      styleTag.textContent = STYLE_LABELS[track.style] || track.style;
      subLine.append(artistSpan, styleTag);

      if (track.latinGrammy) {
        const award = document.createElement('span');
        award.className = 'award-badge';
        award.dataset.status = track.latinGrammy.status || 'nominee';
        award.textContent = track.latinGrammy.status === 'winner'
          ? t('awardWinnerBadge')
          : t('awardNomineeBadge');
        subLine.appendChild(award);
      }

      meta.append(titleLine, subLine);

      // 比例進度條
      const barWrap = document.createElement('div');
      barWrap.className = 'lb-bar-wrap';
      barWrap.setAttribute('aria-hidden', 'true');
      const barFill = document.createElement('div');
      barFill.className = 'lb-bar-fill';
      const widthPct = votes > 0 ? Math.max(4, Math.round((votes / maxVotes) * 100)) : 0;
      barFill.style.width = `${widthPct}%`;
      barWrap.appendChild(barFill);

      // 票數與支持率
      const votesCol = document.createElement('div');
      votesCol.className = 'lb-votes-col';
      const votesCount = document.createElement('div');
      votesCount.className = 'lb-votes-count';
      votesCount.textContent = t('votesUnit', votes);
      const votesPct = document.createElement('div');
      votesPct.className = 'lb-votes-pct';
      votesPct.textContent = totalBallots > 0 ? `${formatPercent(votes, totalBallots)}%` : '0.0%';
      votesCol.append(votesCount, votesPct);

      // Spotify 外部連結
      const extLink = document.createElement('a');
      extLink.className = 'spotify-ext-link';
      extLink.href = getSpotifyUrl(track);
      extLink.target = '_blank';
      extLink.rel = 'noopener noreferrer';
      extLink.setAttribute('aria-label', `Open ${track.title} on Spotify`);
      extLink.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

      row.append(rankEl, coverBtn, meta, barWrap, votesCol, extLink);
      el.leaderboardList.appendChild(row);

      // 完整檢視且已有票數時，在第 10 名下方插入 Top 10 入選門檻分隔線
      if (showCutoffLine && idx === 9 && filtered.length > 10) {
        const divider = document.createElement('div');
        divider.className = 'lb-cutoff-divider';
        divider.textContent = t('cutoffLabel');
        el.leaderboardList.appendChild(divider);
      }
    });
  }

  function renderInsights(rankedTracks) {
    const stats = state.stats;
    const totalBallots = Number((stats && stats.totalBallots) || 0);
    if (!stats || totalBallots === 0) {
      el.insightsSection.hidden = true;
      return;
    }

    el.insightsSection.hidden = false;

    // 1. 全球舞圈地區分布
    const countries = Array.isArray(stats.countries) ? stats.countries : [];
    el.regionsBadge.textContent = t('regionsBadge', countries.length);
    el.regionsList.innerHTML = '';

    const maxRegionBallots = countries.reduce((m, c) => Math.max(m, c.ballots), 0) || 1;
    countries.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'region-bar-row';

      const top = document.createElement('div');
      top.className = 'region-bar-top';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'region-bar-name';
      nameSpan.textContent = formatCountry(c.code);

      const numSpan = document.createElement('span');
      numSpan.className = 'region-bar-num';
      numSpan.textContent = `${t('ballotsUnit', c.ballots)} · ${formatPercent(c.ballots, totalBallots)}%`;
      top.append(nameSpan, numSpan);

      const trackBar = document.createElement('div');
      trackBar.className = 'region-bar-track';
      const fill = document.createElement('div');
      fill.className = 'region-bar-fill';
      fill.style.width = `${Math.max(5, Math.round((c.ballots / maxRegionBallots) * 100))}%`;
      trackBar.appendChild(fill);

      row.append(top, trackBar);
      el.regionsList.appendChild(row);
    });

    // 2. 曲風熱度分布
    const styleTotals = {};
    STYLE_ORDER.forEach((s) => { styleTotals[s] = 0; });
    rankedTracks.forEach((entry) => {
      const s = entry.track.style;
      if (styleTotals[s] !== undefined) {
        styleTotals[s] += entry.votes;
      }
    });
    const totalPicks = Object.values(styleTotals).reduce((a, b) => a + b, 0);
    el.stylesBadge.textContent = t('stylesBadge', totalPicks);

    el.styleStackBar.innerHTML = '';
    el.stylesList.innerHTML = '';

    const sortedStyles = [...STYLE_ORDER].sort((a, b) => styleTotals[b] - styleTotals[a]);
    sortedStyles.forEach((styleKey) => {
      const count = styleTotals[styleKey];
      if (count > 0 && totalPicks > 0) {
        const seg = document.createElement('div');
        seg.className = 'style-stack-seg';
        seg.dataset.style = styleKey;
        seg.style.flexGrow = String(count);
        seg.title = `${STYLE_LABELS[styleKey]}: ${count}`;
        el.styleStackBar.appendChild(seg);
      }

      const row = document.createElement('div');
      row.className = 'style-legend-row';
      const left = document.createElement('div');
      left.className = 'style-legend-left';
      const swatch = document.createElement('span');
      swatch.className = 'style-swatch';
      swatch.dataset.style = styleKey;
      const name = document.createElement('span');
      name.textContent = STYLE_LABELS[styleKey];
      left.append(swatch, name);

      const num = document.createElement('span');
      num.className = 'style-legend-num';
      num.textContent = `${t('votesUnit', count)} · ${formatPercent(count, totalPicks)}%`;

      row.append(left, num);
      el.stylesList.appendChild(row);
    });

    // 3. 每日投票節奏
    const daily = Array.isArray(stats.daily) ? stats.daily : [];
    el.dailyBadge.textContent = t('dailyBadge', daily.length);
    el.dailyChart.innerHTML = '';

    const maxDaily = daily.reduce((m, d) => Math.max(m, d.ballots), 0) || 1;
    daily.forEach((d) => {
      const col = document.createElement('div');
      col.className = 'daily-col';

      const countEl = document.createElement('div');
      countEl.className = 'daily-count';
      countEl.textContent = String(d.ballots);

      const stage = document.createElement('div');
      stage.className = 'daily-bar-stage';
      const fill = document.createElement('div');
      fill.className = 'daily-bar-fill';
      fill.style.height = `${Math.max(10, Math.round((d.ballots / maxDaily) * 100))}%`;
      stage.appendChild(fill);

      const dateEl = document.createElement('div');
      dateEl.className = 'daily-date';
      dateEl.textContent = d.date.slice(5).replace('-', '/');

      col.append(countEl, stage, dateEl);
      el.dailyChart.appendChild(col);
    });
  }

  function computeResultsVotingClosed() {
    if (state.previewClosed) return true;
    if (state.stats && typeof state.stats.votingClosed === 'boolean') {
      return state.stats.votingClosed;
    }
    const cutoffMs = Date.parse(CONFIG.votingClosesAt || '2027-01-01T00:00:00+08:00');
    return Number.isFinite(cutoffMs) ? Date.now() >= cutoffMs : false;
  }

  function renderMyPicksBanner(rankedTracks) {
    if (!el.myPicksBanner || !el.heroVoteCta) return;

    if (!state.myChoices.length) {
      el.myPicksBanner.hidden = true;
      el.heroVoteCta.setAttribute('href', './');
      const labelNode = el.heroVoteCta.querySelector('[data-i18n]');
      if (labelNode) {
        labelNode.textContent = state.votingClosed
          ? t('browseNomineesCta', state.tracks.length || 50)
          : t('goVoteCta');
      }
      return;
    }

    el.myPicksBanner.hidden = false;
    el.myPicksTitle.textContent = state.justVoted ? t('justVotedTitle') : t('alreadyVotedTitle');

    el.heroVoteCta.setAttribute('href', './?share=1');
    const labelNode = el.heroVoteCta.querySelector('[data-i18n]');
    if (labelNode) labelNode.textContent = t('myShareCardBtn');

    const rankById = new Map(rankedTracks.map((item) => [item.track.id, item]));
    el.myPicksChips.innerHTML = '';
    state.myChoices.forEach((id) => {
      const entry = rankById.get(id);
      if (!entry) return;
      const chip = document.createElement('span');
      chip.className = 'my-pick-chip';
      const rankSpan = document.createElement('span');
      rankSpan.className = 'my-pick-chip-rank';
      rankSpan.textContent = entry.rank !== null ? `#${entry.rank}` : '—';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'my-pick-chip-title';
      titleSpan.textContent = entry.track.title;
      chip.append(rankSpan, titleSpan);
      el.myPicksChips.appendChild(chip);
    });
  }

  function renderStandings() {
    if (!state.tracks.length || !state.stats) return;

    state.votingClosed = computeResultsVotingClosed();
    if (el.liveBadgePill && el.liveBadgeText) {
      el.liveBadgePill.classList.toggle('is-closed', state.votingClosed);
      el.liveBadgeText.textContent = state.votingClosed ? t('closedBadge') : t('liveBadge');
    }

    const totalBallots = Number(state.stats.totalBallots || 0);
    const rankedTracks = buildRankedTracks();

    el.emptyStandings.hidden = totalBallots > 0;
    renderMyPicksBanner(rankedTracks);
    renderKpis(rankedTracks);
    renderPodium(rankedTracks);
    renderLeaderboard(rankedTracks);
    renderInsights(rankedTracks);
  }

  async function refreshStandings(isManual) {
    if (state.isRefreshing) return;
    state.isRefreshing = true;
    el.refreshStatsBtn.disabled = true;
    el.refreshStatsBtn.querySelector('[data-i18n]').textContent = t('refreshingBtn');
    el.resultsErrorBanner.hidden = true;

    try {
      state.stats = await fetchStats();
      renderStandings();
      if (isManual) showToast(t('toastRefreshed'));
    } catch (_) {
      el.resultsErrorBanner.hidden = false;
      if (isManual) showToast(t('toastRefreshFailed'));
    } finally {
      state.isRefreshing = false;
      el.refreshStatsBtn.disabled = false;
      el.refreshStatsBtn.querySelector('[data-i18n]').textContent = t('refreshBtn');
    }
  }

  function bindEvents() {
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang === 'en' ? 'en' : 'zh';
        if (nextLang === state.lang) return;
        state.lang = nextLang;
        try {
          localStorage.setItem(CONFIG.langKey, nextLang);
        } catch (_) {
          // 忽略儲存限制
        }
        applyI18n();
      });
    });

    document.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.activeStyle = pill.dataset.style || 'all';
        document.querySelectorAll('.filter-pill').forEach((node) => {
          node.setAttribute('aria-pressed', node === pill ? 'true' : 'false');
        });
        renderStandings();
      });
    });

    el.onlyVotedBtn.addEventListener('click', () => {
      state.onlyVoted = !state.onlyVoted;
      el.onlyVotedBtn.setAttribute('aria-pressed', state.onlyVoted ? 'true' : 'false');
      renderStandings();
    });

    el.refreshStatsBtn.addEventListener('click', () => refreshStandings(true));
    el.retryStatsBtn.addEventListener('click', () => refreshStandings(true));

    el.audioBarToggle.addEventListener('click', () => {
      if (!state.playingTrackId) return;
      const track = state.tracks.find((item) => item.id === state.playingTrackId);
      if (track) playSpotifyPreview(track);
    });

    el.audioBarSeek.addEventListener('input', () => {
      const target = Number(el.audioBarSeek.value);
      if (Number.isFinite(target)) {
        audio.currentTime = target;
        el.audioBarCurrent.textContent = formatSeconds(target);
      }
    });

    el.audioBarClose.addEventListener('click', stopAndCloseAudioBar);
  }

  function cacheElements() {
    el.demoBanner = document.getElementById('results-demo-banner');
    el.resultsErrorBanner = document.getElementById('results-error-banner');
    el.retryStatsBtn = document.getElementById('retry-stats-btn');
    el.myPicksBanner = document.getElementById('my-picks-banner');
    el.myPicksTitle = document.getElementById('my-picks-title');
    el.myPicksChips = document.getElementById('my-picks-chips');
    el.liveBadgePill = document.getElementById('live-badge-pill');
    el.liveBadgeText = document.getElementById('live-badge-text');
    el.heroVoteCta = document.getElementById('hero-vote-cta');
    el.refreshStatsBtn = document.getElementById('refresh-stats-btn');
    el.lastUpdatedText = document.getElementById('last-updated-text');
    el.schedPeriod = document.getElementById('res-sched-period');
    el.schedReveal = document.getElementById('res-sched-reveal');
    el.kpiBallots = document.getElementById('kpi-ballots');
    el.kpiPicks = document.getElementById('kpi-picks');
    el.kpiRegions = document.getElementById('kpi-regions');
    el.kpiLeaderRate = document.getElementById('kpi-leader-rate');
    el.kpiLeaderSub = document.getElementById('kpi-leader-sub');
    el.emptyStandings = document.getElementById('empty-standings');
    el.podiumSection = document.getElementById('podium-section');
    el.podiumGrid = document.getElementById('podium-grid');
    el.lbSummaryPill = document.getElementById('lb-summary-pill');
    el.onlyVotedBtn = document.getElementById('only-voted-btn');
    el.leaderboardList = document.getElementById('leaderboard-list');
    el.insightsSection = document.getElementById('insights-section');
    el.regionsBadge = document.getElementById('regions-badge');
    el.regionsList = document.getElementById('regions-list');
    el.stylesBadge = document.getElementById('styles-badge');
    el.styleStackBar = document.getElementById('style-stack-bar');
    el.stylesList = document.getElementById('styles-list');
    el.dailyBadge = document.getElementById('daily-badge');
    el.dailyChart = document.getElementById('daily-chart');
    el.audioBar = document.getElementById('audio-bar');
    el.audioBarCover = document.getElementById('audio-bar-cover');
    el.audioBarTitle = document.getElementById('audio-bar-title');
    el.audioBarArtist = document.getElementById('audio-bar-artist');
    el.audioBarCurrent = document.getElementById('audio-bar-current');
    el.audioBarDuration = document.getElementById('audio-bar-duration');
    el.audioBarSeek = document.getElementById('audio-bar-seek');
    el.audioBarToggle = document.getElementById('audio-bar-toggle');
    el.audioBarSpotifyLink = document.getElementById('audio-bar-spotify-link');
    el.audioBarClose = document.getElementById('audio-bar-close');
    el.toast = document.getElementById('toast');
  }

  async function init() {
    cacheElements();
    bindEvents();

    if (CONFIG.backendMode === 'demo') {
      el.demoBanner.hidden = false;
    }

    try {
      const [tracksRes, statsData, myChoices] = await Promise.all([
        fetch('./tracks.json', { cache: 'no-cache' }),
        fetchStats(),
        fetchMyBallot()
      ]);
      if (!tracksRes.ok) throw new Error('TRACKS_HTTP_' + tracksRes.status);
      const tracksJson = await tracksRes.json();
      state.edition = tracksJson.edition || null;
      state.tracks = Array.isArray(tracksJson.tracks) ? tracksJson.tracks : [];
      state.stats = statsData;
      state.myChoices = myChoices;
      applyI18n();
    } catch (_) {
      el.resultsErrorBanner.hidden = false;
      el.leaderboardList.innerHTML = '';
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
