import type { Metadata } from 'next';
import { Archivo } from 'next/font/google';
import './globals.css';

const archivo = Archivo({ subsets: ['latin', 'latin-ext'], variable: '--font' });
export const metadata: Metadata = { title: 'TactiSim', description: 'Replay key football moments in 3D, change the pass, and simulate what might have followed.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={archivo.variable}><body>{children}</body></html>;
}
