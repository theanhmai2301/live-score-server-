import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config.js';
import { registerRoutes } from './api/routes.js';
import { cache } from './util/cache.js';

async function main(): Promise<void> {
  const app = Fastify({
    logger: { level: config.logLevel },
    // GlobalIds contain ':' (a valid path char); keep them intact.
    caseSensitive: true,
  });

  await app.register(cors, {
    origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
  });

  await registerRoutes(app);

  app.get('/', async () => ({
    name: 'live-score-server',
    status: 'ok',
    docs: '/health, /v1/matches?date=YYYY-MM-DD, /v1/matches/live, /v1/matches/:id, /v1/matches/:id/{lineups|statistics|timeline|player-statistics}, /v1/leagues?country=',
  }));

  // Flush the disk cache on shutdown so the freshest entries survive a restart.
  const shutdown = async (signal: string) => {
    app.log.info(`${signal} received — flushing cache and closing`);
    cache.flushSync();
    try {
      await app.close();
    } finally {
      process.exit(0);
    }
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ port: config.port, host: config.host });
    app.log.info(`cache: ${JSON.stringify(cache.stats())}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void main();
