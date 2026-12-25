/* BerryUIKI API Console — account API keys: list, create, edit, toggle, delete. */
import { t } from '../../assets/i18n.js';
import {
  $, $$, html, raw, mount, loadingBlock, pageHead, badge, toast, toastError, toast as notify,
  openModal, confirmDialog, copyText
} from '../../assets/ui.js';
import { money, moneyExact, pct, when, toLocalInput, fromLocalInput } from '../../assets/fmt.js';
import { userApi } from '../../assets/api.js';

export async function render(el, ctx) {
  mount(el, loadingBlock(t('common.loading')));
  const [keysData, meData] = await Promise.all([userApi.keys(), userApi.me()]);
  if (ctx.updateMe) ctx.updateMe(meData);
  const keys = keysData.data || [];
  const accountRpm = meData.user ? meData.user.rpm : 0;

  function row(k) {
    const capped = Number(k.quota_usd) > 0;
    const usedPct = capped ? Math.min(100, (Number(k.used_usd) / Number(k.quota_usd)) * 100) : 0;
    return html`<tr data-id="${k.id}">
      <td>
        <div class="strong">${k.name || '—'}</div>
        ${k.note ? html`<div class="muted small">${k.note}</div>` : ''}
      </td>
      <td class="nowrap"><code class="inline-code">${k.key_prefix || ''}</code></td>
      <td class="num">
        ${moneyExact(k.used_usd)}
        ${capped ? html`<div class="muted small">${usedPct.toFixed(0)}%</div>` : ''}
      </td>
      <td class="num">${capped ? money(k.quota_usd) : html`<span class="muted">${t('keys.capNone')}</span>`}</td>
      <td class="num nowrap">${k.rpm ? k.rpm : html`<span class="muted">${t('keys.rpmAccount')}</span>`}</td>
      <td class="mono small">${k.models || html`<span class="muted">${t('keys.allModels')}</span>`}</td>
      <td class="muted nowrap">${k.last_used_at ? when(k.last_used_at) : t('keys.neverUsed')}</td>
      <td>${badge(k.status === 'active' ? t('common.active') : k.status, k.status === 'active' ? 'ok' : 'muted')}</td>
      <td class="cell-actions">
        <button class="btn btn-quiet btn-sm" type="button" data-edit="${k.id}">${t('common.edit')}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-toggle="${k.id}">${k.status === 'active' ? t('keys.disable') : t('keys.enable')}</button>
        <button class="btn btn-ghost btn-sm danger" type="button" data-delete="${k.id}">${t('common.delete')}</button>
      </td>
    </tr>`;
  }

  function draw() {
    mount(el, html`
      ${pageHead({
        kicker: t('keys.kicker'),
        title: t('keys.title'),
        lede: t('keys.lede'),
        actions: html`<button class="btn btn-primary" type="button" data-create>${t('keys.create')}</button>`
      })}

      <section class="panel">
        <div class="panel-head">
          <div>
            <h3>${t('keys.title')}</h3>
            <div class="sub">${t('keys.tableSub', { rpm: accountRpm || '—' })}</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('keys.colName')}</th><th>${t('keys.colKey')}</th><th class="num">${t('keys.colSpent')}</th>
              <th class="num">${t('keys.colCap')}</th><th class="num">${t('keys.colRpm')}</th><th>${t('keys.colModels')}</th>
              <th>${t('keys.colLastUsed')}</th><th>${t('keys.colStatus')}</th><th></th>
            </tr></thead>
            <tbody>
              ${keys.length ? keys.map(row) : html`<tr><td colspan="9" class="table-empty">${t('keys.empty')}</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel" style="${raw('margin-top:18px')}">
        <div class="panel-head"><div><h3>${t('keys.usageTitle')}</h3></div></div>
        <div class="panel-body">
          <dl class="kv">
            <dt>${t('keys.usageRate')}</dt><dd>${t('keys.usageRateText')}</dd>
            <dt>${t('keys.usageCap')}</dt><dd>${t('keys.usageCapText')}</dd>
            <dt>${t('keys.usageModels')}</dt><dd>${t('keys.usageModelsText')}</dd>
            <dt>${t('keys.usageExpiry')}</dt><dd>${t('keys.usageExpiryText')}</dd>
          </dl>
        </div>
      </section>
    `);
    wire();
  }

  function keyDialog(existing) {
    const editing = !!existing;
    const k = existing || {};
    const body = html`<form class="entry-form" data-key-form>
      <div class="field">
        <label for="k-name">${t('keys.name')}</label>
        <input id="k-name" name="name" type="text" maxlength="64" placeholder="${t('keys.namePlaceholder')}" value="${k.name || ''}" autocomplete="off" />
      </div>
      <div class="form-row">
        <div class="field">
          <label for="k-quota">${t('keys.quota')}</label>
          <input id="k-quota" name="quota_usd" type="number" min="0" step="0.01" value="${Number(k.quota_usd) > 0 ? k.quota_usd : ''}" />
          <span class="hint">${t('keys.quotaHint')}</span>
        </div>
        <div class="field">
          <label for="k-rpm">${t('keys.rpm')}</label>
          <input id="k-rpm" name="rpm" type="number" min="0" step="1" value="${k.rpm || ''}" />
          <span class="hint">${t('keys.rpmHint')}</span>
        </div>
      </div>
      <div class="field">
        <label for="k-models">${t('keys.models')}</label>
        <input id="k-models" name="models" type="text" value="${k.models || ''}" placeholder="${t('keys.modelsPlaceholder')}" autocomplete="off" />
        <span class="hint">${t('keys.modelsHint')}</span>
      </div>
      <div class="form-row">
        <div class="field">
          <label for="k-expires">${t('keys.expires')}</label>
          <input id="k-expires" name="expires_at" type="datetime-local" value="${toLocalInput(k.expires_at)}" />
          <span class="hint">${t('keys.expiresHint')}</span>
        </div>
        <div class="field">
          <label for="k-note">${t('keys.note')}</label>
          <input id="k-note" name="note" type="text" maxlength="200" value="${k.note || ''}" autocomplete="off" />
        </div>
      </div>
      <p class="form-error" data-role="error" hidden></p>
    </form>`;

    const dialog = openModal({
      title: editing ? t('keys.editTitle') : t('keys.createTitle'),
      body,
      footer: html`<button class="btn" type="button" data-cancel>${t('common.cancel')}</button>
        <button class="btn btn-primary" type="submit" form="key-form">${t('keys.save')}</button>`,
      onOpen(host) {
        const form = host.querySelector('[data-key-form]');
        form.id = 'key-form';
        host.querySelector('[data-cancel]').addEventListener('click', () => host.close());
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          const errorNode = form.querySelector('[data-role="error"]');
          errorNode.hidden = true;
          const name = form.elements.name.value.trim();
          const quota = Number(form.elements.quota_usd.value) || 0;
          const rpmRaw = form.elements.rpm.value.trim();
          const rpm = rpmRaw === '' ? null : Math.max(0, Math.round(Number(rpmRaw) || 0));
          const models = form.elements.models.value.trim();
          const expires = fromLocalInput(form.elements.expires_at.value);
          const note = form.elements.note.value.trim() || null;
          const payload = { name: name || undefined, quota_usd: quota, models, note };
          if (rpm !== null) payload.rpm = rpm;
          if (editing) {
            payload.name = name || k.name || '';
            payload.expires_at = expires;
          } else if (expires !== null) {
            payload.expires_at = expires;
          }
          const submit = host.querySelector('button[type="submit"]');
          submit.disabled = true;
          try {
            if (editing) {
              await userApi.updateKey(k.id, payload);
              host.close();
              notify(t('common.saved'), 'ok');
              await refresh();
            } else {
              const result = await userApi.createKey(payload);
              host.close();
              showCreated(result);
              await refresh();
            }
          } catch (err) {
            submit.disabled = false;
            errorNode.textContent = err && err.message ? err.message : t('common.error');
            errorNode.hidden = false;
          }
        });
      }
    });
    return dialog;
  }

  function showCreated(result) {
    const dialog = openModal({
      title: t('keys.createdTitle'),
      body: html`<p class="modal-text">${t('keys.createdLede')}</p>
        <div class="key-reveal"><code>${result.key}</code><button class="btn btn-primary btn-sm" type="button" data-copy-key>${t('common.copy')}</button></div>`,
      footer: html`<button class="btn" type="button" data-close>${t('common.close')}</button>`,
      onOpen(host) {
        host.querySelector('[data-close]').addEventListener('click', () => host.close());
        host.querySelector('[data-copy-key]').addEventListener('click', async () => {
          const ok = await copyText(result.key);
          toast(ok ? t('common.copied') : t('common.copyFailed'), ok ? 'ok' : 'bad');
        });
      }
    });
    return dialog;
  }

  async function refresh() {
    const next = await userApi.keys();
    keys.splice(0, keys.length, ...((next && next.data) || []));
    draw();
  }

  function wire() {
    $('[data-create]', el).addEventListener('click', () => keyDialog(null));
    $$('[data-edit]', el).forEach((button) => {
      button.addEventListener('click', () => {
        const key = keys.find((item) => String(item.id) === button.getAttribute('data-edit'));
        if (key) keyDialog(key);
      });
    });
    $$('[data-toggle]', el).forEach((button) => {
      button.addEventListener('click', async () => {
        const key = keys.find((item) => String(item.id) === button.getAttribute('data-toggle'));
        if (!key) return;
        const next = key.status === 'active' ? 'disabled' : 'active';
        try {
          await userApi.updateKey(key.id, { status: next });
          toast(t('common.saved'), 'ok');
          await refresh();
        } catch (err) {
          toastError(err);
        }
      });
    });
    $$('[data-delete]', el).forEach((button) => {
      button.addEventListener('click', async () => {
        const key = keys.find((item) => String(item.id) === button.getAttribute('data-delete'));
        if (!key) return;
        const ok = await confirmDialog({ title: t('keys.deleteTitle'), message: t('keys.deleteText'), confirmLabel: t('common.delete'), danger: true });
        if (!ok) return;
        try {
          await userApi.deleteKey(key.id);
          toast(t('common.saved'), 'ok');
          await refresh();
        } catch (err) {
          toastError(err);
        }
      });
    });
  }

  draw();
}
