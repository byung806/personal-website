'use client';

import PaperTown from '@/components/fun/paper-town';
import { usePlayShown } from '@/components/fun/play-shelf';

export default function TownPage() {
  return <PaperTown wake live={usePlayShown()} />;
}
