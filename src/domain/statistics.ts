import type { GlobalId } from './ids.js';
import type { TeamSide } from './enums.js';

/**
 * Per-team match statistics (the user's "Live Score" stat block).
 * Every field is nullable because coverage varies by provider/competition.
 */
export interface TeamMatchStatistics {
  side: TeamSide;
  team: { id: GlobalId; name: string };
  possessionPct: number | null;
  shotsTotal: number | null;
  shotsOnTarget: number | null;
  shotsOffTarget: number | null;
  shotsBlocked: number | null;
  shotsInsideBox: number | null;
  shotsOutsideBox: number | null;
  corners: number | null;
  offsides: number | null;
  fouls: number | null;
  yellowCards: number | null;
  redCards: number | null;
  saves: number | null;
  passesTotal: number | null;
  passesAccurate: number | null;
  passAccuracyPct: number | null;
  /** Expected goals — present only when the provider supplies it. */
  xg: number | null;
  /** Any provider stat we don't have a typed field for yet. */
  extra?: Record<string, number | string | null>;
}

export interface MatchStatistics {
  matchId: GlobalId;
  home: TeamMatchStatistics | null;
  away: TeamMatchStatistics | null;
}

/** Per-player in-match statistics (the user's "Live player statistics"). */
export interface PlayerMatchStatistics {
  player: { id: GlobalId; name: string };
  teamId: GlobalId;
  minutes: number | null;
  rating: number | null;
  goals: number | null;
  assists: number | null;
  shotsTotal: number | null;
  shotsOnTarget: number | null;
  passesTotal: number | null;
  passesAccuracy: number | null;
  keyPasses: number | null;
  tackles: number | null;
  duelsWon: number | null;
  dribblesSuccess: number | null;
  foulsCommitted: number | null;
  foulsDrawn: number | null;
  yellowCards: number | null;
  redCards: number | null;
  saves: number | null;
  captain: boolean;
  substitute: boolean;
}

export interface MatchPlayerStatistics {
  matchId: GlobalId;
  home: PlayerMatchStatistics[];
  away: PlayerMatchStatistics[];
}
