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

describe('GET /api/tickets con búsqueda', () => {
  const createTickets = async (token: string, titles: string[]) => {
    for (const title of titles) {
      await createTicket(token, { ...ticket, title });
    }
  };

  const titlesOf = (response: request.Response) => {
    const titles = [];

    for (const found of response.body.tickets) {
      titles.push(found.title);
    }

    return titles;
  };

  it('busca una parte del asunto sin distinguir mayúsculas', async () => {
    const ana = await createUser('Ana', 'client');
    await createTickets(ana.token, ['Cambiar mi CONTRASEÑA', 'Descargar la factura']);

    const response = await listTickets(ana.token, '?search=contrase%C3%B1a');

    expect(titlesOf(response)).toEqual(['Cambiar mi CONTRASEÑA']);
    expect(response.body.total).toBe(1);
  });

  it('toma el % como un carácter normal', async () => {
    const ana = await createUser('Ana', 'client');
    await createTickets(ana.token, ['Descuento del 50%', 'Otra cosa']);

    const response = await listTickets(ana.token, '?search=%25');

    expect(titlesOf(response)).toEqual(['Descuento del 50%']);
  });

  it('se combina con el estado', async () => {
    const ana = await createUser('Ana', 'client');
    await createTickets(ana.token, ['Factura uno', 'Factura dos']);
    await pool.query("UPDATE tickets SET status = 'resolved' WHERE title = 'Factura uno'");

    const response = await listTickets(ana.token, '?search=factura&status=resolved');

    expect(titlesOf(response)).toEqual(['Factura uno']);
  });

  it('cuenta las páginas solo con los resultados', async () => {
    const ana = await createUser('Ana', 'client');

    for (let i = 1; i <= 13; i++) {
      await createTicket(ana.token, { ...ticket, title: `Factura ${i}` });
    }

    await createTickets(ana.token, ['Otra cosa']);

    const response = await listTickets(ana.token, '?search=factura&page=2');

    expect(response.body.total).toBe(13);
    expect(response.body.totalPages).toBe(2);
    expect(titlesOf(response)).toEqual(['Factura 1']);
  });

  it('un cliente no encuentra tickets de otro', async () => {
    const ana = await createUser('Ana', 'client');
    const luis = await createUser('Luis', 'client');
    await createTickets(luis.token, ['Factura de Luis']);

    const response = await listTickets(ana.token, '?search=factura');

    expect(response.body.tickets).toEqual([]);
  });

  it('una búsqueda en blanco devuelve todo', async () => {
    const ana = await createUser('Ana', 'client');
    await createTickets(ana.token, ['Uno', 'Dos']);

    const response = await listTickets(ana.token, '?search=%20%20');

    expect(response.body.total).toBe(2);
  });

  it.each(['?search=a&search=b', `?search=${'a'.repeat(121)}`])('responde 400 con %s', async (query) => {
    const ana = await createUser('Ana', 'client');

    const response = await listTickets(ana.token, query);

    expect(response.status).toBe(400);
  });
});

