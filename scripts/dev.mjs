// BerryUIKI API — local preview server (Node 20+, built-ins only).
//
//   node scripts/dev.mjs                 static site + built-in mock API
//   API_ORIGIN=http://127.0.0.1:3000 node scripts/dev.mjs
//                                        static site + proxy to a real gateway
//
// Static routes
//   /             index.html (home)
//   /console/     console/index.html
//   /admin/       admin/index.html
//   /assets/*     shared assets
// API routes (/health, /api/*, /admin/api/*, /v1/*) are answered by the mock
// below unless API_ORIGIN is set, in which case they are proxied unchanged.
//
// The mock is preview data only: demo / demo12345 signs in to the customer
// console, admin / demo12345 signs in to the operator console (after the
// first-visit authenticator setup with any non-empty admin key and any
// six-digit code), and any code is accepted for email verification.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '..');
const port = Number(process.env.PORT || 4188);
const apiOrigin = process.env.API_ORIGIN ? new URL(process.env.API_ORIGIN) : null;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

/* ------------------------------------------------------------------------- */
/* Mock state                                                                */
/* ------------------------------------------------------------------------- */

const now = Date.now();
const DAY = 86400000;
const HOUR = 3600000;
const MINUTE = 60000;

let seq = 1000;
const nextId = () => (seq += 1);

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rand = seeded(20261224);

const state = {
  config: {
    site_name: 'BerryUIKI API',
    announcement: '',
    registration_enabled: true,
    signup_bonus_usd: 0,
    password_min_length: 8,
    username_pattern: '^[A-Za-z0-9_.-]{3,32}$',
    turnstile_site_key: null,
    session_ttl_hours: 720,
    api_base_path: '/v1',
    email_auth_enabled: true,
    oauth_providers: ['google', 'github']
  },
  users: [
    {
      id: 1, uid: '9C41A7E2B0D8F365', username: 'demo', nickname: 'Demo', email: 'demo@example.com',
      email_verified: true, password: 'demo12345', role: 'user', status: 'active',
      quota_usd: 20, balance_usd: 12.345678, used_usd: 3.21, reserved_usd: 0, rpm: 60, models: '',
      expires_at: null, note: 'Preview account', created_at: now - 30 * DAY, last_login_at: now - HOUR, last_seen_at: now - 2 * MINUTE
    },
    {
      id: 2, uid: '7E0A1D2C3B4F5968', username: 'admin', nickname: 'Operator', email: 'ops@example.com',
      email_verified: true, password: 'demo12345', role: 'admin', status: 'active',
      quota_usd: 0, balance_usd: 0, used_usd: 0, reserved_usd: 0, rpm: 0, models: '',
      expires_at: null, note: 'Operator account', created_at: now - 60 * DAY, last_login_at: now - 2 * DAY, last_seen_at: now - HOUR
    },
    {
      id: 3, uid: 'A1B2C3D4E5F60718', username: 'alice', nickname: null, email: 'alice@example.com',
      email_verified: false, password: 'alice12345', role: 'user', status: 'active',
      quota_usd: 50, balance_usd: 25, used_usd: 12.5, reserved_usd: 0.01, rpm: 60, models: 'gpt-*,claude-*',
      expires_at: null, note: null, created_at: now - 12 * DAY, last_login_at: now - DAY, last_seen_at: now - 5 * HOUR
    }
  ],
  keys: [
    { id: 1, user_id: 1, name: 'macbook-agent', key_prefix: 'sk-demo-…a1b2', status: 'active', quota_usd: 5, used_usd: 1.234567, rpm: 30, models: 'gpt-*,claude-*', expires_at: null, note: 'Local agent', created_at: now - 10 * DAY, last_used_at: now - 2 * HOUR },
    { id: 2, user_id: 1, name: 'desktop-chat', key_prefix: 'sk-demo-…c3d4', status: 'disabled', quota_usd: 0, used_usd: 1.975433, rpm: 0, models: '', expires_at: null, note: null, created_at: now - 20 * DAY, last_used_at: now - 6 * DAY },
    { id: 3, user_id: 3, name: 'alice-app', key_prefix: 'sk-demo-…e5f6', status: 'active', quota_usd: 0, used_usd: 12.5, rpm: 60, models: '', expires_at: null, note: null, created_at: now - 5 * DAY, last_used_at: now - 4 * HOUR }
  ],
  channels: [
    { id: 1, name: 'openai-main', type: 'openai', base_url: 'https://api.openai.com/v1', models: 'gpt-*,o3*', model_map: {}, priority: 10, weight: 1, status: 'active', timeout_ms: 120000, extra: {}, notes: 'Primary OpenAI-compatible upstream', created_at: now - 40 * DAY, updated_at: now - 3 * DAY },
    { id: 2, name: 'anthropic-main', type: 'anthropic', base_url: 'https://api.anthropic.com/v1', models: 'claude-*', model_map: {}, priority: 10, weight: 1, status: 'active', timeout_ms: 120000, extra: {}, notes: null, created_at: now - 38 * DAY, updated_at: now - 3 * DAY },
    { id: 3, name: 'deepseek-direct', type: 'openai', base_url: 'https://api.deepseek.com/v1', models: 'deepseek-*', model_map: {}, priority: 5, weight: 1, status: 'disabled', timeout_ms: 120000, extra: {}, notes: 'Kept for off-peak routing', created_at: now - 20 * DAY, updated_at: now - 2 * DAY }
  ],
  channelKeys: [
    { id: 1, channel_id: 1, key: 'sk-proj-…f1a2', label: 'primary account', status: 'active', error_count: 0, cooldown_until: 0, last_used_at: now - 3 * MINUTE, created_at: now - 30 * DAY, in_cooldown: false },
    { id: 2, channel_id: 1, key: 'sk-proj-…b3c4', label: 'backup', status: 'active', error_count: 1, cooldown_until: 0, last_used_at: now - 4 * HOUR, created_at: now - 22 * DAY, in_cooldown: false },
    { id: 3, channel_id: 2, key: 'sk-ant-…d5e6', label: 'main', status: 'active', error_count: 0, cooldown_until: 0, last_used_at: now - 10 * MINUTE, created_at: now - 28 * DAY, in_cooldown: false },
    { id: 4, channel_id: 3, key: 'sk-ds-…a7b8', label: null, status: 'disabled', error_count: 3, cooldown_until: now + 30000, last_used_at: now - 2 * DAY, created_at: now - 18 * DAY, in_cooldown: true }
  ],
  redeemCodes: [
    { id: 1, key: 'CB-DEMO-1234-5678', code_prefix: 'CB-DEMO…', amount_usd: 5, batch: 'demo', status: 'active', redeemed_by: null, created_at: now - 5 * DAY, expires_at: now + 30 * DAY, note: 'Preview code' },
    { id: 2, key: 'CB-USED-0001-0002', code_prefix: 'CB-USED…', amount_usd: 10, batch: 'demo', status: 'redeemed', redeemed_by: 1, created_at: now - 9 * DAY, expires_at: null, note: null },
    { id: 3, key: 'CB-DEAD-0000-0003', code_prefix: 'CB-DEAD…', amount_usd: 3, batch: 'spring', status: 'disabled', redeemed_by: null, created_at: now - 15 * DAY, expires_at: null, note: null }
  ],
  ledger: [
    { id: 1, user_id: 1, amount_usd: 10, kind: 'redeem', note: 'Redeemed CB-USED… (demo)', created_by: 'redeem', created_at: now - 9 * DAY },
    { id: 2, user_id: 1, amount_usd: 6, kind: 'manual', note: 'bank transfer #001', created_by: 'admin', created_at: now - 7 * DAY },
    { id: 3, user_id: 1, amount_usd: -1.5, kind: 'adjust', note: 'goodwill correction', created_by: 'admin', created_at: now - 2 * DAY },
    { id: 4, user_id: 3, amount_usd: 25, kind: 'manual', note: 'opening balance', created_by: 'admin', created_at: now - 12 * DAY }
  ],
  deposits: [],
  audit: [
    { id: 1, at_ms: now - 2 * DAY, actor: 'admin', action: 'settings.update', target_type: null, target_id: null, detail: { registration_enabled: true }, ip: '203.0.113.10' },
    { id: 2, at_ms: now - 1 * DAY, actor: 'admin', action: 'auth.login', target_type: null, target_id: null, detail: { username: 'admin' }, ip: '203.0.113.10' }
  ],
  identities: {
    1: [{ provider: 'github', email: 'demo@example.com', email_verified: true, login: 'demo', created_at: now - 30 * DAY, last_used_at: now - HOUR }],
    3: []
  },
  userSessions: new Map(),
  adminSessions: new Map(),
  pendingAdmin: new Map(),
  adminEnrolled: false,
  logs: []
};

