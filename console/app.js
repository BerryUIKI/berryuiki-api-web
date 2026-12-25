/* BerryUIKI API Console — entry screens (sign in, register, reset password,
   OAuth exchange), session shell and hash router. Talks to the same-origin
   API contract described in api-cowbot/docs/API.md (paths unchanged). */
import { t, currentLang } from '../assets/i18n.js';
import { wireChrome, chromeToggles } from '../assets/chrome.js';
import { $, $$, html, raw, mount, toast, toastError, loadingBlock, notice, badge, sidebar, markActiveSidebar, parseRoute, confirmDialog } from '../assets/ui.js';
import { ApiError, publicApi, userApi, getSession, setSession } from '../assets/api.js';

import * as overviewPage from './pages/user-overview.js';
import * as keysPage from './pages/user-keys.js';
import * as usagePage from './pages/user-usage.js';
import * as billingPage from './pages/user-billing.js';
import * as modelsPage from './pages/user-models.js';
import * as connectPage from './pages/user-connect.js';
import * as accountPage from './pages/user-account.js';

const ROUTES = [
  { path: '/', page: overviewPage, title: 'nav.overview' },
  { path: '/keys', page: keysPage, title: 'nav.keys' },
  { path: '/usage', page: usagePage, title: 'nav.usage' },
  { path: '/billing', page: billingPage, title: 'nav.billing' },
  { path: '/models', page: modelsPage, title: 'nav.models' },
  { path: '/connect', page: connectPage, title: 'nav.connect' },
  { path: '/account', page: accountPage, title: 'nav.settings' }
];

const root = $('#root') || document.body;
let config = {
  site_name: 'BerryUIKI API',
  announcement: '',
  registration_enabled: false,
  signup_bonus_usd: 0,
  password_min_length: 8,
  username_pattern: '^[A-Za-z0-9_.-]{3,32}$',
  turnstile_site_key: null,
  session_ttl_hours: 720,
  api_base_path: '/v1',
  email_auth_enabled: false,
  oauth_providers: []
};
let me = null;
let routeToken = 0;

function providerLabel(provider) {
  return provider === 'google' ? 'Google' : provider === 'github' ? 'GitHub' : String(provider);
}

function consoleUrl() {
  return location.origin + '/console/';
}

async function loadConfig() {
  try {
    const data = await publicApi.config();
    if (data && typeof data === 'object') config = { ...config, ...data };
  } catch (error) {
    /* keep defaults when the gateway is offline */
  }
  return config;
}

async function loadMe() {
  const data = await userApi.me();
  me = data;
  return data;
}

/* ---- Entry screen -------------------------------------------------------- */

