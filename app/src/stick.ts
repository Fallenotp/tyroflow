// The little stick figure that keeps you company while the AI is working. One routine per wait, picked at random, and a
// quick way off the screen the moment the reply is ready. The words in the chat are solid to it: it stands on them,
// rides along them, and falls through a gap that is too wide. Small physics of our own (gravity, landing on word tops,
// bouncing balls), no library. Drawn on one canvas laid over the chat that never takes a tap or a click.
type Plat = { x1: number; x2: number; y: number };
type Pose = { hipL: number; hipR: number; kneeL: number; kneeR: number; shL: number; shR: number; elL: number; elR: number; lean: number; crouch: number };
type Fig = { x: number; y: number; vx: number; vy: number; face: number; rot: number; pose: Pose; held: boolean; ground: boolean; hue: number; sword?: number; gone?: boolean };
type Ball = { x: number; y: number; vx: number; vy: number; r: number; free: boolean };
type World = { w: number; h: number; plats: Plat[]; floor: number; home: Plat; figs: Fig[]; balls: Ball[]; draw: ((c: CanvasRenderingContext2D) => void)[]; t: number };
type Script = Generator<void, void, number>;

const G = 900, P0: Pose = { hipL: 0.12, hipR: -0.12, kneeL: 0, kneeR: 0, shL: 0.25, shR: -0.25, elL: 0.2, elR: -0.2, lean: 0, crouch: 0 };
const pose = (p: Partial<Pose> = {}): Pose => ({ ...P0, ...p });
const fig = (x: number, y: number, hue = 0): Fig => ({ x, y, vx: 0, vy: 0, face: 1, rot: 0, pose: pose(), held: false, ground: false, hue });
const walkPose = (ph: number, run = false): Pose => { const a = run ? 0.9 : 0.55, s = Math.sin(ph), c = Math.cos(ph); return pose({ hipL: s * a, hipR: -s * a, kneeL: Math.max(0, c) * a * 1.1, kneeR: Math.max(0, -c) * a * 1.1, shL: -s * a * 0.9, shR: s * a * 0.9, elL: run ? -1 : -0.3, elR: run ? -1 : -0.3, lean: run ? 0.25 : 0.08 }); };
const tuck = pose({ hipL: 1.5, hipR: 1.3, kneeL: 2, kneeR: 2, shL: 1, shR: 0.9, elL: -1.2, elR: -1.2, crouch: 0.2 });
const armsUp = pose({ shL: 2.9, shR: -2.9, elL: 0.1, elR: -0.1 });
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// where the words are, as ledges: the top edge of every word in the last few messages
function ledges(body: HTMLElement, box: DOMRect): Plat[] {
  const out: Plat[] = []; const bubbles = [...body.querySelectorAll('.bubble')].slice(-5);
  for (const b of bubbles) {
    const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let node: Node | null;
    while ((node = walk.nextNode()) && out.length < 220) {
      const text = node.textContent || ''; const re = /\S+/g; let m: RegExpExecArray | null;
      while ((m = re.exec(text)) && out.length < 220) {
        const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
        const q = r.getClientRects()[0]; if (!q || q.width < 3 || q.height < 6) continue;
        out.push({ x1: q.left - box.left, x2: q.right - box.left, y: q.top - box.top + q.height * 0.22 });
      }
    }
  }
  // words on one line that nearly touch are one ledge; a real gap stays a gap
  out.sort((a, b) => a.y - b.y || a.x1 - b.x1); const merged: Plat[] = [];
  for (const p of out) { const l = merged[merged.length - 1]; if (l && Math.abs(l.y - p.y) < 3 && p.x1 - l.x2 < 7) l.x2 = Math.max(l.x2, p.x2); else merged.push({ ...p }); }
  return merged;
}
const under = (w: World, x: number, y0: number, y1: number): number | null => { let best: number | null = null; for (const p of w.plats) if (x >= p.x1 - 2 && x <= p.x2 + 2 && p.y >= y0 - 0.5 && p.y <= y1 + 0.5 && (best == null || p.y < best)) best = p.y; if (w.floor >= y0 - 0.5 && w.floor <= y1 + 0.5 && best == null) best = w.floor; return best; };

