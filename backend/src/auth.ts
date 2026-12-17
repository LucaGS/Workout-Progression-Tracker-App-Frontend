import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth for authenticated routes. */
      userId: string;
    }
  }
}

const secret = (): string => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET ist nicht gesetzt');
  return s;
};

export const signToken = (user: { id: string; mail: string }): string =>
  jwt.sign({ sub: user.id, mail: user.mail }, secret(), { expiresIn: '30d' });

export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Nicht angemeldet' });
  }
  try {
    const payload = jwt.verify(token, secret()) as jwt.JwtPayload;
    req.userId = String(payload.sub);
    return next();
  } catch {
    return res.status(401).json({ error: 'Token ungueltig oder abgelaufen' });
  }
};

