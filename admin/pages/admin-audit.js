/* BerryUIKI API Operator Console — audit trail. */
import { t } from '../../assets/i18n.js';
import { $, html, raw, mount, loadingBlock, pageHead } from '../../assets/ui.js';
import { num, dateTime } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

export async function render(el, ctx) {
  mount(el, loadingBlock(t('common.loading')));
  const q = ctx.query || {};
  const state = { action: q.action || '', actor: q.actor || '', rows: [], total: 0, loading: false };

  async function loadRows({ append = false } = {}) {
    state.loading = true;
    const params = { limit: 100, offset: append ? state.rows.length : 0 };
    if (state.action.trim()) params.action = state.action.trim();
    if (state.actor.trim()) params.actor = state.actor.trim();
    const data = await adminApi.audit(params);
    state.rows = append ? state.rows.concat(data.data || []) : data.data || [];
    state.total = data.total || state.rows.length;
    state.loading = false;
  }

  function targetText(row) {
    if (row.target_type && row.target_id !== null && row.target_id !== undefined) return `${row.target_type} · ${row.target_id}`;
    if (row.target_type) return row.target_type;
    return '—';
  }

  function detailText(row) {
    if (row.detail === null || row.detail === undefined) return '—';
    try {
      return typeof row.detail === 'string' ? row.detail : JSON.stringify(row.detail);
    } catch (error) {
      return String(row.detail);
    }
  }

  function rows() {
    if (!state.rows.length) return html`<tr><td colspan="6" class="table-empty">${t('adminAudit.empty')}</td></tr>`;
    return state.rows.map((row) => html`<tr>
      <td class="muted nowrap">${dateTime(row.at_ms || row.created_at || row.at)}</td>
      <td class="mono small">${row.actor || '—'}</td>
      <td class="mono small">${row.action || '—'}</td>
      <td class="small">${targetText(row)}</td>
      <td class="mono small" style="${raw('max-width:460px;overflow-wrap:anywhere')}">${detailText(row)}</td>
      <td class="mono small">${row.ip || '—'}</td>
    </tr>`);
  }

  function draw() {
    mount(el, html`
      ${pageHead({ kicker: t('adminAudit.kicker'), title: t('adminAudit.title'), lede: t('adminAudit.lede') })}
      <section class="panel mb-18">
        <div class="panel-body">
          <form class="filter-bar" data-audit-filter style="${raw('margin-bottom:0')}">
            <div class="field"><label for="au-action">${t('adminAudit.filterAction')}</label><input id="au-action" name="action" type="search" value="${state.action}" placeholder="auth.login, settings.update…" autocomplete="off" /></div>
            <div class="field"><label for="au-actor">${t('adminAudit.filterActor')}</label><input id="au-actor" name="actor" type="search" value="${state.actor}" autocomplete="off" /></div>
            <button class="btn btn-primary" type="submit">${t('adminAudit.apply')}</button>
          </form>
        </div>
      </section>
      <section class="panel">
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('adminAudit.colTime')}</th><th>${t('adminAudit.colActor')}</th><th>${t('adminAudit.colAction')}</th>
              <th>${t('adminAudit.colTarget')}</th><th>${t('adminAudit.colDetail')}</th><th>${t('adminAudit.colIp')}</th>
            </tr></thead>
            <tbody>${rows()}</tbody>
          </table>
        </div>
        ${state.rows.length < state.total ? html`<div class="pager"><button class="btn" type="button" data-more ${state.loading ? 'disabled' : ''}>${t('usage.loadMore')}</button></div>` : ''}
      </section>
    `);
    const form = $('[data-audit-filter]', el);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      state.action = form.elements.action.value;
      state.actor = form.elements.actor.value;
      await loadRows();
      draw();
    });
    const more = $('[data-more]', el);
    if (more) {
      more.addEventListener('click', async () => {
        more.disabled = true;
        await loadRows({ append: true });
        draw();
      });
    }
  }

  await loadRows();
  draw();
  void num;
}
