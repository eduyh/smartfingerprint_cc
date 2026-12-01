import type { Lang } from './i18n';
import type { GpsStatus, UrlPresetParams } from './types';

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
  return result;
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
    sid: string;
    cd: string;
    ts: number;
    gpsSt: GpsStatus;
    token: string;
  },
  lang: Lang = 'ja'
): string {
  if (lang === 'en') {
    const gpsText =
      entry.gpsSt === 'ok'
        ? 'Obtained'
        : entry.gpsSt === 'skipped'
          ? 'Not required'
          : `Unavailable (${entry.gpsSt})`;
    return [
      `Student ID: ${entry.sid}`,
      `Attendance Code: ${entry.cd || '(None)'}`,
      `Issued At: ${formatTimestampJst(entry.ts)}`,
      `Location (GPS): ${gpsText}`,
      '',
      '--- Attendance Fingerprint ---',
      entry.token,
    ].join('\n');
  }

  const gpsText =
    entry.gpsSt === 'ok'
      ? '取得済'
      : entry.gpsSt === 'skipped'
        ? '取得なし'
        : `未取得 (${entry.gpsSt})`;
  return [
    `学籍番号: ${entry.sid}`,
    `出席コード: ${entry.cd || '(未入力)'}`,
    `発行日時: ${formatTimestampJst(entry.ts)}`,
    `位置情報: ${gpsText}`,
    '',
    '--- 出席フィンガープリント ---',
    entry.token,
  ].join('\n');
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
