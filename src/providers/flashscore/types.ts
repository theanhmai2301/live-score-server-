/**
 * Partial raw shapes for the sportdb.dev Flashscore proxy.
 * Two base paths: navigation (`/api/flashscore/football/...`) and match detail
 * (`/api/flashscore/match/{eventId}/...`). Fields are nullable/loose because the
 * upstream is raw Flashscore data. These never leave the adapter.
 */

// ── navigation ────────────────────────────────────────────────────────────────
export interface FsCountry {
  id: number;
  name: string;
  slug: string;
  sportId: number;
  competitions: string; // sub-path
}

export interface FsCompetition {
  id: string;
  name: string;
  slug: string;
  link: string; // sub-path to the competition node
}

// ── match: stats ──────────────────────────────────────────────────────────────
export interface FsStatItem {
  statId: string;
  statName: string;
  homeValue: string | null;
  awayValue: string | null;
}
export interface FsStatPeriod {
  period: string; // "Match" | "1st Half" | "2nd Half"
  stats: FsStatItem[];
}

// ── match: details (summary + events) ─────────────────────────────────────────
/**
 * Fields typed `Multi` are scalar for single-role incidents (card, solo goal)
 * but become PARALLEL ARRAYS when one incident bundles two roles —
 * Goal+Assistance or Substitution Out+In. Same index across the arrays refers
 * to the same person/role.
 */
type Multi = string | string[] | null;

export interface FsDetailEvent {
  eventId?: Multi;
  incidentCommentary: Multi;
  incidentHalf: string | null;       // "1" | "2"
  incidentPlayerId: Multi;
  incidentPlayerName: Multi;
  incidentPlayerUrl: Multi;
  incidentSide: string | null;       // "1" home | "2" away
  incidentSubtype: Multi;
  incidentSubtypeName: Multi;        // "Tripping", "Foul"...
  incidentType: Multi;               // "1" yellow, "3" goal, "6" sub-out, "7" sub-in, "8" assist
  incidentTypeName: Multi;           // "Yellow Card", "Goal", "Assistance", "Substitution - Out/In"
  incidentTime: string | null;       // "39'", "90+2'"
}
export interface FsDetails {
  homeId: string;
  homeName: string;
  homeLogo: string | null;
  awayId: string;
  awayName: string;
  awayLogo: string | null;
  referee: string | null;
  venue: string | null;
  venueCity: string | null;
  attendance: string | null;
  capacity: string | null;
  events: FsDetailEvent[];
}

// ── match: lineups ────────────────────────────────────────────────────────────
export interface FsLineupPlayer {
  formation: string | null;          // present on every row, e.g. "1-4-4-1-1"
  participantId: string;
  participantName: string;
  participantSurname: string | null;
  participantNumber: string | null;
  participantUrl: string | null;
  participantImage: string | null;
  participantCountry: string | null;
  positionId: string | null;         // "1" starters, "2" substitutes
  positionKey: string | null;        // "1".."11" formation slot (starters)
  playerType: string | null;         // "1" player, "3" coach (heuristic)
  rowIndex: string | null;
  // Embedded incident (sub on/off, card) when the player had one:
  incidentTypeName?: string | null;
  incidentTooltip?: string | null;   // "75'"
  lineupIncident?: string | null;
}
export interface FsLineupSection {
  home: FsLineupPlayer[];
  away: FsLineupPlayer[];
}

// ── competition node (season list) + results browse ───────────────────────────
export interface FsSeasonNode {
  season: string; // "2023-2024"
  results: string;
  fixtures: string;
  standings: string;
}
export interface FsCompetitionNode {
  id: string;
  name: string;
  logo: string | null;
  seasons: FsSeasonNode[];
}

export interface FsResultMatch {
  eventId: string;
  eventStage: string | null; // "FINISHED" | "SCHEDULED" | "LIVE" ...
  ftWinner: string | null;   // "1" home | "2" away
  startUtime: number | null; // unix seconds
  round: string | null;
  season: string | null;
  tournamentName: string | null;
  homeName: string;
  awayName: string;
  home3CharName: string | null;
  away3CharName: string | null;
  homeEventParticipantId: string | null;
  awayEventParticipantId: string | null;
  homeLogo: string | null;   // bare filename
  awayLogo: string | null;
  homeScore: string | number | null;
  awayScore: string | number | null;
  homeFullTimeScore: string | number | null;
  awayFullTimeScore: string | number | null;
}
