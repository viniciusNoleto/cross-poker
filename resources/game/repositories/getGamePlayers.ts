import 'server-only';

import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { gamePlayers } from '../../../db/schema';

export type GamePlayerRow = typeof gamePlayers.$inferSelect;

// Os 4 jogadores da Partida, por assento. Inclui a mão: nunca devolva isto direto ao cliente.
export function getGamePlayersRepository(gameId: number, executor: DbExecutor = db): Promise<GamePlayerRow[]> {
  return executor
    .select()
    .from(gamePlayers)
    .where(eq(gamePlayers.game_id, gameId))
    .orderBy(gamePlayers.seat);
}
