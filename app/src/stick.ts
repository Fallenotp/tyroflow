type Point = { x: number; y: number };
type Plat = { x1: number; x2: number; y: number };
type Words = { ledges: Plat[]; lettersO: Point[]; thinking?: Plat };
type Pose = { hipL: number; hipR: number; kneeL: number; kneeR: number; shL: number; shR: number; elL: number; elR: number; lean: number; crouch: number };
type Fig = { x: number; y: number; vx: number; vy: number; face: number; rot: number; pose: Pose; held: boolean; ground: boolean; hue: number; floor: boolean; rope?: boolean; sword?: number; bike?: number };
type Ball = { x: number; y: number; vx: number; vy: number; r: number; free: boolean; color?: string };
type World = { w: number; h: number; plats: Plat[]; floor: number; home: Plat; lettersO: Point[]; figs: Fig[]; balls: Ball[]; draw: ((c: CanvasRenderingContext2D) => void)[]; t: number };
type Script = Generator<void, void, number>;

const G = 900, P0: Pose = { hipL: 0.12, hipR: -0.12, kneeL: 0, kneeR: 0, shL: 0.25, shR: -0.25, elL: 0.2, elR: -0.2, lean: 0, crouch: 0 };
const pose = (p: Partial<Pose> = {}): Pose => ({ ...P0, ...p });
const fig = (x: number, y: number, hue = 0): Fig => ({
  x, y, vx: 0, vy: 0, face: 1, rot: 0, pose: pose(), held: false, ground: false, hue, floor: false,
});
const onFloor = (w: World, x: number, hue = 0): Fig => ({
  ...fig(x, w.floor, hue), floor: true, ground: true,
});
const walkPose = (ph: number, run = false): Pose => { const a = run ? 0.9 : 0.55, s = Math.sin(ph), c = Math.cos(ph); return pose({ hipL: s * a, hipR: -s * a, kneeL: Math.max(0, c) * a * 1.1, kneeR: Math.max(0, -c) * a * 1.1, shL: -s * a * 0.9, shR: s * a * 0.9, elL: run ? -1 : -0.3, elR: run ? -1 : -0.3, lean: run ? 0.25 : 0.08 }); };
const tuck = pose({ hipL: 1.5, hipR: 1.3, kneeL: 2, kneeR: 2, shL: 1, shR: 0.9, elL: -1.2, elR: -1.2, crouch: 0.2 });
const armsUp = pose({ shL: 2.9, shR: -2.9, elL: 0.1, elR: -0.1 });
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const edge = (w: World) => Math.min(20, w.w / 2);

function readWords(body: HTMLElement, box: DOMRect): Words {
  const words: Plat[] = [], lettersO: Point[] = [];
  const bubbles = Array.from(body.querySelectorAll('.bubble'));
  for (const bubble of bubbles.reverse()) {
    const bounds = bubble.getBoundingClientRect();
    if (bounds.bottom <= box.top || bounds.top >= box.bottom) continue;
    const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => node.parentElement?.closest('.wait-word')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const range = document.createRange();
    for (let node = walker.nextNode(); node && words.length < 220; node = walker.nextNode()) {
      const text = node.textContent || '';
      for (const match of text.matchAll(/\S+/g)) {
        if (words.length >= 220) break;
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        for (const rect of Array.from(range.getClientRects())) {
          const y = rect.top - box.top + rect.height * 0.22;
          const x1 = Math.max(0, rect.left - box.left), x2 = Math.min(box.width, rect.right - box.left);
          if (y < 0 || y > box.height || x2 - x1 < 3 || rect.height < 6) continue;
          words.push({ x1, x2, y });
        }
        const o = match[0].indexOf('O');
        if (o < 0) continue;
        range.setStart(node, match.index + o);
        range.setEnd(node, match.index + o + 1);
        const letter = range.getBoundingClientRect();
        lettersO.push({ x: letter.left - box.left + letter.width / 2, y: letter.top - box.top + letter.height / 2 });
      }
    }
  }

  let thinking: Plat | undefined;
  const waiting = body.querySelector<HTMLElement>('.waiting');
  const word = waiting?.querySelector<HTMLElement>('.wait-word');
  if (waiting && word && waiting.offsetWidth) {
    // The letters bounce, but their landing surface follows the layout.
    const rect = waiting.getBoundingClientRect();
    const scale = rect.width / waiting.offsetWidth;
    const x1 = Math.max(0, rect.left - box.left), y = rect.top - box.top + word.offsetHeight * scale * 0.22;
    if (y >= 0 && y < box.height) {
      const x2 = Math.min(box.width, rect.left - box.left + word.offsetWidth * scale);
      if (x2 > x1) {
        const platform = { x1, x2, y };
        words.push(platform);
        if (y >= 45 && x2 > Math.min(20, box.width / 2)) thinking = platform;
      }
    }
  }

  // Leave a real gap open and bridge ordinary spaces between words.
  const ledges: Plat[] = [];
  words.sort((a, b) => Math.round(a.y / 2) - Math.round(b.y / 2) || a.x1 - b.x1);
  for (const word of words) {
    const previous = ledges[ledges.length - 1];
    if (previous && Math.abs(previous.y - word.y) <= 2 && word.x1 - previous.x2 <= 7) {
      previous.x2 = Math.max(previous.x2, word.x2);
    } else {
      ledges.push(word);
    }
  }
  return { ledges, lettersO, thinking };
}

