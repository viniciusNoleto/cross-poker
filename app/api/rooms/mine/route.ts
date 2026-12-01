import 'server-only';

import { NextResponse } from 'next/server';
import { getActiveRoomsRepository } from '@/resources/room/repositories/getActiveRooms';
import { reportError } from '@/libs/observability';
import { isRateLimited, rateLimitResponse, READ_RATE_LIMIT } from '@/libs/rateLimiter';

// Salas e Partidas em andamento de quem faz a requisição (pelos cookies de Sala do navegador).
export async function GET() {
  try {
    const retryAfter = await isRateLimited({ scope: 'GET /api/rooms/mine', ...READ_RATE_LIMIT });

    if (retryAfter) return rateLimitResponse(retryAfter);

    const activeRooms = await getActiveRoomsRepository();

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'Operação realizada com sucesso.', 'es-mx': 'Operación realizada con éxito.', 'en-us': 'Operation completed successfully.' },
      data: activeRooms,
    });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/rooms/mine', method: 'GET' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao buscar suas salas.', 'es-mx': 'Error al buscar tus salas.', 'en-us': 'Error fetching your rooms.' }, data: null }, { status: 500 });
  }
}
