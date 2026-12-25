/* BerryUIKI API Operator Console — served at /admin/.
   Sign-in is two steps: an operator account password, then a six-digit TOTP
   code. Before an authenticator is enrolled, the static admin key is pasted
   once to enrol; it is never stored. Talks to /admin/api/* on the same origin
   with the adm_... session kept in localStorage["bai.admin.session"]. */
import { t } from '../assets/i18n.js';
import { wireChrome, chromeToggles } from '../assets/chrome.js';
import { $, $$, html, raw, mount, toast, toastError, loadingBlock, sidebar, markActiveSidebar, parseRoute } from '../assets/ui.js';
import { ApiError, adminApi, getAdminSession, setAdminSession } from '../assets/api.js';

import * as overviewPage from './pages/admin-overview.js';
import * as accountsPage from './pages/admin-accounts.js';
import * as channelsPage from './pages/admin-channels.js';
import * as codesPage from './pages/admin-codes.js';
import * as depositsPage from './pages/admin-deposits.js';
import * as logsPage from './pages/admin-logs.js';
import * as auditPage from './pages/admin-audit.js';
import * as settingsPage from './pages/admin-settings.js';

const USERNAME_KEY = 'bai.admin.username';
const root = $('#root') || document.body;
let operatorName = '';
try { operatorName = localStorage.getItem(USERNAME_KEY) || ''; } catch (error) { operatorName = ''; }
let routeToken = 0;

function rememberOperator(name) {
  operatorName = name || '';
  try {
    if (name) localStorage.setItem(USERNAME_KEY, name);
    else localStorage.removeItem(USERNAME_KEY);
  } catch (error) { /* private mode */ }
}

function entryCard(inner, title) {
  const tools = document.createElement('div');
  tools.className = 'entry-tools';
  tools.innerHTML = chromeToggles();
  document.title = title + ' · BerryUIKI API';
  mount(root, html`<div class="entry-single"><div class="entry-card">${inner}</div></div>`);
  const host = root.querySelector('.entry-single');
  host.insertBefore(tools, host.firstChild);
  wireChrome(document);
  return root;
}

function showFormError(form, message) {
  const node = form.querySelector('[data-role="error"]');
  if (!node) return;
  node.textContent = message || '';
  node.hidden = !message;
}

/* ---- Entry flows --------------------------------------------------------- */

function renderAdminKeyEntry(noticeText) {
  const card = entryCard(html`
    <h1>${t('admin.entryTitle')}</h1>
    <p class="entry-lede">${t('admin.entryLede')}</p>
    ${noticeText ? html`<div class="notice notice-warn mb-18"><div>${noticeText}</div></div>` : ''}
    <form class="entry-form" data-login-form novalidate>
      <div class="field"><label for="ad-user">${t('auth.username')}</label><input id="ad-user" name="username" type="text" autocomplete="username" required /></div>
      <div class="field"><label for="ad-pass">${t('auth.password')}</label><input id="ad-pass" name="password" type="password" autocomplete="current-password" required /></div>
      <p class="form-error" data-role="error" hidden></p>
      <button class="btn btn-primary btn-block" type="submit">${t('admin.continue')}</button>
    </form>
  `, 'Operator');
  const form = $('[data-login-form]', card);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    if (!username || !password) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const res = await adminApi.login(username, password);
      renderCodeEntry(res.pending, res.username || username);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        await enter();
        return;
      }
      showFormError(form, err && err.message ? err.message : t('common.error'));
      submit.disabled = false;
    }
  });
}

function renderCodeEntry(pending, username) {
  const card = entryCard(html`
    <h1>${t('admin.entryCodeTitle')}</h1>
    <p class="entry-lede">${t('admin.entryCodeLede', { username })}</p>
    <form class="entry-form" data-code-form novalidate>
      <div class="field"><label for="ad-code">${t('admin.confirmCode')}</label><input id="ad-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required /></div>
      <p class="form-error" data-role="error" hidden></p>
      <button class="btn btn-primary btn-block" type="submit">${t('admin.signIn')}</button>
      <button class="btn btn-ghost btn-block" type="button" data-restart>${t('admin.back')}</button>
    </form>
  `, 'Operator');
  const form = $('[data-code-form]', card);
  form.elements.code.focus();
  form.querySelector('[data-restart]').addEventListener('click', () => enter());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = form.elements.code.value.trim();
    if (!/^\d{6}$/.test(code)) {
      showFormError(form, t('admin.confirmCode'));
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const res = await adminApi.loginCode(pending, code);
      setAdminSession(res.session);
      rememberOperator(res.username || username);
      toast(t('admin.signedIn'), 'ok');
      renderApp();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await enter(t('auth.sessionExpired'));
        return;
      }
      showFormError(form, err && err.message ? err.message : t('common.error'));
      form.elements.code.value = '';
      submit.disabled = false;
    }
  });
}

