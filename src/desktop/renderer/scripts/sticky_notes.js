let stickyRefIds = new Set();

function replyToStickyHost(payload) {
    try {
        ipcRenderer.send('sticky:reply', payload);
    } catch (err) {
        console.error('[Desktop:ERROR] 回复便利贴请求失败:', err);
    }
}

function stickyItemSnapshot(itemId) {
    const item = getItemById(itemId);
    if (!item) return { ok: false, reason: 'missing' };
    if (isSecretLocked(item)) return { ok: false, reason: 'locked' };

    return {
        ok: true,
        item: {
            id: item.id,
            title: item.title || '',
            content: item.content || '',
            isDone: item.isDone === true,

            readonly: item.isTrashed === true
        }
    };
}

function saveItemFromSticky(itemId, title, content, isDone) {
    const item = getItemById(itemId);
    if (!item) return { ok: false, reason: 'missing' };
    if (isSecretLocked(item)) return { ok: false, reason: 'locked' };
    if (isReadOnlyItem(item)) return { ok: false, reason: 'readonly' };

    const isActive = State.activeNoteId === itemId;

    if (isActive) flushPendingSave();

    item.title = typeof title === 'string' ? title : item.title;
    item.content = typeof content === 'string' ? content : item.content;
    if (typeof isDone === 'boolean' && isTodoItem(item)) item.isDone = isDone;
    item.updatedAt = Date.now();
    saveItem(item);

if (isActive) renderApp();
    else {
        renderListPanel();
        renderTabs();
    }
    return { ok: true, readonly: false };
}

function toggleDoneFromSticky(itemId, isDone) {
    const item = getItemById(itemId);
    if (!item) return { ok: false, reason: 'missing' };
    if (!isTodoItem(item)) return { ok: false, reason: 'not-todo' };
    if (isReadOnlyItem(item)) return { ok: false, reason: 'readonly' };

    item.isDone = typeof isDone === 'boolean' ? isDone : !item.isDone;
    saveItem(item);
    renderApp();
    return { ok: true, isDone: item.isDone };
}

function notifyStickyItemSaved(item) {
    if (!item || !item.id || !stickyRefIds.has(item.id)) return;
    try {
        ipcRenderer.send('sticky:item-changed', {
            itemId: item.id,
            exists: true,
            title: item.title || '',
            content: item.content || '',
            isDone: item.isDone === true,
            readonly: isReadOnlyItem(item)
        });
    } catch (err) {

    }
}

function notifyStickyItemRemoved(itemId) {
    if (!itemId || !stickyRefIds.has(itemId)) return;
    stickyRefIds.delete(itemId);
    try {
        ipcRenderer.send('sticky:item-changed', { itemId, exists: false });
    } catch (err) {

    }
}

function stickyMenuEntries() {
    const active = getActiveItem();
    const entries = [];
    if (active) {
        entries.push({ action: 'stick-current', icon: 'pin', label: t('把当前{0}贴到桌面', itemKindLabel(active)) });
    }
    entries.push({ action: 'pick-note', icon: 'file-plus', label: t('贴上便利贴…') });
    entries.push({ action: 'show-all', icon: 'eye', label: t('显示全部便利贴') });
    entries.push({ action: 'hide-all', icon: 'eye-off', label: t('收起全部便利贴') });
    return entries;
}

function runStickyMenuAction(action) {
    if (action === 'stick-current') stickActiveItemToDesktop();
    else if (action === 'pick-note' || action === 'new') pickNoteToStick();
    else if (action === 'show-all') showAllStickyNotes();
    else if (action === 'hide-all') hideAllStickyNotes();
}

function showStickyMenu(anchor) {
    if (typeof nativeMenuBridge !== 'undefined' && nativeMenuBridge.isMac) {
        nativeMenuBridge.popup(stickyMenuEntries()).then((action) => {
            if (typeof action === 'string') runStickyMenuAction(action);
        });
        return;
    }

    const menu = document.getElementById('sticky-notes-menu');
    menu.innerHTML = '';

    stickyMenuEntries().forEach((entry) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'dropdown-option';
        el.dataset.action = entry.action;

        const icon = document.createElement('span');
        icon.className = 'icon sm';
        setLucideIcon(icon, entry.icon);

        const label = document.createElement('span');
        label.className = 'dropdown-option-text';
        label.textContent = entry.label;

        el.append(icon, label);
        menu.appendChild(el);
    });

