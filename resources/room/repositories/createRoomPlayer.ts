import 'server-only';

import { db } from '../../../db/client';
import { roomPlayers, roomPlayerPublicColumns } from '../../../db/schema';

// Senta um convidado na Sala, no assento já escolhido por quem chama.
export async function createRoomPlayerRepository({ roomId, name, seat, sessionToken }: { roomId: number; name: string; seat: number; sessionToken: string }) {
  const now = new Date();

  const [player] = await db.insert(roomPlayers).values({
    room_id: roomId,
    name,
    seat,
    session_token: sessionToken,
    is_host: false,
    connected_at: now,
    created_at: now,
  }).returning(roomPlayerPublicColumns);

  return player;
}