function renderEnrollKeyEntry(noticeText) {
  const card = entryCard(html`
    <h1>${t('admin.enrollTitle')}</h1>
    <p class="entry-lede">${t('admin.enrollLede')}</p>
    ${noticeText ? html`<div class="notice notice-warn mb-18"><div>${noticeText}</div></div>` : ''}
    <form class="entry-form" data-enroll-form novalidate>
      <div class="field"><label for="ad-key">${t('admin.adminKey')}</label><input id="ad-key" name="key" type="password" autocomplete="off" required /><span class="hint">${t('admin.adminKeyHint')}</span></div>
      <p class="form-error" data-role="error" hidden></p>
      <button class="btn btn-primary btn-block" type="submit">${t('admin.continue')}</button>
    </form>
  `, 'Operator setup');
  const form = $('[data-enroll-form]', card);
  form.elements.key.focus();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const key = form.elements.key.value.trim();
    if (!key) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const started = await adminApi.enrollStart(key);
      renderEnrollConfirm(key, started);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        await enter();
        return;
      }
      showFormError(form, err && err.message ? err.message : t('common.error'));
      submit.disabled = false;
    }
  });
}

function renderEnrollConfirm(key, started) {
  const card = entryCard(html`
    <h1>${t('admin.enrollScanTitle')}</h1>
    <p class="entry-lede">${t('admin.enrollScanLede')}</p>
    <div class="qr">${raw(started.qr_svg || '')}</div>
    ${started.secret ? html`<p class="secret-line"><span class="muted">${t('admin.secret')}: </span>${started.secret}</p>` : ''}
    <form class="entry-form" data-confirm-form novalidate>
      <div class="field"><label for="ad-confirm-code">${t('admin.confirmCode')}</label><input id="ad-confirm-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required /></div>
      <p class="form-error" data-role="error" hidden></p>
      <button class="btn btn-primary btn-block" type="submit">${t('admin.finishSetup')}</button>
    </form>
  `, 'Operator setup');
  const form = $('[data-confirm-form]', card);
  form.elements.code.focus();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = form.elements.code.value.trim();
    if (!/^\d{6}$/.test(code)) {
      showFormError(form, t('admin.confirmCode'));
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const res = await adminApi.enrollConfirm(key, code);
      setAdminSession(res.session);
      rememberOperator('admin');
      toast(t('admin.twoFactorEnabled'), 'ok');
      renderApp();
    } catch (err) {
      showFormError(form, err && err.message ? err.message : t('common.error'));
      submit.disabled = false;
    }
  });
}

async function enter(noticeText) {
  document.body.classList.remove('sidebar-open');
  mount(root, html`<div class="entry-single"><div class="state-block"><span class="spinner" aria-hidden="true"></span><span>${t('common.loading')}</span></div></div>`);
  let state = null;
  try {
    state = await adminApi.state();
  } catch (err) {
    entryCard(html`<h1>${t('admin.entryTitle')}</h1><p class="entry-lede">${t('admin.notReachable')}</p>
      <button class="btn btn-primary btn-block" type="button" data-retry>${t('common.retry')}</button>`, 'Operator');
    const retry = root.querySelector('[data-retry]');
    if (retry) retry.addEventListener('click', () => enter());
    return;
  }
  if (!state || !state.enrolled) {
    renderEnrollKeyEntry(noticeText);
    return;
  }
  renderAdminKeyEntry(noticeText);
}

/* ---- Signed-in shell ----------------------------------------------------- */

function shellHtml() {
  const groups = [
    {
      label: t('adminNav.groupOperator'),
      links: [
        { href: '/admin', text: t('adminNav.overview') },
        { href: '/admin/accounts', text: t('adminNav.accounts') },
        { href: '/admin/channels', text: t('adminNav.channels') },
        { href: '/admin/audit', text: t('adminNav.audit') }
      ]
    },
    {
      label: t('adminNav.groupBusiness'),
      links: [
        { href: '/admin/codes', text: t('adminNav.codes') },
        { href: '/admin/deposits', text: t('adminNav.deposits') },
        { href: '/admin/logs', text: t('adminNav.logs') },
        { href: '/admin/settings', text: t('adminNav.settings') }
      ]
    },
    {
      label: t('common.console'),
      links: [
        { href: '/console/', text: t('adminNav.console') },
        { href: '/', text: t('adminNav.home') }
      ]
    }
  ];
  const footer = html`<div class="side-user"><strong>${operatorName || t('common.admin')}</strong></div>
    <div class="side-tools">${raw(chromeToggles())}<button class="btn btn-quiet btn-sm" type="button" data-sign-out>${t('common.signOut')}</button></div>`;
  return html`<div class="app">
    ${sidebar({ brandHref: '/admin', brandName: 'BerryUIKI API', brandTag: 'OPERATOR', groups, footer })}
    <div class="sidebar-scrim" data-close-sidebar></div>
    <div class="main">
      <div class="main-top">
        <button class="menu-btn" type="button" data-menu>☰ ${t('admin.menu')}</button>
        <span class="top-brand">BerryUIKI API · Operator</span>
      </div>
      <div class="main-inner"><div id="page"></div></div>
    </div>
  </div>`;
}

