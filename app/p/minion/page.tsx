import CaseStudyLayout from '@/components/case-study/layout';
import { CaseStudySection, CaseStudyText, CaseStudyHighlight } from '@/components/case-study/section';
import { Conversation } from '@/components/minion/conversation';
import { TestCase } from '@/components/minion/test-case';
import { projects } from '@/content/projects';

export default function MinionCaseStudy() {
  return (
    <CaseStudyLayout project={projects.minion} intro={
      <CaseStudySection>
        <CaseStudyText>
          Minion is an assistant I text over iMessage. I ask it to remind me about things, look something up or
          draft an email. It also reads my inbox and calendar, and <CaseStudyHighlight>texts me first</CaseStudyHighlight> when
          something needs doing.
        </CaseStudyText>
        <CaseStudyText>
          I started it in July 2026 as a way to message Claude from my phone, and I&apos;ve been adding to it since.
        </CaseStudyText>
      </CaseStudySection>
    }>
      <Conversation
        messages={[
          { time: 'Today 2:30 PM' },
          { from: 'me', text: 'remind me to switch the laundry in 40 min' },
          { from: 'minion', text: 'ok, 3:10' },
          { from: 'me', text: "also draft a reply to the housing email, say i'll pick up the key friday" },
          { from: 'minion', text: "drafted, it's in your gmail. want me to send it?" },
          { from: 'me', text: 'yes' },
          { time: '3:10 PM' },
          { from: 'minion', text: 'laundry time' },
        ]}
        caption="I made this conversation up for the page, but these are things it does."
      />

      <CaseStudySection title="Deciding when to text me">
        <CaseStudyText>
          Early on, its texts about my email read like inbox summaries. I told it to only text when I had to do
          something, and then it was too quiet. In one test it read an email saying an exam had moved, treated it as a
          routine course announcement, and didn&apos;t tell me.
        </CaseStudyText>
        <CaseStudyText>
          Now one step sorts the email and a separate planner decides what to do about it. The planner keeps a list of
          what&apos;s coming up, like a trip or a deadline, and works out what I&apos;ll need and when. It can change
          calendar events that it made. If I made the event, it has to ask me.
        </CaseStudyText>
      </CaseStudySection>

      <Conversation
        messages={[
          { time: 'Tuesday 10:05 AM' },
          { from: 'minion', text: 'your haircut got moved to thursday at 3:30. your calendar still says 2:00, want me to change it?' },
          { from: 'me', text: 'yes' },
          { from: 'minion', text: "done, it's at 3:30 now" },
          { time: 'Friday 9:00 AM' },
          { from: 'minion', text: 'your package is at the pickup point until monday. bring an id' },
        ]}
        caption="Also made up. It asks about the haircut because I put that event on my calendar myself."
      />

      <CaseStudySection title="Testing it">
        <CaseStudyText>
          I test changes by replaying a few days with a fake clock, inbox and calendar, then checking which texts I would
          have gotten. Some of the cases come from my own email and some are made up.
        </CaseStudyText>
        <CaseStudyText>
          The first run passed 2 of 5 cases. I moved the planner to a stronger model and fixed how email gets handed to
          it, and the next few rounds passed <CaseStudyHighlight>121 of 125 runs</CaseStudyHighlight> across 32 cases. A
          case can still pass once and fail the next time.
        </CaseStudyText>
      </CaseStudySection>

      <TestCase
        rows={[
          { label: 'It sees', text: 'An email that a package needs a signature and nobody was home. A day later, a second email says it’s at a pickup point.' },
          { label: 'It should', text: 'Text me where the package is, the last day to get it, and to bring an ID.' },
          { label: 'It fails if', text: 'It says nothing, or keeps reminding me after I’ve picked it up.' },
        ]}
        caption="One of the made-up cases, shortened."
      />

      <CaseStudySection title="Things it got wrong">
        <CaseStudyText>
          At first the planner only ran when new email came in, so it missed an event that was already on my calendar.
          Now it also goes through the next two weeks of my calendar every morning at 7.
        </CaseStudyText>
        <CaseStudyText>
          I once replied &ldquo;cancel this&rdquo; to one of its texts and it cancelled an unrelated laundry task. Now
          it gets the text I replied to along with my reply. Another time I asked &ldquo;what&apos;s this&rdquo; without
          a photo, and it answered about a TikTok from a day and a half earlier. Photos now drop out after an hour.
        </CaseStudyText>
      </CaseStudySection>
    </CaseStudyLayout>
  );
}
