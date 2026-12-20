const I18N = {
  bn: {
    brandSub: 'মাল্টি-সার্ভার ডেস্কটপ অ্যাপ',
    manageServers: '➕ সার্ভার যুক্ত / ম্যানেজ করুন',
    myLibrary: 'আমার লাইব্রেরি',
    navHome: '🏠 হোম ও নতুন মুভি',
    navTorrent: '🧲 Magnet / Torrent',
    navDownloads: '⬇️ ডাউনলোডস',
    navFavorites: '❤️ পছন্দের তালিকা',
    navHistory: '🕒 সম্প্রতি দেখা',
    movieCatsLabel: '🎬 মুভি ক্যাটাগরি',
    seriesCatsLabel: '📺 টিভি সিরিজ ও শো',
    localIndex: '🔍 লোকাল ইনডেক্স',
    syncHint: 'সব মুভি সার্চ করতে সিঙ্ক করুন',
    syncBtn: '🔄 লাইব্রেরি সিঙ্ক করুন',
    syncStop: '⏹ সিঙ্ক বন্ধ করুন',
    settingsBtn: '⚙️ প্লেয়ার সেটিংস',
    searchPlaceholder: 'যেকোনো মুভি বা টিভি সিরিজের নাম লিখুন... (Ctrl+K)',
    filterAll: 'সব ক্যাটাগরি',
    filterMovies: 'শুধু মুভি',
    filterSeries: 'শুধু টিভি সিরিজ',
    sortRecent: 'নতুন আগে',
    sortName: 'নাম অনুযায়ী (A-Z)',
    allServers: '🌐 সব সার্ভার',
    inappPlayer: 'ইন-অ্যাপ সিনেমা প্লেয়ার',
    homeTitle: '🏠 হোম ও ট্রেন্ডিং',
    downloadsTitle: '⬇️ ডাউনলোড করা মুভি ও সিরিজ (Zero Buffering)',
    favoritesTitle: '❤️ পছন্দের তালিকা',
    historyTitle: '🕒 সম্প্রতি দেখা',
    playNow: '▶ এখনই দেখুন',
    fastDlPlay: '⚡ ফাস্ট ডাউনলোড ও প্লে',
    openFolder: '📂 ফোল্ডার দেখুন',
    episodes: '📂 এপিসোড দেখুন',
    recentlyWatched: '🕒 সম্প্রতি দেখা',
    latestAdded: '✨ সর্বশেষ যুক্ত হওয়া মুভি ও সিরিজ',
    browseCats: '🎬 সরাসরি ক্যাটাগরি ব্রাউজ করুন',
  },
  en: {
    brandSub: 'Multi-Server Desktop App',
    manageServers: '➕ Add / Manage Servers',
    myLibrary: 'MY LIBRARY',
    navHome: '🏠 Home & Trending',
    navTorrent: '🧲 Magnet / Torrent',
    navDownloads: '⬇️ Downloads',
    navFavorites: '❤️ Favorites',
    navHistory: '🕒 Watch History',
    movieCatsLabel: '🎬 MOVIES',
    seriesCatsLabel: '📺 TV SERIES & SHOWS',
    localIndex: '🔍 Local Index',
    syncHint: 'Sync to search all movies locally',
    syncBtn: '🔄 Sync Library',
    syncStop: '⏹ Stop Sync',
    settingsBtn: '⚙️ Player Settings',
    searchPlaceholder: 'Search any movie or TV series... (Ctrl+K)',
    filterAll: 'All Types',
    filterMovies: 'Movies Only',
    filterSeries: 'TV Series Only',
    sortRecent: 'Newest First',
    sortName: 'Name (A-Z)',
    allServers: '🌐 All Servers',
    inappPlayer: 'In-App Cinema Player',
    homeTitle: '🏠 Home & Trending',
    downloadsTitle: '⬇️ Downloaded Movies & Series (Zero Buffering)',
    favoritesTitle: '❤️ Favorites',
    historyTitle: '🕒 Watch History',
    playNow: '▶ Watch Now',
    fastDlPlay: '⚡ Fast Download & Play',
    openFolder: '📂 Open Folder',
    episodes: '📂 Episodes',
    recentlyWatched: '🕒 Recently Watched',
    latestAdded: '✨ Latest Movies & Series',
    browseCats: '🎬 Browse Categories',
  },
};

function t(key) {
  const lang = state.userData.settings?.language || 'bn';
  return (I18N[lang] && I18N[lang][key]) || I18N.bn[key] || key;
}

function applyTheme(themeName, persist = false) {
  const valid = ['dark', 'light', 'neon'].includes(themeName) ? themeName : 'dark';
  document.body.dataset.theme = valid;
  const sel = el('themeSelectPill');
  if (sel) sel.value = valid;
  if (persist) {
    state.userData.settings = { ...state.userData.settings, theme: valid };
    api('/api/settings', { method: 'POST', body: JSON.stringify({ theme: valid }) }).catch(() => {});
  }
}

function applyLanguage(langCode, persist = false) {
  const valid = langCode === 'en' ? 'en' : 'bn';
  document.documentElement.lang = valid;
  state.userData.settings = { ...state.userData.settings, language: valid };

  const langBtn = el('langTogglePill');
  if (langBtn) langBtn.textContent = valid === 'bn' ? 'বাংলা / EN' : 'EN / বাংলা';

  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.dataset.i18n;
    if (key) node.textContent = t(key);
  });

  el('searchInput').placeholder = t('searchPlaceholder');
  updatePlayerPill();
  renderServerSwitcher();

  if (state.currentView === 'home') renderHomeView();
  else if (state.currentView === 'downloads') renderDownloadsView();
  else if (state.currentView === 'favorites') renderFavoritesView();
  else if (state.currentView === 'history') renderHistoryView();

  if (persist) {
    api('/api/settings', { method: 'POST', body: JSON.stringify({ language: valid }) }).catch(() => {});
  }
}

const state = {
  servers: [],
  activeServerId: 'all',
  categories: [],
  players: [],
  hasFfmpeg: false,
  hwEncoder: null,
  userData: { favorites: [], history: [], settings: { playerMode: 'inapp' } },
  indexInfo: { totalItems: 0, running: false },
  currentView: 'home',
  currentBrowseUrl: null,
  currentCategory: null,
  breadcrumbs: [],
  searchTimer: null,
  pollTimer: null,
  trendingHeroItems: [],
  heroFilter: 'all',
  heroIndex: 0,
  heroTimer: null,
  downloads: [],
  dlPollTimer: null,
  autoPlayPending: new Set(),
};

// Built-in Cinema Player state
const cinema = {
  active: false,
  videoUrl: null,
  title: '',
  externalSubUrl: null,
  probe: null,
  directPlay: false,
  offsetSec: 0,
  durationSec: 0,
  audioIndex: 0,
  quality: 'auto',
  speed: 1,
  subtitleChoice: 'off',
  isSeeking: false,
  hideTimer: null,
  lastResumeSavedAt: 0,
  prefSaveTimer: null,
  episodes: [],
  currentEpIndex: -1,
  autoNextEnabled: true,
  autoNextTimer: null,
  autoNextCountdown: 0,
  seriesPoster: null,
  torrentStatsTimer: null,
  activeTorrentId: null,
};

function stopCinemaTorrentStats() {
  clearInterval(cinema.torrentStatsTimer);
  cinema.torrentStatsTimer = null;
  cinema.activeTorrentId = null;
  if (el('cinemaTorrentStats')) el('cinemaTorrentStats').style.display = 'none';
  if (el('torStatsAnchor')) el('torStatsAnchor').style.display = 'none';
  if (el('torStatsPopover')) el('torStatsPopover').style.display = 'none';
}

function startCinemaTorrentStatsIfNeeded(videoUrl) {
  stopCinemaTorrentStats();
  if (!videoUrl || !videoUrl.includes('/api/torrent/stream')) return;
  try {
    const id = new URL(videoUrl).searchParams.get('id');
    if (!id) return;
    cinema.activeTorrentId = id;
    const statsBox = el('cinemaTorrentStats');
    if (el('torStatsAnchor')) el('torStatsAnchor').style.display = 'block';

    const updateOnce = async () => {
      if (!cinema.active || !cinema.activeTorrentId) return;
      try {
        const res = await api('/api/torrent/list');
        const tor = (res.torrents || []).find((x) => x.id === cinema.activeTorrentId);
        if (!tor) return;
        statsBox.style.display = 'flex';
        statsBox.innerHTML = `
          <div class="cinema-tor-pills">
            <span class="hero-server-pill">🌱 Seeders: ${tor.seeders} (Peers: ${tor.peers})</span>
            <span class="hero-rating">⬇ ${escapeHtml(tor.speedText || '0 KB/s')}</span>
            <span class="badge">⬆ ${escapeHtml(tor.ulSpeedText || '0 KB/s')}</span>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; color:#cbd5e1;">
            <span>📦 ${tor.percent}% (${tor.downloadedMB} / ${tor.totalMB} MB)</span>
            <span>${escapeHtml(tor.speedText || '0 KB/s')}</span>
          </div>
          <div class="progress-bar"><div class="progress-fill" style="width:${tor.percent}%;"></div></div>
        `;
        // Populate Stremio-style Statistics popover!
        el('torStatsGrid').innerHTML = `
          <span>Seeders <strong>${tor.seeders}</strong></span>
          <span>Peers <strong>${tor.peers}</strong></span>
          <span>Speed <strong>${escapeHtml(tor.speedText || '0 KB/s')}</strong></span>
          <span>Upload <strong>${escapeHtml(tor.ulSpeedText || '0 KB/s')}</strong></span>
          <span>Completed <strong>${tor.percent}%</strong> (${tor.downloadedMB}/${tor.totalMB} MB)</span>
        `;
        el('torStatsBar').style.width = `${tor.percent}%`;
        el('torStatsHash').textContent = tor.infoHash || tor.id;
        el('streamMeta').textContent = `🧲 🌱 ${tor.seeders} Seeders • ⬇ ${tor.speedText} • ${tor.percent}%`;
      } catch {}
    };

    updateOnce();
    cinema.torrentStatsTimer = setInterval(updateOnce, 1200);
  } catch {}
}

function rememberPref(patch) {
  if (state.userData.settings?.rememberPreferences === false) return;
  state.userData.settings = { ...state.userData.settings, ...patch };
  clearTimeout(cinema.prefSaveTimer);
  cinema.prefSaveTimer = setTimeout(() => {
    api('/api/settings', { method: 'POST', body: JSON.stringify(patch) }).catch(() => {});
  }, 350);
}

function saveResumePosition(force = false) {
  if (!cinema.active || !cinema.videoUrl) return;
  if (state.userData.settings?.rememberPreferences === false) return;
  const now = Date.now();
  if (!force && now - cinema.lastResumeSavedAt < 5000) return;
  const cur = getCurrentPlaybackSec();
  if (!cur || cur < 5) return;
  cinema.lastResumeSavedAt = now;
  if (!state.userData.resumeMap) state.userData.resumeMap = {};
  state.userData.resumeMap[cinema.videoUrl] = { sec: Math.floor(cur), duration: Math.floor(cinema.durationSec || 0) };
  api('/api/resume/save', {
    method: 'POST',
    body: JSON.stringify({ videoUrl: cinema.videoUrl, sec: cur, duration: cinema.durationSec || 0 }),
  }).catch(() => {});
}

const SVG_PLAY = `<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
const SVG_PAUSE = `<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
const SVG_VOL_HIGH = `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
const SVG_VOL_LOW = `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>`;
const SVG_MUTE = `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3l3.5 3.5-1.41 1.41L15.09 13.41 11.59 16.91 10.18 15.5 13.68 12 10.18 8.5l1.41-1.41 3.5 3.5 3.5-3.5 1.41 1.41L16.5 12z"/></svg>`;

function syncVolumeUI(animateOpen = false) {
  const video = el('cinemaVideo');
  const effVol = video.muted ? 0 : video.volume;
  const pct = Math.round(effVol * 100);
  el('volumeBar').value = effVol;
  el('nfVolFill').style.width = `${pct}%`;

  if (effVol === 0) el('muteBtn').innerHTML = SVG_MUTE;
  else if (effVol <= 0.5) el('muteBtn').innerHTML = SVG_VOL_LOW;
  else el('muteBtn').innerHTML = SVG_VOL_HIGH;

  if (animateOpen) {
    const grp = el('nfVolGroup');
    if (grp) {
      grp.classList.add('vol-active');
      clearTimeout(grp._t);
      grp._t = setTimeout(() => grp.classList.remove('vol-active'), 1800);
    }
  }
}

const el = (id) => document.getElementById(id);

