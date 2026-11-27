import 'server-only';

import { db } from '../../../db/client';
import { appErrors } from '../../../db/schema';

export type AppErrorRow = typeof appErrors.$inferInsert;

export async function createAppErrorsRepository(rows: AppErrorRow[]) {
  if (rows.length) await db.insert(appErrors).values(rows);
}
