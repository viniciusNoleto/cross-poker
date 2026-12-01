// Métricas de negócio do jogo (OpenTelemetry → Prometheus) e o log de "partida encerrada" (→ Loki).
// Substituem as consultas que o Grafana fazia direto nas tabelas do jogo: nada aqui lê o banco.
//
// Cardinalidade: nenhum id de sala/partida ou nome de jogador vira atributo de métrica — só enums
// (tipo de ação, combinação, motivo do fim, equipe). Ids aparecem apenas no log de encerramento.
import 'server-only';

import { DURATION_BUCKETS_S, lazy, log, meter } from './telemetry';
import { scoreByTeam, winningTeam } from '../resources/game/models/Turn';
import { EActionType } from '../resources/game/enums/EActionType';
import { ECombo } from '../resources/game/enums/ECombo';
import { EFinishReason } from '../resources/game/enums/EFinishReason';
import { ETeam } from '../resources/game/enums/ETeam';

// Partidas e turnos duram minutos, não milissegundos.
const LONG_DURATION_BUCKETS_S = [5, 15, 30, 60, 120, 300, 600, 900, 1200, 1800, 2700, 3600, 5400];

const POINTS_BUCKETS = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000];

const instruments = lazy(() => {
  const m = meter();

  return {
    roomsCreated: m.createCounter('cross_poker.rooms.created', { description: 'Salas criadas.' }),
    roomsJoined: m.createCounter('cross_poker.rooms.joined', { description: 'Jogadores que entraram numa sala (sem contar o anfitrião).' }),
    roomsExpired: m.createCounter('cross_poker.rooms.expired', { description: 'Salas excluídas por não iniciarem a partida no prazo.' }),
    gamesStarted: m.createCounter('cross_poker.games.started', { description: 'Partidas iniciadas.' }),
    gamesFinished: m.createCounter('cross_poker.games.finished', { description: 'Partidas encerradas, por motivo e resultado.' }),
    gameDuration: m.createHistogram('cross_poker.game.duration', {
      description: 'Duração das partidas, do início ao encerramento.',
      unit: 's',
      advice: { explicitBucketBoundaries: LONG_DURATION_BUCKETS_S },
    }),
    actions: m.createCounter('cross_poker.actions', { description: 'Ações concluídas (Jogada, Descarte, Troca).' }),
    melds: m.createCounter('cross_poker.melds', { description: 'Jogadas concluídas, por combinação.' }),
    turnDuration: m.createHistogram('cross_poker.turn.duration', {
      description: 'Tempo entre a ação anterior da partida e a ação concluída.',
      unit: 's',
      advice: { explicitBucketBoundaries: [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1800, 3600] },
    }),
    meldPoints: m.createHistogram('cross_poker.meld.points', {
      description: 'Pontos de cada Jogada, por combinação.',
      advice: { explicitBucketBoundaries: POINTS_BUCKETS },
    }),
    rateLimited: m.createCounter('cross_poker.rate_limited', { description: 'Requisições recusadas pelo rate limit (429), por escopo.' }),
    sweeperDuration: m.createHistogram('cross_poker.sweeper.duration', {
      description: 'Duração de cada passada da rotina de inatividade (partidas paradas e salas vencidas).',
      unit: 's',
      advice: { explicitBucketBoundaries: DURATION_BUCKETS_S },
    }),
  };
});

type FinishedPlayer = { seat: number; score: number };

export const gameMetrics = {
  /**
   * Cria as séries dos contadores de negócio com valor 0, para cada combinação dos enums, quando o
   * servidor sobe. Sem isso a série só nasce no primeiro evento, já valendo 1, e o `increase()` do
   * Prometheus não conta esse primeiro evento (não há o 0 anterior para comparar). Chamado uma vez
   * por processo por `startObservability`.
   */
  prime() {
    const counters = instruments();
    const winners = [...Object.values(ETeam), 'tie'];

    counters.roomsCreated.add(0);
    counters.roomsJoined.add(0);
    counters.roomsExpired.add(0);
    counters.gamesStarted.add(0);

    for (const reason of Object.values(EFinishReason)) {
      for (const winner of winners) counters.gamesFinished.add(0, { 'game.finish_reason': reason, 'game.winner': winner });
    }

    for (const type of [EActionType.MELD, EActionType.DISCARD, EActionType.SWAP]) counters.actions.add(0, { 'action.type': type });

    for (const combo of Object.values(ECombo)) counters.melds.add(0, { 'meld.combo': combo });
  },

  roomCreated() {
    instruments().roomsCreated.add(1);
  },

  roomJoined() {
    instruments().roomsJoined.add(1);
  },

  roomExpired() {
    instruments().roomsExpired.add(1);
  },

  gameStarted() {
    instruments().gamesStarted.add(1);
  },

  /** Ação concluída. `previousActionAt` = última ação da partida antes desta (ou o início dela). */
  actionCompleted({ type, previousActionAt }: { type: `${EActionType}`; previousActionAt: Date | null }) {
    instruments().actions.add(1, { 'action.type': type });

    if (previousActionAt) {
      instruments().turnDuration.record(Math.max(0, Date.now() - previousActionAt.getTime()) / 1000, { 'action.type': type });
    }
  },

  meldScored({ combo, points }: { combo: string; points: number }) {
    instruments().melds.add(1, { 'meld.combo': combo });
    instruments().meldPoints.record(points, { 'meld.combo': combo });
  },

  gameFinished({ gameId, reason, players, startedAt }: { gameId: number; reason: `${EFinishReason}`; players: FinishedPlayer[]; startedAt: Date | null }) {
    const winner = winningTeam(players) ?? 'tie';
    const scores = scoreByTeam(players);
    const durationS = startedAt ? Math.max(0, Date.now() - startedAt.getTime()) / 1000 : null;

    instruments().gamesFinished.add(1, { 'game.finish_reason': reason, 'game.winner': winner });

    if (durationS !== null) instruments().gameDuration.record(durationS, { 'game.finish_reason': reason });

    log('info', 'Partida encerrada', {
      'game.id': gameId,
      'game.finish_reason': reason,
      'game.winner': winner,
      'game.score.a': scores.A,
      'game.score.b': scores.B,
      ...(durationS !== null ? { 'game.duration_s': Math.round(durationS) } : {}),
    });
  },

  rateLimited(scope: string) {
    instruments().rateLimited.add(1, { 'rate_limit.scope': scope });
  },

  sweeperRan(durationMs: number) {
    instruments().sweeperDuration.record(durationMs / 1000);
  },
};
