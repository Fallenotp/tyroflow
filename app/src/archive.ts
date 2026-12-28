// The archive of kept pictures: pure rules over the record's log. A kept picture is one event (a recipe, never pixels);
// the list is rebuilt from the log every time and saved nowhere. Plain code; no AI, no chance, no clock.

export const KEPT = 'archive.kept';
export const ARCHIVE_CAP = 50;
export const ARCHIVE_NOTE = 'plays again, not always exactly the same';

const MAX_TEXT = 64;   // no field longer than this

export type KeptPicture = { type: typeof KEPT; seed: number; act: string; variant: number; window: [number, number]; panel: string; plan: string; when: number };
export type ArchiveItem = { position: number; recipe: KeptPicture; note: string };

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);
const text = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= MAX_TEXT;

// The recipe fields only, or null when anything is missing or out of bounds. Anything else on the input (an image, say) is left behind.
function recipe(x: any): KeptPicture | null {
  if (!x || typeof x !== 'object') return null;
  const { seed, act, variant, window: w, panel, plan, when } = x;
  if (!whole(seed) || !text(act) || !whole(variant) || variant < 0 || !text(panel) || !text(plan) || !whole(when) || when < 0) return null;
  if (!Array.isArray(w) || w.length !== 2 || !whole(w[0]) || !whole(w[1]) || w[0] < 0 || w[1] < 0) return null;
  return { type: KEPT, seed, act, variant, window: [w[0], w[1]], panel, plan, when };
}

// What to hand the record's log() to keep a picture. Null if the picture breaks the contract; the caller then keeps nothing.
export const keepEvent = (picture: unknown): KeptPicture | null => recipe(picture);

// The list, newest first: by `when`, and for the same moment the one logged later comes first. Bad events are skipped.
// Given a plan id, only that plan's pictures. The log is not changed.
export function archiveList(events: unknown, plan?: string, cap: number = ARCHIVE_CAP): ArchiveItem[] {
  if (!Array.isArray(events)) return [];
  const kept: { r: KeptPicture; i: number }[] = [];
  events.forEach((e, i) => { const r = e && e.type === KEPT ? recipe(e) : null; if (r && (plan === undefined || r.plan === plan)) kept.push({ r, i }); });
  // the log's own order breaks ties only while it arrives in log order; a reordered log with equal `when` has no truth to recover
  kept.sort((a, b) => b.r.when - a.r.when || b.i - a.i);
  return kept.slice(0, cap).map(({ r }, n) => ({ position: n + 1, recipe: r, note: ARCHIVE_NOTE }));
}
