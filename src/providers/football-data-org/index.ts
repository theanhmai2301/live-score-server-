import { HttpClient } from '../http.js';
import { config } from '../../config.js';
import type { Capability, FootballProvider, ProviderHealth } from '../types.js';
import type { ProviderId } from '../../domain/ids.js';
import type { League, Standings, Leaderboard, LeaderboardKind } from '../../domain/league.js';
import type { TeamProfile } from '../../domain/team.js';
import type { PlayerFull } from '../../domain/player.js';
import type { Match } from '../../domain/match.js';
import type {
  FdCompetitionsResponse,
  FdStandingsResponse,
  FdScorersResponse,
  FdTeamResponse,
  FdPersonResponse,
  FdMatchesResponse,
} from './types.js';
import { mapCompetition, mapStandings, mapLeaderboard, mapTeamProfile, mapPerson, mapMatch } from './mappers.js';
import { ProviderError } from '../types.js';

const ID: ProviderId = 'football-data-org';

/**
 * football-data.org v4 adapter — clean source for CURRENT-season league
 * metadata: competitions, standings, top scorers/assists, team profiles,
 * matches and basic player profiles. Free plan = current season only (historical
 * seasons return 403, surfaced as `null`) and 10 requests/minute.
 */
export class FootballDataOrgProvider implements FootballProvider {
  readonly id = ID;
  readonly capabilities: ReadonlySet<Capability> = new Set<Capability>([
    'leagues.list',
    'league.standings',
    'league.leaderboard',
    'league.matches',
    'team.profile',
    'player.profile',
  ]);

  private http: HttpClient;
  private staticTtl = config.cache.static;
  private dynTtl = Math.max(config.cache.live, 120);

  constructor() {
    const cfg = config.providers[ID];
    this.http = new HttpClient(ID, cfg.baseUrl, { 'X-Auth-Token': cfg.apiKey });
  }

  async health(): Promise<ProviderHealth> {
    try {
      const res = await this.http.getJson<FdCompetitionsResponse>('/competitions', { cacheTtl: this.staticTtl });
      return { provider: ID, ok: (res.count ?? 0) > 0, detail: `${res.count} competitions` };
    } catch (e) {
      return { provider: ID, ok: false, detail: String(e) };
    }
  }

  async getLeagues(query?: { country?: string; search?: string }): Promise<League[]> {
    const res = await this.http.getJson<FdCompetitionsResponse>('/competitions', { cacheTtl: this.staticTtl });
    const c = query?.country?.toLowerCase();
    const s = query?.search?.toLowerCase();
    return (res.competitions ?? [])
      .filter((comp) => !c || comp.area?.name?.toLowerCase() === c || comp.area?.code?.toLowerCase() === c)
      .filter((comp) => !s || comp.name.toLowerCase().includes(s))
      .map(mapCompetition);
  }

  async getStandings(leagueNativeId: string, season?: string): Promise<Standings | null> {
    return this.nullable(async () => {
      const res = await this.http.getJson<FdStandingsResponse>(`/competitions/${leagueNativeId}/standings`, {
        query: { season },
        cacheTtl: this.dynTtl,
      });
      return mapStandings(res);
    });
  }

  async getLeaderboard(leagueNativeId: string, kind: LeaderboardKind, season?: string): Promise<Leaderboard | null> {
    if (kind !== 'scorers' && kind !== 'assists') return null; // FD has no card leaderboards
    return this.nullable(async () => {
      const res = await this.http.getJson<FdScorersResponse>(`/competitions/${leagueNativeId}/scorers`, {
        query: { season, limit: 30 },
        cacheTtl: this.dynTtl,
      });
      return mapLeaderboard(res, kind);
    });
  }

  async getMatchesByLeagueSeason(leagueNativeId: string, season?: string): Promise<Match[]> {
    const res = await this.nullable(async () =>
      this.http.getJson<FdMatchesResponse>(`/competitions/${leagueNativeId}/matches`, {
        query: { season },
        cacheTtl: this.dynTtl,
      }),
    );
    return (res?.matches ?? []).map(mapMatch);
  }

  async getTeamProfile(teamNativeId: string): Promise<TeamProfile | null> {
    return this.nullable(async () => {
      const res = await this.http.getJson<FdTeamResponse>(`/teams/${teamNativeId}`, { cacheTtl: this.staticTtl });
      return mapTeamProfile(res);
    });
  }

  async getPlayer(playerNativeId: string): Promise<PlayerFull | null> {
    return this.nullable(async () => {
      const res = await this.http.getJson<FdPersonResponse>(`/persons/${playerNativeId}`, { cacheTtl: this.staticTtl });
      return mapPerson(res);
    });
  }

  /** Turn expected provider failures (403 historical, 404 unknown) into null. */
  private async nullable<T>(fn: () => Promise<T>): Promise<T | null> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ProviderError && (e.status === 403 || e.status === 404)) return null;
      throw e;
    }
  }
}