function step(w: World, dt: number) {
  for (const f of w.figs) {
    if (f.held || f.gone) continue;
    const y0 = f.y; f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.ground = false;
    if (f.vy >= 0) { const top = under(w, f.x, y0, f.y); if (top != null) { f.y = top; f.vy = 0; f.ground = true; } }
  }
  for (const b of w.balls) {
    if (!b.free) continue;
    const y0 = b.y + b.r; b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.vy > 0) { const top = under(w, b.x, y0, b.y + b.r); if (top != null) { b.y = top - b.r; b.vy *= -0.62; b.vx *= 0.86; if (Math.abs(b.vy) < 40) b.vy = 0; } }
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.7; } if (b.x > w.w - b.r) { b.x = w.w - b.r; b.vx = -Math.abs(b.vx) * 0.7; }
  }
}

// ---- drawing one figure from its pose ----
function drawFig(c: CanvasRenderingContext2D, f: Fig, ink: string) {
  if (f.gone) return; const p = f.pose, L = 8.5, A = 6.5, B = 9.5, R = 3.3;
  c.save(); c.translate(f.x, f.y - (L * 1.9 + B) * 0.5 + p.crouch * 6); c.rotate(f.rot); c.translate(0, (L * 1.9 + B) * 0.5 - p.crouch * 6); c.scale(f.face, 1);
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.7; c.lineCap = 'round'; c.lineJoin = 'round';
  const hipY = -L * 1.9 + p.crouch * 6, nx = Math.sin(p.lean) * B, ny = hipY - Math.cos(p.lean) * B;
  const limb = (x: number, y: number, a1: number, a2: number, len: number) => { const kx = x + Math.sin(a1) * len, ky = y + Math.cos(a1) * len, ex = kx + Math.sin(a1 - a2) * len, ey = ky + Math.cos(a1 - a2) * len; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(ex, ey); c.stroke(); return [ex, ey]; };
  limb(0, hipY, p.hipL, p.kneeL, L); limb(0, hipY, p.hipR, p.kneeR, L);
  c.beginPath(); c.moveTo(0, hipY); c.lineTo(nx, ny); c.stroke();
  limb(nx, ny + 1.5, p.shL, p.elL, A); const hand = limb(nx, ny + 1.5, p.shR, p.elR, A);
  c.beginPath(); c.arc(nx + Math.sin(p.lean) * R, ny - R, R, 0, Math.PI * 2); c.stroke();
  if (f.sword != null) { c.beginPath(); c.moveTo(hand[0], hand[1]); c.lineTo(hand[0] + Math.sin(f.sword) * 13, hand[1] - Math.cos(f.sword) * 13); c.stroke(); }
  c.restore();
}

// ---- small moves the routines are made of. Each is a script that runs a frame at a time. ----
function* sleep(ms: number): Script { let t = 0; while (t < ms) t += (yield) * 1000; }
function* walk(w: World, f: Fig, tx: number, speed = 60, run = false, back = false): Script {
  let ph = 0, guard = 0; f.face = (tx > f.x ? 1 : -1) * (back ? -1 : 1);
  while (Math.abs(tx - f.x) > 2 && guard < 6) { const dt = yield; guard += dt; const d = Math.sign(tx - f.x); f.vx = f.ground ? d * speed : f.vx; ph += dt * (run ? 16 : 10) * (back ? -1 : 1); f.pose = f.ground ? walkPose(ph, run) : tuck; if (f.y > w.h + 40) return; }
  f.vx = 0; f.pose = pose();
}
function* jump(w: World, f: Fig, vx: number, vy: number, spin = 0): Script {
  f.pose = pose({ crouch: 1, kneeL: 1.2, kneeR: 1.2, hipL: 0.6, hipR: 0.6 }); yield* sleep(90);
  f.vx = vx; f.vy = vy; f.ground = false; f.y -= 1; const air = (-2 * vy) / G; let t = 0;
  do { const dt = yield; t += dt; f.pose = spin ? tuck : pose({ shL: 2.4, shR: -2.4, hipL: 0.5, hipR: -0.4, kneeL: 0.6, kneeR: 0.2 }); if (spin) f.rot = spin * Math.PI * 2 * Math.min(1, t / air); if (f.y > w.h + 40) break; } while (!f.ground);
  f.rot = 0; f.vx = 0; f.pose = pose({ crouch: 0.7, kneeL: 0.9, kneeR: 0.9, hipL: 0.5, hipR: 0.5 }); yield* sleep(80); f.pose = pose();
}
// comes down a rope from the top of the chat onto a spot
function* rope(w: World, f: Fig, x: number, y: number): Script {
  f.held = true; f.x = x; f.y = -10; f.vx = f.vy = 0; f.rot = 0; f.gone = false; let on = true;
  w.draw.push((c) => { if (!on) return; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, f.y - 30); c.stroke(); });
  while (f.y < y) { const dt = yield; f.y = Math.min(y, f.y + dt * 210); f.pose = pose({ shL: 3, shR: -3, elL: 0.2, elR: -0.2, hipL: 0.5, hipR: 0.3, kneeL: 0.9, kneeR: 0.7, lean: Math.sin(w.t * 6) * 0.08 }); }
  on = false; f.held = false; f.pose = pose({ crouch: 0.8, kneeL: 1, kneeR: 1, hipL: 0.5, hipR: 0.5 }); yield* sleep(120); f.pose = pose();
}
const homeX = (w: World, k = 0.5) => w.home.x1 + (w.home.x2 - w.home.x1) * k;
// the longest run of solid ground made of words: where a bike or a run has room
const longest = (w: World): Plat => w.plats.reduce((a, p) => (p.x2 - p.x1 > a.x2 - a.x1 ? p : a), w.home);

