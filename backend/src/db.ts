import { Pool } from 'pg';

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Sin esto, Node se cierra si PostgreSQL corta una conexión que no se está usando (por ejemplo, cuando Neon se duerme)
pool.on('error', (error) => {
  console.error(error);
});
