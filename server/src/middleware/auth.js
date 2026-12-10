import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

/** Requires "Authorization: Bearer <token>" and puts the user id on req.userId. */
export function requireAuth(req, _res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Please log in to continue');
  try {
    req.userId = jwt.verify(token, env.jwtSecret).sub;
  } catch {
    throw new HttpError(401, 'Your session has expired, please log in again');
  }
  next();
}
