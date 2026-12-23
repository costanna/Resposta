import { once } from 'node:events';
import { Client } from 'pg';
import { pool } from '../src/db';

describe('conexión con la base de datos', () => {
  it('sigue funcionando si PostgreSQL corta una conexión sin usar', async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await client.connect();
      const pidResult = await pool.query('SELECT pg_backend_pid() AS pid');
      const pid = pidResult.rows[0].pid;

      // Antes de añadir el listener del test: así se comprueba que db.ts tiene el suyo
      expect(pool.listenerCount('error')).toBe(1);
      const poolError = once(pool, 'error');

      await client.query('SELECT pg_terminate_backend($1)', [pid]);
      await poolError;

      const result = await pool.query('SELECT 1 AS uno');

      expect(result.rows[0].uno).toBe(1);
    } finally {
      consoleSpy.mockRestore();
      await client.end();
      await pool.end();
    }
  });
});
