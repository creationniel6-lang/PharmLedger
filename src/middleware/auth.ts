import { Request, Response, NextFunction } from 'express';
import { count, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-tokens.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type UserRole = 'admin' | 'seller';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

const INITIAL_ADMIN_EMAIL = 'creationniel6@gmail.com';

async function syncUserFromIdentity(uid: string, email: string, fullName: string): Promise<AuthenticatedUser> {
  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existingByUid.length > 0) {
      const updated = await db
        .update(users)
        .set({ lastLoginAt: new Date(), email: normalizedEmail })
        .where(eq(users.id, existingByUid[0].id))
        .returning();
      return {
        id: updated[0].id,
        uid: updated[0].uid,
        email: updated[0].email,
        fullName: updated[0].fullName,
        role: (updated[0].role === 'admin' ? 'admin' : 'seller') as UserRole,
        isActive: updated[0].isActive,
      };
    }

    const existingByEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (existingByEmail.length > 0) {
      const updated = await db
        .update(users)
        .set({ uid, lastLoginAt: new Date() })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return {
        id: updated[0].id,
        uid: updated[0].uid,
        email: updated[0].email,
        fullName: updated[0].fullName,
        role: (updated[0].role === 'admin' ? 'admin' : 'seller') as UserRole,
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
        fullName: fullName.trim() || normalizedEmail.split('@')[0],
        role: assignedRole,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { lastLoginAt: new Date() },
      })
      .returning();

    return {
      id: inserted[0].id,
      uid: inserted[0].uid,
      email: inserted[0].email,
      fullName: inserted[0].fullName,
      role: (inserted[0].role === 'admin' ? 'admin' : 'seller') as UserRole,
      isActive: inserted[0].isActive,
    };
  } catch (error) {
    console.error('Failed to sync user identity:', error);
    throw new Error('Authentication synchronization failed.', { cause: error });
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

  try {
    if (token.startsWith('pl.')) {
      const sessionPayload = verifySessionToken(token);
      if (!sessionPayload) {
        res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
        return;
      }
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.uid, sessionPayload.uid))
        .limit(1);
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
        isActive: userRow.isActive,
      };
      next();
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email;
    if (!email) {
      res.status(401).json({ error: 'Unauthorized: Email claim missing from token' });
      return;
    }
    const user = await syncUserFromIdentity(
      decoded.uid,
      email,
      decoded.name || email.split('@')[0]
    );
    if (!user.isActive) {
      res.status(403).json({ error: 'Account has been deactivated by an administrator' });
      return;
    }
    req.authUser = user;
    next();
  } catch (error) {
    console.error('Authentication check failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid authentication credentials' });
  }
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
