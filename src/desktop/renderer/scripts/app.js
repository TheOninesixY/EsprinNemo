let trashPurgeTimer = null;

const UI_FAILURES = [];

function reportUiFailure(label, error) {
    const detail = error && error.message ? error.message : String(error);
    UI_FAILURES.push(t('{0}：{1}', label, detail));
    try {
        console.error(`[Desktop:ERROR] step=${label} msg=${detail}`);
    } catch (e) {}
}

function runBootStep(label, run) {
    try {
        return run();
    } catch (error) {
        reportUiFailure(label, error);
        return undefined;
    }
}

window.addEventListener('error', (event) => {
    reportUiFailure(t('未捕获异常'), (event && (event.error || event.message)) || t('未知错误'));
});
window.addEventListener('unhandledrejection', (event) => {
    reportUiFailure(t('未处理的异步错误'), (event && event.reason) || t('未知原因'));
});

function showUiFailures() {
    if (!UI_FAILURES.length) return;
    try {
        console.error(`[Desktop:ERROR] failures=${UI_FAILURES.length}\n` + UI_FAILURES.join('\n'));
    } catch (e) {}
    if (typeof showToast !== 'function') return;
    const more = UI_FAILURES.length > 1 ? t('（共 {0} 处，详情见开发者工具）', UI_FAILURES.length) : '';
    showToast(t('界面有一处出错：{0}{1}', UI_FAILURES[0], more));
}

window.onload = () => {

let saved = {};
    try {
        saved = loadData() || {};
    } catch (error) {
        reportUiFailure(t('载入数据'), error);
    }
    State.notes = Array.isArray(saved.notes) ? saved.notes : [];
    State.todos = Array.isArray(saved.todos) ? saved.todos : [];

    markItemKinds(State.notes, State.todos);
    State.folders = Array.isArray(saved.folders) && saved.folders.length ? saved.folders : ['默认'];
    State.theme = saved.theme || 'system';
    State.language = window.EsprinNemoI18n.normalizeLanguage(saved.language);
    setUiLanguage(State.language);
    State.accentColor = normalizeAccentColor(saved.accentColor);
    State.cornerRadius = normalizeCornerRadius(saved.cornerRadius);

    State.uiScale = normalizeUiScale(saved.uiScale);
    State.spellcheck = typeof saved.spellcheck === 'boolean' ? saved.spellcheck : false;
    State.sidebarCollapsed = true;
    State.trashRetentionDays = normalizeTrashRetentionDays(saved.trashRetentionDays);
    State.autoUpdate = saved.autoUpdate !== false;

    State.ghProxyEnabled = saved.ghProxyEnabled === true;
    State.autoLaunch = saved.autoLaunch === true;
    State.trayEnabled = saved.trayEnabled !== false;
    State.backgroundBlur = saved.backgroundBlur !== false;
    State.backgroundRunning = saved.backgroundRunning !== false;
    State.stickyNotes = normalizeStickyConfig(saved.stickyNotes);
    State.fonts = normalizeFonts(saved.fonts);
    State.ai = normalizeAiConfig(saved.ai);

    State.aiHasApiKey = !!(saved.aiKeyStatus && saved.aiKeyStatus.hasKey);
    State.aiKeyStorage = aiKeyStorageKind(saved.aiKeyStatus);
    State.aiScope = State.ai.scope;

State.syncServer = normalizeSyncServerConfig(saved.syncServer);
    State.syncServerLoaded = true;

    adoptAiChats(saved.aiChats);

const cleanup = saved.dataCleanup;
    if (cleanup) {
        if (cleanup.foldersChanged) saveConfig();
        if (cleanup.legacyIndex && cleanup.legacyIndex.found) {
            console.warn(`[Desktop:WARN] 索引迁移：已把 index.json 中的元数据并入 ${cleanup.legacyIndex.merged} 篇笔记文件`
                + (cleanup.legacyIndex.archived ? t('，原文件保留为 index.json.bak') : t('，原文件归档失败')));
        }
        if (cleanup.legacyAiChats && cleanup.legacyAiChats.found) {
            console.warn(`[Desktop:WARN] 对话迁移：已把 ai_chats.json 中的 ${cleanup.legacyAiChats.merged} 份对话拆分为 ai_chats/{id}.json`
                + (cleanup.legacyAiChats.archived ? t('，原文件保留为 ai_chats.json.bak') : t('，原文件归档失败')));
        }
        if (cleanup.repairedNotes > 0) {
            console.warn(`[Desktop:WARN] 笔记格式：已为 ${cleanup.repairedNotes} 篇笔记写回内嵌元数据`);
        }
        if (cleanup.repairedTodos > 0) {
            console.warn(`[Desktop:WARN] 待办格式：已为 ${cleanup.repairedTodos} 项待办写回内嵌元数据`);
        }
        if (cleanup.skippedFiles > 0) {
            console.warn(`[Desktop:WARN] 条目目录：已忽略 ${cleanup.skippedFiles} 个非笔记文件`);
        }
        if (cleanup.skippedTodoFiles > 0) {
            console.warn(`[Desktop:WARN] 待办目录：已忽略 ${cleanup.skippedTodoFiles} 个非待办文件`);
        }
    }

const purgedTrashItems = IS_SETTINGS_WINDOW ? 0 : (runBootStep(t('清理废纸篓'), purgeExpiredTrashItems) || 0);

runBootStep(t('自绘下拉菜单'), initCustomDropdowns);
    runBootStep(t('主题'), initTheme);
    runBootStep(t('背景模糊'), initBackgroundBlur);
    runBootStep(t('明暗模式'), initThemeMode);
    runBootStep(t('界面语言'), initLanguage);
    runBootStep(t('主题色'), initAccentColor);
    runBootStep(t('圆角尺度'), initCornerRadius);
    runBootStep(t('界面缩放'), initUiScale);
    runBootStep(t('拼写检查'), applySpellcheck);
    runBootStep(t('字体'), initFonts);
    runBootStep(t('侧边栏收起状态'), applySidebarCollapsed);
    runBootStep(t('设置分类'), initSettingsNav);
    runBootStep(t('界面布局'), initUiMode);
    runBootStep(t('AI 接口设置'), initAiSettings);
    if (!IS_SETTINGS_WINDOW) {
        runBootStep(t('AI 对话记录'), initAiChats);
        runBootStep('AI Agent', initAiAgent);
        runBootStep(t('AI 附件'), initAiFiles);
        runBootStep(t('AI 面板'), initAiPanel);
    }

    runBootStep(t('事件绑定'), setupEvents);
    runBootStep(t('废纸篓保留期限'), syncTrashRetentionSelect);
    runBootStep(t('数据存放位置'), refreshDataDirInfo);
    runBootStep(t('自建同步设置'), initSyncServerSettings);
    runBootStep(t('日记文件设置'), initJournalFileSettings);

    runBootStep(t('团队笔记设置'), initTeamNotesSettings);

    runBootStep(t('秘密本设置'), initSecretSettings);
    runBootStep(t('更新设置'), initUpdateSettings);
    runBootStep(t('托盘设置'), initTraySettings);
    runBootStep(t('后台运行设置'), initBackgroundRunningSettings);
    runBootStep(t('开机自启设置'), initAutoLaunchSettings);

    runBootStep(t('桌面便利贴设置'), initStickyNoteSettings);

if (IS_SETTINGS_WINDOW) {
        State.openNoteIds = ['settings'];
        State.activeNoteId = 'settings';
        window.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            const tag = e.target && e.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (document.querySelector('.context-menu:not(.hidden), .dropdown-menu:not(.hidden)')) return;
            ipcRenderer.invoke('window:close').catch(() => {});
        });
    } else {
        State.openNoteIds = [];
        State.activeNoteId = null;
    }

    runBootStep(t('首次渲染'), renderApp);

    showUiFailures();

    if (purgedTrashItems > 0) {
        showToast(t('已自动清理 {0} 条超过 {1} 天的废纸篓内容', purgedTrashItems, State.trashRetentionDays));
    }
    if (cleanup && cleanup.legacyIndex && cleanup.legacyIndex.found) {
        showToast(cleanup.legacyIndex.archived
            ? t('笔记元数据已并入各笔记文件（原 index.json 保留为 index.json.bak）')
            : t('笔记元数据已并入各笔记文件'));
    }
    if (cleanup && cleanup.legacyAiChats && cleanup.legacyAiChats.found) {
        showToast(cleanup.legacyAiChats.archived
            ? t('AI 对话已拆分为 ai_chats 下的一份份文件（原 ai_chats.json 保留为 ai_chats.json.bak）')
            : t('AI 对话已拆分为 ai_chats 下的一份份文件'));
    }

    if (saved.aiKeyStatus && saved.aiKeyStatus.migrated) {
        showToast(t('API Key 已改存到本机安全存储（不再明文写入 config.json）'));
    }

