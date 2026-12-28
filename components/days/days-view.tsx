'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronLeft, ChevronRight, PenLine, X } from 'lucide-react';
import { METERS, dayScore, scoreColor, type DayEntry, type MeterKey, type Meters } from '@/lib/days';
import TodayBox from './today-box';
import Meter from './meter';
import DayTooltip from './day-tooltip';
import { Heatmap, WEEKS } from './planner/heatmap';
import { moveDay, onDay } from './planner/agenda-model';
import s from './days-view.module.css';

const LOCAL_LOG = 'days-widget-demo';
const PAGE = WEEKS * 7;
type DayPatch = { meters?: Meters; note?: string };

// The guest example uses generated scores, never entries from the private log.
function sampleLog(today: string): DayEntry[] {
  const entries: DayEntry[] = [];
  for (let n = 0; n < 175; n++) {
    if (n % 23 === 6 || n % 31 === 15 || n === 47) continue;
    const meters: Meters = {};
    const base = 56 + 15 * Math.sin(n / 8) + 18 * Math.cos(n * 1.31);
    METERS.forEach(({ key }, i) => {
      if (key === 'extra' && n % 3 !== 0) return;
      meters[key] = Math.round(Math.max(1, Math.min(100, base + 16 * Math.sin(n * 2.88 + i * 1.9))));
    });
    entries.push({ date: moveDay(today, -n), meters, score: dayScore(meters), note: null });
  }
  return entries;
}

function cellColor(score: number) {
  return 'color-mix(in srgb, ' + scoreColor(score) + ' 76%, #f0e7ff)';
}

const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' });

