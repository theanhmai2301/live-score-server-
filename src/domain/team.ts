import type { Entity, Country, FormResult } from './common.js';
import type { GlobalId } from './ids.js';
import type { Venue } from './venue.js';
import type { Player } from './player.js';

export interface Coach {
  id: GlobalId | null;
  name: string;
  nationality: Country | null;
  photo: string | null;
}

export interface Team extends Entity {
  name: string;
  shortName: string | null;
  code: string | null; // 3-letter (e.g. "ARS")
  logo: string | null;
  country: Country | null;
  founded: number | null;
  national: boolean;
  venue: Venue | null;
  coach: Coach | null;
}

/** A squad member with the team-context fields clients show in a roster. */
export interface SquadMember {
  player: Pick<Player, 'id' | 'fullName' | 'displayName' | 'photo' | 'position' | 'nationality'>;
  shirtNumber: number | null;
  /** True if currently injured/suspended (decorated by squad service). */
  unavailable?: boolean;
}

export interface TeamStatistics {
  team: { id: GlobalId; name: string };
  league: { id: GlobalId; name: string; season: string };
  played: number | null;
  wins: number | null;
  draws: number | null;
  losses: number | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  cleanSheets: number | null;
  failedToScore: number | null;
  avgGoalsFor: number | null;
  avgGoalsAgainst: number | null;
}

export interface Honor {
  competition: string;
  count: number | null;
  seasons: string[];
}

/** Full team profile assembled by the team service (the user's "Dữ liệu đội bóng"). */
export interface TeamProfile {
  team: Team;
  squad: SquadMember[];
  form: FormResult[]; // newest first
  statistics: TeamStatistics | null;
  honors: Honor[];
  /** Filled by match service; ids only here to keep this lean. */
  recentResultIds: GlobalId[];
  upcomingFixtureIds: GlobalId[];
  /** Providers whose data was merged in (cross-provider enrichment). */
  sources?: string[];
}

/** Lightweight team match for cross-provider enrichment (1 cheap search call). */
export interface TeamSearchHit {
  id: GlobalId;
  name: string;
  code: string | null;
  logo: string | null;
  founded: number | null; // the reliable match key (like DOB for players)
  country: Country | null;
  venue: Venue | null;
}
