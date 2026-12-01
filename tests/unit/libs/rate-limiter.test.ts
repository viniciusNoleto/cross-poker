import { describe, expect, it } from 'vitest';
import { rateLimitResponse } from '@/libs/rateLimiter';

describe('rateLimitResponse', () => {
  it('responde 429 no envelope, com Retry-After', async () => {
    const response = rateLimitResponse(42);

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('42');
    expect(await response.json()).toMatchObject({ success: false, data: null, message: { 'pt-br': expect.any(String) } });
  });
});
