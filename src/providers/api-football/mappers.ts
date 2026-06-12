import { makeId } from '../../domain/ids.js';
import {
  phaseFromDetail,
  positionGroupFromCode,
  type MatchStatusDetail,
  type PositionCode,
  type EventType,
  type VarDecision,
  type TeamSide,
} from '../../domain/enums.js';
import type { Match, MatchTeam } from '../../domain/match.js';
import type { FullScore, Score, Country, FormResult } from '../../domain/common.js';
import type { TeamLineup, LineupPlayer } from '../../domain/lineup.js';
import type { MatchEvent } from '../../domain/event.js';
import type { TeamMatchStatistics } from '../../domain/statistics.js';
import type { PlayerMatchStatistics } from '../../domain/statistics.js';
import type { League, Standings, StandingRow, Leaderboard, LeaderboardKind, PlayerRankEntry } from '../../domain/league.js';
import type { TeamProfile, SquadMember, TeamSearchHit } from '../../domain/team.js';
import type { Player, PlayerFull, SeasonStatLine, TransferRecord, CareerSpell, Award, PlayerSearchHit } from '../../domain/player.js';
import type { PositionGroup } from '../../domain/enums.js';
import type {
  AfFixture,
  AfLineup,
  AfTeamStatistics,
  AfEvent,
  AfPlayerStatsEntry,
  AfStandingsResponseItem,
  AfStandingRow,
  AfPlayerSeasonEntry,
  AfTeamInfo,
  AfSquad,
  AfCoach,
  AfTransfers,
  AfTrophy,
  AfLeagueEntry,
  AfPlayerProfile,
} from './types.js';

const P = 'api-football' as const;

// ── primitive helpers ───────────────────────────────────────────────────────
function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace('%', '').trim());
  return Number.isFinite(n) ? n : null;
}
function pct(v: unknown): number | null {
  if (typeof v === 'string' && v.includes('%')) return toNum(v);
  return toNum(v);
}
function score(home: number | null, away: number | null): Score | null {
  if (home === null && away === null) return null;
  return { home, away };
}

// ── status ───────────────────────────────────────────────────────────────────
const STATUS_MAP: Record<string, MatchStatusDetail> = {
  TBD: 'TBD', NS: 'NS', '1H': '1H', HT: 'HT', '2H': '2H', ET: 'ET', BT: 'BT',
  P: 'P', SUSP: 'SUSP', INT: 'INT', FT: 'FT', AET: 'AET', PEN: 'PEN',
  PST: 'PST', CANC: 'CANC', ABD: 'ABD', AWD: 'AWD', WO: 'WO', LIVE: 'LIVE',
};
function mapStatusDetail(short: string | null | undefined): MatchStatusDetail {
  return (short && STATUS_MAP[short]) || 'UNKNOWN';
}

// ── fixture -> Match ──────────────────────────────────────────────────────────
function teamRef(t: AfFixture['teams']['home']): MatchTeam {
  return {
    id: makeId(P, 'team', t.id),
    name: t.name,
    shortName: null,
    logo: t.logo,
    winner: t.winner ?? null,
  };
}

export function mapFixture(f: AfFixture): Match {
  const short = f.fixture.status?.short;
  const detail = mapStatusDetail(short);
  const fullScore: FullScore = {
    current: { home: f.goals.home, away: f.goals.away },
    halftime: score(f.score.halftime?.home ?? null, f.score.halftime?.away ?? null),
    fulltime: score(f.score.fulltime?.home ?? null, f.score.fulltime?.away ?? null),
    extratime: score(f.score.extratime?.home ?? null, f.score.extratime?.away ?? null),
    penalty: score(f.score.penalty?.home ?? null, f.score.penalty?.away ?? null),
  };

  return {
    id: makeId(P, 'match', f.fixture.id),
    source: { provider: P, nativeId: String(f.fixture.id) },
    league: {
      id: makeId(P, 'league', f.league.id),
      name: f.league.name,
      logo: f.league.logo,
      season: f.league.season != null ? String(f.league.season) : '',
    },
    round: f.league.round ? { name: f.league.round } : null,
    status: { phase: phaseFromDetail(detail), detail, raw: short ?? undefined },
    kickoff: f.fixture.date,
    clock:
      f.fixture.status?.elapsed != null || f.fixture.status?.extra != null
        ? { minute: f.fixture.status?.elapsed ?? null, injuryTime: f.fixture.status?.extra ?? null }
        : null,
    venue: f.fixture.venue
      ? {
          id: makeId(P, 'venue', f.fixture.venue.id ?? `${f.fixture.id}-venue`),
          source: { provider: P, nativeId: String(f.fixture.venue.id ?? '') },
          name: f.fixture.venue.name,
          city: f.fixture.venue.city,
          country: null,
          capacity: null,
          surface: null,
          image: null,
        }
      : null,
    referee: f.fixture.referee ? { name: f.fixture.referee, nationality: null } : null,
    home: teamRef(f.teams.home),
    away: teamRef(f.teams.away),
    score: fullScore,
  };
}

