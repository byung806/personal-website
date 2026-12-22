'use client';

import { useLayoutEffect, useRef } from 'react';

import { painting } from '@/content/showcase';
import { repaintOf } from '@/lib/repaints';

/** A project's painting: the saved one, or the one the visitor had repainted. */
export default function Painting({ id, className = 'hero-painting', lazy }: { id: string; className?: string; lazy?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const repaint = repaintOf(id);

  useLayoutEffect(() => {
    if (repaint) canvas.current!.getContext('2d')!.drawImage(repaint, 0, 0);
  }, [repaint]);

  if (repaint) return <canvas ref={canvas} width={repaint.width} height={repaint.height} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element -- the page and the flight layer must show the very same file
  return <img className={className} src={painting(id)} alt="" loading={lazy ? 'lazy' : undefined} fetchPriority={lazy ? undefined : 'high'} decoding="sync" />;
}
