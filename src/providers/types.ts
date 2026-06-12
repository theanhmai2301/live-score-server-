import type { ProviderId } from '../domain/ids.js';
import type {
  Match,
  MatchLineups,
  MatchStatistics,
  MatchPlayerStatistics,
  MatchTimeline,
  League,
  Standings,
  Leaderboard,
  LeaderboardKind,
  TeamProfile,
  TeamSearchHit,
  PlayerFull,
  PlayerSearchHit,
} from '../domain/index.js';

/**
 * Granular capability flags. The registry routes each capability to a configured
 * provider, so we can mix sources (e.g. live from API-Football, history from
 * Flashscore) and swap any of them without touching the service or client layer.
 */
export type Capability =
  | 'matches.byDate'
  | 'matches.live'
  | 'match.summary'
  | 'match.lineups'
  | 'match.statistics'
  | 'match.playerStatistics'
  | 'match.timeline'
  | 'leagues.list'
  | 'league.standings'
  | 'league.leaderboard'
  | 'league.matches'
  | 'team.profile'
  | 'team.search'
  | 'player.profile'
  | 'player.search';

/**
 * Every adapter implements this surface. Methods are OPTIONAL: an adapter only
 * declares the capabilities it actually supports (see `capabilities`), and the
 * registry never routes a capability to a provider that lacks it.
 *
 * All methods return *already-normalized* Internal Data Model objects — raw
 * provider JSON never escapes the adapter.
 */
export interface FootballProvider {
  readonly id: ProviderId;
  readonly capabilities: ReadonlySet<Capability>;

  /** Cheap reachability/quota check used by GET /health. */
  health(): Promise<ProviderHealth>;

  // ── Matches ──────────────────────────────────────────────────────────────
  /** All matches kicking off on an ISO date (YYYY-MM-DD, provider's timezone-agnostic). */
  getMatchesByDate?(date: string): Promise<Match[]>;
  getLiveMatches?(): Promise<Match[]>;
  getMatch?(nativeId: string): Promise<Match | null>;
  getMatchLineups?(nativeId: string): Promise<MatchLineups | null>;
  getMatchStatistics?(nativeId: string): Promise<MatchStatistics | null>;
  getMatchPlayerStatistics?(nativeId: string): Promise<MatchPlayerStatistics | null>;
  getMatchTimeline?(nativeId: string): Promise<MatchTimeline | null>;

  // ── Leagues ──────────────────────────────────────────────────────────────
  getLeagues?(query?: { country?: string; search?: string }): Promise<League[]>;
  getStandings?(leagueNativeId: string, season?: string): Promise<Standings | null>;
  getLeaderboard?(leagueNativeId: string, kind: LeaderboardKind, season?: string): Promise<Leaderboard | null>;
  /** Browse all matches of a league+season (results + fixtures). */
  getMatchesByLeagueSeason?(leagueNativeId: string, season?: string): Promise<Match[]>;

  // ── Teams & players ──────────────────────────────────────────────────────
  getTeamProfile?(teamNativeId: string): Promise<TeamProfile | null>;
  /** Cheap team lookup (1 call, returns venue) for cross-provider enrichment. */
  searchTeams?(query: { name: string; country?: string | null; founded?: number | null }): Promise<TeamSearchHit[]>;
  getPlayer?(playerNativeId: string, season?: string): Promise<PlayerFull | null>;
  /** Find players by name (for cross-provider enrichment). dob is the reliable key. */
  searchPlayers?(query: { name: string; dob?: string | null }): Promise<PlayerSearchHit[]>;
}

export interface ProviderHealth {
  provider: ProviderId;
  ok: boolean;
  detail?: string;
  /** Remaining/limit quota when the provider reports it. */
  quota?: { used: number | null; limit: number | null; window?: string };
}

/** Thrown by adapters for expected, client-meaningful failures. */
export class ProviderError extends Error {
  constructor(
    public readonly provider: ProviderId,
    public readonly status: number,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
