import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Icon } from '@iconify/react';
import { UtilsIf } from '@/components/utils/If';
import { resolveApiMessage } from '@/utils/apiMessage';
import { checkRoomExpiryService } from '../services/checkRoomExpiry';

// Se a checagem disser que a sala ainda está no prazo (relógio do navegador adiantado) ou falhar,
// tenta de novo depois deste intervalo.
const RECHECK_DELAY_MS = 5_000;

/**
 * Cronômetro da sala de espera: conta até `expiresAt` (descontando a diferença entre o relógio do
 * navegador e `serverTime`) e, ao chegar a zero, pede ao servidor que confira o prazo da sala
 * (`POST /api/rooms/[code]/check-expiry`). Se o servidor confirmar que a sala foi encerrada, chama
 * `onClosed` com a mensagem a mostrar.
 */
export function useCheckRoomExpiryLogicData({ roomCode, expiresAt, serverTime, onClosed }: { roomCode: string; expiresAt: string | null; serverTime: string | null; onClosed: (message: string) => void }) {
  // Relógio atualizado a cada segundo: `client` é o do navegador; `server` desconta a diferença
  // medida quando o detalhe da sala chegou (`serverTime`).
  const [clock, setClock] = useState<{ client: number; server: number } | null>(null);
  const nextCheckAtRef = useRef(0);

  const expiresAtMs = expiresAt ? Date.parse(expiresAt) : null;
  const remainingMs = expiresAtMs === null || !clock ? null : Math.max(0, expiresAtMs - clock.server);

  const checkRoomExpiryMutation = useMutation({
    mutationFn: () => checkRoomExpiryService({ code: roomCode }),
    onSuccess: (res) => {
      if (res.data.closed) {
        onClosed(resolveApiMessage(res.message, 'pt-br'));

        return;
      }

      nextCheckAtRef.current = Date.now() + RECHECK_DELAY_MS;
    },
    onError: () => {
      nextCheckAtRef.current = Date.now() + RECHECK_DELAY_MS;
    },
  });

  const {
    mutate: checkRoomExpiry,
    isPending: checkRoomExpiryIsPending,
  } = checkRoomExpiryMutation;

  useEffect(() => {
    if (expiresAtMs === null) return undefined;

    const clockOffsetMs = serverTime ? Date.parse(serverTime) - Date.now() : 0;

    function tick() {
      const client = Date.now();

      setClock({ client, server: client + clockOffsetMs });
    }

    const first = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);

    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [expiresAtMs, serverTime]);

  useEffect(() => {
    if (remainingMs !== 0 || !clock || checkRoomExpiryIsPending || clock.client < nextCheckAtRef.current) return;

    nextCheckAtRef.current = Number.POSITIVE_INFINITY;

    checkRoomExpiry();
  }, [remainingMs, clock, checkRoomExpiryIsPending, checkRoomExpiry]);

  return {
    checkRoomExpiryMutation,
    checkRoomExpiryRemainingMs: remainingMs,
  };
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function CheckRoomExpiryLogicComponent({ logicData }: { logicData: ReturnType<typeof useCheckRoomExpiryLogicData> }) {
  const {
    checkRoomExpiryRemainingMs: remainingMs,
  } = logicData;

  if (remainingMs === null) return null;

  const urgent = remainingMs <= 60_000;

  return (
    <div
      role="timer"
      aria-live="off"
      className={`self-start flex items-center gap-3 rounded-md px-4 py-3 ${urgent ? 'bg-suit-red-deep text-paper' : 'bg-felt-night text-paper/90'}`}
    >
      <Icon
        icon={urgent ? 'lucide:alarm-clock' : 'lucide:hourglass'}
        width={20}
        height={20}
        className={urgent ? 'text-gold' : 'text-paper/70'}
      />

      <UtilsIf
        cases={[
          {
            condition: remainingMs > 0,
            content: () => (
              <span className="text-[14px] leading-snug">
                A sala será encerrada em

                {' '}

                <strong className="font-display text-[18px] tabular-nums">
                  {formatRemaining(remainingMs)}
                </strong>

                {' '}

                se a partida não começar.
              </span>
            ),
          },
          {
            content: () => (
              <span className="text-[14px] leading-snug">
                Tempo esgotado. Encerrando a sala…
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
