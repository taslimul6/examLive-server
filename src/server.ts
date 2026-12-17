import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { closeClient } from './db/client.js';

const server = app.listen(env.PORT, () => {
  logger.info(`examlive-api চালু: http://localhost:${env.PORT}`);
});

async function shutdown(signal: string) {
  logger.info(`${signal} পেয়েছি, বন্ধ করছি…`);
  server.close(async () => {
    await closeClient();
    process.exit(0);
  });
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
