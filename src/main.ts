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
  getOrCreateDeviceUuid,
  incrementIssueSeq,
  loadStudentId,
  saveStudentId,
} from './storage';
import type { AttendanceMode, FingerprintPayload, GpsInfo, GpsStatus, IssuedResult } from './types';
import {
  buildMailtoUrl,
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

const headerSubtitle = getEl<HTMLParagraphElement>('header-subtitle');
const modeBadge = getEl<HTMLDivElement>('mode-badge');
const inappWarning = getEl<HTMLDivElement>('inapp-warning');
const form = getEl<HTMLFormElement>('issue-form');
const studentIdInput = getEl<HTMLInputElement>('student-id');
const classCodeInput = getEl<HTMLInputElement>('class-code');
const classCodeBadge = getEl<HTMLSpanElement>('class-code-badge');
const extCheckbox = getEl<HTMLInputElement>('ext-checkbox');
const privacyItem1Body = getEl<HTMLSpanElement>('privacy-item1-body');
const extRecNote = getEl<HTMLDivElement>('ext-recommended-note');
const formError = getEl<HTMLParagraphElement>('form-error');
const issueBtn = getEl<HTMLButtonElement>('issue-btn');
const issueBtnLabel = getEl<HTMLSpanElement>('issue-btn-label');
const statusText = getEl<HTMLParagraphElement>('status-text');
const skipGpsBtn = getEl<HTMLButtonElement>('skip-gps-btn');

const resultSection = getEl<HTMLElement>('result-section');
const gpsWarning = getEl<HTMLDivElement>('gps-warning');
const gpsWarningTitle = getEl<HTMLElement>('gps-warning-title');
const gpsWarningDetail = getEl<HTMLParagraphElement>('gps-warning-detail');
const retryGpsBtn = getEl<HTMLButtonElement>('retry-gps-btn');
const resultMeta = getEl<HTMLDivElement>('result-meta');
const tokenOutput = getEl<HTMLTextAreaElement>('token-output');
const mailtoBtn = getEl<HTMLAnchorElement>('mailto-btn');
const copyTokenBtn = getEl<HTMLButtonElement>('copy-token-btn');
const copyFeedback = getEl<HTMLParagraphElement>('copy-feedback');

const extModal = getEl<HTMLDivElement>('ext-modal');
const extCancelBtn = getEl<HTMLButtonElement>('ext-cancel-btn');
const extConfirmBtn = getEl<HTMLButtonElement>('ext-confirm-btn');

const preset = parseUrlParams(window.location.search);
const activeMode: AttendanceMode = preset.mode ?? 'gps';
let currentLang: Lang = detectInitialLang(preset.lang);
let currentEntry: IssuedResult | null = null;
let isIssuing = false;
let gpsAbortController: AbortController | null = null;

function applyModeConfig(): void {
  if (activeMode === 'both' || activeMode === 'otp') {
    classCodeBadge.className = 'badge-req';
    classCodeBadge.dataset.i18n = 'badgeReq';
    classCodeInput.required = true;
    classCodeInput.inputMode = 'numeric';
    classCodeInput.dataset.i18nPlaceholder = 'classCodePlaceholderOtp';
    modeBadge.classList.remove('hidden');
    modeBadge.dataset.i18n = activeMode === 'otp' ? 'modeBadgeOtp' : 'modeBadgeBoth';
  }
  if (activeMode === 'otp') {
    headerSubtitle.dataset.i18n = 'headerSubtitleOtp';
    privacyItem1Body.dataset.i18n = 'privacyItem1BodyOtp';
  }
}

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

  issueBtnLabel.textContent = isIssuing
    ? activeMode === 'otp'
      ? m.statusGenerating
      : m.issueBtnAcquiring
    : m.issueBtnIdle;

  if (currentEntry) {
    showResult(currentEntry);
  }
}

function initPage(): void {
  applyModeConfig();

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

function showResult(entry: IssuedResult): void {
  const m = msg();
  currentEntry = entry;
  resultSection.classList.remove('hidden');
  copyFeedback.textContent = '';

  // GPSのみモード時のみ未取得警告＆再発行ボタンを表示。bothモードは確認なしでそのまま進める
  if (entry.gpsSt !== 'ok' && entry.gpsSt !== 'skipped' && activeMode === 'gps') {
    gpsWarning.classList.remove('hidden');
    gpsWarningTitle.textContent = m.gpsWarningTitle(gpsStatusLabel(entry.gpsSt, currentLang));
    gpsWarningDetail.textContent = gpsWarningAdvice(entry.gpsSt);
  } else {
    gpsWarning.classList.add('hidden');
  }

  const gpsMetaValue =
    entry.gpsSt === 'skipped'
      ? m.metaGpsSkipped
      : entry.gpsSt === 'ok' && entry.lat !== undefined && entry.lng !== undefined
        ? m.gpsOkWithAcc(String(entry.acc ?? '?'))
        : m.gpsMissingWithCode(entry.gpsSt);
  const gpsMetaTone = entry.gpsSt === 'skipped' ? undefined : entry.gpsSt === 'ok' ? 'ok' : 'warn';

  resultMeta.replaceChildren(
    createMetaItem(m.metaStudentId, entry.sid),
    createMetaItem(m.metaIssuedAt, formatTimestampJst(entry.ts)),
    createMetaItem(m.metaGps, gpsMetaValue, gpsMetaTone),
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

  if ((activeMode === 'both' || activeMode === 'otp') && !cd) {
    showError(m.errNoClassCode);
    classCodeInput.focus();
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

  const needGps = activeMode !== 'otp';
  issueBtnLabel.textContent = needGps ? m.issueBtnAcquiring : m.statusGenerating;
  statusText.textContent = needGps ? m.statusAcquiring : m.statusGenerating;
  statusText.classList.remove('hidden');

  const controller = new AbortController();
  gpsAbortController = controller;
  const skipTimer = needGps
    ? window.setTimeout(() => {
        if (isIssuing && !controller.signal.aborted) {
          skipGpsBtn.classList.remove('hidden');
        }
      }, 3000)
    : undefined;

  try {
    const ts = Math.floor(Date.now() / 1000);
    const ua = navigator.userAgent || '';
    const includeExt = extCheckbox.checked;

    const gpsPromise: Promise<GpsInfo> = needGps
      ? collectGps({
          signal: controller.signal,
          highHardTimeoutMs: activeMode === 'both' ? 5500 : undefined,
          lowHardTimeoutMs: activeMode === 'both' ? 3500 : undefined,
          onPhase: (phase) => {
            if (phase === 'low' && !controller.signal.aborted) {
              statusText.textContent = msg().statusLowAcc;
            }
          },
        })
      : Promise.resolve({ st: 'skipped' });

    const [gps, skew, mdl, lowQuota] = await Promise.all([
      gpsPromise,
      collectClockSkewSec(ts),
      collectDeviceModel(),
      collectLowStorageFlag(),
    ]);

    if (skipTimer !== undefined) window.clearTimeout(skipTimer);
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
    const entry: IssuedResult = {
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

    showResult(entry);
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    const text = err instanceof Error ? err.message : msg().errGenericIssue;
    showError(text);
  } finally {
    if (skipTimer !== undefined) window.clearTimeout(skipTimer);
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

initPage();
