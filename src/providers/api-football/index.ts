import { HttpClient } from '../http.js';
import { config } from '../../config.js';
import type { Capability, FootballProvider, ProviderHealth } from '../types.js';
import type { ProviderId } from '../../domain/ids.js';
import type { TeamSide } from '../../domain/enums.js';
import type { Match } from '../../domain/match.js';
import type { MatchLineups, TeamLineup } from '../../domain/lineup.js';
import type { MatchStatistics } from '../../domain/statistics.js';
import type { MatchPlayerStatistics } from '../../domain/statistics.js';
import type { MatchTimeline } from '../../domain/event.js';
import type { League, Standings, Leaderboard, LeaderboardKind } from '../../domain/league.js';
import type { TeamProfile, TeamSearchHit } from '../../domain/team.js';
import type { PlayerFull, PlayerSearchHit } from '../../domain/player.js';
import type {
  ApiFootballEnvelope,
  AfFixture,
  AfLineup,
  AfTeamStatistics,
  AfEvent,
  AfTeamPlayers,
  AfStandingsResponseItem,
  AfPlayerSeasonEntry,
  AfTeamInfo,
  AfSquad,
  AfCoach,
  AfTransfers,
  AfTrophy,
  AfLeagueEntry,
  AfPlayerProfile,
} from './types.js';
import {
  mapFixture,
  mapLineup,
  mapTeamStatistics,
  mapEvent,
  mapPlayerStats,
  mapStandings,
  mapLeaderboard,
  mapTeamProfile,
  mapPlayerFull,
  mapLeague,
  mapPlayerSearchHit,
  mapTeamSearchHit,
} from './mappers.js';

/** Free plan only serves seasons 2022-2024; default to the latest of those. */
const DEFAULT_SEASON = '2023';
const LEADERBOARD_ENDPOINT: Record<LeaderboardKind, string> = {
  scorers: 'topscorers',
  assists: 'topassists',
  yellow_cards: 'topyellowcards',
  red_cards: 'topredcards',
};

