import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Cuple — Where Vibes Come Alive',
    template: '%s | Cuple',
  },
  description:
    'Create ambient rooms, chat in real-time, and connect with your people. Built for the way you actually hang out online.',
  keywords: ['chat', 'rooms', 'social', 'vibe', 'real-time', 'video calls'],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-vibe="midnight">
      <body>{children}</body>
    </html>
  );
}
