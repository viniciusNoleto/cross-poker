import 'server-only';

import type { Metadata } from 'next';
import { dehydrate, Hydrate } from '@tanstack/react-query';
import { getQueryClient, toQueryResponse } from '@/libs/queryClient';
import { getActiveRoomsRepository } from '@/resources/room/repositories/getActiveRooms';
import { GET_ACTIVE_ROOMS_KEY } from '@/resources/room/services/getActiveRooms';
import { MineView } from './view';

export const metadata: Metadata = {
  title: 'Minhas partidas · Cross Poker',
};

// Salas de espera e Partidas em andamento de quem abre a página (pelos cookies de Sala do navegador).
// A page busca a lista no servidor e hidrata o cache para a view, que não repete a requisição ao montar.
export default async function MinePage() {
  const queryClient = getQueryClient();

  await queryClient.fetchQuery({
    queryKey: GET_ACTIVE_ROOMS_KEY,
    queryFn: async () => toQueryResponse(await getActiveRoomsRepository()),
  });

  return (
    <Hydrate state={dehydrate(queryClient)}>
      <MineView />
    </Hydrate>
  );
}
