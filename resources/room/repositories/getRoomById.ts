import 'server-only';

import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { rooms } from '../../../db/schema';
import type { RoomRow } from './getRoomByCode';

export async function getRoomByIdRepository(roomId: number, executor: DbExecutor = db): Promise<RoomRow | null> {
  const [room] = await executor.select().from(rooms).where(eq(rooms.id, roomId));

  return room ?? null;
}
