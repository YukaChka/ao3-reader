/**
 * AO3 Reader — Electron Desktop App
 * Loads AO3 directly in a BrowserWindow and injects reading styles + toolbar.
 * Does NOT depend on Expo web build.
 */

const { app, BrowserWindow, Menu, shell, ipcMain, nativeTheme, session, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const AO3_URL = 'https://archiveofourown.org';
const APP_NAME = 'AO3 Reader';

let mainWindow = null;

// ─── Strip headers that block CSS/JS injection ───────────────────────────────

function setupHeaderStripping() {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = Object.fromEntries(
      Object.entries(details.responseHeaders || {}).filter(
        ([key]) => !['x-frame-options', 'content-security-policy'].includes(key.toLowerCase())
      )
    );
    callback({ responseHeaders: headers });
  });
}

// ─── Read injected scripts ────────────────────────────────────────────────────

function getInjectCSS() {
  const cssPath = path.join(__dirname, 'reader.css');
  return fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
}

function getInjectJS() {
  const jsPath = path.join(__dirname, 'inject.js');
  return fs.existsSync(jsPath) ? fs.readFileSync(jsPath, 'utf8') : '';
}

// ─── Nav overlay window ───────────────────────────────────────────────────────
// A frameless child window that covers the main window during navigation.
// Shown instantly → AO3 loads invisibly → hidden with fade when CSS is ready.

let overlayWin = null;
let overlayBg = '#0f0f1a';

function createOverlayWindow() {
  const b = mainWindow.getBounds();
  overlayWin = new BrowserWindow({
    parent: mainWindow,
    x: b.x, y: b.y, width: b.width, height: b.height,
    frame: false,
    focusable: false,
    skipTaskbar: true,
    backgroundColor: overlayBg,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  overlayWin.loadURL('about:blank');

  // Stay in sync with main window size/position
  mainWindow.on('resize', syncOverlay);
  mainWindow.on('move',   syncOverlay);
}

function syncOverlay() {
  if (overlayWin && mainWindow) overlayWin.setBounds(mainWindow.getBounds());
}

function showOverlay() {
  if (!overlayWin) return;
  syncOverlay();
  overlayWin.setOpacity(1);
  overlayWin.showInactive(); // show without stealing focus
}

function hideOverlay() {
  if (!overlayWin) return;
  let op = 1;
  const step = 1 / 20;
  const timer = setInterval(() => {
    op = Math.max(0, op - step);
    overlayWin.setOpacity(op);
    if (op <= 0) { clearInterval(timer); overlayWin.hide(); }
  }, 400 / 20); // 400ms fade
}

// Called from inject.js via IPC when user changes theme
ipcMain.on('theme-bg', (_, bg) => {
  overlayBg = bg;
  if (overlayWin) overlayWin.setBackgroundColor(bg);
});

// ─── Create Window ────────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 500,
    minHeight: 500,
    title: APP_NAME,
    backgroundColor: '#0f0f1a',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 14, y: 14 },
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false, // allow fetch to translation APIs
    },
  });

  mainWindow.loadURL(AO3_URL);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    createOverlayWindow();
  });

  // ── Navigation fade ──────────────────────────────────────────────────────
  // Intercept ALL navigation via will-navigate, fade out current page,
  // then navigate ourselves. Preload hides new page, did-finish-load reveals.

  let isProgrammaticNav = false;

  mainWindow.webContents.on('will-navigate', (event, url) => {
    // Block external domains
    const allowed = ['archiveofourown.org', 'ao3.org', 'cloudflare.com'];
    try {
      const { hostname } = new URL(url);
      if (!allowed.some((h) => hostname.includes(h))) {
        event.preventDefault();
        shell.openExternal(url);
        return;
      }
    } catch {
      event.preventDefault();
      return;
    }

    if (isProgrammaticNav) return;

    event.preventDefault();

    // Show overlay (OS-level, instant) — AO3 loads behind it
    showOverlay();

    isProgrammaticNav = true;
    mainWindow.webContents.loadURL(url).catch(() => {}).finally(() => {
      isProgrammaticNav = false;
    });
  });

  // ── Catch JS-initiated navigations (location.href, form submits) ─────────

  mainWindow.webContents.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
    if (!isMainFrame || isInPlace) return; // ignore hash changes and subframes
    showOverlay();
  });

  // ── Reveal after load ────────────────────────────────────────────────────

  mainWindow.webContents.on('did-finish-load', async () => {
    const css = getInjectCSS();
    const js = getInjectJS();

    try {
      if (css) await mainWindow.webContents.insertCSS(css);
      if (js) await mainWindow.webContents.executeJavaScript(js + '; true;');
    } catch (_) {}

    // Hold overlay for 1.5s so the page is fully painted before revealing
    setTimeout(() => hideOverlay(), 1500);

    const title = mainWindow.webContents.getTitle();
    if (title) mainWindow.setTitle(`${title} — ${APP_NAME}`);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  buildMenu();
}

// ─── Save file dialog ─────────────────────────────────────────────────────────

ipcMain.handle('save-file', async (_event, { fileName, content }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: fileName,
    filters: [{ name: 'HTML', extensions: ['html'] }],
  });
  if (canceled || !filePath) return { success: false };
  try {
    fs.writeFileSync(filePath, content, 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ─── IPC from injected toolbar ────────────────────────────────────────────────

ipcMain.on('toolbar-action', (_e, action) => {
  if (!mainWindow) return;
  if (action === 'go-back') mainWindow.webContents.goBack();
  if (action === 'go-forward') mainWindow.webContents.goForward();
  if (action === 'go-home') mainWindow.loadURL(AO3_URL);
  if (action === 'reload') mainWindow.webContents.reload();
  if (action.startsWith('theme-bg:')) {
    const bg = action.slice('theme-bg:'.length).trim();
    overlayBg = bg;
    if (overlayWin) overlayWin.setBackgroundColor(bg);
  }
});

// ─── App Menu ─────────────────────────────────────────────────────────────────

function buildMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac ? [{ label: APP_NAME, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'quit' }] }] : []),
    {
      label: 'Go',
      submenu: [
        { label: 'Back', accelerator: isMac ? 'Cmd+[' : 'Alt+Left', click: () => mainWindow?.webContents.goBack() },
        { label: 'Forward', accelerator: isMac ? 'Cmd+]' : 'Alt+Right', click: () => mainWindow?.webContents.goForward() },
        { label: 'Home (AO3)', accelerator: 'CmdOrCtrl+H', click: () => mainWindow?.loadURL(AO3_URL) },
        { type: 'separator' },
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => mainWindow?.webContents.reload() },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { label: 'DevTools', accelerator: isMac ? 'Alt+Cmd+I' : 'Ctrl+Shift+I', click: () => mainWindow?.webContents.toggleDevTools() },
      ],
    },
    { role: 'window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ─── Lifecycle ────────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  setupHeaderStripping();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