function showToast(msg, duration = 3200) {
  const t = el('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), duration);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'রিকোয়েস্ট ব্যর্থ হয়েছে');
  return data;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(sec) {
  if (!sec || !isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${pad(m)}:${pad(rem)}`;
}

function isFavorite(url) {
  return state.userData.favorites.some((f) => f.url === url);
}

function normForDlMatch(str) {
  return String(str || '')
    .replace(/\.[^.]+$/, '')
    .replace(/\[(1080p|720p|dual\s*audio|hindi|english).*?\]/gi, '')
    .replace(/\b(1080p|720p|480p|bluray|web-?dl|webrip|x264|x265|hevc|hdrip|esub|msubs)\b.*/gi, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();
}

function isItemDownloaded(name, url) {
  if (url && String(url).startsWith('local://')) return true;
  const completed = (state.downloads || []).filter((d) => d.status === 'completed');
  if (completed.length === 0) return false;
  const targetNorm = normForDlMatch(name);
  if (!targetNorm || targetNorm.length < 3) return false;
  return completed.some((d) => {
    const dlNorm = normForDlMatch(d.fileName || d.title);
    return dlNorm && (dlNorm === targetNorm || dlNorm.includes(targetNorm) || targetNorm.includes(dlNorm));
  });
}

function updateCounts() {
  el('favCount').textContent = state.userData.favorites.length;
  el('histCount').textContent = state.userData.history.length;
  el('dlCount').textContent = state.downloads.length;
  el('indexCount').textContent = `${state.indexInfo.totalItems || 0} টি`;
}

function showCinemaHud(text, barPercent = null) {
  const hud = el('cinemaHud');
  if (!hud) return;
  if (barPercent !== null) {
    hud.innerHTML = `<span>${escapeHtml(text)}</span><div class="hud-bar-track"><div class="hud-bar-fill" style="width:${Math.max(0, Math.min(100, barPercent))}%;"></div></div>`;
  } else {
    hud.textContent = text;
  }
  hud.classList.add('show');
  clearTimeout(hud._t);
  hud._t = setTimeout(() => hud.classList.remove('show'), 950);
}

// --- Fast Multi-Thread Download & Auto-Play (with Quality Picker) ---
let pendingDownloadItem = null;

function startFastDownloadAndPlay(item) {
  pendingDownloadItem = item;
  const title = item.name || item.title || 'ভিডিও';
  el('dlQualityMovieTitle').textContent = title;
  el('dlQualityModal').style.display = 'grid';
}

async function executeDownloadWithQuality(quality) {
  const item = pendingDownloadItem;
  el('dlQualityModal').style.display = 'none';
  if (!item) return;

  const title = item.name || item.title || 'ভিডিও';
  showToast(`⚡ ডাউনলোড শুরু হচ্ছে (${quality === 'copy' ? 'Direct Copy' : quality}): ${title}...`);
  try {
    const res = await api('/api/downloads/start', {
      method: 'POST',
      body: JSON.stringify({ url: item.url, title, quality, autoPlay: true }),
    });
    if (res.alreadyDownloaded) {
      showToast('✅ আগেই ডাউনলোড করা আছে! জিরো বাফারিংয়ে চালু হচ্ছে...');
      playItem({ name: title, url: res.localUrl, categoryName: 'ডাউনলোডেড (Offline)' });
      return;
    }
    state.autoPlayPending.add(res.fileName);
    pollDownloads();
  } catch (err) {
    showToast(`❌ ${err.message}`, 4500);
  }
}

async function pollDownloads() {
  clearTimeout(state.dlPollTimer);
  try {
    const res = await api('/api/downloads/list');
    state.downloads = res.downloads || [];
    updateCounts();

    const active = state.downloads.filter((d) => d.status === 'downloading' || d.status === 'paused');
    const widget = el('dlFloatWidget');

    // Check if any autoPlay-pending download just completed!
    for (const d of state.downloads) {
      if (d.status === 'completed' && state.autoPlayPending.has(d.fileName)) {
        state.autoPlayPending.delete(d.fileName);
        showToast(`✅ ডাউনলোড শেষ! এখন জিরো বাফারিংয়ে প্লে হচ্ছে: ${d.title}`, 4000);
        playItem({ name: d.title, url: d.localUrl, categoryName: 'ডাউনলোডেড (Zero Buffering)' });
      }
    }

    if (active.length > 0) {
      const top = active[0];
      const isPaused = top.status === 'paused';
      widget.style.display = 'block';
      widget.dataset.fileName = top.fileName;
      widget.dataset.paused = isPaused ? '1' : '0';

      if (!widget.dataset.ready) {
        widget.dataset.ready = '1';
        widget.innerHTML = `
          <div class="dl-bubble-compact">
            <span id="dlCompactIcon">⚡</span>
            <span class="dl-pct" id="dlCompactPct">0%</span>
            <span style="opacity:.45;">•</span>
            <span class="dl-spd" id="dlCompactSpd">0 MB/s</span>
          </div>
          <div class="dl-compact-hairline"><div class="dl-compact-hairline-fill" id="dlHairlineBar"></div></div>
          <div class="dl-bubble-expanded">
            <div class="dl-float-title" id="dlExpTitle"></div>
            <div class="dl-float-meta">
              <span id="dlExpSize"></span>
              <span id="dlExpSpd"></span>
            </div>
            <div class="progress-bar"><div class="progress-fill" id="dlExpBar"></div></div>
            <div class="dl-bubble-actions">
              <button class="dl-mini-btn" id="dlPauseResumeBtn">⏸ পজ</button>
              <button class="dl-mini-btn" id="dlBubbleCancelBtn">✕ বাতিল</button>
            </div>
          </div>
        `;
        el('dlPauseResumeBtn').addEventListener('click', async (e) => {
          e.stopPropagation();
          const fn = widget.dataset.fileName;
          const paused = widget.dataset.paused === '1';
          if (!fn) return;
          await api(paused ? '/api/downloads/resume' : '/api/downloads/pause', {
            method: 'POST',
            body: JSON.stringify({ fileName: fn }),
          });
          showToast(paused ? '▶ ডাউনলোড আবার শুরু হয়েছে' : '⏸ ডাউনলোড পজ করা হয়েছে');
          pollDownloads();
        });
        el('dlBubbleCancelBtn').addEventListener('click', async (e) => {
          e.stopPropagation();
          const fn = widget.dataset.fileName;
          if (!fn) return;
          await api('/api/downloads/cancel', { method: 'POST', body: JSON.stringify({ fileName: fn }) });
          state.autoPlayPending.delete(fn);
          showToast('⏹ ডাউনলোড বাতিল করা হয়েছে');
          pollDownloads();
        });
      }

      el('dlCompactIcon').textContent = isPaused ? '⏸' : '⚡';
      el('dlCompactPct').textContent = `${top.percent}%`;
      el('dlCompactSpd').textContent = isPaused ? 'পজ' : `${top.speedMBs} MB/s`;
      el('dlHairlineBar').style.width = `${top.percent}%`;
      el('dlExpTitle').textContent = `${top.title}`;
      el('dlExpSize').textContent = `${top.percent}% (${top.downloadedMB} / ${top.totalMB || '?'} MB)`;
      el('dlExpSpd').textContent = isPaused ? 'পজ করা আছে' : `${top.speedMBs} MB/s`;
      el('dlExpBar').style.width = `${top.percent}%`;
      el('dlPauseResumeBtn').textContent = isPaused ? '▶ রিজিউম' : '⏸ পজ';
      state.dlPollTimer = setTimeout(pollDownloads, isPaused ? 2000 : 900);
    } else {
      widget.style.display = 'none';
      state.dlPollTimer = setTimeout(pollDownloads, 5000);
    }

    if (state.currentView === 'downloads') {
      renderDownloadsView();
    }
  } catch {
    state.dlPollTimer = setTimeout(pollDownloads, 5000);
  }
}

function renderDownloadsView() {
  state.currentView = 'downloads';
  setActiveNav('[data-view="downloads"]');
  el('viewTitle').textContent = '⬇️ ডাউনলোড করা মুভি ও সিরিজ (Zero Buffering)';
  el('breadcrumbs').innerHTML = '';
  el('refreshBtn').style.display = 'none';
  el('resultStats').textContent = `${state.downloads.length} টি ফাইল`;

  const area = el('contentArea');
  area.innerHTML = '';

  if (state.downloads.length === 0) {
    area.innerHTML = `<div class="empty-state"><div class="big-icon">⚡</div><div>এখনো কোনো মুভি ডাউনলোড করেননি।<br/>যেকোনো মুভি বা প্লেয়ারে <strong>"⚡ ফাস্ট ডাউনলোড ও প্লে"</strong> ক্লিক করলে দ্রুত ডাউনলোড হয়ে জিরো বাফারিংয়ে চলবে!</div></div>`;
    return;
  }

  const list = document.createElement('div');
  list.className = 'video-list';
  state.downloads.forEach((d) => {
    const row = document.createElement('div');
    row.className = 'video-row';
    const isDl = d.status === 'downloading';
    const isPaused = d.status === 'paused';
    const isInProgress = isDl || isPaused;
    row.innerHTML = `
      <div class="video-row-main">
        <span style="font-size:24px;">${isPaused ? '⏸' : isDl ? '⚡' : '✅'}</span>
        <div style="flex:1; min-width:0;">
          <div class="video-row-title">${escapeHtml(d.title)}</div>
          <div class="folder-meta">
            ${isPaused
              ? `পজ করা আছে: ${d.percent}% (${d.downloadedMB}/${d.totalMB || '?'} MB)`
              : isDl
                ? `ডাউনলোড হচ্ছে: ${d.percent}% (${d.downloadedMB}/${d.totalMB || '?'} MB) • ${d.speedMBs} MB/s`
                : `${d.totalMB} MB • লোকাল ফাইল (জিরো বাফারিং)`}
          </div>
          ${isInProgress ? `<div class="progress-bar" style="margin-top:6px;"><div class="progress-fill" style="width:${d.percent}%;"></div></div>` : ''}
        </div>
      </div>
      <div class="video-row-actions">
        ${isInProgress
          ? `<button class="btn btn-primary btn-sm pr-dl-btn">${isPaused ? '▶ রিজিউম' : '⏸ পজ'}</button>
             <button class="btn btn-ghost btn-sm cancel-dl-btn">✕ বাতিল</button>`
          : `<button class="btn btn-primary btn-sm play-dl-btn">▶ প্লে করুন</button>
             <button class="btn btn-ghost btn-sm pot-dl-btn" title="PotPlayer-এ খুলুন">↗ PotPlayer</button>
             <button class="btn btn-ghost btn-sm del-dl-btn" title="মুছে ফেলুন">🗑️</button>`}
      </div>
    `;
    if (isInProgress) {
      row.querySelector('.pr-dl-btn').addEventListener('click', async () => {
        await api(isPaused ? '/api/downloads/resume' : '/api/downloads/pause', {
          method: 'POST',
          body: JSON.stringify({ fileName: d.fileName }),
        });
        showToast(isPaused ? '▶ ডাউনলোড আবার শুরু হয়েছে' : '⏸ ডাউনলোড পজ করা হয়েছে');
        pollDownloads();
      });
      row.querySelector('.cancel-dl-btn').addEventListener('click', async () => {
        await api('/api/downloads/cancel', { method: 'POST', body: JSON.stringify({ fileName: d.fileName }) });
        state.autoPlayPending.delete(d.fileName);
        showToast('⏹ ডাউনলোড বাতিল করা হয়েছে');
        pollDownloads();
      });
    } else {
      const payload = { name: d.title, url: d.localUrl, categoryName: 'ডাউনলোডেড' };
      row.querySelector('.video-row-main').addEventListener('click', () => playItem(payload));
      row.querySelector('.play-dl-btn').addEventListener('click', () => playItem(payload, 'inapp'));
      row.querySelector('.pot-dl-btn').addEventListener('click', () => playItem(payload, 'external'));
      row.querySelector('.del-dl-btn').addEventListener('click', async () => {
        await api('/api/downloads/delete', { method: 'POST', body: JSON.stringify({ fileName: d.fileName }) });
        showToast('🗑️ ফাইল মুছে ফেলা হয়েছে');
        pollDownloads();
      });
    }
    list.appendChild(row);
  });
  area.appendChild(list);
}

function updatePlayerPill() {
  const mode = state.userData.settings.playerMode || 'inapp';
  const pPath = state.userData.settings.playerPath || '';
  if (mode === 'inapp') {
    el('playerStatusText').textContent = t('inappPlayer');
  } else if (pPath) {
    const exe = pPath.split(/[/\\]/).pop().replace(/\.exe$/i, '');
    el('playerStatusText').textContent = `${exe}`;
  } else {
    el('playerStatusText').textContent = t('settingsBtn');
  }
}

function renderServerSwitcher() {
  const sel = el('serverFilter');
  const prev = state.activeServerId;
  sel.innerHTML = `<option value="all">${t('allServers')} (${state.servers.filter((s) => s.enabled !== false).length})</option>`;
  state.servers.forEach((srv) => {
    if (srv.enabled === false) return;
    const opt = document.createElement('option');
    opt.value = srv.id;
    opt.textContent = `🖥️ ${srv.name}`;
    if (srv.id === prev) opt.selected = true;
    sel.appendChild(opt);
  });
}

function renderSidebarCategories() {
  const moviesWrap = el('movieCats');
  const seriesWrap = el('seriesCats');
  moviesWrap.innerHTML = '';
  seriesWrap.innerHTML = '';

  const filteredCats = state.activeServerId === 'all'
    ? state.categories
    : state.categories.filter((c) => (c.serverId || 'dhakaflix') === state.activeServerId);

  const multipleServers = state.servers.filter((s) => s.enabled !== false).length > 1;

  for (const cat of filteredCats) {
    const btn = document.createElement('button');
    btn.className = 'nav-item';
    btn.dataset.catId = cat.id;
    btn.textContent = multipleServers && state.activeServerId === 'all'
      ? `${cat.name} (${cat.serverName})`
      : cat.name;
    btn.addEventListener('click', () => openCategory(cat));
    if (cat.group === 'movies') moviesWrap.appendChild(btn);
    else seriesWrap.appendChild(btn);
  }
}

function renderServersModalList() {
  const list = el('serversList');
  list.innerHTML = '';
  state.servers.forEach((srv) => {
    const row = document.createElement('div');
    row.className = 'server-row';
    const enabled = srv.enabled !== false;
    row.innerHTML = `
      <div class="server-row-info">
        <div class="server-row-name">${enabled ? '🟢' : '⚪'} ${escapeHtml(srv.name)} <span class="badge">${(srv.categories || []).length} ক্যাটাগরি</span></div>
        <div class="server-row-url" title="${escapeHtml(srv.url)}">${escapeHtml(srv.url)}</div>
      </div>
      <div class="server-row-actions">
        <button class="btn btn-ghost btn-sm toggle-srv-btn">${enabled ? 'বন্ধ করুন' : 'চালু করুন'}</button>
        <button class="btn btn-ghost btn-sm del-srv-btn" title="মুছুন">🗑️</button>
      </div>
    `;
    row.querySelector('.toggle-srv-btn').addEventListener('click', async () => {
      const res = await api('/api/servers/toggle', { method: 'POST', body: JSON.stringify({ id: srv.id }) });
      state.servers = res.servers;
      state.categories = res.categories;
      renderServerSwitcher();
      renderSidebarCategories();
      renderServersModalList();
    });
    row.querySelector('.del-srv-btn').addEventListener('click', async () => {
      if (state.servers.length <= 1) {
        showToast('অন্তত ১টি সার্ভার থাকতে হবে।');
        return;
      }
      const res = await api('/api/servers/remove', { method: 'POST', body: JSON.stringify({ id: srv.id }) });
      state.servers = res.servers;
      state.categories = res.categories;
      if (state.activeServerId === srv.id) state.activeServerId = 'all';
      renderServerSwitcher();
      renderSidebarCategories();
      renderServersModalList();
      showToast(`🗑️ ${srv.name} মুছে ফেলা হয়েছে`);
    });
    list.appendChild(row);
  });
}

function setActiveNav(selector) {
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
  const target = document.querySelector(selector);
  if (target) target.classList.add('active');
}

// ======================================================
// BUILT-IN NETFLIX-STYLE CINEMA VIDEO PLAYER
// ======================================================
function closeAllPopovers() {
  el('audioSubPopover').style.display = 'none';
  el('speedQualityPopover').style.display = 'none';
  if (el('torStatsPopover')) el('torStatsPopover').style.display = 'none';
  el('episodesDrawer')?.classList.remove('open');
}

function cancelAutoNextCountdown() {
  clearInterval(cinema.autoNextTimer);
  cinema.autoNextTimer = null;
  if (el('nfNextToast')) el('nfNextToast').style.display = 'none';
}

function playEpisodeByIndex(idx) {
  if (!cinema.episodes || idx < 0 || idx >= cinema.episodes.length) return;
  cancelAutoNextCountdown();
  closeAllPopovers();
  const ep = cinema.episodes[idx];
  playItem({ name: ep.name, url: ep.url, categoryName: 'TV Series' }, 'inapp');
}

function startAutoNextCountdown() {
  const nextIdx = cinema.currentEpIndex + 1;
  if (!cinema.active || !cinema.episodes || nextIdx >= cinema.episodes.length) return;
  cancelAutoNextCountdown();
  const nextEp = cinema.episodes[nextIdx];
  cinema.autoNextCountdown = 5;
  el('nfNextTitle').textContent = nextEp.name;
  el('nfNextLabel').textContent = `⏭️ পরবর্তী এপিসোড ${cinema.autoNextCountdown} সেকেন্ডে চালু হচ্ছে...`;
  el('nfNextToast').style.display = 'flex';
  resetHideControlsTimer();

  cinema.autoNextTimer = setInterval(() => {
    cinema.autoNextCountdown--;
    if (cinema.autoNextCountdown <= 0) {
      playEpisodeByIndex(nextIdx);
    } else {
      el('nfNextLabel').textContent = `⏭️ পরবর্তী এপিসোড ${cinema.autoNextCountdown} সেকেন্ডে চালু হচ্ছে...`;
    }
  }, 1000);
}

function renderEpisodesUI() {
  const hasPlaylist = cinema.episodes && cinema.episodes.length > 1;
  el('episodesBtn').style.display = hasPlaylist ? 'grid' : 'none';
  const hasNext = hasPlaylist && cinema.currentEpIndex >= 0 && cinema.currentEpIndex < cinema.episodes.length - 1;
  el('nextEpisodeBtn').style.display = hasNext ? 'grid' : 'none';
  if (!hasPlaylist) return;

  // Detect season label from episode filename or breadcrumb
  const firstName = cinema.episodes[0]?.name || '';
  const sMatch = firstName.match(/S(\d{1,2})/i) || firstName.match(/Season\s*(\d{1,2})/i);
  el('epSeasonLabel').textContent = sMatch ? `Season ${parseInt(sMatch[1], 10)}` : `${cinema.episodes.length} Episodes`;
  el('autoplayNextToggle').checked = cinema.autoNextEnabled;

  const list = el('episodesMenuList');
  list.innerHTML = '';
  cinema.episodes.forEach((ep, idx) => {
    const cleanEp = ep.name.replace(/\.[^.]+$/, '');
    const isCurrent = idx === cinema.currentEpIndex;
    const card = document.createElement('button');
    card.className = `nf-ep-card ${isCurrent ? 'active' : ''}`;
    card.innerHTML = `
      <div class="nf-ep-thumb">
        ${cinema.seriesPoster ? `<img src="${escapeHtml(cinema.seriesPoster)}" alt="" onerror="this.style.display='none';" />` : ''}
        <span class="nf-ep-thumb-num">${isCurrent ? '▶' : `E${String(idx + 1).padStart(2, '0')}`}</span>
      </div>
      <div class="nf-ep-info">
        <div class="nf-ep-name">${idx + 1}. ${escapeHtml(cleanEp)}</div>
        <div class="nf-ep-meta">${isCurrent ? 'এখন চলছে • Playing' : (ep.size || `Episode ${idx + 1}`)}</div>
      </div>
    `;
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isCurrent) return;
      playEpisodeByIndex(idx);
    });
    list.appendChild(card);
  });
}

function resetHideControlsTimer() {
  const overlay = el('cinemaOverlay');
  overlay.classList.remove('hide-ui');
  clearTimeout(cinema.hideTimer);
  const popOpen =
    el('audioSubPopover').style.display === 'flex' ||
    el('speedQualityPopover').style.display === 'flex' ||
    el('torStatsPopover')?.style.display === 'flex' ||
    el('episodesDrawer')?.classList.contains('open');
  if (!cinema.active || el('cinemaVideo').paused || popOpen) return;
  cinema.hideTimer = setTimeout(() => {
    if (cinema.active && !el('cinemaVideo').paused) {
      overlay.classList.add('hide-ui');
    }
  }, 2600);
}

function renderNetflixPopovers() {
  // 1. Speed list
  const speedList = el('speedMenuList');
  speedList.innerHTML = '';
  [
    { v: 0.5, label: '0.5x' },
    { v: 0.75, label: '0.75x' },
    { v: 1, label: 'Normal' },
    { v: 1.25, label: '1.25x' },
    { v: 1.5, label: '1.5x' },
    { v: 1.75, label: '1.75x' },
    { v: 2, label: '2x' },
    { v: 2.25, label: '2.25x' },
    { v: 2.5, label: '2.5x' },
    { v: 3, label: '3x' },
  ].forEach((opt) => {
    const b = document.createElement('button');
    b.className = `nf-pop-item ${cinema.speed === opt.v ? 'active' : ''}`;
    b.textContent = opt.label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      cinema.speed = opt.v;
      el('cinemaVideo').playbackRate = opt.v;
      rememberPref({ preferredSpeed: opt.v });
      renderNetflixPopovers();
    });
    speedList.appendChild(b);
  });

  // 2. Quality list (dynamically hide options higher than the source video resolution!)
  const qList = el('qualityMenuList');
  qList.innerHTML = '';
  const srcH = Number(cinema.probe?.height) || 0;
  const srcW = Number(cinema.probe?.width) || 0;
  let resTier = 1080; // default if unknown
  if (srcH >= 1900 || srcW >= 3600) resTier = 2160;
  else if (srcH >= 900 || srcW >= 1600) resTier = 1080;
  else if (srcH >= 600 || srcW >= 1000) resTier = 720;
  else if (srcH > 0 || srcW > 0) resTier = 480;

  const qualityOptions = [];
  if (resTier >= 1080) {
    qualityOptions.push({ v: 'auto', label: `Auto (${resTier >= 2160 ? '4K' : '1080p'} GPU)` });
  }
  if (resTier >= 720) {
    qualityOptions.push({ v: '720p', label: resTier >= 1080 ? '720p Smooth' : '720p GPU Smooth' });
  }
  const origLabel = resTier === 480 ? 'Direct Copy (480p Original)' : resTier === 720 ? 'Direct Copy (720p Original)' : 'Direct Copy (Original)';
  qualityOptions.push({ v: 'copy', label: origLabel });

  qualityOptions.forEach((opt) => {
    const b = document.createElement('button');
    const isActive = cinema.quality === opt.v || (resTier < 1080 && cinema.quality === 'auto' && opt.v === (resTier >= 720 ? '720p' : 'copy'));
    b.className = `nf-pop-item ${isActive ? 'active' : ''}`;
    b.textContent = opt.label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (cinema.quality === opt.v) return;
      const cur = getCurrentPlaybackSec();
      cinema.quality = opt.v;
      cinema.directPlay = false;
      rememberPref({ preferredQuality: opt.v });
      renderNetflixPopovers();
      closeAllPopovers();
      showToast(`🎬 পছন্দের কোয়ালিটি সেভ হয়েছে: ${opt.label}`);
      startCinemaStreamAt(cur);
    });
    qList.appendChild(b);
  });

  // 3. Audio Track list
  const aList = el('audioTrackList');
  aList.innerHTML = '';
  const tracks = cinema.probe?.audioTracks || [];
  if (tracks.length === 0) {
    aList.innerHTML = `<div class="nf-pop-item active">Default</div>`;
  } else {
    tracks.forEach((tr, i) => {
      const b = document.createElement('button');
      b.className = `nf-pop-item ${cinema.audioIndex === i ? 'active' : ''}`;
      b.textContent = tr.title || tr.language || `Audio ${i + 1}`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (cinema.audioIndex === i) return;
        const cur = getCurrentPlaybackSec();
        cinema.audioIndex = i;
        cinema.directPlay = false;
        renderNetflixPopovers();
        updateStreamMetaLabel();
        closeAllPopovers();
        showToast(`🔊 অডিও: ${tr.title || tr.language || `Audio ${i + 1}`}`);
        startCinemaStreamAt(cur);
      });
      aList.appendChild(b);
    });
  }

  // 4. Subtitle Track list
  const sList = el('subtitleTrackList');
  sList.innerHTML = '';
  const subOpts = [{ v: 'off', label: 'Off' }];
  if (cinema.externalSubUrl) subOpts.push({ v: 'external', label: 'External (.srt)' });
  (cinema.probe?.subtitleTracks || []).forEach((st) => {
    subOpts.push({ v: `stream:${st.streamIndex}`, label: st.title || st.language || `Sub #${st.index + 1}` });
  });
  subOpts.forEach((opt) => {
    const b = document.createElement('button');
    b.className = `nf-pop-item ${cinema.subtitleChoice === opt.v ? 'active' : ''}`;
    b.textContent = opt.label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      cinema.subtitleChoice = opt.v;
      renderNetflixPopovers();
      loadCinemaSubtitleTrack();
    });
    sList.appendChild(b);
  });
}