describe('GET /api/tickets con contadores', () => {
  it('el agente recibe cuántos hay de cada estado, aunque filtre', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);
    await createTicket(ana.token, ticket);
    await createTicket(ana.token, ticket);
    await pool.query("UPDATE tickets SET status = 'resolved' WHERE id = 1");

    const response = await listTickets(marta.token, '?status=resolved&search=nada');

    expect(response.body.counts).toEqual({ open: 2, in_progress: 0, resolved: 1 });
  });

  it('el cliente no recibe los contadores', async () => {
    const ana = await createUser('Ana', 'client');
    await createTicket(ana.token, ticket);

    const response = await listTickets(ana.token);

    expect(response.body.counts).toBeNull();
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

    expect(response.body).toEqual({ tickets: [], total: 0, page: 1, totalPages: 1, counts: null });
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

const getTicket = (token: string, id: number | string) => {
  return request(app).get(`/api/tickets/${id}`).set('Authorization', `Bearer ${token}`);
};

const createReply = (token: string, id: number | string, body: object) => {
  return request(app).post(`/api/tickets/${id}/replies`).set('Authorization', `Bearer ${token}`).send(body);
};

const countReplies = async () => {
  const result = await pool.query('SELECT id FROM replies');

  return result.rows.length;
};

// Ana es la dueña del ticket 1 y Marta la agente asignada
const createAssignedTicket = async () => {
  const ana = await createUser('Ana', 'client');
  const marta = await createUser('Marta', 'agent');
  await createTicket(ana.token, ticket);
  await pool.query('UPDATE tickets SET agent_id = $1', [marta.id]);

  return { ana, marta };
};

describe('GET /api/tickets/:id', () => {
  it('el cliente ve su ticket con las respuestas en orden', async () => {
    const { ana, marta } = await createAssignedTicket();
    await createReply(ana.token, 1, { text: 'Sigue igual' });
    await createReply(marta.token, 1, { text: 'Lo miro' });

    const response = await getTicket(ana.token, 1);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: 1, title: ticket.title, clientName: 'Ana', agentName: 'Marta' });
    expect(response.body.replies).toEqual([
      { id: 1, authorName: 'Ana', authorRole: 'client', text: 'Sigue igual', createdAt: expect.any(String) },
      { id: 2, authorName: 'Marta', authorRole: 'agent', text: 'Lo miro', createdAt: expect.any(String) },
    ]);
  });

  it('distingue al agente del cliente aunque se llamen igual', async () => {
    const { ana, marta } = await createAssignedTicket();
    // createUser saca el email del nombre, así que el nombre se iguala después
    await pool.query("UPDATE users SET name = 'Ana' WHERE id = $1", [marta.id]);
    await createReply(ana.token, 1, { text: 'Sigue igual' });
    await createReply(marta.token, 1, { text: 'Lo miro' });

    const response = await getTicket(ana.token, 1);

    expect(response.body.replies).toMatchObject([
      { authorName: 'Ana', authorRole: 'client' },
      { authorName: 'Ana', authorRole: 'agent' },
    ]);
  });

  it('devuelve replies vacío si no hay respuestas', async () => {
    const ana = await createUser('Ana', 'client');
    await createTicket(ana.token, ticket);

    const response = await getTicket(ana.token, 1);

    expect(response.body.replies).toEqual([]);
  });

  it('un agente ve un ticket que no tiene asignado', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);

    const response = await getTicket(marta.token, 1);

    expect(response.status).toBe(200);
  });

  // El ticket 1 es de Ana y lo pide Luis
  it.each(['1', '2', 'abc', '1.5', '-1', '99999999999'])('responde 404 a un cliente con el id %s', async (id) => {
    const ana = await createUser('Ana', 'client');
    const luis = await createUser('Luis', 'client');
    await createTicket(ana.token, ticket);

    const response = await getTicket(luis.token, id);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Ticket no encontrado' });
  });

  it('no devuelve el email de ningún usuario', async () => {
    const { ana, marta } = await createAssignedTicket();
    await createReply(marta.token, 1, { text: 'Lo miro' });

    const response = await getTicket(ana.token, 1);

    expect(response.body.replies).toHaveLength(1);
    expect(response.text).not.toContain('@test.com');
  });

  it('responde 401 sin token', async () => {
    const response = await request(app).get('/api/tickets/1');

    expect(response.status).toBe(401);
  });
});

