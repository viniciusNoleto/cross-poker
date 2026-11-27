import 'server-only';

import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { roomPlayers, roomPlayerPublicColumns } from '../../../db/schema';

// Jogadores da Sala por assento — só colunas públicas (nunca o `session_token`).
export function getRoomPlayersRepository(roomId: number, executor: DbExecutor = db) {
  return executor
    .select(roomPlayerPublicColumns)
    .from(roomPlayers)
    .where(eq(roomPlayers.room_id, roomId))
    .orderBy(roomPlayers.seat);
}

export type RoomPlayerPublicRow = Awaited<ReturnType<typeof getRoomPlayersRepository>>[number];
