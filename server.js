const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { URL } = require('node:url');

let ffmpegPath = null;
let ffprobePath = null;
try { ffmpegPath = require('ffmpeg-static'); } catch {}
try { ffprobePath = require('ffprobe-static').path; } catch {}
if (ffmpegPath && ffmpegPath.includes('app.asar') && !ffmpegPath.includes('app.asar.unpacked')) {
  ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
}
if (ffprobePath && ffprobePath.includes('app.asar') && !ffprobePath.includes('app.asar.unpacked')) {
  ffprobePath = ffprobePath.replace('app.asar', 'app.asar.unpacked');
}

const PORT = Number(process.env.PORT) || 3456;
const APP_VERSION = (() => {
  try { return require('./package.json').version || '1.0.5'; } catch { return '1.0.5'; }
})();
const GITHUB_RELEASE_API = 'https://api.github.com/repos/Tasnimul-Shakil/FTPFlix/releases/latest';
const appUpdateState = {
  status: 'idle', // idle | downloading | ready | error
  progress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  filePath: null,
  latestVersion: null,
  error: null,
};

function isNewerSemver(latest, current) {
  const l = String(latest || '').replace(/^[vV]/, '').split('+')[0].split('.');
  const c = String(current || '').replace(/^[vV]/, '').split('+')[0].split('.');
  const n = Math.max(l.length, c.length);
  for (let i = 0; i < n; i++) {
    const lv = parseInt(l[i] || '0', 10) || 0;
    const cv = parseInt(c[i] || '0', 10) || 0;
    if (lv > cv) return true;
    if (lv < cv) return false;
  }
  return false;
}

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = process.env.FTPFLIX_DATA_DIR || path.join(ROOT_DIR, 'data');
const DEFAULT_DOWNLOADS_DIR = process.env.FTPFLIX_DOWNLOADS_DIR || path.join(ROOT_DIR, 'downloads');
function getDownloadsDir() {
  const custom = (typeof userData !== 'undefined' && userData?.settings?.downloadDir)
    ? String(userData.settings.downloadDir).trim()
    : '';
  const dir = custom || DEFAULT_DOWNLOADS_DIR;
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    if (!fs.existsSync(DEFAULT_DOWNLOADS_DIR)) fs.mkdirSync(DEFAULT_DOWNLOADS_DIR, { recursive: true });
    return DEFAULT_DOWNLOADS_DIR;
  }
}
const DOWNLOADS_DIR = DEFAULT_DOWNLOADS_DIR;
const INDEX_FILE = path.join(DATA_DIR, 'library-index.json');
const USER_DATA_FILE = path.join(DATA_DIR, 'user-data.json');
const TRENDING_CACHE_FILE = path.join(DATA_DIR, 'trending-cache.json');
const DOWNLOADS_STATE_FILE = path.join(DATA_DIR, 'downloads-state.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
}

const VIDEO_EXTS = new Set(['.mkv', '.mp4', '.avi', '.mov', '.webm', '.m4v', '.ts', '.flv', '.wmv']);
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const SUB_EXTS = new Set(['.srt', '.ass', '.ssa', '.vtt', '.sub']);

const activeFfmpegProcs = new Set();

// --- Auto-detect best GPU hardware encoder (NVIDIA -> Intel QSV -> AMD -> CPU) ---
let detectedHwEncoder = null;
function detectHwEncoder() {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return null;
  const { spawnSync } = require('node:child_process');
  for (const enc of ['h264_nvenc', 'h264_qsv', 'h264_amf']) {
    const res = spawnSync(
      ffmpegPath,
      ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=640x360:d=0.1', '-c:v', enc, '-f', 'null', '-'],
      { timeout: 5000, stdio: 'ignore' }
    );
    if (res.status === 0) {
      console.log(`GPU Hardware Encoder enabled: ${enc}`);
      return enc;
    }
  }
  console.log('Using CPU encoder (libx264)');
  return 'libx264';
}
detectedHwEncoder = detectHwEncoder();

