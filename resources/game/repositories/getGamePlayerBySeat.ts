import 'server-only';

import { and, eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { gamePlayers } from '../../../db/schema';
import type { GamePlayerRow } from './getGamePlayers';

export async function getGamePlayerBySeatRepository(gameId: number, seat: number, executor: DbExecutor = db): Promise<GamePlayerRow | null> {
  const [gamePlayer] = await executor
    .select()
    .from(gamePlayers)
    .where(and(eq(gamePlayers.game_id, gameId), eq(gamePlayers.seat, seat)));

  return gamePlayer ?? null;
}
