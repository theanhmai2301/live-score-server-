import { decodeId, type GlobalId, type ProviderId } from '../domain/ids.js';
import { registry } from '../providers/registry.js';
import type { FootballProvider } from '../providers/types.js';

/**
 * Resolve the provider that OWNS a global id. Native ids are provider-specific,
 * so standings/leaderboards/matches/team/player all follow the id's provider —
 * exactly like match detail does.
 */
export function owner(id: GlobalId): { provider: FootballProvider; nativeId: string } {
  const decoded = decodeId(id);
  const provider = registry.byProvider(decoded.provider);
  if (!provider) throw new Error(`Provider "${decoded.provider}" for id "${id}" is not configured`);
  return { provider, nativeId: decoded.nativeId };
}

/** A registered provider by id, or null. */
export function providerById(id: ProviderId): FootballProvider | null {
  return registry.byProvider(id);
}