function updateStreamMetaLabel() {
  const w = cinema.probe?.width || 0;
  const h = cinema.probe?.height || 0;
  let resLabel = '';
  if (w >= 3800 || h >= 2100) resLabel = '4K (2160p)';
  else if (w >= 1800 || h >= 1000) resLabel = '1080p';
  else if (w >= 1200 || h >= 700) resLabel = '720p';
  else if (w >= 800 || h >= 460) resLabel = '480p';
  else if (h) resLabel = `${h}p`;

  const codecLabel = (cinema.probe?.videoCodec || '').toUpperCase();
  const tracks = cinema.probe?.audioTracks || [];
  const activeAudio = tracks[cinema.audioIndex]?.title || '';
  const hwLabel = state.hwEncoder === 'h264_qsv' ? 'Intel GPU' : state.hwEncoder === 'h264_nvenc' ? 'NVIDIA GPU' : state.hwEncoder === 'h264_amf' ? 'AMD GPU' : 'CPU';

  const isLocal = Boolean(cinema.videoUrl && cinema.videoUrl.startsWith('local://'));
  el('streamMeta').textContent = [
    isLocal ? '💾 Offline Local' : '',
    resLabel,
    codecLabel,
    activeAudio ? `🔊 ${activeAudio}` : '',
    cinema.directPlay ? 'Direct Play' : hwLabel,
  ].filter(Boolean).join(' • ');
}

function openCinemaPlayer({ videoUrl, title, subtitleUrl, probe, episodes, poster }) {
  cancelAutoNextCountdown();
  const remember = state.userData.settings?.rememberPreferences !== false;
  const savedQuality = remember ? (state.userData.settings?.preferredQuality || 'auto') : 'auto';
  const savedSpeed = remember ? (state.userData.settings?.preferredSpeed || 1) : 1;
  const savedVol = remember && typeof state.userData.settings?.volume === 'number' ? state.userData.settings.volume : 1;
  const savedMuted = remember ? Boolean(state.userData.settings?.muted) : false;
  const savedResume = remember && state.userData.resumeMap?.[videoUrl]?.sec ? state.userData.resumeMap[videoUrl].sec : 0;

  cinema.active = true;
  cinema.videoUrl = videoUrl;
  cinema.title = title || 'ভিডিও প্লেয়ার';
  cinema.externalSubUrl = subtitleUrl || null;
  cinema.seriesPoster = poster || cinema.seriesPoster || null;
  cinema.probe = probe || { duration: 0, audioTracks: [], subtitleTracks: [], canDirectPlay: false };
  cinema.episodes = Array.isArray(episodes) ? episodes : [];
  cinema.currentEpIndex = cinema.episodes.findIndex((e) => e.url === videoUrl);
  cinema.quality = savedQuality;
  cinema.speed = savedSpeed;
  cinema.directPlay = Boolean(cinema.probe.canDirectPlay && (cinema.probe.audioTracks?.length || 0) <= 1 && savedQuality === 'auto');
  cinema.offsetSec = 0;
  cinema.durationSec = cinema.probe.duration || 0;
  cinema.audioIndex = 0;
  cinema.subtitleChoice = cinema.externalSubUrl ? 'external' : 'off';
  cinema.lastResumeSavedAt = Date.now();

  const video = el('cinemaVideo');
  video.volume = savedVol;
  video.muted = savedMuted;
  syncVolumeUI(false);

  el('cinemaTitle').textContent = cinema.title;
  el('cinemaOverlay').style.display = 'block';
  closeAllPopovers();
  renderNetflixPopovers();
  renderEpisodesUI();
  updateStreamMetaLabel();

  // Auto-resume from saved timestamp if valid!
  const startAt = savedResume >= 10 && (!cinema.durationSec || savedResume < cinema.durationSec - 20) ? savedResume : 0;
  if (startAt > 0) {
    showToast(`⏯ ${formatTime(startAt)} থেকে আবার শুরু হয়েছে`, 3200);
  }
  startCinemaTorrentStatsIfNeeded(videoUrl);
  startCinemaStreamAt(startAt);
  resetHideControlsTimer();
}

function loadCinemaSubtitleTrack() {
  const video = el('cinemaVideo');
  if (video.textTracks) {
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = 'disabled';
    }
  }
  video.querySelectorAll('track').forEach((t) => t.remove());

  if (cinema.subtitleChoice === 'off') return;
  let subApiUrl = null;
  if (cinema.subtitleChoice === 'external' && cinema.externalSubUrl) {
    subApiUrl = `/api/media/subtitle?external=${encodeURIComponent(cinema.externalSubUrl)}&start=${Math.floor(cinema.offsetSec)}&_t=${Date.now()}`;
  } else if (cinema.subtitleChoice.startsWith('stream:')) {
    const streamIdx = cinema.subtitleChoice.split(':')[1];
    subApiUrl = `/api/media/subtitle?url=${encodeURIComponent(cinema.videoUrl)}&stream=${streamIdx}&start=${Math.floor(cinema.offsetSec)}&_t=${Date.now()}`;
  }

  if (subApiUrl) {
    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.label = 'Subtitle';
    track.srclang = 'en';
    track.src = subApiUrl;
    track.default = true;
    const activate = () => {
      try {
        if (track.track) track.track.mode = 'showing';
      } catch {}
    };
    track.addEventListener('load', activate);
    video.appendChild(track);
    activate();
    setTimeout(activate, 350);
    setTimeout(activate, 1200);
  }
}

function startCinemaStreamAt(targetSec) {
  const video = el('cinemaVideo');
  const loader = el('cinemaLoader');
  loader.style.display = 'flex';
  el('cinemaLoaderText').textContent = targetSec > 0 ? `${formatTime(targetSec)}-এ যাওয়া হচ্ছে...` : 'ভিডিও স্ট্রিম প্রস্তুত হচ্ছে...';

  if (cinema.directPlay && cinema.audioIndex === 0 && cinema.quality === 'auto') {
    cinema.offsetSec = 0;
    const directSrc = cinema.videoUrl.startsWith('local://')
      ? `/api/media/local-file?url=${encodeURIComponent(cinema.videoUrl)}`
      : cinema.videoUrl;
    if (video.src !== new URL(directSrc, window.location.origin).href) {
      video.src = directSrc;
    }
    if (targetSec > 0) {
      video.currentTime = targetSec;
    }
  } else {
    cinema.offsetSec = Math.max(0, Math.floor(targetSec));
    const streamUrl = `/api/media/stream?url=${encodeURIComponent(cinema.videoUrl)}&start=${cinema.offsetSec}&audio=${cinema.audioIndex}&quality=${cinema.quality}&_t=${Date.now()}`;
    video.src = streamUrl;
  }

  video.playbackRate = cinema.speed || 1;
  loadCinemaSubtitleTrack();
  video.play().catch(() => {});
  updateCinemaTimeUI();
}

function getCurrentPlaybackSec() {
  const video = el('cinemaVideo');
  return cinema.directPlay ? (video.currentTime || 0) : cinema.offsetSec + (video.currentTime || 0);
}

function updateCinemaTimeUI() {
  const video = el('cinemaVideo');
  const dur = cinema.durationSec || (isFinite(video.duration) ? video.duration : 0);
  const cur = getCurrentPlaybackSec();

  const remaining = dur > 0 ? Math.max(0, dur - cur) : cur;
  el('timeRemaining').textContent = formatTime(remaining);

  if (!cinema.isSeeking && dur > 0) {
    const bar = el('seekBar');
    bar.max = Math.floor(dur);
    bar.value = Math.min(Math.floor(dur), Math.floor(cur));
    const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
    el('nfSeekFill').style.width = `${pct}%`;
  }
  const bufEl = el('nfSeekBuffered');
  if (bufEl && dur > 0 && video.buffered && video.buffered.length > 0) {
    const localCur = video.currentTime || 0;
    let bufEndLocal = 0;
    for (let i = 0; i < video.buffered.length; i++) {
      const s = video.buffered.start(i);
      const e = video.buffered.end(i);
      if (localCur >= s - 1 && localCur <= e + 1) {
        bufEndLocal = e;
        break;
      }
      if (e > bufEndLocal) bufEndLocal = e;
    }
    const bufTotal = cinema.directPlay ? bufEndLocal : cinema.offsetSec + bufEndLocal;
    const bufPct = Math.min(100, Math.max(0, (bufTotal / dur) * 100));
    bufEl.style.width = `${bufPct}%`;
  } else if (bufEl) {
    bufEl.style.width = '0%';
  }
  el('playPauseBtn').innerHTML = video.paused ? SVG_PLAY : SVG_PAUSE;
  el('cinemaCenterPlay').style.display = video.paused && el('cinemaLoader').style.display === 'none' ? 'grid' : 'none';
}

function closeCinemaPlayer() {
  stopCinemaTorrentStats();
  cancelAutoNextCountdown();
  saveResumePosition(true);
  cinema.active = false;
  clearTimeout(cinema.hideTimer);
  closeAllPopovers();
  const video = el('cinemaVideo');
  video.pause();
  video.removeAttribute('src');
  video.load();
  el('cinemaOverlay').style.display = 'none';
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}

// --- Play Action ---
async function playItem(item, modeOverride) {
  showToast(`▶ চালু হচ্ছে: ${item.name || item.title}...`);
  try {
    const res = await api('/api/play', {
      method: 'POST',
      body: JSON.stringify({
        url: item.url,
        title: item.name || item.title,
        poster: item.poster || null,
        categoryName: item.categoryName || '',
        mode: modeOverride || null,
      }),
    });

    if (res.action === 'browse') {
      showToast('📂 ভেতরে একাধিক ফোল্ডার/এপিসোড আছে, খোলা হচ্ছে...');
      browseFolder(item.url, item.name || item.title, true);
      return;
    }

    if (res.action === 'inapp') {
      openCinemaPlayer({
        videoUrl: res.videoUrl,
        title: item.name || item.title || res.videoName,
        subtitleUrl: res.subtitleUrl,
        episodes: res.episodes || [],
        poster: item.poster || null,
        probe: res.probe,
      });
    } else if (res.action === 'launched') {
      showToast(`✅ ${res.playerName}-এ চালু হয়েছে!`);
    }

    const info = await api('/api/info');
    state.userData = info.userData;
    updateCounts();
  } catch (err) {
    showToast(`❌ ${err.message}`, 4500);
  }
}

