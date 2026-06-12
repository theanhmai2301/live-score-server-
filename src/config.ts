import 'dotenv/config';
import type { ProviderId } from './domain/ids.js';
import type { Capability } from './providers/types.js';

function str(key: string, fallback = ''): string {
  return process.env[key] ?? fallback;
}
function num(key: string, fallback: number): number {
  const v = process.env[key];
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function bool(key: string, fallback: boolean): boolean {
  const v = process.env[key];
  if (v === undefined || v === '') return fallback;
  return /^(1|true|yes|on)$/i.test(v);
}

export interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
}

export interface AppConfig {
  port: number;
  host: string;
  logLevel: string;
  corsOrigins: string[];
  cache: {
    live: number;
    static: number;
    persist: boolean;
    dir: string;
    persistMinTtl: number;
    flushIntervalMs: number;
  };
  providers: Record<ProviderId, ProviderConfig>;
  /** Which provider serves each capability (first match wins, see registry). */
  routing: Partial<Record<Capability, ProviderId[]>>;
}

const primary = (str('PRIMARY_PROVIDER', 'api-football') as ProviderId);
const history = (str('HISTORY_PROVIDER', 'flashscore') as ProviderId);
const metadata = (str('METADATA_PROVIDER', 'football-data-org') as ProviderId);

export const config: AppConfig = {
  port: num('PORT', 3000),
  host: str('HOST', '0.0.0.0'),
  logLevel: str('LOG_LEVEL', 'info'),
  corsOrigins: str('CORS_ORIGINS', '*').split(',').map((s) => s.trim()).filter(Boolean),
  cache: {
    live: num('CACHE_TTL_LIVE', 15),
    static: num('CACHE_TTL_STATIC', 3600),
    persist: bool('CACHE_PERSIST', true),
    dir: str('CACHE_DIR', '.cache'),
    persistMinTtl: num('CACHE_PERSIST_MIN_TTL', 300),
    flushIntervalMs: num('CACHE_FLUSH_MS', 15000),
  },
  providers: {
    'api-football': {
      baseUrl: str('APIFOOTBALL_BASE_URL', 'https://v3.football.api-sports.io'),
      apiKey: str('APIFOOTBALL_KEY'),
    },
    flashscore: {
      baseUrl: str('FLASHSCORE_BASE_URL', 'https://api.sportdb.dev/api/flashscore/football'),
      apiKey: str('FLASHSCORE_KEY'),
    },
    'football-data-org': {
      baseUrl: str('FOOTBALLDATA_BASE_URL', 'https://api.football-data.org/v4'),
      apiKey: str('FOOTBALLDATA_KEY'),
    },
    footystats: {
      baseUrl: str('FOOTYSTATS_BASE_URL', 'https://api.football-data-api.com'),
      apiKey: str('FOOTYSTATS_KEY'),
    },
    anysport: {
      baseUrl: str('ANYSPORT_BASE_URL', 'https://api.anysport.io/v1'),
      apiKey: str('ANYSPORT_KEY'),
    },
  },
  // Order = preference. Registry picks the first provider that (a) is in this
  // list and (b) actually declares the capability. Change these to re-route
  // without touching any other code.
  routing: {
    'matches.live': [primary, history],
    'matches.byDate': [primary, history, metadata],
    'match.summary': [primary, history, metadata],
    'match.lineups': [primary, history],
    'match.statistics': [primary, history],
    'match.playerStatistics': [primary],
    'match.timeline': [primary, history],
    'leagues.list': [metadata, history, primary],
    'league.standings': [metadata, primary, history],
    'league.leaderboard': [metadata, primary],
    'league.matches': [history, metadata, primary],
    'team.profile': [metadata, primary],
    'player.profile': [primary, metadata],
  },
};

export function providerConfigured(id: ProviderId): boolean {
  return Boolean(config.providers[id]?.apiKey);
}
