const { app, BrowserWindow, ipcMain, screen, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');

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

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

let staticServer = null;
let mainWindow = null;
let projectorWindow = null;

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
