// Acesso compartilhado à API do OpenTelemetry (métricas e logs) para as libs do servidor.
//
// O SDK (exportação OTLP para o Alloy → Prometheus/Loki/Tempo) é iniciado por `instrumentation.node.ts`.
// Sem ele (testes, dev sem a stack), a API devolve implementações vazias e tudo aqui vira no-op.
//
// Os instrumentos são criados na primeira vez em que são usados (`lazy`), nunca na carga do módulo:
// um medidor obtido antes de o SDK registrar o provider global ficaria vazio para sempre.
import 'server-only';

import { logs, metrics, SeverityNumber, type Attributes } from '@opentelemetry/api';

const SCOPE = 'cross-poker';

// Limites dos histogramas de duração, em segundos (os padrões do OTel são pensados em milissegundos).
export const DURATION_BUCKETS_S = [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10];

export function meter() {
  return metrics.getMeter(SCOPE);
}

export function lazy<T>(create: () => T): () => T {
  let value: T | undefined;

  return () => (value ??= create());
}

type LogLevel = 'info' | 'warn' | 'error';

const SEVERITY: Record<LogLevel, SeverityNumber> = {
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
};

/**
 * Só o registro OTel (vai para o Loki, com `trace_id`/`span_id` do span ativo, quando houver).
 * Nunca coloque aqui mão de jogador, ids de carta, cookie ou token.
 */
export function emitLog(level: LogLevel, message: string, attributes: Attributes = {}) {
  logs.getLogger(SCOPE).emit({
    severityNumber: SEVERITY[level],
    severityText: level.toUpperCase(),
    body: message,
    attributes,
  });
}

/** Log estruturado: `emitLog` + a mesma linha no console do container. */
export function log(level: LogLevel, message: string, attributes: Attributes = {}) {
  emitLog(level, message, attributes);

  const line = Object.keys(attributes).length ? `${message} ${JSON.stringify(attributes)}` : message;

  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
