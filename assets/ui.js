/* Shared DOM helpers, templates, dialogs, charts and shell pieces. */
import { t } from './i18n.js';
import { moneyExact, num, dateOnly, compact } from './fmt.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

/* ---- Templates ---------------------------------------------------------- */
export function raw(value) {
  if (isRaw(value)) return value;
  const markup = String(value ?? '');
  return { raw: markup, toString() { return markup; } };
}
export const isRaw = (value) => !!value && typeof value === 'object' && typeof value.raw === 'string';

function renderValue(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (isRaw(value)) return value.raw;
  if (Array.isArray(value)) return value.map(renderValue).join('');
  return esc(value);
}

/** Tagged template: every interpolated value is escaped unless wrapped in raw(). */
export function html(strings, ...values) {
  let out = '';
  for (let i = 0; i < strings.length; i += 1) {
    out += strings[i];
    if (i < values.length) out += renderValue(values[i]);
  }
  return raw(out);
}

export function toMarkup(value) {
  if (value === null || value === undefined) return '';
  return isRaw(value) ? value.raw : String(value);
}

export function mount(el, content) {
  if (!el) return el;
  el.innerHTML = toMarkup(content);
  return el;
}

export function loadingBlock(text) {
  return html`<div class="state-block"><span class="spinner" aria-hidden="true"></span><span>${text}</span></div>`;
}

export function errorBlock(message) {
  return html`<div class="state-block state-bad">${message}</div>`;
}

/* ---- Toasts ------------------------------------------------------------- */
function toastHost() {
  let host = document.getElementById('toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    host.className = 'toast-host';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  return host;
}

export function toast(message, tone = 'ok') {
  const item = document.createElement('div');
  item.className = 'toast toast-' + tone;
  item.textContent = String(message);
  toastHost().appendChild(item);
  window.setTimeout(() => {
    item.classList.add('is-leaving');
    window.setTimeout(() => item.remove(), 260);
  }, 3600);
}

export function toastError(error) {
  const message = error && error.message ? error.message : t('common.error');
  toast(message, 'bad');
}

/* ---- Dialogs ------------------------------------------------------------ */
function closeOnBackdrop(dialog, close) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
}

export function openModal({ title, body = '', footer = '', wide = false, onOpen } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal' + (wide ? ' modal-wide' : '');
  dialog.innerHTML =
    '<div class="modal-head"><h3>' + esc(title) + '</h3>' +
    '<button class="modal-close" type="button" aria-label="' + esc(t('common.close')) + '">×</button></div>' +
    '<div class="modal-body">' + toMarkup(body) + '</div>' +
    (footer ? '<div class="modal-foot">' + toMarkup(footer) + '</div>' : '');
  document.body.appendChild(dialog);
  function close() {
    if (dialog.open) dialog.close();
  }
  dialog.querySelector('.modal-close').addEventListener('click', close);
  closeOnBackdrop(dialog, close);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
  if (onOpen) onOpen(dialog);
  return dialog;
}

export function confirmDialog({ title, message, confirmLabel = t('common.confirm'), danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const dialog = openModal({
      title,
      body: html`<p class="modal-text">${message}</p>`,
      footer: html`<button class="btn" type="button" data-cancel>${t('common.cancel')}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm>${confirmLabel}</button>`
    });
    function finish(value) {
      if (settled) return;
      settled = true;
      resolve(value);
      if (dialog.open) dialog.close();
    }
    dialog.querySelector('[data-cancel]').addEventListener('click', () => finish(false));
    dialog.querySelector('[data-confirm]').addEventListener('click', () => finish(true));
    dialog.addEventListener('close', () => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    });
  });
}

/* ---- Small pieces ------------------------------------------------------- */
export function badge(text, tone = 'muted') {
  return html`<span class="badge badge-${tone}">${text}</span>`;
}

export function statusBadge(status) {
  const tone = status === 'active' || status === 'credited' || status === 'ok' ? 'ok' : status === 'pending' ? 'warn' : status === 'disabled' || status === 'failed' || status === 'error' ? 'bad' : 'muted';
  return badge(status || '—', tone);
}

