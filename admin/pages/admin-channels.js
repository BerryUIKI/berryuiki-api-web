/* BerryUIKI API Operator Console — upstream channels and channel keys. */
import { t } from '../../assets/i18n.js';
import {
  $, html, raw, mount, loadingBlock, pageHead, badge, toast, toastError, openModal, confirmDialog
} from '../../assets/ui.js';
import { when } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

function statusBadge(status) {
  return badge(status === 'disabled' ? t('common.disabled') : t('common.active'), status === 'disabled' ? 'muted' : 'ok');
}

export async function render(el) {
  mount(el, loadingBlock(t('common.loading')));
  let channels = [];

  async function load() {
    const data = await adminApi.channels();
    channels = (data && data.data) || [];
  }

  function rows() {
    if (!channels.length) return html`<tr><td colspan="9" class="table-empty">${t('adminChannels.empty')}</td></tr>`;
    return channels.map((channel) => html`<tr>
      <td>
        <div class="strong">${channel.name}</div>
        ${channel.notes ? html`<div class="muted small">${channel.notes}</div>` : ''}
      </td>
      <td>${badge(channel.type || 'openai', 'info')}</td>
      <td class="mono small" style="${raw('max-width:230px;overflow-wrap:anywhere')}">${channel.base_url || '—'}</td>
      <td class="mono small" style="${raw('max-width:200px;overflow-wrap:anywhere')}">${channel.models || '*'}</td>
      <td class="num">${channel.priority ?? 0}</td>
      <td class="num">${channel.weight ?? 1}</td>
      <td class="num">${channel.key_usable ?? '—'} / ${channel.key_total ?? '—'}</td>
      <td>${statusBadge(channel.status)}</td>
      <td class="cell-actions">
        <button class="btn btn-quiet btn-sm" type="button" data-keys="${channel.id}">${t('adminChannels.keys')}</button>
        <button class="btn btn-quiet btn-sm" type="button" data-edit="${channel.id}">${t('common.edit')}</button>
        <button class="btn btn-ghost btn-sm danger" type="button" data-delete="${channel.id}">${t('common.delete')}</button>
      </td>
    </tr>`);
  }

  function draw() {
    mount(el, html`
      ${pageHead({
        kicker: t('adminChannels.kicker'),
        title: t('adminChannels.title'),
        lede: t('adminChannels.lede'),
        actions: html`<button class="btn btn-primary" type="button" data-create>${t('adminChannels.create')}</button>`
      })}
      <section class="panel">
        <div class="table-wrap">
          <table class="data">
            <thead><tr>
              <th>${t('adminChannels.colName')}</th><th>${t('adminChannels.colType')}</th><th>${t('adminChannels.colBaseUrl')}</th>
              <th>${t('adminChannels.colModels')}</th><th class="num">${t('adminChannels.colPriority')}</th><th class="num">${t('adminChannels.colWeight')}</th>
              <th class="num">${t('adminChannels.colKeys')}</th><th>${t('adminChannels.colStatus')}</th><th></th>
            </tr></thead>
            <tbody>${rows()}</tbody>
          </table>
        </div>
      </section>
    `);
    wire();
  }

  function channelDialog(existing) {
    const editing = !!existing;
    const c = existing || {};
    const modelMap = c.model_map && typeof c.model_map === 'object' && Object.keys(c.model_map).length ? JSON.stringify(c.model_map, null, 2) : '';
    const body = html`<form class="entry-form" data-channel-form>
      <div class="form-row">
        <div class="field"><label for="ch-name">${t('adminChannels.name')}</label><input id="ch-name" name="name" type="text" required placeholder="${t('adminChannels.namePlaceholder')}" value="${c.name || ''}" autocomplete="off" /></div>
        <div class="field"><label for="ch-type">${t('adminChannels.type')}</label>
          <select id="ch-type" name="type">
            <option value="openai" ${c.type !== 'anthropic' ? 'selected' : ''}>openai</option>
            <option value="anthropic" ${c.type === 'anthropic' ? 'selected' : ''}>anthropic</option>
          </select>
        </div>
      </div>
      <div class="field"><label for="ch-base">${t('adminChannels.baseUrl')}</label><input id="ch-base" name="base_url" type="url" required placeholder="${t('adminChannels.baseUrlPlaceholder')}" value="${c.base_url || ''}" autocomplete="off" /></div>
      <div class="field"><label for="ch-models">${t('adminChannels.models')}</label><input id="ch-models" name="models" type="text" value="${c.models ?? '*'}" autocomplete="off" /><span class="hint">${t('adminChannels.modelsHint')}</span></div>
      <div class="field"><label for="ch-map">${t('adminChannels.modelMap')}</label><textarea id="ch-map" name="model_map" rows="3" placeholder='{"gpt-4o":"real-model"}'>${modelMap}</textarea><span class="hint">${t('adminChannels.modelMapHint')}</span></div>
      <div class="form-row form-row-3">
        <div class="field"><label for="ch-priority">${t('adminChannels.priority')}</label><input id="ch-priority" name="priority" type="number" step="1" value="${c.priority ?? 0}" /><span class="hint">${t('adminChannels.priorityHint')}</span></div>
        <div class="field"><label for="ch-weight">${t('adminChannels.weight')}</label><input id="ch-weight" name="weight" type="number" min="0" step="1" value="${c.weight ?? 1}" /><span class="hint">${t('adminChannels.weightHint')}</span></div>
        <div class="field"><label for="ch-timeout">${t('adminChannels.timeout')}</label><input id="ch-timeout" name="timeout_ms" type="number" min="1000" step="1000" value="${c.timeout_ms ?? 120000}" /></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="ch-status">${t('adminChannels.status')}</label>
          <select id="ch-status" name="status"><option value="active" ${c.status !== 'disabled' ? 'selected' : ''}>${t('common.active')}</option><option value="disabled" ${c.status === 'disabled' ? 'selected' : ''}>${t('common.disabled')}</option></select>
        </div>
        <div class="field"><label for="ch-notes">${t('adminChannels.notes')}</label><input id="ch-notes" name="notes" type="text" maxlength="300" value="${c.notes || ''}" autocomplete="off" /></div>
      </div>
      <p class="form-error" data-role="error" hidden></p>
    </form>`;

    openModal({
      title: editing ? t('adminChannels.editTitle') : t('adminChannels.createTitle'),
      body,
      wide: true,
      footer: html`<button class="btn" type="button" data-cancel>${t('common.cancel')}</button><button class="btn btn-primary" type="submit" form="channel-form">${t('adminChannels.save')}</button>`,
      onOpen(host) {
        const form = host.querySelector('[data-channel-form]');
        form.id = 'channel-form';
        host.querySelector('[data-cancel]').addEventListener('click', () => host.close());
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          const errorNode = form.querySelector('[data-role="error"]');
          errorNode.hidden = true;
          const mapText = form.elements.model_map.value.trim();
          let modelMap = {};
          if (mapText) {
            try {
              modelMap = JSON.parse(mapText);
              if (!modelMap || typeof modelMap !== 'object' || Array.isArray(modelMap)) throw new Error('object required');
            } catch (err) {
              errorNode.textContent = t('adminChannels.modelMapHint');
              errorNode.hidden = false;
              return;
            }
          }
          const payload = {
            name: form.elements.name.value.trim(),
            type: form.elements.type.value,
            base_url: form.elements.base_url.value.trim(),
            models: form.elements.models.value.trim() || '*',
            model_map: modelMap,
            priority: Number(form.elements.priority.value) || 0,
            weight: Number(form.elements.weight.value) || 0,
            timeout_ms: Number(form.elements.timeout_ms.value) || 120000,
            status: form.elements.status.value === 'disabled' ? 'disabled' : 'active',
            notes: form.elements.notes.value.trim() || null
          };
          const submit = host.querySelector('button[type="submit"]');
          submit.disabled = true;
          try {
            if (editing) await adminApi.updateChannel(c.id, payload);
            else await adminApi.createChannel(payload);
            host.close();
            toast(t('common.saved'), 'ok');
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

  function openKeys(channel) {
    const dialog = openModal({
      title: t('adminChannels.keysTitle', { name: channel.name }),
      body: loadingBlock(t('common.loading')),
      wide: true,
      onOpen(host) {
        // Defer until openModal returns the dialog handle (onOpen runs inside
        // openModal before the assignment completes).
        queueMicrotask(() => renderKeys(host, channel, dialog));
      }
    });
    return dialog;
  }

  async function renderKeys(host, channel, dialog) {
    let keys = [];
    try {
      const data = await adminApi.channelKeys(channel.id);
      keys = (data && data.data) || [];
    } catch (error) {
      toastError(error);
      dialog.close();
      return;
    }
    const body = host.querySelector('.modal-body');
    mount(body, html`
      <p class="muted small mb-12">${t('adminChannels.keysLede')}</p>
      <form class="filter-bar" data-add-keys>
        <div class="field grow"><label for="ck-keys">${t('adminChannels.keysAdd')}</label><textarea id="ck-keys" name="keys" rows="2" placeholder="${t('adminChannels.keysPlaceholder')}" required></textarea></div>
        <div class="field narrow"><label for="ck-label">${t('adminChannels.keysLabel')}</label><input id="ck-label" name="label" type="text" placeholder="${t('adminChannels.keysLabelPlaceholder')}" autocomplete="off" /></div>
        <button class="btn btn-primary" type="submit">${t('adminChannels.keysSubmit')}</button>
      </form>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>${t('adminChannels.colKey')}</th><th>${t('adminChannels.colLabel')}</th><th>${t('adminChannels.colStatus')}</th><th class="num">${t('adminChannels.colErrors')}</th><th>${t('adminChannels.colLastUsed')}</th><th></th></tr></thead>
          <tbody>
            ${keys.length ? keys.map((key) => html`<tr>
              <td class="mono small" style="${raw('max-width:260px;overflow-wrap:anywhere')}">${key.key || '—'} ${key.in_cooldown ? badge(t('adminChannels.inCooldown'), 'warn') : ''}</td>
              <td>${key.label || html`<span class="muted">${t('adminChannels.noLabel')}</span>`}</td>
              <td>${badge(key.status === 'active' ? t('common.active') : t('common.disabled'), key.status === 'active' ? 'ok' : 'muted')}</td>
              <td class="num">${key.error_count ?? 0}</td>
              <td class="muted nowrap">${key.last_used_at ? when(key.last_used_at) : t('keys.neverUsed')}</td>
              <td class="cell-actions">
                ${key.in_cooldown || key.error_count ? html`<button class="btn btn-quiet btn-sm" type="button" data-reset-key="${key.id}">${t('adminChannels.reset')}</button>` : ''}
                <button class="btn btn-ghost btn-sm" type="button" data-toggle-key="${key.id}" data-status="${key.status}">${key.status === 'active' ? t('adminChannels.disable') : t('adminChannels.enable')}</button>
                <button class="btn btn-ghost btn-sm danger" type="button" data-delete-key="${key.id}">${t('common.delete')}</button>
              </td>
            </tr>`) : html`<tr><td colspan="6" class="table-empty">${t('adminChannels.keysEmpty')}</td></tr>`}
          </tbody>
        </table>
      </div>
    `);

    const form = body.querySelector('[data-add-keys]');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const rawKeys = form.elements.keys.value.trim();
      const list = rawKeys.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean);
      if (!list.length) return;
      const label = form.elements.label.value.trim() || null;
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const res = await adminApi.addChannelKeys(channel.id, list, label);
        toast(t('adminChannels.keysAdded', { n: (res && res.added) || list.length }), 'ok');
        await renderKeys(host, channel, dialog);
        await load();
        draw();
      } catch (err) {
        toastError(err);
        submit.disabled = false;
      }
    });

    body.querySelectorAll('[data-toggle-key]').forEach((button) => {
      button.addEventListener('click', async () => {
        const id = button.getAttribute('data-toggle-key');
        const next = button.getAttribute('data-status') === 'active' ? 'disabled' : 'active';
        try {
          await adminApi.updateKey(id, { status: next });
          toast(t('common.saved'), 'ok');
          await renderKeys(host, channel, dialog);
          await load();
          draw();
        } catch (err) { toastError(err); }
      });
    });
    body.querySelectorAll('[data-reset-key]').forEach((button) => {
      button.addEventListener('click', async () => {
        try {
          await adminApi.updateKey(button.getAttribute('data-reset-key'), { reset: true });
          toast(t('common.saved'), 'ok');
          await renderKeys(host, channel, dialog);
        } catch (err) { toastError(err); }
      });
    });
    body.querySelectorAll('[data-delete-key]').forEach((button) => {
      button.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('common.delete'), message: t('keys.deleteText'), confirmLabel: t('common.delete'), danger: true });
        if (!ok) return;
        try {
          await adminApi.deleteKey(button.getAttribute('data-delete-key'));
          toast(t('common.saved'), 'ok');
          await renderKeys(host, channel, dialog);
          await load();
          draw();
        } catch (err) { toastError(err); }
      });
    });
  }

  function wire() {
    const create = $('[data-create]', el);
    if (create) create.addEventListener('click', () => channelDialog(null));
    el.querySelectorAll('[data-edit]').forEach((button) => {
      button.addEventListener('click', () => {
        const channel = channels.find((item) => String(item.id) === button.getAttribute('data-edit'));
        if (channel) channelDialog(channel);
      });
    });
    el.querySelectorAll('[data-keys]').forEach((button) => {
      button.addEventListener('click', () => {
        const channel = channels.find((item) => String(item.id) === button.getAttribute('data-keys'));
        if (channel) openKeys(channel);
      });
    });
    el.querySelectorAll('[data-delete]').forEach((button) => {
      button.addEventListener('click', async () => {
        const channel = channels.find((item) => String(item.id) === button.getAttribute('data-delete'));
        if (!channel) return;
        const ok = await confirmDialog({ title: t('adminChannels.deleteTitle'), message: t('adminChannels.deleteText'), confirmLabel: t('common.delete'), danger: true });
        if (!ok) return;
        try {
          await adminApi.deleteChannel(channel.id);
          toast(t('common.saved'), 'ok');
          await load();
          draw();
        } catch (err) { toastError(err); }
      });
    });
  }

  await load();
  draw();
}
