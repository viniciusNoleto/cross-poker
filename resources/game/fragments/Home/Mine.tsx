'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import { UtilsFor } from '@/components/utils/For';
import { UtilsIf } from '@/components/utils/If';
import { ActionButton } from '@/resources/game/components/ActionButton';
import { Card } from '@/resources/game/components/Card';
import { getActiveRoomsService, GET_ACTIVE_ROOMS_KEY } from '@/resources/room/services/getActiveRooms';
import type { IActiveRoom } from '@/resources/room/models/ActiveRoom';
import { TOTAL_SEATS } from '@/src/shared/constants/game';

const PREVIEW_LIMIT = 3;

function isYourTurn(activeRoom: IActiveRoom) {
  return !!activeRoom.game && activeRoom.game.current_seat === activeRoom.you.seat;
}

function statusOf(activeRoom: IActiveRoom) {
  if (!activeRoom.game) return `Esperando · ${activeRoom.players.length} de ${TOTAL_SEATS} na mesa`;

  if (isYourTurn(activeRoom)) return 'Sua vez de jogar';

  const turnPlayer = activeRoom.players.find((player) => player.seat === activeRoom.game!.current_seat);

  return `Vez de ${turnPlayer?.name ?? '—'}`;
}

function hrefOf(activeRoom: IActiveRoom) {
  return activeRoom.game ? `/games/${activeRoom.game.id}` : `/rooms/${activeRoom.room.code}`;
}

/**
 * Home section that leads to "Minhas partidas" (/mine). It reads this browser's own tables (the
 * same request as the page), so a visitor who is already playing sees them right here — with the
 * ones waiting for their move first — and can jump straight back to the table.
 */
export function HomeMine() {
  const {
    data: activeRoomsData,
  } = useQuery({
    queryKey: GET_ACTIVE_ROOMS_KEY,
    queryFn: ({ signal }) => getActiveRoomsService({ signal }),
    refetchInterval: 20_000,
  });

  const activeRooms = [...(activeRoomsData?.data ?? [])]
    .sort((a, b) => Number(isYourTurn(b)) - Number(isYourTurn(a)));
  const yourTurnCount = activeRooms.filter(isYourTurn).length;
  const preview = activeRooms.slice(0, PREVIEW_LIMIT);

  return (
    <section
      id="mine"
      className="bg-gold text-gold-ink home-frame py-[clamp(96px,14vw,200px)] grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-12 items-center"
      aria-labelledby="mine-title"
    >
      <div className="lg:col-span-5 flex flex-col items-start gap-7">
        <h2
          id="mine-title"
          data-reveal
          className="font-display font-normal text-[clamp(2.5rem,1.4rem+3.6vw,4.5rem)] leading-[0.95] tracking-[-0.02em]"
        >
          Suas mesas
        </h2>

        <p
          data-reveal
          style={{ '--i': 1 } as React.CSSProperties}
          className="text-[1.1875rem] leading-[1.55] max-w-[40ch]"
        >
          {activeRooms.length === 0
            ? 'Fechou a aba no meio da partida? As salas e partidas em que você está sentado ficam guardadas neste navegador, e você volta a qualquer uma delas por aqui.'
            : `Você está sentado em ${activeRooms.length === 1 ? 'uma mesa' : `${activeRooms.length} mesas`} agora${yourTurnCount > 0 ? `, e ${yourTurnCount === 1 ? 'uma delas espera' : `${yourTurnCount} delas esperam`} a sua jogada` : ''}.`}
        </p>

        <div
          data-reveal
          style={{ '--i': 2 } as React.CSSProperties}
        >
          <ActionButton
            href="/mine"
            label="Ver minhas partidas"
            tone="ink"
            size="lg"
            icon="lucide:arrow-right"
          />
        </div>
      </div>

      <div className="lg:col-start-7 lg:col-span-6">
        <UtilsIf
          cases={[
            {
              condition: preview.length > 0,
              content: () => (
                <ul className="flex flex-col gap-2">
                  <UtilsFor
                    each={preview}
                    eachKey={({ item }) => item.room.id}
                  >
                    {({ item }) => (
                      <li>
                        <Link
                          href={hrefOf(item)}
                          className={`group flex items-center gap-6 px-6 py-5 transition-colors duration-200 ${isYourTurn(item) ? 'bg-ink text-paper hover:bg-black' : 'bg-paper text-ink hover:bg-paper-face'}`}
                        >
                          <span className="font-display text-[clamp(1.75rem,1.3rem+1.6vw,2.5rem)] leading-none tracking-widest tabular-nums">
                            {item.room.code}
                          </span>

                          <span className="text-[1.0625rem]">
                            {statusOf(item)}
                          </span>

                          <Icon
                            icon="lucide:arrow-right"
                            className="ml-auto w-6 h-6 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    )}
                  </UtilsFor>

                  <UtilsIf condition={activeRooms.length > PREVIEW_LIMIT}>
                    {() => (
                      <li className="pt-2 text-[1rem]">
                        {`E mais ${activeRooms.length - PREVIEW_LIMIT} em Minhas partidas.`}
                      </li>
                    )}
                  </UtilsIf>
                </ul>
              ),
            },
            {
              content: () => (
                <div
                  className="relative h-64 flex justify-center"
                  aria-hidden="true"
                >
                  <UtilsFor
                    each={[-3, -1, 1, 3]}
                    eachKey={({ item }) => item}
                  >
                    {({ item: offset }) => (
                      <div
                        className="absolute top-8"
                        style={{
                          left: `calc(50% + ${offset * 38}px - 34px)`,
                          rotate: `${offset * 4}deg`,
                        } as React.CSSProperties}
                      >
                        <Card
                          card={null}
                          size="lg"
                        />
                      </div>
                    )}
                  </UtilsFor>
                </div>
              ),
            },
          ]}
        />
      </div>
    </section>
  );
}
