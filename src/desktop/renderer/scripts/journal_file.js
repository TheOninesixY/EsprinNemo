let journalBusy = false;

function setJournalStatus(text, tone) {
    const status = document.getElementById('journal-status');
    if (!status) return;
    status.textContent = text;
    status.dataset.tone = tone || '';
}

function setJournalBusy(busy) {
    journalBusy = busy;
    ['btn-journal-import', 'btn-journal-export'].forEach((id) => {
        const btn = document.getElementById(id);
        if (btn) btn.disabled = busy;
    });
}

function formatJournalSize(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

function describeJournal(info) {
    const parts = [
        t('{0} 条操作（写入 {1}、删除 {2}）', info.ops, info.puts, info.dels),
        t('最终 {0} 个文件', info.files),
        formatJournalSize(info.contentBytes)
    ];
    if (info.latestSeq) parts.push(t('最新序号 {0}', info.latestSeq));
    if (info.devices && info.devices.length) parts.push(t('涉及 {0} 台设备', info.devices.length));
    if (info.invalid) parts.push(t('跳过 {0} 行无法识别的内容', info.invalid));
    return parts.join(t('；'));
}

async function pickJournalFile() {
    try {
        const picked = await ipcRenderer.invoke('journal:pick-file');
        if (!picked || picked.canceled || !picked.path) return '';
        return picked.path;
    } catch (err) {
        console.error('[Desktop:ERROR] 打开日志文件选择框失败:', err);
        setJournalStatus(t('打开文件选择框失败'), 'error');
        return '';
    }
}

async function inspectJournalFile(filePath) {
    let info = null;
    try {
        info = await ipcRenderer.invoke('journal:inspect', { filePath });
    } catch (err) {
        console.error('[Desktop:ERROR] 读取日志失败:', err);
        setJournalStatus(t('读取日志失败：与主进程通信异常，请重试'), 'error');
        return null;
    }

    if (!info || !info.ok) {
        setJournalStatus(t('读不了这份日志：{0}', (info && info.error) || t('未返回错误详情')), 'error');
        return null;
    }
    return info;
}

async function importJournalFile() {
    if (journalBusy) return;

    const filePath = await pickJournalFile();
    if (!filePath) return;

    setJournalBusy(true);
    setJournalStatus(t('正在读取日志…'));
    try {
        const info = await inspectJournalFile(filePath);
        if (!info) return;

        const confirmed = await showConfirm(t('把《{0}》重放到本地数据？', info.fileName), {
            title: t('导入文件日志'),
            detail: t('日志：{0}。\n', describeJournal(info))
                + t('导入按日志内容逐条重放：日志里写过的文件按内容还原，标记为删除的路径在本地同样删除；')
                + t('日志里没有提到的文件保持原样（这一点与「首次接入」不同，后者以服务端为准）。\n')
                + t('导入不改变同步进度，也不会把内容推给服务端；若日志里含 config.json，本机的偏好设置也会变成日志里的那一份。'),
            confirmLabel: t('开始导入'),
            danger: true
        });
        if (!confirmed) {
            setJournalStatus(t('已取消导入。'));
            return;
        }

flushPendingSave();
        flushActiveAiChatSave();

        setJournalStatus(t('正在重放日志…'));
        const result = await ipcRenderer.invoke('journal:import-file', { filePath });
        if (!result || !result.ok) {
            setJournalStatus(t('导入失败：{0}', (result && result.error) || t('未返回错误详情')), 'error');
            return;
        }

if (result.written || result.deleted) {
            adoptDataDir(DATA_DIR, { message: result.summary });
            ipcRenderer.send('settings:data-changed');
        }
        const failures = result.errors && result.errors.length
            ? t('；有失败项，例如 {0}', result.errors[0])
            : '';
        setJournalStatus(`${result.summary}${failures}`, failures ? 'error' : 'ok');
        showToast(result.summary);
    } catch (err) {
        console.error('[Desktop:ERROR] 导入文件日志失败:', err);
        setJournalStatus(t('导入失败：与主进程通信异常，请重试'), 'error');
    } finally {
        setJournalBusy(false);
    }
}

async function exportJournalFolder() {
    if (journalBusy) return;

    const filePath = await pickJournalFile();
    if (!filePath) return;

    setJournalBusy(true);
    setJournalStatus(t('正在读取日志…'));
    try {
        const info = await inspectJournalFile(filePath);
        if (!info) return;

        const confirmed = await showConfirm(t('把《{0}》摊成一个文件夹？', info.fileName), {
            title: t('文件日志转为文件夹'),
            detail: t('日志：{0}。\n', describeJournal(info))
                + t('导出按日志的最终状态写出目录树（notes/、todos/、ai_chats/… 与数据目录同构），')
                + t('被删除过的路径不会出现；本地数据目录、同步进度与待推送队列都不受影响。\n')
                + t('选一个空文件夹放它：这份目录树可以直接被选成数据存放位置。'),
            confirmLabel: t('选择导出位置')
        });
        if (!confirmed) {
            setJournalStatus(t('已取消导出。'));
            return;
        }

        let picked = null;
        try {
            picked = await ipcRenderer.invoke('journal:pick-folder');
        } catch (err) {
            console.error('[Desktop:ERROR] 打开文件夹选择框失败:', err);
            setJournalStatus(t('打开文件夹选择框失败'), 'error');
            return;
        }
        if (!picked || picked.canceled || !picked.dir) {
            setJournalStatus(t('已取消导出。'));
            return;
        }

        setJournalStatus(t('正在导出…'));
        const result = await ipcRenderer.invoke('journal:export-folder', { filePath, targetDir: picked.dir });
        if (!result || !result.ok) {
            setJournalStatus(t('导出失败：{0}', (result && result.error) || t('未返回错误详情')), 'error');
            return;
        }

        const failures = result.errors && result.errors.length
            ? t('；有失败项，例如 {0}', result.errors[0])
            : '';
        setJournalStatus(t('{0}，位置：{1}{2}', result.summary, result.targetDir, failures), failures ? 'error' : 'ok');
        showToast(t('已导出 {0} 个文件', result.files));
    } catch (err) {
        console.error('[Desktop:ERROR] 文件日志转为文件夹失败:', err);
        setJournalStatus(t('导出失败：与主进程通信异常，请重试'), 'error');
    } finally {
        setJournalBusy(false);
    }
}

function initJournalFileSettings() {
    const importBtn = document.getElementById('btn-journal-import');
    if (importBtn) importBtn.onclick = importJournalFile;

    const exportBtn = document.getElementById('btn-journal-export');
    if (exportBtn) exportBtn.onclick = exportJournalFolder;
}
