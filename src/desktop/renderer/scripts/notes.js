function newNoteDefaults() {
    const folder = State.filterFolder
        || (State.currentFilter.startsWith('folder:') ? State.currentFilter.replace('folder:', '') : '');
    const tag = State.filterTag
        || (State.currentFilter.startsWith('tag:') ? State.currentFilter.replace('tag:', '') : '');
    return {
        folder: folder || '默认',
        tags: tag ? [tag] : []
    };
}

function changeItemFolder(itemId, folder) {
    const item = getItemById(itemId);
    if (!item || isReadOnlyItem(item)) return;

    const next = typeof folder === 'string' ? folder.trim() : '';
    if (!next || next === item.folder) return;

    item.folder = next;
    saveItem(item);
    renderApp();
    showToast(t('已移动到「{0}」', next));
}

function addItemTag(itemId, tag) {
    const item = getItemById(itemId);
    if (!item || isReadOnlyItem(item)) return;

    const name = typeof tag === 'string' ? tag.trim() : '';
    if (!name) return;

    if (!Array.isArray(item.tags)) item.tags = [];
    if (item.tags.includes(name)) return;

    item.tags.push(name);
    saveItem(item);
    renderApp();
    showToast(t('已添加标签 #{0}', name));
}

function removeItemTag(itemId, tag) {
    const item = getItemById(itemId);
    if (!item || isReadOnlyItem(item) || !Array.isArray(item.tags)) return;

    const next = item.tags.filter(t => t !== tag);
    if (next.length === item.tags.length) return;

    item.tags = next;
    saveItem(item);
    renderApp();
    showToast(t('已移除标签 #{0}', tag));
}

async function promptNewItemTag(itemId) {
    const item = getItemById(itemId);
    if (!item || isReadOnlyItem(item)) return;

    const name = await showPrompt(t('请输入新标签的名称'), {
        title: t('新建标签'),
        placeholder: t('标签名称...'),
        confirmLabel: t('添加')
    });
    if (name === null) return;
    if (!name) {
        showToast(t('标签名称不能为空'));
        return;
    }
    addItemTag(itemId, name);
}

async function promptAddItemTags(item) {
    if (!item || isReadOnlyItem(item)) return;

    const added = Array.isArray(item.tags) ? item.tags : [];
    const choices = getAllTags().filter(tag => !added.includes(tag));
    const picked = await showPromptWithChoices(t('请输入要添加的标签名称'), {
        title: t('添加标签'),
        detail: choices.length
            ? t('可直接输入新标签名，或点选下方已有标签（可多选）。')
            : t('可直接输入新标签名。'),
        placeholder: t('标签名称...'),
        confirmLabel: t('添加'),
        choices,
        multiple: true
    });
    if (!picked) return;

    const pending = [...picked.selected];
    if (picked.value) pending.push(picked.value);
    const newTags = pending.filter(tag => !added.includes(tag));
    if (!newTags.length) return;

    if (!item.tags) item.tags = [];
    newTags.forEach(tag => item.tags.push(tag));
    saveItem(item);
    renderApp();
    showToast(newTags.length > 1 ? t('已添加 {0} 个标签', newTags.length) : t('已添加标签'));
}

function createNewNote() {
    createDraft('note');
}

function createItemForCurrentFilter() {
    if (State.currentFilter === 'todos') {
        createNewTodo();
        return;
    }
    createNewNote();
}

const IMPORT_FILE_MAX = 100;
const IMPORT_FILE_MAX_BYTES = 5 * 1024 * 1024;

function importTitleFromPath(filePath) {
    return path.basename(filePath).replace(/\.[^.]+$/, '').trim();
}

