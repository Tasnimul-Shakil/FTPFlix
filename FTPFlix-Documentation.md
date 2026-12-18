# 🎬 FTPFlix — Full Product Documentation & Video Showcase Brief

> **Version:** `v1.0.8` (Android) & `v1.0.7` (Windows Desktop)  
> **Developer:** M. Tasnimul Hoque (`BanditXLive`)  
> **GitHub:** https://github.com/Tasnimul-Shakil/FTPFlix  
> **Facebook:** https://www.facebook.com/MTasnimulHoque/  
> **YouTube:** https://www.youtube.com/@BanditXLive  

---

## 1. Product Overview

**FTPFlix** is a modern, Netflix-grade, completely ad-free **Windows Desktop** and **Standalone Android Mobile** streaming suite designed for local **ISP / BDIX HTTP & FTP media servers** (such as DhakaFlix and 20+ other h5ai / Apache / Nginx FTP servers).

### The Problem It Solves
Most ISP FTP servers expose movies, TV series, and anime as raw, plain HTML folder lists where users have to manually click through nested folders, download massive `.mkv` files before watching, or deal with browser buffering and missing dual-audio controls.

### The FTPFlix Solution
FTPFlix transforms raw ISP FTP servers into a **cinematic streaming platform** with:
- Instant poster-rich browsing with live **4-poster movie collages** on year & category folders
- **Auto-Scan (`📡`)** to automatically discover working FTP servers on your local Wi-Fi / LAN
- **Hardware-accelerated zero-buffer playback** on both PC (GPU transcoding) and Android (`libmpv`)
- **Multi-Audio & Subtitle switching**, Netflix-style Episodes drawer with Autoplay Next, and Resume Playback
- **3 Curated Themes** (`Dark`, `Light`, `Neon`) + **Bilingual UI** (`বাংলা` & `English`)
- **Zero-Rate-Limit In-App Auto-Updater** powered by GitHub Releases

---

## 2. Visual Gallery (Real App Screenshots)

### 📱 Android Mobile App
| Home & Trending Hero | Categories Grid | Movie Poster Grid |
|---|---|---|
| ![Mobile Home](docs/screenshots/mobile-home.jpg) | ![Mobile Categories](docs/screenshots/mobile-categories.jpg) | ![Mobile Movie Grid](docs/screenshots/mobile-movie-grid.jpg) |

### 💻 Windows Desktop App
| Desktop Library & Year Grid | Desktop Live 4-Poster Folder Collages |
|---|---|
| ![Desktop Browse](docs/screenshots/desktop-browse.jpg) | ![Desktop Collages](docs/screenshots/desktop-collages.jpg) |

---

## 3. Feature Comparison (Desktop vs Android Mobile)

| Feature | 💻 Windows Desktop (`.exe`) | 📱 Android Mobile (`.apk`) |
|---|---|---|
| **Standalone Package** | Single portable `.exe` (no Node.js needed) | Standalone signed `.apk` (no PC needed) |
| **Auto-Scan Local FTP Servers (`📡`)** | ✅ Scans 20+ BD ISP/BDIX servers with latency | ✅ Scans 20+ BD ISP/BDIX servers with latency |
| **Multi-Server Switcher & Isolation** | ✅ View All Servers or isolate any single server | ✅ View All Servers or isolate any single server |
| **Add & Delete Custom Servers** | ✅ Full server manager modal | ✅ Add & delete custom servers in Left Drawer |
| **Trending Hero & Home Shelves** | ✅ Editorial Filmstrip Hero + 4 separate rails | ✅ Trending Hero + Recently Watched + 4 rails |
| **Live 4-Poster Folder Collages** | ✅ Year & collection folders | ✅ Category cards & year/collection folders |
| **Grid / List View (`⊞` / `☰`)** | ✅ Default Grid + List toggle | ✅ Default Grid + List toggle |
| **Sorting (`A-Z` / `Z-A` / Newest)** | ✅ Sort dropdown in top bar | ✅ Smart default + 1-tap `A-Z` / `Z-A` toggle |
| **Crunchyroll-Style Series Page** | ✅ HD backdrop, IMDb rating, Season selector, Episodes | ✅ HD backdrop, IMDb rating, Season selector, Episodes |
| **Video Engine** | Built-in Cinema Player + FFmpeg GPU (`NVENC` / `QSV` / `AMF`) | Native `media_kit` (`libmpv`) hardware decoding |
| **Multi-Audio & Subtitles** | ✅ Language-mapped tracks (Hindi/English/Bangla/5.1) | ✅ Full Dual-Audio & Subtitle track switcher |
| **Player Controls & Gestures** | Keyboard (`↑↓` Vol, `←→` ±10s, `F`, `Space`), Netflix Episodes Drawer | Right-swipe Volume (left bar), Left-swipe Brightness (right bar), Double-tap ±10s |
| **Fast Offline Downloader** | ✅ 6-Thread persistent downloader + draggable bubble (`Copy` / `1080p` / `720p`) | — *(Direct instant streaming)* |
| **Magnet / Torrent Streaming** | ✅ Built-in WebTorrent player with Seeders, Peers & Speed | — |
| **Collapsible Left Sidebar & Back** | ✅ `☰` Toggle Sidebar + `←` Back button | ✅ `☰` Left Drawer with all settings |
| **Themes & Languages** | Dark / Light / Neon + বাংলা / English | Dark / Light / Neon + বাংলা / English |
| **Auto-Update Notifications** | ✅ Automatic GitHub Releases check + 1-click download & launch | ✅ Automatic GitHub Releases check + 1-tap download |