/* ---- Mock models (prices are preview data, not a live quote) ------------- */
const MODELS = [
  { id: 'gpt-4.1', pricing_available: true, input_price_usd_per_mtok: 2.0, output_price_usd_per_mtok: 8.0, cached_price_usd_per_mtok: 0.5 },
  { id: 'gpt-4.1-mini', pricing_available: true, input_price_usd_per_mtok: 0.4, output_price_usd_per_mtok: 1.6, cached_price_usd_per_mtok: 0.1 },
  { id: 'gpt-4o-mini', pricing_available: true, input_price_usd_per_mtok: 0.15, output_price_usd_per_mtok: 0.6, cached_price_usd_per_mtok: 0.075 },
  { id: 'o3-mini', pricing_available: true, input_price_usd_per_mtok: 1.1, output_price_usd_per_mtok: 4.4, cached_price_usd_per_mtok: 0.55 },
  {
    id: 'claude-sonnet-4', pricing_available: true,
    input_price_usd_per_mtok: 3.0, output_price_usd_per_mtok: 15.0, cached_price_usd_per_mtok: 0.3, cache_write_price_usd_per_mtok: 3.75
  },
  {
    id: 'claude-opus-4', pricing_available: true,
    input_price_usd_per_mtok: 15.0, output_price_usd_per_mtok: 75.0, cached_price_usd_per_mtok: 1.5, cache_write_price_usd_per_mtok: 18.75
  },
  { id: 'gemini-2.5-pro', pricing_available: true, input_price_usd_per_mtok: 1.25, output_price_usd_per_mtok: 10.0, cached_price_usd_per_mtok: 0.3125 },
  { id: 'gemini-2.5-flash', pricing_available: true, input_price_usd_per_mtok: 0.3, output_price_usd_per_mtok: 2.5, cached_price_usd_per_mtok: 0.075 },
  {
    id: 'deepseek-v3',
    pricing_available: true,
    input_price_usd_per_mtok: 0.27, output_price_usd_per_mtok: 1.1, cached_price_usd_per_mtok: 0.07,
    off_peak: { input_price_usd_per_mtok: 0.135, output_price_usd_per_mtok: 0.55, cached_price_usd_per_mtok: 0.035 },
    schedule: {
      timezone: 'UTC',
      peak: [{ days: [1, 2, 3, 4, 5], start: '01:00', end: '04:00' }, { days: [1, 2, 3, 4, 5], start: '06:00', end: '10:00' }],
      holidays: [],
      peak_rule: 'Listed rates apply during peak windows; off_peak rates apply at all other times.'
    }
  },
  { id: 'deepseek-r1', pricing_available: true, input_price_usd_per_mtok: 0.55, output_price_usd_per_mtok: 2.19, cached_price_usd_per_mtok: 0.14 },
  { id: 'qwen3-235b', pricing_available: true, input_price_usd_per_mtok: 0.2, output_price_usd_per_mtok: 0.6, cached_price_usd_per_mtok: 0.05 },
  { id: 'glm-4.6', pricing_available: true, input_price_usd_per_mtok: 0.6, output_price_usd_per_mtok: 2.2, cached_price_usd_per_mtok: 0.11 },
  { id: 'kimi-k2', pricing_available: true, input_price_usd_per_mtok: 0.6, output_price_usd_per_mtok: 2.5, cached_price_usd_per_mtok: 0.15 },
  { id: 'llama-4-maverick', pricing_available: true, input_price_usd_per_mtok: 0.27, output_price_usd_per_mtok: 0.85, cached_price_usd_per_mtok: 0.1 },
  { id: 'grok-4', pricing_available: true, input_price_usd_per_mtok: 3.0, output_price_usd_per_mtok: 15.0, cached_price_usd_per_mtok: 0.75 },
  { id: 'minimax-m2', pricing_available: true, input_price_usd_per_mtok: 0.3, output_price_usd_per_mtok: 1.2, cached_price_usd_per_mtok: 0.03 },
  { id: 'gemini-2.5-pro-1m-preview', pricing_available: true, input_price_usd_per_mtok: 2.5, output_price_usd_per_mtok: 15.0, cached_price_usd_per_mtok: 0.625 },
  { id: 'internal-preview', pricing_available: false, input_price_usd_per_mtok: null, output_price_usd_per_mtok: null, cached_price_usd_per_mtok: null }
];

function priceFor(model) {
  const entry = MODELS.find((item) => item.id === model);
  if (!entry || !entry.pricing_available) return { input: 1, output: 3 };
  const useOffPeak = entry.off_peak && rand() < 0.35;
  const rates = useOffPeak ? entry.off_peak : entry;
  return { input: rates.input_price_usd_per_mtok, output: rates.output_price_usd_per_mtok };
}

const LOG_MODELS = ['gpt-4.1', 'gpt-4o-mini', 'claude-sonnet-4', 'claude-opus-4', 'gemini-2.5-pro', 'deepseek-v3', 'qwen3-235b', 'kimi-k2'];
const CHANNEL_FOR = { gpt: 1, o: 1, claude: 2, gemini: 1, deepseek: 3, qwen: 1, kimi: 1, glm: 1, llama: 1, grok: 1, minimax: 1 };

function channelFor(model) {
  const prefix = String(model).split(/[-.]/)[0];
  const id = CHANNEL_FOR[prefix] || 1;
  const channel = state.channels.find((item) => item.id === id) || state.channels[0];
  return channel;
}

/* ---- Seed deterministic request logs for the last 14 days ---------------- */
(function seedLogs() {
  const dayStart = startOfToday();
  let id = 0;
  for (let d = 13; d >= 0; d -= 1) {
    const day = dayStart - d * DAY;
    const count = d === 0 ? 14 : 12 + Math.floor(rand() * 9);
    for (let i = 0; i < count; i += 1) {
      const user = rand() < 0.72 ? state.users[0] : state.users[2];
      const key = user.id === 1 ? (rand() < 0.86 ? state.keys[0] : state.keys[1]) : state.keys[2];
      const model = LOG_MODELS[Math.floor(rand() * LOG_MODELS.length)];
      const channel = channelFor(model);
      const prompt = 120 + Math.floor(rand() * 3800);
      const completion = 30 + Math.floor(rand() * 900);
      const cached = Math.floor(prompt * (rand() < 0.4 ? rand() * 0.5 : 0));
      const total = prompt + completion;
      const rates = priceFor(model);
      const cost = Math.round(((prompt * rates.input + completion * rates.output) / 1e6) * 1e8) / 1e8;
      const failed = rand() < 0.07;
      const status = failed ? (rand() < 0.5 ? 429 : 502) : 200;
      const latency = 280 + Math.floor(rand() * 4200);
      const stream = rand() < 0.55 ? 1 : 0;
      const span = d === 0 ? Math.max(MINUTE, now - dayStart - 5 * MINUTE) : 24 * HOUR;
      const created = Math.min(day + Math.floor(((i + 0.5) * span) / count) + Math.floor(rand() * Math.min(300000, span / count / 2)), now - 1000);
      id += 1;
      state.logs.push({
        id,
        request_id: 'req_' + (800000 + id * 37).toString(36) + Math.floor(rand() * 1e6).toString(36),
        user_id: user.id,
        token_id: key.id,
        token_name: key.name,
        channel_id: channel.id,
        channel_name: channel.name,
        model,
        upstream_model: model,
        prompt_tokens: prompt,
        completion_tokens: failed ? 0 : completion,
        cached_tokens: cached,
        total_tokens: failed ? prompt : total,
        cost_usd: failed ? 0 : cost,
        latency_ms: latency,
        ttft_ms: stream && !failed ? Math.floor(latency * 0.28) : null,
        stream,
        status_code: status,
        error_code: failed ? (status === 429 ? 'rate_limited' : 'service_unavailable') : null,
        error: failed ? (status === 429 ? 'upstream rate limit' : 'upstream returned 502') : null,
        client_ip: user.id === 1 ? '203.0.113.42' : '203.0.113.77',
        created_at: Math.min(created, now - 1000)
      });
    }
  }
  state.logs.sort((a, b) => a.created_at - b.created_at);
})();

