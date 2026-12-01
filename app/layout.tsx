import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { mantineHtmlProps } from '@mantine/core';
import { Providers } from './providers';
import { UtilsServiceWorker } from '@/components/utils/ServiceWorker';
import './globals.css';
import { FELT_PALETTE } from '../shared/constants/colors';

const DESCRIPTION = 'Poker em duplas, pontuado com fichas e multiplicadores. Junte três amigos e jogue no navegador, sem cadastro.';

// Origem pública do site, lida da própria requisição (atrás do Nginx Proxy Manager vem em
// x-forwarded-*). Precisa ser absoluta para o og:image do banner (app/opengraph-image.png) funcionar
// ao compartilhar o link; não dá para fixar no build porque a imagem Docker é a mesma em homolog e
// produção (e o .env não entra no build).
async function siteOrigin() {
  const requestHeaders = await headers();
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? 'localhost:3000';
  const protocol = requestHeaders.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');

  return new URL(`${protocol.split(',')[0]}://${host.split(',')[0]}`);
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...metadata,
    metadataBase: await siteOrigin(),
  };
}

const metadata: Metadata = {
  title: 'Cross Poker',
  description: DESCRIPTION,
  // O og:image/twitter:image vem do arquivo app/opengraph-image.png (convenção do Next).
  openGraph: {
    type: 'website',
    siteName: 'Cross Poker',
    title: 'Cross Poker',
    description: DESCRIPTION,
    locale: 'pt_BR',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cross Poker',
    description: DESCRIPTION,
  },
  applicationName: 'Cross Poker',
  // Padrão de todas as páginas: fora dos buscadores. Só a home (app/page.tsx) libera a indexação.
  robots: {
    index: false,
    follow: false,
  },
  appleWebApp: {
    capable: true,
    title: 'Cross Poker',
    statusBarStyle: 'black',
  },
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: FELT_PALETTE.night,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      data-scroll-behavior="smooth"
      className="h-full antialiased"
      {...mantineHtmlProps}
    >
      <head>
        <link
          rel="preconnect"
          href="https://api.fontshare.com"
        />

        <link
          rel="preconnect"
          href="https://cdn.fontshare.com"
          crossOrigin="anonymous"
        />

        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=boska@400,401,500,501&f[]=satoshi@400,500,700&display=swap"
        />
      </head>

      <body className="min-h-dvh flex flex-col">
        <UtilsServiceWorker />

        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
