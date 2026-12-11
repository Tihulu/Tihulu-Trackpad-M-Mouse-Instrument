'use strict';
const { app, BrowserWindow, ipcMain, shell, TouchBar, systemPreferences } = require('electron');
const path = require('node:path');
const { existsSync } = require('node:fs');
const { spawn } = require('node:child_process');

const ROOT_URL = 'https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/';
const STUDIOS = Object.freeze({
  stage: ROOT_URL + '?view=stage',
  pocket: ROOT_URL + 'mobile-studio/',
  hand: ROOT_URL + 'camera/',
  drums: ROOT_URL + 'camera/drums.html',
  gamepad: ROOT_URL + 'gamepad-studio/',
  scale: ROOT_URL + 'scale-piano/',
  performance: ROOT_URL
});
const windows = new Map();
let dashboard;

function capabilities() {
  const mac = process.platform === 'darwin';
  return {
    platform: process.platform, architecture: process.arch,
    studios: Object.keys(STUDIOS),
    webMIDI: 'Requires supported Chromium MIDI permissions and an available MIDI endpoint',
    bluetoothMIDI: 'Use OS-level MIDI pairing; not a built-in Bluetooth-to-DAW service',
    mac: {
      supported: mac,
      touchBar: mac ? 'Electron controls available only on Touch Bar-equipped Macs' : 'Unavailable',
      trackpad: mac ? 'Native Swift bridge required for multitouch / Force Touch haptics' : 'Unavailable',
      magicMouse: mac ? 'Native Swift bridge required for touch surface data' : 'Unavailable',
      lidSensor: mac ? 'Requires supported MacBook hardware and a native sensor bridge' : 'Unavailable',
      coreMIDI: mac ? 'Requires a native routing bridge for host-managed virtual ports' : 'Unavailable',
      accessibility: mac ? 'Requires user-granted macOS privacy permission' : 'Unavailable'
    }
  };
}
function isTrustedURL(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'tihulu.github.io' &&
      (u.pathname.startsWith('/Tihulu-Trackpad-M-Mouse-Instrument/') ||
       u.pathname.startsWith('/Tihulu-Web-Studio/'));
  } catch { return false; }
}
function secureWindow(win, { dashboardWindow = false } = {}) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedURL(url)) return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } } };
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (dashboardWindow || !isTrustedURL(url)) {
      event.preventDefault();
      if (!dashboardWindow && /^https:\/\//.test(url)) void shell.openExternal(url);
    }
  });
  win.webContents.session.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details.requestingUrl || webContents.getURL();
    const allowed = isTrustedURL(origin) && ['media', 'midi', 'midiSysex', 'notifications'].includes(permission);
    callback(Boolean(allowed));
  });
}
function openStudio(id) {
  if (!Object.hasOwn(STUDIOS, id)) throw new Error('Unknown studio');
  const existing = windows.get(id);
  if (existing && !existing.isDestroyed()) { existing.focus(); return id; }
  const win = new BrowserWindow({
    title: 'TIHULU — ' + id, width: 1200, height: 820, minWidth: 700, minHeight: 500,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true,
      partition: 'persist:tihulu-studios' }
  });
  secureWindow(win);
  win.loadURL(STUDIOS[id]);
  win.on('closed', () => windows.delete(id));
  windows.set(id, win);
  return id;
}
function makeTouchBar() {
  if (process.platform !== 'darwin' || !dashboard || !TouchBar) return;
  const { TouchBarButton, TouchBarSpacer } = TouchBar;
  dashboard.setTouchBar(new TouchBar({ items: [
    new TouchBarButton({ label: 'Stage', click: () => openStudio('stage') }),
    new TouchBarButton({ label: 'Piano', click: () => openStudio('scale') }),
    new TouchBarButton({ label: 'Pads', click: () => openStudio('pocket') }),
    new TouchBarSpacer({ size: 'flexible' }),
    new TouchBarButton({ label: 'Mac controls', click: () => dashboard.webContents.send('desktop:capabilities-changed', capabilities()) })
  ] }));
}
function createDashboard() {
  dashboard = new BrowserWindow({
    title: 'TIHULU Unified Desktop', width: 1080, height: 780, minWidth: 650, minHeight: 580,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  secureWindow(dashboard, { dashboardWindow: true });
  dashboard.loadFile(path.join(__dirname, 'index.html'));
  makeTouchBar();
}
ipcMain.handle('desktop:capabilities', () => capabilities());
ipcMain.handle('desktop:open-studio', (_event, id) => openStudio(id));
ipcMain.handle('desktop:open-all', () => {
  for (const id of ['stage', 'pocket', 'hand', 'gamepad', 'scale']) openStudio(id);
  return true;
});
ipcMain.handle('desktop:mac-companion', () => {
  if (process.platform !== 'darwin') return { ok: false, message: 'macOS only' };
  // Explicit install path, no shell interpolation and no implicit app downloading.
  const bundle = '/Applications/Tihulu Trackpad & M. Mouse Instrument.app';
  if (!existsSync(bundle)) return { ok: false, message: 'Install the separate signed Swift Mac app first.' };
  const child = spawn('/usr/bin/open', ['-a', bundle], { stdio: 'ignore' });
  child.on('error', () => {});
  return { ok: true, message: 'Requested opening of the existing Mac companion.' };
});
app.whenReady().then(() => {
  // Respect OS MIDI pairing/permissions; don't bypass macOS camera/microphone prompts.
  createDashboard();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createDashboard(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
module.exports = { STUDIOS, isTrustedURL };
