import { base64UrlEncode, hmacSha256, utf8ToBytes } from './crypto';
import type { Lang } from './i18n';
import type { AttendanceMode, GpsStatus, UrlPresetParams } from './types';

export const QR_MAX_AGE_SEC = 60;

export type QrAccessStatus = 'ok' | 'missing_qr' | 'invalid_sig' | 'expired';

/**
 * 全角英数字・記号を半角に変換し、前後空白をトリムする。
 */
export function normalizeInput(value: string): string {
  const halfWidth = value
    .replace(/\u3000/g, ' ')
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  return halfWidth.trim();
}

export function parseUrlParams(search: string): UrlPresetParams {
  const params = new URLSearchParams(search);
  const rawTo = params.get('to') ?? '';
  const rawSubj = params.get('subj') ?? '';
  const rawCode = params.get('code') ?? '';
  const rawExt = params.get('ext') ?? '';
  const rawLang = (params.get('lang') ?? '').trim().toLowerCase();
  const rawMode = (params.get('mode') ?? '').trim().toLowerCase();
  const rawQt = (params.get('qt') ?? '').trim();
  const rawQs = (params.get('qs') ?? '').trim();
  const rawK = (params.get('k') ?? '').trim().toLowerCase();

  const result: UrlPresetParams = {
    to: rawTo.trim(),
    subj: rawSubj.trim(),
    code: normalizeInput(rawCode),
    ext: rawExt === '1' || rawExt.toLowerCase() === 'true',
  };

  if (rawLang === 'ja' || rawLang === 'en') {
    result.lang = rawLang;
  }
  if (rawMode === 'gps' || rawMode === 'both' || rawMode === 'otp') {
    result.mode = rawMode;
  }
  if (/^\d+$/.test(rawQt)) {
    const numQt = Number(rawQt);
    if (Number.isFinite(numQt) && numQt > 0) {
      result.qt = Math.floor(numQt);
    }
  }
  if (rawQs) {
    if (rawQs.length === 19 && /^[a-f0-9]{8}$/i.test(rawQs.slice(11))) {
      result.qs = rawQs.slice(0, 11);
      result.k = rawQs.slice(11).toLowerCase();
    } else {
      result.qs = rawQs;
    }
  }
  if (!result.k && /^[a-f0-9]{8}$/.test(rawK)) {
    result.k = rawK;
  }
  return result;
}

export function makeRefTag(secret: string, uid: string): string {
  const mac = hmacSha256(utf8ToBytes(secret), utf8ToBytes(`REF1|${uid}`));
  let hex = '';
  for (let i = 0; i < 4; i++) {
    hex += mac[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function attachRefTagToUrl(currentHref: string, tag: string): string {
  const url = new URL(currentHref);
  const safeTag = tag.toLowerCase();
  const existingQs = url.searchParams.get('qs') ?? '';
  if (existingQs.length >= 11) {
    url.searchParams.set('qs', existingQs.slice(0, 11) + safeTag);
    url.searchParams.delete('k');
  } else {
    url.searchParams.set('k', safeTag);
  }
  return url.toString();
}

export function signQrParams(params: {
  secret: string;
  mode?: AttendanceMode;
  subj: string;
  code: string;
  ext: boolean;
  qt: number;
}): string {
  const effectiveMode: AttendanceMode = params.mode === 'both' || params.mode === 'otp' ? params.mode : 'gps';
  const safeQt = Math.floor(params.qt);
  const msg = `QR1|${effectiveMode}|${params.subj.trim()}|${params.code.trim()}|${params.ext ? '1' : '0'}|${safeQt}`;
  const mac = hmacSha256(utf8ToBytes(params.secret), utf8ToBytes(msg)).subarray(0, 8);
  return base64UrlEncode(mac);
}

export function verifyQrSignature(preset: UrlPresetParams, secret: string): boolean {
  if (preset.qt === undefined || !preset.qs) return false;
  const expected = signQrParams({
    secret,
    mode: preset.mode,
    subj: preset.subj,
    code: preset.code,
    ext: preset.ext,
    qt: preset.qt,
  });
  if (expected.length !== preset.qs.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ preset.qs.charCodeAt(i);
  }
  return diff === 0;
}

export function evaluateQrAccess(
  preset: UrlPresetParams,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): QrAccessStatus {
  const hasQrParams = Boolean(preset.subj || preset.mode || preset.code || preset.qt !== undefined);
  if (!hasQrParams) {
    return 'missing_qr';
  }
  if (preset.qt !== undefined) {
    if (secret && !verifyQrSignature(preset, secret)) {
      return 'invalid_sig';
    }
    if (Math.abs(nowSec - preset.qt) > QR_MAX_AGE_SEC) {
      return 'expired';
    }
  }
  return 'ok';
}

export function formatTimestampJst(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function gpsStatusLabel(st: GpsStatus, lang: Lang = 'ja'): string {
  if (lang === 'en') {
    switch (st) {
      case 'ok':
        return 'Obtained';
      case 'denied':
        return 'Permission denied';
      case 'timeout':
        return 'Timed out';
      case 'unavailable':
        return 'Location unavailable';
      case 'unsupported':
        return 'Not supported';
      case 'skipped':
        return 'Not required (OTP mode)';
    }
  }
  switch (st) {
    case 'ok':
      return '取得成功';
    case 'denied':
      return '位置情報の利用が拒否されました';
    case 'timeout':
      return '位置情報の取得がタイムアウトしました';
    case 'unavailable':
      return '現在地を取得できませんでした';
    case 'unsupported':
      return 'このブラウザは位置情報取得に対応していません';
    case 'skipped':
      return '取得なし（動的コードモード）';
  }
}

export function buildMailBody(
  entry: {
    sid?: string;
    cd?: string;
    ts?: number;
    gpsSt?: GpsStatus;
    token: string;
  },
  _lang: Lang = 'ja'
): string {
  return entry.token;
}

export function buildMailtoUrl(
  params: {
    to: string;
    subj: string;
    sid: string;
    cd: string;
    ts: number;
    gpsSt: GpsStatus;
    token: string;
  },
  lang: Lang = 'ja'
): string {
  // メールアドレスの @ を壊さないよう宛先部分は空白・改行除去のみ行う
  const safeTo = params.to.replace(/[\r\n\s]/g, '');
  const timestamp = formatTimestampJst(params.ts);
  const subject = params.subj
    ? `${params.subj} (${timestamp})`
    : lang === 'en'
      ? `Attendance (${params.sid} / ${timestamp})`
      : `出席確認 (${params.sid} / ${timestamp})`;
  const body = buildMailBody(params, lang).replace(/\n/g, '\r\n');

  const encodedSubject = encodeURIComponent(subject);
  const encodedBody = encodeURIComponent(body);
  return `mailto:${safeTo}?subject=${encodedSubject}&body=${encodedBody}`;
}
