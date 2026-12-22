import CaseStudyLayout from '@/components/case-study/layout';
import { CaseStudySection, CaseStudyText, CaseStudyHighlight } from '@/components/case-study/section';
import { CaseStudySingleImage } from '@/components/case-study/single-image';
import { ReelClip, ReelRow } from '@/components/reels/reel-clip';
import { projects } from '@/content/projects';

export default function ReelsCaseStudy() {
  return (
    <CaseStudyLayout project={projects.reels} intro={
      <CaseStudySection>
        <CaseStudyText>
          Solid Mocha is an account where I post explainers that are about a minute long, on things like how a zipper
          locks. I work on the script, and AI writes the code for the 3D animation. I&apos;ve
          posted <CaseStudyHighlight>17 since December 14</CaseStudyHighlight>.
        </CaseStudyText>
      </CaseStudySection>
    }>
      <ReelRow>
        <ReelClip
          name="wood"
          title="How a piece of wood dates the Vikings"
          note="About 40,000 views"
          url="https://www.youtube.com/watch?v=IIlFeAS-jLY"
        />
        <ReelClip
          name="sea"
          title="Why square waves are dangerous"
          note="About 35,000 views"
          url="https://www.youtube.com/watch?v=1G-gliJPITQ"
        />
      </ReelRow>
      <p className="-mt-6 mb-14 text-sm leading-relaxed text-[rgb(90,96,112)] dark:text-gray-400 md:mb-16">
        Silent clips. The titles link to the full reels. Views are from YouTube, Instagram and TikTok, checked around December 20.
      </p>

      <CaseStudySection title="How I make one">
        <CaseStudyText>
          I built a local web app for this. It takes a script, records the narration with an AI voice, and plans the
          shots around when each word is spoken. Claude writes the scene in Three.js, and my Mac renders it frame by
          frame.
        </CaseStudyText>
        <CaseStudyText>
          None of it is generated video. The objects are all built in code, so when a shot is wrong I can leave a note on
          it and have that part changed. Claude also gets sheets of frames from its own render and fixes the shots that
          are hard to follow.
        </CaseStudyText>
      </CaseStudySection>

      <CaseStudySingleImage
        src="/p/reels/contact-sheet.jpg"
        alt="Eighteen frames from a reel about rocks that slide across a dry lakebed"
        aspectRatio="auto"
        caption="One of those sheets, from a reel about rocks that slide across a dry lakebed."
      />

      <CaseStudySection title="Switching renderers">
        <CaseStudyText>
          The first drafts of the zipper and Northern Lights reels were made in Blender. A small Northern Lights draft
          took 33 minutes. I tried the same reel in Three.js, liked how it looked, and switched.
        </CaseStudyText>
      </CaseStudySection>

      <ReelRow>
        <ReelClip
          name="zipper"
          title="How a zipper locks its teeth"
          url="https://www.youtube.com/watch?v=v5HVvNxjR-E"
        />
        <ReelClip
          name="quartz"
          title="How a rock keeps time in your watch"
          url="https://www.youtube.com/watch?v=i-prijUkOPU"
        />
      </ReelRow>

      <CaseStudySection title="What people watched">
        <CaseStudyText>
          Northern Lights was one of the first I posted, and <CaseStudyHighlight>almost half</CaseStudyHighlight> of the
          people who saw it on Instagram skipped it. For the wood reel it was 14%.
        </CaseStudyText>
        <CaseStudyText>
          Most of my reels stop at around 2,000 views on Instagram. The wood and square waves ones got about 8,700 and
          7,200 there, and more on YouTube. Both leave their main question open until close to the end, so I&apos;m
          trying that again. Two reels isn&apos;t much to go on yet.
        </CaseStudyText>
      </CaseStudySection>
    </CaseStudyLayout>
  );
}