function buildEntry(mode, state = {}) {
  const regOpen = !!config.registration_enabled;
  const emailOn = !!config.email_auth_enabled;
  const providers = Array.isArray(config.oauth_providers) ? config.oauth_providers.filter((p) => p === 'google' || p === 'github') : [];
  const active = mode === 'register' && regOpen ? 'register' : mode === 'forgot' && emailOn ? 'forgot' : 'signin';
  const minLen = Number(config.password_min_length) || 8;

  function oauthBlock() {
    if (!providers.length) return '';
    return html`<div class="divider"><span>${t('auth.or')}</span></div>
      <div class="oauth-list">
        ${providers.map((provider) => html`<a class="oauth-btn" href="${publicApi.oauthStartUrl(provider, consoleUrl())}">${t('auth.continueWith', { provider: providerLabel(provider) })}</a>`)}
      </div>`;
  }

  function signInPanel() {
    return html`<div class="entry-pane" data-panel="signin">
      <form class="entry-form" data-form="signin" novalidate>
        <div class="field"><label for="si-username">${t('auth.username')}</label><input id="si-username" name="username" type="text" autocomplete="username" required value="${state.username || ''}" /></div>
        <div class="field"><label for="si-password">${t('auth.password')}</label><input id="si-password" name="password" type="password" autocomplete="current-password" required /></div>
        <p class="form-error" data-role="error" role="alert" hidden></p>
        <button class="btn btn-primary btn-block" type="submit">${t('auth.signInSubmit')}</button>
      </form>
      ${emailOn ? html`<p class="entry-alt"><button class="link" type="button" data-mode="forgot">${t('auth.forgotLink')}</button></p>` : ''}
      ${oauthBlock()}
      ${regOpen ? html`<p class="entry-alt">${t('auth.noAccount')} <button class="link" type="button" data-mode="register">${t('auth.registerLink')}</button></p>` : ''}
    </div>`;
  }

  function registerPanel() {
    const bonuses = Number(config.signup_bonus_usd) > 0;
    const usernameHint = t('auth.usernameHint');
    return html`<div class="entry-pane" data-panel="register">
      <form class="entry-form" data-form="register" novalidate>
        ${bonuses ? html`<p class="entry-note">${t('auth.bonus', { amount: Number(config.signup_bonus_usd).toFixed(2) })}</p>` : ''}
        <div class="field"><label for="rg-username">${t('auth.username')}</label><input id="rg-username" name="username" type="text" autocomplete="username" required pattern="${raw(String(config.username_pattern || '').replace(/"/g, '&quot;'))}" /><span class="hint">${usernameHint}</span></div>
        ${emailOn ? html`
          <div class="field"><label for="rg-email">${t('auth.email')}</label><input id="rg-email" name="email" type="email" autocomplete="email" required /><span class="hint">${t('auth.emailHint')}</span></div>
          <div class="field"><label for="rg-code">${t('auth.code')}</label>
            <div class="code-row"><input id="rg-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required /><button class="btn" type="button" data-send-code="register">${t('auth.sendCode')}</button></div>
          </div>` : ''}
        <div class="field"><label for="rg-password">${t('auth.password')}</label><input id="rg-password" name="password" type="password" autocomplete="new-password" minlength="${minLen}" required /><span class="hint">${t('auth.passwordHint', { min: minLen })}</span></div>
        <p class="form-error" data-role="error" role="alert" hidden></p>
        <button class="btn btn-primary btn-block" type="submit">${t('auth.registerSubmit')}</button>
      </form>
      ${oauthBlock()}
      <p class="entry-alt">${t('auth.haveAccount')} <button class="link" type="button" data-mode="signin">${t('auth.signInLink')}</button></p>
    </div>`;
  }

  function forgotPanel() {
    return html`<div class="entry-pane" data-panel="forgot">
      <form class="entry-form" data-form="forgot" novalidate>
        <p class="entry-note">${t('auth.forgotLede')}</p>
        <div class="field"><label for="fp-email">${t('auth.email')}</label><input id="fp-email" name="email" type="email" autocomplete="email" required /></div>
        <div class="field"><label for="fp-code">${t('auth.code')}</label>
          <div class="code-row"><input id="fp-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required /><button class="btn" type="button" data-send-code="reset">${t('auth.sendCode')}</button></div>
        </div>
        <div class="field"><label for="fp-password">${t('auth.newPassword')}</label><input id="fp-password" name="password" type="password" autocomplete="new-password" minlength="${minLen}" required /><span class="hint">${t('auth.passwordHint', { min: minLen })}</span></div>
        <p class="form-error" data-role="error" role="alert" hidden></p>
        <button class="btn btn-primary btn-block" type="submit">${t('auth.forgotSubmit')}</button>
      </form>
      <p class="entry-alt"><button class="link" type="button" data-mode="signin">${t('auth.backToSignIn')}</button></p>
    </div>`;
  }

  const panel = active === 'register' ? registerPanel() : active === 'forgot' ? forgotPanel() : signInPanel();
  const tabs = regOpen ? html`<div class="entry-tabs" role="tablist">
      <button class="entry-tab ${active === 'signin' || active === 'forgot' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${active !== 'register'}" data-mode="signin">${t('auth.signInTab')}</button>
      <button class="entry-tab ${active === 'register' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${active === 'register'}" data-mode="register">${t('auth.registerTab')}</button>
    </div>` : '';

  return html`<div class="entry">
    <section class="entry-brand" aria-hidden="true">
      <div class="entry-brand-top">
        <img src="/assets/brand/favicon.svg" alt="" width="46" height="46" />
        <div><div class="name">BerryUIKI API</div><div class="tag">PERSONAL AI GATEWAY</div></div>
      </div>
      <div class="entry-pitch">
        <h2><span>${t('home.hero.titleA')}</span> <span class="accent">${t('home.hero.titleB')}</span></h2>
        <p>${t('home.hero.lede')}</p>
      </div>
      <div class="entry-points">
        <div class="entry-point"><strong>OpenAI</strong>/v1/chat/completions</div>
        <div class="entry-point"><strong>Anthropic</strong>/v1/messages</div>
        <div class="entry-point"><strong>Health</strong>/health</div>
      </div>
    </section>
    <div class="entry-panel">
      <div class="entry-tools">${raw(chromeToggles())}</div>
      <div class="entry-card">
        <h1>${active === 'register' ? t('auth.registerTitle') : active === 'forgot' ? t('auth.forgotTitle') : t('auth.signInTitle')}</h1>
        <p class="entry-lede">${active === 'register' ? t('auth.registerLede') : active === 'forgot' ? t('auth.forgotLede') : t('auth.signInLede')}</p>
        ${state.notice ? notice(state.notice, state.noticeTone || 'info') : ''}
        ${tabs}
        ${panel}
      </div>
    </div>
  </div>`;
}

