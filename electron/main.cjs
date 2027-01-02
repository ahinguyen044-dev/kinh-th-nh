const { app, BrowserWindow, ipcMain, screen, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');
const PREFERRED_PORT = 41739;
const MAX_PORT_TRIES = 15;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      let decoded = '/';
      try {
        decoded = decodeURIComponent(reqPath);
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }

      const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
      let filePath = path.resolve(DIST_DIR, rel);

      if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      fs.createReadStream(filePath).pipe(res);
    });

    function listenAttempt(port, remaining) {
      const onError = (err) => {
        if (err && err.code === 'EADDRINUSE' && remaining > 0) {
          listenAttempt(port + 1, remaining - 1);
          return;
        }
        if (err && err.code === 'EADDRINUSE' && port !== 0) {
          listenAttempt(0, 0);
          return;
        }
        reject(err);
      };
      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.removeListener('error', onError);
        const addr = server.address();
        resolve({ server, port: addr.port });
      });
    }

    listenAttempt(PREFERRED_PORT, MAX_PORT_TRIES);
  });
}

let staticServer = null;
let mainWindow = null;
let projectorWindow = null;
let autoUpdaterInstance = null;
let isManualUpdateCheck = false;
let lastUpdateStatus = {
  state: 'idle',
  currentVersion: app.getVersion(),
};

function sendUpdateStatus(patch) {
  lastUpdateStatus = {
    ...lastUpdateStatus,
    currentVersion: app.getVersion(),
    ...patch,
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('lhs:update-status', lastUpdateStatus);
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return null;
  if (autoUpdaterInstance) return autoUpdaterInstance;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      sendUpdateStatus({
        state: 'checking',
        error: undefined,
        percent: undefined,
      });
    });

    autoUpdater.on('update-available', (info) => {
      isManualUpdateCheck = false;
      sendUpdateStatus({
        state: 'available',
        version: info && info.version ? String(info.version) : undefined,
        releaseNotes:
          info && typeof info.releaseNotes === 'string'
            ? info.releaseNotes.slice(0, 600)
            : undefined,
        error: undefined,
      });
    });

    autoUpdater.on('update-not-available', () => {
      isManualUpdateCheck = false;
      sendUpdateStatus({
        state: 'not-available',
        version: app.getVersion(),
        error: undefined,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      const percent =
        progress && typeof progress.percent === 'number'
          ? Math.max(0, Math.min(100, Math.round(progress.percent)))
          : 0;
      sendUpdateStatus({
        state: 'downloading',
        percent,
        error: undefined,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      sendUpdateStatus({
        state: 'downloaded',
        version: info && info.version ? String(info.version) : lastUpdateStatus.version,
        percent: 100,
        error: undefined,
      });
    });

    autoUpdater.on('error', (err) => {
      const msg = err && err.message ? String(err.message) : 'Không thể kiểm tra cập nhật.';
      if (isManualUpdateCheck) {
        sendUpdateStatus({
          state: 'error',
          error: msg,
        });
      } else {
        // Stay quiet on automatic background check failures (e.g., church PC offline)
        sendUpdateStatus({ state: 'idle', error: undefined });
      }
      isManualUpdateCheck = false;
    });

    autoUpdaterInstance = autoUpdater;
    return autoUpdaterInstance;
  } catch {
    return null;
  }
}

function getSecondaryDisplay() {
  const displays = screen.getAllDisplays();
  if (displays.length <= 1) return null;
  const hostDisplay =
    mainWindow && !mainWindow.isDestroyed()
      ? screen.getDisplayMatching(mainWindow.getBounds())
      : screen.getPrimaryDisplay();
  return displays.find((d) => d.id !== hostDisplay.id) || displays[1] || null;
}

function getDisplayInfoPayload() {
  const displays = screen.getAllDisplays();
  const secondary = getSecondaryDisplay();
  return {
    count: displays.length,
    hasSecondary: Boolean(secondary),
    secondaryBounds: secondary ? { ...secondary.bounds } : null,
  };
}

function placeProjectorWindow(win, secondary) {
  if (!win || win.isDestroyed()) return;
  if (secondary) {
    const b = secondary.bounds;
    if (win.isFullScreen()) {
      win.setFullScreen(false);
    }
    win.setMenuBarVisibility(false);
    win.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height });
    // Second setBounds avoids Windows mixed-DPI Extend coordinate clamping
    win.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height });
    win.setFullScreen(true);
    win.showInactive();
    setTimeout(() => {
      if (!win.isDestroyed() && !win.isFullScreen()) {
        win.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height });
        win.setFullScreen(true);
      }
    }, 160);
  } else {
    if (win.isFullScreen()) {
      win.setFullScreen(false);
    }
    win.show();
    win.focus();
  }
}

function getBaseUrl() {
  if (!staticServer) return null;
  const addr = staticServer.address();
  return `http://127.0.0.1:${addr.port}/`;
}

