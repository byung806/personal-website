'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { dayKey } from '@/lib/days';
import { siteTitle } from '@/lib/site';
import { starter, type PlannerData } from './model';

const LOCAL = 'days-garden-v1';
const API = '/api/days/planner';

export type Session = { data: PlannerData; key: string; revision: number };

export function useSession() {
  const [session, set] = useState<Session>();
  const suppliedKey = useRef('');
  const [error, fail] = useState('');
  const [today, setDay] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const refresh = () => setDay(dayKey(new Date()));
    const interval = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(interval); window.removeEventListener('focus', refresh); };
  }, []);
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.has('key')) {
      suppliedKey.current = url.searchParams.get('key') || '';
      url.searchParams.delete('key');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
    let key = suppliedKey.current;
    try {
      if (!key) key = localStorage.getItem('days-key') || '';
    } catch {}
    const now = dayKey(new Date());
    if (!key) {
      let data: PlannerData | null = null;
      try { data = JSON.parse(localStorage.getItem(LOCAL) || 'null'); } catch {}
      set({data: data ?? starter(now, true, 'Maya'), key, revision: 0});
      return;
    }
    const abort = new AbortController();
    fetch(API, { headers:{'x-days-key':key}, signal:abort.signal, cache:'no-store' })
      .then(async r => {
        if (r.status === 401) { fail('Your Days key was not recognized.'); return; }
        if (!r.ok) throw Error();
        const {data,revision} = await r.json();
        if (abort.signal.aborted) return;
        try { localStorage.setItem('days-key', key); } catch {}
        set({data:data ?? starter(now, false, siteTitle.split(' ')[0]), revision, key});
      }).catch(()=>{ if (!abort.signal.aborted) fail('Could not open your private planner.'); });
    return () => abort.abort();
  }, []);
  return {session, today, error};
}

// At most one write in flight. Further taps coalesce into the next snapshot.
export function usePlan(session: Session) {
  const [data, set] = useState(session.data);
  const [error, fail] = useState('');
  const latest = useRef(data);
  const revision = useRef(session.revision);
  const saving = useRef(false);
  const dirty = useRef(false);
  const flush = useCallback(async () => {
    if (saving.current || !dirty.current) return;
    saving.current = true;
    fail('');
    try {
      while (dirty.current) {
        const snapshot = latest.current;
        if (!session.key) {
          localStorage.setItem(LOCAL, JSON.stringify(snapshot));
        } else {
          const body = JSON.stringify({data:snapshot, revision:revision.current});
          const r = await fetch(API, {
            method:'PUT', headers:{'Content-Type':'application/json','x-days-key':session.key},
            body, keepalive:body.length < 30000,
          });
          if (r.status === 409) { fail('Another device saved changes. Export this copy before reloading.'); return; }
          if (r.status === 413) { fail('Planner full. Remove a large photo to keep saving.'); return; }
          if (!r.ok) throw Error();
          revision.current = (await r.json()).revision;
        }
        dirty.current = latest.current !== snapshot;
      }
    } catch { fail('Changes haven’t saved.'); }
    finally { saving.current = false; }
  }, [session.key]);
  const update = useCallback((change:(d:PlannerData)=>PlannerData) => {
    const next = change(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    set(next);
    dirty.current = true;
    void flush();
  }, [flush]);
  useEffect(() => {
    const protect = (e:BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener('beforeunload',protect);
    return () => window.removeEventListener('beforeunload',protect);
  }, []);
  return {data, update, error, flush};
}