const DEFAULT_CATEGORIES = [
  // Movies
  { id: 'eng-1080p', name: 'English Movies (1080p)', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/English%20Movies%20%281080p%29/' },
  { id: 'eng-movies', name: 'English Movies', group: 'movies', url: 'http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/' },
  { id: 'hindi-movies', name: 'Hindi Movies', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/Hindi%20Movies/' },
  { id: 'south-hindi', name: 'South Indian (Hindi Dubbed)', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/SOUTH%20INDIAN%20MOVIES/Hindi%20Dubbed/' },
  { id: 'south-movies', name: 'South Indian Movies', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/SOUTH%20INDIAN%20MOVIES/South%20Movies/' },
  { id: 'kolkata-bangla', name: 'Kolkata Bangla Movies', group: 'movies', url: 'http://172.16.50.7/DHAKA-FLIX-7/Kolkata%20Bangla%20Movies/' },
  { id: 'anim-1080p', name: 'Animation Movies (1080p)', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/Animation%20Movies%20%281080p%29/' },
  { id: 'anim-movies', name: 'Animation Movies', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/Animation%20Movies/' },
  { id: 'foreign-movies', name: 'Foreign Language Movies', group: 'movies', url: 'http://172.16.50.7/DHAKA-FLIX-7/Foreign%20Language%20Movies/' },
  { id: 'imdb-top250', name: 'IMDb Top-250 Movies', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/IMDb%20Top-250%20Movies/' },
  { id: '3d-movies', name: '3D Movies', group: 'movies', url: 'http://172.16.50.7/DHAKA-FLIX-7/3D%20Movies/' },
  // TV Series & Shows
  { id: 'tv-series', name: 'TV & WEB Series', group: 'series', url: 'http://172.16.50.12/DHAKA-FLIX-12/TV-WEB-Series/' },
  { id: 'korean-series', name: 'Korean TV & WEB Series', group: 'series', url: 'http://172.16.50.14/DHAKA-FLIX-14/KOREAN%20TV%20%26%20WEB%20Series/' },
  { id: 'anime-cartoon', name: 'Anime & Cartoon Series', group: 'series', url: 'http://172.16.50.10/DHAKA-FLIX-10/Anime%20%26%20Cartoon%20TV%20Series/' },
  { id: 'documentary', name: 'Documentary', group: 'series', url: 'http://172.16.50.10/DHAKA-FLIX-10/Documentary/' },
  { id: 'wrestling', name: 'WWE & AEW Wrestling', group: 'series', url: 'http://172.16.50.10/DHAKA-FLIX-10/WWE%20%26%20AEW%20Wrestling/' },
  { id: 'awards-shows', name: 'Awards & TV Shows', group: 'series', url: 'http://172.16.50.10/DHAKA-FLIX-10/Awards%20%26%20TV%20Shows/' },
];

function detectPlayers() {
  const candidates = [
    { id: 'potplayer', name: 'PotPlayer (64-bit)', path: 'C:\\Program Files\\DAUM\\PotPlayer\\PotPlayerMini64.exe' },
    { id: 'potplayer32', name: 'PotPlayer (32-bit)', path: 'C:\\Program Files (x86)\\DAUM\\PotPlayer\\PotPlayerMini.exe' },
    { id: 'vlc', name: 'VLC Media Player', path: 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe' },
    { id: 'vlc32', name: 'VLC Media Player (32-bit)', path: 'C:\\Program Files (x86)\\VideoLAN\\VLC\\vlc.exe' },
    { id: 'mpv', name: 'MPV Player', path: 'C:\\Program Files\\mpv\\mpv.exe' },
    { id: 'mpc64', name: 'MPC-HC (64-bit)', path: 'C:\\Program Files\\MPC-HC\\mpc-hc64.exe' },
    { id: 'mpc32', name: 'MPC-HC (32-bit)', path: 'C:\\Program Files (x86)\\MPC-HC\\mpc-hc.exe' },
  ];
  return candidates.filter((p) => fs.existsSync(p.path));
}

const KNOWN_FTP_SERVERS = [
  { name: 'DhakaFlix', url: 'http://172.16.50.4/' },
  { name: 'DhakaFlix-7 (Direct)', url: 'http://172.16.50.7/DHAKA-FLIX-7/' },
  { name: 'DhakaFlix-14 (Direct)', url: 'http://172.16.50.14/DHAKA-FLIX-14/' },
  { name: 'ICC FTP', url: 'http://10.16.100.244/' },
  { name: 'CircleFTP', url: 'http://new.circleftp.net/' },
  { name: 'CircleFTP (LAN)', url: 'http://15.1.1.1/' },
  { name: 'SamOnline FTP', url: 'http://172.16.50.5/' },
  { name: 'FTPBD Media', url: 'http://media.ftpbd.net/' },
  { name: 'FTPBD Server 2', url: 'http://server2.ftpbd.net/' },
  { name: 'DiscoveryFTP', url: 'http://dflix.discoveryftp.net/' },
  { name: 'RoarZone FTP', url: 'http://roarzone.info/' },
  { name: 'NaturalBD FTP', url: 'http://naturalbd.com/' },
  { name: 'TimePassBD', url: 'http://ftp.timepassbd.live/' },
  { name: 'CrazyCTG', url: 'http://crazyctg.com/' },
  { name: 'ShowTimeBD', url: 'http://showtimebd.com/' },
  { name: 'CTGFlix', url: 'http://ctgflix.com/' },
  { name: 'BDIX Media (103.102)', url: 'http://103.102.27.170/' },
  { name: 'BDIX Media (103.58)', url: 'http://103.58.73.9/' },
  { name: 'BDIX Media (103.91)', url: 'http://103.91.144.230/' },
  { name: 'BDIX Media (172.27)', url: 'http://172.27.27.84/' },
];

async function scanAvailableFtpServers() {
  const existingUrls = new Set((userData.servers || []).map((s) => s.url.replace(/\/+$/, '').toLowerCase()));
  const results = await Promise.all(
    KNOWN_FTP_SERVERS.map(async (srv) => {
      const start = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2600);
      try {
        const res = await fetch(srv.url, {
          method: 'GET',
          signal: ctrl.signal,
          redirect: 'follow',
          headers: { 'User-Agent': 'FTPFlixDesktop/1.0' },
        });
        const latencyMs = Date.now() - start;
        const ok = res.status >= 200 && res.status < 400;
        // Abort body read immediately to keep scan super fast
        try { await res.body?.cancel(); } catch {}
        if (!ok) return null;
        const norm = srv.url.replace(/\/+$/, '').toLowerCase();
        return {
          name: srv.name,
          url: srv.url,
          latencyMs,
          alreadyAdded: existingUrls.has(norm),
        };
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    })
  );

  return results
    .filter(Boolean)
    .sort((a, b) => a.latencyMs - b.latencyMs);
}

const DEFAULT_SERVERS = [
  {
    id: 'dhakaflix',
    name: 'DhakaFlix',
    url: 'http://172.16.50.4/',
    enabled: true,
    builtin: true,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c, serverId: 'dhakaflix', serverName: 'DhakaFlix' })),
  },
];

function loadUserData() {
  try {
    if (fs.existsSync(USER_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(USER_DATA_FILE, 'utf8'));
      const servers = Array.isArray(parsed.servers) && parsed.servers.length > 0
        ? parsed.servers
        : DEFAULT_SERVERS;
      return {
        favorites: parsed.favorites || [],
        history: parsed.history || [],
        servers,
        resumeMap: parsed.resumeMap || {},
        settings: {
          playerPath: parsed.settings?.playerPath || '',
          playerMode: parsed.settings?.playerMode || 'inapp',
          rememberPreferences: parsed.settings?.rememberPreferences !== false,
          volume: typeof parsed.settings?.volume === 'number' ? parsed.settings.volume : 1,
          muted: Boolean(parsed.settings?.muted),
          preferredQuality: parsed.settings?.preferredQuality || 'auto',
          preferredSpeed: typeof parsed.settings?.preferredSpeed === 'number' ? parsed.settings.preferredSpeed : 1,
          language: parsed.settings?.language || 'bn',
          theme: parsed.settings?.theme || 'dark',
          hasScannedServers: Boolean(parsed.settings?.hasScannedServers),
        },
      };
    }
  } catch {}
  return {
    favorites: [],
    history: [],
    servers: DEFAULT_SERVERS,
    resumeMap: {},
    settings: {
      playerPath: '',
      playerMode: 'inapp',
      rememberPreferences: true,
      volume: 1,
      muted: false,
      preferredQuality: 'auto',
      preferredSpeed: 1,
      language: 'bn',
      theme: 'dark',
    },
  };
}

function getAllActiveCategories() {
  const all = [];
  for (const srv of (userData.servers || [])) {
    if (srv.enabled === false) continue;
    for (const cat of (srv.categories || [])) {
      all.push({
        ...cat,
        serverId: srv.id,
        serverName: srv.name,
      });
    }
  }
  return all;
}

function saveUserData(data) {
  fs.writeFileSync(USER_DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

let userData = loadUserData();
const detectedPlayers = detectPlayers();
if (!userData.settings.playerPath && detectedPlayers.length > 0) {
  userData.settings.playerPath = detectedPlayers[0].path;
}
// Default to built-in in-app player for the desktop software
if (process.env.DHAKAFLIX_DESKTOP === '1' && userData.settings.playerMode === 'external') {
  userData.settings.playerMode = 'inapp';
}
saveUserData(userData);

function loadLibraryIndex() {
  try {
    if (fs.existsSync(INDEX_FILE)) {
      return JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
    }
  } catch {}
  return { updatedAt: null, items: [] };
}

function saveLibraryIndex(idx) {
  fs.writeFileSync(INDEX_FILE, JSON.stringify(idx), 'utf8');
}

let libraryIndex = loadLibraryIndex();

const dirCache = new Map();
const probeCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

function isLocalDownloadPath(raw) {
  if (!raw || !raw.startsWith('local://')) return false;
  const fileName = decodeURIComponent(raw.slice('local://'.length));
  const dir = getDownloadsDir();
  const full = path.normalize(path.join(dir, fileName));
  return full.startsWith(path.normalize(dir)) && fs.existsSync(full);
}

function resolveLocalDownloadPath(raw) {
  const fileName = decodeURIComponent(raw.slice('local://'.length));
  return path.normalize(path.join(getDownloadsDir(), fileName));
}

function isLocalTorrentStreamUrl(raw) {
  try {
    const u = new URL(raw);
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.pathname === '/api/torrent/stream';
  } catch {
    return false;
  }
}

function isAllowedFtpUrl(rawUrl) {
  if (isLocalDownloadPath(rawUrl)) return true;
  if (isLocalTorrentStreamUrl(rawUrl)) return true;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    // Block localhost/loopback to prevent SSRF to our own local API
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0') return false;
    return true;
  } catch {
    return false;
  }
}

// --- Modern WebTorrent Engine (Supports HTTPS Private Trackers + Public Magnets) ---
const activeTorrents = new Map();
const TORRENT_TMP_DIR = path.join(DOWNLOADS_DIR, '.torrent-cache');
if (!fs.existsSync(TORRENT_TMP_DIR)) {
  fs.mkdirSync(TORRENT_TMP_DIR, { recursive: true });
}

let wtClient = null;
async function getWebTorrentClient() {
  if (wtClient) return wtClient;
  const mod = await import('webtorrent');
  const WebTorrent = mod.default || mod;
  wtClient = new WebTorrent({
    maxConns: 80,
    dht: true,
    lsd: true,
    utp: false,
  });
  wtClient.on('error', (err) => {
    console.error('WebTorrent error:', err.message);
  });
  return wtClient;
}

const PUBLIC_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.demonii.com:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://exodus.desync.com:6969/announce',
  'http://tracker.opentrackr.org:1337/announce',
];

function getTorrentSummary(t, serverPort) {
  const tor = t.torrent;
  const videoFiles = (t.files || []).map((f, idx) => ({
    index: idx,
    name: f.name,
    sizeMB: +(f.length / (1024 * 1024)).toFixed(1),
    url: `http://127.0.0.1:${serverPort}/api/torrent/stream?id=${encodeURIComponent(t.id)}&file=${idx}`,
  }));
  const wires = tor?.wires || [];
  const peers = tor ? (tor.numPeers || wires.length) : 0;
  const seeders = wires.filter((w) => !w.peerChoking).length;
  const dlBytesSec = tor ? (tor.downloadSpeed || 0) : 0;
  const ulBytesSec = tor ? (tor.uploadSpeed || 0) : 0;
  const speedText = dlBytesSec >= 1024 * 1024
    ? `${(dlBytesSec / (1024 * 1024)).toFixed(2)} MB/s`
    : `${Math.round(dlBytesSec / 1024)} KB/s`;
  const ulSpeedText = ulBytesSec >= 1024 * 1024
    ? `${(ulBytesSec / (1024 * 1024)).toFixed(2)} MB/s`
    : `${Math.round(ulBytesSec / 1024)} KB/s`;
  const downloaded = tor ? (tor.downloaded || 0) : 0;
  const total = tor?.length || t.totalBytes || 0;
  const percent = tor && total > 0 ? Math.min(100, Math.round((tor.progress || 0) * 100)) : 0;
  return {
    id: t.id,
    name: tor?.name || t.name,
    infoHash: tor?.infoHash || '',
    ready: t.ready,
    seeders,
    peers,
    speedMBs: +(dlBytesSec / (1024 * 1024)).toFixed(2),
    speedText,
    ulSpeedText,
    percent,
    downloadedMB: +(downloaded / (1024 * 1024)).toFixed(1),
    totalMB: +(total / (1024 * 1024)).toFixed(1),
    files: videoFiles,
  };
}

async function addTorrentSource({ magnet, torrentBase64, fileName }, serverPort) {
  const client = await getWebTorrentClient();
  const isBuffer = Boolean(torrentBase64);
  const source = isBuffer ? Buffer.from(torrentBase64, 'base64') : String(magnet || '').trim();
  if (!source) throw new Error('সঠিক Magnet লিংক বা .torrent ফাইল দিন।');

  const id = `tor-${Date.now()}`;
  const opts = {
    path: path.join(TORRENT_TMP_DIR, id),
  };
  // Only add public trackers for public magnets (NEVER touch private .torrent passkey trackers!)
  if (!isBuffer && typeof source === 'string' && !source.includes('&tr=')) {
    opts.announce = PUBLIC_TRACKERS;
  }

  return new Promise((resolve, reject) => {
    const tor = client.add(source, opts);
    const record = {
      id,
      name: fileName || 'Loading torrent metadata...',
      torrent: tor,
      ready: false,
      files: [],
      totalBytes: 0,
    };
    activeTorrents.set(id, record);

    const timer = setTimeout(() => {
      if (!record.ready) resolve(getTorrentSummary(record, serverPort));
    }, 12000);

    const onReady = () => {
      clearTimeout(timer);
      record.ready = true;
      record.name = tor.name || fileName || 'Torrent Media';
      record.totalBytes = tor.length || 0;
      record.files = (tor.files || [])
        .filter((f) => VIDEO_EXTS.has(path.extname(f.name).toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      if (record.files[0]) {
        try { record.files[0].select(); } catch {}
      }
      resolve(getTorrentSummary(record, serverPort));
    };

    if (tor.ready) onReady();
    else tor.once('ready', onReady);

    tor.on('error', (err) => {
      clearTimeout(timer);
      activeTorrents.delete(id);
      reject(err);
    });
  });
}

function handleTorrentHttpStream(req, res, reqUrl) {
  const id = reqUrl.searchParams.get('id');
  const fileIdx = parseInt(reqUrl.searchParams.get('file') || '0', 10) || 0;
  const record = activeTorrents.get(id);
  const file = record?.files?.[fileIdx];
  if (!file) {
    res.writeHead(404);
    res.end('Torrent file not found');
    return;
  }
  try { file.select(); } catch {}

  const total = file.length;
  const ext = path.extname(file.name).toLowerCase();
  const contentType = ext === '.mp4' ? 'video/mp4' : ext === '.webm' ? 'video/webm' : 'video/x-matroska';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    const stream = file.createReadStream({ start, end });
    stream.pipe(res);
    req.on('close', () => { try { stream.destroy(); } catch {} });
  } else {
    res.writeHead(200, {
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    const stream = file.createReadStream();
    stream.pipe(res);
    req.on('close', () => { try { stream.destroy(); } catch {} });
  }
}

function destroyAllTorrents() {
  for (const t of activeTorrents.values()) {
    try { t.torrent.destroy({ destroyStore: true }); } catch {}
  }
  activeTorrents.clear();
  if (wtClient) {
    try { wtClient.destroy(); } catch {}
    wtClient = null;
  }
}

// --- Fast Multi-Connection Downloader (IDM-style 6 parallel streams + Persistent Resume) ---
const activeDownloads = new Map();

function saveDownloadsState() {
  try {
    const persistList = [];
    for (const dl of activeDownloads.values()) {
      if (dl.status === 'downloading' || dl.status === 'paused') {
        persistList.push({
          id: dl.id,
          title: dl.title,
          fileName: dl.fileName,
          videoUrl: dl.videoUrl,
          quality: dl.quality || 'copy',
          totalBytes: dl.totalBytes || 0,
          downloadedBytes: dl.downloadedBytes || 0,
          percentOverride: dl.percentOverride ?? null,
          chunks: dl.chunks || null,
          autoPlay: Boolean(dl.autoPlay),
        });
      }
    }
    fs.writeFileSync(DOWNLOADS_STATE_FILE, JSON.stringify(persistList, null, 2), 'utf8');
  } catch {}
}

function loadSavedDownloads() {
  try {
    if (!fs.existsSync(DOWNLOADS_STATE_FILE)) return;
    const saved = JSON.parse(fs.readFileSync(DOWNLOADS_STATE_FILE, 'utf8'));
    if (!Array.isArray(saved)) return;
    for (const item of saved) {
      if (!item.fileName || !item.videoUrl) continue;
      const destPath = path.join(getDownloadsDir(), item.fileName);
      const partPath = `${destPath}.part`;
      if (fs.existsSync(destPath)) continue; // already finished
      if (!fs.existsSync(partPath)) continue; // partial file missing
      activeDownloads.set(item.fileName, {
        ...item,
        destPath,
        partPath,
        status: 'paused',
        speedMBs: 0,
        controllers: [],
        ffProc: null,
        paused: true,
        aborted: false,
        error: null,
      });
    }
  } catch {}
}
loadSavedDownloads();

function pauseAllDownloadsForExit() {
  for (const dl of activeDownloads.values()) {
    if (dl.status === 'downloading') {
      dl.paused = true;
      dl.status = 'paused';
      dl.speedMBs = 0;
      dl.controllers.forEach((c) => { try { c.abort(); } catch {} });
      if (dl.ffProc) { try { dl.ffProc.kill('SIGKILL'); } catch {} }
    }
  }
  saveDownloadsState();
}

function sanitizeFileName(name) {
  return String(name || 'video.mkv').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
}

function listAllDownloads() {
  const result = [];
  const activeNames = new Set();

  for (const dl of activeDownloads.values()) {
    activeNames.add(dl.fileName);
    result.push({
      id: dl.id,
      title: dl.title,
      fileName: dl.fileName,
      localUrl: `local://${encodeURIComponent(dl.fileName)}`,
      status: dl.status,
      percent: dl.percentOverride !== null && dl.percentOverride !== undefined
        ? dl.percentOverride
        : (dl.totalBytes > 0 ? Math.min(100, Math.round((dl.downloadedBytes / dl.totalBytes) * 100)) : 0),
      downloadedMB: +(dl.downloadedBytes / (1024 * 1024)).toFixed(1),
      totalMB: +(dl.totalBytes / (1024 * 1024)).toFixed(1),
      speedMBs: +dl.speedMBs.toFixed(1),
      autoPlay: dl.autoPlay,
      error: dl.error || null,
    });
  }

  try {
    const dlDir = getDownloadsDir();
    const files = fs.readdirSync(dlDir);
    for (const f of files) {
      if (f.endsWith('.part') || activeNames.has(f)) continue;
      const ext = path.extname(f).toLowerCase();
      if (!VIDEO_EXTS.has(ext)) continue;
      const full = path.join(dlDir, f);
      const stat = fs.statSync(full);
      result.push({
        id: `file-${f}`,
        title: f.replace(/\.[^.]+$/, ''),
        fileName: f,
        localUrl: `local://${encodeURIComponent(f)}`,
        status: 'completed',
        percent: 100,
        downloadedMB: +(stat.size / (1024 * 1024)).toFixed(1),
        totalMB: +(stat.size / (1024 * 1024)).toFixed(1),
        speedMBs: 0,
        autoPlay: false,
        modifiedAt: stat.mtime.toISOString(),
      });
    }
  } catch {}

  return result;
}

async function startFastDownload({ url, title, quality = 'copy', autoPlay = true }) {
  const resolved = await resolvePlayableFromUrl(url);
  if (!resolved.videoUrl) {
    throw new Error('এই ফোল্ডারে সরাসরি কোনো ভিডিও ফাইল পাওয়া যায়নি। ভেতরে ঢুকে এপিসোড বেছে নিন।');
  }

  const videoUrl = new URL(resolved.videoUrl).href;
  const rawName = resolved.videoName || decodeURIComponent(path.basename(new URL(videoUrl).pathname)) || `${title || 'movie'}.mkv`;
  const baseNoExt = rawName.replace(/\.[^.]+$/, '');
  const fileName = quality === 'copy'
    ? sanitizeFileName(rawName)
    : sanitizeFileName(`${baseNoExt} [${quality}].mp4`);
  const destPath = path.join(getDownloadsDir(), fileName);
  const partPath = `${destPath}.part`;

  if (fs.existsSync(destPath) && !activeDownloads.has(fileName)) {
    return {
      alreadyDownloaded: true,
      id: `file-${fileName}`,
      title: title || fileName,
      fileName,
      localUrl: `local://${encodeURIComponent(fileName)}`,
    };
  }

  if (activeDownloads.has(fileName)) {
    const existing = activeDownloads.get(fileName);
    existing.autoPlay = existing.autoPlay || autoPlay;
    if (existing.status === 'paused') {
      if (existing.quality === '1080p' || existing.quality === '720p') runFfmpegDownloadWorker(existing);
      else runDownloadWorker(existing);
    }
    return { id: existing.id, fileName, localUrl: `local://${encodeURIComponent(fileName)}`, status: existing.status };
  }

  const dl = {
    id: `dl-${Date.now()}`,
    title: `${title || baseNoExt}${quality !== 'copy' ? ` (${quality})` : ''}`,
    fileName,
    videoUrl,
    quality,
    destPath,
    partPath,
    status: 'downloading',
    totalBytes: 0,
    downloadedBytes: 0,
    percentOverride: null,
    speedMBs: 0,
    autoPlay: Boolean(autoPlay),
    controllers: [],
    ffProc: null,
    chunks: null,
    paused: false,
    aborted: false,
    error: null,
  };
  activeDownloads.set(fileName, dl);

  if (quality === '1080p' || quality === '720p') {
    runFfmpegDownloadWorker(dl);
  } else {
    runDownloadWorker(dl);
  }

  return {
    alreadyDownloaded: false,
    id: dl.id,
    title: dl.title,
    fileName,
    localUrl: `local://${encodeURIComponent(fileName)}`,
    status: 'downloading',
  };
}

function runFfmpegDownloadWorker(dl) {
  dl.status = 'downloading';
  dl.paused = false;
  dl.aborted = false;

  (async () => {
    const probe = await probeMedia(dl.videoUrl);
    const totalDur = probe.duration || 0;
    const is720 = dl.quality === '720p';
    const hw = detectedHwEncoder || 'libx264';
    const scaleFilter = is720 ? 'scale=-2:720,format=nv12' : 'format=nv12';

    const args = ['-hide_banner', '-y', '-i', dl.videoUrl, '-map', '0:v:0', '-map', '0:a:0?'];
    if (hw === 'h264_qsv') {
      args.push('-vf', scaleFilter, '-c:v', 'h264_qsv', '-preset', 'faster', '-global_quality', is720 ? '23' : '18', '-look_ahead', '0');
    } else if (hw === 'h264_nvenc') {
      args.push('-vf', scaleFilter, '-c:v', 'h264_nvenc', '-preset', 'p3', '-cq', is720 ? '23' : '18');
    } else if (hw === 'h264_amf') {
      args.push('-vf', scaleFilter, '-c:v', 'h264_amf', '-quality', 'speed');
    } else {
      args.push('-vf', is720 ? 'scale=-2:720,format=yuv420p' : 'format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', is720 ? '23' : '19');
    }
    args.push(
      '-c:a', 'aac', '-ac', '2', '-ar', '48000', '-b:a', '192k',
      '-avoid_negative_ts', 'make_zero',
      '-movflags', '+faststart', '-f', 'mp4', dl.partPath
    );

    const ff = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    dl.ffProc = ff;
    activeFfmpegProcs.add(ff);

    let lastSize = 0;
    let lastTime = Date.now();
    const timer = setInterval(() => {
      try {
        if (fs.existsSync(dl.partPath)) {
          const sz = fs.statSync(dl.partPath).size;
          dl.downloadedBytes = sz;
          const now = Date.now();
          const dt = (now - lastTime) / 1000;
          if (dt > 0) {
            dl.speedMBs = Math.max(0, (sz - lastSize) / (1024 * 1024) / dt);
            lastSize = sz;
            lastTime = now;
          }
        }
      } catch {}
    }, 900);

    ff.stderr.on('data', (chunk) => {
      const m = chunk.toString().match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (m && totalDur > 0) {
        const sec = parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseFloat(m[3]);
        dl.percentOverride = Math.min(99, Math.round((sec / totalDur) * 100));
        if (dl.percentOverride > 2 && dl.downloadedBytes > 0) {
          dl.totalBytes = Math.round(dl.downloadedBytes / (dl.percentOverride / 100));
        }
      }
    });

    ff.on('close', (code) => {
      clearInterval(timer);
      activeFfmpegProcs.delete(ff);
      dl.ffProc = null;
      if (dl.aborted) {
        try { fs.unlinkSync(dl.partPath); } catch {}
        activeDownloads.delete(dl.fileName);
        return;
      }
      if (code === 0 && fs.existsSync(dl.partPath)) {
        fs.renameSync(dl.partPath, dl.destPath);
        dl.status = 'completed';
        dl.percentOverride = 100;
        dl.speedMBs = 0;
      } else {
        dl.status = 'error';
        dl.error = 'এনকোড ডাউনলোড ব্যর্থ হয়েছে';
        try { fs.unlinkSync(dl.partPath); } catch {}
      }
      setTimeout(() => {
        if (activeDownloads.get(dl.fileName) === dl) activeDownloads.delete(dl.fileName);
      }, 15000);
    });
  })();
}

function runDownloadWorker(dl) {
  dl.status = 'downloading';
  dl.paused = false;
  dl.aborted = false;
  dl.controllers = [];

  (async () => {
    let lastBytes = dl.downloadedBytes;
    let lastTime = Date.now();
    let tickCount = 0;
    const speedTimer = setInterval(() => {
      const now = Date.now();
      const dt = (now - lastTime) / 1000;
      if (dt > 0) {
        dl.speedMBs = Math.max(0, (dl.downloadedBytes - lastBytes) / (1024 * 1024) / dt);
        lastBytes = dl.downloadedBytes;
        lastTime = now;
      }
      if (++tickCount % 2 === 0) saveDownloadsState();
    }, 800);

    let fd = null;
    try {
      if (!dl.chunks) {
        const headRes = await fetch(dl.videoUrl, { method: 'HEAD' });
        const contentLen = parseInt(headRes.headers.get('content-length') || '0', 10);
        const acceptRanges = (headRes.headers.get('accept-ranges') || '').toLowerCase();
        dl.totalBytes = contentLen;

        const useMultiThread = contentLen > 8 * 1024 * 1024 && acceptRanges !== 'none';
        if (useMultiThread) {
          const THREADS = 6;
          const chunkSize = Math.ceil(contentLen / THREADS);
          dl.chunks = [];
          for (let i = 0; i < THREADS; i++) {
            const start = i * chunkSize;
            const end = Math.min(contentLen - 1, start + chunkSize - 1);
            if (start <= end) dl.chunks.push({ start, end, current: start });
          }
        } else {
          dl.chunks = [{ start: 0, end: contentLen > 0 ? contentLen - 1 : -1, current: 0, single: true }];
        }
        fd = fs.openSync(dl.partPath, 'w');
      } else {
        fd = fs.openSync(dl.partPath, fs.existsSync(dl.partPath) ? 'r+' : 'w');
      }

      const tasks = dl.chunks
        .filter((ch) => ch.single || ch.current <= ch.end)
        .map(async (ch) => {
          const ctrl = new AbortController();
          dl.controllers.push(ctrl);
          const headers = { 'User-Agent': 'FTPFlixDesktop/1.0' };
          if (!ch.single) {
            headers.Range = `bytes=${ch.current}-${ch.end}`;
          } else if (ch.current > 0) {
            headers.Range = `bytes=${ch.current}-`;
          }
          const res = await fetch(dl.videoUrl, { headers, signal: ctrl.signal });
          if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
          if (!dl.totalBytes) dl.totalBytes = parseInt(res.headers.get('content-length') || '0', 10);

          const reader = res.body.getReader();
          while (true) {
            if (dl.aborted || dl.paused) break;
            const { done, value } = await reader.read();
            if (done) break;
            const buf = Buffer.from(value);
            fs.writeSync(fd, buf, 0, buf.length, ch.current);
            ch.current += buf.length;
            dl.downloadedBytes += buf.length;
          }
        });

      await Promise.all(tasks);
      if (fd !== null) { fs.closeSync(fd); fd = null; }

      if (dl.aborted) {
        try { fs.unlinkSync(dl.partPath); } catch {}
        activeDownloads.delete(dl.fileName);
        saveDownloadsState();
        return;
      }

      if (dl.paused) {
        dl.status = 'paused';
        dl.speedMBs = 0;
        saveDownloadsState();
        return;
      }

      fs.renameSync(dl.partPath, dl.destPath);
      dl.status = 'completed';
      dl.speedMBs = 0;
      saveDownloadsState();
      setTimeout(() => {
        if (activeDownloads.get(dl.fileName) === dl) activeDownloads.delete(dl.fileName);
      }, 15000);
    } catch (err) {
      if (fd !== null) { try { fs.closeSync(fd); } catch {} fd = null; }
      if (dl.paused) {
        dl.status = 'paused';
        dl.speedMBs = 0;
        saveDownloadsState();
        return;
      }
      if (!dl.aborted) {
        dl.status = 'error';
        dl.error = err.message || 'ডাউনলোড ব্যর্থ হয়েছে';
      }
      try { fs.unlinkSync(dl.partPath); } catch {}
      saveDownloadsState();
      setTimeout(() => {
        if (activeDownloads.get(dl.fileName) === dl) activeDownloads.delete(dl.fileName);
      }, 10000);
    } finally {
      clearInterval(speedTimer);
    }
  })();
}

async function discoverServerCategories(name, rawUrl, groupHint = 'auto') {
  let cleanUrl = rawUrl.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = `http://${cleanUrl}`;
  if (!cleanUrl.endsWith('/')) {
    const u = new URL(cleanUrl);
    if (!path.extname(u.pathname)) cleanUrl += '/';
  }
  if (!isAllowedFtpUrl(cleanUrl)) {
    throw new Error('সঠিক http:// বা https:// সার্ভার লিংক দিন।');
  }

  const serverId = `srv-${Date.now()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let html = '';
  try {
    const res = await fetch(cleanUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'DhakaFlixDesktop/1.0' },
    });
    if (!res.ok) throw new Error(`সার্ভার রেসপন্স করেনি (HTTP ${res.status})`);
    html = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const categories = [];
  const seenUrls = new Set();

  // Check if this URL is an h5ai / Apache / Nginx directory listing
  const isDirListing = html.includes('h5ai') || html.includes('Parent Directory') || html.includes('Index of ');
  if (isDirListing) {
    const entries = parseH5aiHtml(html, cleanUrl);
    const dirs = entries.filter((e) => e.isDir);
    if (dirs.length > 0 && dirs.length <= 25 && groupHint === 'auto') {
      dirs.forEach((d, idx) => {
        const grp = /series|tv|anime|cartoon|show|drama|korean|documentary|wwe/i.test(d.name) ? 'series' : 'movies';
        categories.push({
          id: `${serverId}-c${idx}`,
          name: d.name,
          group: grp,
          url: d.url,
          serverId,
          serverName: name,
        });
      });
    } else {
      categories.push({
        id: `${serverId}-root`,
        name: name,
        group: groupHint === 'series' ? 'series' : 'movies',
        url: cleanUrl,
        serverId,
        serverName: name,
      });
    }
  } else {
    // Portal homepage (like DhakaFlix / CircleFTP / SamOnline): extract directory links
    const linkRegex = /<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    let idx = 0;
    while ((m = linkRegex.exec(html)) !== null) {
      const href = m[1].trim();
      const label = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, '').trim());
      if (!href || !label || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) continue;
      if (/home|contact|about|login|register|facebook|youtube|telegram|privacy|terms/i.test(label)) continue;
      let absUrl;
      try { absUrl = new URL(href, cleanUrl).toString(); } catch { continue; }
      if (!isAllowedFtpUrl(absUrl) || seenUrls.has(absUrl)) continue;
      if (!absUrl.endsWith('/') && !/movie|series|tv|anime|hindi|english|bangla|south|korean|drama|flix/i.test(absUrl + ' ' + label)) continue;
      seenUrls.add(absUrl);
      const grp = groupHint !== 'auto'
        ? groupHint
        : (/series|tv|anime|cartoon|show|drama|korean|documentary|wwe/i.test(label) ? 'series' : 'movies');
      categories.push({
        id: `${serverId}-c${idx++}`,
        name: label.slice(0, 48),
        group: grp,
        url: absUrl,
        serverId,
        serverName: name,
      });
      if (categories.length >= 30) break;
    }

    if (categories.length === 0) {
      categories.push({
        id: `${serverId}-root`,
        name: name,
        group: groupHint === 'series' ? 'series' : 'movies',
        url: cleanUrl,
        serverId,
        serverName: name,
      });
    }
  }

  return {
    id: serverId,
    name: name.trim(),
    url: cleanUrl,
    enabled: true,
    builtin: false,
    categories,
  };
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function parseSizeKB(sizeStr) {
  if (!sizeStr) return 0;
  const m = sizeStr.match(/([\d.]+)\s*(KB|MB|GB|B)?/i);
  if (!m) return 0;
  const val = parseFloat(m[1]);
  const unit = (m[2] || 'KB').toUpperCase();
  if (unit === 'GB') return val * 1024 * 1024;
  if (unit === 'MB') return val * 1024;
  if (unit === 'B') return val / 1024;
  return val;
}

function parseH5aiHtml(html, baseUrl) {
  const entries = [];
  const rowRegex = /<tr><td class="fb-i">[\s\S]*?<\/td><td class="fb-n"><a href="([^"]+)">([\s\S]*?)<\/a><\/td><td class="fb-d">([\s\S]*?)<\/td><td class="fb-s">([\s\S]*?)<\/td><\/tr>/gi;
  let match;
  while ((match = rowRegex.exec(html)) !== null) {
    const rawHref = match[1];
    const name = decodeHtmlEntities(match[2].trim());
    const modified = match[3].trim();
    const size = match[4].trim();

    if (rawHref === '..' || name === 'Parent Directory' || rawHref.startsWith('/_h5ai')) {
      continue;
    }

    let fullUrl;
    try {
      fullUrl = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }

    const isDir = rawHref.endsWith('/') || (!size && !path.extname(rawHref.split('?')[0]));
    const ext = isDir ? '' : path.extname(decodeURIComponent(new URL(fullUrl).pathname)).toLowerCase();

    let kind = 'other';
    if (isDir) kind = 'folder';
    else if (VIDEO_EXTS.has(ext)) kind = 'video';
    else if (IMAGE_EXTS.has(ext)) kind = 'image';
    else if (SUB_EXTS.has(ext)) kind = 'subtitle';

    entries.push({ name, url: fullUrl, isDir, kind, ext, modified, size, sizeKB: parseSizeKB(size) });
  }

  if (entries.length === 0) {
    const linkRegex = /<a\s+href="([^"]+)"[^>]*>([^<]+)<\/a>/gi;
    while ((match = linkRegex.exec(html)) !== null) {
      const rawHref = match[1];
      const name = decodeHtmlEntities(match[2].trim());
      if (!rawHref || rawHref.startsWith('?') || rawHref.startsWith('#') || rawHref === '../' || rawHref === '..' || rawHref.startsWith('/_h5ai') || name === 'Parent Directory') {
        continue;
      }
      let fullUrl;
      try {
        fullUrl = new URL(rawHref, baseUrl).toString();
      } catch {
        continue;
      }
      const isDir = rawHref.endsWith('/');
      const ext = isDir ? '' : path.extname(decodeURIComponent(new URL(fullUrl).pathname)).toLowerCase();
      let kind = 'other';
      if (isDir) kind = 'folder';
      else if (VIDEO_EXTS.has(ext)) kind = 'video';
      else if (IMAGE_EXTS.has(ext)) kind = 'image';
      else if (SUB_EXTS.has(ext)) kind = 'subtitle';
      entries.push({ name, url: fullUrl, isDir, kind, ext, modified: '', size: '', sizeKB: 0 });
    }
  }
  return entries;
}

async function fetchDirectory(url, bypassCache = false) {
  if (!isAllowedFtpUrl(url)) throw new Error('অবৈধ FTP ঠিকানা');
  const cached = dirCache.get(url);
  if (!bypassCache && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.entries;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'DhakaFlixDesktop/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const entries = parseH5aiHtml(html, url);
    dirCache.set(url, { ts: Date.now(), entries });
    return entries;
  } finally {
    clearTimeout(timer);
  }
}

function findLocalDownloadedMatch(remoteVideoName) {
  if (!remoteVideoName) return null;
  const exact = sanitizeFileName(remoteVideoName);
  const baseNoExt = remoteVideoName.replace(/\.[^.]+$/, '');
  const candidates = [
    exact,
    sanitizeFileName(`${baseNoExt} [1080p].mp4`),
    sanitizeFileName(`${baseNoExt} [720p].mp4`),
  ];
  for (const name of candidates) {
    const full = path.join(getDownloadsDir(), name);
    if (fs.existsSync(full)) {
      return { localUrl: `local://${encodeURIComponent(name)}`, fileName: name };
    }
  }
  return null;
}

async function resolvePlayableFromUrl(targetUrl) {
  if (isLocalDownloadPath(targetUrl)) {
    const localPath = resolveLocalDownloadPath(targetUrl);
    return {
      videoUrl: targetUrl,
      videoName: path.basename(localPath),
      subtitleUrl: null,
      isLocal: true,
      allVideos: [{ url: targetUrl, name: path.basename(localPath) }],
    };
  }
  if (isLocalTorrentStreamUrl(targetUrl)) {
    const u = new URL(targetUrl);
    const id = u.searchParams.get('id');
    const fileIdx = parseInt(u.searchParams.get('file') || '0', 10) || 0;
    const rec = activeTorrents.get(id);
    const file = rec?.files?.[fileIdx];
    const port = u.port || PORT;
    const allVids = (rec?.files || []).map((f, idx) => ({
      url: `http://127.0.0.1:${port}/api/torrent/stream?id=${encodeURIComponent(id)}&file=${idx}`,
      name: f.name,
      size: `${(f.length / (1024 * 1024)).toFixed(1)} MB`,
    }));
    return {
      videoUrl: targetUrl,
      videoName: file?.name || 'Torrent Video',
      subtitleUrl: null,
      allVideos: allVids.length > 0 ? allVids : [{ url: targetUrl, name: file?.name || 'Torrent Video' }],
    };
  }
  const ext = path.extname(decodeURIComponent(new URL(targetUrl).pathname)).toLowerCase();
  if (VIDEO_EXTS.has(ext)) {
    const rawName = decodeURIComponent(path.basename(new URL(targetUrl).pathname));
    const localHit = findLocalDownloadedMatch(rawName);
    let siblingVideos = [{ url: localHit ? localHit.localUrl : targetUrl, name: rawName }];
    try {
      const parentUrl = new URL('./', targetUrl).toString();
      const parentEntries = await fetchDirectory(parentUrl);
      const vids = parentEntries
        .filter((e) => e.kind === 'video')
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      if (vids.length > 1) {
        siblingVideos = vids.map((v) => {
          const hit = findLocalDownloadedMatch(v.name);
          return { url: hit ? hit.localUrl : v.url, name: v.name, size: v.size || '' };
        });
      }
    } catch {}
    return {
      videoUrl: localHit ? localHit.localUrl : targetUrl,
      videoName: rawName,
      subtitleUrl: null,
      isLocal: Boolean(localHit),
      allVideos: siblingVideos,
    };
  }

  const entries = await fetchDirectory(targetUrl);
  const videos = entries.filter((e) => e.kind === 'video').sort((a, b) => b.sizeKB - a.sizeKB);
  const subs = entries.filter((e) => e.kind === 'subtitle');
  const folders = entries.filter((e) => e.isDir);

  if (videos.length > 0) {
    const sortedPlaylist = [...videos].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    const chosen = videos.length > 1 ? sortedPlaylist[0] : videos[0];
    const localHit = findLocalDownloadedMatch(chosen.name);
    return {
      videoUrl: localHit ? localHit.localUrl : chosen.url,
      videoName: chosen.name,
      subtitleUrl: subs[0]?.url || null,
      isLocal: Boolean(localHit),
      allVideos: sortedPlaylist.map((v) => {
        const hit = findLocalDownloadedMatch(v.name);
        return { url: hit ? hit.localUrl : v.url, name: v.name, size: v.size || '' };
      }),
    };
  }

  if (folders.length === 1) {
    const subEntries = await fetchDirectory(folders[0].url);
    const subVideos = subEntries.filter((e) => e.kind === 'video').sort((a, b) => b.sizeKB - a.sizeKB);
    const subSubs = subEntries.filter((e) => e.kind === 'subtitle');
    if (subVideos.length > 0) {
      const localHit = findLocalDownloadedMatch(subVideos[0].name);
      return {
        videoUrl: localHit ? localHit.localUrl : subVideos[0].url,
        videoName: subVideos[0].name,
        subtitleUrl: subSubs[0]?.url || null,
        isLocal: Boolean(localHit),
        allVideos: subVideos,
      };
    }
  }

  return { videoUrl: null, subtitleUrl: null, allVideos: [], hasSubfolders: folders.length > 0 };
}

function launchExternalPlayer(videoUrl, subtitleUrl, playerPathOverride) {
  const playerPath = playerPathOverride || userData.settings.playerPath || (detectedPlayers[0] && detectedPlayers[0].path);
  if (!playerPath || !fs.existsSync(playerPath)) {
    throw new Error('কোনো এক্সটার্নাল প্লেয়ার পাওয়া যায়নি।');
  }
  const actualTarget = isLocalDownloadPath(videoUrl) ? resolveLocalDownloadPath(videoUrl) : videoUrl;
  const lower = playerPath.toLowerCase();
  const args = [actualTarget];
  if (subtitleUrl) {
    if (lower.includes('potplayer')) args.push(`/sub=${subtitleUrl}`);
    else if (lower.includes('vlc') || lower.includes('mpv')) args.push(`--sub-file=${subtitleUrl}`);
  }
  const child = spawn(playerPath, args, { detached: true, stdio: 'ignore' });
  child.unref();
  return path.basename(playerPath);
}

const LANG_MAP = {
  eng: 'English', en: 'English',
  hin: 'Hindi', hi: 'Hindi',
  ben: 'Bangla', bn: 'Bangla',
  tam: 'Tamil', ta: 'Tamil',
  tel: 'Telugu', te: 'Telugu',
  mal: 'Malayalam', ml: 'Malayalam',
  kan: 'Kannada', kn: 'Kannada',
  mar: 'Marathi', mr: 'Marathi',
  pan: 'Punjabi', pa: 'Punjabi',
  urd: 'Urdu', ur: 'Urdu',
  kor: 'Korean', ko: 'Korean',
  jpn: 'Japanese', ja: 'Japanese',
  chi: 'Chinese', zho: 'Chinese', zh: 'Chinese',
  spa: 'Spanish', es: 'Spanish',
  fre: 'French', fra: 'French', fr: 'French',
  ger: 'German', deu: 'German', de: 'German',
  ita: 'Italian', it: 'Italian',
  rus: 'Russian', ru: 'Russian',
  por: 'Portuguese', pt: 'Portuguese',
  ara: 'Arabic', ar: 'Arabic',
  tur: 'Turkish', tr: 'Turkish',
  tha: 'Thai', th: 'Thai',
  ind: 'Indonesian', id: 'Indonesian',
  vie: 'Vietnamese', vi: 'Vietnamese',
  per: 'Persian', fas: 'Persian', fa: 'Persian',
};

function formatLangName(code) {
  if (!code) return '';
  const clean = String(code).trim().toLowerCase();
  if (clean === 'und' || clean === 'unk') return '';
  return LANG_MAP[clean] || clean.toUpperCase();
}

function formatChannels(channels, layout) {
  if (layout && /7\.1/.test(layout)) return '7.1';
  if (layout && /5\.1/.test(layout)) return '5.1';
  if (channels === 8) return '7.1';
  if (channels === 6) return '5.1';
  if (channels === 2) return '2.0';
  if (channels === 1) return 'Mono';
  return '';
}

function buildTrackLabel(stream, idx, prefix) {
  const langName = formatLangName(stream.tags?.language);
  const rawTitle = (stream.tags?.title || '').trim();
  const ch = formatChannels(stream.channels, stream.channel_layout);
  // Ignore common uploader site watermarks when a real language exists
  const isWatermark = /mkvc|vegamovies|katmovie|filmyzilla|hdhub|bolly|pagal|mp4moviez|moviesmod|psa|yts|rarbg/i.test(rawTitle);

  if (langName) {
    if (rawTitle && !isWatermark && !rawTitle.toLowerCase().includes(langName.toLowerCase()) && rawTitle.length <= 24) {
      return ch ? `${langName} — ${rawTitle} (${ch})` : `${langName} — ${rawTitle}`;
    }
    return ch ? `${langName} (${ch})` : langName;
  }
  if (rawTitle && !isWatermark) {
    return ch && !rawTitle.includes(ch) ? `${rawTitle} (${ch})` : rawTitle;
  }
  return ch ? `${prefix} #${idx + 1} (${ch})` : `${prefix} #${idx + 1}`;
}

// --- FFprobe: inspect remote video duration, codecs, audio & subtitle tracks ---
function probeMedia(videoUrl) {
  if (probeCache.has(videoUrl)) return Promise.resolve(probeCache.get(videoUrl));
  if (!ffprobePath || !fs.existsSync(ffprobePath)) {
    return Promise.resolve({ duration: 0, videoCodec: 'unknown', audioTracks: [], subtitleTracks: [], canDirectPlay: false });
  }

  return new Promise((resolve) => {
    const inputSource = isLocalDownloadPath(videoUrl) ? resolveLocalDownloadPath(videoUrl) : new URL(videoUrl).href;
    const args = [
      '-v', 'quiet',
      '-analyzeduration', '2000000',
      '-probesize', '5000000',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      inputSource,
    ];
    const proc = spawn(ffprobePath, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    const timer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch {}
      resolve({ duration: 0, videoCodec: 'unknown', audioTracks: [], subtitleTracks: [], canDirectPlay: false });
    }, 10000);

    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.on('close', () => {
      clearTimeout(timer);
      try {
        const json = JSON.parse(out);
        const streams = json.streams || [];
        const duration = parseFloat(json.format?.duration) || 0;
        const videoStream = streams.find((s) => s.codec_type === 'video');
        const videoCodec = (videoStream?.codec_name || 'unknown').toLowerCase();

        const audioTracks = streams
          .filter((s) => s.codec_type === 'audio')
          .map((s, idx) => ({
            index: idx,
            streamIndex: s.index,
            codec: s.codec_name || '',
            language: formatLangName(s.tags?.language) || s.tags?.language || '',
            title: buildTrackLabel(s, idx, 'Audio'),
          }));

        const textSubCodecs = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text']);
        const subtitleTracks = streams
          .filter((s) => s.codec_type === 'subtitle' && textSubCodecs.has((s.codec_name || '').toLowerCase()))
          .map((s, idx) => ({
            index: idx,
            streamIndex: s.index,
            codec: s.codec_name || '',
            language: formatLangName(s.tags?.language) || s.tags?.language || '',
            title: buildTrackLabel(s, idx, 'Subtitle'),
          }));

        const ext = isLocalDownloadPath(videoUrl)
          ? path.extname(resolveLocalDownloadPath(videoUrl)).toLowerCase()
          : path.extname(decodeURIComponent(new URL(videoUrl).pathname)).toLowerCase();
        const firstAudioCodec = (audioTracks[0]?.codec || '').toLowerCase();
        const canDirectPlay =
          (ext === '.mp4' || ext === '.webm') &&
          (videoCodec === 'h264' || videoCodec === 'vp8' || videoCodec === 'vp9') &&
          (firstAudioCodec === 'aac' || firstAudioCodec === 'mp3' || firstAudioCodec === 'opus' || audioTracks.length === 0);

        const info = {
          duration,
          videoCodec,
          width: videoStream?.width || 0,
          height: videoStream?.height || 0,
          audioTracks,
          subtitleTracks,
          canDirectPlay,
        };
        probeCache.set(videoUrl, info);
        resolve(info);
      } catch {
        resolve({ duration: 0, videoCodec: 'unknown', audioTracks: [], subtitleTracks: [], canDirectPlay: false });
      }
    });
  });
}

function handleLocalFileStream(req, res, reqUrl) {
  const raw = reqUrl.searchParams.get('url');
  if (!isLocalDownloadPath(raw)) {
    res.writeHead(404);
    res.end('File not found');
    return;
  }
  const filePath = resolveLocalDownloadPath(raw);
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const contentType = ext === '.webm' ? 'video/webm' : 'video/mp4';

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : Math.min(total - 1, start + 4 * 1024 * 1024);
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

// --- FFmpeg Live Remux / GPU Hardware Transcode Stream ---
async function handleMediaStream(req, res, reqUrl) {
  const videoUrl = reqUrl.searchParams.get('url');
  const start = Math.max(0, parseFloat(reqUrl.searchParams.get('start') || '0') || 0);
  const audioIdx = Math.max(0, parseInt(reqUrl.searchParams.get('audio') || '0', 10) || 0);
  const quality = reqUrl.searchParams.get('quality') || 'auto'; // auto | 720p | copy

  if (!videoUrl || !isAllowedFtpUrl(videoUrl)) {
    res.writeHead(400);
    res.end('Invalid URL');
    return;
  }

  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    res.writeHead(500);
    res.end('FFmpeg not installed');
    return;
  }

  const isLocal = isLocalDownloadPath(videoUrl);
  const inputSource = isLocal ? resolveLocalDownloadPath(videoUrl) : new URL(videoUrl).href;
  const probe = await probeMedia(videoUrl);
  const isH264 = probe.videoCodec === 'h264';
  const isHevc = probe.videoCodec === 'hevc';
  // Only allow -c:v copy at start=0 when explicitly requested; seeking with -c:v copy causes 1.5-4s A/V desync in fragmented MP4!
  const copyVideo = start === 0 && (quality === 'copy' || (quality === 'auto' && isH264 && !detectedHwEncoder));

  const args = [
    '-hide_banner',
    '-loglevel', 'error',
    '-probesize', '2000000',
    '-analyzeduration', '2000000',
    '-fflags', '+discardcorrupt',
  ];

  if (!isLocal) {
    args.push(
      '-reconnect', '1',
      '-reconnect_streamed', '1',
      '-reconnect_on_network_error', '1',
      '-reconnect_on_http_error', '4xx,5xx',
      '-reconnect_delay_max', '3',
      '-rw_timeout', '15000000',
      '-thread_queue_size', '1024'
    );
  }

  if (start > 0) {
    args.push('-ss', String(start));
  }

  args.push('-i', inputSource);
  args.push('-map', '0:v:0');
  args.push('-map', `0:a:${audioIdx}?`);

  if (copyVideo) {
    args.push('-c:v', 'copy');
    if (isHevc) {
      args.push('-tag:v', 'hvc1');
    }
  } else {
    const scaleFilter = quality === '720p' ? 'scale=-2:720,format=nv12' : 'format=nv12';
    const hw = detectedHwEncoder || 'libx264';

    if (hw === 'h264_qsv') {
      args.push(
        '-vf', scaleFilter,
        '-c:v', 'h264_qsv',
        '-bf', '0',
        '-preset', quality === '720p' ? 'veryfast' : 'faster',
        '-global_quality', quality === '720p' ? '23' : '17',
        '-look_ahead', '0',
        '-maxrate', quality === '720p' ? '4000k' : '18000k',
        '-bufsize', quality === '720p' ? '8000k' : '30000k',
        '-g', '48'
      );
    } else if (hw === 'h264_nvenc') {
      args.push(
        '-vf', scaleFilter,
        '-c:v', 'h264_nvenc',
        '-bf', '0',
        '-preset', quality === '720p' ? 'p2' : 'p4',
        '-rc', 'vbr',
        '-cq', quality === '720p' ? '23' : '17',
        '-maxrate', quality === '720p' ? '4000k' : '18000k',
        '-bufsize', quality === '720p' ? '8000k' : '30000k',
        '-g', '48'
      );
    } else if (hw === 'h264_amf') {
      args.push(
        '-vf', scaleFilter,
        '-c:v', 'h264_amf',
        '-bf', '0',
        '-quality', quality === '720p' ? 'speed' : 'balanced',
        '-rc', 'vbr_latency',
        '-b:v', quality === '720p' ? '3500k' : '14000k',
        '-g', '48'
      );
    } else {
      const cpuFilter = quality === '720p' ? 'scale=-2:720,format=yuv420p' : 'format=yuv420p';
      args.push(
        '-vf', cpuFilter,
        '-c:v', 'libx264',
        '-bf', '0',
        '-preset', 'ultrafast',
        '-crf', quality === '720p' ? '23' : '18',
        '-maxrate', quality === '720p' ? '4000k' : '16000k',
        '-bufsize', quality === '720p' ? '8000k' : '24000k',
        '-g', '48',
        '-threads', '0'
      );
    }
  }

  args.push(
    '-c:a', 'aac',
    '-ac', '2',
    '-ar', '48000',
    '-b:a', '192k',
    '-avoid_negative_ts', 'make_zero',
    '-max_muxing_queue_size', '4096',
    '-f', 'mp4',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
    'pipe:1'
  );

  res.writeHead(200, {
    'Content-Type': 'video/mp4',
    'Cache-Control': 'no-cache, no-store',
    'Transfer-Encoding': 'chunked',
  });

  const ff = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  activeFfmpegProcs.add(ff);

  ff.stdout.pipe(res);

  const cleanup = () => {
    activeFfmpegProcs.delete(ff);
    if (!ff.killed) {
      try { ff.kill('SIGKILL'); } catch {}
    }
  };

  req.on('close', cleanup);
  res.on('close', cleanup);
  ff.on('exit', () => activeFfmpegProcs.delete(ff));
  ff.on('error', () => {
    cleanup();
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
}

// --- Subtitle to WebVTT Converter ---
function handleSubtitleStream(req, res, reqUrl) {
  const videoUrl = reqUrl.searchParams.get('url');
  const subStreamIdx = reqUrl.searchParams.get('stream');
  const externalSubUrl = reqUrl.searchParams.get('external');
  const start = Math.max(0, parseFloat(reqUrl.searchParams.get('start') || '0') || 0);

  const sourceUrl = externalSubUrl || videoUrl;
  if (!sourceUrl || !isAllowedFtpUrl(sourceUrl) || !ffmpegPath) {
    res.writeHead(400);
    res.end('');
    return;
  }

  const isLocal = isLocalDownloadPath(sourceUrl);
  const inputSource = isLocal ? resolveLocalDownloadPath(sourceUrl) : new URL(sourceUrl).href;
  const args = [
    '-hide_banner',
    '-loglevel', 'error',
    '-probesize', '1500000',
    '-analyzeduration', '1500000',
  ];
  if (!isLocal) {
    args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '3');
  }
  if (start > 0) args.push('-ss', String(start));
  args.push('-i', inputSource);
  if (!externalSubUrl && subStreamIdx !== null && subStreamIdx !== '') {
    args.push('-map', `0:${subStreamIdx}`);
  }
  args.push('-f', 'webvtt', 'pipe:1');

  res.writeHead(200, { 'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': 'no-cache' });
  const ff = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'ignore'] });
  activeFfmpegProcs.add(ff);
  ff.stdout.pipe(res);

  const cleanup = () => {
    activeFfmpegProcs.delete(ff);
    if (!ff.killed) try { ff.kill('SIGKILL'); } catch {}
  };
  req.on('close', cleanup);
  ff.on('exit', () => activeFfmpegProcs.delete(ff));
}

// --- Background Library Indexer ---
const indexState = {
  running: false,
  totalCategories: 0,
  doneCategories: 0,
  scannedFolders: 0,
  foundItems: 0,
  currentCategory: '',
  error: null,
  abortFlag: false,
};

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      if (indexState.abortFlag) return;
      const current = items[idx++];
      try { await worker(current); } catch {}
    }
  });
  await Promise.all(runners);
}

