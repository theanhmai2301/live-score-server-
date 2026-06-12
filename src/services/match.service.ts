import { decodeId, type GlobalId } from '../domain/ids.js';
import type { Match, MatchDetail } from '../domain/match.js';
import type { MatchLineups } from '../domain/lineup.js';
import type { MatchStatistics, MatchPlayerStatistics } from '../domain/statistics.js';
import type { MatchTimeline } from '../domain/event.js';
import { registry, requireProvider } from '../providers/registry.js';
import type { FootballProvider } from '../providers/types.js';

/** Resolve the provider that OWNS a global id (native ids are provider-specific). */
function owner(id: GlobalId): { provider: FootballProvider; nativeId: string } {
  const decoded = decodeId(id);
  const provider = registry.byProvider(decoded.provider);
  if (!provider) throw new Error(`Provider "${decoded.provider}" for id "${id}" is not configured`);
  return { provider, nativeId: decoded.nativeId };
}

export const matchService = {
  listByDate(date: string): Promise<Match[]> {
    return requireProvider('matches.byDate').getMatchesByDate!(date);
  },

  listLive(): Promise<Match[]> {
    return requireProvider('matches.live').getLiveMatches!();
  },

  getSummary(id: GlobalId): Promise<Match | null> {
    const { provider, nativeId } = owner(id);
    return provider.getMatch?.(nativeId) ?? Promise.resolve(null);
  },

  getLineups(id: GlobalId): Promise<MatchLineups | null> {
    const { provider, nativeId } = owner(id);
    return provider.getMatchLineups?.(nativeId) ?? Promise.resolve(null);
  },

  getStatistics(id: GlobalId): Promise<MatchStatistics | null> {
    const { provider, nativeId } = owner(id);
    return provider.getMatchStatistics?.(nativeId) ?? Promise.resolve(null);
  },

  getPlayerStatistics(id: GlobalId): Promise<MatchPlayerStatistics | null> {
    const { provider, nativeId } = owner(id);
    return provider.getMatchPlayerStatistics?.(nativeId) ?? Promise.resolve(null);
  },

  getTimeline(id: GlobalId): Promise<MatchTimeline | null> {
    const { provider, nativeId } = owner(id);
    return provider.getMatchTimeline?.(nativeId) ?? Promise.resolve(null);
  },

  /**
   * Fully-hydrated match: summary + lineups + timeline + statistics + player
   * stats, fetched in parallel from the owning provider. Sections the provider
   * doesn't support come back null instead of failing the whole response.
   */
  async getDetail(id: GlobalId): Promise<MatchDetail | null> {
    const { provider, nativeId } = owner(id);

    const [match, lineups, timeline, statistics, playerStatistics] = await Promise.all([
      safe(provider.getMatch?.(nativeId)),
      safe(provider.getMatchLineups?.(nativeId)),
      safe(provider.getMatchTimeline?.(nativeId)),
      safe(provider.getMatchStatistics?.(nativeId)),
      safe(provider.getMatchPlayerStatistics?.(nativeId)),
    ]);

    if (!match) return null;
    return { match, lineups, timeline, statistics, playerStatistics };
  },
};

/** Swallow a single section's failure so one bad endpoint can't sink the detail. */
async function safe<T>(p: Promise<T> | undefined): Promise<T | null> {
  if (!p) return null;
  try {
    return await p;
  } catch {
    return null;
  }
}
