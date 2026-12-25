/* BerryUIKI API — two-language copy layer (English + Simplified Chinese).
   Static markup carries data-i18n / data-i18n-attr attributes; dynamic
   markup calls t(). Switching language saves the choice and reloads, so the
   English DOM text is never mutated in place (same idea as cowbot-web's
   console, with the strings living in plain modules instead of one big table). */
import EN from './i18n-en.js';
import ZH from './i18n-zh.js';

export const LANGS = [
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'zh', short: '中文', label: '简体中文' }
];
export const DICTS = { en: EN, zh: ZH };
const KEY = 'bai.lang';

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && DICTS[saved]) return saved;
  } catch (error) {
    /* private mode */
  }
  const nav = String((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : 'en';
}

let lang = detect();

export function currentLang() {
  return lang;
}

export function setLang(code) {
  if (!DICTS[code]) return;
  lang = code;
  try {
    localStorage.setItem(KEY, code);
  } catch (error) {
    /* private mode: the current page still re-renders */
  }
  document.documentElement.lang = code === 'zh' ? 'zh-Hans' : 'en';
}

export function toggleLang() {
  setLang(lang === 'zh' ? 'en' : 'zh');
  location.reload();
}

/** Translate a key; unknown keys fall back to English, then to the key itself. */
export function t(key, vars) {
  const table = DICTS[lang] || EN;
  let text = table[key];
  if (text === undefined) text = EN[key];
  if (text === undefined) return key;
  if (vars) {
    for (const name of Object.keys(vars)) {
      text = text.replaceAll('{' + name + '}', String(vars[name]));
    }
  }
  return text;
}

/** True when a string exists in the dictionary (used by the check script). */
export function hasKey(key) {
  return Object.prototype.hasOwnProperty.call(EN, key);
}

/** Fill a DOM subtree from data-i18n attributes. Safe to call repeatedly. */
export function applyI18n(root = document) {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    el.getAttribute('data-i18n-attr').split(';').forEach((pair) => {
      const index = pair.indexOf(':');
      if (index < 0) return;
      const attr = pair.slice(0, index).trim();
      const key = pair.slice(index + 1).trim();
      if (attr && key) el.setAttribute(attr, t(key));
    });
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.getAttribute('data-i18n-title'));
  });
  const titleEl = document.querySelector('title[data-i18n]');
  if (titleEl) document.title = t(titleEl.getAttribute('data-i18n'));
}

export function langLabel(code) {
  const found = LANGS.find((item) => item.code === code);
  return found ? found.label : code;
}
