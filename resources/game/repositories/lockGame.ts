import 'server-only';

import { eq } from 'drizzle-orm';
import type { Transaction } from '../../../db/client';
import { games } from '../../../db/schema';
import type { GameRow } from './getGameById';

// Relê a Partida com `SELECT ... FOR UPDATE` dentro de uma transação: serializa requisições
// concorrentes sobre a mesma Partida (ex.: os dois parceiros confirmando a Troca juntos).
export async function lockGameRepository(tx: Transaction, gameId: number): Promise<GameRow | null> {
  const [game] = await tx.select().from(games).where(eq(games.id, gameId)).for('update');

  return game ?? null;
}