function under(w: World, x: number, y0: number, y1: number, floor: boolean): number | null {
  for (const p of w.plats) {
    if (x >= p.x1 - 1 && x <= p.x2 + 1 && p.y >= y0 - 0.5 && p.y <= y1 + 0.5) return p.y;
  }
  return floor && w.floor >= y0 - 0.5 && w.floor <= y1 + 0.5 ? w.floor : null;
}

function step(w: World, dt: number) {
  for (const f of w.figs) {
    if (f.held) continue;
    const y0 = f.y;
    const margin = edge(w);
    f.vy += G * dt;
    f.x = clamp(f.x + f.vx * dt, margin, w.w - margin);
    f.y += f.vy * dt;
    f.ground = false;
    if (f.vy >= 0) {
      const top = under(w, f.x, y0, f.y, f.floor);
      if (top != null) {
        f.y = top;
        f.vy = 0;
        f.ground = true;
      }
    }
  }
  for (const b of w.balls) {
    if (!b.free) continue;
    const y0 = b.y + b.r; b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.vy > 0) { const top = under(w, b.x, y0, b.y + b.r, true); if (top != null) { b.y = top - b.r; b.vy *= -0.62; b.vx *= 0.86; if (Math.abs(b.vy) < 40) b.vy = 0; } }
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.7; } if (b.x > w.w - b.r) { b.x = w.w - b.r; b.vx = -Math.abs(b.vx) * 0.7; }
  }
}

// ---- drawing one figure from its pose ----
function drawFig(c: CanvasRenderingContext2D, f: Fig, ink: string) {
  if (f.rope && f.y > 34) {
    c.strokeStyle = ink;
    c.beginPath();
    c.moveTo(f.x, 0);
    c.lineTo(f.x, f.y - 34);
    c.stroke();
  }
  const p = f.pose, L = 8.5, A = 6.5, B = 9.5, R = 3.3;
  c.save(); c.translate(f.x, f.y - (L * 1.9 + B) * 0.5 + p.crouch * 6); c.rotate(f.rot); c.translate(0, (L * 1.9 + B) * 0.5 - p.crouch * 6); c.scale(f.face, 1);
  c.scale(1.16, 1.16);
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.7; c.lineCap = 'round'; c.lineJoin = 'round';
  if (f.bike != null) {
    const wheels = [-8, 8];
    for (const x of wheels) {
      c.beginPath();
      c.arc(x, -5, 4.7, 0, Math.PI * 2);
      c.moveTo(x, -5);
      c.lineTo(x + Math.cos(f.bike) * 4.5, -5 + Math.sin(f.bike) * 4.5);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-8, -5); c.lineTo(-3, -13); c.lineTo(3, -5); c.closePath();
    c.moveTo(3, -5); c.lineTo(6, -14); c.lineTo(8, -5);
    c.moveTo(6, -14); c.lineTo(9, -14);
    c.stroke();
  }
  const hipY = -L * 1.9 + p.crouch * 6, nx = Math.sin(p.lean) * B, ny = hipY - Math.cos(p.lean) * B;
  const limb = (x: number, y: number, a1: number, a2: number, len: number) => { const kx = x + Math.sin(a1) * len, ky = y + Math.cos(a1) * len, ex = kx + Math.sin(a1 - a2) * len, ey = ky + Math.cos(a1 - a2) * len; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(ex, ey); c.stroke(); return [ex, ey]; };
  limb(0, hipY, p.hipL, p.kneeL, L); limb(0, hipY, p.hipR, p.kneeR, L);
  c.beginPath(); c.moveTo(0, hipY); c.lineTo(nx, ny); c.stroke();
  limb(nx, ny + 1.5, p.shL, p.elL, A); const hand = limb(nx, ny + 1.5, p.shR, p.elR, A);
  c.beginPath(); c.arc(nx + Math.sin(p.lean) * R, ny - R, R, 0, Math.PI * 2); c.stroke();
  if (f.sword != null) {
    const [x, y] = hand, dx = Math.sin(f.sword), dy = -Math.cos(f.sword);
    c.beginPath();
    c.moveTo(x - dx * 2, y - dy * 2);
    c.lineTo(x + dx * 16, y + dy * 16);
    c.moveTo(x - dy * 3, y + dx * 3);
    c.lineTo(x + dy * 3, y - dx * 3);
    c.stroke();
  }
  c.restore();
}

