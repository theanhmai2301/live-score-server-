import type { FastifyInstance } from 'fastify';
import { matchService } from '../services/match.service.js';
import { leagueService, healthService } from '../services/league.service.js';
import { teamService } from '../services/team.service.js';
import { playerService } from '../services/player.service.js';
import type { LeaderboardKind } from '../domain/league.js';
import type { ProviderId } from '../domain/ids.js';
import { cache } from '../util/cache.js';
import { sendError, notFound } from './errors.js';

/** All HTTP routes. Versioned under /v1 so the client contract can evolve safely. */
export async function registerRoutes(app: FastifyInstance): Promise<void> {
  // ── health ───────────────────────────────────────────────────────────────────
  app.get('/health', async (_req, reply) => {
    try {
      const providers = await healthService.providers();
      return reply.send({ ok: providers.some((p) => p.ok), providers, cache: cache.stats() });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  // ── matches ──────────────────────────────────────────────────────────────────
  app.get<{ Querystring: { date?: string } }>('/v1/matches', async (req, reply) => {
    try {
      const date = req.query.date;
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return reply.code(400).send({ error: { code: 'BAD_DATE', message: 'Pass ?date=YYYY-MM-DD' } });
      }
      return reply.send({ date, matches: await matchService.listByDate(date) });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get('/v1/matches/live', async (_req, reply) => {
    try {
      return reply.send({ matches: await matchService.listLive() });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string } }>('/v1/matches/:id', async (req, reply) => {
    try {
      const detail = await matchService.getDetail(req.params.id);
      return detail ? reply.send(detail) : notFound(reply, `Match ${req.params.id} not found`);
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string } }>('/v1/matches/:id/lineups', async (req, reply) => {
    try {
      const data = await matchService.getLineups(req.params.id);
      return data ? reply.send(data) : notFound(reply, 'Lineups not available');
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string } }>('/v1/matches/:id/statistics', async (req, reply) => {
    try {
      const data = await matchService.getStatistics(req.params.id);
      return data ? reply.send(data) : notFound(reply, 'Statistics not available');
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string } }>('/v1/matches/:id/player-statistics', async (req, reply) => {
    try {
      const data = await matchService.getPlayerStatistics(req.params.id);
      return data ? reply.send(data) : notFound(reply, 'Player statistics not available');
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string } }>('/v1/matches/:id/timeline', async (req, reply) => {
    try {
      const data = await matchService.getTimeline(req.params.id);
      return data ? reply.send(data) : notFound(reply, 'Timeline not available');
    } catch (err) {
      return sendError(reply, err);
    }
  });

  // ── leagues ──────────────────────────────────────────────────────────────────
  app.get<{ Querystring: { country?: string; search?: string; provider?: string } }>('/v1/leagues', async (req, reply) => {
    try {
      const leagues = await leagueService.getLeagues({
        country: req.query.country,
        search: req.query.search,
        provider: req.query.provider as ProviderId | undefined,
      });
      return reply.send({ count: leagues.length, leagues });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string }; Querystring: { season?: string } }>('/v1/leagues/:id/standings', async (req, reply) => {
    try {
      const data = await leagueService.getStandings(req.params.id, req.query.season);
      return data ? reply.send(data) : notFound(reply, 'Standings not available (check season/provider window)');
    } catch (err) {
      return sendError(reply, err);
    }
  });

  // 4 leaderboards: top-scorers / top-assists / top-yellow-cards / top-red-cards
  const LEADERBOARDS: Record<string, LeaderboardKind> = {
    'top-scorers': 'scorers',
    'top-assists': 'assists',
    'top-yellow-cards': 'yellow_cards',
    'top-red-cards': 'red_cards',
  };
  for (const [path, kind] of Object.entries(LEADERBOARDS)) {
    app.get<{ Params: { id: string }; Querystring: { season?: string } }>(`/v1/leagues/:id/${path}`, async (req, reply) => {
      try {
        const data = await leagueService.getLeaderboard(req.params.id, kind, req.query.season);
        return data ? reply.send(data) : notFound(reply, `${path} not available (check season/provider window)`);
      } catch (err) {
        return sendError(reply, err);
      }
    });
  }

  app.get<{ Params: { id: string }; Querystring: { season?: string } }>('/v1/leagues/:id/matches', async (req, reply) => {
    try {
      const matches = await leagueService.getMatches(req.params.id, req.query.season);
      return reply.send({ count: matches.length, matches });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  // ── teams & players ───────────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>('/v1/teams/:id', async (req, reply) => {
    try {
      const data = await teamService.getProfile(req.params.id);
      return data ? reply.send(data) : notFound(reply, `Team ${req.params.id} not found`);
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string }; Querystring: { season?: string } }>('/v1/players/:id', async (req, reply) => {
    try {
      const data = await playerService.get(req.params.id, req.query.season);
      return data ? reply.send(data) : notFound(reply, `Player ${req.params.id} not found`);
    } catch (err) {
      return sendError(reply, err);
    }
  });
}
