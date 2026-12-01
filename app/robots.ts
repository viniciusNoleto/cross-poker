import type { MetadataRoute } from 'next';

// Arquivos estáticos que todo robô pode baixar: o buscador precisa deles para renderizar a home e
// mostrar o ícone do site; o banner (og:image, app/opengraph-image.png) é a imagem da prévia de link.
const STATIC_FILES = [
  '/_next/static/',
  '/favicon.ico',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/manifest.webmanifest',
  '/opengraph-image',
];

// Robôs que só montam a prévia de um link colado num chat/rede social (título, descrição e banner do
// layout raiz). Eles não indexam nada, mas só abrem as páginas públicas — a home e o link de convite
// `/rooms/{code}/join` —, as únicas que respondem sem cookie de jogador. Sala de espera, mesa e
// "Minhas partidas" dão 404 (ou redirecionam) para quem não tem sessão, e a prévia sairia quebrada.
const LINK_PREVIEW_BOTS = [
  'facebookexternalhit',
  'Facebot',
  'WhatsApp',
  'Twitterbot',
  'LinkedInBot',
  'Slackbot',
  'Slackbot-LinkExpanding',
  'Discordbot',
  'TelegramBot',
  'SkypeUriPreview',
  'Pinterestbot',
];

// Buscadores: só a home é rastreável. `/$` casa exatamente com a raiz (sem `/rooms/...`, `/games/...`,
// `/mine`, `/api/...`). O `noindex` do layout raiz continua valendo para todas as páginas que não
// sejam a home, mesmo que algum robô as abra.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: LINK_PREVIEW_BOTS,
        allow: [
          '/$',
          '/rooms/*/join',
          ...STATIC_FILES,
        ],
        disallow: '/',
      },
      {
        userAgent: '*',
        allow: [
          '/$',
          ...STATIC_FILES,
        ],
        disallow: '/',
      },
    ],
  };
}
