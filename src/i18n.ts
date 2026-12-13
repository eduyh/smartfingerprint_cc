export type Lang = 'ja' | 'en';

const LS_LANG_KEY = 'sfp_lang';

export function detectInitialLang(urlLang?: Lang): Lang {
  if (urlLang === 'ja' || urlLang === 'en') {
    return urlLang;
  }
  try {
    const saved = window.localStorage.getItem(LS_LANG_KEY);
    if (saved === 'ja' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  }
  return 'ja';
}

export function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LS_LANG_KEY, lang);
  } catch {
    // ignore
  }
}

export interface StudentMessages {
  docTitle: string;
  headerTitle: string;
  headerSubtitle: string;
  headerSubtitleOtp: string;
  modeBadgeBoth: string;
  modeBadgeOtp: string;
  inappTitle: string;
  inappBodyBefore: string;
  inappBodyMid: string;
  inappBodyAfter: string;
  studentIdLabel: string;
  badgeReq: string;
  studentIdPlaceholder: string;
  studentIdHint: string;
  classCodeLabel: string;
  badgeOpt: string;
  classCodePlaceholder: string;
  classCodePlaceholderOtp: string;
  issueBtnIdle: string;
  issueBtnAcquiring: string;
  skipGpsBtn: string;
  statusAcquiring: string;
  statusLowAcc: string;
  statusGenerating: string;
  statusSkipping: string;
  resultTitle: string;
  retryGpsBtn: string;
  tokenLabel: string;
  tokenAriaLabel: string;
  mailtoBtn: string;
  copyTokenBtn: string;
  submitInstruction: string;
  privacyTitle: string;
  privacyItem1Label: string;
  privacyItem1Body: string;
  privacyItem1BodyOtp: string;
  privacyItem1ExtSentence: string;
  privacyItem2Label: string;
  privacyItem2Body: string;
  privacyItem3Label: string;
  privacyItem3Body: string;
  errNoStudentId: string;
  errNoClassCode: string;
  errNoSecret: string;
  errGenericIssue: string;
  metaIssuedAt: string;
  gpsWarningTitle: (statusText: string) => string;
  gpsAdvice: Record<'denied' | 'timeout' | 'unavailable' | 'unsupported', string>;
  copySuccess: (label: string) => string;
  copyFailure: string;
  labelToken: string;
  qrGateMissingTitle: string;
  qrGateMissingBody: string;
  qrGateMissingHint: string;
  qrGateExpiredTitle: string;
  qrGateExpiredBody: string;
  qrGateExpiredHint: string;
  qrGateInvalidTitle: string;
  qrGateInvalidBody: string;
  qrGateInvalidHint: string;
  qrGateResetTitle: string;
  qrGateResetBody: string;
  qrGateResetHint: string;
  regTitle: string;
  regDesc: string;
  regSubmitBtn: string;
  regCountdownRemaining: (sec: number) => string;
  editSidBtn: string;
  autoIssuingTitle: string;
}

