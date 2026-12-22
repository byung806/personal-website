export type Chat = { title: string; note: string; thread: ({ time: string } | { me?: true; text: string })[] };

/** Copied from my real texts with Minion. Links, booking codes, a company's name and parts of long texts are cut. */
export const chats: Chat[] = [
  {
    title: 'The trip to New York', note: 'From check-in to the Uber receipts',
    thread: [
      { time: 'Tue, Dec 15 at 12:39 PM' },
      { text: 'Check-in is open for UA2823 from Dulles to Newark, Wed, Dec 16 at 12:39 pm ET.' },
      { me: true, text: 'can u check in for me' },
      { text: 'You’re checked in for Newark on UA2823 tomorrow.' },
      { time: 'Wed, Dec 16 at 9:00 AM' },
      { text: 'UA2823 leaves Dulles today, Dec 16, at 12:39 pm ET. If the drive is an hour, leave by 9:30 am.' },
      { time: 'Wed, Dec 16 at 12:10 PM' },
      { text: 'ELS Ground has your 2:00 pm pickup at Newark today, Dec 16, for UA2823' },
      { time: 'Thu, Dec 17 at 4:30 PM' },
      { text: 'For UA2677 at 8:11 pm ET today, Dec 17, aim to leave by 5 pm. A 70-minute ride would put you at Newark around 6:10, two hours before departure.' },
      { time: 'Fri, Dec 18 at 10:30 AM' },
      { text: 'Your three airport Ubers totaled $330.53: $82.97 to Dulles, $162.98 to Newark, and $84.58 home from Dulles. Use “Download PDF” in each Uber receipt email and attach all three to the form' },
    ],
  },
  {
    title: 'The final that moved', note: 'It had it down for 8:30 in the morning',
    thread: [
      { time: 'Thu, Dec 3 at 1:00 PM' },
      { text: '15-259 PNC final time changed: Mon, Dec 7 at 5:30pm in DH 2210, not the previously recorded 8:30am. Extra office hours Sun, Dec 6 at 2pm.' },
    ],
  },
  {
    title: 'The noodles', note: 'From half a description',
    thread: [
      { time: 'Sat, Dec 5 at 6:14 PM' },
      { me: true, text: 'can u look at bao cmu restaurant menu and see if theres this noodle thing with shrimp and some kind of meat' },
      { text: 'Bao–CMU’s menu has two shrimp-and-noodle options: Pork & Shrimp Wonton Noodle Soup ($13.95) and Singapore Style Thin Rice Noodles ($14.95).' },
      { text: 'The Singapore noodles are listed with shrimp, chicken, and beef.' },
    ],
  },
  {
    title: 'The wrong Rio', note: 'I meant the mall in Maryland',
    thread: [
      { time: 'Sun, Dec 13 at 7:23 PM' },
      { me: true, text: 'r there places to study in rio?' },
      { text: 'Yeah! BiblioMaison in Centro looks like the best library-plus-café option, with tables and lounge seating' },
      { me: true, text: 'rio gaithersburg 😭😭' },
      { text: 'OHHH Rio in Gaithersburg 😭 I thought you meant Rio de Janeiro lol' },
      { me: true, text: 'look for options in rio gaithersburg' },
      { text: 'Right at RIO, try Barnes & Noble Café for coffee and books, or Tous les Jours for a more casual café setup' },
    ],
  },
];
