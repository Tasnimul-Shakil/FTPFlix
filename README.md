# 🎬 FTPFlix — Multi-Server ISP/BDIX Movie & TV Series Streamer

**FTPFlix** is a fast, modern, Netflix-style **Desktop (Windows)** and **Standalone Android Mobile** media player built for local ISP / BDIX HTTP & FTP media servers (such as DhakaFlix and other h5ai / Apache / Nginx FTP indexes).

Browse movies, TV series, and anime with rich posters, auto-discover supported FTP servers on your network, stream smoothly with GPU hardware acceleration, or download fast for offline playback.

---

## ✨ Key Features

- **Multi-Server & Auto-Scanner (`📡`):** Automatically scans your local ISP/BDIX network for working FTP media servers and lets you filter by a single server or view all servers together.
- **Instant Smooth Playback:**
  - **Desktop:** Built-in Electron Cinema Player with **Intel QuickSync GPU (`h264_qsv`)** hardware transcoding for sharp, buffer-free HEVC/MKV playback, multi-audio track & subtitle selection, and Netflix-style Episodes drawer with Autoplay Next.
  - **Mobile:** Standalone Flutter Android app powered by `media_kit` (libmpv) — works directly on your phone over your ISP Wi-Fi without needing a PC running.
- **Persistent 6-Thread Fast Downloader (Desktop):** Download directly (`Direct Copy`, `1080p`, or `720p`) with a draggable floating progress bubble, pause/resume support across app restarts, and automatic local playback for downloaded movies.
- **Rich Visual Browsing:** Trending Hero section, separate Movies / Indian & Bangla / TV Series / Anime shelves, Crunchyroll-style Series Detail page, Grid/List (`⊞`/`☰`) views, and live 4-poster collages on year/collection folders.
- **Themes & Languages:** Switch between **Dark**, **Light**, and **Neon** themes and **বাংলা (Bangla)** / **English** UI anytime.
- **Magnet / Torrent Streaming (Desktop):** Built-in WebTorrent player with live Seeders, Peers, Download/Upload speed, and progress indicator.

---

## 💻 Desktop App (Windows) — Download & Start

