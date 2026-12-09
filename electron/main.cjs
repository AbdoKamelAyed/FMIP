const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');

const DEFAULT_SERVER_URL = process.env.FMIP_DESKTOP_URL || 'http://localhost:3000';

let mainWindow = null;
let embeddedServer = null;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.csv': 'text/csv; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function checkLocalServerReachable(url) {
  return new Promise((resolve) => {
    try {
      const req = http.get(url, { timeout: 1200 }, (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  });
}

function startEmbeddedStaticServer() {
  return new Promise((resolve, reject) => {
    const distDir = path.resolve(__dirname, '..', 'dist');
    const publicDir = path.resolve(__dirname, '..', 'public');
    const indexPath = path.join(distDir, 'index.html');

    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const candidateDist = path.resolve(distDir, safeRel);
      const candidatePublic = path.resolve(publicDir, safeRel);

      let targetFile = null;
      if (candidateDist.startsWith(distDir) && fs.existsSync(candidateDist) && fs.statSync(candidateDist).isFile()) {
        targetFile = candidateDist;
      } else if (
        candidatePublic.startsWith(publicDir) &&
        fs.existsSync(candidatePublic) &&
        fs.statSync(candidatePublic).isFile()
      ) {
        targetFile = candidatePublic;
      } else if (fs.existsSync(indexPath)) {
        targetFile = indexPath;
      }

      if (!targetFile) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('FMIP desktop bundle not found. Run npm run build first.');
        return;
      }

      const ext = path.extname(targetFile).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      fs.createReadStream(targetFile).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        embeddedServer = server;
        resolve(`http://127.0.0.1:${addr.port}/`);
      } else {
        reject(new Error('Failed to bind embedded static desktop server'));
      }
    });
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'FMIP — Financial Market Intelligence Platform',
    backgroundColor: '#0B1120',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const liveReachable = await checkLocalServerReachable(DEFAULT_SERVER_URL);
  if (liveReachable) {
    await mainWindow.loadURL(DEFAULT_SERVER_URL);
  } else {
    const embeddedUrl = await startEmbeddedStaticServer();
    await mainWindow.loadURL(embeddedUrl);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  ipcMain.handle('fmip:clear-cache-and-reload', async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.webContents.session.clearCache();
      mainWindow.webContents.reloadIgnoringCache();
    }
  });

  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('will-quit', () => {
  if (embeddedServer) {
    embeddedServer.close();
    embeddedServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