async function toggleFavorite(item, btnEl) {
  try {
    const res = await api('/api/favorites/toggle', {
      method: 'POST',
      body: JSON.stringify({
        name: item.name || item.title,
        url: item.url,
        poster: item.poster || null,
        categoryName: item.categoryName || '',
        type: item.type || 'movie',
      }),
    });
    state.userData.favorites = res.favorites;
    updateCounts();
    if (btnEl) {
      btnEl.classList.toggle('active', res.isFavorite);
      btnEl.textContent = res.isFavorite ? '❤️' : '🤍';
    }
    showToast(res.isFavorite ? '❤️ পছন্দের তালিকায় যুক্ত হয়েছে' : 'তালিকা থেকে সরানো হয়েছে');
    if (state.currentView === 'favorites') renderFavoritesView();
  } catch (err) {
    showToast(`❌ ${err.message}`);
  }
}

function createMediaCard(item) {
  const card = document.createElement('div');
  card.className = 'card';

  const favActive = isFavorite(item.url);
  const downloaded = isItemDownloaded(item.name, item.url);
  const isEn = (state.userData.settings?.language || 'bn') === 'en';
  const showServerTag = state.activeServerId === 'all' && state.servers.filter((s) => s.enabled !== false).length > 1;
  const srvLabel = item.serverName || 'DhakaFlix';
  const badgeText = showServerTag
    ? `🖥️ ${srvLabel}`
    : (item.group === 'series' ? '📺 সিরিজ' : '🎬 মুভি');
  const rawMeta = item.categoryName || item.subGroup || item.modified || '';
  const subText = showServerTag && rawMeta && !rawMeta.includes(srvLabel)
    ? `${srvLabel} • ${rawMeta}`
    : (rawMeta || srvLabel);

  card.innerHTML = `
    <div class="poster-wrap">
      ${item.poster
        ? `<img src="${escapeHtml(item.poster)}" loading="lazy" decoding="async" alt="${escapeHtml(item.name)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
           <div class="poster-fallback" style="display:none;">${item.group === 'series' ? '📺' : '🎬'}</div>`
        : `<div class="poster-fallback">${item.group === 'series' ? '📺' : '🎬'}</div>`
      }
      <div class="card-badge">${badgeText}</div>
      ${downloaded ? `<div class="downloaded-badge">${isEn ? '✓ Downloaded' : '✓ ডাউনলোডেড'}</div>` : ''}
      <button class="fav-btn ${favActive ? 'active' : ''}" title="পছন্দের তালিকা">${favActive ? '❤️' : '🤍'}</button>
      <div class="card-overlay">
        <button class="btn btn-primary btn-sm full-width play-now-btn">${downloaded ? (isEn ? '▶ Play Offline' : '▶ অফলাইনে দেখুন') : t('playNow')}</button>
        ${downloaded ? '' : `<button class="btn btn-ghost btn-sm full-width fast-dl-btn">${t('fastDlPlay')}</button>`}
        <button class="btn btn-ghost btn-sm full-width open-folder-btn">${t('openFolder')}</button>
      </div>
    </div>
    <div class="card-body">
      <div class="card-title" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
      <div class="card-meta"><span>${escapeHtml(subText)}</span></div>
    </div>
  `;

  const favBtn = card.querySelector('.fav-btn');
  favBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleFavorite(item, favBtn); });
  card.querySelector('.play-now-btn').addEventListener('click', (e) => { e.stopPropagation(); playItem(item); });
  card.querySelector('.fast-dl-btn')?.addEventListener('click', (e) => { e.stopPropagation(); startFastDownloadAndPlay(item); });
  card.querySelector('.open-folder-btn').addEventListener('click', (e) => { e.stopPropagation(); browseFolder(item.url, item.name, true); });

  card.addEventListener('click', () => {
    if (item.group === 'series' || item.type === 'series') openSeriesDetailPage(item.url, item.name);
    else playItem(item);
  });

  return card;
}

// --- Trending Hero Carousel ---
const HERO_CAT_LABELS = {
  english: '🔥 ট্রেন্ডিং • English Movie',
  hindi: '🇮🇳 ট্রেন্ডিং • Hindi Movie',
  series: '📺 ট্রেন্ডিং • TV Series',
  anime: '🎌 ট্রেন্ডিং • Anime',
};

function getFilteredHeroSlides() {
  if (state.heroFilter === 'all') return state.trendingHeroItems;
  return state.trendingHeroItems.filter((i) => i.heroCategory === state.heroFilter);
}

