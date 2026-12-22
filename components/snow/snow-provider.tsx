'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { usePathname } from 'next/navigation';

const STORAGE_KEY = 'snow';
// How long turning the snow off takes to blow it away, before the snow and the sky fade out.
export const BLOW_MS = 1400;

interface SnowContextType {
  isSnowing: boolean;
  toggleSnow: () => void;
}

const SnowContext = createContext<SnowContextType | undefined>(undefined);

/// Whether it's snowing on the homepage. Snowing turns the page into a winter day (`snow-day` on <html>). On by default; the on/off choice is remembered, and it starts off for reduced motion.
export function SnowProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [isSnowing, setIsSnowing] = useState(false);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch {}
    setIsSnowing(saved ? saved === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  const snowing = isSnowing && pathname === '/';
  useEffect(() => {
    const light = () => { document.documentElement.classList.toggle('snow-day', snowing); };
    // Turned off on the homepage: the sky stays while the snow blows away, so it can be seen going.
    if (snowing || pathname !== '/') return light();
    const timer = setTimeout(light, BLOW_MS);
    return () => clearTimeout(timer);
  }, [snowing, pathname]);

  const toggleSnow = () => {
    setIsSnowing(prev => {
      try { localStorage.setItem(STORAGE_KEY, prev ? 'off' : 'on'); } catch {}
      return !prev;
    });
  };

  return (
    <SnowContext.Provider value={{ isSnowing, toggleSnow }}>
      {children}
    </SnowContext.Provider>
  );
}

export function useSnow() {
  const context = useContext(SnowContext);
  if (context === undefined) throw new Error('useSnow must be used within a SnowProvider');
  return context;
}
