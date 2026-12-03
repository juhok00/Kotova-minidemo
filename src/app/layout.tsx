import type { Metadata } from 'next';
import { IntroDialog, TourOverlay } from '@/features/guide';
import './globals.css';

export const metadata: Metadata = {
  title: 'Siivouksen muutospyynnöt (demo)',
  description: 'Demo siivousyrityksen muutospyyntöjen käsittelyyn ja siivoojien valintaan.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="fi" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        {children}
        <IntroDialog />
        <TourOverlay />
      </body>
    </html>
  );
}