function renderHeroInto(container) {
  clearInterval(state.heroTimer);
  const slides = getFilteredHeroSlides();
  if (slides.length === 0) {
    container.innerHTML = `
      <div class="trending-hero" style="display:grid; place-items:center;">
        <div class="muted">🔥 গুগল ও ইন্টারনেট থেকে ট্রেন্ডিং English, Hindi, TV Series ও Anime ম্যাচ করা হচ্ছে...</div>
      </div>
    `;
    return;
  }

  if (state.heroIndex >= slides.length) state.heroIndex = 0;
  const item = slides[state.heroIndex];
  const favActive = isFavorite(item.url);

  container.innerHTML = `
    <div class="trending-hero" id="trendingHeroBox">
      ${item.backdrop ? `<img class="trending-hero-bg" src="${escapeHtml(item.backdrop)}" alt="${escapeHtml(item.title)}" onerror="this.style.display='none';" />` : ''}
      <div class="trending-hero-vignette"></div>

      <div class="trending-hero-tabs">
        <button class="hero-tab ${state.heroFilter === 'all' ? 'active' : ''}" data-hf="all">সব</button>
        <button class="hero-tab ${state.heroFilter === 'english' ? 'active' : ''}" data-hf="english">English</button>
        <button class="hero-tab ${state.heroFilter === 'hindi' ? 'active' : ''}" data-hf="hindi">Hindi</button>
        <button class="hero-tab ${state.heroFilter === 'series' ? 'active' : ''}" data-hf="series">TV Series</button>
        <button class="hero-tab ${state.heroFilter === 'anime' ? 'active' : ''}" data-hf="anime">Anime</button>
        <button class="hero-tab" id="heroRefreshBtn" title="ট্রেন্ডিং রিফ্রেশ করুন">↻</button>
      </div>

      <div class="trending-hero-content">
        <div class="hero-badges">
          <span class="hero-pill">${HERO_CAT_LABELS[item.heroCategory] || '🔥 ট্রেন্ডিং'}</span>
          ${item.rating ? `<span class="hero-rating">⭐ IMDb ${escapeHtml(item.rating)}</span>` : ''}
          <span class="hero-server-pill">✓ ${escapeHtml(item.serverName || 'FTP')} সার্ভারে আছে</span>
        </div>
        <div class="hero-title">${escapeHtml(item.title)}</div>
        <div class="hero-meta-line">
          ${item.year ? `<span>${escapeHtml(item.year)}</span>` : ''}
          ${item.genres?.length ? `<span>• ${escapeHtml(item.genres.join(', '))}</span>` : ''}
          ${item.categoryName ? `<span>• ${escapeHtml(item.categoryName)}</span>` : ''}
        </div>
        ${item.description ? `<div class="hero-desc">${escapeHtml(item.description)}</div>` : ''}
        <div class="hero-actions">
          <button class="btn btn-primary" id="heroPlayBtn">▶ এখনই দেখুন</button>
          <button class="btn btn-ghost" id="heroBrowseBtn">📂 ${item.group === 'series' ? 'এপিসোড দেখুন' : 'ফোল্ডার দেখুন'}</button>
          <button class="btn btn-ghost" id="heroFavBtn">${favActive ? '❤️ পছন্দে আছে' : '🤍 পছন্দে রাখুন'}</button>
        </div>
      </div>

      ${slides.length > 1 ? `
        <button class="hero-nav-arrow hero-nav-prev" id="heroPrevBtn">‹</button>
        <button class="hero-nav-arrow hero-nav-next" id="heroNextBtn">›</button>
        <div class="hero-filmstrip">
          ${slides.slice(0, 10).map((s, idx) => `
            <button class="filmstrip-card ${idx === state.heroIndex ? 'active' : ''}" data-dot="${idx}" title="${escapeHtml(s.title)}">
              <img src="${escapeHtml(s.poster || s.backdrop || '')}" alt="${escapeHtml(s.title)}" loading="lazy" onerror="this.style.display='none';" />
            </button>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;

  container.querySelectorAll('[data-hf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.heroFilter = btn.dataset.hf;
      state.heroIndex = 0;
      renderHeroInto(container);
    });
  });

  container.querySelector('#heroRefreshBtn')?.addEventListener('click', () => loadTrendingHero(container, true));

  container.querySelector('#heroPlayBtn')?.addEventListener('click', () => {
    if (item.group === 'series') openSeriesDetailPage(item.url, item.title);
    else playItem({ name: item.title, url: item.url, poster: item.poster, categoryName: item.categoryName });
  });

  container.querySelector('#heroBrowseBtn')?.addEventListener('click', () => {
    if (item.group === 'series') openSeriesDetailPage(item.url, item.title);
    else browseFolder(item.url, item.title, true);
  });

  container.querySelector('#heroFavBtn')?.addEventListener('click', () => {
    toggleFavorite({ name: item.title, url: item.url, poster: item.poster, categoryName: item.categoryName, type: item.group === 'series' ? 'series' : 'movie' });
    setTimeout(() => renderHeroInto(container), 150);
  });

  container.querySelector('#heroPrevBtn')?.addEventListener('click', () => {
    state.heroIndex = (state.heroIndex - 1 + slides.length) % slides.length;
    renderHeroInto(container);
  });

  container.querySelector('#heroNextBtn')?.addEventListener('click', () => {
    state.heroIndex = (state.heroIndex + 1) % slides.length;
    renderHeroInto(container);
  });

  container.querySelectorAll('[data-dot]').forEach((d) => {
    d.addEventListener('click', () => {
      state.heroIndex = parseInt(d.dataset.dot, 10) || 0;
      renderHeroInto(container);
    });
  });

  // Auto-advance every 7 seconds (pause on hover)
  const box = container.querySelector('#trendingHeroBox');
  let paused = false;
  box?.addEventListener('mouseenter', () => { paused = true; });
  box?.addEventListener('mouseleave', () => { paused = false; });

  if (slides.length > 1) {
    state.heroTimer = setInterval(() => {
      if (paused || state.currentView !== 'home' || cinema.active) return;
      state.heroIndex = (state.heroIndex + 1) % slides.length;
      renderHeroInto(container);
    }, 7000);
  }
}

async function loadTrendingHero(container, forceRefresh = false) {
  renderHeroInto(container);
  try {
    const res = await api(`/api/trending-hero?server=${encodeURIComponent(state.activeServerId)}${forceRefresh ? '&refresh=1' : ''}`);
    state.trendingHeroItems = res.items || [];
    state.heroIndex = 0;
    if (state.currentView === 'home') {
      if (state.trendingHeroItems.length === 0) {
        container.innerHTML = '';
      } else {
        renderHeroInto(container);
      }
    }
  } catch {
    container.innerHTML = '';
  }
}

// --- Views ---
async function renderHomeView() {
  state.currentView = 'home';
  setActiveNav('[data-view="home"]');
  const activeSrv = state.activeServerId === 'all' ? null : state.servers.find((s) => s.id === state.activeServerId);
  el('viewTitle').textContent = activeSrv ? `🖥️ ${activeSrv.name}` : t('homeTitle');
  el('breadcrumbs').innerHTML = '';
  el('refreshBtn').style.display = 'none';

  const area = el('contentArea');
  area.innerHTML = '';

  // Trending Hero Section right at the top (scoped to activeServerId!)
  const heroMount = document.createElement('div');
  heroMount.id = 'heroMount';
  area.appendChild(heroMount);
  loadTrendingHero(heroMount, false);

  if (!state.indexInfo.totalItems) {
    const banner = document.createElement('div');
    banner.className = 'hero-banner';
    banner.innerHTML = `
      <div>
        <h2>FTPFlix ডেস্কটপ অ্যাপ রেডি!</h2>
        <p>যেকোনো মুভি বা টিভি সিরিজে ক্লিক করলেই এই সফটওয়্যারের ভেতরেই ইনস্ট্যান্ট চালু হয়ে যাবে! আর <strong>"লাইব্রেরি সিঙ্ক করুন"</strong> ক্লিক করলে সব মুভি ও সিরিজের নাম লোকালি সেভ হয়ে যাবে—তখন মুহূর্তেই সার্চ করতে পারবেন।</p>
      </div>
      <button class="btn btn-primary" id="heroSyncBtn">🔄 সব মুভি সিঙ্ক করুন</button>
    `;
    area.appendChild(banner);
    banner.querySelector('#heroSyncBtn').addEventListener('click', triggerSync);
  }

  // Recently watched (filtered to selected server when specific server is active!)
  const filteredHistory = activeSrv
    ? state.userData.history.filter((h) => {
        try {
          const srvHost = new URL(activeSrv.url).hostname.split('.').slice(0, 3).join('.');
          return (h.url || '').includes(srvHost) || (h.videoUrl || '').includes(srvHost);
        } catch { return true; }
      })
    : state.userData.history;

  if (filteredHistory.length > 0) {
    const hTitle = document.createElement('div');
    hTitle.className = 'section-title';
    hTitle.innerHTML = `<span>${t('recentlyWatched')}</span>`;
    area.appendChild(hTitle);

    const hGrid = document.createElement('div');
    hGrid.className = 'media-grid';
    filteredHistory.slice(0, 6).forEach((h) => {
      hGrid.appendChild(createMediaCard({
        name: h.title,
        url: h.videoUrl || h.url,
        poster: h.poster,
        categoryName: h.categoryName || 'সম্প্রতি দেখা',
      }));
    });
    area.appendChild(hGrid);
  }

  const data = state.indexInfo.totalItems > 0 ? await api(`/api/home-shelves?server=${state.activeServerId}`) : { shelves: [] };
  const shelves = data.shelves || [];

  if (shelves.length > 0) {
    el('resultStats').textContent = activeSrv ? activeSrv.name : `${state.indexInfo.totalItems} টি`;
    const isEn = (state.userData.settings?.language || 'bn') === 'en';

    shelves.forEach((shelf) => {
      if (!shelf.pills || shelf.pills.length === 0) return;
      let activePillIdx = 0;

      const sec = document.createElement('div');
      sec.className = 'shelf-section';

      const header = document.createElement('div');
      header.className = 'shelf-header';

      const left = document.createElement('div');
      left.className = 'shelf-header-left';

      const titleEl = document.createElement('div');
      titleEl.className = 'shelf-title';
      titleEl.textContent = isEn ? shelf.titleEn : shelf.titleBn;
      left.appendChild(titleEl);

      const pillsWrap = document.createElement('div');
      pillsWrap.className = 'shelf-pills';
      left.appendChild(pillsWrap);

      const moreBtn = document.createElement('button');
      moreBtn.className = 'shelf-more-btn';
      moreBtn.textContent = isEn ? 'More ›' : 'আরও দেখুন ›';
      moreBtn.addEventListener('click', () => {
        el('groupFilter').value = shelf.group || 'all';
        el('searchInput').value = '';
        const firstItem = shelf.pills[activePillIdx]?.items?.[0];
        const matchedCat = state.categories.find((c) => c.id === firstItem?.categoryId);
        if (matchedCat) openCategory(matchedCat);
      });

      header.appendChild(left);
      header.appendChild(moreBtn);
      sec.appendChild(header);

      const railWrap = document.createElement('div');
      railWrap.className = 'shelf-rail-wrap';

      const rail = document.createElement('div');
      rail.className = 'shelf-rail';

      const leftArrow = document.createElement('button');
      leftArrow.className = 'shelf-arrow shelf-arrow-left';
      leftArrow.textContent = '‹';
      leftArrow.addEventListener('click', () => { rail.scrollBy({ left: -640, behavior: 'smooth' }); });

      const rightArrow = document.createElement('button');
      rightArrow.className = 'shelf-arrow shelf-arrow-right';
      rightArrow.textContent = '›';
      rightArrow.addEventListener('click', () => { rail.scrollBy({ left: 640, behavior: 'smooth' }); });

      railWrap.appendChild(leftArrow);
      railWrap.appendChild(rail);
      railWrap.appendChild(rightArrow);
      sec.appendChild(railWrap);

      function renderShelfItems() {
        rail.innerHTML = '';
        const items = shelf.pills[activePillIdx]?.items || [];
        items.forEach((item) => rail.appendChild(createMediaCard(item)));
        rail.scrollLeft = 0;
      }

      shelf.pills.forEach((pill, idx) => {
        const pBtn = document.createElement('button');
        pBtn.className = `shelf-pill ${idx === 0 ? 'active' : ''}`;
        pBtn.textContent = pill.label;
        pBtn.addEventListener('click', () => {
          activePillIdx = idx;
          pillsWrap.querySelectorAll('.shelf-pill').forEach((b, i) => b.classList.toggle('active', i === idx));
          renderShelfItems();
        });
        pillsWrap.appendChild(pBtn);
      });

      renderShelfItems();
      area.appendChild(sec);
    });
  } else {
    const visibleCats = activeSrv
      ? state.categories.filter((c) => c.serverId === activeSrv.id)
      : state.categories;
    el('resultStats').textContent = `${visibleCats.length} টি ক্যাটাগরি`;

    if (activeSrv) {
      const syncHint = document.createElement('div');
      syncHint.className = 'hero-banner';
      syncHint.innerHTML = `
        <div>
          <h2>🖥️ ${escapeHtml(activeSrv.name)}</h2>
          <p>এই সার্ভারের সব মুভি হোম ও সার্চে দেখতে একবার সিঙ্ক করুন, অথবা নিচের ফোল্ডারগুলো সরাসরি ব্রাউজ করুন।</p>
        </div>
        <button class="btn btn-primary" id="srvSyncBtn">🔄 এই সার্ভার সিঙ্ক করুন</button>
      `;
      area.appendChild(syncHint);
      syncHint.querySelector('#srvSyncBtn').addEventListener('click', triggerSync);
    }

    const sTitle = document.createElement('div');
    sTitle.className = 'section-title';
    sTitle.innerHTML = `<span>${t('browseCats')}</span>`;
    area.appendChild(sTitle);

    const grid = document.createElement('div');
    grid.className = 'folder-grid';
    visibleCats.forEach((cat) => {
      const card = document.createElement('div');
      card.className = 'folder-card';
      card.innerHTML = `
        <div class="folder-icon">${cat.group === 'movies' ? '🎬' : '📺'}</div>
        <div class="folder-info">
          <div class="folder-name">${escapeHtml(cat.name)}</div>
          <div class="folder-meta">${escapeHtml(cat.serverName || '')} • ${cat.group === 'movies' ? 'মুভি' : 'টিভি সিরিজ'}</div>
        </div>
      `;
      card.addEventListener('click', () => openCategory(cat));
      grid.appendChild(card);
    });
    area.appendChild(grid);
  }
}

function renderFavoritesView() {
  state.currentView = 'favorites';
  setActiveNav('[data-view="favorites"]');
  el('viewTitle').textContent = '❤️ পছন্দের তালিকা';
  el('breadcrumbs').innerHTML = '';
  el('refreshBtn').style.display = 'none';
  el('resultStats').textContent = `${state.userData.favorites.length} টি`;

  const area = el('contentArea');
  area.innerHTML = '';
  if (state.userData.favorites.length === 0) {
    area.innerHTML = `<div class="empty-state"><div class="big-icon">❤️</div><div>এখনো কোনো মুভি বা সিরিজ পছন্দের তালিকায় যুক্ত করেননি।</div></div>`;
    return;
  }
  const grid = document.createElement('div');
  grid.className = 'media-grid';
  state.userData.favorites.forEach((item) => grid.appendChild(createMediaCard(item)));
  area.appendChild(grid);
}

function renderHistoryView() {
  state.currentView = 'history';
  setActiveNav('[data-view="history"]');
  el('viewTitle').textContent = '🕒 সম্প্রতি দেখা';
  el('breadcrumbs').innerHTML = '';
  el('refreshBtn').style.display = 'none';
  el('resultStats').textContent = `${state.userData.history.length} টি`;

  const area = el('contentArea');
  area.innerHTML = '';
  if (state.userData.history.length === 0) {
    area.innerHTML = `<div class="empty-state"><div class="big-icon">🕒</div><div>এখনো কোনো ভিডিও দেখেননি।</div></div>`;
    return;
  }

  const clearBtn = document.createElement('button');
  clearBtn.className = 'btn btn-ghost btn-sm';
  clearBtn.textContent = '🗑️ হিস্টোরি মুছুন';
  clearBtn.style.marginBottom = '14px';
  clearBtn.addEventListener('click', async () => {
    await api('/api/history/clear', { method: 'POST' });
    state.userData.history = [];
    updateCounts();
    renderHistoryView();
  });
  area.appendChild(clearBtn);

  const grid = document.createElement('div');
  grid.className = 'media-grid';
  state.userData.history.forEach((h) => {
    grid.appendChild(createMediaCard({
      name: h.title,
      url: h.videoUrl || h.url,
      poster: h.poster,
      categoryName: h.categoryName || '',
    }));
  });
  area.appendChild(grid);
}

function openCategory(cat) {
  state.currentCategory = cat;
  state.breadcrumbs = [{ name: cat.name, url: cat.url }];
  setActiveNav(`[data-cat-id="${cat.id}"]`);
  browseFolder(cat.url, cat.name, false);
}

function renderBreadcrumbs() {
  const bc = el('breadcrumbs');
  bc.innerHTML = '';
  state.breadcrumbs.forEach((crumb, idx) => {
    if (idx > 0) {
      const sep = document.createElement('span');
      sep.textContent = '›';
      bc.appendChild(sep);
    }
    const btn = document.createElement('button');
    btn.className = 'crumb-btn';
    btn.textContent = crumb.name;
    btn.addEventListener('click', () => {
      state.breadcrumbs = state.breadcrumbs.slice(0, idx + 1);
      browseFolder(crumb.url, crumb.name, false);
    });
    bc.appendChild(btn);
  });
}

function looksLikeTitleFolder(name) {
  if (/^\(\d{4}\)/.test(name)) return false;
  if (/^\d{4}$/.test(name)) return false;
  if (/TV\s*Series\s*[★♥♦♠•]/i.test(name)) return false;
  if (/^[A-Z0-9]\s*[-–—]\s*[A-Z0-9]$/i.test(name)) return false;
  if (/^Season\s*\d+/i.test(name)) return false;
  return true;
}

// --- Crunchyroll-Style TV Series / Anime Detail Page (Direct Season Picker + Episode Cards) ---
async function openSeriesDetailPage(url, title) {
  state.currentView = 'series';
  state.currentBrowseUrl = url;
  const existingIdx = state.breadcrumbs.findIndex((b) => b.url === url);
  if (existingIdx >= 0) state.breadcrumbs = state.breadcrumbs.slice(0, existingIdx + 1);
  else state.breadcrumbs.push({ name: title, url });

  el('viewTitle').textContent = title || 'TV Series';
  el('refreshBtn').style.display = 'none';
  renderBreadcrumbs();

  const area = el('contentArea');
  area.innerHTML = `<div class="empty-state"><div class="big-icon">⏳</div><div>সিরিজের সব সিজন ও এপিসোড লোড হচ্ছে...</div></div>`;

  try {
    const details = await api(`/api/series/details?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title || '')}`);
    const seasons = details.seasons || [];
    let currentEpisodes = details.episodes || [];
    let reverseOrder = false;

    el('viewTitle').textContent = details.title || title;
    el('resultStats').textContent = `${seasons.length} Season • ${currentEpisodes.length} Episodes`;

    const favActive = isFavorite(url);

    area.innerHTML = `
      <div class="cr-hero">
        ${details.backdrop ? `<img class="cr-hero-bg" src="${escapeHtml(details.backdrop)}" alt="${escapeHtml(details.title)}" onerror="this.style.display='none';" />` : ''}
        <div class="cr-hero-scrim"></div>
        <div class="cr-hero-body">
          <div class="cr-title">${escapeHtml(details.title)}</div>
          <div class="cr-meta-row">
            ${details.rating ? `<span class="cr-rating">⭐ IMDb ${escapeHtml(details.rating)}</span>` : ''}
            ${details.year ? `<span>• ${escapeHtml(details.year)}</span>` : ''}
            ${details.genres?.length ? `<span>• ${escapeHtml(details.genres.join(', '))}</span>` : ''}
            <span>• ${seasons.length} Season${seasons.length > 1 ? 's' : ''}</span>
          </div>
          <div class="cr-actions">
            <button class="btn btn-primary cr-play-btn" id="crWatchFirstBtn">▶ Watch E1</button>
            <button class="btn btn-ghost" id="crFavBtn">${favActive ? '❤️ পছন্দে আছে' : '🤍 পছন্দে রাখুন'}</button>
            <button class="btn btn-ghost" id="crRawFolderBtn">📂 Raw Folder</button>
          </div>
          ${details.description ? `<div class="cr-desc">${escapeHtml(details.description)}</div>` : ''}
        </div>
      </div>

      <div class="cr-season-bar">
        <div style="display:flex; align-items:center; gap:12px;">
          <select id="crSeasonSelect" class="cr-season-select">
            ${seasons.map((s, idx) => `<option value="${idx}">${escapeHtml(s.name)}</option>`).join('')}
          </select>
          <span id="crEpCountText" class="muted">${currentEpisodes.length} Episodes</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button class="btn btn-primary btn-sm" id="crDownloadSeasonBtn">⬇️ Download Season</button>
          <button class="btn btn-ghost btn-sm" id="crOrderBtn">⇅ Oldest First</button>
        </div>
      </div>

      <div id="crEpGrid" class="cr-ep-grid"></div>
    `;

    function renderEpGrid() {
      const grid = el('crEpGrid');
      grid.innerHTML = '';
      el('crEpCountText').textContent = `${currentEpisodes.length} Episodes`;
      el('resultStats').textContent = `${seasons.length} Season • ${currentEpisodes.length} Episodes`;
      const dlSeasonBtn = el('crDownloadSeasonBtn');
      if (dlSeasonBtn) {
        const curSeasonName = seasons[activeSeasonIdx]?.name || 'Season';
        dlSeasonBtn.textContent = `⬇️ Download ${curSeasonName} (${currentEpisodes.length})`;
        dlSeasonBtn.onclick = async () => {
          if (currentEpisodes.length === 0) return;
          dlSeasonBtn.disabled = true;
          let queued = 0;
          const total = currentEpisodes.length;
          for (let i = 0; i < total; i++) {
            const ep = currentEpisodes[i];
            if (isItemDownloaded(ep.name, ep.url)) continue;
            const epTitle = ep.name.replace(/\.[^.]+$/, '').replace(/\./g, ' ');
            try {
              await api('/api/downloads/start', {
                method: 'POST',
                body: JSON.stringify({ url: ep.url, title: epTitle, quality: 'copy', autoPlay: false }),
              });
              queued++;
            } catch {}
          }
          dlSeasonBtn.disabled = false;
          if (queued > 0) {
            pollDownloads();
            showToast(`⬇️ ${queued} টি এপিসোড ডাউনলোড শুরু হয়েছে (${curSeasonName})!`, 4000);
          } else {
            showToast('✅ এই সিজনের সব এপিসোড ইতিমধ্যেই ডাউনলোড করা আছে!', 3000);
          }
        };
      }

      if (currentEpisodes.length === 0) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="big-icon">📭</div><div>এই সিজনে কোনো ভিডিও ফাইল পাওয়া যায়নি।</div></div>`;
        return;
      }

      // Update main Watch button to resume last watched episode if found in resumeMap
      const resumeEp = currentEpisodes.find((ep) => state.userData.resumeMap?.[ep.url]);
      const mainBtn = el('crWatchFirstBtn');
      if (resumeEp) {
        const epNum = currentEpisodes.indexOf(resumeEp) + 1;
        mainBtn.textContent = `▶ Continue Watching E${epNum}`;
        mainBtn.onclick = () => playItem({ name: resumeEp.name, url: resumeEp.url, poster: details.poster, categoryName: details.title });
      } else {
        mainBtn.textContent = `▶ Start Watching E1`;
        mainBtn.onclick = () => playItem({ name: currentEpisodes[0].name, url: currentEpisodes[0].url, poster: details.poster, categoryName: details.title });
      }

      const listToShow = reverseOrder ? [...currentEpisodes].reverse() : currentEpisodes;
      listToShow.forEach((ep) => {
        const realIdx = currentEpisodes.indexOf(ep) + 1;
        const cleanTitle = ep.name.replace(/\.[^.]+$/, '').replace(/\./g, ' ');
        const epMatch = ep.name.match(/S\d+E\d+/i) || ep.name.match(/E\d{1,3}/i);
        const badgeLabel = epMatch ? epMatch[0].toUpperCase() : `E${String(realIdx).padStart(2, '0')}`;

        const epDownloaded = isItemDownloaded(ep.name, ep.url);
        const card = document.createElement('div');
        card.className = 'cr-ep-card';
        card.innerHTML = `
          <div class="cr-ep-thumb-wrap">
            ${details.backdrop ? `<img src="${escapeHtml(details.backdrop)}" loading="lazy" decoding="async" alt="" onerror="this.style.display='none';" />` : ''}
            <div class="cr-ep-badge">${escapeHtml(badgeLabel)}${epDownloaded ? ' • ✓' : ''}</div>
            <div class="cr-ep-play-badge">▶</div>
          </div>
          <div class="cr-ep-body">
            <div class="cr-ep-title" title="${escapeHtml(cleanTitle)}">${realIdx}. ${escapeHtml(cleanTitle)}</div>
            <div class="cr-ep-footer">
              <span class="cr-ep-size">${escapeHtml(ep.size || '')}</span>
              <div class="cr-ep-mini-actions">
                <button class="cr-mini-ico cr-dl-btn" title="ফাস্ট ডাউনলোড ও প্লে">⚡</button>
                <button class="cr-mini-ico cr-pot-btn" title="PotPlayer-এ খুলুন">↗</button>
              </div>
            </div>
          </div>
        `;
        const payload = { name: ep.name, url: ep.url, poster: details.poster, categoryName: details.title };
        card.addEventListener('click', () => playItem(payload, 'inapp'));
        card.querySelector('.cr-dl-btn').addEventListener('click', (e) => { e.stopPropagation(); startFastDownloadAndPlay(payload); });
        card.querySelector('.cr-pot-btn').addEventListener('click', (e) => { e.stopPropagation(); playItem(payload, 'external'); });
        grid.appendChild(card);
      });
    }

    el('crSeasonSelect').addEventListener('change', async (e) => {
      const idx = parseInt(e.target.value, 10) || 0;
      const season = seasons[idx];
      if (!season) return;
      el('crEpGrid').innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="big-icon">⏳</div><div>${escapeHtml(season.name)} লোড হচ্ছে...</div></div>`;
      const res = await api(`/api/browse?url=${encodeURIComponent(season.url)}`);
      currentEpisodes = (res.entries || [])
        .filter((en) => en.kind === 'video')
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      renderEpGrid();
    });

    el('crOrderBtn').addEventListener('click', () => {
      reverseOrder = !reverseOrder;
      el('crOrderBtn').textContent = reverseOrder ? '⇅ Newest First' : '⇅ Oldest First';
      renderEpGrid();
    });

    el('crFavBtn').addEventListener('click', () => {
      toggleFavorite({ name: details.title, url, poster: details.poster, categoryName: 'TV Series', type: 'series' });
      const active = !isFavorite(url);
      el('crFavBtn').textContent = active ? '❤️ পছন্দে আছে' : '🤍 পছন্দে রাখুন';
    });

    el('crRawFolderBtn').addEventListener('click', () => browseFolder(url, title, false));

    renderEpGrid();
  } catch (err) {
    // Fallback to normal folder view if details fail
    browseFolder(url, title, false);
  }
}

const FOLDER_GRADIENTS = [
  'linear-gradient(135deg, #1d3557, #0b132b)',
  'linear-gradient(135deg, #6b2d1b, #1f0d08)',
  'linear-gradient(135deg, #2d4739, #0e1c15)',
  'linear-gradient(135deg, #4a2545, #180c1c)',
  'linear-gradient(135deg, #5c4014, #1b1306)',
  'linear-gradient(135deg, #1e3a5f, #0d1b2a)',
  'linear-gradient(135deg, #611c35, #1e0911)',
  'linear-gradient(135deg, #264653, #0b161b)',
];

function getFolderVisual(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = ((hash << 5) - hash) + name.charCodeAt(i);
  const bg = FOLDER_GRADIENTS[Math.abs(hash) % FOLDER_GRADIENTS.length];
  const yr = name.match(/\b(19\d{2}|20\d{2})\b/);
  const az = name.match(/([A-Z0-9]\s*[—–-]\s*[A-Z0-9])/i);
  const big = yr ? yr[1] : (az ? az[1].replace(/\s+/g, ' ') : name.split(/\s+/).slice(0, 2).join(' ').slice(0, 14));
  const tag = /1080p/i.test(name) ? '1080p HD' : /720p/i.test(name) ? '720p' : /series|anime|tv/i.test(name) ? 'TV Series' : 'Collection';
  return { bg, big, tag };
}

function createFolderArtCard({ name, url, meta, collage = [], tryPoster = true, onClick }) {
  const vis = getFolderVisual(name);
  const card = document.createElement('div');
  card.className = 'folder-art-card';
  const collageHtml = collage.length > 0
    ? `<div class="folder-collage">${collage.map((p) => `<img src="${escapeHtml(p)}" loading="lazy" decoding="async" alt="" onerror="this.remove();" />`).join('')}</div><div class="folder-collage-scrim"></div>`
    : '';
  card.innerHTML = `
    <div class="folder-art-cover" style="background:${vis.bg};">
      ${collageHtml}
      ${tryPoster ? `<img class="folder-main-poster" src="${escapeHtml(url)}a_AL_.jpg" loading="lazy" decoding="async" alt="" onerror="this.remove();" />` : ''}
      <div class="folder-art-big">${escapeHtml(vis.big)}</div>
      <div class="folder-art-tag">${escapeHtml(vis.tag)}</div>
    </div>
    <div class="folder-art-body">
      <div class="folder-name" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
      <div class="folder-meta">${escapeHtml(meta || 'ফোল্ডার')}</div>
    </div>
  `;
  card.addEventListener('click', onClick);
  return card;
}

async function browseFolder(url, title, pushCrumb = true, refresh = false) {
  state.currentView = 'browse';
  state.currentBrowseUrl = url;
  if (pushCrumb) {
    const existingIdx = state.breadcrumbs.findIndex((b) => b.url === url);
    if (existingIdx >= 0) state.breadcrumbs = state.breadcrumbs.slice(0, existingIdx + 1);
    else state.breadcrumbs.push({ name: title, url });
  }

  el('viewTitle').textContent = title || 'ব্রাউজ';
  el('refreshBtn').style.display = 'inline-flex';
  renderBreadcrumbs();

  const area = el('contentArea');
  area.innerHTML = `<div class="empty-state"><div class="big-icon">⏳</div><div>সার্ভার থেকে তালিকা লোড হচ্ছে...</div></div>`;

  try {
    const data = await api(`/api/browse?url=${encodeURIComponent(url)}${refresh ? '&refresh=1' : ''}`);
    const entries = data.entries || [];
    const videos = entries.filter((e) => e.kind === 'video');
    const folders = entries.filter((e) => e.isDir);

    el('resultStats').textContent = `${folders.length} টি ফোল্ডার, ${videos.length} টি ভিডিও`;
    area.innerHTML = '';

    if (videos.length === 0 && folders.length === 0) {
      area.innerHTML = `<div class="empty-state"><div class="big-icon">📭</div><div>এই ফোল্ডারটি খালি।</div></div>`;
      return;
    }

    if (videos.length > 0) {
      const vTitle = document.createElement('div');
      vTitle.className = 'section-title';
      vTitle.innerHTML = `<span>🎬 ভিডিও ফাইল (ক্লিক করলেই অ্যাপের ভেতরে চালু হবে)</span>`;
      area.appendChild(vTitle);

      const list = document.createElement('div');
      list.className = 'video-list';
      videos.forEach((v) => {
        const row = document.createElement('div');
        row.className = 'video-row';
        row.innerHTML = `
          <div class="video-row-main">
            <span style="font-size:22px;">🎞️</span>
            <div>
              <div class="video-row-title">${escapeHtml(v.name)}</div>
              <div class="folder-meta">${escapeHtml(v.size || '')} ${v.modified ? '• ' + escapeHtml(v.modified) : ''}</div>
            </div>
          </div>
          <div class="video-row-actions">
            <button class="btn btn-primary btn-sm play-inapp-btn">▶ অ্যাপে দেখুন</button>
            <button class="btn btn-ghost btn-sm fast-dl-row-btn" title="৬-থ্রেডে দ্রুত ডাউনলোড করে জিরো বাফারিংয়ে প্লে করুন">⚡ ডাউনলোড ও প্লে</button>
            <button class="btn btn-ghost btn-sm play-ext-btn" title="PotPlayer/VLC-এ খুলুন">↗ PotPlayer</button>
          </div>
        `;
        const payload = {
          name: v.name,
          url: v.url,
          poster: data.poster || null,
          categoryName: state.currentCategory?.name || '',
        };
        row.querySelector('.video-row-main').addEventListener('click', () => playItem(payload));
        row.querySelector('.play-inapp-btn').addEventListener('click', () => playItem(payload, 'inapp'));
        row.querySelector('.fast-dl-row-btn').addEventListener('click', () => startFastDownloadAndPlay(payload));
        row.querySelector('.play-ext-btn').addEventListener('click', () => playItem(payload, 'external'));
        list.appendChild(row);
      });
      area.appendChild(list);
    }

    if (folders.length > 0) {
      const isTitleList = folders.filter((f) => looksLikeTitleFolder(f.name)).length > folders.length * 0.5;
      const sortMode = el('sortSelect').value;
      const sortedFolders = [...folders].sort((a, b) =>
        sortMode === 'recent'
          ? (b.modified || '').localeCompare(a.modified || '')
          : a.name.localeCompare(b.name)
      );

      if (isTitleList) {
        const grid = document.createElement('div');
        grid.className = 'media-grid';
        sortedFolders.forEach((f) => {
          grid.appendChild(createMediaCard({
            name: f.name,
            url: f.url,
            poster: `${f.url}a_AL_.jpg`,
            group: state.currentCategory?.group || 'movies',
            type: state.currentCategory?.group === 'series' ? 'series' : 'movie',
            categoryName: f.modified || state.currentCategory?.name || '',
          }));
        });
        area.appendChild(grid);
      } else {
        const grid = document.createElement('div');
        grid.className = 'folder-grid';
        const ordered = sortedFolders.sort((a, b) => b.name.localeCompare(a.name));
        ordered.forEach((f) => {
          grid.appendChild(createFolderArtCard({
            name: f.name,
            url: f.url,
            meta: f.modified || 'ফোল্ডার',
            collage: f.collage || [],
            tryPoster: true,
            onClick: () => browseFolder(f.url, f.name, true),
          }));
        });
        area.appendChild(grid);
      }
    }
  } catch (err) {
    area.innerHTML = `<div class="empty-state"><div class="big-icon">⚠️</div><div>${escapeHtml(err.message)}</div></div>`;
  }
}

async function performSearch() {
  const q = el('searchInput').value.trim();
  el('clearSearchBtn').style.display = q ? 'block' : 'none';
  if (!q) {
    if (state.currentView === 'search') renderHomeView();
    return;
  }

  state.currentView = 'search';
  el('viewTitle').textContent = `🔍 সার্চ রেজাল্ট: "${q}"`;
  el('breadcrumbs').innerHTML = '';
  el('refreshBtn').style.display = 'none';

  const group = el('groupFilter').value;
  const sort = el('sortSelect').value;
  const area = el('contentArea');

  if (state.indexInfo.totalItems === 0) {
    area.innerHTML = `
      <div class="empty-state">
        <div class="big-icon">🔍</div>
        <div style="margin-bottom:14px;">লোকাল সার্চ ব্যবহার করতে প্রথমে একবার <strong>লাইব্রেরি সিঙ্ক</strong> করুন।</div>
        <button class="btn btn-primary" id="emptySyncBtn">🔄 এখনই সিঙ্ক শুরু করুন</button>
      </div>
    `;
    area.querySelector('#emptySyncBtn').addEventListener('click', triggerSync);
    return;
  }

  const data = await api(`/api/search?q=${encodeURIComponent(q)}&group=${group}&server=${state.activeServerId}&sort=${sort}&limit=150`);
  el('resultStats').textContent = `${data.total} টি মিলেছে`;
  area.innerHTML = '';

  if (data.items.length === 0) {
    area.innerHTML = `<div class="empty-state"><div class="big-icon">😕</div><div>"${escapeHtml(q)}" নামে কিছু পাওয়া যায়নি।</div></div>`;
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'media-grid';
  data.items.forEach((item) => grid.appendChild(createMediaCard(item)));
  area.appendChild(grid);
}

async function triggerSync() {
  if (state.indexInfo.running) {
    await api('/api/index/stop', { method: 'POST' });
    showToast('⏹ সিঙ্ক বন্ধ করা হয়েছে।');
    return;
  }
  await api('/api/index/start', { method: 'POST', body: JSON.stringify({}) });
  showToast('🔄 লাইব্রেরি সিঙ্ক শুরু হয়েছে! সিঙ্ক চলাকালেও সার্চ করতে পারবেন।');
  pollIndexStatus();
}

async function pollIndexStatus() {
  clearTimeout(state.pollTimer);
  try {
    const st = await api('/api/index/status');
    state.indexInfo = st;
    updateCounts();

    const syncBtn = el('syncBtn');
    const progWrap = el('progressBarWrap');
    const progFill = el('progressFill');
    const progText = el('indexProgressText');

    if (st.running) {
      const pct = st.totalCategories > 0 ? Math.round((st.doneCategories / st.totalCategories) * 100) : 5;
      progWrap.style.display = 'block';
      progFill.style.width = `${Math.max(5, pct)}%`;
      progText.textContent = `স্ক্যান হচ্ছে: ${st.currentCategory || '...'} (${st.doneCategories}/${st.totalCategories})`;
      syncBtn.textContent = '⏹ সিঙ্ক বন্ধ করুন';
      state.pollTimer = setTimeout(pollIndexStatus, 1000);
    } else {
      progWrap.style.display = 'none';
      syncBtn.textContent = '🔄 লাইব্রেরি সিঙ্ক করুন';
      if (st.updatedAt) {
        progText.textContent = `সর্বশেষ সিঙ্ক: ${new Date(st.updatedAt).toLocaleString('bn-BD')}`;
      } else {
        progText.textContent = 'সব মুভি সার্চ করতে সিঙ্ক করুন';
      }
    }
  } catch {
    state.pollTimer = setTimeout(pollIndexStatus, 3000);
  }
}

function openSettings() {
  el('settingPlayerMode').value = state.userData.settings.playerMode || 'inapp';
  el('settingPlayerPath').value = state.userData.settings.playerPath || '';
  el('settingRememberPrefs').checked = state.userData.settings.rememberPreferences !== false;
  if (el('settingDownloadDir')) {
    el('settingDownloadDir').value = state.userData.settings.downloadDir || '';
    api('/api/downloads/list').then((d) => {
      if (d.downloadsDir && !el('settingDownloadDir').value) {
        el('settingDownloadDir').value = d.downloadsDir;
      }
    }).catch(() => {});
  }

  const sel = el('detectedPlayerSelect');
  sel.innerHTML = '';
  if (state.players.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'কোনো প্লেয়ার অটো-ডিটেক্ট হয়নি';
    sel.appendChild(opt);
  } else {
    state.players.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.path;
      opt.textContent = p.name;
      if (p.path === state.userData.settings.playerPath) opt.selected = true;
      sel.appendChild(opt);
    });
  }
  el('settingsModal').style.display = 'grid';
}

async function runNetworkServerScan(autoPopupOnFirstOpen = false) {
  const area = el('scanResultsArea');
  const btn = el('scanNetworkBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ স্ক্যান হচ্ছে...';
  }
  if (area) {
    area.innerHTML = `<div class="muted" style="font-size:12px; padding:6px 0;">⏳ আপনার ইন্টারনেটে ২০+ টি FTP সার্ভার চেক করা হচ্ছে...</div>`;
  }

  try {
    const res = await api('/api/servers/scan');
    const found = res.found || [];
    if (area) {
      area.innerHTML = '';
      if (found.length === 0) {
        area.innerHTML = `<div class="muted" style="font-size:12px;">কোনো অতিরিক্ত চালু FTP সার্ভার পাওয়া যায়নি। নিচে ম্যানুয়ালি লিংক দিতে পারেন।</div>`;
      } else {
        found.forEach((srv) => {
          const row = document.createElement('div');
          row.className = 'server-row';
          row.innerHTML = `
            <div class="server-row-info">
              <div class="server-row-name">🟢 ${escapeHtml(srv.name)} <span class="badge">${srv.latencyMs} ms</span></div>
              <div class="server-row-url">${escapeHtml(srv.url)}</div>
            </div>
            <button class="btn ${srv.alreadyAdded ? 'btn-ghost' : 'btn-primary'} btn-sm quick-add-srv-btn" ${srv.alreadyAdded ? 'disabled' : ''}>
              ${srv.alreadyAdded ? '✓ যুক্ত আছে' : '➕ যুক্ত করুন'}
            </button>
          `;
          const addBtn = row.querySelector('.quick-add-srv-btn');
          if (!srv.alreadyAdded) {
            addBtn.addEventListener('click', async () => {
              addBtn.disabled = true;
              addBtn.textContent = '⏳...';
              try {
                const addRes = await api('/api/servers/add', {
                  method: 'POST',
                  body: JSON.stringify({ name: srv.name, url: srv.url, group: 'auto' }),
                });
                state.servers = addRes.servers;
                state.categories = addRes.categories;
                renderServerSwitcher();
                renderSidebarCategories();
                renderServersModalList();
                addBtn.className = 'btn btn-ghost btn-sm';
                addBtn.textContent = '✓ যুক্ত আছে';
                showToast(`✅ ${srv.name} যুক্ত হয়েছে!`);
              } catch (e) {
                addBtn.disabled = false;
                addBtn.textContent = '➕ যুক্ত করুন';
                showToast(`❌ ${e.message}`);
              }
            });
          }
          area.appendChild(row);
        });
      }
    }

    // If this was the first-open auto-scan and working servers were found, show the modal!
    if (autoPopupOnFirstOpen && found.some((s) => !s.alreadyAdded)) {
      renderServersModalList();
      el('serversModal').style.display = 'grid';
      showToast(`📡 আপনার নেটে ${found.length} টি চালু FTP সার্ভার পাওয়া গেছে!`);
    }
  } catch (err) {
    if (area) area.innerHTML = `<div class="muted" style="font-size:12px;">❌ স্ক্যান ব্যর্থ হয়েছে: ${escapeHtml(err.message)}</div>`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🔍 অটো-স্ক্যান করুন';
    }
  }
}

async function init() {
  try {
    const info = await api('/api/info');
    state.servers = info.servers || [];
    state.categories = info.categories;
    state.players = info.players;
    state.hasFfmpeg = info.hasFfmpeg;
    state.hwEncoder = info.hwEncoder;
    state.userData = info.userData;
    state.indexInfo = info.indexInfo;

    await pollDownloads();
    applyTheme(state.userData.settings?.theme || 'dark', false);
    applyLanguage(state.userData.settings?.language || 'bn', false);
    renderServerSwitcher();
    renderSidebarCategories();
    updateCounts();
    updatePlayerPill();
    pollIndexStatus();
    renderHomeView();

    // On first open, automatically scan which FTP servers work on the user's network!
    if (!state.userData.settings?.hasScannedServers) {
      runNetworkServerScan(true);
    }
  } catch (err) {
    showToast(`সার্ভার কানেক্ট হয়নি: ${err.message}`, 5000);
  }
}

// --- Cinema Player Events ---
const cinemaVideo = el('cinemaVideo');
const cinemaOverlay = el('cinemaOverlay');

cinemaOverlay.addEventListener('mousemove', resetHideControlsTimer);
cinemaOverlay.addEventListener('click', (e) => {
  if (!e.target.closest('.nf-menu-anchor') && !e.target.closest('#episodesDrawer') && !e.target.closest('#episodesBtn')) {
    closeAllPopovers();
  }
  resetHideControlsTimer();
});

let cinemaStallTimer = null;
let cinemaAutoRetryCount = 0;
function clearCinemaStallTimer() {
  if (cinemaStallTimer) {
    clearTimeout(cinemaStallTimer);
    cinemaStallTimer = null;
  }
}
function scheduleCinemaAutoReconnect(delayMs = 11000) {
  clearCinemaStallTimer();
  if (!cinema.active || cinema.videoUrl?.startsWith('local://') || cinemaAutoRetryCount >= 4) return;
  cinemaStallTimer = setTimeout(() => {
    if (!cinema.active || cinemaVideo.paused || cinemaAutoRetryCount >= 4) return;
    cinemaAutoRetryCount++;
    const resumeAt = Math.max(0, getCurrentPlaybackSec());
    el('cinemaLoader').style.display = 'flex';
    el('cinemaLoaderText').textContent = `🔄 অটো-রিকানেক্ট হচ্ছে (${cinemaAutoRetryCount}/4)...`;
    startCinemaStreamAt(resumeAt);
  }, delayMs);
}

cinemaVideo.addEventListener('playing', () => {
  clearCinemaStallTimer();
  cinemaAutoRetryCount = 0;
  el('cinemaLoader').style.display = 'none';
  updateCinemaTimeUI();
  resetHideControlsTimer();
});
cinemaVideo.addEventListener('waiting', () => {
  if (cinema.active) {
    el('cinemaLoader').style.display = 'flex';
    el('cinemaLoaderText').textContent = 'বাফারিং হচ্ছে...';
    el('cinemaCenterPlay').style.display = 'none';
    scheduleCinemaAutoReconnect(11000);
  }
});
cinemaVideo.addEventListener('stalled', () => {
  if (cinema.active && !cinemaVideo.paused) {
    el('cinemaLoader').style.display = 'flex';
    el('cinemaLoaderText').textContent = 'কানেকশন ধীর — অটো-রিকানেক্ট হচ্ছে...';
    scheduleCinemaAutoReconnect(9000);
  }
});
cinemaVideo.addEventListener('error', () => {
  if (cinema.active) {
    scheduleCinemaAutoReconnect(2200);
  }
});
cinemaVideo.addEventListener('timeupdate', () => {
  updateCinemaTimeUI();
  saveResumePosition(false);
});
cinemaVideo.addEventListener('pause', () => {
  updateCinemaTimeUI();
  saveResumePosition(true);
  resetHideControlsTimer();
});
cinemaVideo.addEventListener('ended', () => {
  if (cinema.active && cinema.autoNextEnabled && cinema.currentEpIndex >= 0 && cinema.currentEpIndex < cinema.episodes.length - 1) {
    startAutoNextCountdown();
  }
});
cinemaVideo.addEventListener('click', () => {
  if (cinemaVideo.paused) cinemaVideo.play();
  else cinemaVideo.pause();
});
cinemaVideo.addEventListener('dblclick', () => {
  el('fullscreenBtn').click();
});

el('cinemaBackBtn').addEventListener('click', closeCinemaPlayer);

el('playPauseBtn').addEventListener('click', () => {
  if (cinemaVideo.paused) cinemaVideo.play();
  else cinemaVideo.pause();
});

el('skipBackBtn').addEventListener('click', () => {
  startCinemaStreamAt(Math.max(0, getCurrentPlaybackSec() - 10));
});

el('skipFwdBtn').addEventListener('click', () => {
  startCinemaStreamAt(getCurrentPlaybackSec() + 10);
});

el('seekBar').addEventListener('input', () => {
  cinema.isSeeking = true;
  const val = parseFloat(el('seekBar').value) || 0;
  const max = parseFloat(el('seekBar').max) || 1;
  el('nfSeekFill').style.width = `${Math.min(100, (val / max) * 100)}%`;
  el('timeRemaining').textContent = formatTime(Math.max(0, max - val));
});

el('seekBar').addEventListener('change', () => {
  cinema.isSeeking = false;
  const target = parseFloat(el('seekBar').value) || 0;
  startCinemaStreamAt(target);
});

el('volumeBar').addEventListener('input', (e) => {
  cinemaVideo.volume = parseFloat(e.target.value);
  cinemaVideo.muted = cinemaVideo.volume === 0;
  syncVolumeUI(true);
  rememberPref({ volume: cinemaVideo.volume, muted: cinemaVideo.muted });
});

el('muteBtn').addEventListener('click', () => {
  cinemaVideo.muted = !cinemaVideo.muted;
  syncVolumeUI(true);
  rememberPref({ volume: cinemaVideo.volume, muted: cinemaVideo.muted });
});

el('torStatsBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const pop = el('torStatsPopover');
  const open = pop.style.display === 'flex';
  closeAllPopovers();
  pop.style.display = open ? 'none' : 'flex';
  resetHideControlsTimer();
});

el('nextEpisodeBtn').addEventListener('click', () => {
  playEpisodeByIndex(cinema.currentEpIndex + 1);
});

el('episodesBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const drawer = el('episodesDrawer');
  const isOpen = drawer.classList.contains('open');
  closeAllPopovers();
  if (!isOpen) drawer.classList.add('open');
  resetHideControlsTimer();
});

el('closeEpDrawerBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  el('episodesDrawer').classList.remove('open');
});

el('autoplayNextToggle').addEventListener('change', (e) => {
  cinema.autoNextEnabled = e.target.checked;
  showToast(cinema.autoNextEnabled ? '✅ Autoplay next চালু হয়েছে' : '⏸ Autoplay next বন্ধ করা হয়েছে');
});

el('nfNextPlayNowBtn').addEventListener('click', () => {
  playEpisodeByIndex(cinema.currentEpIndex + 1);
});

el('nfNextCancelBtn').addEventListener('click', () => {
  cancelAutoNextCountdown();
});

el('audioSubBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const pop = el('audioSubPopover');
  const open = pop.style.display === 'flex';
  closeAllPopovers();
  pop.style.display = open ? 'none' : 'flex';
  resetHideControlsTimer();
});

el('speedQualityBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const pop = el('speedQualityPopover');
  const open = pop.style.display === 'flex';
  closeAllPopovers();
  pop.style.display = open ? 'none' : 'flex';
  resetHideControlsTimer();
});

el('fullscreenBtn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else el('cinemaOverlay').requestFullscreen().catch(() => {});
});

el('cinemaFastDlBtn').addEventListener('click', () => {
  if (!cinema.videoUrl) return;
  if (cinema.videoUrl.startsWith('local://')) {
    showToast('✅ এটি ইতিমধ্যেই লোকাল ডাউনলোড করা ফাইল!');
    return;
  }
  const url = cinema.videoUrl;
  const title = cinema.title;
  startFastDownloadAndPlay({ url, name: title });
});

el('openExternalBtn').addEventListener('click', () => {
  if (!cinema.videoUrl) return;
  const url = cinema.videoUrl;
  const title = cinema.title;
  closeCinemaPlayer();
  playItem({ url, name: title }, 'external');
});

// Keyboard shortcuts (Ctrl+K for search, + Up/Down volume, Left/Right seek ±10s)
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    el('searchInput').focus();
    return;
  }
  if (!cinema.active) return;
  if (document.activeElement && ['BUTTON', 'INPUT', 'SELECT'].includes(document.activeElement.tagName)) {
    document.activeElement.blur();
  }

  if (e.key === 'Escape') {
    closeCinemaPlayer();
  } else if (e.key === ' ') {
    e.preventDefault();
    if (cinemaVideo.paused) { cinemaVideo.play(); showCinemaHud('▶ প্লে'); }
    else { cinemaVideo.pause(); showCinemaHud('⏸ পজ'); }
    resetHideControlsTimer();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    const target = getCurrentPlaybackSec() + 5;
    const localTarget = target - (cinema.directPlay ? 0 : cinema.offsetSec);
    showCinemaHud(`⏩ +5s (${formatTime(target)})`);
    if (cinemaVideo.buffered && cinemaVideo.buffered.length > 0 && localTarget >= cinemaVideo.buffered.start(0) && localTarget <= cinemaVideo.buffered.end(cinemaVideo.buffered.length - 1) - 0.5) {
      cinemaVideo.currentTime = localTarget;
    } else {
      startCinemaStreamAt(target);
    }
    resetHideControlsTimer();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    const target = Math.max(0, getCurrentPlaybackSec() - 5);
    const localTarget = target - (cinema.directPlay ? 0 : cinema.offsetSec);
    showCinemaHud(`⏪ -5s (${formatTime(target)})`);
    if (cinemaVideo.buffered && cinemaVideo.buffered.length > 0 && localTarget >= cinemaVideo.buffered.start(0) && localTarget <= cinemaVideo.buffered.end(cinemaVideo.buffered.length - 1) - 0.5) {
      cinemaVideo.currentTime = localTarget;
    } else {
      startCinemaStreamAt(target);
    }
    resetHideControlsTimer();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    cinemaVideo.muted = false;
    cinemaVideo.volume = Math.min(1, +(cinemaVideo.volume + 0.05).toFixed(2));
    syncVolumeUI(true);
    rememberPref({ volume: cinemaVideo.volume, muted: false });
    const pct = Math.round(cinemaVideo.volume * 100);
    showCinemaHud(`🔊 ${pct}%`, pct);
    resetHideControlsTimer();
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    cinemaVideo.volume = Math.max(0, +(cinemaVideo.volume - 0.05).toFixed(2));
    cinemaVideo.muted = cinemaVideo.volume === 0;
    syncVolumeUI(true);
    rememberPref({ volume: cinemaVideo.volume, muted: cinemaVideo.muted });
    const pct = cinemaVideo.muted ? 0 : Math.round(cinemaVideo.volume * 100);
    showCinemaHud(cinemaVideo.muted ? '🔇 0%' : `🔊 ${pct}%`, pct);
    resetHideControlsTimer();
  } else if (e.key.toLowerCase() === 'f') {
    el('fullscreenBtn').click();
  } else if (e.key.toLowerCase() === 'm') {
    el('muteBtn').click();
    const pct = cinemaVideo.muted ? 0 : Math.round(cinemaVideo.volume * 100);
    showCinemaHud(cinemaVideo.muted ? '🔇 0%' : `🔊 ${pct}%`, pct);
  }
});

// --- General Magnet / .torrent Player View ---
let torrentPollTimer = null;

async function renderTorrentView() {
  state.currentView = 'torrent';
  setActiveNav('[data-view="torrent"]');
  const isEn = (state.userData.settings?.language || 'bn') === 'en';
  el('viewTitle').textContent = isEn ? '🧲 Magnet & .torrent Streamer' : '🧲 Magnet ও .torrent প্লেয়ার';
  el('breadcrumbs').innerHTML = '';
  el('refreshBtn').style.display = 'none';
  el('resultStats').textContent = '';

  const area = el('contentArea');
  area.innerHTML = `
    <div class="add-server-card" style="max-width:760px; margin-bottom:20px;">
      <div class="form-group">
        <label>${isEn ? 'Paste Magnet Link (magnet:?xt=...)' : 'Magnet লিংক পেস্ট করুন (magnet:?xt=...)'}</label>
        <div style="display:flex; gap:8px;">
          <input type="text" id="magnetInput" class="text-input" style="flex:1;" placeholder="magnet:?xt=urn:btih:..." />
          <button class="btn btn-primary" id="loadMagnetBtn">▶ ${isEn ? 'Load & Stream' : 'লোড করুন'}</button>
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
        <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
          📂 ${isEn ? 'Or Open .torrent File' : 'অথবা .torrent ফাইল সিলেক্ট করুন'}
          <input type="file" id="torrentFileInput" accept=".torrent" style="display:none;" />
        </label>
        <span class="muted" style="font-size:12px;">${isEn ? 'Streams directly inside Cinema Player or PotPlayer' : 'সরাসরি ইন-অ্যাপ সিনেমা প্লেয়ার বা PotPlayer-এ চলবে'}</span>
      </div>
    </div>
    <div id="torrentsListArea"></div>
  `;

  el('loadMagnetBtn').addEventListener('click', async () => {
    const magnet = el('magnetInput').value.trim();
    if (!magnet.startsWith('magnet:')) {
      showToast('⚠️ সঠিক magnet:? লিংক দিন।');
      return;
    }
    const btn = el('loadMagnetBtn');
    btn.disabled = true;
    btn.textContent = '⏳ মেটাডেটা লোড হচ্ছে...';
    try {
      await api('/api/torrent/add', { method: 'POST', body: JSON.stringify({ magnet }) });
      el('magnetInput').value = '';
      showToast('✅ টরেন্ট যুক্ত হয়েছে! নিচে ভিডিও ফাইল দেখে প্লে করুন।');
      refreshTorrentsList();
    } catch (err) {
      showToast(`❌ ${err.message}`, 4500);
    } finally {
      btn.disabled = false;
      btn.textContent = `▶ ${isEn ? 'Load & Stream' : 'লোড করুন'}`;
    }
  });

  el('torrentFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result).split(',')[1] || '';
      showToast(`⏳ ${file.name} লোড হচ্ছে...`);
      try {
        await api('/api/torrent/add', {
          method: 'POST',
          body: JSON.stringify({ torrentBase64: base64, fileName: file.name }),
        });
        showToast('✅ .torrent ফাইল লোড হয়েছে!');
        refreshTorrentsList();
      } catch (err) {
        showToast(`❌ ${err.message}`, 4500);
      }
    };
    reader.readAsDataURL(file);
  });

  refreshTorrentsList();
}

async function refreshTorrentsList() {
  clearTimeout(torrentPollTimer);
  if (state.currentView !== 'torrent') return;
  try {
    const res = await api('/api/torrent/list');
    const list = res.torrents || [];
    const wrap = el('torrentsListArea');
    if (!wrap) return;
    wrap.innerHTML = '';

    if (list.length === 0) {
      wrap.innerHTML = `<div class="empty-state"><div class="big-icon">🧲</div><div>কোনো অ্যাক্টিভ Magnet বা .torrent নেই। উপরে লিংক পেস্ট করুন।</div></div>`;
      return;
    }

    list.forEach((tor) => {
      const box = document.createElement('div');
      box.className = 'add-server-card';
      box.style.marginBottom = '14px';
      box.style.maxWidth = '860px';
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div style="flex:1; min-width:240px;">
            <div style="font-weight:700; font-size:15px;">🧲 ${escapeHtml(tor.name)}</div>
            <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:7px; font-size:12px; font-weight:700;">
              <span class="hero-server-pill">🌱 Seeders: ${tor.seeders} (Peers: ${tor.peers})</span>
              <span class="hero-rating">⬇ ${escapeHtml(tor.speedText || '0 KB/s')}</span>
              <span class="badge">⬆ ${escapeHtml(tor.ulSpeedText || '0 KB/s')}</span>
              ${tor.ready ? `<span class="badge">📦 ${tor.percent}% (${tor.downloadedMB} / ${tor.totalMB} MB)</span>` : `<span class="badge">⏳ মেটাডেটা লোড হচ্ছে...</span>`}
            </div>
            ${tor.ready ? `<div class="progress-bar" style="margin-top:8px;"><div class="progress-fill" style="width:${tor.percent}%;"></div></div>` : ''}
          </div>
          <button class="btn btn-ghost btn-sm remove-tor-btn">🗑️ বন্ধ করুন</button>
        </div>
        <div class="video-list" style="margin-top:8px;"></div>
      `;
      box.querySelector('.remove-tor-btn').addEventListener('click', async () => {
        await api('/api/torrent/remove', { method: 'POST', body: JSON.stringify({ id: tor.id }) });
        refreshTorrentsList();
      });

      const vList = box.querySelector('.video-list');
      tor.files.forEach((f) => {
        const row = document.createElement('div');
        row.className = 'video-row';
        row.innerHTML = `
          <div class="video-row-main">
            <span style="font-size:20px;">🎞️</span>
            <div>
              <div class="video-row-title">${escapeHtml(f.name)}</div>
              <div class="folder-meta">${f.sizeMB} MB</div>
            </div>
          </div>
          <div class="video-row-actions">
            <button class="btn btn-primary btn-sm tor-play-inapp">▶ অ্যাপে দেখুন</button>
            <button class="btn btn-ghost btn-sm tor-play-pot">↗ PotPlayer</button>
          </div>
        `;
        const payload = { name: f.name, url: f.url, categoryName: 'Magnet Stream' };
        row.querySelector('.video-row-main').addEventListener('click', () => playItem(payload, 'inapp'));
        row.querySelector('.tor-play-inapp').addEventListener('click', () => playItem(payload, 'inapp'));
        row.querySelector('.tor-play-pot').addEventListener('click', () => playItem(payload, 'external'));
        vList.appendChild(row);
      });
      wrap.appendChild(box);
    });

    torrentPollTimer = setTimeout(refreshTorrentsList, 1500);
  } catch {}
}

