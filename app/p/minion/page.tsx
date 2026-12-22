import CaseStudyLayout from '@/components/case-study/layout';
import { CaseStudySection, CaseStudyText, CaseStudyHighlight } from '@/components/case-study/section';
import Map from '@/components/minion/map';
import Texts from '@/components/minion/texts';
import { projects } from '@/content/projects';

export default function MinionCaseStudy() {
  return (
    <CaseStudyLayout project={projects.minion} intro={
      <CaseStudySection>
        <CaseStudyText>
          Minion is a contact in my phone that reads my email and calendar and{' '}
          <CaseStudyHighlight>texts me when I need to do something</CaseStudyHighlight>. I can text it too, and it&apos;ll
          look something up, draft an email or check me in for a flight.
        </CaseStudyText>
        <CaseStudyText>
          It started in July 2026 as a way to use Claude from my phone. I&apos;ve sent it over 1,200 texts since then.
          32 of them just say &ldquo;yo&rdquo;.
        </CaseStudyText>
      </CaseStudySection>
    }>
      <figure className="mb-16 md:mb-24">
        <Texts />
        <figcaption className="mt-8 text-sm leading-relaxed text-[rgb(90,96,112)]">
          These are our real texts. I took out links, booking codes, a company&apos;s name and parts of the long ones.
        </figcaption>
      </figure>

      <CaseStudySection title="How it works">
        <CaseStudyText>
          I made a dashboard so I can see what it&apos;s doing. Here it&apos;s replaying two of the chats above, the flight
          check-in and the final that moved.
        </CaseStudyText>
      </CaseStudySection>
      <figure className="mb-16 md:mb-24">
        <Map />
      </figure>

      <CaseStudySection title="When to text me">
        <CaseStudyText>
          This is the hard part. At first it summarized my whole inbox. I told it to only text me when I had to do
          something, and then it got too quiet. In one test it read that an exam had moved and didn&apos;t say anything.
        </CaseStudyText>
        <CaseStudyText>
          Now it keeps a list of what&apos;s coming up, like a trip or a final, and plans what I&apos;ll need and when. If a
          new email changes something, it changes the plan. It can edit calendar events it made, but it has to ask before
          touching mine.
        </CaseStudyText>
      </CaseStudySection>

      <CaseStudySection title="Testing it on old email">
        <CaseStudyText>
          I replay a few days of email with a fake clock and check which texts I would have gotten. Some of the cases are
          from my own inbox, and some I made up.
        </CaseStudyText>
        <CaseStudyText>
          It passed 2 of the first 5. I gave the planning to a stronger model and fixed how email gets to it, and later
          rounds passed <CaseStudyHighlight>121 of 125 runs</CaseStudyHighlight> across 32 cases. The same case can still
          pass once and fail the next time.
        </CaseStudyText>
      </CaseStudySection>

      <CaseStudySection title="What it gets wrong">
        <CaseStudyText>
          It&apos;s bad at math over text. It told me I needed an 89.5% on a final to get an A. I asked to see the work, and
          it came back with 83.1%.
        </CaseStudyText>
        <CaseStudyText>
          It also lost track of what I was replying to. I had asked it about a clogged bathroom, and when I replied
          &ldquo;wait cancel&rdquo; to that, it cancelled my laundry reminders. Now it gets the text I replied to along
          with my reply.
        </CaseStudyText>
      </CaseStudySection>
    </CaseStudyLayout>
  );
}
