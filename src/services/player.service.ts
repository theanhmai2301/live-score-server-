import { decodeId, type GlobalId, type ProviderId } from '../domain/ids.js';
import type { PlayerFull, PlayerSearchHit } from '../domain/player.js';
import { owner } from './resolve.js';
import { registry } from '../providers/registry.js';

// ── completeness ────────────────────────────────────────────────────────────
function hasBio(p: PlayerFull): boolean {
  const b = p.biography;
  return b.transfers.length > 0 || b.statsBySeason.length > 0 || b.awards.length > 0;
}
function isComplete(p: PlayerFull): boolean {
  return p.profile.photo != null && hasBio(p);
}

// ── name matching (DOB is the reliable key; name overlap is the tie-breaker) ──
function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function nameOverlap(a: string, b: string): number {
  const ta = new Set(norm(a).split(' ').filter(Boolean));
  const tb = new Set(norm(b).split(' ').filter(Boolean));
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return common;
}
function pickBest(hits: PlayerSearchHit[], name: string, dob: string | null): PlayerSearchHit | null {
  if (!hits.length) return null;
  if (dob) {
    // DOB is the trustworthy key: if we have one but nothing matches, DON'T guess
    // by name (would risk attaching the wrong player's photo/biography).
    const byDob = hits.filter((h) => h.dob === dob);
    return byDob.length ? byDob.sort((a, b) => nameOverlap(b.name, name) - nameOverlap(a.name, name))[0]! : null;
  }
  // No DOB to verify against: only accept a strong match (fore- AND surname).
  const ranked = hits
    .map((h) => ({ h, score: nameOverlap(h.name, name) }))
    .filter((x) => x.score >= 2)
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

/** Try every OTHER provider that can search players; return the first full hit. */
async function enrich(name: string, dob: string | null, season: string | undefined, exclude: ProviderId): Promise<PlayerFull | null> {
  for (const provider of registry.all()) {
    if (provider.id === exclude || !provider.capabilities.has('player.search') || !provider.searchPlayers) continue;
    const hits = await safe(provider.searchPlayers({ name, dob }));
    if (!hits?.length) continue;
    const best = pickBest(hits, name, dob);
    if (!best) continue;
    const full = await safe(provider.getPlayer?.(decodeId(best.id).nativeId, season));
    if (full) return full;
  }
  return null;
}

/** Base wins for identity fields; enrichment fills the gaps (photo, bio, club). */
function mergePlayer(base: PlayerFull, extra: PlayerFull): PlayerFull {
  const bp = base.profile;
  const ep = extra.profile;
  return {
    profile: {
      ...bp,
      displayName: bp.displayName ?? ep.displayName,
      firstName: bp.firstName ?? ep.firstName,
      lastName: bp.lastName ?? ep.lastName,
      nationality: bp.nationality ?? ep.nationality,
      birthDate: bp.birthDate ?? ep.birthDate,
      age: bp.age ?? ep.age,
      heightCm: bp.heightCm ?? ep.heightCm,
      weightKg: bp.weightKg ?? ep.weightKg,
      preferredFoot: bp.preferredFoot !== 'unknown' ? bp.preferredFoot : ep.preferredFoot,
      position: bp.position !== 'unknown' ? bp.position : ep.position,
      shirtNumber: bp.shirtNumber ?? ep.shirtNumber,
      photo: bp.photo ?? ep.photo,
      currentTeam: ep.currentTeam ?? bp.currentTeam, // enrichment club is usually more accurate
    },
    biography: hasBio(base) ? base.biography : extra.biography,
    sources: [decodeId(base.profile.id).provider, decodeId(extra.profile.id).provider],
  };
}

export const playerService = {
  /**
   * 1) owning provider → 2) if photo/bio missing, search every other provider by
   * name+DOB and merge the richest match → 3) only null if nobody has anything.
   */
  async get(id: GlobalId, season?: string): Promise<PlayerFull | null> {
    const { provider, nativeId } = owner(id);
    const self = decodeId(id).provider;
    const primary = await safe(provider.getPlayer?.(nativeId, season));
    if (primary && isComplete(primary)) return { ...primary, sources: [self] };

    const name = primary?.profile.fullName || primary?.profile.displayName || null;
    const dob = primary?.profile.birthDate ?? null;
    const extra = name ? await enrich(name, dob, season, self) : null;

    if (!primary && !extra) return null;
    if (!primary) return extra;
    if (!extra) return { ...primary, sources: [self] };
    return mergePlayer(primary, extra);
  },
};