function showFormError(form, message) {
  const node = form.querySelector('[data-role="error"]');
  if (!node) return;
  node.textContent = message || '';
  node.hidden = !message;
}

function startCooldown(button) {
  let seconds = 60;
  button.disabled = true;
  button.dataset.cooldown = '1';
  const original = t('auth.sendCode');
  button.textContent = t('auth.resendIn', { s: seconds });
  const timer = window.setInterval(() => {
    seconds -= 1;
    if (seconds <= 0) {
      window.clearInterval(timer);
      button.disabled = false;
      delete button.dataset.cooldown;
      button.textContent = original;
      return;
    }
    button.textContent = t('auth.resendIn', { s: seconds });
  }, 1000);
}

function wireEntry(entryState) {
  wireChrome(document);
  $$('[data-mode]', root).forEach((button) => {
    button.addEventListener('click', () => {
      const mode = button.getAttribute('data-mode');
      if (mode === 'register' && !config.registration_enabled) {
        renderEntry({ ...entryState, notice: t('auth.registerClosed'), noticeTone: 'warn' });
        return;
      }
      if (mode === 'forgot' && !config.email_auth_enabled) return;
      renderEntry({ ...entryState, mode });
    });
  });

  $$('[data-send-code]', root).forEach((button) => {
    button.addEventListener('click', async () => {
      if (button.dataset.cooldown) return;
      const purpose = button.getAttribute('data-send-code');
      const form = button.closest('form');
      const email = (form.elements.email?.value || '').trim();
      const error = form.querySelector('[data-role="error"]');
      if (!email || !email.includes('@')) {
        showFormError(form, t('auth.emailHint'));
        form.elements.email?.focus();
        return;
      }
      button.disabled = true;
      try {
        await publicApi.emailCode({ email, purpose, locale: currentLang() === 'zh' ? 'zh-CN' : 'en' });
        showFormError(form, '');
        const note = form.querySelector('[data-role="code-note"]');
        if (note) {
          note.textContent = t('auth.codeSent');
          note.hidden = false;
        } else {
          const p = document.createElement('p');
          p.className = 'form-status';
          p.dataset.role = 'code-note';
          p.setAttribute('role', 'status');
          p.textContent = t('auth.codeSent');
          error?.before(p);
        }
        startCooldown(button);
      } catch (err) {
        toastError(err);
        button.disabled = false;
      }
    });
  });

  const signin = $('[data-form="signin"]', root);
  if (signin) {
    signin.addEventListener('submit', async (event) => {
      event.preventDefault();
      const username = signin.elements.username.value.trim();
      const password = signin.elements.password.value;
      if (!username || !password) {
        showFormError(signin, t('common.required'));
        return;
      }
      const submit = signin.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const data = await userApi.login(username, password);
        enterSession(data);
      } catch (err) {
        showFormError(signin, err.message || t('common.error'));
        submit.disabled = false;
      }
    });
  }

  const register = $('[data-form="register"]', root);
  if (register) {
    register.addEventListener('submit', async (event) => {
      event.preventDefault();
      const username = register.elements.username.value.trim();
      const password = register.elements.password.value;
      const emailOn = !!config.email_auth_enabled;
      const email = emailOn ? register.elements.email.value.trim() : '';
      const code = emailOn ? register.elements.code.value.trim() : '';
      const minLen = Number(config.password_min_length) || 8;
      let pattern = null;
      try { pattern = new RegExp(config.username_pattern || '^[A-Za-z0-9_.-]{3,32}$'); } catch (error) { pattern = null; }
      if (!username || (pattern && !pattern.test(username))) {
        showFormError(register, t('auth.usernameHint'));
        register.elements.username.focus();
        return;
      }
      if (password.length < minLen) {
        showFormError(register, t('auth.passwordHint', { min: minLen }));
        register.elements.password.focus();
        return;
      }
      if (emailOn && (!email || !email.includes('@'))) {
        showFormError(register, t('auth.emailHint'));
        register.elements.email.focus();
        return;
      }
      if (emailOn && !/^\d{6}$/.test(code)) {
        showFormError(register, t('auth.code'));
        register.elements.code.focus();
        return;
      }
      const payload = { username, password };
      if (emailOn) {
        payload.email = email;
        payload.code = code;
      }
      const submit = register.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const data = await publicApi.register(payload);
        toast(t('auth.registered'), 'ok');
        enterSession(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 403 && err.type === 'registration_closed') {
          renderEntry({ notice: t('auth.registerClosed'), noticeTone: 'warn', mode: 'signin' });
          return;
        }
        showFormError(register, err.message || t('common.error'));
        submit.disabled = false;
      }
    });
  }

  const forgot = $('[data-form="forgot"]', root);
  if (forgot) {
    forgot.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = forgot.elements.email.value.trim();
      const code = forgot.elements.code.value.trim();
      const password = forgot.elements.password.value;
      const minLen = Number(config.password_min_length) || 8;
      if (!email || !/^\d{6}$/.test(code) || password.length < minLen) {
        showFormError(forgot, t('auth.passwordHint', { min: minLen }));
        return;
      }
      const submit = forgot.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await publicApi.resetPassword({ email, code, new_password: password });
        toast(t('auth.resetDone'), 'ok');
        renderEntry({ mode: 'signin', notice: t('auth.forgotDone'), noticeTone: 'ok' });
      } catch (err) {
        showFormError(forgot, err.message || t('common.error'));
        submit.disabled = false;
      }
    });
  }
}

