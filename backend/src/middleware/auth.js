import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { findUserById } from '../repositories/userRepository.js';
import { AppError } from '../utils/errors.js';

export function signAuthToken(userId) {
  if (!env.jwtSecret) {
    throw new AppError('JWT_SECRET is not configured on the server', 500, 'CONFIG_ERROR');
  }
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = '';

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }

    if (!token) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch (err) {
      const msg = err.name === 'TokenExpiredError' ? 'Session expired. Please log in again.' : 'Invalid authentication token';
      return next(new AppError(msg, 401, 'INVALID_TOKEN'));
    }

    const user = await findUserById(decoded.sub);
    if (!user) {
      return next(new AppError('User account not found', 401, 'USER_NOT_FOUND'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: {
    success: false,
    error: 'Too many authentication attempts. Please wait a few minutes and try again.',
  },
});

export function requireAutomationSecret(req, res, next) {
  const provided = req.headers['x-automation-secret'] || '';
  if (!env.automationSecret) {
    return next(new AppError('AUTOMATION_SECRET is not configured', 500, 'CONFIG_ERROR'));
  }
  if (provided !== env.automationSecret) {
    return next(new AppError('Forbidden: invalid automation secret', 403, 'FORBIDDEN'));
  }
  return next();
}
