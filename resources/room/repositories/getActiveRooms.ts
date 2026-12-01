import 'server-only';

import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../../db/client';
import { gamePlayers, games, roomPlayerPublicColumns, roomPlayers, rooms } from '../../../db/schema';
import { getAllRoomSessionTokens } from '../../../libs/session';
import { EGameStatus } from '../../game/enums/EGameStatus';
import { scoreByTeam } from '../../game/models/Turn';
import { ERoomStatus } from '../enums/ERoomStatus';
import { isRoomExpired, roomExpiresAt } from '../models/RoomExpiry';
import type { IActiveRoom } from '../models/ActiveRoom';

const SESSION_TOKEN = /^[0-9a-f-]{36}$/i;

/**
 * Salas de quem faz a requisição — identificado pelos cookies de Sala do navegador — que ainda não
 * terminaram: as de espera (fora do prazo de 10 min não entram) e as com Partida em andamento. Mais
 * recentes primeiro. Fonte única de `GET /api/rooms/mine` e da page `/mine`.
 */
export async function getActiveRoomsRepository(): Promise<IActiveRoom[]> {
  const tokens = (await getAllRoomSessionTokens()).filter((token) => SESSION_TOKEN.test(token));

  if (!tokens.length) return [];

  const mine = (await db
    .select({ room: rooms, you: roomPlayerPublicColumns })
    .from(roomPlayers)
    .innerJoin(rooms, eq(rooms.id, roomPlayers.room_id))
    .where(and(
      inArray(roomPlayers.session_token, tokens),
      inArray(rooms.status, [ERoomStatus.WAITING, ERoomStatus.PLAYING]),
    ))
    .orderBy(desc(rooms.created_at), desc(rooms.id)))
    .filter(({ room }) => !isRoomExpired(room));

  if (!mine.length) return [];

  const roomIds = mine.map(({ room }) => room.id);

  const [players, playingGames] = await Promise.all([
    db.select(roomPlayerPublicColumns).from(roomPlayers).where(inArray(roomPlayers.room_id, roomIds)).orderBy(roomPlayers.seat),
    db
      .select({
        id: games.id,
        room_id: games.room_id,
        current_seat: games.current_seat,
        last_action_at: games.last_action_at,
        created_at: games.created_at,
      })
      .from(games)
      .where(and(inArray(games.room_id, roomIds), eq(games.status, EGameStatus.PLAYING)))
      .orderBy(desc(games.id)),
  ]);

  const scores = playingGames.length
    ? await db
      .select({ game_id: gamePlayers.game_id, seat: gamePlayers.seat, score: gamePlayers.score })
      .from(gamePlayers)
      .where(inArray(gamePlayers.game_id, playingGames.map((game) => game.id)))
    : [];

  const activeRooms = mine.flatMap(({ room, you }) => {
    const game = playingGames.find((item) => item.room_id === room.id) ?? null;

    // Sala "jogando" sem Partida em andamento é um estado de passagem — fica de fora.
    if (room.status === ERoomStatus.PLAYING && !game) return [];

    return [{
      room,
      players: players.filter((player) => player.room_id === room.id),
      you,
      game: game && {
        id: game.id,
        current_seat: game.current_seat,
        score_by_team: scoreByTeam(scores.filter((score) => score.game_id === game.id)),
        last_action_at: game.last_action_at,
        created_at: game.created_at,
      },
      expires_at: roomExpiresAt(room)?.toISOString() ?? null,
    }];
  });

  // Datas em ISO, igual ao JSON que a rota devolve.
  return JSON.parse(JSON.stringify(activeRooms));
}