function isGroupingFolder(name) {
  const n = name.trim();
  if (/^\(\d{4}\)/.test(n)) return true;
  if (/^\d{4}\s*[-–]\s*\d{4}/.test(n)) return true;
  if (/^\d{4}$/.test(n)) return true;
  if (/^(19|20)\d{2}\s+(&|and)\s+Before/i.test(n)) return true;
  if (/TV\s*Series\s*[★♥♦♠•]/i.test(n)) return true;
  if (/^[A-Z0-9]\s*[-–—]\s*[A-Z0-9]$/i.test(n)) return true;
  if (/^(English|Hindi|South|Bangla|Korean|Animation|Anime|Foreign|3D|Dual\s*Audio)/i.test(n) && !/\(\d{4}\)/.test(n)) return true;
  if (/^\(\d{4}\)\s*(&|and)\s*Before/i.test(n)) return true;
  return false;
}

async function startIndexing(categoryIds) {
  if (indexState.running) return;
  const allCats = getAllActiveCategories();
  const cats = categoryIds && categoryIds.length > 0
    ? allCats.filter((c) => categoryIds.includes(c.id))
    : allCats;

  indexState.running = true;
  indexState.abortFlag = false;
  indexState.totalCategories = cats.length;
  indexState.doneCategories = 0;
  indexState.scannedFolders = 0;
  indexState.foundItems = 0;
  indexState.currentCategory = '';
  indexState.error = null;

  const newItemsMap = new Map();
  if (categoryIds && categoryIds.length > 0) {
    for (const item of libraryIndex.items) {
      if (!categoryIds.includes(item.categoryId)) newItemsMap.set(item.url, item);
    }
  }

  try {
    for (const cat of cats) {
      if (indexState.abortFlag) break;
      indexState.currentCategory = cat.name;

      let topEntries = [];
      try {
        topEntries = await fetchDirectory(cat.url, true);
        indexState.scannedFolders++;
      } catch {
        indexState.doneCategories++;
        continue;
      }

      const subFoldersToScan = [];
      for (const entry of topEntries) {
        if (entry.kind === 'video') {
          newItemsMap.set(entry.url, {
            name: entry.name, url: entry.url, type: 'video', group: cat.group,
            categoryId: cat.id, categoryName: cat.name, serverId: cat.serverId, serverName: cat.serverName,
            modified: entry.modified, size: entry.size, poster: null,
          });
          indexState.foundItems = newItemsMap.size;
        } else if (entry.isDir) {
          if (isGroupingFolder(entry.name)) {
            subFoldersToScan.push({ url: entry.url, label: entry.name });
          } else {
            newItemsMap.set(entry.url, {
              name: entry.name, url: entry.url, type: cat.group === 'series' ? 'series' : 'movie',
              group: cat.group, categoryId: cat.id, categoryName: cat.name, serverId: cat.serverId, serverName: cat.serverName,
              modified: entry.modified, size: '', poster: `${entry.url}a_AL_.jpg`,
            });
            indexState.foundItems = newItemsMap.size;
          }
        }
      }

      await runPool(subFoldersToScan, 10, async (folder) => {
        const children = await fetchDirectory(folder.url, true);
        indexState.scannedFolders++;
        for (const child of children) {
          if (child.isDir) {
            newItemsMap.set(child.url, {
              name: child.name, url: child.url, type: cat.group === 'series' ? 'series' : 'movie',
              group: cat.group, categoryId: cat.id, categoryName: cat.name, serverId: cat.serverId, serverName: cat.serverName,
              subGroup: folder.label, modified: child.modified, size: '', poster: `${child.url}a_AL_.jpg`,
            });
          } else if (child.kind === 'video') {
            newItemsMap.set(child.url, {
              name: child.name, url: child.url, type: 'video', group: cat.group,
              categoryId: cat.id, categoryName: cat.name, serverId: cat.serverId, serverName: cat.serverName,
              subGroup: folder.label, modified: child.modified, size: child.size, poster: null,
            });
          }
        }
        indexState.foundItems = newItemsMap.size;
      });

      indexState.doneCategories++;
      libraryIndex = { updatedAt: new Date().toISOString(), items: Array.from(newItemsMap.values()) };
      saveLibraryIndex(libraryIndex);
    }
  } catch (err) {
    indexState.error = err.message;
  } finally {
    indexState.running = false;
    indexState.currentCategory = '';
  }
}

