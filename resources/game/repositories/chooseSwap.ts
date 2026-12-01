import 'server-only';

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { gameActions, gamePlayers, games } from '../../../db/schema';
import { finishGameRepository, type FinishedGameSummary } from './finishGame';
import { lockGameRepository } from './lockGame';
import { getGamePlayerBySeatRepository } from './getGamePlayerBySeat';
import { getGamePlayersRepository } from './getGamePlayers';
import { EActionType } from '../enums/EActionType';
import { gameEndReason, nextSeatWithAction } from '../models/Turn';
import type { IPendingSwap } from '../models/Swap';

export type ChooseSwapOutcome =
  | { kind: 'no-swap' }
  | { kind: 'not-participant' }
  | { kind: 'already-chosen' }
  | { kind: 'waiting-for-partner' }
  // `finished`: the Troca ended the Partida (summary for the metrics), else null.
  | { kind: 'completed'; finished: FinishedGameSummary | null; previousActionAt: Date | null };

// Fase 2 da Troca: grava as cartas escolhidas por um dos parceiros e, quando os dois já escolheram,
// resolve a Troca (troca as cartas, consome 1 Descarte de cada, grava a ação e fecha o turno).
//
// The write needs to be atomic: both partners may submit almost at the same time.
// `SELECT ... FOR UPDATE` on the `games` row serializes the two requests — the second one only
// reads `pending_swap` with the first one's choice already applied, after it commits, which avoids
// losing one side's choice (lost update) and guarantees the resolution runs exactly once.
export function chooseSwapRepository({ gameId, seat, cards }: { gameId: number; seat: number; cards: string[] }): Promise<ChooseSwapOutcome> {
  return db.transaction(async (tx): Promise<ChooseSwapOutcome> => {
    const freshGame = await lockGameRepository(tx, gameId);
    const freshPending = (freshGame?.pending_swap ?? null) as IPendingSwap | null;

    if (!freshGame || !freshPending) return { kind: 'no-swap' };

    const isInitiator = freshPending.initiator_seat === seat;
    const isPartner = freshPending.partner_seat === seat;

    if (!isInitiator && !isPartner) return { kind: 'not-participant' };

    const alreadyChosen = isInitiator ? freshPending.initiator_cards !== null : freshPending.partner_cards !== null;

    if (alreadyChosen) return { kind: 'already-chosen' };

    const updated: IPendingSwap = {
      ...freshPending,
      initiator_cards: isInitiator ? cards : freshPending.initiator_cards,
      partner_cards: isPartner ? cards : freshPending.partner_cards,
    };

    const bothChose = updated.initiator_cards !== null && updated.partner_cards !== null;

    if (!bothChose) {
      await tx.update(games).set({ pending_swap: updated, last_action_at: new Date() }).where(eq(games.id, gameId));

      return { kind: 'waiting-for-partner' };
    }

    const initiatorPlayer = (await getGamePlayerBySeatRepository(gameId, updated.initiator_seat, tx))!;
    const partnerPlayer = (await getGamePlayerBySeatRepository(gameId, updated.partner_seat, tx))!;

    const initiatorCards = updated.initiator_cards as string[];
    const partnerCards = updated.partner_cards as string[];

    const newInitiatorHand = [...(initiatorPlayer.hand as string[]).filter((cardId) => !initiatorCards.includes(cardId)), ...partnerCards];
    const newPartnerHand = [...(partnerPlayer.hand as string[]).filter((cardId) => !partnerCards.includes(cardId)), ...initiatorCards];

    const newInitiatorDiscards = initiatorPlayer.discards_remaining - 1;
    const newPartnerDiscards = partnerPlayer.discards_remaining - 1;

    await tx.update(gamePlayers).set({ hand: newInitiatorHand, discards_remaining: newInitiatorDiscards }).where(eq(gamePlayers.id, initiatorPlayer.id));
    await tx.update(gamePlayers).set({ hand: newPartnerHand, discards_remaining: newPartnerDiscards }).where(eq(gamePlayers.id, partnerPlayer.id));

    const allPlayers = await getGamePlayersRepository(gameId, tx);

    const updatedPlayers = allPlayers.map((player) => {
      if (player.id === initiatorPlayer.id) return { ...player, discards_remaining: newInitiatorDiscards };
      if (player.id === partnerPlayer.id) return { ...player, discards_remaining: newPartnerDiscards };

      return player;
    });

    const now = new Date();

    // Never store the swapped cards' ids — the `game_actions` history is read by all players
    // (animations), including opponents (game-concept.md).
    await tx.insert(gameActions).values({
      game_id: gameId,
      seat: updated.initiator_seat,
      type: EActionType.SWAP,
      payload: { partner_seat: updated.partner_seat, quantity: updated.quantity },
      created_at: now,
    });

    const endReason = gameEndReason(updatedPlayers);
    const previousActionAt = freshGame.last_action_at ?? freshGame.created_at;

    if (endReason) {
      await finishGameRepository({ gameId, roomId: freshGame.room_id, players: updatedPlayers, reason: endReason }, tx);

      return { kind: 'completed', finished: { reason: endReason, players: updatedPlayers, startedAt: freshGame.created_at }, previousActionAt };
    } else {
      await tx.update(games).set({
        pending_swap: null,
        last_action_at: now,
        current_seat: nextSeatWithAction(freshGame.current_seat, updatedPlayers) ?? freshGame.current_seat,
      }).where(eq(games.id, gameId));
    }

    return { kind: 'completed', finished: null, previousActionAt };
  });
}
