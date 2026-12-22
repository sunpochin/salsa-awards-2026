/*
 * 2026 年度 Salsa 音樂獎票選 — 前端互動主程式
 * 關鍵設計決策：
 * 1. 零第三方框架與建置步驟，直接以原生 ES6+ 運作於 GitHub Pages。
 * 2. 預設採點擊封面／按鈕即開的非阻塞浮動 YouTube 全首迷你播放器，全頁僅動態掛載單一 iframe、關閉立即卸載，
 *    並保留 HTML5 Audio 30 秒速聽作為次要輔助，兼顧首屏零 iframe 負載與邊聽邊滑不斷歌體驗。
 * 3. IG 限動 9:16 Canvas 圖卡內建 CORS 安全降級：若封面圖拒絕跨域讀取導致 tainted canvas，
 *    自動改以向量黑膠碟與排名字體重繪，確保 PNG 下載按鈕在所有瀏覽器皆可成功輸出。
 */
(function () {
  'use strict';

  const CONFIG = window.SALSA_AWARDS_CONFIG || {
    backendMode: 'cloudflare-api',
    apiUrl: '/api/ballot',
    nominationsApiUrl: '/api/nominations',
    storageKey: 'sma_2026_ballot_v1',
    draftKey: 'sma_2026_draft_v1',
    langKey: 'sma_2026_lang_v1',
    nominationsDemoKey: 'sma_2026_nominations_demo_v1'
  };

  // 雙語字典（繁體中文與英文）
  const I18N = {
    zh: {
      pageTitle: '2026 年度 Salsa 音樂獎票選 | Salsa Music Award 2026',
      navBack: 'Salsa 專區',
      navResults: '即時戰況',
      viewResultsBtn: '查看即時戰況 →',
      demoBanner: '目前為前端試投預覽模式（選票僅記錄於你的瀏覽器本機，未傳送至外部伺服器）。',
      reopenShare: '查看分享圖卡',
      demoReset: '重設試投',
      editionBadge: '1st Edition · Final Round',
      heroMeta: (n) => `2026 發行精選 ${n} 首 · 單輪票選`,
      heroTitleMain: '2026 年度 Salsa',
      heroTitleAccent: '音樂獎票選',
      heroSubtitle: '名單整合今年（2026）現場播歌歌單、站內新曲樂評庫與第 27 屆 Latin Grammy Salsa 入圍／得獎代表作，涵蓋 Salsa、Timba、Son 與 Charanga。邊聽邊選，挑出今年最打動你的 3 首歌！',
      heroCta: '開始挑選 3 首歌',
      heroCtaClosed: (n) => `試聽 ${n} 首入圍曲目`,
      closedBanner: (n) => `已經過了投票時間（已於 2026.12.31 23:59 台灣時間截止）。本頁仍可免費試聽 ${n} 首入圍曲目與瀏覽遺珠提名池。`,
      viewFinalResultsBtn: '查看最終戰況 →',
      closedPickBtn: '已截止',
      crateClosed: '已經過了投票時間',
      crateClosedSub: '2026.12.31 23:59 (UTC+8) 已截止 · 仍可免費試聽全曲',
      crateClosedBtn: '投票已截止',
      errVotingClosed: '已經過了投票時間（2026.12.31 23:59 台灣時間已截止），無法送出選票。',
      toastVotingClosed: '已經過了投票時間，投票已自動截止。',
      heroPlaylistsCta: '瀏覽年度舞池歌單 ↗',
      vinylIdle: (n) => `READY · ${n} TRACKS`,
      vinylPlayingPrefix: 'NOW PLAYING · ',
      step1Title: '點擊封面聽完整首',
      step1Desc: '點擊專輯封面或 YouTube 鈕即於浮動迷你視窗播全首，邊聽邊滑、切換篩選都不中斷（亦附 30 秒速聽）。',
      step2Title: '放入 3 格黑膠槽',
      step2Desc: '可依曲風篩選或搜尋歌名藝人，選出剛滿 3 首年度最愛。',
      step3Title: '領取 IG 限動圖卡',
      step3Desc: '選擇地區並送出選票，自動產生 9:16 專屬 Top 3 分享圖片。',
      schedPeriodLabel: '投票期間',
      schedRevealLabel: '揭曉時間',
      schedRuleLabel: '投票規則',
      schedRuleValue: '無須登入 · 每瀏覽器限投 1 次',
      ballotKicker: (n) => `FINAL ROUND · ${n} NOMINEES`,
      ballotTitle: '挑選你的 2026 年度 Top 3',
      searchLabel: '搜尋歌名或藝人',
      searchPlaceholder: '搜尋歌名、藝人或專輯（例：Tony Succar, Idilio）',
      onlySelected: '僅看已選',
      styleAll: (n) => `全部 ${n} 首`,
      styleLatinGrammy: "✦ Latin Grammy '26",
      awardWinnerBadge: "★ Latin Grammy '26 得獎",
      awardNomineeBadge: "✦ Latin Grammy '26 入圍",
      searchHint: '篩選或搜尋時會保留你已勾選的曲目',
      matchCount: (n) => `${n} 首符合篩選`,
      emptyFiltered: '找不到符合條件的曲目，試試清除搜尋關鍵字或切換曲風。',
      playSpotifyBtn: 'Spotify 30s',
      playPreviewBtn: '30s 試聽',
      pauseSpotifyBtn: '暫停試聽',
      playYoutubeBtn: 'YouTube 全首',
      stopYoutubeBtn: '停止播放',
      switchToYoutube: '▶ YouTube 全首',
      openOnYoutube: '在 YouTube 開啟 ↗',
      openOnYoutubeShort: 'YouTube ↗',
      ytMiniKicker: 'YOUTUBE · 全首播放',
      ytMinimizeLabel: '縮小影片（保持播放）',
      ytExpandLabel: '展開影片',
      ytCloseLabel: '關閉並停止播放',
      coverPlayAria: (title) => `播放 YouTube 完整版：${title}`,
      coverStopAria: (title) => `停止播放：${title}`,
      closeBtn: '關閉',
      errPreviewFailed: '這首歌的 30 秒試聽暫時無法播放，幫你準備好 YouTube 完整版。',
      pickBtn: '選入選票',
      pickedBtn: (rank) => `已選 #${rank}`,
      lockedBtn: '已滿 3 首',
      regionTitle: '所在地區 / 國家',
      requiredBadge: '必填',
      regionHint: '僅用於統計各地區舞圈的投票分布，不會蒐集個人身分資訊。',
      countryInputLabel: '搜尋國家或地區',
      countryPlaceholder: '或輸入其他國家 / 地區（支援中英文與縮寫）',
      regionRequiredError: '請先選擇你的所在地區 / 國家再送出選票。',
      footerCredit: '名單彙整自 SunPoChin (Pachinko) 現場播歌年度歌單與 2026 Latin Grammy Salsa 候選 · 音樂版權歸各發行藝人與廠牌所有',
      footerSalsa: 'Salsa 專區',
      footerResults: '即時投票戰況',
      footerPlaylists: '現場播歌紀錄',
      footerDance: '雙人舞筆記',
      crateNeedMore: (n) => `還需要再選 ${n} 首歌`,
      crateNeedRegion: '已選滿 3 首，請選擇地區後送出',
      crateReady: '已選滿 3 首，可以送出選票！',
      crateNoRegion: '尚未選擇地區',
      crateRegionPrefix: '地區：',
      crateSubmit: (n, max) => `送出選票 (${n}/${max})`,
      crateSubmitted: '已完成投票 ✓',
      submittedBanner: (region) => `選票已完成紀錄（地區：${region}）。每個瀏覽器限投一次。`,
      submittedBannerDemo: (region) => `已完成試投紀錄（地區：${region}，本機預覽模式）。`,
      confirmKicker: 'FINAL CHECK',
      confirmTitle: '確認送出這 3 首選曲？',
      confirmDesc: '送出後將無法修改內容，每個瀏覽器限投一次以維持公平性。',
      confirmRegion: (label) => `統計地區：${label}`,
      confirmCancel: '返回調整',
      confirmSubmit: '確認送出選票',
      submitting: '送出中…',
      thanksKicker: 'BALLOT RECORDED',
      thanksTitle: '感謝投票！這是你的年度 Top 3',
      thanksDesc: '可以下載下方 9:16 分享圖卡發佈到 IG 限動，邀請更多舞友一起來投票。',
      downloadCard: '下載 IG 限動圖卡',
      copyLink: '複製投票連結',
      thanksClose: '留在本頁',
      goResultsAfterVote: '前往即時戰況 →',
      toastCopied: '已複製投票連結！',
      toastDownloaded: '已下載你的 2026 Salsa Top 3 圖卡！',
      toastDemoReset: '已重設試投狀態，可重新挑選。',
      toastMaxReached: '最多只能選 3 首，請先取消 1 首再替換。',
      errDuplicate: '這個瀏覽器已經投過票囉，無法重複送出。',
      errNetwork: '送出時發生連線問題，請稍後再試一次。',
      errLoad: '曲目資料載入失敗，請重新整理頁面。',
      connectionLabel: (region) => `連線地區 · ${region}`,
      nomNudgeText: '覺得今年還有漏掉哪首 2026 神曲？',
      nomNudgeAction: '前往遺珠提名池 →',
      nomKicker: 'COMMUNITY RADAR · 2026',
      nomTitle: '2026 遺珠提名池',
      nomOpenBtn: '＋ 提名 2026 遺珠',
      nomDesc: (n) => `發現 2026 年發行卻沒在 ${n} 首名單內的 Salsa、Timba、Son 或 Charanga 嗎？歡迎貼上 Spotify / YouTube 連結提名，或幫舞友的遺珠按 +1 附議！`,
      nomEmpty: '目前還沒有遺珠提名，歡迎搶頭香推薦你心中的 2026 遺珠！',
      nomSupportBtn: (cnt) => `+1 附議 (${cnt})`,
      nomSupportedBtn: (cnt) => `✓ 已附議 (${cnt})`,
      nomOpenLink: '試聽連結 ↗',
      nomModalKicker: 'MISSING 2026 TRACK',
      nomModalTitle: '提名 2026 遺珠曲目',
      nomModalDesc: '僅限 2026 年首次發行之曲目。貼上 Spotify 或 YouTube 連結可自動帶入歌名與藝人。',
      nomUrlLabel: 'Spotify / YouTube / 音樂連結（選填）',
      nomUrlPlaceholder: 'https://open.spotify.com/track/... 或 YouTube 連結',
      nomResolveBtn: '自動帶入',
      nomResolving: '讀取中…',
      nomTrackLabel: '曲名 *',
      nomTrackPlaceholder: '例：La Lucha',
      nomArtistLabel: '藝人 / 樂團 *',
      nomArtistPlaceholder: '例：La Excelencia',
      nomStyleLabel: '曲風分類',
      nomStyleUnknown: '尚未確定 / 其他',
      nomAuthorLabel: '推薦人暱稱（選填）',
      nomAuthorPlaceholder: '例：Taipei Salsero',
      nomNoteLabel: '推薦理由（選填，限 200 字）',
      nomNotePlaceholder: '例：12 月剛發的 20 週年硬派神曲，舞池超炸！',
      nomYearConfirm: '我確認這首歌是 2026 年首次發行（非老歌重製或舊精選輯）',
      nomSubmitBtn: '送出遺珠提名',
      nomByLabel: (name) => `推薦人：${name}`,
      nomToastCreated: '已收到你的 2026 遺珠提名！',
      nomToastMerged: '這首已經被提名過了，已幫你自動 +1 附議！',
      nomToastSupported: '已幫這首遺珠 +1 附議！',
      nomToastResolved: '已自動帶入曲目資訊，請確認後送出。',
      nomErrEmptyUrl: '請先貼上 Spotify 或 YouTube 連結再按自動帶入。',
      nomErrResolve: '無法自動讀取這條連結，你可以直接手動輸入歌名與藝人。',
      nomErrRequired: '請填寫曲名與藝人，並勾選確認為 2026 年首次發行。',
      nomErrOfficial: (n) => `這首歌已經在正式 ${n} 首票選名單裡面囉！可以直接在上方投票。`,
      nomErrAlreadySupported: '你已經附議過這首遺珠囉！',
      nomErrRateLimit: '為避免洗版，每個瀏覽器最多可新增 5 首遺珠提名。',
      nomErrInvalidUrl: '請輸入合法的 https:// 音樂連結（例如 Spotify、YouTube、Apple Music 或 Bandcamp）。'
    },
    en: {
      pageTitle: 'Salsa Music Award 2026 | Vote for Your Top 3',
      navBack: 'Salsa Hub',
      navResults: 'Standings',
      viewResultsBtn: 'Live Standings →',
      demoBanner: 'Preview demo mode: ballots are stored only in this browser and not sent to an external server.',
      reopenShare: 'View Share Card',
      demoReset: 'Reset Demo',
      editionBadge: '1st Edition · Final Round',
      heroMeta: (n) => `${n} Curated 2026 Releases · Single Round`,
      heroTitleMain: 'Salsa Music',
      heroTitleAccent: 'Award 2026',
      heroSubtitle: 'Combining 2026 social floor playlist favorites, new-release reviews, and 27th Latin Grammy Salsa nominees & winners across Salsa, Timba, Son, and Charanga. Preview tracks inside the ballot and pick your top 3!',
      heroCta: 'Pick Your 3 Tracks',
      heroCtaClosed: (n) => `Preview All ${n} Nominees`,
      closedBanner: (n) => `Voting has closed (ended Dec 31, 2026 at 23:59 UTC+8). You can still preview all ${n} nominees and browse the missing-tracks pool below.`,
      viewFinalResultsBtn: 'View Final Standings →',
      closedPickBtn: 'Closed',
      crateClosed: 'Voting has closed',
      crateClosedSub: 'Closed Dec 31, 2026 23:59 UTC+8 · Free listening still available',
      crateClosedBtn: 'Voting Closed',
      errVotingClosed: 'Voting has closed (ended Dec 31, 2026 23:59 UTC+8). Ballots can no longer be submitted.',
      toastVotingClosed: 'Voting has closed — ballots are now locked.',
      heroPlaylistsCta: 'Curated Social Playlists ↗',
      vinylIdle: (n) => `READY · ${n} TRACKS`,
      vinylPlayingPrefix: 'NOW PLAYING · ',
      step1Title: 'Click Cover for Full Track',
      step1Desc: 'Tap any cover or YouTube button to play the full track in a floating mini player while browsing and voting (30s preview also available).',
      step2Title: 'Fill the 3-Slot Crate',
      step2Desc: 'Filter by style or search artist/title, then lock in your exact 3 favorites.',
      step3Title: 'Get Your Story Card',
      step3Desc: 'Choose your region, submit once, and export a 9:16 IG Story Top 3 card.',
      schedPeriodLabel: 'Voting Period',
      schedRevealLabel: 'Top 10 Reveal',
      schedRuleLabel: 'Rule',
      schedRuleValue: 'No login · 1 ballot per browser',
      ballotKicker: (n) => `FINAL ROUND · ${n} NOMINEES`,
      ballotTitle: 'Choose Your 2026 Top 3',
      searchLabel: 'Search by title or artist',
      searchPlaceholder: 'Search title, artist, or album (e.g. Tony Succar, Idilio)',
      onlySelected: 'Selected',
      styleAll: (n) => `All ${n}`,
      styleLatinGrammy: "✦ Latin Grammy '26",
      awardWinnerBadge: "★ Latin Grammy '26 Winner",
      awardNomineeBadge: "✦ Latin Grammy '26 Nominee",
      searchHint: 'Your selected tracks stay locked in while filtering or searching.',
      matchCount: (n) => `${n} track${n === 1 ? '' : 's'} shown`,
      emptyFiltered: 'No matching tracks. Try clearing your search or switching style pills.',
      playSpotifyBtn: 'Spotify 30s',
      playPreviewBtn: '30s Preview',
      pauseSpotifyBtn: 'Pause',
      playYoutubeBtn: 'YouTube Full',
      stopYoutubeBtn: 'Stop',
      switchToYoutube: '▶ YouTube Full',
      openOnYoutube: 'Open on YouTube ↗',
      openOnYoutubeShort: 'YouTube ↗',
      ytMiniKicker: 'YOUTUBE · FULL TRACK',
      ytMinimizeLabel: 'Minimize video (keep playing)',
      ytExpandLabel: 'Expand video',
      ytCloseLabel: 'Close and stop playback',
      coverPlayAria: (title) => `Play full track on YouTube: ${title}`,
      coverStopAria: (title) => `Stop playback: ${title}`,
      closeBtn: 'Close',
      errPreviewFailed: '30s preview failed to play here. Try the YouTube button for the full track.',
      pickBtn: 'Add to Crate',
      pickedBtn: (rank) => `Picked #${rank}`,
      lockedBtn: 'Crate Full (3)',
      regionTitle: 'Country / Region of Residence',
      requiredBadge: 'Required',
      regionHint: 'Used strictly to count ballots by dance community region. No personal data is collected.',
      countryInputLabel: 'Search country or region',
      countryPlaceholder: 'Or type another country / region (EN / 中文 / ISO)',
      regionRequiredError: 'Please select your country or region before submitting.',
      footerCredit: 'Compiled from SunPoChin (Pachinko) social floor playlists & 2026 Latin Grammy Salsa nominees · Rights belong to respective artists & labels',
      footerSalsa: 'Salsa Hub',
      footerResults: 'Live Standings',
      footerPlaylists: 'Social Playlists',
      footerDance: 'Dance Notes',
      crateNeedMore: (n) => `Pick ${n} more track${n === 1 ? '' : 's'}`,
      crateNeedRegion: '3 picked — choose your region to submit',
      crateReady: 'Ready to submit your 3 picks!',
      crateNoRegion: 'No region selected',
      crateRegionPrefix: 'Region: ',
      crateSubmit: (n, max) => `Submit Ballot (${n}/${max})`,
      crateSubmitted: 'Ballot Submitted ✓',
      submittedBanner: (region) => `Ballot recorded (${region}). One ballot per browser.`,
      submittedBannerDemo: (region) => `Demo ballot saved locally (${region}).`,
      confirmKicker: 'FINAL CHECK',
      confirmTitle: 'Submit these three tracks?',
      confirmDesc: 'Ballots cannot be changed after submitting. Please vote only once per browser.',
      confirmRegion: (label) => `Region: ${label}`,
      confirmCancel: 'Change Choices',
      confirmSubmit: 'Submit Ballot',
      submitting: 'Submitting…',
      thanksKicker: 'BALLOT RECORDED',
      thanksTitle: 'Thank you for voting! Your Top 3',
      thanksDesc: 'Download the 9:16 card below to share your picks on Instagram Stories.',
      downloadCard: 'Download Story PNG',
      copyLink: 'Copy Ballot Link',
      thanksClose: 'Stay Here',
      goResultsAfterVote: 'See Live Standings →',
      toastCopied: 'Ballot link copied!',
      toastDownloaded: 'Your 2026 Salsa Top 3 card is downloaded!',
      toastDemoReset: 'Demo ballot cleared. Feel free to vote again.',
      toastMaxReached: 'You can pick up to 3 tracks. Remove one first to swap.',
      errDuplicate: 'This browser has already submitted a ballot.',
      errNetwork: 'Network error while submitting. Please try again.',
      errLoad: 'Failed to load track list. Please refresh.',
      connectionLabel: (region) => `Connection · ${region}`,
      nomNudgeText: 'Missing a great 2026 Salsa or Timba track?',
      nomNudgeAction: 'Nominate a Missing Track →',
      nomKicker: 'COMMUNITY RADAR · 2026',
      nomTitle: 'Missing 2026 Tracks Pool',
      nomOpenBtn: '+ Nominate 2026 Track',
      nomDesc: (n) => `Know a 2026 Salsa, Timba, Son, or Charanga release not in the ${n} nominees? Paste a Spotify or YouTube link to nominate it, or +1 tracks suggested by fellow dancers!`,
      nomEmpty: 'No nominations yet. Be the first to suggest a hidden 2026 gem!',
      nomSupportBtn: (cnt) => `+1 Support (${cnt})`,
      nomSupportedBtn: (cnt) => `✓ Supported (${cnt})`,
      nomOpenLink: 'Listen ↗',
      nomModalKicker: 'MISSING 2026 TRACK',
      nomModalTitle: 'Nominate a 2026 Track',
      nomModalDesc: '2026 first-time releases only. Paste a Spotify or YouTube link to auto-fill title and artist.',
      nomUrlLabel: 'Spotify / YouTube / Music URL (Optional)',
      nomUrlPlaceholder: 'https://open.spotify.com/track/... or YouTube URL',
      nomResolveBtn: 'Auto-fill',
      nomResolving: 'Loading…',
      nomTrackLabel: 'Track Title *',
      nomTrackPlaceholder: 'e.g. La Lucha',
      nomArtistLabel: 'Artist / Orchestra *',
      nomArtistPlaceholder: 'e.g. La Excelencia',
      nomStyleLabel: 'Style',
      nomStyleUnknown: 'Unsure / Other',
      nomAuthorLabel: 'Your Name / Handle (Optional)',
      nomAuthorPlaceholder: 'e.g. Taipei Salsero',
      nomNoteLabel: 'Why this track? (Optional, max 200 chars)',
      nomNotePlaceholder: 'e.g. Killer December salsa dura single!',
      nomYearConfirm: 'I confirm this track was first released in 2026 (not a remaster or reissue).',
      nomSubmitBtn: 'Submit Nomination',
      nomByLabel: (name) => `By ${name}`,
      nomToastCreated: 'Nomination added to the 2026 pool!',
      nomToastMerged: 'Already nominated — added your +1 support automatically!',
      nomToastSupported: 'Added your +1 support!',
      nomToastResolved: 'Track details filled. Please review before submitting.',
      nomErrEmptyUrl: 'Paste a Spotify or YouTube link first.',
      nomErrResolve: 'Could not auto-fill from this link — please enter title and artist manually.',
      nomErrRequired: 'Please enter both title and artist, and confirm 2026 release.',
      nomErrOfficial: (n) => `This track is already in the official ${n} nominees above!`,
      nomErrAlreadySupported: 'You have already supported this nomination.',
      nomErrRateLimit: 'Limit reached: up to 5 new nominations per browser.',
      nomErrInvalidUrl: 'Please enter a valid https:// music link (Spotify, YouTube, Apple Music, or Bandcamp).'
    }
  };

  // 快捷亞洲與主要舞圈地區按鈕
  const QUICK_REGIONS = ['TW', 'HK', 'JP', 'KR', 'SG', 'MY', 'US'];

  // 常見國家與地區清單（支援中英文與別名檢索）
  const COUNTRIES = [
    { code: 'TW', flag: '🇹🇼', zh: '台灣', en: 'Taiwan', aliases: ['taiwan', '台灣', '臺灣', 'tw', 'roc'] },
    { code: 'HK', flag: '🇭🇰', zh: '香港', en: 'Hong Kong', aliases: ['hong kong', 'hk', '香港'] },
    { code: 'MO', flag: '🇲🇴', zh: '澳門', en: 'Macau', aliases: ['macau', 'macao', 'mo', '澳門'] },
    { code: 'JP', flag: '🇯🇵', zh: '日本', en: 'Japan', aliases: ['japan', 'jp', '日本'] },
    { code: 'KR', flag: '🇰🇷', zh: '韓國', en: 'South Korea', aliases: ['korea', 'south korea', 'kr', '韓國', '한국'] },
    { code: 'SG', flag: '🇸🇬', zh: '新加坡', en: 'Singapore', aliases: ['singapore', 'sg', '新加坡'] },
    { code: 'MY', flag: '🇲🇾', zh: '馬來西亞', en: 'Malaysia', aliases: ['malaysia', 'my', '馬來西亞', '大馬'] },
    { code: 'TH', flag: '🇹🇭', zh: '泰國', en: 'Thailand', aliases: ['thailand', 'th', '泰國'] },
    { code: 'VN', flag: '🇻🇳', zh: '越南', en: 'Vietnam', aliases: ['vietnam', 'vn', '越南'] },
    { code: 'PH', flag: '🇵🇭', zh: '菲律賓', en: 'Philippines', aliases: ['philippines', 'ph', '菲律賓'] },
    { code: 'ID', flag: '🇮🇩', zh: '印尼', en: 'Indonesia', aliases: ['indonesia', 'id', '印尼'] },
    { code: 'CN', flag: '🇨🇳', zh: '中國', en: 'China', aliases: ['china', 'cn', '中國'] },
    { code: 'IN', flag: '🇮🇳', zh: '印度', en: 'India', aliases: ['india', 'in', '印度'] },
    { code: 'AU', flag: '🇦🇺', zh: '澳洲', en: 'Australia', aliases: ['australia', 'au', '澳洲'] },
    { code: 'NZ', flag: '🇳🇿', zh: '紐西蘭', en: 'New Zealand', aliases: ['new zealand', 'nz', '紐西蘭'] },
    { code: 'US', flag: '🇺🇸', zh: '美國', en: 'United States', aliases: ['usa', 'us', 'united states', 'america', '美國'] },
    { code: 'CA', flag: '🇨🇦', zh: '加拿大', en: 'Canada', aliases: ['canada', 'ca', '加拿大'] },
    { code: 'MX', flag: '🇲🇽', zh: '墨西哥', en: 'Mexico', aliases: ['mexico', 'mx', '墨西哥'] },
    { code: 'PR', flag: '🇵🇷', zh: '波多黎各', en: 'Puerto Rico', aliases: ['puerto rico', 'pr', '波多黎各'] },
    { code: 'CU', flag: '🇨🇺', zh: '古巴', en: 'Cuba', aliases: ['cuba', 'cu', '古巴'] },
    { code: 'DO', flag: '🇩🇴', zh: '多明尼加', en: 'Dominican Republic', aliases: ['dominican', 'dr', 'do', '多明尼加'] },
    { code: 'CO', flag: '🇨🇴', zh: '哥倫比亞', en: 'Colombia', aliases: ['colombia', 'co', '哥倫比亞'] },
    { code: 'PE', flag: '🇵🇪', zh: '秘魯', en: 'Peru', aliases: ['peru', 'pe', '秘魯'] },
    { code: 'VE', flag: '🇻🇪', zh: '委內瑞拉', en: 'Venezuela', aliases: ['venezuela', 've', '委內瑞拉'] },
    { code: 'BR', flag: '🇧🇷', zh: '巴西', en: 'Brazil', aliases: ['brazil', 'br', '巴西'] },
    { code: 'AR', flag: '🇦🇷', zh: '阿根廷', en: 'Argentina', aliases: ['argentina', 'ar', '阿根廷'] },
    { code: 'CL', flag: '🇨🇱', zh: '智利', en: 'Chile', aliases: ['chile', 'cl', '智利'] },
    { code: 'ES', flag: '🇪🇸', zh: '西班牙', en: 'Spain', aliases: ['spain', 'es', '西班牙'] },
    { code: 'IT', flag: '🇮🇹', zh: '義大利', en: 'Italy', aliases: ['italy', 'it', '義大利'] },
    { code: 'FR', flag: '🇫🇷', zh: '法國', en: 'France', aliases: ['france', 'fr', '法國'] },
    { code: 'DE', flag: '🇩🇪', zh: '德國', en: 'Germany', aliases: ['germany', 'de', '德國'] },
    { code: 'GB', flag: '🇬🇧', zh: '英國', en: 'United Kingdom', aliases: ['uk', 'gb', 'britain', 'england', '英國'] },
    { code: 'NL', flag: '🇳🇱', zh: '荷蘭', en: 'Netherlands', aliases: ['netherlands', 'holland', 'nl', '荷蘭'] },
    { code: 'CH', flag: '🇨🇭', zh: '瑞士', en: 'Switzerland', aliases: ['switzerland', 'ch', '瑞士'] },
    { code: 'PL', flag: '🇵🇱', zh: '波蘭', en: 'Poland', aliases: ['poland', 'pl', '波蘭'] },
    { code: 'PT', flag: '🇵🇹', zh: '葡萄牙', en: 'Portugal', aliases: ['portugal', 'pt', '葡萄牙'] },
    { code: 'SE', flag: '🇸🇪', zh: '瑞典', en: 'Sweden', aliases: ['sweden', 'se', '瑞典'] },
    { code: 'NO', flag: '🇳🇴', zh: '挪威', en: 'Norway', aliases: ['norway', 'no', '挪威'] },
    { code: 'DK', flag: '🇩🇰', zh: '丹麥', en: 'Denmark', aliases: ['denmark', 'dk', '丹麥'] },
    { code: 'FI', flag: '🇫🇮', zh: '芬蘭', en: 'Finland', aliases: ['finland', 'fi', '芬蘭'] },
    { code: 'BE', flag: '🇧🇪', zh: '比利時', en: 'Belgium', aliases: ['belgium', 'be', '比利時'] },
    { code: 'AT', flag: '🇦🇹', zh: '奧地利', en: 'Austria', aliases: ['austria', 'at', '奧地利'] },
    { code: 'AE', flag: '🇦🇪', zh: '阿聯酋', en: 'United Arab Emirates', aliases: ['uae', 'dubai', 'ae', '阿聯酋', '杜拜'] },
    { code: 'IL', flag: '🇮🇱', zh: '以色列', en: 'Israel', aliases: ['israel', 'il', '以色列'] },
    { code: 'TR', flag: '🇹🇷', zh: '土耳其', en: 'Turkey', aliases: ['turkey', 'turkiye', 'tr', '土耳其'] },
    { code: 'ZA', flag: '🇿🇦', zh: '南非', en: 'South Africa', aliases: ['south africa', 'za', '南非'] },
    { code: 'OTHER', flag: '🌍', zh: '其他國家 / 地區', en: 'Other Country / Region', aliases: ['other', '其他'] }
  ];

  const STYLE_LABELS = {
    dura: 'Salsa Dura',
    romantica: 'Romántica',
    timba: 'Timba / Son',
    charanga: 'Charanga',
    modern: 'Modern / Pop'
  };

  // 應用程式狀態
  const state = {
    lang: resolveInitialLang(),
    edition: null,
    tracks: [],
    maxPicks: 3,
    selectedIds: [],
    activeStyle: 'all',
    onlySelected: false,
    searchQuery: '',
    selectedCountry: '',
    playingTrackId: null,
    playingMode: null, // 'spotify' | 'youtube' | null
    isAudioPlaying: false,
    ytCollapsed: false,
    submittedBallot: null,
    connectionCountry: null,
    activeOptionIdx: -1,
    filteredCountries: [],
    isSubmitting: false,
    votingClosesAt: CONFIG.votingClosesAt || '2027-01-01T00:00:00+08:00',
    votingClosed: false,
    previewClosed: false,
    serverTimeOffsetMs: 0,
    nominations: [],
    isSubmittingNomination: false,
    isResolvingNomination: false
  };

  // 常用 DOM 快取
  const el = {};
  // 快取單張卡片 DOM 與子節點，避免每次選取、試聽或切換語系都銷毀重建整批卡片造成 Firefox 重排卡頓
  const trackCardCache = new Map();
  let lastRenderedIds = null;

  function resolveInitialLang() {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('lang');
    if (fromUrl === 'en' || fromUrl === 'zh') return fromUrl;
    try {
      const saved = localStorage.getItem(CONFIG.langKey);
      if (saved === 'en' || saved === 'zh') return saved;
    } catch (_) {
      // 忽略私密瀏覽限制
    }
    return 'zh';
  }

  function t(key, ...args) {
    const dict = I18N[state.lang] || I18N.zh;
    const val = dict[key];
    return typeof val === 'function' ? val(...args) : (val ?? key);
  }

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function getCountryByCode(code) {
    return COUNTRIES.find((c) => c.code === code) || null;
  }

  function formatCountryLabel(country) {
    if (!country) return '';
    return `${country.flag} ${state.lang === 'zh' ? country.zh : country.en}`;
  }

  function getOrCreateVoterHash() {
    try {
      let existing = localStorage.getItem(CONFIG.voterKey);
      if (existing) return existing;
      const bytes = new Uint8Array(12);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i += 1) {
          bytes[i] = Math.floor(Math.random() * 256);
        }
      }
      existing = 'sma-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(CONFIG.voterKey, existing);
      return existing;
    } catch (_) {
      return 'sma-session-' + Date.now().toString(36);
    }
  }

  function saveDraft() {
    if (state.submittedBallot) return;
    try {
      sessionStorage.setItem(CONFIG.draftKey, JSON.stringify({
        selectedIds: state.selectedIds,
        selectedCountry: state.selectedCountry
      }));
    } catch (_) {
      // 忽略私密瀏覽限制
    }
  }

  function loadDraft() {
    try {
      const raw = sessionStorage.getItem(CONFIG.draftKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.selectedIds)) {
        const validSet = new Set(state.tracks.map((item) => item.id));
        state.selectedIds = parsed.selectedIds
          .filter((id) => validSet.has(id))
          .slice(0, state.maxPicks);
      }
      if (typeof parsed.selectedCountry === 'string' && getCountryByCode(parsed.selectedCountry)) {
        state.selectedCountry = parsed.selectedCountry;
      }
    } catch (_) {
      // 忽略異常草稿
    }
  }

  function loadSubmittedBallot() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.choices) && parsed.choices.length === state.maxPicks) {
        return parsed;
      }
    } catch (_) {
      // 忽略異常回執
    }
    return null;
  }

  function saveSubmittedBallot(receipt) {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(receipt));
      sessionStorage.removeItem(CONFIG.draftKey);
    } catch (_) {
      // 忽略儲存限制
    }
  }

  let votingCloseTimer = null;

  // 以伺服器校準時間計算是否已過投票截止線，避免使用者裝置時鐘偏差
  function computeVotingClosed() {
    if (state.previewClosed) return true;
    const cutoffMs = Date.parse(state.votingClosesAt);
    if (!Number.isFinite(cutoffMs)) return false;
    return (Date.now() + state.serverTimeOffsetMs) >= cutoffMs;
  }

  function handleVotingClosedTransition(showNotice = false) {
    const wasClosed = state.votingClosed;
    state.votingClosed = true;
    if (!state.submittedBallot) {
      state.selectedIds = [];
      state.selectedCountry = '';
      state.onlySelected = false;
      closeCountryListbox();
    }
    if (el.confirmDialog && el.confirmDialog.open) {
      el.confirmDialog.close();
    }
    updateBanners();
    renderRegionChips();
    syncCountryInputDisplay();
    renderTracks();
    updateCrateDock();
    if (state.playingMode === 'youtube' && state.playingTrackId) {
      syncYoutubePickButton(state.playingTrackId);
    }
    if (showNotice && !wasClosed) {
      showToast(t('toastVotingClosed'));
    }
  }

  // 防止超過 32-bit setTimeout 上限（~24.8 天）造成溢位立即觸發，分階段倒數至截止瞬間
  function scheduleVotingCloseTimer() {
    if (votingCloseTimer) {
      clearTimeout(votingCloseTimer);
      votingCloseTimer = null;
    }
    if (state.votingClosed) return;
    const cutoffMs = Date.parse(state.votingClosesAt);
    if (!Number.isFinite(cutoffMs)) return;

    const remainingMs = cutoffMs - (Date.now() + state.serverTimeOffsetMs);
    if (remainingMs <= 0) {
      handleVotingClosedTransition(true);
      return;
    }

    const MAX_TIMEOUT_MS = 2147483647;
    if (remainingMs > MAX_TIMEOUT_MS) {
      votingCloseTimer = setTimeout(scheduleVotingCloseTimer, MAX_TIMEOUT_MS);
    } else {
      votingCloseTimer = setTimeout(() => {
        if (computeVotingClosed()) {
          handleVotingClosedTransition(true);
        } else {
          scheduleVotingCloseTimer();
        }
      }, remainingMs + 50);
    }
  }

  // 可插拔收票後端轉接器（正式模式走 Cloudflare Pages Functions + D1）
  async function submitBallotToBackend(payload) {
    if (CONFIG.backendMode === 'cloudflare-api') {
      const endpoint = CONFIG.apiUrl || '/api/ballot';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          choices: payload.choices,
          country: payload.country,
          lang: payload.lang
        })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'NETWORK' }));
      if (res.status === 403 || data.error === 'VOTING_CLOSED') {
        const err = new Error('VOTING_CLOSED');
        err.code = 'VOTING_CLOSED';
        throw err;
      }
      if (res.status === 409 || data.error === 'DUPLICATE_BALLOT') {
        const err = new Error('DUPLICATE_BALLOT');
        err.code = 'DUPLICATE';
        throw err;
      }
      if (!res.ok || !data.ok) {
        const err = new Error(data.error || 'SERVER_ERROR');
        err.code = 'NETWORK';
        throw err;
      }
      return {
        submittedAt: (data.ballot && data.ballot.submittedAt) || new Date().toISOString(),
        mode: 'cloudflare-api'
      };
    }

    if (state.votingClosed || computeVotingClosed()) {
      const err = new Error('VOTING_CLOSED');
      err.code = 'VOTING_CLOSED';
      throw err;
    }

    // 預設 demo 試投模式：短暫延遲模擬送出回饋
    await new Promise((resolve) => setTimeout(resolve, 260));
    return { submittedAt: new Date().toISOString(), mode: 'demo' };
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

  // 套用多語系文字到靜態節點
  function applyI18n() {
    document.documentElement.lang = state.lang === 'zh' ? 'zh-TW' : 'en';
    document.title = t('pageTitle');

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.lang === state.lang ? 'true' : 'false');
    });

    // 依 tracks.json 實際長度動態帶入首數，日後增減入圍曲目無須逐處修改前端文案
    const trackCount = state.tracks.length || 50;
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      node.textContent = t(node.dataset.i18n, trackCount);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder));
    });

    if (state.edition) {
      el.schedPeriod.textContent = state.edition.votingPeriod[state.lang] || state.edition.votingPeriod.zh;
      el.schedReveal.textContent = state.edition.announcementDate[state.lang] || state.edition.announcementDate.zh;
      if (state.edition.curatorPlaylistsUrl) {
        el.curatorPlaylistsLink.href = state.edition.curatorPlaylistsUrl;
      }
    }

    updateVinylStatus();
    syncYoutubeCollapseState();
    if (state.playingMode === 'youtube' && state.playingTrackId) {
      syncYoutubePickButton(state.playingTrackId);
    }
    renderRegionChips();
    syncCountryInputDisplay();
    renderTracks();
    updateCrateDock();
    updateBanners();
    renderNominations();
  }

  function updateBanners() {
    const isDemo = CONFIG.backendMode === 'demo';
    const trackCount = state.tracks.length || 50;
    el.demoBanner.hidden = !isDemo;

    if (el.closedBanner) {
      el.closedBanner.hidden = !state.votingClosed;
      if (el.closedBannerText) {
        el.closedBannerText.textContent = t('closedBanner', trackCount);
      }
    }

    if (el.heroCtaText) {
      el.heroCtaText.textContent = state.votingClosed
        ? t('heroCtaClosed', trackCount)
        : t('heroCta');
    }

    if (state.connectionCountry && el.connectionCountryPill) {
      const c = getCountryByCode(state.connectionCountry);
      const label = c ? formatCountryLabel(c) : state.connectionCountry;
      el.connectionCountryPill.textContent = t('connectionLabel', label);
      el.connectionCountryPill.hidden = false;
    } else if (el.connectionCountryPill) {
      el.connectionCountryPill.hidden = true;
    }

    if (state.submittedBallot) {
      const country = getCountryByCode(state.submittedBallot.country);
      const regionLabel = country ? formatCountryLabel(country) : state.submittedBallot.country;
      el.submittedBannerText.textContent = isDemo
        ? t('submittedBannerDemo', regionLabel)
        : t('submittedBanner', regionLabel);
      el.submittedBanner.hidden = false;
      el.demoResetBtn.hidden = !isDemo;
    } else {
      el.submittedBanner.hidden = true;
    }
  }

  // 全站共用單一 HTML5 Audio 實例，確保任何瀏覽器都能在使用者點擊當下同步秒播
  const audio = new Audio();
  audio.preload = 'none';

  function formatSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const whole = Math.floor(sec);
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function updateVinylStatus() {
    const playingTrack = state.tracks.find((item) => item.id === state.playingTrackId);
    const active = Boolean(playingTrack && (state.playingMode === 'youtube' || state.isAudioPlaying));
    if (el.heroVinyl.parentElement) {
      el.heroVinyl.parentElement.classList.toggle('is-playing', active);
    }
    if (active) {
      el.heroVinyl.classList.add('is-playing');
      el.vinylStatusPill.classList.add('is-playing');
      el.vinylStatusText.textContent = `${t('vinylPlayingPrefix')}${playingTrack.title}`;
    } else {
      el.heroVinyl.classList.remove('is-playing');
      el.vinylStatusPill.classList.remove('is-playing');
      el.vinylStatusText.textContent = t('vinylIdle', state.tracks.length || 50);
    }
  }

  function getFilteredTracks() {
    const q = normalizeText(state.searchQuery);
    return state.tracks.filter((track) => {
      if (state.onlySelected && !state.selectedIds.includes(track.id)) return false;
      // Latin Grammy 篩選是跨曲風的榮譽屬性，必須在一般曲風比對前先行判斷
      if (state.activeStyle === 'latin-grammy') {
        if (!track.latinGrammy) return false;
      } else if (state.activeStyle !== 'all' && track.style !== state.activeStyle) {
        return false;
      }
      if (!q) return true;
      const awardHay = track.latinGrammy
        ? `latin grammy 葛萊美 ${track.latinGrammy.zh || ''} ${track.latinGrammy.en || ''}`
        : '';
      const hay = normalizeText(`${track.title} ${track.artist} ${track.album} ${STYLE_LABELS[track.style] || ''} ${awardHay}`);
      return hay.includes(q);
    });
  }

  // 若暫無精確 Spotify Track ID，改連至 Spotify 搜尋結果頁，避免產生無效網址
  function getSpotifyUrl(track) {
    if (track && track.spotifyId) {
      return `https://open.spotify.com/track/${track.spotifyId}`;
    }
    return `https://open.spotify.com/search/${encodeURIComponent(`${(track && track.artist) || ''} ${(track && track.title) || ''}`.trim())}`;
  }

  function createTrackCard(track) {
    const card = document.createElement('article');
    card.className = 'track-card';
    card.dataset.trackId = track.id;

    // 卡片上方編號、發行日期與曲風
    const meta = document.createElement('div');
    meta.className = 'track-card-meta';
    const catNo = document.createElement('span');
    catNo.className = 'catalog-no';
    catNo.textContent = `NO.${track.catalogNo}`;

    const dateStyle = document.createElement('div');
    dateStyle.className = 'track-date-style';
    const month = document.createElement('span');
    month.className = 'release-month';
    // 曲目已依發行月與日期（1 月→12 月）排序，顯示完整 YYYY-MM-DD 讓同月份前後順序一目了然
    month.textContent = track.releaseDate;
    const styleTag = document.createElement('span');
    styleTag.className = 'style-tag';
    styleTag.dataset.style = track.style;
    styleTag.textContent = STYLE_LABELS[track.style] || track.style;
    dateStyle.append(month, styleTag);
    meta.append(catNo, dateStyle);

    // 封面、探出黑膠碟與即時進度細條
    const coverStage = document.createElement('div');
    coverStage.className = 'cover-stage';

    const peek = document.createElement('div');
    peek.className = 'cover-peek-disc';
    peek.setAttribute('aria-hidden', 'true');

    const img = document.createElement('img');
    img.className = 'cover-img';
    img.src = track.cover;
    img.alt = `${track.title} — ${track.artist}`;
    img.loading = 'lazy';
    img.decoding = 'async';

    const coverPlayBtn = document.createElement('button');
    coverPlayBtn.type = 'button';
    coverPlayBtn.className = 'cover-play-btn';
    const coverPlayBadge = document.createElement('span');
    coverPlayBadge.className = 'cover-play-badge';
    coverPlayBadge.setAttribute('aria-hidden', 'true');
    coverPlayBtn.appendChild(coverPlayBadge);
    coverPlayBtn.addEventListener('click', () => toggleYoutubePlayer(track));

    const rankBadge = document.createElement('span');
    rankBadge.className = 'picked-rank-badge';
    rankBadge.setAttribute('aria-hidden', 'true');

    const progTrack = document.createElement('div');
    progTrack.className = 'cover-progress-track';
    progTrack.setAttribute('aria-hidden', 'true');
    const progFill = document.createElement('div');
    progFill.className = 'cover-progress-fill';
    progTrack.appendChild(progFill);

    coverStage.append(peek, img, coverPlayBtn, rankBadge, progTrack);

    // 曲名、藝人與專輯
    const info = document.createElement('div');
    info.className = 'track-info';
    const titleEl = document.createElement('h3');
    titleEl.className = 'track-title';
    titleEl.textContent = track.title;
    const artistEl = document.createElement('div');
    artistEl.className = 'track-artist';
    artistEl.textContent = track.artist;
    const albumEl = document.createElement('div');
    albumEl.className = 'track-album';
    albumEl.textContent = track.album;
    info.append(titleEl, artistEl, albumEl);

    let awardBadge = null;
    // 僅以低調銅金標籤標示第 27 屆 Latin Grammy 關聯曲目，避免搶走歌名主視覺或過度引導投票
    if (track.latinGrammy) {
      awardBadge = document.createElement('div');
      awardBadge.className = 'award-badge';
      awardBadge.dataset.status = track.latinGrammy.status || 'nominee';
      info.appendChild(awardBadge);
    }

    // 雙平台一鍵直接播放列（Spotify 30s MP3 秒播 + YouTube 頁內自動播放）
    const mediaRow = document.createElement('div');
    mediaRow.className = 'track-media-row';

    const spBtn = document.createElement('button');
    spBtn.type = 'button';
    spBtn.className = 'media-btn media-btn-spotify';
    spBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>';
    const spLabel = document.createElement('span');
    spBtn.appendChild(spLabel);
    spBtn.addEventListener('click', () => playSpotifyPreview(track));

    const ytBtn = document.createElement('button');
    ytBtn.type = 'button';
    ytBtn.className = 'media-btn media-btn-youtube';
    ytBtn.setAttribute('aria-label', `YouTube ${track.title}`);
    ytBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>';
    const ytLabel = document.createElement('span');
    ytBtn.appendChild(ytLabel);
    ytBtn.addEventListener('click', () => toggleYoutubePlayer(track));

    // YouTube 全首放第一位作為預設推薦，30s 速聽放右側輔助
    mediaRow.append(ytBtn, spBtn);

    // 選票操作按鈕列
    const actions = document.createElement('div');
    actions.className = 'track-card-actions';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'pick-btn';
    pickBtn.addEventListener('click', () => toggleTrackSelection(track.id));

    const extLink = document.createElement('a');
    extLink.className = 'spotify-ext-link';
    extLink.href = getSpotifyUrl(track);
    extLink.target = '_blank';
    extLink.rel = 'noopener noreferrer';
    extLink.setAttribute('aria-label', `Open ${track.title} on Spotify`);
    extLink.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

    actions.append(pickBtn, extLink);
    card.append(meta, coverStage, info, mediaRow, actions);

    return {
      card,
      awardBadge,
      coverPlayBtn,
      coverPlayBadge,
      rankBadge,
      progFill,
      spBtn,
      spLabel,
      ytBtn,
      ytLabel,
      pickBtn
    };
  }

  function updateTrackCardState(entry, track, isLockedAll, isFull) {
    const rankIdx = state.selectedIds.indexOf(track.id);
    const isSelected = rankIdx !== -1;
    const isPlayingSpotify = state.playingTrackId === track.id && state.playingMode === 'spotify' && state.isAudioPlaying;
    const isPlayingYoutube = state.playingTrackId === track.id && state.playingMode === 'youtube';
    const isPlaying = isPlayingSpotify || isPlayingYoutube;
    const disablePick = isLockedAll || (!isSelected && isFull);

    entry.card.classList.toggle('is-selected', isSelected);
    entry.card.classList.toggle('is-playing', isPlaying);
    entry.card.classList.toggle('is-playing-youtube', isPlayingYoutube);
    entry.card.classList.toggle('is-playing-spotify', isPlayingSpotify);
    entry.card.classList.toggle('is-locked', isLockedAll || (isFull && !isSelected));

    entry.coverPlayBtn.setAttribute('aria-pressed', isPlayingYoutube ? 'true' : 'false');
    entry.coverPlayBtn.setAttribute(
      'aria-label',
      isPlayingYoutube ? t('coverStopAria', track.title) : t('coverPlayAria', track.title)
    );
    entry.coverPlayBadge.innerHTML = isPlayingYoutube
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="8,5 20,12 8,19"/></svg>';

    entry.rankBadge.textContent = isSelected ? String(rankIdx + 1) : '';

    const ratio = (isPlayingSpotify && Number.isFinite(audio.duration) && audio.duration > 0)
      ? Math.min(1, Math.max(0, (audio.currentTime || 0) / audio.duration))
      : 0;
    entry.progFill.style.transform = `scaleX(${ratio})`;

    if (entry.awardBadge && track.latinGrammy) {
      entry.awardBadge.textContent = track.latinGrammy.status === 'winner'
        ? t('awardWinnerBadge')
        : t('awardNomineeBadge');
      entry.awardBadge.title = track.latinGrammy[state.lang] || track.latinGrammy.zh || '';
    }

    const previewLabel = track.spotifyId ? t('playSpotifyBtn') : t('playPreviewBtn');
    entry.spBtn.classList.toggle('is-active', isPlayingSpotify);
    entry.spBtn.setAttribute('aria-pressed', isPlayingSpotify ? 'true' : 'false');
    entry.spBtn.setAttribute('aria-label', `${isPlayingSpotify ? t('pauseSpotifyBtn') : previewLabel} ${track.title}`);
    entry.spLabel.textContent = isPlayingSpotify ? `❚❚ ${t('pauseSpotifyBtn')}` : previewLabel;

    entry.ytBtn.classList.toggle('is-active', isPlayingYoutube);
    entry.ytBtn.setAttribute('aria-pressed', isPlayingYoutube ? 'true' : 'false');
    entry.ytBtn.setAttribute(
      'aria-label',
      `${isPlayingYoutube ? t('stopYoutubeBtn') : t('playYoutubeBtn')} ${track.title}`
    );
    entry.ytLabel.textContent = isPlayingYoutube ? `■ ${t('stopYoutubeBtn')}` : t('playYoutubeBtn');

    entry.pickBtn.disabled = disablePick;
    entry.pickBtn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    if (isSelected) {
      entry.pickBtn.textContent = `✓ ${t('pickedBtn', rankIdx + 1)}`;
    } else if (state.votingClosed) {
      entry.pickBtn.textContent = t('closedPickBtn');
    } else if (isFull && !isLockedAll) {
      entry.pickBtn.textContent = t('lockedBtn');
    } else {
      entry.pickBtn.textContent = `+ ${t('pickBtn')}`;
    }
  }

  function renderTracks() {
    const visible = getFilteredTracks();
    const isLockedAll = Boolean(state.submittedBallot || state.votingClosed);
    const isFull = state.selectedIds.length >= state.maxPicks;

    el.matchStatus.textContent = t('matchCount', visible.length);
    el.onlySelectedBtn.textContent = `${t('onlySelected')} (${state.selectedIds.length})`;
    el.onlySelectedBtn.setAttribute('aria-pressed', state.onlySelected ? 'true' : 'false');

    el.selectionCounter.textContent = `${state.selectedIds.length} / ${state.maxPicks}`;
    el.selectionCounter.classList.toggle('is-full', isFull);

    if (visible.length === 0) {
      if (lastRenderedIds === null || lastRenderedIds.length !== 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = t('emptyFiltered');
        el.trackGrid.replaceChildren(empty);
        lastRenderedIds = [];
      } else if (el.trackGrid.firstElementChild) {
        el.trackGrid.firstElementChild.textContent = t('emptyFiltered');
      }
      return;
    }

    const visibleIds = visible.map((track) => track.id);
    const orderChanged = !lastRenderedIds
      || lastRenderedIds.length !== visibleIds.length
      || visibleIds.some((id, idx) => id !== lastRenderedIds[idx]);

    const fragment = orderChanged ? document.createDocumentFragment() : null;

    visible.forEach((track) => {
      let entry = trackCardCache.get(track.id);
      if (!entry) {
        entry = createTrackCard(track);
        trackCardCache.set(track.id, entry);
      }
      updateTrackCardState(entry, track, isLockedAll, isFull);
      if (fragment) {
        fragment.appendChild(entry.card);
      }
    });

    // 僅在篩選清單或排列順序真正改變時才異動 trackGrid 子節點，避免每次點擊重建 32 張封面與 SVG
    if (fragment) {
      el.trackGrid.replaceChildren(fragment);
      lastRenderedIds = visibleIds;
    }
  }

  function toggleTrackSelection(trackId) {
    if (state.submittedBallot || state.votingClosed) return;
    const idx = state.selectedIds.indexOf(trackId);
    if (idx !== -1) {
      state.selectedIds.splice(idx, 1);
    } else if (state.selectedIds.length < state.maxPicks) {
      state.selectedIds.push(trackId);
    } else {
      showToast(t('toastMaxReached'));
      return;
    }
    saveDraft();
    renderTracks();
    updateCrateDock();
    if (state.playingMode === 'youtube' && state.playingTrackId) {
      syncYoutubePickButton(state.playingTrackId);
    }
  }

  // 更新底部 3 格黑膠選票槽
  function updateCrateDock() {
    const isLocked = Boolean(state.submittedBallot || state.votingClosed);
    if (el.crateDock) {
      el.crateDock.classList.toggle('is-closed', Boolean(state.votingClosed && !state.submittedBallot));
    }
    el.crateSlots.innerHTML = '';

    for (let i = 0; i < state.maxPicks; i += 1) {
      const slot = document.createElement('div');
      slot.className = 'crate-slot';
      const trackId = state.selectedIds[i];
      const track = state.tracks.find((item) => item.id === trackId);

      if (track) {
        slot.classList.add('is-filled');
        const img = document.createElement('img');
        img.src = track.cover;
        img.alt = track.title;
        slot.appendChild(img);

        if (!isLocked) {
          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'crate-slot-remove';
          removeBtn.textContent = '×';
          removeBtn.setAttribute('aria-label', `Remove ${track.title}`);
          removeBtn.addEventListener('click', () => toggleTrackSelection(track.id));
          slot.appendChild(removeBtn);
        }
      } else {
        slot.textContent = `0${i + 1}`;
      }

      el.crateSlots.appendChild(slot);
    }

    const pickedCount = state.selectedIds.length;
    const remaining = state.maxPicks - pickedCount;
    const country = getCountryByCode(state.selectedCountry);

    if (state.submittedBallot) {
      el.crateStatusMain.textContent = t('crateSubmitted');
      el.crateStatusSub.textContent = country ? `${t('crateRegionPrefix')}${formatCountryLabel(country)}` : '';
      el.crateSubmitBtn.textContent = t('crateSubmitted');
      el.crateSubmitBtn.disabled = true;
      return;
    }

    if (state.votingClosed) {
      el.crateStatusMain.textContent = t('crateClosed');
      el.crateStatusSub.textContent = t('crateClosedSub');
      el.crateSubmitBtn.textContent = t('crateClosedBtn');
      el.crateSubmitBtn.disabled = true;
      return;
    }

    if (remaining > 0) {
      el.crateStatusMain.textContent = t('crateNeedMore', remaining);
    } else if (!country) {
      el.crateStatusMain.textContent = t('crateNeedRegion');
    } else {
      el.crateStatusMain.textContent = t('crateReady');
    }

    el.crateStatusSub.textContent = country
      ? `${t('crateRegionPrefix')}${formatCountryLabel(country)}`
      : t('crateNoRegion');

    el.crateSubmitBtn.textContent = t('crateSubmit', pickedCount, state.maxPicks);
    el.crateSubmitBtn.disabled = remaining > 0;
  }

  // 1-Click Spotify 30 秒直播（HTML5 Audio，同步於點擊事件內呼叫 play() 通過瀏覽器自動播放政策）
  function playSpotifyPreview(track) {
    if (!track.previewUrl) {
      openYoutubePlayer(track);
      return;
    }

    // 若 YouTube 迷你播放器正在開啟，先關閉以防雙軌重疊
    if (state.playingMode === 'youtube') {
      closeYoutubePlayer();
    }

    if (state.playingTrackId === track.id && state.playingMode === 'spotify') {
      if (audio.paused) {
        audio.play().catch(() => showToast(t('errPreviewFailed')));
        state.isAudioPlaying = true;
      } else {
        audio.pause();
        state.isAudioPlaying = false;
      }
      syncAudioBar();
      updateVinylStatus();
      renderTracks();
      return;
    }

    state.playingTrackId = track.id;
    state.playingMode = 'spotify';
    state.isAudioPlaying = true;

    audio.src = track.previewUrl;
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        state.isAudioPlaying = false;
        showToast(t('errPreviewFailed'));
        syncAudioBar();
        updateVinylStatus();
        renderTracks();
      });
    }

    syncAudioBar(track);
    el.audioBar.hidden = false;
    document.body.classList.add('has-drawer');
    updateVinylStatus();
    renderTracks();
  }

  function syncAudioBar(trackOverride) {
    const track = trackOverride || state.tracks.find((item) => item.id === state.playingTrackId);
    if (!track || state.playingMode !== 'spotify') return;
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
    if (state.playingMode === 'spotify') {
      state.playingTrackId = null;
      state.playingMode = null;
    }
    el.audioBar.hidden = true;
    document.body.classList.remove('has-drawer');
    updateVinylStatus();
    renderTracks();
  }

  function toggleYoutubePlayer(track) {
    if (state.playingMode === 'youtube' && state.playingTrackId === track.id) {
      closeYoutubePlayer();
      return;
    }
    openYoutubePlayer(track);
  }

  // 非阻塞浮動 YouTube 全首迷你播放器（初始零 iframe，關閉即卸載停播）
  function openYoutubePlayer(track) {
    // 若 HTML5 Audio 正在播放，立即停播以免聲音重疊
    if (state.playingMode === 'spotify' || !audio.paused) {
      stopAndCloseAudioBar();
    }

    state.playingTrackId = track.id;
    state.playingMode = 'youtube';
    el.ytPlayerTitle.textContent = track.title;
    el.ytPlayerArtist.textContent = track.artist;
    el.ytPlayerExtLink.href = track.youtubeId
      ? `https://www.youtube.com/watch?v=${track.youtubeId}`
      : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${track.artist} ${track.title} salsa`)}`;

    syncYoutubePickButton(track.id);
    syncYoutubeCollapseState();

    el.ytEmbedSlot.innerHTML = '';
    if (track.youtubeId) {
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${track.youtubeId}?autoplay=1&playsinline=1&rel=0`;
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.allowFullscreen = true;
      // 明確送出同源 referrer，避免嚴格來源策略觸發 YouTube 嵌入錯誤 153
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.title = `${track.title} — YouTube`;
      el.ytEmbedSlot.appendChild(iframe);
    }

    el.ytMiniPlayer.hidden = false;
    document.body.classList.add('has-yt-player');
    document.body.classList.toggle('has-yt-player-collapsed', state.ytCollapsed);
    updateVinylStatus();
    renderTracks();
  }

  function syncYoutubeCollapseState() {
    if (!el.ytMiniPlayer) return;
    el.ytMiniPlayer.classList.toggle('is-collapsed', state.ytCollapsed);
    el.ytPlayerCollapse.setAttribute('aria-expanded', state.ytCollapsed ? 'false' : 'true');
    el.ytPlayerCollapse.textContent = state.ytCollapsed ? '▴' : '▾';
    const collapseLabel = state.ytCollapsed ? t('ytExpandLabel') : t('ytMinimizeLabel');
    el.ytPlayerCollapse.setAttribute('aria-label', collapseLabel);
    el.ytPlayerCollapse.title = collapseLabel;
    el.ytPlayerClose.setAttribute('aria-label', t('ytCloseLabel'));
    if (!el.ytMiniPlayer.hidden) {
      document.body.classList.toggle('has-yt-player-collapsed', state.ytCollapsed);
    }
  }

  function toggleYoutubeCollapse() {
    state.ytCollapsed = !state.ytCollapsed;
    syncYoutubeCollapseState();
  }

  function syncYoutubePickButton(trackId) {
    const rankIdx = state.selectedIds.indexOf(trackId);
    const isSelected = rankIdx !== -1;
    const isLockedAll = Boolean(state.submittedBallot || state.votingClosed);
    const isFull = state.selectedIds.length >= state.maxPicks;
    el.ytPlayerPickBtn.disabled = isLockedAll || (!isSelected && isFull);
    if (isSelected) {
      el.ytPlayerPickBtn.textContent = `✓ ${t('pickedBtn', rankIdx + 1)}`;
    } else if (state.votingClosed) {
      el.ytPlayerPickBtn.textContent = t('closedPickBtn');
    } else if (isFull && !isLockedAll) {
      el.ytPlayerPickBtn.textContent = t('lockedBtn');
    } else {
      el.ytPlayerPickBtn.textContent = `+ ${t('pickBtn')}`;
    }
  }

  function closeYoutubePlayer() {
    el.ytEmbedSlot.innerHTML = '';
    el.ytMiniPlayer.hidden = true;
    document.body.classList.remove('has-yt-player', 'has-yt-player-collapsed');
    if (state.playingMode === 'youtube') {
      state.playingTrackId = null;
      state.playingMode = null;
    }
    updateVinylStatus();
    renderTracks();
  }

  // 地區快捷按鈕與搜尋 Combobox
  function renderRegionChips() {
    el.regionChips.innerHTML = '';
    const isLocked = Boolean(state.submittedBallot || state.votingClosed);

    QUICK_REGIONS.forEach((code) => {
      const country = getCountryByCode(code);
      if (!country) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'region-chip';
      btn.textContent = formatCountryLabel(country);
      btn.disabled = isLocked;
      btn.setAttribute('aria-pressed', state.selectedCountry === code ? 'true' : 'false');
      btn.addEventListener('click', () => selectCountry(code));
      el.regionChips.appendChild(btn);
    });

    el.countryInput.disabled = isLocked;
  }

  function selectCountry(code) {
    if (state.submittedBallot || state.votingClosed) return;
    state.selectedCountry = code;
    el.regionError.hidden = true;
    el.countryInput.removeAttribute('aria-invalid');
    closeCountryListbox();
    saveDraft();
    renderRegionChips();
    syncCountryInputDisplay();
    updateCrateDock();
  }

  function syncCountryInputDisplay() {
    const country = getCountryByCode(state.selectedCountry);
    el.countryInput.value = country ? formatCountryLabel(country) : '';
  }

  function openCountryListbox(query) {
    if (state.submittedBallot || state.votingClosed) {
      closeCountryListbox();
      return;
    }
    const q = normalizeText(query);
    state.filteredCountries = COUNTRIES.filter((c) => {
      if (!q) return true;
      const hay = normalizeText(`${c.zh} ${c.en} ${c.code} ${c.aliases.join(' ')}`);
      return hay.includes(q);
    });

    el.countryListbox.innerHTML = '';
    if (state.filteredCountries.length === 0) {
      el.countryListbox.hidden = true;
      el.countryInput.setAttribute('aria-expanded', 'false');
      return;
    }

    state.filteredCountries.forEach((c, idx) => {
      const li = document.createElement('li');
      li.className = 'combobox-option';
      li.role = 'option';
      li.id = `country-opt-${c.code}`;
      li.setAttribute('aria-selected', idx === state.activeOptionIdx ? 'true' : 'false');
      const left = document.createElement('span');
      left.textContent = formatCountryLabel(c);
      const right = document.createElement('span');
      right.style.fontFamily = 'var(--font-mono)';
      right.style.fontSize = '0.72rem';
      right.style.color = 'var(--text-muted)';
      right.textContent = c.code;
      li.append(left, right);
      li.addEventListener('mousedown', (evt) => {
        // 使用 mousedown 先於 blur 觸發，確保點擊選項不會提早關閉清單
        evt.preventDefault();
        selectCountry(c.code);
      });
      el.countryListbox.appendChild(li);
    });

    el.countryListbox.hidden = false;
    el.countryInput.setAttribute('aria-expanded', 'true');
  }

  function closeCountryListbox() {
    el.countryListbox.hidden = true;
    el.countryInput.setAttribute('aria-expanded', 'false');
    state.activeOptionIdx = -1;
  }

  // 送出前開啟確認視窗
  function handleCrateSubmitClick() {
    if (state.submittedBallot) return;
    if (state.votingClosed || computeVotingClosed()) {
      handleVotingClosedTransition(true);
      return;
    }
    if (state.selectedIds.length !== state.maxPicks) return;

    const country = getCountryByCode(state.selectedCountry);
    if (!country) {
      el.regionError.textContent = t('regionRequiredError');
      el.regionError.hidden = false;
      el.countryInput.setAttribute('aria-invalid', 'true');
      el.regionSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => el.countryInput.focus(), 250);
      return;
    }

    el.confirmTrackList.innerHTML = '';
    state.selectedIds.forEach((id, idx) => {
      const track = state.tracks.find((item) => item.id === id);
      if (!track) return;
      const li = document.createElement('li');
      li.className = 'confirm-track-item';
      const rank = document.createElement('span');
      rank.className = 'confirm-track-rank';
      rank.textContent = `#${idx + 1}`;
      const img = document.createElement('img');
      img.src = track.cover;
      img.alt = track.title;
      const meta = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'confirm-track-title';
      title.textContent = track.title;
      const artist = document.createElement('div');
      artist.className = 'confirm-track-artist';
      artist.textContent = track.artist;
      meta.append(title, artist);
      li.append(rank, img, meta);
      el.confirmTrackList.appendChild(li);
    });

    el.confirmRegionBadge.textContent = t('confirmRegion', formatCountryLabel(country));
    el.confirmError.hidden = true;
    el.confirmSubmitBtn.disabled = false;
    el.confirmSubmitBtn.textContent = t('confirmSubmit');
    el.confirmDialog.showModal();
  }

  async function handleFinalConfirmSubmit() {
    if (state.isSubmitting) return;
    if (state.votingClosed || computeVotingClosed()) {
      handleVotingClosedTransition(false);
      el.confirmError.textContent = t('errVotingClosed');
      el.confirmError.hidden = false;
      el.confirmSubmitBtn.disabled = true;
      return;
    }
    state.isSubmitting = true;
    el.confirmSubmitBtn.disabled = true;
    el.confirmSubmitBtn.textContent = t('submitting');
    el.confirmError.hidden = true;

    const payload = {
      choices: [...state.selectedIds],
      country: state.selectedCountry,
      voterHash: getOrCreateVoterHash(),
      lang: state.lang
    };

    try {
      const result = await submitBallotToBackend(payload);
      const receipt = {
        choices: payload.choices,
        country: payload.country,
        submittedAt: result.submittedAt,
        mode: result.mode
      };
      state.submittedBallot = receipt;
      saveSubmittedBallot(receipt);
      el.confirmDialog.close();
      renderRegionChips();
      renderTracks();
      updateCrateDock();
      updateBanners();
      if (state.playingMode === 'youtube' && state.playingTrackId) {
        syncYoutubePickButton(state.playingTrackId);
      }
      await openThanksAndRenderCard();
    } catch (err) {
      if (err.code === 'VOTING_CLOSED') {
        handleVotingClosedTransition(false);
        el.confirmError.textContent = t('errVotingClosed');
        el.confirmError.hidden = false;
        el.confirmSubmitBtn.disabled = true;
        el.confirmSubmitBtn.textContent = t('crateClosedBtn');
      } else {
        el.confirmError.textContent = err.code === 'DUPLICATE' ? t('errDuplicate') : t('errNetwork');
        el.confirmError.hidden = false;
        el.confirmSubmitBtn.disabled = false;
        el.confirmSubmitBtn.textContent = t('confirmSubmit');
      }
    } finally {
      state.isSubmitting = false;
    }
  }

  // 繪製 9:16 IG 限動分享卡 (1080 x 1920)
  function loadCorsImage(url, timeoutMs = 4500) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, timeoutMs);

      img.onload = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(img);
        }
      };
      img.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      };
      img.src = url;
    });
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i += 1) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
        if (lines.length === maxLines - 1) break;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    if (lines.length > maxLines) lines.length = maxLines;
    if (lines.length === maxLines && ctx.measureText(lines[maxLines - 1]).width > maxWidth) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
    return lines;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawVectorVinylBadge(ctx, cx, cy, radius, rankNum) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#0e0b09';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(246,240,230,0.22)';
    ctx.stroke();

    for (let r = radius * 0.56; r < radius * 0.92; r += 10) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.44, 0, Math.PI * 2);
    const labelGrad = ctx.createLinearGradient(cx - 35, cy - 35, cx + 35, cy + 35);
    labelGrad.addColorStop(0, '#e54d35');
    labelGrad.addColorStop(1, '#eab349');
    ctx.fillStyle = labelGrad;
    ctx.fill();

    ctx.fillStyle = '#14110f';
    ctx.font = '800 34px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`0${rankNum}`, cx, cy + 2);
    ctx.restore();
  }

  async function renderShareCard(useCovers = true) {
    const canvas = el.shareCardCanvas;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    const receipt = state.submittedBallot || {
      choices: state.selectedIds,
      country: state.selectedCountry
    };
    const pickedTracks = receipt.choices
      .map((id) => state.tracks.find((item) => item.id === id))
      .filter(Boolean);
    const country = getCountryByCode(receipt.country);

    // 確保背景與漸層層次一致
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#1c1512');
    bgGrad.addColorStop(0.55, '#120f0d');
    bgGrad.addColorStop(1, '#1b110f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 光暈氛圍
    const glow1 = ctx.createRadialGradient(900, 180, 40, 900, 180, 560);
    glow1.addColorStop(0, 'rgba(229, 77, 53, 0.34)');
    glow1.addColorStop(1, 'rgba(229, 77, 53, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(160, 1680, 40, 160, 1680, 520);
    glow2.addColorStop(0, 'rgba(234, 179, 73, 0.24)');
    glow2.addColorStop(1, 'rgba(234, 179, 73, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    // 頂部標籤與標題
    ctx.fillStyle = '#eab349';
    ctx.font = '700 30px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('SALSA MUSIC AWARD · 2026', 84, 128);

    ctx.fillStyle = '#f6f0e6';
    ctx.font = '800 84px "Syne", "Noto Sans TC", sans-serif';
    ctx.fillText('MY 2026', 84, 196);
    ctx.fillStyle = '#e54d35';
    ctx.fillText('SALSA TOP 3', 84, 294);

    if (country) {
      roundRectPath(ctx, 84, 412, 340, 62, 31);
      ctx.fillStyle = 'rgba(234, 179, 73, 0.16)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(234, 179, 73, 0.55)';
      ctx.stroke();

      ctx.fillStyle = '#f6f0e6';
      ctx.font = '700 28px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
      ctx.fillText(formatCountryLabel(country), 116, 428);
    }

    // 並行載入封面圖（若關閉封面模式則直接使用向量黑膠碟）
    const covers = useCovers
      ? await Promise.all(pickedTracks.map((tr) => loadCorsImage(tr.cover)))
      : pickedTracks.map(() => null);

    // 繪製三張獲選曲目卡
    const startY = 540;
    const cardH = 310;
    const cardGap = 44;

    pickedTracks.forEach((track, i) => {
      const y = startY + i * (cardH + cardGap);
      roundRectPath(ctx, 84, y, W - 168, cardH, 34);
      ctx.fillStyle = 'rgba(30, 25, 22, 0.92)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(246, 240, 230, 0.16)';
      ctx.stroke();

      const img = covers[i];
      if (img) {
        ctx.save();
        roundRectPath(ctx, 118, y + 40, 230, 230, 22);
        ctx.clip();
        ctx.drawImage(img, 118, y + 40, 230, 230);
        ctx.restore();
      } else {
        drawVectorVinylBadge(ctx, 233, y + 155, 110, i + 1);
      }

      // 排名徽章
      ctx.fillStyle = '#eab349';
      ctx.font = '800 32px "JetBrains Mono", monospace';
      ctx.fillText(`#0${i + 1} · ${STYLE_LABELS[track.style] || track.style}`, 386, y + 58);

      // 歌名
      ctx.fillStyle = '#f6f0e6';
      ctx.font = '800 44px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
      const titleLines = wrapCanvasText(ctx, track.title, 560, 2);
      titleLines.forEach((line, li) => {
        ctx.fillText(line, 386, y + 114 + li * 52);
      });

      // 藝人
      ctx.fillStyle = '#c5b8ac';
      ctx.font = '500 28px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
      const artistLines = wrapCanvasText(ctx, track.artist, 560, 1);
      const artistY = y + 114 + titleLines.length * 52 + 16;
      artistLines.forEach((line) => {
        ctx.fillText(line, 386, artistY);
      });
    });

    // 底部投票網址導流
    ctx.strokeStyle = 'rgba(246, 240, 230, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(84, 1656);
    ctx.lineTo(W - 84, 1656);
    ctx.stroke();

    ctx.fillStyle = '#f6f0e6';
    ctx.font = '700 34px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
    ctx.fillText(state.lang === 'zh' ? '來投下你的年度 3 首 Salsa' : 'Cast your 3 votes now', 84, 1702);

    ctx.fillStyle = '#eab349';
    ctx.font = '700 30px "JetBrains Mono", monospace';
    ctx.fillText('salsa-awards-2026.pages.dev', 84, 1762);
  }

  async function openThanksAndRenderCard() {
    el.thanksDialog.showModal();
    await renderShareCard(true);
  }

  async function handleDownloadShareCard() {
    let dataUrl = '';
    try {
      dataUrl = el.shareCardCanvas.toDataURL('image/png');
    } catch (_) {
      // 若外部封面觸發 CORS 汙染畫布，改以向量黑膠版本重繪後再次匯出
      await renderShareCard(false);
      dataUrl = el.shareCardCanvas.toDataURL('image/png');
    }
    const a = document.createElement('a');
    a.download = 'my-2026-salsa-top3.png';
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(t('toastDownloaded'));
  }

  // ──────────────────────────────────────────────
  // 2026 遺珠提名池（社區投稿與 +1 附議）
  // ──────────────────────────────────────────────
  function loadDemoNominations() {
    try {
      const raw = localStorage.getItem(CONFIG.nominationsDemoKey || 'sma_2026_nominations_demo_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveDemoNominations(list) {
    try {
      localStorage.setItem(CONFIG.nominationsDemoKey || 'sma_2026_nominations_demo_v1', JSON.stringify(list));
    } catch (_) {}
  }

  async function loadNominations() {
    if (CONFIG.backendMode !== 'cloudflare-api') {
      state.nominations = loadDemoNominations();
      renderNominations();
      return;
    }

    try {
      const res = await fetch(CONFIG.nominationsApiUrl || '/api/nominations', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok && Array.isArray(data.nominations)) {
        state.nominations = data.nominations;
        renderNominations();
      }
    } catch (_) {
      // 遺珠載入失敗不影響主投票流程
    }
  }

  function renderNominations() {
    if (!el.nominationList) return;
    const list = state.nominations || [];

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'nomination-empty';
      empty.textContent = t('nomEmpty');
      el.nominationList.replaceChildren(empty);
      return;
    }

    // 嚴格只使用 createElement + textContent 渲染社群輸入，杜絕 XSS
    const frag = document.createDocumentFragment();
    for (const item of list) {
      const row = document.createElement('article');
      row.className = 'nomination-item';

      const main = document.createElement('div');
      main.className = 'nomination-item-main';

      const titleRow = document.createElement('div');
      titleRow.className = 'nomination-item-title-row';

      const titleEl = document.createElement('strong');
      titleEl.className = 'nomination-item-title';
      titleEl.textContent = item.title;
      titleRow.appendChild(titleEl);

      if (item.style && item.style !== 'unknown' && STYLE_LABELS[item.style]) {
        const badge = document.createElement('span');
        badge.className = 'style-badge';
        badge.dataset.style = item.style;
        badge.textContent = STYLE_LABELS[item.style];
        titleRow.appendChild(badge);
      }

      const artistEl = document.createElement('div');
      artistEl.className = 'nomination-item-artist';
      artistEl.textContent = item.artist;

      main.appendChild(titleRow);
      main.appendChild(artistEl);

      if (item.note) {
        const noteEl = document.createElement('p');
        noteEl.className = 'nomination-item-note';
        noteEl.textContent = item.note;
        main.appendChild(noteEl);
      }

      const metaRow = document.createElement('div');
      metaRow.className = 'nomination-item-meta';

      if (item.nominatorName) {
        const byEl = document.createElement('span');
        byEl.textContent = t('nomByLabel', item.nominatorName);
        metaRow.appendChild(byEl);
      }

      if (item.sourceUrl && /^https:\/\//i.test(item.sourceUrl)) {
        const link = document.createElement('a');
        link.className = 'nomination-ext-link';
        link.href = item.sourceUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = t('nomOpenLink');
        metaRow.appendChild(link);
      }

      if (metaRow.childNodes.length > 0) {
        main.appendChild(metaRow);
      }

      const supportBtn = document.createElement('button');
      supportBtn.type = 'button';
      supportBtn.className = 'nomination-support-btn';
      supportBtn.setAttribute('aria-pressed', item.supportedByMe ? 'true' : 'false');
      supportBtn.disabled = Boolean(item.supportedByMe);
      supportBtn.textContent = item.supportedByMe
        ? t('nomSupportedBtn', item.supportCount)
        : t('nomSupportBtn', item.supportCount);
      supportBtn.addEventListener('click', () => handleSupportNomination(item.id));

      row.appendChild(main);
      row.appendChild(supportBtn);
      frag.appendChild(row);
    }

    el.nominationList.replaceChildren(frag);
  }

  function mapNominationApiError(code) {
    switch (code) {
      case 'ALREADY_IN_BALLOT': return t('nomErrOfficial', state.tracks.length || 50);
      case 'ALREADY_SUPPORTED': return t('nomErrAlreadySupported');
      case 'RATE_LIMITED': return t('nomErrRateLimit');
      case 'INVALID_URL': return t('nomErrInvalidUrl');
      default: return t('errNetwork');
    }
  }

  async function handleResolveNominationUrl() {
    if (state.isResolvingNomination || !el.nomUrl) return;
    const rawUrl = el.nomUrl.value.trim();
    if (!rawUrl) {
      el.nomError.textContent = t('nomErrEmptyUrl');
      el.nomError.hidden = false;
      return;
    }

    el.nomError.hidden = true;
    state.isResolvingNomination = true;
    el.nomResolveBtn.disabled = true;
    el.nomResolveBtn.textContent = t('nomResolving');

    try {
      const apiUrl = `${CONFIG.nominationsApiUrl || '/api/nominations'}?resolve=${encodeURIComponent(rawUrl)}`;
      const res = await fetch(apiUrl, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        el.nomError.textContent = t('nomErrResolve');
        el.nomError.hidden = false;
        return;
      }
      if (data.canonicalUrl) el.nomUrl.value = data.canonicalUrl;
      if (data.title && !el.nomTitle.value.trim()) el.nomTitle.value = data.title;
      if (data.artist && !el.nomArtist.value.trim()) el.nomArtist.value = data.artist;
      showToast(t('nomToastResolved'));
    } catch (_) {
      el.nomError.textContent = t('nomErrResolve');
      el.nomError.hidden = false;
    } finally {
      state.isResolvingNomination = false;
      el.nomResolveBtn.disabled = false;
      el.nomResolveBtn.textContent = t('nomResolveBtn');
    }
  }

  async function handleSubmitNomination(evt) {
    evt.preventDefault();
    if (state.isSubmittingNomination) return;

    const title = el.nomTitle.value.trim();
    const artist = el.nomArtist.value.trim();
    const sourceUrl = el.nomUrl.value.trim();
    const style = el.nomStyle.value || 'unknown';
    const note = el.nomNote.value.trim();
    const nominatorName = el.nomAuthor.value.trim();
    const confirmedYear = el.nomYearConfirm.checked;

    if (!title || !artist || !confirmedYear) {
      el.nomError.textContent = t('nomErrRequired');
      el.nomError.hidden = false;
      return;
    }
    if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) {
      el.nomError.textContent = t('nomErrInvalidUrl');
      el.nomError.hidden = false;
      return;
    }

    el.nomError.hidden = true;
    state.isSubmittingNomination = true;
    el.nomSubmitBtn.disabled = true;
    el.nomSubmitBtn.textContent = t('submitting');

    if (CONFIG.backendMode !== 'cloudflare-api') {
      const demoItem = {
        id: Date.now(),
        title,
        artist,
        releaseYear: 2026,
        style,
        sourceUrl: sourceUrl || null,
        note: note || null,
        nominatorName: nominatorName || null,
        country: state.selectedCountry || 'OTHER',
        supportCount: 1,
        supportedByMe: true
      };
      state.nominations = [demoItem, ...state.nominations];
      saveDemoNominations(state.nominations);
      renderNominations();
      el.nominationForm.reset();
      el.nominationDialog.close();
      showToast(t('nomToastCreated'));
      state.isSubmittingNomination = false;
      el.nomSubmitBtn.disabled = false;
      el.nomSubmitBtn.textContent = t('nomSubmitBtn');
      return;
    }

    try {
      const res = await fetch(CONFIG.nominationsApiUrl || '/api/nominations', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          artist,
          releaseYear: 2026,
          style,
          sourceUrl,
          note,
          nominatorName,
          country: state.selectedCountry || state.connectionCountry || 'OTHER'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        el.nomError.textContent = mapNominationApiError(data && data.error);
        el.nomError.hidden = false;
        return;
      }

      if (data.merged && data.nomination) {
        const idx = state.nominations.findIndex((n) => n.id === data.nomination.id);
        if (idx >= 0) state.nominations[idx] = data.nomination;
        else state.nominations.unshift(data.nomination);
        showToast(t('nomToastMerged'));
      } else if (data.nomination) {
        state.nominations.unshift(data.nomination);
        showToast(t('nomToastCreated'));
      }

      state.nominations.sort((a, b) => b.supportCount - a.supportCount);
      renderNominations();
      el.nominationForm.reset();
      el.nominationDialog.close();
    } catch (_) {
      el.nomError.textContent = t('errNetwork');
      el.nomError.hidden = false;
    } finally {
      state.isSubmittingNomination = false;
      el.nomSubmitBtn.disabled = false;
      el.nomSubmitBtn.textContent = t('nomSubmitBtn');
    }
  }

  async function handleSupportNomination(nominationId) {
    const target = state.nominations.find((n) => n.id === nominationId);
    if (!target || target.supportedByMe) return;

    if (CONFIG.backendMode !== 'cloudflare-api') {
      target.supportCount += 1;
      target.supportedByMe = true;
      state.nominations.sort((a, b) => b.supportCount - a.supportCount);
      saveDemoNominations(state.nominations);
      renderNominations();
      showToast(t('nomToastSupported'));
      return;
    }

    try {
      const res = await fetch(CONFIG.nominationsApiUrl || '/api/nominations', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'support', nominationId })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(mapNominationApiError(data && data.error));
        return;
      }
      target.supportCount = Number(data.supportCount || target.supportCount + 1);
      target.supportedByMe = true;
      state.nominations.sort((a, b) => b.supportCount - a.supportCount);
      renderNominations();
      showToast(t('nomToastSupported'));
    } catch (_) {
      showToast(t('errNetwork'));
    }
  }

  async function handleCopyBallotLink() {
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    showToast(t('toastCopied'));
  }

  function bindEvents() {
    // 語系切換
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang;
        if (nextLang !== 'zh' && nextLang !== 'en') return;
        state.lang = nextLang;
        try { localStorage.setItem(CONFIG.langKey, nextLang); } catch (_) {}
        const url = new URL(window.location.href);
        url.searchParams.set('lang', nextLang);
        window.history.replaceState({}, '', url.toString());
        applyI18n();
    // 非阻塞平行載入遺珠提名池，確保不拖慢主選票渲染
    loadNominations();
      });
    });

    // 搜尋欄（以 120ms 防抖避免快速輸入每個字元都即時重篩清單）
    let searchDebounceTimer = null;
    el.trackSearch.addEventListener('input', () => {
      state.searchQuery = el.trackSearch.value;
      el.searchClear.hidden = !state.searchQuery;
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(renderTracks, 120);
    });

    el.searchClear.addEventListener('click', () => {
      clearTimeout(searchDebounceTimer);
      state.searchQuery = '';
      el.trackSearch.value = '';
      el.searchClear.hidden = true;
      renderTracks();
      el.trackSearch.focus();
    });

    // 僅看已選
    el.onlySelectedBtn.addEventListener('click', () => {
      state.onlySelected = !state.onlySelected;
      renderTracks();
    });

    // 曲風篩選膠囊
    document.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.activeStyle = pill.dataset.style;
        document.querySelectorAll('.filter-pill').forEach((p) => {
          p.setAttribute('aria-pressed', p.dataset.style === state.activeStyle ? 'true' : 'false');
        });
        renderTracks();
      });
    });

    // HTML5 Audio 即時進度與控制列事件
    audio.addEventListener('timeupdate', () => {
      if (state.playingMode !== 'spotify') return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
      const ratio = Math.min(1, Math.max(0, (audio.currentTime || 0) / dur));
      el.audioBarSeek.max = String(dur);
      el.audioBarSeek.value = String(audio.currentTime || 0);
      el.audioBarCurrent.textContent = formatSeconds(audio.currentTime || 0);
      el.audioBarDuration.textContent = formatSeconds(dur);
      // 直接從卡片快取取得進度條並更新 transform: scaleX，避開 querySelector 與 width 重排
      const activeEntry = state.playingTrackId ? trackCardCache.get(state.playingTrackId) : null;
      if (activeEntry) activeEntry.progFill.style.transform = `scaleX(${ratio})`;
    });

    audio.addEventListener('ended', () => {
      state.isAudioPlaying = false;
      syncAudioBar();
      updateVinylStatus();
      renderTracks();
    });

    audio.addEventListener('error', () => {
      if (!state.playingTrackId || state.playingMode !== 'spotify') return;
      state.isAudioPlaying = false;
      showToast(t('errPreviewFailed'));
      syncAudioBar();
      updateVinylStatus();
      renderTracks();
    });

    el.audioBarToggle.addEventListener('click', () => {
      const track = state.tracks.find((item) => item.id === state.playingTrackId);
      if (track) playSpotifyPreview(track);
    });

    el.audioBarSeek.addEventListener('input', () => {
      const target = Number(el.audioBarSeek.value);
      if (Number.isFinite(target)) audio.currentTime = target;
    });

    el.audioBarYtBtn.addEventListener('click', () => {
      const track = state.tracks.find((item) => item.id === state.playingTrackId);
      if (track) openYoutubePlayer(track);
    });

    el.audioBarClose.addEventListener('click', stopAndCloseAudioBar);

    // 浮動 YouTube 迷你播放器控制事件
    el.ytPlayerCollapse.addEventListener('click', toggleYoutubeCollapse);
    el.ytPlayerClose.addEventListener('click', closeYoutubePlayer);
    el.ytPlayerPickBtn.addEventListener('click', () => {
      if (!state.playingTrackId) return;
      toggleTrackSelection(state.playingTrackId);
    });

    // 國家搜尋 Combobox（支援 IME 組字與鍵盤操作）
    let composing = false;
    el.countryInput.addEventListener('compositionstart', () => { composing = true; });
    el.countryInput.addEventListener('compositionend', () => {
      composing = false;
      state.activeOptionIdx = 0;
      openCountryListbox(el.countryInput.value);
    });
    el.countryInput.addEventListener('focus', () => {
      if (state.submittedBallot || state.votingClosed) return;
      state.activeOptionIdx = -1;
      openCountryListbox(state.selectedCountry ? '' : el.countryInput.value);
    });
    el.countryInput.addEventListener('input', () => {
      if (composing) return;
      state.activeOptionIdx = 0;
      openCountryListbox(el.countryInput.value);
    });
    el.countryInput.addEventListener('keydown', (evt) => {
      if (evt.key === 'Escape') {
        closeCountryListbox();
        return;
      }
      if (el.countryListbox.hidden) return;
      if (evt.key === 'ArrowDown') {
        evt.preventDefault();
        state.activeOptionIdx = Math.min(state.activeOptionIdx + 1, state.filteredCountries.length - 1);
        openCountryListbox(el.countryInput.value);
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault();
        state.activeOptionIdx = Math.max(state.activeOptionIdx - 1, 0);
        openCountryListbox(el.countryInput.value);
      } else if (evt.key === 'Enter' && state.activeOptionIdx >= 0) {
        evt.preventDefault();
        const picked = state.filteredCountries[state.activeOptionIdx];
        if (picked) selectCountry(picked.code);
      }
    });
    el.countryInput.addEventListener('blur', () => {
      closeCountryListbox();
      syncCountryInputDisplay();
    });

    // 投票送出與確認對話框
    el.crateSubmitBtn.addEventListener('click', handleCrateSubmitClick);
    el.confirmCancelBtn.addEventListener('click', () => el.confirmDialog.close());
    el.confirmSubmitBtn.addEventListener('click', handleFinalConfirmSubmit);

    // 分享視窗與 Demo 重設
    el.reopenShareBtn.addEventListener('click', () => { openThanksAndRenderCard(); });
    el.downloadCardBtn.addEventListener('click', handleDownloadShareCard);
    el.copyLinkBtn.addEventListener('click', handleCopyBallotLink);
    el.thanksCloseBtn.addEventListener('click', () => el.thanksDialog.close());

    el.demoResetBtn.addEventListener('click', () => {
      if (CONFIG.backendMode !== 'demo') return;
      state.submittedBallot = null;
      state.selectedIds = [];
      state.selectedCountry = '';
      try {
        localStorage.removeItem(CONFIG.storageKey);
        sessionStorage.removeItem(CONFIG.draftKey);
      } catch (_) {}
      renderRegionChips();
      syncCountryInputDisplay();
      renderTracks();
      updateCrateDock();
      updateBanners();
      if (state.playingMode === 'youtube' && state.playingTrackId) {
        syncYoutubePickButton(state.playingTrackId);
      }
      showToast(t('toastDemoReset'));
    });

    // 點擊 dialog 背景關閉
    [el.confirmDialog, el.thanksDialog, el.nominationDialog].forEach((dlg) => {
      if (!dlg) return;
      dlg.addEventListener('click', (evt) => {
        if (evt.target === dlg) dlg.close();
      });
    });

    // 遺珠提名視窗與自動帶入事件
    if (el.openNominationBtn && el.nominationDialog) {
      el.openNominationBtn.addEventListener('click', () => {
        el.nomError.hidden = true;
        el.nominationDialog.showModal();
      });
    }
    if (el.nomCancelBtn && el.nominationDialog) {
      el.nomCancelBtn.addEventListener('click', () => el.nominationDialog.close());
    }
    if (el.nomResolveBtn) {
      el.nomResolveBtn.addEventListener('click', handleResolveNominationUrl);
    }
    if (el.nominationForm) {
      el.nominationForm.addEventListener('submit', handleSubmitNomination);
    }
  }

  function cacheElements() {
    el.demoBanner = document.getElementById('demo-banner');
    el.closedBanner = document.getElementById('closed-banner');
    el.closedBannerText = document.getElementById('closed-banner-text');
    el.submittedBanner = document.getElementById('submitted-banner');
    el.submittedBannerText = document.getElementById('submitted-banner-text');
    el.heroCtaBtn = document.getElementById('hero-cta-btn');
    el.heroCtaText = document.getElementById('hero-cta-text');
    el.reopenShareBtn = document.getElementById('reopen-share-btn');
    el.demoResetBtn = document.getElementById('demo-reset-btn');
    el.heroVinyl = document.getElementById('hero-vinyl');
    el.vinylStatusPill = document.getElementById('vinyl-status-pill');
    el.vinylStatusText = document.getElementById('vinyl-status-text');
    el.curatorPlaylistsLink = document.getElementById('curator-playlists-link');
    el.schedPeriod = document.getElementById('sched-period');
    el.schedReveal = document.getElementById('sched-reveal');
    el.selectionCounter = document.getElementById('selection-counter');
    el.trackSearch = document.getElementById('track-search');
    el.searchClear = document.getElementById('search-clear');
    el.onlySelectedBtn = document.getElementById('only-selected-btn');
    el.matchStatus = document.getElementById('match-status');
    el.trackGrid = document.getElementById('track-grid');
    el.regionSection = document.getElementById('region-section');
    el.connectionCountryPill = document.getElementById('connection-country-pill');
    el.regionChips = document.getElementById('region-chips');
    el.countryInput = document.getElementById('country-input');
    el.countryListbox = document.getElementById('country-listbox');
    el.regionError = document.getElementById('region-error');
    el.audioBar = document.getElementById('audio-bar');
    el.audioBarCover = document.getElementById('audio-bar-cover');
    el.audioBarTitle = document.getElementById('audio-bar-title');
    el.audioBarArtist = document.getElementById('audio-bar-artist');
    el.audioBarCurrent = document.getElementById('audio-bar-current');
    el.audioBarDuration = document.getElementById('audio-bar-duration');
    el.audioBarSeek = document.getElementById('audio-bar-seek');
    el.audioBarToggle = document.getElementById('audio-bar-toggle');
    el.audioBarYtBtn = document.getElementById('audio-bar-yt-btn');
    el.audioBarSpotifyLink = document.getElementById('audio-bar-spotify-link');
    el.audioBarClose = document.getElementById('audio-bar-close');
    el.ytMiniPlayer = document.getElementById('yt-mini-player');
    el.ytPlayerTitle = document.getElementById('yt-player-title');
    el.ytPlayerArtist = document.getElementById('yt-player-artist');
    el.ytEmbedSlot = document.getElementById('yt-embed-slot');
    el.ytPlayerPickBtn = document.getElementById('yt-player-pick-btn');
    el.ytPlayerExtLink = document.getElementById('yt-player-ext-link');
    el.ytPlayerCollapse = document.getElementById('yt-player-collapse');
    el.ytPlayerClose = document.getElementById('yt-player-close');
    el.crateDock = document.getElementById('crate-dock');
    el.crateSlots = document.getElementById('crate-slots');
    el.crateStatusMain = document.getElementById('crate-status-main');
    el.crateStatusSub = document.getElementById('crate-status-sub');
    el.crateSubmitBtn = document.getElementById('crate-submit-btn');
    el.confirmDialog = document.getElementById('confirm-dialog');
    el.confirmTrackList = document.getElementById('confirm-track-list');
    el.confirmRegionBadge = document.getElementById('confirm-region-badge');
    el.confirmError = document.getElementById('confirm-error');
    el.confirmCancelBtn = document.getElementById('confirm-cancel-btn');
    el.confirmSubmitBtn = document.getElementById('confirm-submit-btn');
    el.thanksDialog = document.getElementById('thanks-dialog');
    el.shareCardCanvas = document.getElementById('share-card-canvas');
    el.downloadCardBtn = document.getElementById('download-card-btn');
    el.copyLinkBtn = document.getElementById('copy-link-btn');
    el.thanksCloseBtn = document.getElementById('thanks-close-btn');
    el.nominationList = document.getElementById('nomination-list');
    el.openNominationBtn = document.getElementById('open-nomination-btn');
    el.nominationDialog = document.getElementById('nomination-dialog');
    el.nominationForm = document.getElementById('nomination-form');
    el.nomUrl = document.getElementById('nom-url');
    el.nomResolveBtn = document.getElementById('nom-resolve-btn');
    el.nomTitle = document.getElementById('nom-title');
    el.nomArtist = document.getElementById('nom-artist');
    el.nomStyle = document.getElementById('nom-style');
    el.nomAuthor = document.getElementById('nom-author');
    el.nomNote = document.getElementById('nom-note');
    el.nomYearConfirm = document.getElementById('nom-year-confirm');
    el.nomError = document.getElementById('nom-error');
    el.nomCancelBtn = document.getElementById('nom-cancel-btn');
    el.nomSubmitBtn = document.getElementById('nom-submit-btn');
    el.toast = document.getElementById('toast');
  }

  async function init() {
    cacheElements();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    // 僅供版主預覽截止畫面樣式的參數，不影響後端實際收票權限
    state.previewClosed = params.get('previewClosed') === '1';

    try {
      const res = await fetch('./tracks.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP_' + res.status);
      const data = await res.json();
      state.edition = data.edition || null;
      state.tracks = Array.isArray(data.tracks) ? data.tracks : [];
      state.maxPicks = (data.edition && Number(data.edition.maxPicks)) || 3;
    } catch (_) {
      el.trackGrid.innerHTML = `<div class="empty-state">${t('errLoad')}</div>`;
      return;
    }

    // 正式 Cloudflare 模式一律以伺服器 Cookie + D1 回執與伺服器時鐘為準，避免偽造本機狀態
    if (CONFIG.backendMode === 'cloudflare-api') {
      try {
        const ballotRes = await fetch(CONFIG.apiUrl || '/api/ballot', {
          credentials: 'same-origin',
          cache: 'no-store'
        });
        if (ballotRes.ok) {
          const ballotData = await ballotRes.json();
          if (typeof ballotData.votingClosesAt === 'string' && Number.isFinite(Date.parse(ballotData.votingClosesAt))) {
            state.votingClosesAt = ballotData.votingClosesAt;
          }
          if (typeof ballotData.serverNow === 'string') {
            const serverMs = Date.parse(ballotData.serverNow);
            if (Number.isFinite(serverMs)) {
              state.serverTimeOffsetMs = serverMs - Date.now();
            }
          }
          state.votingClosed = state.previewClosed || Boolean(ballotData.votingClosed) || computeVotingClosed();
          if (ballotData.connectionCountry) {
            state.connectionCountry = ballotData.connectionCountry;
          }
          if (ballotData.submitted && ballotData.ballot) {
            state.submittedBallot = ballotData.ballot;
            state.selectedIds = ballotData.ballot.choices;
            state.selectedCountry = ballotData.ballot.country;
          } else if (!state.votingClosed) {
            loadDraft();
          }
        } else {
          state.votingClosed = computeVotingClosed();
          if (!state.votingClosed) loadDraft();
        }
      } catch (_) {
        state.votingClosed = computeVotingClosed();
        if (!state.votingClosed) loadDraft();
      }
    } else {
      state.votingClosed = computeVotingClosed();
      const receipt = loadSubmittedBallot();
      if (receipt) {
        state.submittedBallot = receipt;
        state.selectedIds = receipt.choices;
        state.selectedCountry = receipt.country;
      } else if (!state.votingClosed) {
        loadDraft();
      }
    }

    applyI18n();
    scheduleVotingCloseTimer();
    // 非阻塞平行載入遺珠提名池，確保不拖慢主選票渲染
    loadNominations();

    // 若從戰況頁點擊「查看我的 IG 分享卡」返回（?share=1），直接為已投票者開啟 9:16 分享圖卡視窗
    if (params.get('share') === '1') {
      params.delete('share');
      const cleaned = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleaned);
      if (state.submittedBallot) {
        await openThanksAndRenderCard();
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
