// The one way in which work is saved; see docs/saving.md for what always holds. It knows nothing of the page, so a test can run it
// thousands of times. What it knows only grows: a change is here, in the place where the record lives, or in both.
export type Ev = { t: number; type: string; [k: string]: any };
// What this device keeps, shared by every open page of the app on it (the browser's own storage).
export type Shelf = { names: () => string[]; get: (name: string) => string | null; put: (name: string, text: string) => void; drop: (name: string) => void };
// Where the record lives. add gives back the names it now has and those it refuses for good; anything thrown means: not now.
export type Place = { add: (changes: Ev[]) => Promise<{ saved: string[]; refused?: string[] }>; many?: boolean; here?: boolean };   // many: it takes several at once. here: what this device keeps is the record
export type Trouble = { waiting: number; refused: number; unkept: number };   // unkept: this device has no room, so they are in this open page only

const KEPT = 'flowchart.change.';
// One order everywhere: the time of the change, and at the same time its name. Changes of the versions before keep the order in which they
// lie in the record, because their times are not exact; the names since then begin with a mark, or with pack/.
const timed = (k: unknown) => typeof k === 'string' && /^(~|pack\/)/.test(k);
export const newName = () => `~${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
type Spot = { e: Ev; at: number; line: number };   // line: its place in the record, for the older ones
const inOrder = (a: Spot, b: Spot) => a.at - b.at || a.line - b.line || (a.e.k < b.e.k ? -1 : a.e.k > b.e.k ? 1 : 0);

// The very oldest changes have no name. They get one from what they say and from how many like them came before: the same on every device.
const nameFrom = (says: string) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < says.length; i++) { const c = says.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return `old/${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };

