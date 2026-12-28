'use client';

import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { PlannerData, progress } from './model';

export type Planner = {
  today: string;
  data: PlannerData;
  update: (change: (data: PlannerData) => PlannerData) => void;
  stats: ReturnType<typeof progress>;
  demo: boolean;
  panel: string | null;
  open: (name: string) => void;
  close: () => void;
};

export const PlannerContext = createContext<Planner | null>(null);

export function usePlanner() {
  const planner = useContext(PlannerContext);
  if (!planner) throw new Error('Missing planner context');
  return planner;
}

export function Modal({ title, children, className = '', onClose }: {
  title: string; children: ReactNode; className?: string; onClose?: () => void;
}) {
  const { close } = usePlanner();
  const dismiss = onClose ?? close;
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className={`planner-dialog ${className}`} aria-labelledby={id}
      onCancel={e => { e.preventDefault(); dismiss(); }}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss();
      }}>
      <div className="dialog-header">
        <h2 id={id}>{title}</h2>
        <button type="button" onClick={dismiss} aria-label="Close" className="round-action"><X size={18}/></button>
      </div>
      {children}
    </dialog>
  );
}
