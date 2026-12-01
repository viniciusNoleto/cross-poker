import 'server-only';

import { publish } from '@/libs/realtimeHub';
import { checkRoomExpiry } from '@/libs/roomExpiry';
import { isRoomExpired } from '@/resources/room/models/RoomExpiry';
import { ERoomStatus } from '@/resources/room/enums/ERoomStatus';
import { buildDeck, shuffle } from '@/resources/game/models/Deck';
import { getRoomByCodeRepository } from '@/resources/room/repositories/getRoomByCode';
import { getRoomPlayersRepository } from '@/resources/room/repositories/getRoomPlayers';
import { getCurrentRoomPlayerRepository } from '@/resources/room/repositories/getCurrentRoomPlayer';
import { createGameRepository } from '@/resources/game/repositories/createGame';
import { NextResponse } from 'next/server';
import { reportError } from '@/libs/observability';
import { gameMetrics } from '@/libs/gameMetrics';
import { isRateLimited, rateLimitResponse } from '@/libs/rateLimiter';

const TOTAL_PLAYERS = 4;
const INITIAL_HAND_SIZE = 8;
const INITIAL_MELDS = 5;
const INITIAL_DISCARDS = 5;

export async function POST(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const retryAfter = await isRateLimited({ scope: 'POST /api/rooms/[code]/start' });

    if (retryAfter) return rateLimitResponse(retryAfter);

    const { code } = await params;
    const roomCode = code.toUpperCase();

    const room = await getRoomByCodeRepository(roomCode);

    if (!room) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Sala não encontrada.', 'es-mx': 'Sala no encontrada.', 'en-us': 'Room not found.' }, data: null }, { status: 404 });
    }

    const you = await getCurrentRoomPlayerRepository(roomCode, room.id);

    if (!you || !you.is_host) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Apenas o dono da sala pode iniciar a partida.', 'es-mx': 'Solo el anfitrión puede iniciar la partida.', 'en-us': 'Only the host can start the game.' }, data: null }, { status: 403 });
    }

    if (room.status !== ERoomStatus.WAITING) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Esta sala já iniciou a partida.', 'es-mx': 'Esta sala ya inició la partida.', 'en-us': 'This room already started the game.' }, data: null }, { status: 409 });
    }

    if (isRoomExpired(room) && (await checkRoomExpiry(roomCode)).closed) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Esta sala foi encerrada porque a partida não começou a tempo.', 'es-mx': 'Esta sala fue cerrada porque la partida no comenzó a tiempo.', 'en-us': 'This room was closed because the game did not start in time.' }, data: null }, { status: 410 });
    }

    const players = await getRoomPlayersRepository(room.id);

    if (players.length !== TOTAL_PLAYERS) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'A partida só pode começar com 4 jogadores.', 'es-mx': 'La partida solo puede comenzar con 4 jugadores.', 'en-us': 'The game can only start with 4 players.' }, data: null }, { status: 422 });
    }

    const deck = shuffle(buildDeck());
    const hands: string[][] = [[], [], [], []];

    for (let i = 0; i < INITIAL_HAND_SIZE * TOTAL_PLAYERS; i++) {
      hands[i % TOTAL_PLAYERS].push(deck.pop()!.id);
    }

    const game = await createGameRepository({
      roomId: room.id,
      deck: deck.map((card) => card.id),
      hands,
      currentSeat: Math.floor(Math.random() * TOTAL_PLAYERS),
      initialMelds: INITIAL_MELDS,
      initialDiscards: INITIAL_DISCARDS,
    });

    publish(`room:${roomCode}`);

    gameMetrics.gameStarted();

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'Partida iniciada com sucesso.', 'es-mx': 'Partida iniciada con éxito.', 'en-us': 'Game started successfully.' },
      data: { game_id: game.id },
    });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/rooms/[code]/start', method: 'POST' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao iniciar a partida.', 'es-mx': 'Error al iniciar la partida.', 'en-us': 'Error starting the game.' }, data: null }, { status: 500 });
  }
}
