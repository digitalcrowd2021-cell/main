export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new ApiError(400, msg, details);
export const unauthorized = (msg = 'Not authenticated') => new ApiError(401, msg);
export const forbidden = (msg = 'Not authorised') => new ApiError(403, msg);
export const notFound = (msg = 'Not found') => new ApiError(404, msg);

/** Wrap an async route handler so rejections reach the error middleware. */
export const wrap = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

/** Validate a request payload with a zod schema. */
export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    throw badRequest(first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input', result.error.issues);
  }
  return result.data;
}

export function errorHandler(err, req, res, _next) {
  if (err.type === 'entity.too.large' || err.type === 'entity.parse.failed') {
    return res.status(err.status).json({ error: 'Invalid or oversized request body' });
  }
  const status = err instanceof ApiError ? err.status : 500;
  if (status >= 500) {
    console.error(`[api] ${req.method} ${req.originalUrl} ->`, err.code || err.name);
  }
  const message =
    status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Unexpected server error'
      : err.message || 'Unexpected server error';
  res.status(status).json({
    error: message,
    ...(status < 500 && err.details ? { details: err.details } : {}),
  });
}
