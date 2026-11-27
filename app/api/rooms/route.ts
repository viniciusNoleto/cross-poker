import { setRoomSessionCookie } from '@/libs/session';
import { roomTiming } from '@/resources/room/models/RoomExpiry';
import { roomCodeExistsRepository } from '@/resources/room/repositories/roomCodeExists';
import { createRoomRepository } from '@/resources/room/repositories/createRoom';
import { NextResponse } from 'next/server';
import { reportError } from '@/libs/observability';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';

  for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];

  return code;
}

export async function POST(request: Request) {
  try {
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
