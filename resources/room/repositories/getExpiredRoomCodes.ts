import 'server-only';

import { and, eq, lt } from 'drizzle-orm';
import { db } from '../../../db/client';
import { rooms } from '../../../db/schema';
import { ERoomStatus } from '../enums/ERoomStatus';
import { ROOM_WAITING_LIMIT_MS } from '../models/RoomExpiry';

// Códigos das Salas ainda esperando além do prazo (candidatas à exclusão pela rotina periódica).
export async function getExpiredRoomCodesRepository(now = Date.now()): Promise<string[]> {
  const threshold = new Date(now - ROOM_WAITING_LIMIT_MS);

  // Comparação pela coluna do Drizzle (serializa a data em UTC, como a gravação) — não use `sql` cru
  // com `Date` aqui (ver o `it.fails` de fuso em tests/integration/stale-games-and-stream.test.ts).
  const expired = await db
    .select({ code: rooms.code })
    .from(rooms)
    .where(and(eq(rooms.status, ERoomStatus.WAITING), lt(rooms.created_at, threshold)));

  return expired.map((room) => room.code);
}
