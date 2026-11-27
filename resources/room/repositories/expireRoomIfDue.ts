import 'server-only';

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { rooms, roomPlayers } from '../../../db/schema';
import { isRoomExpired, roomExpiresAt } from '../models/RoomExpiry';

export type ExpireRoomResult = {
  // true quando a sala não existe mais (acabou de ser excluída, ou já tinha sido).
  closed: boolean;
  // Quando a sala vence; null se ela não está mais esperando (partida iniciada) ou foi excluída.
  expires_at: Date | null;
  // true só para quem efetivamente excluiu agora (é quem avisa os streams da sala).
  deleted: boolean;
};

/**
 * Checa o prazo da Sala e a exclui (com seus `room_players` — sala esperando ainda não tem `games`)
 * se ele venceu. O `SELECT ... FOR UPDATE` serializa processos diferentes: só o primeiro exclui.
 * Sem cache — o front e a rotina passam por `checkRoomExpiry` (`libs/roomExpiry.ts`).
 */
export function expireRoomIfDueRepository(roomCode: string): Promise<ExpireRoomResult> {
  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.code, roomCode)).for('update');

    if (!room) return { closed: true, expires_at: null, deleted: false };

    if (!isRoomExpired(room)) return { closed: false, expires_at: roomExpiresAt(room), deleted: false };

    await tx.delete(roomPlayers).where(eq(roomPlayers.room_id, room.id));
    await tx.delete(rooms).where(eq(rooms.id, room.id));

    return { closed: true, expires_at: null, deleted: true };
  });
}
