/**
 * Global, provider-agnostic identity scheme.
 *
 * Mobile clients only ever see an opaque `GlobalId` string of the form
 *   `<provider>:<entity>:<nativeId>`   e.g. "api-football:match:1520718"
 *                                            "flashscore:match:jXP8f29S"
 *
 * The server can decode it back to the provider + native id, so we can swap or
 * add providers without changing client code. Because the provider is embedded,
 * two providers describing the same real-world match get *different* GlobalIds;
 * cross-provider identity resolution (merging) is a separate concern handled by
 * an entity-resolution layer, not by the id itself.
 */

export type EntityType =
  | 'league'
  | 'season'
  | 'team'
  | 'player'
  | 'coach'
  | 'match'
  | 'venue'
  | 'round';

export type ProviderId =
  | 'api-football'
  | 'flashscore'
  | 'football-data-org'
  | 'footystats'
  | 'anysport';

/** Opaque to clients; structured to the server. */
export type GlobalId = string;

const SEP = ':';

export function makeId(provider: ProviderId, entity: EntityType, nativeId: string | number): GlobalId {
  return `${provider}${SEP}${entity}${SEP}${nativeId}`;
}

export interface DecodedId {
  provider: ProviderId;
  entity: EntityType;
  nativeId: string;
}

export function decodeId(id: GlobalId): DecodedId {
  const first = id.indexOf(SEP);
  const second = id.indexOf(SEP, first + 1);
  if (first < 0 || second < 0) {
    throw new BadIdError(id);
  }
  const provider = id.slice(0, first) as ProviderId;
  const entity = id.slice(first + 1, second) as EntityType;
  const nativeId = id.slice(second + 1);
  if (!nativeId) throw new BadIdError(id);
  return { provider, entity, nativeId };
}

export class BadIdError extends Error {
  constructor(public readonly id: string) {
    super(`Malformed GlobalId: "${id}" (expected "<provider>:<entity>:<nativeId>")`);
    this.name = 'BadIdError';
  }
}

/** A reference back to the source provider, attached to every normalized entity. */
export interface ProviderRef {
  provider: ProviderId;
  nativeId: string;
  /** Original deep-link / fetch path when the provider exposes one (e.g. Flashscore). */
  href?: string;
}
