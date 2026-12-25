# AGENTS.md

Guidance for anyone (human or AI) changing this repository. `CLAUDE.md` points here.

## What this repository is

The static frontend for **BerryUIKI API**, a personal AI gateway served at
`api.berryuiki.com`. One origin serves three surfaces and the relay API:

| Path | Surface | Entry |
| --- | --- | --- |
| `/` | Public home page: live status, model plaza with prices, quick start, endpoints | `index.html`, `assets/home.js` |
| `/console/` | Customer console: sign in, keys, usage, balance, model plaza, connect, settings | `console/index.html`, `console/app.js` |
| `/admin/` | Operator console: overview, accounts, channels, redeem codes, deposits shell, logs, audit, settings | `admin/index.html`, `admin/app.js` |
| `/v1/*`, `/api/*`, `/admin/api/*`, `/health` | Relay and management API (not in this repository; see `docs/API.md`) | backend |

The site is a **zero-dependency static frontend**: plain HTML, CSS and native ES
modules, with no build step and no npm packages. Node 20+ is used only to run
`scripts/dev.mjs` (local preview) and `scripts/check.mjs` (static checks).

The UI language is English and Simplified Chinese; both dictionaries must stay
in parity. Project documentation (this file, `README.md`, `docs/`) is English.

## Contract with the backend

The frontend speaks the same HTTP contract as `BerryUIKI/api-cowbot`, with the
paths unchanged (`/health`, `/api/public/*`, `/api/auth/*`, `/api/user/*`,
`/admin/api/*`, `/v1/*`). `docs/API.md` is the concise map of what the UI calls
and what shape it expects back; `assets/api.js` is the single place those calls
are built. The repository contains no server code: the production reverse proxy
serves the static files and forwards the API prefixes to the gateway.

Session tokens live in `localStorage` (`bai.session` for the customer console,
`bai.admin.session` for the operator console) and are sent as
`Authorization: Bearer ...`. Cookie-authenticated state changes additionally
send `X-BerryUIKI-CSRF: 1`. The operator console uses a two-step login
(account password, then TOTP code); a first visit without an enrolled
authenticator asks for the static admin key and confirms enrolment with a
six-digit code.

## Layout

```text
index.html              public home page
console/index.html      customer console shell
console/app.js          entry flows, signed-in shell, hash router
console/pages/*.js      one module per console page (overview, keys, usage, ...)
admin/index.html        operator console shell
admin/app.js            operator entry flows, shell, hash router
admin/pages/*.js        one module per operator page
assets/api.js           all HTTP calls and session storage
assets/i18n.js          t(), applyI18n(), language switch
assets/i18n-en.js       English dictionary (flat keys)
assets/i18n-zh.js       Simplified Chinese dictionary (same keys)
assets/ui.js            html`` template, dialogs, toasts, charts, sidebar
assets/fmt.js           money, number, date and duration formatting
assets/chrome.js        theme and language toggles shared by every page
assets/plaza.js         model plaza (vendor/tag heuristics, price cells, detail dialog)
assets/theme.js         synchronous theme bootstrap (localStorage bai.theme)
assets/*.css            base tokens, home, plaza, console/admin
assets/fonts/           Press Start 2P (OFL) served locally
assets/brand/           favicon
scripts/dev.mjs         static preview + mock API (or proxy when API_ORIGIN is set)
scripts/check.mjs       static consistency check
docs/                   API contract map and deployment notes
```

## Rules for changes

- **Zero dependencies.** Do not add packages, bundlers or a build step. Node
  built-ins only in `scripts/`.
- **Local assets only.** No remote fonts, scripts, stylesheets or images. The
  CSP in each HTML file allows only same-origin assets (plus Cloudflare
  Turnstile origins for future verification).
- **Escape everything dynamic.** Build markup with the `html` tagged template
  from `assets/ui.js`; it escapes interpolated values. Wrap trusted markup in
  `raw()`. Never concatenate API data into `innerHTML`.
- **Both languages, every time.** Add new keys to `assets/i18n-en.js` and
  `assets/i18n-zh.js` together, with identical `{placeholders}`. `npm run check`
  fails on a key present in one dictionary only or used in code but missing.
- **Keep the API surface in `assets/api.js`.** Pages import `publicApi`,
  `userApi` or `adminApi`; they do not call `fetch` directly.
- **Mock data is preview data.** `scripts/dev.mjs` is a local preview aid. Its
  sample users, prices and keys are fictional and must never be described as
  live values.
- **Planned features stay labeled as shells.** Crypto top-up and deposits are
  integration shells: the UI is wired to the contract and shows an explanatory
  state when the provider is not configured. Do not imply a payment provider is
  connected.
- **No secrets in the repository.** Runtime state, credentials and environment
  files stay outside Git (`.local/` is ignored).

## Commands

```bash
npm run dev     # node scripts/dev.mjs — preview at http://localhost:4188
npm run check   # node scripts/check.mjs — syntax, references, dictionaries
```

`PORT` changes the preview port. `API_ORIGIN=http://127.0.0.1:3000` makes the
preview server proxy `/health`, `/api/*`, `/admin/api/*` and `/v1/*` to a real
gateway instead of using the built-in mock.

Run `npm run check` after any change to markup, styles, dictionaries or
scripts. It checks JavaScript syntax, HTML and CSS references, dictionary
parity, placeholder parity and that every referenced i18n key exists.

## Documentation

- `README.md` — what the project is, how to preview it locally, project layout.
- `docs/API.md` — endpoints the UI calls and the response shapes it reads.
- `docs/DEPLOY.md` — serving the static site behind a reverse proxy on one
  origin, and security headers.

Keep these documents in English and update them when the contract or the
deployment shape changes.
