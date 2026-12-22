'use client';

import { usePathname } from 'next/navigation';
import Footer from './footer';

export default function FooterWrapper() {
  const pathname = usePathname();
  // The homepage has its links up by the name; /play ends on the launchpad scene
  if (pathname === '/' || pathname === '/play' || pathname.startsWith('/play/') || pathname === '/minion' || pathname.startsWith('/minion/') || pathname === '/days' || pathname.startsWith('/letters') || pathname === '/adela-surprise' || pathname === '/memories' || pathname.startsWith('/memories/')) return null;
  return <Footer />;
}