export function makeLedger({ shelf, now, tick = now, wait, changed }: { shelf: Shelf; now: () => number; tick?: () => number; wait: (ms: number) => Promise<unknown>; changed: () => void }) {
  const heard = new Map<string, Spot>();   // what the place has, as it told us
  const own = new Map<string, Ev>();       // what is on this device and not yet known to be there
  const refused = new Set<string>(), unkept = new Set<string>(), since = new Map<string, number>();
  let place: Place | null = null, sending = false, last = 0, news = 0;   // news: goes up with every change that is new here, wherever it comes from

  const list = () => [...heard.values(), ...[...own.values()].filter((e) => !heard.has(e.k)).map((e) => ({ e, at: e.t, line: 0 }))].sort(inOrder).map((s) => s.e);
  const oldest = (a: Ev, b: Ev) => inOrder({ e: a, at: a.t, line: 0 }, { e: b, at: b.t, line: 0 });
  const know = (at: number) => { if (Number.isFinite(at)) last = Math.max(last, Math.ceil(at)); };
  const settled = (name: string) => { own.delete(name); refused.delete(name); unkept.delete(name); since.delete(name); if (!place?.here) try { shelf.drop(KEPT + name); } catch {} };
  // what any page of this device has left, this one included: nobody takes it over, whoever sends it first is fine
  const look = () => {
    for (const key of shelf.names()) {
      if (!key.startsWith(KEPT) || own.has(key.slice(KEPT.length))) continue;
      if (place?.here && heard.has(key.slice(KEPT.length))) continue;
      try { const e = JSON.parse(shelf.get(key) || 'null'); if (!e?.k) continue; if (heard.has(e.k)) settled(e.k); else { own.set(e.k, e); news += 1; since.set(e.k, tick()); know(e.t); } } catch {}
    }
  };

  async function send() {
    if (sending || !place) return; sending = true;
    // Where several go at once, one change that never gets through must not hold up the rest: after a failure half as many go at once, and
    // one that fails by itself waits until the others have had their turn. Where they go one by one, everything waits for the first.
    let many = Infinity; const later = new Set<string>();
    for (;;) {
      const due = [...own.values()].filter((e) => !refused.has(e.k)).sort(oldest); if (!due.length) break;
      let turn = due.filter((e) => !later.has(e.k)); if (!turn.length) { later.clear(); turn = due; }
      const batch = turn.slice(0, many);
      try {
        const got = await place.add(batch); got.refused?.forEach((k) => refused.add(k));
        for (const e of batch) if (got.saved.includes(e.k)) { if (!heard.has(e.k)) heard.set(e.k, { e, at: e.t, line: 0 }); settled(e.k); }
        many *= 2; if (!got.saved.length && !got.refused?.length) throw new Error('nothing was said about it');
      } catch { if (place.many) { if (batch.length > 1) many = Math.floor(batch.length / 2); else later.add(batch[0].k); } changed(); await wait(3000); continue; }
      changed();
    }
    sending = false;
  }

  look();
  return {
    list,
    // the time only goes forward, also behind what other devices wrote: a change made after seeing another one always comes after it
    // (fixed: the change comes from a file that every device has, and says the same everywhere, its time too)
    add(e: Ev, fixed = false) {
      if (fixed) know(e.t); else e.t = last = Math.max(now(), last + 1); own.set(e.k, e); news += 1; since.set(e.k, tick());
      try { shelf.put(KEPT + e.k, JSON.stringify(e)); } catch { unkept.add(e.k); }
      void send(); return e.k as string;
    },
    // Everything the place says it has. It may be old or cut short: it adds, and takes nothing away. lines: the older changes come in the
    // order in which they count; otherwise (Claude's pages, of several devices) their time says it.
    hear(given: Ev[], lines = true) {
      const all = (Array.isArray(given) ? given : []).filter((e) => e && typeof e === 'object' && typeof e.type === 'string');   // anything else is no change
      const was = new Map(heard), alike = new Map<string, number>(); let at = 0; heard.clear();
      all.forEach((given, i) => {
        let e = given, k = e.k as string; if (!k) { const name = nameFrom(JSON.stringify(e)), n = alike.get(name) ?? 0; alike.set(name, n + 1); k = `${name}/${n}`; e = { ...e, k }; }
        const t = Number(e.t) || 0, old = !timed(k), spot = { e: was.get(k)?.e ?? e, at: old && lines ? Math.max(at, t) : t, line: old ? i + 1 : 0 }; at = Math.max(at, spot.at);   // what a name says was settled when it was first heard
        if (!heard.has(k)) { heard.set(k, spot); if (was.get(k)?.at !== spot.at && !own.has(k)) news += 1; } know(spot.at);
      });
      for (const [k, spot] of was) if (!heard.has(k)) heard.set(k, spot);
      look(); for (const k of [...own.keys()]) if (heard.has(k)) settled(k);
      void send();
    },
    lives(p: Place) { place = p; void send(); },
    // now and then: what another page left behind when it was closed, and what found no room before
    wake() { look(); for (const k of [...unkept]) try { shelf.put(KEPT + k, JSON.stringify(own.get(k))); unkept.delete(k); } catch {} void send(); },
    known: () => !!place,
    size: () => heard.size,
    news: () => news,
    trouble: (): Trouble => ({ waiting: [...since].filter(([k, t]) => tick() - t > 10000 && !refused.has(k) && !unkept.has(k)).length, refused: [...refused].filter((k) => !unkept.has(k)).length, unkept: unkept.size }),
  };
}

// This browser is the place when there is neither a helper nor Claude. What this device keeps is then the record itself, once and not twice:
// one entry per change, so two pages never write over each other. (older: the one long list of the versions before; it is only read.)
export const browserPlace = (shelf: Shelf): Place => ({ many: true, here: true, add: async (changes) => { for (const e of changes) if (shelf.get(KEPT + e.k) == null) shelf.put(KEPT + e.k, JSON.stringify(e)); return { saved: changes.map((e) => e.k) }; } });
export const browserHas = (shelf: Shelf, older: string): Ev[] => {
  const read = (t: string | null) => { try { return t ? [JSON.parse(t) as Ev] : []; } catch { return []; } };
  return [...(shelf.get(older) || '').split('\n').flatMap(read), ...shelf.names().filter((n) => n.startsWith(KEPT)).flatMap((n) => read(shelf.get(n)))];
};
