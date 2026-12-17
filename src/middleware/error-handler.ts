import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { isProd } from '../config/env.js';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(AppError.notFound('এই রুট পাওয়া যায়নি'));
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = String(req.id ?? '');

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'ইনপুট সঠিক নয়', details },
      requestId,
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
      requestId,
    });
    return;
  }

  logger.error({ err, requestId }, 'unhandled error');
  res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: 'সার্ভারে সমস্যা হয়েছে, একটু পরে আবার চেষ্টা করুন',
      ...(isProd ? {} : { details: String(err?.message ?? err) }),
    },
    requestId,
  });
};
