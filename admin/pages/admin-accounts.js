/* BerryUIKI API Operator Console — accounts list and detail. */
import { t } from '../../assets/i18n.js';
import {
  $, html, raw, mount, loadingBlock, pageHead, badge, toast, toastError, openModal, confirmDialog
} from '../../assets/ui.js';
import { money, moneyExact, num, dateTime, when, toLocalInput, fromLocalInput, duration, clientErrorLabel } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

function userStatusBadge(status) {
  return badge(status === 'active' ? t('adminAccounts.statusActive') : status === 'disabled' ? t('adminAccounts.statusDisabled') : String(status || '—'), status === 'active' ? 'ok' : 'bad');
}

export async function render(el) {
  mount(el, loadingBlock(t('common.loading')));
  let search = '';
  let users = [];

  async function load() {
    const data = await adminApi.users({ limit: 100, search: search || undefined });
    users = (data && data.data) || [];
  }

  function rows() {
    if (!users.length) return html`<tr><td colspan="7" class="table-empty">${t('adminAccounts.empty')}</td></tr>`;
    return users.map((user) => html`<tr>
      <td>
        <div class="strong">${user.username} ${user.nickname ? html`<span class="muted small">(${user.nickname})</span>` : ''}</div>
        <div class="muted small mono">${user.uid || '#' + user.id}</div>
        ${user.email ? html`<div class="muted small">${user.email}</div>` : ''}
      </td>
      <td>${userStatusBadge(user.status)}</td>
      <td class="num">${money(user.balance_usd)}</td>
      <td class="num">${moneyExact(user.used_usd)} / ${Number(user.quota_usd) > 0 ? money(user.quota_usd) : '∞'}</td>
      <td class="num">${num(user.key_count)}</td>
      <td class="muted nowrap">${dateTime(user.created_at)}</td>
      <td class="cell-actions"><a class="btn btn-quiet btn-sm" href="#/admin/accounts/${user.id}">${t('common.open')}</a></td>
    </tr>`);
  }

  function draw() {
    mount(el, html`
      ${pageHead({
        kicker: t('adminAccounts.kicker'),
        title: t('adminAccounts.title'),
        lede: t('adminAccounts.lede'),
        actions: html`<button class="btn btn-primary" type="button" data-create>${t('adminAccounts.create')}</button>`
      })}
      <section class="panel">
        <div class="panel-body">
          <form class="filter-bar" data-search-form>
            <div class="field grow"><label for="ua-search">${t('adminAccounts.search')}</label>
              <input id="ua-search" name="search" type="search" value="${search}" placeholder="${t('adminAccounts.searchPlaceholder')}" autocomplete="off" />
            </div>
            <button class="btn btn-primary" type="submit">${t('common.search')}</button>
          </form>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('adminAccounts.colUser')}</th><th>${t('adminAccounts.colStatus')}</th><th class="num">${t('adminAccounts.colBalance')}</th>
              <th class="num">${t('adminAccounts.colUsed')}</th><th class="num">${t('adminAccounts.colKeys')}</th><th>${t('adminAccounts.colCreated')}</th><th></th>
            </tr></thead>
            <tbody>${rows()}</tbody>
          </table>
        </div>
      </section>
    `);
    wire();
  }

  function createDialog() {
    const body = html`<form class="entry-form" data-create-form>
      <div class="form-row">
        <div class="field"><label for="au-username">${t('adminAccounts.username')}</label><input id="au-username" name="username" type="text" required autocomplete="off" /></div>
        <div class="field"><label for="au-password">${t('auth.password')}</label><input id="au-password" name="password" type="password" required autocomplete="new-password" /></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="au-nickname">${t('adminAccounts.nickname')}</label><input id="au-nickname" name="nickname" type="text" maxlength="32" autocomplete="off" /></div>
        <div class="field"><label for="au-email">${t('adminAccounts.email')}</label><input id="au-email" name="email" type="email" autocomplete="off" /></div>
      </div>
      <div class="form-row form-row-3">
        <div class="field"><label for="au-role">${t('adminAccounts.role')}</label>
          <select id="au-role" name="role"><option value="user">${t('adminAccounts.roleUser')}</option><option value="admin">${t('adminAccounts.roleAdmin')}</option></select>
        </div>
        <div class="field"><label for="au-quota">${t('adminAccounts.quota')}</label><input id="au-quota" name="quota_usd" type="number" min="0" step="0.01" value="0" /><span class="hint">${t('adminAccounts.quotaHint')}</span></div>
        <div class="field"><label for="au-balance">${t('adminAccounts.balance')}</label><input id="au-balance" name="balance_usd" type="number" min="0" step="0.01" value="0" /><span class="hint">${t('adminAccounts.balanceHint')}</span></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="au-rpm">${t('adminAccounts.rpm')}</label><input id="au-rpm" name="rpm" type="number" min="0" step="1" value="0" /></div>
        <div class="field"><label for="au-models">${t('adminAccounts.models')}</label><input id="au-models" name="models" type="text" autocomplete="off" /><span class="hint">${t('adminAccounts.modelsHint')}</span></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="au-expires">${t('adminAccounts.expires')}</label><input id="au-expires" name="expires_at" type="datetime-local" /><span class="hint">${t('adminAccounts.expiresHint')}</span></div>
        <div class="field"><label for="au-note">${t('adminAccounts.note')}</label><input id="au-note" name="note" type="text" maxlength="200" autocomplete="off" /></div>
      </div>
      <p class="form-error" data-role="error" hidden></p>
    </form>`;

    openModal({
      title: t('adminAccounts.createTitle'),
      body,
      wide: true,
      footer: html`<button class="btn" type="button" data-cancel>${t('common.cancel')}</button><button class="btn btn-primary" type="submit" form="account-create-form">${t('common.create')}</button>`,
      onOpen(host) {
        const form = host.querySelector('[data-create-form]');
        form.id = 'account-create-form';
        host.querySelector('[data-cancel]').addEventListener('click', () => host.close());
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          const errorNode = form.querySelector('[data-role="error"]');
          errorNode.hidden = true;
          const payload = {
            username: form.elements.username.value.trim(),
            password: form.elements.password.value,
            role: form.elements.role.value,
            quota_usd: Number(form.elements.quota_usd.value) || 0,
            balance_usd: Number(form.elements.balance_usd.value) || 0,
            rpm: Number(form.elements.rpm.value) || 0,
            models: form.elements.models.value.trim()
          };
          const nickname = form.elements.nickname.value.trim();
          const email = form.elements.email.value.trim();
          const note = form.elements.note.value.trim();
          const expires = fromLocalInput(form.elements.expires_at.value);
          if (nickname) payload.nickname = nickname;
          if (email) payload.email = email;
          if (note) payload.note = note;
          if (expires !== null) payload.expires_at = expires;
          const submit = host.querySelector('button[type="submit"]');
          submit.disabled = true;
          try {
            await adminApi.createUser(payload);
            host.close();
            toast(t('adminAccounts.created'), 'ok');
            await load();
            draw();
          } catch (err) {
            submit.disabled = false;
            errorNode.textContent = err && err.message ? err.message : t('common.error');
            errorNode.hidden = false;
          }
        });
      }
    });
  }

  function wire() {
    const form = $('[data-search-form]', el);
    if (form) {
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        search = form.elements.search.value.trim();
        await load();
        draw();
      });
    }
    const create = $('[data-create]', el);
    if (create) create.addEventListener('click', createDialog);
  }

  await load();
  draw();
}

