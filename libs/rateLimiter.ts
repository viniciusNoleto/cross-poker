import 'server-only';

import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import type { ApiMessage } from '@/src/shared/types/api';
import { reportError } from '@/libs/observability';
import { gameMetrics } from '@/libs/gameMetrics';
import { getRedis } from '@/libs/redis';

// Dois níveis só. O limite é por IP, e os 4 jogadores de uma Partida podem estar na mesma rede (mesmo
// IP): as leituras (detalhe e streams SSE, refeitos a cada `state-changed` por cada jogador) precisam
// de folga bem maior que as escritas.
export const WRITE_RATE_LIMIT = { limit: 30, duration: 60 };
export const READ_RATE_LIMIT = { limit: 240, duration: 60 };

const DEFAULT_MESSAGE: ApiMessage = {
  'pt-br': 'Muitas solicitações. Tente novamente em instantes.',
  'es-mx': 'Demasiadas solicitudes. Inténtalo de nuevo en unos instantes.',
  'en-us': 'Too many requests. Try again in a moment.',
};

async function clientIp(): Promise<string | null> {
  const requestHeaders = await headers();

  const realIp = requestHeaders.get('x-real-ip')?.trim();

  if (realIp) return realIp;

  const forwardedFor = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim();

  return forwardedFor || null;
}


export async function isRateLimited({
  scope,
  limit = WRITE_RATE_LIMIT.limit,
  duration = WRITE_RATE_LIMIT.duration,
}: {
  scope: string;
  limit?: number;
  duration?: number;
}): Promise<number | null> {
  const redis = getRedis('commands');

  if (!redis) return null;

  const ip = await clientIp();

  if (!ip) return null;

  const key = `rate-limit:${scope}:${ip}`;

  try {
    const results = await redis
      .multi()
      .incr(key)
      .expire(key, duration, 'NX')
      .ttl(key)
      .exec();

    const failed = results?.find(([error]) => error)?.[0];

    if (!results || failed) throw failed ?? new Error('Transação do rate limit abortada.');

    const count = Number(results[0][1]);
    const ttl = Number(results[2][1]);

    if (count <= limit) return null;

    gameMetrics.rateLimited(scope);

    return ttl > 0 ? ttl : duration;
  } catch (e) {
    reportError(e, { source: 'route', route: `rate-limit:${scope}` });

    return null;
  }
}

export function rateLimitResponse(retryAfter: number, message: ApiMessage = DEFAULT_MESSAGE) {
  return NextResponse.json(
    {
      success: false,
      message,
      data: null,
    },
    {
      status: 429,
      headers: { 'Retry-After': String(retryAfter) },
    },
  );
}
