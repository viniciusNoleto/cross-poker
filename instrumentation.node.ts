import { startNodeSdk } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';

const METRIC_EXPORT_INTERVAL_MS = 15_000;

const globalForTelemetry = globalThis as typeof globalThis & { __crossPokerTelemetry?: { shutdown: () => Promise<void> } };

export function startTelemetry() {
  if (!process.env.OTEL_EXPORTER_OTLP_ENDPOINT || globalForTelemetry.__crossPokerTelemetry) return;

  const sdk = startNodeSdk({
    resourceAttributes: {
      'service.name': process.env.OTEL_SERVICE_NAME || 'cross-poker',
      'service.namespace': 'cross-poker',
      'deployment.environment.name': process.env.APP_ENV || 'local',
    },
    spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })],
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(),
        exportIntervalMillis: METRIC_EXPORT_INTERVAL_MS,
      }),
    ],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })],
    instrumentations: [
      // Consultas fora de uma requisição (ex.: a rotina de inatividade) só viram span se houver um pai
      // — a rotina abre o próprio span (`libs/staleGames.ts`).
      new PgInstrumentation({ requireParentSpan: true }),
      new IORedisInstrumentation({
        requireParentSpan: true,
        dbStatementSerializer: (command) => command,
      }),
      new RuntimeNodeInstrumentation(),
    ],
  });

  globalForTelemetry.__crossPokerTelemetry = sdk;

  // Descarrega o que ainda está nos buffers antes de o container parar.
  process.once('SIGTERM', () => {
    sdk.shutdown().catch(() => {});
  });
}
