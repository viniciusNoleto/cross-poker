import 'server-only';

import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { games } from '../../../db/schema';

export type GameRow = typeof games.$inferSelect;

export async function getGameByIdRepository(gameId: number, executor: DbExecutor = db): Promise<GameRow | null> {
  const [game] = await executor.select().from(games).where(eq(games.id, gameId));

  return game ?? null;
}
