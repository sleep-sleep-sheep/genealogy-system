import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

export const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

export const pool = hasDatabaseUrl
  ? new Pool({
      connectionString: process.env.DATABASE_URL
    })
  : null;

if (pool) {
  pool.on('error', (error) => {
    console.warn('PostgreSQL idle connection error:', error.message);
  });
}

export async function testConnection() {
  if (!pool) return false;
  try {
    await pool.query('select 1');
    return true;
  } catch (error) {
    console.warn('PostgreSQL unavailable:', error.message);
    return false;
  }
}

export async function query(text, params = []) {
  if (!pool) throw new Error('PostgreSQL 未配置。');
  const result = await pool.query(text, params);
  return result.rows;
}
