import 'server-only';

import Redis, { type RedisOptions } from 'ioredis';

export type RedisRole = 'publisher' | 'subscriber' | 'commands';

const OPTIONS: Record<RedisRole, RedisOptions> = {
  publisher: { maxRetriesPerRequest: null },
  subscriber: { maxRetriesPerRequest: null },
  commands: {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
  },
};

const globalForRedis = globalThis as typeof globalThis & {
  __crossPokerRedisClients?: Partial<Record<RedisRole, Redis>>;
};

/**
 * Conexão do papel pedido (criada na primeira chamada), ou `null` sem `REDIS_URL`.
 *
 * `setup` roda uma única vez, quando a conexão é criada — para ligar handlers que não podem ser
 * registrados de novo a cada chamada (ex.: o `on('message')` do assinante).
 */
export function getRedis(role: RedisRole, setup?: (client: Redis) => void): Redis | null {
  const url = process.env.REDIS_URL;

  if (!url) return null;

  const clients = globalForRedis.__crossPokerRedisClients ??= {};

  const existing = clients[role];

  if (existing) return existing;

  const client = new Redis(url, OPTIONS[role]);

  client.on('error', (error) => console.error(`[redis] ${role}:`, error.message));

  setup?.(client);

  clients[role] = client;

  return client;
}
