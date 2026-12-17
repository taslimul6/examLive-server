import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../lib/errors.js';

function parse<T>(schema: ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw AppError.validation(
      r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return r.data;
}

/** req.body যাচাই করে যাচাইকৃত ডেটা দিয়ে প্রতিস্থাপন করে */
export const validateBody =
  <T>(schema: ZodType<T>): RequestHandler =>
  (req, _res, next) => {
    req.body = parse(schema, req.body);
    next();
  };

/** req.query যাচাই করে res.locals.query-তে রাখে (Express 5-এ req.query পড়ার-শুধু) */
export const validateQuery =
  <T>(schema: ZodType<T>): RequestHandler =>
  (req, res, next) => {
    res.locals.query = parse(schema, req.query);
    next();
  };

export { parse as parseWith };
