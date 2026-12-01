import type { Instrumentation } from 'next';

// Runs once when the Next.js server starts. Only the Node.js runtime has the DB pool and the
// in-memory pub/sub, so the OpenTelemetry SDK (instrumentation.node.ts), the sweeper (stale games +
// expired waiting rooms, libs/staleGames.ts) and the performance/error metrics
// (libs/observability.ts) are started there. The SDK goes first: `pg`/`ioredis` must be loaded only
// after its hooks are in place.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const { startTelemetry } = await import('./instrumentation.node');

  startTelemetry();

  const { startObservability } = await import('./libs/observability');
  const { startStaleGameSweeper } = await import('./libs/staleGames');

  startObservability();
  startStaleGameSweeper();
}

// Errors the Next.js server captured itself (render, Route Handler without its own catch, action, proxy).
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const { normalizeRoute, reportError } = await import('./libs/observability');
  const err = error as Error & { digest?: string };

  reportError(err, {
    source: context.routeType,
    route: normalizeRoute(request.path) ?? context.routePath,
    method: request.method,
    digest: err.digest,
  });
};
