import './style.css';
import { encodeFingerprint } from './codec';
import {
  collectClockSkewSec,
  collectDeviceModel,
  collectExtendedFingerprint,
  collectGps,
  collectLowStorageFlag,
  collectReferenceFlags,
  isInAppBrowser,
} from './collectors';
import {
  clearHistory,
  getOrCreateDeviceUuid,
  incrementIssueSeq,
  loadHistory,
  loadStudentId,
  pushHistory,
  saveStudentId,
} from './storage';
import type { FingerprintPayload, GpsStatus, HistoryEntry } from './types';
import {
  buildMailtoUrl,
  entryToMailBody,
  formatTimestampJst,
  gpsStatusLabel,
  normalizeInput,
  parseUrlParams,
} from './utils';

const SIGN_SECRET = import.meta.env.VITE_SIGN_SECRET ?? '';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element #${id} not found`);
  return el as T;
}

const inappWarning = getEl<HTMLDivElement>('inapp-warning');
const form = getEl<HTMLFormElement>('issue-form');
const studentIdInput = getEl<HTMLInputElement>('student-id');
const classCodeInput = getEl<HTMLInputElement>('class-code');
const extCheckbox = getEl<HTMLInputElement>('ext-checkbox');
const extRecNote = getEl<HTMLDivElement>('ext-recommended-note');
const formError = getEl<HTMLParagraphElement>('form-error');
const issueBtn = getEl<HTMLButtonElement>('issue-btn');
const issueBtnLabel = getEl<HTMLSpanElement>('issue-btn-label');
const statusText = getEl<HTMLParagraphElement>('status-text');
const skipGpsBtn = getEl<HTMLButtonElement>('skip-gps-btn');

const resultSection = getEl<HTMLElement>('result-section');
const restoredBadge = getEl<HTMLSpanElement>('restored-badge');
const gpsWarning = getEl<HTMLDivElement>('gps-warning');
const gpsWarningTitle = getEl<HTMLElement>('gps-warning-title');
const gpsWarningDetail = getEl<HTMLParagraphElement>('gps-warning-detail');
const retryGpsBtn = getEl<HTMLButtonElement>('retry-gps-btn');
const resultMeta = getEl<HTMLDivElement>('result-meta');
const tokenOutput = getEl<HTMLTextAreaElement>('token-output');
const mailtoBtn = getEl<HTMLAnchorElement>('mailto-btn');
const copyTokenBtn = getEl<HTMLButtonElement>('copy-token-btn');
const copyMailBtn = getEl<HTMLButtonElement>('copy-mail-btn');
const copyFeedback = getEl<HTMLParagraphElement>('copy-feedback');

const historySection = getEl<HTMLElement>('history-section');
const historyList = getEl<HTMLUListElement>('history-list');
const clearHistoryBtn = getEl<HTMLButtonElement>('clear-history-btn');

const extModal = getEl<HTMLDivElement>('ext-modal');
const extCancelBtn = getEl<HTMLButtonElement>('ext-cancel-btn');
const extConfirmBtn = getEl<HTMLButtonElement>('ext-confirm-btn');

const preset = parseUrlParams(window.location.search);
let currentEntry: HistoryEntry | null = null;
let isIssuing = false;
let gpsAbortController: AbortController | null = null;

function initPage(): void {
  if (isInAppBrowser(navigator.userAgent)) {
    inappWarning.classList.remove('hidden');
  }

  const savedSid = loadStudentId();
  if (savedSid) {
    studentIdInput.value = savedSid;
  }
  if (preset.code) {
    classCodeInput.value = preset.code;
  }
  if (preset.ext) {
    extRecNote.classList.remove('hidden');
  }

  const history = loadHistory();
  renderHistory(history);
  if (history.length > 0) {
    showResult(history[0], true);
  }
}

function showError(msg: string): void {
  formError.textContent = msg;
  formError.classList.remove('hidden');
}

function clearError(): void {
  formError.textContent = '';
  formError.classList.add('hidden');
}

function gpsWarningAdvice(st: GpsStatus): string {
  switch (st) {
    case 'denied':
      return '位置情報の権限が拒否されています。ブラウザ／OSの設定からこのサイトの位置情報を「許可」に変更し、「再発行する」を押してください。（このままでも未取得記録付きで提出できます）';
    case 'timeout':
      return '屋内のため測位に時間がかかりタイムアウトしました。窓際等に移動して再試行するか、教員の指示に従いこのまま提出してください。';
    case 'unavailable':
      return '位置情報を取得できませんでした。端末の位置情報設定がオンになっているか確認してください。（このまま未取得記録付きで提出も可能です）';
    case 'unsupported':
      return 'このブラウザは位置情報取得に対応していません。Safari または Chrome をお試しください。';
    default:
      return '';
  }
}

