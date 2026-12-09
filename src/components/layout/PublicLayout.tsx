import { ReactNode } from 'react';
import Link from 'next/link';

interface PublicLayoutProps {
  children: ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  return (
    <div className="studio-shell min-h-screen">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center">
          <Link href="/" className="text-xl font-bold text-gray-800">
            PuzzleForge Studio
          </Link>
        </div>
      </header>
      <main className="px-4 py-8 sm:py-12">{children}</main>
    </div>
  );
}