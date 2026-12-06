import { Request, Response, NextFunction } from 'express';
import { count, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-tokens.ts';
import { db, isTransientDbError, withDbRetry } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type UserRole = 'admin' | 'seller';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  emailVerified: boolean;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

const INITIAL_ADMIN_EMAIL = 'creationniel6@gmail.com';

async function syncUserFromIdentity(
  uid: string,
  email: string,
  fullName: string,
  emailVerified: boolean
): Promise<AuthenticatedUser> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();

  try {
    const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existingByUid.length > 0) {
      const prev = existingByUid[0];
      const nextVerified = prev.emailVerified || emailVerified;
      const nextName =
        cleanName && prev.fullName === normalizedEmail.split('@')[0]
          ? cleanName
          : prev.fullName;
      const updated = await db
        .update(users)
        .set({
          lastLoginAt: new Date(),
          email: normalizedEmail,
          emailVerified: nextVerified,
          fullName: nextName,
        })
        .where(eq(users.id, prev.id))
        .returning();
      return {
        id: updated[0].id,
        uid: updated[0].uid,
        email: updated[0].email,
        fullName: updated[0].fullName,
        role: (updated[0].role === 'admin' ? 'admin' : 'seller') as UserRole,
        emailVerified: updated[0].emailVerified,
        isActive: updated[0].isActive,
      };
    }

    const existingByEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (existingByEmail.length > 0) {
      const prev = existingByEmail[0];
      const nextVerified = prev.emailVerified || emailVerified;
      const nextName =
        cleanName && prev.fullName === normalizedEmail.split('@')[0]
          ? cleanName
          : prev.fullName;
      const updated = await db
        .update(users)
        .set({
          uid,
          lastLoginAt: new Date(),
          emailVerified: nextVerified,
          fullName: nextName,
        })
        .where(eq(users.id, prev.id))
        .returning();
      return {
        id: updated[0].id,
        uid: updated[0].uid,
        email: updated[0].email,
        fullName: updated[0].fullName,
        role: (updated[0].role === 'admin' ? 'admin' : 'seller') as UserRole,
        emailVerified: updated[0].emailVerified,
        isActive: updated[0].isActive,
      };
    }

    const [{ totalUsers }] = await db.select({ totalUsers: count() }).from(users);
    const assignedRole: UserRole =
      totalUsers === 0 || normalizedEmail === INITIAL_ADMIN_EMAIL ? 'admin' : 'seller';

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName: cleanName || normalizedEmail.split('@')[0],
        role: assignedRole,
        emailVerified,
        isActive: true,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length > 0) {
      return {
        id: inserted[0].id,
        uid: inserted[0].uid,
        email: inserted[0].email,
        fullName: inserted[0].fullName,
        role: (inserted[0].role === 'admin' ? 'admin' : 'seller') as UserRole,
        emailVerified: inserted[0].emailVerified,
        isActive: inserted[0].isActive,
      };
    }

    // Concurrent request inserted first; fetch existing row by uid or email
    const fallbackByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const fallbackRow =
      fallbackByUid[0] ||
      (await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1))[0];

    if (!fallbackRow) {
      throw new Error('User record unavailable after concurrent sync.');
    }

    return {
      id: fallbackRow.id,
      uid: fallbackRow.uid,
      email: fallbackRow.email,
      fullName: fallbackRow.fullName,
      role: (fallbackRow.role === 'admin' ? 'admin' : 'seller') as UserRole,
      emailVerified: fallbackRow.emailVerified,
      isActive: fallbackRow.isActive,
    };
  } catch (error) {
    console.error('Failed to sync user identity:', error);
    throw new Error('Database synchronization failed.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  if (token.startsWith('pl.')) {
    const sessionPayload = verifySessionToken(token);
    if (!sessionPayload) {
      res.status(401).json({ error: 'Unauthorized: Invalid or expired session token', code: 'TOKEN_EXPIRED' });
      return;
    }
    try {
      const rows = await withDbRetry(() =>
        db
          .select()
          .from(users)
          .where(eq(users.uid, sessionPayload.uid))
          .limit(1)
      );
      if (rows.length === 0) {
        res.status(401).json({ error: 'Unauthorized: Account not found' });
        return;
      }
      const userRow = rows[0];
      if (!userRow.isActive) {
        res.status(403).json({ error: 'Account has been deactivated by an administrator' });
        return;
      }
      req.authUser = {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        role: userRow.role === 'admin' ? 'admin' : 'seller',
        emailVerified: userRow.emailVerified,
        isActive: userRow.isActive,
      };
      next();
      return;
    } catch (dbErr) {
      console.error('Database lookup failed during session auth:', dbErr);
      if (isTransientDbError(dbErr)) {
        res.status(503).json({
          error: 'Database is waking up. Please try again in a moment.',
          code: 'DB_UNAVAILABLE',
        });
      } else {
        res.status(500).json({
          error: 'Unable to load account record. Please try again.',
          code: 'DB_ERROR',
        });
      }
      return;
    }
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error: unknown) {
    const errObj = error as { code?: string; message?: string };
    console.error('Firebase token verification failed:', errObj?.code, errObj?.message);
    if (errObj?.code === 'auth/id-token-expired') {
      res.status(401).json({
        error: 'Session expired. Please sign in again.',
        code: 'TOKEN_EXPIRED',
      });
      return;
    }
    res.status(401).json({
      error: 'Unauthorized: Invalid authentication credentials',
      code: errObj?.code || 'INVALID_TOKEN',
    });
    return;
  }

  const email = decoded.email;
  if (!email) {
    res.status(401).json({ error: 'Unauthorized: Email claim missing from token' });
    return;
  }

  try {
    const user = await withDbRetry(() =>
      syncUserFromIdentity(
        decoded.uid,
        email,
        decoded.name || email.split('@')[0],
        Boolean(decoded.email_verified)
      )
    );
    if (!user.isActive) {
      res.status(403).json({ error: 'Account has been deactivated by an administrator' });
      return;
    }
    req.authUser = user;
    next();
  } catch (dbErr) {
    console.error('User identity sync failed:', dbErr);
    if (isTransientDbError(dbErr)) {
      res.status(503).json({
        error: 'Database is waking up. Please try again in a moment.',
        code: 'DB_UNAVAILABLE',
      });
    } else {
      res.status(500).json({
        error: 'Unable to synchronize user profile with database.',
        code: 'DB_ERROR',
      });
    }
  }
};

export const requireVerified = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (!req.authUser.emailVerified) {
    res.status(403).json({
      error: 'Please confirm your email address before accessing pharmacy records.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }
  next();
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator role required' });
    return;
  }
  next();
};
