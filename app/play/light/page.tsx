'use client';

import Light from '@/components/fun/light';
import { usePlayShown } from '@/components/fun/play-shelf';

export default function LightPage() {
  return <Light live={usePlayShown()} />;
}
