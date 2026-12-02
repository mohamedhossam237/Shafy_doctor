const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, dialog, session, shell } = require('electron');
const { openDatabase } = require('./sqlite-file');
const { startLocalServer } = require('./local-server');

// The app is served from this computer (see local-server.js) so it opens without internet.
// A fixed port keeps the same origin, and with it Firebase's sign-in and offline cache.
// Firebase allows sign-in from "localhost" by default.
const LOCAL_PORT = 3002;
const buildDir = path.join(__dirname, 'app');
const hasLocalBuild = fs.existsSync(path.join(buildDir, 'routes-manifest.json'));
const appUrl = new URL(hasLocalBuild ? `http://localhost:${LOCAL_PORT}/` : 'https://doctor.shafy.dev/');
// Only the main window gets the preload that reaches the local SQLite database.
const popupPreferences = {
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: true,
  webSecurity: true,
  webviewTag: false,
};
const webPreferences = { ...popupPreferences, preload: path.join(__dirname, 'preload.js') };

function parseUrl(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function isAppUrl(url) {
  return parseUrl(url)?.origin === appUrl.origin;
}

function configureNavigation(contents) {
  contents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  contents.on('will-redirect', (event, url, _isInPlace, isMainFrame) => {
    if (isMainFrame && !isAppUrl(url)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    const destination = parseUrl(url || 'about:blank');
    // Report and prescription printing write into a blank popup.
    const blankPopup = destination?.protocol === 'about:' && destination.pathname === 'blank';
    if (destination?.origin === appUrl.origin || blankPopup) {
      return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: popupPreferences } };
    }

    if (['https:', 'mailto:', 'tel:', 'whatsapp:'].includes(destination?.protocol)) {
      shell.openExternal(destination.href).catch(error => console.error('Could not open link:', error.message));
    }
    return { action: 'deny' };
  });
}

function configurePermissions() {
  const appSession = session.defaultSession;
  let microphoneAllowed = false;

  // The hosted app uses the microphone for Ask Shafy voice input.
  appSession.setPermissionRequestHandler(async (contents, permission, callback, details) => {
    const trusted = details.isMainFrame && isAppUrl(details.requestingUrl);
    if (trusted && permission === 'clipboard-sanitized-write') {
      callback(true);
      return;
    }

    const audioOnly = permission === 'media' && details.mediaTypes?.length === 1
      && details.mediaTypes[0] === 'audio';
    const owner = contents && BrowserWindow.fromWebContents(contents);
    if (!trusted || !audioOnly || !owner) {
      callback(false);
      return;
    }

    try {
      const { response } = await dialog.showMessageBox(owner, {
        type: 'question',
        title: 'Shafy Doctor',
        message: 'Allow microphone access for Ask Shafy?\nهل تسمح لشافي باستخدام الميكروفون؟',
        buttons: ['Allow / سماح', 'Deny / رفض'],
        defaultId: 1,
        cancelId: 1,
      });
      microphoneAllowed = response === 0 && !contents.isDestroyed() && isAppUrl(contents.getURL());
    } catch {
      microphoneAllowed = false;
    }
    callback(microphoneAllowed);
  });
  appSession.setPermissionCheckHandler((_contents, permission, origin, details) => {
    const trusted = details.isMainFrame && isAppUrl(origin);
    const audioOnly = permission === 'media' && details.mediaType === 'audio';
    return Boolean(trusted && ((audioOnly && microphoneAllowed) || permission === 'clipboard-sanitized-write'));
  });
}

let mainWindow;
let database;

async function setupLocalData() {
  database = await openDatabase(path.join(app.getPath('userData'), 'database', 'shafy-doctor.db'));
  const { setupFirestoreBackup } = require('./shared/firestore-backup');
  setupFirestoreBackup(database, () => mainWindow, () => appUrl.origin);
}

async function openApp() {
  const window = new BrowserWindow({
    width: 1200,
    height: 840,
    minWidth: 800,
    minHeight: 560,
    show: false,
    backgroundColor: '#0b1936',
    webPreferences,
  });
  mainWindow = window;
  window.removeMenu();
  window.on('closed', () => { mainWindow = null; });

  while (!window.isDestroyed()) {
    try {
      await window.loadURL(appUrl.href);
      window.show();
      return;
    } catch (error) {
      if (window.isDestroyed()) return;
      console.error('Could not load Shafy Doctor:', error.code || error.message);
      const { response } = await dialog.showMessageBox({
        type: 'error',
        title: 'Shafy Doctor',
        message: 'Could not connect to Shafy Doctor.\nتعذر الاتصال بشافي دكتور.',
        detail: `Check your internet connection and try again.\nتحقق من اتصالك بالإنترنت وحاول مرة أخرى.\n${appUrl.origin}`,
        buttons: ['Retry / إعادة المحاولة', 'Exit / خروج'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 1) {
        app.quit();
        return;
      }
    }
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.on('web-contents-created', (event, contents) => configureNavigation(contents));
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => database?.flush());
  app.whenReady().then(async () => {
    configurePermissions();
    if (hasLocalBuild) await startLocalServer(buildDir, LOCAL_PORT);
    try {
      await setupLocalData();
    } catch (error) {
      // The app still works online without the local backup.
      console.error('Could not open the local database:', error.message);
    }
    return openApp();
  }).catch(error => {
    dialog.showErrorBox('Shafy Doctor', error.message);
    app.quit();
  });
}