// ── lineups ───────────────────────────────────────────────────────────────────
function mapLineupSlot(slot: { player: AfLineup['startXI'][number]['player'] }): LineupPlayer {
  const pos = (slot.player.pos as PositionCode) ?? null;
  return {
    playerId: makeId(P, 'player', slot.player.id),
    name: slot.player.name,
    shirtNumber: slot.player.number ?? null,
    positionCode: pos,
    position: positionGroupFromCode(pos),
    grid: slot.player.grid ?? null,
    captain: false, // API-Football marks captain only in /fixtures/players
  };
}

export function mapLineup(l: AfLineup, side: TeamSide): TeamLineup {
  return {
    side,
    team: { id: makeId(P, 'team', l.team.id), name: l.team.name, logo: l.team.logo },
    formation: l.formation,
    coach: l.coach ? { id: l.coach.id != null ? makeId(P, 'coach', l.coach.id) : null, name: l.coach.name } : null,
    startXI: l.startXI.map(mapLineupSlot),
    substitutes: l.substitutes.map(mapLineupSlot),
    colors: l.team.colors ?? undefined,
  };
}

// ── statistics ────────────────────────────────────────────────────────────────
export function mapTeamStatistics(s: AfTeamStatistics, side: TeamSide): TeamMatchStatistics {
  const m = new Map(s.statistics.map((it) => [it.type, it.value] as const));
  const extra: Record<string, number | string | null> = {};
  const gp = m.get('goals_prevented');
  if (gp !== undefined) extra['goalsPrevented'] = toNum(gp);

  return {
    side,
    team: { id: makeId(P, 'team', s.team.id), name: s.team.name },
    possessionPct: pct(m.get('Ball Possession')),
    shotsTotal: toNum(m.get('Total Shots')),
    shotsOnTarget: toNum(m.get('Shots on Goal')),
    shotsOffTarget: toNum(m.get('Shots off Goal')),
    shotsBlocked: toNum(m.get('Blocked Shots')),
    shotsInsideBox: toNum(m.get('Shots insidebox')),
    shotsOutsideBox: toNum(m.get('Shots outsidebox')),
    corners: toNum(m.get('Corner Kicks')),
    offsides: toNum(m.get('Offsides')),
    fouls: toNum(m.get('Fouls')),
    yellowCards: toNum(m.get('Yellow Cards')),
    redCards: toNum(m.get('Red Cards')),
    saves: toNum(m.get('Goalkeeper Saves')),
    passesTotal: toNum(m.get('Total passes')),
    passesAccurate: toNum(m.get('Passes accurate')),
    passAccuracyPct: pct(m.get('Passes %')),
    xg: toNum(m.get('expected_goals')),
    extra: Object.keys(extra).length ? extra : undefined,
  };
}

// ── events ────────────────────────────────────────────────────────────────────
function mapEventType(type: string | null, detail: string | null): EventType {
  const t = (type ?? '').toLowerCase();
  const d = (detail ?? '').toLowerCase();
  if (t === 'subst') return 'substitution';
  if (t === 'goal') {
    if (d.includes('own')) return 'own_goal';
    if (d.includes('missed')) return 'missed_penalty';
    if (d.includes('penalty')) return 'penalty_goal';
    return 'goal';
  }
  if (t === 'card') {
    if (d.includes('second yellow')) return 'second_yellow';
    if (d.includes('yellow')) return 'yellow_card';
    if (d.includes('red')) return 'red_card';
  }
  if (t === 'var') return 'var';
  return 'other';
}

function mapVarDecision(detail: string | null): VarDecision | undefined {
  const d = (detail ?? '').toLowerCase();
  if (!d) return undefined;
  if (d.includes('goal cancelled') || d.includes('disallowed')) return 'goal_cancelled';
  if (d.includes('goal confirmed')) return 'goal_confirmed';
  if (d.includes('penalty confirmed')) return 'penalty_confirmed';
  if (d.includes('penalty cancelled') || d.includes('no penalty')) return 'penalty_cancelled';
  if (d.includes('red card')) return 'red_card_confirmed';
  if (d.includes('card upgrade')) return 'card_upgrade';
  return 'unknown';
}

