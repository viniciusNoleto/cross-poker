import 'server-only';

import { subscribe } from '@/libs/realtimeHub';
import { isRateLimited, rateLimitResponse, READ_RATE_LIMIT } from '@/libs/rateLimiter';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ gameId: string }> }) {
  const retryAfter = await isRateLimited({ scope: 'GET /api/games/[gameId]/stream', ...READ_RATE_LIMIT });

  if (retryAfter) return rateLimitResponse(retryAfter);

  const { gameId } = await params;
  const channel = `game:${gameId}`;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(': connected\n\n'));

      const unsubscribe = subscribe(channel, () => {
        controller.enqueue(encoder.encode('event: state-changed\ndata: {}\n\n'));
      });

      const heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(': heartbeat\n\n'));
      }, 25000);

      request.signal.addEventListener('abort', () => {
        clearInterval(heartbeat);
        unsubscribe();
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
