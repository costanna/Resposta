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

const PAGE_SIZE = 12;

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

  if (res.locals.user.role !== 'agent') {
    clientId = res.locals.user.id;
  }

  if (status !== undefined) {
    statusFilter = status;
  }

  const where = `
    WHERE ($1::integer IS NULL OR t.client_id = $1)
      AND ($2::text IS NULL OR t.status = $2)
  `;

  const countResult = await pool.query(`SELECT COUNT(*)::integer AS total FROM tickets t ${where}`, [
    clientId,
    statusFilter,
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
    LIMIT $3 OFFSET $4`,
    [clientId, statusFilter, PAGE_SIZE, offset]
  );

  res.status(200).json({ tickets: result.rows, total, page, totalPages });
};
