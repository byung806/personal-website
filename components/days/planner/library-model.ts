export type Book = {
  id: string;
  title: string;
  author: string;
  pages: number;
  page: number;
  color: number;
  note: string;
  finished?: string;
  // The first page of today's session lets a slider correction undo only today's reading.
  session?: { date: string; start: number };
};

const titles: [string, string, number][] = [
  ['Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin', 416],
  ['Four Thousand Weeks', 'Oliver Burkeman', 288],
  ['The Creative Act', 'Rick Rubin', 432],
  ['Pachinko', 'Min Jin Lee', 496],
  ['Wintering', 'Katherine May', 256],
  ['The Song of Achilles', 'Madeline Miller', 416],
  ['Piranesi', 'Susanna Clarke', 272],
  ['The Midnight Library', 'Matt Haig', 304],
  ['Atomic Habits', 'James Clear', 320],
  ['Klara and the Sun', 'Kazuo Ishiguro', 320],
  ['Braiding Sweetgrass', 'Robin Wall Kimmerer', 408],
  ['Circe', 'Madeline Miller', 400],
  ['Deep Work', 'Cal Newport', 304],
  ['Normal People', 'Sally Rooney', 288],
  ['The Overstory', 'Richard Powers', 512],
  ['Educated', 'Tara Westover', 352],
  ['Quiet', 'Susan Cain', 368],
];

export function starterBooks(demo: boolean, today: string): Book[] {
  if (!demo) return [];
  return titles.map(([title, author, pages], i) => ({
    id: 'book-' + i, title, author, pages, color: i, note: '',
    page: i >= 6 ? pages : [268, 74][i] || 0,
    finished: i >= 6 ? today : undefined,
  }));
}
