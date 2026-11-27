import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { roomPlayers, rooms } from '@/db/schema';
import { subscribe } from '@/libs/realtimeHub';
import { closeExpiredRooms, resetRoomExpiryFlights } from '@/libs/roomExpiry';
import { ROOM_WAITING_LIMIT_MS } from '@/resources/room/models/RoomExpiry';
import * as checkExpiryRoute from '@/app/api/rooms/[code]/check-expiry/route';
import { Client, invoke, startedGame } from './support/api';

async function waitingRoom(players = 1) {
  const clients = Array.from({ length: players }, (_, index) => new Client(`P${index}`));
  const created = await clients[0].createRoom();
  const { code } = created.body.data.room;

  for (const client of clients.slice(1)) await client.join(code);

  return { code, clients, created };
}

async function age(code: string, ms = ROOM_WAITING_LIMIT_MS + 60_000) {
  await db.update(rooms).set({ created_at: new Date(Date.now() - ms) }).where(eq(rooms.code, code));
}

function checkExpiry(client: Client, code: string) {
  return invoke<{ closed: boolean; expires_at: string | null }>(client.jar, checkExpiryRoute.POST, { params: { code }, body: {} });
}

beforeEach(() => resetRoomExpiryFlights());

afterEach(() => vi.restoreAllMocks());

describe('prazo da sala de espera', () => {
  it('o detalhe traz created_at, expires_at (10 min depois) e a hora do servidor', async () => {
    const { code, clients } = await waitingRoom();
    const { room, expires_at: expiresAt, server_time: serverTime } = (await clients[0].getRoom(code)).body.data;

    expect(Date.parse(expiresAt!) - Date.parse(room.created_at!)).toBe(ROOM_WAITING_LIMIT_MS);
    expect(Math.abs(Date.parse(serverTime) - Date.now())).toBeLessThan(5_000);
  });

  it('sala que já começou a partida não tem prazo', async () => {
    const { code, players: clients } = await startedGame();

    expect((await clients[0].getRoom(code)).body.data.expires_at).toBeNull();
  });

  it('antes do prazo, a checagem não encerra a sala', async () => {
    const { code, clients } = await waitingRoom();
    const result = await checkExpiry(clients[0], code);

    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({ closed: false });
    expect((await clients[0].getRoom(code)).status).toBe(200);
  });

  it('vencido: exclui a sala e os jogadores, avisa o stream da sala e responde 404 depois', async () => {
    const { code, clients } = await waitingRoom(3);
    let events = 0;
    const off = subscribe(`room:${code}`, () => events++);

    await age(code);

    const result = await checkExpiry(clients[0], code);

    off();

    expect(result.body.data).toEqual({ closed: true, expires_at: null });
    expect(result.body.message['pt-br']).toMatch(/encerrada/);
    expect(await db.select().from(rooms).where(eq(rooms.code, code))).toHaveLength(0);
    expect(await db.select().from(roomPlayers)).toHaveLength(0);
    expect(events).toBe(1);
    expect((await clients[1].getRoom(code)).status).toBe(404);
  });

  it('4 jogadores checando ao mesmo tempo → uma única checagem no banco e um único aviso', async () => {
    const { code, clients } = await waitingRoom(4);
    let events = 0;
    const off = subscribe(`room:${code}`, () => events++);

    await age(code);

    const transaction = vi.spyOn(db, 'transaction');
    const results = await Promise.all(clients.map((client) => checkExpiry(client, code)));

    // Quem chega logo depois também reaproveita o resultado.
    const late = await checkExpiry(clients[0], code);

    off();

    expect(results.map((result) => result.body.data.closed)).toEqual([true, true, true, true]);
    expect(late.body.data.closed).toBe(true);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(events).toBe(1);
  });

  it('erro na checagem não fica em cache: a próxima tenta de novo', async () => {
    const { code, clients } = await waitingRoom();

    await age(code);

    vi.spyOn(db, 'transaction').mockRejectedValueOnce(new Error('db fora'));

    expect((await checkExpiry(clients[0], code)).status).toBe(500);
    expect((await checkExpiry(clients[0], code)).body.data.closed).toBe(true);
  });

  it('entrar ou iniciar uma sala vencida → 410, e a sala é excluída', async () => {
    const { code, clients } = await waitingRoom(4);

    await age(code);

    const start = await clients[0].start(code);

    expect(start.status).toBe(410);
    expect(start.body.message['pt-br']).toMatch(/encerrada/);
    expect(await db.select().from(rooms).where(eq(rooms.code, code))).toHaveLength(0);

    resetRoomExpiryFlights();

    const other = await waitingRoom();

    await age(other.code);

    expect((await new Client('Zé').join(other.code)).status).toBe(410);
  });

  it('closeExpiredRooms: exclui só salas esperando além do prazo', async () => {
    const old = await waitingRoom();
    const fresh = await waitingRoom();
    const playing = await startedGame();

    await age(old.code);
    await age(playing.code);

    expect(await closeExpiredRooms()).toBe(1);

    const left = (await db.select({ code: rooms.code }).from(rooms)).map((room) => room.code).sort();

    expect(left).toEqual([fresh.code, playing.code].sort());
  });
});
