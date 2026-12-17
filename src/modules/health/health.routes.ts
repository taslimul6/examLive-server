import { Router } from 'express';
import { pingDb } from '../../db/client.js';
import { logger } from '../../lib/logger.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

healthRouter.get('/health/db', async (_req, res) => {
  try {
    await pingDb();
    res.json({ status: 'ok', db: 'up' });
  } catch (err) {
    logger.error({ err }, 'db health check failed');
    res.status(503).json({ status: 'error', db: 'down' });
  }
});
