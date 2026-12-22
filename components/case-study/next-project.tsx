'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { projects } from '@/content/projects';
import { painting, showcase } from '@/content/showcase';
import { setFlight } from '@/lib/flight';

/** The next project's painting at the end of a page; it flies to the top of that page when clicked. */
export default function NextProject({ after }: { after: string }) {
  const router = useRouter();
  const { id } = showcase[(showcase.findIndex((s) => s.id === after) + 1) % showcase.length];
  return (
    <Link
      href={`/p/${id}`}
      className="next-project group"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        e.preventDefault();
        const { x, y, width, height } = e.currentTarget.getBoundingClientRect();
        setFlight({ id, way: 'out', from: { x, y, width, height, radius: 22 } });
        setTimeout(() => router.push(`/p/${id}`), 460);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- same file as the page it opens */}
      <img src={painting(id)} alt="" loading="lazy" />
      <span className="font-sans text-3xl font-[550] tracking-tight md:text-5xl">Next, {projects[id].title}</span>
    </Link>
  );
}
