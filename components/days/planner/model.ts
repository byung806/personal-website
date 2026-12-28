import { moveDay, starterAgenda, taskCounts, type AgendaData } from './agenda-model';
import { starterBooks, type Book } from './library-model';
import { starterHabits, type Habit } from './habit-model';

export type Sky = 'dawn' | 'day' | 'sunset' | 'night';
export type Daily = { values: Record<string, number>; mood?: number; energy?: number };
export type PlannerData = {
  name: string;
  sky?: Sky;
  days: Record<string, Daily>;
  habits: Habit[];
  timer?: { id: string; date: string; started: number };
  books: Book[];
  readingGoal?: number;
  agenda: AgendaData;
};

export function adjusted(data: PlannerData, date: string, id: string, value: number): PlannerData {
  const day = data.days[date];
  return { ...data, days: { ...data.days, [date]: { ...day, values: { ...day?.values, [id]: value } } } };
}

export function starter(today: string, demo: boolean, name: string): PlannerData {
  const habits = starterHabits();
  const days: PlannerData['days'] = {};
  // The public sandbox has its own calendar, never merged into the private account.
  if (demo) {
    const streaks = [28, 0, 2, 16, 10, 16, 46, 9, 0, 28, 0, 5, 0, 2];
    for (let n = 1; n <= 47; n++) {
      const values: Daily['values'] = {};
      habits.forEach((h, i) => {
        if (n <= streaks[i]) values[h.id] = h.target;
      });
      days[moveDay(today, -n)] = { values };
    }
    for (let n = 49; n <= 174; n++) {
      const values: Daily['values'] = n % 2 ? { steps: 8000 } : { language: 15 };
      if (n % 3 === 0) values.journal = 1;
      days[moveDay(today, -n)] = { values };
    }
    days[today] = { values: { water: 5, gym: 45, sleep: 8, meditation: 10, read: 20, focus: 45, 'skincare-am': 1, 'skincare-pm': 1 } };
  }
  return { name, days, habits, books: starterBooks(demo, today), agenda: starterAgenda(today, demo) };
}

export function streakFor(days: PlannerData['days'], today: string, habit?: Habit) {
  const hit = (key: string) => {
    const values = days[key]?.values;
    if (!values) return false;
    return habit ? values[habit.id] >= habit.target : Object.values(values).some(v => v > 0);
  };
  let date = hit(today) ? today : moveDay(today, -1);
  let count = 0;
  while (hit(date)) {
    date = moveDay(date, -1);
    count++;
  }
  return count;
}

export function progress(data: PlannerData, today: string) {
  const { days, habits, agenda } = data;
  const score = (date: string) => habits.reduce((xp,h) =>
    xp + (days[date]?.values[h.id] >= h.target ? h.xp : 0), 0);
  const tasks = taskCounts(agenda, today);
  const xp = score(today) + tasks.done * 10;
  const dates = new Set([...Object.keys(days), ...Object.keys(agenda.tasks)]);
  let totalXP = 0;
  dates.forEach(d => { totalXP += score(d) + taskCounts(agenda, d).done * 10; });
  let level = 1, levelXP = totalXP, levelGoal = 160;
  while (levelXP >= levelGoal) {
    levelXP -= levelGoal;
    levelGoal += 80;
    level++;
  }
  const values = days[today]?.values;
  const balance = [
    ['sleep', 'water', 'gym', 'steps', 'skincare-am', 'skincare-pm'],
    ['focus', 'meditation', 'read', 'language'],
    ['call', 'clean', 'journal', 'no-spend'],
  ].map(group => {
    const items = habits.filter(h => group.includes(h.id));
    return Math.round(100 * items.reduce((sum,h) => sum + Math.min(1, (values?.[h.id] || 0) / h.target), 0) / (items.length || 1));
  });
  return { streak: streakFor(days, today), xp, totalXP, level, levelXP, levelGoal, balance };
}
