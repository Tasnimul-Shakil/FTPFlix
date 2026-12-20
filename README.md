# 🎬 FTPFlix — Multi-Server ISP/BDIX Movie & TV Series Streamer

**FTPFlix** is a fast, modern, Netflix-style **Windows Desktop** and **Standalone Android Mobile** app for local ISP / BDIX FTP media servers (like DhakaFlix and other h5ai / Apache / Nginx FTP servers).

---

## ⬇️ 1-Click Direct Download (No Coding / No Setup Needed!)

| Platform | Download Link | How to Use |
|---|---|---|
| 💻 **Windows (PC / Laptop)** | [**⬇️ Download FTPFlix-Desktop-Setup.exe**](https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest/download/FTPFlix-Desktop-Setup.exe) | Full Windows Installer — adds Desktop & Start Menu shortcuts + Uninstaller! |
| 📱 **Android (Mobile)** | [**⬇️ Download FTPFlix-Mobile.apk**](https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest/download/FTPFlix-Mobile.apk) | Download, tap to install, and open over your ISP Wi-Fi! |

> 📦 You can also view all versions on the **[GitHub Releases Page](https://github.com/Tasnimul-Shakil/FTPFlix/releases)**.

---

## 🇧🇩 বাংলায় একদম সহজ ব্যবহারবিধি (Quick Start)

### 💻 পিসি / ল্যাপটপে (Windows) চালানোর নিয়ম:
1. উপরের **[Download FTPFlix-Desktop-Setup.exe](https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest/download/FTPFlix-Desktop-Setup.exe)** লিংকে ক্লিক করে ইনস্টলার `.exe` ফাইলটি ডাউনলোড করুন।
2. ফাইলটিতে ডাবল-ক্লিক করে **Next → Install** দিলেই পিসিতে **FTPFlix** ইনস্টল হয়ে যাবে (ডেক্সটপ শর্টকাট, স্টার্ট মেনু ও আনইনস্টল অপশনসহ)!
   - *(যদি Windows SmartScreen ওয়ার্নিং দেখায়, তাহলে **More info → Run anyway** ক্লিক করুন।)*
3. আপনার ISP Wi-Fi/LAN-এ কানেক্টেড থেকে **`+ Add / Manage Servers → Auto-Scan`** ক্লিক করে আপনার নেটওয়ার্কের FTP সার্ভারগুলো যুক্ত করে নিন।

### 📱 মোবাইলে (Android) চালানোর নিয়ম:
1. উপরের **[Download FTPFlix-Mobile.apk](https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest/download/FTPFlix-Mobile.apk)** লিংকে ক্লিক করে `.apk` ফাইলটি ডাউনলোড করুন।
2. ফাইলটিতে ট্যাপ করে ইনস্টল করুন (*"Install unknown apps"* চাইলে Allow করে দিন)।
3. আপনার **ISP Wi-Fi**-এর সাথে কানেক্টেড থেকে অ্যাপটি ওপেন করুন এবং উপরের **`📡` (অটো-স্ক্যান)** আইকনে ট্যাপ করে সার্ভার যুক্ত করে নিন।

---

## ✨ Key Features

- **Auto-Scan Local FTP Servers (`📡`):** Automatically detects working ISP/BDIX FTP media servers on your Wi-Fi/LAN and lets you switch between a single server or all servers together.
- **Smooth Hardware-Accelerated Playback:**
  - **Desktop:** Built-in Cinema Player with GPU transcoding (`NVIDIA NVENC` / `Intel QSV` / `AMD AMF`), multi-audio & subtitle switching, and Netflix-style Episodes drawer with Autoplay Next.
  - **Mobile:** 100% standalone Flutter app powered by `media_kit` (`libmpv`) — works directly on your phone without needing a PC.
- **Fast 6-Thread Downloader (Desktop):** Download movies (`Direct Copy`, `1080p`, or `720p`) with a draggable floating progress bubble, pause/resume across restarts, and instant offline playback.
- **Rich Visual Browsing:** Trending Hero section, Movies / Indian & Bangla / TV Series / Anime shelves, Crunchyroll-style Series Details, Grid/List (`⊞`/`☰`) views, and live 4-poster collages on year/collection folders.
- **Themes & Languages:** **Dark**, **Light**, and **Neon** themes + **বাংলা (Bangla)** & **English** UI.
- **Magnet / Torrent Player (Desktop):** Built-in WebTorrent streaming with live Seeders, Peers, Download/Upload speed, and progress.

---

## ⌨️ Desktop Player Shortcuts

| Key | Action |
|---|---|
| `Space` / `K` | Play / Pause |
| `↑` / `↓` | Volume Up / Down |
| `←` / `→` | Seek Backward / Forward (`10s`) |
| `F` | Toggle Fullscreen |
| `M` | Mute / Unmute |
| `Ctrl + K` | Quick Search |

---

## 🛠️ For Developers (Run / Build from Source)

### Desktop App (Node.js 18+)
```bash
git clone https://github.com/Tasnimul-Shakil/FTPFlix.git
cd FTPFlix
npm install
npm start          # Run desktop app
npm run build:exe  # Build standalone FTPFlix-Desktop-Portable.exe
```

### Android Mobile App (Flutter 3.24+)
```bash
cd "ftp app"
flutter pub get
flutter build apk --release --target-platform android-arm64
```

---

## ❓ Troubleshooting
- **Servers not loading?** Make sure you are connected to your local ISP/BDIX Wi-Fi or LAN (not mobile data or VPN).
- **Windows SmartScreen warning on `.exe`?** Click **More info → Run anyway** (the `.exe` is unsigned open-source software built directly from this repository).

---

## ⚖️ License & Copyright

Copyright © 2026 **M. Tasnimul Hoque (`BanditXLive`)**. All rights reserved.

This project is released under a **Non-Commercial Source-Available License** — see the [LICENSE](./LICENSE) file for full details.
- ✅ Free to download, use personally, and review the source code for transparency.
- ❌ **Commercial use, selling, rebranding, ad-monetization, or removing developer credit is strictly prohibited** without written permission from the author.
