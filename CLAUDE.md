# CLAUDE.md

Read [AGENTS.md](AGENTS.md) first. It is the single source of guidance for
this repository: what the project is, the layout, the rules for changes and
the commands (`npm run dev`, `npm run check`).

Quick orientation:

- Zero-dependency static frontend for `api.berryuiki.com` — plain HTML, CSS and
  native ES modules. No build step, no npm packages.
- Three surfaces on one origin: `/` (home), `/console/` (customer console),
  `/admin/` (operator console); the relay API `/v1/*` lives in the gateway
  repository, not here.
- `assets/api.js` is the only place HTTP calls are built; `docs/API.md` lists
  the contract.
- English and Simplified Chinese dictionaries (`assets/i18n-en.js`,
  `assets/i18n-zh.js`) must stay in parity — `npm run check` enforces it.
- Documentation in this repository is English.
