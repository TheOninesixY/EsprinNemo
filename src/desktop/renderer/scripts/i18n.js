(function () {
    const core = window.EsprinNemoI18n;
    const dictionary = window.EsprinNemoDictionaryEn || {};

    const LANGUAGE_ARG_PREFIX = '--esprin-nemo-language=';

    function languageFromArgv() {
        if (typeof process === 'undefined' || !process || !Array.isArray(process.argv)) return '';
        const found = process.argv.find((arg) => typeof arg === 'string' && arg.indexOf(LANGUAGE_ARG_PREFIX) === 0);
        return found ? found.slice(LANGUAGE_ARG_PREFIX.length) : '';
    }

    let language = languageFromArgv() || window.ESPRIN_NEMO_LANGUAGE || core.localeLanguage(navigator.language);
    let translator = core.createTranslator(dictionary, language);

    function t(key, ...args) {
        return translator(key, ...args);
    }

    function applyI18n(root) {
        core.applyDom(root || document, t);
    }

    function syncDocumentLanguage() {
        document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
        window.ESPRIN_NEMO_LANGUAGE = language;
    }

    function folderDisplayName(name) {
        return name === '默认' ? t('默认') : name;
    }

    function setUiLanguage(setting, locale) {
        language = core.resolveLanguage(setting, locale || navigator.language);
        translator = core.createTranslator(dictionary, language);
        syncDocumentLanguage();
    }

    syncDocumentLanguage();

    window.t = t;
    window.applyI18n = applyI18n;
    window.getUiLanguage = () => language;
    window.setUiLanguage = setUiLanguage;
    window.folderDisplayName = folderDisplayName;

    const observer = new MutationObserver((records) => {
        records.forEach((record) => {
            record.addedNodes.forEach((node) => {
                if (node.nodeType === 1) applyI18n(node);
            });
        });
    });

    document.addEventListener('DOMContentLoaded', () => {
        applyI18n(document);
        observer.observe(document.documentElement, { childList: true, subtree: true });
    });

    function watchLanguageChannel() {
        if (typeof require !== 'function') return;
        try {
            const { ipcRenderer } = require('electron');
            ipcRenderer.on('app:language-changed', (event, next) => {
                if (next !== 'zh' && next !== 'en') return;
                setUiLanguage(next);
                applyI18n(document);
                window.dispatchEvent(new CustomEvent('ui-language-changed'));
            });
        } catch (err) {
            console.error('[Desktop:ERROR] 监听界面语言变更失败:', err);
        }
    }

    watchLanguageChannel();
})();
