// A small world to test saving in: two devices with several open pages each, a helper or Claude's store, and a network that is slow and loses
// things. The app's own record.ts runs in every page, with a clock that this file moves. After every step the sentences of docs/saving.md are
// checked. One number (the seed) decides everything that happens, so a run that fails can be repeated.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { recordFile } from '../helper/record-file.mjs';
const ts = createRequire(import.meta.url)('typescript');
const SRC = fileURLToPath(new URL('../src/', import.meta.url));

const made = new Map();
const compiled = (file, more = '') => {
  if (!made.has(file)) made.set(file, new Function('exports', 'require', 'env', `with (env) { ${ts.transpileModule(readFileSync(file, 'utf8') + more, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, strict: false, alwaysStrict: false } }).outputText.replace(/^"use strict";/, '')} }`));
  return made.get(file);
};
const breath = () => new Promise((ok) => setImmediate(ok));

// The code of an older version, only to replay a record with it: no page, no storage, no network.
export const older = (version) => {
  const env = { window: { addEventListener() {} }, document: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: undefined, setTimeout() {}, setInterval: () => ({}), clearTimeout() {}, clearInterval() {} }, loaded = new Map();
  const load = (f) => { if (!loaded.has(f)) { const m = {}; loaded.set(f, m); compiled(f)(m, (n) => (n === 'react' ? { useSyncExternalStore: (_s, g) => g() } : load([SRC + n.slice(2) + '.ts', SRC + n.slice(2)].find((x) => existsSync(x)))), env); } return loaded.get(f); };
  return load(fileURLToPath(new URL(`./fixtures/older-saving/${version}.txt`, import.meta.url)));
};

