/* Formatting helpers shared by the console and operator pages. */
import { currentLang, t } from './i18n.js';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdExact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6 });
const intFmt = new Intl.NumberFormat('en-US');

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function money(value) {
  return usd.format(safeNumber(value));
}

/** Small amounts keep their precision ($0.000039); larger ones stay at two decimals. */
export function moneyExact(value) {
  const number = safeNumber(value);
  if (Math.abs(number) > 0 && Math.abs(number) < 1) return usdExact.format(number);
  return usd.format(number);
}

export function signedMoney(value) {
  const number = safeNumber(value);
  const text = moneyExact(Math.abs(number));
  if (number > 0) return '+' + text;
  if (number < 0) return '−' + text;
  return text;
}

export function num(value) {
  return intFmt.format(Math.round(safeNumber(value)));
}

export function compact(value) {
  const number = safeNumber(value);
  if (Math.abs(number) >= 1e9) return (number / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (Math.abs(number) >= 1e6) return (number / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (Math.abs(number) >= 1e3) return (number / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(Math.round(number));
}

export function price(value) {
  const number = safeNumber(value);
  if (number === 0) return '$0';
  if (number < 0.01) return '$' + number.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  if (number < 1) return '$' + number.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return '$' + number.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function when(ms) {
  const value = Number(ms);
  if (!value) return t('common.never');
  const diff = Date.now() - value;
  const zh = currentLang() === 'zh';
  if (diff < 0) return dateTime(value);
  const minute = 60000;
  const hour = 3600000;
  const day = 86400000;
  if (diff < minute) return zh ? '刚刚' : 'just now';
  if (diff < hour) return zh ? `${Math.floor(diff / minute)} 分钟前` : `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return zh ? `${Math.floor(diff / hour)} 小时前` : `${Math.floor(diff / hour)}h ago`;
  if (diff < 30 * day) return zh ? `${Math.floor(diff / day)} 天前` : `${Math.floor(diff / day)}d ago`;
  return dateOnly(value);
}

function pad(number) {
  return String(number).padStart(2, '0');
}

export function dateOnly(ms) {
  const value = Number(ms);
  if (!value) return '—';
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dateTime(ms) {
  const value = Number(ms);
  if (!value) return '—';
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** ISO yyyy-mm-dd for time-window math, in local time. */
export function isoDay(ms) {
  const d = new Date(Number(ms) || Date.now());
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Value for <input type="datetime-local"> */
export function toLocalInput(ms) {
  if (!ms) return '';
  const d = new Date(Number(ms));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

export function duration(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value < 0) return '—';
  if (value < 1000) return `${Math.round(value)} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}

export function pct(part, total) {
  const t0 = safeNumber(total);
  if (!t0) return '0%';
  return `${Math.round((safeNumber(part) / t0) * 100)}%`;
}

export function clientErrorLabel(code) {
  if (!code) return '—';
  const key = 'err.' + String(code);
  const label = t(key);
  return label === key ? String(code) : label;
}