/* ---- Mock helpers -------------------------------------------------------- */

function send(res, status, payload, headers = {}) {
  const body = payload === undefined ? '' : typeof payload === 'string' ? payload : JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': typeof payload === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers
  });
  res.end(body);
}
const okErr = (res, status, message, type = 'http_error') => send(res, status, { error: { message, type } });

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        return resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        return resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function bearer(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : '';
}

function authUser(req) {
  const token = bearer(req);
  const userId = state.userSessions.get(token);
  if (!userId) return null;
  return state.users.find((u) => u.id === userId) || null;
}

function authAdmin(req) {
  const token = bearer(req);
  if (!token || !state.adminSessions.has(token)) return null;
  return state.adminSessions.get(token);
}

function publicUser(user) {
  return {
    id: user.id,
    uid: user.uid,
    username: user.username,
    nickname: user.nickname,
    email: user.email,
    role: user.role,
    status: user.status,
    quota_usd: user.quota_usd,
    used_usd: user.used_usd,
    remaining_usd: user.quota_usd > 0 ? Math.max(0, user.quota_usd - user.used_usd) : null,
    balance_usd: user.balance_usd,
    rpm: user.rpm,
    models: user.models,
    expires_at: user.expires_at,
    note: user.note,
    created_at: user.created_at,
    last_login_at: user.last_login_at,
    last_seen_at: user.last_seen_at
  };
}

function adminUserRow(user) {
  return { ...publicUser(user), key_count: state.keys.filter((key) => key.user_id === user.id).length };
}

function keyRow(key) {
  return { ...key };
}

function audit(actor, action, target_type = null, target_id = null, detail = null) {
  state.audit.unshift({
    id: nextId(),
    at_ms: Date.now(),
    actor: actor || 'admin',
    action,
    target_type,
    target_id,
    detail,
    ip: '127.0.0.1'
  });
}

function newSession(user) {
  const token = 'usc_mock_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  state.userSessions.set(token, user.id);
  user.last_login_at = Date.now();
  user.last_seen_at = Date.now();
  return token;
}

function newAdminSession(username) {
  const token = 'adm_mock_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  state.adminSessions.set(token, username || 'admin');
  return token;
}

function billingFor(user) {
  const ledgers = state.ledger.filter((item) => item.user_id === user.id).sort((a, b) => b.created_at - a.created_at);
  const totalTopped = ledgers.filter((item) => item.amount_usd > 0).reduce((sum, item) => sum + item.amount_usd, 0);
  const userLogs = state.logs.filter((row) => row.user_id === user.id && row.status_code === 200);
  const totalSpent = userLogs.reduce((sum, row) => sum + row.cost_usd, 0);
  const reserved = user.reserved_usd || 0;
  return {
    balance_usd: user.balance_usd,
    reserved_usd: reserved,
    available_usd: Math.max(0, user.balance_usd - reserved),
    quota_usd: user.quota_usd,
    used_usd: user.used_usd,
    total_topped_up_usd: Math.round(totalTopped * 1e6) / 1e6,
    total_spent_usd: Math.round(totalSpent * 1e6) / 1e6,
    can_call: user.balance_usd - reserved > 0 && user.status === 'active',
    redeem_enabled: true,
    ledger: { total: ledgers.length, data: ledgers.slice(0, 50) }
  };
}

