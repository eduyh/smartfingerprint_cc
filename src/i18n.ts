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
  extRecommendedNote: string;
  extCheckboxLabel: string;
  extHint: string;
  issueBtnIdle: string;
  issueBtnAcquiring: string;
  skipGpsBtn: string;
  statusAcquiring: string;
  statusLowAcc: string;
  statusGenerating: string;
  statusSkipping: string;
  resultTitle: string;
  restoredBadge: string;
  retryGpsBtn: string;
  tokenLabel: string;
  tokenAriaLabel: string;
  mailtoBtn: string;
  copyTokenBtn: string;
  copyMailBtn: string;
  historyTitle: string;
  clearHistoryBtn: string;
  historyHint: string;
  privacyTitle: string;
  privacyItem1Label: string;
  privacyItem1Body: string;
  privacyItem2Label: string;
  privacyItem2Body: string;
  privacyItem3Label: string;
  privacyItem3Body: string;
  modalTitle: string;
  modalIntroBefore: string;
  modalIntroStrong: string;
  modalIntroAfter: string;
  modalBullet1: string;
  modalBullet2: string;
  modalNote: string;
  modalCancel: string;
  modalConfirm: string;
  errNoStudentId: string;
  errNoSecret: string;
  errGenericIssue: string;
  metaStudentId: string;
  metaIssuedAt: string;
  metaGps: string;
  metaExt: string;
  metaExtOn: string;
  metaExtOff: string;
  gpsOkWithAcc: (acc: string) => string;
  gpsMissingWithCode: (st: string) => string;
  gpsWarningTitle: (statusText: string) => string;
  gpsAdvice: Record<'denied' | 'timeout' | 'unavailable' | 'unsupported', string>;
  copySuccess: (label: string) => string;
  copyFailure: string;
  labelToken: string;
  labelMailBody: string;
}

