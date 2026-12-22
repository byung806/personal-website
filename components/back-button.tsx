'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

/** A solid pill, so it reads over a painting as well as over the white page. */
export default function StickyBackButton() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let lastY = window.scrollY;

    const update = () => {
      const currentY = window.scrollY;
      const isDesktop = window.innerWidth >= 1024;
      if (isDesktop || currentY <= 80 || currentY < lastY) {
        setVisible(true);
      } else {
        setVisible(false);
      }
      lastY = currentY;
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div
      className={`fixed top-0 z-40 px-6 md:px-10 lg:px-16 py-4 md:py-6 pointer-events-none transition-opacity duration-200 ${visible ? 'opacity-100' : 'opacity-0'}`}
    >
      <Link
        href="/"
        className={`flex items-center rounded-full bg-white px-4 py-2 font-sans text-[15px] font-[550] text-[#17161a] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.4)] pill pointer-events-auto`}
      >
        <span aria-hidden className="pill-arrow mr-1">←</span> Projects
      </Link>
    </div>
  );
}
