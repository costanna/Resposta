import { Request, Response, NextFunction } from 'express';
import { pool } from '../db';

// Sin el email: el agente de prueba es público y ve todos los tickets
const SELECT_TICKETS = `
  SELECT
    t.id,
    t.title,
    t.description,
    t.status,
    client.name AS "clientName",
    t.agent_id AS "agentId",
    agent.name AS "agentName",
    t.created_at AS "createdAt"
  FROM tickets t
  JOIN users client ON client.id = t.client_id
  LEFT JOIN users agent ON agent.id = t.agent_id
`;

// Sin el email, igual que en SELECT_TICKETS
const SELECT_REPLIES = `
  SELECT
    r.id,
    author.name AS "authorName",
    author.role AS "authorRole",
    r.text,
    r.created_at AS "createdAt"
  FROM replies r
  JOIN users author ON author.id = r.author_id
`;

const PAGE_SIZE = 12;

// Devuelve null si el ticket no existe o si un cliente pide uno que no es suyo
const findTicket = async (id: string, user: { id: number; role: string }) => {
  const onlyDigits = /^\d+$/.test(id);

  // 2147483647 es el máximo de INTEGER: con un número mayor PostgreSQL daría error
  if (!onlyDigits || Number(id) > 2147483647) {
    return null;
  }

  // null significa que no se filtra por cliente
  let clientId = null;

  if (user.role !== 'agent') {
    clientId = user.id;
  }

  const result = await pool.query(
    `${SELECT_TICKETS}
    WHERE t.id = $1
      AND ($2::integer IS NULL OR t.client_id = $2)`,
    [id, clientId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0];
};

export const createTicket = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.body) {
      res.status(400).json({ error: 'Faltan datos' });
      return;
    }

    const { title, description } = req.body;

    if (typeof title !== 'string' || typeof description !== 'string') {
      res.status(400).json({ error: 'Faltan datos' });
      return;
    }

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();

    if (cleanTitle === '' || cleanTitle.length > 120) {
      res.status(400).json({ error: 'Título no válido' });
      return;
    }

    if (cleanDescription === '' || cleanDescription.length > 2000) {
      res.status(400).json({ error: 'Descripción no válida' });
      return;
    }

    const clientId = res.locals.user.id;

    const insertResult = await pool.query(
      'INSERT INTO tickets (title, description, client_id) VALUES ($1, $2, $3) RETURNING id',
      [cleanTitle, cleanDescription, clientId]
    );
    const ticketId = insertResult.rows[0].id;

    const result = await pool.query(`${SELECT_TICKETS} WHERE t.id = $1`, [ticketId]);

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
};

// Cuenta todos los tickets, sin tener en cuenta el filtro ni la búsqueda
const countByStatus = async () => {
  const result = await pool.query('SELECT status, COUNT(*)::integer AS total FROM tickets GROUP BY status');
  const counts = { open: 0, in_progress: 0, resolved: 0 };

  for (const row of result.rows) {
    counts[row.status as keyof typeof counts] = row.total;
  }

  return counts;
};

export const listTickets = async (req: Request, res: Response) => {
  const status = req.query.status;

  if (status !== undefined && status !== 'open' && status !== 'in_progress' && status !== 'resolved') {
    res.status(400).json({ error: 'Estado no válido' });
    return;
  }

  let page = 1;
  const pageParam = req.query.page;

  if (pageParam !== undefined) {
    if (typeof pageParam !== 'string' || !/^[1-9]\d{0,5}$/.test(pageParam)) {
      res.status(400).json({ error: 'Página no válida' });
      return;
    }

    page = Number(pageParam);
  }

  // null significa que no se filtra por ese campo
  let clientId = null;
  let statusFilter = null;
  let searchFilter = null;
  const searchParam = req.query.search;

  if (searchParam !== undefined) {
    if (typeof searchParam !== 'string' || searchParam.trim().length > 120) {
      res.status(400).json({ error: 'Búsqueda no válida' });
      return;
    }

    const cleanSearch = searchParam.trim();

    if (cleanSearch !== '') {
      searchFilter = cleanSearch;
    }
  }

  if (res.locals.user.role !== 'agent') {
    clientId = res.locals.user.id;
  }

  if (status !== undefined) {
    statusFilter = status;
  }

  const where = `
    WHERE ($1::integer IS NULL OR t.client_id = $1)
      AND ($2::text IS NULL OR t.status = $2)
      AND ($3::text IS NULL OR strpos(lower(t.title), lower($3)) > 0)
  `;

  const countResult = await pool.query(`SELECT COUNT(*)::integer AS total FROM tickets t ${where}`, [
    clientId,
    statusFilter,
    searchFilter,
  ]);
  const total = countResult.rows[0].total;

  let totalPages = Math.ceil(total / PAGE_SIZE);

  if (totalPages === 0) {
    totalPages = 1;
  }

  // El número puede venir de una dirección guardada y que ahora haya menos páginas
  if (page > totalPages) {
    page = totalPages;
  }

  const offset = (page - 1) * PAGE_SIZE;

  const result = await pool.query(
    `${SELECT_TICKETS}
    ${where}
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT $4 OFFSET $5`,
    [clientId, statusFilter, searchFilter, PAGE_SIZE, offset]
  );

  let counts = null;

  if (res.locals.user.role === 'agent') {
    counts = await countByStatus();
  }

  res.status(200).json({ tickets: result.rows, total, page, totalPages, counts });
};

