// Shared "end the Partida" write — used by the action repositories (Jogada/Descarte, Troca) and by
// the inactivity sweeper. No `server-only` guard: the sweeper runs from `instrumentation.ts`.
import 'server-only';

import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { games, rooms } from '../../../db/schema';
import { winningTeam } from '../models/Turn';
import { EGameStatus } from '../enums/EGameStatus';
import { ERoomStatus } from '../../room/enums/ERoomStatus';
import type { EFinishReason } from '../enums/EFinishReason';

// What the callers get back when an action ended the Partida (metrics/logs: libs/gameMetrics.ts).
export type FinishedGameSummary = {
  reason: `${EFinishReason}`;
  players: Array<{ seat: number; score: number }>;
  startedAt: Date | null;
};

export async function finishGameRepository({ gameId, roomId, players, reason }: {
  gameId: number;
  roomId: number;
  players: Array<{ seat: number; score: number }>;
  reason: `${EFinishReason}`;
}, executor: DbExecutor = db) {
  const now = new Date();

  await executor.update(games)
    .set({
      status: EGameStatus.FINISHED,
      winning_team: winningTeam(players),
      finish_reason: reason,
      pending_swap: null,
      finished_at: now,
      last_action_at: now,
    })
    .where(eq(games.id, gameId));

  await executor.update(rooms)
    .set({ status: ERoomStatus.FINISHED })
    .where(eq(rooms.id, roomId));
}
