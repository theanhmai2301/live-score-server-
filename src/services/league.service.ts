import type { League, Standings, Leaderboard, LeaderboardKind } from '../domain/league.js';
import type { Match } from '../domain/match.js';
import type { ProviderId } from '../domain/ids.js';
import { registry, requireProvider } from '../providers/registry.js';
import type { ProviderHealth } from '../providers/types.js';
import { owner, providerById } from './resolve.js';

export const leagueService = {
  getLeagues(query?: { country?: string; search?: string; provider?: ProviderId }): Promise<League[]> {
    // Optional ?provider= picks the source; otherwise the routed default.
    if (query?.provider) {
      const p = providerById(query.provider);
      if (p?.getLeagues) return p.getLeagues(query);
    }
    return requireProvider('leagues.list').getLeagues!(query);
  },

  getStandings(leagueId: string, season?: string): Promise<Standings | null> {
    const { provider, nativeId } = owner(leagueId);
    return provider.getStandings?.(nativeId, season) ?? Promise.resolve(null);
  },

  getLeaderboard(leagueId: string, kind: LeaderboardKind, season?: string): Promise<Leaderboard | null> {
    const { provider, nativeId } = owner(leagueId);
    return provider.getLeaderboard?.(nativeId, kind, season) ?? Promise.resolve(null);
  },

  getMatches(leagueId: string, season?: string): Promise<Match[]> {
    const { provider, nativeId } = owner(leagueId);
    return provider.getMatchesByLeagueSeason?.(nativeId, season) ?? Promise.resolve([]);
  },
};

export const healthService = {
  async providers(): Promise<ProviderHealth[]> {
    return Promise.all(registry.all().map((p) => p.health()));
  },
};
