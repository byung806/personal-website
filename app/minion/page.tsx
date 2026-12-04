import type { Metadata } from 'next';
import Overview from './overview';

export const metadata: Metadata = {
  title: 'minion', description: 'What Minion is doing.',
  robots: { index: false, follow: false }, referrer: 'no-referrer',
};

export default function MinionPage() { return <Overview />; }
