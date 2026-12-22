import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';

const createSchema = async () => {
  let connectionString = process.env.DATABASE_URL;
  if (process.argv[2] === 'test') {
    connectionString = process.env.TEST_DATABASE_URL;
  }

  const pool = new Pool({ connectionString });

  try {
    const schemaPath = join(__dirname, '../sql/schema.sql');
    const schema = readFileSync(schemaPath, 'utf8');
    await pool.query(schema);
    console.log('Esquema creado');
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

createSchema();
