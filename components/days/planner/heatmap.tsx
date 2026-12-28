'use client';

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { dayKey } from '@/lib/days';
import { onDay } from './agenda-model';
import s from './heatmap.module.css';

export const WEEKS = 38;
const length = WEEKS * 7;
const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

type Props = {
  id: string;
  title: string;
  through: string;
  describe: (date: string) => { detail: string; color?: string };
  controls?: ReactNode;
  selected?: string;
  onSelect?: (date: string) => void;
  onHover?: (date: string, cell: HTMLElement) => void;
  onLeave?: () => void;
};

// Both histories end on the same square, even across daylight saving changes.
export const Heatmap = memo(function Heatmap({
  id, title, through, describe, controls, selected, onSelect, onHover, onLeave,
}: Props) {
  const [active, setActive] = useState<number | null>(null);
  const weeks = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected === through && weeks.current) weeks.current.scrollLeft = 0;
  }, [selected, through]);
  const dates = useMemo(() => {
    const date = onDay(through);
    date.setDate(date.getDate() - length);
    return Array.from({ length }, () => {
      date.setDate(date.getDate() + 1);
      return { key: dayKey(date), dateLabel: dayLabel.format(date) };
    });
  }, [through]);
  const cells = useMemo(() => dates.map(({ key, dateLabel }) => {
    const { detail, color } = describe(key);
    return { key, label: dateLabel + ' · ' + detail, color };
  }), [dates, describe]);
  const chosen = selected ? cells.findIndex(cell => cell.key === selected) : -1;
  const tabStop = active ?? (chosen < 0 ? length - 1 : chosen);
  return (
    <section id={id} className={`widget wide ${s.map}`} aria-label={title}>
      <header className={s.head}>
        <h2>{title}</h2>
        {active !== null && <output id={id + '-detail'}>{cells[active].label}</output>}
        {controls}
      </header>
      <div ref={weeks} className={s.weeks} dir="rtl" onScroll={onLeave}>
        <div dir="ltr" className={s.history} onPointerLeave={e => {
          if (e.pointerType === 'mouse') setActive(null);
          onLeave?.();
        }}>
          {cells.map(({ key, label, color }, i) => (
            <button key={key} aria-label={onSelect ? 'Open ' + key : label}
              aria-describedby={onSelect && active === i ? id + '-detail' : undefined} data-date={key}
              aria-pressed={onSelect ? selected === key : undefined}
              data-logged={!!color} data-active={active === i}
              style={color ? { '--cell': color } as CSSProperties : undefined}
              tabIndex={i === tabStop ? 0 : -1}
              onFocus={() => setActive(i)} onBlur={() => { setActive(null); onLeave?.(); }}
              onClick={e => {
                e.currentTarget.focus({ preventScroll: true });
                setActive(i);
                onSelect?.(key);
              }}
              onPointerEnter={e => {
                if (e.pointerType !== 'mouse') return;
                setActive(i);
                onHover?.(key, e.currentTarget);
              }}
              onKeyDown={e => {
                if (e.key === 'Escape') { setActive(null); onLeave?.(); return; }
                const offsets: Record<string, number> = {
                  ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -i, End: length - 1 - i,
                };
                if (!(e.key in offsets)) return;
                e.preventDefault();
                const index = i + offsets[e.key];
                const next = e.currentTarget.parentElement?.children[index];
                if (next instanceof HTMLButtonElement) {
                  next.focus();
                  onHover?.(cells[index].key, next);
                }
              }}/>
          ))}
        </div>
      </div>
    </section>
  );
});
