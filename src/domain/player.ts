import type { Entity, Country } from './common.js';
import type { GlobalId } from './ids.js';
import type { Foot, PositionGroup } from './enums.js';

export interface Player extends Entity {
  fullName: string;
  /** Common display name / nickname (e.g. "Vini Jr."). */
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  nationality: Country | null;
  birthDate: string | null; // ISO date
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  preferredFoot: Foot;
  position: PositionGroup;
  shirtNumber: number | null;
  photo: string | null;
  currentTeam: { id: GlobalId; name: string; logo: string | null } | null;
  contract?: ContractInfo | null;
}

export interface ContractInfo {
  until: string | null; // ISO date
  marketValue: string | null;
}

/** A single club spell in a player's career. */
export interface CareerSpell {
  team: { id: GlobalId; name: string; logo: string | null };
  from: string | null; // ISO date
  to: string | null;   // ISO date (null = current)
  appearances: number | null;
  goals: number | null;
  loan: boolean;
}

export interface TransferRecord {
  date: string | null; // ISO date
  from: { id: GlobalId; name: string } | null;
  to: { id: GlobalId; name: string } | null;
  type: string | null; // "Transfer" | "Loan" | "Free" ...
  fee: string | null;
}

export interface SeasonStatLine {
  season: string;
  team: { id: GlobalId; name: string };
  league: { id: GlobalId; name: string };
  appearances: number | null;
  lineups: number | null;
  minutes: number | null;
  goals: number | null;
  assists: number | null;
  yellowCards: number | null;
  redCards: number | null;
  rating: number | null;
}

export interface Award {
  name: string;
  season: string | null;
  count: number | null;
}

/** Combined response for GET /v1/players/:id — profile + biography together. */
export interface PlayerFull {
  profile: Player;
  biography: PlayerBiography;
  /** Providers whose data was merged in (cross-provider enrichment). */
  sources?: string[];
}

/** A lightweight player match returned by cross-provider name search. */
export interface PlayerSearchHit {
  id: GlobalId;
  name: string;
  dob: string | null; // ISO date, the reliable match key
  photo: string | null;
  nationality: string | null;
}

/** The user's "Tiểu sử cầu thủ" (player biography). */
export interface PlayerBiography {
  player: { id: GlobalId; name: string };
  careerHistory: CareerSpell[];
  transfers: TransferRecord[];
  totals: {
    appearances: number | null;
    goals: number | null;
    assists: number | null;
    yellowCards: number | null;
    redCards: number | null;
  };
  awards: Award[];
  statsBySeason: SeasonStatLine[];
}
