import { sha256Hex } from './crypto';
import type { GpsInfo, ReferenceFlag } from './types';

function roundCoord(value: number): number {
  return Math.round(value * 100000) / 100000;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

function requestPosition(
  options: PositionOptions,
  hardTimeoutMs: number,
  signal?: AbortSignal
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject({ code: 3 });
      return;
    }

    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject({ code: 3 });
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject({ code: 3 });
    }, hardTimeoutMs);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(pos);
        },
        (err) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        },
        options
      );
    } catch (err) {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    }
  });
}

export interface CollectGpsOptions {
  signal?: AbortSignal;
  onPhase?: (phase: 'high' | 'low') => void;
  highHardTimeoutMs?: number;
  lowHardTimeoutMs?: number;
}

/**
 * GPS現在地を取得する。高精度で試行し、タイムアウト・測位不可時は低精度（Wi-Fi等）にフォールバックする。
 * ブラウザ側の timeout が発火しない端末・ブラウザに備え JS 側でも強制タイムアウトを行う。
 */
export async function collectGps(opts?: CollectGpsOptions): Promise<GpsInfo> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return { st: 'unsupported' };
  }
  if (opts?.signal?.aborted) {
    return { st: 'timeout', ms: 0 };
  }

  const highHardMs = opts?.highHardTimeoutMs ?? 12000;
  const lowHardMs = opts?.lowHardTimeoutMs ?? 5500;
  const start = Date.now();

  opts?.onPhase?.('high');
  try {
    const pos = await requestPosition(
      {
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 15000,
      },
      highHardMs,
      opts?.signal
    );
    return {
      st: 'ok',
      lat: roundCoord(pos.coords.latitude),
      lng: roundCoord(pos.coords.longitude),
      acc: Math.round(pos.coords.accuracy),
      ms: Date.now() - start,
    };
  } catch (err) {
    const geoErr = err as { code?: number } | undefined;
    if (geoErr?.code === 1) {
      return { st: 'denied', ms: Date.now() - start };
    }
    if (opts?.signal?.aborted) {
      return { st: 'timeout', ms: Date.now() - start };
    }

    opts?.onPhase?.('low');
    try {
      const pos2 = await requestPosition(
        {
          enableHighAccuracy: false,
          timeout: 4000,
          maximumAge: 60000,
        },
        lowHardMs,
        opts?.signal
      );
      return {
        st: 'ok',
        lat: roundCoord(pos2.coords.latitude),
        lng: roundCoord(pos2.coords.longitude),
        acc: Math.round(pos2.coords.accuracy),
        ms: Date.now() - start,
      };
    } catch (err2) {
      const geoErr2 = err2 as { code?: number } | undefined;
      const elapsed = Date.now() - start;
      if (geoErr2?.code === 1) return { st: 'denied', ms: elapsed };
      if (geoErr2?.code === 3 || opts?.signal?.aborted) return { st: 'timeout', ms: elapsed };
      return { st: 'unavailable', ms: elapsed };
    }
  }
}

/**
 * 同一オリジンの HEAD 応答の Date ヘッダから端末時計のズレ（秒）を算出する。
 */
export async function collectClockSkewSec(localUnixSec: number): Promise<number | undefined> {
  if (typeof fetch !== 'function' || typeof window === 'undefined') return undefined;
  if (window.location.protocol === 'file:') return undefined;

  const work = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(window.location.pathname || './', {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      const dateHeader = res.headers.get('Date');
      if (!dateHeader) return undefined;
      const serverMs = Date.parse(dateHeader);
      if (!Number.isFinite(serverMs)) return undefined;
      const serverSec = Math.round(serverMs / 1000);
      return localUnixSec - serverSec;
    } catch {
      return undefined;
    } finally {
      window.clearTimeout(timer);
    }
  })();

  return withTimeout(work, 2500, undefined);
}