---

## 4. 💻 Windows Desktop App — Deep Dive

### Core Capabilities
1. **Zero-Setup Portable Executable (`FTPFlix-Desktop-Portable.exe`):**
   - Packaged via `electron-builder` with embedded Electron 35, Node.js backend, FFmpeg/FFprobe static binaries, and WebTorrent.
   - Stores user preferences, watch history, and downloads safely in Windows `AppData` and `Downloads\FTPFlix`.
2. **GPU Hardware-Accelerated Streaming:**
   - Auto-detects the best GPU encoder on startup (`h264_nvenc` → `h264_qsv` → `h264_amf` → `libx264`).
   - Streams H.264 natively (`-c:v copy`) and transcodes HEVC/10-bit MKV on Intel QSV / NVIDIA GPU with crisp BluRay-grade sharpness (`-global_quality 17`).
3. **6-Thread Persistent Fast Downloader:**
   - Choose `Direct Copy`, `1080p GPU MP4`, or `720p MP4`.
   - Draggable, water-transparent **Dynamic-Island floating bubble** shows compact `% + MB/s` and expands on hover with progress bar, Pause/Resume, and Cancel.
   - Resumes safely across app restarts (`downloads-state.json`) and automatically plays downloaded movies directly from local disk (`HTTP 206 Range`) with a `✓ ডাউনলোডেড` badge.
4. **Netflix-Style Cinema Player:**
   - Top-aligned animated volume HUD, YouTube-style 3-state volume slider, keyboard shortcuts (`Space`, `↑`/`↓`, `←`/`→`, `F`, `M`, `Ctrl+K`).
   - Slide-in **Episodes Drawer** with **Autoplay Next (5s countdown)** for TV series and anime.
5. **WebTorrent / Magnet Player:**
   - Paste any `.torrent` or `magnet:` link and stream directly with a Stremio-style Globe (`🌐`) popover showing live **Seeders, Peers, Download Speed, Upload Speed, and Progress**.

---

## 5. 📱 Android Mobile App — Deep Dive

### Core Capabilities
1. **100% Standalone Flutter App (`FTPFlix-Mobile.apk`):**
   - Connects directly from the phone to local ISP/BDIX FTP servers over Wi-Fi — **no desktop PC needed**.
   - Signed with a dedicated release keystore and custom orange **FTPFlix** launcher icon; requests only `INTERNET` permission.
2. **Clean Navigation & Left Drawer (`☰`):**
   - Minimal top bar with Hamburger (`☰`) + **FTPFlix** logo.
   - Left Drawer houses **Auto-Scan (`📡`)**, **Add Custom Server**, **Delete Custom Servers (`🗑️`)**, **Language (`বাংলা / EN`)**, **Theme (`Dark / Light / Neon`)**, **Check for Updates**, and **About Developer** (with direct Facebook & YouTube buttons).
