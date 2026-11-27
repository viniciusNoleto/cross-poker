// Métricas de desempenho e erros do servidor, gravadas no próprio Postgres do jogo (o Grafana lê de
// lá — sem Prometheus nem banco extra). Iniciado uma vez por processo em `instrumentation.ts`.
//
// - Requisições: `node:diagnostics_channel` (`http.server.request.start` / `http.server.response.finish`)
//   mede TODA requisição HTTP que o servidor do Next atende, sem precisar embrulhar cada Route Handler.
//   Estáticos (`/_next/*`, arquivos com extensão) e streams SSE (`/stream`, cuja "duração" é o tempo
//   de conexão) ficam de fora. A rota é normalizada (`/api/games/12/meld` → `/api/games/[gameId]/meld`).
// - Erros: `reportError` (catch das rotas, rotinas), `onRequestError` do Next e exceções não tratadas.
// - Runtime do app: a cada `RUNTIME_SAMPLE_INTERVAL_MS`, atraso do event loop, streams SSE abertos e o
//   pool do Postgres. CPU e memória são da máquina e ficam de fora (veja no monitor do servidor).
//
// Nada é gravado na hora da requisição: tudo vai para um buffer em memória, descarregado em lote a cada
// `FLUSH_INTERVAL_MS` (com teto, para não crescer se o banco cair). Linhas mais velhas que
// `RETENTION_DAYS` são apagadas de hora em hora. A escrita no banco fica em
// `resources/observability/repositories/` — aqui só a coleta, o buffer e o agendamento.
import diagnosticsChannel from 'node:diagnostics_channel';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { dbPoolStats } from '../db/client';
import { localSubscriberCount } from './realtimeHub';
import { createRequestMetricsRepository, type RequestMetricRow } from '../resources/observability/repositories/createRequestMetrics';
import { createAppErrorsRepository, type AppErrorRow } from '../resources/observability/repositories/createAppErrors';
import { createRuntimeMetricRepository } from '../resources/observability/repositories/createRuntimeMetric';
import { deleteObservabilityBeforeRepository } from '../resources/observability/repositories/deleteObservabilityBefore';

const FLUSH_INTERVAL_MS = 10_000;
const RUNTIME_SAMPLE_INTERVAL_MS = 15_000;
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;
const RETENTION_DAYS = 14;
const MAX_BUFFERED = 5_000;
const MAX_TEXT = 4_000;

type RequestRow = RequestMetricRow;
type ErrorRow = AppErrorRow;

export type ErrorSource = 'route' | 'render' | 'action' | 'proxy' | 'sweeper' | 'process';

type ObservabilityState = {
  requests: RequestRow[];
  errors: ErrorRow[];
  started: boolean;
  flushing: boolean;
};

const globalForObservability = globalThis as typeof globalThis & { __crossPokerObservability?: ObservabilityState };

const state: ObservabilityState = globalForObservability.__crossPokerObservability
  ?? (globalForObservability.__crossPokerObservability = { requests: [], errors: [], started: false, flushing: false });

const ROOT_SEGMENTS = new Set(['api', 'rooms', 'games']);

/**
 * Rota normalizada para agrupar as métricas, ou `null` para não medir (estáticos, SSE).
 * Caminhos fora das áreas do app viram `(outras)`, para varreduras de bots não criarem uma rota por URL.
 */
export function normalizeRoute(url: string): string | null {
  const path = url.split('?')[0].split('#')[0] || '/';

  if (path.startsWith('/_next/') || /\.[a-z0-9]+$/i.test(path)) return null;

  const segments = path.split('/').filter(Boolean);

  if (segments.at(-1) === 'stream') return null;

  if (segments.length === 0) return '/';

  if (!ROOT_SEGMENTS.has(segments[0]) || segments.length > 5) return '(outras)';

  const normalized = segments.map((segment, index) => {
    const previous = segments[index - 1];

    if (previous === 'rooms') return '[code]';
    if (previous === 'games') return '[gameId]';

    return segment;
  });

  return `/${normalized.join('/')}`.slice(0, 160);
}

function push<T>(buffer: T[], row: T) {
  if (buffer.length >= MAX_BUFFERED) buffer.shift();

  buffer.push(row);
}

