// PM2 process file — keeps the server alive, restarts on crash, starts on boot.
//   npm run build
//   pm2 start ecosystem.config.cjs
//   pm2 save && pm2 startup
//
// IMPORTANT: instances = 1 (fork). The cache is in-process + a local disk file,
// so running multiple instances would give each its own cache and clash on the
// cache file. To scale horizontally, move the cache to Redis first, then bump
// instances / use cluster mode.
module.exports = {
  apps: [
    {
      name: 'live-score-server',
      script: 'dist/src/index.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      max_memory_restart: '500M', // cache has no LRU cap yet; restart frees RAM (disk cache reloads fast)
      env: {
        NODE_ENV: 'production',
        // Real provider keys/URLs live in .env (loaded by dotenv). Override here if needed.
      },
    },
  ],
};
