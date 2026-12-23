import type { Metadata } from 'next';
import { getMedia } from './media';
import Present from './present';

export const metadata: Metadata = {
  title: 'for adela',
  description: 'open me',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

const FALLBACK = '/letters/adela/img6.JPG';

export default async function AdelaChristmasPage() {
  const { photo, film, clips } = await getMedia();
  return <Present photo={photo ?? FALLBACK} film={film} clips={clips} />;
}