### Prerequisites
- **Windows 10 / 11**
- **[Node.js (v18 or newer)](https://nodejs.org/)** installed
- Connected to your ISP / BDIX network (Wi-Fi or LAN)

### Step 1: Download the Project
**Option A — Using Git:**
```bash
git clone https://github.com/Tasnimul-Shakil/FTPFlix.git
cd FTPFlix
```

**Option B — Download ZIP:**
1. Click the green **`<> Code`** button at the top of this repository and select **Download ZIP**.
2. Extract the ZIP folder anywhere on your PC (for example, `D:\FTPFlix`).

### Step 2: Install Dependencies (One-Time Setup)
Open PowerShell or Command Prompt inside the extracted project folder and run:
```bash
npm install
```
*(This installs Electron, FFmpeg/FFprobe binaries, and WebTorrent automatically.)*

### Step 3: Start the Desktop App
- **Easiest way:** Double-click **`Start-DhakaFlix.bat`** inside the project folder.
- **Or via terminal:**
  ```bash
  npm start
  ```
- **Browser-only mode (optional, without Electron window):**
  ```bash
  npm run server
  ```
  Then open `http://localhost:3457` in your browser.

### ⌨️ Desktop Player Shortcuts
| Key | Action |
|---|---|
| `Space` / `K` | Play / Pause |
| `↑` / `↓` | Volume Up / Down |
| `←` / `→` | Seek Backward / Forward (`10s`) |
| `F` | Toggle Fullscreen |
| `M` | Mute / Unmute |
| `Ctrl + K` | Quick Search |

---

## 📱 Mobile App (Android) — Download & Install

The Android app is **100% standalone** — it connects directly to your ISP/BDIX FTP servers from your phone over Wi-Fi (no PC required).

### Option A: Direct APK Install (Recommended)
1. Download **`FTPFlix-Mobile.apk`** from:
   - The **[Releases](../../releases)** page *(recommended)*, **or**
   - Directly from [`ftp app/FTPFlix-Mobile.apk`](./ftp%20app/FTPFlix-Mobile.apk) (click **Download raw file**).
2. Transfer or open `FTPFlix-Mobile.apk` on your Android phone (Android 5.0+, `arm64-v8a`).
3. If prompted, allow **"Install unknown apps"** for your browser or file manager.
4. Tap **Install** and open **FTPFlix**.
5. Make sure your phone is connected to your **ISP Wi-Fi**, then tap the **`📡` (Auto-Scan)** icon in the top bar to discover and add your working FTP servers automatically.

### Option B: Build Mobile APK from Source (Developers)
Requirements: Flutter SDK (`3.24+`), Android SDK, JDK 17.
```bash
cd "ftp app"
flutter pub get
flutter build apk --release --target-platform android-arm64
```
The compiled APK will be generated at:
`ftp app/build/app/outputs/flutter-apk/app-release.apk`

---

## 🇧🇩 বাংলায় সংক্ষিপ্ত নির্দেশিকা (Quick Start in Bangla)

### 💻 পিসিতে (Desktop) চালানোর নিয়ম:
1. পিসিতে **[Node.js](https://nodejs.org/)** ইনস্টল করা না থাকলে আগে ইনস্টল করে নিন।
2. এই রিপোজিটরিটি **Code → Download ZIP** করে আনজিপ করুন (অথবা `git clone` করুন)।
3. ফোল্ডারের ভেতরে PowerShell / CMD খুলে একবার `npm install` কমান্ড দিন।
4. এরপর ফোল্ডারের ভেতরে থাকা **`Start-DhakaFlix.bat`** ফাইলে ডাবল-ক্লিক করলেই **FTPFlix Desktop** চালু হয়ে যাবে!

### 📱 মোবাইলে (Android) চালানোর নিয়ম:
1. **`Releases`** পেজ থেকে অথবা [`ftp app/FTPFlix-Mobile.apk`](./ftp%20app/FTPFlix-Mobile.apk) ফাইলটি মোবাইলে ডাউনলোড করুন।
2. ফাইলটিতে ট্যাপ করে ইনস্টল করুন (*Install unknown apps* পারমিশন চাইলে Allow করুন)।
3. আপনার **ISP Wi-Fi**-এর সাথে কানেক্টেড থেকে অ্যাপটি ওপেন করুন এবং উপরের **`📡` (অটো-স্ক্যান)** বাটনে ট্যাপ করে আপনার নেটওয়ার্কে সাপোর্টেড FTP সার্ভারগুলো যুক্ত করে নিন।

---

## 📂 Project Structure

```text
FTPFlix/
├── server.js              # Node.js backend (FTP/h5ai scraper, FFmpeg GPU transcoder, 6-thread downloader, WebTorrent)
├── electron-main.js       # Electron desktop wrapper
├── Start-DhakaFlix.bat    # One-click Windows desktop launcher
├── package.json           # Desktop dependencies & scripts
├── public/                # Desktop frontend UI (HTML, CSS, JS)
│   ├── index.html
│   ├── style.css
│   └── app.js
└── ftp app/               # Standalone Flutter Android app
    ├── lib/               # Dart source (main.dart, ftp_service.dart, player_screen.dart, series_screen.dart, theme.dart)
    ├── android/           # Android Gradle configuration
    ├── pubspec.yaml       # Flutter dependencies
    └── FTPFlix-Mobile.apk # Pre-built Android release APK (arm64-v8a)
```

---

## 🛠️ Troubleshooting
- **Servers not loading?** Make sure you are connected to your local ISP/BDIX Wi-Fi or LAN (not mobile data or VPN).
- **Desktop app won't open via `Start-DhakaFlix.bat`?** Run `npm install` once inside the folder and ensure Node.js is installed.
- **Want to add a custom FTP server?** Click **`+ Add / Manage Servers`** (Desktop) or **`📡` / `+ Add Server`** (Mobile) and enter your server URL (e.g., `http://172.16.50.4/`).
