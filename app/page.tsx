import type { Metadata } from 'next';
import { HomeView } from './view';

// Única página aberta a buscadores: o layout raiz marca todas as outras como noindex e o robots.txt
// (app/robots.ts) bloqueia o rastreamento de tudo que não seja a home.
export const metadata: Metadata = {
  robots: {
    index: true,
    follow: true,
  },
};

export default function HomePage() {
  return <HomeView />;
}
