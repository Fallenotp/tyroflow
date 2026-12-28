// The story director: which take plays next. Pure and seeded, so a wait can be replayed.

export type Part = 'begin' | 'middle' | 'end';
export type Take = { name: string; variant: number; seconds: number; theme: string };
export type Beat = Take & { part: Part; at: number };          // at = start second

export const EXIT_MS = 580;

// One wait stays on one row. Which routine belongs where is a comedy choice.
const CAST = {
  ring: 'boxing kungfu swords judo shooter',
  sport: 'basketball soccer gym vault bike skateboard tag',
  heroics: 'hero rappel swinging parkour wire slackline ape barrels',
  circus: 'juggle moonwalk backflips mime bow ballet twist peek',
  chores: 'broom vacuum mower paint plank dynamite uphill',
  outing: 'dog fish plane family sit boulder bop',
};
export const THEMES: Record<string, string> = Object.fromEntries(Object.entries(CAST)
  .flatMap(([theme, names]) => names.split(' ').map((name) => [name, theme])));

// Scripted routines mostly loop forever, so each is cut here. Juggle gets its whole act.
const SCRIPT_SECONDS: Record<string, number> = {
  rappel: 9, juggle: 10, moonwalk: 9, backflips: 7, bike: 8, basketball: 9, parkour: 9,
  tag: 7, swords: 8, judo: 9, barrels: 10, bop: 9, swinging: 8,
};

export function takeList(name: string, variants: number, held: readonly number[] = [],
  seconds = SCRIPT_SECONDS[name] ?? 6): Take[] {
  return Array.from({ length: variants }, (_, variant) => ({ name, variant, seconds, theme: THEMES[name] }))
    .filter((take) => !held.includes(take.variant));
}

export function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {                                               // mulberry32, by Tommy Ettinger, public domain (CC0)
    let n = state = (state + 0x6d2b79f5) >>> 0;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

export function story(seed: number, takes: Take[]) {
  const random = rng(seed);
  const themes = [...new Set(takes.map((t) => t.theme))].sort();
  // A theme needs two routines, or it would have to repeat itself.
  const mixed = themes.filter((theme) =>
    new Set(takes.filter((t) => t.theme === theme).map((t) => t.name)).size > 1);
  const open = mixed.length ? mixed : themes;
  const theme = open[Math.floor(random() * open.length)];
  const pool = takes.filter((t) => t.theme === theme);
  let bag: Take[] = [], last = '', at = 0, part: Part = 'begin';
  return {
    theme,
    // fits() says what has room now. If nothing in the theme does, any theme will do.
    next(fits: (name: string) => boolean = () => true): Beat | null {
      let open = pool.filter((t) => fits(t.name));
      if (!open.length) open = takes.filter((t) => fits(t.name));
      if (!open.length) return null;
      const fresh = (list: Take[]) => list.filter((t) => t.name !== last);
      // Refill when spent, or early if only the routine just played is left.
      let left = bag.filter((t) => open.includes(t));
      if (!left.length || !fresh(left).length && fresh(open).length) left = bag = [...open];
      const others = fresh(left);
      // A routine holding over half of what is left goes now, or it would end up next to itself.
      const crowding = others.filter((t) => left.filter((u) => u.name === t.name).length * 2 > left.length);
      const ready = crowding.length ? crowding : others.length ? others : left;
      const take = ready[Math.floor(random() * ready.length)];
      bag.splice(bag.indexOf(take), 1);
      const beat = { ...take, part, at };
      last = take.name;
      at += take.seconds + EXIT_MS / 1000;
      part = 'middle';
      return beat;
    },
  };
}

// Where the show is. The caller hands in the time; take lengths run on the stage's own clock,
// which pauses with it, so the stage calls cut() when a take is over.
export function playhead(now: number, next: () => Beat | null) {
  let phase: 'play' | 'exit' | 'gone' = 'exit';
  let since = now - EXIT_MS;                     // so the first tick starts the first take
  let leaving = false;
  const head = {
    get phase() { return phase; },
    cut(t: number) { if (phase === 'play') { phase = 'exit'; since = t; } },
    leave(t: number) {
      if (leaving) return;
      leaving = true;
      head.cut(t);                               // a way off already playing keeps its own end
    },
    // A beat only when a new take starts. null from next() means nothing fits yet: ask again.
    tick(t: number): Beat | null {
      if (phase !== 'exit' || t - since < EXIT_MS) return null;
      if (leaving) { phase = 'gone'; return null; }
      const beat = next();
      if (beat) phase = 'play';
      return beat;
    },
  };
  return head;
}
