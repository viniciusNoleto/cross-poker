import 'server-only';

import { desc, eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { games } from '../../../db/schema';

// Id da Partida mais recente da Sala (null se ela ainda não começou).
export async function getLatestGameIdByRoomRepository(roomId: number): Promise<number | null> {
  const [latestGame] = await db
    .select({ id: games.id })
    .from(games)
    .where(eq(games.room_id, roomId))
    .orderBy(desc(games.id))
    .limit(1);

  return latestGame?.id ?? null;
}
