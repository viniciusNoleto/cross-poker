import 'server-only';

import { getGameByIdRepository } from './getGameById';
import { getGamePlayerBySeatRepository } from './getGamePlayerBySeat';
import { getRoomByIdRepository } from '../../room/repositories/getRoomById';
import { getCurrentRoomPlayerRepository } from '../../room/repositories/getCurrentRoomPlayer';

// Resolves, from the Sala session cookie, which `game_players` row (if any) corresponds
// to the player making the request for this Partida. Use this in every action route
// (Meld, Discard, Swap) to figure out "who am I" and "is it my turn" — never trust
// a `seat`/`player_id` coming from the request body.
export async function getCurrentGamePlayerRepository(gameId: number) {
  const game = await getGameByIdRepository(gameId);

  if (!game) return { game: null, room: null, roomPlayer: null, gamePlayer: null };

  const room = await getRoomByIdRepository(game.room_id);

  if (!room) return { game, room: null, roomPlayer: null, gamePlayer: null };

  const roomPlayer = await getCurrentRoomPlayerRepository(room.code, room.id);

  if (!roomPlayer) return { game, room, roomPlayer: null, gamePlayer: null };

  const gamePlayer = await getGamePlayerBySeatRepository(gameId, roomPlayer.seat);

  return { game, room, roomPlayer, gamePlayer };
}