async function openProjectorWindow() {
  const baseUrl = getBaseUrl();
  if (!baseUrl) {
    return { opened: false, onSecondary: false };
  }

  const secondary = getSecondaryDisplay();

  if (projectorWindow && !projectorWindow.isDestroyed()) {
    placeProjectorWindow(projectorWindow, secondary);
    return { opened: true, onSecondary: Boolean(secondary) };
  }

  const bounds = secondary
    ? secondary.bounds
    : { width: 1280, height: 720 };

  projectorWindow = new BrowserWindow({
    x: secondary ? bounds.x : undefined,
    y: secondary ? bounds.y : undefined,
    width: bounds.width,
    height: bounds.height,
    show: false,
    frame: !secondary,
    // Never pass fullscreen: true with show: false on Windows Extend displays;
    // apply bounds and fullscreen after loadURL in placeProjectorWindow().
    fullscreen: false,
    title: 'Lời Hằng Sống — Màn Chiếu Rời',
    backgroundColor: '#0D1016',
    autoHideMenuBar: true,
    icon: path.join(DIST_DIR, 'pwa-512x512.png'),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  projectorWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  projectorWindow.on('closed', () => {
    projectorWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('lhs:projector-closed');
    }
  });

  await projectorWindow.loadURL(`${baseUrl}?projector=1`);
  if (projectorWindow && !projectorWindow.isDestroyed()) {
    placeProjectorWindow(projectorWindow, getSecondaryDisplay() || secondary);
  }

  return { opened: true, onSecondary: Boolean(secondary) };
}

function registerIpcHandlers() {
  ipcMain.handle('lhs:get-display-info', () => getDisplayInfoPayload());

  ipcMain.handle('lhs:open-projector', () => openProjectorWindow());

  ipcMain.handle('lhs:move-projector-to-secondary', () => {
    if (!projectorWindow || projectorWindow.isDestroyed()) {
      return { moved: false, onSecondary: false };
    }
    const secondary = getSecondaryDisplay();
    placeProjectorWindow(projectorWindow, secondary);
    return { moved: true, onSecondary: Boolean(secondary) };
  });

  ipcMain.handle('lhs:close-projector', () => {
    if (projectorWindow && !projectorWindow.isDestroyed()) {
      projectorWindow.close();
      projectorWindow = null;
      return true;
    }
    return false;
  });

  ipcMain.handle('lhs:is-projector-open', () => {
    return Boolean(projectorWindow && !projectorWindow.isDestroyed());
  });

  ipcMain.handle('lhs:get-app-version', () => app.getVersion());

  ipcMain.handle('lhs:get-update-status', () => ({
    ...lastUpdateStatus,
    currentVersion: app.getVersion(),
  }));

  ipcMain.handle('lhs:check-for-updates', async () => {
    if (!app.isPackaged) {
      const status = {
        state: 'error',
        currentVersion: app.getVersion(),
        error: 'Tính năng tự cập nhật online chỉ hoạt động trên bản cài đặt .exe đã phát hành.',
      };
      sendUpdateStatus(status);
      return { ok: false, status };
    }
    const updater = setupAutoUpdater();
    if (!updater) {
      const status = {
        state: 'error',
        currentVersion: app.getVersion(),
        error: 'Chưa tìm thấy mô-đun electron-updater trong bản cài đặt.',
      };
      sendUpdateStatus(status);
      return { ok: false, status };
    }
    try {
      isManualUpdateCheck = true;
      await updater.checkForUpdates();
      return { ok: true, status: lastUpdateStatus };
    } catch (err) {
      isManualUpdateCheck = false;
      sendUpdateStatus({
        state: 'error',
        error: err && err.message ? String(err.message) : 'Không thể kết nối GitHub Releases.',
      });
      return { ok: false, status: lastUpdateStatus };
    }
  });

  ipcMain.handle('lhs:download-update', async () => {
    const updater = setupAutoUpdater();
    if (!updater) return { ok: false };
    try {
      sendUpdateStatus({ state: 'downloading', percent: 0, error: undefined });
      await updater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      sendUpdateStatus({
        state: 'error',
        error: err && err.message ? String(err.message) : 'Không thể tải bản cập nhật.',
      });
      return { ok: false };
    }
  });

  ipcMain.handle('lhs:install-update', () => {
    if (autoUpdaterInstance && app.isPackaged) {
      setImmediate(() => {
        autoUpdaterInstance.quitAndInstall(false, true);
      });
      return true;
    }
    return false;
  });
}

async function createWindow() {
  if (!staticServer) {
    const started = await startStaticServer();
    staticServer = started.server;
  }

  const baseUrl = getBaseUrl();
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'Lời Hằng Sống — Trình Chiếu Kinh Thánh',
    backgroundColor: '#0D1016',
    autoHideMenuBar: true,
    icon: path.join(DIST_DIR, 'pwa-512x512.png'),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (projectorWindow && !projectorWindow.isDestroyed()) {
      projectorWindow.close();
      projectorWindow = null;
    }
  });

  await mainWindow.loadURL(baseUrl);
}

function broadcastDisplayChange() {
  const secondary = getSecondaryDisplay();
  if (projectorWindow && !projectorWindow.isDestroyed() && secondary) {
    placeProjectorWindow(projectorWindow, secondary);
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('lhs:displays-changed', getDisplayInfoPayload());
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  screen.on('display-added', broadcastDisplayChange);
  screen.on('display-removed', broadcastDisplayChange);
  screen.on('display-metrics-changed', broadcastDisplayChange);

  // Quietly check GitHub Releases for a newer version 6s after opening the packaged .exe
  if (app.isPackaged) {
    setTimeout(() => {
      const updater = setupAutoUpdater();
      if (updater) {
        isManualUpdateCheck = false;
        updater.checkForUpdates().catch(() => {});
      }
    }, 6000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
