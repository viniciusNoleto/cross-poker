import 'server-only';

import { db } from '../../../db/client';
import { runtimeMetrics } from '../../../db/schema';

export type RuntimeMetricRow = typeof runtimeMetrics.$inferInsert;

export async function createRuntimeMetricRepository(row: RuntimeMetricRow) {
  await db.insert(runtimeMetrics).values(row);
}
