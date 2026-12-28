import type { Metadata } from 'next';
import { Instrument_Serif, Inter } from 'next/font/google';
import Planner from '@/components/days/planner/planner';
import './planner.css';

const heading = Instrument_Serif({ subsets:['latin'], weight:'400', adjustFontFallback:false, variable:'--garden-serif' });
const body = Inter({ subsets:['latin'], variable:'--garden-sans' });

export const metadata: Metadata = {
  title: 'Days',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function DaysPage() {
  return <main className={`days-planner ${heading.variable} ${body.variable}`}><Planner/></main>;
}
