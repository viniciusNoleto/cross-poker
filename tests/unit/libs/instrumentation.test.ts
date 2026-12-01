import { afterEach, describe, expect, it, vi } from 'vitest';

const startTelemetry = vi.hoisted(() => vi.fn());
const startStaleGameSweeper = vi.hoisted(() => vi.fn());
const startObservability = vi.hoisted(() => vi.fn());
const reportError = vi.hoisted(() => vi.fn());

vi.mock('@/instrumentation.node', () => ({ startTelemetry }));
vi.mock('@/libs/staleGames', () => ({ startStaleGameSweeper }));

vi.mock('@/libs/observability', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/libs/observability')>();

  return { normalizeRoute: actual.normalizeRoute, startObservability, reportError };
});

const { register, onRequestError } = await import('@/instrumentation');

afterEach(() => {
  vi.unstubAllEnvs();
  startTelemetry.mockClear();
  startStaleGameSweeper.mockClear();
  startObservability.mockClear();
  reportError.mockClear();
});

describe('instrumentation.register', () => {
  it('no runtime Node, inicia o SDK do OpenTelemetry (antes de tudo), a rotina de inatividade e as métricas', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');

    await register();

    expect(startTelemetry).toHaveBeenCalledTimes(1);
    expect(startTelemetry.mock.invocationCallOrder[0]).toBeLessThan(startObservability.mock.invocationCallOrder[0]);
    expect(startStaleGameSweeper).toHaveBeenCalledTimes(1);
    expect(startObservability).toHaveBeenCalledTimes(1);
  });

  it('no runtime Edge, não faz nada (sem banco nem pub/sub)', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge');

    await register();

    expect(startTelemetry).not.toHaveBeenCalled();
    expect(startStaleGameSweeper).not.toHaveBeenCalled();
    expect(startObservability).not.toHaveBeenCalled();
  });
});

describe('instrumentation.onRequestError', () => {
  const context = { routerKind: 'App Router', routePath: '/games/[gameId]', routeType: 'render', renderSource: 'server-rendering', revalidateReason: undefined, renderType: 'dynamic' } as const;

  it('registra o erro com a rota normalizada e o digest', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');

    const error = Object.assign(new Error('boom'), { digest: 'abc' });

    await onRequestError(error, { path: '/games/12?x=1', method: 'GET', headers: {} }, context);

    expect(reportError).toHaveBeenCalledWith(error, { source: 'render', route: '/games/[gameId]', method: 'GET', digest: 'abc' });
  });

  it('no runtime Edge, não registra', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge');

    await onRequestError(Object.assign(new Error('boom'), { digest: 'x' }), { path: '/', method: 'GET', headers: {} }, context);

    expect(reportError).not.toHaveBeenCalled();
  });
});
