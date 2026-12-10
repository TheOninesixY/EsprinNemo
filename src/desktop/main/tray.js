const { app, Tray, Menu, nativeImage, ipcMain } = require('electron');

const { t } = require('./i18n.js');

const ICON_SIZE = 16;
const TOOLTIP = 'EsprinNemo';

const ACTION_NEW_NOTE = 'new-note';
const ACTION_NEW_TODO = 'new-todo';

let tray = null;

let trayEnabled = false;
let ipcRegistered = false;

let getConfig = () => ({});
let getOwnerWindow = () => null;
let iconPath = '';
let onShowMainWindow = () => null;
let onOpenScratchpad = () => {};
let onOpenSettings = () => {};
let onNewStickyNote = () => {};
let onShowStickyNotes = () => 0;
let onHideStickyNotes = () => 0;
let onQuit = () => {};
let onEnabledChanged = () => {};

function isMacPlatform() {
  return process.platform === 'darwin';
}

function configureTray(options = {}) {
  if (typeof options.getConfig === 'function') getConfig = options.getConfig;
  if (typeof options.getOwner === 'function') getOwnerWindow = options.getOwner;
  if (typeof options.icon === 'string' && options.icon) iconPath = options.icon;
  if (typeof options.onShowMainWindow === 'function') onShowMainWindow = options.onShowMainWindow;
  if (typeof options.onOpenScratchpad === 'function') onOpenScratchpad = options.onOpenScratchpad;
  if (typeof options.onOpenSettings === 'function') onOpenSettings = options.onOpenSettings;
  if (typeof options.onNewStickyNote === 'function') onNewStickyNote = options.onNewStickyNote;
  if (typeof options.onShowStickyNotes === 'function') onShowStickyNotes = options.onShowStickyNotes;
  if (typeof options.onHideStickyNotes === 'function') onHideStickyNotes = options.onHideStickyNotes;
  if (typeof options.onQuit === 'function') onQuit = options.onQuit;
  if (typeof options.onEnabledChanged === 'function') onEnabledChanged = options.onEnabledChanged;

  app.on('will-quit', destroyTray);

  if (isMacPlatform()) {
    trayEnabled = false;
    console.log('[Desktop:INFO] macOS 不创建托盘图标，相关入口放在顶部菜单栏');
    return;
  }

  trayEnabled = readConfiguredEnabled();
  applyEnabled(trayEnabled);
}

function readConfiguredEnabled() {
  try {
    const config = getConfig();
    if (config && typeof config === 'object') return config.trayEnabled !== false;
  } catch (error) {
    console.error('[Desktop:ERROR] 读取托盘设置失败:', error);
  }
  return true;
}

function isTrayEnabled() {
  return !isMacPlatform() && trayEnabled;
}

function trayIcon() {
  const image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) return iconPath;
  return image.resize({ width: ICON_SIZE, height: ICON_SIZE });
}

function buildTrayMenu() {
  const template = [
    { label: t('打开 EsprinNemo'), click: () => { onShowMainWindow(); } },
    { type: 'separator' },
    { label: t('小本本'), click: () => { onOpenScratchpad(); } }
  ];

  if (process.platform === 'win32') {
    template.push({
      label: t('桌面便利贴'),
      submenu: [
        { label: t('贴上便利贴'), click: () => { sendAction('pick-sticky-note'); } },
        { label: t('显示全部便利贴'), click: () => { onShowStickyNotes(); } },
        { label: t('收起全部便利贴'), click: () => { onHideStickyNotes(); } }
      ]
    });
  }

  template.push(
    { label: t('新建笔记'), click: () => { sendAction(ACTION_NEW_NOTE); } },
    { label: t('新建待办'), click: () => { sendAction(ACTION_NEW_TODO); } },
    { label: t('设置'), click: () => { onOpenSettings(); } },
    { type: 'separator' },
    { label: t('退出'), click: () => { onQuit(); } }
  );

  return Menu.buildFromTemplate(template);
}

function createTray() {
  if (tray) return true;
  try {
    tray = new Tray(trayIcon());
  } catch (error) {
    console.error('[Desktop:ERROR] 创建托盘图标失败:', error);
    tray = null;
    return false;
  }

  tray.setToolTip(TOOLTIP);
  tray.setContextMenu(buildTrayMenu());

  tray.on('click', () => { onShowMainWindow(); });
  return true;
}

function destroyTray() {
  if (!tray) return;
  try {
    tray.destroy();
  } catch (error) {

  }
  tray = null;
}

function applyEnabled(enabled) {
  if (isMacPlatform()) {
    destroyTray();
    trayEnabled = false;
    return false;
  }
  const wanted = !!enabled;
  if (wanted) {
    if (!createTray()) {
      trayEnabled = false;
      return false;
    }
    trayEnabled = true;
    return true;
  }
  destroyTray();
  trayEnabled = false;
  return true;
}

function sendAction(action) {
  const win = onShowMainWindow() || getOwnerWindow();
  if (!win || win.isDestroyed()) return;

  const contents = win.webContents;
  if (contents.isDestroyed()) return;

  const deliver = () => {
    if (!contents.isDestroyed()) contents.send('tray:action', action);
  };

if (contents.isLoadingMainFrame() || !contents.getURL()) {
    contents.once('did-finish-load', deliver);
    return;
  }
  deliver();
}

function registerTrayIpc() {
  if (ipcRegistered) return;
  ipcRegistered = true;

ipcMain.handle('tray:get-state', () => ({ enabled: trayEnabled }));

ipcMain.handle('tray:set-enabled', (event, payload) => {
    const enabled = !(payload && payload.enabled === false);
    if (enabled === trayEnabled) return { enabled: trayEnabled, error: '' };

    applyEnabled(enabled);

    onEnabledChanged(trayEnabled);
    return {
      enabled: trayEnabled,
      error: enabled && !trayEnabled ? t('系统不允许显示托盘图标') : ''
    };
  });
}

function refreshTrayMenu() {
  if (!tray) return;
  try {
    tray.setContextMenu(buildTrayMenu());
  } catch (error) {
    console.error('[Desktop:ERROR] 刷新托盘菜单失败:', error);
  }
}

module.exports = {
  configureTray,
  registerTrayIpc,
  isTrayEnabled,
  refreshTrayMenu
};
