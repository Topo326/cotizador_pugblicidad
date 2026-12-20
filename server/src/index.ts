import { buildApp } from './app.js';
import { DEFAULT_DB_PATH, openDatabase } from './db/database.js';
import { seedDatabase } from './db/seed.js';

const PORT = Number.parseInt(process.env.PORT ?? '3001', 10);
const HOST = process.env.HOST ?? '0.0.0.0';
const DB_PATH = process.env.DATABASE_PATH?.trim() || DEFAULT_DB_PATH;

const db = openDatabase(DB_PATH);
seedDatabase(db);

const app = buildApp(db);

let closing = false;

async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  console.log(`[api] Recibida señal ${signal}, cerrando servidor...`);
  try {
    await app.close();
  } finally {
    db.close();
    process.exit(0);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port: PORT, host: HOST });
  console.log(`[api] Agencia Pugblicidad escuchando en http://localhost:${PORT}`);
} catch (err) {
  console.error('[api] Error al iniciar servidor:', err);
  db.close();
  process.exit(1);
}
