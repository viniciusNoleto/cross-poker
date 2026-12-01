// Cliente Postgres compartilhado. Só os repositories (`resources/{módulo}/repositories/`) importam
// este arquivo — rotas, pages e libs nunca falam com o banco direto. Também é carregado a partir do
// `instrumentation.ts` (rotina de inatividade), onde a guarda `server-only` vale igual. As métricas do
// pool vêm da instrumentação OTel do `pg` (instrumentation.node.ts).
// O pool fica em `globalThis`, para todo grafo de módulos (instrumentation, Route Handlers, HMR do
// dev) reaproveitar as mesmas conexões.
import 'server-only';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

type Database = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as typeof globalThis & { __crossPokerDb?: Database };

function createDatabase(): Database {
  const pool = new Pool({
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB,
  });

  return drizzle(pool, { schema });
}

// Transação aberta por `db.transaction(async (tx) => ...)`.
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

// Onde um repository executa: o banco direto ou uma transação já aberta por quem o chamou.
export type DbExecutor = Database | Transaction;

export const db: Database = globalForDb.__crossPokerDb ?? (globalForDb.__crossPokerDb = createDatabase());
