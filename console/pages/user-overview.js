/* BerryUIKI API Console — account overview: balance, spend, recent requests. */
import { t } from '../../assets/i18n.js';
import { html, mount, loadingBlock, pageHead, badge, rankedBars, dailyChart } from '../../assets/ui.js';
import { money, moneyExact, num, compact, when, duration, clientErrorLabel } from '../../assets/fmt.js';
import { userApi } from '../../assets/api.js';

export async function render(el, ctx) {
  mount(el, loadingBlock(t('common.loading')));
  const [stats, meData, keysData, logsData, billing] = await Promise.all([
    userApi.stats(),
    userApi.me(),
    userApi.keys(),
    userApi.logs({ limit: 8 }),
    userApi.billing({ limit: 1 }).catch(() => null)
  ]);
  if (ctx.updateMe) ctx.updateMe(meData);

  const user = (stats && stats.user) || meData.user || {};
  const today = stats.today || {};
  const all = stats.all_time || {};
  const keyRows = (keysData && keysData.data) || [];
  const activeKeys = keyRows.filter((key) => key.status === 'active').length;
  const logs = (logsData && logsData.data) || [];
  const balance = billing ? billing.balance_usd : user.balance_usd;
  const available = billing ? billing.available_usd : null;
  const blocked = billing && billing.can_call === false;

  const rows = logs.length
    ? logs.map((row) => html`<tr>
        <td class="muted nowrap">${when(row.created_at)}</td>
        <td class="mono">${row.model || '—'}</td>
        <td class="mono small">${row.token_name || '—'}</td>
        <td class="num">${num(row.total_tokens)}</td>
        <td class="num">${moneyExact(row.cost_usd)}</td>
        <td class="num nowrap">${duration(row.latency_ms)}</td>
        <td>${badge(String(row.status_code ?? '—'), Number(row.status_code) >= 400 ? 'bad' : 'ok')}</td>
        <td class="small muted">${row.error_code ? clientErrorLabel(row.error_code) : '—'}</td>
      </tr>`)
    : html`<tr><td colspan="8" class="table-empty">${t('overview.empty')}</td></tr>`;

  mount(el, html`
    ${pageHead({
      kicker: t('overview.kicker'),
      title: t('overview.title', { name: user.nickname || user.username || '' }),
      lede: t('overview.lede'),
      actions: [
        html`<a class="btn" href="#/billing">${t('overview.addBalance')}</a>`,
        html`<a class="btn btn-primary" href="#/keys">${t('overview.newKey')}</a>`
      ]
    })}

    ${blocked ? html`<div class="notice notice-bad mb-18">
      <div><div class="notice-title">${t('overview.balanceEmpty')}</div><div>${t('overview.balanceEmptyText')}</div></div>
      <a class="btn btn-sm" href="#/billing">${t('overview.redeem')}</a>
    </div>` : ''}
    ${meData.problem ? html`<div class="notice notice-warn mb-18"><div>${t('overview.accountBlocked', { problem: meData.problem })}</div></div>` : ''}

    <div class="figures">
      <div class="figure">
        <div class="figure-label">${t('overview.figBalance')}</div>
        <div class="figure-value">${money(balance)}</div>
        <div class="figure-sub">${t('overview.figBalanceSub', { available: money(available === null || available === undefined ? balance : available) })}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('overview.figToday')}</div>
        <div class="figure-value">${moneyExact(today.cost)}</div>
        <div class="figure-sub">${t('overview.figTodaySub', { requests: num(today.requests), tokens: compact(today.total_tokens) })}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('overview.figAllTime')}</div>
        <div class="figure-value">${moneyExact(all.cost)}</div>
        <div class="figure-sub">${t('overview.figAllTimeSub', { requests: num(all.requests) })}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('overview.figKeys')}</div>
        <div class="figure-value">${activeKeys}</div>
        <div class="figure-sub">${t('overview.figKeysSub', { total: keyRows.length, disabled: keyRows.length - activeKeys })}</div>
      </div>
    </div>

    <div class="grid-2">
      <section class="panel">
        <div class="panel-head">
          <div>
            <h3>${t('overview.last14')}</h3>
            <div class="sub">${t('overview.last14Sub')}</div>
          </div>
          <a class="btn btn-quiet btn-sm" href="#/usage">${t('overview.viewUsage')}</a>
        </div>
        <div class="panel-body">${dailyChart(stats.daily)}</div>
      </section>
      <section class="panel">
        <div class="panel-head">
          <div>
            <h3>${t('overview.byModel')}</h3>
            <div class="sub">${t('overview.byModelSub')}</div>
          </div>
        </div>
        <div class="panel-body">${rankedBars(stats.by_model, { labelKey: 'model', valueKey: 'cost', emptyText: t('overview.noModelData') })}</div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h3>${t('overview.recent')}</h3>
          <div class="sub">${t('overview.recentSub')}</div>
        </div>
        <a class="btn btn-quiet btn-sm" href="#/usage">${t('overview.viewUsage')}</a>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th>${t('usage.colTime')}</th><th>${t('usage.colModel')}</th><th>${t('usage.colKey')}</th>
            <th class="num">${t('usage.colTokens')}</th><th class="num">${t('usage.colCost')}</th>
            <th class="num">${t('usage.colLatency')}</th><th>${t('usage.colStatus')}</th><th>${t('usage.colError')}</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `);
}
