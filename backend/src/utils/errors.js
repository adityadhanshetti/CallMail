export class AppError extends Error {
  constructor(message, status = 500, code = 'INTERNAL_ERROR', details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (m, details) => new AppError(m, 400, 'BAD_REQUEST', details);
export const unauthorized = (m = 'Authentication required') => new AppError(m, 401, 'UNAUTHORIZED');
export const notFound = (m = 'Not found') => new AppError(m, 404, 'NOT_FOUND');
export const conflict = (m) => new AppError(m, 409, 'CONFLICT');
export const preconditionFailed = (m, code = 'PRECONDITION_FAILED') => new AppError(m, 412, code);

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