/* ---- Account detail ------------------------------------------------------ */

export async function renderDetail(el, ctx, id) {
  mount(el, loadingBlock(t('common.loading')));
  let data = null;

  async function load() {
    data = await adminApi.user(id);
  }

  function keyRows() {
    const keys = (data && data.keys) || [];
    if (!keys.length) return html`<tr><td colspan="6" class="table-empty">${t('adminAccounts.keysEmpty')}</td></tr>`;
    return keys.map((key) => html`<tr>
      <td class="strong">${key.name || '—'}</td>
      <td><code class="inline-code">${key.key_prefix || ''}</code></td>
      <td>${badge(key.status === 'active' ? t('common.active') : String(key.status || '—'), key.status === 'active' ? 'ok' : 'muted')}</td>
      <td class="num">${moneyExact(key.used_usd)} / ${Number(key.quota_usd) > 0 ? money(key.quota_usd) : '∞'}</td>
      <td class="num">${key.rpm || '—'}</td>
      <td class="muted nowrap">${key.last_used_at ? when(key.last_used_at) : t('keys.neverUsed')}</td>
    </tr>`);
  }

  function logRows() {
    const logs = (data && data.stats && data.stats.recent) || [];
    if (!logs.length) return '';
    return html`<section class="panel" style="${raw('margin-top:18px')}">
      <div class="panel-head"><div><h3>${t('usage.logsTitle')}</h3></div></div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>${t('usage.colTime')}</th><th>${t('usage.colModel')}</th><th class="num">${t('usage.colTokens')}</th><th class="num">${t('usage.colCost')}</th><th>${t('usage.colStatus')}</th></tr></thead>
        <tbody>${logs.map((row) => html`<tr>
          <td class="muted nowrap">${dateTime(row.created_at)}</td>
          <td class="mono">${row.model || '—'}</td>
          <td class="num">${num(row.total_tokens)}</td>
          <td class="num">${moneyExact(row.cost_usd)}</td>
          <td>${badge(String(row.status_code ?? '—'), Number(row.status_code) >= 400 ? 'bad' : 'ok')}</td>
        </tr>`)}</tbody>
      </table></div>
    </section>`;
  }

  function draw() {
    const user = (data && data.user) || {};
    const stats = (data && data.stats) || {};
    const today = stats.today || {};
    const all = stats.all_time || {};
    mount(el, html`
      <a class="back-link" href="#/admin/accounts">← ${t('adminAccounts.back')}</a>
      ${pageHead({
        kicker: t('adminAccounts.kicker'),
        title: `${user.username || ''} ${user.nickname ? '· ' + user.nickname : ''}`,
        lede: `${t('adminAccounts.uid')}: ${user.uid || '—'} · ${t('adminAccounts.createdAt')}: ${dateTime(user.created_at)}`,
        actions: userStatusBadge(user.status)
      })}

      <div class="figures">
        <div class="figure"><div class="figure-label">${t('adminAccounts.balanceTotal')}</div><div class="figure-value">${money(user.balance_usd)}</div><div class="figure-sub">${t('billing.toppedUp')}: ${money(user.balance_usd)}</div></div>
        <div class="figure"><div class="figure-label">${t('adminAccounts.used')}</div><div class="figure-value">${moneyExact(user.used_usd)}</div><div class="figure-sub">${t('adminAccounts.quota')}: ${Number(user.quota_usd) > 0 ? money(user.quota_usd) : '∞'}</div></div>
        <div class="figure"><div class="figure-label">${t('overview.figToday')}</div><div class="figure-value">${moneyExact(today.cost)}</div><div class="figure-sub">${num(today.requests)} req · ${t('adminAccounts.lastLogin')}: ${user.last_login_at ? when(user.last_login_at) : '—'}</div></div>
        <div class="figure"><div class="figure-label">${t('adminOverview.allTime')}</div><div class="figure-value">${moneyExact(all.cost)}</div><div class="figure-sub">${num(all.requests)} req</div></div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head"><div><h3>${t('adminAccounts.editTitle')}</h3></div></div>
          <div class="panel-body">
            <form class="entry-form" data-edit-form>
              <div class="form-row">
                <div class="field"><label for="ad-username">${t('adminAccounts.username')}</label><input id="ad-username" name="username" type="text" value="${user.username || ''}" autocomplete="off" /></div>
                <div class="field"><label for="ad-nickname">${t('adminAccounts.nickname')}</label><input id="ad-nickname" name="nickname" type="text" maxlength="32" value="${user.nickname || ''}" autocomplete="off" /></div>
              </div>
              <div class="form-row">
                <div class="field"><label for="ad-email">${t('adminAccounts.email')}</label><input id="ad-email" name="email" type="email" value="${user.email || ''}" autocomplete="off" /></div>
                <div class="field"><label for="ad-password">${t('adminAccounts.password')}</label><input id="ad-password" name="password" type="password" autocomplete="new-password" /><span class="hint">${t('adminAccounts.passwordHint')}</span></div>
              </div>
              <div class="form-row form-row-3">
                <div class="field"><label for="ad-role">${t('adminAccounts.role')}</label>
                  <select id="ad-role" name="role"><option value="user" ${user.role !== 'admin' ? 'selected' : ''}>${t('adminAccounts.roleUser')}</option><option value="admin" ${user.role === 'admin' ? 'selected' : ''}>${t('adminAccounts.roleAdmin')}</option></select>
                </div>
                <div class="field"><label for="ad-status">${t('adminAccounts.status')}</label>
                  <select id="ad-status" name="status"><option value="active" ${user.status !== 'disabled' ? 'selected' : ''}>${t('adminAccounts.statusActive')}</option><option value="disabled" ${user.status === 'disabled' ? 'selected' : ''}>${t('adminAccounts.statusDisabled')}</option></select>
                </div>
                <div class="field"><label for="ad-rpm">${t('adminAccounts.rpm')}</label><input id="ad-rpm" name="rpm" type="number" min="0" step="1" value="${user.rpm || 0}" /></div>
              </div>
              <div class="form-row form-row-3">
                <div class="field"><label for="ad-quota">${t('adminAccounts.quota')}</label><input id="ad-quota" name="quota_usd" type="number" min="0" step="0.01" value="${Number(user.quota_usd) || 0}" /><span class="hint">${t('adminAccounts.quotaHint')}</span></div>
                <div class="field"><label for="ad-used">${t('adminAccounts.used')}</label><input id="ad-used" name="used_usd" type="number" min="0" step="0.000001" value="${Number(user.used_usd) || 0}" /><span class="hint">${t('adminAccounts.usedHint')}</span></div>
                <div class="field"><label for="ad-expires">${t('adminAccounts.expires')}</label><input id="ad-expires" name="expires_at" type="datetime-local" value="${toLocalInput(user.expires_at)}" /><span class="hint">${t('adminAccounts.expiresHint')}</span></div>
              </div>
              <div class="form-row">
                <div class="field"><label for="ad-models">${t('adminAccounts.models')}</label><input id="ad-models" name="models" type="text" value="${user.models || ''}" autocomplete="off" /><span class="hint">${t('adminAccounts.modelsHint')}</span></div>
                <div class="field"><label for="ad-note">${t('adminAccounts.note')}</label><input id="ad-note" name="note" type="text" maxlength="200" value="${user.note || ''}" autocomplete="off" /></div>
              </div>
              <p class="form-error" data-role="error" hidden></p>
              <div><button class="btn btn-primary" type="submit">${t('common.save')}</button></div>
            </form>
          </div>
        </section>

        <div class="stack">
          <section class="panel">
            <div class="panel-head"><div><h3>${t('adminAccounts.topupTitle')}</h3></div></div>
            <div class="panel-body">
              <form class="filter-bar" data-topup-form style="${raw('margin-bottom:0')}">
                <div class="field narrow"><label for="ad-amount">${t('adminAccounts.topupAmount')}</label><input id="ad-amount" name="amount" type="number" step="0.01" required /></div>
                <div class="field grow"><label for="ad-topup-note">${t('adminAccounts.topupNote')}</label><input id="ad-topup-note" name="note" type="text" autocomplete="off" /></div>
                <button class="btn btn-primary" type="submit">${t('adminAccounts.topupSubmit')}</button>
              </form>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head"><div><h3>${t('account.sessionsTitle')}</h3><div class="sub">${t('adminAccounts.revoke')}</div></div></div>
            <div class="panel-body">
              <button class="btn" type="button" data-revoke>${t('adminAccounts.revoke')}</button>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head"><div><h3>${t('adminAccounts.delete')}</h3></div></div>
            <div class="panel-body">
              <button class="btn btn-danger" type="button" data-delete>${t('adminAccounts.delete')}</button>
            </div>
          </section>
        </div>
      </div>

      <section class="panel">
        <div class="panel-head"><div><h3>${t('adminAccounts.keysTitle')}</h3></div></div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>${t('keys.colName')}</th><th>${t('keys.colKey')}</th><th>${t('keys.colStatus')}</th><th class="num">${t('keys.colSpent')} / ${t('keys.colCap')}</th><th class="num">${t('keys.colRpm')}</th><th>${t('keys.colLastUsed')}</th></tr></thead>
            <tbody>${keyRows()}</tbody>
          </table>
        </div>
      </section>
      ${logRows()}
    `);
    wire();
  }

  function wire() {
    const edit = $('[data-edit-form]', el);
    if (edit) {
      edit.addEventListener('submit', async (event) => {
        event.preventDefault();
        const errorNode = edit.querySelector('[data-role="error"]');
        errorNode.hidden = true;
        const payload = {
          username: edit.elements.username.value.trim(),
          nickname: edit.elements.nickname.value.trim() || null,
          email: edit.elements.email.value.trim() || null,
          role: edit.elements.role.value,
          status: edit.elements.status.value,
          rpm: Number(edit.elements.rpm.value) || 0,
          quota_usd: Number(edit.elements.quota_usd.value) || 0,
          models: edit.elements.models.value.trim(),
          expires_at: fromLocalInput(edit.elements.expires_at.value),
          note: edit.elements.note.value.trim() || null
        };
        const usedValue = Number(edit.elements.used_usd.value) || 0;
        if (Math.abs(usedValue - (Number(data.user.used_usd) || 0)) > 1e-9) payload.used_usd = usedValue;
        const password = edit.elements.password.value;
        if (password) payload.password = password;
        const submit = edit.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          await adminApi.updateUser(id, payload);
          toast(t('adminAccounts.saved'), 'ok');
          await load();
          draw();
        } catch (err) {
          submit.disabled = false;
          errorNode.textContent = err && err.message ? err.message : t('common.error');
          errorNode.hidden = false;
        }
      });
    }

    const topup = $('[data-topup-form]', el);
    if (topup) {
      topup.addEventListener('submit', async (event) => {
        event.preventDefault();
        const amount = Number(topup.elements.amount.value);
        const note = topup.elements.note.value.trim();
        if (!Number.isFinite(amount) || amount === 0) return;
        const submit = topup.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          const res = await adminApi.topupUser(id, amount, note);
          toast(t('adminAccounts.topupDone', { balance: money(res && res.balance_usd) }), 'ok');
          await load();
          draw();
        } catch (err) {
          toastError(err);
          submit.disabled = false;
        }
      });
    }

    const revoke = $('[data-revoke]', el);
    if (revoke) {
      revoke.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('adminAccounts.revokeTitle'), message: t('adminAccounts.revokeTitle'), confirmLabel: t('adminAccounts.revoke'), danger: true });
        if (!ok) return;
        try {
          await adminApi.revokeUserSessions(id);
          toast(t('adminAccounts.revoked'), 'ok');
        } catch (err) {
          toastError(err);
        }
      });
    }

    const del = $('[data-delete]', el);
    if (del) {
      del.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('adminAccounts.deleteTitle'), message: t('adminAccounts.deleteText'), confirmLabel: t('adminAccounts.delete'), danger: true });
        if (!ok) return;
        try {
          await adminApi.deleteUser(id);
          toast(t('common.saved'), 'ok');
          location.hash = '#/admin/accounts';
        } catch (err) {
          toastError(err);
        }
      });
    }
  }

  await load();
  draw();
}
