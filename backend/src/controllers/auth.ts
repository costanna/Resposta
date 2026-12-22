import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db';

// Código de PostgreSQL cuando se repite un valor UNIQUE
const UNIQUE_VIOLATION = '23505';

const createToken = (id: number, role: string) => {
  const secret = process.env.JWT_SECRET as string;
  return jwt.sign({ id, role }, secret, { expiresIn: '8h' });
};

export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.body) {
      res.status(400).json({ error: 'Faltan datos' });
      return;
    }

    const { name, email, password } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Faltan datos' });
      return;
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName === '' || cleanName.length > 80) {
      res.status(400).json({ error: 'Nombre no válido' });
      return;
    }

    if (!cleanEmail.includes('@') || cleanEmail.length > 254) {
      res.status(400).json({ error: 'Email no válido' });
      return;
    }

    // bcrypt ignora lo que pasa de 72 bytes
    const passwordBytes = Buffer.byteLength(password);

    if (password.length < 8 || passwordBytes > 72) {
      res.status(400).json({ error: 'Contraseña no válida' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role',
      [cleanName, cleanEmail, passwordHash]
    );
    const user = result.rows[0];
    const token = createToken(user.id, user.role);

    res.status(201).json({ token, user });
  } catch (error: any) {
    if (error.code === UNIQUE_VIOLATION) {
      res.status(409).json({ error: 'El email ya está registrado' });
      return;
    }

    next(error);
  }
};

export const login = async (req: Request, res: Response) => {
  if (!req.body) {
    res.status(400).json({ error: 'Faltan datos' });
    return;
  }

  const { email, password } = req.body;

  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Faltan datos' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();

  const result = await pool.query(
    'SELECT id, name, email, role, password_hash FROM users WHERE email = $1',
    [cleanEmail]
  );
  const row = result.rows[0];

  if (!row) {
    res.status(401).json({ error: 'Email o contraseña incorrectos' });
    return;
  }

  const passwordOk = await bcrypt.compare(password, row.password_hash);

  if (!passwordOk) {
    res.status(401).json({ error: 'Email o contraseña incorrectos' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
  };
  const token = createToken(user.id, user.role);

  res.status(200).json({ token, user });
};
