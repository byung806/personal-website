'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

import { type Chat, chats } from '@/content/minion-chats';

const pause = (item: Chat['thread'][number], after?: Chat['thread'][number]) => {
  if ('time' in item) return after ? 900 : 300;
  return item.me ? 500 : Math.min(1500, 650 + item.text.length * 7);
};
const spring = { type: 'spring', duration: 0.42, bounce: 0.14 } as const;

/** Real conversations, played back on a phone one after another. Picking one plays that one and stays on it. */
export default function Texts() {
  const root = useRef<HTMLDivElement>(null);
  const [{ chat, run }, setPlaying] = useState({ chat: 0, run: 0 });
  const [count, setCount] = useState(0);
  const [draft, setDraft] = useState(''); // in the text field, before it's sent
  const [dots, setDots] = useState(false);
  const picked = useRef(false);
  const visible = useRef(false);
  const { thread } = chats[chat];
  const stamp = [...thread.slice(0, Math.max(1, count))].reverse().find((item) => 'time' in item) as { time: string };
  const clock = stamp.time.match(/\d+:\d+/)![0];

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => { visible.current = entry.isIntersecting; }, { threshold: 0.35 });
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let on = true;
    setDraft('');
    setDots(false);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setCount(thread.length); return; }
    setCount(0);
    const wait = async (ms: number) => {
      await new Promise((r) => setTimeout(r, ms));
      while (on && !visible.current) await new Promise((r) => setTimeout(r, 200));
      return on;
    };
    (async () => {
      for (let i = 0; i < thread.length; i++) {
        const item = thread[i];
        if (!(await wait(i ? pause(item, thread[i - 1]) * ('time' in item || item.me ? 1 : 0.35) : 350))) return;
        if ('text' in item && item.me) {
          const step = Math.max(1, Math.ceil(item.text.length / 34));
          for (let n = step; n < item.text.length + step; n += step) {
            setDraft(item.text.slice(0, n));
            if (!(await wait(26))) return;
          }
          if (!(await wait(240))) return;
          setDraft('');
        } else if ('text' in item) {
          setDots(true);
          if (!(await wait(pause(item)))) return;
          setDots(false);
        }
        setCount(i + 1);
      }
      if ((await wait(3600)) && !picked.current) setPlaying({ chat: (chat + 1) % chats.length, run: 0 });
    })();
    return () => { on = false; };
  }, [chat, run, thread]);

  const pick = (i: number) => {
    picked.current = true;
    setPlaying((p) => ({ chat: i, run: p.run + 1 }));
  };

  return (
    <div ref={root} className="texts">
      <ul className="texts-list">
        {chats.map((c, i) => (
          <li key={c.title}>
            <button type="button" aria-pressed={i === chat} onClick={() => pick(i)}>
              <b>{c.title}</b>
              <span>{c.note}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="phone" aria-hidden>
        <div className="phone-screen">
          <div className="phone-status">
            <span>{clock}</span>
            <svg viewBox="0 0 66 13" fill="currentColor">
              <rect y="8" width="3" height="5" rx="1" /><rect x="5" y="5.5" width="3" height="7.5" rx="1" /><rect x="10" y="3" width="3" height="10" rx="1" /><rect x="15" y="0" width="3" height="13" rx="1" />
              <path d="M31 2.6c2.4 0 4.6.9 6.3 2.5l1.2-1.3A11 11 0 0 0 31 .8a11 11 0 0 0-7.5 3l1.2 1.3A9 9 0 0 1 31 2.6Zm0 4c1.4 0 2.6.5 3.6 1.4l1.2-1.3A7 7 0 0 0 31 4.8a7 7 0 0 0-4.8 1.9L27.4 8c1-.9 2.2-1.4 3.6-1.4Zm0 3.9L33.3 9a3.3 3.3 0 0 0-4.6 0L31 12.7l2.3-3.7Z" />
              <rect x="43.5" y=".5" width="19" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".45" /><rect x="45" y="2" width="16" height="9" rx="2.2" /><path d="M64 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" opacity=".5" />
            </svg>
          </div>
          <div className="phone-contact">
            <span className="phone-back"><svg viewBox="0 0 10 17"><path d="M8.5 1.5 1.7 8.5l6.8 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <span className="minion-face" />
            <b>Minion</b>
          </div>
          <div className="phone-thread">
            <AnimatePresence mode="popLayout" initial={false}>
              {thread.slice(0, count).map((item, i) => {
                const key = `${chat}-${run}-${i}`;
                if ('time' in item) return <motion.p key={key} layout="position" transition={spring} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="stamp">{item.time}</motion.p>;
                const next = thread[i + 1];
                const last = !next || i + 1 >= count || 'time' in next || !!next.me !== !!item.me;
                return (
                  <motion.p
                    key={key} layout="position" transition={spring} exit={{ opacity: 0, transition: { duration: 0.15 } }}
                    initial={item.me ? { opacity: 0.6, y: 44, scale: 0.94 } : { opacity: 0, scale: 0.86 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="bubble" data-me={item.me} data-last={last || undefined}
                  >{item.text}</motion.p>
                );
              })}
              {dots && (
                <motion.p key="dots" layout="position" transition={spring} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} className="bubble typing" data-last>
                  <i /><i /><i />
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          <div className="phone-field">
            <span className="phone-plus" />
            <p data-draft={draft ? '' : undefined}><span>{draft || 'iMessage'}</span></p>
          </div>
        </div>
      </div>

      <ol className="sr-only">
        {thread.map((item, i) => <li key={i}>{'time' in item ? item.time : `${item.me ? 'Bryan' : 'Minion'}: ${item.text}`}</li>)}
      </ol>
    </div>
  );
}
