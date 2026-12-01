import 'server-only';

import { publish } from '@/libs/realtimeHub';
import { IPendingSwap } from '@/resources/game/models/Swap';
import { getCurrentGamePlayerRepository } from '@/resources/game/repositories/getCurrentGamePlayer';
import { chooseSwapRepository } from '@/resources/game/repositories/chooseSwap';
import { NextResponse } from 'next/server';
import { reportError } from '@/libs/observability';
import { gameMetrics } from '@/libs/gameMetrics';
import { EActionType } from '@/resources/game/enums/EActionType';
import { isRateLimited, rateLimitResponse } from '@/libs/rateLimiter';

export async function POST(request: Request, { params }: { params: Promise<{ gameId: string }> }) {
  try {
    const retryAfter = await isRateLimited({ scope: 'POST /api/games/[gameId]/swap/choose' });

    if (retryAfter) return rateLimitResponse(retryAfter);

    const { gameId: gameIdParam } = await params;
    const gameId = Number(gameIdParam);
    const body = await request.json();
    const cards: string[] = Array.isArray(body.cards) ? body.cards : [];

    const { game, room, roomPlayer, gamePlayer } = await getCurrentGamePlayerRepository(gameId);

    if (!game || !room) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Partida não encontrada.', 'es-mx': 'Partida no encontrada.', 'en-us': 'Game not found.' }, data: null }, { status: 404 });
    }

    if (!roomPlayer || !gamePlayer) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Você não é um jogador desta partida.', 'es-mx': 'No eres un jugador de esta partida.', 'en-us': 'You are not a player in this game.' }, data: null }, { status: 403 });
    }

    const pendingSwap = game.pending_swap as IPendingSwap | null;

    if (!pendingSwap) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Não há troca em andamento.', 'es-mx': 'No hay ningún intercambio en curso.', 'en-us': 'There is no swap in progress.' }, data: null }, { status: 409 });
    }

    const isInitiator = pendingSwap.initiator_seat === gamePlayer.seat;
    const isPartner = pendingSwap.partner_seat === gamePlayer.seat;

    if (!isInitiator && !isPartner) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Você não é participante desta troca.', 'es-mx': 'No eres participante de este intercambio.', 'en-us': 'You are not a participant in this swap.' }, data: null }, { status: 403 });
    }

    const hand = gamePlayer.hand as string[];
    const uniqueCards = new Set(cards);

    const validCards = cards.length === pendingSwap.quantity
      && uniqueCards.size === cards.length
      && cards.every((cardId) => hand.includes(cardId));

    if (!validCards) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Seleção de cartas inválida.', 'es-mx': 'Selección de cartas inválida.', 'en-us': 'Invalid card selection.' }, data: null }, { status: 422 });
    }

    const alreadyChosenPreCheck = isInitiator ? pendingSwap.initiator_cards !== null : pendingSwap.partner_cards !== null;

    if (alreadyChosenPreCheck) {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Você já escolheu suas cartas para esta troca.', 'es-mx': 'Ya elegiste tus cartas para este intercambio.', 'en-us': 'You already chose your cards for this swap.' }, data: null }, { status: 409 });
    }

    // From here on the write is atomic (`SELECT ... FOR UPDATE`): both partners may submit almost
    // at the same time — see `chooseSwapRepository`.
    const outcome = await chooseSwapRepository({ gameId, seat: gamePlayer.seat, cards });

    if (outcome.kind === 'no-swap') {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Não há troca em andamento.', 'es-mx': 'No hay ningún intercambio en curso.', 'en-us': 'There is no swap in progress.' }, data: null }, { status: 409 });
    }

    if (outcome.kind === 'not-participant') {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Você não é participante desta troca.', 'es-mx': 'No eres participante de este intercambio.', 'en-us': 'You are not a participant in this swap.' }, data: null }, { status: 403 });
    }

    if (outcome.kind === 'already-chosen') {
      return NextResponse.json({ success: false, message: { 'pt-br': 'Você já escolheu suas cartas para esta troca.', 'es-mx': 'Ya elegiste tus cartas para este intercambio.', 'en-us': 'You already chose your cards for this swap.' }, data: null }, { status: 409 });
    }

    publish(`game:${gameId}`);

    if (outcome.kind === 'completed') {
      gameMetrics.actionCompleted({ type: EActionType.SWAP, previousActionAt: outcome.previousActionAt });

      if (outcome.finished) gameMetrics.gameFinished({ gameId, ...outcome.finished });
    }

    return NextResponse.json({
      success: true,
      message: { 'pt-br': 'Cartas escolhidas com sucesso.', 'es-mx': 'Cartas elegidas con éxito.', 'en-us': 'Cards chosen successfully.' },
      data: { waiting_for_partner: outcome.kind === 'waiting-for-partner' },
    });
  } catch (e) {
    reportError(e, { source: 'route', route: '/api/games/[gameId]/swap/choose', method: 'POST' });

    return NextResponse.json({ success: false, message: { 'pt-br': 'Erro ao confirmar a troca.', 'es-mx': 'Error al confirmar el intercambio.', 'en-us': 'Error confirming the swap.' }, data: null }, { status: 500 });
  }
}
