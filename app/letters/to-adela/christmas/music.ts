/** "We Wish You a Merry Christmas" (traditional) for a music box, played live so the lights know every note. */

export const BEAT = 0.4;
export const BAR = BEAT * 3;
export const SONG_BARS = 48;

export type Note = { t: number; midi: number; len: number };

// [beat, length, pitch]
const VERSE = [
  [0, 1, 67], [1, 0.5, 67], [1.5, 0.5, 69], [2, 0.5, 67], [2.5, 0.5, 66], [3, 1, 64], [4, 1, 64], [5, 1, 64],
  [6, 1, 69], [7, 0.5, 69], [7.5, 0.5, 71], [8, 0.5, 69], [8.5, 0.5, 67], [9, 1, 66], [10, 1, 62], [11, 1, 62],
  [12, 1, 71], [13, 0.5, 71], [13.5, 0.5, 72], [14, 0.5, 71], [14.5, 0.5, 69], [15, 1, 67], [16, 1, 64], [17, 0.5, 62], [17.5, 0.5, 62],
  [18, 1, 64], [19, 1, 69], [20, 1, 66], [21, 2, 67],
];
const CHORUS = [
  [0, 1, 67], [1, 1, 67], [2, 1, 67], [3, 2, 66], [5, 1, 66], [6, 1, 67], [7, 1, 66], [8, 1, 64], [9, 2, 62], [11, 1, 69],
  [12, 1, 71], [13, 1, 69], [14, 1, 67], [15, 1, 74], [16, 1, 62], [17, 0.5, 62], [17.5, 0.5, 62], [18, 1, 64], [19, 1, 69], [20, 1, 66], [21, 2, 67],
];
const PICKUP = [23, 1, 62];

// Root, then the two notes above it
const G = [43, 59, 62], C = [48, 60, 64], A = [45, 61, 64], D = [50, 57, 66], B7 = [47, 63, 66], Em = [52, 59, 67];
const VERSE_CHORDS = [G, C, A, D, B7, Em, D, G];
const CHORUS_CHORDS = [G, D, Em, D, G, G, D, G];

const SECTIONS = [VERSE, CHORUS, VERSE, VERSE, CHORUS, VERSE];

export const MELODY: Note[] = [
  { t: -BEAT, midi: 62, len: BEAT },
  ...SECTIONS.flatMap((s, k) => [...s, ...(k < SECTIONS.length - 1 ? [PICKUP] : [])].map(([b, len, midi]) => ({ t: (k * 24 + b) * BEAT, midi, len: len * BEAT }))),
];

type Sound = { t: number; play(at: number): void };

export function createMusic(ctx: AudioContext) {
  const master = ctx.createGain();
  const level = ctx.createGain();
  const squash = ctx.createDynamicsCompressor();
  master.connect(level).connect(squash).connect(ctx.destination);
  level.gain.value = 0.55;

  const room = ctx.createConvolver();
  const tail = ctx.createBuffer(2, ctx.sampleRate * 2.2, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = tail.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2;
  }
  room.buffer = tail;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  room.connect(wet).connect(master);

  const hiss = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
  hiss.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1; });

  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

  function tone(type: OscillatorType, freq: number, at: number, vol: number, decay: number, pan = 0) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    o.connect(g).connect(p);
    p.connect(master);
    p.connect(room);
    o.start(at);
    o.stop(at + decay + 0.05);
  }

  /** One tine of the music box. */
  function bell(midi: number, at: number, vol = 0.2, pan = 0) {
    const f = hz(midi + 12);
    tone('sine', f, at, vol, 1.7, pan);
    tone('sine', f * 2.003, at, vol * 0.28, 0.9, pan);
    tone('sine', f * 5.41, at, vol * 0.1, 0.16, pan);
  }

  function sleigh(at: number, vol: number) {
    const s = ctx.createBufferSource();
    s.buffer = hiss;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 7800;
    f.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    s.connect(f).connect(g).connect(master);
    s.start(at);
  }

  const score: Sound[] = MELODY.map((n) => {
    const second = n.t >= 24 * BAR;
    return { t: n.t, play: (at) => {
      bell(n.midi, at, 0.21, -0.1);
      if (second) bell(n.midi + 12, at, 0.07, 0.35);
    } };
  });
  // The chocolates light up one by one
  for (let i = 0; i < 19; i++) score.push({ t: -2.1 + i * 0.075, play: (at) => bell([62, 64, 67, 69, 71][i % 5] + 12 * Math.floor(i / 5), at, 0.05, i / 9 - 1) });
  for (let bar = 0; bar < SONG_BARS; bar++) {
    const part = Math.floor(bar / 8);
    const chord = (part % 3 === 1 ? CHORUS_CHORDS : VERSE_CHORDS)[bar % 8];
    const t = bar * BAR;
    if (bar >= 2) score.push({ t, play: (at) => tone('triangle', hz(chord[0]), at, 0.2, 0.9) });
    if (bar >= 4) for (const b of [1, 2]) score.push({ t: t + b * BEAT, play: (at) => chord.slice(1).forEach((m) => tone('triangle', hz(m), at, 0.055, 0.34, 0.15)) });
    if (bar >= 8) for (let b = 0; b < 3; b++) score.push({ t: t + b * BEAT, play: (at) => sleigh(at, b ? 0.1 : 0.2) });
    if (bar >= 16) for (let b = 0; b < 3; b++) score.push({ t: t + (b + 0.5) * BEAT, play: (at) => sleigh(at, 0.06) });
    if (part >= 3) for (let b = 0; b < 6; b++) score.push({ t: t + (b / 2) * BEAT, play: (at) => bell(chord[1 + (b % 2)] + (b > 3 ? 12 : 0), at, 0.045, 0.5) });
  }
  [55, 62, 67, 71, 74, 79, 83, 86].forEach((m, i) => score.push({ t: SONG_BARS * BAR + i * 0.07, play: (at) => bell(m, at, 0.13, i / 4 - 1) }));
  score.sort((a, b) => a.t - b.t);

  let next = 0;
  let base: number | null = null;

  return {
    /** Queues what is about to sound. `t` is where the show is now. */
    tick(t: number) {
      if (ctx.state !== 'running') return;
      const guess = ctx.currentTime - t;
      base = base === null || Math.abs(guess - base) > 0.08 ? guess : base + (guess - base) * 0.05;
      while (next < score.length && score[next].t < t + 0.25) {
        const s = score[next++];
        if (s.t > t - 0.05) s.play(Math.max(ctx.currentTime, base + s.t));
      }
    },
    chime(midi: number) {
      if (ctx.state === 'running') bell(midi, ctx.currentTime, 0.12);
    },
    volume(v: number) {
      level.gain.setTargetAtTime(v * 0.55, ctx.currentTime, 0.12);
    },
    stop() {
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      setTimeout(() => level.disconnect(), 600);
    },
  };
}
