import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { context, metrics, SpanStatusCode, trace } from '@opentelemetry/api';
import { AggregationTemporality, InMemoryMetricExporter, MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';

// Provider em memória registrado ANTES de os instrumentos serem criados (eles são preguiçosos).
const metricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
const reader = new PeriodicExportingMetricReader({ exporter: metricExporter, exportIntervalMillis: 60_000 });
const meterProvider = new MeterProvider({ readers: [reader] });
const spanExporter = new InMemorySpanExporter();
const tracerProvider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter: spanExporter })] });

metrics.setGlobalMeterProvider(meterProvider);
trace.setGlobalTracerProvider(tracerProvider);
context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());

const { gameMetrics } = await import('@/libs/gameMetrics');
const { reportError } = await import('@/libs/observability');

async function collect() {
  await reader.forceFlush();

  return metricExporter.getMetrics().at(-1)!.scopeMetrics.flatMap((scope) => scope.metrics);
}

beforeAll(() => {
  gameMetrics.gameStarted();
  gameMetrics.actionCompleted({ type: 'meld', previousActionAt: new Date(Date.now() - 12_000) });
  gameMetrics.meldScored({ combo: 'pair', points: 72 });
  gameMetrics.gameFinished({
    gameId: 42,
    reason: 'no_melds',
    players: [{ seat: 0, score: 10 }, { seat: 1, score: 30 }, { seat: 2, score: 10 }, { seat: 3, score: 5 }],
    startedAt: new Date(Date.now() - 600_000),
  });
  gameMetrics.rateLimited('POST /api/games/[gameId]/meld');
});

afterAll(async () => {
  await meterProvider.shutdown();
  await tracerProvider.shutdown();
});

describe('gameMetrics', () => {
  it('conta partidas, ações e encerramentos com atributos de enum', async () => {
    const all = await collect();
    const byName = (name: string) => all.find((metric) => metric.descriptor.name === name)!;

    expect(byName('cross_poker.games.started').dataPoints[0].value).toBe(1);
    expect(byName('cross_poker.actions').dataPoints[0].attributes).toEqual({ 'action.type': 'meld' });

    const finished = byName('cross_poker.games.finished').dataPoints[0];

    // Equipe B (assentos 1 e 3) = 35 contra 20.
    expect(finished.attributes).toEqual({ 'game.finish_reason': 'no_melds', 'game.winner': 'B' });
    expect(byName('cross_poker.game.duration').descriptor.unit).toBe('s');
    expect(byName('cross_poker.meld.points').dataPoints[0].attributes).toEqual({ 'meld.combo': 'pair' });
  });

  it('nenhuma métrica leva id de partida/sala (cardinalidade)', async () => {
    const all = await collect();
    const attributeKeys = all.flatMap((metric) => metric.dataPoints.flatMap((point) => Object.keys(point.attributes)));

    expect(attributeKeys.some((key) => /(^|\.)id$|code|name|seat/.test(key))).toBe(false);
  });
});

describe('reportError', () => {
  it('marca o span ativo como erro, registra a exceção e soma em app.errors', async () => {
    trace.getTracer('test').startActiveSpan('POST /api/games/[gameId]/meld', (span) => {
      reportError(new TypeError('boom'), { source: 'route', route: '/api/games/[gameId]/meld', method: 'POST' });
      span.end();
    });

    const [span] = spanExporter.getFinishedSpans();

    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect(span.events.some((event) => event.name === 'exception')).toBe(true);

    const errors = (await collect()).find((metric) => metric.descriptor.name === 'app.errors')!;

    expect(errors.dataPoints[0].attributes).toEqual({ 'error.source': 'route', 'error.type': 'TypeError', 'http.route': '/api/games/[gameId]/meld' });
  });
});