export async function world({ seed, recordTs = SRC + 'record.ts', steps = 60, inside, newHelper = true }) {
  let r = seed * 2654435761 >>> 0;
  const rnd = () => { r = (r + 0x6D2B79F5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const chance = (p) => rnd() < p, some = (a) => a[Math.floor(rnd() * a.length)];
  const place = inside ?? some(['helper', 'helper', 'claude', 'claude', 'browser']);
  let clock = 1e9, order = 0, calm = false; const queue = [], faults = new Map(), story = [];
  const wrong = (what, more) => { if (!faults.has(what)) faults.set(what, `${more} | after: ${story.slice(-6).join('; ')}`); };
  const at = (ms, fn, page) => { const job = { at: clock + Math.max(0, ms || 0), n: order++, fn, page }; queue.push(job); return job; };
  const run = async (until) => { for (;;) {
    let next = null; for (const j of queue) if (!j.off && !(j.page && j.page.closed) && j.at <= until && (!next || j.at < next.at || (j.at === next.at && j.n < next.n))) next = j;
    if (!next) break; queue.splice(queue.indexOf(next), 1); clock = Math.max(clock, next.at); next.fn(); await breath(); check();
  } clock = Math.max(clock, until); for (let i = queue.length - 1; i >= 0; i--) if (queue[i].off || queue[i].page?.closed) queue.splice(i, 1); };

  // --- the helper: its own code, with a disk that can be full in the middle of a line
  let disk = place === 'helper' ? Array.from({ length: 5 }, (_, i) => JSON.stringify({ t: i + 1, k: `old${i}`, type: 'chart.op', plan: 'first', op: { op: 'add_box', id: `old${i}` } }) + '\n').join('') : '';
  let onDisk = disk, told = new Set(disk ? Array.from({ length: 5 }, (_, i) => `old${i}`) : []);   // onDisk: what survives when the computer stops; told: what the helper has said that it has
  const start = () => recordFile({ settle: async () => { if (!calm && chance(0.05)) throw new Error('the disk did not say that it is there'); onDisk = disk; }, cut: async (bytes) => { if (!calm && chance(0.2)) throw new Error('no'); disk = Buffer.from(disk).subarray(0, bytes).toString(); if (onDisk.length > disk.length) onDisk = disk; }, read: async () => { if (!calm && chance(0.02)) throw new Error('the disk did not answer'); return Buffer.from(disk); }, add: async (text) => { if (!calm && chance(0.06)) { disk += text.slice(0, Math.floor(rnd() * text.length)); throw new Error('the disk is full'); } disk += text; } });
  let file = start();
  const crash = () => { const more = disk.slice(onDisk.length); disk = onDisk + more.slice(0, Math.floor(rnd() * (more.length + 1))); file = start(); story.push('the helper stopped and came back'); };
  const older = { lines: async () => disk.split('\n').filter(Boolean), add: async (e) => { disk += JSON.stringify(e) + '\n'; onDisk = disk; return 0; } };   // the helper before the repairs
  const helper = { lines: () => (newHelper ? file : older).lines(), add: (e) => (newHelper ? file : older).add(e) };
  const saidOf = (lines) => { for (const l of lines) { try { const u = nameOf(JSON.parse(l)); if (u) told.add(u); } catch {} } return lines; };
  const serve = async (path, opt) => {
    if (place !== 'helper') return [404, 'not here'];
    if (!calm && chance(0.05)) return [some([503, 401, 500, ...(newHelper ? [200] : [])]), '{"ok":false}'];
    try {
      if (path === '/api/log' && opt.method === 'POST') { const e = JSON.parse(opt.body); if (e.big) return [413, '{"ok":false}']; const count = await helper.add(e); saidOf([opt.body]); return [200, JSON.stringify({ ok: true, count, k: e.k })]; }
      if (path === '/api/log') { const all = saidOf(await helper.lines()).join('\n'); return [200, !calm && chance(0.03) ? all.slice(0, Math.floor(all.length * rnd())) + '{"t"' : all]; }
      if (path === '/api/log/count') return [200, JSON.stringify({ count: (await helper.lines()).length })];
    } catch { return [503, '{"ok":false}']; }
    return [404, ''];
  };

  // --- Claude's store: whole documents, and every listener hears late of what is there
  const docs = new Map(), ears = [];
  if (place === 'claude') docs.set('log-dev0-0000', Array.from({ length: 12 }, (_, i) => ({ t: i + 1, k: `old${i}`, type: 'chart.op', plan: 'first', op: { op: 'add_box', id: `old${i}` } })));
  const tell = (ear) => { const now = [...docs].map(([id, events]) => ({ id, data: () => ({ events: JSON.parse(JSON.stringify(events)) }) })); ear.due = Math.max(ear.due, clock + (calm ? 50 : some([20, 200, 2000, 9000]))); at(ear.due - clock, () => ear.f({ docs: now }), ear.page); };

  // --- devices and their pages
  const devices = [0, 1].map((d) => { const kept = {}; for (const [n, f] of Object.entries({
    getItem: (k) => (Object.prototype.propertyIsEnumerable.call(kept, k) ? kept[k] : null), removeItem: (k) => { delete kept[k]; }, setItem: (k, v) => { if (devices?.[d]?.full && String(v).length > (kept[k]?.length ?? 0)) throw new Error('no room'); kept[k] = String(v); } })) Object.defineProperty(kept, n, { value: f, configurable: true });
    kept['tyroflow.device'] = `dev${d}`; if (place === 'browser' && d === 0) kept['flowchart.log'] = Array.from({ length: 5 }, (_, i) => JSON.stringify({ t: i + 1, k: `old${i}`, type: 'chart.op', plan: 'first', op: { op: 'add_box', id: `old${i}` } })).join('\n'); return { d, kept, pages: [], full: false, wrong: some([0, 0, 40000, 3600000, -3600000]) }; });
  let current = null, pageNo = 0; if (newHelper && place !== 'browser' && recordTs === SRC + 'record.ts' && chance(0.06)) devices[1].full = devices[1].denied = true;
  const pack = place !== 'browser' && chance(0.25) ? { shipped: [{ t: 1, k: 'a', type: 'plan.new', id: 'shipped', name: 'Shipped' }, { t: 2, k: 'b', type: 'chart.op', op: { op: 'add_box', id: 'shippedbox' } }, { t: 2, k: 'c', type: 'chart.op', op: { op: 'add_box', id: 'shippedbox2' } }], 'shipped-1': [{ t: 3, k: 'a', type: 'plan.open', id: 'shipped' }, { t: 4, k: 'b', type: 'panel.text', id: 'extra2', text: 'handoffs' }, { t: 5, k: 'c', type: 'rewind.off', k0: 'b' }] } : null;
  async function open(device) {
    const page = { device, id: `p${pageNo++}`, closed: false, on: { window: {}, document: {} }, seen: new Set(), mine: [], hold: null }; device.pages.push(page); current = page;
    const listen = (which) => (name, f) => { (page.on[which][name] ??= []).push(f); };
    const fetch = (path, opt = {}) => new Promise((ok, no) => {
      const size = opt.body ? Buffer.byteLength(opt.body) : 0; if (opt.keepalive && size > 65536) return no(new TypeError('too much for keepalive'));
      opt.signal?.addEventListener('abort', () => no(new Error('given up')));
      if (path.startsWith('./')) return at(30, () => ok({ ok: !!pack, status: pack ? 200 : 404, json: async () => pack }), page);
      const lost = !calm && chance(0.12), deaf = !calm && chance(0.12), go = calm ? 10 : some([5, 60, 400, 3000, 12000]);
      if (!calm && chance(0.02)) return;   // never an answer
      if (lost) return at(go, () => no(new TypeError('no connection')), page);
      at(go, async () => { const [status, text] = await serve(path, opt); at(calm ? 10 : some([5, 60, 400, 3000, 12000]), () => (deaf ? no(new TypeError('the answer was lost')) : ok({ ok: status < 300, status, text: async () => text, json: async () => JSON.parse(text) })), page); }, opt.keepalive ? null : page);
    });
    const claude = place !== 'claude' ? undefined : { use: async (n) => ({ user: { id: async () => 'me' }, db: {
      doc: (path) => ({ set: (d) => new Promise((ok, no) => { const kept = JSON.parse(JSON.stringify(d.events)), id = path.split('/').pop(); if (kept.some((e) => e.big)) return at(50, () => no(new Error('too big')), page);
        const how = calm ? 'fine' : chance(0.03) ? 'never' : some(['fine', 'fine', 'fine', 'fine', 'fine', 'fine', 'lost', 'deaf']); if (how === 'never') return; if (how === 'lost') return at(300, () => no(new Error('offline')), page);
        at(calm ? 10 : some([10, 300, 4000]), () => { docs.set(id, kept); ears.forEach(tell); at(10, () => (how === 'deaf' ? no(new Error('no answer')) : (kept.forEach((e) => confirmed.add(e.k)), ok())), page); }); }) }),
      collection: () => ({ onSnapshot: (f) => { const ear = { f, page, due: clock }; ears.push(ear); tell(ear); } }) } })[n] ?? null };
    const storage = new Proxy(device.kept, { get: (o, k) => (k !== 'setItem' ? o[k] : (n, v) => { const was = o[n]; o.setItem(n, v); if (was !== o[n]) device.pages.forEach((p) => p !== page && !p.closed && p.on.window.storage?.forEach((g) => at(5, g, p))); }) });   // the other pages of this device are told
    const timer = (f, ms) => at(ms, f, page), every = (f, ms) => { const again = () => { job.next = at(ms, () => { again(); f(); }, page); }; const job = {}; again(); return job; };
    const env = { window: { claude, addEventListener: listen('window') }, document: { hidden: false, visibilityState: 'visible', activeElement: null, addEventListener: listen('document') }, get localStorage() { if (device.denied) throw new Error('SecurityError'); return storage; }, fetch, location: { hostname: 'localhost', reload() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      setTimeout: timer, clearTimeout: (j) => { if (j) j.off = true; }, setInterval: every, clearInterval: (j) => { if (j) { j.off = true; if (j.next) j.next.off = true; } }, AbortSignal: { timeout: (ms) => { const c = new AbortController(); at(ms, () => c.abort(), page); return c.signal; } },
      Math: Object.assign(Object.create(Math), { random: rnd, max: Math.max, min: Math.min }), performance: { now: () => clock }, Date: Object.assign(function () {}, { now: () => clock + device.wrong }) };   // the clock on the wall can be wrong and can jump; the one that only measures cannot
    const loaded = new Map(), load = (f, more) => { if (!loaded.has(f)) { const m = {}; loaded.set(f, m); compiled(f, more)(m, (n) => (n === 'react' ? { useSyncExternalStore: (_s, g) => g(), useEffect() {}, useState: (v) => [v, () => {}] } : load([SRC + n.slice(2) + '.ts', SRC + n.slice(2)].find((x) => existsSync(x)))), env); } return loaded.get(f); };
    page.app = load(recordTs, '\nexport const __all = () => events; export const __kept = () => (typeof ledger === "undefined" ? events : ledger.list());'); await breath(); story.push(`${page.id} opened on device ${device.d}`); return page;
  }
  const close = (page) => { (page.on.window.pagehide || []).forEach((f) => f()); { const has = inPlace(true), here = JSON.stringify(page.device.kept); for (const c of changes) if (c.page === page && (page.device.full || c.whileFull) && !has.has(c.uid) && !here.includes(`\\"uid\\":\\"${c.uid}\\"`)) c.excused = true; }   // no room on the device: the person was told that it is only in this window
    page.closed = true; story.push(`${page.id} closed`); };
  const pages = () => devices.flatMap((d) => d.pages.filter((p) => !p.closed));

  // --- what a person does
  const changes = [], confirmed = new Set(), copies = [], turns = []; let n = 0;
  const nameOf = (e) => e.uid ?? (e.k?.startsWith?.('old') ? e.k : null);
  function change(page, plan, big = false) {
    current = page; const uid = `c${n++}`, c = { uid, page, big, whileFull: page.device.full, plan: plan ?? page.app.currentState().current }; changes.push(c); page.mine.push(uid);
    const words = big || chance(0.2);   // words on the blank page: every one of them covers the ones before
    const data = words ? { uid, id: 'extra2', text: `text ${uid}`, heard: [], ...(big ? { big: true } : {}) } : { uid, op: { op: 'add_box', id: uid }, ...(chance(0.04) ? { words: '\u00e9'.repeat(34000) } : {}) }, type = words ? 'panel.text' : 'chart.op';
    if (plan) page.app.log(type, data, plan); else page.app.log(type, data); note(c); story.push(`${uid} by ${page.id}${plan ? ` for ${plan}` : ''}`);
  }
  // word for word, at the moment it was made, and what its maker had on the screen before it
  const note = (c) => { const e = c.page.app.__kept().find((x) => x.uid === c.uid); if (e) c.says = JSON.stringify(e); c.after = [...c.page.seen].filter((u) => u !== c.uid).slice(-6); };
  const pointer = (page, name) => (page.on.window[name] || []).forEach((f) => f({ isPrimary: true, pointerId: 1, pointerType: 'touch', buttons: name === 'pointerup' ? 0 : 1 }));

  // --- the sentences
  const inPlace = (safe = false) => { const has = new Set(); if (place === 'claude') docs.forEach((d) => d.forEach((e) => { const u = nameOf(e); if (u) has.add(u); })); else if (place === 'helper') for (const l of (safe ? onDisk : disk).split('\n')) { try { const u = nameOf(JSON.parse(l)); if (u) has.add(u); } catch {} } return has; };
  let had = new Set(), diskWas = null, docsWas = 0;
  function check() {
    for (const p of pages()) {
      const all = p.app.__all(); if (p.was === all && p.many === all.length) continue; p.was = all; p.many = all.length;
      const now = new Set(), twice = []; for (const e of all) { const u = nameOf(e); if (!u) continue; if (now.has(u)) twice.push(u); now.add(u); }
      if (twice.length) wrong('counted twice', `${twice[0]} on ${p.id}`);
      for (const u of p.seen) if (!now.has(u)) { wrong('shown, then gone', `${u} on ${p.id}`); break; }
      if (p.hold) for (const u of now) if (!p.hold.has(u) && !p.mine.includes(u)) { wrong('the chart moved under the hand', `${u} on ${p.id}, held since ${p.heldAt}, now ${clock}, its last words ${p.log?.slice(-3)}`); break; }
      if (recordTs === SRC + 'record.ts') { const plan = p.app.currentState().current, texts = all.filter((e) => e.type === 'panel.text' && e.id === 'extra2' && (e.plan || 'first') === plan && e.uid), newest = all.some((e) => e.type === 'rewind') ? null : texts.reduce((x, e) => (!x || e.t > x.t || (e.t === x.t && e.k > x.k) ? e : x), null);
        if (newest && !p.hold && p.app.currentState().panelText.extra2 !== newest.text) wrong('an older text covers a newer one', `${p.app.currentState().panelText.extra2} instead of ${newest.text} on ${p.id}`); }
      p.seen = now;
    }
    if (place !== 'browser' && (disk !== diskWas || docs.size !== docsWas || place === 'claude')) {
      const has = inPlace(); diskWas = disk; docsWas = docs.size;
      for (const u of had) if (!has.has(u)) { wrong('saved, then gone from the record', u); break; }
      had = place === 'helper' ? new Set(told) : place === 'claude' ? new Set([...had, ...[...has].filter((u) => u.startsWith('old') || known.has(u))]) : has; last = has;
    }
  }
  let last = new Set(); const known = { has: (u) => { for (const d of docs.values()) for (const e of d) if (e.uid === u && confirmed.has(e.k)) return true; return false; } };
  const kept = () => { const here = devices.map((d) => Object.keys(d.kept).map((k) => d.kept[k]).join('\n')); const has = inPlace(true);   // nothing is only in a page that is gone
    for (const c of changes) if (!c.lost && !c.excused && !has.has(c.uid) && !here[c.page.device.d].includes(`"uid":"${c.uid}"`) && (!c.whileFull || c.page.closed || !c.page.app.__kept().some((e) => e.uid === c.uid))) { c.lost = true; wrong('made, and kept nowhere', `${c.uid} by ${c.page.id}, ${c.whileFull ? 'made without room' : 'made with room'}, device ${c.page.device.denied ? 'gives no storage' : c.page.device.full ? 'full' : 'has room'}, page ${c.page.closed ? 'closed' : 'open'}, on the disk ${disk.includes(`"${c.uid}"`)}, safe ${onDisk.includes(`"${c.uid}"`)}`); } };

  // --- a run
  await open(devices[0]); if (chance(0.7)) await run(clock + some([10, 500, 5000])); if (chance(0.7)) await open(devices[1]); if (chance(0.3)) await open(devices[0]);
  const asked = [];
  for (let s = 0; s < steps; s++) {
    const page = pages().length ? some(pages()) : await open(some(devices)); current = page; const w = rnd();
    if (w < 0.42) change(page);
    else if (w < 0.47) { const uid = `c${n++}`; changes.push({ uid, page, whileFull: page.device.full }); page.mine.push(uid); page.app.log('plan.new', { uid, id: `plan${s}`, name: 'Another' }); story.push(`${page.id} made plan${s}`); }
    else if (w < 0.53) { const plans = page.app.currentState().plans; const to = some(plans).id; const uid = `c${n++}`; changes.push({ uid, page, whileFull: page.device.full }); page.mine.push(uid); page.app.log('plan.open', { uid, id: to }); story.push(`${page.id} opened ${to}`); }
    else if (w < 0.545) { const from = page.app.currentState().current, uid = `c${n++}`, id = `copy${s}`; changes.push({ uid, page, whileFull: page.device.full }); page.mine.push(uid); page.app.log('plan.new', { uid, id, name: 'Copy', from }); copies.push({ id, by: page, ops: JSON.stringify(page.app.currentState().ops.map((o) => o.id)), first: n }); story.push(`${page.id} copied ${from}`); }
    else if (w < 0.60 && page.app.inPlan) { const plan = page.app.currentState().current, mine = page.app.inPlan(); asked.push(plan); const id = `c${n++}`; at(some([300, 5000]), () => { current = page; const c = { uid: id, page, plan, whileFull: page.device.full }; changes.push(c); page.mine.push(id); mine.log('chart.op', { uid: id, op: { op: 'add_box', id } }); note(c); story.push(`answer ${id} for ${plan}`); if (mine.currentState().current !== plan) wrong('an answer read another plan', id); }, page); }
    else if (w < 0.66) { if (!page.hold) { pointer(page, 'pointerdown'); page.hold = new Set(page.app.__all().map(nameOf)); page.heldAt = clock; story.push(`${page.id} holds a step`); const p = page; at(some([200, 3000, 25000]), () => { p.hold = null; pointer(p, 'pointerup'); }, page); } }
    else if (w < 0.675) { const st = page.app.currentState(), undo = chance(0.65) || !st.undoneKeys.length, k = (undo ? st.opKeys : st.undoneKeys).at(-1), back = st.undoneBy?.at(-1); if (k) { const uid = `c${n++}`, plan = st.current; changes.push({ uid, page, plan, whileFull: page.device.full }); page.mine.push(uid); page.app.log(undo ? 'chart.undo' : 'chart.redo', { uid }); turns.push({ uid, k, undo, plan, back }); story.push(`${page.id} ${undo ? 'undid' : 'did again'} ${k}`); } }
    else if (w < 0.69) { const all = page.app.currentEvents(), point = some(all.length ? all : [null]), on = page.app.currentState().rewinds, uid = `c${n++}`; if (on.length && chance(0.5)) { changes.push({ uid, page, whileFull: page.device.full }); page.mine.push(uid); page.app.log('rewind.off', { uid, k0: some(on).k }); story.push(`${page.id} brought it back`); } else if (point?.k && point.type !== 'rewind') { changes.push({ uid, page, whileFull: page.device.full }); page.mine.push(uid); page.app.log('rewind', { uid, before: point.k }); story.push(`${page.id} went back`); } }
    else if (w < 0.74) { await breath(); kept(); close(page); }
    else if (w < 0.84 && pages().length < 5) await open(some(devices));
    else if (w < 0.86) { if (page.device.denied) continue; page.device.full = !page.device.full; if (page.device.full) page.device.wasFull = true; story.push(`device ${page.device.d} ${page.device.full ? 'is full' : 'has room'}`); }
    else if (w < 0.875) change(page, undefined, true);
    else if (w < 0.89 && place === 'helper' && newHelper) crash();
    else if (w < 0.905) { const back = some([1000, 60000, 3600000]); page.device.wrong -= back; story.push(`the clock of device ${page.device.d} jumped back ${back / 1000} s`); }
    // two people at the same moment: both clocks say the same, and neither has seen the other's change
    else if (w < 0.93 && devices.every((d) => d.pages.some((p) => !p.closed))) { devices[1].wrong = devices[0].wrong; devices.forEach((d) => change(d.pages.find((p) => !p.closed))); }
    await breath(); check(); kept(); await run(clock + some([0, 0, 20, 300, 2000, 8000]));
  }
  // what a page has heard is on its screen two seconds after the hand let go, whatever its clock did
  if (recordTs === SRC + 'record.ts') { for (const p of pages()) { p.hold = null; pointer(p, 'pointerup'); } devices.forEach((d) => { if (chance(0.3)) d.wrong -= 3600000; }); await run(clock + 2000); for (const p of pages()) if (p.app.__kept().some((e) => !p.app.__all().some((x) => x.k === e.k && x.uid === e.uid)) && !p.heldAgain) { await run(clock + 1500); if (p.app.__kept().slice(0, -3).some((e) => !p.app.__all().some((x) => x.k === e.k && x.uid === e.uid))) wrong('heard, and not shown though no hand is there', p.id); } }
  // everything works again, everybody comes back, and time passes
  calm = true; devices.forEach((d) => { if (!d.denied) d.full = false; }); pages().forEach((p) => { p.hold = null; pointer(p, 'pointerup'); }); await run(clock + 30000);
  await run(clock + 60000);
  if (place !== 'browser') for (const d of devices) if (d.pages.some((p) => !p.closed)) { const has = inPlace(), left = changes.find((c) => !c.big && c.page.device === d && !has.has(c.uid) && Object.keys(d.kept).some((k) => d.kept[k].includes(`"uid":"${c.uid}"`))); if (left) wrong('left lying while a page of the device is open', left.uid); }
  for (const d of devices) await open(d); await run(clock + 90000); check(); kept();
  const lists = pages().map((p) => p.app.__all()), says = (l) => l.filter((e) => !e.big).map((e) => e.uid ?? e.k).join();   // what was refused is on its own device only
  const groups = place === 'browser' ? devices.map((d) => pages().filter((p) => p.device === d).map((p) => p.app.__all())) : [lists];
  for (const g of groups) if (new Set(g.map(says)).size > 1) wrong('devices do not show the same', (() => { const [x, y] = [g[0], g.find((l) => says(l) !== says(g[0]))].map((l) => says(l).split(',')); const i = x.findIndex((u, n) => u !== y[n]); const d = disk.split('\n').filter(Boolean).flatMap((l) => { try { const e = JSON.parse(l); return [e.uid ?? e.k]; } catch { return ['CUT']; } }); return `disk ${d.slice(i - 1, i + 4)}; ${pages().map((p) => `${p.id} dev${p.device.d} ${says(p.app.__all()).split(',').slice(i - 1, i + 4)}`).join(' / ')}; ${x.length} and ${y.length}, first at ${i}: ${x.slice(i, i + 3)} / ${y.slice(i, i + 3)}, only in one: ${[...x.filter((u) => !y.includes(u)), ...y.filter((u) => !x.includes(u))].slice(0, 4)}`; })());
  if (place !== 'browser') { const looks = new Set(pages().filter((p) => !changes.some((c) => c.big && c.page.device === p.device)).map((p) => { const { said, ...s } = p.app.currentState(); return JSON.stringify(s); })); if (looks.size > 1) wrong('the same changes, but another plan on the screen', looks.size); }
  // an undo or a redo is about the change that its maker saw, whatever has come since
  if (recordTs === SRC + 'record.ts') for (const p of pages().slice(-2)) { const all = p.app.__all(), state = new Map(); if (all.some((e) => e.type === 'rewind')) continue; const ever = new Set(); for (const e of all) { const x = turns.find((y) => y.uid === e.uid), key = x && `${x.plan} ${x.k}`; if (!x) continue; ever.add(key); if (x.undo) { if (!state.has(key)) state.set(key, e.k); } else if (state.get(key) === x.back) state.delete(key); }   // an undo keeps it out until the redo of that very undo
    for (const key of ever) { const undone = state.has(key); const [plan, k] = key.split(' '), on = p.app.replay(all, plan).opKeys.includes(k); if (on === undone) { wrong('an undo or redo was about another change', `${k} in ${plan} ${undone ? 'is there' : 'is gone'} on ${p.id}`); break; } } }
  // a copy has what its original had when it was made, and after that only its own
  if (recordTs === SRC + 'record.ts') for (const c of copies) for (const p of pages().slice(-2)) { if (place === 'browser' && p.device !== c.by.device) continue; const all = p.app.__all(); if (!all.some((e) => e.type === 'plan.new' && e.id === c.id)) continue; if (all.some((e) => e.plan === c.id && e.type.startsWith('rewind'))) continue; const own = new Set(all.filter((e) => e.plan === c.id && e.op).map((e) => e.op.id)), now = JSON.stringify(p.app.replay(all, c.id).ops.map((o) => o.id).filter((x) => !own.has(x))); if (turns.some((x) => x.plan === c.id)) continue;
      const gone = new Set(changes.filter((x) => x.excused && !all.some((e) => e.uid === x.uid)).map((x) => x.uid)), had = JSON.stringify(JSON.parse(c.ops).filter((x) => !gone.has(x)));   // what was only in a window that is closed is gone for the copy too, and its maker was told
      if (now !== had) { wrong('a copy changed afterwards', `${c.id} by ${c.by.id}: ${c.ops.slice(0, 200)} and ${now.slice(0, 200)}; ${JSON.parse(c.ops).filter((x) => !JSON.parse(now).includes(x)).map((x) => { const y = changes.find((z) => z.uid === x); return `${x}: ${y ? `${y.whileFull ? 'made without room' : 'made with room'}, ${y.excused ? 'was only in a window that is closed' : 'kept'}, ${all.some((e) => e.uid === x) ? 'is there' : 'is nowhere'}` : 'not of ours'}`; }).join('; ')}`); break; } }
  const big = (after) => (after ?? []).some((u) => changes.find((c) => c.uid === u)?.whileFull);   // what only one window had cannot come first for everybody
  for (const p of pages().slice(-2)) {
    const all = p.app.__all(), names = all.map(nameOf).filter(Boolean), where = new Map(names.map((u, i) => [u, i])), by = new Map();
    for (const c of changes) {
      if (c.big || c.excused || (place === 'browser' && c.page.device !== p.device)) continue;
      if (!where.has(c.uid)) { wrong('made, and in the end not there', `${c.uid} by ${c.page.id}`); continue; }
      const e = all.find((x) => x.uid === c.uid), says = JSON.stringify(e); if (c.says && c.says !== says) wrong('it says something else now', c.uid);
      if (c.plan && e.plan !== c.plan) wrong('written into another plan', c.uid);
      if (recordTs === SRC + 'record.ts' && !c.whileFull && !big(c.after)) for (const u of c.after ?? []) if (where.has(u) && where.get(u) > where.get(c.uid)) { wrong('before something that its maker had seen already', `${c.uid} before ${u}`); break; }
      if (c.whileFull) continue;   // on a device without room another page can only send what it finds there
      if ((by.get(c.page) ?? -1) > where.get(c.uid)) wrong('not in the order in which it was made', c.uid); by.set(c.page, where.get(c.uid));
    }
    if (pack) { const its = all.filter((e) => e.id === 'shipped' || /^shippedbox/.test(e.op?.id) || e.text === 'handoffs' || (e.type === 'rewind.off' && String(e.k0).startsWith('pack/'))), said = its.map((e) => `${e.type} ${e.op?.id ?? ''} in ${e.type.startsWith('plan.') ? '' : e.plan}`).sort().join('; ');
      const right = 'chart.op shippedbox in shipped; chart.op shippedbox2 in shipped; pack.added  in shipped; panel.text  in shipped; plan.new  in ; plan.open  in ; rewind.off  in shipped';
      if (said.replace(/plan\.open  in ; (?=plan\.open)/g, '') !== right) wrong('a shipped plan was not added once, whole and in its place', said); }
  }
  if (place === 'helper' && newHelper) { const lines = new Set(onDisk.split('\n')); for (const c of changes) if (c.says && !c.big && !c.excused && !lines.has(c.says)) { wrong('not on the disk word for word', c.uid); break; } }
  for (const c of changes) if (c.big && !c.page.closed && !c.excused && !c.page.device.denied && place !== 'browser' && !Object.keys(c.page.device.kept).some((k) => c.page.device.kept[k].includes(`"uid":"${c.uid}"`))) wrong('refused, and not kept', c.uid);
  return { place, faults, changes: changes.length };
}
