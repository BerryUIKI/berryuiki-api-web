# API contract

This page lists what the BerryUIKI API frontend calls and the shape it reads
from each response. It is the map used by the UI; the authoritative
implementation lives in the gateway repository (`BerryUIKI/api-cowbot`, whose
`docs/API.md` defines the full contract). Paths are unchanged from that
contract.

All requests are same-origin. Request and response bodies are JSON. Errors use
`{ "error": { "message": "...", "type": "..." } }` and are shown to the user
through `error.message`. The client is `assets/api.js`.

## Authentication

| Surface | How the session travels |
| --- | --- |
| Customer console | `Authorization: Bearer usc_...` from `localStorage["bai.session"]` |
| Operator console | `Authorization: Bearer adm_...` from `localStorage["bai.admin.session"]` |
| Cookie fallback | The backend also accepts its session cookie. State-changing requests without a bearer header send `X-BerryUIKI-CSRF: 1`. |

A `401` on an account or admin call clears the stored token and returns to the
sign-in screen. The public home page also calls `GET /api/auth/session` (a
read-only probe) when no local session exists; a `401` there simply means
"signed out".

## Public

| Method and path | Response the UI reads |
| --- | --- |
| `GET /health` | `{ ok, status: "operational" \| "degraded", name, time }` |
| `GET /api/public/config` | `{ site_name, announcement, registration_enabled, signup_bonus_usd, password_min_length, username_pattern, turnstile_site_key, api_base_path, email_auth_enabled, oauth_providers: ["google","github"] }` |
| `GET /api/public/models` | `{ data: ModelEntry[] }` |
| `GET /api/auth/session` | `{ user: { id, username, role }, expires_at }` or `401` |

`ModelEntry` is `{ id, pricing_available, input_price_usd_per_mtok,
output_price_usd_per_mtok, cached_price_usd_per_mtok,
cache_write_price_usd_per_mtok, off_peak?: { input..., output..., cached... },
schedule?: { timezone, peak: [{ days, start, end }], holidays, peak_rule } }`.
When `off_peak` and `schedule` are present the model uses time-windowed pricing
and the plaza shows both tables. `pricing_available: false` renders "price not
published" instead of a number.

## Sign-in, registration and recovery

| Method and path | Body | Response |
| --- | --- | --- |
| `POST /api/user/login` | `{ username, password }` | `{ session, expires_in_ms, user }` |
| `POST /api/user/logout` | — | `{ ok }` |
| `POST /api/auth/register` | `{ username, password, email?, code? }` | `{ session, user }`; `403` with `type: "registration_closed"` when closed |
| `POST /api/auth/email/code` | `{ email, purpose: "register" \| "reset", locale: "en" \| "zh-CN" }` | `202 { ok }` |
| `POST /api/auth/email/reset` | `{ email, code, new_password }` | `{ ok }` |
| `GET /api/auth/oauth/:provider/start?redirect_uri=...` | — | Redirect; returns to the console with `#/?oauth_code=...` or `#/?oauth_error=...` |
| `POST /api/auth/oauth/exchange` | `{ code }` | `{ session, user }` |

When `email_auth_enabled` is true, registration requires `email` and `code`.
OAuth buttons appear only for providers listed in `oauth_providers`.
`oauth_error=link_required_google|github` is shown as a notice asking the user
to sign in with a password and link the provider from Settings.

## Customer account (`/api/user/*`, bearer `usc_...`)

