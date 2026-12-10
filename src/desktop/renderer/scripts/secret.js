const nodeCrypto = require('node:crypto');

const SECRET_ENVELOPE_HEAD = '-----ESPRIN SECRET-----';
const SECRET_ENVELOPE_TAIL = '-----END ESPRIN SECRET-----';
const SECRET_KDF = 'PBKDF2-SHA256';
const SECRET_CIPHER = 'AES-256-GCM';

const SECRET_ITERATIONS = 250000;
const SECRET_KEY_BYTES = 32;
const SECRET_SALT_BYTES = 16;
const SECRET_IV_BYTES = 12;
const SECRET_TAG_BYTES = 16;
const SECRET_PASSWORD_MIN = 4;

const secretUnlocked = new Map();

function isSecretEnvelope(text) {
    return typeof text === 'string' && text.startsWith(SECRET_ENVELOPE_HEAD);
}

function parseSecretEnvelope(text) {
    if (!isSecretEnvelope(text)) return null;
    const body = text.slice(SECRET_ENVELOPE_HEAD.length, text.lastIndexOf(SECRET_ENVELOPE_TAIL)).trim();
    if (!body) return null;
    try {
        const payload = JSON.parse(body);
        const iterations = Number(payload && payload.iter);
        if (!Number.isFinite(iterations) || iterations < 1000) return null;
        if (payload.cipher && payload.cipher !== SECRET_CIPHER) return null;
        if (payload.kdf && payload.kdf !== SECRET_KDF) return null;
        const salt = Buffer.from(String(payload.salt || ''), 'base64');
        const iv = Buffer.from(String(payload.iv || ''), 'base64');
        const ct = Buffer.from(String(payload.ct || ''), 'base64');

        if (salt.length < 8 || iv.length !== SECRET_IV_BYTES || ct.length < SECRET_TAG_BYTES) return null;
        return { iterations: Math.round(iterations), salt, iv, ct };
    } catch (err) {
        return null;
    }
}

function deriveSecretKey(password, salt, iterations) {
    return nodeCrypto.pbkdf2Sync(String(password), salt, iterations, SECRET_KEY_BYTES, 'sha256');
}

function sealSecretContent(key, iv, plaintext, salt, iterations = SECRET_ITERATIONS) {
    const cipher = nodeCrypto.createCipheriv(SECRET_CIPHER, key, iv);
    const data = Buffer.concat([cipher.update(String(plaintext == null ? '' : plaintext), 'utf8'), cipher.final()]);
    const payload = {
        v: 1,
        kdf: SECRET_KDF,
        iter: iterations,
        salt: salt ? salt.toString('base64') : '',
        cipher: SECRET_CIPHER,
        iv: iv.toString('base64'),
        ct: Buffer.concat([data, cipher.getAuthTag()]).toString('base64')
    };
    return `${SECRET_ENVELOPE_HEAD}\n${JSON.stringify(payload)}\n${SECRET_ENVELOPE_TAIL}`;
}

function encryptSecretContent(password, plaintext) {
    const salt = nodeCrypto.randomBytes(SECRET_SALT_BYTES);
    const iv = nodeCrypto.randomBytes(SECRET_IV_BYTES);
    const key = deriveSecretKey(password, salt, SECRET_ITERATIONS);
    return { envelope: sealSecretContent(key, iv, plaintext, salt), key, salt };
}

function openSecretEnvelope(password, envelopeText) {
    const parsed = parseSecretEnvelope(envelopeText);
    if (!parsed) return { ok: false, error: t('密文格式无法识别') };

    try {
        const key = deriveSecretKey(password, parsed.salt, parsed.iterations);
        const tag = parsed.ct.subarray(parsed.ct.length - SECRET_TAG_BYTES);
        const data = parsed.ct.subarray(0, parsed.ct.length - SECRET_TAG_BYTES);
        const decipher = nodeCrypto.createDecipheriv(SECRET_CIPHER, key, parsed.iv);
        decipher.setAuthTag(tag);
        const text = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
        return { ok: true, text, key, salt: parsed.salt, iterations: parsed.iterations };
    } catch (err) {
        return { ok: false, error: t('密码不正确') };
    }
}

function serializeSecretBody(item) {
    const content = String((item && item.content) || '');
    if (!item || item.locked !== true) return content;
    const session = secretUnlocked.get(item.id);
    if (!session) return content;
    return sealSecretContent(session.key, nodeCrypto.randomBytes(SECRET_IV_BYTES), content, session.salt, session.iterations);
}

function isSecretLocked(item) {
    return !!(item && item.locked === true && item.unlocked !== true);
}

function isSecretHidden(item) {
    return !!(item && item.isHidden === true);
}

function isSecretItem(item) {
    return !!(item && (item.locked === true || item.isHidden === true));
}

