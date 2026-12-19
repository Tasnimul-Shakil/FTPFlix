const path = require('node:path');
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');

// Enable GPU hardware video decoding & smooth rendering
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-accelerated-video-decode');

process.env.DHAKAFLIX_DESKTOP = '1';
if (app.isPackaged) {
  process.env.FTPFLIX_DATA_DIR = path.join(app.getPath('userData'), 'data');
  process.env.FTPFLIX_DOWNLOADS_DIR = path.join(app.getPath('downloads'), 'FTPFlix');
}
const { startServer, stopAllStreams, pauseAllDownloadsForExit } = require('./server');

let mainWindow = null;
let serverHandle = null;

async function createWindow() {
  // Start embedded local server on a free port (try 3457 first so it won't conflict with any browser server on 3456)
  let port = 3457;
  try {
    serverHandle = await startServer(port);
  } catch {
    serverHandle = await startServer(0);
    port = serverHandle.server.address().port;
  }

  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 840,
    minWidth: 1000,
    minHeight: 650,
    title: 'FTPFlix Desktop',
    icon: path.join(__dirname, 'build-assets', 'icon.ico'),
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  global.__pickFolder = async (defaultPath) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'ডাউনলোড ফোল্ডার নির্বাচন করুন (Select Download Folder)',
      defaultPath: defaultPath || app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  };
  global.__openFolder = async (dirPath) => {
    if (dirPath) await shell.openPath(dirPath);
  };
  global.__quitForUpdate = () => {
    setTimeout(() => {
      pauseAllDownloadsForExit();
      stopAllStreams();
      app.quit();
    }, 350);
  };

  await mainWindow.loadURL(`http://127.0.0.1:${port}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
    stopAllStreams();
  });
}

app.whenReady().then(createWindow);

app.on('before-quit', () => {
  pauseAllDownloadsForExit();
  stopAllStreams();
});

app.on('window-all-closed', () => {
  pauseAllDownloadsForExit();
  stopAllStreams();
  if (serverHandle?.server) {
    try { serverHandle.server.close(); } catch {}
  }
  app.quit();
});
