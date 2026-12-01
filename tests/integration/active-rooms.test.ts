import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { games, rooms } from '@/db/schema';
import * as activeRoomsRoute from '@/app/api/rooms/mine/route';
import type { IActiveRoom } from '@/resources/room/models/ActiveRoom';
import { Client, invoke, rig, startedGame } from './support/api';

function mine(client: Client) {
  return invoke<IActiveRoom[]>(client.jar, activeRoomsRoute.GET);
}

describe('GET /api/rooms/mine — salas e partidas em andamento', () => {
  it('sem cookie de sala → lista vazia', async () => {
    const result = await mine(new Client('Ninguém'));

    expect(result.status).toBe(200);
    expect(result.body.data).toEqual([]);
  });

  it('lista a sala de espera e a partida em andamento do mesmo navegador, sem session_token', async () => {
    const { code, gameId, players: [ana] } = await startedGame();
    const waiting = await ana.createRoom();

    await rig(gameId, { currentSeat: 2, players: { 0: { score: 30 }, 1: { score: 12 }, 2: { score: 5 } } });

    const result = await mine(ana);
    const list = result.body.data;

    expect(result.status).toBe(200);
    expect(JSON.stringify(result.body)).not.toMatch(/session_token/);
    expect(list.map((item) => item.room.code)).toEqual([waiting.body.data.room.code, code]);

    expect(list[0]).toMatchObject({ game: null, you: { name: 'Ana', is_host: true } });
    expect(list[0].expires_at).not.toBeNull();

    expect(list[1]).toMatchObject({
      you: { seat: 0 },
      game: { id: gameId, current_seat: 2, score_by_team: { A: 35, B: 12 } },
      expires_at: null,
    });
    expect(list[1].players).toHaveLength(4);
  });

  it('não lista partidas encerradas nem salas de espera vencidas', async () => {
    const { gameId, players: [ana] } = await startedGame();
    const waiting = await ana.createRoom();
    const [game] = await db.select().from(games).where(eq(games.id, gameId));

    await db.update(games).set({ status: 'finished' }).where(eq(games.id, gameId));
    await db.update(rooms).set({ status: 'finished' }).where(eq(rooms.id, game.room_id));
    await db.update(rooms).set({ created_at: new Date(Date.now() - 11 * 60 * 1000) }).where(eq(rooms.code, waiting.body.data.room.code));

    expect((await mine(ana)).body.data).toEqual([]);
  });

  it('só mostra as salas do próprio navegador', async () => {
    const { players: [, bruno] } = await startedGame();
    const other = new Client('Eva');

    await other.createRoom();

    const list = (await mine(bruno)).body.data;

    expect(list).toHaveLength(1);
    expect(list[0].you.name).toBe('Bruno');
  });
});
