'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The pop-up paper town (public/play/papercraft, built with github.com/xikhar/papercraft). The world is a three.js page
 * in an iframe: it is only loaded once the card is first centred (`wake`), and its poster stands in until it has
 * built. Off to the side (`!wake`) its clock is held, since it shares this page's thread. `live` shows its walking hint
 * and gives it the keyboard.
 */
export default function PaperTown({ wake, live }: { wake: boolean; live: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState('');
  const [debug, setDebug] = useState(false);   // /play/town?debug: show how far the start has got
  useEffect(() => { setDebug(new URLSearchParams(window.location.search).has('debug')); }, []);

  useEffect(() => { if (wake) setMounted(true); }, [wake]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data?.papercraft === 'ready') setReady(true);
      if (e.data?.papercraft === 'error') setError(String(e.data.message));
      if (e.data?.papercraft === 'stage') setStage(String(e.data.stage));   // how far the start has got (shown while it is slow)   // it could not start here: say so, not 'folding' forever
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  useEffect(() => {
    const win = frame.current?.contentWindow;
    if (!ready || !win) return;
    win.postMessage({ papercraft: 'live', live }, window.location.origin);
    if (live) frame.current?.focus();
  }, [live, ready]);
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage({ papercraft: 'run', run: wake }, window.location.origin); }, [wake, ready]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#cbbd96]">
      {mounted && (
        <iframe
          ref={frame}
          src="/play/papercraft/index.html"
          title="A pop-up paper town: walk with WASD or the arrow keys"
          className={`absolute inset-0 h-full w-full border-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/play/papercraft/poster.jpg"
        alt=""
        aria-hidden
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${ready ? 'opacity-0' : 'opacity-100'}`}
      />
      {live && !ready && <p className="absolute bottom-6 left-1/2 max-w-[85vw] -translate-x-1/2 text-center font-serif text-sm italic text-[#fff6e4] [text-shadow:0_1px_3px_#5a3a20]">{error ?? 'folding up the town…'}{!error && debug && stage && <span className="mt-1 block text-xs opacity-80">{stage}</span>}</p>}
    </div>
  );
}