function* sleep(ms: number): Script {
  let elapsed = 0;
  while (elapsed < ms) elapsed += (yield) * 1000;
}

function* animate(seconds: number, update: (progress: number) => void): Script {
  let elapsed = 0;
  while (elapsed < seconds) {
    update(Math.min(1, (elapsed += yield) / seconds));
  }
}

function* walk(w: World, f: Fig, target: number, speed: number, run = false): Script {
  let phase = 0;
  f.face = target >= f.x ? 1 : -1;
  for (;;) {
    const dt = yield;
    const margin = edge(w);
    const distance = clamp(target, margin, w.w - margin) - f.x;
    if (Math.abs(distance) <= 0.5) break;
    if (f.ground && dt > 0) f.vx = clamp(distance / dt, -speed, speed);
    phase += dt * (run ? 18 : 11);
    f.pose = f.ground ? walkPose(phase, run) : tuck;
  }
  f.vx = 0;
  f.pose = pose();
}

function* jump(f: Fig, vx: number, vy: number, spin = 0): Script {
  f.pose = pose({ crouch: 1, kneeL: 1.2, kneeR: 1.2, hipL: 0.6, hipR: 0.6 });
  yield* sleep(90);
  f.vx = vx;
  f.vy = vy;
  f.ground = false;
  f.y -= 1;
  const airtime = (-2 * vy) / G;
  let elapsed = 0;
  do {
    elapsed += yield;
    f.pose = spin ? tuck : pose({ shL: 2.4, shR: -2.4, hipL: 0.5, hipR: -0.4, kneeL: 0.6, kneeR: 0.2 });
    f.rot = spin * Math.PI * 2 * Math.min(1, elapsed / airtime);
  } while (!f.ground);
  f.rot = 0;
  f.vx = 0;
  f.pose = pose({ crouch: 0.7, kneeL: 0.9, kneeR: 0.9, hipL: 0.5, hipR: 0.5 });
  yield* sleep(80);
  f.pose = pose();
}

function* rope(w: World, f: Fig, x: number, y: number): Script {
  f.held = true;
  f.rope = true;
  f.x = clamp(x, edge(w), w.w - edge(w));
  f.y = -6;
  yield* animate(clamp(y / 380, 0.25, 0.84), (k) => {
    f.y = mix(-6, y, k);
    f.pose = pose({ shL: 3, shR: -3, elL: 0.2, elR: -0.2, hipL: 0.5, hipR: 0.3,
      kneeL: 0.9, kneeR: 0.7, lean: Math.sin(w.t * 12) * 0.16 });
  });
  f.rope = false;
  f.held = false;
  f.pose = pose({ crouch: 0.8, kneeL: 1, kneeR: 1, hipL: 0.5, hipR: 0.5 });
  yield* sleep(120);
  f.pose = pose();
}

const homeX = (w: World, k = 0.5) => mix(w.home.x1, w.home.x2, k);

function* rappel(w: World): Script {
  const f = fig(0, 0);
  w.figs.push(f);
  yield* rope(w, f, homeX(w, 0.15), w.home.y);
  for (;;) {
    yield* walk(w, f, homeX(w, 0.9), 108, true);
    f.face = -1;
    const start = f.x, end = Math.max(homeX(w, 0.1), start - 31);
    yield* animate(0.46, (k) => {
      f.x = mix(start, end, k);
      f.rot = -k * Math.PI * 2;
      f.pose = tuck;
    });
    f.rot = 0;
    yield* walk(w, f, homeX(w, 0.1), 96, true);
    f.face = 1;
    f.pose = pose({ shR: -2.6, elR: -1.8 });
    yield* sleep(300);
  }
}

