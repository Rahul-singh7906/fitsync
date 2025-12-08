import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'FetchLink - Get Instagram Reel Links Instantly',
  description: 'Paste an Instagram Reel link and automatically retrieve the creator\'s shared link from their DM.',
  keywords: ['Instagram', 'Reel', 'Link', 'Fetch', 'Creator'],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
