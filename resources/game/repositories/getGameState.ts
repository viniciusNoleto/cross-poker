import 'server-only';

import { getCurrentGamePlayerRepository } from './getCurrentGamePlayer';
import { getGamePlayersRepository } from './getGamePlayers';
import { getLastGameActionRepository, type GameActionRow } from './getLastGameAction';
import { getRoomPlayersRepository } from '../../room/repositories/getRoomPlayers';
import { cardById } from '../models/Card';
import { teamForSeat } from '../models/Team';
import type { IGameState, IPublicPendingSwap, IPublicLastAction } from '../models/GameState';
import type { IPendingSwap } from '../models/Swap';
import { EActionType } from '../enums/EActionType';
import { EGameStatus } from '../enums/EGameStatus';

/**
 * Snapshot da Partida personalizado para quem faz a requisição (cookie da Sala), ou `null` se ela
 * não existe. Fonte única de `GET /api/games/[gameId]` e da page da mesa (que hidrata o cache do
 * TanStack Query com isto). Nunca inclui a mão de outro jogador; `you` é null para quem não joga.
 */
export async function getGameStateRepository(gameId: number): Promise<IGameState | null> {
  const { game, room, roomPlayer, gamePlayer } = await getCurrentGamePlayerRepository(gameId);

  if (!game || !room) return null;

  const [roomPlayersList, gamePlayersList, lastActionRow] = await Promise.all([
    getRoomPlayersRepository(room.id),
    getGamePlayersRepository(gameId),
    getLastGameActionRepository(gameId),
  ]);

  const players = gamePlayersList.map((gp) => {
    const rp = roomPlayersList.find((p) => p.seat === gp.seat);

    return {
      seat: gp.seat,
      name: rp?.name ?? '—',
      team: teamForSeat(gp.seat),
      is_host: rp?.is_host ?? false,
      hand_count: (gp.hand as string[]).length,
      melds_remaining: gp.melds_remaining,
      discards_remaining: gp.discards_remaining,
      score: gp.score,
    };
  });

  const pendingSwapRow = game.pending_swap as IPendingSwap | null;

  const pendingSwap: IPublicPendingSwap | null = pendingSwapRow ? {
    initiator_seat: pendingSwapRow.initiator_seat,
    partner_seat: pendingSwapRow.partner_seat,
    quantity: pendingSwapRow.quantity,
    initiator_ready: pendingSwapRow.initiator_cards !== null,
    partner_ready: pendingSwapRow.partner_cards !== null,
  } : null;

  const you: IGameState['you'] = gamePlayer && roomPlayer ? {
    seat: gamePlayer.seat,
    hand: (gamePlayer.hand as string[]).map(cardById),
    melds_remaining: gamePlayer.melds_remaining,
    discards_remaining: gamePlayer.discards_remaining,
    is_your_turn: game.status === EGameStatus.PLAYING && game.current_seat === gamePlayer.seat,
    needs_to_choose_swap: !!pendingSwapRow && (
      (pendingSwapRow.initiator_seat === gamePlayer.seat && pendingSwapRow.initiator_cards === null)
      || (pendingSwapRow.partner_seat === gamePlayer.seat && pendingSwapRow.partner_cards === null)
    ),
  } : null;

  return {
    game_id: game.id,
    status: game.status as IGameState['status'],
    current_seat: game.current_seat,
    winning_team: game.winning_team as IGameState['winning_team'],
    finish_reason: game.finish_reason as IGameState['finish_reason'],
    finished_at: game.finished_at ? game.finished_at.toISOString() : null,
    deck_count: (game.deck as string[]).length,
    discard_count: (game.discard as string[]).length,
    meld_pile: (game.meld_pile as string[]).map(cardById),
    players,
    pending_swap: pendingSwap,
    last_action: lastActionRow ? publicLastAction(lastActionRow, gamePlayer?.seat ?? null) : null,
    you,
  };
}

// Redação de privacidade da última ação (game-concept.md, "Feed de última ação"): cartas compradas
// e descartadas só aparecem para o próprio autor; os demais veem só a contagem.
function publicLastAction(row: GameActionRow, viewerSeat: number | null): IPublicLastAction {
  const payload = row.payload as Record<string, any>;
  const isAuthor = viewerSeat !== null && viewerSeat === row.seat;

  const lastAction: IPublicLastAction = {
    id: row.id,
    seat: row.seat,
    type: row.type as `${EActionType}`,
    created_at: row.created_at ? row.created_at.toISOString() : null,
  };

  if (row.type === EActionType.MELD) {
    const meldedCards: string[] = payload.melded_cards ?? [];
    const scoringCards: string[] = payload.scoring_cards ?? [];
    const drawnCards: string[] = payload.drawn_cards ?? [];

    lastAction.melded_cards = meldedCards.map(cardById);
    lastAction.combo = payload.combo;
    lastAction.scoring_cards = scoringCards.map(cardById);
    lastAction.chips = payload.chips;
    lastAction.multiplier = payload.multiplier;
    lastAction.points = payload.points;
    lastAction.draw_source = payload.draw_source;
    lastAction.drawn_count = drawnCards.length;

    if (isAuthor) lastAction.drawn_cards = drawnCards.map(cardById);
  } else if (row.type === EActionType.DISCARD) {
    const discardedCards: string[] = payload.discarded_cards ?? [];
    const drawnCards: string[] = payload.drawn_cards ?? [];

    lastAction.discarded_count = discardedCards.length;
    lastAction.draw_source = payload.draw_source;
    lastAction.drawn_count = drawnCards.length;

    if (isAuthor) {
      lastAction.discarded_cards = discardedCards.map(cardById);
      lastAction.drawn_cards = drawnCards.map(cardById);
    }
  } else if (row.type === EActionType.SWAP) {
    lastAction.partner_seat = payload.partner_seat;
    lastAction.swap_quantity = payload.quantity;
  }

  return lastAction;
}
