/* Shared model plaza: vendor classification, conservative capability tags
   inferred from model ids, live price rendering and the detail dialog.
   The gateway's /api/public/models is the single source of truth for which
   models exist and what they cost. Descriptions/tags are client-side hints
   only and never affect billing. */
import { t, currentLang } from './i18n.js';
import { price, moneyExact } from './fmt.js';
import { esc, html, raw, mount, openModal, copyText, toast } from './ui.js';

const VENDORS = [
  { id: 'openai', label: 'OpenAI', color: '#74E0B8', match: /^(gpt-|o[1-9](?:\b|-)|chatgpt|codex|davinci|babbage|text-|tts-|whisper|dall-e)/i },
  { id: 'anthropic', label: 'Anthropic', color: '#FFB08A', match: /^claude/i },
  { id: 'google', label: 'Google', color: '#7FA8FF', match: /^(gemini|gemma|palm|imagen|veo)/i },
  { id: 'deepseek', label: 'DeepSeek', color: '#8B9BFF', match: /^deepseek/i },
  { id: 'qwen', label: 'Qwen', color: '#C796FF', match: /^(qwen|qwq|qvq)/i },
  { id: 'zhipu', label: 'Zhipu', color: '#6FD0FF', match: /^(glm|chatglm|codegeex)/i },
  { id: 'moonshot', label: 'Moonshot', color: '#FF8AC8', match: /^(kimi|moonshot)/i },
  { id: 'meta', label: 'Meta', color: '#79C6FF', match: /^(llama|meta-)/i },
  { id: 'mistral', label: 'Mistral', color: '#FFC46B', match: /^(mistral|mixtral|codestral|magistral|pixtral|devstral|ministral)/i },
  { id: 'xai', label: 'xAI', color: '#B9C2D6', match: /^(grok|xai)/i },
  { id: 'minimax', label: 'MiniMax', color: '#FF9C7A', match: /^(minimax|abab)/i },
  { id: 'other', label: '', color: '#8A94AC', match: /.*/ }
];

const TAGS = [
  { id: 'reasoning', match: /(^o[1-9](?:\b|-)|reasoner|reasoning|thinking|-r1(?:\b|-)|deepseek-r|qwq)/i },
  { id: 'vision', match: /(vision|-vl(?:\b|-)|vl-|qvq|pixtral)/i },
  { id: 'coding', match: /(coder|codex|devstral|codestral|code-|codegeex)/i },
  { id: 'longContext', match: /(^|\D)(128k|200k|256k|512k|1m|2m|4m)(\D|$)/i },
  { id: 'fast', match: /(flash|mini|haiku|nano|lite|turbo|instant|air|small|fast)/i },
  { id: 'lightweight', match: /(nano|lite|tiny|mini|haiku|flash|small)/i }
];

export function vendorOf(id) {
  const value = String(id || '');
  for (const vendor of VENDORS) {
    if (vendor.id !== 'other' && vendor.match.test(value)) return vendor;
  }
  return VENDORS[VENDORS.length - 1];
}

export function vendorLabel(vendor) {
  return vendor.id === 'other' ? t('plaza.vendorOther') : vendor.label;
}

export function tagsOf(id) {
  const value = String(id || '');
  const tags = [];
  for (const tag of TAGS) {
    if (tag.match.test(value)) tags.push(tag.id);
  }
  return tags;
}

export function contextOf(id) {
  const match = /(?:^|[^a-z0-9])(\d+(?:\.\d+)?[km])(?:[^a-z0-9]|$)/i.exec(String(id || ''));
  return match ? match[1].toUpperCase() : '';
}

function dayNames() {
  const zh = currentLang() === 'zh';
  return zh ? ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
}

function daysLabel(days) {
  const names = dayNames();
  const list = (days || []).map((d) => names[Number(d) - 1]).filter(Boolean);
  return list.join(currentLang() === 'zh' ? '、' : ', ');
}

