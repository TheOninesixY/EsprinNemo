const COMMON_FONT_FAMILIES = [
    'Inter', 'Segoe UI', 'Helvetica Neue', 'Arial', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Noto Sans',
    'Georgia', 'Times New Roman', 'Cambria', 'Source Serif 4', 'Palatino Linotype',
    'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Cascadia Mono', 'Consolas', 'Source Code Pro',
    'Microsoft YaHei', 'Microsoft YaHei UI', 'SimSun', 'SimHei', 'KaiTi', 'FangSong',
    'Noto Sans SC', 'Noto Serif SC', 'Source Han Sans SC', 'Source Han Serif SC', 'LXGW WenKai', 'Microsoft JhengHei'
];

const CJK_FAMILY_PATTERN = /[\u2E80-\u9FFF\u3040-\u30FF\u31C0-\u31EF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;

async function queryFontsViaApi() {
    if (typeof window.queryLocalFonts !== 'function') return null;
    try {
        const available = await window.queryLocalFonts();
        const families = [];
        const seen = new Set();
        (available || []).forEach((font) => {
            const family = font && typeof font.family === 'string' ? font.family.trim() : '';
            const key = family.toLowerCase();
            if (!family || seen.has(key)) return;
            seen.add(key);
            families.push(family);
        });
        return families.length ? families : null;
    } catch (err) {
        console.warn('[Desktop:WARN] Local Font Access API 不可用，改用主进程枚举字体:', err);
        return null;
    }
}

async function queryFontsViaMainProcess() {
    try {
        const families = await ipcRenderer.invoke('fonts:list');
        return Array.isArray(families) && families.length ? families : null;
    } catch (err) {
        console.warn('[Desktop:WARN] 主进程字体枚举失败:', err);
        return null;
    }
}

function normalizeFamilyList(families) {
    const seen = new Set();
    const list = [];
    families.forEach((family) => {
        const name = typeof family === 'string' ? family.trim() : '';
        const key = name.toLowerCase();
        if (!name || seen.has(key)) return;
        seen.add(key);
        list.push(name);
    });
    return list.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }));
}

function quoteFontFamily(name) {
    if (typeof name !== 'string') return '';
    const safe = name.trim().replace(/["\\;{}]/g, '');
    return safe ? `"${safe}"` : '';
}
function applyFonts() {
    const rootStyle = document.documentElement.style;
    const fonts = normalizeFonts(State.fonts);
    const vars = {
        '--font-ui-latin': quoteFontFamily(fonts.uiLatin),
        '--font-ui-cjk': quoteFontFamily(fonts.uiCjk),
        '--font-doc-latin': quoteFontFamily(fonts.docLatin),
        '--font-doc-cjk': quoteFontFamily(fonts.docCjk)
    };
    Object.keys(vars).forEach((key) => {
        if (vars[key]) {
            rootStyle.setProperty(key, vars[key]);
        } else {
            rootStyle.removeProperty(key);
        }
    });
}
const FONT_SELECT_CONFIG = [
    { id: 'setting-font-ui-latin', key: 'uiLatin' },
    { id: 'setting-font-ui-cjk', key: 'uiCjk' },
    { id: 'setting-font-doc-latin', key: 'docLatin' },
    { id: 'setting-font-doc-cjk', key: 'docCjk' }
];

let fontListPopulated = false;

function createFontOptions(families) {
    return families.map((family) => {
        const option = document.createElement('option');
        option.value = family;
        option.textContent = family;
        return option;
    });
}

function appendFontGroup(select, label, families) {
    if (!families.length) return;
    const optgroup = document.createElement('optgroup');
    optgroup.label = label;
    createFontOptions(families).forEach((option) => optgroup.appendChild(option));
    select.appendChild(optgroup);
}

function populateFontSelects(families) {
    const lower = (value) => String(value).toLowerCase();
    const known = new Set(families.map(lower));
    const common = COMMON_FONT_FAMILIES.filter((family) => known.has(lower(family)));
    const commonKeys = new Set(common.map(lower));
    const cjk = families.filter((family) => !commonKeys.has(lower(family)) && CJK_FAMILY_PATTERN.test(family));
    const others = families.filter((family) => !commonKeys.has(lower(family)) && !CJK_FAMILY_PATTERN.test(family));

    const fonts = normalizeFonts(State.fonts);
    FONT_SELECT_CONFIG.forEach((config) => {
        const select = document.getElementById(config.id);
        if (!select) return;

        select.innerHTML = '';
        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = t('系统默认');
        select.appendChild(defaultOption);

        appendFontGroup(select, t('常用字体'), common);
        appendFontGroup(select, t('中日韩字体'), cjk);
        appendFontGroup(select, t('其他字体'), others);
        const selected = fonts[config.key];
        if (selected && !known.has(lower(selected))) {
            appendFontGroup(select, t('当前设置'), [selected]);
        }

        select.value = selected || '';
    });

    fontListPopulated = true;
}

function syncFontSelects() {
    ensureFontListLoaded();
    if (!fontListPopulated) return;
    const fonts = normalizeFonts(State.fonts);
    FONT_SELECT_CONFIG.forEach((config) => {
        const select = document.getElementById(config.id);
        if (select) select.value = fonts[config.key] || '';
    });
}

let loadedFontFamilies = null;

let loadedFontSource = '';

function renderFontListStatus() {
    const status = document.getElementById('font-list-status');
    if (!status || !loadedFontFamilies) return;
    if (loadedFontSource === 'fallback') {
        status.textContent = t('未能读取本机字体列表：已回退到内置常用字体');
    } else if (loadedFontSource === 'error') {
        status.textContent = t('读取本机字体列表失败：已回退到内置常用字体');
    } else {
        status.textContent = t('已读取本机字体 {0} 个（西文与 CJK 共用同一列表）', loadedFontFamilies.length);
    }
}

function refreshFontListLabels() {
    if (!loadedFontFamilies) return;
    populateFontSelects(loadedFontFamilies);
    syncFontSelects();
    renderFontListStatus();
}
async function loadFontList() {
    try {
        let families = await queryFontsViaApi();
        let source = 'api';
        if (!families) {
            families = await queryFontsViaMainProcess();
            source = 'system';
        }
        if (!families) {
            families = COMMON_FONT_FAMILIES;
            source = 'fallback';
        }

        families = normalizeFamilyList(families);
        populateFontSelects(families);

        loadedFontFamilies = families;
        loadedFontSource = source;
        renderFontListStatus();
    } catch (err) {
        console.error('[Desktop:ERROR] 读取本机字体列表失败:', err);
        loadedFontFamilies = normalizeFamilyList(COMMON_FONT_FAMILIES);
        loadedFontSource = 'error';
        populateFontSelects(loadedFontFamilies);
        renderFontListStatus();
    }
}

let fontListPromise = null;

function ensureFontListLoaded() {
    if (fontListPopulated) return null;
    if (!fontListPromise) {
        fontListPromise = loadFontList().finally(() => {

            if (!fontListPopulated) fontListPromise = null;
        });
    }
    return fontListPromise;
}

function initFonts() {
    FONT_SELECT_CONFIG.forEach((config) => {
        const select = document.getElementById(config.id);
        if (!select) return;
        select.onchange = (e) => {
            State.fonts[config.key] = e.target.value || '';
            applyFonts();
            saveConfig();

            if (typeof syncScratchpadAppearance === 'function') syncScratchpadAppearance();
        };
    });

applyFonts();
}