function buildImportedNote(filePath) {
    const parsed = parseNoteFile(fs.readFileSync(filePath, 'utf8'));
    const meta = parsed.meta || null;
    const content = parsed.content;
    const defaults = newNoteDefaults();
    const now = Date.now();

const metaFolder = meta ? readNoteMetaString(meta.folder) : '';
    const metaTags = meta ? readNoteMetaTags(meta.tags) : [];

    return {
        id: generateUniqueItemId('note'),

        title: (meta ? readNoteMetaString(meta.title) : '') || importTitleFromPath(filePath) || deriveNoteTitle(content),
        content,
        folder: metaFolder && State.folders.includes(metaFolder) ? metaFolder : defaults.folder,
        tags: metaTags.length ? metaTags : defaults.tags,

        isPinned: false,
        isTrashed: false,

        isHidden: meta ? readNoteMetaBoolean(meta.isHidden, false) : false,
        locked: meta ? (readNoteMetaBoolean(meta.isLocked, false) && isSecretEnvelope(content)) : false,
        unlocked: false,
        createdAt: meta ? readNoteMetaNumber(meta.createdAt, now) : now,
        updatedAt: now
    };
}

async function importNoteFiles() {
    let picked = null;
    try {
        picked = await ipcRenderer.invoke('notes:pick-import');
    } catch (err) {
        console.error('[Desktop:ERROR] 打开导入文件选择框失败:', err);
        showToast(t('打开文件选择框失败'));
        return;
    }
    if (!picked || picked.canceled || !Array.isArray(picked.paths) || !picked.paths.length) return;

    const queued = picked.paths.slice(0, IMPORT_FILE_MAX);
    const overflow = picked.paths.length - queued.length;
    const notes = [];
    let failed = 0;
    queued.forEach((filePath) => {
        try {

            if (fs.statSync(filePath).size > IMPORT_FILE_MAX_BYTES) throw new Error(t('文件过大'));
            const note = buildImportedNote(filePath);
            saveNote(note);
            markItemKind(note, 'note');
            notes.push(note);
        } catch (err) {
            console.error(`[Desktop:ERROR] 导入文件失败: ${filePath}`, err);
            failed++;
        }
    });

    if (!notes.length) {
        showToast(t('导入失败：所选文件无法读取'));
        return;
    }

State.notes.unshift(...notes);

    if (State.currentFilter === 'todos') State.currentFilter = 'all';
    if (notes.length === 1) openTab(notes[0].id);
    renderApp();

    let summary = notes.length === 1
        ? t('已导入笔记《{0}》', itemDisplayTitle(notes[0]))
        : t('已导入 {0} 个文件为笔记', notes.length);
    if (failed) summary += t('，另有 {0} 个失败', failed);
    if (overflow) summary += t('，{0} 个超出单次上限未导入', overflow);
    showToast(summary);
    ipcRenderer.send('settings:data-changed');
}

function openTab(noteId) {
    if (!noteId) return;
    if (typeof IS_SETTINGS_WINDOW !== 'undefined' && IS_SETTINGS_WINDOW) {
        ipcRenderer.send('settings:open-note', noteId);
        return;
    }
    if (State.activeNoteId && State.activeNoteId !== noteId) {
        const leavingId = State.activeNoteId;
        flushPendingSave();
        const leaving = getDraft(leavingId);
        if (leaving && !hasDraftContent(leaving)) discardDraft(leavingId);
    }
    if (!State.openNoteIds.includes(noteId)) {
        State.openNoteIds.push(noteId);
    }
    State.activeNoteId = noteId;
}

function openSettingsTab() {
    openSettingsWindow();
}

function closeTab(noteId) {

if (isDraftId(noteId)) {
        const draft = getDraft(noteId);
        if (draft && pendingSave && pendingSave.itemId === noteId) {
            draft.title = pendingSave.title;
            draft.content = pendingSave.content;
            pendingSave = null;
        }
        if (State.autoSaveTimer) {
            clearTimeout(State.autoSaveTimer);
            State.autoSaveTimer = null;
        }
        const committed = draft && hasDraftContent(draft) ? commitDraft(noteId, { force: true }) : null;
        if (committed) {
            State.openNoteIds = State.openNoteIds.filter(id => id !== committed.id);
            if (State.activeNoteId === committed.id) {
                State.activeNoteId = State.openNoteIds[State.openNoteIds.length - 1] || null;
            }
        } else {
            discardDraft(noteId);
        }
        renderApp();
        return;
    }

playTabCloseFlyAway(noteId);
    State.openNoteIds = State.openNoteIds.filter(id => id !== noteId);
    if (State.activeNoteId === noteId) {
        State.activeNoteId = State.openNoteIds[State.openNoteIds.length - 1] || null;
    }
}

