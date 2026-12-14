import type { Request, Response, NextFunction } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

export const BOOTSTRAPPED_ADMIN_EMAIL = 'uttaradikaankshithramu@gmail.com';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

function getFirebaseAdminAuth() {
  const projectId = firebaseConfig.projectId;
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not provisioned.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Missing authentication token.' });
      return;
    }

    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);

    if (!emailVerified) {
      res.status(403).json({ error: 'Please verify your email address before accessing AI features.' });
      return;
    }

    req.user = {
      uid: decoded.uid,
      email,
      emailVerified,
      isAdmin: email === BOOTSTRAPPED_ADMIN_EMAIL,
    };

    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid or expired authentication token.';
    res.status(401).json({ error: message });
  }
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user || !req.user.isAdmin) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}
