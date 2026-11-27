'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { UtilsFor } from '@/components/utils/For';
import { UtilsIf } from '@/components/utils/If';
import { ActionButton } from '@/resources/game/components/ActionButton';
import { getRoomService, GET_ROOM_KEY } from '@/resources/room/services/getRoom';
import { JoinRoomByInviteLogicComponent, useJoinRoomByInviteLogicData } from '@/resources/room/logics/JoinRoomByInvite';
import { ERoomStatus } from '@/resources/room/enums/ERoomStatus';
import { TOTAL_SEATS } from '@/src/shared/constants/game';

export function RoomJoinView({ roomCode }: { roomCode: string }) {
  const router = useRouter();

  const {
    data: roomData,
  } = useQuery({
    queryKey: GET_ROOM_KEY(roomCode),
    queryFn: ({ signal }) => getRoomService({ signal, code: roomCode }),
    // Já vem hidratado pela page (server side).
    refetchOnMount: false,
  });

  const state = roomData?.data;
  const players = state?.players ?? [];
  const isWaiting = state?.room.status === ERoomStatus.WAITING;
  const isFull = players.length >= TOTAL_SEATS;

  const joinRoomByInviteLogicData = useJoinRoomByInviteLogicData({
    roomCode,
    onSuccess: () => router.push(`/rooms/${roomCode}`),
  });

  return (
    <main className="felt-surface relative flex flex-1 flex-col min-h-dvh px-4 md:px-8 pb-12">
      <header className="flex items-center justify-between gap-4 pt-5 md:pt-7">
        <Link
          href="/"
          className="flex items-center gap-3 text-paper"
        >
          <Image
            src="/icon.svg"
            alt=""
            width={38}
            height={38}
            className="rounded-md"
          />

          <span className="font-display text-[1.375rem]">
            Cross Poker
          </span>
        </Link>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-10 items-center pt-10 lg:pt-0 max-w-6xl w-full mx-auto">
        <div className="lg:col-span-6 flex flex-col gap-6">
          <span
            className="flex items-center gap-3 text-[1.375rem] leading-none"
            aria-hidden="true"
          >
            <span className="text-suit-red">
              ♥
            </span>

            <span className="text-paper/70">
              ♠
            </span>

            <span className="text-suit-red">
              ♦
            </span>

            <span className="text-paper/70">
              ♣
            </span>
          </span>

          <h1 className="font-display font-normal text-paper text-[clamp(2.75rem,1.6rem+4vw,5rem)] leading-[0.95] tracking-[-0.02em]">
            Você foi convidado para a mesa.
          </h1>

          <p className="text-paper text-[1.125rem] leading-[1.55] max-w-[38ch]">
            Diga como quer ser chamado e sente-se. A partida começa quando os quatro lugares estiverem ocupados.
          </p>

          <div className="flex items-center gap-3 text-paper/85 text-[15px]">
            <span className="font-display text-paper text-[1.75rem] leading-none tracking-[0.14em] tabular-nums">
              {roomCode}
            </span>

            <UtilsIf condition={!!state}>
              {() => (
                <span className="tabular-nums">
                  {`· ${players.length} de ${TOTAL_SEATS} na mesa`}
                </span>
              )}
            </UtilsIf>
          </div>

          <UtilsIf condition={players.length > 0}>
            {() => (
              <ul className="flex flex-wrap gap-2">
                <UtilsFor
                  each={players}
                  eachKey={({ item }) => item.id}
                >
                  {({ item: player }) => (
                    <li className="relative bg-paper text-ink pl-4 pr-3 py-1.5 text-[15px]">
                      <span
                        className={`absolute left-0 top-0 bottom-0 w-1 ${player.seat % 2 === 0 ? 'bg-team-a' : 'bg-team-b'}`}
                        aria-hidden="true"
                      />

                      {player.name}
                    </li>
                  )}
                </UtilsFor>
              </ul>
            )}
          </UtilsIf>
        </div>

        <div
          className="lg:col-start-8 lg:col-span-5 w-full bg-paper text-ink px-6 py-7 md:px-8 md:py-8 border-t-4 border-gold shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)]"
          role="dialog"
          aria-labelledby="convite-titulo"
        >
          <p
            id="convite-titulo"
            className="font-display text-[1.875rem] leading-none"
          >
            Entrar na sala
          </p>

          <div className="mt-6">
            <UtilsIf
              cases={[
                {
                  condition: !isWaiting,
                  content: () => (
                    <InviteUnavailable message="A partida desta sala já começou." />
                  ),
                },
                {
                  condition: isFull,
                  content: () => (
                    <InviteUnavailable message="Esta sala já está cheia." />
                  ),
                },
                {
                  content: () => (
                    <JoinRoomByInviteLogicComponent logicData={joinRoomByInviteLogicData} />
                  ),
                },
              ]}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

function InviteUnavailable({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-ink text-[16px] leading-normal">
        {message}
      </p>

      <ActionButton
        href="/"
        label="Criar uma sala"
        tone="ink"
        size="md"
        icon="lucide:plus"
        fullWidth
      />
    </div>
  );
}
