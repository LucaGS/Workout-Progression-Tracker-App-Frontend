import type { Request, Response, NextFunction, RequestHandler } from 'express';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

// Wraps async route handlers so errors reach the error middleware.
export const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (msg: string) => new HttpError(400, msg);
export const notFound = (msg = 'Nicht gefunden') => new HttpError(404, msg);

// Rejects non-UUID path params early (avoids Postgres cast errors).
export const checkUuidParams = (req: Request, _res: Response, next: NextFunction) => {
  for (const [key, value] of Object.entries(req.params)) {
    if (key.toLowerCase().endsWith('id') && !isUuid(value)) {
      return next(badRequest(`${key} ist keine gueltige UUID`));
    }
  }
  return next();
};

export const toInt = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
};

export const toNum = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
