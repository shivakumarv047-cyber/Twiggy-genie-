import type { NextFunction, Request, Response } from 'express';
import { getRepository } from '../db/index.js';
import type { UserRecord } from '../db/types.js';
import { verifyToken } from '../services/authService.js';
import { AppError } from '../services/errors.js';

export interface AuthenticatedRequest extends Request {
  user?: UserRecord;
  bearerToken?: string;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.toLowerCase().startsWith('bearer ')) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  // Support query token ONLY for EventSource SSE endpoints
  if (typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError('UNAUTHORIZED', 'Missing Bearer token in Authorization header.', 401);
    }
    const payload = verifyToken(token);
    const user = await getRepository().findUserById(payload.sub);
    if (!user) {
      throw new AppError('UNAUTHORIZED', 'User associated with token no longer exists.', 401);
    }
    req.user = user;
    req.bearerToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifyToken(token);
      const user = await getRepository().findUserById(payload.sub);
      if (user) {
        req.user = user;
        req.bearerToken = token;
      }
    }
  } catch {
    // ignore invalid optional token
  }
  next();
}
