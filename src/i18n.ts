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
  regTitle: string;
  regDesc: string;
  regSubmitBtn: string;
  regStorageWarn: string;
  regLoopHint: string;
  regFallbackIssueBtn: string;
  regDoneTitle: string;
  regDoneSidLabel: string;
  regDoneDesc: string;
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
      '教員の指示に従ってSF1〜の文字列を所定の箇所に貼り付けてください\n（スクリーンショットではなく文字列を保存して提出してください）',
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
    qrGateExpiredTitle: 'QRコードの有効期限（90秒）が切れています',
    qrGateExpiredBody: 'このQRコードは表示から90秒以上経過しているため無効になりました。',
    qrGateExpiredHint: 'スクリーンに表示されている最新のQRコードをカメラ等で読み直してから再発行してください。',
    qrGateInvalidTitle: '無効なアクセスURLです',
    qrGateInvalidBody: 'QRコードのパラメータが破損または改変されているため発行できません。',
    qrGateInvalidHint: '教員が提示しているQRコードをカメラ等で直接読み取り直してください。',
    regTitle: '初回登録：学籍番号を入力してください',
    regDesc: '学籍番号をブラウザに保存したあと、もう一度QRコードを撮影すると自動で出席コードが発行されます。',
    regSubmitBtn: '学籍番号を登録する',
    regStorageWarn:
      'このブラウザ設定では学籍番号を保存できません。標準の「カメラ」アプリ＋通常のSafari/Chrome（プライベートモードOFF）で開き直すか、下のボタンからこのまま発行してください。',
    regLoopHint:
      '※ 何度QRを読んでもこの画面に戻る場合は、コントロールセンターの「コードスキャナー」やプライベートモードを閉じ、標準の「カメラ」アプリ（通常ブラウザ）で読み取ってください。',
    regFallbackIssueBtn: '保存できない・繰り返す場合はこのまま発行する',
    regDoneTitle: '入力完了：再び QR コードを撮影してください',
    regDoneSidLabel: '登録した学籍番号',
    regDoneDesc:
      '番号に間違いがなければ、もう一度標準の「カメラ」アプリでスクリーンのQRコードを撮影してください。次回からは読み取るだけで即座に発行されます。',
    editSidBtn: '学籍番号を修正する',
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
      'Paste the SF1... text string in the place specified by your instructor.\n(Please submit the text string itself, not a screenshot.)',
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
    qrGateExpiredTitle: 'This QR code link has expired (90s limit)',
    qrGateExpiredBody: 'More than 90 seconds have passed since this QR code was generated, so it is no longer valid.',
    qrGateExpiredHint: 'Please scan the latest QR code displayed by your instructor to continue.',
    qrGateInvalidTitle: 'Invalid QR code link',
    qrGateInvalidBody: 'The QR parameters are corrupted or invalid, so issuance is blocked.',
    qrGateInvalidHint: 'Please scan the QR code shown by your instructor again directly.',
    regTitle: 'First-Time Setup: Enter Your Student ID',
    regDesc: 'Save your Student ID in this browser first, then scan the classroom QR code again to issue automatically.',
    regSubmitBtn: 'Register Student ID',
    regStorageWarn:
      'This browser cannot save your Student ID (cookies/storage blocked). Please reopen using your standard Camera app + normal Safari/Chrome (Private mode OFF), or issue directly using the button below.',
    regLoopHint:
      'Note: If this screen keeps reappearing after scanning, avoid Control Center Code Scanner or Private mode and scan with your standard Camera app in a normal browser.',
    regFallbackIssueBtn: 'Cannot save / keeps looping? Issue now without saving',
    regDoneTitle: 'Registered: Please scan the QR code again',
    regDoneSidLabel: 'Registered Student ID',
    regDoneDesc:
      'If this Student ID is correct, scan the QR code on screen once more with your standard Camera app. Next time, scanning alone will issue automatically.',
    editSidBtn: 'Edit Student ID',
    autoIssuingTitle: 'Generating fingerprint...',
  },
};
