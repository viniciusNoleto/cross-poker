import 'server-only';

import { getGameStateRepository } from '@/resources/game/repositories/getGameState';
import { NextResponse } from 'next/server';
import { reportError } from '@/libs/observability';
import { isRateLimited, rateLimitResponse, READ_RATE_LIMIT } from '@/libs/rateLimiter';

export async function GET(_request: Request, { params }: { params: Promise<{ gameId: string }> }) {
  try {
    const retryAfter = await isRateLimited({ scope: 'GET /api/games/[gameId]', ...READ_RATE_LIMIT });

    if (retryAfter) return rateLimitResponse(retryAfter);

    const { gameId: gameIdParam } = await params;
    const gameId = Number(gameIdParam);

    const data = await getGameStateRepository(gameId);

    if (!data) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Partida não encontrada.', 'es-mx': 'Partida no encontrada.', 'en-us': 'Game not found.' }, data: null }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'Operação realizada com sucesso.', 'es-mx': 'Operación realizada con éxito.', 'en-us': 'Operation completed successfully.' },
      data,
    });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/games/[gameId]', method: 'GET' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao buscar a partida.', 'es-mx': 'Error al buscar la partida.', 'en-us': 'Error fetching game.' }, data: null }, { status: 500 });
  }
}
