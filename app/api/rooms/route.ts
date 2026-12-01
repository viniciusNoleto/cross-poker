import 'server-only';

import { setRoomSessionCookie } from '@/libs/session';
import { roomTiming } from '@/resources/room/models/RoomExpiry';
import { roomCodeExistsRepository } from '@/resources/room/repositories/roomCodeExists';
import { createRoomRepository } from '@/resources/room/repositories/createRoom';
import { getHostedWaitingRoomRepository } from '@/resources/room/repositories/getHostedWaitingRoom';
import { NextResponse } from 'next/server';
import { reportError } from '@/libs/observability';
import { gameMetrics } from '@/libs/gameMetrics';
import { isRateLimited, rateLimitResponse } from '@/libs/rateLimiter';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';

  for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];

  return code;
}

export async function POST(request: Request) {
  try {
    const retryAfter = await isRateLimited({ scope: 'POST /api/rooms', limit: 10 });

    if (retryAfter) return rateLimitResponse(retryAfter);

    // Uma sala em espera por anfitrião: quem já tem uma volta para ela em vez de criar outra.
    const waitingRoom = await getHostedWaitingRoomRepository();

    if (waitingRoom) {
      return NextResponse.json({
        success: false,
        message: {
          'pt-br': 'Você já tem uma sala em espera. Voltando para ela.',
          'es-mx': 'Ya tienes una sala en espera. Volviendo a ella.',
          'en-us': 'You already have a waiting room. Taking you back to it.',
        },
        data: { room_code: waitingRoom.code },
      }, { status: 409 });
    }

    const body = await request.json();
    const name = String(body.name ?? '').trim();

    if (!name) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Informe seu nome.', 'es-mx': 'Ingresa tu nombre.', 'en-us': 'Enter your name.' }, data: null }, { status: 422 });
    }

    let code = generateRoomCode();

    for (let attempts = 0; attempts < 5; attempts++) {
      if (!await roomCodeExistsRepository(code)) break;
      code = generateRoomCode();
    }

    const sessionToken = crypto.randomUUID();

    const { room, host: player } = await createRoomRepository({ code, hostName: name, sessionToken });

    await setRoomSessionCookie(room.code, sessionToken);

    gameMetrics.roomCreated();

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'Sala criada com sucesso.', 'es-mx': 'Sala creada con éxito.', 'en-us': 'Room created successfully.' },
      data: { room, players: [player], you: player, game_id: null, ...roomTiming(room) },
    }, { status: 201 });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/rooms', method: 'POST' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao criar sala.', 'es-mx': 'Error al crear la sala.', 'en-us': 'Error creating room.' }, data: null }, { status: 500 });
  }
}
