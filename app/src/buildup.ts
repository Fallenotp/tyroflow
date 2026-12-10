// Watching the plan being built. When steps are added (by the AI or by hand) they come in one after another, each name
// writes itself out, and each line draws from one step to the next. A tap anywhere on the chart finishes it at once.
// The calm version is always on. "Playful motion" (a switch in Settings, on to start) gives each step a different entrance.
const ENTRANCES = ['drop', 'slide', 'grow', 'flip', 'pop'];
const STEP = 320, LONGEST = 6000, QUIET = 1400;
let until = 0, n = 0, lastStyle = '';
let watching: MutationObserver | null = null;

export const playful = () => { try { return localStorage.getItem('tyroflow.playful') !== '0'; } catch { return true; } };
export const PLAYFUL_CHANGE = 'tyroflow.playful';
export const setPlayful = (on: boolean) => {
  try { localStorage.setItem(PLAYFUL_CHANGE, on ? '1' : '0'); } catch { return; }
  window.dispatchEvent(new Event(PLAYFUL_CHANGE));
};
const still = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const active = () => Date.now() < until;

// called just before steps or lines are added: opens a short window in which new steps and lines animate in
export function building() {
  if (still()) return;
  if (!active()) { n = 0; document.body.classList.remove('build-skip'); }
  until = Date.now() + QUIET; watch();
}
// tap to skip: everything still on its way in lands at once
export function skipBuild() { if (!active() && !document.querySelector('.box-holder.enter')) return; until = 0; document.body.classList.add('build-skip'); setTimeout(() => document.body.classList.remove('build-skip'), 900); }

// asked once by each step as it is first drawn: how it should come in, or null to just be there
export function entrance(): { delay: number; style: string } | null {
  if (!active()) return null;
  until = Date.now() + QUIET + Math.min(n * STEP, LONGEST);
  let style = 'rise';
  if (playful()) { do { style = ENTRANCES[Math.floor(Math.random() * ENTRANCES.length)]; } while (style === lastStyle); lastStyle = style; }
  return { delay: Math.min(n++ * STEP, LONGEST), style };
}

// asked once by a line's words as they are first drawn: how long to wait so they arrive with their line
export const lineWait = (): number | null => (active() ? Math.min(n * STEP, LONGEST) + 380 : null);

// lines drawn while building: each one is traced from its start to its end
function draw(path: SVGPathElement, wait: number) {
  let len = 0; try { len = path.getTotalLength(); } catch {}
  if (!(len > 8) || path.dataset.drawn) return; path.dataset.drawn = '1';
  const was = { a: path.style.strokeDasharray, o: path.style.strokeDashoffset, t: path.style.transition };
  path.style.transition = 'none'; path.style.strokeDasharray = `${len}`; path.style.strokeDashoffset = `${len}`;
  void path.getBoundingClientRect();
  const done = () => { path.style.transition = was.t; path.style.strokeDasharray = was.a; path.style.strokeDashoffset = was.o; };
  if (document.body.classList.contains('build-skip')) return done();
  path.style.transition = `stroke-dashoffset 520ms ease-out ${wait}ms`; path.style.strokeDashoffset = '0';
  setTimeout(done, wait + 600);
}
function watch() {
  if (watching || typeof MutationObserver === 'undefined') return;
  watching = new MutationObserver((list) => {
    if (!active()) { watching?.disconnect(); watching = null; return; }
    for (const m of list) m.addedNodes.forEach((x) => {
      if (!(x instanceof Element)) return;
      const edges = x.matches?.('.gedit-flow-activity-edge') ? [x] : [...x.querySelectorAll?.('.gedit-flow-activity-edge') || []];
      edges.forEach((e) => e.querySelectorAll('path').forEach((p) => { if (getComputedStyle(p).fill === 'none') draw(p as SVGPathElement, Math.min(n * STEP, LONGEST)); }));
    });
  });
  watching.observe(document.body, { childList: true, subtree: true });
}
