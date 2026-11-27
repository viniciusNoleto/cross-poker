import type { IRoom } from './Room';

export interface IRoomPlayer {
  id: number;
  room_id: number;
  name: string;
  seat: number;
  is_host: boolean;
  connected_at: string | null;
  created_at: string | null;
}

export interface IRoomState {
  room: IRoom;
  players: IRoomPlayer[];
  you: IRoomPlayer | null;
  game_id: number | null;
  // Quando a sala de espera é encerrada se a partida não começar (null quando não está esperando).
  expires_at: string | null;
  // Hora do servidor na resposta — o cronômetro desconta a diferença para o relógio do navegador.
  server_time: string;
}