export function recordRequest(row: Omit<RequestRow, 'id' | 'created_at'>) {
  push(state.requests, { ...row, created_at: new Date() });
}

function truncate(value: string | null | undefined): string | null {
  if (!value) return null;

  return value.length > MAX_TEXT ? value.slice(0, MAX_TEXT) : value;
}

/** Registra um erro do servidor (e mantém o `console.error` de sempre). */
export function reportError(error: unknown, context: { source: ErrorSource; route?: string | null; method?: string | null; digest?: string | null }) {
  console.error(error);

  const err = error instanceof Error ? error : new Error(String(error));

  push(state.errors, {
    source: context.source,
    route: context.route ? context.route.slice(0, 160) : null,
    method: context.method ?? null,
    message: truncate(err.message) ?? '(sem mensagem)',
    digest: context.digest ?? (err as Error & { digest?: string }).digest ?? null,
    stack: truncate(err.stack),
    created_at: new Date(),
  });
}

/** Grava o que está no buffer. Exportado para os testes e para o encerramento do processo. */
export async function flushObservability() {
  if (state.flushing) return;

  state.flushing = true;

  const requests = state.requests.splice(0);
  const errors = state.errors.splice(0);

  try {
    await createRequestMetricsRepository(requests);
    await createAppErrorsRepository(errors);
  } catch (error) {
    // Não chama reportError: se o banco caiu, só empilharia mais linhas que também falhariam.
    console.error('[observability] falha ao gravar métricas:', error instanceof Error ? error.message : error);
  } finally {
    state.flushing = false;
  }
}

export async function pruneObservability(now = Date.now()) {
  const threshold = new Date(now - RETENTION_DAYS * 24 * 60 * 60 * 1000);

  await deleteObservabilityBeforeRepository(threshold);
}

function watchHttpRequests() {
  const startedAt = new WeakMap<ServerResponse, number>();

  diagnosticsChannel.subscribe('http.server.request.start', (message) => {
    const { response } = message as { response: ServerResponse };

    startedAt.set(response, performance.now());
  });

  diagnosticsChannel.subscribe('http.server.response.finish', (message) => {
    const { request, response } = message as { request: IncomingMessage; response: ServerResponse };
    const start = startedAt.get(response);

    if (start === undefined) return;

    startedAt.delete(response);

    const route = normalizeRoute(request.url ?? '/');

    if (!route) return;

    recordRequest({
      method: (request.method ?? 'GET').slice(0, 10),
      route,
      status: response.statusCode,
      duration_ms: performance.now() - start,
    });
  });
}

function startRuntimeSampler() {
  const loopDelay = monitorEventLoopDelay({ resolution: 20 });
  const instance = os.hostname().slice(0, 64);
  loopDelay.enable();

  async function sample() {
    const pool = dbPoolStats();
    const row = {
      instance,
      // O histograma é em nanossegundos.
      event_loop_lag_mean_ms: Number.isFinite(loopDelay.mean) ? loopDelay.mean / 1e6 : 0,
      event_loop_lag_p99_ms: loopDelay.percentile(99) / 1e6,
      sse_connections: localSubscriberCount(),
      db_pool_total: pool.total,
      db_pool_idle: pool.idle,
      db_pool_waiting: pool.waiting,
      created_at: new Date(),
    };

    loopDelay.reset();

    try {
      await createRuntimeMetricRepository(row);
    } catch (error) {
      console.error('[observability] falha ao gravar amostra do processo:', error instanceof Error ? error.message : error);
    }
  }

  setInterval(sample, RUNTIME_SAMPLE_INTERVAL_MS).unref();
}

export function startObservability() {
  if (state.started) return;

  state.started = true;

  watchHttpRequests();
  startRuntimeSampler();

  // `uncaughtExceptionMonitor` só observa: não muda o comportamento padrão (o processo ainda cai).
  process.on('uncaughtExceptionMonitor', (error) => {
    reportError(error, { source: 'process' });
  });

  setInterval(flushObservability, FLUSH_INTERVAL_MS).unref();

  setInterval(() => {
    pruneObservability().catch((error) => console.error('[observability] falha ao podar métricas:', error));
  }, PRUNE_INTERVAL_MS).unref();
}
