import 'server-only';

import { setRoomSessionCookie } from '@/libs/session';
import { publish } from '@/libs/realtimeHub';
import { checkRoomExpiry } from '@/libs/roomExpiry';
import { isRoomExpired, roomTiming } from '@/resources/room/models/RoomExpiry';
import { ERoomStatus } from '@/resources/room/enums/ERoomStatus';
import { getRoomByCodeRepository } from '@/resources/room/repositories/getRoomByCode';
import { getRoomPlayersRepository } from '@/resources/room/repositories/getRoomPlayers';
import { getCurrentRoomPlayerRepository } from '@/resources/room/repositories/getCurrentRoomPlayer';
import { createRoomPlayerRepository } from '@/resources/room/repositories/createRoomPlayer';
import { NextResponse } from 'next/server';
import { reportError } from '@/libs/observability';
import { gameMetrics } from '@/libs/gameMetrics';
import { TOTAL_SEATS } from '@/src/shared/constants/game';
import { isRateLimited, rateLimitResponse } from '@/libs/rateLimiter';

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const retryAfter = await isRateLimited({ scope: 'POST /api/rooms/[code]/join' });

    if (retryAfter) return rateLimitResponse(retryAfter);

    const { code } = await params;
    const roomCode = code.toUpperCase();
    const body = await request.json();
    const name = String(body.name ?? '').trim();

    const room = await getRoomByCodeRepository(roomCode);

    if (!room) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Sala não encontrada.', 'es-mx': 'Sala no encontrada.', 'en-us': 'Room not found.' }, data: null }, { status: 404 });
    }

    const existingYou = await getCurrentRoomPlayerRepository(roomCode, room.id);

    if (existingYou) {
      const players = await getRoomPlayersRepository(room.id);

      return NextResponse.json({
        success: true,
        message: { 'pt-br': 'Você já está nesta sala.', 'es-mx': 'Ya estás en esta sala.', 'en-us': 'You are already in this room.' },
        data: { room, players, you: existingYou, game_id: null, ...roomTiming(room) },
      });
    }

    if (!name) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Informe seu nome.', 'es-mx': 'Ingresa tu nombre.', 'en-us': 'Enter your name.' }, data: null }, { status: 422 });
    }

    if (room.status !== ERoomStatus.WAITING) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Esta sala já iniciou a partida.', 'es-mx': 'Esta sala ya inició la partida.', 'en-us': 'This room already started the game.' }, data: null }, { status: 409 });
    }

    const currentPlayers = await getRoomPlayersRepository(room.id);

    if (isRoomExpired(room) && (await checkRoomExpiry(roomCode)).closed) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Esta sala foi encerrada porque a partida não começou a tempo.', 'es-mx': 'Esta sala fue cerrada porque la partida no comenzó a tiempo.', 'en-us': 'This room was closed because the game did not start in time.' }, data: null }, { status: 410 });
    }

    if (currentPlayers.length >= TOTAL_SEATS) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Esta sala já está cheia.', 'es-mx': 'Esta sala ya está llena.', 'en-us': 'This room is already full.' }, data: null }, { status: 409 });
    }

    const takenSeats = new Set(currentPlayers.map((player) => player.seat));
    let seat = 0;
    while (takenSeats.has(seat)) seat++;

    const sessionToken = crypto.randomUUID();

    const player = await createRoomPlayerRepository({ roomId: room.id, name, seat, sessionToken });

    await setRoomSessionCookie(roomCode, sessionToken);

    publish(`room:${roomCode}`);

    gameMetrics.roomJoined();

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'Você entrou na sala.', 'es-mx': 'Entraste a la sala.', 'en-us': 'You joined the room.' },
      data: { room, players: [...currentPlayers, player], you: player, game_id: null, ...roomTiming(room) },
    }, { status: 201 });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/rooms/[code]/join', method: 'POST' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao entrar na sala.', 'es-mx': 'Error al entrar a la sala.', 'en-us': 'Error joining room.' }, data: null }, { status: 500 });
  }
}
