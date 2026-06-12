import { makeId } from '../../domain/ids.js';
import { phaseFromDetail } from '../../domain/enums.js';
import type { TeamSide, EventType, PositionCode, PositionGroup, MatchStatusDetail } from '../../domain/enums.js';
import type { Match, MatchTeam } from '../../domain/match.js';
import type { League } from '../../domain/league.js';
import type { Country } from '../../domain/common.js';
import type { TeamLineup, LineupPlayer, MatchLineups } from '../../domain/lineup.js';
import type { MatchEvent, MatchTimeline } from '../../domain/event.js';
import type { TeamMatchStatistics, MatchStatistics } from '../../domain/statistics.js';
import type {
  FsCompetition,
  FsCountry,
  FsStatPeriod,
  FsDetails,
  FsDetailEvent,
  FsLineupPlayer,
  FsLineupSection,
  FsResultMatch,
} from './types.js';

const P = 'flashscore' as const;

// ── primitive parsing ─────────────────────────────────────────────────────────
function num(v: string | null | undefined): number | null {
  if (v == null) return null;
  const cleaned = v.replace(/[%\s,]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
/** "0% (0/650)" -> { pct: 0, made: 0, total: 650 }. */
function parsePasses(v: string | null): { pct: number | null; made: number | null; total: number | null } {
  if (!v) return { pct: null, made: null, total: null };
  const pctMatch = v.match(/(-?\d+(?:\.\d+)?)\s*%/);
  const frac = v.match(/\((\d+)\s*\/\s*(\d+)\)/);
  return {
    pct: pctMatch ? Number(pctMatch[1]) : null,
    made: frac ? Number(frac[1]) : null,
    total: frac ? Number(frac[2]) : null,
  };
}

// ── grid from formation ───────────────────────────────────────────────────────
/**
 * Flashscore gives a formation string (GK-inclusive, e.g. "1-4-4-1-1") and a
 * positionKey 1..11 = the slot in that formation. We walk the formation lines to
 * turn (formation, positionKey) into the normalized "row:col" grid clients draw.
 */
export function gridFromFormation(formation: string | null, positionKey: string | null): string | null {
  if (!formation || !positionKey) return null;
  const lines = formation.split('-').map((n) => Number(n)).filter((n) => Number.isFinite(n));
  const k = Number(positionKey);
  if (!lines.length || !Number.isFinite(k) || k < 1) return null;
  let acc = 0;
  for (let row = 0; row < lines.length; row++) {
    const count = lines[row]!;
    if (k <= acc + count) return `${row + 1}:${k - acc}`;
    acc += count;
  }
  return null;
}

function groupFromRow(formation: string | null, positionKey: string | null): { code: PositionCode | null; group: PositionGroup } {
  const grid = gridFromFormation(formation, positionKey);
  if (!grid) return { code: null, group: 'unknown' };
  const lines = formation!.split('-').length;
  const row = Number(grid.split(':')[0]);
  if (row === 1) return { code: 'G', group: 'goalkeeper' };
  if (row === 2) return { code: 'D', group: 'defender' };
  if (row === lines) return { code: 'F', group: 'forward' };
  return { code: 'M', group: 'midfielder' };
}

// ── leagues ───────────────────────────────────────────────────────────────────
export function mapCompetition(country: FsCountry, c: FsCompetition): League {
  const cc: Country = { name: country.name, code: null, flag: null };
  // Native id = the re-fetchable path tail, with "/" -> "~" so the GlobalId stays
  // slash-free and usable as a URL path param. Reversed in the adapter.
  const path = c.link.replace(/^\/api\/flashscore\/football\//, '').replace(/\//g, '~');
  return {
    id: makeId(P, 'league', path),
    source: { provider: P, nativeId: path, href: c.link },
    name: c.name,
    type: 'unknown',
    logo: null,
    country: cc,
  };
}

// ── statistics ────────────────────────────────────────────────────────────────
/** Only the numeric stat fields are auto-assigned from statName -> field. */
type NumericStatKey =
  | 'possessionPct' | 'shotsTotal' | 'shotsOnTarget' | 'shotsOffTarget'
  | 'corners' | 'offsides' | 'fouls' | 'saves' | 'yellowCards' | 'xg';

const STAT_BY_NAME: Record<string, NumericStatKey> = {
  'Ball possession': 'possessionPct',
  'Total shots': 'shotsTotal',
  'Shots on target': 'shotsOnTarget',
  'Shots off target': 'shotsOffTarget',
  'Corner kicks': 'corners',
  'Offsides': 'offsides',
  'Fouls': 'fouls',
  'Goalkeeper saves': 'saves',
  'Yellow cards': 'yellowCards',
  'Expected goals (xG)': 'xg',
};

function emptyTeamStats(side: TeamSide, teamId: string, name: string): TeamMatchStatistics {
  return {
    side,
    team: { id: teamId, name },
    possessionPct: null, shotsTotal: null, shotsOnTarget: null, shotsOffTarget: null,
    shotsBlocked: null, shotsInsideBox: null, shotsOutsideBox: null, corners: null,
    offsides: null, fouls: null, yellowCards: null, redCards: null, saves: null,
    passesTotal: null, passesAccurate: null, passAccuracyPct: null, xg: null,
  };
}

export function mapStatistics(periods: FsStatPeriod[], details: FsDetails, eventId: string): MatchStatistics {
  const matchPeriod = periods.find((p) => p.period === 'Match') ?? periods[0];
  const home = emptyTeamStats('home', makeId(P, 'team', details.homeId), details.homeName);
  const away = emptyTeamStats('away', makeId(P, 'team', details.awayId), details.awayName);
  // Writable views limited to the numeric stat fields (safe: STAT_BY_NAME only
  // ever yields those keys), so we can assign by computed key without `any`.
  const homeRec = home as Record<NumericStatKey, number | null>;
  const awayRec = away as Record<NumericStatKey, number | null>;
  const extraHome: Record<string, number | string | null> = {};
  const extraAway: Record<string, number | string | null> = {};

  for (const item of matchPeriod?.stats ?? []) {
    if (item.statName === 'Passes') {
      const h = parsePasses(item.homeValue);
      const a = parsePasses(item.awayValue);
      home.passesTotal = h.total; home.passesAccurate = h.made; home.passAccuracyPct = h.pct;
      away.passesTotal = a.total; away.passesAccurate = a.made; away.passAccuracyPct = a.pct;
      continue;
    }
    const field = STAT_BY_NAME[item.statName];
    if (field) {
      homeRec[field] = num(item.homeValue);
      awayRec[field] = num(item.awayValue);
    } else {
      extraHome[item.statName] = num(item.homeValue) ?? item.homeValue;
      extraAway[item.statName] = num(item.awayValue) ?? item.awayValue;
    }
  }
  if (Object.keys(extraHome).length) home.extra = extraHome;
  if (Object.keys(extraAway).length) away.extra = extraAway;

  return { matchId: makeId(P, 'match', eventId), home, away };
}

// ── details -> summary + timeline ─────────────────────────────────────────────
function matchTeam(id: string, name: string, logo: string | null): MatchTeam {
  return { id: makeId(P, 'team', id), name, shortName: null, logo, winner: null };
}

export function mapSummary(details: FsDetails, eventId: string): Match {
  return {
    id: makeId(P, 'match', eventId),
    source: { provider: P, nativeId: eventId },
    league: { id: '', name: '', logo: null, season: '' }, // filled from navigation context when available
    round: null,
    // Flashscore match-detail is fetched for finished historical matches in our flow.
    status: { phase: 'finished', detail: 'FT' },
    kickoff: null,
    clock: null,
    venue: details.venue
      ? {
          id: makeId(P, 'venue', `${eventId}-venue`),
          source: { provider: P, nativeId: '' },
          name: details.venue,
          city: details.venueCity,
          country: null,
          capacity: num(details.capacity),
          surface: null,
          image: null,
        }
      : null,
    referee: details.referee ? { name: details.referee, nationality: null } : null,
    home: matchTeam(details.homeId, details.homeName, details.homeLogo),
    away: matchTeam(details.awayId, details.awayName, details.awayLogo),
    score: { current: { home: null, away: null }, halftime: null, fulltime: null, extratime: null, penalty: null },
  };
}

function toArr(v: string | string[] | null | undefined): string[] {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}
function firstStr(v: string | string[] | null | undefined): string | null {
  if (v == null) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/** "39'", "90+2'" -> { minute, extra }. */
function parseMinute(t: string | null): { minute: number | null; extra: number | null } {
  const m = (t ?? '').replace(/[^\d+]/g, '').match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return { minute: null, extra: null };
  return { minute: Number(m[1]), extra: m[2] != null ? Number(m[2]) : null };
}

function eventTypeFromNames(typeNames: string[], subtypeName: string | null): EventType {
  const n = typeNames.join(' ').toLowerCase();
  const s = (subtypeName ?? '').toLowerCase();
  if (n.includes('own goal')) return 'own_goal';
  if (n.includes('miss') && (n.includes('penalty') || s.includes('penalty'))) return 'missed_penalty';
  if (n.includes('goal')) return s.includes('penalty') ? 'penalty_goal' : 'goal';
  if (n.includes('second yellow')) return 'second_yellow';
  if (n.includes('yellow')) return 'yellow_card';
  if (n.includes('red')) return 'red_card';
  if (n.includes('substitution')) return 'substitution';
  if (n.includes('var')) return 'var';
  return 'other';
}

/**
 * Flashscore bundles two-role incidents as parallel arrays. We split by role:
 * Goal+Assistance -> player=scorer, assist=assister; Substitution Out+In ->
 * player=coming on, playerOff=going off. Single-role incidents stay scalar.
 */
export function mapTimeline(details: FsDetails, eventId: string): MatchTimeline {
  const events: MatchEvent[] = (details.events ?? []).map((e, i): MatchEvent => {
    const side: TeamSide | null = e.incidentSide === '1' ? 'home' : e.incidentSide === '2' ? 'away' : null;
    const teamId = side === 'home' ? details.homeId : side === 'away' ? details.awayId : null;
    const teamName = side === 'home' ? details.homeName : side === 'away' ? details.awayName : null;

    const typeNames = toArr(e.incidentTypeName);
    const ids = toArr(e.incidentPlayerId);
    const names = toArr(e.incidentPlayerName);
    const ref = (idx: number) =>
      idx >= 0 && ids[idx] ? { id: makeId(P, 'player', ids[idx]!), name: names[idx] ?? '' } : null;
    const idxOf = (re: RegExp) => typeNames.findIndex((t) => re.test(t));

    const type = eventTypeFromNames(typeNames, firstStr(e.incidentSubtypeName));
    const { minute, extra } = parseMinute(e.incidentTime);
    const base = {
      id: firstStr(e.eventId) || `${i}`,
      type,
      minute,
      extraMinute: extra,
      side,
      team: teamId ? { id: makeId(P, 'team', teamId), name: teamName ?? '' } : null,
      detail: toArr(e.incidentCommentary).join(' ').trim() || firstStr(e.incidentSubtypeName),
    };

    if (type === 'substitution') {
      const off = idxOf(/out/i);
      const on = idxOf(/in/i);
      return { ...base, player: ref(on >= 0 ? on : 1), assist: null, playerOff: ref(off >= 0 ? off : 0) };
    }
    const assistIdx = idxOf(/assist/i);
    const goalIdx = typeNames.findIndex((t) => /goal/i.test(t) && !/assist/i.test(t));
    return { ...base, player: ref(goalIdx >= 0 ? goalIdx : 0), assist: assistIdx >= 0 ? ref(assistIdx) : null };
  });
  return { matchId: makeId(P, 'match', eventId), events };
}

// ── lineups ───────────────────────────────────────────────────────────────────
function mapLineupPlayer(p: FsLineupPlayer, teamFormation: string | null): LineupPlayer {
  const isStarter = p.positionId === '1';
  const { code, group } = isStarter
    ? groupFromRow(teamFormation, p.positionKey)
    : { code: null as PositionCode | null, group: 'unknown' as PositionGroup };
  return {
    playerId: makeId(P, 'player', p.participantId),
    name: p.participantName,
    shirtNumber: num(p.participantNumber),
    positionCode: code,
    position: group,
    grid: isStarter ? gridFromFormation(teamFormation, p.positionKey) : null,
    captain: false,
  };
}

function buildTeamLineup(players: FsLineupPlayer[], side: TeamSide, teamId: string, name: string, logo: string | null): TeamLineup {
  // Coach is a dedicated row (playerType "2"); starters/subs split by positionId.
  const coachRow = players.find((p) => p.playerType === '2');
  const starters = players.filter((p) => p.positionId === '1');
  const subs = players.filter((p) => p.positionId === '2' && p.playerType !== '2');
  // Flashscore puts the formation on the first starter only — reuse it for all.
  // Keep this GK-inclusive raw form ("1-4-3-3") for grid math...
  const rawFormation = players.find((p) => p.formation && p.formation.trim())?.formation ?? null;
  // ...but display the outfield-only formation ("4-3-3") clients expect.
  const outfield = rawFormation && rawFormation.startsWith('1-') ? rawFormation.slice(2) : rawFormation;
  return {
    side,
    team: { id: teamId, name, logo },
    formation: outfield,
    coach: coachRow ? { id: null, name: coachRow.participantName } : null,
    startXI: starters
      .slice()
      .sort((a, b) => (Number(a.positionKey) || 99) - (Number(b.positionKey) || 99))
      .map((p) => mapLineupPlayer(p, rawFormation)),
    substitutes: subs.map((p) => mapLineupPlayer(p, rawFormation)),
  };
}

export function mapLineups(sections: FsLineupSection[], details: FsDetails, eventId: string): MatchLineups {
  // Flatten the sections (starting / bench / coaches) per side.
  const homePlayers = sections.flatMap((s) => s.home ?? []);
  const awayPlayers = sections.flatMap((s) => s.away ?? []);
  const home = homePlayers.length
    ? buildTeamLineup(homePlayers, 'home', makeId(P, 'team', details.homeId), details.homeName, details.homeLogo)
    : null;
  const away = awayPlayers.length
    ? buildTeamLineup(awayPlayers, 'away', makeId(P, 'team', details.awayId), details.awayName, details.awayLogo)
    : null;
  return {
    matchId: makeId(P, 'match', eventId),
    confirmed: (home?.startXI.length ?? 0) > 0 || (away?.startXI.length ?? 0) > 0,
    home,
    away,
  };
}

// ── results / fixtures browse ─────────────────────────────────────────────────
const FS_IMG = 'https://static.flashscore.com/res/image/data/';
function fsLogo(file: string | null): string | null {
  return file ? FS_IMG + file : null;
}
function fsStatus(stage: string | null): MatchStatusDetail {
  switch ((stage ?? '').toUpperCase()) {
    case 'FINISHED': return 'FT';
    case 'SCHEDULED': return 'NS';
    case 'LIVE': return 'LIVE';
    default: return 'UNKNOWN';
  }
}
function numScore(v: string | number | null): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function mapResultMatch(m: FsResultMatch): Match {
  const detail = fsStatus(m.eventStage);
  const kickoff = m.startUtime ? new Date(m.startUtime * 1000).toISOString() : null;
  const hs = numScore(m.homeScore ?? m.homeFullTimeScore);
  const as = numScore(m.awayScore ?? m.awayFullTimeScore);
  return {
    id: makeId(P, 'match', m.eventId),
    source: { provider: P, nativeId: m.eventId },
    league: { id: '', name: m.tournamentName ?? '', logo: null, season: m.season ?? '' },
    round: m.round ? { name: m.round } : null,
    status: { phase: phaseFromDetail(detail), detail, raw: m.eventStage ?? undefined },
    kickoff,
    clock: null,
    venue: null,
    referee: null,
    home: {
      id: makeId(P, 'team', m.homeEventParticipantId ?? m.homeName),
      name: m.homeName,
      shortName: m.home3CharName,
      logo: fsLogo(m.homeLogo),
      winner: m.ftWinner === '1' ? true : m.ftWinner === '2' ? false : null,
    },
    away: {
      id: makeId(P, 'team', m.awayEventParticipantId ?? m.awayName),
      name: m.awayName,
      shortName: m.away3CharName,
      logo: fsLogo(m.awayLogo),
      winner: m.ftWinner === '2' ? true : m.ftWinner === '1' ? false : null,
    },
    score: {
      current: { home: hs, away: as },
      halftime: null,
      fulltime: detail === 'FT' ? { home: numScore(m.homeFullTimeScore), away: numScore(m.awayFullTimeScore) } : null,
      extratime: null,
      penalty: null,
    },
  };
}