3. **Custom Netflix-Style Video Player (`media_kit` / `libmpv`):**
   - Launches cleanly in fullscreen landscape with `SafeArea` controls that work identically in portrait and landscape.
   - **Intuitive Swipe Gestures:**
     - **Right-side vertical swipe** → adjusts system media **Volume** with a vertical Volume Bar on the **left side**.
     - **Left-side vertical swipe** → adjusts screen **Brightness** with a vertical Brightness Bar on the **right side** (auto-restores system brightness on exit).
   - Double-tap left/right for `±10s`, Dual-Audio & Subtitle selector, Playback Speed (`0.5x–2x`), Zoom Fit/Fill, Rotate toggle, and Episodes sheet with Autoplay Next.

---

## 6. System Architecture

```mermaid
flowchart LR
    ISP["Local ISP / BDIX FTP Servers\n(DhakaFlix, ICC, CircleFTP, etc.)"]

    subgraph Desktop["Windows Desktop App (Electron + Node.js)"]
        DS["server.js\nScraper • FFmpeg GPU • 6-Thread DL • WebTorrent"]
        DUI["public/ UI\nDark / Light / Neon • Bangla & EN"]
        DS <--> DUI
    end

    subgraph Mobile["Android Mobile App (Flutter + libmpv)"]
        MS["ftp_service.dart\nPure Dart Scraper & Auto-Scanner"]
        MP["player_screen.dart\nmedia_kit + Swipe Gestures"]
        MS <--> MP
    end

    GH["GitHub Releases\nRate-Limit-Free Auto-Updater"]

    ISP <--> DS
    ISP <--> MS
    GH --> DS
    GH --> MS
```

---

## 7. 1-Click Download & Quick Start

- 💻 **Windows PC:** https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest/download/FTPFlix-Desktop-Portable.exe *(Download & double-click — no installation required)*
- 📱 **Android Phone:** https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest/download/FTPFlix-Mobile.apk *(Download, install, and open on your ISP Wi-Fi)*

---

## 8. 🎥 Promo Video Storyboard & Script (Ready for Video Generation)

Use this **60-second showcase script** with the screenshots in `docs/screenshots/` to generate a high-impact launch video for YouTube (`@BanditXLive`) or Facebook:

| Time | Visual / Scene | On-Screen Text | Voiceover (EN / BN) |
|---|---|---|---|
| **0:00–0:08** | Fast dark-mode montage: boring plain HTML FTP folder list glitches and transforms into **FTPFlix** glowing orange logo + `desktop-collages.jpg` | **Tired of boring ISP FTP folders?** → **Meet FTPFlix** | *"Still clicking through boring ISP FTP folders to watch movies? Meet FTPFlix — your personal Netflix for local BDIX & ISP servers."* |
| **0:08–0:18** | Show `desktop-browse.jpg` & `desktop-collages.jpg` panning smoothly across 4-poster year collages (`2026`, `2025`, `2024`) + Auto-Scan `📡` | **Auto-Scan 20+ BD ISP Servers • Live 4-Poster Collages** | *"One click scans your entire ISP network, finds working FTP servers automatically, and turns raw folders into a stunning poster gallery."* |
| **0:18–0:30** | Highlight Desktop Cinema Player: GPU QSV/NVENC badge, Dual-Audio Hindi/English switch, floating 6-thread download bubble, Netflix Episodes drawer | **GPU Sharp Playback • Dual Audio • 6-Thread Fast Download** | *"Stream 1080p HEVC movies smoothly with GPU hardware acceleration, switch Dual Audio & Subtitles instantly, or download at blazing 6-thread speed."* |
| **0:30–0:44** | Transition to Android phone mockups using `mobile-home.jpg`, `mobile-categories.jpg`, and `mobile-movie-grid.jpg` + swipe gesture animation (Volume on left, Brightness on right) | **100% Standalone Android App • Swipe Volume & Brightness** | *"And on Android — no PC required! Connect to your Wi-Fi, browse movies, series, and anime, and control Volume & Brightness with silky swipe gestures."* |
| **0:44–0:52** | Quick flash of **Dark / Light / Neon** themes + **বাংলা / English** toggle + **Auto-Update** popup | **Dark • Light • Neon • বাংলা & English • Auto-Updates** | *"Choose Dark, Light, or Cyberpunk Neon, switch between Bangla and English anytime, and stay updated automatically."* |
| **0:52–1:00** | End card with **FTPFlix** orange play logo, **1-Click `.exe` & `.apk` Download**, GitHub link, and **M. Tasnimul Hoque (`@BanditXLive`)** | **Free & Open Source • Download Now on GitHub • @BanditXLive** | *"Download FTPFlix for Windows and Android free on GitHub — link in the description!"* |
