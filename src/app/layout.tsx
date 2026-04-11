import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: {
    default: 'Letdown - Media Literacy Education',
    template: '%s | Letdown',
  },
  description:
    'Learn to recognize clickbait, fake news, and partisan manipulation tactics. Non-partisan media literacy education using real examples from across the political spectrum.',
  keywords: [
    'media literacy',
    'fake news',
    'clickbait',
    'fact checking',
    'critical thinking',
    'misinformation',
    'disinformation',
    'political bias',
  ],
  authors: [{ name: 'Letdown' }],
  creator: 'Letdown',
  publisher: 'Letdown',
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_BASE_URL || 'https://letdown.netlify.app'
  ),
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: '/',
    siteName: 'Letdown',
    title: 'Letdown - Media Literacy Education',
    description:
      'Learn to recognize clickbait, fake news, and partisan manipulation tactics. Non-partisan media literacy education.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Letdown - Media Literacy Education',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Letdown - Media Literacy Education',
    description:
      'Learn to recognize clickbait, fake news, and partisan manipulation tactics.',
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    // Add Google Search Console verification when available
    // google: 'your-verification-code',
  },
  icons: {
    icon: [
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
