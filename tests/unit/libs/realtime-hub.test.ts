import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publish, subscribe } from '@/libs/realtimeHub';

// Cliente Redis falso: guarda os handlers de 'message' para simular a entrega vinda do Redis.
const redisInstances = vi.hoisted(() => [] as any[]);

vi.mock('ioredis', () => ({
  default: class FakeRedis {
    handlers: Record<string, ((...args: any[]) => void)[]> = {};
    publish = vi.fn(async () => 1);
    subscribe = vi.fn(async () => 1);
    unsubscribe = vi.fn(async () => 1);

    constructor() {
      redisInstances.push(this);
    }

    on(event: string, handler: (...args: any[]) => void) {
      (this.handlers[event] ??= []).push(handler);

      return this;
    }

    emit(event: string, ...args: any[]) {
      this.handlers[event]?.forEach((handler) => handler(...args));
    }
  },
}));

describe('realtimeHub — pub/sub em memória', () => {
  it('entrega o evento a todos os assinantes do canal', () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = subscribe('game:1', a);
    const offB = subscribe('game:1', b);

    publish('game:1');

    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    offA();
    offB();
  });

  it('não vaza entre canais', () => {
    const listener = vi.fn();
    const off = subscribe('room:ABC', listener);

    publish('room:XYZ');
    publish('game:1');

    expect(listener).not.toHaveBeenCalled();
    off();
  });

  it('cancelar a assinatura para de entregar e limpa o canal vazio', () => {
    const listener = vi.fn();
    const off = subscribe('game:2', listener);

    off();
    publish('game:2');

    expect(listener).not.toHaveBeenCalled();
    expect((globalThis as any).__crossPokerChannels.has('game:2')).toBe(false);
  });

  it('publicar num canal sem ninguém não falha', () => {
    expect(() => publish('game:404')).not.toThrow();
  });

  it('o registro fica em globalThis (compartilhado com a rotina de inatividade)', () => {
    const off = subscribe('game:3', () => {});

    expect((globalThis as any).__crossPokerChannels).toBeInstanceOf(Map);
    expect((globalThis as any).__crossPokerChannels.get('game:3').size).toBe(1);
    off();
  });
});

describe('realtimeHub — com REDIS_URL, via Redis pub/sub', () => {
  beforeEach(() => {
    process.env.REDIS_URL = 'redis://fake:6379';
    redisInstances.length = 0;
    delete (globalThis as any).__crossPokerRedis;
  });

  afterEach(() => {
    delete process.env.REDIS_URL;
    delete (globalThis as any).__crossPokerRedis;
  });

  it('publish manda ao Redis e não entrega localmente direto', () => {
    const listener = vi.fn();
    const off = subscribe('game:10', listener);
    const [publisher] = redisInstances;

    publish('game:10');

    expect(publisher.publish).toHaveBeenCalledWith('game:10', '1');
    expect(listener).not.toHaveBeenCalled();
    off();
  });

  it('a mensagem vinda do Redis chega aos assinantes locais do canal', () => {
    const listener = vi.fn();
    const other = vi.fn();
    const offA = subscribe('room:ABC', listener);
    const offB = subscribe('room:XYZ', other);
    const [, subscriber] = redisInstances;

    subscriber.emit('message', 'room:ABC', '1');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    offA();
    offB();
  });

  it('assina o canal no Redis uma vez só e cancela quando o último sai', () => {
    const offA = subscribe('game:11', () => {});
    const offB = subscribe('game:11', () => {});
    const [, subscriber] = redisInstances;

    expect(subscriber.subscribe).toHaveBeenCalledTimes(1);
    expect(subscriber.subscribe).toHaveBeenCalledWith('game:11');

    offA();
    expect(subscriber.unsubscribe).not.toHaveBeenCalled();

    offB();
    expect(subscriber.unsubscribe).toHaveBeenCalledWith('game:11');
  });

  it('reaproveita as mesmas conexões entre chamadas (singleton em globalThis)', () => {
    const off = subscribe('game:12', () => {});

    publish('game:12');
    publish('game:12');

    expect(redisInstances).toHaveLength(2);
    off();
  });
});