| Method and path | Body / query | Response |
| --- | --- | --- |
| `GET /api/user/me` | — | `{ user, problem, models, email_auth_enabled, email_verified }` |
| `PATCH /api/user/profile` | `{ nickname }` | `{ user }` |
| `POST /api/user/change-password` | `{ current_password, new_password }` | `{ ok }` |
| `POST /api/user/password` | `{ new_password }` | `{ ok }` (accounts without a password) |
| `POST /api/user/email/verify` | `{ email }` to request a code; `{ email, code, current_password }` to confirm | `202 { ok }` / `{ ok }` |
| `GET /api/user/keys` | — | `{ data: Key[] }` |
| `POST /api/user/keys` | `{ name?, quota_usd?, rpm?, models?, expires_at?, note? }` | `{ key, token }` — `key` is the plaintext shown once |
| `PATCH /api/user/keys/:id` | any of `{ name, status, quota_usd, rpm, models, expires_at, note }` | `{ token }` |
| `DELETE /api/user/keys/:id` | — | `{ ok }` |
| `GET /api/user/stats` | `token_id?, from?, to?` | `{ user, today, all_time, daily[], by_model[], by_key[] }` |
| `GET /api/user/logs` | `model?, status? ("ok"\|"error"), token_id?, from?, to?, limit?, offset?` | `{ total, data: LogRow[] }` |
| `GET /api/user/billing` | `limit?` | `{ balance_usd, reserved_usd, available_usd, quota_usd, used_usd, total_topped_up_usd, total_spent_usd, can_call, redeem_enabled, ledger: { total, data } }` |
| `POST /api/user/redeem` | `{ code }` | `{ ok, amount_usd, balance_usd }` |
| `GET /api/user/deposit/config` | — | `{ enabled, provider?, asset?, network?, min_usd?, max_usd? }` |
| `POST /api/user/deposit/crypto` | `{ amount_usd }` + `Idempotency-Key` header | `{ deposit, pay_url, expires_in_minutes }` |
| `GET /api/user/deposits` | `limit?` | `{ data: Deposit[] }` |
| `GET /api/user/sessions` | — | `{ data: [{ id, current, created_at, last_seen_at, expires_at, ip, user_agent }] }` |
| `DELETE /api/user/sessions/:id` | — | `{ ok }` |
| `GET /api/user/identities` | — | `{ data: [{ provider, email, login, ... }], available: string[], password_set }` |
| `POST /api/user/identities/:provider/start` | `{ redirect_uri }` | `{ url }` |
| `DELETE /api/user/identities/:provider` | — | `{ ok }` |

`daily` buckets are `{ day: "YYYY-MM-DD", requests, prompt_tokens,
completion_tokens, tokens, cost, errors }`. `by_model` rows are `{ model,
requests, tokens, cost }`; `by_key` rows add `token_id`, `token_name` and
`last_used_at`. `LogRow` carries `id, request_id, token_id, token_name, model,
prompt_tokens, completion_tokens, cached_tokens, total_tokens, cost_usd,
latency_ms, ttft_ms, stream, status_code, error_code, created_at` (customer
rows never include upstream channel details).

Ledger `kind` values the UI labels: `manual`, `redeem`, `adjust`, `crypto`.
Deposit `status` values: `pending`, `credited`, `underpaid`, `failed`,
`expired`. Crypto top-up is an **integration shell**: the customer panel shows
an explanatory note while `deposit/config` reports `enabled: false`, and the
operator deposits page shows the same shell while the provider is not
configured.

## Operator (`/admin/api/*`, bearer `adm_...`)

Sign-in is two steps. `GET /admin/api/auth/state` returns `{ enrolled }`.
When `enrolled` is false the console asks for the static admin key
(`POST /admin/api/enroll/start { key }` → `{ secret, otpauth_url, qr_svg }`,
then `POST /admin/api/enroll/confirm { key, code }` → `{ session }`). When it
is true, `POST /admin/api/login { username, password }` returns
`{ pending, username }` and `POST /admin/api/login/code { pending, code }`
returns `{ session }`.