function isSecretRevealed(item) {
    return !isSecretLocked(item);
}

function secretStateLabel(item) {
    const parts = [itemKindLabel(item)];
    if (isSecretHidden(item)) parts.push(t('已隐藏'));
    if (item.locked === true) parts.push(item.unlocked === true ? t('已加密 · 已解锁') : t('已加密 · 未解锁'));
    return parts.join(' · ');
}

function clearSecretSession() {
    secretUnlocked.clear();
}

function forgetSecretKey(itemId) {
    secretUnlocked.delete(itemId);
}

async function askNewSecretPassword() {
    const password = await showPasswordPrompt(t('设置密码后正文将加密保存'), {
        title: t('设置密码'),
        icon: 'lock',
        label: t('密码（至少 {0} 位）', SECRET_PASSWORD_MIN),
        placeholder: t('输入密码...'),
        confirmLabel: t('下一步'),
        detail: t('密码不会被保存，也无法找回：忘记密码后这篇文档的正文无法恢复。')
            + t('标题、文件夹、标签与时间等元数据保持明文，正文以 AES-256-GCM 加密后落盘。')
    });
    if (password === null) return null;
    if (password.length < SECRET_PASSWORD_MIN) {
        showToast(t('设置失败：密码至少 {0} 位', SECRET_PASSWORD_MIN));
        return null;
    }

    const repeat = await showPasswordPrompt(t('请再次输入同一密码'), {
        title: t('设置密码'),
        icon: 'lock',
        label: t('确认密码'),
        placeholder: t('再次输入密码...'),
        confirmLabel: t('设置密码')
    });
    if (repeat === null) return null;
    if (repeat !== password) {
        showToast(t('设置失败：两次输入的密码不一致'));
        return null;
    }
    return password;
}

function toggleItemHidden(itemId) {
    const item = getItemById(itemId);
    if (!item) return;

    if (typeof isSharedItem === 'function' && isSharedItem(item)) {
        showToast(t('共享笔记不能隐藏：状态会一并写到所有者的那份笔记上'));
        return;
    }
    item.isHidden = !isSecretHidden(item);
    saveItem(item);
    ipcRenderer.send('settings:data-changed');
    renderApp();
    showToast(item.isHidden ? t('已隐藏：可在「设置 → 秘密本」中找回') : t('已取消隐藏'));
}

async function setItemPassword(itemId) {
    const item = getItemById(itemId);
    if (!item || item.locked === true) return;

    if (typeof isSharedItem === 'function' && isSharedItem(item)) {
        showToast(t('共享笔记不能设置密码：正文需与所有者保持一致'));
        return;
    }

if (State.activeNoteId === itemId) flushPendingSave();

    const password = await askNewSecretPassword();
    if (password === null) return;

    const sealed = encryptSecretContent(password, item.content || '');
    const plaintext = item.content || '';

item.locked = true;
    item.unlocked = false;
    item.content = sealed.envelope;
    saveItem(item);
    ipcRenderer.send('settings:data-changed');

    secretUnlocked.set(item.id, { key: sealed.key, salt: sealed.salt, iterations: SECRET_ITERATIONS });
    item.content = plaintext;
    item.unlocked = true;

    renderApp();
    showToast(t('已设置密码：正文以密文保存，关闭应用后需要重新输入密码'));
}

async function unlockItem(itemId) {
    const item = getItemById(itemId);
    if (!item || !isSecretLocked(item)) return false;

    const password = await showPasswordPrompt(t('输入《{0}》的密码', itemDisplayTitle(item)), {
        title: t('解锁文档'),
        icon: 'lock-open',
        label: t('密码'),
        placeholder: t('输入密码...'),
        confirmLabel: t('解锁')
    });
    if (password === null) return false;

    const opened = openSecretEnvelope(password, item.content);
    if (!opened.ok) {
        showToast(t('解锁失败：{0}', opened.error));
        return false;
    }

    secretUnlocked.set(item.id, { key: opened.key, salt: opened.salt, iterations: opened.iterations });
    item.content = opened.text;
    item.unlocked = true;

    renderApp();
    showToast(t('已解锁：关闭应用或点「立即锁定」后重新上锁'));
    return true;
}

function lockItemNow(itemId) {
    const item = getItemById(itemId);
    if (!item || item.locked !== true) return;
    if (State.activeNoteId === itemId) flushPendingSave();

    const session = secretUnlocked.get(item.id);
    if (session) {
        item.content = sealSecretContent(
            session.key,
            nodeCrypto.randomBytes(SECRET_IV_BYTES),
            item.content || '',
            session.salt,
            session.iterations
        );
    }
    item.unlocked = false;
    secretUnlocked.delete(item.id);
    saveItem(item);
    ipcRenderer.send('settings:data-changed');
    renderApp();
    showToast(t('已锁定'));
}

