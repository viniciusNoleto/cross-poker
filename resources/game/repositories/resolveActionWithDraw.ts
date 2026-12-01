import 'server-only';

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { gameActions, gamePlayers, games } from '../../../db/schema';
import { finishGameRepository, type FinishedGameSummary } from './finishGame';
import { getGamePlayersRepository, type GamePlayerRow } from './getGamePlayers';
import type { GameRow } from './getGameById';
import { EActionType } from '../enums/EActionType';
import type { EDrawSource } from '../enums/EDrawSource';
import { drawCards } from '../models/Draw';
import { gameEndReason, nextSeatWithAction } from '../models/Turn';

// Resolves a Jogada/Descarte in ONE step (see game-concept.md, "Compra junto com a ação"):
// draws from the chosen source, only then stacks the action's cards on their pile (Bolo for a
// Jogada, Descarte for a Descarte — so the player never draws back what they just played),
// updates the player, writes the `game_actions` row (the feed every client animates from, all
// at the same time) and closes the turn (finish or next seat). Runs inside a transaction.
// The draw source must already be validated (`drawSourceError`, models/Draw.ts).
// Returns the end-of-game summary when this action finished the Partida (else `null`).
export async function resolveActionWithDrawRepository({ game, gamePlayer, actionType, cards, source, playerChanges, details }: {
  game: GameRow;
  gamePlayer: GamePlayerRow;
  actionType: EActionType.MELD | EActionType.DISCARD;
  // Ids of the cards played/discarded (already validated as being in the hand).
  cards: string[];
  source: `${EDrawSource}`;
  // Extra player fields decided by the action (counter decrement, score).
  playerChanges: Partial<Pick<GamePlayerRow, 'melds_remaining' | 'discards_remaining' | 'score'>>;
  // Action-specific `game_actions` payload (e.g. combo/points for a Jogada).
  details: Record<string, unknown>;
}): Promise<FinishedGameSummary | null> {
  const { drawnCards, newDeck, newDiscard, newMeldPile } = drawCards({
    deck: game.deck as string[],
    discard: game.discard as string[],
    meldPile: game.meld_pile as string[],
    quantity: cards.length,
    source,
  });

  const finalMeldPile = actionType === EActionType.MELD ? [...newMeldPile, ...cards] : newMeldPile;
  const finalDiscard = actionType === EActionType.DISCARD ? [...newDiscard, ...cards] : newDiscard;

  const played = new Set(cards);
  const newHand = [...(gamePlayer.hand as string[]).filter((cardId) => !played.has(cardId)), ...drawnCards];
  const now = new Date();

  return db.transaction(async (tx): Promise<FinishedGameSummary | null> => {
    await tx.update(gamePlayers)
      .set({ ...playerChanges, hand: newHand })
      .where(eq(gamePlayers.id, gamePlayer.id));

    await tx.update(games)
      .set({ deck: newDeck, discard: finalDiscard, meld_pile: finalMeldPile, last_action_at: now })
      .where(eq(games.id, game.id));

    // The action row goes in BEFORE a possible finish, so the last action still shows up in
    // `last_action` (its animation plays before the result screen).
    await tx.insert(gameActions).values({
      game_id: game.id,
      seat: gamePlayer.seat,
      type: actionType,
      payload: { ...details, draw_source: source, drawn_cards: drawnCards },
      created_at: now,
    });

    const allPlayers = await getGamePlayersRepository(game.id, tx);
    const endReason = gameEndReason(allPlayers);

    if (endReason) {
      await finishGameRepository({ gameId: game.id, roomId: game.room_id, players: allPlayers, reason: endReason }, tx);

      return { reason: endReason, players: allPlayers, startedAt: game.created_at };
    }

    const nextSeat = nextSeatWithAction(game.current_seat, allPlayers);

    await tx.update(games)
      .set({ current_seat: nextSeat ?? game.current_seat })
      .where(eq(games.id, game.id));

    return null;
  });
}
