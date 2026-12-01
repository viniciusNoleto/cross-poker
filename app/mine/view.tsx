'use client';

import { useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { UtilsFor } from '@/components/utils/For';
import { UtilsIf } from '@/components/utils/If';
import { ActionButton } from '@/resources/game/components/ActionButton';
import { Card } from '@/resources/game/components/Card';
import { SoundToggle } from '@/resources/game/components/SoundToggle';
import { teamForSeat } from '@/resources/game/models/Team';
import { ETeam } from '@/resources/game/enums/ETeam';
import { RoomTable } from '@/resources/room/components/RoomTable';
import { getActiveRoomsService, GET_ACTIVE_ROOMS_KEY } from '@/resources/room/services/getActiveRooms';
import type { IActiveRoom } from '@/resources/room/models/ActiveRoom';
import { TOTAL_SEATS } from '@/src/shared/constants/game';
import '@/resources/game/fragments/Home/home.css';

const NAV_LINKS = [
  { href: '/', label: 'Início' },
  { href: '/#how-to-play', label: 'Como se joga' },
  { href: '/#hands', label: 'As mãos' },
];

const EASE_DEAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

const noopSubscribe = () => () => {};

// Horário no fuso do navegador. No servidor (e na hidratação) devolve null: o fuso do servidor pode
// ser outro, e o texto divergente quebraria a hidratação — o horário aparece logo após montar.
function useLocalTime(iso: string | null) {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);

  if (!iso || !isClient) return null;

  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function isYourTurn(activeRoom: IActiveRoom) {
  return !!activeRoom.game && activeRoom.game.current_seat === activeRoom.you.seat;
}

// Each table lands like a dealt card, once, as it scrolls into view.
function Tile({ index, children }: { index: number; children: React.ReactNode }) {
  const reduce = !!useReducedMotion();

  return (
    <motion.li
      className="flex flex-col gap-5"
      initial={reduce ? false : { opacity: 0, y: 28, rotate: -1.5 }}
      whileInView={{ opacity: 1, y: 0, rotate: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.7, delay: (index % 3) * 0.08, ease: EASE_DEAL }}
    >
      {children}
    </motion.li>
  );
}

function RoomCode({ code }: { code: string }) {
  return (
    <span className="font-display text-[clamp(2rem,1.6rem+1.4vw,2.75rem)] leading-none tracking-widest tabular-nums">
      <span className="sr-only">
        Sala
      </span>

      {code}
    </span>
  );
}

function GameTile({ activeRoom, index }: { activeRoom: IActiveRoom; index: number }) {
  const game = activeRoom.game!;
  const yourTeam = teamForSeat(activeRoom.you.seat);
  const otherTeam = yourTeam === ETeam.A ? ETeam.B : ETeam.A;
  const yourTurn = isYourTurn(activeRoom);
  const turnPlayer = activeRoom.players.find((player) => player.seat === game.current_seat);
  const yourScore = game.score_by_team[yourTeam];
  const otherScore = game.score_by_team[otherTeam];

  return (
    <Tile index={index}>
      <RoomTable
        activeRoom={activeRoom}
        highlight={yourTurn}
      >
        <RoomCode code={activeRoom.room.code} />

        <span
          className="flex items-baseline gap-3 font-display text-[1.75rem] leading-none tabular-nums"
          aria-label={`Sua dupla ${yourScore} pontos, a outra dupla ${otherScore}`}
        >
          <span className="text-gold">
            {yourScore}
          </span>

          <span className="text-[1rem] text-paper/70">
            ×
          </span>

          <span>
            {otherScore}
          </span>
        </span>
      </RoomTable>

      <div className="flex items-center justify-between gap-4">
        <p className={`font-display text-[1.375rem] leading-tight ${yourTurn ? 'text-gold' : ''}`}>
          {yourTurn ? 'Sua vez de jogar' : `Vez de ${turnPlayer?.name ?? '—'}`}
        </p>

        <ActionButton
          href={`/games/${game.id}`}
          label={yourTurn ? 'Jogar' : 'Abrir'}
          tone={yourTurn ? 'gold' : 'paper'}
          size="md"
          icon="lucide:arrow-right"
        />
      </div>
    </Tile>
  );
}

function RoomTile({ activeRoom, index }: { activeRoom: IActiveRoom; index: number }) {
  const expiresAt = useLocalTime(activeRoom.expires_at);
  const missing = TOTAL_SEATS - activeRoom.players.length;

  return (
    <Tile index={index}>
      <RoomTable activeRoom={activeRoom}>
        <RoomCode code={activeRoom.room.code} />

        <UtilsIf condition={!!expiresAt}>
          {() => (
            <span className="text-[0.9375rem] text-paper/80">
              {`Fecha às ${expiresAt} se não começar`}
            </span>
          )}
        </UtilsIf>
      </RoomTable>

      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <p className="font-display text-[1.375rem] leading-tight">
            {missing === 1 ? 'Falta 1 jogador' : `Faltam ${missing} jogadores`}
          </p>

          <p className="text-[0.9375rem] text-paper/80">
            {activeRoom.you.is_host ? 'Você é o anfitrião' : 'O anfitrião começa a partida'}
          </p>
        </div>

        <ActionButton
          href={`/rooms/${activeRoom.room.code}`}
          label="Abrir"
          tone="paper"
          size="md"
          icon="lucide:arrow-right"
        />
      </div>
    </Tile>
  );
}

function EmptyTable() {
  return (
    <section
      className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-12 items-center"
      aria-labelledby="empty-title"
    >
      <div className="lg:col-span-6 flex flex-col items-start gap-7">
        <h2
          id="empty-title"
          className="font-display font-normal text-[clamp(2.5rem,1.4rem+3.6vw,4.5rem)] leading-[0.95] tracking-[-0.02em]"
        >
          Nenhuma mesa aberta
        </h2>

        <p className="text-[1.1875rem] leading-[1.55] max-w-[40ch]">
          Este navegador não está sentado em nenhuma sala ou partida agora. Crie uma sala e mande o código para três amigos.
        </p>

        <ActionButton
          href="/#play"
          label="Criar ou entrar numa sala"
          tone="gold"
          size="lg"
          icon="lucide:arrow-right"
        />
      </div>

      <div
        className="lg:col-start-8 lg:col-span-5 flex justify-center"
        aria-hidden="true"
      >
        <div className="relative w-90 h-64">
          <UtilsFor
            each={[-2, -1, 0, 1, 2]}
            eachKey={({ item }) => item}
          >
            {({ item: offset }) => (
              <div
                className="absolute left-1/2 top-10 -ml-8.5"
                style={{ transform: `translateX(${offset * 52}px) translateY(${Math.abs(offset) * 10}px) rotate(${offset * 9}deg)` }}
              >
                <Card
                  card={null}
                  size="lg"
                />
              </div>
            )}
          </UtilsFor>
        </div>
      </div>
    </section>
  );
}

export function MineView() {
  const {
    data: activeRoomsData,
  } = useQuery({
    queryKey: GET_ACTIVE_ROOMS_KEY,
    queryFn: ({ signal }) => getActiveRoomsService({ signal }),
    // Já vem hidratado pela page (server side); depois disso atualiza de tempos em tempos (vez e placar).
    refetchOnMount: false,
    refetchInterval: 20_000,
  });

  const activeRooms = activeRoomsData?.data ?? [];
  // A sua vez primeiro: é a mesa que está esperando por você.
  const playing = activeRooms
    .filter((activeRoom) => !!activeRoom.game)
    .sort((a, b) => Number(isYourTurn(b)) - Number(isYourTurn(a)));
  const waiting = activeRooms.filter((activeRoom) => !activeRoom.game);
  const yourTurnCount = playing.filter(isYourTurn).length;
  const summary = activeRooms.length === 0
    ? 'As mesas em que você se senta ficam guardadas neste navegador.'
    : [
      [
        playing.length > 0 ? `${playing.length} ${playing.length === 1 ? 'partida em andamento' : 'partidas em andamento'}` : null,
        waiting.length > 0 ? `${waiting.length} ${waiting.length === 1 ? 'sala esperando jogadores' : 'salas esperando jogadores'}` : null,
      ].filter(Boolean).join(' e '),
      yourTurnCount > 0 ? (yourTurnCount === 1 ? 'Uma delas espera a sua jogada.' : `${yourTurnCount} delas esperam a sua jogada.`) : null,
    ].filter(Boolean).join('. ').replace(/^./, (letter) => letter.toUpperCase()).replace(/([^.])$/, '$1.');

  return (
    <div className="felt-surface-deep flex-1 flex flex-col min-h-dvh text-paper">
      <nav
        className="home-frame flex items-center justify-between gap-6 pt-5 md:pt-7"
        aria-label="Principal"
      >
        <Link
          href="/"
          className="flex items-center gap-3 text-paper"
        >
          <Image
            src="/icon.svg"
            alt=""
            width={40}
            height={40}
            className="rounded-md"
            priority
          />

          <span className="font-display text-[1.375rem] font-medium">
            Cross Poker
          </span>
        </Link>

        <div className="hidden md:flex items-center gap-8 text-[1.0625rem]">
          <UtilsFor
            each={NAV_LINKS}
            eachKey={({ item }) => item.href}
          >
            {({ item }) => (
              <Link
                href={item.href}
                className="home-link decoration-paper/30"
              >
                {item.label}
              </Link>
            )}
          </UtilsFor>
        </div>

        <div className="flex items-center gap-2">
          <SoundToggle />

          <ActionButton
            href="/#play"
            label="Nova sala"
            tone="gold"
            size="md"
            icon="lucide:plus"
          />
        </div>
      </nav>

      <main className="home-frame flex-1 flex flex-col gap-14 pt-14 md:pt-20 pb-24">
        <div className="flex flex-col gap-5">
          <h1 className="font-display italic font-normal text-[clamp(3.25rem,1.8rem+5vw,6rem)] leading-[0.92] tracking-[-0.02em]">
            Minhas partidas
          </h1>

          <p className="text-[1.1875rem] leading-normal max-w-[46ch]">
            {summary}
          </p>
        </div>

        <UtilsIf
          cases={[
            {
              condition: activeRooms.length === 0,
              content: () => <EmptyTable />,
            },
            {
              content: () => (
                <section
                  className="flex flex-col gap-8"
                  aria-labelledby="tables-title"
                >
                  <h2
                    id="tables-title"
                    className="sr-only"
                  >
                    Suas mesas
                  </h2>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-14">
                    <UtilsFor
                      each={[...playing, ...waiting]}
                      eachKey={({ item }) => item.room.id}
                    >
                      {({ item, index }) => (
                        <UtilsIf
                          cases={[
                            {
                              condition: !!item.game,
                              content: () => (
                                <GameTile
                                  activeRoom={item}
                                  index={index}
                                />
                              ),
                            },
                            {
                              content: () => (
                                <RoomTile
                                  activeRoom={item}
                                  index={index}
                                />
                              ),
                            },
                          ]}
                        />
                      )}
                    </UtilsFor>
                  </ul>
                </section>
              ),
            },
          ]}
        />
      </main>

      <footer className="home-frame flex flex-wrap items-center justify-between gap-4 py-8 text-[0.9375rem] bg-felt-night">
        <p>
          A lista se atualiza sozinha a cada 20 segundos.
        </p>

        <Link
          href="/"
          className="home-link decoration-paper/40"
        >
          Voltar ao início
        </Link>
      </footer>
    </div>
  );
}