export function notice(message, tone = 'info') {
  return html`<div class="notice notice-${tone}">${message}</div>`;
}

export function pageHead({ kicker, title, lede, actions }) {
  // `actions` accepts a node, an array of nodes or a plain string (the admin
  // pages pass an html`` fragment, which is an object without .length).
  let actionHtml = '';
  if (Array.isArray(actions)) actionHtml = actions.length ? html`<div class="page-actions">${actions}</div>` : '';
  else if (isRaw(actions) || typeof actions === 'string') actionHtml = actions ? html`<div class="page-actions">${actions}</div>` : '';
  return html`<header class="page-head">
    <div class="page-head-copy">
      ${kicker ? html`<p class="kicker">${kicker}</p>` : ''}
      <h1>${title}</h1>
      ${lede ? html`<p class="page-lede">${lede}</p>` : ''}
    </div>
    ${actionHtml}
  </header>`;
}

export function field({ label, input, hint, id }) {
  return html`<div class="field">
    ${label ? html`<label${id ? raw(` for="${esc(id)}"`) : ''}>${label}</label>` : ''}
    ${input}
    ${hint ? html`<span class="hint">${hint}</span>` : ''}
  </div>`;
}

/** Copy text to the clipboard; returns true on success. */
export async function copyText(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (error) {
    /* fall through to the textarea method */
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (error) {
    return false;
  }
}

/** Wire every [data-copy="<id>"] or [data-copy-text] button in a subtree. */
export function wireCopy(root = document) {
  $$('[data-copy], [data-copy-text]', root).forEach((button) => {
    if (button.dataset.berryCopyWired) return;
    button.dataset.berryCopyWired = '1';
    button.addEventListener('click', async () => {
      const sourceId = button.getAttribute('data-copy');
      const text = sourceId ? (document.getElementById(sourceId)?.textContent || '') : button.getAttribute('data-copy-text') || '';
      const ok = await copyText(text);
      const original = button.dataset.label || button.textContent;
      button.dataset.label = original;
      button.textContent = ok ? t('common.copied') : t('common.copyFailed');
      button.classList.toggle('is-copied', ok);
      window.setTimeout(() => {
        button.textContent = original;
        button.classList.remove('is-copied');
      }, 1600);
    });
  });
}

/* ---- Routing ------------------------------------------------------------ */
export function parseRoute(hash = location.hash.replace(/^#/, '')) {
  const clean = hash || '/';
  const [pathPart, queryPart = ''] = clean.split('?');
  const query = {};
  new URLSearchParams(queryPart).forEach((value, key) => {
    query[key] = value;
  });
  return { path: pathPart || '/', query };
}

export function navigate(hashPath) {
  if (location.hash === '#' + hashPath) return;
  location.hash = hashPath;
}

/* ---- Sidebar ------------------------------------------------------------ */
export function sidebar({ brandHref = '/', brandTag = '', brandName = 'BerryUIKI API', groups = [], footer = '' }) {
  const nav = groups
    .map(
      (group) => html`<div class="side-group">
        <p class="side-label">${group.label}</p>
        ${group.links.map((link) => html`<a class="side-link" data-href="${link.href}" href="#${link.href}">${link.text}</a>`)}
      </div>`
    )
    .join('');
  return html`<aside class="sidebar" id="sidebar">
    <a class="side-brand" href="${brandHref}">
      <img src="/assets/brand/favicon.svg" alt="" width="28" height="28" />
      <span class="side-brand-name">${brandName}</span>
      ${brandTag ? html`<span class="side-brand-tag">${brandTag}</span>` : ''}
    </a>
    <nav class="side-nav" aria-label="Main">${raw(nav)}</nav>
    <div class="side-foot">${footer}</div>
  </aside>`;
}

/** Mark the link matching the current hash route. Admin routes keep an /admin prefix. */
export function markActiveSidebar(root, path) {
  $$('.side-link', root).forEach((link) => {
    const href = link.getAttribute('data-href') || '';
    const exact = href === '/' || href === '/admin';
    const active = exact ? path === href : path === href || path.startsWith(href + '/');
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

/* ---- Charts ------------------------------------------------------------- */
function chartRows(daily) {
  // Fill a dense run of days ending today when rows only cover active days.
  const map = new Map((daily || []).map((row) => [row.day, row]));
  const rows = daily && daily.length ? daily.slice(-14) : [];
  return rows.length ? rows : Array.from({ length: 14 }, (_, i) => ({ day: '', requests: 0, cost: 0, errors: 0, tokens: 0, _empty: true, _i: i }));
}

export function dailyChart(daily) {
  const rows = chartRows(daily);
  const maxCost = Math.max(0.000001, ...rows.map((row) => Number(row.cost) || 0));
  const maxReq = Math.max(1, ...rows.map((row) => Number(row.requests) || 0));
  const W = 640;
  const H = 180;
  const padX = 8;
  const padTop = 14;
  const padBottom = 28;
  const innerW = W - padX * 2;
  const innerH = H - padTop - padBottom;
  const step = innerW / rows.length;
  const barW = Math.max(4, step * 0.46);
  const points = [];
  const bars = rows
    .map((row, index) => {
      const cost = Number(row.cost) || 0;
      const requests = Number(row.requests) || 0;
      const h = Math.max(cost > 0 ? 2 : 0, (cost / maxCost) * innerH);
      const x = padX + index * step + (step - barW) / 2;
      const y = padTop + innerH - h;
      const py = padTop + innerH - (requests / maxReq) * innerH;
      points.push(`${(padX + index * step + step / 2).toFixed(1)},${py.toFixed(1)}`);
      const label = row.day || '';
      const tip = `${label} · ${moneyExact(cost)} · ${num(requests)} req`;
      return `<g class="chart-bar" data-day="${esc(row.day || '')}" data-cost="${cost}" data-requests="${requests}">
        <rect x="${x.toFixed(1)}" y="${padTop}" width="${barW.toFixed(1)}" height="${innerH}" class="chart-hit"/>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" class="chart-fill" rx="1"/>
        <title>${esc(tip)}</title></g>`;
    })
    .join('');
  const labels = rows
    .map((row, index) => {
      if (!row.day) return '';
      if (index % Math.ceil(rows.length / 7) !== 0 && index !== rows.length - 1) return '';
      const x = padX + index * step + step / 2;
      return `<text x="${x.toFixed(1)}" y="${H - 8}" class="chart-label" text-anchor="middle">${esc(row.day.slice(5))}</text>`;
    })
    .join('');
  const line = points.length > 1 ? `<polyline points="${points.join(' ')}" class="chart-line" fill="none"/>` : '';
  const totalCost = rows.reduce((sum, row) => sum + (Number(row.cost) || 0), 0);
  const totalReq = rows.reduce((sum, row) => sum + (Number(row.requests) || 0), 0);
  return html`<div class="chart-wrap">
    <div class="chart-readout"><span>${t('overview.cost')}: <strong>${moneyExact(totalCost)}</strong></span><span>${t('overview.requests')}: <strong>${num(totalReq)}</strong></span></div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('overview.cost')} ${moneyExact(totalCost)}, ${t('overview.requests')} ${num(totalReq)}" preserveAspectRatio="none">${raw(bars + line + labels)}</svg>
  </div>`;
}

export function rankedBars(rows, { labelKey = 'model', valueKey = 'cost', emptyText = '' } = {}) {
  const list = (rows || []).slice(0, 10);
  if (!list.length) return html`<p class="muted">${emptyText || t('common.noData')}</p>`;
  const max = Math.max(0.000001, ...list.map((row) => Number(row[valueKey]) || 0));
  return html`<ul class="ranked">
    ${list.map((row) => {
      const value = Number(row[valueKey]) || 0;
      return html`<li class="ranked-row">
        <span class="ranked-label" title="${row[labelKey]}">${row[labelKey]}</span>
        <span class="ranked-track"><span class="ranked-fill" style="width:${Math.max(2, (value / max) * 100).toFixed(1)}%"></span></span>
        <span class="ranked-value">${moneyExact(value)}${row.requests !== undefined ? html`<span class="ranked-sub"> · ${compact(row.requests)} req</span>` : ''}</span>
      </li>`;
    })}
  </ul>`;
}

export function todayKey() {
  return dateOnly(Date.now());
}
