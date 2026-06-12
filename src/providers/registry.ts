import { config, providerConfigured } from '../config.js';
import type { ProviderId } from '../domain/ids.js';
import type { Capability, FootballProvider } from './types.js';
import { ApiFootballProvider } from './api-football/index.js';
import { FlashscoreProvider } from './flashscore/index.js';
import { FootballDataOrgProvider } from './football-data-org/index.js';

/**
 * Builds and holds the configured provider adapters, and routes each capability
 * to a provider based on `config.routing`. This indirection is what lets us swap
 * data sources without touching the service or client layers.
 */
class ProviderRegistry {
  private byId = new Map<ProviderId, FootballProvider>();

  constructor() {
    // Register every adapter we have an implementation for AND a key for.
    this.register('api-football', () => new ApiFootballProvider());
    this.register('flashscore', () => new FlashscoreProvider());
    this.register('football-data-org', () => new FootballDataOrgProvider());
    // footystats / anysport: adapters are stubs for now; add them here once
    // implemented and they become routable automatically.
  }

  private register(id: ProviderId, factory: () => FootballProvider): void {
    if (!providerConfigured(id)) return;
    try {
      this.byId.set(id, factory());
    } catch {
      // A misconfigured provider must never break the others.
    }
  }

  /** First configured provider (in preference order) that supports `cap`. */
  get(cap: Capability): FootballProvider | null {
    const order = config.routing[cap] ?? [];
    for (const id of order) {
      const p = this.byId.get(id);
      if (p && p.capabilities.has(cap)) return p;
    }
    // Fallback: any registered provider that happens to support it.
    for (const p of this.byId.values()) {
      if (p.capabilities.has(cap)) return p;
    }
    return null;
  }

  /** The specific provider that owns a decoded id, if registered. */
  byProvider(id: ProviderId): FootballProvider | null {
    return this.byId.get(id) ?? null;
  }

  all(): FootballProvider[] {
    return [...this.byId.values()];
  }
}

export const registry = new ProviderRegistry();

/** Throwing accessor for routes/services that require a capability. */
export function requireProvider(cap: Capability): FootballProvider {
  const p = registry.get(cap);
  if (!p) throw new Error(`No provider configured for capability "${cap}"`);
  return p;
}