function DaysView({ accessKey, todayKey }: { accessKey: string; todayKey: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const queue = useRef(Promise.resolve());
  const unsaved = useRef(new Map<string, DayPatch>());
  const inFlight = useRef(0);
  const latest = useRef<Record<string,DayEntry>>({});
  const [days, setDays] = useState<Record<string, DayEntry>>({});
  const [draft, setDraft] = useState<{ key: MeterKey; value: number } | null>(null);
  const [pulse, setPulse] = useState(0);
  const [tip, setTip] = useState<{ date: string; x: number; y: number } | null>(null);
  const [noteDraft, setNote] = useState<string>();
  const [selected, setSelected] = useState<string | null>(null);
  // A past day's unsaved edits; they only reach the server through the overwrite confirm
  const [staged, setStaged] = useState<Meters>({});

  const [page, setPage] = useState(0);
  const day = selected ?? todayKey;
  const isPast = day !== todayKey;
  const entry = days[day];
  const note = noteDraft ?? entry?.note ?? '';
  const dayDate = onDay(day);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setSelected(null);
      setPage(0);
      setStaged({});
      setDraft(null);
      setNote(undefined);
      setReady(false);
      await queue.current;
      let entries: DayEntry[];
      if (accessKey) {
        const r = await fetch('/api/days', { headers: { 'x-days-key': accessKey }, signal: controller.signal, cache:'no-store' });
        if (!r.ok) throw Error();
        entries = await r.json();
      } else {
        const local = localStorage.getItem(LOCAL_LOG);
        entries = local ? JSON.parse(local) : sampleLog(todayKey);
      }
      if (controller.signal.aborted) return;
      const loaded = Object.fromEntries(entries.map(d => [d.date, d]));
      unsaved.current.forEach((_, date) => { loaded[date] = latest.current[date]; });
      latest.current = loaded;
      setDays(latest.current);
      setReady(true);
    };
    load().catch(() => { if (!controller.signal.aborted) setError('Could not load the log. Reload to retry.'); });
    return () => controller.abort();
  }, [todayKey, accessKey]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (inFlight.current || unsaved.current.size) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Send only changed fields. A meter change must never replace a newer note from another device.
  const enqueue = (date: string, patch: DayPatch) => {
    const snapshot = latest.current[date];
    inFlight.current++;
    queue.current = queue.current.then(async () => {
      const missed = unsaved.current.get(date);
      const change = missed
        ? { ...missed, ...patch, meters: { ...missed.meters, ...patch.meters } }
        : patch;
      try {
        if (!accessKey) {
          localStorage.setItem(LOCAL_LOG, JSON.stringify(Object.values(latest.current)));
          unsaved.current.clear();
        } else {
          const r = await fetch('/api/days', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-days-key': accessKey },
            body: JSON.stringify({ date, ...change }),
            keepalive: true,
          });
          if (!r.ok) throw Error();
          const saved: DayEntry = await r.json();
          if (latest.current[date] === snapshot) {
            latest.current[date] = saved;
            setDays({ ...latest.current });
          }
          unsaved.current.delete(date);
        }
      } catch {
        unsaved.current.set(date, change);
      } finally {
        inFlight.current--;
        setError(unsaved.current.size ? 'Log not saved.' : '');
      }
    });
  };

  const save = (date: string, patch: DayPatch) => {
    if (!ready) return;
    const prev = latest.current[date];
    const base: DayEntry = prev ?? { date, score: null, meters: {}, note: null };
    const meters = { ...base.meters, ...patch.meters };
    const optimistic: DayEntry = {
      ...base,
      meters,
      score: dayScore(meters) ?? base.score,
      note: patch.note === undefined ? base.note : patch.note.trim() || null,
    };
    latest.current[date] = optimistic;
    setDays({ ...latest.current });
    enqueue(date, patch);
  };

  const commitMeter = (meter: MeterKey, value: number) => {
    setDraft(null);
    if (isPast) {
      setStaged((m) => ({ ...m, [meter]: value }));
      return;
    }
    save(todayKey, { meters: { [meter]: value } });
    setPulse(Date.now());
  };

  const open = useCallback((date: string) => {
    if (!ready || date === day) return;
    setSelected(date === todayKey ? null : date);
    setStaged({});
    setDraft(null);
    setNote(undefined);
    setTip(null);
  }, [day, todayKey, ready]);

  const noteChanged = isPast && note.trim() !== (entry?.note ?? '');
  const pending = Object.keys(staged).length > 0 || noteChanged;
  const confirmOverwrite = () => {
    save(day, { ...(Object.keys(staged).length ? { meters: staged } : {}), ...(noteChanged ? { note } : {}) });
    setStaged({});
    setNote(undefined);
    setPulse(Date.now());
  };

  // While a meter is being dragged, the box follows the would-be average live
  const liveMeters: Meters = { ...entry?.meters, ...staged, ...(draft ? { [draft.key]: draft.value } : {}) };
  const value = dayScore(liveMeters) ?? entry?.score ?? null;
  // On a past day, what was saved stays visible as a ghost while it's being changed
  const ghostScore = isPast && (pending || draft) && entry?.score !== value ? entry?.score ?? null : null;

  const through = moveDay(todayKey, -page * PAGE);
  const first = moveDay(through, 1 - PAGE);
  const earlier = !page || Object.keys(days).some(date => date < first);
  const title = page
    ? monthLabel.format(onDay(first)) + ' – ' + monthLabel.format(onDay(through))
    : 'Days, last ' + WEEKS + ' weeks';

  const describe = useCallback((date: string) => {
    const entry = days[date];
    return {
      detail: entry?.score ? entry.score + '/100' : entry?.note ? 'Note' : 'No rating',
      color: entry?.score ? cellColor(entry.score) : undefined,
    };
  }, [days]);

  const showTip = useCallback((date: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const x = Math.min(window.innerWidth - 130, Math.max(130, r.left + r.width / 2));
    setTip({ date, x, y: r.top });
  }, []);
  const hideTip = useCallback(() => setTip(null), []);
  useEffect(() => {
    window.addEventListener('scroll', hideTip, { passive: true });
    return () => window.removeEventListener('scroll', hideTip);
  }, [hideTip]);

  const pager = useMemo(() => (
    <div className={s.period}>
      <button aria-label="Earlier weeks" title="Earlier weeks" disabled={!earlier} onClick={() => setPage(page + 1)}>
        <ChevronLeft size={16}/>
      </button>
      <button aria-label="Later weeks" title="Later weeks" disabled={page === 0} onClick={() => setPage(page - 1)}>
        <ChevronRight size={16}/>
      </button>
    </div>
  ), [earlier, page]);

  const todaySize = Math.min(142, Math.round(width * .29));
  const pillWidth = Math.min(46, Math.floor(width * .106));
  const pillHeight = Math.min(120, Math.max(64, Math.round(width * .22)));

  const meters = METERS.map((m) => (
    <Meter
      key={m.key}
      meter={!accessKey && m.key === 'social' ? { ...m, description: 'Time with friends and family' } : m}
      width={pillWidth}
      height={pillHeight}
      value={liveMeters[m.key] ?? null}
      ghost={isPast && liveMeters[m.key] !== entry?.meters[m.key] ? entry?.meters[m.key] ?? null : null}
      editable={ready}
      onDraft={(v) => setDraft(v === null ? null : { key: m.key, value: v })}
      onCommit={(v) => commitMeter(m.key, v)}
    />
  ));

  return (
    <section id="days" aria-label="Days" className={s.row}
      style={{ '--selected-color': value ? cellColor(value) : undefined } as CSSProperties}>
      <Heatmap key={through} id="day-scores" title={title} through={through}
        selected={day} describe={describe} onHover={showTip} onLeave={hideTip} onSelect={open} controls={pager}/>
      <div className={`widget ${s.editor}`} ref={wrapRef}
        style={{ '--glow': value ? scoreColor(value, .16) : undefined } as CSSProperties}>
        <header className={s.head}>
          <h2>{isPast ? dateLabel.format(dayDate) : 'Today'}</h2>
          {isPast && pending ? (
            <div className={s.confirm}>
              <button aria-label="Discard changes" onClick={() => { setStaged({}); setNote(undefined); }}>
                <X size={16}/>
              </button>
              <button onClick={confirmOverwrite}><Check size={15}/>Overwrite</button>
            </div>
          ) : isPast || page !== 0 ? (
            <button className={s.today} aria-label="Back to today" onClick={() => { setPage(0); open(todayKey); }}>
              Back to today
            </button>
          ) : value && (
            <span className={s.score}><i/>{value}<span>/100</span></span>
          )}
        </header>
        <div className={s.rating}>
          {width > 0 && <>
            <TodayBox size={todaySize} date={dayDate} value={value} ghost={ghostScore}
              editable={ready && !isPast} pulse={pulse}/>
            <div className={s.meters}>{meters}</div>
          </>}
        </div>
        {ready && <label className={s.note}>
          <PenLine size={14}/>
          <input value={note} maxLength={280} aria-label="Day note"
            placeholder={isPast ? 'One line about this day' : 'One line about today'}
            onChange={e => setNote(e.target.value)}
            onBlur={() => {
              if (isPast) return;
              if (noteDraft !== undefined && note.trim() !== (entry?.note ?? '')) save(todayKey, { note });
              setNote(undefined);
            }}
            onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}/>
        </label>}
        {error && <p role="alert">{error}{' '}
          {ready && <button className="underline" onClick={() => {
            if (!inFlight.current) unsaved.current.forEach((_, date) => enqueue(date, {}));
          }}>Retry</button>}
        </p>}
      </div>
      {tip && days[tip.date] && <DayTooltip date={tip.date} entry={days[tip.date]} x={tip.x} y={tip.y}/>}
    </section>
  );
}

export default memo(DaysView);
