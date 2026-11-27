import 'server-only';

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { rooms } from '../../../db/schema';

export async function roomCodeExistsRepository(roomCode: string): Promise<boolean> {
  const existing = await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.code, roomCode)).limit(1);

  return existing.length > 0;
}
