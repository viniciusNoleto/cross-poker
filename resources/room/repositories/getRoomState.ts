import 'server-only';

import { getRoomByCodeRepository } from './getRoomByCode';
import { getRoomPlayersRepository } from './getRoomPlayers';
import { getCurrentRoomPlayerRepository } from './getCurrentRoomPlayer';
import { getLatestGameIdByRoomRepository } from '../../game/repositories/getLatestGameIdByRoom';
import { roomTiming } from '../models/RoomExpiry';
import type { IRoomState } from '../models/RoomPlayer';

/**
 * Detalhe da Sala personalizado para quem faz a requisição (cookie da Sala), ou `null` se ela não
 * existe. Fonte única de `GET /api/rooms/[code]` e das pages da sala de espera e do convite (que
 * hidratam o cache do TanStack Query com isto).
 */
export async function getRoomStateRepository(roomCode: string): Promise<IRoomState | null> {
  const room = await getRoomByCodeRepository(roomCode);

  if (!room) return null;

  const [players, you, gameId] = await Promise.all([
    getRoomPlayersRepository(room.id),
    getCurrentRoomPlayerRepository(roomCode, room.id),
    getLatestGameIdByRoomRepository(room.id),
  ]);

  // Datas em ISO, igual ao JSON que a rota devolve.
  return JSON.parse(JSON.stringify({ room, players, you, game_id: gameId, ...roomTiming(room) }));
}
