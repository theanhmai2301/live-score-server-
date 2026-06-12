import type { GlobalId } from './ids.js';
import type { PositionCode, PositionGroup, TeamSide } from './enums.js';

/**
 * One player's spot in a lineup. `grid` is the key field that lets Android/iOS
 * draw the player on the pitch without any extra lookups.
 *
 *   grid = "<row>:<col>"  where row 1 = goalkeeper line, increasing toward the
 *   opponent goal, and col increases left -> right from the team's own perspective.
 *   Example 4-3-3:  GK "1:1" | DEF "2:1..2:4" | MID "3:1..3:3" | ATT "4:1..4:3"
 */
export interface LineupPlayer {
  playerId: GlobalId;
  name: string;
  shirtNumber: number | null;
  /** Single-letter code (G/D/M/F). */
  positionCode: PositionCode | null;
  position: PositionGroup;
  /** "row:col" or null for bench players. */
  grid: string | null;
  captain: boolean;
}

/** Parsed grid, provided alongside the raw string for convenience. */
export interface GridCell {
  row: number;
  col: number;
}

export function parseGrid(grid: string | null): GridCell | null {
  if (!grid) return null;
  const [r, c] = grid.split(':');
  const row = Number(r);
  const col = Number(c);
  if (!Number.isFinite(row) || !Number.isFinite(col)) return null;
  return { row, col };
}

export interface TeamLineup {
  side: TeamSide;
  team: { id: GlobalId; name: string; logo: string | null };
  formation: string | null; // "4-3-3", "4-2-3-1", "3-5-2", "5-4-1"...
  coach: { id: GlobalId | null; name: string | null } | null;
  startXI: LineupPlayer[];
  substitutes: LineupPlayer[];
  /** Colors clients can use to tint shirts on the pitch. */
  colors?: {
    player?: { primary?: string; number?: string; border?: string };
    goalkeeper?: { primary?: string; number?: string; border?: string };
  };
}

/** Availability lists (the user's "Missing / Injured / Suspended"). */
export interface UnavailablePlayer {
  playerId: GlobalId;
  name: string;
  reason: 'injured' | 'suspended' | 'other';
  detail: string | null;
}

export interface MatchLineups {
  matchId: GlobalId;
  /** True once the official XI is published (not just predicted). */
  confirmed: boolean;
  home: TeamLineup | null;
  away: TeamLineup | null;
  unavailable?: {
    home: UnavailablePlayer[];
    away: UnavailablePlayer[];
  };
}
