import 'server-only';

import { trace } from '@opentelemetry/api';
import { publish } from './realtimeHub';
import { closeExpiredRooms } from './roomExpiry';
import { reportError } from './observability';
import { gameMetrics } from './gameMetrics';
import { log } from './telemetry';
import { getStaleGamesRepository } from '../resources/game/repositories/getStaleGames';
import { finishStaleGameRepository } from '../resources/game/repositories/finishStaleGame';

const INACTIVITY_LIMIT_MS = 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

export async function closeStaleGames(): Promise<number> {
  const threshold = new Date(Date.now() - INACTIVITY_LIMIT_MS);

  const staleGames = await getStaleGamesRepository(threshold);

  for (const game of staleGames) {
    const finished = await finishStaleGameRepository(game.id, threshold);

    if (finished) gameMetrics.gameFinished({ gameId: game.id, ...finished });

    publish(`game:${game.id}`);
  }

  return staleGames.length;
}

const globalForSweeper = globalThis as typeof globalThis & { __crossPokerStaleSweeper?: ReturnType<typeof setInterval> };

export function startStaleGameSweeper() {
  if (globalForSweeper.__crossPokerStaleSweeper) return;

  // Cada passada é um trace próprio (as consultas ao banco ficam penduradas nele).
  function sweep() {
    return trace.getTracer('cross-poker').startActiveSpan('sweeper.run', async (span) => {
      const startedAt = Date.now();

      try {
        const closed = await closeStaleGames();

        span.setAttribute('sweeper.games_closed', closed);

        if (closed > 0) log('info', 'Partidas encerradas por inatividade', { 'sweeper.games_closed': closed });
      } catch (error) {
        reportError(error, { source: 'sweeper', route: 'closeStaleGames' });
      }

      try {
        const closed = await closeExpiredRooms();

        span.setAttribute('sweeper.rooms_closed', closed);

        if (closed > 0) log('info', 'Salas excluídas por tempo de espera', { 'sweeper.rooms_closed': closed });
      } catch (error) {
        reportError(error, { source: 'sweeper', route: 'closeExpiredRooms' });
      }

      gameMetrics.sweeperRan(Date.now() - startedAt);
      span.end();
    });
  }

  globalForSweeper.__crossPokerStaleSweeper = setInterval(sweep, SWEEP_INTERVAL_MS);
  sweep();
}
