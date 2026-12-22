import Image from 'next/image';
import { ProjectMetadata } from '@/content/projects';
import { showcase } from '@/content/showcase';
import Link from 'next/link';
import { ReactNode } from 'react';
import PaintedHero from './painted-hero';

function MetadataPanel({ logo, year, role, team, tools, links, project, cols = 2 }: {
  logo?: string; year?: string; role?: string; team?: string; tools?: string[];
  links?: { label: string; url: string }[]; project?: ProjectMetadata;
  cols?: 1 | 2;
}) {
  const gridClass = cols === 1 ? 'grid-cols-1' : 'grid-cols-2';
  return (
    <>
      {logo && cols === 1 && (
        <div className="relative w-14 h-14 mb-6">
          <Image src={logo} alt="" fill className="object-contain" sizes="56px" />
        </div>
      )}
      <div className={`grid ${gridClass} gap-x-8 gap-y-6 text-sm`}>
        {year && <div><p className="font-semibold text-[rgb(18,18,19)] dark:text-gray-200 mb-0.5">Year</p><p className="text-gray-500 dark:text-gray-400">{year}</p></div>}
        {role && <div><p className="font-semibold text-[rgb(18,18,19)] dark:text-gray-200 mb-0.5">Role</p><p className="text-gray-500 dark:text-gray-400">{role}</p></div>}
        {team && (
          <div>
            <p className="font-semibold text-[rgb(18,18,19)] dark:text-gray-200 mb-0.5">Team</p>
            <p className="text-gray-500 dark:text-gray-400">
              {project?.teamHighlight && team.startsWith(project.teamHighlight) ? (
                <><span className="text-[#81cc3e] font-medium">{project.teamHighlight}</span>{team.slice(project.teamHighlight.length).trimStart()}</>
              ) : team}
            </p>
          </div>
        )}
        {tools && tools.length > 0 && <div><p className="font-semibold text-[rgb(18,18,19)] dark:text-gray-200 mb-0.5">Tools</p><p className="text-gray-500 dark:text-gray-400">{tools.join(', ')}</p></div>}
      </div>
      {links && links.length > 0 && (
        <div className={`mt-6 ${cols === 2 ? 'flex flex-row flex-wrap gap-x-6 gap-y-2' : 'flex flex-col gap-2'}`}>
          {links.map((link) => (
            <a key={link.label} href={link.url} target="_blank" rel="noopener noreferrer"
              className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors">
              {link.label} ↗
            </a>
          ))}
        </div>
      )}
    </>
  );
}

interface CaseStudyLayoutProps {
  project: ProjectMetadata;
  intro?: ReactNode;
  children: ReactNode;
}

export default function CaseStudyLayout({ project, intro, children }: CaseStudyLayoutProps) {
  const { logo, year, role, team, tools, links } = project;
  const item = showcase.find((s) => s.id === project.id)!;
  const details = (cols: 1 | 2) => (
    <MetadataPanel logo={logo} year={year} role={role} team={team} tools={tools} links={links} project={project} cols={cols} />
  );

  return (
    <div className="w-full">
      <PaintedHero key={project.id} item={item} project={project} />

      <div className="px-5 sm:px-8 md:px-12 lg:px-16 pt-14 md:pt-24 pb-14 md:pb-20">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,200px)_1fr] gap-12 lg:gap-20">
          <aside className="hidden lg:block lg:sticky lg:top-24 lg:self-start">{details(1)}</aside>
          <main className="min-w-0">
            {intro}
            <div className="block lg:hidden mb-14">{details(2)}</div>
            {children}
          </main>
        </div>
      </div>

      <Link href="/" className="all-projects"><span aria-hidden>←</span> All projects</Link>
    </div>
  );
}