function* juggle(w: World): Script {
  const f = fig(0, 0);
  w.figs.push(f);
  yield* rope(w, f, homeX(w), w.home.y);
  const balls: Ball[] = Array.from({ length: 3 }, () => ({
    x: f.x, y: f.y - 20, vx: 0, vy: 0, r: 2.9, free: false,
  }));
  w.balls.push(...balls);
  let t = 0;
  for (;;) {
    t += yield;
    balls.forEach((b, i) => {
      const turn = t * 1.65 + i * 2 / 3;
      const phase = turn % 1, side = Math.floor(turn) % 2 ? 1 : -1;
      b.x = f.x + side * mix(12, -12, phase);
      b.y = f.y - 21 - 31 * Math.sin(Math.PI * phase);
    });
    const beat = Math.sin(t * 5.2);
    f.pose = pose({ shL: 0.9, shR: -0.9, elL: -1.3 - beat * 0.65, elR: 1.3 - beat * 0.65 });
  }
}

function* moonwalk(w: World): Script {
  const f = onFloor(w, w.w - edge(w));
  w.figs.push(f);
  f.held = true;
  for (let dir = -1; ; dir *= -1) {
    f.face = -dir;
    const edgeX = dir === -1 ? w.w : 0, farX = w.w - edgeX;
    for (const [from, to] of [[edgeX, w.w / 2], [w.w / 2, farX]]) {
      yield* animate(1.12, (k) => {
        const stride = Math.sin(k * Math.PI * 6);
        f.x = mix(from, to, k);
        f.y = w.floor;
        f.pose = pose({ hipL: stride * 0.45, hipR: -stride * 0.45,
          kneeL: Math.max(0, stride), kneeR: Math.max(0, -stride),
          shL: 0.9, elL: -0.6, shR: -0.65, lean: 0.12 });
      });
      if (to !== w.w / 2) continue;
      yield* animate(0.48, (k) => {
        f.rot = dir * k * Math.PI * 2;
        f.pose = pose({ shL: 2.7, shR: -1.15, hipR: -0.32 });
      });
      f.rot = 0;
    }
    yield* sleep(80);
  }
}

function* backflips(w: World): Script {
  const f = fig(0, 0);
  w.figs.push(f);
  yield* rope(w, f, homeX(w), w.home.y);
  for (;;) {
    const speed = Math.sqrt(2 * G * clamp(f.y - 41, 22, 53));
    yield* jump(f, 0, -speed, -1);
    f.pose = armsUp;
    yield* sleep(280);
  }
}

function* bike(w: World): Script {
  const f = fig(0, 0);
  f.bike = 0;
  w.figs.push(f);
  const road = w.plats.reduce((best, p) =>
    p.y >= 45 && p.x2 - p.x1 > best.x2 - best.x1 ? p : best, w.home);
  // On a ledge that meets the right wall, ride away from the wall.
  f.face = road.x2 >= w.w - edge(w) - 1 ? -1 : 1;
  yield* rope(w, f, mix(road.x1, road.x2, f.face === 1 ? 0.15 : 0.85), road.y);
  for (;;) {
    const dt = yield;
    f.vx = f.face * 84;
    f.bike += dt * 13;
    const pedal = Math.sin(f.bike) * 0.28;
    f.pose = pose({ hipL: 0.85 + pedal, hipR: 0.85 - pedal, kneeL: 1.08 - pedal,
      kneeR: 1.08 + pedal, shL: 0.94, shR: 0.94, elL: -0.12, elR: 0.08,
      lean: 0.46, crouch: 0.8 });
    f.rot = f.ground ? 0 : f.rot + dt * f.face * 4.6;
    if (f.ground && (f.x >= w.w - edge(w) && f.face === 1 || f.x <= edge(w) && f.face === -1)) {
      f.face *= -1;
    }
  }
}

