import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import Present from './present';

export const metadata: Metadata = {
  title: 'for adela',
  description: 'open me',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

/** The photo lives in the journal's database, not in this public repo. */
const PHOTO_ID = 'cmrmq7eo8001zrqnsh966oo1l';
const FALLBACK = '/letters/adela/img6.JPG';

export default async function AdelaChristmasPage() {
  const photo = await prisma.photo.findUnique({ where: { id: PHOTO_ID } }).catch(() => null);
  return <Present photo={photo?.url ?? FALLBACK} />;
}