export function priceCells(entry, { peak = true } = {}) {
  if (!entry || entry.pricing_available === false) {
    return html`<p class="price-missing">${t('plaza.notPublished')}</p>`;
  }
  const rates = peak
    ? entry
    : entry.off_peak;
  const input = rates ? rates.input_price_usd_per_mtok : null;
  const output = rates ? rates.output_price_usd_per_mtok : null;
  const cached = rates ? rates.cached_price_usd_per_mtok : null;
  const cacheWrite = rates ? rates.cache_write_price_usd_per_mtok : null;
  const cell = (label, value) => html`<div class="price-cell">
    <span class="price-label">${label}</span>
    <span class="price-value">${value === null || value === undefined ? '—' : price(value)}</span>
  </div>`;
  if (input === null && output === null && cached === null && cacheWrite === null) {
    return html`<p class="price-missing">${t('plaza.notPublished')}</p>`;
  }
  return html`<div class="price-grid">
    ${cell(t('plaza.input'), input)}
    ${cell(t('plaza.output'), output)}
    ${cached !== null && cached !== undefined ? cell(t('plaza.cached'), cached) : ''}
    ${cacheWrite !== null && cacheWrite !== undefined ? cell(t('plaza.cacheWrite'), cacheWrite) : ''}
  </div>`;
}

function scheduleRows(entry) {
  const schedule = entry && entry.schedule;
  if (!schedule || !entry.off_peak) return null;
  const windows = (schedule.peak || []).map((window) => `${daysLabel(window.days)} ${window.start}–${window.end}`);
  return {
    windows,
    timezone: schedule.timezone || 'UTC',
    holidays: schedule.holidays || [],
    rule: schedule.peak_rule || ''
  };
}

export function modelDetailBody(entry) {
  const vendor = vendorOf(entry.id);
  const tags = tagsOf(entry.id);
  const context = contextOf(entry.id);
  const schedule = scheduleRows(entry);
  const tagChips = tags.length
    ? html`<div class="model-tags">${tags.map((tag) => html`<span class="tag">${t('plaza.tag.' + tag)}</span>`)}</div>`
    : '';
  let prices;
  if (schedule) {
    prices = html`
      <div class="detail-block">
        <h4>${t('plaza.peak')} · ${t('plaza.timeWindowed')}</h4>
        ${priceCells(entry, { peak: true })}
      </div>
      <div class="detail-block">
        <h4>${t('plaza.offPeak')}</h4>
        ${priceCells(entry, { peak: false })}
      </div>
      <dl class="detail-kv">
        <dt>${t('plaza.peakWindows')}</dt>
        <dd>${schedule.windows.length ? schedule.windows.join(' · ') : '—'} <span class="muted">(${schedule.timezone})</span></dd>
        ${schedule.holidays.length ? html`<dt>${currentLang() === 'zh' ? '节假日' : 'Holidays'}</dt><dd>${schedule.holidays.join(', ')}</dd>` : ''}
        <dt>${t('plaza.timezone')}</dt><dd>${schedule.timezone}</dd>
      </dl>
      ${schedule.rule ? html`<p class="detail-note">${schedule.rule}</p>` : html`<p class="detail-note">${t('plaza.offPeakRule')}</p>`}
      <p class="detail-note">${t('plaza.apiNote')}</p>
    `;
  } else {
    prices = html`<div class="detail-block">${priceCells(entry)}</div><p class="detail-note">${t('plaza.apiNote')}</p>`;
  }
  return html`
    <div class="model-detail">
      <div class="model-detail-head">
        <span class="vendor-tile" style="${raw(`--tile:${vendor.color}`)}">${vendorLabel(vendor).slice(0, 2).toUpperCase()}</span>
        <div>
          <p class="model-detail-vendor">${vendorLabel(vendor)}</p>
          <p class="model-detail-id mono">${entry.id}</p>
        </div>
      </div>
      ${tagChips}
      <dl class="detail-kv">
        <dt>${t('plaza.modelId')}</dt><dd class="mono">${entry.id}</dd>
        ${context ? html`<dt>${t('plaza.context')}</dt><dd>${context}</dd>` : ''}
        ${tags.length ? html`<dt>${t('plaza.capabilities')}</dt><dd>${tags.map((tag) => t('plaza.tag.' + tag)).join(currentLang() === 'zh' ? '、' : ', ')}</dd>` : ''}
      </dl>
      ${prices}
      <div class="detail-actions">
        <button class="btn btn-sm" type="button" data-copy-id="${esc(entry.id)}">${t('plaza.copyId')}</button>
      </div>
    </div>`;
}

export function openModelDetail(entry) {
  const dialog = openModal({
    title: entry.id,
    body: modelDetailBody(entry),
    wide: true,
    onOpen(dialogEl) {
      dialogEl.querySelectorAll('[data-copy-id]').forEach((button) => {
        button.addEventListener('click', async () => {
          const ok = await copyText(button.getAttribute('data-copy-id'));
          toast(ok ? t('common.copied') : t('common.copyFailed'), ok ? 'ok' : 'bad');
        });
      });
    }
  });
  return dialog;
}