// Main UI Events
document.querySelector('[data-view="home"]').addEventListener('click', renderHomeView);
document.querySelector('[data-view="torrent"]').addEventListener('click', renderTorrentView);
document.querySelector('[data-view="downloads"]').addEventListener('click', renderDownloadsView);
document.querySelector('[data-view="favorites"]').addEventListener('click', renderFavoritesView);
document.querySelector('[data-view="history"]').addEventListener('click', renderHistoryView);
el('themeSelectPill').addEventListener('change', (e) => {
  applyTheme(e.target.value, true);
});

document.querySelectorAll('#viewModeToggle .vm-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.vm;
    document.querySelectorAll('#viewModeToggle .vm-btn').forEach((b) => b.classList.toggle('active', b.dataset.vm === mode));
    el('contentArea').classList.toggle('list-view', mode === 'list');
  });
});

el('langTogglePill').addEventListener('click', () => {
  const next = (state.userData.settings?.language || 'bn') === 'bn' ? 'en' : 'bn';
  applyLanguage(next, true);
});

el('syncBtn').addEventListener('click', triggerSync);
el('settingsBtn').addEventListener('click', openSettings);
el('playerStatus').addEventListener('click', openSettings);

el('serverFilter').addEventListener('change', (e) => {
  state.activeServerId = e.target.value || 'all';
  renderSidebarCategories();
  if (state.currentView === 'search') performSearch();
  else renderHomeView();
});

