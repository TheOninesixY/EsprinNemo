(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module && module.exports) module.exports = api;
    if (root) root.EsprinNemoI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const LANGUAGES = ['system', 'zh', 'en'];

    const PLACEHOLDER = /\{(\d+)\}/g;

    function normalizeLanguage(value) {
        return LANGUAGES.indexOf(value) === -1 ? 'system' : value;
    }

    function localeLanguage(locale) {
        return String(locale || '').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    }

    function resolveLanguage(setting, locale) {
        const preference = normalizeLanguage(setting);
        if (preference !== 'system') return preference;
        return localeLanguage(locale);
    }

    function fill(text, args) {
        if (!args || !args.length) return text;
        return String(text).replace(PLACEHOLDER, (match, index) => {
            const value = args[Number(index)];
            return value === undefined || value === null ? '' : String(value);
        });
    }

    function createTranslator(dictionary, language) {
        const table = dictionary && typeof dictionary === 'object' ? dictionary : {};
        return function t(key, ...args) {
            const source = key === undefined || key === null ? '' : String(key);
            if (language === 'zh') return fill(source, args);
            const value = Object.prototype.hasOwnProperty.call(table, source) ? table[source] : source;
            return fill(value, args);
        };
    }

    function applyDom(root, t) {
        if (!root || typeof t !== 'function') return;
        const elements = root.querySelectorAll('[data-i18n], [data-i18n-title], [data-i18n-placeholder], [data-i18n-aria-label], [data-i18n-alt], [data-i18n-label]');
        elements.forEach((element) => {
            if (element.hasAttribute('data-i18n')) {
                const key = element.getAttribute('data-i18n');
                if (key) element.textContent = t(key);
            }
            if (element.hasAttribute('data-i18n-title')) {
                const key = element.getAttribute('data-i18n-title');
                if (key) element.setAttribute('title', t(key));
            }
            if (element.hasAttribute('data-i18n-placeholder')) {
                const key = element.getAttribute('data-i18n-placeholder');
                if (key) element.setAttribute('placeholder', t(key));
            }
            if (element.hasAttribute('data-i18n-aria-label')) {
                const key = element.getAttribute('data-i18n-aria-label');
                if (key) element.setAttribute('aria-label', t(key));
            }
            if (element.hasAttribute('data-i18n-alt')) {
                const key = element.getAttribute('data-i18n-alt');
                if (key) element.setAttribute('alt', t(key));
            }
            if (element.hasAttribute('data-i18n-label')) {
                const key = element.getAttribute('data-i18n-label');
                if (key) element.setAttribute('label', t(key));
            }
        });
        const titles = root.querySelectorAll('title[data-i18n-document-title]');
        titles.forEach((node) => {
            const key = node.getAttribute('data-i18n-document-title');
            if (key) node.textContent = t(key);
        });
    }

    return {
        LANGUAGES,
        normalizeLanguage,
        localeLanguage,
        resolveLanguage,
        createTranslator,
        applyDom
    };
});
