import type { Entity, FullScore } from './common.js';
import type { GlobalId } from './ids.js';
import type { MatchStatus } from './enums.js';
import type { Round } from './league.js';
import type { Venue } from './venue.js';
import type { MatchLineups } from './lineup.js';
import type { MatchTimeline } from './event.js';
import type { MatchStatistics, MatchPlayerStatistics } from './statistics.js';

export interface MatchTeam {
  id: GlobalId;
  name: string;
  shortName: string | null;
  logo: string | null;
  /** True if this team won (for finished matches). */
  winner: boolean | null;
}

export interface Referee {
  name: string | null;
  nationality: string | null;
}

/** Live clock info, only meaningful while phase === 'live'. */
export interface MatchClock {
  /** Current minute of play. */
  minute: number | null;
  /** Injury/stoppage time being added. */
  injuryTime: number | null;
}

/**
 * The core match summary — the "Dữ liệu trận đấu" block. Detail sections
 * (lineups, timeline, statistics) are attached lazily by the match service.
 */
export interface Match extends Entity {
  league: { id: GlobalId; name: string; logo: string | null; season: string };
  round: Round | null;
  status: MatchStatus;
  /** ISO 8601 kickoff time (UTC). */
  kickoff: string | null;
  clock: MatchClock | null;
  venue: Venue | null;
  referee: Referee | null;
  home: MatchTeam;
  away: MatchTeam;
  score: FullScore;
}

/** A fully-hydrated match, returned by GET /matches/:id. */
export interface MatchDetail {
  match: Match;
  lineups: MatchLineups | null;
  timeline: MatchTimeline | null;
  statistics: MatchStatistics | null;
  playerStatistics: MatchPlayerStatistics | null;
}
