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
import { detectInitialLang, saveLang, STUDENT_MESSAGES, type Lang } from './i18n';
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

const langJaBtn = getEl<HTMLButtonElement>('lang-ja-btn');
const langEnBtn = getEl<HTMLButtonElement>('lang-en-btn');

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
let currentLang: Lang = detectInitialLang(preset.lang);
let currentEntry: HistoryEntry | null = null;
let currentIsRestored = false;
let isIssuing = false;
let gpsAbortController: AbortController | null = null;

function msg() {
  return STUDENT_MESSAGES[currentLang];
}

function applyLanguage(lang: Lang): void {
  currentLang = lang;
  saveLang(lang);
  const m = msg();

  document.documentElement.lang = lang;
  document.title = m.docTitle;
  langJaBtn.classList.toggle('active', lang === 'ja');
  langEnBtn.classList.toggle('active', lang === 'en');

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((node) => {
    const key = node.dataset.i18n as keyof typeof m | undefined;
    if (!key) return;
    const val = m[key];
    if (typeof val === 'string') {
      node.textContent = val;
    }
  });

  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-i18n-placeholder]').forEach((node) => {
    const key = node.dataset.i18nPlaceholder as keyof typeof m | undefined;
    if (!key) return;
    const val = m[key];
    if (typeof val === 'string') {
      node.placeholder = val;
    }
  });

  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((node) => {
    const key = node.dataset.i18nAria as keyof typeof m | undefined;
    if (!key) return;
    const val = m[key];
    if (typeof val === 'string') {
      node.setAttribute('aria-label', val);
    }
  });

  issueBtnLabel.textContent = isIssuing ? m.issueBtnAcquiring : m.issueBtnIdle;

  if (currentEntry) {
    showResult(currentEntry, currentIsRestored);
  }
  renderHistory(loadHistory());
}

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
  if (history.length > 0) {
    currentEntry = history[0];
    currentIsRestored = true;
  }

  applyLanguage(currentLang);
}

function showError(text: string): void {
  formError.textContent = text;
  formError.classList.remove('hidden');
}

function clearError(): void {
  formError.textContent = '';
  formError.classList.add('hidden');
}

function gpsWarningAdvice(st: GpsStatus): string {
  const adv = msg().gpsAdvice;
  switch (st) {
    case 'denied':
      return adv.denied;
    case 'timeout':
      return adv.timeout;
    case 'unavailable':
      return adv.unavailable;
    case 'unsupported':
      return adv.unsupported;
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
  const m = msg();
  currentEntry = entry;
  currentIsRestored = isRestored;
  resultSection.classList.remove('hidden');
  restoredBadge.classList.toggle('hidden', !isRestored);
  copyFeedback.textContent = '';

  if (entry.gpsSt !== 'ok') {
    gpsWarning.classList.remove('hidden');
    gpsWarningTitle.textContent = m.gpsWarningTitle(gpsStatusLabel(entry.gpsSt, currentLang));
    gpsWarningDetail.textContent = gpsWarningAdvice(entry.gpsSt);
  } else {
    gpsWarning.classList.add('hidden');
  }

  resultMeta.replaceChildren(
    createMetaItem(m.metaStudentId, entry.sid),
    createMetaItem(m.metaIssuedAt, formatTimestampJst(entry.ts)),
    createMetaItem(
      m.metaGps,
      entry.gpsSt === 'ok' && entry.lat !== undefined && entry.lng !== undefined
        ? m.gpsOkWithAcc(String(entry.acc ?? '?'))
        : m.gpsMissingWithCode(entry.gpsSt),
      entry.gpsSt === 'ok' ? 'ok' : 'warn'
    ),
    createMetaItem(m.metaExt, entry.ext ? m.metaExtOn : m.metaExtOff)
  );

  tokenOutput.value = entry.token;
  mailtoBtn.href = buildMailtoUrl(
    {
      to: preset.to,
      subj: preset.subj,
      sid: entry.sid,
      cd: entry.cd,
      ts: entry.ts,
      gpsSt: entry.gpsSt,
      token: entry.token,
    },
    currentLang
  );
}

function renderHistory(entries: HistoryEntry[]): void {
  if (entries.length === 0) {
    historySection.classList.add('hidden');
    historyList.replaceChildren();
    return;
  }

  const m = msg();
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
        ? m.gpsOkWithAcc(String(entry.acc ?? '?'))
        : m.gpsMissingWithCode(entry.gpsSt);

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
  const m = msg();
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
    copyFeedback.textContent = m.copySuccess(label);
  } catch {
    copyFeedback.textContent = m.copyFailure;
  }
}

async function runIssue(): Promise<void> {
  if (isIssuing) return;
  clearError();
  const m = msg();

  const sid = normalizeInput(studentIdInput.value);
  const cd = normalizeInput(classCodeInput.value);
  studentIdInput.value = sid;
  classCodeInput.value = cd;

  if (!sid) {
    showError(m.errNoStudentId);
    studentIdInput.focus();
    return;
  }

  if (!SIGN_SECRET) {
    showError(m.errNoSecret);
    return;
  }

  saveStudentId(sid);

  isIssuing = true;
  issueBtn.disabled = true;
  retryGpsBtn.disabled = true;
  skipGpsBtn.classList.add('hidden');
  skipGpsBtn.disabled = false;
  issueBtnLabel.textContent = m.issueBtnAcquiring;
  statusText.textContent = m.statusAcquiring;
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
            statusText.textContent = msg().statusLowAcc;
          }
        },
      }),
      collectClockSkewSec(ts),
      collectDeviceModel(),
      collectLowStorageFlag(),
    ]);

    window.clearTimeout(skipTimer);
    skipGpsBtn.classList.add('hidden');
    statusText.textContent = msg().statusGenerating;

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
    const text = err instanceof Error ? err.message : msg().errGenericIssue;
    showError(text);
  } finally {
    window.clearTimeout(skipTimer);
    gpsAbortController = null;
    isIssuing = false;
    issueBtn.disabled = false;
    retryGpsBtn.disabled = false;
    skipGpsBtn.classList.add('hidden');
    skipGpsBtn.disabled = false;
    issueBtnLabel.textContent = msg().issueBtnIdle;
    statusText.classList.add('hidden');
  }
}

langJaBtn.addEventListener('click', () => applyLanguage('ja'));
langEnBtn.addEventListener('click', () => applyLanguage('en'));

// 「追加の情報を含める」をオンにするたびに確認モーダルを表示
extCheckbox.addEventListener('change', () => {
  if (extCheckbox.checked) {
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
  statusText.textContent = msg().statusSkipping;
  gpsAbortController.abort();
});

copyTokenBtn.addEventListener('click', () => {
  if (!currentEntry) return;
  void copyText(currentEntry.token, msg().labelToken);
});

copyMailBtn.addEventListener('click', () => {
  if (!currentEntry) return;
  void copyText(entryToMailBody(currentEntry, currentLang), msg().labelMailBody);
});

clearHistoryBtn.addEventListener('click', () => {
  clearHistory();
  renderHistory([]);
});

initPage();
