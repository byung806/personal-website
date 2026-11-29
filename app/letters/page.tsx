import { redirect } from 'next/navigation';

// The letters live at /play/letters now; individual letters stay at /letters/<slug>.
export default function LettersPage() {
  redirect('/play/letters');
}
