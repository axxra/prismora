// 1. Styles, once, in the root layout: tokens + base (foundation), the fonts of the pairing, then your theme.
import '@prismora/elements/css/foundation.css';
import '@prismora/fonts/pairing-inter.css';
import './prismora.theme.css';
import './app.css';
import { noFlashScript } from '@prismora/elements/theme';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Prismora × Next.js', icons: '/favicon.svg' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the inline script below sets data-mode (and friends) on <html> before React hydrates.
    // mobile="": native phone patterns (bottom sheets, swipe actions, tab bar); remove for a responsive web layout.
    <html lang="en" suppressHydrationWarning mobile="">
      <head>
        {/* 2. Applies the saved light/dark and layout choices before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
