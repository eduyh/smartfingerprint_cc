import type { HistoryEntry } from './types';

const COOKIE_SID_KEY = 'sfp_sid';
const LS_SID_KEY = 'sfp_sid';
const LS_UID_KEY = 'sfp_uid';
const LS_SEQ_KEY = 'sfp_seq';
const LS_HISTORY_KEY = 'sfp_history';
const MAX_HISTORY = 5;

function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const pairs = document.cookie ? document.cookie.split('; ') : [];
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx);
    if (key === name) {
      try {
        return decodeURIComponent(pair.slice(idx + 1));
      } catch {
        return '';
      }
    }
  }
  return '';
}

function writeCookie(name: string, value: string, maxAgeSec: number): void {
  if (typeof document === 'undefined') return;
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAgeSec}; path=/; SameSite=Lax${secure}`;
}

function safeLsGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLsSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // プライベートモード等でストレージ書き込みが制限された場合は無視する
  }
}

export function loadStudentId(): string {
  const fromCookie = readCookie(COOKIE_SID_KEY);
  if (fromCookie) return fromCookie;
  return safeLsGet(LS_SID_KEY) ?? '';
}

export function saveStudentId(sid: string): void {
  // 1年間保持（iOS Safari ITP の7日制限対策として localStorage にもミラー保存）
  writeCookie(COOKIE_SID_KEY, sid, 60 * 60 * 24 * 365);
  safeLsSet(LS_SID_KEY, sid);
}

function generateUuidV4(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * 端末識別UUIDを localStorage のみから取得（なければ生成・保存）。
 * IndexedDB は使用しない。
 */
export function getOrCreateDeviceUuid(): string {
  const existing = safeLsGet(LS_UID_KEY);
  if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) {
    return existing;
  }
  const created = generateUuidV4();
  safeLsSet(LS_UID_KEY, created);
  return created;
}

export function incrementIssueSeq(): number {
  const raw = safeLsGet(LS_SEQ_KEY);
  const current = raw ? parseInt(raw, 10) : 0;
  const next = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
  safeLsSet(LS_SEQ_KEY, String(next));
  return next;
}

export function loadHistory(): HistoryEntry[] {
  const raw = safeLsGet(LS_HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

export function pushHistory(entry: HistoryEntry): HistoryEntry[] {
  const list = loadHistory().filter((item) => item.token !== entry.token);
  const updated = [entry, ...list].slice(0, MAX_HISTORY);
  safeLsSet(LS_HISTORY_KEY, JSON.stringify(updated));
  return updated;
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(LS_HISTORY_KEY);
  } catch {
    // ignore
  }
}