/**
 * NOTE on substitutions: verified against fixture 1520718 (Sport Recife double
 * sub at 46'), API-Football puts the player going OFF in `player` and the player
 * coming ON in `assist` — the opposite of intuition. We normalize so that
 * `player` is always the one coming ON and `playerOff` the one going OFF.
 * Flagged for re-validation across more fixtures.
 */
export function mapEvent(e: AfEvent, index: number, side: TeamSide | null): MatchEvent {
  const type = mapEventType(e.type, e.detail);
  const team = e.team ? { id: makeId(P, 'team', e.team.id), name: e.team.name } : null;
  const ref = (p: { id: number | null; name: string | null } | null) =>
    p && p.id != null ? { id: makeId(P, 'player', p.id), name: p.name ?? '' } : null;

  if (type === 'substitution') {
    return {
      id: `${index}`,
      type,
      minute: e.time?.elapsed ?? null,
      extraMinute: e.time?.extra ?? null,
      side,
      team,
      player: ref(e.assist), // coming ON
      assist: null,
      playerOff: ref(e.player), // going OFF
      detail: e.detail,
    };
  }

  return {
    id: `${index}`,
    type,
    minute: e.time?.elapsed ?? null,
    extraMinute: e.time?.extra ?? null,
    side,
    team,
    player: ref(e.player),
    assist: ref(e.assist),
    var: type === 'var' ? mapVarDecision(e.detail) : undefined,
    detail: e.detail,
  };
}

// ── player match stats ────────────────────────────────────────────────────────
export function mapPlayerStats(entry: AfPlayerStatsEntry, teamNativeId: number): PlayerMatchStatistics {
  const s = entry.statistics[0]; // may be undefined; optional-chain every access
  return {
    player: { id: makeId(P, 'player', entry.player.id), name: entry.player.name },
    teamId: makeId(P, 'team', teamNativeId),
    minutes: s?.games?.minutes ?? null,
    rating: toNum(s?.games?.rating),
    goals: s?.goals?.total ?? null,
    assists: s?.goals?.assists ?? null,
    shotsTotal: s?.shots?.total ?? null,
    shotsOnTarget: s?.shots?.on ?? null,
    passesTotal: s?.passes?.total ?? null,
    passesAccuracy: toNum(s?.passes?.accuracy),
    keyPasses: s?.passes?.key ?? null,
    tackles: s?.tackles?.total ?? null,
    duelsWon: s?.duels?.won ?? null,
    dribblesSuccess: s?.dribbles?.success ?? null,
    foulsCommitted: s?.fouls?.committed ?? null,
    foulsDrawn: s?.fouls?.drawn ?? null,
    yellowCards: s?.cards?.yellow ?? null,
    redCards: s?.cards?.red ?? null,
    saves: s?.goals?.saves ?? null,
    captain: s?.games?.captain ?? false,
    substitute: s?.games?.substitute ?? false,
  };
}

// ── shared helpers for league/team/player ─────────────────────────────────────
function countryOf(name: string | null | undefined): Country | null {
  return name ? { name, code: null, flag: null } : null;
}
function positionGroupFromString(p: string | null | undefined): PositionGroup {
  const s = (p ?? '').toLowerCase();
  if (s.includes('keeper')) return 'goalkeeper';
  if (s.includes('defen')) return 'defender';
  if (s.includes('mid')) return 'midfielder';
  if (s.includes('attack') || s.includes('forward') || s.includes('striker') || s.includes('wing')) return 'forward';
  return 'unknown';
}
function formArr(form: string | null): FormResult[] {
  if (!form) return [];
  return [...form].map((c) => c.toUpperCase()).filter((c): c is FormResult => c === 'W' || c === 'D' || c === 'L');
}
function addN(a: number | null, b: number | null): number | null {
  if (a === null && (b === null || b === undefined)) return null;
  return (a ?? 0) + (b ?? 0);
}

