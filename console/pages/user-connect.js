/* BerryUIKI API Console — connect snippets for the gateway base URL. */
import { t } from '../../assets/i18n.js';
import { html, raw, mount, pageHead, wireCopy } from '../../assets/ui.js';

const BASE_URL = 'https://api.berryuiki.com';

function snippet(id, title, code) {
  return html`<div class="code-block snippet-block">
    <div class="code-head"><span>${title}</span><button class="btn btn-ghost btn-sm" type="button" data-copy="${id}">${t('common.copy')}</button></div>
    <pre id="${id}"><code>${code}</code></pre>
  </div>`;
}

export async function render(el, ctx) {
  const apiPath = (ctx.config && ctx.config.api_base_path) || '/v1';

  const curl = `curl ${BASE_URL}${apiPath}/chat/completions \\
  -H "Authorization: Bearer $BERRYUIKI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"YOUR_MODEL","messages":[{"role":"user","content":"hi"}],"stream":true}'`;

  const python = `from openai import OpenAI

client = OpenAI(
    base_url="${BASE_URL}${apiPath}",
    api_key="sk-...",
)
reply = client.chat.completions.create(
    model="YOUR_MODEL",
    messages=[{"role": "user", "content": "hi"}],
)
print(reply.choices[0].message.content)`;

  const node = `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${BASE_URL}${apiPath}",
  apiKey: "sk-...",
});
const reply = await client.chat.completions.create({
  model: "YOUR_MODEL",
  messages: [{ role: "user", content: "hi" }],
});
console.log(reply.choices[0].message.content);`;

  const claude = `export ANTHROPIC_BASE_URL=${BASE_URL}
export ANTHROPIC_AUTH_TOKEN=sk-...`;

  mount(el, html`
    ${pageHead({
      kicker: t('connect.kicker'),
      title: t('connect.title'),
      lede: t('connect.lede'),
      actions: html`<a class="btn btn-quiet" href="#/keys">${t('connect.keyLink')}</a>`
    })}

    <div class="connect-grid">
      <section class="panel">
        <div class="panel-head"><div><h3>${t('connect.baseTitle')}</h3><div class="sub">${t('connect.relayPath', { path: apiPath, example: apiPath + '/chat/completions' })}</div></div>
          <button class="btn btn-quiet btn-sm" type="button" data-copy="connect-base">${t('common.copy')}</button>
        </div>
        <div class="panel-body">
          <code id="connect-base" class="inline-code" style="${raw('font-size:.9rem;padding:4px 8px')}">${BASE_URL}</code>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><h3>${t('home.start.title')}</h3><div class="sub">${t('connect.note')}</div></div></div>
        <div class="panel-body">
          ${snippet('c-curl', t('connect.curlTitle'), curl)}
          ${snippet('c-python', t('connect.openaiTitle'), python)}
          ${snippet('c-node', t('connect.nodeTitle'), node)}
          ${snippet('c-claude', t('connect.claudeTitle'), claude)}
        </div>
      </section>
    </div>
  `);
  wireCopy(el);
}
