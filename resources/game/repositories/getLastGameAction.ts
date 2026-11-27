import 'server-only';

import { desc, eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { gameActions } from '../../../db/schema';

export type GameActionRow = typeof gameActions.$inferSelect;

// Última linha de `game_actions` da Partida — SEM redação de privacidade (o payload traz as cartas
// compradas/descartadas). Quem expõe ao cliente é `getGameStateRepository`, já filtrado.
export async function getLastGameActionRepository(gameId: number): Promise<GameActionRow | null> {
  const [lastAction] = await db
    .select()
    .from(gameActions)
    .where(eq(gameActions.game_id, gameId))
    .orderBy(desc(gameActions.id))
    .limit(1);

  return lastAction ?? null;
}