function* basketball(w: World): Script {
  const f = fig(0, 0);
  w.figs.push(f);
  yield* rope(w, f, homeX(w, 0.3), w.home.y);
  const b: Ball = { x: f.x, y: f.y - 22, vx: 0, vy: 0, r: 3.6, free: false, color: '#f5a142' };
  w.balls.push(b);
  let hoop: Point = { x: 0, y: 0 }, fallback = false, hit = false;
  w.draw.push((c) => {
    c.save();
    c.translate(hoop.x, hoop.y);
    c.beginPath();
    c.ellipse(0, 0, 10, 3.5, 0, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha *= 0.62;
    c.beginPath();
    c.moveTo(-9, 1); c.lineTo(-5, 8); c.lineTo(5, 8); c.lineTo(9, 1);
    c.moveTo(-4, 3); c.lineTo(-2, 8); c.moveTo(4, 3); c.lineTo(2, 8);
    c.stroke();
    if (fallback) {
      c.font = '700 13px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.fillText('O', 0, -3);
    }
    c.restore();
    if (hit) {
      c.beginPath();
      c.moveTo(hoop.x - 15, hoop.y + 2); c.lineTo(hoop.x - 21, hoop.y + 4);
      c.moveTo(hoop.x + 15, hoop.y + 2); c.lineTo(hoop.x + 21, hoop.y + 4);
      c.stroke();
    }
  });
  for (;;) {
    const letter = w.lettersO.find(({ x, y }) =>
      x > 22 && x < w.w - 22 && Math.abs(x - f.x) >= 32 && y > 35 && f.y - y >= 36 && f.y - y <= 105);
    fallback = !letter;
    hoop = letter ? { x: letter.x, y: letter.y + 7 } :
      { x: clamp(f.x + 100, 24, w.w - 24), y: Math.max(35, f.y - 55) };
    f.face = hoop.x >= f.x ? 1 : -1;
    b.free = false;
    yield* animate(0.7, (k) => {
      const bounce = Math.abs(Math.cos(k * Math.PI * 2));
      b.x = f.x + f.face * 14;
      b.y = f.y - 5 - bounce * 16;
      f.pose = pose({ shR: 0.9, elR: 0.15 - bounce * 1.3, lean: 0.17 });
    });
    const x0 = f.x + f.face * 8, y0 = f.y - 36;
    f.pose = armsUp;
    yield* animate(0.65, (k) => {
      b.x = mix(x0, hoop.x, k);
      b.y = mix(y0, hoop.y, k) - 4 * k * (1 - k) * Math.min(48, hoop.y - 10);
    });
    hit = true;
    b.vx = 0;
    b.vy = 95;
    b.free = true;
    yield* sleep(170);
    hit = false;
    yield* sleep(380);
  }
}

function* parkour(w: World): Script {
  const f = onFloor(w, w.w - 74);
  w.figs.push(f);
  for (let dir = 1; ; dir *= -1) {
    const wall = dir > 0 ? w.w - edge(w) : edge(w);
    yield* walk(w, f, wall - dir * 31, 185, true);
    const from = { x: f.x, y: f.y };
    f.held = true;
    f.pose = pose({ shL: 2.1, shR: 1.8, hipL: 1.35, kneeL: 1.4, hipR: -0.6 });
    yield* animate(0.24, (k) => {
      f.x = mix(from.x, wall, k);
      f.y = from.y - 47 * k;
    });
    yield* sleep(55);
    f.face = -dir;
    f.held = false;
    f.vx = -dir * 175;
    f.vy = -155;
    yield* animate(0.52, (k) => {
      f.rot = -dir * k * Math.PI * 2;
      f.pose = tuck;
    });
    while (!f.ground) yield;
    f.rot = 0;
    f.vx = 0;
    f.pose = pose();
  }
}

function* tag(w: World): Script {
  const a = onFloor(w, Math.max(edge(w), w.w * 0.37 - 46));
  const b = onFloor(w, Math.min(w.w - edge(w), a.x + 46), 1);
  w.figs.push(a, b);
  let dir = 1, phase = 0;
  for (;;) {
    const dt = yield;
    phase += dt * 18;
    const lead = Math.abs(b.x - a.x);
    if (b.x >= w.w - edge(w) && dir === 1 || b.x <= edge(w) && dir === -1) dir *= -1;
    b.face = dir;
    if (b.ground) {
      b.vx = dir * 102;
      b.pose = walkPose(phase + 1, true);
    }
    a.face = Math.sign(b.x - a.x) || dir;
    a.vx = a.face * (lead < 19 ? 70 : 148);
    a.pose = pose({ ...walkPose(phase, true), shR: 1.55, elR: 0.1, lean: 0.35 });
    if (lead < 22 && b.ground) {
      b.vy = -235;
      b.y -= 1;
      b.ground = false;
      b.vx = dir * 140;
      b.pose = tuck;
    }
  }
}

function* swords(w: World): Script {
  const a = onFloor(w, w.w / 2 - 27), b = onFloor(w, w.w / 2 + 27, 1);
  w.figs.push(a, b);
  b.face = -1;
  let t = 0;
  w.draw.push((c) => {
    if (Math.abs(Math.sin(t * 4)) < 0.97) return;
    const x = (a.x + b.x) / 2, y = Math.min(a.y, b.y) - 27;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 4, dx = Math.cos(angle) * 5, dy = Math.sin(angle) * 5;
      c.moveTo(x - dx, y - dy);
      c.lineTo(x + dx, y + dy);
    }
    c.stroke();
  });
  for (;;) {
    t += yield;
    const beat = Math.sin(t * 4), centre = w.w / 2 + Math.sin(t * 1.6) * Math.min(27, w.w / 8);
    a.x = centre - 27 + beat * 11;
    b.x = centre + 27 + beat * 11;
    for (const f of [a, b]) {
      const lunge = Math.max(0, beat * f.face);
      f.pose = pose({ hipL: 0.65 + lunge * 0.5, hipR: -0.65, kneeL: 0.48,
        shR: 1.3 + lunge * 0.42, elR: -0.2, shL: -0.9, elL: 0.6, lean: 0.1 + lunge * 0.3 });
      f.sword = 0.52 + lunge * 0.93;
    }
  }
}

