import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/index';
import { pool } from '../src/db';
import { requireAuth, requireClient, requireAgent } from '../src/middleware/auth';

const user = {
  name: 'Ana',
  email: 'ana@test.com',
  password: 'secreto123',
};

beforeEach(async () => {
  await pool.query('TRUNCATE users, tickets, replies, login_attempts RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await pool.end();
});

const register = (body: object) => {
  return request(app).post('/api/auth/register').send(body);
};

const login = (body: object) => {
  return request(app).post('/api/auth/login').send(body);
};

describe('POST /api/auth/register', () => {
  it('registra un usuario sin devolver ni guardar la contraseña en claro', async () => {
    const response = await register(user);

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toEqual({ id: 1, name: 'Ana', email: 'ana@test.com', role: 'client' });
    expect(response.text).not.toContain('password_hash');
    expect(response.text).not.toContain(user.password);

    const result = await pool.query('SELECT password_hash FROM users');
    expect(result.rows[0].password_hash).not.toBe(user.password);
  });

  it('ignora el role recibido', async () => {
    const response = await register({ ...user, role: 'agent' });

    expect(response.body.user.role).toBe('client');

    const result = await pool.query('SELECT role FROM users');
    expect(result.rows[0].role).toBe('client');
  });

  it('responde 409 si el email ya existe, con mayúsculas y espacios', async () => {
    await register(user);

    const response = await register({ ...user, email: '  ANA@Test.com ' });

    expect(response.status).toBe(409);
  });

  it.each([
    ['nombre vacío', { ...user, name: '' }],
    ['nombre de espacios', { ...user, name: '   ' }],
    ['email sin @', { ...user, email: 'ana.test.com' }],
    ['contraseña de 7', { ...user, password: '1234567' }],
    ['contraseña de más de 72 bytes', { ...user, password: 'ñ'.repeat(37) }],
    ['email como objeto', { ...user, email: { value: 'ana@test.com' } }],
  ])('responde 400 con %s', async (_case, body) => {
    const response = await register(body);

    expect(response.status).toBe(400);
  });

  it('responde 400 sin body', async () => {
    const response = await request(app).post('/api/auth/register');

    expect(response.status).toBe(400);
  });

  it('responde 400 con un JSON mal formado', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'JSON no válido' });
  });
});

describe('POST /api/auth/login', () => {
  it('entra con el email en mayúsculas', async () => {
    await register(user);

    const response = await login({ email: 'ANA@TEST.COM', password: user.password });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toEqual({ id: 1, name: 'Ana', email: 'ana@test.com', role: 'client' });
  });

  it('responde igual con un email desconocido y con una contraseña incorrecta', async () => {
    await register(user);

    const unknownEmail = await login({ email: 'otra@test.com', password: user.password });
    const wrongPassword = await login({ email: user.email, password: 'incorrecta' });

    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });
});

describe('límite de intentos de login', () => {
  const wrong = { email: user.email, password: 'incorrecta' };

  const failLogin = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await login(wrong);
    }
  };

  beforeEach(async () => {
    await register(user);
  });

  it('responde 429 tras 5 fallos, aunque la contraseña sea correcta', async () => {
    await failLogin(5);

    const response = await login({ email: user.email, password: user.password });

    expect(response.status).toBe(429);
  });

  it('no bloquea el mismo email desde otra IP', async () => {
    await failLogin(5);

    const response = await login({ email: user.email, password: user.password }).set('X-Forwarded-For', '203.0.113.7');

    expect(response.status).toBe(200);
  });

  it('no bloquea otro email desde la misma IP', async () => {
    await register({ ...user, email: 'otra@test.com' });
    await failLogin(5);

    const response = await login({ email: 'otra@test.com', password: user.password });

    expect(response.status).toBe(200);
  });

  it('también bloquea un email que no existe', async () => {
    const unknown = { email: 'nadie@test.com', password: 'incorrecta' };

    for (let i = 0; i < 5; i++) {
      await login(unknown);
    }

    const response = await login(unknown);

    expect(response.status).toBe(429);
  });

  it('no cuenta los fallos de hace más de 15 minutos', async () => {
    await failLogin(5);
    await pool.query("UPDATE login_attempts SET created_at = now() - interval '16 minutes'");

    const response = await login({ email: user.email, password: user.password });

    expect(response.status).toBe(200);
  });

  it('un login correcto pone la cuenta a cero', async () => {
    await failLogin(4);
    await login({ email: user.email, password: user.password });
    await failLogin(4);

    const response = await login({ email: user.email, password: user.password });

    expect(response.status).toBe(200);
  });
});

describe('middleware de autenticación', () => {
  const testApp = express();

  testApp.get('/private', requireAuth, (req, res) => {
    res.json(res.locals.user);
  });
  testApp.get('/client', requireAuth, requireClient, (req, res) => {
    res.json({});
  });
  testApp.get('/agent', requireAuth, requireAgent, (req, res) => {
    res.json({});
  });

  const createToken = (role: string, expiresIn: number) => {
    return jwt.sign({ id: 1, role }, process.env.JWT_SECRET as string, { expiresIn });
  };

  const getWithToken = (path: string, token: string) => {
    return request(testApp).get(path).set('Authorization', `Bearer ${token}`);
  };

  it('responde 401 sin token', async () => {
    const response = await request(testApp).get('/private');

    expect(response.status).toBe(401);
  });

  it('responde 401 con un token inventado', async () => {
    const response = await getWithToken('/private', 'inventado');

    expect(response.status).toBe(401);
  });

  it('responde 401 con un token caducado', async () => {
    const response = await getWithToken('/private', createToken('client', -10));

    expect(response.status).toBe(401);
  });

  it('responde 403 a un cliente en una ruta de agente', async () => {
    const response = await getWithToken('/agent', createToken('client', 60));

    expect(response.status).toBe(403);
  });

  it('responde 403 a un agente en una ruta de cliente', async () => {
    const response = await getWithToken('/client', createToken('agent', 60));

    expect(response.status).toBe(403);
  });

  it('deja pasar un token válido y guarda id y role', async () => {
    const response = await getWithToken('/private', createToken('client', 60));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: 1, role: 'client' });
  });
});