function switchTabByStep(step) {
    flushPendingSave();

    const ids = State.openNoteIds.filter(id => isOpenTabId(id));
    if (ids.length < 2) return;

    const current = ids.indexOf(State.activeNoteId);
    const next = current === -1
        ? (step > 0 ? 0 : ids.length - 1)
        : (current + step + ids.length) % ids.length;
    if (ids[next] === State.activeNoteId) return;

    State.activeNoteId = ids[next];
    renderApp();
}

function getActiveNote() {
    if (!State.activeNoteId) return null;
    return State.notes.find(n => n.id === State.activeNoteId) || null;
}

function getActiveTodo() {
    if (!State.activeNoteId) return null;
    return State.todos.find(t => t.id === State.activeNoteId) || null;
}

function getActiveDraft() {
    return getDraft(State.activeNoteId);
}

function getActiveItem() {
    return getActiveDraft() || getActiveTodo() || getActiveNote();
}

function getItemById(itemId) {
    if (isDraftId(itemId)) return getDraft(itemId);
    return State.todos.find(t => t.id === itemId) || State.notes.find(n => n.id === itemId) || null;
}

const DRAFT_PREFIX = 'draft:';
const DRAFT_KINDS = ['note', 'todo'];

function isDraftId(itemId) {
    return typeof itemId === 'string' && itemId.startsWith(DRAFT_PREFIX);
}

function draftIdOf(kind) {
    return `${DRAFT_PREFIX}${kind}`;
}

function draftKindOf(itemId) {
    const kind = String(itemId || '').slice(DRAFT_PREFIX.length);
    return DRAFT_KINDS.includes(kind) ? kind : '';
}

function getDraft(itemId) {
    if (!isDraftId(itemId)) return null;
    return State.drafts[itemId] || null;
}

function hasDraftContent(draft) {
    if (!draft) return false;
    return !!(String(draft.title || '').trim() || String(draft.content || '').trim());
}

function createDraft(kind) {
    flushPendingSave();

    const isTodo = kind === 'todo';
    const defaults = isTodo ? newTodoDefaults() : newNoteDefaults();
    const id = draftIdOf(isTodo ? 'todo' : 'note');
    const now = Date.now();

    const existing = State.drafts[id];
    if (!existing || hasDraftContent(existing)) {
        State.drafts[id] = {
            id,
            kind: isTodo ? 'todo' : 'note',
            title: '',
            content: '',
            folder: defaults.folder,
            tags: defaults.tags,
            isPinned: false,
            isTrashed: false,
            isDone: false,
            isHidden: false,
            locked: false,
            createdAt: now,
            updatedAt: now
        };
    }

    openTab(id);
    renderApp();

    setTimeout(() => {
        const titleInput = document.getElementById('input-note-title');
        if (titleInput) titleInput.focus();
    }, 50);
}

function discardDraft(draftId) {
    if (!isDraftId(draftId)) return;
    if (State.autoSaveTimer) {
        clearTimeout(State.autoSaveTimer);
        State.autoSaveTimer = null;
    }
    if (pendingSave && pendingSave.itemId === draftId) pendingSave = null;
    delete State.drafts[draftId];
    State.openNoteIds = State.openNoteIds.filter(id => id !== draftId);
    if (State.activeNoteId === draftId) {
        State.activeNoteId = State.openNoteIds[State.openNoteIds.length - 1] || null;
    }
}

