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
  if (pathname === '/minion' || pathname.startsWith('/minion/') || pathname === '/days' || pathname === '/memories' || pathname.startsWith('/memories/')) return null;
  const isWorkPage = pathname === '/' || pathname.startsWith('/p/');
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
        {/* Nav: on mobile project pages hide main nav (back button only); desktop unchanged */}
        <nav key={painted ? 'pill' : 'bar'} className={`flex flex-row items-center ${pathname === '/' ? 'justify-end' : 'justify-center'} md:justify-end gap-8 md:gap-12 text-sm font-medium uppercase tracking-wide ${showBackButton ? 'hidden md:flex' : ''} ${painted ? 'nav-pill ml-auto w-fit rounded-full bg-white px-5 py-2 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.4)] md:gap-8 md:-mt-2' : ''}`}>
          <Link
            href="/"
            className={isWorkPage ? activeClass : inactiveClass}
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
        </nav>
      </header>
    </>
  );
}