export const getTicket = async (req: Request, res: Response) => {
  const ticket = await findTicket(req.params.id as string, res.locals.user);

  if (ticket === null) {
    res.status(404).json({ error: 'Ticket no encontrado' });
    return;
  }

  const result = await pool.query(
    `${SELECT_REPLIES}
    WHERE r.ticket_id = $1
    ORDER BY r.created_at ASC, r.id ASC`,
    [ticket.id]
  );

  res.status(200).json({ ...ticket, replies: result.rows });
};

export const createReply = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user;
    const ticket = await findTicket(req.params.id as string, user);

    if (ticket === null) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    if (user.role === 'agent' && ticket.agentId !== user.id) {
      res.status(403).json({ error: 'No tienes permiso' });
      return;
    }

    if (ticket.status === 'resolved') {
      res.status(409).json({ error: 'El ticket está resuelto' });
      return;
    }

    if (!req.body) {
      res.status(400).json({ error: 'Faltan datos' });
      return;
    }

    const { text } = req.body;

    if (typeof text !== 'string') {
      res.status(400).json({ error: 'Faltan datos' });
      return;
    }

    const cleanText = text.trim();

    if (cleanText === '' || cleanText.length > 2000) {
      res.status(400).json({ error: 'Respuesta no válida' });
      return;
    }

    const insertResult = await pool.query(
      'INSERT INTO replies (ticket_id, author_id, text) VALUES ($1, $2, $3) RETURNING id',
      [ticket.id, user.id, cleanText]
    );
    const replyId = insertResult.rows[0].id;

    const result = await pool.query(`${SELECT_REPLIES} WHERE r.id = $1`, [replyId]);

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
};

export const assignTicket = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user;
    const ticket = await findTicket(req.params.id as string, user);

    if (ticket === null) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    // La condición agent_id IS NULL impide que dos agentes a la vez se queden el mismo ticket
    const updateResult = await pool.query(
      "UPDATE tickets SET agent_id = $1, status = 'in_progress' WHERE id = $2 AND agent_id IS NULL",
      [user.id, ticket.id]
    );

    if (updateResult.rowCount === 0) {
      res.status(409).json({ error: 'El ticket ya está asignado' });
      return;
    }

    const updatedTicket = await findTicket(req.params.id as string, user);

    res.status(200).json(updatedTicket);
  } catch (error) {
    next(error);
  }
};

export const updateStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user;
    const ticket = await findTicket(req.params.id as string, user);

    if (ticket === null) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    if (ticket.agentId !== user.id) {
      res.status(403).json({ error: 'No tienes permiso' });
      return;
    }

    if (!req.body) {
      res.status(400).json({ error: 'Faltan datos' });
      return;
    }

    const { status } = req.body;

    if (status !== 'in_progress' && status !== 'resolved') {
      res.status(400).json({ error: 'Estado no válido' });
      return;
    }

    await pool.query('UPDATE tickets SET status = $1 WHERE id = $2', [status, ticket.id]);

    const updatedTicket = await findTicket(req.params.id as string, user);

    res.status(200).json(updatedTicket);
  } catch (error) {
    next(error);
  }
};
