import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const token = header.replace('Bearer ', '');
  const secret = process.env.JWT_SECRET as string;

  try {
    const payload = jwt.verify(token, secret) as { id: number; role: string };

    res.locals.user = {
      id: payload.id,
      role: payload.role,
    };
  } catch {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  next();
};

export const requireClient = (req: Request, res: Response, next: NextFunction) => {
  if (res.locals.user.role !== 'client') {
    res.status(403).json({ error: 'No tienes permiso' });
    return;
  }

  next();
};

export const requireAgent = (req: Request, res: Response, next: NextFunction) => {
  if (res.locals.user.role !== 'agent') {
    res.status(403).json({ error: 'No tienes permiso' });
    return;
  }

  next();
};
