import 'server-only';

import type Redis from 'ioredis';
import { getRedis } from './redis';
import { DURATION_BUCKETS_S, lazy, log, meter } from './telemetry';

type Listener = () => void;

type RedisClients = { publisher: Redis; subscriber: Redis };

const globalForRealtime = globalThis as typeof globalThis & {
  __crossPokerChannels?: Map<string, Set<Listener>>;
};

const channels: Map<string, Set<Listener>> = globalForRealtime.__crossPokerChannels
  ?? (globalForRealtime.__crossPokerChannels = new Map());

// `room:ABC123` → `room`, `game:12` → `game` (o tipo vira atributo de métrica; o id nunca).
function channelType(channel: string): string {
  return channel.split(':')[0] || 'other';
}

const realtimeInstruments = lazy(() => ({
  published: meter().createCounter('realtime.published', { description: 'Eventos `state-changed` publicados.' }),
  deliveryLag: meter().createHistogram('realtime.delivery.lag', {
    description: 'Tempo entre o `publish` e a chegada do evento pelo Redis a este processo.',
    unit: 's',
    advice: { explicitBucketBoundaries: DURATION_BUCKETS_S },
  }),
}));

function dispatchLocal(channel: string) {
  channels.get(channel)?.forEach((listener) => listener());
}

// A mensagem no Redis é o instante do `publish` (ms), para medir o atraso da entrega.
function onRedisMessage(channel: string, message: string) {
  const publishedAt = Number(message);

  if (Number.isFinite(publishedAt) && publishedAt > 0) {
    realtimeInstruments().deliveryLag.record(Math.max(0, Date.now() - publishedAt) / 1000, { 'channel.type': channelType(channel) });
  }

  dispatchLocal(channel);
}

// As conexões (e suas opções de reconexão) vêm de `libs/redis.ts`.
function redisClients(): RedisClients | null {
  const publisher = getRedis('publisher');
  const subscriber = getRedis('subscriber', (client) => {
    client.on('message', onRedisMessage);
  });

  if (!publisher || !subscriber) return null;

  return { publisher, subscriber };
}

export function publish(channel: string) {
  const redis = redisClients();

  realtimeInstruments().published.add(1, { 'channel.type': channelType(channel) });

  if (!redis) {
    dispatchLocal(channel);

    return;
  }

  redis.publisher.publish(channel, String(Date.now())).catch((error: Error) => {
    log('error', 'Falha ao publicar no tempo real', { 'channel.type': channelType(channel), 'error.message': error.message });
  });
}

export function subscribe(channel: string, listener: Listener): () => void {
  const redis = redisClients();

  if (!channels.has(channel)) {
    channels.set(channel, new Set());

    redis?.subscriber.subscribe(channel).catch((error: Error) => {
      log('error', 'Falha ao assinar canal do tempo real', { 'channel.type': channelType(channel), 'error.message': error.message });
    });
  }

  channels.get(channel)!.add(listener);

  return () => {
    channels.get(channel)?.delete(listener);

    if (channels.get(channel)?.size === 0) {
      channels.delete(channel);

      redis?.subscriber.unsubscribe(channel).catch((error: Error) => {
        log('error', 'Falha ao cancelar canal do tempo real', { 'channel.type': channelType(channel), 'error.message': error.message });
      });
    }
  };
}

/**
 * Assinantes locais (um por stream SSE aberto neste processo) e canais com alguém assistindo, por tipo
 * (`room`/`game`). Lido pelas métricas de `libs/observability.ts`.
 */
export function localChannelStats(): { listeners: number; channelsByType: Record<string, number> } {
  let listeners = 0;
  const channelsByType: Record<string, number> = { room: 0, game: 0 };

  channels.forEach((channelListeners, channel) => {
    listeners += channelListeners.size;

    const type = channelType(channel);

    channelsByType[type] = (channelsByType[type] ?? 0) + 1;
  });

  return { listeners, channelsByType };
}
