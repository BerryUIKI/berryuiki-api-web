/* BerryUIKI API Operator Console — full request log and purge. */
import { t } from '../../assets/i18n.js';
import { $, html, raw, mount, loadingBlock, pageHead, badge, toast, toastError, confirmDialog } from '../../assets/ui.js';
import { moneyExact, num, dateTime, duration, fromLocalInput } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

export async function render(el, ctx) {
  mount(el, loadingBlock(t('common.loading')));
  const q = ctx.query || {};
  const state = {
    model: q.model || '',
    status: ['ok', 'error'].includes(q.status) ? q.status : '',
    user_id: q.user_id || '',
    token_id: q.token_id || '',
    channel_id: q.channel_id || '',
    logs: [],
    total: 0,
    offset: 0,
    loading: false
  };

  async function loadLogs({ append = false } = {}) {
    state.loading = true;
    const params = { limit: 100, offset: append ? state.logs.length : 0 };
    for (const key of ['model', 'status', 'user_id', 'token_id', 'channel_id']) {
      if (String(state[key]).trim()) params[key] = String(state[key]).trim();
    }
    const data = await adminApi.logs(params);
    state.total = data.total || 0;
    state.logs = append ? state.logs.concat(data.data || []) : data.data || [];
    state.offset = params.offset;
    state.loading = false;
  }

  function rows() {
    if (!state.logs.length) return html`<tr><td colspan="12" class="table-empty">${t('adminLogs.empty')}</td></tr>`;
    return state.logs.map((row) => html`<tr>
      <td class="muted nowrap">${dateTime(row.created_at)}</td>
      <td class="mono small">${row.request_id || '—'}</td>
      <td class="num">${row.user_id ?? '—'}</td>
      <td class="mono small">${row.token_name || (row.token_id ? '#' + row.token_id : '—')}</td>
      <td class="small">${row.channel_name || (row.channel_id ? '#' + row.channel_id : '—')}</td>
      <td class="mono small">${row.model || '—'}${row.upstream_model && row.upstream_model !== row.model ? html`<div class="muted">→ ${row.upstream_model}</div>` : ''}</td>
      <td class="num">${row.total_tokens ?? ((row.prompt_tokens || 0) + (row.completion_tokens || 0))}</td>
      <td class="num">${moneyExact(row.cost_usd)}</td>
      <td class="num nowrap">${duration(row.latency_ms)}${row.ttft_ms !== null && row.ttft_ms !== undefined ? html`<div class="muted small">TTFT ${duration(row.ttft_ms)}</div>` : ''}</td>
      <td>${badge(String(row.status_code ?? '—'), Number(row.status_code) >= 400 ? 'bad' : 'ok')}</td>
      <td class="small muted">${row.error || '—'}</td>
      <td class="mono small">${row.client_ip || '—'}</td>
    </tr>`);
  }

  function draw() {
    mount(el, html`
      ${pageHead({ kicker: t('adminLogs.kicker'), title: t('adminLogs.title'), lede: t('adminLogs.lede') })}

      <section class="panel mb-18">
        <div class="panel-body">
          <form class="filter-bar" data-log-filter style="${raw('margin-bottom:0')}">
            <div class="field"><label for="lg-model">${t('adminLogs.filterModel')}</label><input id="lg-model" name="model" type="search" value="${state.model}" autocomplete="off" /></div>
            <div class="field narrow"><label for="lg-status">${t('adminLogs.filterStatus')}</label>
              <select id="lg-status" name="status">
                <option value="" ${state.status === '' ? 'selected' : ''}>${t('usage.statusAll')}</option>
                <option value="ok" ${state.status === 'ok' ? 'selected' : ''}>${t('usage.statusOk')}</option>
                <option value="error" ${state.status === 'error' ? 'selected' : ''}>${t('usage.statusError')}</option>
              </select>
            </div>
            <div class="field narrow"><label for="lg-user">${t('adminLogs.filterUser')}</label><input id="lg-user" name="user_id" type="number" min="1" step="1" value="${state.user_id}" /></div>
            <div class="field narrow"><label for="lg-key">${t('adminLogs.filterKey')}</label><input id="lg-key" name="token_id" type="number" min="1" step="1" value="${state.token_id}" /></div>
            <div class="field narrow"><label for="lg-channel">${t('adminLogs.filterChannel')}</label><input id="lg-channel" name="channel_id" type="number" min="1" step="1" value="${state.channel_id}" /></div>
            <button class="btn btn-primary" type="submit">${t('adminLogs.apply')}</button>
            <button class="btn btn-ghost" type="button" data-reset>${t('adminLogs.reset')}</button>
          </form>
        </div>
      </section>

      <section class="panel mb-18">
        <div class="panel-head"><div><h3>${t('adminLogs.title')}</h3><div class="sub">${t('adminLogs.total', { total: num(state.total) })}</div></div></div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('adminLogs.colTime')}</th><th>${t('adminLogs.colRequest')}</th><th class="num">${t('adminLogs.colUser')}</th><th>${t('adminLogs.colKey')}</th>
              <th>${t('adminLogs.colChannel')}</th><th>${t('adminLogs.colModel')}</th><th class="num">${t('adminLogs.colTokens')}</th>
              <th class="num">${t('adminLogs.colCost')}</th><th class="num">${t('adminLogs.colLatency')}</th><th>${t('adminLogs.colStatus')}</th>
              <th>${t('adminLogs.colError')}</th><th>${t('adminLogs.colIp')}</th>
            </tr></thead>
            <tbody>${rows()}</tbody>
          </table>
        </div>
        ${state.logs.length < state.total ? html`<div class="pager"><button class="btn" type="button" data-more ${state.loading ? 'disabled' : ''}>${t('usage.loadMore')}</button></div>` : ''}
      </section>

      <section class="panel">
        <div class="panel-head"><div><h3>${t('adminLogs.purge')}</h3></div></div>
        <div class="panel-body">
          <div class="filter-bar" style="${raw('margin-bottom:0')}">
            <button class="btn btn-danger" type="button" data-purge-all>${t('adminLogs.purgeAll')}</button>
            <div class="field narrow"><label for="lg-before">${t('adminLogs.purgeBefore')}</label><input id="lg-before" type="datetime-local" /></div>
            <button class="btn" type="button" data-purge-before>${t('adminLogs.purge')}</button>
          </div>
        </div>
      </section>
    `);
    wire();
  }

  function wire() {
    const form = $('[data-log-filter]', el);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      for (const key of ['model', 'status', 'user_id', 'token_id', 'channel_id']) {
        state[key] = form.elements[key] ? form.elements[key].value : '';
      }
      await loadLogs();
      draw();
    });
    $('[data-reset]', el).addEventListener('click', async () => {
      for (const key of ['model', 'status', 'user_id', 'token_id', 'channel_id']) state[key] = '';
      await loadLogs();
      draw();
    });
    const more = $('[data-more]', el);
    if (more) {
      more.addEventListener('click', async () => {
        more.disabled = true;
        await loadLogs({ append: true });
        draw();
      });
    }
    $('[data-purge-all]', el).addEventListener('click', async () => {
      const ok = await confirmDialog({ title: t('adminLogs.purgeTitle'), message: t('adminLogs.purgeAllText'), confirmLabel: t('adminLogs.purgeAll'), danger: true });
      if (!ok) return;
      try {
        await adminApi.purgeLogs();
        toast(t('adminLogs.purged'), 'ok');
        await loadLogs();
        draw();
      } catch (err) { toastError(err); }
    });
    $('[data-purge-before]', el).addEventListener('click', async () => {
      const before = fromLocalInput($('#lg-before', el).value);
      if (!before) return;
      const ok = await confirmDialog({ title: t('adminLogs.purgeTitle'), message: t('adminLogs.purgeBeforeText'), confirmLabel: t('adminLogs.purge'), danger: true });
      if (!ok) return;
      try {
        await adminApi.purgeLogs(before);
        toast(t('adminLogs.purged'), 'ok');
        await loadLogs();
        draw();
      } catch (err) { toastError(err); }
    });
  }

  await loadLogs();
  draw();
}
