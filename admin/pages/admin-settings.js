/* BerryUIKI API Operator Console — site settings, model list, prices, SMTP. */
import { t, currentLang } from '../../assets/i18n.js';
import { $, html, raw, mount, loadingBlock, pageHead, badge, toast, toastError } from '../../assets/ui.js';
import { price } from '../../assets/fmt.js';
import { adminApi } from '../../assets/api.js';

export async function render(el) {
  mount(el, loadingBlock(t('common.loading')));
  let settings = null;

  async function load() {
    settings = (await adminApi.settings()) || {};
  }

  function priceRows() {
    const prices = settings.prices || {};
    const entries = Object.entries(prices);
    if (!entries.length) return html`<tr><td colspan="4" class="table-empty">${t('common.noData')}</td></tr>`;
    return entries.map(([model, rates]) => {
      const r = rates || {};
      const fmt = (value) => (value === null || value === undefined ? '—' : price(value));
      return html`<tr>
        <td class="mono small">${model}</td>
        <td class="num mono">${fmt(r.input)}</td>
        <td class="num mono">${fmt(r.output)}</td>
        <td class="num mono">${fmt(r.cached)}</td>
      </tr>`;
    });
  }

  function draw() {
    const models = Array.isArray(settings.model_list) ? settings.model_list : [];
    const smtp = settings.smtp || {};
    const defaults = settings.defaults || {};
    mount(el, html`
      ${pageHead({ kicker: t('adminSettings.kicker'), title: t('adminSettings.title'), lede: t('adminSettings.lede') })}

      <section class="panel mb-18">
        <div class="panel-head"><div><h3>${t('adminSettings.siteTitle')}</h3></div></div>
        <div class="panel-body">
          <form class="entry-form" data-site-form>
            <div class="form-row">
              <div class="field"><label for="st-name">${t('adminSettings.siteName')}</label><input id="st-name" name="site_name" type="text" value="${settings.site_name || ''}" autocomplete="off" /></div>
              <div class="field"><label for="st-bonus">${t('adminSettings.bonus')}</label><input id="st-bonus" name="signup_bonus_usd" type="number" min="0" max="100" step="0.01" value="${Number(settings.signup_bonus_usd) || 0}" /><span class="hint">${t('adminSettings.bonusHint')}</span></div>
            </div>
            <div class="field"><label for="st-announce">${t('adminSettings.announcement')}</label><input id="st-announce" name="announcement" type="text" maxlength="300" value="${settings.announcement || ''}" autocomplete="off" /><span class="hint">${t('adminSettings.announcementHint')}</span></div>
            <div class="form-row">
              <div class="field">
                <label>${t('adminSettings.registration')}</label>
                <label class="check-row"><input type="checkbox" name="registration_enabled" ${settings.registration_enabled !== false ? 'checked' : ''} /><span>${t('adminSettings.registration')}<span class="hint">${t('adminSettings.registrationHint')}</span></span></label>
              </div>
              <div class="field"><label for="st-rpm">${t('adminSettings.rpm')}</label><input id="st-rpm" name="signup_rpm" type="number" min="0" step="1" value="${Number(settings.signup_rpm) || 0}" /><span class="hint">${t('adminSettings.rpmHint')}</span></div>
            </div>
            <div><button class="btn btn-primary" type="submit">${t('adminSettings.save')}</button></div>
          </form>
        </div>
      </section>

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head"><div><h3>${t('adminSettings.modelsTitle')}</h3><div class="sub">${t('adminSettings.modelsLede')}</div></div></div>
          <div class="panel-body">
            ${models.length ? html`<div class="model-tags">${models.map((model) => html`<span class="tag mono">${model}</span>`)}</div>` : html`<p class="muted small">${t('adminSettings.modelsEmpty')}</p>`}
            <p class="console-section-note">${t('adminSettings.readOnlyNote')}</p>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div><h3>${t('adminSettings.pricesTitle')}</h3><div class="sub">${t('adminSettings.pricesLede')}</div></div></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>${t('plaza.modelId')}</th><th class="num">${t('plaza.input')}</th><th class="num">${t('plaza.output')}</th><th class="num">${t('plaza.cached')}</th></tr></thead>
              <tbody>${priceRows()}</tbody>
            </table>
          </div>
          <div class="panel-body">
            <p class="muted small">${t('adminSettings.defaults', { input: defaults.input ?? '—', output: defaults.output ?? '—' })}</p>
          </div>
        </section>
      </div>

      <section class="panel mb-18">
        <div class="panel-head"><div><h3>${t('adminSettings.overlayTitle')}</h3><div class="sub">${t('adminSettings.overlayLede')}</div></div></div>
        <div class="panel-body">
          <form class="entry-form" data-overlay-form>
            <textarea name="prices" rows="9" spellcheck="false" placeholder='{
  "gpt-4o-mini": { "input": 0.15, "output": 0.6, "cached": 0.075 },
  "my-custom-model": { "input": 2, "output": 8 }
}'></textarea>
            <p class="form-error" data-role="error" hidden></p>
            <div><button class="btn btn-primary" type="submit">${t('adminSettings.overlaySave')}</button></div>
          </form>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><h3>${t('adminSettings.smtpTitle')}</h3><div class="sub">${t('adminSettings.smtpLede')}</div></div></div>
        <div class="panel-body">
          <form class="entry-form" data-smtp-form>
            <label class="check-row"><input type="checkbox" name="enabled" ${smtp.enabled ? 'checked' : ''} /><span>${t('adminSettings.smtpEnabled')}</span></label>
            <div class="form-row">
              <div class="field"><label for="sm-host">${t('adminSettings.smtpHost')}</label><input id="sm-host" name="host" type="text" value="${smtp.host || ''}" autocomplete="off" /></div>
              <div class="field"><label for="sm-port">${t('adminSettings.smtpPort')}</label><input id="sm-port" name="port" type="text" inputmode="numeric" value="${smtp.port || ''}" autocomplete="off" /></div>
            </div>
            <div class="form-row">
              <div class="field"><label for="sm-user">${t('adminSettings.smtpUser')}</label><input id="sm-user" name="user" type="text" value="${smtp.user || ''}" autocomplete="off" /></div>
              <div class="field"><label for="sm-from">${t('adminSettings.smtpFrom')}</label><input id="sm-from" name="from" type="email" value="${smtp.from || ''}" autocomplete="off" /></div>
            </div>
            <div class="field"><label for="sm-pass">${t('adminSettings.smtpPassword')}</label><input id="sm-pass" name="password" type="password" autocomplete="new-password" placeholder="${smtp.password_set ? t('adminSettings.smtpPasswordSet') : t('adminSettings.smtpPasswordEmpty')}" /><span class="hint">${smtp.password_set ? t('adminSettings.smtpPasswordSet') : t('adminSettings.smtpPasswordEmpty')}</span></div>
            <div><button class="btn btn-primary" type="submit">${t('adminSettings.smtpSave')}</button></div>
          </form>
        </div>
      </section>
    `);
    wire();
  }

  function setError(form, message) {
    const node = form.querySelector('[data-role="error"]');
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  }

  function wire() {
    const site = $('[data-site-form]', el);
    site.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = site.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await adminApi.updateSettings({
          site_name: site.elements.site_name.value.trim(),
          announcement: site.elements.announcement.value,
          registration_enabled: site.elements.registration_enabled.checked,
          signup_bonus_usd: Number(site.elements.signup_bonus_usd.value) || 0,
          signup_rpm: Number(site.elements.signup_rpm.value) || 0
        });
        toast(t('adminSettings.saved'), 'ok');
        await load();
        draw();
      } catch (err) {
        toastError(err);
        submit.disabled = false;
      }
    });

    const overlay = $('[data-overlay-form]', el);
    overlay.addEventListener('submit', async (event) => {
      event.preventDefault();
      setError(overlay, '');
      const text = overlay.elements.prices.value.trim();
      let parsed;
      try {
        parsed = text ? JSON.parse(text) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad');
      } catch (error) {
        setError(overlay, t('adminSettings.overlayInvalid'));
        return;
      }
      const submit = overlay.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await adminApi.updatePricing(parsed);
        toast(t('adminSettings.overlaySaved'), 'ok');
        overlay.elements.prices.value = '';
        await load();
        draw();
      } catch (err) {
        setError(overlay, err && err.message ? err.message : t('common.error'));
        submit.disabled = false;
      }
    });

    const smtp = $('[data-smtp-form]', el);
    if (smtp) {
      smtp.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submit = smtp.querySelector('button[type="submit"]');
        submit.disabled = true;
        const payload = {
          enabled: smtp.elements.enabled.checked,
          host: smtp.elements.host.value.trim(),
          port: smtp.elements.port.value.trim(),
          user: smtp.elements.user.value.trim(),
          from: smtp.elements.from.value.trim()
        };
        const password = smtp.elements.password.value;
        if (password) payload.password = password;
        try {
          await adminApi.updateSmtp(payload);
          toast(t('adminSettings.smtpSaved'), 'ok');
          await load();
          draw();
        } catch (err) {
          toastError(err);
          submit.disabled = false;
        }
      });
    }
  }

  await load();
  draw();
  void currentLang; void badge; void raw;
}
