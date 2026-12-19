import { getAuth } from '@clerk/express';
import { ZodError } from 'zod';
import { AppError, unauthorized } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { env } from '../config/env.js';

/** Requires a valid Clerk session; exposes the Clerk user id as req.userId. */
export function requireUser(req, _res, next) {
  const { userId } = getAuth(req);
  if (!userId) return next(unauthorized());
  req.userId = userId;
  next();
}

/** Validates req.body / req.query with a Zod schema and replaces it with the parsed value. */
export const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) return next(result.error);
    // Express 5 makes req.query read-only, so keep parsed values on a separate property.
    req.valid = { ...(req.valid || {}), [source]: result.data };
    next();
  };

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid request', details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
    });
  }
  const status = err.status && Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) logger.error(err.message, { stack: err.stack, path: req.path });
  else logger.warn(err.message, { path: req.path, code: err.code });
  res.status(status).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: status >= 500 && env.NODE_ENV === 'production' ? 'Something went wrong' : err.message,
      ...(err.details ? { details: err.details } : {}),
    },
  });
}
