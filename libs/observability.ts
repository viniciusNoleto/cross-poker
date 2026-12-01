// Observabilidade do servidor via OpenTelemetry (stack LGTM: Alloy → Prometheus, Loki e Tempo,
// visualizados no Grafana). Nada aqui grava no Postgres do jogo. Iniciado uma vez por processo em
// `instrumentation.ts`; o SDK que exporta tudo fica em `instrumentation.node.ts`.
//
// - Requisições: `node:diagnostics_channel` (`http.server.request.start` / `http.server.response.finish`)
//   mede TODA requisição HTTP que o servidor do Next atende, sem embrulhar cada Route Handler, e
//   alimenta o histograma `http.server.request.duration`. Estáticos (`/_next/*`, arquivos com extensão)
//   e streams SSE (`/stream`, cuja "duração" é o tempo de conexão) ficam de fora. A rota é normalizada
//   (`/api/games/12/meld` → `/api/games/[gameId]/meld`) para não explodir a cardinalidade.
// - Erros: `reportError` (catch das rotas, rotinas), `onRequestError` do Next e exceções não tratadas.
//   Cada erro marca o span ativo (o trace fica guardado pela amostragem do Alloy), soma em
//   `app.errors` e vira um log de erro no Loki com a stack.
// - Tempo real: streams SSE abertos e canais ativos por tipo (sala/partida), lidos da memória.
//   Atraso do event loop, heap e GC vêm da instrumentação `runtime-node`; o pool do Postgres, da `pg`.
import 'server-only';

import diagnosticsChannel from 'node:diagnostics_channel';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { performance } from 'node:perf_hooks';
import { SpanStatusCode, trace } from '@opentelemetry/api';
import { DURATION_BUCKETS_S, emitLog, lazy, meter } from './telemetry';
import { localChannelStats } from './realtimeHub';
import { gameMetrics } from './gameMetrics';

export type ErrorSource = 'route' | 'render' | 'action' | 'proxy' | 'sweeper' | 'process';

const MAX_TEXT = 4_000;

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

const requestDuration = lazy(() => meter().createHistogram('http.server.request.duration', {
  description: 'Duração das requisições HTTP atendidas pelo Next (sem estáticos nem streams SSE).',
  unit: 's',
  advice: { explicitBucketBoundaries: DURATION_BUCKETS_S },
}));

const errorCount = lazy(() => meter().createCounter('app.errors', {
  description: 'Exceções registradas no servidor (rotas, render, rotinas, processo).',
}));

function truncate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;

  return value.length > MAX_TEXT ? value.slice(0, MAX_TEXT) : value;
}

/** Registra um erro do servidor: console, span ativo, métrica `app.errors` e log de erro no Loki (com a stack). */
export function reportError(error: unknown, context: { source: ErrorSource; route?: string | null; method?: string | null; digest?: string | null }) {
  const err = error instanceof Error ? error : new Error(String(error));
  const route = context.route ? context.route.slice(0, 160) : undefined;
  const digest = context.digest ?? (err as Error & { digest?: string }).digest ?? undefined;

  console.error(error);

  const span = trace.getActiveSpan();

  span?.recordException(err);
  span?.setStatus({ code: SpanStatusCode.ERROR, message: truncate(err.message) });

  errorCount().add(1, {
    'error.source': context.source,
    'error.type': err.name,
    ...(route ? { 'http.route': route } : {}),
  });

  emitLog('error', truncate(err.message) ?? '(sem mensagem)', {
    'error.source': context.source,
    'exception.type': err.name,
    ...(truncate(err.stack) ? { 'exception.stacktrace': truncate(err.stack) } : {}),
    ...(route ? { 'http.route': route } : {}),
    ...(context.method ? { 'http.request.method': context.method } : {}),
    ...(digest ? { 'next.digest': digest } : {}),
  });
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

    requestDuration().record((performance.now() - start) / 1000, {
      'http.request.method': (request.method ?? 'GET').slice(0, 10),
      'http.route': route,
      'http.response.status_code': response.statusCode,
    });
  });
}

function watchRealtime() {
  const sseConnections = meter().createObservableGauge('realtime.sse.connections', {
    description: 'Streams SSE abertos neste processo (um por jogador conectado a uma sala ou partida).',
  });

  const activeChannels = meter().createObservableGauge('realtime.channels.active', {
    description: 'Canais com ao menos um stream aberto neste processo — salas e partidas sendo vistas agora.',
  });

  sseConnections.addCallback((result) => {
    result.observe(localChannelStats().listeners);
  });

  activeChannels.addCallback((result) => {
    const { channelsByType } = localChannelStats();

    Object.entries(channelsByType).forEach(([type, count]) => result.observe(count, { 'channel.type': type }));
  });
}

const globalForObservability = globalThis as typeof globalThis & { __crossPokerObservabilityStarted?: boolean };

export function startObservability() {
  if (globalForObservability.__crossPokerObservabilityStarted) return;

  globalForObservability.__crossPokerObservabilityStarted = true;

  watchHttpRequests();
  watchRealtime();
  gameMetrics.prime();

  // `uncaughtExceptionMonitor` só observa: não muda o comportamento padrão (o processo ainda cai).
  process.on('uncaughtExceptionMonitor', (error) => {
    reportError(error, { source: 'process' });
  });
}
