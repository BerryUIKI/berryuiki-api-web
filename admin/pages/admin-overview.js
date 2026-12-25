/* BerryUIKI API Operator Console — platform overview. */
import { t } from '../../assets/i18n.js';
import { html, mount, loadingBlock, pageHead, badge, rankedBars, dailyChart } from '../../assets/ui.js';
import { money, moneyExact, num, compact } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

export async function render(el) {
  mount(el, loadingBlock(t('common.loading')));
  const data = await adminApi.overview();
  const today = data.today || {};
  const all = data.all_time || {};
  const users = data.users || {};
  const channels = data.channels || {};
  const tokens = data.tokens || {};
  const billing = data.billing || {};
  const codes = billing.codes || {};
  const activeCodes = codes.active || {};
  const redeemedCodes = codes.redeemed || {};

  mount(el, html`
    ${pageHead({ kicker: t('adminOverview.kicker'), title: t('adminOverview.title'), lede: t('adminOverview.lede') })}

    <div class="figures">
      <div class="figure">
        <div class="figure-label">${t('adminOverview.todayRequests')}</div>
        <div class="figure-value">${num(today.requests)}</div>
        <div class="figure-sub">${t('adminOverview.requestsTodaySub', { tokens: compact(today.total_tokens), errors: num(today.errors) })}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('adminOverview.todayCost')}</div>
        <div class="figure-value">${moneyExact(today.cost)}</div>
        <div class="figure-sub">${t('adminOverview.allTime')}: ${moneyExact(all.cost)}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('adminOverview.users')}</div>
        <div class="figure-value">${num(users.total)}</div>
        <div class="figure-sub">${t('adminOverview.usersSub', { active: num(users.active_today), total: num(users.total) })}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('adminOverview.channels')}</div>
        <div class="figure-value">${num(channels.active)}</div>
        <div class="figure-sub">${t('adminOverview.channelsSub', { active: num(channels.active), disabled: num(channels.disabled) })}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('adminOverview.tokens')}</div>
        <div class="figure-value">${num(tokens.active)}</div>
        <div class="figure-sub">${(users.keys_without_owner || 0) > 0 ? t('adminOverview.noOwnerKeys', { n: num(users.keys_without_owner) }) : t('adminOverview.balanceTotal') + ': ' + money(users.balance_total_usd)}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('adminOverview.balances')}</div>
        <div class="figure-value">${money(users.balance_total_usd)}</div>
        <div class="figure-sub">${t('adminOverview.balancesSub', { used: money(users.used_total_usd), total: money(users.quota_total_usd) })}</div>
      </div>
      <div class="figure">
        <div class="figure-label">${t('adminOverview.codes')}</div>
        <div class="figure-value">${num(activeCodes.count)}</div>
        <div class="figure-sub">${t('adminOverview.codesSub', { active: num(activeCodes.count), redeemed: num(redeemedCodes.count), amount: money(billing.redeemed_total_usd) })}</div>
      </div>
    </div>

    ${(users.keys_without_owner || 0) > 0 ? html`<div class="notice notice-warn mb-18"><div><div class="notice-title">${t('adminOverview.noOwnerKeys', { n: num(users.keys_without_owner) })}</div></div></div>` : ''}

    <div class="grid-2">
      <section class="panel">
        <div class="panel-head"><div><h3>${t('adminOverview.daily')}</h3><div class="sub">${t('adminOverview.dailySub')}</div></div></div>
        <div class="panel-body">${dailyChart(data.daily)}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><h3>${t('adminOverview.byModel')}</h3><div class="sub">${t('adminOverview.byModelSub')}</div></div></div>
        <div class="panel-body">${rankedBars(data.by_model, { labelKey: 'model', valueKey: 'cost', emptyText: t('adminOverview.noModelData') })}</div>
      </section>
    </div>
  `);
}
