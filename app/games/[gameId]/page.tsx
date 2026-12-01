import 'server-only';

import type { Metadata } from 'next';
import { dehydrate, Hydrate } from '@tanstack/react-query';
import { notFound } from 'next/navigation';
import { getQueryClient, toQueryResponse } from '@/libs/queryClient';
import { getGameStateRepository } from '@/resources/game/repositories/getGameState';
import { GET_GAME_KEY } from '@/resources/game/services/getGame';
import { GameView } from './view';

export const metadata: Metadata = {
  title: 'Partida · Cross Poker',
};

// Mesa da Partida — só os 4 jogadores (cookie de sessão da Sala dona dela) a veem; qualquer outra
// pessoa recebe 404. A page busca o snapshot no servidor e hidrata o cache para a view, que não repete
// a requisição ao montar (ver page-view-hydration.md).
export default async function GamePage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId: gameIdParam } = await params;
  const gameId = Number(gameIdParam);

  if (!Number.isInteger(gameId) || gameId <= 0) notFound();

  const queryClient = getQueryClient();

  const { data: game } = await queryClient.fetchQuery({
    queryKey: GET_GAME_KEY(gameId),
    queryFn: async () => toQueryResponse(await getGameStateRepository(gameId)),
  });

  if (!game?.you) notFound();

  return (
    <Hydrate state={dehydrate(queryClient)}>
      <GameView gameId={gameId} />
    </Hydrate>
  );
}