async function removeItemPassword(itemId) {
    const item = getItemById(itemId);
    if (!item || item.locked !== true) return;
    if (State.activeNoteId === itemId) flushPendingSave();

    let plaintext = '';
    if (item.unlocked === true) {

        plaintext = item.content || '';
    } else {
        const password = await showPasswordPrompt(t('解除《{0}》的密码', itemDisplayTitle(item)), {
            title: t('解除密码'),
            icon: 'key-round',
            label: t('密码'),
            placeholder: t('输入密码...'),
            confirmLabel: t('解除密码'),
            detail: t('验证通过后正文恢复为明文保存，该文档不再需要密码即可打开。')
        });
        if (password === null) return;

        const opened = openSecretEnvelope(password, item.content);
        if (!opened.ok) {
            showToast(t('解除失败：{0}', opened.error));
            return;
        }
        plaintext = opened.text;
    }

    item.content = plaintext;
    item.locked = false;
    item.unlocked = false;
    secretUnlocked.delete(item.id);
    saveItem(item);
    ipcRenderer.send('settings:data-changed');
    renderApp();
    showToast(t('已解除密码：正文恢复为明文保存'));
}

async function ensureItemRevealed(itemId) {
    const item = getItemById(itemId);
    if (!item || !isSecretLocked(item)) return !!item;
    return unlockItem(itemId);
}

function secretActionButton(label, title, variant, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `settings-btn${variant ? ` ${variant}` : ''}`;
    btn.textContent = label;
    if (title) btn.title = title;
    btn.onclick = onClick;
    return btn;
}

function createSecretRow(item) {
    const row = document.createElement('div');
    row.className = 'secret-item';

    const main = document.createElement('div');
    main.className = 'secret-item-main';

    const icon = document.createElement('span');
    icon.className = 'icon sm';
    setLucideIcon(icon, item.locked === true ? (item.unlocked === true ? 'lock-open' : 'lock') : 'eye-off');

    const text = document.createElement('div');
    text.className = 'secret-item-text';

    const title = document.createElement('span');
    title.className = 'secret-item-title';
    title.textContent = itemDisplayTitle(item);

    const meta = document.createElement('span');
    meta.className = 'secret-item-meta';
    meta.textContent = t('{0} · 修改于 {1}', secretStateLabel(item), formatDate(item.updatedAt));

    text.append(title, meta);
    main.append(icon, text);

    const actions = document.createElement('div');
    actions.className = 'settings-actions';

    actions.appendChild(secretActionButton(t('打开'), t('在标签页打开该文档'), '', () => {
        openTab(item.id);
        renderApp();
    }));

    if (isSecretHidden(item)) {
        actions.appendChild(secretActionButton(t('取消隐藏'), t('重新出现在列表与搜索中'), '', () => toggleItemHidden(item.id)));
    }

    if (isSecretLocked(item)) {
        actions.appendChild(secretActionButton(t('解锁'), t('输入密码后查看与编辑正文'), 'primary', () => unlockItem(item.id)));
    } else if (item.locked === true) {
        actions.appendChild(secretActionButton(t('立即锁定'), t('清除内存里的明文与密钥'), '', () => lockItemNow(item.id)));
    }

    actions.appendChild(item.locked === true
        ? secretActionButton(t('解除密码'), t('验证密码后改为明文保存'), '', () => removeItemPassword(item.id))
        : secretActionButton(t('设置密码'), t('加密正文，打开时需要输入密码'), '', () => setItemPassword(item.id)));

    row.append(main, actions);
    return row;
}

function syncSecretSettingsUI() {
    const container = document.getElementById('secret-list');
    if (!container) return;

    const items = [...State.notes, ...State.todos]
        .filter(isSecretItem)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    container.innerHTML = '';
    if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'secret-empty';
        empty.textContent = t('暂无隐藏或已加密的文档：在列表里右键一篇笔记或待办即可设置。');
        container.appendChild(empty);
    } else {
        items.forEach(item => container.appendChild(createSecretRow(item)));
    }

    const status = document.getElementById('secret-status');
    if (status) {
        const hidden = items.filter(isSecretHidden).length;
        const locked = items.filter(item => item.locked === true).length;
        const opened = items.filter(item => item.locked === true && item.unlocked === true).length;
        status.textContent = t('共 {0} 条：隐藏 {1} 条 · 加密 {2} 条（本轮已解锁 {3} 条）', items.length, hidden, locked, opened);
    }
}

function initSecretSettings() {
    const refreshBtn = document.getElementById('btn-secret-refresh');
    if (refreshBtn) {
        refreshBtn.onclick = () => {
            syncSecretSettingsUI();
            showToast(t('已刷新秘密本'));
        };
    }
}
