import { dayKey } from '@/lib/days';

export type Priority = { id: string; title: string; done: boolean };
export type EventItem = {
  id: string;
  title: string;
  day: string;
  start: number; // local minutes after midnight
  end: number;
  color: string;
  kind: 'event' | 'task' | 'all';
  done?: boolean;
};
export type Goal = {
  id: string;
  title: string;
  why: string;
  group: string;
  by: string;
  value: number;
  target: number;
  unit: string;
  steps?: Priority[];
  habit?: string;
};
export type Entry = { text: string; highlights: string[] };
export type Expense = { id: string; title: string; day: string; cents: number; category: string };
export type Photo = { id: string; title: string; caption: string; art: string; percent: number };
export type Note = { id: string; title: string; body: string; day: string; pinned: boolean };

export type AgendaData = {
  tasks: Record<string, Priority[]>;
  events: EventItem[];
  goals: Goal[];
  journal: Record<string, Entry>;
  expenses: Expense[];
  budgets: Record<string, number>;
  photos: Photo[];
  notes: Note[];
};

export function taskCounts(agenda: AgendaData, today: string) {
  const tasks = agenda.tasks[today] ?? [];
  return { done: tasks.filter(task => task.done).length, total: tasks.length };
}

// Work in local dates throughout. Adding 24 hours crosses the wrong day at some DST boundaries.
export function onDay(day: string) {
  return new Date(day + 'T12:00:00');
}

export function moveDay(day: string, delta: number) {
  const date = onDay(day);
  date.setDate(date.getDate() + delta);
  return dayKey(date);
}

export function monday(day: string) {
  return moveDay(day, -((onDay(day).getDay() + 6) % 7));
}

export function dateLabel(day: string, format: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return onDay(day).toLocaleDateString('en-GB', format);
}

export function putItem<T extends { id: string }>(items: T[], item: T) {
  if (!items.some(existing => existing.id === item.id)) return [item, ...items];
  return items.map(existing => existing.id === item.id ? item : existing);
}

export const eventColors = {
  Personal: '#925947',
  Work: '#516f92',
  Social: '#994e71',
  Errands: '#826534',
  Health: '#427864',
  Study: '#78609d',
};

export function starterAgenda(today: string, demo: boolean): AgendaData {
  const agenda: AgendaData = {
    tasks: {}, events: [], goals: [], journal: {}, expenses: [], budgets: {}, photos: [], notes: [],
  };
  if (!demo) return agenda;

  agenda.tasks[today] = [
    { id: 'one', title: 'Finish the portfolio case study', done: true },
    { id: 'two', title: 'Book flights to Lisbon', done: true },
    { id: 'three', title: 'Prep slides for Thursday', done: false },
  ];
  const startOfWeek = monday(today);
  function schedule(day: string, title: string, start: number, end: number,
    color = eventColors.Personal, kind: EventItem['kind'] = 'event') {
    agenda.events.push({ id: 'event-' + agenda.events.length, day, title, start, end, color, kind });
  }
  for (let i = 0; i < 7; i++) {
    const day = moveDay(startOfWeek, i);
    if (day === today || i < 5 && i % 2 === 0) schedule(day, 'Morning yoga', 420, 465);
    if (day === today || i < 5) schedule(day, 'Team stand-up', 570, 595, eventColors.Work);
    if (day === today) {
      schedule(day, 'Send invoice to Studio North', 960, 990, eventColors.Work, 'task');
      schedule(day, 'Gym — legs', 1080, 1140);
      continue;
    }
    if (i === 1 || i === 3) schedule(day, 'Deep work block', 600, 720, eventColors.Work);
    if (i === 3) schedule(day, 'Design review', 900, 960, eventColors.Work);
    if (i === 4) {
      schedule(day, 'Lunch with Sofia', 780, 840, eventColors.Social);
      schedule(day, 'Dentist', 990, 1035);
    }
    if (i === 5) {
      schedule(day, 'Sofia’s birthday', 0, 1440, eventColors.Social, 'all');
      schedule(day, 'Farmers market', 600, 690, eventColors.Errands);
    }
    if (i === 6) schedule(day, 'Long walk + podcast', 540, 600);
  }
  const by = (months: number) => moveDay(today, 30 * months).slice(0, 7);
  agenda.goals = [
    { id: 'meditate', title: 'Meditate 100 times', why: 'A quieter head, one breath at a time.', by: by(3),
      value: 42, target: 100, unit: 'sessions', group: 'Mind', habit: 'meditation' },
    { id: 'books', title: 'Read 24 books', why: 'Less scrolling, more stories.', by: by(8),
      value: 11, target: 24, unit: 'books', group: 'Growth' },
    { id: 'newsletter', title: 'Launch my design newsletter', why: 'Share what I learn, build in public.', by: by(4),
      value: 0, target: 5, unit: 'milestones', group: 'Work & Study',
      steps: ['Pick a name', 'Write 3 issues ahead', 'Design the template', 'Tell 20 friends', 'Hit send']
        .map((title, i) => ({ id: 'step-' + i, title, done: i < 2 })) },
    { id: 'spanish', title: 'Hold a 20-minute conversation in Spanish', why: 'For Lisbon, Madrid and Abuela.',
      by: by(7), value: 41.7, target: 100, unit: 'hours', group: 'Growth' },
    { id: 'save', title: 'Save a $6,000 safety net', why: 'Calm money, calm mind.', by: by(10),
      value: 3900, target: 6000, unit: '$', group: 'Money' },
  ];
  agenda.budgets[today.slice(0, 7)] = 60000;
  agenda.expenses = [
    { id: 'shop', title: 'Groceries', day: today, cents: 6100, category: 'Groceries' },
    { id: 'film', title: 'Cinema', day: today, cents: 1700, category: 'Leisure' },
    { id: 'phone', title: 'Phone', day: today, cents: 2500, category: 'Home' },
  ];
  agenda.photos = [
    { id: 'sunset', title: 'Slow mornings', caption: 'Walk before work', art: 'Sunset', percent: 33 },
    { id: 'mountain', title: 'Ten days off the grid', caption: 'Booked for August', art: 'Mountains', percent: 75 },
    { id: 'lisbon', title: 'Lisbon in spring', caption: 'Save for the trip', art: 'Lisbon', percent: 62 },
  ];
  agenda.journal[moveDay(today, -1)] = {
    text: 'A long walk home in the last of the light.',
    highlights: ['The light at 4 pm', 'A call home', 'I finished something'],
  };
  agenda.notes = [
    { id: 'packing', title: 'Weekend packing list', body: 'Camera, a book, walking shoes.\nPick up film before Friday.', day: today, pinned: true },
    { id: 'plants', title: 'Plant care', body: 'Turn the pots on the windowsill every Sunday.', day: moveDay(today, -2), pinned: false },
  ];
  return agenda;
}
