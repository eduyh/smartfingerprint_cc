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