function commitDraft(draftId, options = {}) {
    const draft = getDraft(draftId);
    if (!draft) return null;
    if (!hasDraftContent(draft) && options.force !== true) return null;

    const isTodo = draft.kind === 'todo';
    const now = Date.now();
    const item = {
        id: generateUniqueItemId(isTodo ? 'todo' : 'note'),
        title: draft.title,
        content: draft.content,
        folder: draft.folder,
        tags: Array.isArray(draft.tags) ? draft.tags.slice() : [],
        isPinned: draft.isPinned,
        isTrashed: false,
        isHidden: false,
        locked: false,
        createdAt: draft.createdAt,
        updatedAt: now
    };
    if (isTodo) item.isDone = draft.isDone;

    markItemKind(item, isTodo ? 'todo' : 'note');
    if (isTodo) {
        State.todos.unshift(item);
        saveTodo(item);
    } else {
        State.notes.unshift(item);
        saveNote(item);
    }

    delete State.drafts[draftId];

    State.openNoteIds = State.openNoteIds.map(id => (id === draftId ? item.id : id));
    if (State.activeNoteId === draftId) State.activeNoteId = item.id;
    renderSignatures.tabs = null;
    renderSignatures.list = null;

    return item;
}

function commitActiveDraft() {
    const draft = getActiveDraft();
    if (!draft) return null;
    const item = commitDraft(draft.id);
    if (item) renderApp();
    return item;
}

function isOpenTabId(itemId) {
    if (itemId === 'settings') return true;
    if (isDraftId(itemId)) return !!getDraft(itemId);
    return !!getItemById(itemId);
}

function isTodoItem(item) {
    if (!item || typeof item !== 'object') return false;
    if (isDraftId(item.id)) return draftKindOf(item.id) === 'todo';
    const kind = item[ITEM_KIND_KEY];
    if (kind === 'todo') return true;
    if (kind === 'note') return false;

const isTodo = State.todos.indexOf(item) !== -1;
    markItemKind(item, isTodo ? 'todo' : 'note');
    return isTodo;
}

const ITEM_KIND_KEY = '__esprinKind';

function markItemKind(item, kind) {
    if (!item || typeof item !== 'object') return item;
    try {
        Object.defineProperty(item, ITEM_KIND_KEY, {
            value: kind,
            writable: true,
            enumerable: false,
            configurable: true
        });
    } catch (err) {

    }
    return item;
}

function markItemKinds(notes, todos) {
    if (Array.isArray(notes)) notes.forEach(item => markItemKind(item, 'note'));
    if (Array.isArray(todos)) todos.forEach(item => markItemKind(item, 'todo'));
}

function itemKindLabel(item) {
    return isTodoItem(item) ? t('待办') : t('笔记');
}

function isSharedItem(item) {
    return !!(item && item.shared && item.shared.owner && item.shared.noteId);
}

function sharedItemOwner(item) {
    return isSharedItem(item) ? String(item.shared.owner) : '';
}

function itemDisplayTitle(item) {
    if (isDraftId(item && item.id)) {
        return isTodoItem(item) ? t('新建待办') : t('新建笔记');
    }
    return item.title || t('未命名{0}', itemKindLabel(item));
}

function isReadOnlyItem(item) {
    return !!(item && (item.isTrashed || isSecretLocked(item)));
}

let pendingSave = null;

function autoSaveActiveItem() {
    const item = getActiveItem();
    if (!item || isReadOnlyItem(item)) return;

    pendingSave = {
        itemId: item.id,
        title: document.getElementById('input-note-title').value,
        content: document.getElementById('textarea-note-content').value
    };

    document.getElementById('save-status').textContent = t('保存中...');
    clearTimeout(State.autoSaveTimer);

    State.autoSaveTimer = setTimeout(() => {
        State.autoSaveTimer = null;
        const result = commitPendingSave();

        if (result === 'draft') {
            renderApp();
        } else {
            renderTabs();
            renderListPanel();
            updateStats();
        }
        document.getElementById('save-status').textContent = t('已保存');
    }, 300);
}

