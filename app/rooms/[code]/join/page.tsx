import 'server-only';

import type { Metadata } from 'next';
import { dehydrate, Hydrate } from '@tanstack/react-query';
import { notFound, redirect } from 'next/navigation';
import { getQueryClient, toQueryResponse } from '@/libs/queryClient';
import { getRoomStateRepository } from '@/resources/room/repositories/getRoomState';
import { GET_ROOM_KEY } from '@/resources/room/services/getRoom';
import { RoomJoinView } from './view';

export const metadata: Metadata = {
  title: 'Convite para a sala · Cross Poker',
};

// Link de convite — aberto por quem ainda não faz parte da Sala, mas a Sala precisa existir (senão 404).
// Quem já tem sessão nela (abriu o próprio link) vai direto para a sala de espera. A page busca o
// detalhe no servidor e hidrata o cache para a view, que não repete a requisição ao montar (ver
// page-view-hydration.md).
export default async function RoomJoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const roomCode = code.toUpperCase();
  const queryClient = getQueryClient();

  const { data: room } = await queryClient.fetchQuery({
    queryKey: GET_ROOM_KEY(roomCode),
    queryFn: async () => toQueryResponse(await getRoomStateRepository(roomCode)),
  });

  if (!room) notFound();

  if (room.you) redirect(`/rooms/${roomCode}`);

  return (
    <Hydrate state={dehydrate(queryClient)}>
      <RoomJoinView roomCode={roomCode} />
    </Hydrate>
  );
}