// ---- the ten routines ----
function* rappel(w: World): Script {
  const f = fig(0, 0); w.figs.push(f); yield* rope(w, f, homeX(w, 0.2), w.home.y);
  for (;;) {
    yield* walk(w, f, w.home.x2 - 4, 90, true);
    f.face = -1; let t = 0; while (t < 0.5) { const dt = yield; t += dt; f.rot = -t * 4 * Math.PI; f.x -= dt * 70; f.pose = tuck; } f.rot = 0; f.pose = pose();
    if (f.x < w.home.x1) f.x = w.home.x1 + 2;
    yield* walk(w, f, w.home.x1 + 4, 90, true); f.face = 1; f.pose = pose({ shR: -2.6, elR: -1.8 }); yield* sleep(600);
    if (f.y > w.h) yield* rope(w, f, homeX(w, 0.2), w.home.y);
  }
}
function* juggle(w: World): Script {
  const f = fig(0, 0); w.figs.push(f); yield* rope(w, f, homeX(w), w.home.y);
  const balls: Ball[] = [0, 1, 2].map(() => ({ x: f.x, y: f.y - 20, vx: 0, vy: 0, r: 2.2, free: false })); w.balls.push(...balls); let t = 0;
  for (;;) { const dt = yield; t += dt; balls.forEach((b, i) => { const ph = (t * 1.5 + i / 3) % 1, side = Math.floor(t * 1.5 + i / 3) % 2 ? 1 : -1; b.x = f.x + side * (7 - 14 * ph); b.y = f.y - 19 - Math.sin(ph * Math.PI) * 24; });
    f.pose = pose({ shL: 1.2 + Math.sin(t * 9.4) * 0.5, shR: -1.2 + Math.sin(t * 9.4) * 0.5, elL: -1.3, elR: 1.3, lean: Math.sin(t * 2) * 0.05 }); }
}
function* moonwalk(w: World): Script {
  const f = fig(w.w + 10, w.floor); w.figs.push(f); f.ground = true;
  for (;;) { f.x = w.w + 10; f.y = w.floor; yield* walk(w, f, -12, 46, false, true); yield* sleep(300); f.x = -10; yield* walk(w, f, w.w * 0.5, 46, false, true);
    let t = 0; while (t < 0.6) { const dt = yield; t += dt; f.rot = t * (Math.PI * 2 / 0.6); f.pose = pose({ shL: 2.8, shR: -1.2 }); } f.rot = 0; f.pose = pose({ shR: -2.2, elR: -0.4, hipL: 0.5, kneeL: 0.9, crouch: 0.2 }); yield* sleep(500); yield* walk(w, f, w.w + 14, 46, false, true); }
}
function* backflips(w: World): Script {
  const f = fig(0, 0); w.figs.push(f); yield* rope(w, f, homeX(w), w.home.y);
  for (;;) { yield* jump(w, f, 0, -300, -1); yield* sleep(220); yield* jump(w, f, 0, -210, 0); f.pose = armsUp; yield* sleep(380); if (f.y > w.h) yield* rope(w, f, homeX(w), w.home.y); }
}
function* bike(w: World): Script {
  const f = fig(0, 0); w.figs.push(f); let wheel = 0;
  w.draw.push((c) => { if (f.gone) return; c.save(); c.translate(f.x, f.y); c.rotate(f.rot); c.scale(f.face, 1); for (const x of [-7, 7]) { c.beginPath(); c.arc(x, -4, 4, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(x, -4); c.lineTo(x + Math.cos(wheel) * 4, -4 + Math.sin(wheel) * 4); c.stroke(); } c.beginPath(); c.moveTo(-7, -4); c.lineTo(-1, -11); c.lineTo(7, -4); c.moveTo(-1, -11); c.lineTo(6, -12); c.stroke(); c.restore(); });
  for (;;) {
    const road = longest(w); yield* rope(w, f, road.x1 + 6, road.y); f.face = 1;
    f.pose = pose({ hipL: 1.2, hipR: 0.9, kneeL: 1.3, kneeR: 0.9, shL: 1.1, shR: 1.0, elL: -0.5, elR: -0.5, lean: 0.4, crouch: 0.9 });
    while (f.y < w.h + 30) { const dt = yield; if (f.ground) { f.vx = 75; wheel += dt * 14; f.rot = 0; } else f.rot += dt * 5; if (f.x > w.w + 12) break; }
    f.vx = 0; f.rot = 0; yield* sleep(400);
  }
}
function* basketball(w: World): Script {
  const f = fig(0, 0); w.figs.push(f); yield* rope(w, f, homeX(w, 0.25), w.home.y); f.face = 1;
  const hx = Math.min(w.w - 26, f.x + 130), hy = Math.max(26, w.home.y - 70); const b: Ball = { x: f.x, y: f.y - 24, vx: 0, vy: 0, r: 3.2, free: false }; w.balls.push(b);
  w.draw.push((c) => { c.save(); c.font = '600 15px inherit'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('O', hx, hy); c.restore(); });
  for (;;) {
    let t = 0; while (t < 0.9) { const dt = yield; t += dt; b.free = false; b.x = f.x + 7; b.y = f.y - 12 - Math.abs(Math.sin(t * 9)) * 9; f.pose = pose({ shR: -0.9, elR: -0.9 + Math.sin(t * 9) * 0.4 }); }
    f.pose = pose({ shL: 2.7, shR: -2.7, crouch: 0.4, kneeL: 0.5, kneeR: 0.5 }); yield* sleep(120);
    const T = 0.85; b.x = f.x + 6; b.y = f.y - 30; b.vx = (hx - b.x) / T; b.vy = (hy - b.y) / T - 0.5 * G * T; b.free = true; f.pose = armsUp;
    yield* sleep(T * 1000 + 700); f.pose = pose({ shL: 2.6, shR: -2.6, elL: -0.6, elR: 0.6 }); yield* sleep(450);
  }
}
function* parkour(w: World): Script {
  const f = fig(20, w.floor); w.figs.push(f); f.ground = true;
  for (;;) { yield* walk(w, f, w.w - 30, 130, true); yield* jump(w, f, 90, -330, 0); f.face = -1; f.x = w.w - 8; yield* jump(w, f, -150, -300, -1);
    yield* walk(w, f, 30, 130, true); yield* jump(w, f, -90, -330, 0); f.face = 1; f.x = 8; yield* jump(w, f, 150, -300, 1); if (f.y > w.h) { f.y = w.floor; f.x = 20; } }
}
function* tag(w: World): Script {
  const a = fig(30, w.floor), b = fig(90, w.floor, 1); w.figs.push(a, b); a.ground = b.ground = true; let dir = 1, pa = 0, t = 0;
  for (;;) { const dt = yield; t += dt; pa += dt * 16;
    if (b.ground) b.vx = dir * 105; if (a.ground) a.vx = Math.sign(b.x - a.x) * 118; a.face = Math.sign(b.x - a.x) || 1; b.face = dir;
    a.pose = a.ground ? pose({ ...walkPose(pa, true), shR: -1.5, elR: -0.1, shL: 1.5, elL: 0.1 }) : tuck; if (b.ground) b.pose = walkPose(pa + 1, true);
    if ((b.x > w.w - 26 && dir > 0) || (b.x < 26 && dir < 0)) dir = -dir;
    if (Math.abs(a.x - b.x) < 16 && a.ground && b.ground) { b.vy = -290; b.ground = false; b.y -= 1; b.pose = tuck; dir = -dir; b.vx = dir * 150; a.vx = a.face * 150; a.pose = pose({ lean: 1.2, shL: 1.5, shR: 1.5, hipL: 0.9, hipR: -0.6 }); let s = 0; while (s < 0.32) s += yield; } }
}
function* swords(w: World): Script {
  const cx = w.w * 0.5, a = fig(cx - 16, w.floor), b = fig(cx + 16, w.floor, 1); w.figs.push(a, b); a.ground = b.ground = true; b.face = -1; a.sword = 0.9; b.sword = 0.9; let t = 0, spark = 0;
  w.draw.push((c) => { if (spark > 0) { const x = (a.x + b.x) / 2, y = a.y - 20; c.beginPath(); for (let i = 0; i < 4; i++) { const g = i * Math.PI / 4; c.moveTo(x - Math.cos(g) * 5, y - Math.sin(g) * 5); c.lineTo(x + Math.cos(g) * 5, y + Math.sin(g) * 5); } c.stroke(); } });
  for (;;) { const dt = yield; t += dt; spark -= dt; const s = Math.sin(t * 5), lunge = Math.max(0, s), parry = Math.max(0, -s);
    a.x = cx - 16 + lunge * 6 - parry * 5 + Math.sin(t * 0.7) * 22; b.x = cx + 16 + lunge * 5 - parry * 6 + Math.sin(t * 0.7) * 22;
    a.pose = pose({ hipL: 0.6 + lunge * 0.4, hipR: -0.5, kneeL: 0.5, shR: -1.4 - lunge * 0.5, elR: -0.2, shL: 0.9, elL: 1.2, lean: 0.15 + lunge * 0.2 }); a.sword = 1.0 + lunge * 0.6 - parry * 0.9;
    b.pose = pose({ hipL: 0.6 + parry * 0.4, hipR: -0.5, kneeL: 0.5, shR: -1.4 - parry * 0.5, elR: -0.2, shL: 0.9, elL: 1.2, lean: 0.15 + parry * 0.2 }); b.sword = 1.0 + parry * 0.6 - lunge * 0.9;
    if (Math.abs(s) > 0.97 && spark < -0.2) spark = 0.1; }
}
function* judo(w: World): Script {
  const cx = w.w * 0.5, a = fig(cx - 26, w.floor), b = fig(cx + 26, w.floor, 1); w.figs.push(a, b); a.ground = b.ground = true; let thrower = a, other = b;
  for (;;) {
    thrower.face = Math.sign(other.x - thrower.x); other.face = -thrower.face; const bow = pose({ lean: 0.9, shL: 0.3, shR: 0.3 });
    thrower.pose = other.pose = bow; yield* sleep(450); thrower.pose = other.pose = pose(); yield* sleep(200);
    yield* walk(w, thrower, other.x - thrower.face * 9, 70); thrower.pose = pose({ shL: 1.4, shR: -1.4, elL: -0.4, elR: 0.4, crouch: 0.5, kneeL: 0.7, kneeR: 0.7 }); yield* sleep(260);
    const x0 = other.x, x1 = thrower.x - thrower.face * 14; let t = 0; other.held = true;
    while (t < 0.5) { const dt = yield; t += dt; const k = t / 0.5; other.x = x0 + (x1 - x0) * k; other.y = w.floor - Math.sin(k * Math.PI) * 26; other.rot = -thrower.face * k * Math.PI * 1.5; other.pose = tuck; thrower.pose = pose({ lean: -0.5 + k, shL: 2.4 - k * 2, shR: -2.4 + k * 2, crouch: 0.4 }); }
    other.rot = -thrower.face * Math.PI / 2; other.y = w.floor - 2; other.pose = pose({ shL: 2.6, shR: -2.6, hipL: 0.4, hipR: -0.4 }); thrower.pose = armsUp; yield* sleep(700);
    other.rot = 0; other.held = false; other.y = w.floor; other.pose = pose(); yield* sleep(250); [thrower, other] = [other, thrower];
  }
}
export const ROUTINES: Record<string, (w: World) => Script> = { rappel, juggle, moonwalk, backflips, bike, basketball, parkour, tag, swords, judo };

// ---- leaving in a hurry when the reply is ready ----
const EXITS: ((w: World, f: Fig) => void)[] = [
  (_w, f) => { f.held = false; f.vy = -520; f.vx = 160 * f.face; f.pose = armsUp; },                  // leaps off the top
  (w, f) => { f.held = true; w.draw.push(() => { f.y += 9; f.rot += 0.3; f.pose = tuck; }); },           // drops through the floor
  (w, f) => { f.held = true; w.draw.push(() => { f.x += 9 * f.face; f.pose = walkPose(w.t * 30, true); }); }, // sprints off the side
];

export type Stick = { stop: () => void; leave: () => void; name: string };
// starts one routine over the given chat. `only` picks a routine by name (for the tests and the samples).
export function startStick(body: HTMLElement, only?: string): Stick | null {
  const host = body.parentElement; if (!host) return null;
  const cv = document.createElement('canvas'); cv.className = 'stick-stage'; cv.setAttribute('data-testid', 'stick-stage'); cv.setAttribute('aria-hidden', 'true'); host.appendChild(cv);
  const c = cv.getContext('2d'); if (!c) { cv.remove(); return null; }
  const names = Object.keys(ROUTINES); const name = only && ROUTINES[only] ? only : names[Math.floor(Math.random() * names.length)];
  const w: World = { w: 0, h: 0, plats: [], floor: 0, home: { x1: 20, x2: 120, y: 60 }, figs: [], balls: [], draw: [], t: 0 };
  let ink = '#888', leaving = 0, raf = 0, last = 0, script: Script | null = null, measured = 0, dead = false;
  const measure = () => {
    const box = body.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; w.w = box.width; w.h = box.height;
    cv.style.left = `${body.offsetLeft}px`; cv.style.top = `${body.offsetTop}px`; cv.style.width = `${box.width}px`; cv.style.height = `${box.height}px`;
    if (cv.width !== Math.round(box.width * dpr)) { cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); w.plats = ledges(body, box); w.floor = box.height - 6;
    const word = body.querySelector('[data-testid="wait-word"]')?.getBoundingClientRect();
    if (word) w.home = { x1: word.left - box.left, x2: Math.max(word.right - box.left, word.left - box.left + 70), y: word.top - box.top + word.height * 0.22 };
    if (!w.plats.some((p) => Math.abs(p.y - w.home.y) < 3)) w.plats.push({ ...w.home });
    ink = getComputedStyle(body).color || ink;
  };
  const frame = (now: number) => {
    if (dead) return; const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now; w.t += dt;
    if (now - measured > 1200) { measure(); measured = now; }
    if (!script) script = ROUTINES[name](w);
    if (!leaving) { try { script.next(dt); } catch { leaving = now; } }
    step(w, dt); c.clearRect(0, 0, w.w, w.h); c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.4; c.lineCap = 'round'; c.globalAlpha = 0.9;
    w.draw.forEach((d) => d(c)); w.balls.forEach((b) => { c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill(); }); w.figs.forEach((f) => drawFig(c, f, ink));
    cv.dataset.figs = String(w.figs.length); cv.dataset.t = w.t.toFixed(2);
    if (leaving && now - leaving > 650) return stop();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => { dead = true; cancelAnimationFrame(raf); cv.remove(); };
  const leave = () => { if (leaving || dead) return; leaving = performance.now(); w.balls.forEach((b) => { b.free = true; b.vy = -200; }); w.figs.forEach((f, i) => EXITS[(Math.floor(w.t * 7) + i) % EXITS.length](w, f)); };
  measure(); cv.dataset.routine = name; raf = requestAnimationFrame(frame);
  return { stop, leave, name };
}