// ── standings ─────────────────────────────────────────────────────────────────
function mapStandingRow(r: AfStandingRow): StandingRow {
  return {
    rank: r.rank,
    team: { id: makeId(P, 'team', r.team.id), name: r.team.name, logo: r.team.logo },
    points: r.points,
    played: r.all.played,
    win: r.all.win,
    draw: r.all.draw,
    lose: r.all.lose,
    goalsFor: r.all.goals.for,
    goalsAgainst: r.all.goals.against,
    goalDiff: r.goalsDiff,
    form: formArr(r.form),
    description: r.description,
    group: r.group,
  };
}
export function mapStandings(item: AfStandingsResponseItem): Standings {
  const lg = item.league;
  return {
    league: { id: makeId(P, 'league', lg.id), name: lg.name, season: lg.season != null ? String(lg.season) : '' },
    tables: (lg.standings ?? []).map((group) => group.map(mapStandingRow)),
  };
}

// ── leaderboards (scorers / assists / yellow / red) ───────────────────────────
export function mapLeaderboard(entries: AfPlayerSeasonEntry[], kind: LeaderboardKind, leagueId: number, season: string): Leaderboard {
  const valueOf = (e: AfPlayerSeasonEntry): number => {
    const s = e.statistics[0];
    if (!s) return 0;
    switch (kind) {
      case 'scorers': return s.goals.total ?? 0;
      case 'assists': return s.goals.assists ?? 0;
      case 'yellow_cards': return s.cards.yellow ?? 0;
      case 'red_cards': return (s.cards.red ?? 0) + (s.cards.yellowred ?? 0);
    }
  };
  const ranked: PlayerRankEntry[] = entries
    .map((e) => {
      const s = e.statistics[0];
      return {
        rank: 0,
        player: { id: makeId(P, 'player', e.player.id), name: e.player.name, photo: e.player.photo },
        team: s ? { id: makeId(P, 'team', s.team.id), name: s.team.name, logo: s.team.logo } : { id: '', name: '', logo: null },
        value: valueOf(e),
      };
    })
    .sort((a, b) => b.value - a.value)
    .map((x, i) => ({ ...x, rank: i + 1 }));
  const name = entries[0]?.statistics[0]?.league.name ?? '';
  return { league: { id: makeId(P, 'league', leagueId), name, season }, kind, entries: ranked };
}

// ── team profile (info + squad + coach) ───────────────────────────────────────
export function mapTeamProfile(info: AfTeamInfo, squad: AfSquad | null, coaches: AfCoach[]): TeamProfile {
  const teamId = info.team.id;
  const current = coaches.find((c) => c.career?.some((k) => k.team?.id === teamId && !k.end)) ?? coaches[0] ?? null;
  const members: SquadMember[] = (squad?.players ?? []).map((p) => ({
    player: {
      id: makeId(P, 'player', p.id),
      fullName: p.name,
      displayName: null,
      photo: p.photo,
      position: positionGroupFromString(p.position),
      nationality: null,
    },
    shirtNumber: p.number,
  }));
  return {
    team: {
      id: makeId(P, 'team', teamId),
      source: { provider: P, nativeId: String(teamId) },
      name: info.team.name,
      shortName: null,
      code: info.team.code,
      logo: info.team.logo,
      country: countryOf(info.team.country),
      founded: info.team.founded,
      national: info.team.national,
      venue: info.venue
        ? {
            id: makeId(P, 'venue', info.venue.id ?? `${teamId}-venue`),
            source: { provider: P, nativeId: String(info.venue.id ?? '') },
            name: info.venue.name,
            city: info.venue.city,
            country: null,
            capacity: info.venue.capacity,
            surface: info.venue.surface,
            image: info.venue.image,
          }
        : null,
      coach: current
        ? { id: makeId(P, 'coach', current.id), name: current.name, nationality: countryOf(current.nationality), photo: current.photo }
        : null,
    },
    squad: members,
    form: [],
    statistics: null,
    honors: [],
    recentResultIds: [],
    upcomingFixtureIds: [],
  };
}

// ── team search hit (cheap: /teams?search= returns team + venue) ──────────────
export function mapTeamSearchHit(info: AfTeamInfo): TeamSearchHit {
  const teamId = info.team.id;
  return {
    id: makeId(P, 'team', teamId),
    name: info.team.name,
    code: info.team.code,
    logo: info.team.logo,
    founded: info.team.founded,
    country: countryOf(info.team.country),
    venue: info.venue
      ? {
          id: makeId(P, 'venue', info.venue.id ?? `${teamId}-venue`),
          source: { provider: P, nativeId: String(info.venue.id ?? '') },
          name: info.venue.name,
          city: info.venue.city,
          country: null,
          capacity: info.venue.capacity,
          surface: info.venue.surface,
          image: info.venue.image,
        }
      : null,
  };
}

