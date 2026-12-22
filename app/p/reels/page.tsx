import CaseStudyLayout from '@/components/case-study/layout';
import { CaseStudySection, CaseStudyText } from '@/components/case-study/section';
import { Reel } from '@/components/reels/reel-clip';
import { projects } from '@/content/projects';

/** The six most watched, in order (Instagram, TikTok and YouTube views added up, December 22, 2026). */
const reels = [
  ['wood', 'How a piece of wood dates the Vikings'],
  ['sea', 'Why square waves are dangerous'],
  ['sealion', 'How a sea lion handcuffs a diver'],
  ['ice', 'The ice that remembers Rome'],
  ['shell', 'The seashell that remembers longer years'],
  ['rice', 'How a rice cooker knows when to stop'],
];

export default function ReelsCaseStudy() {
  return (
    <CaseStudyLayout project={projects.reels} intro={
      <CaseStudySection>
        <CaseStudyText>
          I work on the scripts, and Claude writes the code that builds and animates each scene. These six
          have been watched the most.
        </CaseStudyText>
      </CaseStudySection>
    }>
      <div className="reels">{reels.map(([name, title]) => <Reel key={name} name={name} title={title} />)}</div>
    </CaseStudyLayout>
  );
}
