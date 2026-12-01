import type { ETeam } from '../../game/enums/ETeam';
import type { IRoom } from './Room';
import type { IRoomPlayer } from './RoomPlayer';

// Partida em andamento de uma Sala, resumida para a lista "Minhas partidas" (sem mãos nem pilhas).
export interface IActiveRoomGame {
  id: number;
  current_seat: number;
  score_by_team: Record<`${ETeam}`, number>;
  last_action_at: string | null;
  created_at: string | null;
}

// Uma Sala em que quem faz a requisição está sentado (cookie da Sala) e que ainda não terminou:
// esperando jogadores (`game` null) ou com uma Partida em andamento.
export interface IActiveRoom {
  room: IRoom;
  players: IRoomPlayer[];
  you: IRoomPlayer;
  game: IActiveRoomGame | null;
  // Quando a sala de espera é encerrada se a partida não começar (null quando não está esperando).
  expires_at: string | null;
}