function statsFor(user, tokenId) {
  const todayStart = startOfToday();
  const rows = state.logs.filter((row) => row.user_id === user.id && (!tokenId || String(row.token_id) === String(tokenId)));
  const good = rows.filter((row) => row.status_code < 400);
  const sum = (list, field) => list.reduce((total, row) => total + (Number(row[field]) || 0), 0);
  const bucket = (list) => ({
    requests: list.length,
    prompt_tokens: sum(list, 'prompt_tokens'),
    completion_tokens: sum(list, 'completion_tokens'),
    total_tokens: sum(list, 'total_tokens'),
    cost: Math.round(sum(good.filter((row) => list.includes(row)), 'cost_usd') * 1e8) / 1e8,
    errors: list.filter((row) => row.status_code >= 400).length
  });
  const daily = [];
  for (let d = 13; d >= 0; d -= 1) {
    const day = new Date(todayStart - d * DAY);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const list = rows.filter((row) => {
      const dt = new Date(row.created_at);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` === key;
    });
    const goodList = list.filter((row) => row.status_code < 400);
    daily.push({
      day: key,
      requests: list.length,
      prompt_tokens: sum(list, 'prompt_tokens'),
      completion_tokens: sum(list, 'completion_tokens'),
      tokens: sum(list, 'total_tokens'),
      cost: Math.round(sum(goodList, 'cost_usd') * 1e8) / 1e8,
      errors: list.filter((row) => row.status_code >= 400).length
    });
  }
  const since7 = now - 7 * DAY;
  const modelMap = new Map();
  for (const row of rows.filter((item) => item.created_at >= since7)) {
    const entry = modelMap.get(row.model) || { model: row.model, requests: 0, tokens: 0, cost: 0 };
    entry.requests += 1;
    entry.tokens += row.total_tokens;
    entry.cost += row.status_code < 400 ? row.cost_usd : 0;
    modelMap.set(row.model, entry);
  }
  const byModel = [...modelMap.values()].sort((a, b) => b.cost - a.cost).slice(0, 10).map((entry) => ({ ...entry, cost: Math.round(entry.cost * 1e8) / 1e8 }));
  const since30 = now - 30 * DAY;
  const keyMap = new Map();
  for (const row of rows.filter((item) => item.created_at >= since30)) {
    const entry = keyMap.get(row.token_id) || { token_id: row.token_id, token_name: row.token_name, requests: 0, tokens: 0, cost: 0, last_used_at: row.created_at };
    entry.requests += 1;
    entry.tokens += row.total_tokens;
    entry.cost += row.status_code < 400 ? row.cost_usd : 0;
    entry.last_used_at = Math.max(entry.last_used_at, row.created_at);
    keyMap.set(row.token_id, entry);
  }
  const byKey = [...keyMap.values()].sort((a, b) => b.cost - a.cost).map((entry) => ({ ...entry, cost: Math.round(entry.cost * 1e8) / 1e8 }));
  return {
    user: publicUser(user),
    today: bucket(rows.filter((row) => row.created_at >= todayStart)),
    all_time: {
      requests: rows.length,
      total_tokens: sum(rows, 'total_tokens'),
      cost: Math.round(sum(good, 'cost_usd') * 1e8) / 1e8,
      errors: rows.filter((row) => row.status_code >= 400).length
    },
    daily,
    by_model: byModel,
    by_key: byKey
  };
}

/* ------------------------------------------------------------------------- */
/* Mock API router                                                           */
/* ------------------------------------------------------------------------- */

async function handleMock(req, res, url) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const query = Object.fromEntries(url.searchParams.entries());
  const body = method === 'GET' || method === 'HEAD' ? {} : await readBody(req);

  /* ---- Public ---- */
  if (pathname === '/health' && method === 'GET') {
    return send(res, 200, { ok: true, name: 'berryuiki-api', time: new Date().toISOString(), status: 'operational' });
  }
  if (pathname === '/api/public/config' && method === 'GET') return send(res, 200, state.config);
  if (pathname === '/api/public/models' && method === 'GET') {
    return send(res, 200, { data: MODELS, billing_window_rule: 'request_start', note: 'Preview data from the local mock server.' });
  }
  if (pathname === '/api/auth/session' && method === 'GET') {
    const user = authUser(req);
    if (!user) return okErr(res, 401, 'Not signed in', 'auth_error');
    return send(res, 200, { user: { id: user.id, username: user.username, role: user.role }, expires_at: Date.now() + 30 * DAY });
  }
  if (pathname === '/api/auth/email/code' && method === 'POST') {
    return send(res, 202, { ok: true });
  }
  if (pathname === '/api/auth/register' && method === 'POST') {
    if (!state.config.registration_enabled) return okErr(res, 403, 'Registration is closed', 'registration_closed');
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) return okErr(res, 400, 'Invalid username', 'invalid_request');
    if (password.length < state.config.password_min_length) return okErr(res, 400, 'Password is too short', 'invalid_request');
    if (state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) return okErr(res, 409, 'Username is already taken', 'conflict');
    const user = {
      id: nextId(), uid: (Math.floor(Math.random() * 1e16)).toString(16).toUpperCase().padStart(16, '0').slice(0, 16),
      username, nickname: null, email: body.email || null, email_verified: !!body.email, password, role: 'user', status: 'active',
      quota_usd: 0, balance_usd: Number(state.config.signup_bonus_usd) || 0, used_usd: 0, reserved_usd: 0, rpm: Number(state.config.signup_rpm) || 0,
      models: '', expires_at: null, note: null, created_at: Date.now(), last_login_at: Date.now(), last_seen_at: Date.now()
    };
    state.users.push(user);
    state.identities[user.id] = [];
    const session = newSession(user);
    return send(res, 201, { session, expires_in_ms: 30 * DAY, user: publicUser(user) });
  }
  if (pathname === '/api/auth/email/reset' && method === 'POST') {
    return send(res, 200, { ok: true });
  }
  if (pathname.startsWith('/api/auth/oauth/') && pathname.endsWith('/start')) {
    return send(res, 302, '', { location: '/console/#/?oauth_error=oauth_disabled' });
  }
  if (pathname === '/api/auth/oauth/exchange' && method === 'POST') {
    return okErr(res, 401, 'OAuth is not configured in the local preview', 'auth_error');
  }

  /* ---- Account auth ---- */
  if (pathname === '/api/user/login' && method === 'POST') {
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = state.users.find((u) => u.username.toLowerCase() === username);
    if (!user || user.password !== password) return okErr(res, 401, 'Invalid username or password', 'auth_error');
    if (user.status === 'disabled') return okErr(res, 403, 'Account has been disabled', 'permission_error');
    const session = newSession(user);
    return send(res, 200, { session, expires_in_ms: 30 * DAY, user: publicUser(user) });
  }

  /* ---- Account API ---- */
  if (pathname.startsWith('/api/user/')) {
    const user = authUser(req);
    if (!user) return okErr(res, 401, 'Session required', 'auth_error');
    const sub = pathname.slice('/api/user'.length);

    if (sub === '/logout' && method === 'POST') {
      state.userSessions.delete(bearer(req));
      return send(res, 200, { ok: true });
    }
    if (sub === '/me' && method === 'GET') {
      return send(res, 200, {
        user: publicUser(user),
        problem: user.status === 'disabled' ? 'Account has been disabled' : null,
        models: MODELS.map((item) => item.id),
        email_auth_enabled: !!state.config.email_auth_enabled,
        email_verified: !!user.email_verified
      });
    }
    if (sub === '/profile' && method === 'PATCH') {
      user.nickname = body.nickname ? String(body.nickname).slice(0, 32) : null;
      return send(res, 200, { user: publicUser(user) });
    }
    if (sub === '/change-password' && method === 'POST') {
      if (String(body.current_password || '') !== user.password) return okErr(res, 403, 'Current password is wrong', 'permission_error');
      if (String(body.new_password || '').length < state.config.password_min_length) return okErr(res, 400, 'Password is too short', 'invalid_request');
      user.password = String(body.new_password);
      return send(res, 200, { ok: true });
    }
    if (sub === '/password' && method === 'POST') {
      if (String(body.new_password || '').length < state.config.password_min_length) return okErr(res, 400, 'Password is too short', 'invalid_request');
      user.password = String(body.new_password);
      return send(res, 200, { ok: true });
    }
    if (sub === '/email/verify' && method === 'POST') {
      if (body.code) {
        if (String(body.current_password || '') !== user.password) return okErr(res, 403, 'Current password is wrong', 'permission_error');
        user.email = String(body.email || '').trim() || user.email;
        user.email_verified = true;
        return send(res, 200, { ok: true });
      }
      return send(res, 202, { ok: true });
    }
    if (sub === '/keys' && method === 'GET') {
      return send(res, 200, { data: state.keys.filter((key) => key.user_id === user.id).map(keyRow) });
    }
    if (sub === '/keys' && method === 'POST') {
      const key = {
        id: nextId(), user_id: user.id,
        name: String(body.name || 'key-' + Date.now().toString(36)).slice(0, 64),
        key_prefix: 'sk-demo-…' + Math.random().toString(16).slice(2, 6),
        status: 'active',
        quota_usd: Number(body.quota_usd) || 0,
        used_usd: 0,
        rpm: body.rpm === undefined || body.rpm === null ? user.rpm : Number(body.rpm) || 0,
        models: String(body.models || ''),
        expires_at: body.expires_at === undefined ? null : body.expires_at,
        note: body.note || null,
        created_at: Date.now(),
        last_used_at: null
      };
      state.keys.push(key);
      const plaintext = 'sk-demo-' + Math.random().toString(36).slice(2, 18);
      return send(res, 200, { key: plaintext, token: keyRow(key) });
    }
    const keyMatch = /^\/keys\/(\d+)$/.exec(sub);
    if (keyMatch) {
      const key = state.keys.find((item) => item.id === Number(keyMatch[1]) && item.user_id === user.id);
      if (!key) return okErr(res, 404, 'Key not found', 'not_found');
      if (method === 'PATCH') {
        for (const field of ['name', 'status', 'quota_usd', 'rpm', 'models', 'expires_at', 'note']) {
          if (body[field] !== undefined) key[field] = body[field];
        }
        return send(res, 200, { token: keyRow(key) });
      }
      if (method === 'DELETE') {
        state.keys = state.keys.filter((item) => item.id !== key.id);
        return send(res, 200, { ok: true });
      }
    }
    if (sub === '/stats' && method === 'GET') {
      return send(res, 200, statsFor(user, query.token_id));
    }
    if (sub === '/logs' && method === 'GET') {
      let rows = state.logs.filter((row) => row.user_id === user.id);
      if (query.token_id) rows = rows.filter((row) => String(row.token_id) === String(query.token_id));
      if (query.model) rows = rows.filter((row) => String(row.model).toLowerCase().includes(String(query.model).toLowerCase()));
      if (query.status === 'ok') rows = rows.filter((row) => row.status_code < 400);
      if (query.status === 'error') rows = rows.filter((row) => row.status_code >= 400);
      if (query.from) rows = rows.filter((row) => row.created_at >= Number(query.from));
      if (query.to) rows = rows.filter((row) => row.created_at < Number(query.to));
      rows = [...rows].sort((a, b) => b.created_at - a.created_at);
      const limit = Math.min(Number(query.limit) || 50, 200);
      const offset = Math.max(Number(query.offset) || 0, 0);
      const data = rows.slice(offset, offset + limit).map((row) => ({
        id: row.id, request_id: row.request_id, token_id: row.token_id, token_name: row.token_name, model: row.model,
        prompt_tokens: row.prompt_tokens, completion_tokens: row.completion_tokens, cached_tokens: row.cached_tokens,
        total_tokens: row.total_tokens, cost_usd: row.cost_usd, latency_ms: row.latency_ms, ttft_ms: row.ttft_ms,
        stream: row.stream, status_code: row.status_code, error_code: row.error_code, created_at: row.created_at
      }));
      return send(res, 200, { total: rows.length, data });
    }
    if (sub === '/billing' && method === 'GET') {
      return send(res, 200, billingFor(user));
    }
    if (sub === '/redeem' && method === 'POST') {
      const code = String(body.code || '').trim().toUpperCase();
      const entry = state.redeemCodes.find((item) => item.key.toUpperCase() === code);
      if (!entry) return okErr(res, 404, 'Unknown redeem code', 'not_found');
      if (entry.status === 'redeemed') return okErr(res, 409, 'Code has already been redeemed', 'conflict');
      if (entry.status === 'disabled') return okErr(res, 410, 'Code was disabled', 'gone');
      if (entry.expires_at && entry.expires_at < Date.now()) return okErr(res, 410, 'Code has expired', 'gone');
      entry.status = 'redeemed';
      entry.redeemed_by = user.id;
      user.balance_usd = Math.round((user.balance_usd + entry.amount_usd) * 1e6) / 1e6;
      state.ledger.unshift({ id: nextId(), user_id: user.id, amount_usd: entry.amount_usd, kind: 'redeem', note: 'Redeemed ' + entry.code_prefix + ' (' + entry.batch + ')', created_by: 'redeem', created_at: Date.now() });
      audit(user.username, 'redeem', 'redeem_code', entry.id, { amount_usd: entry.amount_usd });
      return send(res, 200, { ok: true, amount_usd: entry.amount_usd, balance_usd: user.balance_usd });
    }
    if (sub === '/deposit/config' && method === 'GET') {
      return send(res, 200, { enabled: true, provider: 'nowpayments', asset: 'usdt', network: 'trc20', min_usd: 10, max_usd: 1000 });
    }
    if (sub === '/deposit/crypto' && method === 'POST') {
      const amount = Number(body.amount_usd);
      if (!Number.isFinite(amount) || amount < 10 || amount > 1000) return okErr(res, 400, 'Amount must be between 10 and 1000', 'invalid_request');
      const deposit = {
        id: nextId(), user_id: user.id, amount_usd: amount, asset: 'usdt', network: 'trc20', status: 'pending',
        pay_address: 'TDEMO' + Math.random().toString(36).slice(2, 14).toUpperCase(), pay_amount: amount, actually_paid: null,
        txid: null, created_at: Date.now(), paid_at: null
      };
      state.deposits.unshift(deposit);
      return send(res, 200, { deposit, pay_url: null, expires_in_minutes: 40 });
    }
    if (sub === '/deposits' && method === 'GET') {
      return send(res, 200, { data: state.deposits.filter((item) => item.user_id === user.id).slice(0, 100) });
    }
    if (sub === '/sessions' && method === 'GET') {
      const current = bearer(req);
      const data = [];
      for (const [token, userId] of state.userSessions.entries()) {
        if (userId !== user.id) continue;
        data.push({ id: token.slice(-12), current: token === current, created_at: now - 2 * DAY, last_seen_at: Date.now(), expires_at: now + 28 * DAY, ip: '203.0.113.42', user_agent: token === current ? (req.headers['user-agent'] || 'Preview browser') : 'Mozilla/5.0 (Macintosh) Safari' });
      }
      return send(res, 200, { data });
    }
    const sessionMatch = /^\/sessions\/(.+)$/.exec(sub);
    if (sessionMatch && method === 'DELETE') {
      for (const [token] of state.userSessions.entries()) {
        if (token.endsWith(sessionMatch[1])) state.userSessions.delete(token);
      }
      return send(res, 200, { ok: true });
    }
    if (sub === '/identities' && method === 'GET') {
      return send(res, 200, { data: state.identities[user.id] || [], available: state.config.oauth_providers, password_set: !!user.password });
    }
    const identityMatch = /^\/identities\/(google|github)(\/start)?$/.exec(sub);
    if (identityMatch) {
      const provider = identityMatch[1];
      if (identityMatch[2] && method === 'POST') {
        return okErr(res, 501, 'OAuth is not configured in the local preview', 'not_implemented');
      }
      if (!identityMatch[2] && method === 'DELETE') {
        state.identities[user.id] = (state.identities[user.id] || []).filter((item) => item.provider !== provider);
        return send(res, 200, { ok: true });
      }
    }
    return okErr(res, 404, 'Not found: ' + method + ' ' + pathname);
  }

  /* ---- Admin API ---- */
  if (pathname.startsWith('/admin/api/')) {
    const sub = pathname.slice('/admin/api'.length);

    if (sub === '/auth/state' && method === 'GET') return send(res, 200, { enrolled: state.adminEnrolled });
    if (sub === '/enroll/start' && method === 'POST') {
      if (!String(body.key || '').trim()) return okErr(res, 401, 'Wrong admin key');
      if (state.adminEnrolled) return okErr(res, 409, 'Two-factor is already enrolled');
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" shape-rendering="crispEdges"><rect width="21" height="21" fill="#fff"/><g fill="#000">' +
        '<rect x="1" y="1" width="7" height="7"/><rect x="13" y="1" width="7" height="7"/><rect x="1" y="13" width="7" height="7"/>' +
        '<rect x="3" y="3" width="3" height="3" fill="#fff"/><rect x="15" y="3" width="3" height="3" fill="#fff"/><rect x="3" y="15" width="3" height="3" fill="#fff"/>' +
        '<rect x="9" y="1" width="1" height="1"/><rect x="11" y="2" width="1" height="1"/><rect x="9" y="4" width="1" height="1"/><rect x="9" y="6" width="1" height="1"/>' +
        '<rect x="10" y="9" width="2" height="2"/><rect x="1" y="9" width="1" height="1"/><rect x="4" y="9" width="1" height="1"/><rect x="6" y="11" width="1" height="1"/>' +
        '<rect x="9" y="11" width="1" height="1"/><rect x="11" y="10" width="1" height="1"/><rect x="13" y="9" width="1" height="1"/><rect x="15" y="11" width="1" height="1"/><rect x="17" y="9" width="2" height="1"/><rect x="19" y="12" width="1" height="1"/>' +
        '<rect x="9" y="13" width="1" height="1"/><rect x="11" y="15" width="1" height="1"/><rect x="13" y="14" width="1" height="1"/><rect x="15" y="16" width="1" height="1"/><rect x="18" y="15" width="1" height="1"/>' +
        '<rect x="10" y="18" width="1" height="1"/><rect x="13" y="18" width="1" height="1"/><rect x="16" y="19" width="1" height="1"/><rect x="19" y="17" width="1" height="1"/><rect x="19" y="19" width="1" height="1"/>' +
        '</g></svg>';
      return send(res, 200, { secret: 'JBSWY3DPEHPK3PXP', otpauth_url: 'otpauth://totp/BerryUIKI:admin?secret=JBSWY3DPEHPK3PXP&issuer=BerryUIKI', qr_svg: svg });
    }
    if (sub === '/enroll/confirm' && method === 'POST') {
      if (!String(body.key || '').trim()) return okErr(res, 401, 'Wrong admin key');
      if (!/^\d{6}$/.test(String(body.code || '').trim())) return okErr(res, 400, 'That code did not match the secret');
      state.adminEnrolled = true;
      const session = newAdminSession('admin');
      audit('admin', 'auth.enroll');
      return send(res, 200, { ok: true, session, expires_at: Date.now() + 12 * HOUR });
    }
    if (sub === '/login' && method === 'POST') {
      if (!state.adminEnrolled) return okErr(res, 409, 'Two-factor is not enrolled yet');
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const user = state.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
      if (!user || user.password !== password || user.role !== 'admin') return okErr(res, 401, 'Wrong username or password', 'auth_error');
      const pending = 'pad_mock_' + Math.random().toString(36).slice(2);
      state.pendingAdmin.set(pending, username);
      return send(res, 200, { ok: true, pending, username: user.username });
    }
    if (sub === '/login/code' && method === 'POST') {
      const pending = String(body.pending || '');
      if (!state.pendingAdmin.has(pending)) return okErr(res, 401, 'Login expired, start again', 'auth_error');
      if (!/^\d{6}$/.test(String(body.code || '').trim())) return okErr(res, 401, 'Invalid or already used code', 'auth_error');
      const username = state.pendingAdmin.get(pending);
      state.pendingAdmin.delete(pending);
      const session = newAdminSession(username);
      audit(username, 'auth.login', null, null, { username });
      return send(res, 200, { ok: true, session, expires_at: Date.now() + 12 * HOUR, username });
    }

    const adminName = authAdmin(req);
    if (!adminName) return okErr(res, 401, 'Admin authentication required', 'auth_error');

    if (sub === '/logout' && method === 'POST') {
      state.adminSessions.delete(bearer(req));
      return send(res, 200, { ok: true });
    }
    if (sub === '/overview' && method === 'GET') {
      const todayStart = startOfToday();
      const good = state.logs.filter((row) => row.status_code < 400);
      const sum = (list, field) => list.reduce((total, row) => total + (Number(row[field]) || 0), 0);
      const todayAll = state.logs.filter((row) => row.created_at >= todayStart);
      const todayGood = todayAll.filter((row) => row.status_code < 400);
      const daily = [];
      for (let d = 13; d >= 0; d -= 1) {
        const day = new Date(todayStart - d * DAY);
        const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
        const list = state.logs.filter((row) => {
          const dt = new Date(row.created_at);
          return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` === key;
        });
        daily.push({
          day: key, requests: list.length,
          prompt_tokens: sum(list, 'prompt_tokens'),
          completion_tokens: sum(list, 'completion_tokens'),
          tokens: sum(list, 'total_tokens'),
          cost: Math.round(sum(list.filter((row) => row.status_code < 400), 'cost_usd') * 1e8) / 1e8,
          errors: list.filter((row) => row.status_code >= 400).length
        });
      }
      const byModelMap = new Map();
      for (const row of state.logs.filter((item) => item.created_at >= now - 7 * DAY)) {
        const entry = byModelMap.get(row.model) || { model: row.model, requests: 0, tokens: 0, cost: 0 };
        entry.requests += 1;
        entry.tokens += row.total_tokens;
        entry.cost += row.status_code < 400 ? row.cost_usd : 0;
        byModelMap.set(row.model, entry);
      }
      const byModel = [...byModelMap.values()].sort((a, b) => b.cost - a.cost).slice(0, 10).map((entry) => ({ ...entry, cost: Math.round(entry.cost * 1e8) / 1e8 }));
      const activeUsers = new Set();
      for (const row of state.logs.filter((item) => item.created_at >= todayStart)) activeUsers.add(row.user_id);
      const redeemed = state.redeemCodes.filter((item) => item.status === 'redeemed');
      const activeCodes = state.redeemCodes.filter((item) => item.status === 'active' && (!item.expires_at || item.expires_at > Date.now()));
      return send(res, 200, {
        today: {
          requests: todayAll.length,
          prompt_tokens: sum(todayAll, 'prompt_tokens'),
          completion_tokens: sum(todayAll, 'completion_tokens'),
          total_tokens: sum(todayAll, 'total_tokens'),
          cost: Math.round(sum(todayGood, 'cost_usd') * 1e8) / 1e8,
          errors: todayAll.filter((row) => row.status_code >= 400).length
        },
        all_time: {
          requests: state.logs.length,
          total_tokens: sum(state.logs, 'total_tokens'),
          cost: Math.round(sum(good, 'cost_usd') * 1e8) / 1e8,
          errors: state.logs.filter((row) => row.status_code >= 400).length
        },
        channels: { active: state.channels.filter((item) => item.status === 'active').length, disabled: state.channels.filter((item) => item.status !== 'active').length },
        tokens: { active: state.keys.filter((item) => item.status === 'active').length },
        users: {
          total: state.users.length,
          active_today: activeUsers.size,
          quota_total_usd: state.users.reduce((total, item) => total + (Number(item.quota_usd) || 0), 0),
          used_total_usd: state.users.reduce((total, item) => total + (Number(item.used_usd) || 0), 0),
          balance_total_usd: Math.round(state.users.reduce((total, item) => total + (Number(item.balance_usd) || 0), 0) * 1e6) / 1e6,
          keys_without_owner: state.keys.filter((item) => !item.user_id).length
        },
        billing: {
          redeemed_codes: redeemed.length,
          redeemed_total_usd: redeemed.reduce((total, item) => total + item.amount_usd, 0),
          codes: {
            active: { count: activeCodes.length, amount_usd: activeCodes.reduce((total, item) => total + item.amount_usd, 0) },
            redeemed: { count: redeemed.length, amount_usd: redeemed.reduce((total, item) => total + item.amount_usd, 0) }
          }
        },
        daily,
        by_model: byModel
      });
    }

    /* Accounts */
    if (sub === '/users' && method === 'GET') {
      const search = String(query.search || '').trim().toLowerCase();
      let rows = state.users.slice();
      if (search) {
        rows = rows.filter((user) => {
          if (String(user.username).toLowerCase().includes(search)) return true;
          if (user.nickname && String(user.nickname).toLowerCase().includes(search)) return true;
          if (user.email && String(user.email).toLowerCase().includes(search)) return true;
          if (search.startsWith('#') && String(user.id) === search.slice(1)) return true;
          if (/^\d+$/.test(search) && String(user.id) === search) return true;
          if (/^[0-9a-f]{4,}$/i.test(search) && String(user.uid).toLowerCase().startsWith(search)) return true;
          return false;
        });
      }
      const limit = Math.min(Number(query.limit) || 50, 500);
      const offset = Math.max(Number(query.offset) || 0, 0);
      return send(res, 200, { data: rows.slice(offset, offset + limit).map(adminUserRow) });
    }
    if (sub === '/users' && method === 'POST') {
      const username = String(body.username || '').trim();
      if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) return okErr(res, 400, 'Invalid username', 'invalid_request');
      if (state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) return okErr(res, 409, 'Username is already taken', 'conflict');
      if (String(body.password || '').length < 8) return okErr(res, 400, 'Password is too short', 'invalid_request');
      const user = {
        id: nextId(), uid: (Math.floor(Math.random() * 1e16)).toString(16).toUpperCase().padStart(16, '0').slice(0, 16),
        username, nickname: body.nickname || null, email: body.email || null, email_verified: false, password: String(body.password),
        role: body.role === 'admin' ? 'admin' : 'user', status: 'active',
        quota_usd: Number(body.quota_usd) || 0, balance_usd: Number(body.balance_usd) || 0, used_usd: 0, reserved_usd: 0,
        rpm: Number(body.rpm) || 0, models: String(body.models || ''), expires_at: body.expires_at ?? null, note: body.note || null,
        created_at: Date.now(), last_login_at: null, last_seen_at: null
      };
      state.users.push(user);
      state.identities[user.id] = [];
      if (user.balance_usd > 0) state.ledger.unshift({ id: nextId(), user_id: user.id, amount_usd: user.balance_usd, kind: 'manual', note: 'Opening balance', created_by: adminName, created_at: Date.now() });
      audit(adminName, 'users.create', 'user', user.id, { username });
      return send(res, 200, { user: adminUserRow(user) });
    }
    const adminUserMatch = /^\/users\/(\d+)$/.exec(sub);
    if (adminUserMatch) {
      const user = state.users.find((item) => item.id === Number(adminUserMatch[1]));
      if (!user) return okErr(res, 404, 'Account not found', 'not_found');
      if (method === 'GET') {
        const keys = state.keys.filter((key) => key.user_id === user.id).map(keyRow);
        const stats = statsFor(user);
        stats.recent = state.logs.filter((row) => row.user_id === user.id).sort((a, b) => b.created_at - a.created_at).slice(0, 8);
        return send(res, 200, { user: adminUserRow(user), keys, stats });
      }
      if (method === 'PATCH') {
        for (const field of ['username', 'nickname', 'email', 'role', 'status', 'quota_usd', 'used_usd', 'rpm', 'models', 'expires_at', 'note']) {
          if (body[field] !== undefined) user[field] = body[field];
        }
        if (body.password) user.password = String(body.password);
        if (user.status === 'disabled') {
          for (const [token, userId] of state.userSessions.entries()) if (userId === user.id) state.userSessions.delete(token);
        }
        audit(adminName, 'users.update', 'user', user.id, { username: user.username });
        return send(res, 200, { user: adminUserRow(user) });
      }
      if (method === 'DELETE') {
        state.users = state.users.filter((item) => item.id !== user.id);
        state.keys = state.keys.filter((key) => key.user_id !== user.id);
        audit(adminName, 'users.delete', 'user', user.id, { username: user.username });
        return send(res, 200, { ok: true });
      }
    }
    const adminUserAction = /^\/users\/(\d+)\/(sessions\/revoke|topup|topups)$/.exec(sub);
    if (adminUserAction) {
      const user = state.users.find((item) => item.id === Number(adminUserAction[1]));
      if (!user) return okErr(res, 404, 'Account not found', 'not_found');
      const action = adminUserAction[2];
      if (action === 'sessions/revoke' && method === 'POST') {
        for (const [token, userId] of state.userSessions.entries()) if (userId === user.id) state.userSessions.delete(token);
        audit(adminName, 'users.sessions.revoke', 'user', user.id);
        return send(res, 200, { ok: true });
      }
      if (action === 'topup' && method === 'POST') {
        const amount = Number(body.amount_usd);
        if (!Number.isFinite(amount) || amount === 0) return okErr(res, 400, 'amount_usd is required', 'invalid_request');
        const applied = amount < 0 ? -Math.min(user.balance_usd, Math.abs(amount)) : amount;
        user.balance_usd = Math.round((user.balance_usd + applied) * 1e6) / 1e6;
        const row = { id: nextId(), user_id: user.id, amount_usd: applied, kind: 'manual', note: body.note || null, created_by: adminName, created_at: Date.now() };
        state.ledger.unshift(row);
        audit(adminName, 'users.topup', 'user', user.id, { amount_usd: applied });
        return send(res, 200, { balance_usd: user.balance_usd, topup: row });
      }
      if (action === 'topups' && method === 'GET') {
        const rows = state.ledger.filter((item) => item.user_id === user.id);
        return send(res, 200, { total: rows.length, data: rows });
      }
    }

    /* Channels */
    if (sub === '/channels' && method === 'GET') {
      const data = state.channels.map((channel) => {
        const keys = state.channelKeys.filter((key) => key.channel_id === channel.id);
        return { ...channel, key_total: keys.length, key_usable: keys.filter((key) => key.status === 'active' && !key.in_cooldown).length };
      });
      return send(res, 200, { data });
    }
    if (sub === '/channels' && method === 'POST') {
      const channel = {
        id: nextId(), name: String(body.name || 'channel'), type: body.type === 'anthropic' ? 'anthropic' : 'openai',
        base_url: String(body.base_url || ''), models: String(body.models || '*'), model_map: body.model_map || {},
        priority: Number(body.priority) || 0, weight: Number(body.weight) || 1, status: body.status === 'disabled' ? 'disabled' : 'active',
        timeout_ms: Number(body.timeout_ms) || 120000, extra: body.extra || {}, notes: body.notes || null,
        created_at: Date.now(), updated_at: Date.now()
      };
      state.channels.push(channel);
      audit(adminName, 'channels.create', 'channel', channel.id, { name: channel.name });
      return send(res, 200, { id: channel.id });
    }
    const channelMatch = /^\/channels\/(\d+)$/.exec(sub);
    if (channelMatch) {
      const channel = state.channels.find((item) => item.id === Number(channelMatch[1]));
      if (!channel) return okErr(res, 404, 'Channel not found', 'not_found');
      if (method === 'PUT') {
        for (const field of ['name', 'type', 'base_url', 'models', 'model_map', 'priority', 'weight', 'status', 'timeout_ms', 'extra', 'notes']) {
          if (body[field] !== undefined) channel[field] = body[field];
        }
        channel.status = body.status === 'disabled' ? 'disabled' : 'active';
        channel.updated_at = Date.now();
        audit(adminName, 'channels.update', 'channel', channel.id, { name: channel.name });
        return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') {
        state.channels = state.channels.filter((item) => item.id !== channel.id);
        state.channelKeys = state.channelKeys.filter((key) => key.channel_id !== channel.id);
        audit(adminName, 'channels.delete', 'channel', channel.id, { name: channel.name });
        return send(res, 200, { ok: true });
      }
    }
    const channelKeysMatch = /^\/channels\/(\d+)\/keys$/.exec(sub);
    if (channelKeysMatch) {
      const channel = state.channels.find((item) => item.id === Number(channelKeysMatch[1]));
      if (!channel) return okErr(res, 404, 'Channel not found', 'not_found');
      if (method === 'GET') {
        return send(res, 200, { data: state.channelKeys.filter((key) => key.channel_id === channel.id) });
      }
      if (method === 'POST') {
        let list = Array.isArray(body.keys) ? body.keys : String(body.keys || '').split(/[\n,]+/);
        list = list.map((item) => String(item).trim()).filter(Boolean);
        let added = 0;
        for (const value of list) {
          state.channelKeys.push({
            id: nextId(), channel_id: channel.id,
            key: value.length > 12 ? value.slice(0, 7) + '…' + value.slice(-4) : value,
            label: body.label || null, status: 'active', error_count: 0, cooldown_until: 0,
            last_used_at: null, created_at: Date.now(), in_cooldown: false
          });
          added += 1;
        }
        audit(adminName, 'channels.keys.add', 'channel', channel.id, { added });
        return send(res, 200, { ok: true, added });
      }
    }
    const channelKeyMatch = /^\/keys\/(\d+)$/.exec(sub);
    if (channelKeyMatch) {
      const key = state.channelKeys.find((item) => item.id === Number(channelKeyMatch[1]));
      if (!key) return okErr(res, 404, 'Channel key not found', 'not_found');
      if (method === 'PATCH') {
        if (body.status) key.status = body.status;
        if (body.label !== undefined) key.label = body.label;
        if (body.reset) { key.error_count = 0; key.cooldown_until = 0; key.in_cooldown = false; }
        return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') {
        state.channelKeys = state.channelKeys.filter((item) => item.id !== key.id);
        return send(res, 200, { ok: true });
      }
    }

    /* Redeem codes */
    if (sub === '/redeem-codes' && method === 'GET') {
      let rows = state.redeemCodes.slice();
      if (query.batch) rows = rows.filter((item) => item.batch === query.batch);
      if (query.status) rows = rows.filter((item) => item.status === query.status);
      const limit = Math.min(Number(query.limit) || 50, 1000);
      const offset = Math.max(Number(query.offset) || 0, 0);
      const data = rows.slice(offset, offset + limit).map(({ key, ...rest }) => rest);
      return send(res, 200, { total: rows.length, data });
    }
    if (sub === '/redeem-codes' && method === 'POST') {
      const count = Math.min(Math.max(Number(body.count) || 0, 1), 1000);
      const amount = Number(body.amount_usd);
      if (!Number.isFinite(amount) || amount <= 0) return okErr(res, 400, 'amount_usd must be positive', 'invalid_request');
      const batch = body.batch || 'batch-' + new Date().toISOString().slice(0, 10);
      const codes = [];
      for (let i = 0; i < count; i += 1) {
        const part = () => Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X');
        const value = 'CB-' + part() + '-' + part() + '-' + part();
        codes.push(value);
        state.redeemCodes.unshift({
          id: nextId(), key: value, code_prefix: value.slice(0, 8) + '…', amount_usd: amount, batch,
          status: 'active', redeemed_by: null, created_at: Date.now(), expires_at: body.expires_at ?? null, note: body.note || null
        });
      }
      audit(adminName, 'redeem_codes.create', null, null, { batch, count, amount_usd: amount });
      return send(res, 200, { batch, count, amount_usd: amount, codes });
    }
    const redeemMatch = /^\/redeem-codes\/(\d+)$/.exec(sub);
    if (redeemMatch && method === 'PATCH') {
      const entry = state.redeemCodes.find((item) => item.id === Number(redeemMatch[1]));
      if (!entry) return okErr(res, 404, 'Redeem code not found', 'not_found');
      if (entry.status === 'redeemed') return okErr(res, 409, 'Redeemed codes cannot be changed', 'conflict');
      for (const field of ['status', 'expires_at', 'note']) if (body[field] !== undefined) entry[field] = body[field];
      audit(adminName, 'redeem_codes.update', 'redeem_code', entry.id, body);
      return send(res, 200, { ok: true });
    }

    /* Deposits (provider not connected in the preview) */
    if (sub === '/deposits' && method === 'GET') {
      return send(res, 200, { total: state.deposits.length, stats: null, data: state.deposits });
    }
    const depositAction = /^\/deposits\/(\d+)\/(credit|sync)$/.exec(sub);
    if (depositAction && method === 'POST') {
      return okErr(res, 400, 'The payment provider is not connected in the local preview', 'not_implemented');
    }

    /* Request logs */
    if (sub === '/logs' && method === 'GET') {
      let rows = state.logs.slice();
      if (query.model) rows = rows.filter((row) => String(row.model).toLowerCase().includes(String(query.model).toLowerCase()));
      if (query.status === 'ok') rows = rows.filter((row) => row.status_code < 400);
      if (query.status === 'error') rows = rows.filter((row) => row.status_code >= 400);
      if (query.token_id) rows = rows.filter((row) => String(row.token_id) === String(query.token_id));
      if (query.user_id) rows = rows.filter((row) => String(row.user_id) === String(query.user_id));
      if (query.channel_id) rows = rows.filter((row) => String(row.channel_id) === String(query.channel_id));
      rows.sort((a, b) => b.created_at - a.created_at);
      const limit = Math.min(Number(query.limit) || 50, 500);
      const offset = Math.max(Number(query.offset) || 0, 0);
      return send(res, 200, { total: rows.length, data: rows.slice(offset, offset + limit) });
    }
    if (sub === '/logs' && method === 'DELETE') {
      const before = Number(query.before);
      const beforeCount = state.logs.length;
      state.logs = before ? state.logs.filter((row) => row.created_at >= before) : [];
      audit(adminName, 'logs.purge', null, null, { before: before || null, deleted: beforeCount - state.logs.length });
      return send(res, 200, { ok: true, deleted: beforeCount - state.logs.length });
    }

    /* Settings + pricing + SMTP */
    if (sub === '/settings' && method === 'GET') {
      const prices = {};
      for (const model of MODELS) {
        if (!model.pricing_available) continue;
        const row = { input: model.input_price_usd_per_mtok, output: model.output_price_usd_per_mtok };
        if (model.cached_price_usd_per_mtok !== undefined) row.cached = model.cached_price_usd_per_mtok;
        prices[model.id] = row;
      }
      return send(res, 200, {
        site_name: state.config.site_name,
        announcement: state.config.announcement,
        model_list: MODELS.map((item) => item.id),
        prices,
        defaults: { input: 1, output: 3 },
        registration_enabled: !!state.config.registration_enabled,
        signup_bonus_usd: Number(state.config.signup_bonus_usd) || 0,
        signup_rpm: Number(state.config.signup_rpm) || 0,
        smtp: { enabled: true, host: 'smtp.example.com', port: '587', user: 'mailer@example.com', from: 'BerryUIKI API <no-reply@example.com>', password_set: true },
        mock_calls: []
      });
    }
    if (sub === '/settings' && method === 'PUT') {
      if (typeof body.site_name === 'string') state.config.site_name = body.site_name;
      if (typeof body.announcement === 'string') state.config.announcement = body.announcement;
      if (typeof body.registration_enabled === 'boolean') state.config.registration_enabled = body.registration_enabled;
      if (body.signup_bonus_usd !== undefined) state.config.signup_bonus_usd = Number(body.signup_bonus_usd) || 0;
      if (body.signup_rpm !== undefined) state.config.signup_rpm = Math.max(0, Number(body.signup_rpm) || 0);
      audit(adminName, 'settings.update', null, null, body);
      return send(res, 200, { ok: true });
    }
    if (sub === '/pricing' && method === 'PUT') {
      if (!body.prices || typeof body.prices !== 'object' || Array.isArray(body.prices)) return okErr(res, 400, 'pricing must be an object', 'invalid_request');
      audit(adminName, 'pricing.update', null, null, { patterns: Object.keys(body.prices).length });
      return send(res, 200, { ok: true, prices: body.prices });
    }
    if (sub === '/smtp' && method === 'PUT') {
      audit(adminName, 'settings.smtp', null, null, { enabled: !!body.enabled, host: body.host || '' });
      return send(res, 200, { ok: true, enabled: !!body.enabled });
    }

    /* Audit */
    if (sub === '/audit' && method === 'GET') {
      let rows = state.audit.slice();
      if (query.action) rows = rows.filter((row) => row.action === query.action);
      if (query.actor) rows = rows.filter((row) => row.actor === query.actor);
      const limit = Math.min(Number(query.limit) || 50, 500);
      const offset = Math.max(Number(query.offset) || 0, 0);
      return send(res, 200, { total: rows.length, data: rows.slice(offset, offset + limit) });
    }

    return okErr(res, 404, 'Not found: ' + method + ' ' + pathname);
  }

  return okErr(res, 404, 'Not found: ' + method + ' ' + pathname);
}