function commitPendingSave() {
    const pending = pendingSave;
    pendingSave = null;
    if (!pending) return false;

    const item = getItemById(pending.itemId);
    if (!item) return false;

    item.title = pending.title;
    item.content = pending.content;
    item.updatedAt = Date.now();

    if (isDraftId(item.id)) {
        if (!hasDraftContent(item)) return false;
        const committed = commitDraft(item.id);
        if (!committed) return false;
        showToast(committed.kind === 'todo' ? t('已创建新待办') : t('已创建新笔记'));
        return 'draft';
    }

saveItem(item);
    return 'saved';
}

function flushPendingSave() {
    if (State.autoSaveTimer) {
        clearTimeout(State.autoSaveTimer);
        State.autoSaveTimer = null;
    }
    const result = commitPendingSave();
    if (result) {
        document.getElementById('save-status').textContent = t('已保存');
    }
    return result;
}

function togglePin(itemId) {
    const item = getItemById(itemId);
    if (!item || item.isTrashed) return;
    item.isPinned = !item.isPinned;
    saveItem(item);
    renderApp();
    showToast(item.isPinned ? t('已置顶') : t('已取消置顶'));
}

function moveToTrash(itemId) {
    const item = getItemById(itemId);
    if (!item || item.isTrashed) return;

    if (isSharedItem(item)) {
        showToast(t('共享笔记不能移入废纸篓：可在右键菜单里「退出共享」'));
        return;
    }
    item.isTrashed = true;
    closeTab(itemId);
    saveItem(item);
    renderApp();
    showToast(t('已移入废纸篓'));
}

function restoreFromTrash(itemId) {
    const item = getItemById(itemId);
    if (!item || !item.isTrashed) return;
    item.isTrashed = false;
    saveItem(item);
    renderApp();
    showToast(t('已恢复'));
}

async function exportItemMarkdown(itemId) {

    if (State.activeNoteId === itemId) flushPendingSave();

    const item = getItemById(itemId);
    if (!item) return;

if (isSecretLocked(item) && !(await ensureItemRevealed(itemId))) return;

    const blob = new Blob([item.content || ''], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.title || t('无标题{0}', itemKindLabel(item))}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('已导出 Markdown'));
}

async function purgeItem(itemId) {
    const item = getItemById(itemId);
    if (!item) return;

    if (isSharedItem(item)) {
        showToast(t('共享笔记不能彻底删除：可在右键菜单里「退出共享」'));
        return;
    }
    const label = itemKindLabel(item);
    const confirmed = await showConfirm(t('彻底删除“{0}”？', itemDisplayTitle(item)), {
        title: t('彻底删除{0}', label),
        detail: t('该{0}将从磁盘上永久移除，此操作无法撤销。', label),
        type: 'warning',
        icon: 'trash',
        confirmLabel: t('彻底删除'),
        danger: true
    });
    if (!confirmed) return;
    permanentlyDeleteItem(itemId);
}

function permanentlyDeleteItem(itemId) {

    deleteItemFile(itemId);
    State.notes = State.notes.filter(n => n.id !== itemId);
    State.todos = State.todos.filter(t => t.id !== itemId);
    closeTab(itemId);
    renderApp();
    showToast(t('已彻底删除'));
}

async function clearTrash() {
    const confirmed = await showConfirm(t('确认清空废纸篓吗？'), {
        title: t('清空废纸篓'),
        detail: t('废纸篓中的所有笔记与待办将被永久删除，此操作无法撤销。'),
        type: 'warning',
        icon: 'trash',
        confirmLabel: t('清空'),
        danger: true
    });
    if (!confirmed) return;

    State.notes.filter(n => n.isTrashed && !isSharedItem(n)).forEach(n => deleteNoteFile(n.id));
    State.notes = State.notes.filter(n => !n.isTrashed || isSharedItem(n));
    State.todos.filter(t => t.isTrashed).forEach(t => deleteTodoFile(t.id));
    State.todos = State.todos.filter(t => !t.isTrashed);
    renderApp();
    showToast(t('已清空废纸篓'));
}

