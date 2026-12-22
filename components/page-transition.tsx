'use client';

import { motion } from 'framer-motion';
import { usePathname } from 'next/navigation';

/** Fades the site in when it first loads. Pages after that swap at once; what moves between them is in flight.tsx. */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/minion' || pathname.startsWith('/minion/')) return <>{children}</>;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, ease: 'linear' }}>
      {children}
    </motion.div>
  );
}
