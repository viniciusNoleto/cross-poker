import 'server-only';

import { db } from '../../../db/client';
import { requestMetrics } from '../../../db/schema';

export type RequestMetricRow = typeof requestMetrics.$inferInsert;

export async function createRequestMetricsRepository(rows: RequestMetricRow[]) {
  if (rows.length) await db.insert(requestMetrics).values(rows);
}
