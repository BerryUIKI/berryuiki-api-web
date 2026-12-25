/* Shared page chrome: apply the dictionary, wire the theme and language
   toggles every page carries. Theme state lives in assets/theme.js. */
import { applyI18n, currentLang, toggleLang, t } from './i18n.js';

function syncThemeButton(button) {
  const dark = (window.BerryTheme ? window.BerryTheme.get() : document.documentElement.dataset.theme) !== 'light';
  const label = t(dark ? 'common.themeToLight' : 'common.themeToDark');
  button.setAttribute('aria-label', label);
  button.title = label;
  button.setAttribute('aria-pressed', String(!dark));
}

export function syncChromeLabels(root = document) {
  root.querySelectorAll('[data-theme-toggle]').forEach(syncThemeButton);
  root.querySelectorAll('[data-lang-toggle]').forEach((button) => {
    const text = currentLang() === 'zh' ? 'EN' : '中文';
    button.textContent = text;
    button.setAttribute('aria-label', t('common.language'));
    button.title = t('common.language');
  });
}

export function wireChrome(root = document) {
  applyI18n(root);
  syncChromeLabels(root);

  root.querySelectorAll('[data-theme-toggle]').forEach((button) => {
    if (button.dataset.berryWired) return;
    button.dataset.berryWired = '1';
    button.addEventListener('click', () => {
      if (window.BerryTheme) window.BerryTheme.toggle();
    });
  });

  root.querySelectorAll('[data-lang-toggle]').forEach((button) => {
    if (button.dataset.berryWired) return;
    button.dataset.berryWired = '1';
    button.addEventListener('click', toggleLang);
  });

  document.addEventListener('berry:themechange', () => syncChromeLabels(root));
}

/** The two small icon toggles used in every header, as markup. */
export function chromeToggles() {
  return (
    '<button class="icon-btn" type="button" data-theme-toggle aria-label="Theme">' +
    '<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></svg>' +
    '<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>' +
    '</button>' +
    '<button class="icon-btn lang-btn" type="button" data-lang-toggle aria-label="Language">中文</button>'
  );
}
