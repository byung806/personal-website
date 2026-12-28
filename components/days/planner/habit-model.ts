export type Habit = {
  id: string;
  title: string;
  color: string;
  icon: string;
  target: number;
  /** Empty for a checkoff. Timers accumulate fractional minutes. */
  unit: string;
  xp: number;
};

export function starterHabits(): Habit[] {
  return [
    { id: "water", title: "Drink water", color: "#94cdf7", icon: "water", target: 8, unit: "glasses", xp: 10 },
    { id: "gym", title: "Gym / workout", color: "#f69b88", icon: "gym", target: 45, unit: "minutes", xp: 20 },
    { id: "sleep", title: "Sleep", color: "#a7a7f6", icon: "sleep", target: 8, unit: "hours", xp: 20 },
    { id: "meditation", title: "Meditation", color: "#b5d8bf", icon: "meditation", target: 10, unit: "minutes", xp: 15 },
    { id: "read", title: "Read", color: "#edb58a", icon: "read", target: 20, unit: "pages", xp: 10 },
    { id: "focus", title: "Deep work", color: "#98b6dc", icon: "focus", target: 120, unit: "minutes", xp: 20 },
    { id: "skincare-am", title: "Skincare AM", color: "#ffbcaa", icon: "care", target: 1, unit: "", xp: 10 },
    { id: "skincare-pm", title: "Skincare PM", color: "#eaa3ce", icon: "care", target: 1, unit: "", xp: 10 },
    { id: "no-spend", title: "No-spend day", color: "#b1d399", icon: "save", target: 1, unit: "", xp: 10 },
    { id: "call", title: "Call family", color: "#f187ac", icon: "phone", target: 1, unit: "", xp: 10 },
    { id: "steps", title: "Steps", color: "#e1b68b", icon: "steps", target: 8000, unit: "steps", xp: 15 },
    { id: "journal", title: "Journaling", color: "#dbc3aa", icon: "journal", target: 1, unit: "", xp: 10 },
    { id: "language", title: "Learn a language", color: "#88ceb9", icon: "language", target: 15, unit: "minutes", xp: 15 },
    { id: "clean", title: "Clean 10 minutes", color: "#e2bf83", icon: "care", target: 1, unit: "", xp: 10 },
  ];
}
