const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

// Wraps async route handlers so errors reach the error middleware.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const badRequest = (msg) => new HttpError(400, msg);
const notFound = (msg = 'Nicht gefunden') => new HttpError(404, msg);

// Rejects non-UUID path params early (avoids Postgres cast errors).
const checkUuidParams = (req, _res, next) => {
  for (const [key, value] of Object.entries(req.params)) {
    if (key.toLowerCase().endsWith('id') && !isUuid(value)) {
      return next(badRequest(`${key} ist keine gueltige UUID`));
    }
  }
  return next();
};

const toInt = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
};

const toNum = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

module.exports = { isUuid, wrap, HttpError, badRequest, notFound, checkUuidParams, toInt, toNum };
