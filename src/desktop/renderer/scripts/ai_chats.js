const AI_CHAT_TITLE_MAX_LENGTH = 22;

const AI_CHAT_SAVE_DELAY = 600;

let aiChatsSaveTimer = null;
let aiDrawerOpen = false;

function findAiConversation(id) {
    return State.aiConversations.find(chat => chat.id === id) || null;
}

function createAiConversation() {
    const now = Date.now();
    return { id: generateAiChatId(), title: '', messages: [], createdAt: now, updatedAt: now };
}

function generateAiChatId() {
    let id = generateNoteId();
    while (findAiConversation(id) || fs.existsSync(path.join(AI_CHATS_DIR, `${id}.json`))) {
        id = generateNoteId();
    }
    return id;
}

function ensureAiConversations() {
    if (!Array.isArray(State.aiConversations)) State.aiConversations = [];
    if (!State.aiConversations.length) {
        State.aiConversations.push(createAiConversation());
    }
    let chat = findAiConversation(State.aiActiveConversationId);
    if (!chat) {
        chat = State.aiConversations[0];
        State.aiActiveConversationId = chat.id;
    }
    return chat;
}

function activeAiConversation() {
    return ensureAiConversations();
}

function activeAiMessages() {
    return activeAiConversation().messages;
}

function sortAiConversations() {
    State.aiConversations.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function touchAiConversation(chat) {
    if (!chat) return;
    chat.updatedAt = Date.now();
    sortAiConversations();
}

function trimAiConversations() {
    if (State.aiConversations.length <= AI_CHAT_LIMIT) return;

    const keepIds = new Set(
        State.aiConversations
            .slice()
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
            .slice(0, AI_CHAT_LIMIT)
            .map(chat => chat.id)
    );
    if (State.aiActiveConversationId) keepIds.add(State.aiActiveConversationId);

    State.aiConversations
        .filter(chat => !keepIds.has(chat.id))
        .forEach((chat) => {
            releaseAiAttachments(chat.messages);
            deleteAiChatFile(chat.id);
        });
    State.aiConversations = State.aiConversations.filter(chat => keepIds.has(chat.id));
    sortAiConversations();
}

function aiChatDisplayTitle(chat) {
    if (chat.title) return chat.title;
    const firstQuestion = chat.messages.find(msg => msg.role === 'user' && msg.content);
    return firstQuestion ? deriveAiChatTitle(firstQuestion.content) : t('新对话');
}

function deriveAiChatTitle(text) {
    const line = String(text || '').split('\n').map(part => part.trim()).find(Boolean) || '';
    const cleaned = line.replace(/[#>*`_~]+/g, '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return t('新对话');
    return cleaned.length > AI_CHAT_TITLE_MAX_LENGTH
        ? `${cleaned.slice(0, AI_CHAT_TITLE_MAX_LENGTH)}…`
        : cleaned;
}
function scheduleSaveActiveAiChat() {
    clearTimeout(aiChatsSaveTimer);
    aiChatsSaveTimer = setTimeout(() => {
        aiChatsSaveTimer = null;
        saveConfig();
    }, AI_CHAT_SAVE_DELAY);
}

function flushActiveAiChatSave() {
    if (!aiChatsSaveTimer) return;
    clearTimeout(aiChatsSaveTimer);
    aiChatsSaveTimer = null;
    saveConfig();
}
function adoptAiChats(chats) {
    const source = (chats && typeof chats === 'object') ? chats : {};
    State.aiConversations = Array.isArray(source.conversations) ? source.conversations : [];
    State.aiActiveConversationId = typeof source.activeId === 'string' ? source.activeId : '';
    ensureAiConversations();
    closeAiDrawer();
}
function newAiConversation() {
    const current = activeAiConversation();
    if (current.messages.length) {
        const chat = createAiConversation();
        State.aiConversations.unshift(chat);
        State.aiActiveConversationId = chat.id;
        trimAiConversations();
        saveAiChat(chat);
        saveConfig();
    }

    closeAiDrawer();
    renderAiMessages();
    renderAiChatList();
    updateAiScopeOptions();
    updateAiComposerState();
    focusAiInput();
    return activeAiConversation();
}

function switchAiConversation(id) {
    const chat = findAiConversation(id);
    if (!chat) return;
    if (chat.id !== State.aiActiveConversationId) {
        State.aiActiveConversationId = chat.id;
        scheduleSaveActiveAiChat();
    }
    closeAiDrawer();
    renderAiMessages();
    renderAiChatList();
    updateAiScopeOptions();
    updateAiComposerState();
    focusAiInput();
}

async function deleteAiConversation(id) {
    const chat = findAiConversation(id);
    if (!chat) return;

    const rounds = chat.messages.filter(msg => msg.role === 'user').length;
    const confirmed = await showConfirm(t('删除对话“{0}”？', aiChatDisplayTitle(chat)), {
        title: t('删除对话'),
        detail: t('{0}连同 ai_chats 下的对话文件一并从本机永久移除，此操作无法撤销。', rounds ? t('其中的 {0} 轮问答将', rounds) : t('该对话将')),
        type: 'warning',
        icon: 'trash',
        confirmLabel: t('删除'),
        danger: true
    });
    if (!confirmed) return;
    if (State.aiStreaming && State.aiStreamingChatId === id) stopAiGeneration();

    State.aiConversations = State.aiConversations.filter(item => item.id !== id);
    deleteAiChatFile(id);
    releaseAiAttachments(chat.messages);

    if (State.aiActiveConversationId === id) {
        State.aiActiveConversationId = State.aiConversations.length ? State.aiConversations[0].id : '';
    }
    ensureAiConversations();
    saveConfig();
    renderAiMessages();
    renderAiChatList();
    updateAiScopeOptions();
    updateAiComposerState();
    showToast(t('已删除对话'));
}

async function renameAiConversation(id) {
    const chat = findAiConversation(id);
    if (!chat) return;

    const value = await showPrompt(t('对话名称'), {
        title: t('重命名对话'),
        value: chat.title || '',
        placeholder: t('留空则按第一条提问自动命名'),
        confirmLabel: t('保存')
    });
    if (value === null) return;

    chat.title = value.slice(0, 60);
    touchAiConversation(chat);
    saveAiChat(chat);
    renderAiChatList();
    showToast(value ? t('已重命名对话') : t('已恢复自动标题'));
}

function openAiDrawer() {
    const drawer = document.getElementById('ai-drawer');
    if (!drawer) return;
    aiDrawerOpen = true;
    drawer.classList.remove('hidden');
    renderAiChatList();
}

function closeAiDrawer() {
    aiDrawerOpen = false;
    const drawer = document.getElementById('ai-drawer');
    if (drawer) drawer.classList.add('hidden');
}

function toggleAiDrawer() {
    if (aiDrawerOpen) closeAiDrawer();
    else openAiDrawer();
}

function createAiChatActionButton(icon, title, handler) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ai-chat-action${icon === 'trash-2' ? ' danger' : ''}`;
    btn.title = title;
    btn.innerHTML = `<span class="icon xs" data-lucide="${icon}" aria-hidden="true"></span>`;
    btn.onclick = (event) => {
        event.stopPropagation();
        handler();
    };
    return btn;
}

function renderAiChatList() {
    const list = document.getElementById('ai-chat-list');
    if (!list) return;

    sortAiConversations();
    list.innerHTML = '';

    if (!State.aiConversations.length) {
        const empty = document.createElement('div');
        empty.className = 'ai-chat-empty';
        empty.textContent = t('还没有对话记录');
        list.appendChild(empty);
        return;
    }

    State.aiConversations.forEach((chat) => {
        const item = document.createElement('div');
        item.className = `ai-chat-item${chat.id === State.aiActiveConversationId ? ' active' : ''}`;
        item.onclick = () => switchAiConversation(chat.id);

        const main = document.createElement('div');
        main.className = 'ai-chat-item-main';

        const title = document.createElement('div');
        title.className = 'ai-chat-item-title';
        title.textContent = aiChatDisplayTitle(chat);

        const rounds = chat.messages.filter(msg => msg.role === 'user').length;
        const streaming = State.aiStreaming && chat.id === State.aiStreamingChatId;
        const meta = document.createElement('div');
        meta.className = `ai-chat-item-meta${streaming ? ' streaming' : ''}`;
        const parts = [];
        if (streaming) parts.push(t('生成中'));
        parts.push(rounds ? t('{0} 轮问答', rounds) : t('还没有提问'));
        parts.push(formatDate(chat.updatedAt));
        meta.textContent = parts.join(' · ');

        main.appendChild(title);
        main.appendChild(meta);
        item.appendChild(main);

        const actions = document.createElement('div');
        actions.className = 'ai-chat-item-actions';
        actions.appendChild(createAiChatActionButton('pencil', t('重命名'), () => renameAiConversation(chat.id)));
        actions.appendChild(createAiChatActionButton('trash-2', t('删除'), () => deleteAiConversation(chat.id)));
        item.appendChild(actions);

        list.appendChild(item);
    });
}

function initAiChats() {
    const drawer = document.getElementById('ai-drawer');
    if (!drawer) return;

    const newBtn = document.getElementById('btn-ai-new-chat');
    if (newBtn) newBtn.onclick = () => newAiConversation();

    const drawerNewBtn = document.getElementById('btn-ai-drawer-new');
    if (drawerNewBtn) drawerNewBtn.onclick = () => newAiConversation();

    const historyBtn = document.getElementById('btn-ai-history');
    if (historyBtn) historyBtn.onclick = toggleAiDrawer;

    const drawerCloseBtn = document.getElementById('btn-ai-drawer-close');
    if (drawerCloseBtn) drawerCloseBtn.onclick = closeAiDrawer;

window.addEventListener('beforeunload', flushActiveAiChatSave);

    renderAiChatList();
}