export const STUDENT_MESSAGES: Record<Lang, StudentMessages> = {
  ja: {
    docTitle: '出席確認フィンガープリント発行',
    headerTitle: '出席確認コード発行',
    headerSubtitle: '現在地・時刻・端末情報から出席確認用のフィンガープリントを発行します。',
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
    extRecommendedNote: 'この講義では「追加の情報を含める」をオンにして発行するよう案内されています。',
    extCheckboxLabel: '追加の情報を含める（端末特性ハッシュ）',
    extHint: '通常はオフです。教員の指示がある講義のみオンにしてください。',
    issueBtnIdle: 'フィンガープリントを発行する',
    issueBtnAcquiring: '現在地を取得中...',
    skipGpsBtn: '位置情報なしで今すぐ発行する',
    statusAcquiring: 'GPS・端末情報を取得しています（最大数秒かかります）...',
    statusLowAcc: '屋内等のため Wi-Fi / 基地局から再取得しています...',
    statusGenerating: 'フィンガープリントを生成しています...',
    statusSkipping: '位置情報なしでフィンガープリントを生成しています...',
    resultTitle: '発行結果',
    restoredBadge: '直近の発行を復元',
    retryGpsBtn: '位置情報を許可して再発行する',
    tokenLabel: '発行されたフィンガープリント',
    tokenAriaLabel: '発行されたフィンガープリント',
    mailtoBtn: 'メール下書きを作成',
    copyTokenBtn: 'フィンガープリントをコピー（Forms / Moodle用）',
    copyMailBtn: 'メール本文ごとコピー（Webメール用）',
    historyTitle: '直近の発行履歴（最大5件）',
    clearHistoryBtn: '履歴を消去',
    historyHint: 'ページを閉じても直近の発行結果はここに残ります。タップすると上の欄に読み込みます。',
    privacyTitle: '取得する情報とプライバシーについて',
    privacyItem1Label: '取得する情報',
    privacyItem1Body:
      ': 学籍番号、出席コード、現在地（GPS座標・精度）、発行日時、端末識別ID（ブラウザ保存）、利用ブラウザ情報。「追加の情報を含める」をオンにした場合のみ、画面サイズや描画特性から生成した端末特性ハッシュを含めます。',
    privacyItem2Label: '利用目的',
    privacyItem2Body: ': 授業の出欠確認および代返・改ざん等の不正防止のみに利用します。',
    privacyItem3Label: '送信先',
    privacyItem3Body:
      ': このページは外部サーバーへデータを一切送信しません。生成されたコードは、あなた自身のメール下書きまたはフォーム入力を通じて提出されます。',
    modalTitle: '「追加の情報を含める」の確認',
    modalIntroBefore: 'この設定を有効にすると、重複発行や不正対策のため、通常の項目に加えて以下の情報から生成した',
    modalIntroStrong: '識別用ハッシュ値',
    modalIntroAfter: 'をフィンガープリントに含めます。',
    modalBullet1: '画面解像度・ピクセル比・タイムゾーン・言語・CPUコア数等の端末仕様',
    modalBullet2: 'ブラウザの描画特性（Canvas / WebGL）から算出したハッシュ値',
    modalNote: '※ この情報は出席確認・不正防止のみに利用され、このサイトから外部サーバーへ送信されることはありません。',
    modalCancel: 'キャンセル',
    modalConfirm: '同意して有効にする',
    errNoStudentId: '学籍番号を入力してください。',
    errNoSecret: 'システム設定エラー：署名シークレットが設定されていません。管理者に連絡してください。',
    errGenericIssue: '発行処理中にエラーが発生しました。',
    metaStudentId: '学籍番号',
    metaIssuedAt: '発行日時',
    metaGps: '現在地 (GPS)',
    metaExt: '追加情報',
    metaExtOn: 'ON（含む）',
    metaExtOff: 'OFF',
    gpsOkWithAcc: (acc) => `取得済（誤差 約${acc}m）`,
    gpsMissingWithCode: (st) => `未取得（${st}）`,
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
    labelMailBody: 'メール本文',
  },
  en: {
    docTitle: 'Attendance Fingerprint Generator',
    headerTitle: 'Attendance Fingerprint',
    headerSubtitle: 'Generate a verifiable attendance code from your location, timestamp, and device info.',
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
    extRecommendedNote: 'This course asks you to enable "Include additional device info" before generating.',
    extCheckboxLabel: 'Include additional device info (device hash)',
    extHint: 'Off by default. Turn this on only when instructed by your instructor.',
    issueBtnIdle: 'Generate Fingerprint',
    issueBtnAcquiring: 'Getting location...',
    skipGpsBtn: 'Generate now without location',
    statusAcquiring: 'Fetching GPS location & device info (may take a few seconds)...',
    statusLowAcc: 'Retrying via Wi-Fi / cell network indoors...',
    statusGenerating: 'Generating fingerprint...',
    statusSkipping: 'Generating fingerprint without location...',
    resultTitle: 'Generated Result',
    restoredBadge: 'Restored latest result',
    retryGpsBtn: 'Allow location & regenerate',
    tokenLabel: 'Generated Fingerprint',
    tokenAriaLabel: 'Generated Fingerprint',
    mailtoBtn: 'Create Email Draft',
    copyTokenBtn: 'Copy Fingerprint (for Forms / Moodle)',
    copyMailBtn: 'Copy Full Email Body (for Webmail)',
    historyTitle: 'Recent History (up to 5)',
    clearHistoryBtn: 'Clear History',
    historyHint: 'Your recent codes stay saved here even if you close the page. Tap an item to load it.',
    privacyTitle: 'Data Collection & Privacy',
    privacyItem1Label: 'Data collected',
    privacyItem1Body:
      ': Student ID, attendance code, current GPS location & accuracy, timestamp, browser-stored device UUID, and browser User-Agent. Only if "Include additional device info" is enabled, a hardware/rendering hash derived from screen size and Canvas/WebGL is included.',
    privacyItem2Label: 'Purpose',
    privacyItem2Body: ': Used solely for class attendance verification and preventing proxy submissions or tampering.',
    privacyItem3Label: 'Destination',
    privacyItem3Body:
      ': This page never sends data to any external server. The generated code is submitted only when you send your email draft or paste it into your form.',
    modalTitle: 'Confirm "Include additional device info"',
    modalIntroBefore: 'Enabling this option adds an ',
    modalIntroStrong: 'identifying hash',
    modalIntroAfter: ' derived from the following attributes to help prevent duplicate or proxy submissions:',
    modalBullet1: 'Device specs such as screen resolution, pixel ratio, timezone, language, and CPU core count',
    modalBullet2: 'A hash computed from browser rendering characteristics (Canvas / WebGL)',
    modalNote:
      '* Used strictly for attendance verification and fraud prevention. Never transmitted from this site to external servers.',
    modalCancel: 'Cancel',
    modalConfirm: 'Agree & Enable',
    errNoStudentId: 'Please enter your Student ID.',
    errNoSecret: 'Configuration error: signing secret is missing. Please contact your instructor.',
    errGenericIssue: 'An error occurred while generating the fingerprint.',
    metaStudentId: 'Student ID',
    metaIssuedAt: 'Issued At',
    metaGps: 'Location (GPS)',
    metaExt: 'Extra Info',
    metaExtOn: 'ON (Included)',
    metaExtOff: 'OFF',
    gpsOkWithAcc: (acc) => `Obtained (accuracy ~${acc}m)`,
    gpsMissingWithCode: (st) => `Unavailable (${st})`,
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
    labelMailBody: 'email body',
  },
};
