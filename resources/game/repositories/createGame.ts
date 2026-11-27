import 'server-only';

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { games, gamePlayers, rooms } from '../../../db/schema';
import { EGameStatus } from '../enums/EGameStatus';
import { ERoomStatus } from '../../room/enums/ERoomStatus';

// Grava a Partida já distribuída (Monte, mãos e primeiro assento decididos por quem chama), os
// `game_players` com os contadores iniciais e passa a Sala para `playing` — tudo numa transação.
export function createGameRepository({ roomId, deck, hands, currentSeat, initialMelds, initialDiscards }: {
  roomId: number;
  deck: string[];
  // Mão de cada assento (índice = assento).
  hands: string[][];
  currentSeat: number;
  initialMelds: number;
  initialDiscards: number;
}) {
  return db.transaction(async (tx) => {
    const now = new Date();

    const [game] = await tx.insert(games).values({
      room_id: roomId,
      status: EGameStatus.PLAYING,
      current_seat: currentSeat,
      deck,
      discard: [],
      meld_pile: [],
      last_action_at: now,
      created_at: now,
    }).returning();

    await tx.insert(gamePlayers).values(
      hands.map((hand, seat) => ({
        game_id: game.id,
        seat,
        hand,
        melds_remaining: initialMelds,
        discards_remaining: initialDiscards,
        score: 0,
      })),
    );

    await tx.update(rooms).set({ status: ERoomStatus.PLAYING }).where(eq(rooms.id, roomId));

    return game;
  });
}
