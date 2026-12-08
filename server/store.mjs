import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

export const dataDir = resolve(/* turbopackIgnore: true */ process.env.PRAMAAN_DATA_DIR || '.pramaan-data');
const connectionString = process.env.DATABASE_URL?.trim();

function openDatabase() {
  if (!connectionString) {
    if (process.env.VERCEL_ENV === 'production') throw new Error('PostgreSQL is required in production.');
    mkdirSync(dataDir, { recursive: true });
    const database = new PGlite(resolve(dataDir, 'postgres'));
    return {
      query: (sql, params) => database.query(sql, params),
      transaction: callback => database.transaction(callback),
      close: () => database.close(),
    };
  }

  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 8000, max: 5 });
  pool.on('error', () => console.error('Pramaan lost an idle PostgreSQL connection.'));
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction(callback) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function initializeSchema(tx) {
  await tx.query("SELECT pg_advisory_xact_lock(hashtext('pramaan:schema'))");
  await tx.query(`CREATE TABLE IF NOT EXISTS pramaan_complaints (id text PRIMARY KEY, data jsonb NOT NULL)`);
  await tx.query(`CREATE TABLE IF NOT EXISTS pramaan_voice_receipts (
    interaction_id text PRIMARY KEY, reference text UNIQUE NOT NULL,
    complaint_id text UNIQUE NOT NULL REFERENCES pramaan_complaints(id)
  )`);
  await tx.query(`CREATE TABLE IF NOT EXISTS pramaan_voice_lookup_limits (
    reference text PRIMARY KEY REFERENCES pramaan_voice_receipts(reference),
    resets_at bigint NOT NULL, attempts integer NOT NULL
  )`);
  await tx.query(`CREATE TABLE IF NOT EXISTS pramaan_telegram_receipt_links (
    session_id text PRIMARY KEY, token_hash text UNIQUE NOT NULL,
    reference text NOT NULL REFERENCES pramaan_voice_receipts(reference), expires_at bigint NOT NULL
  )`);
  await tx.query(`CREATE TABLE IF NOT EXISTS pramaan_sessions (
    id text PRIMARY KEY, data jsonb NOT NULL, touched bigint NOT NULL
  )`);
  await tx.query(`CREATE TABLE IF NOT EXISTS pramaan_replies (
    session text NOT NULL, id text NOT NULL, data jsonb NOT NULL, touched bigint NOT NULL,
    PRIMARY KEY (session, id)
  )`);
  await tx.query(`CREATE TABLE IF NOT EXISTS pramaan_migrations (id text PRIMARY KEY)`);

  const sqlitePath = resolve(dataDir, 'complaints.sqlite');
  const migrationId = 'import-sqlite-complaints-v1';
  const migrated = await tx.query('SELECT id FROM pramaan_migrations WHERE id = $1', [migrationId]);
  if (!process.env.VERCEL && existsSync(sqlitePath) && !migrated.rows.length) {
    const { DatabaseSync } = await import('node:sqlite');
    const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
    try {
      for (const { id, data } of sqlite.prepare('SELECT id, data FROM complaints').iterate()) {
        await tx.query('INSERT INTO pramaan_complaints VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, data]);
      }
      await tx.query('INSERT INTO pramaan_migrations VALUES ($1)', [migrationId]);
    } finally {
      sqlite.close();
    }
  }

  const cutoff = Date.now() - 86_400_000;
  await tx.query('DELETE FROM pramaan_sessions WHERE touched < $1', [cutoff]);
  await tx.query('DELETE FROM pramaan_replies WHERE touched < $1', [cutoff]);
}

let ready;
function openStore() {
  if (!ready) {
    const database = openDatabase();
    ready = database.transaction(initializeSchema).then(() => database, async error => {
      await database.close().catch(() => {});
      ready = undefined;
      throw error;
    });
  }
  return ready;
}

export const store = {
  async query(sql, params) { return (await openStore()).query(sql, params); },
  async transaction(callback) { return (await openStore()).transaction(callback); },
  async close() {
    const database = await ready;
    ready = undefined;
    await database?.close();
  },
};
