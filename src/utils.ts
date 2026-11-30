import type { GpsStatus, HistoryEntry, UrlPresetParams } from './types';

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

  return {
    to: rawTo.trim(),
    subj: rawSubj.trim(),
    code: normalizeInput(rawCode),
    ext: rawExt === '1' || rawExt.toLowerCase() === 'true',
  };
}

export function formatTimestampJst(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function gpsStatusLabel(st: GpsStatus): string {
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
  }
}

export function buildMailBody(entry: {
  sid: string;
  cd: string;
  ts: number;
  gpsSt: GpsStatus;
  token: string;
}): string {
  const lines = [
    `学籍番号: ${entry.sid}`,
    `出席コード: ${entry.cd || '(未入力)'}`,
    `発行日時: ${formatTimestampJst(entry.ts)}`,
    `位置情報: ${entry.gpsSt === 'ok' ? '取得済' : `未取得 (${entry.gpsSt})`}`,
    '',
    '--- 出席フィンガープリント ---',
    entry.token,
  ];
  return lines.join('\n');
}

export function buildMailtoUrl(params: {
  to: string;
  subj: string;
  sid: string;
  cd: string;
  ts: number;
  gpsSt: GpsStatus;
  token: string;
}): string {
  // メールアドレスの @ を壊さないよう宛先部分は空白・改行除去のみ行う
  const safeTo = params.to.replace(/[\r\n\s]/g, '');
  const subject = params.subj || `出席確認 (${params.sid})`;
  const body = buildMailBody(params).replace(/\n/g, '\r\n');

  const encodedSubject = encodeURIComponent(subject);
  const encodedBody = encodeURIComponent(body);
  return `mailto:${safeTo}?subject=${encodedSubject}&body=${encodedBody}`;
}

export function entryToMailBody(entry: HistoryEntry): string {
  return buildMailBody({
    sid: entry.sid,
    cd: entry.cd,
    ts: entry.ts,
    gpsSt: entry.gpsSt,
    token: entry.token,
  });
}
