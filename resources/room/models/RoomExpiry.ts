import { ERoomStatus } from '../enums/ERoomStatus';

// Prazo da sala de espera: uma Sala que não inicia a Partida em `ROOM_WAITING_LIMIT_MS` (10 min,
// contados de `rooms.created_at`) é excluída — ver `libs/roomExpiry.ts`. Funções puras.
export const ROOM_WAITING_LIMIT_MS = 10 * 60 * 1000;

type RoomTimingInput = { status: string; created_at: Date | null };

export function roomExpiresAt(room: RoomTimingInput): Date | null {
  if (room.status !== ERoomStatus.WAITING || !room.created_at) return null;

  return new Date(room.created_at.getTime() + ROOM_WAITING_LIMIT_MS);
}

export function isRoomExpired(room: RoomTimingInput, now = Date.now()): boolean {
  const expiresAt = roomExpiresAt(room);

  return !!expiresAt && expiresAt.getTime() <= now;
}

/**
 * Campos de prazo do detalhe da Sala (`IRoomState`): quando ela vence (null se não está esperando) e
 * a hora do servidor, para o cronômetro do front descontar a diferença de relógio do navegador.
 * O momento de criação vem em `room.created_at`.
 */
export function roomTiming(room: RoomTimingInput) {
  return {
    expires_at: roomExpiresAt(room)?.toISOString() ?? null,
    server_time: new Date().toISOString(),
  };
}
