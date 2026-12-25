/* BerryUIKI API Operator Console — crypto deposits (integration shell).
   The page is fully wired to the contract; until a payment provider is
   configured the gateway answers with an empty list and this shell explains
   the state instead of showing fake invoices. */
import { t } from '../../assets/i18n.js';
import { $, html, mount, loadingBlock, pageHead, badge, toast, toastError, openModal } from '../../assets/ui.js';
import { money, dateTime } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

function statusLabel(status) {
  const key = 'adminDeposits.status' + String(status || '').charAt(0).toUpperCase() + String(status || '').slice(1);
  const label = t(key);
  return label === key ? String(status || '—') : label;
}

function statusTone(status) {
  if (status === 'credited') return 'ok';
  if (status === 'failed') return 'bad';
  if (status === 'pending' || status === 'underpaid') return 'warn';
  return 'muted';
}

export async function render(el) {
  mount(el, loadingBlock(t('common.loading')));
  let deposits = null;
  let stats = null;

  async function load() {
    try {
      const data = await adminApi.deposits({ limit: 100 });
      deposits = (data && data.data) || [];
      stats = (data && data.stats) || null;
    } catch (error) {
      deposits = null;
      stats = null;
    }
  }

  function statsHtml() {
    if (!stats) return '';
    const items = ['credited', 'pending', 'underpaid', 'failed'];
    return html`<div class="figures">
      ${items.map((key) => {
        const entry = stats[key] || {};
        const labelKey = 'adminDeposits.stats' + key.charAt(0).toUpperCase() + key.slice(1);
        return html`<div class="figure">
          <div class="figure-label">${t(labelKey)}</div>
          <div class="figure-value">${money(entry.amount_usd)}</div>
          <div class="figure-sub">${entry.count || 0}</div>
        </div>`;
      })}
    </div>`;
  }

  function rows() {
    if (!deposits || !deposits.length) return html`<tr><td colspan="8" class="table-empty">${t('adminDeposits.empty')}</td></tr>`;
    return deposits.map((row) => html`<tr>
      <td>
        <div class="mono">#${row.id}</div>
        <div class="muted small">${row.provider || '—'}${row.provider_order_id ? ' · ' + row.provider_order_id : ''}</div>
      </td>
      <td>#${row.user_id ?? '—'}</td>
      <td class="num">${money(row.amount_usd)}</td>
      <td class="num">${row.actually_paid === null || row.actually_paid === undefined ? '—' : money(row.actually_paid)}</td>
      <td>${badge(statusLabel(row.status), statusTone(row.status))}</td>
      <td class="muted nowrap">${dateTime(row.created_at)}</td>
      <td class="mono small">${row.txid || '—'}</td>
      <td class="cell-actions">
        <button class="btn btn-quiet btn-sm" type="button" data-sync="${row.id}">${t('adminDeposits.sync')}</button>
        ${row.status === 'credited' ? '' : html`<button class="btn btn-ghost btn-sm" type="button" data-credit="${row.id}">${t('adminDeposits.credit')}</button>`}
      </td>
    </tr>`);
  }

  function creditDialog(row) {
    const body = html`<form class="entry-form" data-credit-form>
      <div class="field"><label for="dp-amount">${t('adminDeposits.creditAmount')}</label><input id="dp-amount" name="amount_usd" type="number" min="0" step="0.01" value="${row.amount_usd ?? ''}" required /></div>
      <div class="field"><label for="dp-note">${t('adminDeposits.creditNote')}</label><input id="dp-note" name="note" type="text" maxlength="200" autocomplete="off" /></div>
      <p class="form-error" data-role="error" hidden></p>
    </form>`;
    openModal({
      title: t('adminDeposits.creditTitle', { id: row.id }),
      body,
      footer: html`<button class="btn" type="button" data-cancel>${t('common.cancel')}</button><button class="btn btn-primary" type="submit" form="credit-form">${t('adminDeposits.creditSubmit')}</button>`,
      onOpen(host) {
        const form = host.querySelector('[data-credit-form]');
        form.id = 'credit-form';
        host.querySelector('[data-cancel]').addEventListener('click', () => host.close());
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          const errorNode = form.querySelector('[data-role="error"]');
          errorNode.hidden = true;
          const amount = Number(form.elements.amount_usd.value);
          const note = form.elements.note.value.trim();
          const submit = host.querySelector('button[type="submit"]');
          submit.disabled = true;
          try {
            await adminApi.creditDeposit(row.id, amount, note || undefined);
            host.close();
            toast(t('adminDeposits.credited'), 'ok');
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

  function draw() {
    mount(el, html`
      ${pageHead({ kicker: t('adminDeposits.kicker'), title: t('adminDeposits.title'), lede: t('adminDeposits.lede') })}
      ${!deposits || !deposits.length ? html`<div class="notice notice-info mb-18"><div>${t('adminDeposits.shellNote')}</div></div>` : ''}
      ${statsHtml()}
      <section class="panel">
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('adminDeposits.colInvoice')}</th><th>${t('adminDeposits.colUser')}</th><th class="num">${t('adminDeposits.colAmount')}</th>
              <th class="num">${t('adminDeposits.colPaid')}</th><th>${t('adminDeposits.colStatus')}</th><th>${t('adminDeposits.colCreated')}</th><th>${t('adminDeposits.colTxid')}</th><th></th>
            </tr></thead>
            <tbody>${rows()}</tbody>
          </table>
        </div>
      </section>
    `);
    wire();
  }

  function wire() {
    el.querySelectorAll('[data-credit]', el).forEach((button) => {
      button.addEventListener('click', () => {
        const row = (deposits || []).find((item) => String(item.id) === button.getAttribute('data-credit'));
        if (row) creditDialog(row);
      });
    });
    el.querySelectorAll('[data-sync]').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await adminApi.syncDeposit(button.getAttribute('data-sync'));
          toast(t('adminDeposits.synced'), 'ok');
          await load();
          draw();
        } catch (err) {
          toastError(err);
          button.disabled = false;
        }
      });
    });
  }

  await load();
  draw();
}
