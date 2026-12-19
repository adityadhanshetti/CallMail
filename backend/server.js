import { env } from './src/config/env.js';
import { connectDb, disconnectDb } from './src/database/connect.js';
import { createApp } from './src/app.js';
import { startJobs } from './src/jobs/poller.js';
import { logger } from './src/utils/logger.js';

try {
  await connectDb();
} catch {
  process.exit(1);
}

const server = createApp().listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT}`);
  startJobs();
});

const shutdown = async (sig) => {
  logger.info(`${sig} received, shutting down`);
  server.close(async () => {
    await disconnectDb();
    process.exit(0);
  });
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (r) => logger.error('Unhandled rejection', { reason: String(r) }));
