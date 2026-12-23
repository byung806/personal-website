'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';

import { showcase } from '@/content/showcase';
import StickyBackButton from './back-button';
import SnowflakeButton from './snow/snowflake-button';

/**
 * Routes whose page starts with a dark, full-bleed hero: the header becomes a transparent overlay
 * with light text, and the page's hero runs underneath it.
 */
const OVERLAY_HEADER_ROUTES = ['/p/planet-garden', '/fun', '/play', '/letters'];

export default function HeroSection() {
  const pathname = usePathname();
  if (pathname === '/minion' || pathname.startsWith('/minion/') || pathname === '/days' || pathname === '/memories' || pathname === '/letters/to-adela/christmas' || pathname.startsWith('/memories/')) return null;
  const isPlayPage = pathname === '/play' || pathname.startsWith('/play/') || pathname.startsWith('/letters');
  const showBackButton = pathname.startsWith('/p/');
  const painted = showcase.some((s) => pathname === `/p/${s.id}`);
  const overlay = OVERLAY_HEADER_ROUTES.includes(pathname) || pathname.startsWith('/play/');

  const inactiveClass = overlay
    ? 'text-white/45 hover:text-white/80 transition-colors'
    : 'text-black/50 hover:text-black/80 transition-colors';
  const activeClass = overlay ? 'text-white' : 'text-black';

  return (
    <>
      {showBackButton && <StickyBackButton />}
      <header className={`w-full px-6 md:px-10 lg:px-16 pt-6 md:pt-8 pb-0 ${overlay || painted || pathname === '/' ? 'absolute top-0 inset-x-0 z-30' : 'relative'}`}>
        {/* Project pages only have the way back */}
        {!showBackButton && <nav className={`flex flex-row items-center ${pathname === '/' ? 'justify-end' : 'justify-center'} md:justify-end gap-8 md:gap-12 text-sm font-medium uppercase tracking-wide`}>
          <Link
            href="/"
            className={pathname === '/' ? activeClass : inactiveClass}
          >
            Work
          </Link>
          <Link
            href="/play"
            className={isPlayPage ? activeClass : inactiveClass}
          >
            Play
          </Link>
          {pathname === '/' && <SnowflakeButton className={inactiveClass} />}
        </nav>}
      </header>
    </>
  );
}
