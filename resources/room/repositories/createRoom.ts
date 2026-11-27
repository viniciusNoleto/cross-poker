import 'server-only';

import { db } from '../../../db/client';
import { rooms, roomPlayers, roomPlayerPublicColumns } from '../../../db/schema';
import { ERoomStatus } from '../enums/ERoomStatus';

// Cria a Sala (esperando) com quem a criou sentado no assento 0 como anfitrião.
export function createRoomRepository({ code, hostName, sessionToken }: { code: string; hostName: string; sessionToken: string }) {
  return db.transaction(async (tx) => {
    const now = new Date();

    const [room] = await tx.insert(rooms).values({
      code,
      status: ERoomStatus.WAITING,
      created_at: now,
    }).returning();

    const [host] = await tx.insert(roomPlayers).values({
      room_id: room.id,
      name: hostName,
      seat: 0,
      session_token: sessionToken,
      is_host: true,
      connected_at: now,
      created_at: now,
    }).returning(roomPlayerPublicColumns);

    return { room, host };
  });
}
