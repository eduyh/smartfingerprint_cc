import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeSubjectHash,
  encodeFingerprint,
  encodeFingerprintV2,
  FLAG_DEFLATE_RAW,
  FLAG_UNCOMPRESSED,
  toCompactUid,
} from '../src/codec';
import { collectGps } from '../src/collectors';
import { base62Decode, base62Encode, base64UrlDecode, sha256Hex } from '../src/crypto';
import type { FingerprintPayload } from '../src/types';
import { clearStudentId, loadStudentId, saveStudentId } from '../src/storage';
import {
  attachRefTagToUrl,
  buildMailBody,
  buildMailtoUrl,
  evaluateQrAccess,
  formatTimestampJst,
  gpsStatusLabel,
  makeRefTag,
  normalizeInput,
  parseUrlParams,
  QR_MAX_AGE_SEC,
  signQrParams,
} from '../src/utils';

describe('crypto & codec', () => {
  it('computes standard SHA-256 hex digest', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('encodes payload into SF1.<payload>.<mac> format (compressed and uncompressed)', async () => {
    const payload: FingerprintPayload = {
      v: 1,
      sid: '26A0001',
      cd: 'CS101',
      sb: 'IT基礎1-10',
      md: 'otp',
      uid: '11111111-1111-4111-8111-111111111111',
      seq: 2,
      ts: 1764462000,
      g: { st: 'ok', lat: 35.68124, lng: 139.76712, acc: 18, ms: 420 },
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    };

    const tokenCompressed = await encodeFingerprint(payload, 'test-secret-123');
    const parts1 = tokenCompressed.split('.');
    expect(parts1).toHaveLength(3);
    expect(parts1[0]).toBe('SF1');
    expect(parts1[2]).toHaveLength(22);
    const bytes1 = base64UrlDecode(parts1[1]);
    expect([FLAG_DEFLATE_RAW, FLAG_UNCOMPRESSED]).toContain(bytes1[0]);

    const tokenRaw = await encodeFingerprint(payload, 'test-secret-123', { forceUncompressed: true });
    const parts2 = tokenRaw.split('.');
    expect(parts2).toHaveLength(3);
    const bytes2 = base64UrlDecode(parts2[1]);
    expect(bytes2[0]).toBe(FLAG_UNCOMPRESSED);
  });

  it('throws when secret is empty', async () => {
    const payload: FingerprintPayload = {
      v: 1,
      sid: '26A0001',
      cd: '',
      uid: '11111111-1111-4111-8111-111111111111',
      seq: 1,
      ts: 1764462000,
      g: { st: 'denied' },
      ua: 'test-ua',
    };
    await expect(encodeFingerprint(payload, '')).rejects.toThrow();
  });

  it('round-trips Base62 including leading zero bytes and encodes compact SF2.<body...>.SF2 tokens', () => {
    expect(base62Encode(new Uint8Array(0))).toBe('');
    expect(base62Decode('')).toEqual(new Uint8Array(0));

    const zeroPrefixed = new Uint8Array([0, 0, 0x21, 0xff, 0x00, 0x10]);
    const encZero = base62Encode(zeroPrefixed);
    expect(encZero.startsWith('00')).toBe(true);
    expect(base62Decode(encZero)).toEqual(zeroPrefixed);

    expect(toCompactUid('11111111-2222-4333-8444-555555555555')).toBe('1111111122');
    expect(toCompactUid('custom-uid-123')).toMatch(/^[0-9a-f]{10}$/);
    expect(computeSubjectHash('IT基礎1-10')).toBe(computeSubjectHash('　ｉｔ基礎１－１０ '));

    const otpNumeric = encodeFingerprintV2(
      {
        v: 2,
        sid: '26061309',
        cd: '0292',
        sb: 'IT基礎1-10',
        md: 'otp',
        qt: 1764461985,
        uid: '11111111-2222-4333-8444-555555555555',
        seq: 3,
        ts: 1764462000,
        g: { st: 'skipped' },
        ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
      },
      'test-secret-123'
    );
    expect(otpNumeric).toMatch(/^SF2\.[0-9A-Za-z]+\.SF2$/);
    expect(otpNumeric.length).toBeLessThanOrEqual(48);

    const alphaAndGps = encodeFingerprintV2(
      {
        v: 2,
        sid: '24w215',
        cd: '',
        sb: '情報リテラシー',
        md: 'both',
        qt: 1764461970,
        rf: 'deadbeef',
        uid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        seq: 1,
        ts: 1764462000,
        sk: 42,
        g: { st: 'ok', lat: 35.68124, lng: 139.76712, acc: 12, ms: 340 },
        ua: 'Mozilla/5.0 (Linux; Android 15) Chrome/130.0.0.0 Mobile Safari/537.36',
        bfp: '12ab34cd',
        fl: ['inapp', 'lowq'],
      },
      'test-secret-123'
    );
    expect(alphaAndGps).toMatch(/^SF2\.[0-9A-Za-z]+\.SF2$/);
    expect(alphaAndGps.length).toBeGreaterThan(otpNumeric.length);
  });
});

describe('utils', () => {
  it('normalizes full-width characters and whitespace', () => {
    expect(normalizeInput('　２６Ａ－１２３４　')).toBe('26A-1234');
  });

  it('parses URL parameters properly', () => {
    const parsed = parseUrlParams('?to=prof@example.ac.jp&subj=%E5%87%BA%E5%B8%AD&code=%EF%BC%91%EF%BC%92%EF%BC%93&ext=1');
    expect(parsed).toEqual({
      to: 'prof@example.ac.jp',
      subj: '出席',
      code: '123',
      ext: true,
    });
  });

  it('builds mailto URL preserving recipient @, including date/time in subject, and putting only the token in body', () => {
    const ts = 1764462000;
    const formattedTs = formatTimestampJst(ts);

    const url = buildMailtoUrl({
      to: 'prof@example.ac.jp',
      subj: '講義出席',
      sid: '26A1234',
      cd: 'ABCD',
      ts,
      gpsSt: 'ok',
      token: 'SF1.abc.def',
    });
    expect(url.startsWith('mailto:prof@example.ac.jp?subject=')).toBe(true);
    expect(url).toContain(encodeURIComponent(`講義出席 (${formattedTs})`));
    expect(url).toContain(`body=${encodeURIComponent('SF1.abc.def')}`);

    const urlJaDefault = buildMailtoUrl({
      to: 'prof@example.ac.jp',
      subj: '',
      sid: '26A1234',
      cd: '',
      ts,
      gpsSt: 'ok',
      token: 'SF1.abc.def',
    });
    expect(urlJaDefault).toContain(encodeURIComponent(`出席確認 (26A1234 / ${formattedTs})`));

    const body = buildMailBody({
      sid: '26A1234',
      cd: '',
      ts,
      gpsSt: 'denied',
      token: 'SF1.abc.def',
    });
    expect(body).toBe('SF1.abc.def');
  });

  it('parses ?lang=en / ?lang=ja and builds English mailto URL with token-only body', () => {
    expect(parseUrlParams('?lang=en').lang).toBe('en');
    expect(parseUrlParams('?lang=JA').lang).toBe('ja');

    const ts = 1764462000;
    const formattedTs = formatTimestampJst(ts);

    const urlEn = buildMailtoUrl(
      {
        to: 'prof@example.ac.jp',
        subj: '',
        sid: '26A1234',
        cd: 'CS101',
        ts,
        gpsSt: 'ok',
        token: 'SF1.abc.def',
      },
      'en'
    );
    expect(urlEn).toContain(encodeURIComponent(`Attendance (26A1234 / ${formattedTs})`));
    expect(urlEn).toContain(`body=${encodeURIComponent('SF1.abc.def')}`);

    const bodyEn = buildMailBody(
      {
        sid: '26A1234',
        cd: '',
        ts,
        gpsSt: 'timeout',
        token: 'SF1.abc.def',
      },
      'en'
    );
    expect(bodyEn).toBe('SF1.abc.def');
  });

  it('parses ?mode=both / ?mode=otp and handles skipped GPS status', () => {
    expect(parseUrlParams('?mode=both').mode).toBe('both');
    expect(parseUrlParams('?mode=OTP').mode).toBe('otp');
    expect(parseUrlParams('?mode=invalid').mode).toBeUndefined();

    expect(gpsStatusLabel('skipped', 'ja')).toBe('取得なし（動的コードモード）');
    expect(gpsStatusLabel('skipped', 'en')).toBe('Not required (OTP mode)');

    const bodyJa = buildMailBody({ sid: '26A1234', cd: '1234', ts: 1764462000, gpsSt: 'skipped', token: 'SF1.x.y' }, 'ja');
    expect(bodyJa).toBe('SF1.x.y');

    const bodyEn = buildMailBody({ sid: '26A1234', cd: '1234', ts: 1764462000, gpsSt: 'skipped', token: 'SF1.x.y' }, 'en');
    expect(bodyEn).toBe('SF1.x.y');
  });

  it('enforces QR-only gate, HMAC signature verification, 60-second expiry, and stealth qs-embedded ref tag', () => {
    const secret = 'test-qr-secret-xyz';
    const qt = 1764462000;
    const qs = signQrParams({
      secret,
      mode: 'otp',
      subj: 'IT基礎1-10',
      code: '',
      ext: true,
      qt,
    });

    expect(QR_MAX_AGE_SEC).toBe(60);
    // パラメータなし（または lang のみ）-> missing_qr
    expect(evaluateQrAccess(parseUrlParams(''), secret, qt)).toBe('missing_qr');
    expect(evaluateQrAccess(parseUrlParams('?lang=ja'), secret, qt)).toBe('missing_qr');

    const validUrl = `https://example.ac.jp/index.html?subj=${encodeURIComponent('IT基礎1-10')}&mode=otp&ext=1&qt=${qt}&qs=${qs}`;
    const parsedValid = parseUrlParams(new URL(validUrl).search);
    expect(parsedValid.qt).toBe(qt);
    expect(parsedValid.qs).toBe(qs);

    // 60秒以内（59秒）-> ok
    expect(evaluateQrAccess(parsedValid, secret, qt + QR_MAX_AGE_SEC - 1)).toBe('ok');
    // 60秒超過（61秒）-> expired
    expect(evaluateQrAccess(parsedValid, secret, qt + QR_MAX_AGE_SEC + 1)).toBe('expired');

    // ステルス枝タグは qs 末尾へ一体化（11 + 8 = 19文字）され、再付与しても冪等、qs 署名も有効のまま維持される
    const tag = makeRefTag(secret, '1111111122');
    expect(tag).toMatch(/^[a-f0-9]{8}$/);
    const urlWithTag = attachRefTagToUrl(validUrl, tag);
    const uTagged = new URL(urlWithTag);
    expect(uTagged.searchParams.get('k')).toBeNull();
    expect(uTagged.searchParams.get('qs')).toBe(`${qs}${tag}`);
    expect(uTagged.searchParams.get('qs')).toHaveLength(19);

    const urlReattached = attachRefTagToUrl(urlWithTag, 'abcdef12');
    expect(new URL(urlReattached).searchParams.get('qs')).toBe(`${qs}abcdef12`);

    const parsedWithTag = parseUrlParams(uTagged.search);
    expect(parsedWithTag.qs).toBe(qs);
    expect(parsedWithTag.k).toBe(tag);
    expect(evaluateQrAccess(parsedWithTag, secret, qt + 30)).toBe('ok');

    // 旧式の独立 ?k= パラメータも後方互換として読める
    const legacyParsed = parseUrlParams(`${new URL(validUrl).search}&k=${tag}`);
    expect(legacyParsed.k).toBe(tag);
    expect(evaluateQrAccess(legacyParsed, secret, qt + 30)).toBe('ok');

    // パラメータ改ざん -> invalid_sig
    const tamperedSubj = parseUrlParams(
      `?subj=${encodeURIComponent('別講義')}&mode=otp&ext=1&qt=${qt}&qs=${qs}`
    );
    expect(evaluateQrAccess(tamperedSubj, secret, qt + 10)).toBe('invalid_sig');

    const tamperedQt = parseUrlParams(
      `?subj=${encodeURIComponent('IT基礎1-10')}&mode=otp&ext=1&qt=${qt + 600}&qs=${qs}`
    );
    expect(evaluateQrAccess(tamperedQt, secret, qt + 610)).toBe('invalid_sig');
  });
});

describe('collectGps hang protection', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('aborts immediately via AbortSignal when getCurrentPosition never invokes callbacks', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: () => {
          // 意図的にコールバックを呼ばない（ブラウザ側ハングを再現）
        },
      },
    });

    const controller = new AbortController();
    setTimeout(() => controller.abort(), 20);
    const res = await collectGps({ signal: controller.signal });
    expect(res.st).toBe('timeout');
  });

  it('falls back through high -> low phases and resolves on JS hard timeout', async () => {
    const phases: string[] = [];
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: () => {
          // 意図的にコールバックを呼ばない
        },
      },
    });

    const res = await collectGps({
      highHardTimeoutMs: 25,
      lowHardTimeoutMs: 25,
      onPhase: (phase) => phases.push(phase),
    });
    expect(phases).toEqual(['high', 'low']);
    expect(res.st).toBe('timeout');
  });
});

describe('storage persistence resilience', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('handles blocked document.cookie and localStorage without throwing', () => {
    const blockedDoc = {};
    Object.defineProperty(blockedDoc, 'cookie', {
      get() {
        throw new Error('SecurityError');
      },
      set() {
        throw new Error('SecurityError');
      },
    });
    vi.stubGlobal('document', blockedDoc);

    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      location: { protocol: 'https:' },
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });

    // Cookie がブロックされても localStorage に書ければ true
    expect(saveStudentId('26A1234')).toBe(true);
    expect(loadStudentId()).toBe('26A1234');
    clearStudentId();
    expect(loadStudentId()).toBe('');

    // localStorage もブロックされている場合は例外を投げず false を返す
    vi.stubGlobal('window', {
      location: { protocol: 'https:' },
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
        removeItem: () => {
          throw new Error('SecurityError');
        },
      },
    });
    expect(saveStudentId('26A9999')).toBe(false);
    expect(loadStudentId()).toBe('');
    expect(() => clearStudentId()).not.toThrow();
  });
});
