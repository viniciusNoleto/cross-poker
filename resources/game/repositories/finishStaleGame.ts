import 'server-only';

import { db } from '../../../db/client';
import { finishGameRepository, type FinishedGameSummary } from './finishGame';
import { getGamePlayersRepository } from './getGamePlayers';
import { lockGameRepository } from './lockGame';
import { EGameStatus } from '../enums/EGameStatus';
import { EFinishReason } from '../enums/EFinishReason';

// Encerra a Partida por inatividade (placar do momento, empate = sem vencedor). Reconfere sob lock:
// alguém pode ter jogado entre a busca das inativas e agora. Devolve o resumo do encerramento (para as
// métricas) ou `null` se ela não estava mais parada.
export function finishStaleGameRepository(gameId: number, threshold: Date): Promise<FinishedGameSummary | null> {
  return db.transaction(async (tx): Promise<FinishedGameSummary | null> => {
    const fresh = await lockGameRepository(tx, gameId);
    const lastActivity = fresh?.last_action_at ?? fresh?.created_at;

    if (!fresh || fresh.status !== EGameStatus.PLAYING || (lastActivity && lastActivity >= threshold)) return null;

    const players = await getGamePlayersRepository(gameId, tx);

    await finishGameRepository({ gameId, roomId: fresh.room_id, players, reason: EFinishReason.INACTIVITY }, tx);

    return { reason: EFinishReason.INACTIVITY, players, startedAt: fresh.created_at };
  });
}