/* ------------------------------------------------------------------------- */
/* Static files + proxy                                                      */
/* ------------------------------------------------------------------------- */

function sendFile(res, baseDir, relativePath) {
  let target = path.resolve(baseDir, '.' + path.posix.sep + relativePath);
  if (target !== baseDir && !target.startsWith(baseDir + path.sep)) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end('Forbidden');
    return;
  }
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
  if (!fs.existsSync(target)) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  const type = TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
  fs.createReadStream(target).pipe(res);
}

function proxy(req, res, url) {
  const upstream = new URL(req.url, apiOrigin);
  const headers = { ...req.headers, host: upstream.host };
  const request = http.request(
    { hostname: upstream.hostname, port: upstream.port || 80, path: upstream.pathname + upstream.search, method: req.method, headers },
    (response) => {
      res.writeHead(response.statusCode || 502, response.headers);
      response.pipe(res);
    }
  );
  request.on('error', (error) => {
    res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { message: `Gateway not reachable at ${apiOrigin.host}: ${error.message}`, type: 'bad_gateway' } }));
  });
  req.pipe(request);
}

const API_PREFIXES = ['/health', '/api/', '/admin/api/', '/v1/'];

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (error) {
    res.writeHead(400).end('Bad request');
    return;
  }

  if (API_PREFIXES.some((prefix) => (prefix.endsWith('/') ? pathname.startsWith(prefix) : pathname === prefix))) {
    if (apiOrigin) return proxy(req, res, url);
    try {
      return await handleMock(req, res, url);
    } catch (error) {
      console.error(error);
      return send(res, 500, { error: { message: 'Mock server error: ' + error.message, type: 'server_error' } });
    }
  }

  if (pathname === '/console') { res.writeHead(302, { location: '/console/' }).end(); return; }
  if (pathname === '/admin') { res.writeHead(302, { location: '/admin/' }).end(); return; }
  if (pathname === '/') return sendFile(res, rootDir, 'index.html');
  if (pathname === '/console/') return sendFile(res, path.join(rootDir, 'console'), 'index.html');
  if (pathname === '/admin/') return sendFile(res, path.join(rootDir, 'admin'), 'index.html');
  if (pathname.startsWith('/assets/')) return sendFile(res, path.join(rootDir, 'assets'), pathname.slice('/assets/'.length));
  if (pathname.startsWith('/console/')) return sendFile(res, path.join(rootDir, 'console'), pathname.slice('/console/'.length));
  if (pathname.startsWith('/admin/')) return sendFile(res, path.join(rootDir, 'admin'), pathname.slice('/admin/'.length));
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Pick another one, for example: PORT=${port + 1} node scripts/dev.mjs`);
    process.exit(1);
  }
  throw error;
});

server.listen(port, () => {
  console.log('BerryUIKI API preview');
  console.log(`  Home       http://localhost:${port}/`);
  console.log(`  Console    http://localhost:${port}/console/`);
  console.log(`  Operator   http://localhost:${port}/admin/`);
  if (apiOrigin) {
    console.log(`  API proxy  ${apiOrigin.origin}`);
  } else {
    console.log('  Mock API   enabled (preview data only)');
    console.log('             console sign-in:  demo / demo12345');
    console.log('             operator sign-in: admin / demo12345 (first visit: any admin key, any 6-digit code)');
  }
});
