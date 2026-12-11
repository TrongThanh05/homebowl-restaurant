// src/middlewares/rateLimit.js
// Simple in-memory rate limiter middleware

import { sendError } from '../utils/http.js';
import { tooManyRequests } from '../utils/errors.js';

export function getClientIp(req) {
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = req.headers?.['x-forwarded-for'];
    if (forwarded) {
      const first = String(forwarded).split(',')[0].trim();
      if (first) return first;
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 10,
  keyGenerator = (req) => getClientIp(req),
  message = 'Quá nhiều yêu cầu, vui lòng thử lại sau',
} = {}) {
  const store = new Map();

  function cleanup(now) {
    if (store.size <= 1000) return;
    for (const [k, entry] of store.entries()) {
      if (now > entry.resetAt) store.delete(k);
    }
  }

  async function middleware(req, res, next) {
    const now = Date.now();
    cleanup(now);

    const key = String(await keyGenerator(req));
    let entry = store.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      store.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      sendError(res, tooManyRequests(message));
      return;
    }

    await next();
  }

  middleware.reset = () => store.clear();
  middleware._store = store;
  return middleware;
}
