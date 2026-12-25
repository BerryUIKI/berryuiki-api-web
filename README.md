# BerryUIKI API — web frontend

The static frontend for **BerryUIKI API**, a personal AI gateway served at
[api.berryuiki.com](https://api.berryuiki.com). One origin serves a public home
page, a customer console and an operator console, and forwards the relay API
(`/v1/*`) to the gateway.

- **Zero dependencies.** Plain HTML, CSS and native ES modules. No build step,
  no npm packages, no bundler. Node 20+ is used only for the local preview and
  check scripts.
- **Local assets only.** Fonts (Press Start 2P, OFL), icons and styles are
  served from this repository; pages make no third-party requests.
- **Two languages.** English and Simplified Chinese, switchable from every
  header and from the console settings.
- **BerryUIKI Pixel Lab** visual language: dark by default, light toggle,
  dot-grid background, pink `#FF5FA2` and cyan `#49E0C2`.

## Surfaces

| Path | Surface | What it does |
| --- | --- | --- |
| `/` | Home | Live gateway status from `/health`, the model plaza with prices from `/api/public/models`, quick-start snippets, endpoint overview |
| `/console/` | Customer console | Sign in, register (when the operator allows it), password reset by email, overview, API keys, usage and request log, balance and redeem codes, model plaza, connect snippets, account settings |
| `/admin/` | Operator console | Overview, accounts (create, edit, top up, revoke sessions, delete), channels and channel keys, redeem codes, crypto deposits shell, request log, audit log, site and pricing settings |
| `/v1/*`, `/api/*`, `/admin/api/*`, `/health` | Gateway | Served by the backend, not by this repository; see [docs/API.md](docs/API.md) |

Payments: **redeem codes** are the working top-up path. **Crypto top-up** is
kept as an integration shell — the customer panel and the operator deposits
page are wired to the contract and show an explanatory state until a payment
provider is configured.

## Local preview

Requires Node 20 or newer. There is nothing to install.

```bash
npm run dev
```

Open `http://localhost:4188/`. The preview server (`scripts/dev.mjs`) serves
the static site and answers `/health`, `/api/*` and `/admin/api/*` from an
in-memory mock so every screen can be reviewed without a backend:

| Surface | Preview credentials |
| --- | --- |
| Customer console | `demo` / `demo12345` (or create an account from the registration tab) |
| Operator console | `admin` / `demo12345`. On first visit the mock asks for the admin key (any non-empty value) and a six-digit code (any six digits) to simulate enrolment |

The mock data is fictional preview data: accounts, keys, prices and request
logs are generated for the session and reset when the server restarts.

To preview against a real gateway instead of the mock:

```bash
API_ORIGIN=http://127.0.0.1:3000 npm run dev
```

`/health`, `/api/*`, `/admin/api/*` and `/v1/*` are then proxied to
`API_ORIGIN`. Set `PORT` to change the preview port.

## Checks

```bash
npm run check
```

`scripts/check.mjs` verifies, with no dependencies:

- every `.js` / `.mjs` file parses (`node --check`);
- HTML pages exist and every local script, stylesheet and image reference
  resolves;
- CSS `url(...)` references resolve and no stylesheet pulls a remote resource;
- the English and Simplified Chinese dictionaries have identical keys, matching
  `{placeholders}` and matching markup;
- every i18n key referenced by markup or code exists in both dictionaries.

Run it after any change to markup, styles, dictionaries or scripts.

## Project layout

```text
index.html              public home page
console/                customer console (index.html, app.js, pages/*.js)
admin/                  operator console (index.html, app.js, pages/*.js)
assets/
  api.js                all HTTP calls and session storage
  i18n.js               t(), applyI18n(), language switch
  i18n-en.js            English dictionary
  i18n-zh.js            Simplified Chinese dictionary
  ui.js                 html`` template, dialogs, toasts, charts, sidebar
  fmt.js                money, number, date and duration formatting
  chrome.js             theme and language toggles
  plaza.js              model plaza: vendor/tag heuristics, price cells, detail dialog
  theme.js              synchronous theme bootstrap
  base.css              design tokens, reset, shared components
  home.css              home page
  plaza.css             model plaza
  console.css           console and operator shell, entry screens, pages
  fonts/                Press Start 2P (OFL) and its licence
  brand/                favicon
scripts/
  dev.mjs               static preview + mock API (or proxy with API_ORIGIN)
  check.mjs             static consistency check
docs/
  API.md                endpoints the UI calls and the response shapes it reads
  DEPLOY.md             reverse-proxy setup and go-live notes
```

## API contract

The frontend speaks the same HTTP contract as
[`BerryUIKI/api-cowbot`](https://github.com/BerryUIKI/api-cowbot) with paths
unchanged: public `/health`, `/api/public/*`, `/api/auth/*`; customer
`/api/user/*`; operator `/admin/api/*`; relay `/v1/*`. Session tokens are kept
in `localStorage` (`bai.session`, `bai.admin.session`) and sent as bearer
tokens. The operator console signs in with an account password followed by a
six-digit authenticator code.

[docs/API.md](docs/API.md) is the map of every call the UI makes and the shape
it reads back. [docs/DEPLOY.md](docs/DEPLOY.md) covers serving the site behind
Caddy or nginx on one origin.

## Documentation

- [AGENTS.md](AGENTS.md) — guidance and rules for changing this repository
- [docs/API.md](docs/API.md) — API contract map
- [docs/DEPLOY.md](docs/DEPLOY.md) — deployment notes
- [assets/fonts/OFL-PressStart2P.txt](assets/fonts/OFL-PressStart2P.txt) — font licence
