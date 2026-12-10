const AI_AGENT_MAX_STEPS = 6;

const AI_AGENT_READ_CHAR_LIMIT = 20000;
const AI_AGENT_LIST_LIMIT = 100;

const aiAgentUndoEntries = new Map();

const AI_AGENT_TOOLS = [
    {
        type: 'function',
        function: {
            name: 'list_notes',
            description: t('列出笔记（可按文件夹、标签或关键词过滤），返回每篇笔记的 id、标题、文件夹、标签与修改时间。修改笔记前先用它找到目标笔记。'),
            parameters: {
                type: 'object',
                properties: {
                    folder: { type: 'string', description: t('只看该文件夹下的笔记，留空表示不限') },
                    tag: { type: 'string', description: t('只看带该标签的笔记，不要带 # 前缀') },
                    keyword: { type: 'string', description: t('标题或正文中包含该关键词') },
                    limit: { type: 'integer', description: t('最多返回多少篇，默认 20，最大 100') }
                }
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'read_note',
            description: t('读取指定笔记的完整正文（正文过长时会被截断）。'),
            parameters: {
                type: 'object',
                properties: {
                    id: { type: 'string', description: t('笔记 id，也可用笔记标题代替') }
                },
                required: ['id']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'create_note',
            description: t('新建一篇笔记，返回新笔记的 id。'),
            parameters: {
                type: 'object',
                properties: {
                    title: { type: 'string', description: t('笔记标题') },
                    content: { type: 'string', description: t('笔记正文（Markdown）') },
                    folder: { type: 'string', description: t('所属文件夹，必须是已存在的文件夹，默认“默认”') },
                    tags: { type: 'array', items: { type: 'string' }, description: t('标签列表，不要带 # 前缀') },
                    pinned: { type: 'boolean', description: t('是否置顶') }
                },
                required: ['content']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'update_note_content',
            description: t('修改笔记正文：mode 为 replace 时整体替换，为 append 时追加到正文末尾。'),
            parameters: {
                type: 'object',
                properties: {
                    id: { type: 'string', description: t('笔记 id，也可用笔记标题代替') },
                    content: { type: 'string', description: t('新的正文内容（Markdown）') },
                    mode: { type: 'string', enum: ['replace', 'append'], description: t('默认为 replace') }
                },
                required: ['id', 'content']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'update_note_meta',
            description: t('修改笔记的标题、文件夹、标签或置顶状态，只传需要改动的字段。标签可用 tags 整体替换，或用 add_tags / remove_tags 增删。'),
            parameters: {
                type: 'object',
                properties: {
                    id: { type: 'string', description: t('笔记 id，也可用笔记标题代替') },
                    title: { type: 'string', description: t('新的标题') },
                    folder: { type: 'string', description: t('新的文件夹，必须是已存在的文件夹') },
                    tags: { type: 'array', items: { type: 'string' }, description: t('整体替换标签列表，不要带 # 前缀') },
                    add_tags: { type: 'array', items: { type: 'string' }, description: t('要添加的标签') },
                    remove_tags: { type: 'array', items: { type: 'string' }, description: t('要移除的标签') },
                    pinned: { type: 'boolean', description: t('是否置顶') }
                },
                required: ['id']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'create_folder',
            description: t('新建一个文件夹，已存在同名文件夹时不会重复创建。'),
            parameters: {
                type: 'object',
                properties: {
                    name: { type: 'string', description: t('文件夹名称') }
                },
                required: ['name']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'trash_note',
            description: t('把笔记移入废纸篓（用户可在废纸篓中恢复）。仅在用户明确要求删除笔记时使用，执行前会向用户确认。'),
            parameters: {
                type: 'object',
                properties: {
                    id: { type: 'string', description: t('笔记 id，也可用笔记标题代替') }
                },
                required: ['id']
            }
        }
    }
];

function isAiAgentMode() {
    return !!State.ai && !!State.ai.agentMode;
}

function buildAiAgentToolPayload() {
    return isAiAgentMode() ? AI_AGENT_TOOLS : [];
}

function syncAiAgentToggle() {
    const toggle = document.getElementById('ai-agent-toggle');
    if (!toggle) return;

    const on = isAiAgentMode();
    toggle.classList.toggle('active', on);
    toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function toggleAiAgentMode(enabled) {
    State.ai = normalizeAiConfig({ ...State.ai, agentMode: !!enabled });
    flushAiConfigSave();
    syncAiAgentToggle();
    showToast(enabled ? t('Agent 模式已开启：AI 可以修改笔记') : t('Agent 模式已关闭'));
}

function registerAiAgentUndo(stepId, entry) {
    if (!stepId || !entry) return;
    aiAgentUndoEntries.set(stepId, entry);
}

function canUndoAiAgentStep(stepId) {
    return !!stepId && aiAgentUndoEntries.has(stepId);
}

function undoAiAgentStep(stepId) {
    const entry = aiAgentUndoEntries.get(stepId);
    if (!entry) {
        showToast(t('这一步已无法撤销（可能已重启应用）'));
        return;
    }
    try {
        entry.apply();
        aiAgentUndoEntries.delete(stepId);
        showToast(t('已撤销：{0}', entry.label));
    } catch (err) {
        console.error('[Desktop:ERROR] 撤销 Agent 操作失败:', err);
        showToast(t('撤销失败'));
    }
}

function findNoteById(id) {
    const value = typeof id === 'string' ? id.trim() : '';
    if (!value) return null;
    return State.notes.find(note => note.id === value) || null;
}

function resolveAiAgentNote(rawId) {
    const direct = findNoteById(rawId);
    if (direct) return direct;

    const keyword = String(rawId || '').trim();
    if (!keyword) return null;
    const matches = State.notes.filter(note => !note.isTrashed
        && !isSecretHidden(note)
        && note.locked !== true
        && (note.title || '').trim() === keyword);
    return matches.length === 1 ? matches[0] : null;
}

function normalizeTagList(raw) {
    if (!Array.isArray(raw)) return [];
    const tags = [];
    raw.forEach((item) => {
        const tag = typeof item === 'string' ? item.trim().replace(/^#+/, '').trim() : '';
        if (tag && !tags.includes(tag)) tags.push(tag);
    });
    return tags;
}

function folderExists(name) {
    return State.folders.includes(name);
}

function prepareNoteWrite() {
    flushPendingSave();
}

function commitNoteWrite(note) {
    if (note) saveNote(note);
    renderApp();
}

function noteSummary(note) {
    return {
        id: note.id,
        title: note.title || '',
        folder: note.folder || '默认',
        tags: Array.isArray(note.tags) ? note.tags : [],
        pinned: !!note.isPinned,
        trashed: !!note.isTrashed,
        updatedAt: new Date(note.updatedAt || Date.now()).toISOString()
    };
}

function toolOk(summary, detail, payload) {
    return { ok: true, summary, detail: detail || '', content: JSON.stringify(payload == null ? { ok: true } : payload) };
}

function toolFail(message) {
    return { ok: false, summary: message, detail: '', content: JSON.stringify({ error: message }) };
}

function runListNotes(args) {
    const folder = typeof args.folder === 'string' ? args.folder.trim() : '';
    const tag = typeof args.tag === 'string' ? args.tag.trim().replace(/^#+/, '') : '';
    const keyword = typeof args.keyword === 'string' ? args.keyword.trim().toLowerCase() : '';
    const limit = Math.min(Math.max(Number(args.limit) || 20, 1), AI_AGENT_LIST_LIMIT);

let notes = State.notes.filter(note => !note.isTrashed && !isSecretHidden(note) && note.locked !== true);
    if (folder) notes = notes.filter(note => (note.folder || '默认') === folder);
    if (tag) notes = notes.filter(note => Array.isArray(note.tags) && note.tags.includes(tag));
    if (keyword) {
        notes = notes.filter(note => `${note.title || ''}\n${note.content || ''}`.toLowerCase().includes(keyword));
    }

    const total = notes.length;
    const picked = notes
        .slice()
        .sort((a, b) => (b.isPinned - a.isPinned) || ((b.updatedAt || 0) - (a.updatedAt || 0)))
        .slice(0, limit);

    const detail = [
        folder ? t('文件夹：{0}', folder) : '',
        tag ? t('标签：#{0}', tag) : '',
        keyword ? t('关键词：{0}', args.keyword) : ''
    ].filter(Boolean).join(' · ');

    return toolOk(t('查看笔记列表（命中 {0} 篇{1}）', total, total > picked.length ? t('，返回前 {0} 篇', picked.length) : ''), detail, {
        total,
        folders: State.folders,
        notes: picked.map(noteSummary)
    });
}

function runReadNote(args) {
    const note = resolveAiAgentNote(args.id);
    if (!note) return toolFail(t('没有找到笔记：{0}', String(args.id || '').trim() || t('（未提供 id）')));

    if (isSecretLocked(note)) return toolFail(t('《{0}》正文已加密，需要先在应用里解锁', note.title || '未命名笔记'));

    const content = String(note.content || '');
    const truncated = content.length > AI_AGENT_READ_CHAR_LIMIT;
    return toolOk(t('阅读《{0}》', note.title || '未命名笔记'), truncated ? t('正文过长，已截断') : t('共 {0} 字', content.length), {
        note: noteSummary(note),
        content: truncated ? t('{0}\n…（已截断）', content.slice(0, AI_AGENT_READ_CHAR_LIMIT)) : content
    });
}

function runCreateNote(args) {
    prepareNoteWrite();

    const content = typeof args.content === 'string' ? args.content : '';
    if (!content.trim()) return toolFail(t('新建笔记需要提供正文内容'));

    const folder = typeof args.folder === 'string' && args.folder.trim() ? args.folder.trim() : '默认';
    if (!folderExists(folder)) {
        return toolFail(t('文件夹「{0}」不存在，可用文件夹：{1}（可先用 create_folder 创建）', folder, State.folders.map(folderDisplayName).join(t('、'))));
    }

    const now = Date.now();
    const note = {
        id: generateUniqueItemId('note'),
        title: typeof args.title === 'string' ? args.title.trim() : '',
        content,
        folder,
        tags: normalizeTagList(args.tags),
        isPinned: !!args.pinned,
        isTrashed: false,

        isHidden: false,
        locked: false,
        createdAt: now,
        updatedAt: now
    };

    State.notes.unshift(note);
    markItemKind(note, 'note');
    commitNoteWrite(note);

    return {
        ...toolOk(t('新建笔记《{0}》', note.title || t('未命名笔记')), t('文件夹：{0}{1}', folder, note.tags.length ? t(' · 标签：{0}', note.tags.map(tag => `#${tag}`).join(' ')) : ''), {
            ok: true,
            id: note.id,
            title: note.title,
            folder
        }),
        undo: {
            label: t('新建笔记《{0}》', note.title || t('未命名笔记')),
            apply() {
                deleteNoteFile(note.id);
                State.notes = State.notes.filter(item => item.id !== note.id);
                closeTab(note.id);
                commitNoteWrite();
            }
        }
    };
}

function runUpdateNoteContent(args) {
    prepareNoteWrite();

    const note = resolveAiAgentNote(args.id);
    if (!note) return toolFail(t('没有找到笔记：{0}', String(args.id || '').trim() || t('（未提供 id）')));
    if (note.isTrashed) return toolFail(t('《{0}》在废纸篓中，请先恢复后再修改', note.title || '未命名笔记'));
    if (isSecretLocked(note)) return toolFail(t('《{0}》正文已加密，需要先在应用里解锁', note.title || '未命名笔记'));

    const nextContent = typeof args.content === 'string' ? args.content : '';
    const mode = args.mode === 'append' ? 'append' : 'replace';
    const previousContent = String(note.content || '');
    const base = previousContent.replace(/\s+$/, '');
    note.content = mode === 'append' && base ? `${base}\n\n${nextContent}` : nextContent;
    note.updatedAt = Date.now();

    commitNoteWrite(note);

    const detail = mode === 'append'
        ? t('追加 {0} 字（共 {1} 字）', nextContent.length, note.content.length)
        : t('整体替换（{0} → {1} 字）', previousContent.length, note.content.length);

    return {
        ...toolOk(t('{0}《{1}》正文', mode === 'append' ? '追加' : '重写', note.title || '未命名笔记'), detail, {
            ok: true,
            id: note.id,
            mode,
            length: note.content.length
        }),
        undo: {
            label: t('修改《{0}》正文', note.title || '未命名笔记'),
            apply() {
                const target = findNoteById(note.id);
                if (!target) return;
                target.content = previousContent;
                target.updatedAt = Date.now();
                commitNoteWrite(target);
            }
        }
    };
}

function runUpdateNoteMeta(args) {
    prepareNoteWrite();

    const note = resolveAiAgentNote(args.id);
    if (!note) return toolFail(t('没有找到笔记：{0}', String(args.id || '').trim() || t('（未提供 id）')));
    if (note.isTrashed) return toolFail(t('《{0}》在废纸篓中，请先恢复后再修改', note.title || '未命名笔记'));
    if (isSecretLocked(note)) return toolFail(t('《{0}》正文已加密，需要先在应用里解锁', note.title || '未命名笔记'));

    const before = {
        title: note.title || '',
        folder: note.folder || '默认',
        tags: Array.isArray(note.tags) ? [...note.tags] : [],
        isPinned: !!note.isPinned
    };

    const changes = [];

    if (typeof args.title === 'string') {
        note.title = args.title.trim();
        changes.push(t('标题改为「{0}」', note.title || '未命名笔记'));
    }

    if (typeof args.folder === 'string' && args.folder.trim()) {
        const folder = args.folder.trim();
        if (!folderExists(folder)) {
            return toolFail(t('文件夹「{0}」不存在，可用文件夹：{1}（可先用 create_folder 创建）', folder, State.folders.map(folderDisplayName).join(t('、'))));
        }
        note.folder = folder;
        changes.push(t('文件夹改为「{0}」', folder));
    }

    const hasTagChange = Array.isArray(args.tags) || Array.isArray(args.add_tags) || Array.isArray(args.remove_tags);
    if (hasTagChange) {
        let tags = Array.isArray(args.tags) ? normalizeTagList(args.tags) : [...before.tags];
        if (Array.isArray(args.add_tags)) {
            normalizeTagList(args.add_tags).forEach((tag) => {
                if (!tags.includes(tag)) tags.push(tag);
            });
        }
        if (Array.isArray(args.remove_tags)) {
            const removals = normalizeTagList(args.remove_tags);
            tags = tags.filter(tag => !removals.includes(tag));
        }
        note.tags = tags;
        changes.push(tags.length ? t('标签改为 {0}', tags.map(tag => `#${tag}`).join(' ')) : t('已清空标签'));
    }

    if (typeof args.pinned === 'boolean') {
        note.isPinned = args.pinned;
        changes.push(args.pinned ? t('已置顶') : t('已取消置顶'));
    }

    if (!changes.length) return toolFail(t('没有指定要修改的字段'));

    note.updatedAt = Date.now();
    commitNoteWrite(note);

    return {
        ...toolOk(t('更新《{0}》', before.title || '未命名笔记'), changes.join(' · '), {
            ok: true,
            note: noteSummary(note)
        }),
        undo: {
            label: t('更新《{0}》', before.title || '未命名笔记'),
            apply() {
                const target = findNoteById(note.id);
                if (!target) return;
                target.title = before.title;
                target.folder = before.folder;
                target.tags = [...before.tags];
                target.isPinned = before.isPinned;
                target.updatedAt = Date.now();
                commitNoteWrite(target);
            }
        }
    };
}

function runCreateFolder(args) {
    const name = typeof args.name === 'string' ? args.name.trim() : '';
    if (!name) return toolFail(t('文件夹名称不能为空'));
    if (name === '默认' || folderExists(name)) {
        return toolOk(t('文件夹「{0}」已存在', name), '', { ok: true, name, existed: true });
    }

    State.folders.push(name);

    saveConfig();
    renderApp();

    return {
        ...toolOk(t('新建文件夹「{0}」', name), t('共 {0} 个文件夹', State.folders.length), { ok: true, name, existed: false }),
        undo: {
            label: t('新建文件夹「{0}」', name),
            apply() {
                State.folders = State.folders.filter(folder => folder !== name);
                saveConfig();
                renderApp();
            }
        }
    };
}

async function runTrashNote(args) {
    prepareNoteWrite();

    const note = resolveAiAgentNote(args.id);
    if (!note) return toolFail(t('没有找到笔记：{0}', String(args.id || '').trim() || t('（未提供 id）')));
    if (note.isTrashed) return toolOk(t('《{0}》已在废纸篓中', note.title || '未命名笔记'), '', { ok: true, id: note.id, trashed: true });

const confirmed = await showConfirm(t('将《{0}》移入废纸篓？', note.title || '未命名笔记'), {
        title: t('AI 请求移入废纸篓'),
        detail: t('这是 AI 发起的操作。移入废纸篓后仍可在废纸篓中恢复。'),
        type: 'question',
        icon: 'trash-2',
        confirmLabel: t('移入废纸篓')
    });
    if (!confirmed) return toolFail(t('用户取消了移入废纸篓的操作'));

    const noteId = note.id;
    const title = note.title || t('未命名笔记');
    moveToTrash(noteId);

    return {
        ...toolOk(t('将《{0}》移入废纸篓', title), t('可在废纸篓中恢复'), { ok: true, id: noteId, trashed: true }),
        undo: {
            label: t('将《{0}》移入废纸篓', title),
            apply() {
                restoreFromTrash(noteId);
            }
        }
    };
}

async function executeAiAgentTool(name, rawArguments) {
    let args = {};
    if (typeof rawArguments === 'string' && rawArguments.trim()) {
        try {
            args = JSON.parse(rawArguments);
        } catch (err) {
            return toolFail(t('工具参数不是合法的 JSON，请重新调用并给出合法参数'));
        }
    }
    if (!args || typeof args !== 'object' || Array.isArray(args)) {
        return toolFail(t('工具参数必须是 JSON 对象'));
    }

    try {
        switch (name) {
            case 'list_notes': return runListNotes(args);
            case 'read_note': return runReadNote(args);
            case 'create_note': return runCreateNote(args);
            case 'update_note_content': return runUpdateNoteContent(args);
            case 'update_note_meta': return runUpdateNoteMeta(args);
            case 'create_folder': return runCreateFolder(args);
            case 'trash_note': return await runTrashNote(args);
            default: return toolFail(t('不支持的工具：{0}', name));
        }
    } catch (err) {
        console.error(`[Desktop:ERROR] 执行工具 ${name} 失败:`, err);
        return toolFail(t('执行失败：{0}', err && err.message ? err.message : '未知错误'));
    }
}

function initAiAgent() {
    const toggle = document.getElementById('ai-agent-toggle');
    if (!toggle) return;

    toggle.onclick = () => toggleAiAgentMode(!isAiAgentMode());
    syncAiAgentToggle();
}
