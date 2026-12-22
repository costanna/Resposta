import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/index';
import { pool } from '../src/db';

const ticket = {
  title: 'No puedo entrar',
  description: 'La web me da un error',
};

beforeEach(async () => {
  await pool.query('TRUNCATE users, tickets, replies RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await pool.end();
});

const createUser = async (name: string, role: string) => {
  const result = await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, `${name.toLowerCase()}@test.com`, 'hash', role]
  );
  const id = result.rows[0].id;
  const token = jwt.sign({ id, role }, process.env.JWT_SECRET as string, { expiresIn: '1h' });

  return { id, token };
};

const createTicket = (token: string, body: object) => {
  return request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(body);
};

const listTickets = (token: string, query = '') => {
  return request(app).get(`/api/tickets${query}`).set('Authorization', `Bearer ${token}`);
};

describe('POST /api/tickets', () => {
  it('crea un ticket abierto y sin agente', async () => {
    const ana = await createUser('Ana', 'client');

    const response = await createTicket(ana.token, { ...ticket, title: '  No puedo entrar  ' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: 1,
      title: 'No puedo entrar',
      description: ticket.description,
      status: 'open',
      clientName: 'Ana',
      agentId: null,
      agentName: null,
      createdAt: expect.any(String),
    });
  });

  it('ignora el cliente y el estado recibidos', async () => {
    const ana = await createUser('Ana', 'client');
    const luis = await createUser('Luis', 'client');

    await createTicket(ana.token, { ...ticket, client_id: luis.id, clientId: luis.id, status: 'resolved' });

    const result = await pool.query('SELECT client_id, status FROM tickets');
    expect(result.rows).toEqual([{ client_id: ana.id, status: 'open' }]);
  });

  it.each([
    ['título vacío', { ...ticket, title: '' }],
    ['título de espacios', { ...ticket, title: '   ' }],
    ['título de 121', { ...ticket, title: 'a'.repeat(121) }],
    ['título numérico', { ...ticket, title: 5 }],
    ['descripción vacía', { ...ticket, description: '' }],
    ['descripción de 2001', { ...ticket, description: 'a'.repeat(2001) }],
  ])('responde 400 con %s', async (_case, body) => {
    const ana = await createUser('Ana', 'client');

    const response = await createTicket(ana.token, body);

    expect(response.status).toBe(400);
  });

  it('responde 400 sin body', async () => {
    const ana = await createUser('Ana', 'client');

    const response = await request(app).post('/api/tickets').set('Authorization', `Bearer ${ana.token}`);

    expect(response.status).toBe(400);
  });

  it('acepta un título de 120 y una descripción de 2000', async () => {
    const ana = await createUser('Ana', 'client');

    const response = await createTicket(ana.token, { title: 'a'.repeat(120), description: 'a'.repeat(2000) });

    expect(response.status).toBe(201);
  });

  it('responde 403 a un agente', async () => {
    const marta = await createUser('Marta', 'agent');

    const response = await createTicket(marta.token, ticket);

    expect(response.status).toBe(403);
  });

  it('responde 401 sin token', async () => {
    const response = await request(app).post('/api/tickets').send(ticket);

    expect(response.status).toBe(401);
  });
});

