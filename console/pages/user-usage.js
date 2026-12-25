/* BerryUIKI API Console — usage: daily spend, breakdowns and request log. */
import { t } from '../../assets/i18n.js';
import { $, $$, html, mount, loadingBlock, pageHead, badge, rankedBars, dailyChart } from '../../assets/ui.js';
import { moneyExact, num, dateTime, duration, isoDay, clientErrorLabel } from '../../assets/fmt.js';
import { userApi } from '../../assets/api.js';

const RANGES = ['all', 'today', '7', '14', '30', 'custom'];

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export async function render(el, ctx) {
  mount(el, loadingBlock(t('common.loading')));
  const [stats, keysData] = await Promise.all([userApi.stats(), userApi.keys()]);
  const keys = keysData.data || [];

  const state = {
    range: RANGES.includes(ctx.query.range) ? ctx.query.range : '14',
    customFrom: ctx.query.fromDate || '',
    customTo: ctx.query.toDate || '',
    model: ctx.query.model || '',
    status: ['ok', 'error'].includes(ctx.query.status) ? ctx.query.status : '',
    token_id: ctx.query.token_id || '',
    logs: [],
    total: 0,
    offset: 0,
    loading: false
  };

  function rangeWindow() {
    const now = Date.now();
    if (state.range === 'all') return { start: null, end: null };
    if (state.range === 'today') return { start: startOfDay(now), end: null };
    if (state.range === 'custom') {
      const start = state.customFrom ? new Date(state.customFrom + 'T00:00:00').getTime() : null;
      const end = state.customTo ? new Date(state.customTo + 'T23:59:59.999').getTime() : null;
      return { start: Number.isFinite(start) ? start : null, end: Number.isFinite(end) ? end + 1 : null };
    }
    const days = Number(state.range) || 14;
    return { start: startOfDay(now - (days - 1) * 86400000), end: null };
  }

  function filteredDaily() {
    const { start, end } = rangeWindow();
    const rows = (stats && stats.daily) || [];
    if (start === null && end === null) return rows;
    return rows.filter((row) => {
      const day = row.day;
      if (start !== null && day < isoDay(start)) return false;
      if (end !== null && day > isoDay(end - 1)) return false;
      return true;
    });
  }

  async function loadLogs({ append = false } = {}) {
    state.loading = true;
    const { start, end } = rangeWindow();
    const params = { limit: 50, offset: append ? state.offset + state.logs.length : 0 };
    if (start !== null) params.from = start;
    if (end !== null) params.to = end;
    if (state.model.trim()) params.model = state.model.trim();
    if (state.status) params.status = state.status;
    if (state.token_id) params.token_id = state.token_id;
    const data = await userApi.logs(params);
    state.total = data.total || 0;
    state.logs = append ? state.logs.concat(data.data || []) : data.data || [];
    state.offset = params.offset;
    state.loading = false;
  }

  function logRows() {
    if (!state.logs.length) {
      return html`<tr><td colspan="8" class="table-empty">${t('usage.empty')}</td></tr>`;
    }
    return state.logs.map((row) => html`<tr>
      <td class="muted nowrap">${dateTime(row.created_at)}</td>
      <td class="mono">${row.model || '—'}</td>
      <td class="mono small">${row.token_name || '—'}</td>
      <td class="num">${num(row.total_tokens)}</td>
      <td class="num">${moneyExact(row.cost_usd)}</td>
      <td class="num nowrap">${duration(row.latency_ms)}</td>
      <td>${badge(String(row.status_code ?? '—'), Number(row.status_code) >= 400 ? 'bad' : 'ok')}</td>
      <td class="small muted">${row.error_code ? clientErrorLabel(row.error_code) : '—'}</td>
    </tr>`);
  }

  function draw() {
    const rangeLabels = { all: t('usage.rangeAll'), today: t('usage.rangeToday'), 7: t('usage.range7'), 14: t('usage.range14'), 30: t('usage.range30'), custom: t('usage.rangeCustom') };
    mount(el, html`
      ${pageHead({
        kicker: t('usage.kicker'),
        title: t('usage.title'),
        lede: t('usage.lede'),
        actions: html`<div class="segmented" role="group" aria-label="${t('usage.apply')}">
          ${RANGES.map((range) => html`<button type="button" class="${state.range === range ? 'is-active' : ''}" data-range="${range}" aria-pressed="${state.range === range}">${rangeLabels[range]}</button>`)}
        </div>`
      })}

      ${state.range === 'custom' ? html`<div class="panel mb-18"><div class="panel-body">
        <div class="filter-bar" style="${'margin-bottom:0'}">
          <div class="field"><label for="u-from">${t('usage.from')}</label><input id="u-from" type="date" value="${state.customFrom}" /></div>
          <div class="field"><label for="u-to">${t('usage.to')}</label><input id="u-to" type="date" value="${state.customTo}" /></div>
          <button class="btn btn-primary" type="button" data-apply-custom>${t('usage.apply')}</button>
        </div>
      </div></div>` : ''}

      <section class="panel mb-18">
        <div class="panel-head">
          <div><h3>${t('usage.dailyTitle')}</h3><div class="sub">${t('usage.dailySub')}</div></div>
        </div>
        <div class="panel-body">${filteredDaily().length ? dailyChart(filteredDaily()) : html`<p class="muted">${t('usage.empty')}</p>`}</div>
      </section>

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head"><div><h3>${t('usage.byModelTitle')}</h3><div class="sub">${t('usage.byModelSub')}</div></div></div>
          <div class="panel-body">${rankedBars(stats.by_model, { labelKey: 'model', valueKey: 'cost', emptyText: t('usage.noModelData') })}</div>
        </section>
        <section class="panel">
          <div class="panel-head"><div><h3>${t('usage.byKeyTitle')}</h3><div class="sub">${t('usage.byKeySub')}</div></div></div>
          <div class="panel-body">${rankedBars(stats.by_key, { labelKey: 'token_name', valueKey: 'cost', emptyText: t('usage.noKeyData') })}</div>
        </section>
      </div>

      <section class="panel">
        <div class="panel-head">
          <div><h3>${t('usage.logsTitle')}</h3><div class="sub">${t('usage.logsSub', { total: state.total })}</div></div>
        </div>
        <div class="panel-body">
          <form class="filter-bar" data-logs-filter>
            <div class="field"><label for="uf-model">${t('usage.filterModel')}</label><input id="uf-model" name="model" type="search" value="${state.model}" autocomplete="off" /></div>
            <div class="field narrow"><label for="uf-status">${t('usage.filterStatus')}</label>
              <select id="uf-status" name="status">
                <option value="" ${state.status === '' ? 'selected' : ''}>${t('usage.statusAll')}</option>
                <option value="ok" ${state.status === 'ok' ? 'selected' : ''}>${t('usage.statusOk')}</option>
                <option value="error" ${state.status === 'error' ? 'selected' : ''}>${t('usage.statusError')}</option>
              </select>
            </div>
            <div class="field"><label for="uf-key">${t('usage.filterKey')}</label>
              <select id="uf-key" name="token_id">
                <option value="">${t('plaza.all')}</option>
                ${keys.map((key) => html`<option value="${key.id}" ${String(key.id) === String(state.token_id) ? 'selected' : ''}>${key.name || key.key_prefix}</option>`)}
              </select>
            </div>
            <button class="btn btn-primary" type="submit">${t('usage.apply')}</button>
          </form>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('usage.colTime')}</th><th>${t('usage.colModel')}</th><th>${t('usage.colKey')}</th>
              <th class="num">${t('usage.colTokens')}</th><th class="num">${t('usage.colCost')}</th>
              <th class="num">${t('usage.colLatency')}</th><th>${t('usage.colStatus')}</th><th>${t('usage.colError')}</th>
            </tr></thead>
            <tbody>${logRows()}</tbody>
          </table>
        </div>
        ${state.logs.length < state.total ? html`<div class="pager"><button class="btn" type="button" data-load-more ${state.loading ? 'disabled' : ''}>${t('usage.loadMore')}</button></div>` : ''}
      </section>
    `);
    wire();
  }

  function wire() {
    $$('[data-range]', el).forEach((button) => {
      button.addEventListener('click', async () => {
        state.range = button.getAttribute('data-range');
        await loadLogs({ append: false });
        draw();
      });
    });
    const applyCustom = $('[data-apply-custom]', el);
    if (applyCustom) {
      applyCustom.addEventListener('click', async () => {
        state.customFrom = $('#u-from', el).value;
        state.customTo = $('#u-to', el).value;
        await loadLogs({ append: false });
        draw();
      });
    }
    const filter = $('[data-logs-filter]', el);
    if (filter) {
      filter.addEventListener('submit', async (event) => {
        event.preventDefault();
        state.model = filter.elements.model.value;
        state.status = filter.elements.status.value;
        state.token_id = filter.elements.token_id.value;
        await loadLogs({ append: false });
        draw();
      });
    }
    const more = $('[data-load-more]', el);
    if (more) {
      more.addEventListener('click', async () => {
        more.disabled = true;
        await loadLogs({ append: true });
        draw();
      });
    }
  }

  await loadLogs({ append: false });
  draw();
}
