import 'server-only';

import { publish } from './realtimeHub';
import { gameMetrics } from './gameMetrics';
import { expireRoomIfDueRepository } from '../resources/room/repositories/expireRoomIfDue';
import { getExpiredRoomCodesRepository } from '../resources/room/repositories/getExpiredRoomCodes';

// Por quanto tempo um "sala excluída" continua servindo às próximas checagens do mesmo código.
const CLOSED_RESULT_TTL_MS = 10_000;

export type RoomExpiryResult = {
  // true quando a sala não existe mais (acabou de ser excluída, ou já tinha sido).
  closed: boolean;
  // Quando a sala vence; null se ela não está mais esperando (partida iniciada) ou foi excluída.
  expires_at: Date | null;
};

/** Checa a sala no banco e a exclui se o prazo venceu. Sem cache: use `checkRoomExpiry`. */
async function expireRoomIfDue(roomCode: string): Promise<RoomExpiryResult> {
  const result = await expireRoomIfDueRepository(roomCode);

  // Só quem efetivamente excluiu avisa os streams da sala (eles recarregam e recebem 404).
  if (result.deleted) {
    gameMetrics.roomExpired();
    publish(`room:${roomCode}`);
  }

  return { closed: result.closed, expires_at: result.expires_at };
}

type Flight = { promise: Promise<RoomExpiryResult>; result?: RoomExpiryResult; settledAt?: number };

const globalForExpiry = globalThis as typeof globalThis & { __crossPokerRoomExpiryFlights?: Map<string, Flight> };

const flights: Map<string, Flight> = globalForExpiry.__crossPokerRoomExpiryFlights
  ?? (globalForExpiry.__crossPokerRoomExpiryFlights = new Map());

function flightStillValid(flight: Flight, now: number): boolean {
  if (!flight.result) return true; // ainda em andamento: junta-se a ela

  if (flight.result.closed) return now - flight.settledAt! < CLOSED_RESULT_TTL_MS;

  // "Ainda no prazo" vale até o prazo vencer (se a partida começar antes, o front sabe pelo SSE).
  return !!flight.result.expires_at && now < flight.result.expires_at.getTime();
}

/**
 * Checagem de prazo da sala, deduplicada por código (ver o topo do arquivo). Várias chamadas
 * simultâneas — ou logo em seguida — para a mesma sala resultam numa única consulta ao banco.
 */
export function checkRoomExpiry(code: string): Promise<RoomExpiryResult> {
  const roomCode = code.toUpperCase();
  const now = Date.now();
  const current = flights.get(roomCode);

  if (current && flightStillValid(current, now)) return current.promise;

  const flight: Flight = { promise: expireRoomIfDue(roomCode) };

  flights.set(roomCode, flight);

  flight.promise.then(
    (result) => {
      flight.result = result;
      flight.settledAt = Date.now();

      // Sem prazo (partida iniciada) não há o que guardar.
      if (!result.closed && !result.expires_at && flights.get(roomCode) === flight) flights.delete(roomCode);
    },
    () => {
      // Erro não fica em cache: a próxima chamada tenta de novo.
      if (flights.get(roomCode) === flight) flights.delete(roomCode);
    },
  );

  pruneFlights(now);

  return flight.promise;
}

function pruneFlights(now: number) {
  flights.forEach((flight, roomCode) => {
    if (flight.result && !flightStillValid(flight, now)) flights.delete(roomCode);
  });
}

/** Rotina periódica: exclui toda sala esperando há mais que o prazo. Devolve quantas excluiu. */
export async function closeExpiredRooms(): Promise<number> {
  const expiredCodes = await getExpiredRoomCodesRepository();

  let closed = 0;

  for (const roomCode of expiredCodes) {
    if ((await checkRoomExpiry(roomCode)).closed) closed++;
  }

  return closed;
}

/** Só para testes: esquece as checagens guardadas. */
export function resetRoomExpiryFlights() {
  flights.clear();
}