if (!IS_SETTINGS_WINDOW) {
        trashPurgeTimer = setInterval(() => {
            if (document.hidden) return;
            runTrashAutoPurge();
        }, TRASH_PURGE_INTERVAL_MS);
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) runTrashAutoPurge();
        });
    }

updateNarrowLayout();
};

function updateNarrowLayout() {
    const narrow = window.innerWidth < NARROW_WINDOW_THRESHOLD;
    const html = document.documentElement;

    html.classList.add(SIDEBAR_COLLAPSED_CLASS);
    html.classList.toggle('narrow-hide-editor', narrow && State.activeNoteId == null);
}

window.addEventListener('resize', updateNarrowLayout);

let dataDirReloadPending = false;

function reloadItemsFromDisk(options = {}) {
    try {
        if (dataDirReloadPending) return;
        if (typeof flushPendingSave === 'function') flushPendingSave();
        const saved = loadData();
        State.notes = Array.isArray(saved.notes) ? saved.notes : [];
        State.todos = Array.isArray(saved.todos) ? saved.todos : [];
        markItemKinds(State.notes, State.todos);
        State.folders = Array.isArray(saved.folders) && saved.folders.length ? saved.folders : ['默认'];

        State.openNoteIds = State.openNoteIds.filter((id) => !!getItemById(id));
        if (!State.openNoteIds.includes(State.activeNoteId)) {
            State.activeNoteId = State.openNoteIds[State.openNoteIds.length - 1] || null;
        }

        renderApp();
        if (!options.silent) showToast(t('数据已更新'));
    } catch (err) {
        console.error('[Desktop:ERROR] 重新读取数据失败:', err);
    }
}

ipcRenderer.on('settings:data-dir-changed', () => {
    if (IS_SETTINGS_WINDOW) return;
    dataDirReloadPending = true;
    window.location.reload();
});

ipcRenderer.on('settings:data-changed', () => {
    if (IS_SETTINGS_WINDOW) return;
    reloadItemsFromDisk({ silent: true });
});

ipcRenderer.on('settings:window-closed', () => {
    if (IS_SETTINGS_WINDOW) return;
    reloadItemsFromDisk({ silent: true });
});

ipcRenderer.on('settings:open-note', (event, noteId) => {
    if (IS_SETTINGS_WINDOW) return;
    if (typeof noteId !== 'string' || !noteId) return;
    if (!getItemById(noteId)) reloadItemsFromDisk({ silent: true });
    openTab(noteId);
    renderApp();
});
