import type { Entity, Country, FormResult } from './common.js';
import type { GlobalId } from './ids.js';

export type LeagueType = 'league' | 'cup' | 'super_cup' | 'friendly' | 'unknown';

export interface League extends Entity {
  name: string;
  type: LeagueType;
  logo: string | null;
  country: Country;
  /** Seasons known for this league (most recent first). */
  seasons?: Season[];
}

export interface Season {
  /** e.g. "2023-2024" or "2023". */
  label: string;
  /** Starting year, for sorting. */
  year: number;
  start: string | null; // ISO date
  end: string | null;   // ISO date
  current: boolean;
}

export interface Round {
  /** e.g. "Regular Season - 38", "Quarter-finals". */
  name: string;
  /** Sortable index when the provider gives one. */
  order?: number;
}

/** One row of a standings table. */
export interface StandingRow {
  rank: number;
  team: {
    id: GlobalId;
    name: string;
    logo: string | null;
  };
  points: number;
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  form: FormResult[]; // newest first
  /** "Champions League", "Relegation", etc. when provided. */
  description: string | null;
  /** Split standings (all/home/away) when available. */
  group?: string | null;
}

export interface Standings {
  league: { id: GlobalId; name: string; season: string };
  /** Multiple tables for grouped competitions (e.g. World Cup groups). */
  tables: StandingRow[][];
}

/** Aggregated leaderboards (the user's Top scorers / assists / cards). */
export interface PlayerRankEntry {
  rank: number;
  player: { id: GlobalId; name: string; photo: string | null };
  team: { id: GlobalId; name: string; logo: string | null };
  value: number; // goals | assists | yellow | red, depending on the board
}

export type LeaderboardKind = 'scorers' | 'assists' | 'yellow_cards' | 'red_cards';

export interface Leaderboard {
  league: { id: GlobalId; name: string; season: string };
  kind: LeaderboardKind;
  entries: PlayerRankEntry[];
}

/** League-wide aggregate statistics. */
export interface LeagueStatistics {
  league: { id: GlobalId; name: string; season: string };
  matchesPlayed: number | null;
  goalsTotal: number | null;
  goalsAvgPerMatch: number | null;
  yellowCardsTotal: number | null;
  redCardsTotal: number | null;
  cleanSheetsTotal: number | null;
}