function createMetaItem(label: string, value: string, tone?: 'ok' | 'warn'): HTMLDivElement {
  const div = document.createElement('div');
  div.className = 'meta-item';
  const k = document.createElement('span');
  k.className = 'meta-k';
  k.textContent = label;
  const v = document.createElement('span');
  v.className = tone ? `meta-v ${tone}` : 'meta-v';
  v.textContent = value;
  div.append(k, v);
  return div;
}

function showResult(entry: HistoryEntry, isRestored: boolean): void {
  currentEntry = entry;
  resultSection.classList.remove('hidden');
  restoredBadge.classList.toggle('hidden', !isRestored);
  copyFeedback.textContent = '';

  if (entry.gpsSt !== 'ok') {
    gpsWarning.classList.remove('hidden');
    gpsWarningTitle.textContent = `位置情報を取得できませんでした（${gpsStatusLabel(entry.gpsSt)}）`;
    gpsWarningDetail.textContent = gpsWarningAdvice(entry.gpsSt);
  } else {
    gpsWarning.classList.add('hidden');
  }

  resultMeta.replaceChildren(
    createMetaItem('学籍番号', entry.sid),
    createMetaItem('発行日時', formatTimestampJst(entry.ts)),
    createMetaItem(
      '現在地 (GPS)',
      entry.gpsSt === 'ok' && entry.lat !== undefined && entry.lng !== undefined
        ? `取得済（誤差 約${entry.acc ?? '?'}m）`
        : `未取得（${entry.gpsSt}）`,
      entry.gpsSt === 'ok' ? 'ok' : 'warn'
    ),
    createMetaItem('追加情報', entry.ext ? 'ON（含む）' : 'OFF')
  );

  tokenOutput.value = entry.token;
  mailtoBtn.href = buildMailtoUrl({
    to: preset.to,
    subj: preset.subj,
    sid: entry.sid,
    cd: entry.cd,
    ts: entry.ts,
    gpsSt: entry.gpsSt,
    token: entry.token,
  });
}

function renderHistory(entries: HistoryEntry[]): void {
  if (entries.length === 0) {
    historySection.classList.add('hidden');
    historyList.replaceChildren();
    return;
  }

  historySection.classList.remove('hidden');
  const nodes = entries.map((entry) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-item';

    const top = document.createElement('div');
    top.className = 'history-top';
    const left = document.createElement('span');
    left.textContent = `${entry.sid}${entry.cd ? ` / ${entry.cd}` : ''}`;
    const right = document.createElement('span');
    right.textContent = formatTimestampJst(entry.ts);
    top.append(left, right);

    const sub = document.createElement('div');
    sub.className = 'history-sub';
    sub.textContent =
      entry.gpsSt === 'ok'
        ? `GPS取得済（誤差 約${entry.acc ?? '?'}m）`
        : `GPS未取得（${entry.gpsSt}）`;

    btn.append(top, sub);
    btn.addEventListener('click', () => {
      showResult(entry, true);
      resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    li.appendChild(btn);
    return li;
  });
  historyList.replaceChildren(...nodes);
}

async function copyText(text: string, label: string): Promise<void> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    copyFeedback.textContent = `${label}をコピーしました。`;
  } catch {
    copyFeedback.textContent = '自動コピーに失敗しました。上の枠内を長押しして手動コピーしてください。';
  }
}