// ── player full (profile + biography) ─────────────────────────────────────────
export function mapPlayerFull(entry: AfPlayerSeasonEntry, transfersRaw: AfTransfers | null, trophies: AfTrophy[]): PlayerFull {
  const p = entry.player;
  const first = entry.statistics[0];
  const profile: Player = {
    id: makeId(P, 'player', p.id),
    source: { provider: P, nativeId: String(p.id) },
    fullName: [p.firstname, p.lastname].filter(Boolean).join(' ') || p.name,
    displayName: p.name,
    firstName: p.firstname,
    lastName: p.lastname,
    nationality: countryOf(p.nationality),
    birthDate: p.birth?.date ?? null,
    age: p.age,
    heightCm: toNum(p.height),
    weightKg: toNum(p.weight),
    preferredFoot: 'unknown',
    position: positionGroupFromString(first?.games.position),
    shirtNumber: null,
    photo: p.photo,
    currentTeam: first ? { id: makeId(P, 'team', first.team.id), name: first.team.name, logo: first.team.logo } : null,
  };
  const statsBySeason: SeasonStatLine[] = entry.statistics.map((s) => ({
    season: s.league.season != null ? String(s.league.season) : '',
    team: { id: makeId(P, 'team', s.team.id), name: s.team.name },
    league: { id: makeId(P, 'league', s.league.id), name: s.league.name },
    appearances: s.games.appearences,
    lineups: s.games.lineups,
    minutes: s.games.minutes,
    goals: s.goals.total,
    assists: s.goals.assists,
    yellowCards: s.cards.yellow,
    redCards: s.cards.red,
    rating: toNum(s.games.rating),
  }));
  const totals = entry.statistics.reduce(
    (acc, s) => ({
      appearances: addN(acc.appearances, s.games.appearences),
      goals: addN(acc.goals, s.goals.total),
      assists: addN(acc.assists, s.goals.assists),
      yellowCards: addN(acc.yellowCards, s.cards.yellow),
      redCards: addN(acc.redCards, s.cards.red),
    }),
    { appearances: null, goals: null, assists: null, yellowCards: null, redCards: null } as PlayerFull['biography']['totals'],
  );
  const transfers: TransferRecord[] = (transfersRaw?.transfers ?? []).map((t) => ({
    date: t.date,
    from: t.teams.out ? { id: makeId(P, 'team', t.teams.out.id), name: t.teams.out.name } : null,
    to: t.teams.in ? { id: makeId(P, 'team', t.teams.in.id), name: t.teams.in.name } : null,
    type: t.type,
    fee: t.type,
  }));
  const careerHistory: CareerSpell[] = (transfersRaw?.transfers ?? []).map((t) => ({
    team: { id: makeId(P, 'team', t.teams.in.id), name: t.teams.in.name, logo: t.teams.in.logo },
    from: t.date,
    to: null,
    appearances: null,
    goals: null,
    loan: (t.type ?? '').toLowerCase().includes('loan'),
  }));
  const awards: Award[] = trophies
    .filter((t) => /winner/i.test(t.place ?? ''))
    .map((t) => ({ name: t.league, season: t.season, count: null }));
  return {
    profile,
    biography: { player: { id: makeId(P, 'player', p.id), name: p.name }, careerHistory, transfers, totals, awards, statsBySeason },
  };
}

// ── player search hit ─────────────────────────────────────────────────────────
export function mapPlayerSearchHit(p: AfPlayerProfile): PlayerSearchHit {
  return {
    id: makeId(P, 'player', p.player.id),
    name: p.player.name,
    dob: p.player.birth?.date ?? null,
    photo: p.player.photo,
    nationality: p.player.nationality,
  };
}

// ── leagues ───────────────────────────────────────────────────────────────────
export function mapLeague(e: AfLeagueEntry): League {
  return {
    id: makeId(P, 'league', e.league.id),
    source: { provider: P, nativeId: String(e.league.id) },
    name: e.league.name,
    type: e.league.type === 'Cup' ? 'cup' : e.league.type === 'League' ? 'league' : 'unknown',
    logo: e.league.logo,
    country: { name: e.country.name ?? '', code: e.country.code, flag: e.country.flag },
    seasons: (e.seasons ?? []).map((s) => ({ label: String(s.year), year: s.year, start: s.start, end: s.end, current: s.current })),
  };
}
