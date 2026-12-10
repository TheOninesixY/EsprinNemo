const { app, Menu } = require('electron');

const { t } = require('./i18n.js');

const APP_NAME = 'EsprinNemo';

function run(action) {
  return () => {
    if (typeof action === 'function') action();
  };
}

function buildMacApplicationMenu(actions = {}) {
  const viewSubmenu = [
    { role: 'togglefullscreen', label: t('切换全屏') }
  ];
  if (!app.isPackaged) {
    viewSubmenu.push({ type: 'separator' });
    viewSubmenu.push({ role: 'reload', label: t('重新载入') });
    viewSubmenu.push({ role: 'toggleDevTools', label: t('开发者工具') });
  }

  const fileSubmenu = [
    { label: t('打开主窗口'), click: run(actions.onOpenMain) },
    { label: t('小本本'), click: run(actions.onOpenScratchpad) },
    {
      label: t('桌面便利贴'),
      submenu: [
        { label: t('贴上便利贴…'), click: run(actions.onPickStickyNote) },
        { label: t('显示全部便利贴'), click: run(actions.onShowStickyNotes) },
        { label: t('收起全部便利贴'), click: run(actions.onHideStickyNotes) }
      ]
    },
    { type: 'separator' },
    { label: t('新建笔记'), click: run(actions.onNewNote) },
    { label: t('新建待办'), click: run(actions.onNewTodo) },
    { type: 'separator' },
    { label: t('设置…'), click: run(actions.onOpenSettings) }
  ];

  return Menu.buildFromTemplate([
    {
      label: APP_NAME,
      submenu: [
        { label: t('关于 {0}', APP_NAME), click: run(actions.onOpenAbout) },
        { type: 'separator' },
        { role: 'hide', label: t('隐藏 {0}', APP_NAME) },
        { role: 'hideOthers', label: t('隐藏其他') },
        { role: 'unhide', label: t('全部显示') },
        { type: 'separator' },
        { role: 'quit', label: t('退出 {0}', APP_NAME) }
      ]
    },
    {
      label: t('文件'),
      submenu: fileSubmenu
    },
    {
      label: t('编辑'),
      submenu: [
        { role: 'undo', label: t('撤销') },
        { role: 'redo', label: t('重做') },
        { type: 'separator' },
        { role: 'cut', label: t('剪切') },
        { role: 'copy', label: t('复制') },
        { role: 'paste', label: t('粘贴') },
        { role: 'pasteAndMatchStyle', label: t('粘贴并匹配样式') },
        { role: 'delete', label: t('删除') },
        { role: 'selectAll', label: t('全选') }
      ]
    },
    {
      label: t('显示'),
      submenu: viewSubmenu
    },
    {
      label: t('窗口'),
      submenu: [
        { role: 'minimize', label: t('最小化') },
        { role: 'zoom', label: t('缩放') },
        { type: 'separator' },
        { role: 'close', label: t('关闭窗口') },
        { role: 'front', label: t('前置全部窗口') }
      ]
    }
  ]);
}

function installAppMenu(actions = {}) {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(buildMacApplicationMenu(actions));
    return;
  }
  Menu.setApplicationMenu(null);
}

module.exports = { installAppMenu };
