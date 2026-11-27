import 'server-only';

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { games } from '../../../db/schema';
import type { IPendingSwap } from '../models/Swap';

// Fase 1 da Troca: grava a Troca pendente (ninguém escolheu cartas ainda).
export async function startSwapRepository(gameId: number, pendingSwap: IPendingSwap) {
  await db.update(games)
    .set({ pending_swap: pendingSwap, last_action_at: new Date() })
    .where(eq(games.id, gameId));
}