function filterModels(models, filters) {
  const query = (filters.query || '').trim().toLowerCase();
  return models.filter((entry) => {
    const vendor = vendorOf(entry.id);
    if (filters.vendor !== 'all' && vendor.id !== filters.vendor) return false;
    if (filters.tag !== 'all' && !tagsOf(entry.id).includes(filters.tag)) return false;
    if (query && !String(entry.id).toLowerCase().includes(query)) return false;
    return true;
  });
}

function renderCard(entry) {
  const vendor = vendorOf(entry.id);
  const tags = tagsOf(entry.id);
  const context = contextOf(entry.id);
  const schedule = scheduleRows(entry);
  const hasPrice = entry.pricing_available !== false;
  const peakCells = priceCells(entry, { peak: true });
  const offPeakCells = schedule ? priceCells(entry, { peak: false }) : null;
  return html`<article class="model-card" data-model="${esc(entry.id)}">
    <header class="model-card-head">
      <span class="vendor-tile" style="${raw(`--tile:${vendor.color}`)}">${vendorLabel(vendor).slice(0, 2).toUpperCase()}</span>
      <div class="model-card-title">
        <h4 class="model-name mono" title="${entry.id}">${entry.id}</h4>
        <p class="model-vendor">${vendorLabel(vendor)}${context ? html` <span class="dot">·</span> ${context}` : ''}</p>
      </div>
    </header>
    ${tags.length ? html`<div class="model-tags">${tags.map((tag) => html`<span class="tag">${t('plaza.tag.' + tag)}</span>`)}</div>` : ''}
    <div class="model-price-block">
      ${schedule && hasPrice ? html`<p class="price-caption">${t('plaza.peak')}</p>` : ''}
      ${peakCells}
      ${schedule && offPeakCells ? html`<p class="price-caption">${t('plaza.offPeak')}</p>${offPeakCells}` : ''}
    </div>
    <footer class="model-card-foot">
      <span class="price-unit">${t('plaza.perMtok')}</span>
      <button class="btn btn-sm btn-quiet" type="button" data-model-detail="${esc(entry.id)}">${t('plaza.details')} →</button>
    </footer>
  </article>`;
}

/**
 * Mount a full plaza (search, vendor and capability chips, grouped cards, detail dialog)
 * into `host`. Returns a small controller: setLoading(), setModels(list), setStatus(state).
 */
