'use client';

import { GoogleAnalytics } from '@next/third-parties/google';
import { usePathname } from 'next/navigation';

export default function SiteAnalytics({ gaId }: { gaId: string }) {
  // The first visit to Days can include a private access key in the URL.
  const pathname = usePathname();
  if (pathname === '/days') return null;
  return <GoogleAnalytics gaId={gaId} />;
}
