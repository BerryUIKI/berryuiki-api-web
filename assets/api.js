/* BerryUIKI API — session storage and same-origin API clients.
   The contract mirrors BerryUIKI/api-cowbot's endpoint shapes:
     public  /health, /api/public/*, /api/auth/*
     account /api/user/*      Authorization: Bearer usc_...
     relay   /v1/*
     admin   /admin/api/*     Authorization: Bearer adm_...
   Browser sessions are bearer tokens in localStorage; cookie sessions are
   accepted by the backend as a fallback, so state-changing requests without
   a bearer header carry X-BerryUIKI-CSRF: 1 (the backend's CSRF check). */
import { t } from './i18n.js';

const SESSION_KEY = 'bai.session';
const ADMIN_KEY = 'bai.admin.session';

function readKey(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch (error) {
    return '';
  }
}

function writeKey(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch (error) {
    /* private mode */
  }
}

export function getSession() {
  return readKey(SESSION_KEY);
}

export function setSession(value) {
  writeKey(SESSION_KEY, value);
  try {
    window.dispatchEvent(new CustomEvent('berry:session-change', { detail: { signedIn: !!value } }));
  } catch (error) {
    /* older browsers */
  }
}

export function getAdminSession() {
  return readKey(ADMIN_KEY);
}

export function setAdminSession(value) {
  writeKey(ADMIN_KEY, value);
}

