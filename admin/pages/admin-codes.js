/* BerryUIKI API Operator Console — prepaid redeem codes. */
import { t } from '../../assets/i18n.js';
import { $, html, raw, mount, loadingBlock, pageHead, badge, toast, toastError, openModal, confirmDialog, copyText } from '../../assets/ui.js';
import { money, dateTime, toLocalInput, fromLocalInput } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

function codeStatus(code) {
  const now = Date.now();
  if (code.status === 'active' && code.expires_at && Number(code.expires_at) < now) {
    return { label: t('adminCodes.statusExpired'), tone: 'warn' };
  }
  if (code.status === 'redeemed') return { label: t('adminCodes.statusRedeemed'), tone: 'info' };
  if (code.status === 'disabled') return { label: t('adminCodes.statusDisabled'), tone: 'muted' };
  if (code.status === 'expired') return { label: t('adminCodes.statusExpired'), tone: 'warn' };
  return { label: t('adminCodes.statusActive'), tone: 'ok' };
}

export async function render(el) {
  mount(el, loadingBlock(t('common.loading')));
  let codes = [];

  async function load() {
    const data = await adminApi.redeemCodes({ limit: 200 });
    codes = (data && data.data) || [];
  }

  function rows() {
    if (!codes.length) return html`<tr><td colspan="8" class="table-empty">${t('adminCodes.empty')}</td></tr>`;
    return codes.map((code) => {
      const status = codeStatus(code);
      return html`<tr>
        <td class="mono">${code.code_prefix || '—'}</td>
        <td class="num">${money(code.amount_usd)}</td>
        <td>${code.batch || '—'}</td>
        <td>${badge(status.label, status.tone)}</td>
        <td>${code.redeemed_by ? '#' + code.redeemed_by : '—'}</td>
        <td class="muted nowrap">${dateTime(code.created_at)}</td>
        <td class="muted nowrap">${code.expires_at ? dateTime(code.expires_at) : '—'}</td>
        <td class="cell-actions">${code.status === 'active' ? html`<button class="btn btn-ghost btn-sm danger" type="button" data-disable="${code.id}">${t('adminCodes.disable')}</button>` : ''}</td>
      </tr>`;
    });
  }

  function draw() {
    mount(el, html`
      ${pageHead({
        kicker: t('adminCodes.kicker'),
        title: t('adminCodes.title'),
        lede: t('adminCodes.lede'),
        actions: html`<button class="btn btn-primary" type="button" data-create>${t('adminCodes.create')}</button>`
      })}
      <section class="panel">
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('adminCodes.colCode')}</th><th class="num">${t('adminCodes.colAmount')}</th><th>${t('adminCodes.colBatch')}</th>
              <th>${t('adminCodes.colStatus')}</th><th>${t('adminCodes.colRedeemedBy')}</th><th>${t('adminCodes.colCreated')}</th><th>${t('adminCodes.colExpires')}</th><th></th>
            </tr></thead>
            <tbody>${rows()}</tbody>
          </table>
        </div>
      </section>
    `);
    wire();
  }

  function showCreated(result) {
    const list = (result && result.codes) || [];
    openModal({
      title: t('adminCodes.createdTitle'),
      body: html`<p class="modal-text">${t('adminCodes.createdLede')}</p>
        <div class="code-block"><div class="code-head"><span>${result.batch || ''} · ${money(result.amount_usd)} × ${list.length}</span><button class="btn btn-ghost btn-sm" type="button" data-copy-all>${t('adminCodes.copyAll')}</button></div>
        <pre id="new-codes-list"><code>${list.join('\n')}</code></pre></div>`,
      wide: true,
      footer: html`<button class="btn" type="button" data-close>${t('common.close')}</button>`,
      onOpen(host) {
        host.querySelector('[data-close]').addEventListener('click', () => host.close());
        host.querySelector('[data-copy-all]').addEventListener('click', async () => {
          const ok = await copyText(list.join('\n'));
          toast(ok ? t('common.copied') : t('common.copyFailed'), ok ? 'ok' : 'bad');
        });
      }
    });
  }

  function createDialog() {
    const body = html`<form class="entry-form" data-codes-form>
      <div class="form-row">
        <div class="field"><label for="cc-count">${t('adminCodes.count')}</label><input id="cc-count" name="count" type="number" min="1" max="1000" step="1" value="10" required /></div>
        <div class="field"><label for="cc-amount">${t('adminCodes.amount')}</label><input id="cc-amount" name="amount_usd" type="number" min="0.01" step="0.01" required /></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="cc-batch">${t('adminCodes.batch')}</label><input id="cc-batch" name="batch" type="text" maxlength="60" placeholder="${t('adminCodes.batchPlaceholder')}" autocomplete="off" /></div>
        <div class="field"><label for="cc-expires">${t('adminCodes.expires')}</label><input id="cc-expires" name="expires_at" type="datetime-local" /></div>
      </div>
      <div class="field"><label for="cc-note">${t('adminCodes.note')}</label><input id="cc-note" name="note" type="text" maxlength="200" autocomplete="off" /></div>
      <p class="form-error" data-role="error" hidden></p>
    </form>`;
    openModal({
      title: t('adminCodes.createTitle'),
      body,
      wide: true,
      footer: html`<button class="btn" type="button" data-cancel>${t('common.cancel')}</button><button class="btn btn-primary" type="submit" form="codes-form">${t('adminCodes.submit')}</button>`,
      onOpen(host) {
        const form = host.querySelector('[data-codes-form]');
        form.id = 'codes-form';
        host.querySelector('[data-cancel]').addEventListener('click', () => host.close());
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          const errorNode = form.querySelector('[data-role="error"]');
          errorNode.hidden = true;
          const payload = {
            count: Number(form.elements.count.value) || 0,
            amount_usd: Number(form.elements.amount_usd.value) || 0
          };
          const batch = form.elements.batch.value.trim();
          const note = form.elements.note.value.trim();
          const expires = fromLocalInput(form.elements.expires_at.value);
          if (batch) payload.batch = batch;
          if (note) payload.note = note;
          if (expires !== null) payload.expires_at = expires;
          const submit = host.querySelector('button[type="submit"]');
          submit.disabled = true;
          try {
            const result = await adminApi.createRedeemCodes(payload);
            host.close();
            showCreated(result);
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
    const create = $('[data-create]', el);
    if (create) create.addEventListener('click', createDialog);
    el.querySelectorAll('[data-disable]').forEach((button) => {
      button.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('adminCodes.disableTitle'), message: t('adminCodes.disableTitle'), confirmLabel: t('adminCodes.disable'), danger: true });
        if (!ok) return;
        try {
          await adminApi.updateRedeemCode(button.getAttribute('data-disable'), { status: 'disabled' });
          toast(t('common.saved'), 'ok');
          await load();
          draw();
        } catch (err) { toastError(err); }
      });
    });
  }

  await load();
  draw();
  void toLocalInput; void raw;
}