async function renderEntry(state = {}) {
  mount(root, buildEntry(state.mode || 'signin', state));
  wireEntry(state);
  document.title = t('console.entryTitle') + ' · BerryUIKI API';
}

/* ---- Signed-in flow ------------------------------------------------------ */

function enterSession(data) {
  if (data && data.session) setSession(data.session);
  boot();
}

async function readOAuthFragment() {
  const route = parseRoute();
  const query = route.query;
  if (query.oauth_code) {
    try {
      const data = await publicApi.oauthExchange(query.oauth_code);
      history.replaceState(null, '', location.pathname + location.search + '#/');
      enterSession(data);
      return { handled: true };
    } catch (error) {
      history.replaceState(null, '', location.pathname + location.search + '#/');
      return { handled: false, notice: t('auth.oauthFailedGeneric'), tone: 'bad' };
    }
  }
  if (query.oauth_error) {
    const code = query.oauth_error;
    const linkMatch = /^link_required_(google|github)$/.exec(code);
    history.replaceState(null, '', location.pathname + location.search + '#/');
    if (linkMatch) {
      return { handled: false, notice: t('auth.oauthLinkRequired', { provider: providerLabel(linkMatch[1]) }), tone: 'warn' };
    }
    if (code === 'access_denied' || code === 'cancelled') return { handled: false, notice: t('auth.oauthCancelled'), tone: 'warn' };
    return { handled: false, notice: t('auth.oauthFailedGeneric'), tone: 'bad' };
  }
  return { handled: false };
}

