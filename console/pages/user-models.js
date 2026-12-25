/* BerryUIKI API Console — the same model plaza as the home page. */
import { t } from '../../assets/i18n.js';
import { html, mount, pageHead } from '../../assets/ui.js';
import { mountModelPlaza } from '../../assets/plaza.js';
import { publicApi } from '../../assets/api.js';

export async function render(el) {
  mount(el, html`
    ${pageHead({ kicker: t('home.models.kicker'), title: t('nav.models'), lede: t('home.models.lede') })}
    <section class="panel"><div class="panel-body"><div id="console-plaza"></div></div></section>
  `);
  const host = el.querySelector('#console-plaza');
  if (!host) return;
  const plaza = mountModelPlaza(host, {
    emptyText: t('plaza.empty'),
    unavailableText: t('plaza.unavailable'),
    loadingText: t('plaza.loading')
  });
  try {
    const data = await publicApi.models();
    if (host.isConnected) plaza.setModels((data && data.data) || []);
  } catch (error) {
    if (host.isConnected) plaza.setUnavailable();
  }
}
