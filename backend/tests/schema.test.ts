import { pool } from '../src/db';

// Código de PostgreSQL cuando no se cumple un CHECK
const CHECK_VIOLATION = '23514';

describe('esquema de la base de datos', () => {
  afterAll(async () => {
    await pool.end();
  });

  it('existen las tablas users, tickets, replies y login_attempts', async () => {
    const result = await pool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
    );
    const tables = result.rows.map((row) => row.table_name);

    expect(tables).toEqual(['login_attempts', 'replies', 'tickets', 'users']);
  });

  it('rechaza un role desconocido', async () => {
    const insert = pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
      ['Test', 'role@test.com', 'hash', 'admin']
    );

    await expect(insert).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('rechaza un status desconocido', async () => {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const userResult = await client.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
        ['Test', 'status@test.com', 'hash']
      );
      const userId = userResult.rows[0].id;

      const insert = client.query(
        'INSERT INTO tickets (title, description, status, client_id) VALUES ($1, $2, $3, $4)',
        ['Título', 'Descripción', 'closed', userId]
      );

      await expect(insert).rejects.toMatchObject({ code: CHECK_VIOLATION });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});
