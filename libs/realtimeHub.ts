// Pub/sub do tempo real (see game-concept.md, "Tempo real").
//
// Com `REDIS_URL` definido, os eventos passam pelo Redis pub/sub: `publish` manda a mensagem ao
// Redis e cada processo do app mantém UMA conexão assinante, que repassa a mensagem aos streams SSE
// locais daquele canal. Assim vários processos/containers do app compartilham o mesmo tempo real.
// Sem `REDIS_URL` (testes, dev sem Redis) cai no fan-out em memória do próprio processo.
//
// O estado fica em `globalThis` para que quem publica fora do grafo dos Route Handlers (a rotina de
// inatividade, iniciada por `instrumentation.ts`) use as mesmas conexões e o mesmo registro de
// assinantes. Sem guarda `server-only` aqui pelo mesmo motivo — as rotas importam via `libs/realtime.ts`.
import Redis from 'ioredis';

type Listener = () => void;

type RedisClients = { publisher: Redis; subscriber: Redis };

const globalForRealtime = globalThis as typeof globalThis & {
  __crossPokerChannels?: Map<string, Set<Listener>>;
  __crossPokerRedis?: RedisClients;
};

const channels: Map<string, Set<Listener>> = globalForRealtime.__crossPokerChannels
  ?? (globalForRealtime.__crossPokerChannels = new Map());

function dispatchLocal(channel: string) {
  channels.get(channel)?.forEach((listener) => listener());
}

function redisClients(): RedisClients | null {
  const url = process.env.REDIS_URL;

  if (!url) return null;

  if (globalForRealtime.__crossPokerRedis) return globalForRealtime.__crossPokerRedis;

  const publisher = new Redis(url, { maxRetriesPerRequest: null });
  const subscriber = new Redis(url, { maxRetriesPerRequest: null });

  publisher.on('error', (error) => console.error('[realtime] redis publisher:', error.message));
  subscriber.on('error', (error) => console.error('[realtime] redis subscriber:', error.message));

  subscriber.on('message', (channel: string) => dispatchLocal(channel));

  // Ao reconectar, o ioredis já reassina os canais ativos (`autoResubscribe`, padrão true).

  globalForRealtime.__crossPokerRedis = { publisher, subscriber };

  return globalForRealtime.__crossPokerRedis;
}

export function publish(channel: string) {
  const redis = redisClients();

  if (!redis) {
    dispatchLocal(channel);

    return;
  }

  redis.publisher.publish(channel, '1').catch((error: Error) => {
    console.error(`[realtime] falha ao publicar em ${channel}:`, error.message);
  });
}

export function subscribe(channel: string, listener: Listener): () => void {
  const redis = redisClients();

  if (!channels.has(channel)) {
    channels.set(channel, new Set());

    redis?.subscriber.subscribe(channel).catch((error: Error) => {
      console.error(`[realtime] falha ao assinar ${channel}:`, error.message);
    });
  }

  channels.get(channel)!.add(listener);

  return () => {
    channels.get(channel)?.delete(listener);

    if (channels.get(channel)?.size === 0) {
      channels.delete(channel);

      redis?.subscriber.unsubscribe(channel).catch((error: Error) => {
        console.error(`[realtime] falha ao cancelar ${channel}:`, error.message);
      });
    }
  };
}

/** Quantos assinantes locais (um por stream SSE aberto neste processo) existem agora. */
export function localSubscriberCount(): number {
  let total = 0;

  channels.forEach((listeners) => { total += listeners.size; });

  return total;
}
