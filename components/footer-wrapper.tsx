'use client';

import { usePathname } from 'next/navigation';
import Footer from './footer';

export default function FooterWrapper() {
  const pathname = usePathname();
  // /play ends on the launchpad scene, with no footer
  if (pathname === '/play' || pathname.startsWith('/play/') || pathname === '/minion' || pathname.startsWith('/minion/') || pathname === '/days' || pathname.startsWith('/letters') || pathname === '/adela-surprise' || pathname === '/memories' || pathname.startsWith('/memories/')) return null;
  return <Footer />;
}