async function renameFolder(folder) {
    const name = await showPrompt(t('请输入新的文件夹名称'), {
        title: t('重命名文件夹'),
        detail: t('文件夹中的笔记与待办会一并跟随新名称，内容本身不变。'),
        icon: 'pencil',
        placeholder: t('文件夹名称...'),
        value: folder,
        confirmLabel: t('重命名')
    });
    if (name === null) return;
    if (!name) {
        showToast(t('重命名失败：文件夹名称不能为空'));
        return;
    }
    if (name === folder) return;
    if (State.folders.includes(name)) {
        showToast(t('重命名失败：同名文件夹已存在'));
        return;
    }

    State.folders = State.folders.map(f => (f === folder ? name : f));
    [...State.notes, ...State.todos].forEach(entry => {
        if (entry.folder !== folder) return;
        entry.folder = name;
        saveItem(entry);
    });

    if (State.currentFilter === `folder:${folder}`) State.currentFilter = `folder:${name}`;
    saveConfig();
    renderApp();
    showToast(t('已重命名为「{0}」', name));
}

async function deleteFolder(folder) {
    const confirmed = await showConfirm(t('删除文件夹“{0}”？', folder), {
        title: t('删除文件夹'),
        detail: t('该文件夹中的笔记与待办将移入“默认”文件夹，内容本身不会被删除。'),
        type: 'warning',
        icon: 'trash-2',
        confirmLabel: t('删除'),
        danger: true
    });
    if (!confirmed) return;

    State.folders = State.folders.filter(f => f !== folder);

    [...State.notes, ...State.todos].forEach(entry => {
        if (entry.folder !== folder) return;
        entry.folder = '默认';
        saveItem(entry);
    });
    if (State.currentFilter === `folder:${folder}`) State.currentFilter = 'all';
    saveConfig();
    renderApp();
}

function purgeExpiredTrashItems() {
    const days = normalizeTrashRetentionDays(State.trashRetentionDays);
    if (!days) return 0;

    const cutoff = Date.now() - days * TRASH_RETENTION_DAY_MS;

    const isExpired = (item) => item.isTrashed && !isSharedItem(item) && (item.updatedAt || 0) < cutoff;
    const expiredNotes = State.notes.filter(isExpired);
    const expiredTodos = State.todos.filter(isExpired);
    if (!expiredNotes.length && !expiredTodos.length) return 0;

    expiredNotes.forEach(item => deleteNoteFile(item.id));
    expiredTodos.forEach(item => deleteTodoFile(item.id));

    const expiredIds = new Set([...expiredNotes, ...expiredTodos].map(item => item.id));
    State.notes = State.notes.filter(item => !expiredIds.has(item.id));
    State.todos = State.todos.filter(item => !expiredIds.has(item.id));

State.openNoteIds = State.openNoteIds.filter(id => id === 'settings' || !expiredIds.has(id));
    if (expiredIds.has(State.activeNoteId)) {
        State.activeNoteId = State.openNoteIds[State.openNoteIds.length - 1] || null;
    }

    return expiredIds.size;
}

function runTrashAutoPurge() {
    const removed = purgeExpiredTrashItems();
    if (removed > 0) {
        renderApp();
        showToast(t('已自动清理 {0} 条超过 {1} 天的废纸篓内容', removed, State.trashRetentionDays));
    }
    return removed;
}

function syncTrashRetentionSelect() {
    const select = document.getElementById('setting-trash-retention');
    if (select) select.value = String(normalizeTrashRetentionDays(State.trashRetentionDays));
}

