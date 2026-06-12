/** Partial raw shapes for football-data.org v4 (only fields we read). */

export interface FdArea { id: number; name: string; code: string | null; flag: string | null }
export interface FdCompetitionRef {
  id: number;
  name: string;
  code: string | null;
  type: string | null; // LEAGUE | CUP
  emblem: string | null;
  area?: FdArea;
}
export interface FdCompetitionsResponse { count: number; competitions: FdCompetitionRef[] }

export interface FdTeamRef {
  id: number;
  name: string;
  shortName: string | null;
  tla: string | null;
  crest: string | null;
}

export interface FdStandingRow {
  position: number;
  team: FdTeamRef;
  playedGames: number;
  form: string | null; // "W,W,D,L,W" or null
  won: number;
  draw: number;
  lost: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
}
export interface FdStandingsResponse {
  competition: FdCompetitionRef;
  area: FdArea;
  season: { id: number; startDate: string; endDate: string; currentMatchday: number | null };
  standings: Array<{ stage: string; type: string; group: string | null; table: FdStandingRow[] }>;
}

export interface FdScorer {
  player: {
    id: number;
    name: string;
    firstName: string | null;
    lastName: string | null;
    dateOfBirth: string | null;
    nationality: string | null;
    section: string | null;
    position: string | null;
    shirtNumber: number | null;
  };
  team: FdTeamRef;
  playedMatches: number | null;
  goals: number | null;
  assists: number | null;
  penalties: number | null;
}
export interface FdScorersResponse {
  competition: FdCompetitionRef;
  season: { id: number; startDate: string; endDate: string };
  scorers: FdScorer[];
}

export interface FdTeamResponse {
  area: FdArea;
  id: number;
  name: string;
  shortName: string | null;
  tla: string | null;
  crest: string | null;
  address: string | null;
  website: string | null;
  founded: number | null;
  clubColors: string | null;
  venue: string | null;
  coach: {
    id: number | null;
    name: string | null;
    nationality: string | null;
    dateOfBirth: string | null;
    contract: { start: string | null; until: string | null } | null;
  } | null;
  squad: Array<{ id: number; name: string; position: string | null; dateOfBirth: string | null; nationality: string | null }>;
}

export interface FdPersonResponse {
  id: number;
  name: string;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  nationality: string | null;
  section: string | null;
  position: string | null;
  shirtNumber: number | null;
  currentTeam: { id: number; name: string; crest?: string | null } | null;
}

export interface FdMatch {
  id: number;
  utcDate: string | null;
  status: string | null; // SCHEDULED|TIMED|IN_PLAY|PAUSED|FINISHED|...
  matchday: number | null;
  stage: string | null;
  group: string | null;
  homeTeam: FdTeamRef;
  awayTeam: FdTeamRef;
  score: {
    winner: string | null;
    fullTime: { home: number | null; away: number | null };
    halfTime: { home: number | null; away: number | null };
  };
  competition?: FdCompetitionRef;
  season?: { startDate: string; endDate: string };
}
export interface FdMatchesResponse { count: number; competition?: FdCompetitionRef; matches: FdMatch[] }