function* judo(w: World): Script {
  const a = onFloor(w, w.w / 2 - 25), b = onFloor(w, w.w / 2 + 25, 1);
  w.figs.push(a, b);
  const bow = pose({ lean: 1, shL: 0.3, shR: 0.3 });
  for (let dir = 1; ; dir *= -1) {
    a.face = dir;
    b.face = -dir;
    a.pose = b.pose = bow;
    yield* sleep(350);
    a.pose = b.pose = pose();
    const centre = w.w / 2;
    const startX = b.x;
    yield* walk(w, a, centre - dir * 4, 78);
    yield* animate(0.24, (k) => {
      b.x = mix(startX, centre + dir * 8, k);
      b.pose = walkPose(k * 4);
    });
    a.pose = b.pose = pose({ shL: 1.4, shR: 1.4, elL: -0.3, elR: 0.3, crouch: 0.4 });
    yield* sleep(140);
    b.held = true;
    yield* animate(0.54, (k) => {
      b.x = centre + dir * mix(8, -27, k);
      b.y = w.floor - 27 * Math.sin(k * Math.PI);
      b.rot = dir * k * (Math.PI * 1.5);
      b.pose = tuck;
      a.pose = pose({ lean: mix(-0.5, 0.6, k), shL: mix(2.3, -0.7, k),
        shR: mix(2.3, -0.7, k), crouch: 0.45 });
    });
    b.y = w.floor - 6;
    b.pose = pose({ shL: 2.3, shR: -2.1, hipL: 0.6, hipR: -0.3 });
    yield* sleep(340);
    yield* animate(0.38, (k) => {
      b.rot = -dir * (1 - k) * Math.PI / 2;
      b.y = mix(w.floor - 6, w.floor, k);
      b.x = centre - dir * mix(27, 25, k);
      a.x = centre + dir * mix(-4, 25, k);
      a.pose = walkPose(k * 4);
    });
    b.held = false;
    a.pose = b.pose = pose();
  }
}

const ROUTINES: Record<string, (w: World) => Script> = {
  rappel, juggle, moonwalk, backflips, bike, basketball, parkour, tag, swords, judo,
};

const EXIT_MS = 580;
type Exit = (progress: number) => void;

function exitFor(w: World, f: Fig, kind: number): Exit {
  const { x, y, rot } = f;
  const dir = x < w.w / 2 ? -1 : 1;
  f.face = dir;
  f.rope = false;
  if (kind === 0) {
    return (k) => {
      f.x = x + dir * k * 38;
      f.y = mix(y, -35, k * (2 - k));
      f.pose = armsUp;
    };
  }
  if (kind === 1) {
    return (k) => {
      f.y = mix(y, w.h + 44, k * k);
      f.rot = rot + dir * k * Math.PI * 2;
      f.pose = tuck;
    };
  }
  return (k) => {
    f.x = mix(x, dir < 0 ? -36 : w.w + 36, k * (2 - k));
    f.rot = 0;
    f.pose = walkPose(k * 24, true);
  };
}

