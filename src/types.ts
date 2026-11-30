import type { Lang } from './i18n';

export type GpsStatus = 'ok' | 'denied' | 'timeout' | 'unavailable' | 'unsupported';

export interface GpsInfo {
  st: GpsStatus;
  lat?: number;
  lng?: number;
  acc?: number;
  ms?: number;
}

export type ReferenceFlag = 'inapp' | 'wd' | 'lowq' | 'acc0';

export interface FingerprintPayload {
  v: 1;
  sid: string;
  cd: string;
  uid: string;
  seq: number;
  ts: number;
  sk?: number;
  g: GpsInfo;
  ua: string;
  mdl?: string;
  bs?: string;
  bfp?: string;
  fl?: ReferenceFlag[];
}

export interface HistoryEntry {
  token: string;
  sid: string;
  cd: string;
  ts: number;
  gpsSt: GpsStatus;
  lat?: number;
  lng?: number;
  acc?: number;
  ext: boolean;
}

export interface UrlPresetParams {
  to: string;
  subj: string;
  code: string;
  ext: boolean;
  lang?: Lang;
}
