/* BerryUIKI API Console — settings: profile, recovery email, password,
   sessions, linked sign-in providers and local preferences. */
import { t, setLang, currentLang } from '../../assets/i18n.js';
import { $, $$, html, raw, mount, loadingBlock, pageHead, badge, toast, toastError, confirmDialog } from '../../assets/ui.js';
import { when, dateTime } from '../../assets/fmt.js';
import { userApi, setSession } from '../../assets/api.js';

const PROVIDERS = { google: 'Google', github: 'GitHub' };

function providerName(provider) {
  return PROVIDERS[provider] || provider;
}

export async function render(el, ctx) {
  mount(el, loadingBlock(t('common.loading')));
  let meData = null;
  let identities = { data: [], available: [], password_set: true };
  let sessions = [];

  const query = ctx.query || {};
  if (query.linked) {
    toast(t('auth.linked'), 'ok');
    history.replaceState(null, '', location.pathname + location.search + '#/account');
  }
  if (query.oauth_error) {
    toastError({ message: String(query.oauth_error) });
    history.replaceState(null, '', location.pathname + location.search + '#/account');
  }

  async function load() {
    const [meRes, idRes, sesRes] = await Promise.all([
      userApi.me(),
      userApi.identities().catch(() => null),
      userApi.sessions().catch(() => null)
    ]);
    meData = meRes || {};
    identities = idRes || { data: [], available: [], password_set: true };
    sessions = (sesRes && sesRes.data) || [];
    if (ctx.updateMe) ctx.updateMe(meData);
  }

  function startCooldown(button) {
    let seconds = 60;
    button.disabled = true;
    button.dataset.cooldown = '1';
    button.textContent = t('auth.resendIn', { s: seconds });
    const timer = window.setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        window.clearInterval(timer);
        button.disabled = false;
        delete button.dataset.cooldown;
        button.textContent = t('auth.sendCode');
        return;
      }
      button.textContent = t('auth.resendIn', { s: seconds });
    }, 1000);
  }

  function sessionsRows() {
    if (!sessions.length) return html`<tr><td colspan="4" class="table-empty">${t('account.sessionsEmpty')}</td></tr>`;
    return sessions.map((session) => html`<tr>
      <td>
        <div class="strong">${session.ip || '—'} ${session.current ? badge(t('account.thisDevice'), 'ok') : ''}</div>
        <div class="muted small" style="${raw('max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap')}" title="${session.user_agent || ''}">${session.user_agent || '—'}</div>
      </td>
      <td class="muted nowrap">${session.created_at ? dateTime(session.created_at) : '—'}</td>
      <td class="muted nowrap">${session.last_seen_at ? when(session.last_seen_at) : '—'}</td>
      <td class="cell-actions">${session.current ? '' : html`<button class="btn btn-ghost btn-sm danger" type="button" data-revoke-session="${session.id}">${t('account.revoke')}</button>`}</td>
    </tr>`);
  }

  function identitiesRows() {
    const available = Array.isArray(identities.available) ? identities.available : [];
    if (!available.length) return html`<p class="muted small">${t('account.identitiesUnavailable')}</p>`;
    return html`<div class="stack">
      ${available.map((provider) => {
        const linked = (identities.data || []).find((item) => item.provider === provider);
        return html`<div class="notice" style="${raw('justify-content:space-between')}">
          <div>
            <div class="notice-title">${providerName(provider)} ${linked ? badge(t('account.linked'), 'ok') : ''}</div>
            <div class="muted small">${linked ? (linked.email || linked.login || '—') : '—'}</div>
          </div>
          ${linked
            ? html`<button class="btn btn-ghost btn-sm danger" type="button" data-unlink="${provider}">${t('account.unlink')}</button>`
            : html`<button class="btn btn-quiet btn-sm" type="button" data-link="${provider}">${t('account.link')}</button>`}
        </div>`;
      })}
    </div>`;
  }

  function draw() {
    const user = meData.user || {};
    const emailOn = !!meData.email_auth_enabled;
    const hasPassword = identities.password_set !== false;
    const theme = (window.BerryTheme ? window.BerryTheme.get() : document.documentElement.dataset.theme);
    const lang = currentLang();
    const canLink = emailOn && hasPassword;

    mount(el, html`
      ${pageHead({ kicker: t('account.kicker'), title: t('account.title'), lede: t('account.lede') })}

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head"><div><h3>${t('account.profileTitle')}</h3></div></div>
          <div class="panel-body">
            <form class="entry-form" data-profile-form>
              <div class="field">
                <label for="ac-username">${t('account.username')}</label>
                <input id="ac-username" type="text" value="${user.username || ''}" readonly disabled />
                <span class="hint">${t('account.usernameFixed')}</span>
              </div>
              <div class="field">
                <label>${t('account.uid')}</label>
                <code class="inline-code">${user.uid || '—'}</code>
                <span class="hint">${t('account.uidHint')}</span>
              </div>
              <div class="field">
                <label for="ac-nickname">${t('account.nickname')}</label>
                <input id="ac-nickname" name="nickname" type="text" maxlength="32" value="${user.nickname || ''}" placeholder="${t('account.nicknamePlaceholder')}" autocomplete="off" />
              </div>
              <div class="field">
                <label>${t('account.email')}</label>
                <div>${user.email || html`<span class="muted">${t('account.emailNotSet')}</span>`} ${user.email ? (meData.email_verified ? badge(t('account.emailVerified'), 'ok') : badge(t('account.emailUnverified'), 'warn')) : ''}</div>
              </div>
              <div><button class="btn btn-primary" type="submit">${t('account.nicknameSave')}</button></div>
            </form>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div><h3>${t('account.passwordTitle')}</h3><div class="sub">${hasPassword ? t('account.passwordLede') : t('account.setPasswordLede')}</div></div></div>
          <div class="panel-body">
            ${hasPassword
              ? html`<form class="entry-form" data-password-form>
                  <div class="field"><label for="ac-current">${t('account.currentPassword')}</label><input id="ac-current" name="current" type="password" autocomplete="current-password" required /></div>
                  <div class="field"><label for="ac-new">${t('account.newPassword')}</label><input id="ac-new" name="next" type="password" autocomplete="new-password" required /></div>
                  <div class="field"><label for="ac-confirm">${t('account.confirmPassword')}</label><input id="ac-confirm" name="confirm" type="password" autocomplete="new-password" required /></div>
                  <p class="form-error" data-role="error" hidden></p>
                  <div><button class="btn btn-primary" type="submit">${t('account.changePassword')}</button></div>
                </form>`
              : html`<form class="entry-form" data-set-password-form>
                  <div class="field"><label for="ac-new">${t('account.newPassword')}</label><input id="ac-new" name="next" type="password" autocomplete="new-password" required /></div>
                  <div class="field"><label for="ac-confirm">${t('account.confirmPassword')}</label><input id="ac-confirm" name="confirm" type="password" autocomplete="new-password" required /></div>
                  <p class="form-error" data-role="error" hidden></p>
                  <div><button class="btn btn-primary" type="submit">${t('account.setPassword')}</button></div>
                </form>`}
          </div>
        </section>
      </div>

      ${emailOn ? html`<section class="panel mb-18">
        <div class="panel-head"><div><h3>${t('account.emailBindTitle')}</h3><div class="sub">${t('account.emailBindLede')}</div></div></div>
        <div class="panel-body">
          ${canLink ? html`<form class="entry-form" data-email-form>
            <div class="field"><label for="ac-email">${t('auth.email')}</label><input id="ac-email" name="email" type="email" autocomplete="email" required value="${user.email || ''}" /></div>
            <div class="field"><label for="ac-email-code">${t('account.emailCode')}</label>
              <div class="code-row"><input id="ac-email-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required /><button class="btn" type="button" data-send-email-code>${t('account.emailSendCode')}</button></div>
            </div>
            <div class="field"><label for="ac-email-password">${t('account.currentPassword')}</label><input id="ac-email-password" name="current" type="password" autocomplete="current-password" required /></div>
            <p class="form-error" data-role="error" hidden></p>
            <div><button class="btn btn-primary" type="submit">${t('account.emailConfirm')}</button></div>
          </form>` : html`<p class="muted small">${t('account.setPasswordLede')}</p>`}
        </div>
      </section>` : ''}

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head"><div><h3>${t('account.sessionsTitle')}</h3><div class="sub">${t('account.sessionsLede')}</div></div></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>${t('account.thisDevice')}</th><th>${t('billing.colCreated')}</th><th>${t('keys.colLastUsed')}</th><th></th></tr></thead>
              <tbody>${sessionsRows()}</tbody>
            </table>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div><h3>${t('account.identitiesTitle')}</h3><div class="sub">${t('account.identitiesLede')}</div></div></div>
          <div class="panel-body">${identitiesRows()}</div>
        </section>
      </div>

      <section class="panel">
        <div class="panel-head"><div><h3>${t('account.preferencesTitle')}</h3><div class="sub">${t('account.preferencesLede')}</div></div></div>
        <div class="panel-body">
          <div class="filter-bar" style="${raw('margin-bottom:16px')}">
            <div class="field narrow">
              <label>${t('account.theme')}</label>
              <div class="segmented" role="group" aria-label="${t('account.theme')}">
                <button type="button" class="${theme !== 'light' ? 'is-active' : ''}" data-set-theme="dark">${t('common.themeDark')}</button>
                <button type="button" class="${theme === 'light' ? 'is-active' : ''}" data-set-theme="light">${t('common.themeLight')}</button>
              </div>
            </div>
            <div class="field narrow">
              <label>${t('account.language')}</label>
              <div class="segmented" role="group" aria-label="${t('account.language')}">
                <button type="button" class="${lang === 'en' ? 'is-active' : ''}" data-set-lang="en">English</button>
                <button type="button" class="${lang === 'zh' ? 'is-active' : ''}" data-set-lang="zh">简体中文</button>
              </div>
            </div>
          </div>
          <button class="btn btn-quiet" type="button" data-sign-out-local>${t('account.accountSignOut')}</button>
        </div>
      </section>
    `);
    wire();
  }

  function showError(form, message) {
    const node = form.querySelector('[data-role="error"]');
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  }

  function wire() {
    const profile = $('[data-profile-form]', el);
    if (profile) {
      profile.addEventListener('submit', async (event) => {
        event.preventDefault();
        const nickname = profile.elements.nickname.value.trim();
        const submit = profile.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          await userApi.updateProfile(nickname || null);
          toast(t('common.saved'), 'ok');
          await load();
          draw();
        } catch (error) {
          toastError(error);
          submit.disabled = false;
        }
      });
    }

    const passwordForm = $('[data-password-form]', el);
    if (passwordForm) {
      passwordForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const current = passwordForm.elements.current.value;
        const next = passwordForm.elements.next.value;
        const confirm = passwordForm.elements.confirm.value;
        if (next !== confirm) {
          showError(passwordForm, t('account.passwordMismatch'));
          return;
        }
        const submit = passwordForm.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          await userApi.changePassword(current, next);
          toast(t('account.passwordChanged'), 'ok');
          passwordForm.reset();
          submit.disabled = false;
        } catch (error) {
          showError(passwordForm, error && error.message ? error.message : t('common.error'));
          submit.disabled = false;
        }
      });
    }

    const setPasswordForm = $('[data-set-password-form]', el);
    if (setPasswordForm) {
      setPasswordForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const next = setPasswordForm.elements.next.value;
        const confirm = setPasswordForm.elements.confirm.value;
        if (next !== confirm) {
          showError(setPasswordForm, t('account.passwordMismatch'));
          return;
        }
        const submit = setPasswordForm.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          await userApi.setPassword(next);
          toast(t('auth.passwordSet'), 'ok');
          await load();
          draw();
        } catch (error) {
          showError(setPasswordForm, error && error.message ? error.message : t('common.error'));
          submit.disabled = false;
        }
      });
    }

    const emailForm = $('[data-email-form]', el);
    if (emailForm) {
      const sendButton = emailForm.querySelector('[data-send-email-code]');
      sendButton.addEventListener('click', async () => {
        if (sendButton.dataset.cooldown) return;
        const email = emailForm.elements.email.value.trim();
        if (!email || !email.includes('@')) {
          showError(emailForm, t('auth.emailHint'));
          return;
        }
        sendButton.disabled = true;
        try {
          await userApi.emailVerifyStart(email);
          showError(emailForm, '');
          toast(t('auth.codeSent'), 'ok');
          startCooldown(sendButton);
        } catch (error) {
          toastError(error);
          sendButton.disabled = false;
        }
      });
      emailForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const email = emailForm.elements.email.value.trim();
        const code = emailForm.elements.code.value.trim();
        const current = emailForm.elements.current.value;
        if (!email || !/^\d{6}$/.test(code) || !current) {
          showError(emailForm, t('auth.code'));
          return;
        }
        const submit = emailForm.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          await userApi.emailVerifyConfirm(email, code, current);
          toast(t('account.emailDone'), 'ok');
          await load();
          draw();
        } catch (error) {
          showError(emailForm, error && error.message ? error.message : t('common.error'));
          submit.disabled = false;
        }
      });
    }

    $$('[data-revoke-session]', el).forEach((button) => {
      button.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('account.revokeTitle'), message: t('account.sessionsLede'), confirmLabel: t('account.revoke'), danger: true });
        if (!ok) return;
        try {
          await userApi.revokeSession(button.getAttribute('data-revoke-session'));
          toast(t('common.saved'), 'ok');
          await load();
          draw();
        } catch (error) {
          toastError(error);
        }
      });
    });

    $$('[data-link]', el).forEach((button) => {
      button.addEventListener('click', async () => {
        const provider = button.getAttribute('data-link');
        button.disabled = true;
        try {
          const res = await userApi.startIdentityLink(provider, location.origin + '/console/#/account');
          if (res && res.url) location.href = res.url;
          else button.disabled = false;
        } catch (error) {
          toastError(error);
          button.disabled = false;
        }
      });
    });

    $$('[data-unlink]', el).forEach((button) => {
      button.addEventListener('click', async () => {
        const provider = button.getAttribute('data-unlink');
        const ok = await confirmDialog({ title: t('account.unlinkTitle', { provider: providerName(provider) }), message: t('account.identitiesLede'), confirmLabel: t('account.unlink'), danger: true });
        if (!ok) return;
        try {
          await userApi.unlinkIdentity(provider);
          toast(t('common.saved'), 'ok');
          await load();
          draw();
        } catch (error) {
          toastError(error);
        }
      });
    });

    $$('[data-set-theme]', el).forEach((button) => {
      button.addEventListener('click', () => {
        if (window.BerryTheme) window.BerryTheme.set(button.getAttribute('data-set-theme'));
        draw();
      });
    });
    $$('[data-set-lang]', el).forEach((button) => {
      button.addEventListener('click', () => {
        const next = button.getAttribute('data-set-lang');
        if (next && next !== currentLang()) {
          setLang(next);
          location.reload();
        }
      });
    });
    const signOutLocal = $('[data-sign-out-local]', el);
    if (signOutLocal) {
      signOutLocal.addEventListener('click', async () => {
        try {
          await userApi.logout();
        } catch (error) {
          /* ignore */
        }
        setSession('');
        location.hash = '';
        location.reload();
      });
    }
  }

  await load();
  draw();
}
