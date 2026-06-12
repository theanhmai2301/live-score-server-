import { makeId } from '../../domain/ids.js';
import { phaseFromDetail, type MatchStatusDetail, type PositionGroup } from '../../domain/enums.js';
import type { Country, FormResult } from '../../domain/common.js';
import type { League, Standings, StandingRow, Leaderboard, LeaderboardKind, PlayerRankEntry } from '../../domain/league.js';
import type { TeamProfile, SquadMember } from '../../domain/team.js';
import type { PlayerFull } from '../../domain/player.js';
import type { Match } from '../../domain/match.js';
import type {
  FdCompetitionRef,
  FdStandingsResponse,
  FdStandingRow,
  FdScorersResponse,
  FdTeamResponse,
  FdPersonResponse,
  FdMatch,
} from './types.js';

const P = 'football-data-org' as const;

// ── helpers ───────────────────────────────────────────────────────────────────
function mapStatus(s: string | null | undefined): MatchStatusDetail {
  switch (s) {
    case 'SCHEDULED':
    case 'TIMED': return 'NS';
    case 'IN_PLAY': return 'LIVE';
    case 'PAUSED': return 'HT';
    case 'FINISHED': return 'FT';
    case 'SUSPENDED': return 'SUSP';
    case 'POSTPONED': return 'PST';
    case 'CANCELLED': return 'CANC';
    case 'AWARDED': return 'AWD';
    default: return 'UNKNOWN';
  }
}
function formArray(form: string | null): FormResult[] {
  if (!form) return [];
  return form
    .split(/[\s,]+/)
    .map((c) => c.trim().toUpperCase())
    .filter((c): c is FormResult => c === 'W' || c === 'D' || c === 'L');
}
function positionGroup(p: string | null | undefined): PositionGroup {
  const s = (p ?? '').toLowerCase();
  if (s.includes('keeper')) return 'goalkeeper';
  if (s.includes('def') || s.includes('back')) return 'defender';
  if (s.includes('mid')) return 'midfielder';
  if (s.includes('off') || s.includes('forward') || s.includes('attack') || s.includes('wing') || s.includes('striker')) return 'forward';
  return 'unknown';
}
function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}
function country(name: string | null | undefined, flag: string | null = null): Country {
  return { name: name ?? '', code: null, flag };
}

// ── leagues ───────────────────────────────────────────────────────────────────
export function mapCompetition(c: FdCompetitionRef): League {
  return {
    id: makeId(P, 'league', c.id),
    source: { provider: P, nativeId: String(c.id) },
    name: c.name,
    type: c.type === 'CUP' ? 'cup' : c.type === 'LEAGUE' ? 'league' : 'unknown',
    logo: c.emblem,
    country: country(c.area?.name, c.area?.flag ?? null),
  };
}

// ── standings ─────────────────────────────────────────────────────────────────
function mapStandingRow(r: FdStandingRow): StandingRow {
  return {
    rank: r.position,
    team: { id: makeId(P, 'team', r.team.id), name: r.team.name, logo: r.team.crest },
    points: r.points,
    played: r.playedGames,
    win: r.won,
    draw: r.draw,
    lose: r.lost,
    goalsFor: r.goalsFor,
    goalsAgainst: r.goalsAgainst,
    goalDiff: r.goalDifference,
    form: formArray(r.form),
    description: null,
    group: null,
  };
}
export function mapStandings(res: FdStandingsResponse): Standings {
  const tables = (res.standings ?? [])
    .filter((s) => s.type === 'TOTAL')
    .map((s) => s.table.map(mapStandingRow));
  return {
    league: { id: makeId(P, 'league', res.competition.id), name: res.competition.name, season: String(res.season?.startDate?.slice(0, 4) ?? '') },
    tables,
  };
}

// ── leaderboards (scorers + assists; FD has no card leaderboards) ──────────────
export function mapLeaderboard(res: FdScorersResponse, kind: LeaderboardKind): Leaderboard | null {
  if (kind !== 'scorers' && kind !== 'assists') return null;
  const valueOf = (s: FdScorersResponse['scorers'][number]) => (kind === 'assists' ? s.assists : s.goals) ?? 0;
  const entries: PlayerRankEntry[] = [...(res.scorers ?? [])]
    .sort((a, b) => valueOf(b) - valueOf(a))
    .map((s, i) => ({
      rank: i + 1,
      player: { id: makeId(P, 'player', s.player.id), name: s.player.name, photo: null },
      team: { id: makeId(P, 'team', s.team.id), name: s.team.name, logo: s.team.crest },
      value: valueOf(s),
    }));
  return {
    league: { id: makeId(P, 'league', res.competition.id), name: res.competition.name, season: String(res.season?.startDate?.slice(0, 4) ?? '') },
    kind,
    entries,
  };
}

