/* BerryUIKI API — public home page: live status, model plaza, account slot. */
import { t } from './i18n.js';
import { wireChrome } from './chrome.js';
import { wireCopy, $ } from './ui.js';
import { mountModelPlaza } from './plaza.js';
import { getSession, setSession, publicApi, userApi } from './api.js';

const BASE_URL = 'https://api.berryuiki.com';

function setStatus(kind) {
  const dot = $('#status-dot');
  const text = $('#status-text');
  const termStatus = $('#term-status');
  if (dot) {
    dot.classList.toggle('is-online', kind === 'ok');
    dot.classList.toggle('is-degraded', kind === 'degraded');
    dot.classList.toggle('is-down', kind === 'down');
  }
  const labelKey = kind === 'ok' ? 'home.hero.statusOnline' : kind === 'degraded' ? 'home.hero.statusDegraded' : 'home.hero.statusOffline';
  if (text) text.textContent = t(labelKey);
  if (termStatus) termStatus.textContent = kind === 'ok' ? 'operational' : kind === 'degraded' ? 'degraded' : 'unreachable';
}

async function checkHealth() {
  try {
    const data = await publicApi.health();
    const time = $('#term-time');
    if (time) time.textContent = data && data.time ? String(data.time) : new Date().toISOString();
    if (data && data.status === 'degraded') setStatus('degraded');
    else if (data && (data.ok || data.status === 'operational')) setStatus('ok');
    else setStatus('down');
  } catch (error) {
    setStatus('down');
  }
}

async function loadModels(plaza) {
  try {
    const data = await publicApi.models();
    const models = (data && data.data) || [];
    plaza.setModels(models);
  } catch (error) {
    plaza.setUnavailable();
  }
}

async function loadConfig() {
  try {
    const config = await publicApi.config();
    const bar = $('#announcement');
    if (bar && config && config.announcement) {
      bar.textContent = config.announcement;
      bar.hidden = false;
    }
  } catch (error) {
    /* the home page works without config */
  }
}

function renderAccountSlot(user) {
  const slot = $('#account-slot');
  if (!slot) return;
  slot.textContent = '';
  const link = document.createElement('a');
  link.className = 'account-link';
  if (user) {
    link.href = '/console/#/account';
    link.textContent = user.nickname || user.username || t('common.console');
    link.title = t('console.signedInAs', { name: user.username || user.nickname || '' });
  } else {
    link.href = '/console/';
    link.textContent = t('common.signIn');
  }
  slot.appendChild(link);
}

async function loadAccount() {
  if (getSession()) {
    try {
      const data = await userApi.me();
      renderAccountSlot(data && data.user);
      return;
    } catch (error) {
      if (error && error.status === 401) setSession('');
    }
  }
  try {
    const data = await publicApi.session();
    renderAccountSlot(data && data.user);
  } catch (error) {
    renderAccountSlot(null);
  }
}

function main() {
  wireChrome(document);
  wireCopy(document);
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
  const baseEl = $('#base-url');
  if (baseEl) baseEl.textContent = BASE_URL;

  const plazaHost = $('#model-plaza');
  const plaza = plazaHost ? mountModelPlaza(plazaHost, {
    emptyText: t('home.models.empty'),
    unavailableText: t('home.models.unavailable'),
    loadingText: t('home.models.loading')
  }) : null;

  checkHealth();
  loadConfig();
  if (plaza) loadModels(plaza);
  loadAccount();

  window.addEventListener('berry:session-change', loadAccount);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkHealth();
      loadAccount();
    }
  });
}

main();
