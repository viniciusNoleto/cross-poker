import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ActionButton } from '@/resources/game/components/ActionButton';
import { NotFoundHand } from '@/resources/game/fragments/NotFound/Hand';

export const metadata: Metadata = {
  title: 'Página não encontrada · Cross Poker',
};

export default function NotFound() {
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

      <div className="flex-1 flex flex-col items-center justify-center gap-10 text-center pt-10">
        <NotFoundHand />

        <div className="flex flex-col items-center gap-5">
          <h1 className="font-display font-normal text-gold text-[clamp(2.5rem,1.6rem+3vw,4rem)] leading-[0.95] tracking-[-0.02em] max-w-[18ch]">
            Essa página não existe.
          </h1>

          <p className="text-paper/85 text-[1.125rem] leading-[1.55] max-w-[44ch]">
            Se você estava tentando entrar numa sala ou partida, ela pode não existir mais ou o link pode estar errado. Confira o link e tente de novo.
          </p>
        </div>

        <ActionButton
          href="/"
          label="Voltar ao início"
          tone="gold"
          size="md"
          icon="lucide:house"
        />
      </div>
    </main>
  );
}