describe('GET /api/tickets', () => {
  it('responde 401 sin token', async () => {
    const response = await request(app).get('/api/tickets');

    expect(response.status).toBe(401);
  });

  it('un cliente ve los suyos y un agente todos, el más reciente primero', async () => {
    const ana = await createUser('Ana', 'client');
    const luis = await createUser('Luis', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, { ...ticket, title: 'De Ana' });
    await createTicket(luis.token, { ...ticket, title: 'De Luis' });

    const forAna = await listTickets(ana.token);
    const forMarta = await listTickets(marta.token);

    expect(forAna.status).toBe(200);
    expect(forAna.body.tickets).toMatchObject([{ title: 'De Ana' }]);
    expect(forAna.body.tickets).toHaveLength(1);
    expect(forMarta.body.tickets).toMatchObject([{ title: 'De Luis' }, { title: 'De Ana' }]);
    expect(forMarta.body.tickets).toHaveLength(2);
  });

  it('filtra por estado sin enseñar tickets ajenos', async () => {
    const ana = await createUser('Ana', 'client');
    const luis = await createUser('Luis', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, { ...ticket, title: 'De Ana' });
    await createTicket(luis.token, { ...ticket, title: 'De Luis' });
    await createTicket(ana.token, { ...ticket, title: 'Resuelto' });
    await pool.query("UPDATE tickets SET status = 'resolved' WHERE title = $1", ['Resuelto']);

    const forMarta = await listTickets(marta.token, '?status=open');
    const forAna = await listTickets(ana.token, '?status=open');

    expect(forMarta.body.tickets).toMatchObject([{ title: 'De Luis' }, { title: 'De Ana' }]);
    expect(forMarta.body.tickets).toHaveLength(2);
    expect(forAna.body.tickets).toMatchObject([{ title: 'De Ana' }]);
    expect(forAna.body.tickets).toHaveLength(1);
  });

  it.each(['?status=otro', '?status=open&status=resolved'])('responde 400 con %s', async (query) => {
    const marta = await createUser('Marta', 'agent');

    const response = await listTickets(marta.token, query);

    expect(response.status).toBe(400);
  });

  it('no devuelve el email de ningún usuario', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);
    await pool.query('UPDATE tickets SET agent_id = $1', [marta.id]);

    const response = await listTickets(marta.token);

    expect(response.body.tickets).toHaveLength(1);
    expect(response.text).not.toContain('@test.com');
  });

  it('muestra el agente asignado', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);
    await pool.query('UPDATE tickets SET agent_id = $1', [marta.id]);

    const response = await listTickets(ana.token);

    expect(response.body.tickets).toMatchObject([{ clientName: 'Ana', agentId: marta.id, agentName: 'Marta' }]);
  });

  // Se crean en una sola consulta: comparten fecha y el orden lo decide el id
  const insertTickets = async (clientId: number, amount: number) => {
    await pool.query(
      `INSERT INTO tickets (title, description, client_id)
      SELECT 'Ticket ' || number, 'Texto', $1 FROM generate_series(1, $2::integer) AS number`,
      [clientId, amount]
    );
  };

  const getTitles = (tickets: { title: string }[]) => {
    return tickets.map((item) => item.title);
  };

  it('reparte 13 tickets en páginas de 12 sin repetir y en orden', async () => {
    const ana = await createUser('Ana', 'client');
    await insertTickets(ana.id, 13);

    const first = await listTickets(ana.token);
    const second = await listTickets(ana.token, '?page=2');

    const expected = [];
    for (let number = 13; number >= 1; number--) {
      expected.push(`Ticket ${number}`);
    }

    expect(first.body).toMatchObject({ total: 13, page: 1, totalPages: 2 });
    expect(second.body).toMatchObject({ total: 13, page: 2, totalPages: 2 });
    expect(getTitles(first.body.tickets)).toEqual(expected.slice(0, 12));
    expect(getTitles(second.body.tickets)).toEqual(expected.slice(12));
  });

  it('combina el filtro de estado con la página', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await insertTickets(ana.id, 15);
    await pool.query("UPDATE tickets SET status = 'resolved' WHERE id IN (14, 15)");

    const response = await listTickets(marta.token, '?status=open&page=2');

    expect(response.body).toMatchObject({ total: 13, page: 2, totalPages: 2 });
    expect(getTitles(response.body.tickets)).toEqual(['Ticket 1']);
  });

  it('un cliente no cuenta los tickets ajenos', async () => {
    const ana = await createUser('Ana', 'client');
    const luis = await createUser('Luis', 'client');
    await insertTickets(ana.id, 2);
    await insertTickets(luis.id, 13);

    const response = await listTickets(ana.token);

    expect(response.body).toMatchObject({ total: 2, page: 1, totalPages: 1 });
    expect(response.body.tickets).toHaveLength(2);
  });

  it('sin tickets devuelve una página vacía', async () => {
    const ana = await createUser('Ana', 'client');

    const response = await listTickets(ana.token);

    expect(response.body).toEqual({ tickets: [], total: 0, page: 1, totalPages: 1 });
  });

  it('devuelve la última página si se pide una más alta', async () => {
    const ana = await createUser('Ana', 'client');
    await insertTickets(ana.id, 13);

    const response = await listTickets(ana.token, '?page=999999');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ total: 13, page: 2, totalPages: 2 });
    expect(getTitles(response.body.tickets)).toEqual(['Ticket 1']);
  });

  it.each(['abc', '0', '-1', '1.5', '', '1000000', '1&page=2'])('responde 400 con ?page=%s', async (page) => {
    const marta = await createUser('Marta', 'agent');

    const response = await listTickets(marta.token, `?page=${page}`);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Página no válida' });
  });
});
