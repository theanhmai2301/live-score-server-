import type { GlobalId, ProviderRef } from './ids.js';

/** Base shape shared by every normalized entity. */
export interface Entity {
  /** Opaque global id (see ids.ts). */
  id: GlobalId;
  /** Where this record came from; lets the server re-fetch / debug. */
  source: ProviderRef;
}

export interface Country {
  name: string;
  code: string | null; // ISO 3166-1 alpha-2/3 when known
  flag: string | null; // image url
}

export interface ImageRef {
  url: string | null;
}

/** A goal tally that distinguishes the competition stages. */
export interface Score {
  home: number | null;
  away: number | null;
}

export interface FullScore {
  /** Score shown to users right now (latest known). */
  current: Score;
  halftime: Score | null;
  fulltime: Score | null;
  extratime: Score | null;
  penalty: Score | null;
}

/** Win/Draw/Loss form, newest-first, e.g. ['W','W','D','L','W']. */
export type FormResult = 'W' | 'D' | 'L';
