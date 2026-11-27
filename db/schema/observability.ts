import { bigserial, index, integer, pgTable, real, serial, text, timestamp, varchar } from 'drizzle-orm/pg-core';

// Tabelas de observabilidade, lidas pelo Grafana (configs/grafana/dashboards/cross-poker.json).
// Escritas em lote por `libs/observability.ts` (nunca na hora da requisição) e podadas pela rotina
// de limpeza (`pruneObservability`, mantém `OBSERVABILITY_RETENTION_DAYS`).

// Uma linha por requisição HTTP concluída (páginas e API; sem estáticos nem streams SSE).
export const requestMetrics = pgTable('request_metrics', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  method: varchar('method', { length: 10 }).notNull(),
  // Rota normalizada (ids/códigos trocados pelo segmento da rota: `/api/games/[gameId]/meld`).
  route: varchar('route', { length: 160 }).notNull(),
  status: integer('status').notNull(),
  duration_ms: real('duration_ms').notNull(),
  created_at: timestamp('created_at').notNull(),
}, (table) => [
  index('request_metrics_created_at_idx').on(table.created_at),
]);

// Erros do servidor: exceções capturadas nas rotas, `onRequestError` do Next, rotinas e o processo.
export const appErrors = pgTable('app_errors', {
  id: serial('id').primaryKey(),
  // `route` | `render` | `action` | `proxy` | `sweeper` | `process`
  source: varchar('source', { length: 20 }).notNull(),
  route: varchar('route', { length: 160 }),
  method: varchar('method', { length: 10 }),
  message: text('message').notNull(),
  digest: varchar('digest', { length: 64 }),
  stack: text('stack'),
  created_at: timestamp('created_at').notNull(),
}, (table) => [
  index('app_errors_created_at_idx').on(table.created_at),
]);

// Amostra periódica (a cada `RUNTIME_SAMPLE_INTERVAL_MS`) do runtime do app em cada instância. Só
// métricas do app — CPU e memória da máquina/processo ficam no monitor do servidor (htop), não aqui.
export const runtimeMetrics = pgTable('runtime_metrics', {
  id: serial('id').primaryKey(),
  instance: varchar('instance', { length: 64 }).notNull(),
  event_loop_lag_mean_ms: real('event_loop_lag_mean_ms').notNull(),
  event_loop_lag_p99_ms: real('event_loop_lag_p99_ms').notNull(),
  sse_connections: integer('sse_connections').notNull(),
  db_pool_total: integer('db_pool_total').notNull(),
  db_pool_idle: integer('db_pool_idle').notNull(),
  db_pool_waiting: integer('db_pool_waiting').notNull(),
  created_at: timestamp('created_at').notNull(),
}, (table) => [
  index('runtime_metrics_created_at_idx').on(table.created_at),
]);
