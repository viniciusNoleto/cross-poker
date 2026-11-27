import 'server-only';

import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { rooms } from '../../../db/schema';

export type RoomRow = typeof rooms.$inferSelect;

export async function getRoomByCodeRepository(roomCode: string, executor: DbExecutor = db): Promise<RoomRow | null> {
  const [room] = await executor.select().from(rooms).where(eq(rooms.code, roomCode));

  return room ?? null;
}
