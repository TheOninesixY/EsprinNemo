const { app } = require('electron');

const core = require('../i18n/i18n_core.js');
const dictionary = require('../i18n/en_us.js');

const ARG_PREFIX = '--esprin-nemo-language=';

let language = 'en';
let translator = core.createTranslator(dictionary, language);

function resolveFromConfig(config) {
  const setting = config && typeof config.language === 'string' ? config.language : 'system';
  return core.resolveLanguage(setting, app.getLocale());
}

function setLanguage(next) {
  language = next === 'zh' ? 'zh' : 'en';
  translator = core.createTranslator(dictionary, language);
  return language;
}

function current() {
  return language;
}

function t(key, ...args) {
  return translator(key, ...args);
}

function languageArg() {
  return `${ARG_PREFIX}${language}`;
}

module.exports = {
  ARG_PREFIX,
  resolveFromConfig,
  setLanguage,
  current,
  t,
  languageArg
};
