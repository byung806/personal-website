'use client';

import { useEffect, useRef, useState } from 'react';

import { afterFlight } from '@/lib/flight';

/** What Minion really texted me, without being asked, around a flight in December 2026 (content/minion-chats.ts). */
const SENT = [
  { day: 'Tuesday, December 15', time: '12:39 PM', text: 'Check-in is open for UA2823 from Dulles to Newark, Wed, Dec 16 at 12:39 pm ET.' },
  { day: 'Wednesday, December 16', time: '9:00 AM', text: 'UA2823 leaves Dulles today, Dec 16, at 12:39 pm ET. If the drive is an hour, leave by 9:30 am.' },
  { day: 'Wednesday, December 16', time: '12:10 PM', text: 'ELS Ground has your 2:00 pm pickup at Newark today, Dec 16, for UA2823' },
  { day: 'Thursday, December 17', time: '4:30 PM', text: 'For UA2677 at 8:11 pm ET today, Dec 17, aim to leave by 5 pm. A 70-minute ride would put you at Newark around 6:10, two hours before departure.' },
  { day: 'Friday, December 18', time: '10:30 AM', text: 'Your three airport Ubers totaled $330.53: $82.97 to Dulles, $162.98 to Newark, and $84.58 home from Dulles.' },
];
const WAIT = [0, 1500, 1700, 1700, 1700]; // before each one arrives

let shown = 1; // so that the copy that flies back to the homepage has as many as the page did

/** A lock screen that fills up over a trip. It opens on the first text, which is also what's in the droplet. */
export default function Trip({ still }: { still?: boolean }) {
  const pile = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(still ? shown : 1);

  useEffect(() => {
    if (still) { // on the way back they fold up into the one in the droplet
      const fold = setTimeout(() => setCount(1), 40);
      return () => { clearTimeout(fold); shown = 1; };
    }
    const show = (n: number) => { shown = n; setCount(n); };
    show(1);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return show(SENT.length);
    let timer: ReturnType<typeof setTimeout>;
    const next = (n: number) => { if (n < SENT.length) timer = setTimeout(() => { show(n + 1); next(n + 1); }, WAIT[n]); };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      next(1);
    });
    const cancel = afterFlight(() => observer.observe(pile.current!));
    return () => { cancel(); observer.disconnect(); clearTimeout(timer); };
  }, [still]);

  return (
    <div ref={pile} className="trip" role="img" aria-label={`A lock screen with texts from Minion. ${SENT.map((s) => `${s.day}, ${s.time}: ${s.text}`).join(" ")}`}>
      <p className="trip-day">{SENT[count - 1].day}</p>
      <p className="trip-clock">{SENT[count - 1].time.split(' ')[0]}</p>
      <div className="trip-pile">
        {SENT.map(({ time, text }, i) => (
          <div key={time} className="trip-text" data-depth={count - 1 - i} data-sent={i < count || undefined} style={{ '--depth': Math.max(0, count - 1 - i) } as React.CSSProperties}>
            <span className="minion-face" />
            <p><b>Minion</b><time>{time}</time></p>
            <p>{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
