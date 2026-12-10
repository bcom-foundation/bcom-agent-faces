// Floating face window: a small panel that stays above other windows and shows the
// faces of the user's agent sessions. The page (index.html) reads the sessions and
// their readings itself; this file only owns the window.
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, globalShortcut } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { focusTerminal } = require('./focus');
const cfg = require('./config').load();

const POS = path.join(app.getPath('userData'), 'position.json');
let win, tray;
const FACES = path.join(__dirname, '..', 'faces');   // the on/off command; it also owns "start at login"
const LOGIN_PLIST = path.join(app.getPath('home'), 'Library', 'LaunchAgents', 'one.bcom.agent-faces.plist');

if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(() => {
  if (app.dock) app.dock.hide();
  const area = screen.getPrimaryDisplay().workArea;
  let pos = null;
  try { pos = JSON.parse(fs.readFileSync(POS, 'utf8')); } catch (e) {}
  const w = 240, h = 200;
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

  const save = () => {
    const b = win.getBounds();
    try { fs.writeFileSync(POS, JSON.stringify({ right: b.x + b.width, top: b.y })); } catch (e) {}
  };
  win.on('moved', save);

  // The page asks for the size its content needs; the right edge stays where it is.
  ipcMain.on('size', (_e, width, height) => {
    const b = win.getBounds();
    win.setBounds({ x: b.x + b.width - width, y: b.y, width, height });
  });
  ipcMain.on('quit', () => app.quit());
  ipcMain.on('userData', e => { e.returnValue = app.getPath('userData'); });
  ipcMain.handle('focus', (_e, session) => focusTerminal(session || {}));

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

  // The menu-bar icon: hide or show the window, start it at login, quit.
  const menu = () => Menu.buildFromTemplate([
    { label: win.isVisible() ? 'Hide faces' : 'Show faces', accelerator: cfg.hotkey || undefined, click: toggleVisible },
    { label: 'Start at login', type: 'checkbox', checked: fs.existsSync(LOGIN_PLIST),
      click: item => execFile(FACES, ['login', item.checked ? 'on' : 'off'], () => {}) },
    { type: 'separator' },
    { label: 'Quit faces', click: () => app.quit() },
  ]);
  try {
    tray = new Tray(path.join(__dirname, 'trayTemplate.png'));
    tray.setToolTip('Agent faces');
    tray.on('click', () => tray.popUpContextMenu(menu()));
    tray.on('right-click', () => tray.popUpContextMenu(menu()));
  } catch (e) { console.error('no menu-bar icon:', e.message); }

  if (process.env.FACE_SHOT) {
    setTimeout(async () => {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(process.env.FACE_SHOT, img.toPNG());
      if (process.env.FACE_SHOT_QUIT) app.quit();
    }, 2500);
  }
});

app.on('window-all-closed', () => app.quit());