export const STUDENT_MESSAGES: Record<Lang, StudentMessages> = {
  ja: {
    docTitle: '出席確認フィンガープリント発行',
    headerTitle: '出席確認コード発行',
    headerSubtitle: '現在地・時刻・端末情報から出席確認用のフィンガープリントを発行します。',
    headerSubtitleOtp: '出席コード・時刻・端末情報から出席確認用のフィンガープリントを発行します（位置情報不要）。',
    modeBadgeBoth: '動的ワンタイム＋GPSモード',
    modeBadgeOtp: '動的ワンタイムコードモード（GPS不使用）',
    inappTitle: '標準ブラウザで開くことを推奨します',
    inappBodyBefore: 'LINE などのアプリ内ブラウザでは、位置情報の取得や端末情報の保存が正常に動作しない場合があります。右上のメニュー等から ',
    inappBodyMid: ' または ',
    inappBodyAfter: ' で開き直してください。',
    studentIdLabel: '学籍番号',
    badgeReq: '必須',
    studentIdPlaceholder: '例: 26A1234',
    studentIdHint: '入力した学籍番号は次回以降のためブラウザに保存されます。',
    classCodeLabel: '出席コード',
    badgeOpt: '任意',
    classCodePlaceholder: '教員から指示がある場合のみ入力',
    classCodePlaceholderOtp: '黒板・スクリーンに表示された4桁の数字を入力',
    issueBtnIdle: 'フィンガープリントを発行する',
    issueBtnAcquiring: '現在地を取得中...',
    skipGpsBtn: '位置情報なしで今すぐ発行する',
    statusAcquiring: 'GPS・端末情報を取得しています（最大数秒かかります）...',
    statusLowAcc: '屋内等のため Wi-Fi / 基地局から再取得しています...',
    statusGenerating: 'フィンガープリントを生成しています...',
    statusSkipping: '位置情報なしでフィンガープリントを生成しています...',
    resultTitle: '発行結果',
    retryGpsBtn: '位置情報を許可して再発行する',
    tokenLabel: '発行されたフィンガープリント',
    tokenAriaLabel: '発行されたフィンガープリント',
    mailtoBtn: 'メール下書きに保存',
    copyTokenBtn: 'クリップボードにコピー',
    submitInstruction:
      '教員の指示に従ってSF2.〜.SF2の文字列を所定の箇所に貼り付けてください\n（スクリーンショットではなく文字列を保存して提出してください）',
    privacyTitle: '取得する情報とプライバシーについて',
    privacyItem1Label: '取得する情報',
    privacyItem1Body:
      ': 講義科目名、学籍番号、出席コード、現在地（GPS座標・精度）、発行日時、端末識別ID（ブラウザ保存）、利用ブラウザ情報。',
    privacyItem1BodyOtp:
      ': 講義科目名、学籍番号、出席コード、発行日時、端末識別ID（ブラウザ保存）、利用ブラウザ情報（このモードでは位置情報GPSは取得しません）。',
    privacyItem1ExtSentence: '画面サイズや描画特性から生成した端末特性ハッシュを含めます。',
    privacyItem2Label: '利用目的',
    privacyItem2Body: ': 授業の出欠確認および代返・改ざん等の不正防止のみに利用します。',
    privacyItem3Label: '送信先',
    privacyItem3Body: ': このページは外部サーバーへデータを一切送信しません。生成されたコードは、教員の指示に従って提出してください。',
    errNoStudentId: '学籍番号を入力してください。',
    errNoClassCode: '出席コード（画面に表示された4桁の数字）を入力してください。',
    errNoSecret: 'システム設定エラー：署名シークレットが設定されていません。管理者に連絡してください。',
    errGenericIssue: '発行処理中にエラーが発生しました。',
    metaIssuedAt: '発行日時',
    gpsWarningTitle: (statusText) => `位置情報を取得できませんでした（${statusText}）`,
    gpsAdvice: {
      denied:
        '位置情報の権限が拒否されています。ブラウザ／OSの設定からこのサイトの位置情報を「許可」に変更し、「再発行する」を押してください。（このままでも未取得記録付きで提出できます）',
      timeout:
        '屋内のため測位に時間がかかりタイムアウトしました。窓際等に移動して再試行するか、教員の指示に従いこのまま提出してください。',
      unavailable:
        '位置情報を取得できませんでした。端末の位置情報設定がオンになっているか確認してください。（このまま未取得記録付きで提出も可能です）',
      unsupported:
        'このブラウザは位置情報取得に対応していません。Safari または Chrome をお試しください。',
    },
    copySuccess: (label) => `${label}をコピーしました。`,
    copyFailure: '自動コピーに失敗しました。上の枠内を長押しして手動コピーしてください。',
    labelToken: 'フィンガープリント',
    qrGateMissingTitle: 'QRコードからアクセスしてください',
    qrGateMissingBody: '出席確認コードの発行には、教員が教室のスクリーン等に投影しているQRコードの読み取りが必要です。',
    qrGateMissingHint: 'ブックマークや履歴から開いている場合は一度閉じ、カメラ等で最新のQRコードを読み直してください。',
    qrGateExpiredTitle: 'QRコードの有効期限（60秒）が切れています',
    qrGateExpiredBody: 'このQRコードは表示から60秒以上経過しているため無効になりました。',
    qrGateExpiredHint: 'スクリーンに表示されている最新のQRコードをカメラ等で読み直してから再発行してください。',
    qrGateInvalidTitle: '無効なアクセスURLです',
    qrGateInvalidBody: 'QRコードのパラメータが破損または改変されているため発行できません。',
    qrGateInvalidHint: '教員が提示しているQRコードをカメラ等で直接読み取り直してください。',
    qrGateResetTitle: '学籍番号の登録をリセットしました',
    qrGateResetBody: '現在のQRコードの有効期限（60秒）が切れていたため、保存していた学籍番号を消去しました。',
    qrGateResetHint: 'もう一度スクリーンのQRコードを撮影すると、学籍番号の入力画面が開きます。',
    regTitle: '学籍番号を入力してください',
    regDesc: '学籍番号を入力して OK を押すと出席コードが発行されます。次回からはQRを読み取るだけで自動発行されます。',
    regSubmitBtn: 'OK（出席コードを発行する）',
    regCountdownRemaining: (sec) => `残り ${sec} 秒以内に OK を押してください`,
    editSidBtn: '学籍番号が違う場合は修正する',
    autoIssuingTitle: '自動発行しています...',
  },
  en: {
    docTitle: 'Attendance Fingerprint Generator',
    headerTitle: 'Attendance Fingerprint',
    headerSubtitle: 'Generate a verifiable attendance code from your location, timestamp, and device info.',
    headerSubtitleOtp: 'Generate a verifiable attendance code from your attendance code, timestamp, and device info (no GPS required).',
    modeBadgeBoth: 'Dynamic Code + GPS Mode',
    modeBadgeOtp: 'Dynamic Code Only Mode (No GPS)',
    inappTitle: 'Please open in your default browser',
    inappBodyBefore:
      'In-app browsers (such as LINE) may fail to obtain location or save your device ID. Open this page in ',
    inappBodyMid: ' or ',
    inappBodyAfter: ' from the menu.',
    studentIdLabel: 'Student ID',
    badgeReq: 'Required',
    studentIdPlaceholder: 'e.g. 26A1234',
    studentIdHint: 'Your Student ID is saved in your browser for next time.',
    classCodeLabel: 'Attendance Code',
    badgeOpt: 'Optional',
    classCodePlaceholder: 'Enter only if instructed by your instructor',
    classCodePlaceholderOtp: 'Enter the 4-digit number shown on screen',
    issueBtnIdle: 'Generate Fingerprint',
    issueBtnAcquiring: 'Getting location...',
    skipGpsBtn: 'Generate now without location',
    statusAcquiring: 'Fetching GPS location & device info (may take a few seconds)...',
    statusLowAcc: 'Retrying via Wi-Fi / cell network indoors...',
    statusGenerating: 'Generating fingerprint...',
    statusSkipping: 'Generating fingerprint without location...',
    resultTitle: 'Generated Result',
    retryGpsBtn: 'Allow location & regenerate',
    tokenLabel: 'Generated Fingerprint',
    tokenAriaLabel: 'Generated Fingerprint',
    mailtoBtn: 'Save to Email Draft',
    copyTokenBtn: 'Copy to Clipboard',
    submitInstruction:
      'Paste the SF2...SF2 text string in the place specified by your instructor.\n(Please submit the text string itself, not a screenshot.)',
    privacyTitle: 'Data Collection & Privacy',
    privacyItem1Label: 'Data collected',
    privacyItem1Body:
      ': Course name, student ID, attendance code, current GPS location & accuracy, timestamp, browser-stored device UUID, and browser User-Agent.',
    privacyItem1BodyOtp:
      ': Course name, student ID, attendance code, timestamp, browser-stored device UUID, and browser User-Agent (GPS location is NOT collected in this mode).',
    privacyItem1ExtSentence:
      ' A device hash derived from screen size and rendering characteristics is also included.',
    privacyItem2Label: 'Purpose',
    privacyItem2Body: ': Used solely for class attendance verification and preventing proxy submissions or tampering.',
    privacyItem3Label: 'Destination',
    privacyItem3Body:
      ': This page never sends data to any external server. Please submit the generated code as instructed by your instructor.',
    errNoStudentId: 'Please enter your Student ID.',
    errNoClassCode: 'Please enter the 4-digit attendance code shown on screen.',
    errNoSecret: 'Configuration error: signing secret is missing. Please contact your instructor.',
    errGenericIssue: 'An error occurred while generating the fingerprint.',
    metaIssuedAt: 'Issued At',
    gpsWarningTitle: (statusText) => `Could not obtain location (${statusText})`,
    gpsAdvice: {
      denied:
        'Location permission was denied. Allow location access for this site in your browser/OS settings and tap "Allow location & regenerate". (You can still submit this code as-is with the unobtained status recorded.)',
      timeout:
        'Location lookup timed out indoors. Move near a window and retry, or submit this code as instructed by your instructor.',
      unavailable:
        'Unable to determine location. Please check that Location Services are enabled on your device. (You can still submit this code.)',
      unsupported: 'Geolocation is not supported in this browser. Please try Safari or Chrome.',
    },
    copySuccess: (label) => `Copied ${label}.`,
    copyFailure: 'Auto-copy failed. Please press and hold the text box above to copy manually.',
    labelToken: 'fingerprint',
    qrGateMissingTitle: 'Please scan the classroom QR code',
    qrGateMissingBody: 'To issue an attendance code, you must open this page by scanning the QR code shown by your instructor.',
    qrGateMissingHint: 'If you opened a bookmark or browser history, close this tab and scan the latest QR code with your camera.',
    qrGateExpiredTitle: 'This QR code link has expired (60s limit)',
    qrGateExpiredBody: 'More than 60 seconds have passed since this QR code was generated, so it is no longer valid.',
    qrGateExpiredHint: 'Please scan the latest QR code displayed by your instructor to continue.',
    qrGateInvalidTitle: 'Invalid QR code link',
    qrGateInvalidBody: 'The QR parameters are corrupted or invalid, so issuance is blocked.',
    qrGateInvalidHint: 'Please scan the QR code shown by your instructor again directly.',
    qrGateResetTitle: 'Saved Student ID Cleared',
    qrGateResetBody: 'The QR code expired (60s limit), so your saved Student ID has been cleared.',
    qrGateResetHint: 'Scan the latest QR code on screen to enter the correct Student ID.',
    regTitle: 'Enter Your Student ID',
    regDesc: 'Enter your Student ID and tap OK to issue your attendance code. Next time, scanning the QR code will issue automatically.',
    regSubmitBtn: 'OK (Issue Attendance Code)',
    regCountdownRemaining: (sec) => `Tap OK within ${sec}s`,
    editSidBtn: 'Wrong Student ID? Edit & Re-register',
    autoIssuingTitle: 'Generating fingerprint...',
  },
};