function shellHtml() {
  const groups = [
    {
      label: t('nav.groupAccount'),
      links: [
        { href: '/', text: t('nav.overview') },
        { href: '/keys', text: t('nav.keys') },
        { href: '/usage', text: t('nav.usage') },
        { href: '/billing', text: t('nav.billing') }
      ]
    },
    {
      label: t('nav.groupService'),
      links: [
        { href: '/models', text: t('nav.models') },
        { href: '/connect', text: t('nav.connect') },
        { href: '/account', text: t('nav.settings') }
      ]
    }
  ];
  const display = (me && me.user && (me.user.nickname || me.user.username)) || '';
  const footer = html`<div class="side-user">${raw(t('console.signedInAs', { name: '<strong>' + escapeName(display) + '</strong>' }))}</div>
    <div class="side-tools">${raw(chromeToggles())}<button class="btn btn-quiet btn-sm" type="button" data-sign-out>${t('common.signOut')}</button></div>`;
  return html`<div class="app">
    ${sidebar({ brandHref: '/', brandName: 'BerryUIKI API', brandTag: 'CONSOLE', groups, footer })}
    <div class="sidebar-scrim" data-close-sidebar></div>
    <div class="main">
      <div class="main-top">
        <button class="menu-btn" type="button" data-menu>☰ ${t('console.menu')}</button>
        <span class="top-brand">BerryUIKI API</span>
      </div>
      <div class="main-inner">
        <div id="announcement-slot"></div>
        <div id="page"></div>
      </div>
    </div>
  </div>`;
}

function escapeName(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Refresh the signed-in name in the sidebar footer after a profile change. */
function paintSideUser() {
  const node = document.querySelector('.side-user');
  if (!node) return;
  const display = (me && me.user && (me.user.nickname || me.user.username)) || '';
  node.innerHTML = t('console.signedInAs', { name: '<strong>' + escapeName(display) + '</strong>' });
}

function renderAnnouncement() {
  const slot = $('#announcement-slot');
  if (!slot) return;
  if (config.announcement) {
    slot.innerHTML = '';
    const bar = document.createElement('div');
    bar.className = 'announcement';
    bar.textContent = config.announcement;
    slot.appendChild(bar);
  } else {
    slot.innerHTML = '';
  }
}

async function loadRoute() {
  const token = ++routeToken;
  const route = parseRoute();
  const found = ROUTES.find((item) => item.path === route.path) || ROUTES[0];
  markActiveSidebar(document, route.path);
  document.body.classList.remove('sidebar-open');
  document.title = t(found.title) + ' · BerryUIKI API';
  const pageEl = $('#page');
  if (!pageEl) return;
  mount(pageEl, loadingBlock(t('common.loading')));
  try {
    await found.page.render(pageEl, {
      me,
      config,
      query: route.query,
      reload: loadRoute,
      updateMe: (data) => { me = data; paintSideUser(); }
    });
  } catch (error) {
    if (token !== routeToken) return;
    if (error instanceof ApiError && error.status === 401) {
      setSession('');
      renderEntry({ notice: t('auth.sessionExpired'), noticeTone: 'warn', mode: 'signin' });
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
  renderAnnouncement();
  const signOut = document.querySelector('[data-sign-out]');
  if (signOut) {
    signOut.addEventListener('click', async () => {
      try {
        await userApi.logout();
      } catch (error) {
        /* local sign-out still proceeds */
      }
      setSession('');
      me = null;
      history.replaceState(null, '', location.pathname + location.search + '#/');
      renderEntry({ mode: 'signin' });
    });
  }
  const menu = document.querySelector('[data-menu]');
  if (menu) {
    menu.addEventListener('click', () => document.body.classList.toggle('sidebar-open'));
  }
  const scrim = document.querySelector('[data-close-sidebar]');
  if (scrim) scrim.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
  document.querySelectorAll('.side-link').forEach((link) => {
    link.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
  });
  loadRoute();
}

async function boot() {
  mount(root, html`<div class="entry-single"><div class="state-block"><span class="spinner" aria-hidden="true"></span><span>${t('common.loading')}</span></div></div>`);
  await loadConfig();

  const oauth = await readOAuthFragment();
  if (oauth.handled) return;

  try {
    await loadMe();
    renderApp();
    return;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      setSession('');
      renderEntry(oauth.notice ? { mode: 'signin', notice: oauth.notice, noticeTone: oauth.tone } : { mode: 'signin' });
      return;
    }
    renderEntry({ mode: 'signin', notice: t('common.networkError'), noticeTone: 'bad' });
  }
}

window.addEventListener('hashchange', () => {
  if (document.querySelector('.app')) loadRoute();
});

boot();