async function runIssue(): Promise<void> {
  if (isIssuing) return;
  clearError();

  const sid = normalizeInput(studentIdInput.value);
  const cd = normalizeInput(classCodeInput.value);
  studentIdInput.value = sid;
  classCodeInput.value = cd;

  if (!sid) {
    showError('学籍番号を入力してください。');
    studentIdInput.focus();
    return;
  }

  if (!SIGN_SECRET) {
    showError('システム設定エラー：署名シークレットが設定されていません。管理者に連絡してください。');
    return;
  }

  saveStudentId(sid);

  isIssuing = true;
  issueBtn.disabled = true;
  retryGpsBtn.disabled = true;
  skipGpsBtn.classList.add('hidden');
  skipGpsBtn.disabled = false;
  issueBtnLabel.textContent = '現在地を取得中...';
  statusText.textContent = 'GPS・端末情報を取得しています（最大数秒かかります）...';
  statusText.classList.remove('hidden');

  const controller = new AbortController();
  gpsAbortController = controller;
  const skipTimer = window.setTimeout(() => {
    if (isIssuing && !controller.signal.aborted) {
      skipGpsBtn.classList.remove('hidden');
    }
  }, 3000);

  try {
    const ts = Math.floor(Date.now() / 1000);
    const ua = navigator.userAgent || '';
    const includeExt = extCheckbox.checked;

    const [gps, skew, mdl, lowQuota] = await Promise.all([
      collectGps({
        signal: controller.signal,
        onPhase: (phase) => {
          if (phase === 'low' && !controller.signal.aborted) {
            statusText.textContent = '屋内等のため Wi-Fi / 基地局から再取得しています...';
          }
        },
      }),
      collectClockSkewSec(ts),
      collectDeviceModel(),
      collectLowStorageFlag(),
    ]);

    window.clearTimeout(skipTimer);
    skipGpsBtn.classList.add('hidden');
    statusText.textContent = 'フィンガープリントを生成しています...';

    const uid = getOrCreateDeviceUuid();
    const seq = incrementIssueSeq();
    const flags = collectReferenceFlags({ ua, gps, lowQuota });

    const payload: FingerprintPayload = {
      v: 1,
      sid,
      cd,
      uid,
      seq,
      ts,
      g: gps,
      ua,
    };

    if (skew !== undefined) payload.sk = skew;
    if (mdl) payload.mdl = mdl;
    if (flags.length > 0) payload.fl = flags;
    if (includeExt) {
      const extFp = collectExtendedFingerprint(ua, mdl);
      payload.bs = extFp.bs;
      payload.bfp = extFp.bfp;
    }

    const token = await encodeFingerprint(payload, SIGN_SECRET);
    const entry: HistoryEntry = {
      token,
      sid,
      cd,
      ts,
      gpsSt: gps.st,
      lat: gps.lat,
      lng: gps.lng,
      acc: gps.acc,
      ext: includeExt,
    };

    const updatedHistory = pushHistory(entry);
    renderHistory(updatedHistory);
    showResult(entry, false);
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '発行処理中にエラーが発生しました。';
    showError(msg);
  } finally {
    window.clearTimeout(skipTimer);
    gpsAbortController = null;
    isIssuing = false;
    issueBtn.disabled = false;
    retryGpsBtn.disabled = false;
    skipGpsBtn.classList.add('hidden');
    skipGpsBtn.disabled = false;
    issueBtnLabel.textContent = 'フィンガープリントを発行する';
    statusText.classList.add('hidden');
  }
}

// 「追加の情報を含める」をオンにするたびに確認モーダルを表示
extCheckbox.addEventListener('change', () => {
  if (extCheckbox.checked) {
    // 同意ボタンが押されるまではオフに戻してモーダルを開く
    extCheckbox.checked = false;
    extModal.classList.remove('hidden');
    extConfirmBtn.focus();
  }
});

extCancelBtn.addEventListener('click', () => {
  extCheckbox.checked = false;
  extModal.classList.add('hidden');
});

extConfirmBtn.addEventListener('click', () => {
  extCheckbox.checked = true;
  extModal.classList.add('hidden');
});

extModal.addEventListener('click', (e) => {
  if (e.target === extModal) {
    extCheckbox.checked = false;
    extModal.classList.add('hidden');
  }
});

studentIdInput.addEventListener('blur', () => {
  const sid = normalizeInput(studentIdInput.value);
  studentIdInput.value = sid;
  if (sid) {
    saveStudentId(sid);
  }
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  void runIssue();
});

retryGpsBtn.addEventListener('click', () => {
  void runIssue();
});

skipGpsBtn.addEventListener('click', () => {
  if (!gpsAbortController || gpsAbortController.signal.aborted) return;
  skipGpsBtn.disabled = true;
  statusText.textContent = '位置情報なしでフィンガープリントを生成しています...';
  gpsAbortController.abort();
});

copyTokenBtn.addEventListener('click', () => {
  if (!currentEntry) return;
  void copyText(currentEntry.token, 'フィンガープリント');
});

copyMailBtn.addEventListener('click', () => {
  if (!currentEntry) return;
  void copyText(entryToMailBody(currentEntry), 'メール本文');
});

clearHistoryBtn.addEventListener('click', () => {
  clearHistory();
  renderHistory([]);
});

initPage();
