import type { Metadata } from 'next';
import { IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google';
import { ToastProvider } from '../context/ToastContext';
import { FarmProvider } from '../context/FarmContext';
import { AppLayout } from '../components/layout/AppLayout';
import './globals.css';

const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-sans',
  display: 'swap',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Farm-Fin — gestão financeira rural',
  description:
    'Contas, fluxo de caixa, custo por talhão, DRE e LCDPR por safra, para produtores, gestores e contadores agrícolas.',
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${plexSans.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        <ToastProvider>
          <FarmProvider>
            <AppLayout>{children}</AppLayout>
          </FarmProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