/** Search terms to try (surname first, then forename) — names differ across providers. */
function searchTerms(name: string): string[] {
  const tokens = (name ?? '')
    .normalize('NFD')
    .replace(/[^\x00-\x7F]/g, '') // drop diacritics/non-ASCII, keep ASCII letters
    .replace(/[.\-']/g, ' ')
    .split(/\s+/)
    .filter((t) => /^[a-zA-Z]+$/.test(t) && t.length >= 3);
  if (!tokens.length) return [];
  const last = tokens[tokens.length - 1]!;
  const first = tokens[0]!;
  return first !== last ? [last, first] : [last];
}

/** Team search term: drop club-type suffixes (FC/AFC/…) so names match across providers. */
function teamSearchTerm(name: string): string | null {
  const cleaned = (name ?? '')
    .normalize('NFD').replace(/[^\x00-\x7F]/g, '')
    .replace(/\b(fc|afc|cf|sc|ac|cd|sv|fk|bk|us|usl)\b/gi, '')
    .replace(/[^a-zA-Z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 3 ? cleaned : name?.trim() || null;
}

const ID: ProviderId = 'api-football';
const LIVE_TTL = config.cache.live;

/**
 * API-Football (api-sports.io v3) adapter — primary source for live/recent
 * matches, lineups (with grid), statistics (incl. xG), events, player stats.
 *
 * Free-plan limitation: fixture date queries are restricted to ~today ±1 day;
 * historical seasons are routed to another provider via the registry.
 */
export class ApiFootballProvider implements FootballProvider {
  readonly id = ID;
  readonly capabilities: ReadonlySet<Capability> = new Set<Capability>([
    'matches.byDate',
    'matches.live',
    'match.summary',
    'match.lineups',
    'match.statistics',
    'match.playerStatistics',
    'match.timeline',
    'leagues.list',
    'league.standings',
    'league.leaderboard',
    'league.matches',
    'team.profile',
    'team.search',
    'player.profile',
    'player.search',
  ]);

  private http: HttpClient;

  constructor() {
    const cfg = config.providers[ID];
    this.http = new HttpClient(ID, cfg.baseUrl, { 'x-apisports-key': cfg.apiKey });
  }

  async health(): Promise<ProviderHealth> {
    try {
      const env = await this.http.getJson<ApiFootballEnvelope<{
        subscription?: { plan?: string; active?: boolean };
        requests?: { current?: number; limit_day?: number };
      }>>('/status', { cacheTtl: 60 });
      const r = env.response;
      return {
        provider: ID,
        ok: Boolean(r?.subscription?.active),
        detail: r?.subscription?.plan,
        quota: { used: r?.requests?.current ?? null, limit: r?.requests?.limit_day ?? null, window: 'day' },
      };
    } catch (e) {
      return { provider: ID, ok: false, detail: String(e) };
    }
  }

  // ── matches ────────────────────────────────────────────────────────────────
  async getMatchesByDate(date: string): Promise<Match[]> {
    const env = await this.fetchFixtures({ date });
    return env.map(mapFixture);
  }

  async getLiveMatches(): Promise<Match[]> {
    const env = await this.fetchFixtures({ live: 'all' });
    return env.map(mapFixture);
  }

  async getMatch(nativeId: string): Promise<Match | null> {
    const raw = await this.getFixtureRaw(nativeId);
    return raw ? mapFixture(raw) : null;
  }

  async getMatchLineups(nativeId: string): Promise<MatchLineups | null> {
    const [fixture, env] = await Promise.all([
      this.getFixtureRaw(nativeId),
      this.http.getJson<ApiFootballEnvelope<AfLineup[]>>('/fixtures/lineups', {
        query: { fixture: nativeId },
        cacheTtl: LIVE_TTL,
      }),
    ]);
    const lineups = env.response ?? [];
    if (lineups.length === 0) return null;

    const sideOf = this.sideResolver(fixture);
    const mapped = lineups.map((l, i) => mapLineup(l, sideOf(l.team.id) ?? (i === 0 ? 'home' : 'away')));
    const home = mapped.find((t) => t.side === 'home') ?? null;
    const away = mapped.find((t) => t.side === 'away') ?? null;

    return {
      matchId: `${ID}:match:${nativeId}`,
      confirmed: (home?.startXI.length ?? 0) > 0 || (away?.startXI.length ?? 0) > 0,
      home,
      away,
    };
  }

  async getMatchStatistics(nativeId: string): Promise<MatchStatistics | null> {
    const [fixture, env] = await Promise.all([
      this.getFixtureRaw(nativeId),
      this.http.getJson<ApiFootballEnvelope<AfTeamStatistics[]>>('/fixtures/statistics', {
        query: { fixture: nativeId },
        cacheTtl: LIVE_TTL,
      }),
    ]);
    const stats = env.response ?? [];
    if (stats.length === 0) return null;

    const sideOf = this.sideResolver(fixture);
    const result: MatchStatistics = { matchId: `${ID}:match:${nativeId}`, home: null, away: null };
    stats.forEach((s, i) => {
      const side = sideOf(s.team.id) ?? (i === 0 ? 'home' : 'away');
      const mapped = mapTeamStatistics(s, side);
      if (side === 'home') result.home = mapped;
      else result.away = mapped;
    });
    return result;
  }

  async getMatchTimeline(nativeId: string): Promise<MatchTimeline | null> {
    const [fixture, env] = await Promise.all([
      this.getFixtureRaw(nativeId),
      this.http.getJson<ApiFootballEnvelope<AfEvent[]>>('/fixtures/events', {
        query: { fixture: nativeId },
        cacheTtl: LIVE_TTL,
      }),
    ]);
    const events = env.response ?? [];
    const sideOf = this.sideResolver(fixture);
    return {
      matchId: `${ID}:match:${nativeId}`,
      events: events.map((e, i) => mapEvent(e, i, e.team ? sideOf(e.team.id) : null)),
    };
  }

  async getMatchPlayerStatistics(nativeId: string): Promise<MatchPlayerStatistics | null> {
    const [fixture, env] = await Promise.all([
      this.getFixtureRaw(nativeId),
      this.http.getJson<ApiFootballEnvelope<AfTeamPlayers[]>>('/fixtures/players', {
        query: { fixture: nativeId },
        cacheTtl: LIVE_TTL,
      }),
    ]);
    const teams = env.response ?? [];
    if (teams.length === 0) return null;

    const sideOf = this.sideResolver(fixture);
    const result: MatchPlayerStatistics = { matchId: `${ID}:match:${nativeId}`, home: [], away: [] };
    teams.forEach((t, i) => {
      const side = sideOf(t.team.id) ?? (i === 0 ? 'home' : 'away');
      const mapped = t.players.map((p) => mapPlayerStats(p, t.team.id));
      if (side === 'home') result.home = mapped;
      else result.away = mapped;
    });
    return result;
  }

  // ── leagues / standings / leaderboards ───────────────────────────────────────
  async getLeagues(query?: { country?: string; search?: string }): Promise<League[]> {
    const env = await this.http.getJson<ApiFootballEnvelope<AfLeagueEntry[]>>('/leagues', {
      query: { country: query?.country, search: query?.search },
      cacheTtl: config.cache.static,
    });
    return (env.response ?? []).map(mapLeague);
  }

  async getStandings(leagueNativeId: string, season?: string): Promise<Standings | null> {
    const env = await this.http.getJson<ApiFootballEnvelope<AfStandingsResponseItem[]>>('/standings', {
      query: { league: leagueNativeId, season: season ?? DEFAULT_SEASON },
      cacheTtl: config.cache.static,
    });
    const item = env.response?.[0];
    return item ? mapStandings(item) : null;
  }

  async getLeaderboard(leagueNativeId: string, kind: LeaderboardKind, season?: string): Promise<Leaderboard | null> {
    const env = await this.http.getJson<ApiFootballEnvelope<AfPlayerSeasonEntry[]>>(`/players/${LEADERBOARD_ENDPOINT[kind]}`, {
      query: { league: leagueNativeId, season: season ?? DEFAULT_SEASON },
      cacheTtl: config.cache.static,
    });
    const entries = env.response ?? [];
    return entries.length ? mapLeaderboard(entries, kind, Number(leagueNativeId), season ?? DEFAULT_SEASON) : null;
  }

  async getMatchesByLeagueSeason(leagueNativeId: string, season?: string): Promise<Match[]> {
    const env = await this.http.getJson<ApiFootballEnvelope<AfFixture[]>>('/fixtures', {
      query: { league: leagueNativeId, season: season ?? DEFAULT_SEASON },
      cacheTtl: config.cache.static,
    });
    return (env.response ?? []).map(mapFixture);
  }

  // ── team / player profiles ────────────────────────────────────────────────────
  async getTeamProfile(teamNativeId: string): Promise<TeamProfile | null> {
    const [info, squad, coaches] = await Promise.all([
      this.http.getJson<ApiFootballEnvelope<AfTeamInfo[]>>('/teams', { query: { id: teamNativeId }, cacheTtl: config.cache.static }),
      this.http.getJson<ApiFootballEnvelope<AfSquad[]>>('/players/squads', { query: { team: teamNativeId }, cacheTtl: config.cache.static }),
      this.http.getJson<ApiFootballEnvelope<AfCoach[]>>('/coachs', { query: { team: teamNativeId }, cacheTtl: config.cache.static }),
    ]);
    const teamInfo = info.response?.[0];
    if (!teamInfo) return null;
    return mapTeamProfile(teamInfo, squad.response?.[0] ?? null, coaches.response ?? []);
  }

  /** ONE call: /teams?search= returns team + venue together (cheap for enrichment). */
  async searchTeams(query: { name: string; country?: string | null; founded?: number | null }): Promise<TeamSearchHit[]> {
    const term = teamSearchTerm(query.name);
    if (!term) return [];
    const env = await this.http.getJson<ApiFootballEnvelope<AfTeamInfo[]>>('/teams', {
      query: { search: term, country: query.country ?? undefined },
      cacheTtl: config.cache.static,
    });
    return (env.response ?? []).map(mapTeamSearchHit);
  }

  async getPlayer(playerNativeId: string, season?: string): Promise<PlayerFull | null> {
    const [player, transfers, trophies] = await Promise.all([
      this.http.getJson<ApiFootballEnvelope<AfPlayerSeasonEntry[]>>('/players', { query: { id: playerNativeId, season: season ?? DEFAULT_SEASON }, cacheTtl: config.cache.static }),
      this.http.getJson<ApiFootballEnvelope<AfTransfers[]>>('/transfers', { query: { player: playerNativeId }, cacheTtl: config.cache.static }),
      this.http.getJson<ApiFootballEnvelope<AfTrophy[]>>('/trophies', { query: { player: playerNativeId }, cacheTtl: config.cache.static }),
    ]);
    const entry = player.response?.[0];
    if (!entry) return null;
    return mapPlayerFull(entry, transfers.response?.[0] ?? null, trophies.response ?? []);
  }

  async searchPlayers(query: { name: string; dob?: string | null }): Promise<PlayerSearchHit[]> {
    const terms = searchTerms(query.name);
    const found = new Map<number, AfPlayerProfile>();
    const dob = query.dob ?? null;
    const dobFound = () => dob != null && [...found.values()].some((c) => c.player.birth?.date === dob);
    // Quota-conscious: early-exit on DOB means usually 1 call; cap the worst case.
    // Free plan = 100 req/day, and results are cached, so keep this small.
    const MAX_PAGES = 2;
    for (const term of terms) {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const env = await this.http.getJson<ApiFootballEnvelope<AfPlayerProfile[]>>('/players/profiles', {
          query: { search: term, page },
          cacheTtl: config.cache.static,
        });
        for (const c of env.response ?? []) found.set(c.player.id, c);
        if (dobFound()) return [...found.values()].map(mapPlayerSearchHit);
        if (page >= (env.paging?.total ?? 1)) break;
      }
    }
    return [...found.values()].map(mapPlayerSearchHit);
  }

  // ── internals ────────────────────────────────────────────────────────────────
  private async fetchFixtures(query: Record<string, string>): Promise<AfFixture[]> {
    const env = await this.http.getJson<ApiFootballEnvelope<AfFixture[]>>('/fixtures', {
      query,
      cacheTtl: LIVE_TTL,
    });
    return env.response ?? [];
  }

  private async getFixtureRaw(nativeId: string): Promise<AfFixture | null> {
    const env = await this.http.getJson<ApiFootballEnvelope<AfFixture[]>>('/fixtures', {
      query: { id: nativeId },
      cacheTtl: LIVE_TTL,
    });
    return env.response?.[0] ?? null;
  }

  /** Returns a fn mapping a raw team id to home/away using the fixture summary. */
  private sideResolver(fixture: AfFixture | null): (teamId: number) => TeamSide | null {
    const homeId = fixture?.teams.home.id;
    const awayId = fixture?.teams.away.id;
    return (teamId: number) => {
      if (teamId === homeId) return 'home';
      if (teamId === awayId) return 'away';
      return null;
    };
  }
}