menu.style.left = '0px';
    menu.style.top = '0px';
    menu.classList.remove('hidden');

    const rect = anchor ? anchor.getBoundingClientRect() : null;
    const menuRect = menu.getBoundingClientRect();
    const x = rect ? rect.right - menuRect.width : window.innerWidth - menuRect.width - 8;
    const y = rect ? rect.bottom + 4 : 8;
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menuRect.width - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menuRect.height - 4))}px`;
}

function hideStickyMenu() {
    document.getElementById('sticky-notes-menu').classList.add('hidden');
}

function toggleStickyMenu(anchor) {
    const menu = document.getElementById('sticky-notes-menu');
    if (menu.classList.contains('hidden')) showStickyMenu(anchor);
    else hideStickyMenu();
}

function stickActiveItemToDesktop() {
    const item = getActiveItem();
    if (!item) {
        showToast(t('当前没有打开的内容'));
        return;
    }
    stickItemToDesktop(item.id);
}

function applyStickyList(result) {
    const items = result && Array.isArray(result.items) ? result.items : [];
    stickyRefIds = new Set(items.map(item => item.refId).filter(Boolean));

    const countEl = document.getElementById('sticky-count');
    if (countEl) {
        countEl.textContent = items.length
            ? t('已贴出 {0} 张便利贴', items.length)
            : t('还没有贴出的便利贴');
    }
    return items;
}

function refreshStickyList() {
    return ipcRenderer.invoke('sticky:list')
        .then((result) => applyStickyList(result))
        .catch((err) => {
            console.error('[Desktop:ERROR] 读取桌面便利贴列表失败:', err);
            return [];
        });
}

async function pickNoteToStick() {
    if (State.stickyNotes.enabled !== true) {
        showToast(t('桌面便利贴已关闭：可在「设置 → 系统 → 桌面便利贴」中开启'));
        return;
    }

const candidates = State.notes.filter(note =>
        !note.isTrashed &&
        !isSecretHidden(note) &&
        note.locked !== true
    );

    if (!candidates.length) {
        showToast(t('当前没有可贴到桌面的笔记'));
        return;
    }

    const choices = candidates.map(note => itemDisplayTitle(note));
    const picked = await showPromptWithChoices(t('请选择要贴到桌面的笔记'), {
        title: t('贴上便利贴'),
        placeholder: t('可输入笔记标题筛选或直接点选下方笔记…'),
        choices,
        multiple: false,
        confirmLabel: t('贴上')
    });

    if (!picked) return;

    const selectedTitle = (picked.selected && picked.selected[0]) || picked.value;
    if (!selectedTitle) return;

const matched = candidates.find(note => itemDisplayTitle(note) === selectedTitle)
        || candidates.find(note => (note.title || '').includes(selectedTitle));

    if (!matched) {
        showToast(t('未找到匹配的笔记'));
        return;
    }

    await stickItemToDesktop(matched.id);
}

async function stickItemToDesktop(itemId) {
    if (State.stickyNotes.enabled !== true) {
        showToast(t('桌面便利贴已关闭：可在「设置 → 系统 → 桌面便利贴」中开启'));
        return;
    }

    const item = getItemById(itemId);
    if (!item) return;
    if (isDraftId(itemId)) {
        showToast(t('先写入内容并保存，才能贴到桌面'));
        return;
    }
    if (isSecretHidden(item)) {
        showToast(t('隐藏的条目不在列表中，无法贴到桌面'));
        return;
    }
    if (isSecretLocked(item)) {
        showToast(t('加密条目需在主窗口解锁后才能贴到桌面'));
        return;
    }

if (State.activeNoteId === itemId) flushPendingSave();

    let result = null;
    try {
        result = await ipcRenderer.invoke('sticky:create', {
            kind: isTodoItem(item) ? 'todo' : 'note',
            refId: item.id,
            title: item.title || '',
            content: item.content || '',
            isDone: item.isDone === true
        });
    } catch (err) {
        console.error('[Desktop:ERROR] 贴到桌面失败:', err);
    }

    if (!result || !result.ok) {
        showToast(result && result.reason === 'disabled' ? t('桌面便利贴已关闭：可在「设置 → 系统 → 桌面便利贴」中开启') : t('贴到桌面失败'));
        return;
    }

    await refreshStickyList();
    if (!result.shown) showToast(t('已把{0}贴到桌面', itemKindLabel(item)));
}

async function showAllStickyNotes() {
    if (State.stickyNotes.enabled !== true) {
        showToast(t('桌面便利贴已关闭：可在「设置 → 系统 → 桌面便利贴」中开启'));
        return;
    }

    try {
        const result = await ipcRenderer.invoke('sticky:show-all');
        const count = result && Number.isFinite(result.count) ? result.count : 0;
        showToast(count ? t('已显示 {0} 张便利贴', count) : t('还没有贴出的便利贴'));
        await refreshStickyList();
    } catch (err) {
        console.error('[Desktop:ERROR] 显示桌面便利贴失败:', err);
    }
}

async function hideAllStickyNotes() {
    try {
        const result = await ipcRenderer.invoke('sticky:hide-all');
        const count = result && Number.isFinite(result.count) ? result.count : 0;
        showToast(count ? t('已收起 {0} 张便利贴', count) : t('还没有贴出的便利贴'));
        await refreshStickyList();
    } catch (err) {
        console.error('[Desktop:ERROR] 收起桌面便利贴失败:', err);
    }
}

async function clearAllStickyNotes() {
    const confirmed = await showConfirm(t('移除全部桌面便利贴？'), {
        title: t('清除桌面便利贴'),
        detail: t('所有贴出的便利贴会被移除，记录一并删除。便利贴上关联的笔记与待办本身不会被删除；只属于便利贴自己的内容会随之丢失。'),
        type: 'warning',
        icon: 'trash',
        confirmLabel: t('全部移除'),
        danger: true
    });
    if (!confirmed) return;

    try {
        const result = await ipcRenderer.invoke('sticky:clear-all');
        const count = result && Number.isFinite(result.count) ? result.count : 0;
        showToast(count ? t('已移除 {0} 张便利贴', count) : t('还没有贴出的便利贴'));
        await refreshStickyList();
    } catch (err) {
        console.error('[Desktop:ERROR] 清除桌面便利贴失败:', err);
    }
}

function syncStickyNotesAppearance() {
    try {
        ipcRenderer.send('sticky:appearance', {
            theme: getEffectiveTheme(),
            accent: normalizeAccentColor(State.accentColor),
            radius: normalizeCornerRadius(State.cornerRadius),
            fonts: typeof normalizeFonts === 'function' ? normalizeFonts(State.fonts) : {}
        });
    } catch (err) {
        console.error('[Desktop:ERROR] 同步桌面便利贴外观失败:', err);
    }
}

function isStickyFeatureSupported() {
    return process.platform === 'win32' || process.platform === 'darwin';
}

function hideStickyFeatureUI() {
    const btn = document.getElementById('btn-sticky-notes');
    if (btn) {
        btn.hidden = true;
        btn.style.display = 'none';
        btn.disabled = true;
    }

    const section = document.getElementById('sticky-settings-section');
    if (section) section.style.display = 'none';

    const menu = document.getElementById('sticky-notes-menu');
    if (menu) menu.classList.add('hidden');
}

function applyStickySettingsUI() {
    const config = State.stickyNotes;
    const enabled = document.getElementById('setting-sticky-enabled');
    if (enabled) enabled.checked = config.enabled !== false;
    const color = document.getElementById('setting-sticky-color');
    if (color) color.value = config.color;
}

function setStickyEnabled(enabled) {
    State.stickyNotes.enabled = !!enabled;
    saveConfig();
    applyStickySettingsUI();

    ipcRenderer.invoke('sticky:set-enabled', { enabled: State.stickyNotes.enabled })
        .then((result) => {
            const count = result && Number.isFinite(result.count) ? result.count : 0;
            if (State.stickyNotes.enabled) showToast(count ? t('已贴回 {0} 张便利贴', count) : t('已开启桌面便利贴'));
            else showToast(count ? t('已收起 {0} 张便利贴，记录保留', count) : t('已关闭桌面便利贴'));
            return refreshStickyList();
        })
        .catch((err) => console.error('[Desktop:ERROR] 同步桌面便利贴开关失败:', err));
}

function initStickyNoteSettings() {
    if (!isStickyFeatureSupported()) {
        hideStickyFeatureUI();
        return;
    }

    const config = State.stickyNotes;
    applyStickySettingsUI();

    const layerDesc = document.getElementById('sticky-layer-desc');
    if (layerDesc && process.platform === 'darwin') {
        layerDesc.textContent = t('便利贴固定在所有桌面空间，并压在普通窗口之下：打开任何应用都不会被它挡住。按住鼠标时会临时浮到普通窗口之上，松开或失焦后回到最底层。它不进入 Mission Control 与「窗口」菜单；关闭某张便利贴：在它上面右键选「关闭并移除」。');
    } else if (layerDesc && process.platform !== 'win32') {
        layerDesc.textContent = t('便利贴按普通窗口显示（不出现在任务栏）：Linux 没有「置底」窗口接口，因此它不会始终沉在其他窗口之下。关闭某张便利贴：在它上面右键选「关闭并移除」。');
    }

    const enabled = document.getElementById('setting-sticky-enabled');
    if (enabled) {
        enabled.onchange = (e) => setStickyEnabled(e.target.checked);
    }

    const color = document.getElementById('setting-sticky-color');
    if (color) {
        color.onchange = (e) => {
            const value = String(e.target.value || '');
            const known = ['yellow', 'green', 'blue', 'pink', 'purple', 'gray'];
            State.stickyNotes.color = known.includes(value) ? value : 'yellow';
            saveConfig();
        };
    }

    const btnNew = document.getElementById('btn-sticky-new');
    if (btnNew) btnNew.onclick = () => pickNoteToStick();
    const btnShow = document.getElementById('btn-sticky-show-all');
    if (btnShow) btnShow.onclick = () => showAllStickyNotes();
    const btnHide = document.getElementById('btn-sticky-hide-all');
    if (btnHide) btnHide.onclick = () => hideAllStickyNotes();
    const btnClear = document.getElementById('btn-sticky-clear');
    if (btnClear) btnClear.onclick = () => clearAllStickyNotes();

const btn = document.getElementById('btn-sticky-notes');
    if (btn) btn.onclick = () => toggleStickyMenu(btn);

    const menu = document.getElementById('sticky-notes-menu');
    if (menu) {
        menu.onclick = (e) => {
            const target = e.target.closest('[data-action]');
            if (!target) return;
            const action = target.getAttribute('data-action');
            hideStickyMenu();
            runStickyMenuAction(action);
        };
    }

refreshStickyList();
}

ipcRenderer.on('sticky:get-item', (event, payload) => {
    const data = payload && typeof payload === 'object' ? payload : {};
    replyToStickyHost({ id: data.id, ...stickyItemSnapshot(data.itemId) });
});

ipcRenderer.on('sticky:save-item', (event, payload) => {
    const data = payload && typeof payload === 'object' ? payload : {};
    replyToStickyHost({
        id: data.id,
        ...saveItemFromSticky(data.itemId, data.title, data.content, data.isDone)
    });
});

ipcRenderer.on('sticky:toggle-done', (event, payload) => {
    const data = payload && typeof payload === 'object' ? payload : {};
    replyToStickyHost({ id: data.id, ...toggleDoneFromSticky(data.itemId, data.isDone) });
});

ipcRenderer.on('sticky:list-changed', () => refreshStickyList());
