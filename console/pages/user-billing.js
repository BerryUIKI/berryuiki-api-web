/* BerryUIKI API Console — balance: figures, redeem codes, ledger, crypto shell. */
import { t } from '../../assets/i18n.js';
import { $, html, mount, loadingBlock, pageHead, badge, toast, toastError, notice } from '../../assets/ui.js';
import { money, moneyExact, signedMoney, num, dateTime } from '../../assets/fmt.js';
import { userApi } from '../../assets/api.js';

function idempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'dep-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
}

export async function render(el) {
  mount(el, loadingBlock(t('common.loading')));
  let billing = null;
  let depositConfig = { enabled: false };
  let deposits = [];
  let cryptoError = '';

  async function load() {
    const [b, c, d] = await Promise.all([
      userApi.billing({ limit: 50 }),
      userApi.depositConfig().catch(() => ({ enabled: false })),
      userApi.deposits({ limit: 20 }).catch(() => ({ data: [] }))
    ]);
    billing = b || {};
    depositConfig = c || { enabled: false };
    deposits = (d && d.data) || [];
  }

  function kindLabel(kind) {
    const key = 'billing.kind' + String(kind || '').charAt(0).toUpperCase() + String(kind || '').slice(1);
    const label = t(key);
    return label === key ? String(kind || '—') : label;
  }

  function depositStatus(status) {
    const map = { pending: 'warn', credited: 'ok', underpaid: 'warn', failed: 'bad', expired: 'muted' };
    const key = 'billing.depositStatus' + String(status || '').charAt(0).toUpperCase() + String(status || '').slice(1);
    const label = t(key);
    return badge(label === key ? String(status || '—') : label, map[status] || 'muted');
  }

  function ledgerTable() {
    const ledger = (billing.ledger && billing.ledger.data) || [];
    if (!ledger.length) return html`<tr><td colspan="5" class="table-empty">${t('billing.ledgerEmpty')}</td></tr>`;
    return ledger.map((entry) => html`<tr>
      <td class="muted nowrap">${dateTime(entry.created_at)}</td>
      <td>${kindLabel(entry.kind)}</td>
      <td class="num mono">${signedMoney(entry.amount_usd)}</td>
      <td class="small">${entry.note || '—'}</td>
      <td class="muted small">${entry.created_by || '—'}</td>
    </tr>`);
  }

  function depositsTable() {
    if (!deposits.length) return html`<tr><td colspan="7" class="table-empty">${t('billing.depositsEmpty')}</td></tr>`;
    return deposits.map((row) => html`<tr>
      <td class="mono">#${row.id}</td>
      <td class="num">${money(row.amount_usd)}</td>
      <td>${depositStatus(row.status)}</td>
      <td>${row.pay_url && row.status === 'pending' ? html`<a class="btn btn-quiet btn-sm" href="${row.pay_url}" target="_blank" rel="noopener noreferrer">${t('billing.cryptoOpen')}</a>` : '—'}</td>
      <td class="muted nowrap">${dateTime(row.created_at)}</td>
      <td class="muted nowrap">${row.paid_at ? dateTime(row.paid_at) : '—'}</td>
      <td class="mono small">${row.txid || '—'}</td>
    </tr>`);
  }

  function draw() {
    const canCall = billing.can_call !== false;
    const quota = Number(billing.quota_usd) > 0 ? money(billing.quota_usd) : '∞';
    const ledgerTotal = (billing.ledger && billing.ledger.total) || 0;
    mount(el, html`
      ${pageHead({
        kicker: t('billing.kicker'),
        title: t('billing.title'),
        lede: t('billing.lede')
      })}

      ${canCall ? '' : notice(t('billing.cannotCall'), 'warn')}

      <div class="figures">
        <div class="figure">
          <div class="figure-label">${t('billing.balance')}</div>
          <div class="figure-value">${money(billing.balance_usd)}</div>
          <div class="figure-sub">${t('billing.reserved')}: ${money(billing.reserved_usd)}</div>
        </div>
        <div class="figure">
          <div class="figure-label">${t('billing.available')}</div>
          <div class="figure-value">${money(billing.available_usd)}</div>
          <div class="figure-sub">${t('billing.quota')}: ${quota}</div>
        </div>
        <div class="figure">
          <div class="figure-label">${t('billing.used')}</div>
          <div class="figure-value">${moneyExact(billing.used_usd)}</div>
          <div class="figure-sub">${t('billing.totalSpent')}: ${moneyExact(billing.total_spent_usd)}</div>
        </div>
        <div class="figure">
          <div class="figure-label">${t('billing.toppedUp')}</div>
          <div class="figure-value">${money(billing.total_topped_up_usd)}</div>
          <div class="figure-sub">${canCall ? t('billing.canCall') : t('billing.cannotCall')}</div>
        </div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head"><div><h3>${t('billing.redeemTitle')}</h3><div class="sub">${t('billing.redeemLede')}</div></div></div>
          <div class="panel-body">
            ${billing.redeem_enabled === false
              ? html`<p class="muted small">${t('billing.redeemDisabled')}</p>`
              : html`<form class="filter-bar" data-redeem style="margin-bottom:0">
                  <div class="field grow"><label for="redeem-code">${t('billing.redeemTitle')}</label><input id="redeem-code" name="code" type="text" placeholder="${t('billing.redeemPlaceholder')}" autocomplete="off" spellcheck="false" required /></div>
                  <button class="btn btn-primary" type="submit">${t('billing.redeemSubmit')}</button>
                </form>`}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div><h3>${t('billing.cryptoTitle')}</h3><div class="sub">${t('billing.cryptoLede')}</div></div></div>
          <div class="panel-body">
            ${depositConfig && depositConfig.enabled
              ? html`<form class="filter-bar" data-crypto style="margin-bottom:0">
                  <div class="field grow"><label for="crypto-amount">${t('billing.cryptoAmount')}</label>
                    <input id="crypto-amount" name="amount" type="number" min="${depositConfig.min_usd || 1}" max="${depositConfig.max_usd || 10000}" step="1" required />
                    <span class="hint">${t('billing.cryptoRange', { min: depositConfig.min_usd || 0, max: depositConfig.max_usd || 0 })}</span>
                  </div>
                  <button class="btn btn-primary" type="submit">${t('billing.cryptoSubmit')}</button>
                </form>
                ${cryptoError ? html`<p class="form-error" style="margin-top:10px">${cryptoError}</p>` : ''}`
              : html`<p class="muted small">${t('billing.cryptoDisabled')}</p>`}
          </div>
        </section>
      </div>

      <section class="panel mb-18">
        <div class="panel-head"><div><h3>${t('billing.ledgerTitle')}</h3><div class="sub">${t('billing.ledgerSub', { total: num(ledgerTotal) })}</div></div></div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>${t('billing.colDate')}</th><th>${t('billing.colKind')}</th><th class="num">${t('billing.colAmount')}</th><th>${t('billing.colNote')}</th><th>${t('billing.colBy')}</th></tr></thead>
            <tbody>${ledgerTable()}</tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><h3>${t('billing.depositsTitle')}</h3></div></div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>${t('billing.colDeposit')}</th><th class="num">${t('billing.colAmount')}</th><th>${t('billing.colDepositStatus')}</th><th>${t('billing.colPay')}</th><th>${t('billing.colCreated')}</th><th>${t('billing.colPaid')}</th><th>${t('billing.colTxid')}</th></tr></thead>
            <tbody>${depositsTable()}</tbody>
          </table>
        </div>
      </section>
    `);
    wire();
  }

  function wire() {
    const redeem = $('[data-redeem]', el);
    if (redeem) {
      redeem.addEventListener('submit', async (event) => {
        event.preventDefault();
        const code = redeem.elements.code.value.trim();
        if (!code) return;
        const submit = redeem.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          const res = await userApi.redeem(code);
          toast(t('billing.redeemSuccess', { amount: money(res.amount_usd), balance: money(res.balance_usd) }), 'ok');
          await load();
          draw();
        } catch (error) {
          toastError(error);
          submit.disabled = false;
        }
      });
    }

    const crypto = $('[data-crypto]', el);
    if (crypto) {
      crypto.addEventListener('submit', async (event) => {
        event.preventDefault();
        cryptoError = '';
        const amount = Number(crypto.elements.amount.value);
        if (!Number.isFinite(amount) || amount <= 0) return;
        const submit = crypto.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          const res = await userApi.createDeposit(amount, idempotencyKey());
          toast(t('billing.cryptoCreated'), 'ok');
          if (res && res.pay_url && res.pay_url.startsWith('http')) {
            window.open(res.pay_url, '_blank', 'noopener,noreferrer');
          }
          await load();
          draw();
        } catch (error) {
          cryptoError = error && error.message ? error.message : t('common.error');
          draw();
        }
      });
    }
  }

  await load();
  draw();
}
