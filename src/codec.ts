import {
  base62Encode,
  base64UrlEncode,
  bytesToHex,
  getRandomBytes,
  hexToBytes,
  hmacSha256,
  sha256,
  utf8ToBytes,
  xorWithKeystream,
} from './crypto';
import type { AttendanceMode, FingerprintPayload, GpsStatus } from './types';
import { normalizeInput } from './utils';

export const TOKEN_PREFIX = 'SF1';
export const TOKEN_V2_PREFIX = 'SF2';
export const FLAG_UNCOMPRESSED = 0x10;
export const FLAG_DEFLATE_RAW = 0x11;
export const FLAG_V2_BINARY = 0x21;

async function runStreamWithTimeout(
  stream: CompressionStream,
  data: Uint8Array,
  timeoutMs: number
): Promise<Uint8Array> {
  const bytes = new Uint8Array(data);
  const work = (async () => {
    if (typeof Blob !== 'undefined' && typeof Blob.prototype.stream === 'function') {
      const piped = new Blob([bytes]).stream().pipeThrough(stream);
      return new Uint8Array(await new Response(piped).arrayBuffer());
    }
    const readPromise = new Response(stream.readable).arrayBuffer();
    const writer = stream.writable.getWriter();
    await Promise.all([readPromise, writer.write(bytes).then(() => writer.close())]);
    return new Uint8Array(await readPromise);
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Compression timeout')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function tryDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') {
    return null;
  }
  try {
    return await runStreamWithTimeout(new CompressionStream('deflate-raw'), data, 1500);
  } catch {
    return null;
  }
}

export async function encodeFingerprint(
  payload: FingerprintPayload,
  secret: string,
  options?: { forceUncompressed?: boolean }
): Promise<string> {
  if (!secret) {
    throw new Error('署名シークレット (VITE_SIGN_SECRET) が設定されていません。');
  }

  const rawBytes = utf8ToBytes(JSON.stringify(payload));
  let bodyBytes = rawBytes;
  let flags = FLAG_UNCOMPRESSED;

  if (!options?.forceUncompressed) {
    const compressed = await tryDeflateRaw(rawBytes);
    if (compressed && compressed.length < rawBytes.length) {
      bodyBytes = compressed;
      flags = FLAG_DEFLATE_RAW;
    }
  }

  const nonce = getRandomBytes(4);
  const secretBytes = utf8ToBytes(secret);
  const masked = xorWithKeystream(bodyBytes, secretBytes, nonce);

  const payloadBytes = new Uint8Array(1 + 4 + masked.length);
  payloadBytes[0] = flags;
  payloadBytes.set(nonce, 1);
  payloadBytes.set(masked, 5);

  const payloadB64 = base64UrlEncode(payloadBytes);
  const signingInput = utf8ToBytes(`${TOKEN_PREFIX}.${payloadB64}`);
  const macFull = hmacSha256(secretBytes, signingInput);
  const macB64 = base64UrlEncode(macFull.subarray(0, 16));

  return `${TOKEN_PREFIX}.${payloadB64}.${macB64}`;
}

export function toCompactUid(uid: string): string {
  const stripped = uid.replace(/[-\s]/g, '');
  if (/^[0-9a-f]{10,}$/i.test(stripped)) {
    return stripped.slice(0, 10).toLowerCase();
  }
  return bytesToHex(sha256(utf8ToBytes(`UID2|${uid}`)).subarray(0, 5));
}

export function computeSubjectHash(subject: string): string {
  const norm = normalizeInput(subject).toUpperCase();
  return bytesToHex(sha256(utf8ToBytes(`SB2|${norm}`)).subarray(0, 2)).toUpperCase();
}

export function classifyEnvCode(ua: string): number {
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  if (isIos) {
    if (/CriOS/i.test(ua)) return 2;
    if (/Line\//i.test(ua)) return 3;
    if (/Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|Line|Instagram|FBAN|FBAV/i.test(ua)) return 1;
    return 4;
  }
  if (/Android/i.test(ua)) {
    if (/Line\//i.test(ua)) return 6;
    if (/Chrome/i.test(ua) && !/Line|SamsungBrowser|EdgA|OPR|Instagram|FBAN|FBAV|\bwv\b/i.test(ua)) return 5;
    return 7;
  }
  if (/Edg/i.test(ua)) return 10;
  if (/Firefox/i.test(ua)) return 11;
  if (/Chrome/i.test(ua) && !/Edg|OPR/i.test(ua)) return 8;
  if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) return 9;
  return 0;
}

function modeToCode(mode?: AttendanceMode): number {
  if (mode === 'both') return 1;
  if (mode === 'otp') return 2;
  return 0;
}

function gpsStatusToCode(st: GpsStatus): number {
  switch (st) {
    case 'ok':
      return 0;
    case 'denied':
      return 1;
    case 'timeout':
      return 2;
    case 'unavailable':
      return 3;
    case 'unsupported':
      return 4;
    default:
      return 3;
  }
}

export function encodeFingerprintV2(payload: FingerprintPayload, secret: string): string {
  if (!secret) {
    throw new Error('署名シークレット (VITE_SIGN_SECRET) が設定されていません。');
  }

  const sid = payload.sid.trim();
  const sidNumeric = /^[1-9]\d{0,8}$/.test(sid);
  const hasGps = payload.g.st !== 'skipped';
  const refHex = payload.rf && /^[0-9a-f]{8}$/i.test(payload.rf) ? payload.rf.toLowerCase() : '';
  const hasRef = refHex.length === 8;
  const subjHex =
    payload.sbHash && /^[0-9a-f]{4}$/i.test(payload.sbHash)
      ? payload.sbHash.toUpperCase()
      : payload.sb?.trim()
        ? computeSubjectHash(payload.sb)
        : '';
  const hasSubjHash = subjHex.length === 4;
  const inapp = Boolean(payload.fl?.includes('inapp'));
  const hasWd = Boolean(payload.fl?.includes('wd'));
  const hasLowq = Boolean(payload.fl?.includes('lowq'));
  const hasAcc0 = Boolean(payload.fl?.includes('acc0'));
  const hasSkew = payload.sk !== undefined && Math.abs(payload.sk) >= 5;
  const bfpHex = payload.bfp && /^[0-9a-f]{8,}$/i.test(payload.bfp) ? payload.bfp.slice(0, 8).toLowerCase() : '';
  const hasBfp = bfpHex.length === 8;
  const hasExtraFlags = hasWd || hasLowq || hasAcc0 || hasSkew || hasBfp;

  let flags = modeToCode(payload.md) & 0x03;
  if (sidNumeric) flags |= 0x04;
  if (hasGps) flags |= 0x08;
  if (hasRef) flags |= 0x10;
  if (hasSubjHash) flags |= 0x20;
  if (inapp) flags |= 0x40;
  if (hasExtraFlags) flags |= 0x80;

  const envCode = classifyEnvCode(payload.ua || '');
  const seqNibble = Math.max(1, Math.min(15, Math.floor(payload.seq))) & 0x0f;
  const envSeq = ((envCode & 0x0f) << 4) | seqNibble;

  const buf: number[] = [flags, envSeq];
  const pushU16 = (val: number) => {
    const v = val & 0xffff;
    buf.push((v >>> 8) & 0xff, v & 0xff);
  };
  const pushU32 = (val: number) => {
    const v = val >>> 0;
    buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  };
  const pushI32 = (val: number) => {
    const v = val | 0;
    buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  };

  pushU32(Math.floor(payload.ts));

  if (payload.qt === undefined) {
    buf.push(255);
  } else {
    const delayByte = Math.max(0, Math.min(254, Math.round(payload.ts - payload.qt) + 30));
    buf.push(delayByte);
  }

  if (/^\d{4}$/.test(payload.cd)) {
    pushU16(parseInt(payload.cd, 10));
  } else if (payload.cd === '') {
    pushU16(0xffff);
  } else {
    pushU16(0xfffe);
    const cdBytes = utf8ToBytes(payload.cd).subarray(0, 255);
    buf.push(cdBytes.length);
    for (const b of cdBytes) buf.push(b);
  }

  const uidBytes = hexToBytes(toCompactUid(payload.uid));
  for (const b of uidBytes) buf.push(b);

  if (sidNumeric) {
    pushU32(parseInt(sid, 10));
  } else {
    const sidBytes = utf8ToBytes(sid).subarray(0, 255);
    buf.push(sidBytes.length);
    for (const b of sidBytes) buf.push(b);
  }

  if (hasSubjHash) {
    const sbBytes = hexToBytes(subjHex);
    for (const b of sbBytes) buf.push(b);
  }

  if (hasRef) {
    const rfBytes = hexToBytes(refHex);
    for (const b of rfBytes) buf.push(b);
  }

  if (hasGps) {
    const stCode = gpsStatusToCode(payload.g.st);
    buf.push(stCode);
    if (stCode === 0) {
      pushI32(Math.round((payload.g.lat ?? 0) * 1e5));
      pushI32(Math.round((payload.g.lng ?? 0) * 1e5));
      pushU16(Math.max(0, Math.min(65535, Math.round(payload.g.acc ?? 0))));
      const msVal = payload.g.ms === undefined ? 65535 : Math.max(0, Math.min(65534, Math.round(payload.g.ms)));
      pushU16(msVal);
    }
  }

  if (hasExtraFlags) {
    let extra = 0;
    if (hasWd) extra |= 0x01;
    if (hasLowq) extra |= 0x02;
    if (hasAcc0) extra |= 0x04;
    if (hasSkew) extra |= 0x08;
    if (hasBfp) extra |= 0x10;
    buf.push(extra);
    if (hasSkew) {
      const clampedSkew = Math.max(-32768, Math.min(32767, Math.round(payload.sk!)));
      pushU16(clampedSkew & 0xffff);
    }
    if (hasBfp) {
      const bfpBytes = hexToBytes(bfpHex);
      for (const b of bfpBytes) buf.push(b);
    }
  }

  const plaintext = new Uint8Array(buf);
  const nonce = getRandomBytes(1);
  const secretBytes = utf8ToBytes(secret);
  const masked = xorWithKeystream(plaintext, secretBytes, nonce);

  const packetWithoutMac = new Uint8Array(2 + masked.length);
  packetWithoutMac[0] = FLAG_V2_BINARY;
  packetWithoutMac[1] = nonce[0];
  packetWithoutMac.set(masked, 2);

  const prefixBytes = utf8ToBytes(`${TOKEN_V2_PREFIX}|`);
  const macInput = new Uint8Array(prefixBytes.length + packetWithoutMac.length);
  macInput.set(prefixBytes, 0);
  macInput.set(packetWithoutMac, prefixBytes.length);

  const mac = hmacSha256(secretBytes, macInput).subarray(0, 6);
  const fullPacket = new Uint8Array(packetWithoutMac.length + 6);
  fullPacket.set(packetWithoutMac, 0);
  fullPacket.set(mac, packetWithoutMac.length);

  return `${TOKEN_V2_PREFIX}.${base62Encode(fullPacket)}.${TOKEN_V2_PREFIX}`;
}
