import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { ok } from '../../lib/response.js';
import { finalizeAllExpired } from '../attempts/attempts.service.js';

export const internalRouter = Router();

internalRouter.get('/finalize-expired', async (req, res) => {
  const given = Buffer.from((req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(env.CRON_SECRET);
  if (given.length !== want.length || !timingSafeEqual(given, want)) throw AppError.unauthenticated();
  ok(res, { finalized: await finalizeAllExpired(200) });
});
