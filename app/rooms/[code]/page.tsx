import 'server-only';

import type { Metadata } from 'next';
import { dehydrate, Hydrate } from '@tanstack/react-query';
import { notFound, redirect } from 'next/navigation';
import { getQueryClient, toQueryResponse } from '@/libs/queryClient';
import { getRoomStateRepository } from '@/resources/room/repositories/getRoomState';
import { GET_ROOM_KEY } from '@/resources/room/services/getRoom';
import { ERoomStatus } from '@/resources/room/enums/ERoomStatus';
import { RoomView } from './view';
import { TOTAL_SEATS } from '@/src/shared/constants/game';

export const metadata: Metadata = {
  title: 'Sala de espera · Cross Poker',
};

// Sala de espera — só para quem faz parte dela. A page busca o detalhe no servidor, decide o acesso e
// hidrata o cache para a view, que não repete a requisição ao montar (ver page-view-hydration.md).
export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const roomCode = code.toUpperCase();
  const queryClient = getQueryClient();

  const { data: room } = await queryClient.fetchQuery({
    queryKey: GET_ROOM_KEY(roomCode),
    queryFn: async () => toQueryResponse(await getRoomStateRepository(roomCode)),
  });

  if (!room) notFound();

  if (!room.you) {
    if (room.room.status === ERoomStatus.WAITING && room.players.length < TOTAL_SEATS) redirect(`/rooms/${roomCode}/join`);

    notFound();
  }

  return (
    <Hydrate state={dehydrate(queryClient)}>
      <RoomView roomCode={roomCode} />
    </Hydrate>
  );
}
