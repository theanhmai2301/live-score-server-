import { HttpClient } from '../http.js';
import { config } from '../../config.js';
import type { Capability, FootballProvider, ProviderHealth } from '../types.js';
import type { ProviderId } from '../../domain/ids.js';
import type { Match } from '../../domain/match.js';
import type { League } from '../../domain/league.js';
import type { MatchLineups } from '../../domain/lineup.js';
import type { MatchStatistics } from '../../domain/statistics.js';
import type { MatchTimeline } from '../../domain/event.js';
import type { FsCountry, FsCompetition, FsDetails, FsStatPeriod, FsLineupSection, FsCompetitionNode, FsResultMatch } from './types.js';
import { mapCompetition, mapStatistics, mapSummary, mapTimeline, mapLineups, mapResultMatch } from './mappers.js';

const ID: ProviderId = 'flashscore';

/**
 * Flashscore proxy (sportdb.dev) adapter — source for HISTORICAL match depth
 * that the API-Football free plan can't reach: past-season lineups (with grid),
 * statistics (incl. xG) and timelines. Also exposes league navigation.
 *
 * One HTTP client rooted at `.../api/flashscore`; navigation lives under
 * `/football/...` and match detail under `/match/{eventId}/...`.
 */
export class FlashscoreProvider implements FootballProvider {
  readonly id = ID;
  readonly capabilities: ReadonlySet<Capability> = new Set<Capability>([
    'leagues.list',
    'league.matches',
    'match.summary',
    'match.lineups',
    'match.statistics',
    'match.timeline',
  ]);

  private http: HttpClient;
  private staticTtl = config.cache.static;

  constructor() {
    const cfg = config.providers[ID];
    const root = cfg.baseUrl.replace(/\/football\/?$/, ''); // .../api/flashscore
    this.http = new HttpClient(ID, root, { 'X-API-Key': cfg.apiKey });
  }

  async health(): Promise<ProviderHealth> {
    try {
      const countries = await this.http.getJson<FsCountry[]>('/football', { cacheTtl: this.staticTtl });
      return { provider: ID, ok: Array.isArray(countries) && countries.length > 0, detail: `${countries.length} countries` };
    } catch (e) {
      return { provider: ID, ok: false, detail: String(e) };
    }
  }

  // ── leagues ──────────────────────────────────────────────────────────────────
  async getLeagues(query?: { country?: string; search?: string }): Promise<League[]> {
    const countries = await this.http.getJson<FsCountry[]>('/football', { cacheTtl: this.staticTtl });
    const wanted = query?.country?.toLowerCase();
    const matches = wanted
      ? countries.filter((c) => c.slug.toLowerCase() === wanted || c.name.toLowerCase() === wanted)
      : [];
    if (matches.length === 0) return []; // country is required for Flashscore league listing

    const out: League[] = [];
    for (const country of matches) {
      const path = country.competitions.replace(/^\/api\/flashscore/, '');
      const comps = await this.http.getJson<FsCompetition[]>(path, { cacheTtl: this.staticTtl });
      for (const c of comps) {
        const league = mapCompetition(country, c);
        if (!query?.search || c.name.toLowerCase().includes(query.search.toLowerCase())) out.push(league);
      }
    }
    return out;
  }

  // ── league matches (historical browse) ────────────────────────────────────────
  async getMatchesByLeagueSeason(leagueNativeId: string, season?: string): Promise<Match[]> {
    // Reverse the "~" -> "/" encoding from mapCompetition to rebuild the path
    // tail, e.g. "england:198~premier-league:dYlOSQOD" -> ".../england:198/premier-league:dYlOSQOD".
    const tail = leagueNativeId.replace(/~/g, '/');
    const node = await this.http.getJson<FsCompetitionNode>(`/football/${tail}`, { cacheTtl: this.staticTtl });
    const seasons = node.seasons ?? [];
    const chosen = (season ? seasons.find((s) => s.season === season) : undefined) ?? seasons[0];
    if (!chosen?.results) return [];
    const path = chosen.results.replace(/^\/api\/flashscore/, ''); // -> /football/.../results?page=1
    const matches = await this.http.getJson<FsResultMatch[]>(path, { cacheTtl: this.staticTtl });
    return Array.isArray(matches) ? matches.map(mapResultMatch) : [];
  }

  // ── match detail (historical) ─────────────────────────────────────────────────
  async getMatch(nativeId: string): Promise<Match | null> {
    const details = await this.getDetails(nativeId);
    return details ? mapSummary(details, nativeId) : null;
  }

  async getMatchStatistics(nativeId: string): Promise<MatchStatistics | null> {
    const [details, periods] = await Promise.all([
      this.getDetails(nativeId),
      this.http.getJson<FsStatPeriod[]>(`/match/${nativeId}/stats`, { cacheTtl: this.staticTtl }),
    ]);
    if (!details || !Array.isArray(periods) || periods.length === 0) return null;
    return mapStatistics(periods, details, nativeId);
  }

  async getMatchTimeline(nativeId: string): Promise<MatchTimeline | null> {
    const details = await this.getDetails(nativeId);
    if (!details) return null;
    return mapTimeline(details, nativeId);
  }

  async getMatchLineups(nativeId: string): Promise<MatchLineups | null> {
    const [details, sections] = await Promise.all([
      this.getDetails(nativeId),
      this.http.getJson<FsLineupSection[]>(`/match/${nativeId}/lineups`, { cacheTtl: this.staticTtl }),
    ]);
    if (!details || !Array.isArray(sections) || sections.length === 0) return null;
    return mapLineups(sections, details, nativeId);
  }

  // ── internals ──────────────────────────────────────────────────────────────────
  private async getDetails(eventId: string): Promise<FsDetails | null> {
    try {
      return await this.http.getJson<FsDetails>(`/match/${eventId}/details`, { cacheTtl: this.staticTtl });
    } catch {
      return null;
    }
  }
}
