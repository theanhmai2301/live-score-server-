/**
 * Standalone end-to-end probe. Run with `npm run probe` (needs .env with keys).
 * Exercises the real adapters + Internal Data Model so you can SEE the normalized
 * output for both a recent match (API-Football) and a historical one (Flashscore).
 */
import { healthService } from '../src/services/league.service.js';
import { matchService } from '../src/services/match.service.js';
import type { MatchDetail } from '../src/domain/match.js';

function today(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function summarize(label: string, detail: MatchDetail | null): void {
  console.log(`\n===== ${label} =====`);
  if (!detail) return void console.log('  (no detail)');
  const m = detail.match;
  console.log(`  ${m.home.name} ${m.score.current.home ?? '-'} : ${m.score.current.away ?? '-'} ${m.away.name}  [${m.status.detail}]`);
  console.log(`  league=${m.league.name} venue=${m.venue?.name ?? '?'} ref=${m.referee?.name ?? '?'}`);

  const hl = detail.lineups?.home;
  if (hl) {
    console.log(`  HOME formation=${hl.formation}  XI:`);
    for (const p of hl.startXI) console.log(`    ${String(p.shirtNumber ?? '').padStart(2)} ${p.positionCode ?? '-'} grid=${p.grid ?? '-'}  ${p.name}`);
  }
  const hs = detail.statistics?.home;
  const as = detail.statistics?.away;
  if (hs && as) {
    console.log(`  STATS  poss ${hs.possessionPct}%-${as.possessionPct}%  shots ${hs.shotsTotal}-${as.shotsTotal}  onTarget ${hs.shotsOnTarget}-${as.shotsOnTarget}  xG ${hs.xg}-${as.xg}`);
  }
  console.log(`  TIMELINE events=${detail.timeline?.events.length ?? 0}`);
}

async function main(): Promise<void> {
  console.log('— provider health —');
  for (const h of await healthService.providers()) {
    console.log(`  ${h.provider}: ok=${h.ok} ${h.detail ?? ''} quota=${h.quota ? `${h.quota.used}/${h.quota.limit}` : 'n/a'}`);
  }

  // 1) API-Football: a finished match from today's accessible window.
  try {
    const matches = await matchService.listByDate(today());
    const finished = matches.find((m) => m.status.phase === 'finished') ?? matches[0];
    if (finished) {
      console.log(`\nAPI-Football finished match id = ${finished.id}`);
      summarize('API-FOOTBALL (recent/finished)', await matchService.getDetail(finished.id));
    } else {
      console.log('\nNo API-Football matches today.');
    }
  } catch (e) {
    console.log(`API-Football probe failed: ${String(e)}`);
  }

  // 2) Flashscore: a known historical match (Arsenal 2-1 Everton, 2023-24).
  try {
    summarize('FLASHSCORE (historical)', await matchService.getDetail('flashscore:match:jXP8f29S'));
  } catch (e) {
    console.log(`Flashscore probe failed: ${String(e)}`);
  }
}

void main();