// --- Trending Hero Engine (Matches live Trending English, Hindi, TV Series & Anime with Server) ---
let trendingCache = null;
try {
  if (fs.existsSync(TRENDING_CACHE_FILE)) {
    trendingCache = JSON.parse(fs.readFileSync(TRENDING_CACHE_FILE, 'utf8'));
  }
} catch {}

function normalizeTitle(raw) {
  return String(raw || '')
    .replace(/\(\d{4}\).*$/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\b(1080p|720p|480p|2160p|4k|bluray|web-?dl|webrip|hdrip|hdcam|x264|x265|hevc|dual\s*audio|hindi|english|dubbed|msubs|esub|amzn|nf|season\s*\d+|s\d+e?\d*)\b.*/gi, '')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function extractYear(raw) {
  const m = String(raw || '').match(/\b(19\d{2}|20\d{2})\b/);
  return m ? m[1] : '';
}

async function fetchJsonSafe(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'FTPFlixDesktop/1.0' } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Quick-collect candidate items from server (uses libraryIndex if populated, or fast-scans latest folders)
async function getServerPoolForTrending() {
  if (libraryIndex.items && libraryIndex.items.length >= 200) {
    return libraryIndex.items;
  }

  const pool = [];
  const cats = getAllActiveCategories();
  const quickTargets = [
    cats.find((c) => /english movies.*1080p/i.test(c.name)) || cats.find((c) => /english movies/i.test(c.name)),
    cats.find((c) => /hindi movies/i.test(c.name)),
    cats.find((c) => /tv.*web.*series/i.test(c.name)),
    cats.find((c) => /anime|cartoon/i.test(c.name)),
  ].filter(Boolean);

  await Promise.all(quickTargets.map(async (cat) => {
    try {
      const top = await fetchDirectory(cat.url);
      const dirs = top.filter((e) => e.isDir);
      // If grouping folders (years or A-Z), pick latest 2 years or first 2 groups
      const yearDirs = dirs
        .filter((d) => /\b(2026|2025|2024)\b/.test(d.name))
        .sort((a, b) => b.name.localeCompare(a.name))
        .slice(0, 2);

      const scanList = yearDirs.length > 0 ? yearDirs : dirs.slice(0, 4);
      if (scanList.length === 0) return;

      const isGrouping = dirs.some((d) => isGroupingFolder(d.name));
      if (!isGrouping) {
        dirs.slice(0, 80).forEach((d) => {
          pool.push({
            name: d.name, url: d.url, group: cat.group, categoryId: cat.id,
            categoryName: cat.name, serverId: cat.serverId, serverName: cat.serverName,
            modified: d.modified, poster: `${d.url}a_AL_.jpg`,
          });
        });
      } else {
        await Promise.all(scanList.map(async (sub) => {
          try {
            const children = await fetchDirectory(sub.url);
            children.filter((c) => c.isDir).forEach((c) => {
              pool.push({
                name: c.name, url: c.url, group: cat.group, categoryId: cat.id,
                categoryName: cat.name, serverId: cat.serverId, serverName: cat.serverName,
                modified: c.modified, poster: `${c.url}a_AL_.jpg`,
              });
            });
          } catch {}
        }));
      }
    } catch {}
  }));

  return pool;
}

async function buildTrendingHero(forceRefresh = false) {
  const TTL = 30 * 60 * 1000;
  if (!forceRefresh && trendingCache && trendingCache.items?.length > 0 && Date.now() - trendingCache.ts < TTL) {
    return trendingCache.items;
  }

  const [serverPool, cinMovies, cinSeries, cinAnime] = await Promise.all([
    getServerPoolForTrending(),
    fetchJsonSafe('https://v3-cinemeta.strem.io/catalog/movie/top.json', 8000),
    fetchJsonSafe('https://v3-cinemeta.strem.io/catalog/series/top.json', 8000),
    fetchJsonSafe('https://v3-cinemeta.strem.io/catalog/series/top/genre=Animation.json', 8000),
  ]);

  // Build fast lookup map of server items by normalized title
  const byNormTitle = new Map();
  for (const item of serverPool) {
    const key = normalizeTitle(item.name);
    if (!key || key.length < 2) continue;
    if (!byNormTitle.has(key)) byNormTitle.set(key, []);
    byNormTitle.get(key).push(item);
  }

  function findBestServerMatch(title, year, preferGroup, preferCatRegex) {
    const norm = normalizeTitle(title);
    if (!norm || norm.length < 2) return null;
    const candidates = byNormTitle.get(norm);
    if (!candidates || candidates.length === 0) return null;
    // Score candidates: prefer matching category/group + 1080p + matching year
    const scored = candidates.map((c) => {
      let score = 0;
      if (preferGroup && c.group === preferGroup) score += 10;
      if (preferCatRegex && preferCatRegex.test(c.categoryName || '')) score += 15;
      if (/1080p/i.test(c.name) || /1080p/i.test(c.categoryName || '')) score += 4;
      if (year && extractYear(c.name) === String(year).slice(0, 4)) score += 6;
      return { item: c, score };
    }).sort((a, b) => b.score - a.score);
    return scored[0]?.item || null;
  }

  const heroSlides = [];
  const usedUrls = new Set();

  function addSlide(meta, serverItem, heroCategory) {
    if (!serverItem || usedUrls.has(serverItem.url)) return false;
    usedUrls.add(serverItem.url);
    heroSlides.push({
      heroCategory, // english | hindi | series | anime
      title: meta.name || serverItem.name,
      serverTitle: serverItem.name,
      url: serverItem.url,
      group: serverItem.group,
      categoryName: serverItem.categoryName || '',
      serverId: serverItem.serverId || 'dhakaflix',
      serverName: serverItem.serverName || 'DhakaFlix',
      year: (meta.year || extractYear(serverItem.name) || '').toString().slice(0, 4),
      rating: meta.imdbRating || '',
      genres: (meta.genres || []).slice(0, 3),
      description: (meta.description || '').slice(0, 220),
      backdrop: meta.background || meta.poster || serverItem.poster || '',
      poster: meta.poster || serverItem.poster || '',
    });
    return true;
  }

  // 1. Trending English Movies (from Cinemeta Top Movies matched with Server)
  let engCount = 0;
  for (const meta of (cinMovies?.metas || [])) {
    if (engCount >= 5) break;
    const match = findBestServerMatch(meta.name, meta.year, 'movies', /english|imdb/i);
    if (match && addSlide(meta, match, 'english')) engCount++;
  }

  // 2. Trending TV Series (from Cinemeta Top Series matched with Server)
  let seriesCount = 0;
  for (const meta of (cinSeries?.metas || [])) {
    if (seriesCount >= 4) break;
    const match = findBestServerMatch(meta.name, meta.year, 'series', /tv.*web|korean/i);
    if (match && addSlide(meta, match, 'series')) seriesCount++;
  }

  // 3. Trending Anime (from Cinemeta Top Animation Series matched with Server)
  let animeCount = 0;
  for (const meta of (cinAnime?.metas || [])) {
    if (animeCount >= 4) break;
    const match = findBestServerMatch(meta.name, meta.year, 'series', /anime|cartoon/i);
    if (match && addSlide(meta, match, 'anime')) animeCount++;
  }

  // 4. Trending Hindi Movies (Newest Hindi movies on Server enriched with Cinemeta HD Backdrop & IMDb Rating!)
  const hindiPool = serverPool
    .filter((i) => /hindi\s*movies/i.test(i.categoryName || '') && !/dubbed/i.test(i.categoryName || ''))
    .sort((a, b) => (b.modified || '').localeCompare(a.modified || ''))
    .slice(0, 12);

  let hindiCount = 0;
  for (const hItem of hindiPool) {
    if (hindiCount >= 4) break;
    const cleanName = hItem.name.replace(/\(\d{4}\).*/, '').replace(/\[.*?\]/g, '').trim();
    const searchRes = await fetchJsonSafe(`https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(cleanName)}.json`, 4500);
    const yr = extractYear(hItem.name);
    const bestMeta = (searchRes?.metas || []).find((m) => !yr || String(m.year || '').startsWith(yr)) || searchRes?.metas?.[0];
    if (bestMeta) {
      if (addSlide(bestMeta, hItem, 'hindi')) hindiCount++;
    } else if (hindiCount < 2) {
      if (addSlide({ name: cleanName, year: yr, genres: ['Bollywood', 'Hindi'] }, hItem, 'hindi')) hindiCount++;
    }
  }

  // Fallback if English/Anime/Series had fewer matches (enrich latest items from server with Cinemeta)
  const fallbackTargets = [
    { cat: 'english', count: engCount, min: 3, filter: (i) => /english movies/i.test(i.categoryName || ''), type: 'movie' },
    { cat: 'series', count: seriesCount, min: 2, filter: (i) => /tv.*web/i.test(i.categoryName || ''), type: 'series' },
    { cat: 'anime', count: animeCount, min: 2, filter: (i) => /anime|cartoon/i.test(i.categoryName || ''), type: 'series' },
  ];

  for (const fb of fallbackTargets) {
    if (fb.count >= fb.min) continue;
    const candidates = serverPool
      .filter(fb.filter)
      .sort((a, b) => (b.modified || '').localeCompare(a.modified || ''))
      .slice(0, 6);
    for (const item of candidates) {
      if (fb.count >= fb.min) break;
      if (usedUrls.has(item.url)) continue;
      const cleanName = item.name.replace(/\(\d{4}\).*/, '').replace(/\[.*?\]/g, '').trim();
      const searchRes = await fetchJsonSafe(`https://v3-cinemeta.strem.io/catalog/${fb.type}/top/search=${encodeURIComponent(cleanName)}.json`, 4000);
      const bestMeta = searchRes?.metas?.[0] || { name: cleanName, year: extractYear(item.name) };
      if (addSlide(bestMeta, item, fb.cat)) fb.count++;
    }
  }

  // Interleave slides (English -> Hindi -> Series -> Anime) for variety!
  const buckets = {
    english: heroSlides.filter((s) => s.heroCategory === 'english'),
    hindi: heroSlides.filter((s) => s.heroCategory === 'hindi'),
    series: heroSlides.filter((s) => s.heroCategory === 'series'),
    anime: heroSlides.filter((s) => s.heroCategory === 'anime'),
  };
  const interleaved = [];
  for (let i = 0; i < 6; i++) {
    for (const k of ['english', 'hindi', 'series', 'anime']) {
      if (buckets[k][i]) interleaved.push(buckets[k][i]);
    }
  }

  trendingCache = { ts: Date.now(), items: interleaved };
  try { fs.writeFileSync(TRENDING_CACHE_FILE, JSON.stringify(trendingCache), 'utf8'); } catch {}
  return interleaved;
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!fullPath.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(fullPath, (err, content) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

function createAppServer() {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = reqUrl.pathname;

    try {
      if (pathname === '/api/info' && req.method === 'GET') {
        return sendJson(res, 200, {
          servers: userData.servers || DEFAULT_SERVERS,
          categories: getAllActiveCategories(),
          players: detectedPlayers,
          hasFfmpeg: Boolean(ffmpegPath && fs.existsSync(ffmpegPath)),
          hwEncoder: detectedHwEncoder,
          userData,
          indexInfo: { updatedAt: libraryIndex.updatedAt, totalItems: libraryIndex.items.length, ...indexState },
        });
      }

      if (pathname === '/api/servers/scan' && req.method === 'GET') {
        const found = await scanAvailableFtpServers();
        userData.settings.hasScannedServers = true;
        saveUserData(userData);
        return sendJson(res, 200, { found, totalChecked: KNOWN_FTP_SERVERS.length });
      }

      if (pathname === '/api/servers/add' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const { name, url, group } = body;
        if (!name || !url) return sendJson(res, 400, { error: 'সার্ভারের নাম এবং লিংক দিন।' });
        const newServer = await discoverServerCategories(name, url, group || 'auto');
        userData.servers = [...(userData.servers || DEFAULT_SERVERS), newServer];
        saveUserData(userData);
        return sendJson(res, 200, {
          server: newServer,
          servers: userData.servers,
          categories: getAllActiveCategories(),
        });
      }

      if (pathname === '/api/servers/remove' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const { id } = body;
        userData.servers = (userData.servers || []).filter((s) => s.id !== id);
        saveUserData(userData);
        libraryIndex.items = libraryIndex.items.filter((i) => i.serverId !== id);
        saveLibraryIndex(libraryIndex);
        return sendJson(res, 200, {
          servers: userData.servers,
          categories: getAllActiveCategories(),
        });
      }

      if (pathname === '/api/servers/toggle' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const { id } = body;
        userData.servers = (userData.servers || []).map((s) =>
          s.id === id ? { ...s, enabled: s.enabled === false ? true : false } : s
        );
        saveUserData(userData);
        return sendJson(res, 200, {
          servers: userData.servers,
          categories: getAllActiveCategories(),
        });
      }

      if (pathname === '/api/browse' && req.method === 'GET') {
        const targetUrl = reqUrl.searchParams.get('url');
        const refresh = reqUrl.searchParams.get('refresh') === '1';
        if (!targetUrl || !isAllowedFtpUrl(targetUrl)) return sendJson(res, 400, { error: 'সঠিক DhakaFlix লিংক দিন।' });
        const entries = await fetchDirectory(targetUrl, refresh);
        const poster = entries.find((e) => e.kind === 'image')?.url || null;

        // Attach up to 4 real movie posters for each subfolder (decoded URL match + live fallback for grouping folders!)
        const indexed = libraryIndex.items || [];
        const enriched = await Promise.all(entries.map(async (e, idx) => {
          if (!e.isDir) return e;
          const normDir = decodeURIComponent(e.url).toLowerCase();
          const collage = [];
          for (let i = 0; i < indexed.length && collage.length < 4; i++) {
            const it = indexed[i];
            if (it.poster && it.url) {
              const normIt = decodeURIComponent(it.url).toLowerCase();
              if (normIt.startsWith(normDir) && normIt !== normDir) {
                collage.push(it.poster);
              }
            }
          }
          // Live fallback for grouping folders not yet in index
          if (collage.length === 0 && idx < 40 && isGroupingFolder(e.name)) {
            try {
              const children = await fetchDirectory(e.url);
              children.filter((c) => c.isDir).slice(0, 4).forEach((c) => collage.push(`${c.url}a_AL_.jpg`));
            } catch {}
          }
          return collage.length > 0 ? { ...e, collage } : e;
        }));

        return sendJson(res, 200, { url: targetUrl, poster, entries: enriched });
      }

      if (pathname === '/api/play' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const { url, title, poster, categoryName, mode } = body;
        if (!url || !isAllowedFtpUrl(url)) return sendJson(res, 400, { error: 'অবৈধ লিংক।' });

        const resolved = await resolvePlayableFromUrl(url);
        if (!resolved.videoUrl) {
          return sendJson(res, 200, {
            action: 'browse',
            message: 'এই ফোল্ডারে একাধিক সিজন বা ফোল্ডার আছে। ভেতরে ঢুকে এপিসোড বেছে নিন।',
            url,
          });
        }

        userData.history = [
          {
            title: title || resolved.videoName || 'Untitled',
            url,
            videoUrl: resolved.videoUrl,
            poster: poster || null,
            categoryName: categoryName || '',
            watchedAt: new Date().toISOString(),
          },
          ...userData.history.filter((h) => h.videoUrl !== resolved.videoUrl),
        ].slice(0, 40);
        saveUserData(userData);

        const targetMode = mode || userData.settings.playerMode || 'inapp';
        if (targetMode === 'external') {
          const playerName = launchExternalPlayer(resolved.videoUrl, resolved.subtitleUrl);
          return sendJson(res, 200, { action: 'launched', playerName, videoUrl: resolved.videoUrl, videoName: resolved.videoName });
        }

        const probe = await probeMedia(resolved.videoUrl);
        return sendJson(res, 200, {
          action: 'inapp',
          videoUrl: resolved.videoUrl,
          videoName: resolved.videoName || title,
          subtitleUrl: resolved.subtitleUrl,
          episodes: resolved.allVideos || [],
          probe,
        });
      }

      if (pathname === '/api/media/probe' && req.method === 'GET') {
        const videoUrl = reqUrl.searchParams.get('url');
        if (!videoUrl || !isAllowedFtpUrl(videoUrl)) return sendJson(res, 400, { error: 'Invalid URL' });
        const info = await probeMedia(videoUrl);
        return sendJson(res, 200, info);
      }

      if (pathname === '/api/torrent/add' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const srvPort = req.socket.localPort || PORT;
        const result = await addTorrentSource(body, srvPort);
        return sendJson(res, 200, { torrent: result });
      }

      if (pathname === '/api/torrent/list' && req.method === 'GET') {
        const srvPort = req.socket.localPort || PORT;
        const list = Array.from(activeTorrents.values()).map((t) => getTorrentSummary(t, srvPort));
        return sendJson(res, 200, { torrents: list });
      }

      if (pathname === '/api/torrent/remove' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const t = activeTorrents.get(body.id);
        if (t) {
          try { t.torrent.destroy({ destroyStore: true }); } catch {}
          activeTorrents.delete(body.id);
        }
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/torrent/stream' && req.method === 'GET') {
        return handleTorrentHttpStream(req, res, reqUrl);
      }

      if (pathname === '/api/media/local-file' && req.method === 'GET') {
        return handleLocalFileStream(req, res, reqUrl);
      }

      if (pathname === '/api/media/stream' && req.method === 'GET') {
        return handleMediaStream(req, res, reqUrl);
      }

      if (pathname === '/api/media/subtitle' && req.method === 'GET') {
        return handleSubtitleStream(req, res, reqUrl);
      }

      if (pathname === '/api/downloads/list' && req.method === 'GET') {
        return sendJson(res, 200, { downloads: listAllDownloads(), downloadsDir: getDownloadsDir() });
      }

      if (pathname === '/api/downloads/start' && req.method === 'POST') {
        const body = await readJsonBody(req);
        if (!body.url || !isAllowedFtpUrl(body.url)) return sendJson(res, 400, { error: 'অবৈধ লিংক।' });
        const result = await startFastDownload({
          url: body.url,
          title: body.title,
          quality: body.quality || 'copy',
          autoPlay: body.autoPlay !== false,
        });
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/downloads/pause' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const dl = activeDownloads.get(body.fileName);
        if (dl && dl.status === 'downloading') {
          dl.paused = true;
          dl.status = 'paused';
          dl.speedMBs = 0;
          dl.controllers.forEach((c) => { try { c.abort(); } catch {} });
          saveDownloadsState();
        }
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/downloads/resume' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const dl = activeDownloads.get(body.fileName);
        if (dl && dl.status === 'paused') {
          if (dl.quality === '1080p' || dl.quality === '720p') runFfmpegDownloadWorker(dl);
          else runDownloadWorker(dl);
        }
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/downloads/cancel' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const dl = activeDownloads.get(body.fileName);
        if (dl) {
          dl.aborted = true;
          dl.paused = false;
          dl.controllers.forEach((c) => { try { c.abort(); } catch {} });
          if (dl.ffProc) { try { dl.ffProc.kill('SIGKILL'); } catch {} }
          try { fs.unlinkSync(dl.partPath); } catch {}
          activeDownloads.delete(body.fileName);
          saveDownloadsState();
        }
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/downloads/delete' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const dlDir = getDownloadsDir();
        const safe = path.normalize(path.join(dlDir, path.basename(body.fileName || '')));
        if (safe.startsWith(path.normalize(dlDir)) && fs.existsSync(safe)) {
          fs.unlinkSync(safe);
        }
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/trending-hero' && req.method === 'GET') {
        const refresh = reqUrl.searchParams.get('refresh') === '1';
        const serverId = reqUrl.searchParams.get('server') || 'all';
        let items = await buildTrendingHero(refresh);
        if (serverId !== 'all') {
          const targetSrv = (userData.servers || []).find((s) => s.id === serverId);
          const srvName = targetSrv?.name || '';
          items = items.filter((i) => (i.serverId || 'dhakaflix') === serverId || (srvName && i.serverName === srvName));
        }
        return sendJson(res, 200, { items });
      }

      if (pathname === '/api/series/details' && req.method === 'GET') {
        const targetUrl = reqUrl.searchParams.get('url');
        const rawTitle = reqUrl.searchParams.get('title') || '';
        if (!targetUrl || !isAllowedFtpUrl(targetUrl)) return sendJson(res, 400, { error: 'অবৈধ লিংক।' });

        const entries = await fetchDirectory(targetUrl);
        const poster = entries.find((e) => e.kind === 'image')?.url || `${targetUrl}a_AL_.jpg`;
        const directVideos = entries
          .filter((e) => e.kind === 'video')
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
        const subFolders = entries
          .filter((e) => e.isDir)
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

        const cleanName = (rawTitle || decodeURIComponent(path.basename(new URL(targetUrl).pathname)))
          .replace(/\(TV\s*Series.*?\)/gi, '')
          .replace(/\(\d{4}.*?\)/g, '')
          .replace(/\[.*?\]/g, '')
          .replace(/\b(1080p|720p|480p|dual\s*audio|multi\s*audio|hindi|english)\b/gi, '')
          .trim();

        // Fetch Cinemeta series metadata + first season episodes in parallel!
        const firstSeasonUrl = directVideos.length === 0 && subFolders.length > 0 ? subFolders[0].url : null;
        const [metaRes, firstSeasonEntries] = await Promise.all([
          cleanName
            ? fetchJsonSafe(`https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(cleanName)}.json`, 4500)
            : Promise.resolve(null),
          firstSeasonUrl ? fetchDirectory(firstSeasonUrl).catch(() => []) : Promise.resolve([]),
        ]);

        const bestMeta = metaRes?.metas?.[0] || {};
        const seasons = directVideos.length > 0
          ? [{ name: 'Season 1', url: targetUrl }]
          : subFolders.map((f) => ({ name: f.name, url: f.url }));

        const activeEpisodes = directVideos.length > 0
          ? directVideos
          : firstSeasonEntries
              .filter((e) => e.kind === 'video')
              .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

        return sendJson(res, 200, {
          url: targetUrl,
          title: bestMeta.name || cleanName || rawTitle,
          rawTitle: rawTitle || cleanName,
          poster: bestMeta.poster || poster,
          backdrop: bestMeta.background || poster,
          rating: bestMeta.imdbRating || '',
          year: (bestMeta.year || extractYear(rawTitle) || '').toString(),
          genres: (bestMeta.genres || []).slice(0, 5),
          description: bestMeta.description || '',
          seasons,
          episodes: activeEpisodes,
        });
      }

      if (pathname === '/api/home-shelves' && req.method === 'GET') {
        const serverId = reqUrl.searchParams.get('server') || 'all';
        let pool = libraryIndex.items || [];
        if (serverId !== 'all') {
          pool = pool.filter((item) => (item.serverId || 'dhakaflix') === serverId);
        }
        const sorted = [...pool].sort((a, b) => (b.modified || '').localeCompare(a.modified || ''));

        const take = (pred, limit = 24) => sorted.filter(pred).slice(0, limit);

        const shelves = [
          {
            id: 'movies',
            titleBn: '🎬 মুভি কালেকশন',
            titleEn: '🎬 Trending Movies',
            group: 'movies',
            pills: [
              { id: 'all', label: 'All', items: take((i) => i.group === 'movies' && !/hindi|south|kolkata/i.test(i.categoryName || '')) },
              { id: 'eng1080', label: 'English 1080p', items: take((i) => /english movies.*1080p/i.test(i.categoryName || '')) },
              { id: 'eng', label: 'Hollywood', items: take((i) => /^english movies$/i.test(i.categoryName || '')) },
              { id: 'anim', label: 'Animation', items: take((i) => /animation movies/i.test(i.categoryName || '')) },
              { id: 'foreign', label: 'Foreign', items: take((i) => /foreign/i.test(i.categoryName || '')) },
              { id: 'imdb', label: 'IMDb Top-250', items: take((i) => /imdb/i.test(i.categoryName || '')) },
            ].filter((p) => p.items.length > 0),
          },
          {
            id: 'indian',
            titleBn: '🇮🇳 ইন্ডিয়ান ও বাংলা মুভি',
            titleEn: '🇮🇳 Indian & Bangla Movies',
            group: 'movies',
            pills: [
              { id: 'all', label: 'All', items: take((i) => /hindi|south|kolkata/i.test(i.categoryName || '')) },
              { id: 'hindi', label: 'Hindi', items: take((i) => /^hindi movies$/i.test(i.categoryName || '')) },
              { id: 'south-dub', label: 'South Hindi Dub', items: take((i) => /hindi dubbed/i.test(i.categoryName || '')) },
              { id: 'south', label: 'South Indian', items: take((i) => /south indian movies$/i.test(i.categoryName || '')) },
              { id: 'bangla', label: 'Kolkata Bangla', items: take((i) => /kolkata|bangla/i.test(i.categoryName || '')) },
            ].filter((p) => p.items.length > 0),
          },
          {
            id: 'series',
            titleBn: '📺 টিভি ও ওয়েব সিরিজ',
            titleEn: '📺 TV & WEB Series',
            group: 'series',
            pills: [
              { id: 'all', label: 'All', items: take((i) => i.group === 'series' && !/anime|cartoon/i.test(i.categoryName || '')) },
              { id: 'tv', label: 'TV & WEB Series', items: take((i) => /tv.*web.*series/i.test(i.categoryName || '') && !/korean/i.test(i.categoryName || '')) },
              { id: 'kdrama', label: 'K-Drama', items: take((i) => /korean/i.test(i.categoryName || '')) },
              { id: 'doc', label: 'Documentary', items: take((i) => /documentary/i.test(i.categoryName || '')) },
              { id: 'shows', label: 'WWE & TV Shows', items: take((i) => /wrestling|awards|shows/i.test(i.categoryName || '')) },
            ].filter((p) => p.items.length > 0),
          },
          {
            id: 'anime',
            titleBn: '🎌 অ্যানিমে ও কার্টুন',
            titleEn: '🎌 Anime & Cartoon',
            group: 'series',
            pills: [
              { id: 'all', label: 'All', items: take((i) => /anime|cartoon|animation/i.test(i.categoryName || '')) },
              { id: 'anime-tv', label: 'Anime Series', items: take((i) => /anime|cartoon/i.test(i.categoryName || '')) },
              { id: 'anim-movies', label: 'Animation Movies', items: take((i) => /animation movies/i.test(i.categoryName || '')) },
            ].filter((p) => p.items.length > 0),
          },
        ].filter((s) => s.pills.length > 0);

        return sendJson(res, 200, { shelves });
      }

      if (pathname === '/api/search' && req.method === 'GET') {
        const q = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
        const group = reqUrl.searchParams.get('group') || 'all';
        const serverId = reqUrl.searchParams.get('server') || 'all';
        const categoryId = reqUrl.searchParams.get('category') || 'all';
        const sort = reqUrl.searchParams.get('sort') || 'recent';
        const limit = Math.min(Number(reqUrl.searchParams.get('limit')) || 120, 300);

        let results = libraryIndex.items;
        if (serverId !== 'all') results = results.filter((item) => (item.serverId || 'dhakaflix') === serverId);
        if (group !== 'all') results = results.filter((item) => item.group === group);
        if (categoryId !== 'all') results = results.filter((item) => item.categoryId === categoryId);
        if (q) {
          const tokens = q.split(/\s+/).filter(Boolean);
          results = results.filter((item) => {
            const hay = `${item.name} ${item.categoryName} ${item.serverName || ''} ${item.subGroup || ''}`.toLowerCase();
            return tokens.every((t) => hay.includes(t));
          });
        }
        if (sort === 'recent') results = [...results].sort((a, b) => (b.modified || '').localeCompare(a.modified || ''));
        else if (sort === 'name') results = [...results].sort((a, b) => a.name.localeCompare(b.name));

        return sendJson(res, 200, { total: results.length, items: results.slice(0, limit) });
      }

      if (pathname === '/api/index/start' && req.method === 'POST') {
        const body = await readJsonBody(req);
        startIndexing(body.categoryIds);
        return sendJson(res, 200, { ok: true, state: indexState });
      }

      if (pathname === '/api/index/stop' && req.method === 'POST') {
        indexState.abortFlag = true;
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/index/status' && req.method === 'GET') {
        return sendJson(res, 200, { ...indexState, updatedAt: libraryIndex.updatedAt, totalItems: libraryIndex.items.length });
      }

      if (pathname === '/api/favorites/toggle' && req.method === 'POST') {
        const item = await readJsonBody(req);
        const exists = userData.favorites.some((f) => f.url === item.url);
        userData.favorites = exists
          ? userData.favorites.filter((f) => f.url !== item.url)
          : [{ ...item, savedAt: new Date().toISOString() }, ...userData.favorites];
        saveUserData(userData);
        return sendJson(res, 200, { favorites: userData.favorites, isFavorite: !exists });
      }

      if (pathname === '/api/settings/pick-download-dir' && req.method === 'POST') {
        if (typeof global.__pickFolder === 'function') {
          const picked = await global.__pickFolder(getDownloadsDir());
          return sendJson(res, 200, { path: picked || null, current: getDownloadsDir() });
        }
        return sendJson(res, 200, { path: null, current: getDownloadsDir() });
      }

      if (pathname === '/api/downloads/open-folder' && req.method === 'POST') {
        const dir = getDownloadsDir();
        if (typeof global.__openFolder === 'function') {
          await global.__openFolder(dir);
        } else {
          try { spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref(); } catch {}
        }
        return sendJson(res, 200, { ok: true, dir });
      }

      if (pathname === '/api/settings' && req.method === 'POST') {
        const body = await readJsonBody(req);
        userData.settings = { ...userData.settings, ...body };
        saveUserData(userData);
        return sendJson(res, 200, { settings: userData.settings });
      }

      if (pathname === '/api/resume/save' && req.method === 'POST') {
        const body = await readJsonBody(req);
        if (body.videoUrl && typeof body.sec === 'number') {
          if (!userData.resumeMap) userData.resumeMap = {};
          const dur = Number(body.duration) || 0;
          // If finished (>96%), remove from resumeMap so next watch starts fresh
          if (dur > 60 && body.sec / dur > 0.96) {
            delete userData.resumeMap[body.videoUrl];
          } else if (body.sec >= 5) {
            userData.resumeMap[body.videoUrl] = {
              sec: Math.floor(body.sec),
              duration: Math.floor(dur),
              updatedAt: new Date().toISOString(),
            };
          }
          // Keep at most 200 entries
          const keys = Object.keys(userData.resumeMap);
          if (keys.length > 200) {
            keys.sort((a, b) => (userData.resumeMap[a].updatedAt || '').localeCompare(userData.resumeMap[b].updatedAt || ''));
            keys.slice(0, keys.length - 200).forEach((k) => delete userData.resumeMap[k]);
          }
          saveUserData(userData);
        }
        return sendJson(res, 200, { ok: true, resumeMap: userData.resumeMap });
      }

      if (pathname === '/api/history/clear' && req.method === 'POST') {
        userData.history = [];
        saveUserData(userData);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/app/stats' && req.method === 'GET') {
        const stats = {
          totalDownloads: 0,
          exeDownloads: 0,
          apkDownloads: 0,
          desktopInstalls: 0,
          mobileInstalls: 0,
          releases: [],
        };
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 8000);
          const r = await fetch('https://api.github.com/repos/Tasnimul-Shakil/FTPFlix/releases?per_page=30', {
            signal: ctrl.signal,
            headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'FTPFlix-Stats' },
          });
          clearTimeout(t);
          if (r.ok) {
            const rels = await r.json();
            if (Array.isArray(rels)) {
              for (const rel of rels) {
                let exe = 0;
                let apk = 0;
                for (const a of rel.assets || []) {
                  const n = String(a.name || '').toLowerCase();
                  const cnt = Number(a.download_count) || 0;
                  if (n.endsWith('.exe')) exe += cnt;
                  else if (n.endsWith('.apk')) apk += cnt;
                }
                stats.exeDownloads += exe;
                stats.apkDownloads += apk;
                stats.releases.push({
                  tag: rel.tag_name || '',
                  publishedAt: rel.published_at || '',
                  exe,
                  apk,
                  total: exe + apk,
                });
              }
              stats.totalDownloads = stats.exeDownloads + stats.apkDownloads;
            }
          }
        } catch {}

        try {
          const [dRes, mRes] = await Promise.all([
            fetch('https://abacus.jasoncameron.dev/get/ftpflix_banditxlive/desktop_installs').catch(() => null),
            fetch('https://abacus.jasoncameron.dev/get/ftpflix_banditxlive/mobile_installs').catch(() => null),
          ]);
          if (dRes && dRes.ok) {
            const d = await dRes.json();
            stats.desktopInstalls = Number(d.value) || 0;
          }
          if (mRes && mRes.ok) {
            const m = await mRes.json();
            stats.mobileInstalls = Number(m.value) || 0;
          }
        } catch {}

        return sendJson(res, 200, stats);
      }

      if (pathname === '/api/app/check-update' && req.method === 'GET') {
        try {
          let tag = '';
          let exeUrl = null;
          let fileName = 'FTPFlix-Desktop-Setup.exe';
          let sizeBytes = 0;
          let notes = '';

          // 1) Primary: Zero-rate-limit GitHub Releases redirect check
          try {
            const ctrl1 = new AbortController();
            const t1 = setTimeout(() => ctrl1.abort(), 8000);
            const r1 = await fetch('https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest', {
              method: 'HEAD',
              redirect: 'manual',
              signal: ctrl1.signal,
              headers: { 'User-Agent': 'FTPFlix-Desktop-Updater' },
            });
            clearTimeout(t1);
            const loc = r1.headers.get('location') || '';
            const m = loc.match(/\/releases\/tag\/([^/?#]+)/);
            if (m) {
              tag = m[1].trim();
              exeUrl = `https://github.com/Tasnimul-Shakil/FTPFlix/releases/download/${tag}/FTPFlix-Desktop-Setup.exe`;
            }
          } catch {}

          // 2) Optional enrichment from GitHub API (notes & exact size)
          try {
            const ctrl2 = new AbortController();
            const t2 = setTimeout(() => ctrl2.abort(), 5000);
            const r2 = await fetch(GITHUB_RELEASE_API, {
              signal: ctrl2.signal,
              headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'FTPFlix-Desktop-Updater' },
            });
            clearTimeout(t2);
            if (r2.ok) {
              const rel = await r2.json();
              if (rel.tag_name) tag = String(rel.tag_name).trim();
              notes = String(rel.body || '').trim();
              const assets = Array.isArray(rel.assets) ? rel.assets : [];
              const exeAsset = assets.find((a) => String(a.name || '').toLowerCase().endsWith('.exe'));
              if (exeAsset?.browser_download_url) {
                exeUrl = exeAsset.browser_download_url;
                fileName = exeAsset.name || fileName;
                sizeBytes = Number(exeAsset.size) || 0;
              }
            }
          } catch {}

          const hasUpdate = Boolean(tag && exeUrl && isNewerSemver(tag, APP_VERSION));
          return sendJson(res, 200, {
            hasUpdate,
            currentVersion: APP_VERSION,
            latestVersion: tag.replace(/^[vV]/, ''),
            exeUrl,
            fileName,
            sizeBytes,
            notes,
            releaseUrl: 'https://github.com/Tasnimul-Shakil/FTPFlix/releases',
          });
        } catch {
          return sendJson(res, 200, { hasUpdate: false, currentVersion: APP_VERSION });
        }
      }

      if (pathname === '/api/app/update-status' && req.method === 'GET') {
        return sendJson(res, 200, { ...appUpdateState, currentVersion: APP_VERSION });
      }

      if (pathname === '/api/app/download-update' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const exeUrl = String(body.exeUrl || '').trim();
        const latestVersion = String(body.latestVersion || 'latest').replace(/[^\w.-]/g, '');
        if (!exeUrl || !exeUrl.startsWith('https://')) {
          return sendJson(res, 400, { error: 'Invalid update URL' });
        }
        if (appUpdateState.status === 'downloading') {
          return sendJson(res, 200, { ok: true, state: appUpdateState });
        }
        const outPath = path.join(DOWNLOADS_DIR, `FTPFlix-Desktop-v${latestVersion}.exe`);
        Object.assign(appUpdateState, {
          status: 'downloading',
          progress: 0,
          downloadedBytes: 0,
          totalBytes: Number(body.sizeBytes) || 0,
          filePath: outPath,
          latestVersion,
          error: null,
        });
        (async () => {
          try {
            const resp = await fetch(exeUrl, { headers: { 'User-Agent': 'FTPFlix-Desktop-Updater' } });
            if (!resp.ok || !resp.body) throw new Error(`HTTP ${resp.status}`);
            const len = Number(resp.headers.get('content-length')) || appUpdateState.totalBytes;
            if (len > 0) appUpdateState.totalBytes = len;
            const ws = fs.createWriteStream(outPath);
            const reader = resp.body.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              ws.write(Buffer.from(value));
              appUpdateState.downloadedBytes += value.length;
              if (appUpdateState.totalBytes > 0) {
                appUpdateState.progress = Math.min(1, appUpdateState.downloadedBytes / appUpdateState.totalBytes);
              }
            }
            await new Promise((resolve, reject) => {
              ws.end((e) => (e ? reject(e) : resolve()));
            });
            appUpdateState.status = 'ready';
            appUpdateState.progress = 1;
          } catch (err) {
            appUpdateState.status = 'error';
            appUpdateState.error = err.message || 'Download failed';
          }
        })();
        return sendJson(res, 200, { ok: true, state: appUpdateState });
      }

      if (pathname === '/api/app/install-update' && req.method === 'POST') {
        const target = appUpdateState.filePath;
        if (!target || !fs.existsSync(target)) {
          return sendJson(res, 400, { error: 'ডাউনলোড করা আপডেট ফাইলটি পাওয়া যায়নি।' });
        }
        const child = spawn(target, [], { detached: true, stdio: 'ignore' });
        child.unref();
        if (typeof global.__quitForUpdate === 'function') {
          global.__quitForUpdate();
        }
        return sendJson(res, 200, { ok: true, filePath: target });
      }

      serveStatic(req, res, pathname);
    } catch (err) {
      if (!res.headersSent) sendJson(res, 500, { error: err.message || 'সার্ভারে সমস্যা হয়েছে।' });
    }
  });
}

function stopAllStreams() {
  for (const proc of activeFfmpegProcs) {
    try { proc.kill('SIGKILL'); } catch {}
  }
  activeFfmpegProcs.clear();
  destroyAllTorrents();
}

function startServer(port = PORT) {
  return new Promise((resolve, reject) => {
    const srv = createAppServer();
    srv.on('error', reject);
    srv.listen(port, '127.0.0.1', () => {
      console.log(`DhakaFlix Server running at http://localhost:${port}`);
      // Privacy-safe anonymous install count (once per install, zero personal data)
      if (!userData.settings?.statsPingedV1) {
        fetch('https://abacus.jasoncameron.dev/hit/ftpflix_banditxlive/desktop_installs')
          .then((r) => {
            if (r.ok) {
              userData.settings = { ...(userData.settings || {}), statsPingedV1: true };
              saveUserData(userData);
            }
          })
          .catch(() => {});
      }
      resolve({ server: srv, port, stopAllStreams });
    });
  });
}

if (require.main === module) {
  startServer(PORT);
}

module.exports = { startServer, stopAllStreams, pauseAllDownloadsForExit };
