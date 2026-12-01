import 'server-only';

import { NextResponse } from 'next/server';
import { getRoomStateRepository } from '@/resources/room/repositories/getRoomState';
import { reportError } from '@/libs/observability';
import { isRateLimited, rateLimitResponse, READ_RATE_LIMIT } from '@/libs/rateLimiter';

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const retryAfter = await isRateLimited({ scope: 'GET /api/rooms/[code]', ...READ_RATE_LIMIT });

    if (retryAfter) return rateLimitResponse(retryAfter);

    const { code } = await params;

    const state = await getRoomStateRepository(code.toUpperCase());

    if (!state) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Sala não encontrada.', 'es-mx': 'Sala no encontrada.', 'en-us': 'Room not found.' }, data: null }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'Operação realizada com sucesso.', 'es-mx': 'Operación realizada con éxito.', 'en-us': 'Operation completed successfully.' },
      data: state,
    });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/rooms/[code]', method: 'GET' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao buscar sala.', 'es-mx': 'Error al buscar la sala.', 'en-us': 'Error fetching room.' }, data: null }, { status: 500 });
  }
}