describe('POST /api/tickets/:id/replies', () => {
  it('el cliente responde en su ticket con su propio author_id', async () => {
    const { ana, marta } = await createAssignedTicket();

    const response = await createReply(ana.token, 1, { text: '  Sigue igual  ', author_id: marta.id });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: 1,
      authorName: 'Ana',
      authorRole: 'client',
      text: 'Sigue igual',
      createdAt: expect.any(String),
    });
    const result = await pool.query('SELECT author_id, text FROM replies');
    expect(result.rows).toEqual([{ author_id: ana.id, text: 'Sigue igual' }]);
  });

  it('el agente asignado responde', async () => {
    const { marta } = await createAssignedTicket();

    const response = await createReply(marta.token, 1, { text: 'Lo miro' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ authorName: 'Marta', authorRole: 'agent', text: 'Lo miro' });
  });

  it('responde 404 a un cliente en un ticket ajeno', async () => {
    await createAssignedTicket();
    const luis = await createUser('Luis', 'client');

    const response = await createReply(luis.token, 1, { text: 'Hola' });

    expect(response.status).toBe(404);
    expect(await countReplies()).toBe(0);
  });

  it('responde 403 a un agente que no lo tiene asignado', async () => {
    await createAssignedTicket();
    const pedro = await createUser('Pedro', 'agent');

    const response = await createReply(pedro.token, 1, { text: 'Hola' });

    expect(response.status).toBe(403);
    expect(await countReplies()).toBe(0);
  });

  it('responde 403 a un agente si el ticket no tiene agente', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);

    const response = await createReply(marta.token, 1, { text: 'Hola' });

    expect(response.status).toBe(403);
    expect(await countReplies()).toBe(0);
  });

  it('responde 409 si el ticket está resuelto', async () => {
    const { ana, marta } = await createAssignedTicket();
    await pool.query("UPDATE tickets SET status = 'resolved'");

    const forAna = await createReply(ana.token, 1, { text: 'Hola' });
    const forMarta = await createReply(marta.token, 1, { text: 'Hola' });

    expect(forAna.status).toBe(409);
    expect(forMarta.status).toBe(409);
    expect(await countReplies()).toBe(0);
  });

  it.each([
    ['texto vacío', { text: '' }],
    ['texto de espacios', { text: '   ' }],
    ['texto de 2001', { text: 'a'.repeat(2001) }],
    ['texto numérico', { text: 5 }],
  ])('responde 400 con %s', async (_case, body) => {
    const { ana } = await createAssignedTicket();

    const response = await createReply(ana.token, 1, body);

    expect(response.status).toBe(400);
    expect(await countReplies()).toBe(0);
  });

  it('responde 400 sin body', async () => {
    const { ana } = await createAssignedTicket();

    const response = await request(app).post('/api/tickets/1/replies').set('Authorization', `Bearer ${ana.token}`);

    expect(response.status).toBe(400);
  });

  it('acepta un texto de 2000', async () => {
    const { ana } = await createAssignedTicket();

    const response = await createReply(ana.token, 1, { text: 'a'.repeat(2000) });

    expect(response.status).toBe(201);
  });

  it('responde 401 sin token', async () => {
    const response = await request(app).post('/api/tickets/1/replies').send({ text: 'Hola' });

    expect(response.status).toBe(401);
  });
});

const assignTicket = (token: string, id: number | string) => {
  return request(app).patch(`/api/tickets/${id}/assign`).set('Authorization', `Bearer ${token}`);
};

const updateStatus = (token: string, id: number | string, body: object) => {
  return request(app).patch(`/api/tickets/${id}/status`).set('Authorization', `Bearer ${token}`).send(body);
};

const readTickets = async () => {
  const result = await pool.query('SELECT agent_id, status FROM tickets ORDER BY id');

  return result.rows;
};

describe('PATCH /api/tickets/:id/assign', () => {
  it('el agente se asigna un ticket', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);

    const response = await assignTicket(marta.token, 1);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: 1, status: 'in_progress', agentId: marta.id, agentName: 'Marta' });
    expect(await readTickets()).toEqual([{ agent_id: marta.id, status: 'in_progress' }]);
  });

  it('responde 409 si el ticket ya está asignado', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    const pedro = await createUser('Pedro', 'agent');
    await createTicket(ana.token, ticket);
    await assignTicket(marta.token, 1);

    const forPedro = await assignTicket(pedro.token, 1);
    const forMarta = await assignTicket(marta.token, 1);

    expect(forPedro.status).toBe(409);
    expect(forPedro.body).toEqual({ error: 'El ticket ya está asignado' });
    expect(forMarta.status).toBe(409);
    expect(await readTickets()).toEqual([{ agent_id: marta.id, status: 'in_progress' }]);
  });

  it('si dos agentes lo piden a la vez solo gana uno', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    const pedro = await createUser('Pedro', 'agent');
    await createTicket(ana.token, ticket);

    const [forMarta, forPedro] = await Promise.all([assignTicket(marta.token, 1), assignTicket(pedro.token, 1)]);

    expect([forMarta.status, forPedro.status].sort()).toEqual([200, 409]);
    let winnerId = marta.id;
    if (forPedro.status === 200) {
      winnerId = pedro.id;
    }
    expect(await readTickets()).toEqual([{ agent_id: winnerId, status: 'in_progress' }]);
  });

  it('no cambia otros tickets', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);
    await createTicket(ana.token, ticket);

    await assignTicket(marta.token, 1);

    expect(await readTickets()).toEqual([
      { agent_id: marta.id, status: 'in_progress' },
      { agent_id: null, status: 'open' },
    ]);
  });

  it('responde 403 al cliente dueño', async () => {
    const ana = await createUser('Ana', 'client');
    await createTicket(ana.token, ticket);

    const response = await assignTicket(ana.token, 1);

    expect(response.status).toBe(403);
    expect(await readTickets()).toEqual([{ agent_id: null, status: 'open' }]);
  });

  it('responde 401 sin token', async () => {
    const response = await request(app).patch('/api/tickets/1/assign');

    expect(response.status).toBe(401);
  });

  it.each(['1', 'abc'])('responde 404 con el id %s si no existe', async (id) => {
    const marta = await createUser('Marta', 'agent');

    const response = await assignTicket(marta.token, id);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Ticket no encontrado' });
  });
});

