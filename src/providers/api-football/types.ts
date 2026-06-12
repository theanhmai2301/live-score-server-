/**
 * Partial raw response shapes for API-Football (api-sports.io v3).
 * Only the fields we actually read are typed; everything is nullable because
 * coverage varies. These types never leave the adapter.
 */

export interface ApiFootballEnvelope<T> {
  get: string;
  parameters: Record<string, string> | unknown[];
  errors: unknown;
  results: number;
  paging?: { current: number; total: number };
  response: T;
}

export interface AfTeamRef {
  id: number;
  name: string;
  logo: string | null;
  winner?: boolean | null;
  colors?: {
    player?: { primary?: string; number?: string; border?: string };
    goalkeeper?: { primary?: string; number?: string; border?: string };
  } | null;
}

export interface AfFixture {
  fixture: {
    id: number;
    referee: string | null;
    timezone: string | null;
    date: string | null; // ISO
    timestamp: number | null;
    venue: { id: number | null; name: string | null; city: string | null } | null;
    status: { long: string | null; short: string | null; elapsed: number | null; extra: number | null } | null;
  };
  league: {
    id: number;
    name: string;
    country: string | null;
    logo: string | null;
    flag: string | null;
    season: number | null;
    round: string | null;
  };
  teams: { home: AfTeamRef; away: AfTeamRef };
  goals: { home: number | null; away: number | null };
  score: {
    halftime: { home: number | null; away: number | null };
    fulltime: { home: number | null; away: number | null };
    extratime: { home: number | null; away: number | null };
    penalty: { home: number | null; away: number | null };
  };
}

export interface AfLineupPlayerSlot {
  player: {
    id: number;
    name: string;
    number: number | null;
    pos: string | null; // G/D/M/F
    grid: string | null; // "row:col"
  };
}

export interface AfLineup {
  team: AfTeamRef;
  formation: string | null;
  startXI: AfLineupPlayerSlot[];
  substitutes: AfLineupPlayerSlot[];
  coach: { id: number | null; name: string | null; photo: string | null } | null;
}

export interface AfStatItem {
  type: string;
  value: number | string | null;
}

export interface AfTeamStatistics {
  team: AfTeamRef;
  statistics: AfStatItem[];
}

export interface AfEvent {
  time: { elapsed: number | null; extra: number | null };
  team: AfTeamRef | null;
  player: { id: number | null; name: string | null } | null;
  assist: { id: number | null; name: string | null } | null;
  type: string | null;   // "Goal" | "Card" | "subst" | "Var"
  detail: string | null; // "Normal Goal" | "Yellow Card" | "Substitution 1" ...
  comments: string | null;
}

export interface AfPlayerStatsEntry {
  player: { id: number; name: string; photo: string | null };
  statistics: Array<{
    games?: { minutes: number | null; number: number | null; position: string | null; rating: string | null; captain: boolean | null; substitute: boolean | null };
    shots?: { total: number | null; on: number | null };
    goals?: { total: number | null; conceded: number | null; assists: number | null; saves: number | null };
    passes?: { total: number | null; key: number | null; accuracy: number | string | null };
    tackles?: { total: number | null; blocks: number | null; interceptions: number | null };
    duels?: { total: number | null; won: number | null };
    dribbles?: { attempts: number | null; success: number | null };
    fouls?: { drawn: number | null; committed: number | null };
    cards?: { yellow: number | null; red: number | null };
  }>;
}

export interface AfTeamPlayers {
  team: AfTeamRef;
  players: AfPlayerStatsEntry[];
}

// ── standings ─────────────────────────────────────────────────────────────────
export interface AfStandingRow {
  rank: number;
  team: AfTeamRef;
  points: number;
  goalsDiff: number;
  group: string | null;
  form: string | null; // "WWDLW"
  description: string | null;
  all: { played: number; win: number; draw: number; lose: number; goals: { for: number; against: number } };
}
export interface AfStandingsLeague {
  id: number;
  name: string;
  season: number | null;
  standings: AfStandingRow[][]; // array of groups
}
export interface AfStandingsResponseItem {
  league: AfStandingsLeague;
}

// ── leaderboards reuse the per-player statistics entry shape ───────────────────
export interface AfPlayerSeasonEntry {
  player: {
    id: number;
    name: string;
    firstname: string | null;
    lastname: string | null;
    age: number | null;
    birth: { date: string | null; place: string | null; country: string | null } | null;
    nationality: string | null;
    height: string | null;
    weight: string | null;
    photo: string | null;
  };
  statistics: Array<{
    team: AfTeamRef;
    league: { id: number; name: string; season: number | null };
    games: { appearences: number | null; lineups: number | null; minutes: number | null; position: string | null; rating: string | null; captain: boolean | null };
    goals: { total: number | null; assists: number | null };
    cards: { yellow: number | null; yellowred: number | null; red: number | null };
  }>;
}

// ── teams / squad / coach ─────────────────────────────────────────────────────
export interface AfTeamInfo {
  team: { id: number; name: string; code: string | null; country: string | null; founded: number | null; national: boolean; logo: string | null };
  venue: { id: number | null; name: string | null; address: string | null; city: string | null; capacity: number | null; surface: string | null; image: string | null } | null;
}
export interface AfSquad {
  team: AfTeamRef;
  players: Array<{ id: number; name: string; age: number | null; number: number | null; position: string | null; photo: string | null }>;
}
export interface AfCoach {
  id: number;
  name: string;
  nationality: string | null;
  photo: string | null;
  team: { id: number | null } | null;
  career: Array<{ team: { id: number | null }; start: string | null; end: string | null }>;
}

// ── transfers / trophies / leagues ────────────────────────────────────────────
export interface AfTransfers {
  player: { id: number; name: string };
  transfers: Array<{ date: string | null; type: string | null; teams: { in: AfTeamRef; out: AfTeamRef } }>;
}
export interface AfTrophy {
  league: string;
  country: string | null;
  season: string | null;
  place: string | null;
}
export interface AfLeagueEntry {
  league: { id: number; name: string; type: string | null; logo: string | null };
  country: { name: string | null; code: string | null; flag: string | null };
  seasons: Array<{ year: number; start: string | null; end: string | null; current: boolean }>;
}

// ── player search (/players/profiles?search=) ─────────────────────────────────
export interface AfPlayerProfile {
  player: {
    id: number;
    name: string;
    firstname: string | null;
    lastname: string | null;
    birth: { date: string | null; place: string | null; country: string | null } | null;
    nationality: string | null;
    photo: string | null;
  };
}
