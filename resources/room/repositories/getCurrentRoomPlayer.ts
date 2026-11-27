import 'server-only';

import { and, eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { roomPlayers, roomPlayerPublicColumns } from '../../../db/schema';
import { getRoomSessionToken } from '../../../libs/session';
import type { RoomPlayerPublicRow } from './getRoomPlayers';

// Jogador da Sala dono da requisição atual (cookie `cp_session_{code}`), ou `null`. Nunca confie num
// `player_id`/`seat` vindo do body/query — use isto.
export async function getCurrentRoomPlayerRepository(roomCode: string, roomId: number): Promise<RoomPlayerPublicRow | null> {
  const token = await getRoomSessionToken(roomCode);

  if (!token) return null;

  const [player] = await db
    .select(roomPlayerPublicColumns)
    .from(roomPlayers)
    .where(and(eq(roomPlayers.room_id, roomId), eq(roomPlayers.session_token, token)));

  return player ?? null;
}
