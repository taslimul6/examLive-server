import type { Response } from 'express';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
}

export function ok<T>(res: Response, data: T, meta?: PageMeta) {
  return res.status(200).json(meta ? { data, meta } : { data });
}

export function created<T>(res: Response, data: T) {
  return res.status(201).json({ data });
}

export function noContent(res: Response) {
  return res.status(204).end();
}
