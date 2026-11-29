import { redirect } from 'next/navigation';

// The letters live on /play now, opened from their tile; individual letters stay at /letters/<slug>.
export default function LettersPage() {
  redirect('/play#letters');
}
