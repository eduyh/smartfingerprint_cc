import './style.css';
import { encodeFingerprintV2, toCompactUid } from './codec';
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
  clearStudentId,
  getOrCreateDeviceUuid,
  incrementIssueSeq,
  loadStudentId,
  saveStudentId,
} from './storage';
import type { AttendanceMode, FingerprintPayload, GpsInfo, GpsStatus, IssuedResult } from './types';
import {
  attachRefTagToUrl,
  buildMailtoUrl,
  evaluateQrAccess,
  formatTimestampJst,
  gpsStatusLabel,
  makeRefTag,
  normalizeInput,
  parseUrlParams,
  QR_MAX_AGE_SEC,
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
const qrGateCard = getEl<HTMLElement>('qr-gate-card');
const qrGateTitle = getEl<HTMLHeadingElement>('qr-gate-title');
const qrGateBody = getEl<HTMLParagraphElement>('qr-gate-body');
const qrGateHint = getEl<HTMLParagraphElement>('qr-gate-hint');
const registerCard = getEl<HTMLElement>('register-card');
const registerForm = getEl<HTMLFormElement>('register-form');
const regCountdownWrap = getEl<HTMLDivElement>('reg-countdown-wrap');
const regCountdownText = getEl<HTMLSpanElement>('reg-countdown-text');
const regCountdownBar = getEl<HTMLDivElement>('reg-countdown-bar');
const regStudentIdInput = getEl<HTMLInputElement>('reg-student-id');
const regError = getEl<HTMLParagraphElement>('reg-error');
const autoStatusCard = getEl<HTMLElement>('auto-status-card');
const autoStatusText = getEl<HTMLParagraphElement>('auto-status-text');
const autoSkipGpsBtn = getEl<HTMLButtonElement>('auto-skip-gps-btn');
const issueCard = getEl<HTMLElement>('issue-card');
const form = getEl<HTMLFormElement>('issue-form');
const studentIdInput = getEl<HTMLInputElement>('student-id');
const classCodeInput = getEl<HTMLInputElement>('class-code');
const classCodeBadge = getEl<HTMLSpanElement>('class-code-badge');
const privacyItem1Body = getEl<HTMLSpanElement>('privacy-item1-body');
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
const editResultSidBtn = getEl<HTMLButtonElement>('edit-result-sid-btn');

type UiView = 'gate' | 'register' | 'auto' | 'manual' | 'result';

const preset = parseUrlParams(window.location.search);
const activeMode: AttendanceMode = preset.mode ?? 'gps';
let currentLang: Lang = detectInitialLang(preset.lang);
let currentEntry: IssuedResult | null = null;
let uiView: UiView = 'manual';
let isIssuing = false;
let gpsAbortController: AbortController | null = null;
let regCountdownTimer: number | null = null;
let qrGateResetMode = false;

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

function stopRegCountdown(): void {
  if (regCountdownTimer !== null) {
    window.clearInterval(regCountdownTimer);
    regCountdownTimer = null;
  }
}

function updateRegCountdownTick(): void {
  if (uiView !== 'register') {
    stopRegCountdown();
    return;
  }
  if (preset.qt === undefined) {
    regCountdownWrap.classList.add('hidden');
    return;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (evaluateQrAccess(preset, SIGN_SECRET, nowSec) !== 'ok') {
    stopRegCountdown();
    refreshQrGate(nowSec);
    return;
  }
  const elapsed = Math.max(0, nowSec - preset.qt);
  const remaining = Math.max(0, QR_MAX_AGE_SEC - elapsed);
  if (remaining <= 0) {
    stopRegCountdown();
    refreshQrGate(nowSec);
    return;
  }
  regCountdownWrap.classList.remove('hidden');
  regCountdownText.textContent = msg().regCountdownRemaining(remaining);
  const pct = Math.max(0, Math.min(100, (remaining / QR_MAX_AGE_SEC) * 100));
  regCountdownBar.style.width = `${pct}%`;
  regCountdownWrap.classList.toggle('is-urgent', remaining <= 15);
}

function startRegCountdown(): void {
  stopRegCountdown();
  if (preset.qt === undefined) {
    regCountdownWrap.classList.add('hidden');
    return;
  }
  updateRegCountdownTick();
  if (uiView === 'register') {
    regCountdownTimer = window.setInterval(updateRegCountdownTick, 250);
  }
}

function showView(view: UiView): void {
  uiView = view;
  if (view !== 'register') {
    stopRegCountdown();
  }
  qrGateCard.classList.toggle('hidden', view !== 'gate');
  registerCard.classList.toggle('hidden', view !== 'register');
  autoStatusCard.classList.toggle('hidden', view !== 'auto');
  issueCard.classList.toggle('hidden', view !== 'manual');
  resultSection.classList.toggle('hidden', view !== 'result');
  if (view === 'register') {
    startRegCountdown();
  }
}

function refreshQrGate(nowSec: number = Math.floor(Date.now() / 1000)): boolean {
  const m = msg();
  const status = evaluateQrAccess(preset, SIGN_SECRET, nowSec);
  if (status === 'ok') {
    qrGateResetMode = false;
    qrGateCard.classList.remove('is-error');
    return true;
  }

  inappWarning.classList.add('hidden');
  showView('gate');

  if (qrGateResetMode) {
    qrGateCard.classList.remove('is-error');
    qrGateTitle.textContent = m.qrGateResetTitle;
    qrGateBody.textContent = m.qrGateResetBody;
    qrGateHint.textContent = m.qrGateResetHint;
    return false;
  }

  qrGateCard.classList.toggle('is-error', status !== 'missing_qr');

  if (status === 'expired') {
    qrGateTitle.textContent = m.qrGateExpiredTitle;
    qrGateBody.textContent = m.qrGateExpiredBody;
    qrGateHint.textContent = m.qrGateExpiredHint;
  } else if (status === 'invalid_sig') {
    qrGateTitle.textContent = m.qrGateInvalidTitle;
    qrGateBody.textContent = m.qrGateInvalidBody;
    qrGateHint.textContent = m.qrGateInvalidHint;
  } else {
    qrGateTitle.textContent = m.qrGateMissingTitle;
    qrGateBody.textContent = m.qrGateMissingBody;
    qrGateHint.textContent = m.qrGateMissingHint;
  }
  return false;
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

  privacyItem1Body.textContent =
    (activeMode === 'otp' ? m.privacyItem1BodyOtp : m.privacyItem1Body) +
    (preset.ext ? m.privacyItem1ExtSentence : '');

  issueBtnLabel.textContent = isIssuing
    ? activeMode === 'otp'
      ? m.statusGenerating
      : m.issueBtnAcquiring
    : m.issueBtnIdle;

  if (currentEntry) {
    showResult(currentEntry);
  }
  if (uiView === 'gate') {
    refreshQrGate();
  } else if (uiView === 'register') {
    updateRegCountdownTick();
  }
}

function openRegisterView(prefillSid: string): void {
  currentEntry = null;
  regError.textContent = '';
  regError.classList.add('hidden');
  regStudentIdInput.value = prefillSid;
  showView('register');
}

function initPage(): void {
  applyModeConfig();

  const savedSid = loadStudentId();
  if (savedSid) {
    studentIdInput.value = savedSid;
  }
  if (preset.code) {
    classCodeInput.value = preset.code;
  }

  const gateOk = evaluateQrAccess(preset, SIGN_SECRET) === 'ok';
  if (!gateOk) {
    uiView = 'gate';
    applyLanguage(currentLang);
    refreshQrGate();
    return;
  }

  if (SIGN_SECRET) {
    try {
      const compactUid = toCompactUid(getOrCreateDeviceUuid());
      const myRefTag = makeRefTag(SIGN_SECRET, compactUid);
      window.history.replaceState(null, '', attachRefTagToUrl(window.location.href, myRefTag));
    } catch {
      // ignore history API errors
    }
  }

  if (isInAppBrowser(navigator.userAgent)) {
    inappWarning.classList.remove('hidden');
  }

  if (!savedSid) {
    uiView = 'register';
    applyLanguage(currentLang);
    showView('register');
    return;
  }

  const canAutoIssue = activeMode === 'gps' || Boolean(preset.code);
  uiView = canAutoIssue ? 'auto' : 'manual';
  applyLanguage(currentLang);
  showView(uiView);
  if (canAutoIssue) {
    void runIssue({ auto: true });
  }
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

function createMetaItem(label: string, value: string, extraClass?: string): HTMLDivElement {
  const div = document.createElement('div');
  div.className = extraClass ? `meta-item ${extraClass}` : 'meta-item';
  const k = document.createElement('span');
  k.className = 'meta-k';
  k.textContent = label;
  const v = document.createElement('span');
  v.className = 'meta-v';
  v.textContent = value;
  div.append(k, v);
  return div;
}

function showResult(entry: IssuedResult): void {
  const m = msg();
  currentEntry = entry;
  showView('result');
  copyFeedback.textContent = '';

  // GPSのみモード時のみ未取得警告＆再発行ボタンを表示。bothモードは確認なしでそのまま進める
  if (entry.gpsSt !== 'ok' && entry.gpsSt !== 'skipped' && activeMode === 'gps') {
    gpsWarning.classList.remove('hidden');
    gpsWarningTitle.textContent = m.gpsWarningTitle(gpsStatusLabel(entry.gpsSt, currentLang));
    gpsWarningDetail.textContent = gpsWarningAdvice(entry.gpsSt);
  } else {
    gpsWarning.classList.add('hidden');
  }

  resultMeta.replaceChildren(
    createMetaItem(m.studentIdLabel, entry.sid, 'is-sid'),
    createMetaItem(m.metaIssuedAt, formatTimestampJst(entry.ts))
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

async function runIssue(opts?: { auto?: boolean }): Promise<void> {
  if (isIssuing) return;
  if (!refreshQrGate()) return;
  clearError();
  const m = msg();
  const isAuto = Boolean(opts?.auto);

  const sid = normalizeInput(studentIdInput.value);
  const cd = normalizeInput(classCodeInput.value);
  studentIdInput.value = sid;
  classCodeInput.value = cd;

  if (!sid) {
    openRegisterView('');
    return;
  }

  if ((activeMode === 'both' || activeMode === 'otp') && !cd) {
    showView('manual');
    showError(m.errNoClassCode);
    classCodeInput.focus();
    return;
  }

  if (!SIGN_SECRET) {
    showView('manual');
    showError(m.errNoSecret);
    return;
  }

  saveStudentId(sid);

  isIssuing = true;
  issueBtn.disabled = true;
  retryGpsBtn.disabled = true;
  skipGpsBtn.classList.add('hidden');
  skipGpsBtn.disabled = false;
  autoSkipGpsBtn.classList.add('hidden');
  autoSkipGpsBtn.disabled = false;

  const needGps = activeMode !== 'otp';
  const startMsg = needGps ? m.statusAcquiring : m.statusGenerating;
  issueBtnLabel.textContent = needGps ? m.issueBtnAcquiring : m.statusGenerating;
  statusText.textContent = startMsg;
  statusText.classList.remove('hidden');
  autoStatusText.textContent = startMsg;
  if (isAuto) {
    showView('auto');
  }

  const controller = new AbortController();
  gpsAbortController = controller;
  const skipTimer = needGps
    ? window.setTimeout(() => {
        if (isIssuing && !controller.signal.aborted) {
          skipGpsBtn.classList.remove('hidden');
          autoSkipGpsBtn.classList.remove('hidden');
        }
      }, 3000)
    : undefined;

  try {
    const ts = Math.floor(Date.now() / 1000);
    const ua = navigator.userAgent || '';
    const includeExt = preset.ext;

    const gpsPromise: Promise<GpsInfo> = needGps
      ? collectGps({
          signal: controller.signal,
          highHardTimeoutMs: activeMode === 'both' ? 5500 : undefined,
          lowHardTimeoutMs: activeMode === 'both' ? 3500 : undefined,
          onPhase: (phase) => {
            if (phase === 'low' && !controller.signal.aborted) {
              statusText.textContent = msg().statusLowAcc;
              autoStatusText.textContent = msg().statusLowAcc;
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
    autoSkipGpsBtn.classList.add('hidden');
    statusText.textContent = msg().statusGenerating;
    autoStatusText.textContent = msg().statusGenerating;

    const uid = toCompactUid(getOrCreateDeviceUuid());
    const myRefTag = makeRefTag(SIGN_SECRET, uid);
    const seq = incrementIssueSeq();
    const flags = collectReferenceFlags({ ua, gps, lowQuota });

    const payload: FingerprintPayload = {
      v: 2,
      sid,
      cd,
      md: activeMode,
      uid,
      seq,
      ts,
      g: gps,
      ua,
    };

    if (preset.subj) payload.sb = preset.subj;
    if (preset.qt !== undefined) payload.qt = preset.qt;
    if (preset.k && preset.k !== myRefTag) payload.rf = preset.k;
    if (skew !== undefined) payload.sk = skew;
    if (mdl) payload.mdl = mdl;
    if (flags.length > 0) payload.fl = flags;
    if (includeExt) {
      const extFp = collectExtendedFingerprint(ua, mdl);
      payload.bs = extFp.bs;
      payload.bfp = extFp.bfp;
    }

    const token = encodeFingerprintV2(payload, SIGN_SECRET);
    try {
      const nextUrl = attachRefTagToUrl(window.location.href, myRefTag);
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // ignore history API errors
    }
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
    showView('manual');
    showError(text);
  } finally {
    if (skipTimer !== undefined) window.clearTimeout(skipTimer);
    gpsAbortController = null;
    isIssuing = false;
    issueBtn.disabled = false;
    retryGpsBtn.disabled = false;
    skipGpsBtn.classList.add('hidden');
    skipGpsBtn.disabled = false;
    autoSkipGpsBtn.classList.add('hidden');
    autoSkipGpsBtn.disabled = false;
    issueBtnLabel.textContent = msg().issueBtnIdle;
    statusText.classList.add('hidden');
  }
}

langJaBtn.addEventListener('click', () => applyLanguage('ja'));
langEnBtn.addEventListener('click', () => applyLanguage('en'));

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  regStudentIdInput.blur();
  regError.textContent = '';
  regError.classList.add('hidden');
  const sid = normalizeInput(regStudentIdInput.value);
  regStudentIdInput.value = sid;
  if (!sid) {
    regError.textContent = msg().errNoStudentId;
    regError.classList.remove('hidden');
    regStudentIdInput.focus();
    return;
  }
  saveStudentId(sid);
  studentIdInput.value = sid;
  classCodeInput.value = preset.code;
  stopRegCountdown();
  void runIssue({ auto: false });
});

editResultSidBtn.addEventListener('click', () => {
  if (evaluateQrAccess(preset, SIGN_SECRET) === 'ok') {
    qrGateResetMode = false;
    openRegisterView(loadStudentId() || currentEntry?.sid || '');
    return;
  }
  clearStudentId();
  studentIdInput.value = '';
  currentEntry = null;
  qrGateResetMode = true;
  refreshQrGate();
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

function abortGpsWait(): void {
  if (!gpsAbortController || gpsAbortController.signal.aborted) return;
  skipGpsBtn.disabled = true;
  autoSkipGpsBtn.disabled = true;
  statusText.textContent = msg().statusSkipping;
  autoStatusText.textContent = msg().statusSkipping;
  gpsAbortController.abort();
}

skipGpsBtn.addEventListener('click', abortGpsWait);
autoSkipGpsBtn.addEventListener('click', abortGpsWait);

copyTokenBtn.addEventListener('click', () => {
  if (!currentEntry) return;
  void copyText(currentEntry.token, msg().labelToken);
});

initPage();
