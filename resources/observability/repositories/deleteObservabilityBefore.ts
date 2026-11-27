import 'server-only';

import { lt } from 'drizzle-orm';
import { db } from '../../../db/client';
import { appErrors, requestMetrics, runtimeMetrics } from '../../../db/schema';

// Retenção: apaga métricas e erros gravados antes de `threshold`.
export async function deleteObservabilityBeforeRepository(threshold: Date) {
  await db.delete(requestMetrics).where(lt(requestMetrics.created_at, threshold));
  await db.delete(appErrors).where(lt(appErrors.created_at, threshold));
  await db.delete(runtimeMetrics).where(lt(runtimeMetrics.created_at, threshold));
}
