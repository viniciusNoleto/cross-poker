// Inactivity sweeper, started once per server process from `instrumentation.ts`. Every minute it:
// - closes every Partida still being played whose last action (Jogada, Descarte, Troca or Compra —
//   `games.last_action_at`, falling back to `created_at`) is older than 1 hour. The winner is decided
//   by the score at that moment (tie → no winner), with `finish_reason = 'inactivity'`;
// - deletes every Sala still waiting past its 10-minute limit (`closeExpiredRooms`, libs/roomExpiry.ts).
import { publish } from './realtimeHub';
import { closeExpiredRooms } from './roomExpiry';
import { reportError } from './observability';
import { getStaleGamesRepository } from '../resources/game/repositories/getStaleGames';
import { finishStaleGameRepository } from '../resources/game/repositories/finishStaleGame';

const INACTIVITY_LIMIT_MS = 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

export async function closeStaleGames(): Promise<number> {
  const threshold = new Date(Date.now() - INACTIVITY_LIMIT_MS);

  const staleGames = await getStaleGamesRepository(threshold);

  for (const game of staleGames) {
    await finishStaleGameRepository(game.id, threshold);

    publish(`game:${game.id}`);
  }

  return staleGames.length;
}

const globalForSweeper = globalThis as typeof globalThis & { __crossPokerStaleSweeper?: ReturnType<typeof setInterval> };

export function startStaleGameSweeper() {
  if (globalForSweeper.__crossPokerStaleSweeper) return;

  async function sweep() {
    try {
      const closed = await closeStaleGames();

      if (closed > 0) console.log(`[stale-games] ${closed} partida(s) encerrada(s) por inatividade.`);
    } catch (error) {
      reportError(error, { source: 'sweeper', route: 'closeStaleGames' });
    }

    try {
      const closed = await closeExpiredRooms();

      if (closed > 0) console.log(`[stale-rooms] ${closed} sala(s) excluída(s) por tempo de espera.`);
    } catch (error) {
      reportError(error, { source: 'sweeper', route: 'closeExpiredRooms' });
    }
  }

  globalForSweeper.__crossPokerStaleSweeper = setInterval(sweep, SWEEP_INTERVAL_MS);
  sweep();
}