interface NavigatorUAData {
  getHighEntropyValues?: (hints: string[]) => Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
  }>;
}

export async function collectDeviceModel(): Promise<string | undefined> {
  const work = (async () => {
    try {
      const uaData = (navigator as Navigator & { userAgentData?: NavigatorUAData }).userAgentData;
      if (!uaData || typeof uaData.getHighEntropyValues !== 'function') return undefined;
      const values = await uaData.getHighEntropyValues(['model', 'platform', 'platformVersion']);
      const parts: string[] = [];
      if (values.model) parts.push(values.model);
      if (values.platform) {
        parts.push(values.platformVersion ? `${values.platform} ${values.platformVersion}` : values.platform);
      }
      return parts.length > 0 ? parts.join(' / ') : undefined;
    } catch {
      return undefined;
    }
  })();
  return withTimeout(work, 1500, undefined);
}

export async function collectLowStorageFlag(): Promise<boolean> {
  const work = (async () => {
    try {
      if (!navigator.storage || typeof navigator.storage.estimate !== 'function') return false;
      const estimate = await navigator.storage.estimate();
      const quota = estimate.quota;
      // Chrome 系シークレットモードは quota が極端に小さく返る傾向がある
      return typeof quota === 'number' && quota > 0 && quota < 500 * 1024 * 1024;
    } catch {
      return false;
    }
  })();
  return withTimeout(work, 1500, false);
}

export function isInAppBrowser(ua: string): boolean {
  return /\b(LINE|Instagram|FBAN|FBAV|Twitter|MicroMessenger|YJApp)\b/i.test(ua);
}

export function collectReferenceFlags(params: {
  ua: string;
  gps: GpsInfo;
  lowQuota: boolean;
}): ReferenceFlag[] {
  const flags: ReferenceFlag[] = [];
  if (isInAppBrowser(params.ua)) flags.push('inapp');
  if (typeof navigator !== 'undefined' && navigator.webdriver === true) flags.push('wd');
  if (params.lowQuota) flags.push('lowq');
  if (params.gps.st === 'ok' && params.gps.acc === 0) flags.push('acc0');
  return flags;
}

function getCanvasFingerprint(): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 220;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-2d';
    ctx.textBaseline = 'top';
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#f60';
    ctx.fillRect(10, 4, 80, 20);
    ctx.fillStyle = '#069';
    ctx.fillText('SmartFP_v1_出席', 4, 10);
    ctx.strokeStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.beginPath();
    ctx.arc(170, 24, 16, 0, Math.PI * 2);
    ctx.stroke();
    return canvas.toDataURL();
  } catch {
    return 'canvas-err';
  }
}

function getWebGlInfo(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'no-gl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return String(gl.getParameter(gl.RENDERER) ?? 'gl-basic');
    const vendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) ?? '';
    const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '';
    return `${vendor}|${renderer}`;
  } catch {
    return 'gl-err';
  }
}

/**
 * 「追加の情報を含める」が ON のときのみ呼び出す端末特性ハッシュ生成。
 * bs: ノイズの影響を受けにくい基本スペックハッシュ (8桁)
 * bfp: Canvas / WebGL を含めたブラウザフィンガープリントハッシュ (8桁)
 */
export function collectExtendedFingerprint(ua: string, mdl?: string): { bs: string; bfp: string } {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  const basicSpec = [
    screen.width,
    screen.height,
    window.devicePixelRatio ?? 1,
    tz,
    navigator.language ?? '',
    navigator.hardwareConcurrency ?? 0,
    navigator.maxTouchPoints ?? 0,
    ua,
    mdl ?? '',
  ].join('|');

  const bs = sha256Hex(basicSpec).slice(0, 8);
  const fullSpec = `${basicSpec}|${getCanvasFingerprint()}|${getWebGlInfo()}`;
  const bfp = sha256Hex(fullSpec).slice(0, 8);

  return { bs, bfp };
}
