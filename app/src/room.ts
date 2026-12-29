// Where a step is added is worked out by the page, and it knows only the moves it has seen. A move made meanwhile on another
// device can land exactly there. Then the added step makes room, on every device in the same way; a step that a person placed never does.
export type Spot = { id: string; x: number; y: number };
export const near = (a: Spot | { x: number; y: number }, b: Spot | { x: number; y: number }) => Math.abs(a.x - b.x) < 200 && Math.abs(a.y - b.y) < 120;
const covers = (a: Spot, b: Spot) => Math.abs(a.x - b.x) < 180 && Math.abs(a.y - b.y) < 100;

// the steps that have to make room after some were moved, with their new places
export function makeRoom(steps: Spot[], moved: string[], gives: (id: string) => boolean): Spot[] {
  const at = steps.map((s) => ({ ...s })), out: Spot[] = [];
  for (const s of at) {
    if (moved.includes(s.id) || !gives(s.id) || !at.some((o) => moved.includes(o.id) && covers(o, s))) continue;
    do s.y += 170; while (at.some((o) => o !== s && near(o, s)));
    out.push(s);
  }
  return out;
}

// The sides a line leaves and arrives on: with the flow of the chart, and around the outside when it goes back.
export const sides = (a: { x: number; y: number }, b: { x: number; y: number }, narrow: boolean): [string, string] => {
  const back = narrow ? b.y < a.y : b.x < a.x - 40;
  return narrow ? (back ? ['out-right', 'in-right'] : ['out-bottom', 'in-top']) : back ? ['out-bottom', 'in-bottom'] : ['out-right', 'in-left'];
};
// after a tidy-up every ordinary line takes the sides that face each other; a layout that places steps above and below as well as side by side picks the nearest pair
export const sidesAfter = (op: { faces?: boolean }, a: { x: number; y: number }, b: { x: number; y: number }, narrow: boolean): [string, string] => {
  if (!op.faces || narrow) return sides(a, b, narrow);
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.abs(dx) * 0.6 >= Math.abs(dy) ? (dx >= 0 ? ['out-right', 'in-left'] : ['out-left', 'in-right']) : dy >= 0 ? ['out-bottom', 'in-top'] : ['out-top', 'in-bottom'];
};
