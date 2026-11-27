import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'WasItReally.ie — Check the deal', description: 'Check Irish Black Friday discounts against demo price history.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}<footer className="mx-auto max-w-3xl px-5 py-8 text-center text-sm text-gray-500">WasItReally.ie · Demo price history · Not legal advice.</footer></body></html>; }
