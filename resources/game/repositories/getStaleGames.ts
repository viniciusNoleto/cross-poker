import 'server-only';

import { and, eq, lt, sql } from 'drizzle-orm';
import { db } from '../../../db/client';
import { games } from '../../../db/schema';
import { EGameStatus } from '../enums/EGameStatus';

// Partidas ainda em jogo cuja última ação (`last_action_at`, ou `created_at` se ninguém jogou) é
// anterior a `threshold` — candidatas ao encerramento por inatividade.
export function getStaleGamesRepository(threshold: Date) {
  return db
    .select({ id: games.id, room_id: games.room_id })
    .from(games)
    .where(and(
      eq(games.status, EGameStatus.PLAYING),
      lt(sql`COALESCE(${games.last_action_at}, ${games.created_at})`, threshold),
    ));
}
