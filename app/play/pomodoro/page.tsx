'use client';

import Pomodoro from '@/components/fun/pomodoro';
import { usePlayShown } from '@/components/fun/play-shelf';

export default function PomodoroPage() {
  return <Pomodoro live={usePlayShown()} />;
}