el('manageServersBtn').addEventListener('click', () => {
  renderServersModalList();
  el('serversModal').style.display = 'grid';
});

el('scanNetworkBtn').addEventListener('click', () => runNetworkServerScan(false));

el('closeServersModal').addEventListener('click', () => {
  el('serversModal').style.display = 'none';
});

el('addServerSubmitBtn').addEventListener('click', async () => {
  const name = el('newServerName').value.trim();
  const url = el('newServerUrl').value.trim();
  const group = el('newServerGroup').value;
  if (!name || !url) {
    showToast('⚠️ সার্ভারের নাম এবং লিংক দুটিই দিন।');
    return;
  }
  const btn = el('addServerSubmitBtn');
  btn.disabled = true;
  btn.textContent = '⏳ সার্ভার স্ক্যান হচ্ছে...';
  try {
    const res = await api('/api/servers/add', {
      method: 'POST',
      body: JSON.stringify({ name, url, group }),
    });
    state.servers = res.servers;
    state.categories = res.categories;
    el('newServerName').value = '';
    el('newServerUrl').value = '';
    renderServerSwitcher();
    renderSidebarCategories();
    renderServersModalList();
    showToast(`✅ ${res.server.name} যুক্ত হয়েছে (${res.server.categories.length} টি ক্যাটাগরি পাওয়া গেছে)!`);
  } catch (err) {
    showToast(`❌ ${err.message}`, 4500);
  } finally {
    btn.disabled = false;
    btn.textContent = '➕ সার্ভার যুক্ত করুন';
  }
});

