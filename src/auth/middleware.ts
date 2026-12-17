import type { RequestHandler } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { auth } from './auth.js';
import { AppError } from '../lib/errors.js';
import type { Role, UserStatus } from '../modules/users/profile.schema.js';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  phone?: string | null;
  institution?: string | null;
  group?: string | null;
  classLevel?: string | null;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

/** সেশন কুকি বা Bearer টোকেন যাচাই করে `req.user` বসায়। ব্লকড হলে ৪০৩। */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) throw AppError.unauthenticated();

  const u = session.user as typeof session.user & Partial<AuthUser>;
  if (u.status === 'blocked') {
    throw new AppError(403, 'ACCOUNT_BLOCKED', 'আপনার অ্যাকাউন্ট ব্লক করা আছে');
  }

  req.user = {
    id: u.id,
    name: u.name,
    email: u.email,
    role: (u.role as Role) ?? 'student',
    status: (u.status as UserStatus) ?? 'active',
    phone: u.phone ?? null,
    institution: u.institution ?? null,
    group: u.group ?? null,
    classLevel: u.classLevel ?? null,
  };
  next();
};

/** requireAuth-এর পরে ব্যবহার করুন। */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw AppError.unauthenticated();
    if (!roles.includes(req.user.role)) throw AppError.forbidden();
    next();
  };