export class ApiError extends Error {
  constructor(status, message, type, data) {
    super(message || `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.type = type || 'http_error';
    this.data = data || null;
  }
}

/**
 * Core request helper. `token` is sent as Authorization when present; with no
 * token a non-GET request adds the CSRF header for cookie-backed sessions.
 */
export async function request(path, { method = 'GET', body, token, signal, headers: extraHeaders } = {}) {
  const headers = { accept: 'application/json', ...(extraHeaders || {}) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  else if (method !== 'GET' && method !== 'HEAD') headers['X-BerryUIKI-CSRF'] = '1';

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal
    });
  } catch (error) {
    if (error && error.name === 'AbortError') throw error;
    throw new ApiError(0, t('common.networkError'), 'network_error');
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      data = null;
    }
  }
  if (!res.ok) {
    const message = (data && data.error && data.error.message) || (data && data.message) || `Request failed (${res.status})`;
    const type = (data && data.error && data.error.type) || (data && data.type) || 'http_error';
    throw new ApiError(res.status, message, type, data);
  }
  return data;
}

function withQuery(path, params) {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/* ---- Public + auth (no session required) -------------------------------- */
export const publicApi = {
  config: () => request('/api/public/config'),
  models: () => request('/api/public/models'),
  health: () => request('/health'),
  session: () => request('/api/auth/session'),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  emailCode: (payload) => request('/api/auth/email/code', { method: 'POST', body: payload }),
  resetPassword: (payload) => request('/api/auth/email/reset', { method: 'POST', body: payload }),
  oauthExchange: (code) => request('/api/auth/oauth/exchange', { method: 'POST', body: { code } }),
  oauthStartUrl(provider, redirectUri) {
    return `/api/auth/oauth/${encodeURIComponent(provider)}/start?redirect_uri=${encodeURIComponent(redirectUri)}`;
  }
};

/* ---- Account API (/api/user/*) ------------------------------------------ */
export const userApi = {
  login: (username, password) => request('/api/user/login', { method: 'POST', body: { username, password } }),
  logout: () => request('/api/user/logout', { method: 'POST', token: getSession() }),
  me: () => request('/api/user/me', { token: getSession() }),
  updateProfile: (nickname) => request('/api/user/profile', { method: 'PATCH', body: { nickname }, token: getSession() }),
  changePassword: (current_password, new_password) =>
    request('/api/user/change-password', { method: 'POST', body: { current_password, new_password }, token: getSession() }),
  setPassword: (new_password) => request('/api/user/password', { method: 'POST', body: { new_password }, token: getSession() }),
  emailVerifyStart: (email) => request('/api/user/email/verify', { method: 'POST', body: { email }, token: getSession() }),
  emailVerifyConfirm: (email, code, current_password) =>
    request('/api/user/email/verify', { method: 'POST', body: { email, code, current_password }, token: getSession() }),
  keys: () => request('/api/user/keys', { token: getSession() }),
  createKey: (payload) => request('/api/user/keys', { method: 'POST', body: payload, token: getSession() }),
  updateKey: (id, payload) => request(`/api/user/keys/${id}`, { method: 'PATCH', body: payload, token: getSession() }),
  deleteKey: (id) => request(`/api/user/keys/${id}`, { method: 'DELETE', token: getSession() }),
  stats: (params) => request(withQuery('/api/user/stats', params), { token: getSession() }),
  logs: (params) => request(withQuery('/api/user/logs', params), { token: getSession() }),
  billing: (params) => request(withQuery('/api/user/billing', params), { token: getSession() }),
  redeem: (code) => request('/api/user/redeem', { method: 'POST', body: { code }, token: getSession() }),
  depositConfig: () => request('/api/user/deposit/config', { token: getSession() }),
  createDeposit: (amount_usd, idempotencyKey) =>
    request('/api/user/deposit/crypto', {
      method: 'POST',
      body: { amount_usd },
      token: getSession(),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined
    }),
  deposits: (params) => request(withQuery('/api/user/deposits', params), { token: getSession() }),
  sessions: () => request('/api/user/sessions', { token: getSession() }),
  revokeSession: (id) => request(`/api/user/sessions/${id}`, { method: 'DELETE', token: getSession() }),
  identities: () => request('/api/user/identities', { token: getSession() }),
  startIdentityLink: (provider, redirect_uri) =>
    request(`/api/user/identities/${encodeURIComponent(provider)}/start`, { method: 'POST', body: { redirect_uri }, token: getSession() }),
  unlinkIdentity: (provider) => request(`/api/user/identities/${encodeURIComponent(provider)}`, { method: 'DELETE', token: getSession() })
};

/* ---- Admin API (/admin/api/*) ------------------------------------------- */
function adminRequest(sub, opts = {}) {
  const { auth = true, ...rest } = opts;
  return request('/admin/api' + sub, auth ? { ...rest, token: getAdminSession() } : rest);
}

export const adminApi = {
  state: () => adminRequest('/auth/state', { auth: false }),
  enrollStart: (key) => adminRequest('/enroll/start', { method: 'POST', body: { key }, auth: false }),
  enrollConfirm: (key, code) => adminRequest('/enroll/confirm', { method: 'POST', body: { key, code }, auth: false }),
  login: (username, password) => adminRequest('/login', { method: 'POST', body: { username, password }, auth: false }),
  loginCode: (pending, code) => adminRequest('/login/code', { method: 'POST', body: { pending, code }, auth: false }),
  logout: () => adminRequest('/logout', { method: 'POST' }),
  overview: () => adminRequest('/overview'),
  users: (params) => adminRequest(withQuery('/users', params)),
  user: (id) => adminRequest(`/users/${id}`),
  createUser: (payload) => adminRequest('/users', { method: 'POST', body: payload }),
  updateUser: (id, payload) => adminRequest(`/users/${id}`, { method: 'PATCH', body: payload }),
  deleteUser: (id) => adminRequest(`/users/${id}`, { method: 'DELETE' }),
  revokeUserSessions: (id) => adminRequest(`/users/${id}/sessions/revoke`, { method: 'POST' }),
  topupUser: (id, amount_usd, note) => adminRequest(`/users/${id}/topup`, { method: 'POST', body: { amount_usd, note } }),
  userTopups: (id, params) => adminRequest(withQuery(`/users/${id}/topups`, params)),
  channels: () => adminRequest('/channels'),
  createChannel: (payload) => adminRequest('/channels', { method: 'POST', body: payload }),
  updateChannel: (id, payload) => adminRequest(`/channels/${id}`, { method: 'PUT', body: payload }),
  deleteChannel: (id) => adminRequest(`/channels/${id}`, { method: 'DELETE' }),
  channelKeys: (id) => adminRequest(`/channels/${id}/keys`),
  addChannelKeys: (id, keys, label) => adminRequest(`/channels/${id}/keys`, { method: 'POST', body: { keys, label } }),
  updateKey: (id, payload) => adminRequest(`/keys/${id}`, { method: 'PATCH', body: payload }),
  deleteKey: (id) => adminRequest(`/keys/${id}`, { method: 'DELETE' }),
  redeemCodes: (params) => adminRequest(withQuery('/redeem-codes', params)),
  createRedeemCodes: (payload) => adminRequest('/redeem-codes', { method: 'POST', body: payload }),
  updateRedeemCode: (id, payload) => adminRequest(`/redeem-codes/${id}`, { method: 'PATCH', body: payload }),
  deposits: (params) => adminRequest(withQuery('/deposits', params)),
  creditDeposit: (id, amount_usd, note) => adminRequest(`/deposits/${id}/credit`, { method: 'POST', body: { amount_usd, note } }),
  syncDeposit: (id) => adminRequest(`/deposits/${id}/sync`, { method: 'POST' }),
  tokens: (params) => adminRequest(withQuery('/tokens', params)),
  logs: (params) => adminRequest(withQuery('/logs', params)),
  purgeLogs: (before) => adminRequest(before ? `/logs?before=${Number(before)}` : '/logs', { method: 'DELETE' }),
  settings: () => adminRequest('/settings'),
  updateSettings: (payload) => adminRequest('/settings', { method: 'PUT', body: payload }),
  updatePricing: (prices) => adminRequest('/pricing', { method: 'PUT', body: { prices } }),
  updateSmtp: (payload) => adminRequest('/smtp', { method: 'PUT', body: payload }),
  audit: (params) => adminRequest(withQuery('/audit', params))
};