function resolveRoute(path) {
  const detail = /^\/admin\/accounts\/(\d+)$/.exec(path);
  if (detail) return { page: accountsPage, detail: true, id: Number(detail[1]), title: 'adminAccounts.detailTitle', active: '/admin/accounts' };
  switch (path) {
    case '/admin': return { page: overviewPage, title: 'adminOverview.title', active: '/admin' };
    case '/admin/accounts': return { page: accountsPage, detail: false, title: 'adminAccounts.title', active: '/admin/accounts' };
    case '/admin/channels': return { page: channelsPage, title: 'adminChannels.title', active: '/admin/channels' };
    case '/admin/codes': return { page: codesPage, title: 'adminCodes.title', active: '/admin/codes' };
    case '/admin/deposits': return { page: depositsPage, title: 'adminDeposits.title', active: '/admin/deposits' };
    case '/admin/logs': return { page: logsPage, title: 'adminLogs.title', active: '/admin/logs' };
    case '/admin/audit': return { page: auditPage, title: 'adminAudit.title', active: '/admin/audit' };
    case '/admin/settings': return { page: settingsPage, title: 'adminSettings.title', active: '/admin/settings' };
    default: return { page: overviewPage, title: 'adminOverview.title', active: '/admin' };
  }
}

async function loadRoute() {
  const token = ++routeToken;
  const route = parseRoute();
  const resolved = resolveRoute(route.path);
  $$('.side-link').forEach((link) => {
    const href = link.getAttribute('data-href') || '';
    const external = !href.startsWith('/admin');
    const active = !external && (href === '/admin' ? resolved.active === '/admin' : resolved.active === href);
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.body.classList.remove('sidebar-open');
  document.title = t(resolved.title) + ' · BerryUIKI API';
  const pageEl = $('#page');
  if (!pageEl) return;
  mount(pageEl, loadingBlock(t('common.loading')));
  try {
    if (resolved.detail) {
      await resolved.page.renderDetail(pageEl, { query: route.query, reload: loadRoute }, resolved.id);
    } else {
      await resolved.page.render(pageEl, { query: route.query, reload: loadRoute });
    }
  } catch (error) {
    if (token !== routeToken) return;
    if (error instanceof ApiError && error.status === 401) {
      setAdminSession('');
      rememberOperator('');
      enter(t('auth.sessionExpired'));
      return;
    }
    mount(pageEl, html`<div class="state-block state-bad">${error && error.message ? error.message : t('common.error')}</div>
      <div class="pager"><button class="btn" type="button" data-retry>${t('common.retry')}</button></div>`);
    const retry = pageEl.querySelector('[data-retry]');
    if (retry) retry.addEventListener('click', loadRoute);
    toastError(error);
  }
}

function renderApp() {
  mount(root, shellHtml());
  wireChrome(document);
  const signOut = $('[data-sign-out]');
  if (signOut) {
    signOut.addEventListener('click', async () => {
      try {
        await adminApi.logout();
      } catch (error) {
        /* ignore */
      }
      setAdminSession('');
      rememberOperator('');
      history.replaceState(null, '', location.pathname + location.search + '#/admin');
      enter();
    });
  }
  const menu = $('[data-menu]');
  if (menu) menu.addEventListener('click', () => document.body.classList.toggle('sidebar-open'));
  const scrim = $('[data-close-sidebar]');
  if (scrim) scrim.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
  document.querySelectorAll('.side-link').forEach((link) => {
    link.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
  });
  loadRoute();
}

async function boot() {
  if (getAdminSession()) {
    try {
      await adminApi.overview();
      renderApp();
      return;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setAdminSession('');
    }
  }
  enter();
}

window.addEventListener('hashchange', () => {
  if (document.querySelector('.app')) loadRoute();
});

boot();
