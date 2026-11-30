import {
  base64UrlEncode,
  getRandomBytes,
  hmacSha256,
  utf8ToBytes,
  xorWithKeystream,
} from './crypto';
import type { FingerprintPayload } from './types';

export const TOKEN_PREFIX = 'FP1';
export const FLAG_UNCOMPRESSED = 0x10;
export const FLAG_DEFLATE_RAW = 0x11;

async function tryDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') {
    return null;
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(data));
    await writer.close();
    const compressed = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(compressed);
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