// ── team profile ──────────────────────────────────────────────────────────────
export function mapTeamProfile(t: FdTeamResponse): TeamProfile {
  const squad: SquadMember[] = (t.squad ?? []).map((p) => ({
    player: {
      id: makeId(P, 'player', p.id),
      fullName: p.name,
      displayName: null,
      photo: null,
      position: positionGroup(p.position),
      nationality: p.nationality ? country(p.nationality) : null,
    },
    shirtNumber: null,
  }));
  return {
    team: {
      id: makeId(P, 'team', t.id),
      source: { provider: P, nativeId: String(t.id) },
      name: t.name,
      shortName: t.shortName,
      code: t.tla,
      logo: t.crest,
      country: country(t.area?.name, t.area?.flag ?? null),
      founded: t.founded,
      national: false,
      venue: t.venue
        ? { id: makeId(P, 'venue', `${t.id}-venue`), source: { provider: P, nativeId: '' }, name: t.venue, city: null, country: null, capacity: null, surface: null, image: null }
        : null,
      coach: t.coach
        ? { id: t.coach.id != null ? makeId(P, 'coach', t.coach.id) : null, name: t.coach.name ?? '', nationality: t.coach.nationality ? country(t.coach.nationality) : null, photo: null }
        : null,
    },
    squad,
    form: [],
    statistics: null,
    honors: [],
    recentResultIds: [],
    upcomingFixtureIds: [],
  };
}

// ── player (basic profile; FD has no career/transfers/trophies) ───────────────
export function mapPerson(p: FdPersonResponse): PlayerFull {
  return {
    profile: {
      id: makeId(P, 'player', p.id),
      source: { provider: P, nativeId: String(p.id) },
      fullName: p.name,
      displayName: null,
      firstName: p.firstName,
      lastName: p.lastName,
      nationality: p.nationality ? country(p.nationality) : null,
      birthDate: p.dateOfBirth,
      age: ageFromDob(p.dateOfBirth),
      heightCm: null,
      weightKg: null,
      preferredFoot: 'unknown',
      position: positionGroup(p.position ?? p.section),
      shirtNumber: p.shirtNumber,
      photo: null,
      currentTeam: p.currentTeam ? { id: makeId(P, 'team', p.currentTeam.id), name: p.currentTeam.name, logo: p.currentTeam.crest ?? null } : null,
    },
    biography: {
      player: { id: makeId(P, 'player', p.id), name: p.name },
      careerHistory: [],
      transfers: [],
      totals: { appearances: null, goals: null, assists: null, yellowCards: null, redCards: null },
      awards: [],
      statsBySeason: [],
    },
  };
}

// ── matches (league browse) ───────────────────────────────────────────────────
export function mapMatch(m: FdMatch): Match {
  const detail = mapStatus(m.status);
  const score = (s: { home: number | null; away: number | null } | undefined) =>
    s && (s.home !== null || s.away !== null) ? { home: s.home, away: s.away } : null;
  return {
    id: makeId(P, 'match', m.id),
    source: { provider: P, nativeId: String(m.id) },
    league: {
      id: m.competition ? makeId(P, 'league', m.competition.id) : '',
      name: m.competition?.name ?? '',
      logo: m.competition?.emblem ?? null,
      season: String(m.season?.startDate?.slice(0, 4) ?? ''),
    },
    round: m.matchday != null ? { name: `Matchday ${m.matchday}`, order: m.matchday } : m.stage ? { name: m.stage } : null,
    status: { phase: phaseFromDetail(detail), detail, raw: m.status ?? undefined },
    kickoff: m.utcDate,
    clock: null,
    venue: null,
    referee: null,
    home: { id: makeId(P, 'team', m.homeTeam.id), name: m.homeTeam.name, shortName: m.homeTeam.shortName, logo: m.homeTeam.crest, winner: m.score.winner === 'HOME_TEAM' ? true : m.score.winner === 'AWAY_TEAM' ? false : null },
    away: { id: makeId(P, 'team', m.awayTeam.id), name: m.awayTeam.name, shortName: m.awayTeam.shortName, logo: m.awayTeam.crest, winner: m.score.winner === 'AWAY_TEAM' ? true : m.score.winner === 'HOME_TEAM' ? false : null },
    score: {
      current: { home: m.score.fullTime?.home ?? null, away: m.score.fullTime?.away ?? null },
      halftime: score(m.score.halfTime),
      fulltime: score(m.score.fullTime),
      extratime: null,
      penalty: null,
    },
  };
}
