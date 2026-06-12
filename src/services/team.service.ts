import { decodeId, type GlobalId, type ProviderId } from '../domain/ids.js';
import type { TeamProfile, TeamSearchHit } from '../domain/team.js';
import type { Venue } from '../domain/venue.js';
import { owner } from './resolve.js';
import { registry } from '../providers/registry.js';

/**
 * "Complete enough" = has a logo AND a stadium capacity. football-data gives
 * logo + coach + venue NAME but no capacity/city/image, so it triggers a single
 * cheap enrichment call; API-Football already has everything and skips it.
 */
function isComplete(tp: TeamProfile): boolean {
  return tp.team.logo != null && tp.team.venue?.capacity != null;
}

function norm(s: string): string {
  return (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^\x00-\x7f]/g, '') // drop diacritics/non-ascii
    .replace(/\b(fc|afc|cf|sc|ac|cd|club)\b/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function nameOverlap(a: string, b: string): number {
  const ta = new Set(norm(a).split(' ').filter(Boolean));
  const tb = new Set(norm(b).split(' ').filter(Boolean));
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return common;
}

/** founded year is the reliable key (like DOB for players); name is the tie-break. */
function pickBest(hits: TeamSearchHit[], name: string, founded: number | null): TeamSearchHit | null {
  if (!hits.length) return null;
  if (founded != null) {
    const byFounded = hits.filter((h) => h.founded === founded);
    if (byFounded.length) return byFounded.sort((a, b) => nameOverlap(b.name, name) - nameOverlap(a.name, name))[0]!;
  }
  // Country-filtered search + name match is low-risk for teams.
  const ranked = hits
    .map((h) => ({ h, score: nameOverlap(h.name, name) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.h ?? null;
}

async function safe<T>(p: Promise<T> | undefined): Promise<T | null> {
  if (!p) return null;
  try {
    return await p;
  } catch {
    return null;
  }
}

function mergeVenue(base: Venue | null, extra: Venue | null): Venue | null {
  if (!extra) return base;
  if (!base) return extra;
  return {
    ...base,
    name: base.name ?? extra.name,
    city: base.city ?? extra.city,
    country: base.country ?? extra.country,
    capacity: base.capacity ?? extra.capacity,
    surface: base.surface ?? extra.surface,
    image: base.image ?? extra.image,
  };
}

function merge(base: TeamProfile, hit: TeamSearchHit): TeamProfile {
  return {
    ...base,
    team: {
      ...base.team,
      logo: base.team.logo ?? hit.logo,
      code: base.team.code ?? hit.code,
      founded: base.team.founded ?? hit.founded,
      country: base.team.country ?? hit.country,
      venue: mergeVenue(base.team.venue, hit.venue),
    },
    sources: [decodeId(base.team.id).provider, decodeId(hit.id).provider],
  };
}

/** Try every OTHER provider that can search teams; return the first good match. */
async function enrich(name: string, country: string | null, founded: number | null, exclude: ProviderId): Promise<TeamSearchHit | null> {
  for (const provider of registry.all()) {
    if (provider.id === exclude || !provider.capabilities.has('team.search') || !provider.searchTeams) continue;
    const hits = await safe(provider.searchTeams({ name, country, founded }));
    if (!hits?.length) continue;
    const best = pickBest(hits, name, founded);
    if (best) return best;
  }
  return null;
}

export const teamService = {
  /**
   * 1) owning provider (cache first) → 2) if logo/stadium-capacity missing, ONE
   * cheap `searchTeams` call on another provider, matched by founded year, merge
   * the venue/logo → 3) only the owner's data if nobody else has more.
   */
  async getProfile(id: GlobalId): Promise<TeamProfile | null> {
    const { provider, nativeId } = owner(id);
    const self = decodeId(id).provider;
    const primary = await safe(provider.getTeamProfile?.(nativeId));
    if (!primary) return null; // no name to search with
    if (isComplete(primary)) return { ...primary, sources: [self] };

    const hit = primary.team.name
      ? await enrich(primary.team.name, primary.team.country?.name ?? null, primary.team.founded, self)
      : null;
    return hit ? merge(primary, hit) : { ...primary, sources: [self] };
  },
};
