import 'server-only';

import { cookies, headers } from 'next/headers';

const COOKIE_PREFIX = 'cp_session_';

const MAX_AGE_SECONDS = 60 * 60 * 24;

export async function setRoomSessionCookie(roomCode: string, token: string) {
  const store = await cookies();

  // Atrás do Nginx Proxy Manager com SSL, o protocolo original chega em X-Forwarded-Proto.
  const secure = (await headers()).get('x-forwarded-proto') === 'https';

  store.set(`${COOKIE_PREFIX}${roomCode}`, token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function getRoomSessionToken(roomCode: string): Promise<string | null> {
  const store = await cookies();

  return store.get(`${COOKIE_PREFIX}${roomCode}`)?.value ?? null;
}

// Todos os tokens de Sala guardados neste navegador (um cookie `cp_session_{code}` por Sala).
export async function getAllRoomSessionTokens(): Promise<string[]> {
  const store = await cookies();

  return store
    .getAll()
    .filter((cookie) => cookie.name.startsWith(COOKIE_PREFIX) && cookie.value)
    .map((cookie) => cookie.value);
}