| Method and path | Body / query | Response |
| --- | --- | --- |
| `POST /admin/api/logout` | — | `{ ok }` |
| `GET /admin/api/overview` | — | `{ today, all_time, channels: { active, disabled }, tokens: { active }, users: { total, active_today, quota_total_usd, used_total_usd, balance_total_usd, keys_without_owner }, billing: { redeemed_codes, redeemed_total_usd, codes: { active: { count, amount_usd }, redeemed: { count, amount_usd } } }, daily[], by_model[] }` |
| `GET /admin/api/users` | `search?, limit?, offset?` | `{ data: Account[] }` |
| `POST /admin/api/users` | `{ username, password, nickname?, email?, role?, quota_usd?, balance_usd?, rpm?, models?, expires_at?, note? }` | `{ user }` |
| `GET /admin/api/users/:id` | — | `{ user, keys[], stats }` (`stats` adds `recent[]`) |
| `PATCH /admin/api/users/:id` | editable account fields, optional `password` | `{ user }` |
| `DELETE /admin/api/users/:id` | — | `{ ok }` |
| `POST /admin/api/users/:id/sessions/revoke` | — | `{ ok }` |
| `POST /admin/api/users/:id/topup` | `{ amount_usd, note? }` | `{ balance_usd, topup }` |
| `GET /admin/api/users/:id/topups` | `limit?, offset?` | `{ total, data }` |
| `GET /admin/api/channels` | — | `{ data: Channel[] }` (with `key_total`, `key_usable`) |
| `POST /admin/api/channels` | `{ name, type, base_url, models, model_map?, priority?, weight?, timeout_ms?, status?, notes? }` | `{ id }` |
| `PUT /admin/api/channels/:id` | same fields | `{ ok }` |
| `DELETE /admin/api/channels/:id` | — | `{ ok }` |
| `GET /admin/api/channels/:id/keys` | — | `{ data: ChannelKey[] }` |
| `POST /admin/api/channels/:id/keys` | `{ keys: string[] \| string, label? }` | `{ ok, added }` |
| `PATCH /admin/api/keys/:id` | `{ status?, label?, reset? }` | `{ ok }` |
| `DELETE /admin/api/keys/:id` | — | `{ ok }` |
| `GET /admin/api/redeem-codes` | `batch?, status?, limit?, offset?` | `{ total, data }` (plaintext code omitted from list rows) |
| `POST /admin/api/redeem-codes` | `{ count, amount_usd, batch?, expires_at?, note? }` | `{ batch, count, amount_usd, codes: string[] }` |
| `PATCH /admin/api/redeem-codes/:id` | `{ status?, expires_at?, note? }` | `{ ok }` |
| `GET /admin/api/deposits` | `limit?, offset?` | `{ total, stats, data: Deposit[] }` (shell until a provider is configured) |
| `POST /admin/api/deposits/:id/credit` | `{ amount_usd, note? }` | `{ ok }` |
| `POST /admin/api/deposits/:id/sync` | — | `{ ok }` |
| `GET /admin/api/logs` | `model?, status?, user_id?, token_id?, channel_id?, limit?, offset?` | `{ total, data: LogRow[] }` |
| `DELETE /admin/api/logs` | `before?` (epoch ms; omitted purges all) | `{ ok, deleted }` |
| `GET /admin/api/settings` | — | `{ site_name, announcement, model_list[], prices: { [model]: { input, output, cached? } }, defaults: { input, output }, registration_enabled, signup_bonus_usd, signup_rpm, smtp: { enabled, host, port, user, from, password_set }, mock_calls? }` |
| `PUT /admin/api/settings` | `{ site_name?, announcement?, registration_enabled?, signup_bonus_usd?, signup_rpm? }` | `{ ok }` |
| `PUT /admin/api/pricing` | `{ prices: { [pattern]: { input, output, cached? } } }` | `{ ok, prices }` |
| `PUT /admin/api/smtp` | `{ enabled, host, port, user, from, password? }` | `{ ok, enabled }` |
| `GET /admin/api/audit` | `action?, actor?, limit?, offset?` | `{ total, data: [{ id, at_ms, actor, action, target_type, target_id, detail, ip }] }` |

`POST /admin/api/smtp` password is sent only when the operator types a new one.
`PUT /admin/api/pricing` takes the parsed JSON object from the overlay editor.

## Relay (`/v1/*`)

The public home page and the console's Connect page document these endpoints;
the UI itself does not call them. Clients authenticate with an API key from
the console as `Authorization: Bearer sk-...`:

- `POST /v1/chat/completions` — OpenAI-compatible chat completions (streaming supported)
- `POST /v1/messages` — Anthropic-native messages
- `GET /v1/models` — model list for the presented key
- `GET /v1/me` — key and account summary

`api_base_path` in the public config (default `/v1`) is used to build the
snippets shown on the Connect page.
