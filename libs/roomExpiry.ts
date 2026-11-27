// Prazo da sala de espera: uma Sala que não inicia a Partida em `ROOM_WAITING_LIMIT_MS` (10 min,
// contados de `rooms.created_at`) é EXCLUÍDA (a Sala e seus `room_players` — uma sala esperando
// ainda não tem `games`). Quem dispara a exclusão:
//
// - o front, quando o cronômetro da sala de espera chega a zero (`POST /api/rooms/[code]/check-expiry`);
// - a rotina periódica (`closeExpiredRooms`, em `libs/staleGames.ts`), para salas que ninguém está olhando;
// - `join`/`start`, se receberem uma sala vencida que ainda não foi varrida.
//
// As regras do prazo (puras) ficam em `resources/room/models/RoomExpiry.ts` e o acesso ao banco em
// `resources/room/repositories/` — aqui só o cache single-flight e o aviso aos streams.
//
// Os 4 jogadores da sala chegam a zero praticamente juntos e mandam a checagem ao mesmo tempo. Para
// não checar a mesma sala 4x, `checkRoomExpiry` é "single-flight" por código de sala: chamadas
// simultâneas no mesmo processo compartilham UMA ida ao banco, e o resultado fica guardado enquanto
// continua verdadeiro (sala excluída: alguns segundos; sala ainda no prazo: até o prazo vencer). Entre
// processos diferentes, o `SELECT ... FOR UPDATE` serializa e só o primeiro exclui e publica — os
// demais encontram a sala já excluída.
import { publish } from './realtimeHub';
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
  if (result.deleted) publish(`room:${roomCode}`);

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
