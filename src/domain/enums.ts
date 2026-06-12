/**
 * Normalized vocabularies. Every provider adapter maps its own raw strings/codes
 * into these enums so clients see one stable contract regardless of source.
 */

/** Coarse, client-facing lifecycle state. */
export type MatchPhase = 'scheduled' | 'live' | 'paused' | 'finished' | 'postponed' | 'cancelled' | 'abandoned' | 'unknown';

/**
 * Fine-grained status. `phase` is derived from this for simple client logic,
 * while `detail` preserves the precise state (HT, ET, BREAK, PEN…).
 */
export type MatchStatusDetail =
  | 'NS' // Not Started
  | 'KO' // Kickoff imminent
  | '1H' // First half
  | 'HT' // Half time
  | '2H' // Second half
  | 'ET' // Extra time
  | 'BT' // Break (before extra time)
  | 'P'  // Penalty shootout in progress
  | 'SUSP' // Suspended
  | 'INT'  // Interrupted
  | 'FT'   // Full time (regular)
  | 'AET'  // After extra time
  | 'PEN'  // After penalties
  | 'PST'  // Postponed
  | 'CANC' // Cancelled
  | 'ABD'  // Abandoned
  | 'AWD'  // Technical loss / awarded
  | 'WO'   // Walkover
  | 'LIVE' // Generic live (provider didn't say which half)
  | 'TBD'  // Time to be defined
  | 'UNKNOWN';

export interface MatchStatus {
  phase: MatchPhase;
  detail: MatchStatusDetail;
  /** Provider's own short code, kept for debugging/traceability. */
  raw?: string;
}

/** Normalized live-event taxonomy (the user's "Live Match Events" list). */
export type EventType =
  | 'goal'
  | 'own_goal'
  | 'penalty_goal'
  | 'missed_penalty'
  | 'yellow_card'
  | 'red_card'
  | 'second_yellow' // second yellow -> red
  | 'substitution'
  | 'injury'
  | 'var'
  | 'match_start'
  | 'half_time'
  | 'full_time'
  | 'period_start'
  | 'period_end'
  | 'other';

/** VAR outcomes, when the provider distinguishes them. */
export type VarDecision =
  | 'goal_confirmed'
  | 'goal_cancelled'
  | 'penalty_confirmed'
  | 'penalty_cancelled'
  | 'red_card_confirmed'
  | 'card_upgrade'
  | 'no_action'
  | 'unknown';

export type Foot = 'left' | 'right' | 'both' | 'unknown';

/** Coarse position group, independent of the exact grid spot. */
export type PositionGroup = 'goalkeeper' | 'defender' | 'midfielder' | 'forward' | 'unknown';

/** Single-letter position code used by lineups (API-Football style). */
export type PositionCode = 'G' | 'D' | 'M' | 'F';

export type TeamSide = 'home' | 'away';

export function phaseFromDetail(detail: MatchStatusDetail): MatchPhase {
  switch (detail) {
    case 'NS':
    case 'TBD':
    case 'KO':
      return 'scheduled';
    case '1H':
    case '2H':
    case 'ET':
    case 'P':
    case 'LIVE':
      return 'live';
    case 'HT':
    case 'BT':
      return 'paused';
    case 'FT':
    case 'AET':
    case 'PEN':
    case 'AWD':
    case 'WO':
      return 'finished';
    case 'PST':
      return 'postponed';
    case 'CANC':
      return 'cancelled';
    case 'ABD':
    case 'SUSP':
    case 'INT':
      return 'abandoned';
    default:
      return 'unknown';
  }
}

export function positionGroupFromCode(code: PositionCode | string | null | undefined): PositionGroup {
  switch (code) {
    case 'G':
      return 'goalkeeper';
    case 'D':
      return 'defender';
    case 'M':
      return 'midfielder';
    case 'F':
      return 'forward';
    default:
      return 'unknown';
  }
}