function normalizeImportedItems(rawList, kind, usedIds = new Set()) {
    if (!Array.isArray(rawList)) return [];
    const now = Date.now();
    const items = [];

    rawList.forEach((raw) => {
        if (!raw || typeof raw !== 'object') return;

        let id = typeof raw.id === 'string' ? raw.id.trim() : '';
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || usedIds.has(id)) {
            id = generateUniqueItemId();

            while (usedIds.has(id)) id = generateUniqueItemId();
        }
        usedIds.add(id);

        const createdAt = Number(raw.createdAt);
        const updatedAt = Number(raw.updatedAt);
        const safeCreatedAt = Number.isFinite(createdAt) ? Math.round(createdAt) : now;

        const item = {
            id,
            title: typeof raw.title === 'string' ? raw.title : '',
            content: typeof raw.content === 'string' ? raw.content : '',
            folder: typeof raw.folder === 'string' && raw.folder.trim() ? raw.folder.trim() : '默认',
            tags: Array.isArray(raw.tags) ? raw.tags.filter(tag => typeof tag === 'string' && tag.trim()) : [],
            isPinned: !!raw.isPinned,
            isTrashed: !!raw.isTrashed,
            isHidden: !!raw.isHidden,
            createdAt: safeCreatedAt,
            updatedAt: Number.isFinite(updatedAt) ? Math.round(updatedAt) : safeCreatedAt
        };

item.locked = !!raw.locked && isSecretEnvelope(item.content);
        item.unlocked = false;
        if (kind === 'todo') item.isDone = !!raw.isDone;
        items.push(item);
    });

    return items;
}

const SEARCH_TEXT_CACHE = new WeakMap();

function itemSearchText(item) {
    const title = typeof item.title === 'string' ? item.title : '';

    const content = isSecretLocked(item) ? '' : (typeof item.content === 'string' ? item.content : '');
    const cached = SEARCH_TEXT_CACHE.get(item);
    if (cached && cached.title === title && cached.content === content) return cached.text;

const text = `${title}\n${content}`.toLowerCase();
    SEARCH_TEXT_CACHE.set(item, { title, content, text });
    return text;
}

function getFilteredItems() {

    const filter = State.currentFilter;
    const isTrashView = filter === 'trash';
    const isPinnedView = filter === 'pinned';
    const onlyNotes = filter === 'all';
    const onlyTodos = filter === 'todos';
    const folderFilter = filter.startsWith('folder:') ? filter.slice(7) : null;
    const tagFilter = filter.startsWith('tag:') ? filter.slice(4) : null;
    const refineFolder = State.filterFolder || '';
    const refineTag = State.filterTag || '';
    const query = State.searchQuery.trim().toLowerCase();
    const sortBy = State.sortBy;

    const list = [];

const consider = (item, isTodo) => {
        if (onlyNotes && isTodo) return;
        if (onlyTodos && !isTodo) return;

        if (isSecretHidden(item)) return;

        if (item.isTrashed) {
            if (!isTrashView) return;
        } else {
            if (isTrashView) return;
            if (isPinnedView && !item.isPinned) return;
            if (folderFilter !== null && item.folder !== folderFilter) return;
            if (tagFilter !== null && (!item.tags || !item.tags.includes(tagFilter))) return;
        }

        if (refineFolder && item.folder !== refineFolder) return;
        if (refineTag && (!Array.isArray(item.tags) || !item.tags.includes(refineTag))) return;

        if (query && !itemSearchText(item).includes(query)) return;

        list.push(item);
    };
    State.notes.forEach(item => consider(item, false));
    State.todos.forEach(item => consider(item, true));

    return list.sort((a, b) => {
        if (!isTrashView) {
            if (a.isPinned && !b.isPinned) return -1;
            if (!a.isPinned && b.isPinned) return 1;
        }
        if (sortBy === 'updated-desc') return b.updatedAt - a.updatedAt;
        if (sortBy === 'created-desc') return b.createdAt - a.createdAt;

        if (sortBy === 'title-asc') return itemDisplayTitle(a).localeCompare(itemDisplayTitle(b), 'zh-CN');
        return 0;
    });
}
