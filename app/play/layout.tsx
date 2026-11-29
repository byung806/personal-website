import type { ReactNode } from 'react';
import PlayShelf from '@/components/fun/play-shelf';

// The shelf stays mounted across /play and /play/<experiment>, so the circle can grow into a route and shrink back out.
export default function PlayLayout({ children }: { children: ReactNode }) {
  return <PlayShelf>{children}</PlayShelf>;
}