export type Stick = { stop: () => void; leave: () => void };

export function startStick(body: HTMLElement, only?: string): Stick | null {
  const host = body.parentElement;
  if (!host) return null;
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  if (!c) return null;

  const names = Object.keys(ROUTINES);
  const name = only && names.includes(only) ? only : names[Math.floor(Math.random() * names.length)];
  canvas.className = 'stick-stage';
  canvas.dataset.testid = 'stick-stage';
  canvas.dataset.routine = name;
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const w: World = {
    w: 0, h: 0, plats: [], floor: 0, home: { x1: 0, x2: 0, y: 0 },
    lettersO: [], figs: [], balls: [], draw: [], t: 0,
  };
  let ink = '', accent = '', raf = 0, last = 0, measured = 0;
  let dead = false, exitTimer: number | undefined;
  let exit: { at: number; moves: Exit[] } | null = null;

  const measure = () => {
    if (exit) return;
    const box = body.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    w.w = box.width;
    w.h = box.height;
    canvas.style.left = `${body.offsetLeft}px`;
    canvas.style.top = `${body.offsetTop}px`;
    canvas.style.width = `${box.width}px`;
    canvas.style.height = `${box.height}px`;
    const width = Math.round(box.width * dpr), height = Math.round(box.height * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const words = readWords(body, box);
    const floor = w.floor;
    w.floor = box.height - 7;
    for (const f of w.figs) {
      if (f.floor && Math.abs(f.y - floor) < 1) f.y = w.floor;
    }
    w.plats = words.ledges;
    w.lettersO = words.lettersO;
    const home = words.thinking ?? [...w.plats].reverse().find((p) =>
      p.y >= 45 && p.x2 - p.x1 >= 14);
    w.home = home ?? { x1: 0, x2: box.width, y: w.floor };
    if (!home) w.plats.push(w.home);
    const style = getComputedStyle(body);
    ink = style.color;
    accent = style.getPropertyValue('--accent').trim() || ink;
    measured = performance.now();
  };

  let script = ROUTINES[name](w);
  const frame = (now: number) => {
    if (dead) return;
    const progress = exit ? (now - exit.at) / EXIT_MS : 0;
    if (progress >= 1) return stop();
    const dt = clamp((now - (last || now)) / 1000, 0, 0.04);
    last = now;
    w.t += dt;
    if (exit) {
      for (const move of exit.moves) move(progress);
    } else {
      if (now - measured > 1000) measure();
      if (w.w >= 40 && w.h >= 42) {
        if (w.figs.some((f) => f.y > w.h + 14)) {
          script.return(undefined);
          w.figs.length = w.balls.length = w.draw.length = 0;
          script = ROUTINES[name](w);
        }
        script.next(dt);
        step(w, dt);
      }
    }

    c.clearRect(0, 0, w.w, w.h);
    c.strokeStyle = ink;
    c.fillStyle = accent;
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.globalAlpha = 0.94 * (1 - progress ** 4);
    if (!exit) {
      for (const draw of w.draw) draw(c);
      for (const ball of w.balls) {
        c.fillStyle = ball.color ?? accent;
        c.beginPath();
        c.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (const f of w.figs) drawFig(c, f, f.hue ? accent : ink);
    raf = requestAnimationFrame(frame);
  };

  const observer = new ResizeObserver(measure);
  const stop = () => {
    dead = true;
    clearTimeout(exitTimer);
    cancelAnimationFrame(raf);
    observer.disconnect();
    body.removeEventListener('scroll', measure);
    script.return(undefined);
    canvas.remove();
  };
  const leave = () => {
    if (exit || dead) return;
    if (!w.figs.length) return stop();
    const first = Math.floor(Math.random() * 3);
    exit = { at: performance.now(), moves: w.figs.map((f, i) => exitFor(w, f, (first + i) % 3)) };
    exitTimer = window.setTimeout(stop, EXIT_MS);
  };

  measure();
  observer.observe(body);
  body.addEventListener('scroll', measure, { passive: true });
  raf = requestAnimationFrame(frame);
  return { stop, leave };
}
