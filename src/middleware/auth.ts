import { NextFunction, Request, Response } from 'express';
import {
  AdminSessionClaims,
  CustomerSessionClaims,
  verifySessionToken,
} from '../lib/authCrypto';
import { getAdminById, getCustomerById } from '../db/repository';

export interface AdminRequest extends Request {
  admin?: AdminSessionClaims;
}

export interface CustomerRequest extends Request {
  customer?: CustomerSessionClaims & { emailVerified: boolean };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export function extractOptionalCustomerClaims(
  req: Request
): CustomerSessionClaims | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifySessionToken(token, 'customer');
}

export async function requireAdmin(
  req: AdminRequest,
  res: Response,
  next: NextFunction
) {
  const token = extractBearerToken(req);
  if (!token) {
    return res
      .status(401)
      .json({ error: 'Admin authentication required.' });
  }

  // Strictly rejects customer tokens because token prefix and role must be 'admin'
  const claims = verifySessionToken(token, 'admin');
  if (!claims) {
    return res
      .status(403)
      .json({ error: 'Forbidden: Authorized shop owner session required.' });
  }

  try {
    if (claims.sub > 0) {
      const adminRecord = await getAdminById(claims.sub);
      if (
        !adminRecord ||
        String(adminRecord.role).toUpperCase() !== 'ADMIN'
      ) {
        return res
          .status(403)
          .json({ error: 'Forbidden: Store owner ADMIN role required.' });
      }
    }
    req.admin = claims;
    next();
  } catch (err) {
    console.error('Admin verification error:', err);
    return res
      .status(500)
      .json({ error: 'Administrator authorization verification failed.' });
  }
}

export async function requireCustomer(
  req: CustomerRequest,
  res: Response,
  next: NextFunction
) {
  const token = extractBearerToken(req);
  if (!token) {
    return res
      .status(401)
      .json({ error: 'Customer sign in required.' });
  }

  // Strictly rejects admin tokens so admin and customer sessions remain isolated
  const claims = verifySessionToken(token, 'customer');
  if (!claims) {
    return res
      .status(401)
      .json({ error: 'Invalid or expired customer session.' });
  }

  try {
    const customerRecord = await getCustomerById(claims.sub);
    if (!customerRecord || customerRecord.role !== 'customer') {
      return res.status(401).json({ error: 'Customer account not found.' });
    }
    req.customer = {
      ...claims,
      emailVerified: customerRecord.emailVerified,
    };
    next();
  } catch (err) {
    console.error('Customer lookup error:', err);
    return res.status(500).json({ error: 'Authentication verification failed.' });
  }
}

export async function requireVerifiedCustomer(
  req: CustomerRequest,
  res: Response,
  next: NextFunction
) {
  await requireCustomer(req, res, () => {
    if (!req.customer?.emailVerified) {
      return res.status(403).json({
        error: 'Please verify your email address before placing an order.',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }
    next();
  });
}
