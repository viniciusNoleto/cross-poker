import 'server-only';

import { checkRoomExpiry } from '@/libs/roomExpiry';
import { reportError } from '@/libs/observability';
import { NextResponse } from 'next/server';
import { isRateLimited, rateLimitResponse } from '@/libs/rateLimiter';

// Chamado pelo front quando o cronômetro da sala de espera chega a zero: o servidor confere o prazo
// (nunca confia no relógio do navegador) e exclui a sala se ele venceu. Os 4 jogadores chamam juntos —
// `checkRoomExpiry` junta as chamadas numa única checagem (ver libs/roomExpiry.ts).
export async function POST(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const retryAfter = await isRateLimited({ scope: 'POST /api/rooms/[code]/check-expiry' });

    if (retryAfter) return rateLimitResponse(retryAfter);

    const { code } = await params;
    const result = await checkRoomExpiry(code);

    const data = { closed: result.closed, expires_at: result.expires_at?.toISOString() ?? null };

    if (result.closed) {
      return NextResponse.json({
        success: true,
        message: { 'pt-br': 'A sala foi encerrada porque a partida não começou em 10 minutos.', 'es-mx': 'La sala fue cerrada porque la partida no comenzó en 10 minutos.', 'en-us': 'The room was closed because the game did not start within 10 minutes.' },
        data,
      });
    }

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'A sala continua aberta.', 'es-mx': 'La sala sigue abierta.', 'en-us': 'The room is still open.' },
      data,
    });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/rooms/[code]/check-expiry', method: 'POST' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao verificar o prazo da sala.', 'es-mx': 'Error al verificar el plazo de la sala.', 'en-us': 'Error checking the room deadline.' }, data: null }, { status: 500 });
  }
}