export function mountModelPlaza(host, { emptyText = t('plaza.empty'), unavailableText = t('plaza.unavailable'), loadingText = t('plaza.loading') } = {}) {
  const state = { models: [], query: '', vendor: 'all', tag: 'all', mode: 'loading' };

  function knownVendors() {
    const seen = new Map();
    for (const entry of state.models) {
      const vendor = vendorOf(entry.id);
      if (!seen.has(vendor.id)) seen.set(vendor.id, vendor);
    }
    return VENDORS.filter((vendor) => vendor.id !== 'other' && seen.has(vendor.id)).concat(seen.has('other') ? [VENDORS[VENDORS.length - 1]] : []);
  }

  function knownTags() {
    const set = new Set();
    for (const entry of state.models) tagsOf(entry.id).forEach((tag) => set.add(tag));
    return TAGS.filter((tag) => set.has(tag.id));
  }

  function renderChips() {
    const vendorHost = host.querySelector('[data-role="vendors"]');
    const tagHost = host.querySelector('[data-role="tags"]');
    if (vendorHost) {
      const vendors = knownVendors();
      vendorHost.innerHTML =
        `<button type="button" class="chip ${state.vendor === 'all' ? 'is-active' : ''}" data-vendor="all">${esc(t('plaza.all'))}</button>` +
        vendors.map((vendor) => `<button type="button" class="chip ${state.vendor === vendor.id ? 'is-active' : ''}" data-vendor="${vendor.id}">${esc(vendorLabel(vendor))}</button>`).join('');
    }
    if (tagHost) {
      const tags = knownTags();
      tagHost.innerHTML =
        `<button type="button" class="chip ${state.tag === 'all' ? 'is-active' : ''}" data-tag="all">${esc(t('plaza.all'))}</button>` +
        tags.map((tag) => `<button type="button" class="chip ${state.tag === tag.id ? 'is-active' : ''}" data-tag="${tag.id}">${esc(t('plaza.tag.' + tag.id))}</button>`).join('');
    }
  }

  function renderResults() {
    const countHost = host.querySelector('[data-role="count"]');
    const groupsHost = host.querySelector('[data-role="groups"]');
    if (!groupsHost) return;
    if (state.mode === 'loading') {
      countHost.textContent = '';
      groupsHost.innerHTML = `<div class="state-block"><span class="spinner" aria-hidden="true"></span><span>${esc(loadingText)}</span></div>`;
      return;
    }
    if (state.mode === 'unavailable') {
      countHost.textContent = '';
      groupsHost.innerHTML = `<div class="state-block state-bad">${esc(unavailableText)}</div>`;
      return;
    }
    if (state.mode === 'empty' || !state.models.length) {
      countHost.textContent = '';
      groupsHost.innerHTML = `<div class="state-block">${esc(emptyText)}</div>`;
      return;
    }
    const filtered = filterModels(state.models, state);
    if (countHost) countHost.textContent = t('plaza.results', { n: filtered.length });
    if (!filtered.length) {
      groupsHost.innerHTML = `<div class="state-block">${esc(t('plaza.noMatch'))}</div>`;
      return;
    }
    const grouped = new Map();
    for (const entry of filtered) {
      const vendor = vendorOf(entry.id);
      if (!grouped.has(vendor.id)) grouped.set(vendor.id, { vendor, entries: [] });
      grouped.get(vendor.id).entries.push(entry);
    }
    const order = VENDORS.map((vendor) => vendor.id).filter((id) => grouped.has(id));
    groupsHost.innerHTML = order
      .map((id) => {
        const group = grouped.get(id);
        return `<section class="plaza-group" data-vendor-group="${id}">
          <h3 class="plaza-group-title"><span class="vendor-tile vendor-tile-sm" style="--tile:${group.vendor.color}">${esc(vendorLabel(group.vendor).slice(0, 2).toUpperCase())}</span>${esc(vendorLabel(group.vendor))}<span class="plaza-group-count">${group.entries.length}</span></h3>
          <div class="model-grid">${group.entries.map((entry) => renderCard(entry).raw).join('')}</div>
        </section>`;
      })
      .join('');
  }

  function wire() {
    host.addEventListener('input', (event) => {
      const input = event.target.closest('[data-role="search"]');
      if (!input) return;
      state.query = input.value;
      renderResults();
    });
    host.addEventListener('click', (event) => {
      const vendorButton = event.target.closest('[data-vendor]');
      if (vendorButton) {
        state.vendor = vendorButton.getAttribute('data-vendor') || 'all';
        renderChips();
        renderResults();
        return;
      }
      const tagButton = event.target.closest('[data-tag]');
      if (tagButton) {
        state.tag = tagButton.getAttribute('data-tag') || 'all';
        renderChips();
        renderResults();
        return;
      }
      const detailButton = event.target.closest('[data-model-detail]');
      if (detailButton) {
        const entry = state.models.find((model) => model.id === detailButton.getAttribute('data-model-detail'));
        if (entry) openModelDetail(entry);
      }
    });
  }

  function renderShell() {
    mount(
      host,
      html`<div class="plaza">
        <div class="plaza-controls">
          <div class="plaza-search-box">
            <svg class="plaza-search-icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L18 18"/></svg>
            <input data-role="search" type="search" placeholder="${t('plaza.search')}" aria-label="${t('plaza.search')}" autocomplete="off" spellcheck="false" />
          </div>
          <div class="plaza-filters">
            <div class="filter-row"><span class="filter-label">${t('plaza.vendor')}</span><div class="plaza-chips" data-role="vendors" role="group" aria-label="${t('plaza.vendor')}"></div></div>
            <div class="filter-row"><span class="filter-label">${t('plaza.capability')}</span><div class="plaza-chips" data-role="tags" role="group" aria-label="${t('plaza.capability')}"></div></div>
          </div>
          <div class="plaza-meta"><p class="plaza-caption">${t('plaza.caption')}</p><span class="plaza-count" data-role="count"></span></div>
        </div>
        <div class="plaza-groups" data-role="groups"></div>
      </div>`
    );
  }

  renderShell();
  wire();
  renderResults();

  return {
    setLoading() {
      state.mode = 'loading';
      renderResults();
    },
    setModels(models) {
      state.models = Array.isArray(models) ? models : [];
      state.mode = state.models.length ? 'ready' : 'empty';
      renderChips();
      renderResults();
    },
    setUnavailable() {
      state.mode = 'unavailable';
      renderChips();
      renderResults();
    }
  };
}

/* Small fallback sample used only when someone opens the static HTML
   directly without the dev mock server: no fake data is invented. */
export const PLAZA_EMPTY = [];
