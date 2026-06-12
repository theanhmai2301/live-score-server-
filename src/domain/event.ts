import type { GlobalId } from './ids.js';
import type { EventType, VarDecision, TeamSide } from './enums.js';

/** One timeline entry. Covers the user's full "Live Match Events" list. */
export interface MatchEvent {
  /** Stable id within a match (provider id when available, else synthesized). */
  id: string;
  type: EventType;
  /** Match minute (e.g. 45, 90). */
  minute: number | null;
  /** Stoppage/injury minutes added on top (e.g. +3). */
  extraMinute: number | null;
  side: TeamSide | null;
  team: { id: GlobalId; name: string } | null;
  player: { id: GlobalId; name: string } | null;
  /** Scorer's assist, or the player coming ON for a substitution. */
  assist: { id: GlobalId; name: string } | null;
  /** For substitutions, the player going OFF (player = coming on). */
  playerOff?: { id: GlobalId; name: string } | null;
  var?: VarDecision;
  /** Human-readable detail straight through from the provider. */
  detail: string | null;
  /** Score right after this event, when known. */
  scoreAfter?: { home: number; away: number } | null;
}

export interface MatchTimeline {
  matchId: GlobalId;
  events: MatchEvent[]; // chronological
}
