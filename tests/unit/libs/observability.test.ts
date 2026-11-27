import { describe, expect, it } from 'vitest';
import { normalizeRoute } from '@/libs/observability';

describe('normalizeRoute', () => {
  it.each([
    ['/', '/'],
    ['/?_rsc=abc', '/'],
    ['/api/rooms', '/api/rooms'],
    ['/api/rooms/AB12CD', '/api/rooms/[code]'],
    ['/api/rooms/AB12CD/check-expiry', '/api/rooms/[code]/check-expiry'],
    ['/api/games/42/swap/choose', '/api/games/[gameId]/swap/choose'],
    ['/games/42?_rsc=1', '/games/[gameId]'],
    ['/rooms/AB12CD/join', '/rooms/[code]/join'],
  ])('%s → %s', (url, route) => {
    expect(normalizeRoute(url)).toBe(route);
  });

  it('ignora estáticos e streams SSE', () => {
    expect(normalizeRoute('/_next/static/chunks/app.js')).toBeNull();
    expect(normalizeRoute('/icon.svg')).toBeNull();
    expect(normalizeRoute('/api/games/42/stream')).toBeNull();
    expect(normalizeRoute('/api/rooms/AB12CD/stream')).toBeNull();
  });

  it('caminhos fora do app viram uma rota só (bots não explodem a cardinalidade)', () => {
    expect(normalizeRoute('/wp-admin/setup')).toBe('(outras)');
    expect(normalizeRoute('/api/a/b/c/d/e/f')).toBe('(outras)');
  });
});
