import 'server-only';

import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../../db/client';
import { roomPlayers, rooms } from '../../../db/schema';
import { getAllRoomSessionTokens } from '../../../libs/session';
import { ERoomStatus } from '../enums/ERoomStatus';
import { isRoomExpired } from '../models/RoomExpiry';
import type { RoomRow } from './getRoomByCode';

// Sala em espera (no prazo) criada por quem faz a requisição — o anfitrião, identificado pelos cookies
// de Sala do navegador. Se houver mais de uma, a mais recente. `null` se não houver.
export async function getHostedWaitingRoomRepository(): Promise<RoomRow | null> {
  const tokens = (await getAllRoomSessionTokens()).filter((token) => /^[0-9a-f-]{36}$/i.test(token));

  if (!tokens.length) return null;

  const hostedRooms = await db
    .select({ room: rooms })
    .from(roomPlayers)
    .innerJoin(rooms, eq(rooms.id, roomPlayers.room_id))
    .where(and(
      inArray(roomPlayers.session_token, tokens),
      eq(roomPlayers.is_host, true),
      eq(rooms.status, ERoomStatus.WAITING),
    ))
    .orderBy(desc(rooms.created_at), desc(rooms.id));

  return hostedRooms.find(({ room }) => !isRoomExpired(room))?.room ?? null;
}