el('refreshBtn').addEventListener('click', () => {
  if (state.currentBrowseUrl) {
    const cur = state.breadcrumbs[state.breadcrumbs.length - 1];
    browseFolder(state.currentBrowseUrl, cur?.name || 'ব্রাউজ', false, true);
  }
});

el('searchInput').addEventListener('input', () => {
  clearTimeout(state.searchTimer);
  state.searchTimer = setTimeout(performSearch, 200);
});

el('clearSearchBtn').addEventListener('click', () => {
  el('searchInput').value = '';
  performSearch();
});

el('groupFilter').addEventListener('change', () => {
  if (state.currentView === 'search') performSearch();
  else if (state.currentView === 'home') renderHomeView();
});

el('sortSelect').addEventListener('change', () => {
  if (state.currentView === 'search') performSearch();
  else if (state.currentView === 'browse' && state.currentBrowseUrl) {
    const cur = state.breadcrumbs[state.breadcrumbs.length - 1];
    browseFolder(state.currentBrowseUrl, cur?.name || 'ব্রাউজ', false, false);
  }
});

el('detectedPlayerSelect').addEventListener('change', (e) => {
  if (e.target.value) el('settingPlayerPath').value = e.target.value;
});

el('pickDownloadDirBtn')?.addEventListener('click', async () => {
  try {
    const res = await api('/api/settings/pick-download-dir', { method: 'POST', body: '{}' });
    if (res.path) {
      el('settingDownloadDir').value = res.path;
      showToast(`📁 ফোল্ডার সিলেক্ট হয়েছে: ${res.path}`);
    }
  } catch (err) {
    showToast(`❌ ${err.message}`);
  }
});

el('openDownloadDirBtn')?.addEventListener('click', async () => {
  try {
    await api('/api/downloads/open-folder', { method: 'POST', body: '{}' });
  } catch {}
});

el('saveSettingsBtn').addEventListener('click', async () => {
  const playerMode = el('settingPlayerMode').value;
  const playerPath = el('settingPlayerPath').value.trim();
  const downloadDir = el('settingDownloadDir') ? el('settingDownloadDir').value.trim() : '';
  const rememberPreferences = el('settingRememberPrefs').checked;
  const res = await api('/api/settings', {
    method: 'POST',
    body: JSON.stringify({ playerMode, playerPath, downloadDir, rememberPreferences }),
  });
  state.userData.settings = res.settings;
  updatePlayerPill();
  el('settingsModal').style.display = 'none';
  showToast('✅ সেটিংস সেভ হয়েছে!');
});

el('closeSettingsModal').addEventListener('click', () => {
  el('settingsModal').style.display = 'none';
});

el('closeDlQualityModal').addEventListener('click', () => {
  el('dlQualityModal').style.display = 'none';
});

document.querySelectorAll('.dl-q-choice').forEach((btn) => {
  btn.addEventListener('click', () => executeDownloadWithQuality(btn.dataset.dlq));
});

// Make Floating Download Bubble draggable anywhere on screen
(function initDraggableDownloadBubble() {
  const widget = el('dlFloatWidget');
  if (!widget) return;
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  widget.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    const rect = widget.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    widget.style.right = 'auto';
    widget.style.bottom = 'auto';
    widget.style.left = `${rect.left}px`;
    widget.style.top = `${rect.top}px`;
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const maxX = window.innerWidth - widget.offsetWidth - 8;
    const maxY = window.innerHeight - widget.offsetHeight - 8;
    const nextX = Math.max(8, Math.min(maxX, e.clientX - offsetX));
    const nextY = Math.max(8, Math.min(maxY, e.clientY - offsetY));
    widget.style.left = `${nextX}px`;
    widget.style.top = `${nextY}px`;
  });

  window.addEventListener('mouseup', () => {
    dragging = false;
  });
})();

// === Desktop Auto-Updater (GitHub Releases) ===
let pendingAppUpdate = null;
let appUpdatePollTimer = null;

function openAppUpdateModal(info) {
  pendingAppUpdate = info;
  el('appUpdateTitle').textContent = '🚀 নতুন আপডেট এসেছে!';
  el('appUpdateVersionBadge').textContent = `v${info.currentVersion} → v${info.latestVersion}`;
  el('appUpdateNotes').textContent = info.notes || 'নতুন ফিচার এবং বাগ ফিক্স যুক্ত হয়েছে।';
  el('appUpdateProgressWrap').style.display = 'none';
  const btn = el('appUpdateActionBtn');
  btn.disabled = false;
  btn.textContent = '⬇ ডাউনলোড ও চালু করুন';
  el('appUpdateModal').style.display = 'grid';
}

async function checkDesktopUpdate(manual = false) {
  try {
    const info = await api('/api/app/check-update');
    if (info.hasUpdate) {
      pendingAppUpdate = info;
      const dot = el('appUpdateDot');
      if (dot) dot.style.display = 'block';
      openAppUpdateModal(info);
    } else if (manual) {
      showToast(`✅ আপনার অ্যাপটি লেটেস্ট ভার্সনে আছে (v${info.currentVersion})`, 3000);
    }
  } catch {
    if (manual) showToast('⚠️ আপডেট চেক করা যায়নি। ইন্টারনেট কানেকশন দেখুন।', 3000);
  }
}

async function pollDesktopUpdateDownload() {
  clearTimeout(appUpdatePollTimer);
  try {
    const st = await api('/api/app/update-status');
    const pct = Math.round((st.progress || 0) * 100);
    const fmt = (b) => `${(b / (1024 * 1024)).toFixed(1)} MB`;
    el('appUpdateProgressWrap').style.display = 'block';
    el('appUpdateProgressBar').style.width = `${pct}%`;
    el('appUpdateProgressText').innerHTML = `<span>${pct}%</span><span>${fmt(st.downloadedBytes || 0)}${st.totalBytes ? ' / ' + fmt(st.totalBytes) : ''}</span>`;
    const btn = el('appUpdateActionBtn');

    if (st.status === 'downloading') {
      btn.disabled = true;
      btn.textContent = `⏳ ডাউনলোড হচ্ছে (${pct}%)...`;
      appUpdatePollTimer = setTimeout(pollDesktopUpdateDownload, 300);
    } else if (st.status === 'ready') {
      btn.disabled = false;
      btn.textContent = '🚀 নতুন ভার্সন চালু করুন';
      showToast('✅ আপডেট ডাউনলোড সম্পন্ন! চালু করা হচ্ছে...', 4000);
      await api('/api/app/install-update', { method: 'POST', body: '{}' });
    } else if (st.status === 'error') {
      btn.disabled = false;
      btn.textContent = '↻ আবার চেষ্টা করুন';
      showToast(`❌ ডাউনলোড ব্যর্থ: ${st.error || 'Unknown error'}`, 4500);
    }
  } catch {}
}

el('appUpdatePill')?.addEventListener('click', () => {
  if (pendingAppUpdate) openAppUpdateModal(pendingAppUpdate);
  else checkDesktopUpdate(true);
});

el('closeAppUpdateModal')?.addEventListener('click', () => {
  el('appUpdateModal').style.display = 'none';
});
el('appUpdateLaterBtn')?.addEventListener('click', () => {
  el('appUpdateModal').style.display = 'none';
});

el('appUpdateActionBtn')?.addEventListener('click', async () => {
  if (!pendingAppUpdate) return;
  const st = await api('/api/app/update-status');
  if (st.status === 'ready') {
    await api('/api/app/install-update', { method: 'POST', body: '{}' });
    showToast('🚀 নতুন ভার্সন চালু হচ্ছে! পুরনো উইন্ডো বন্ধ করে দিন।', 5000);
    return;
  }
  el('appUpdateActionBtn').disabled = true;
  el('appUpdateActionBtn').textContent = '⏳ শুরু হচ্ছে...';
  await api('/api/app/download-update', {
    method: 'POST',
    body: JSON.stringify({
      exeUrl: pendingAppUpdate.exeUrl,
      latestVersion: pendingAppUpdate.latestVersion,
      sizeBytes: pendingAppUpdate.sizeBytes,
    }),
  });
  pollDesktopUpdateDownload();
});

el('sidebarToggleBtn')?.addEventListener('click', () => {
  document.querySelector('.app-shell')?.classList.toggle('sidebar-collapsed');
});

el('navBackBtn')?.addEventListener('click', () => {
  if (state.currentView === 'browse' && state.breadcrumbs.length > 1) {
    const parent = state.breadcrumbs[state.breadcrumbs.length - 2];
    state.breadcrumbs = state.breadcrumbs.slice(0, -1);
    browseFolder(parent.url, parent.name, false, false);
  } else if (state.currentView === 'series' && state.breadcrumbs.length > 0) {
    const parent = state.breadcrumbs[state.breadcrumbs.length - 1];
    browseFolder(parent.url, parent.name, false, false);
  } else if (state.currentView !== 'home') {
    renderHomeView();
  } else {
    showToast('🏠 আপনি হোম পেজে আছেন', 1800);
  }
});

el('aboutDevBtn')?.addEventListener('click', () => {
  el('aboutDevModal').style.display = 'grid';
});
el('closeAboutDevModal')?.addEventListener('click', () => {
  el('aboutDevModal').style.display = 'none';
});
el('copyBkashBtn')?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('01515608212');
    showToast('✅ বিকাশ নাম্বার কপি হয়েছে: 01515608212', 2600);
  } catch {
    showToast('💖 bKash: 01515608212', 3500);
  }
});

async function loadAppStatsModal() {
  const modal = el('appStatsModal');
  const body = el('appStatsBody');
  if (!modal || !body) return;
  modal.style.display = 'grid';
  body.innerHTML = `<div class="muted" style="text-align:center; padding:20px;">⏳ লাইভ স্ট্যাটস লোড হচ্ছে...</div>`;
  try {
    const s = await api('/api/app/stats');
    const rows = (s.releases || []).slice(0, 10).map((r) => `
      <tr style="border-bottom:1px solid var(--border);">
        <td style="padding:7px 6px; font-weight:700; color:var(--text);">${escapeHtml(r.tag)}</td>
        <td style="padding:7px 6px; text-align:center; color:var(--muted);">${r.exe}</td>
        <td style="padding:7px 6px; text-align:center; color:var(--muted);">${r.apk}</td>
        <td style="padding:7px 6px; text-align:right; font-weight:700; color:var(--accent);">${r.total}</td>
      </tr>
    `).join('');
    body.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px;">
        <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px; text-align:center;">
          <div class="muted" style="font-size:11px;">মোট ডাউনলোড</div>
          <div style="font-size:24px; font-weight:900; color:var(--accent);">${s.totalDownloads}</div>
        </div>
        <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px; text-align:center;">
          <div class="muted" style="font-size:11px;">💻 Windows (.exe)</div>
          <div style="font-size:24px; font-weight:900; color:var(--text);">${s.exeDownloads}</div>
        </div>
        <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px; text-align:center;">
          <div class="muted" style="font-size:11px;">📱 Android (.apk)</div>
          <div style="font-size:24px; font-weight:900; color:var(--text);">${s.apkDownloads}</div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div style="background:rgba(52,211,153,0.1); border:1px solid rgba(52,211,153,0.4); border-radius:10px; padding:10px; text-align:center;">
          <div style="font-size:11px; color:#34d399; font-weight:700;">💻 ইউনিক পিসি ইনস্টল (v1.0.16+)</div>
          <div style="font-size:22px; font-weight:900; color:#fff;">${s.desktopInstalls}</div>
        </div>
        <div style="background:rgba(52,211,153,0.1); border:1px solid rgba(52,211,153,0.4); border-radius:10px; padding:10px; text-align:center;">
          <div style="font-size:11px; color:#34d399; font-weight:700;">📱 ইউনিক মোবাইল ইনস্টল (v1.0.16+)</div>
          <div style="font-size:22px; font-weight:900; color:#fff;">${s.mobileInstalls}</div>
        </div>
      </div>
      <div style="max-height:200px; overflow-y:auto; background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:8px;">
        <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
          <thead>
            <tr style="border-bottom:1px solid var(--border); color:var(--muted);">
              <th style="text-align:left; padding:6px;">ভার্সন</th>
              <th style="text-align:center; padding:6px;">PC</th>
              <th style="text-align:center; padding:6px;">Mobile</th>
              <th style="text-align:right; padding:6px;">মোট</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="4" style="padding:12px; text-align:center;" class="muted">কোনো ডেটা পাওয়া যায়নি</td></tr>'}</tbody>
        </table>
      </div>
      <div class="muted" style="font-size:11px; text-align:center;">🔒 সম্পূর্ণ প্রাইভেসি-সেফ: কোনো নাম, ইমেইল, ফোন বা IP সংরক্ষণ করা হয় না—শুধু অ্যানোনিমাস সংখ্যা।</div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="muted" style="text-align:center; padding:20px;">❌ স্ট্যাটস লোড করা যায়নি: ${escapeHtml(err.message)}</div>`;
  }
}

el('openAppStatsBtn')?.addEventListener('click', loadAppStatsModal);
el('closeAppStatsModal')?.addEventListener('click', () => {
  el('appStatsModal').style.display = 'none';
});

init();
setTimeout(() => checkDesktopUpdate(false), 3000);
