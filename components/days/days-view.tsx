'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, PenLine, X } from 'lucide-react';
import { METERS, dayScore, dayKey, scoreColor, type DayEntry, type MeterKey, type Meters } from '@/lib/days';
import TodayBox from './today-box';
import Meter from './meter';
import DayTooltip from './day-tooltip';

const LOCAL_LOG = 'days-widget-demo';
const BG = '#07070b';
type DayPatch = { meters?: Meters; note?: string };

/**
 * A daily self-evaluation log: a GitHub-style grid of past days (hover one for its meters and note),
 * ending in one big box for today that fills with the average of today's meters.
 * Clicking a past day opens it in the box; its edits are staged over a ghost of what was saved
 * and only written once confirmed. Clicking today's dot goes back to today.
 * Pass ?key=<DAYS_KEY> once; it is remembered in localStorage.
 */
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

  const today = new Date(todayKey + 'T12:00:00');
  const day = selected ?? todayKey;
  const isPast = day !== todayKey;
  const entry = days[day];
  const note = noteDraft ?? entry?.note ?? '';
  const [yr, mo, dd] = day.split('-').map(Number);
  const dayDate = new Date(yr, mo - 1, dd);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setSelected(null);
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
        entries = JSON.parse(localStorage.getItem(LOCAL_LOG) || '[]');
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

  const open = (date: string) => {
    setSelected(date === todayKey ? null : date);
    setStaged({});
    setDraft(null);
    setNote(undefined);
  };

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

  const small = width < 550;
  // Today and its meters are the centerpiece: a big box and fat pills that are easy to grab
  const todaySize = small ? 124 : 168;
  const pillWidth = small ? Math.min(38, Math.floor((width-54)/5)) : 42;
  const pillGap = small ? 10 : 14;
  // The history grid sits underneath as a smaller strip
  const cell = small ? 10 : 12;
  const gap = 3;
  const weeks = Math.max(4, Math.min(53, Math.floor((Math.min(width - 12, 900) + gap) / (cell + gap))));

  // Columns are weeks (Sunday on top); the last column is this week, ending with today
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() - 7 * (weeks - 1));
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const columns = Array.from({ length: weeks }, (_, c) =>
    Array.from({ length: 7 }, (_, r) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + c * 7 + r);
      return d <= midnight ? dayKey(d) : null;
    }),
  );

  // Month names sit over the first week of each month, GitHub-style; a label crowded by the next is dropped
  const months = columns
    .map((_, c) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + c * 7))
    .map((d, c, all) => (c === 0 || d.getMonth() !== all[c - 1].getMonth() ? { c, d } : null))
    .filter((m): m is { c: number; d: Date } => m !== null)
    .filter((m, i, all) => !all[i + 1] || all[i + 1].c - m.c >= 3);

  const showTip = (date: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const x = Math.min(window.innerWidth - 130, Math.max(130, r.left + r.width / 2));
    setTip({ date, x, y: r.top });
  };

  useEffect(() => {
    const dismiss = () => setTip(null);
    window.addEventListener('scroll', dismiss, { passive: true });
    return () => window.removeEventListener('scroll', dismiss);
  }, []);

  const meters = METERS.map((m) => (
    <Meter
      key={m.key}
      meter={!accessKey && m.key === 'social' ? { ...m, description: 'Time with friends and family' } : m}
      width={pillWidth}
      height={small ? 120 : todaySize - 26}
      value={liveMeters[m.key] ?? null}
      ghost={isPast && liveMeters[m.key] !== entry?.meters[m.key] ? entry?.meters[m.key] ?? null : null}
      editable={ready}
      onDraft={(v) => setDraft({ key: m.key, value: v })}
      onCommit={(v) => commitMeter(m.key, v)}
    />
  ));

  const noteInput = ready && (
    <label
      className="flex w-full max-w-sm items-center gap-2 rounded-xl border bg-white/[0.04] px-3 py-2 transition-colors focus-within:bg-white/[0.07]"
      style={{ borderColor: value ? scoreColor(value, 0.4) : 'rgba(255, 255, 255, 0.14)' }}
    >
      <PenLine size={13} className="shrink-0 text-white/45" />
      <input
        value={note}
        maxLength={280}
        placeholder={isPast ? 'One line about this day' : 'One line about today'}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => {
          if (isPast) return;
          if (noteDraft !== undefined && note.trim() !== (entry?.note ?? '')) save(todayKey, { note });
          setNote(undefined);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="w-full bg-transparent text-sm text-white/85 outline-none placeholder:text-white/30"
      />
    </label>
  );

  return (
    <section id="days" className="widget log-widget"
      style={{
        backgroundColor: BG,
        backgroundImage: value
          ? `radial-gradient(ellipse at 50% 40%, ${scoreColor(value, 0.06 + value / 900)}, transparent 60%)`
          : undefined,
      }}
      onClick={() => setTip(null)}
    >
      <div className="flex items-center justify-between mb-5">
        <h2>Days</h2>
        {isPast && <button onClick={() => open(todayKey)} className="text-white/70">Back to today</button>}
      </div>
      {error && <p role="alert" className="mb-3 text-center">{error}{' '}
        {ready && <button className="underline" onClick={() => {
          if (!inFlight.current) unsaved.current.forEach((_, date) => enqueue(date, {}));
        }}>Retry</button>}
      </p>}
      <div ref={wrapRef} className="w-full flex flex-col items-center gap-6">
        {width > 0 && (
          <>
            <div className="flex max-w-full flex-col items-center gap-5">
              <div className={`flex items-end ${small ? 'flex-col items-center gap-5' : 'gap-9'}`}>
                <TodayBox size={todaySize} date={dayDate} value={value} ghost={ghostScore} editable={ready && !isPast} pulse={pulse} />
                <div className="day-meters flex" style={{ gap: pillGap }}>{meters}</div>
              </div>
              {noteInput}
              {isPast && pending && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] py-1.5 pl-4 pr-1.5 text-sm text-white/70"
                >
                  Overwrite {dayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}?
                  <button
                    aria-label="Discard changes"
                    onClick={() => { setStaged({}); setNote(undefined); }}
                    className="rounded-lg p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white/80"
                  >
                    <X size={15} />
                  </button>
                  <button
                    onClick={confirmOverwrite}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-white transition-colors hover:brightness-110"
                    style={{ background: value ? scoreColor(value, 0.85) : 'rgba(255, 255, 255, 0.15)' }}
                  >
                    <Check size={15} /> Overwrite
                  </button>
                </motion.div>
              )}
            </div>
            <div className="flex flex-col" style={{ gap: gap * 2 }}>
              <div className="relative h-3 text-[10px] leading-3 text-white/30 select-none">
                {months.map(({ c, d }) => (
                  <span key={c} className="absolute" style={{ left: c * (cell + gap) }}>
                    {d.toLocaleString('en-US', { month: 'short' })}
                  </span>
                ))}
              </div>
              <div className="day-history flex" style={{ gap }}>
                {columns.map((col, c) => (
                  <div key={c} className="flex flex-col" style={{ gap }}>
                    {col.map((date, r) => {
                      if (!date) return <div key={r} style={{ width: cell, height: cell }} />;
                      // The open day's dot follows the meters live and wears a ring, tying the grid to the box above
                      const isOpen = date === day;
                      const score = isOpen ? value : days[date]?.score;
                      return (
                        <button
                          aria-label={`Open ${date}`}
                          aria-pressed={isOpen}
                          tabIndex={isOpen ? 0 : -1}
                          key={date}
                          onKeyDown={(e) => {
                            const delta = { ArrowLeft:-7, ArrowRight:7, ArrowUp:-1, ArrowDown:1 }[e.key];
                            if (!delta) return;
                            e.preventDefault();
                            const buttons = e.currentTarget.closest('.day-history')?.querySelectorAll('button');
                            const next = buttons?.[c * 7 + r + delta];
                            if (next) {
                              next.focus();
                              showTip(next.dataset.date!, next);
                            }
                          }}
                          data-date={date}
                          onBlur={() => setTip(null)}
                          onPointerEnter={(e) => showTip(date, e.currentTarget)}
                          onPointerLeave={() => setTip(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            showTip(date, e.currentTarget);
                            if (ready) open(date);
                          }}
                          style={{
                            animationDelay: `${(weeks - c) * 14 + r * 10}ms`,
                            width: cell,
                            height: cell,
                            borderRadius: cell * 0.3,
                            cursor: ready ? 'pointer' : undefined,
                            background: score ? scoreColor(score) : 'rgba(255, 255, 255, 0.05)',
                            boxShadow: [
                              score ? `0 0 ${score / 12}px ${scoreColor(score, 0.45)}` : '',
                              isOpen ? `0 0 0 1.5px ${BG}, 0 0 0 2.5px rgba(255, 255, 255, 0.7)` : '',
                            ].filter(Boolean).join(', ') || undefined,
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
      {tip && <DayTooltip date={tip.date} entry={days[tip.date]} x={tip.x} y={tip.y} />}
    </section>
  );
}

export default memo(DaysView);
