'use client';

import { motion } from 'motion/react';
import { UtilsFor } from '@/components/utils/For';
import { Card } from '@/resources/game/components/Card';
import { ESuit } from '@/resources/game/enums/ESuit';
import { ERank } from '@/resources/game/enums/ERank';
import type { ICard } from '@/resources/game/models/Card';

// "4 · carta virada · 4": o zero do 404 é a carta que você não pode ver.
const HAND: Array<{ card: ICard | null; rotate: number; y: number }> = [
  { card: { id: 'spades-4-1', suit: ESuit.SPADES, rank: ERank.FOUR }, rotate: -12, y: 14 },
  { card: null, rotate: 0, y: 0 },
  { card: { id: 'hearts-4-1', suit: ESuit.HEARTS, rank: ERank.FOUR }, rotate: 12, y: 14 },
];

export function NotFoundHand() {
  return (
    <div
      className="flex items-end justify-center -space-x-5 md:-space-x-6"
      aria-hidden="true"
    >
      <UtilsFor
        each={HAND}
        eachKey={({ index }) => index}
      >
        {({ item, index }) => (
          <motion.div
            initial={{ opacity: 0, y: -90, rotate: 0 }}
            animate={{ opacity: 1, y: item.y, rotate: item.rotate }}
            transition={{ type: 'spring', stiffness: 160, damping: 16, delay: 0.15 + index * 0.12 }}
          >
            <Card
              card={item.card}
              size="xl"
              className="pointer-events-none"
            />
          </motion.div>
        )}
      </UtilsFor>
    </div>
  );
}
