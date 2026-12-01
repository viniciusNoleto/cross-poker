import type { MetadataRoute } from 'next';
import { FELT_PALETTE } from '../shared/constants/colors';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Cross Poker',
    short_name: 'Cross Poker',
    description: 'Poker em duplas, pontuado com fichas e multiplicadores. Junte três amigos e jogue no navegador, sem cadastro.',
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: FELT_PALETTE.night,
    theme_color: FELT_PALETTE.night,
    categories: ['games', 'entertainment'],
    icons: [
      {
        src: '/android-chrome-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/android-chrome-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/maskable-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
