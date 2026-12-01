import type { ReactNode } from 'react';
import { UtilsFor } from '@/components/utils/For';
import { UtilsIf } from '@/components/utils/If';
import { CrossLogo } from '@/resources/game/components/Card';
import { teamForSeat } from '@/resources/game/models/Team';
import { ETeam } from '@/resources/game/enums/ETeam';
import type { IActiveRoom } from '../models/ActiveRoom';
import { TOTAL_SEATS } from '@/src/shared/constants/game';

// Same order as the game table (`SEAT_POSITIONS` in app/games/[gameId]/view.tsx): you at the bottom,
// then clockwise — left, partner on top, right. The side chairs are written along the table edge.
const PLACEMENT = [
  'bottom-3 left-1/2 -translate-x-1/2',
  'left-3 top-1/2 -translate-y-1/2 [writing-mode:vertical-rl] rotate-180',
  'top-3 left-1/2 -translate-x-1/2',
  'right-3 top-1/2 -translate-y-1/2 [writing-mode:vertical-rl]',
];

/**
 * A room seen from above, as a small felt table: the four chairs around the edge (you at the
 * bottom, your partner across, the other pair on the sides), each in its team colour, with the
 * Cross Poker chip in front of whoever has the turn. The centre holds what the caller passes.
 */
export function RoomTable({ activeRoom, highlight = false, children }: { activeRoom: IActiveRoom; highlight?: boolean; children: ReactNode }) {
  const turnSeat = activeRoom.game?.current_seat ?? null;
  const seats = Array.from({ length: TOTAL_SEATS }, (_, relative) => {
    const seat = (activeRoom.you.seat + relative) % TOTAL_SEATS;

    return {
      seat,
      relative,
      player: activeRoom.players.find((item) => item.seat === seat) ?? null,
      isTurn: turnSeat === seat,
    };
  });

  return (
    <div
      className={`relative aspect-5/4 w-full rounded-[28px] border-10 bg-felt-light ${highlight ? 'border-gold' : 'border-felt-night'}`}
    >
      <ul aria-label="Lugares da mesa">
        <UtilsFor
          each={seats}
          eachKey={({ item }) => item.seat}
        >
          {({ item: { seat, relative, player, isTurn } }) => (
            <li
              className={`absolute ${PLACEMENT[relative]} flex items-center gap-2 max-w-[60%] px-3 py-1.5 rounded-md text-[0.9375rem] ${player ? 'bg-ink text-paper' : 'bg-felt-night/60 text-paper/60'}`}
            >
              <span
                className={`shrink-0 w-2.5 h-2.5 rotate-45 ${teamForSeat(seat) === ETeam.A ? 'bg-team-a' : 'bg-team-b'}`}
                aria-hidden="true"
              />

              <span className="truncate">
                {player ? (relative === 0 ? 'Você' : player.name) : 'Lugar livre'}
              </span>

              <UtilsIf condition={isTurn}>
                {() => (
                  <span
                    className="shrink-0 flex items-center justify-center w-5.5 h-5.5 rounded-full bg-black ring-2 ring-gold"
                    title="Vez deste jogador"
                  >
                    <CrossLogo className="w-3.5 h-3.5 text-gold" />

                    <span className="sr-only">
                      (vez de jogar)
                    </span>
                  </span>
                )}
              </UtilsIf>
            </li>
          )}
        </UtilsFor>
      </ul>

      <div className="absolute inset-x-12 inset-y-12 flex flex-col items-center justify-center gap-2 text-center text-paper">
        {children}
      </div>
    </div>
  );
}