describe('PATCH /api/tickets/:id/status', () => {
  it('el agente asignado lo resuelve y lo reabre', async () => {
    const { marta } = await createAssignedTicket();

    const resolved = await updateStatus(marta.token, 1, { status: 'resolved' });

    expect(resolved.status).toBe(200);
    expect(resolved.body).toMatchObject({ id: 1, status: 'resolved', agentId: marta.id });
    expect(await readTickets()).toEqual([{ agent_id: marta.id, status: 'resolved' }]);

    const reopened = await updateStatus(marta.token, 1, { status: 'in_progress' });

    expect(reopened.status).toBe(200);
    expect(reopened.body).toMatchObject({ id: 1, status: 'in_progress' });
    expect(await readTickets()).toEqual([{ agent_id: marta.id, status: 'in_progress' }]);
  });

  it('responde 403 a otro agente', async () => {
    await createAssignedTicket();
    const pedro = await createUser('Pedro', 'agent');
    const before = await readTickets();

    const response = await updateStatus(pedro.token, 1, { status: 'resolved' });

    expect(response.status).toBe(403);
    expect(await readTickets()).toEqual(before);
  });

  it('responde 403 si el ticket no tiene agente', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);

    const response = await updateStatus(marta.token, 1, { status: 'resolved' });

    expect(response.status).toBe(403);
    expect(await readTickets()).toEqual([{ agent_id: null, status: 'open' }]);
  });

  it.each([
    ['open', { status: 'open' }],
    ['otro', { status: 'otro' }],
    ['un número', { status: 5 }],
  ])('responde 400 con %s', async (_case, body) => {
    const { marta } = await createAssignedTicket();
    const before = await readTickets();

    const response = await updateStatus(marta.token, 1, body);

    expect(response.status).toBe(400);
    expect(await readTickets()).toEqual(before);
  });

  it('responde 400 sin body', async () => {
    const { marta } = await createAssignedTicket();
    const before = await readTickets();

    const response = await request(app).patch('/api/tickets/1/status').set('Authorization', `Bearer ${marta.token}`);

    expect(response.status).toBe(400);
    expect(await readTickets()).toEqual(before);
  });

  it('responde 403 al cliente dueño', async () => {
    const { ana } = await createAssignedTicket();
    const before = await readTickets();

    const response = await updateStatus(ana.token, 1, { status: 'resolved' });

    expect(response.status).toBe(403);
    expect(await readTickets()).toEqual(before);
  });

  it('responde 401 sin token', async () => {
    const response = await request(app).patch('/api/tickets/1/status').send({ status: 'resolved' });

    expect(response.status).toBe(401);
  });

  it.each(['1', 'abc'])('responde 404 con el id %s si no existe', async (id) => {
    const marta = await createUser('Marta', 'agent');

    const response = await updateStatus(marta.token, id, { status: 'resolved' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Ticket no encontrado' });
  });
});

describe('recorrido de un ticket', () => {
  it('se asigna, se resuelve, se reabre y vuelve a admitir respuestas', async () => {
    const ana = await createUser('Ana', 'client');
    const marta = await createUser('Marta', 'agent');
    await createTicket(ana.token, ticket);

    const assigned = await assignTicket(marta.token, 1);
    const resolved = await updateStatus(marta.token, 1, { status: 'resolved' });
    const rejected = await createReply(ana.token, 1, { text: 'Sigue igual' });
    const reopened = await updateStatus(marta.token, 1, { status: 'in_progress' });
    const accepted = await createReply(ana.token, 1, { text: 'Sigue igual' });

    expect(assigned.status).toBe(200);
    expect(resolved.status).toBe(200);
    expect(rejected.status).toBe(409);
    expect(reopened.status).toBe(200);
    expect(accepted.status).toBe(201);
  });
});
