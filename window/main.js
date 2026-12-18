// Floating face window: a small panel that stays above other windows and shows the
// faces of the user's agent sessions. The page (index.html) reads the sessions and
// their readings itself; this file only owns the window.
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, globalShortcut, shell } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { focusTerminal, inFront } = require('./focus');
const cfg = require('./config').load();

const POS = path.join(app.getPath('userData'), 'position.json');
let win, tray, about;
const FACES = path.join(__dirname, '..', 'faces');   // the on/off command; it also owns "start at login"
const LOGIN_PLIST = path.join(app.getPath('home'), 'Library', 'LaunchAgents', 'one.bcom.agent-faces.plist');

if (!app.requestSingleInstanceLock()) app.quit();

// The About page (about.html): what the readings mean and where they come from. An ordinary
// window with no access to the system; its links open in the browser.
function openAbout() {
  if (about && !about.isDestroyed()) { about.show(); about.focus(); return; }
  about = new BrowserWindow({
    width: 660, height: 800, minWidth: 380, minHeight: 300, title: 'About Agent faces',
    backgroundColor: '#0e1526', show: false, fullscreenable: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  const external = url => { if (/^https:\/\//.test(url)) shell.openExternal(url); };
  about.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  about.webContents.on('will-navigate', (e, url) => { e.preventDefault(); external(url); });
  about.loadFile(path.join(__dirname, 'about.html'));
  about.once('ready-to-show', () => { about.show(); app.focus({ steal: true }); });
  about.on('closed', () => { about = null; });
}

app.whenReady().then(() => {
  if (app.dock) app.dock.hide();
  const area = screen.getPrimaryDisplay().workArea;
  let pos = null;
  try { pos = JSON.parse(fs.readFileSync(POS, 'utf8')); } catch (e) {}
  const w = 240, h = 213;
  const right = pos ? pos.right : area.x + area.width - 18;
  const top = pos ? pos.top : area.y + 18;
  win = new BrowserWindow({
    width: w, height: h, x: right - w, y: top,
    type: 'panel', frame: false, transparent: true, resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, show: false, fullscreenable: false,
    acceptFirstMouse: true,
    webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  // "home" is where the user put the window (its right edge and top); "set" is where the
  // window was last placed from here, so that a move of our own is not taken for a drag.
  let home = { right, top }, set = { x: right - w, y: top };
  win.on('moved', () => {
    const b = win.getBounds();
    if (b.x === set.x && b.y === set.y) return;
    home = { right: b.x + b.width, top: b.y };
    try { fs.writeFileSync(POS, JSON.stringify(home)); } catch (e) {}
  });

  // The page asks for the size its content needs. The right edge stays where the user put
  // it, and so does the top, unless the window would then reach below the screen: it is
  // moved up for as long as it is that tall.
  ipcMain.on('size', (_e, width, height) => {
    const x = home.right - width;
    const work = screen.getDisplayMatching({ x, y: home.top, width, height }).workArea;
    set = { x, y: Math.max(work.y, Math.min(home.top, work.y + work.height - height)) };
    win.setBounds({ ...set, width, height });
  });
  ipcMain.on('quit', () => app.quit());
  ipcMain.on('about', openAbout);
  ipcMain.on('userData', e => { e.returnValue = app.getPath('userData'); });
  // A record of the clicks on faces and what became of them (clicks.log beside
  // position.json; the previous 64 KB are kept as clicks.log.1), for when a click
  // brings no terminal: the press, the request, its result, and what was in front after it.
  const LOG = path.join(app.getPath('userData'), 'clicks.log');
  const trace = text => {
    try {
      if (fs.existsSync(LOG) && fs.statSync(LOG).size > 65536) fs.renameSync(LOG, LOG + '.1');
      fs.appendFileSync(LOG, new Date().toLocaleString('sv') + ' ' + String(text).slice(0, 400) + '\n');
    } catch (e) {}
  };
  ipcMain.on('trace', (_e, text) => trace(text));
  ipcMain.handle('focus', async (_e, session) => {
    const t = Date.now(), r = await focusTerminal(session || {});
    trace('focus ' + JSON.stringify(session) + ' -> ' + JSON.stringify(r) + ' in ' + (Date.now() - t) + ' ms');
    if (r.ok && r.app === 'Ghostty') setTimeout(async () => trace('in front after it: ' + await inFront()), 600);
    return r;
  });

  // A keyboard shortcut that hides and shows the window from anywhere ("hotkey" in the
  // settings, for example "Control+Alt+Command+F"). Hidden, the window costs nothing.
  const toggleVisible = () => {
    if (win.isVisible()) win.hide(); else win.showInactive();
    if (process.env.FACE_DEBUG) console.log('visible', win.isVisible());
  };
  if (cfg.hotkey) {
    let ok = false;
    try { ok = globalShortcut.register(cfg.hotkey, toggleVisible); } catch (e) {}
    if (!ok) console.error('shortcut not registered:', cfg.hotkey);
    else if (process.env.FACE_DEBUG) console.log('shortcut registered', cfg.hotkey);
  }
  app.on('will-quit', () => globalShortcut.unregisterAll());

  // The menu: hide or show the window, arrange the faces, start it at login, quit. It
  // opens from the ⋯ button of the window, from a right-click on a face, and from the
  // menu-bar icon, which a full menu bar hides behind the notch of a MacBook.
  const menu = () => Menu.buildFromTemplate([
    { label: win.isVisible() ? 'Hide faces' : 'Show faces', accelerator: cfg.hotkey || undefined, click: toggleVisible },
    { label: 'Start at login', type: 'checkbox', checked: fs.existsSync(LOGIN_PLIST),
      click: item => execFile(FACES, ['login', item.checked ? 'on' : 'off'], () => {}) },
    { label: 'Arrange faces automatically', enabled: fs.existsSync(path.join(app.getPath('userData'), 'order.json')),
      click: () => win.webContents.send('arrange-auto') },
    { label: 'About the readings…', click: openAbout },
    { type: 'separator' },
    { label: 'Quit faces', click: () => app.quit() },
  ]);
  ipcMain.on('menu', () => menu().popup({ window: win }));
  win.webContents.on('context-menu', () => menu().popup({ window: win }));
  try {
    tray = new Tray(path.join(__dirname, 'trayTemplate.png'));
    tray.setToolTip('Agent faces');
    tray.on('click', () => tray.popUpContextMenu(menu()));
    tray.on('right-click', () => tray.popUpContextMenu(menu()));
  } catch (e) { console.error('no menu-bar icon:', e.message); }

  if (process.env.FACE_ABOUT_SHOT) {          // for tests: draw the About page into a file and quit
    openAbout();
    setTimeout(async () => {
      fs.writeFileSync(process.env.FACE_ABOUT_SHOT, (await about.webContents.capturePage()).toPNG());
      app.quit();
    }, 2500);
  }
  if (process.env.FACE_SHOT) {
    setTimeout(async () => {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(process.env.FACE_SHOT, img.toPNG());
      if (process.env.FACE_SHOT_QUIT) app.quit();
    }, 2500);
  }
});

app.on('window-all-closed', () => app.quit());   // the face window; closing About leaves it open
