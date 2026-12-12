import { muses, variantFor } from './muses';
import { paintSample, slackSample, walkSample, walkYaw } from './muse-samples';
import { armToward, drawMuse, jumpPose, jumpPoseAt, neutralPose, rig, rotationPivot, type Pose } from './muse-rig';
import { acts, durations, drawPeek, drawSlackExit, previewVariants, type ActFrame } from './stick-acts';
import { wordActs } from './word-acts';
import { pickRappel, rappelClips, rappelFrame } from './rappel';
import { peekRows, roomFor, type TextRow } from './stick-layout';

type Point = { x: number; y: number };
type Plat = { x1: number; x2: number; y: number };
const MARKS = ['O', 'i', 'U', 'T', 'l', 'H', 'L', 'A', 'o', 'N', 'M', '.', ','] as const;
type Letters = Record<typeof MARKS[number], Point[]>;
type Words = { ledges: Plat[]; letters: Letters; rows: TextRow[]; thinking?: Plat };
type Fig = { muse?: string; bounds?: {left:number;top:number;width:number;height:number}; x: number; y: number; vx: number; vy: number; face: number; rot: number; pose: Pose; held: boolean; ground: boolean; hue: number; floor: boolean; rope?: boolean; ropeX?: number; sword?: number; bike?: number; rolling?: boolean; exitFloor?: number; scale?: number; color?: string };
type Prop = Point & { vx: number; vy: number; r: number; free: boolean; color?: string;
  kind?: 'barrel' | 'shell' | 'coin' | 'saw' | 'sword' | 'bowling' };
type World = { w: number; h: number; plats: Plat[]; floor: number; home: Plat; letters: Letters; figs: Fig[]; balls: Prop[]; draw: ((c: CanvasRenderingContext2D) => void)[]; t: number };
type Script = Generator<void, void, number>;

const G = 900, P0 = neutralPose;
const pose = (p: Partial<Pose> = {}): Pose => ({ ...P0, ...p });
const fig = (x: number, y: number, hue = 0): Fig => ({
  x, y, vx: 0, vy: 0, face: 1, rot: 0, pose: pose(), held: false, ground: false, hue, floor: false,
});
const onFloor = (w: World, x: number, hue = 0): Fig => ({
  ...fig(x, w.floor, hue), floor: true, ground: true,
});
const walkPose = (phase: number, run = false): Pose => {
  const range = run ? .9 : .55, stride = Math.sin(phase), lift = Math.cos(phase);
  return pose({ hipL: stride * range, hipR: -stride * range,
    kneeL: Math.max(0, lift) * range * 1.1, kneeR: Math.max(0, -lift) * range * 1.1,
    shL: -stride * range * .9, shR: stride * range * .9, elL: run ? 1 : .3, elR: run ? 1 : .3,
    gait:run ? 'run' : 'walk', lean: run ? .25 : .08, thoracic: (run ? .13 : .05) - stride * .045,
    cervical: (run ? -.18 : -.06) + stride * .035, planted: true });
};
const tuck = pose({ hipL: 1.5, hipR: 1.3, kneeL: 2, kneeR: 2, shL: 1, shR: 0.9, elL: -1.2, elR: -1.2, crouch: 0.2 });
const armsUp = pose({ shL: 2.9, shR: -2.9, elL: 0.1, elR: -0.1 });
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const edge = (w: World) => Math.min(20, w.w / 2);
const emptyLetters = (): Letters => ({ O: [], i: [], U: [], T: [], l: [], H: [], L: [], A: [], o: [], N: [], M: [], '.': [], ',': [] });
const prop = (f: Point, r: number, kind?: Prop['kind'], color?: string): Prop => ({
  x: f.x, y: f.y, vx: 0, vy: 0, r, free: false, kind, color,
});

function readWords(body: HTMLElement, box: DOMRect): Words {
  const words: Plat[] = [], letters = emptyLetters();
  const rows = new Map<number, TextRow>();
  const addLetter = (mark: typeof MARKS[number], rect: DOMRect) => {
    const x = rect.left - box.left + rect.width / 2, y = rect.top - box.top + rect.height / 2;
    if (x >= 0 && x <= box.width && y >= 0 && y <= box.height) letters[mark].push({ x, y });
  };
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
          const y = rect.top - box.top;
          const x1 = Math.max(0, rect.left - box.left), x2 = Math.min(box.width, rect.right - box.left);
          if (y < 0 || y > box.height || x2 - x1 < 3 || rect.height < 6) continue;
          words.push({ x1, x2, y });
          const top = rect.top - box.top, bottom = rect.bottom - box.top;
          if (top < 0 || bottom > box.height) continue;
          const key = Math.round(top);
          const row = rows.get(key);
          if (row) {
            row.left = Math.min(row.left, x1);
            row.right = Math.max(row.right, x2);
            row.bottom = Math.max(row.bottom, bottom);
          } else rows.set(key, {left:x1, right:x2, top, bottom});
        }
        for (const mark of MARKS) {
          const index = match[0].indexOf(mark);
          if (index < 0) continue;
          range.setStart(node, match.index + index);
          range.setEnd(node, match.index + index + 1);
          addLetter(mark, range.getBoundingClientRect());
        }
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
    const x1 = Math.max(0, rect.left - box.left), y = rect.top - box.top;
    if (y >= 0 && y < box.height) {
      const x2 = Math.min(box.width, rect.left - box.left + word.offsetWidth * scale);
      if (x2 > x1) {
        const platform = { x1, x2, y };
        words.push(platform);
        if (y >= 45 && x2 > Math.min(20, box.width / 2)) {
          thinking = platform;
          for (const letter of Array.from(word.children)) {
            if (letter.textContent === 'i') addLetter('i', letter.getBoundingClientRect());
          }
        }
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
  return { ledges, letters, thinking, rows: [...rows.values()].sort((a, b) => a.top - b.top) };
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
    if (b.vy > 0) {
      const top = under(w, b.x, y0, b.y + b.r, true);
      if (top != null) {
        b.y = top - b.r;
        if (b.kind === 'barrel') {
          b.vy = 0;
        } else {
          b.vy *= -0.62;
          b.vx *= 0.86;
          if (Math.abs(b.vy) < 40) b.vy = 0;
        }
      }
    }
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.7; } if (b.x > w.w - b.r) { b.x = w.w - b.r; b.vx = -Math.abs(b.vx) * 0.7; }
  }
}

// ---- drawing one figure from its pose ----
function drawFig(c: CanvasRenderingContext2D, f: Fig, ink: string, muse: string, heldProp?: (grip: Point) => void) {
  const grounded = f.ground && !f.held && !f.rot && f.bike == null;
  const scale = f.scale ?? 1.16;
  const stageTransform = heldProp && c.getTransform();
  const p = f.pose.gait && !f.rot ? {...f.pose, distance:f.x*(f.face || 1)/scale} :
    grounded ? {...f.pose, planted:true} : f.pose;
  const pivot = rotationPivot(p);
  const groundY = f.rolling ? c.getTransform().transformPoint(f).y : 0;
  const front = f.face === 0;
  c.save();
  c.translate(f.x, f.y - pivot);
  c.rotate(f.rot);
  c.translate(0, pivot);
  c.scale(f.face || 1, 1);
  c.scale(f.scale ?? 1.16, f.scale ?? 1.16);
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 2.1; c.lineCap = 'round'; c.lineJoin = 'round';
  const supportingMuse = muse === 'monster' ? 'block' : 'monster';
  const actorMuse = f.muse ?? (f.hue ? supportingMuse : muse);
  const geometry = rig(p,front);
  const transform = c.getTransform();
  if (f.rolling) {
    const solids = [[geometry.crown,5.6], ...geometry.legs.map(a=>[a.end,2.6]),
      ...geometry.arms.map(a=>[a.end,1.9]),[geometry.hip,1.4]] as [Point,number][];
    const bottom = Math.max(...solids.map(([pt,r])=>transform.transformPoint(pt).y+r*scale*(window.devicePixelRatio||1)));
    transform.f += groundY-bottom;
    c.setTransform(transform);
  }
  const dpr = window.devicePixelRatio || 1;
  const bounds = f.bounds ?? {left:0,top:0,width:c.canvas.width/dpr,height:c.canvas.height/dpr};
  const inside = (x: number,y: number,pad: number) => {
    const point = transform.transformPoint({x,y});
    const margin = pad*scale;
    return point.x/dpr-margin >= bounds.left && point.x/dpr+margin <= bounds.left+bounds.width &&
      point.y/dpr-margin >= bounds.top && point.y/dpr+margin <= bounds.top+bounds.height;
  };
  const {crown, arms, legs} = geometry;
  const headPad = actorMuse === 'wizard' ? 10 : actorMuse === 'ninja' ? 8 : 7;
  const headShown = inside(crown.x,crown.y,headPad);
  const bodyShown = p.headOnly || [
    ...arms.flatMap((a,i) => [[a.joint,1.45],[a.end,(i?p.handR:p.handL) ? 5.2 : p.gloves ? 3 : 2]] as const),
    ...legs.flatMap(l => [[l.joint,1.45],[l.end,3.8]] as const),
  ].every(([pt,pad]) => inside(pt.x,pt.y,pad));
  if (!headShown || !bodyShown || (!p.headOnly && scale < .43)) { c.restore(); return; }
  if (heldProp && stageTransform) {
    const grip = transform.transformPoint(arms[1].end);
    c.save();
    c.setTransform(stageTransform);
    heldProp(stageTransform.inverse().transformPoint(grip));
    c.restore();
  }
  if (f.rope) {
    const grip = transform.transformPoint(arms[1].end);
    c.save();
    c.setTransform(dpr,0,0,dpr,0,0);
    c.strokeStyle = ink;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(f.ropeX ?? f.x, f.bounds?.top ?? 0);
    c.lineTo(grip.x/dpr,grip.y/dpr);
    c.stroke();
    c.restore();
  }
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
    for (const {end} of legs) { c.moveTo(0,-5); c.lineTo(end.x,end.y); }
    c.stroke();
  }
  const {x, y} = drawMuse(c, p, front, actorMuse, geometry);
  if (f.sword != null) {
    const dx = Math.sin(f.sword), dy = -Math.cos(f.sword);
    c.strokeStyle = ink;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(x - dx * 2, y - dy * 2);
    c.lineTo(x + dx * 16, y + dy * 16);
    c.moveTo(x - dy * 3, y + dx * 3);
    c.lineTo(x + dy * 3, y - dx * 3);
    c.stroke();
  }
  c.restore();
}

function drawProp(c: CanvasRenderingContext2D, p: Prop, accent: string, time: number) {
  const { x, y, r, kind } = p;
  c.save();
  c.translate(x, y);
  c.fillStyle = c.strokeStyle = p.color ?? accent;
  c.lineWidth = 1.4;
  if (kind === 'barrel') c.rotate(x / r);
  if (kind === 'sword' || kind === 'saw') c.rotate(time * 9 + (kind === 'saw' ? 1 : 0));
  c.beginPath();
  switch (kind) {
    case 'barrel':
      c.roundRect(-r, -r + 1, r * 2, r * 2 - 2, 3);
      c.fill();
      c.strokeStyle = '#603d2b';
      c.beginPath();
      for (const band of [-4, 0, 4]) {
        c.moveTo(-r + 1, band);
        c.lineTo(r - 1, band);
      }
      c.stroke();
      break;
    case 'shell':
      c.arc(0, 1, r, Math.PI, 0);
      c.closePath();
      c.fill();
      c.beginPath();
      c.ellipse(0, 1, 3, r - 1, 0, Math.PI, 0);
      c.strokeStyle = '#294c34';
      c.stroke();
      c.fillRect(-r + 1, 3, 4, 2);
      c.fillRect(r - 4, 3, 3, 2);
      break;
    case 'coin':
      c.ellipse(0, 0, 2 + 2 * Math.abs(Math.sin(time * 13)), r, 0, 0, Math.PI * 2);
      c.stroke();
      c.fillRect(-0.6, -2.5, 1.2, 5);
      break;
    case 'saw':
      c.roundRect(-9, -3, 13, 6, 2);
      c.fill();
      c.fillRect(4, -4, 5, 8);
      c.strokeStyle = '#664162';
      c.beginPath();
      for (let tooth = -7; tooth <= 3; tooth += 3) {
        c.moveTo(tooth, -3);
        c.lineTo(tooth + 1, 3);
      }
      c.stroke();
      break;
    case 'sword':
      c.moveTo(0, -10);
      c.lineTo(2, -6);
      c.lineTo(0, 5);
      c.lineTo(-2, -6);
      c.fill();
      c.fillRect(-4, 3, 8, 1.5);
      c.fillRect(-0.8, 4, 1.6, 4);
      break;
    case 'bowling':
      c.fillStyle = '#f7a340';
      c.moveTo(-5, -1);
      c.quadraticCurveTo(-9, -7, -4, -12);
      c.lineTo(-3, -7);
      c.quadraticCurveTo(0, -9, 1, -15);
      c.quadraticCurveTo(7, -7, 5, 0);
      c.fill();
      c.fillStyle = p.color ?? accent;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#571b29';
      for (const [dx, dy] of [[-1.5, -1.5], [1.5, -1], [0, 1.4]]) {
        c.beginPath();
        c.arc(dx, dy, 0.9, 0, Math.PI * 2);
        c.fill();
      }
      break;
    default:
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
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

function* walk(w: World, f: Fig, target: number, speed: number, run = false, gait?: Pose['gait']): Script {
  let phase = 0;
  f.face = target >= f.x ? 1 : -1;
  for (;;) {
    const dt = yield;
    const margin = edge(w);
    const distance = clamp(target, margin, w.w - margin) - f.x;
    if (Math.abs(distance) <= 0.5) break;
    if (f.ground && dt > 0) f.vx = clamp(distance / dt, -speed, speed);
    phase += dt * (run ? 18 : 11);
    f.pose = f.ground ? walkPose(phase, run) : jumpPose('air', .75);
    if (f.ground && gait) f.pose.gait = gait;
  }
  f.vx = 0;
  f.pose = pose();
}

function* jump(f: Fig, vx: number, vy: number, spin = 0): Script {
  yield* animate(8 / 60, k => { f.pose = jumpPose('wind', k); });
  yield* animate(4 / 60, k => { f.pose = jumpPose('push', k); });
  f.vx = vx;
  f.vy = vy;
  f.ground = false;
  f.y -= 1;
  const airtime = (-2 * vy) / G;
  let elapsed = 0;
  do {
    elapsed += yield;
    const progress = Math.min(1, elapsed / airtime);
    f.pose = spin ? tuck : jumpPose('air', progress);
    f.rot = spin * Math.PI * 2 * progress;
  } while (!f.ground);
  f.rot = 0;
  f.vx = 0;
  yield* animate(.1, k => { f.pose = jumpPose('land', k); });
  f.pose = pose();
}

function* rope(w: World, f: Fig, x: number, y: number): Script {
  f.held = true;
  f.rope = true;
  const target = clamp(x,edge(w),w.w-edge(w));
  const clear = (at: number) => w.plats.every(p => p.y>=y || at+16<p.x1 || at-16>p.x2);
  const entry = [target,w.w-edge(w),edge(w)].find(clear) ?? target;
  f.x = entry;
  f.y = -6;
  yield* animate(clamp(y / 380, 0.25, 0.84), (k) => {
    f.y = mix(-6, y, k);
    const land = clamp((k-.87)/.13,0,1);
    f.x = mix(entry,target,land*land*(3-2*land));
    f.pose = pose({ shL: 2.79, shR: 2.49, elL: 0.3, elR: 0.14, hipL: 0.5, hipR: 0.3,
      kneeL: 0.9, kneeR: 0.7, lean: Math.sin(w.t * 12) * 0.16 });
  });
  f.rope = false;
  f.held = false;
  f.ground = true;
  yield* animate(.16, k => { f.pose = jumpPose('land', k); });
  f.pose = pose({ planted: true });
  yield* sleep(80);
  f.pose = pose();
}

const homeX = (w: World, k = 0.5) => mix(w.home.x1, w.home.x2, k);
const rappelLip = 3;
const rappelRampStart = 23;
const rappelDrop = (runout: number, x: number) =>
  Math.max(0,x-rappelRampStart)*Math.min(.55,24/(runout-rappelRampStart));

function rappelLedge(w: World) {
  // The entry and hoist need a clear gutter from the top. The run and tumble
  // need a clear band on both sides of the ledge.
  return [...w.plats].reverse().find(ledge => {
    const {x1, x2, y} = ledge;
    return x2-x1 >= 100 && w.w-x2 >= 44 && y >= 105 && w.h-y >= 43 &&
      w.plats.every(p => p === ledge ||
        (p.x2 < x2+4 || p.x1 > x2+43) &&
        (p.x2 < x2-96 || p.x1 > x2+43 || p.y < y-108 || p.y > y+32) &&
        (p.x2 < x2+43 || p.y < y-65 || p.y > y+32));
  });
}

// On scroll, use the shared wire before the ledge moves out of reach.
// On reply, use the shared wire exit.
function* rappel(w: World, ledge: Plat, variant: number): Script {
  const {x2} = ledge;
  const y = ledge.y-rappelLip;
  const top = -y-56, runout = w.w-x2;
  const f = fig(x2+23, -56);
  f.held = true;
  f.ropeX = x2+23;
  w.figs.push(f);
  const entrance = rappelClips[0][Math.floor(variant/9)].map((k,i) => i ? k : {...k,y:top});
  const ending = variant%3;
  const exit = rappelClips[2][ending].map((k,i,keys) => {
    if (i !== keys.length-1) return k;
    if (ending === 0) return {...k,y:top};
    const prev = keys[i-1], x = runout+24, distance = x-prev.x;
    return {...k,x,at:prev.at+distance/135,rot:ending === 1 ? prev.rot+distance*.08 : k.rot};
  });
  const clips = [entrance, rappelClips[1][Math.floor(variant/3)%3], exit];
  let elapsed = 0;
  for (const clip of clips) {
    const duration = clip[clip.length-1].at;
    while (elapsed < duration) {
      const at = rappelFrame(clip, elapsed);
      const drop = clip === exit && ending === 1 ? rappelDrop(runout,at.x) : 0;
      Object.assign(f, {...at, x:x2+at.x, y:y+at.y+drop});
      elapsed += yield;
    }
    elapsed -= duration;
  }
}

function* juggle(w: World): Script {
  const f = fig(0, 0);
  w.figs.push(f);
  const ledge = w.home;
  const left = clamp(ledge.x1 + 14, edge(w), w.w - edge(w));
  const right = clamp(ledge.x2 - 14, left, w.w - edge(w));
  const letter = w.letters.i.find(({ x, y }) => x >= left && x <= right && Math.abs(y - ledge.y) < 12);
  const trip = letter?.x ?? right;
  const start = trip - left < right - trip ? right : left;
  yield* rope(w, f, start, ledge.y);
  f.held = true;
  const colors = ['#ec9a3b', '#77bd78', '#ec727f', '#54b8d2'];
  const balls = colors.map((color) => prop(f, 3.2, undefined, color));
  const bigItems = [prop(f, 4, 'saw', '#e8a04a'), prop(f, 4, 'sword', '#83bfd9'),
    prop(f, 5.5, 'bowling', '#d94f48')];
  let t = 0;
  function* toss(items: Prop[], seconds: number, target = f.x): Script {
    w.balls.splice(0, w.balls.length, ...items);
    const from = f.x;
    yield* animate(seconds, (k) => {
      t = k * seconds;
      f.x = mix(from, target, k);
      const beat = Math.sin(t * 8);
      f.face = from === target ? 0 : (target > from ? 1 : -1);
      f.pose = pose({ ...(from === target ? P0 : walkPose(t * 12)),
        shL: .9, shR: -.9, elL: from === target ? -1.3-beat*.65 : .54-beat*.12,
        elR: from === target ? 1.3-beat*.65 : .54+beat*.12 });
      items.forEach((b, i) => {
        const turn = t * 1.35 + i * 2 / items.length;
        const phase = turn % 1, side = Math.floor(turn) % 2 ? 1 : -1;
        b.x = f.x + side * mix(items === bigItems ? 20 : 14, items === bigItems ? -20 : -14, phase);
        b.y = f.y - 22 - Math.min(46, f.y - 31) * Math.sin(Math.PI * phase);
      });
    });
  }
  function drop(items: Prop[]) {
    items.forEach((b, i) => {
      b.free = true;
      b.vx = (i - 1.5) * 59;
      b.vy = -42 + i * 65;
    });
  }
  yield* toss(balls.slice(0, 1), 0.75);
  yield* toss(balls.slice(0, 2), 0.85);
  w.balls.length = 0;
  const beforeGesture = f.face;
  f.face = 0;
  f.pose = pose({ shR: 1.75, elR: 1.13, handR: 'point', planted: true });
  yield* sleep(460);
  f.face = beforeGesture;
  yield* toss(balls.slice(0, 3), 0.85);
  yield* toss(balls, 1.1, trip);
  drop(balls);
  yield* animate(0.4, (k) => {
    f.rolling = true;
    f.rot = f.face * k * 1.5;
    f.pose = k < 0.6 ? armsUp : {...tuck,planted:true};
  });
  yield* animate(0.48, (k) => {
    f.rot = f.face * (1 - k) * 1.5;
    f.pose = pose({ lean: 0.25, shR: 0.8, elR: -Math.sin(k * 12) - 0.5 });
  });
  f.rolling = false;
  f.rot = 0;
  yield* toss(bigItems, 1.45);
  drop(bigItems);
  const dir = trip < (ledge.x1+ledge.x2)/2 ? 1 : -1;
  f.face = dir;
  yield* animate(0.48, (k) => {
    f.x = trip + dir * 32 * k;
    f.y = ledge.y - 15 * Math.sin(Math.PI * k);
    f.rot = dir * Math.PI * 2 * k;
    f.pose = tuck;
  });
  const from = { x: f.x, y: f.y };
  w.draw.push(c=>platform(c,dir<0 ? 0 : from.x-10,dir<0 ? from.x+10 : w.w,from.y));
  yield* animate(0.56, (k) => {
    f.x = mix(from.x, dir < 0 ? -30 : w.w + 30, k);
    f.y = from.y;
    f.pose = walkPose(k * 17, true);
  });
  w.figs.length = w.balls.length = 0;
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
        f.x = mix(from, to, k);
        f.y = w.floor;
        f.pose = pose({ shL: 0.9, elL: -0.6, shR: -0.65, lean: 0.12, planted:true,
          gait:'glide' });
      });
      if (to !== w.w / 2) continue;
      yield* animate(0.48, (k) => {
        f.face = k < .25 ? -dir : k > .75 ? dir : 0;
        f.pose = pose({shL:-.8,shR:.8,hipL:-.32,hipR:.32,planted:true});
      });
      f.face = -dir;
    }
    yield* sleep(80);
  }
}

function* backflips(w: World): Script {
  const f = fig(0, 0);
  w.figs.push(f);
  yield* rope(w, f, homeX(w), w.home.y);
  for (;;) {
    const ceiling = w.plats.filter(p=>f.x+19>p.x1 && f.x-19<p.x2 && p.y<f.y-3).slice(-1)[0];
    const rise = clamp(f.y-(ceiling?.y ?? 0)-60,18,53);
    const speed = Math.sqrt(2*G*rise);
    yield* jump(f, 0, -speed, -1);
    f.pose = armsUp;
    yield* sleep(280);
  }
}

function bikeRoad(w: World) {
  return w.plats.filter(p=>p.y>=50 && p.x2-p.x1>=72 &&
    !w.plats.some(above=>above.y<p.y && above.y>p.y-52 && above.x2>p.x1 && above.x1<p.x2))
    .sort((a,b)=>(b.x2-b.x1)-(a.x2-a.x1))[0];
}

function* bike(w: World): Script {
  const f = fig(0, 0);
  f.bike = 0;
  w.figs.push(f);
  const road = bikeRoad(w) ?? w.home;
  // On a ledge that meets the right wall, ride away from the wall.
  f.face = road.x2 >= w.w - edge(w) - 1 ? -1 : 1;
  yield* rope(w, f, mix(road.x1, road.x2, f.face === 1 ? 0.15 : 0.85), road.y);
  for (;;) {
    const dt = yield;
    f.vx = f.face * 84;
    f.bike += dt * 13;
    const pedal = Math.sin(f.bike) * .23;
    f.pose = pose({ hipL: .52 + pedal, hipR: 1.20 - pedal, kneeL: .8 - pedal,
      kneeR: 1.25 + pedal, shL: 0.94, shR: 0.94, elL: -0.12, elR: 0.08,
      lean: 0.46, crouch: 0.42 });
    f.rot = f.ground ? 0 : f.rot + dt * f.face * 4.6;
    const margin = 16;
    const nextEdge = f.face === 1 ? road.x2 : road.x1;
    if (f.ground && (f.x >= Math.min(w.w-edge(w), nextEdge-margin) && f.face === 1 ||
        f.x <= Math.max(edge(w), nextEdge+margin) && f.face === -1)) {
      f.face *= -1;
    }
  }
}

function basket(w: World, f: Point) {
  return w.letters.O.find(({x,y})=>x>22 && x<w.w-22 && Math.abs(x-f.x)>=32
    && y>35 && f.y-y>=36 && f.y-y<=105);
}

function* basketball(w: World): Script {
  const f = fig(0, 0);
  w.figs.push(f);
  yield* rope(w, f, homeX(w, 0.3), w.home.y);
  const b = prop({ x: f.x, y: f.y - 22 }, 3.6, undefined, '#f5a142');
  w.balls.push(b);
  let hoop: Point = { x: 0, y: 0 }, hit = false;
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
    c.restore();
    if (hit) {
      c.beginPath();
      c.moveTo(hoop.x - 15, hoop.y + 2); c.lineTo(hoop.x - 21, hoop.y + 4);
      c.moveTo(hoop.x + 15, hoop.y + 2); c.lineTo(hoop.x + 21, hoop.y + 4);
      c.stroke();
    }
  });
  for (;;) {
    const letter = basket(w,f);
    if (!letter) return;
    hoop = {x:letter.x,y:letter.y+7};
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
    yield* sleep(280);
    hit = false;
    yield* sleep(380);
  }
}

function* parkour(w: World): Script {
  const f = onFloor(w, w.w - 74);
  w.figs.push(f);
  w.draw.push(c=>{
    c.save(); c.strokeStyle='#718293'; c.lineWidth=1.2;
    c.beginPath();
    for (const x of [edge(w)-8,w.w-edge(w)+8]) {
      c.moveTo(x,w.floor-91);
      c.lineTo(x,w.floor);
    }
    c.stroke(); c.restore();
  });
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
    yield* animate(.12, k => {
      const brace = pose({shL:2.1,hipL:1.35,kneeL:1.4+.65*Math.sin(k*Math.PI),hipR:-.36,crouch:.55,lean:.22});
      const shoulder = rig(brace,false).arms[1].start;
      const grip = armToward(8/1.16-shoulder.x,-28/1.16-shoulder.y);
      f.pose = {...brace,shR:grip.shoulder,elR:grip.elbow};
    });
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
    a.pose = pose({ ...walkPose(phase, true), shR: lead < 26 ? 1.35 : 1.55, elR: lead < 26 ? .46 : .1, lean: 0.35 });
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
    const beat = Math.sin(Math.min(t % 2, 1.18) * Math.PI / .59), centre = w.w / 2;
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
      b.rolling = k>.86;
      b.rot = dir * k * (Math.PI * 1.5);
      b.pose = tuck;
      a.pose = pose({ lean: mix(-0.5, 0.6, k), shL: mix(2.3, -0.7, k),
        shR: mix(2.3, -0.7, k), crouch: 0.45 });
    });
    yield* animate(.14, k => {
      b.rot = dir * (-Math.PI * .58 + k * .08);
      b.y = w.floor;
      b.rolling = true;
      b.pose = pose({ shL:2.3-1.05*k, shR:2.35-.6*k, hipL:.6, hipR:-.3 });
    });
    yield* sleep(340);
    yield* animate(0.38, (k) => {
      b.rot = -dir * (1 - k) * Math.PI / 2;
      b.y = w.floor;
      b.x = centre - dir * mix(27, 25, k);
      a.x = centre + dir * mix(-4, 25, k);
      a.pose = walkPose(k * 4);
    });
    b.held = false;
    b.rolling = false;
    a.pose = b.pose = pose();
  }
}

function sceneLedges(w: World, width: number, top: number) {
  return w.plats.map((p) => ({ ...p, x1: Math.max(p.x1, edge(w)), x2: Math.min(p.x2, w.w - edge(w)) }))
    .filter((p) => p.y >= top && p.y < Math.min(w.home.y, w.floor - 6) && p.x2 - p.x1 >= width);
}

function ladderCourse(w: World) {
  const ledges = sceneLedges(w, 65, 56).reverse();
  const above = (lower: Plat) => ledges.find((upper) =>
    lower.y - upper.y >= 58 && lower.y - upper.y <= 100 &&
    Math.min(lower.x2, upper.x2) - Math.max(lower.x1, upper.x1) >= 48);
  for (const lower of ledges) {
    const upper = above(lower);
    if (!upper) continue;
    const top = above(upper);
    return top ? [lower, upper, top] : [lower, upper];
  }
  return null;
}

function* barrels(w: World, levels: Plat[]): Script {
  const bottom = levels[0], top = levels[levels.length - 1];
  const runner = fig(bottom.x1 + 12, bottom.y), thrower = fig(top.x1 + 14, top.y, 1);
  runner.color = '#ffd486';
  thrower.color = '#ffc0d1';
  thrower.scale = 1.34;
  thrower.held = true;
  w.figs.push(runner, thrower);
  const ladders = levels.slice(1).map((upper, i) => ({
    x: Math.min(w.w-24,Math.max(upper.x2,levels[i].x2)+17), upper, lower: levels[i],
  }));
  w.draw.push((c) => {
    c.save();
    c.strokeStyle = '#ffd486';
    c.beginPath();
    for (const { x, upper, lower } of ladders) {
      for (const side of [-5, 5]) {
        c.moveTo(x + side, lower.y);
        c.lineTo(x + side, upper.y);
      }
      for (let y = lower.y - 5; y > upper.y; y -= 7) {
        c.moveTo(x - 5, y);
        c.lineTo(x + 5, y);
      }
    }
    c.stroke();
    c.restore();
  });
  for (const { x, lower, upper } of ladders) {
    const approach = Math.min(x,lower.x2-6);
    yield* walk(w, runner, approach, 135, true);
    runner.held = true;
    yield* animate(.2,k=>{ runner.x=mix(approach,x,k); runner.pose=walkPose(k*3); });
    yield* animate((lower.y - upper.y) / 85, (k) => {
      runner.y = mix(lower.y, upper.y, k);
      const step = Math.sin(runner.y * 0.32);
      runner.pose = pose({ shL: 2.4 + step * 0.45, shR: -2.4 + step * 0.45,
        hipL: step * 0.35, hipR: -step * 0.35, kneeL: 0.7, kneeR: 0.7 });
    });
    yield* animate(.22,k=>{ runner.x=mix(x,upper.x2-14,k); runner.pose=walkPose(k*4); });
    runner.held = false;
    runner.pose = pose();
    yield* sleep(200);
  }
  runner.face = -1;
  const barrel = prop(thrower, 7.5, 'barrel', '#e9a75a');
  const dodges = Math.random() < 0.78;
  for (let first = true; ; first = false) {
    thrower.pose = pose({ shR: 2.45, elR: -0.35, lean: -0.19 });
    Object.assign(barrel, { free: false, x: thrower.x + 10, y: thrower.y - 41, vx: 0, vy: 0 });
    w.balls.splice(0, w.balls.length, barrel);
    yield* sleep(240);
    thrower.pose = pose({ shR: 1.24, elR: 0.15, lean: 0.46 });
    barrel.free = true;
    barrel.vx = 102;
    barrel.vy = 15;
    while (barrel.x < runner.x - 21) yield;
    if (first && dodges || !first && !dodges) {
      const y = runner.y;
      const ceiling = w.plats.filter(p=>p.y<y && p.x1<runner.x+16 && p.x2>runner.x-16).slice(-1)[0];
      const height = clamp(y-(ceiling?.y ?? 0)-64,5,17);
      runner.held = true;
      runner.rot = 0;
      yield* animate(0.54, (k) => {
        runner.y = y-height*Math.sin(Math.PI*k);
        runner.pose = jumpPoseAt(k);
      });
    } else {
      yield* animate(0.39, (k) => {
        runner.rolling = true;
        runner.rot = -k * 1.4;
        runner.pose = armsUp;
      });
      yield* animate(0.27, (k) => { runner.rot = (k - 1) * 1.4; });
      runner.rolling = false;
    }
    runner.pose = pose();
    thrower.pose = pose();
    yield* sleep(650);
  }
}

function bopCourse(w: World) {
  for (const ledge of sceneLedges(w, 100, 75).reverse()) {
    const reachable = ({ x, y }: Point) =>
      x >= ledge.x1 + 31 && x <= ledge.x2 - 14 && ledge.y - y >= 62 && ledge.y - y <= 83;
    const door = w.letters.U.find(reachable);
    for (const mark of MARKS) {
      const letter = w.letters[mark].find(reachable);
      if (letter) return { ledge, letter, mark, door };
    }
  }
  return null;
}

function* bop(w: World, { ledge, letter, mark, door }: NonNullable<ReturnType<typeof bopCourse>>): Script {
  const f = fig(ledge.x1 + 10, ledge.y);
  f.held = true;
  f.scale = .97;
  f.color = '#ffd486';
  w.figs.push(f);
  const shell = prop({ x: letter.x, y: letter.y }, 7, 'shell', '#77bd78');
  const coin = prop(letter, 5, 'coin', '#f7c55c');
  let copyY: number | null = null;
  w.draw.push((c) => {
    if (copyY === null) return;
    c.save();
    c.fillStyle = '#77bd78';
    c.font = '700 14px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(mark, letter.x, copyY);
    c.restore();
  });
  for (;;) {
    yield* animate(0.32, (k) => {
      copyY = mix(letter.y, ledge.y - shell.r, k);
      f.pose = walkPose(k * 7, true);
      f.x = mix(ledge.x1 + 10, letter.x - 22, k);
    });
    copyY = null;
    shell.x = letter.x;
    shell.y = ledge.y - shell.r;
    w.balls.push(shell);
    yield* animate(0.52, (k) => {
      f.x = mix(letter.x - 22, letter.x + 9, k);
      f.y = ledge.y - Math.min(23,ledge.y-letter.y-47)*Math.sin(Math.PI*k);
      f.pose = jumpPoseAt(k);
      shell.x = mix(letter.x, ledge.x1 - 26, k);
      shell.y = ledge.y - shell.r + Math.max(0, ledge.x1 - shell.x);
    });
    w.balls.length = 0;
    f.x = letter.x;
    for (let i = 0; i < 3; i++) {
      yield* animate(0.22, (k) => {
        f.y = mix(ledge.y, letter.y + 48, k);
        f.pose = armsUp;
      });
      w.balls.push(coin);
      yield* animate(0.46, (k) => {
        f.y = mix(letter.y + 48, ledge.y, k);
        f.pose = pose({ shR: 2.5 * (1 - k), crouch: k * 0.38 });
        coin.x = letter.x + k * 22;
        coin.y = letter.y - 9 - 24 * Math.sin(Math.PI * k);
      });
      w.balls.length = 0;
      if (!i) yield* sleep(230);
    }
    if (door) {
      const from = f.x;
      yield* animate(0.48, (k) => {
        f.x = mix(from, door.x, k);
        f.y = mix(ledge.y,door.y+23,k);
        f.pose = tuck;
        f.scale = .97 * Math.max(0,1-k*1.75);
      });
      w.figs.length = 0;
      return;
    }
    f.face = -1;
    yield* animate(0.48, (k) => {
      f.x = mix(letter.x, ledge.x1 + 10, k);
      f.pose = walkPose(k * 10, true);
    });
    f.face = 1;
  }
}

function swingCourse(w: World) {
  const ledges = sceneLedges(w, 48, 54).reverse();
  for (const lower of ledges) {
    for (const upper of ledges) {
      if (lower.y-upper.y<55 || lower.y-upper.y>125 || upper.x1-lower.x2<30) continue;
      const left = {x:lower.x2-11,y:lower.y}, right = {x:upper.x1+11,y:upper.y};
      if (right.x - left.x >= 70 && right.x - left.x <= 200) return { left, right };
    }
  }
  return null;
}

function* swinging(w: World, { left, right }: { left: Point; right: Point }): Script {
  const f = fig(left.x, left.y);
  f.held = true;
  f.color = '#ffd486';
  w.figs.push(f);
  const hand = 39, dx = right.x - left.x, dy = right.y - left.y;
  const anchor = { x: (left.x + right.x) / 2 + dy * 0.65, y: (left.y + right.y) / 2 - hand - dx * 0.65 };
  const angle = (p: Point) => Math.atan2(p.x - anchor.x, p.y - hand - anchor.y);
  const span = Math.hypot(left.x - anchor.x, left.y - hand - anchor.y);
  let holding = false;
  w.draw.push((c) => {
    if (!holding) return;
    c.save();
    c.strokeStyle = '#ffd486';
    c.beginPath();
    c.moveTo(anchor.x, anchor.y);
    const wrist=rig(f.pose,false).arms[1].end;
    c.lineTo(f.x+wrist.x*f.face*1.16,f.y+wrist.y*1.16);
    c.stroke();
    c.restore();
  });
  for (let from = left, to = right; ; [from, to] = [to, from]) {
    f.face = from.x < to.x ? 1 : -1;
    f.pose = pose({ shR: 2.65, elR: -0.33, hipL: 0.37, kneeL: 0.55 });
    yield* sleep(220);
    holding = true;
    yield* animate(0.98, (k) => {
      const a = mix(angle(from), angle(to), k * k * (3 - 2 * k));
      f.x = anchor.x + span * Math.sin(a);
      const progress=k*k*(3-2*k);
      const free=4*progress*(1-progress);
      f.y = mix(from.y,to.y,progress)-(Math.abs(dy)*.43+8)*free;
      f.pose = pose({ ...armsUp, shR:2.48, elR:.2, lean: -f.face * Math.cos(k * Math.PI) * 0.4,
        hipL: 0.55 - .42 * Math.cos(k*Math.PI), hipR: -.29 + .44 * Math.cos(k*Math.PI), kneeL: 0.87, kneeR: 0.45 });
    });
    holding = false;
    f.pose = pose({ crouch: 0.77, hipL: 0.5, hipR: 0.45, kneeL: 1.1, kneeR: 1.1 });
    yield* sleep(260);
  }
}

const ROUTINES: Record<string, (w: World) => Script | null> = {
  rappel(w) { const at = rappelLedge(w); return at ? rappel(w,at,0) : null; }, juggle, moonwalk, backflips,
  bike(w) { return bikeRoad(w) ? bike(w) : null; },
  basketball(w) { return basket(w,{x:homeX(w,.3),y:w.home.y}) ? basketball(w) : null; },
  parkour, tag, swords, judo,
  barrels(w) { const course = ladderCourse(w); return course && barrels(w, course); },
  bop(w) { const course = bopCourse(w); return course && bop(w, course); },
  swinging(w) { const course = swingCourse(w); return course && swinging(w, course); },
};

function platform(c: CanvasRenderingContext2D, x1: number, x2: number, y: number, endY = y) {
  c.save();
  c.strokeStyle = '#718293';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(x1,y);
  c.lineTo(x2,endY);
  c.stroke();
  c.restore();
}

const EXIT_MS = 580;
const wireMarks = ['T','i','O'] as const;
const floorActs = new Set(['moonwalk','parkour','tag','swords','judo']);
type Exit = (progress: number) => void;

function exitFor(c: CanvasRenderingContext2D, w: World, f: Fig, kind: number): Exit {
  const { x, y, rot, bounds } = f;
  const left = bounds?.left ?? 0, top = bounds?.top ?? 0;
  const right = left+(bounds?.width ?? w.w), bottom = top+(bounds?.height ?? w.h);
  const dir = x < (left+right)/2 ? -1 : 1;
  f.face = dir;
  f.rope = false;
  f.ropeX = undefined;
  f.rolling = false;
  const floor = f.exitFloor ?? (f.floor && Math.abs(y-w.floor)<2 ? w.floor :
    under(w,x,y-1.5,y+1.5,false) ?? undefined);
  if (floor === undefined) kind=0;
  else if (kind===1 && bottom-floor<26) kind=2;
  const direction = (dir < 0 ? [left+18,right-18] : [right-18,left+18]);
  const lane = direction.find(at=>w.plats.every(p=>at+14<p.x1 || at-14>p.x2));
  if (!bounds && lane === undefined && floor !== undefined) kind=2;
  else if (!bounds && kind!==2 && lane!==undefined && lane!==x) f.face=Math.sign(lane-x);
  const side = !bounds && lane !== undefined ? lane : x;
  const travel = side === x ? 0 : .45;
  const shift = (k: number) => {
    const u = travel ? Math.min(1,k/travel) : 1;
    f.x=mix(x,side,u*u*(3-2*u));
    return Math.max(0,(k-travel)/(1-travel));
  };
  if (kind === 0 && !bounds && lane === undefined) {
    return (k) => {
      f.x = mix(x,dir<0 ? left-28 : right+28,k*(2-k));
      f.rot = 0;
      f.rope = true;
      f.pose = pose({...armsUp,shR:2.53,elR:.18});
    };
  }
  if (kind === 0) {
    const below = Math.max(y,...w.plats.filter(p=>p.y<y-32 &&
      p.x1<Math.max(x,side)+14 && p.x2>Math.min(x,side)-14).map(p=>p.y+66));
    return (k) => {
      const lift=shift(k);
      f.y=mix(mix(y,below,clamp(k*12,0,1)),top-35,lift*(2-lift));
      f.rope = true;
      f.pose = pose({ ...armsUp, shR:2.53, elR:.18 });
    };
  }
  if (kind === 1) {
    return (k) => {
      const drop=shift(k);
      if (floor !== undefined) platform(c,Math.min(x,side)-12,Math.max(x,side)+12,floor);
      f.y=mix(y,bottom+44,drop*drop);
      f.rot=rot+dir*Math.max(0,drop-.18)*Math.PI*2;
      f.pose=drop>.18 ? tuck : walkPose(k*24,true);
    };
  }
  return (k) => {
    if (floor !== undefined) platform(c,dir<0 ? left : x-12,dir<0 ? x+12 : right,floor);
    f.x = mix(x, dir < 0 ? left - 36 : right + 36, k * (2 - k));
    f.rot = 0;
    f.y = floor ?? y;
    f.pose = walkPose(k * 24, true);
  };
}

export type Stick = { stop: () => void; leave: () => void };

const allActs: typeof acts = { ...wordActs, ...acts };
const recent = new Map<string, number>();
let previous = '';
export function startStick(body: HTMLElement, only = '', muse = 'round'): Stick | null {
  const host = body.parentElement;
  if (!host) return null;
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  if (!c) return null;

  canvas.className = 'stick-stage';
  canvas.dataset.testid = 'stick-stage';
  canvas.setAttribute('aria-hidden', 'true');

  const w: World = {
    w: 0, h: 0, plats: [], floor: 0, home: { x1: 0, x2: 0, y: 0 },
    letters: emptyLetters(), figs: [], balls: [], draw: [], t: 0,
  };
  let ink = '', accent = '', raf = 0, last = 0, measured = 0;
  let rows: TextRow[] | undefined;
  let floorRoom: ReturnType<typeof roomFor>;
  let onClearFloor = false;
  let dead = false, exitTimer: number | undefined, catchUntil = 0;
  let exit: { at: number; duration: number; moves: Exit[] } | null = null;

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
    rows = peekRows(words.rows, w.w, w.h);
    const floor = w.floor;
    floorRoom = roomFor(w.w,w.h,words.ledges,w.w,102);
    w.floor = (onClearFloor && floorRoom ? floorRoom.top+floorRoom.height : box.height) - 7;
    for (const f of w.figs) {
      if (f.floor && Math.abs(f.y - floor) < 1) f.y = w.floor;
    }
    w.plats = words.ledges;
    w.letters = words.letters;
    const home = words.thinking ?? [...w.plats].reverse().find((p) =>
      p.y >= 45 && p.x2 - p.x1 >= 14);
    w.home = home ?? { x1: 0, x2: box.width, y: w.floor };
    if (!home) w.plats.push(w.home);
    const style = getComputedStyle(body);
    ink = style.color;
    accent = style.getPropertyValue('--accent').trim() || ink;
    measured = performance.now();
  };

  measure();
  if (w.w < 40 || w.h < 42) return null;
  const [forced, forcedIndex] = only.split(':');
  const reference = forced === 'walk' || forced === 'slackline' && (!forcedIndex || forcedIndex === 'approved');
  const referenceAct = forced === 'walk' ? {
    variants:1, minWidth:240, minHeight:102, scroll:'drop', exit:'run', draw:() => {},
  } as const : undefined;
  const scripts = Object.entries(ROUTINES).flatMap(([name, make]) => {
    const script = floorActs.has(name) && !floorRoom ? null : make(w);
    return script ? [{ name, script }] : [];
  });
  const actRoom = (key: string, version?: number) => {
    const act = Object.prototype.hasOwnProperty.call(allActs, key) ? allActs[key] : undefined;
    if (!act && !(key === 'walk' && referenceAct)) return undefined;
    if (key === 'peek') return rows ? {left:0, top:0, width:w.w, height:w.h} : undefined;
    if (key === 'gym' && w.plats.length < 3) return undefined;
    if (key === 'wire') {
      for (const mark of version === undefined ? wireMarks : [wireMarks[version]]) {
        for (const letter of w.letters[mark]) {
          if (letter.y < 70 || letter.x < 20 || letter.x > w.w-20) continue;
          const above = w.plats.filter(p=>p.y<letter.y-14 && p.x1<letter.x+17 && p.x2>letter.x-17).slice(-1)[0];
          const top = above ? above.y+20 : 0, height = letter.y+10-top;
          if (height>=76) return {left:0,top,width:w.w,height};
        }
      }
      return undefined;
    }
    const scene = act ?? referenceAct!;
    return roomFor(w.w, w.h, w.plats, scene.minWidth, scene.minHeight);
  };
  const choices = (key: string) => Array.from({length:key === 'rappel' ? 27 : key === 'walk' ? 1 : allActs[key]?.variants ?? 3}, (_,i) => i)
    .filter(i => (key !== 'wire' || actRoom(key,i)) &&
      (key === forced || !(key === 'plane' || key === 'shooter' || previewVariants[key]?.includes(i))));
  const available = [...scripts.map(s => s.name), ...Object.keys(allActs).filter(key => choices(key).length && actRoom(key))];
  if (reference && actRoom(forced) && !available.includes(forced)) available.push(forced);
  const pool = available.filter(key => key !== previous);
  const name = available.includes(forced) ? forced : pool[Math.floor(Math.random()*pool.length)] ?? available[0];
  if (!name) return null;
  onClearFloor = floorActs.has(name);
  if (onClearFloor) measure();
  const options = choices(name);
  const variant = reference && name === forced ? 0 : name === forced && options.includes(Number(forcedIndex)) ? Number(forcedIndex) :
    name === 'rappel' ? pickRappel(recent.get(name) ?? -1) :
    options[variantFor(options.length, options.indexOf(recent.get(name) ?? -1))];
  recent.set(name, variant);
  previous = name;
  let rappelAt = name === 'rappel' ? rappelLedge(w) : undefined;
  let rappelLayout = w.plats;
  const rappelSize = {w:w.w, h:w.h};
  let script = rappelAt ? rappel(w,rappelAt,variant) : scripts.find(s => s.name === name)?.script;
  const act = Object.prototype.hasOwnProperty.call(allActs, name) ? allActs[name] : referenceAct;
  const playSample = reference && name === forced ? (name === 'walk' ? walkSample : slackSample) : undefined;
  const wholeSample = !!playSample || name === 'peek';
  let sampleFrame = 0, sampleExit = 0;
  let room = actRoom(name,variant) ?? {left:0, top:0, width:w.w, height:w.h};
  const scrollMode = act?.scroll ?? (['tag','swords','judo','barrels'].includes(name) ? 'pair' :
    ['bike','parkour','swinging'].includes(name) ? 'ride' : 'chase');
  canvas.dataset.routine = name;
  canvas.dataset.variant = String(variant);
  muse = Object.prototype.hasOwnProperty.call(muses, muse) ? muse : 'round';
  canvas.dataset.muse = muse;
  host.appendChild(canvas);
  let scrollAt = -Infinity, scrollBy = 0, scrollTop = body.scrollTop;
  let visible = true;
  let press: {x:number; y:number; at:number; id:number} | undefined;
  let fallen = false;
  const slackExit = (['up','side','bow'] as const)[Math.floor(Math.random()*3)];
  const floors: Plat[] = [];
  const stage = (): ActFrame => ({
    c, width:room.width, height:room.height, t:w.t, variant, ink, accent, rows, muse,
    ledges:w.plats.map(p => ({ x1:p.x1-room.left,x2:p.x2-room.left,y:p.y-room.top })),
    letters:Object.fromEntries(Object.entries(w.letters).map(([key, points]) =>
      [key,points.map(p=>({x:p.x-room.left,y:p.y-room.top}))])),
    floor(y, x1=8, x2=room.width-8) { floors.push({x1,x2,y}); platform(c,x1,x2,y); },
    actor(x,y,p,face=1,rot=0,scale=1.16,color=accent,rolling=false,heldProp) {
      const partner = color === accent ? undefined : color === '#19af9b' || color === '#a67554' ? 'owl' :
        color === '#17ac95' ? 'visitor' : color === '#9a73eb' ? 'robot' : color === '#e55b61' ? 'monster' : 'fox';
      const chosen = partner === muse ? 'block' : partner;
      const floor = floors.find(f=>Math.abs(y-f.y)<2 && x>=f.x1-2 && x<=f.x2+2);
      const f = {...fig(x,y), pose:pose({planted:!rot,...p}), face,rot,scale,rolling, bounds:room, muse:chosen, color:color === accent ? undefined : color};
      drawFig(c,f,color,muse,heldProp);
      w.figs.push({...f,x:x+room.left,y:y+room.top,exitFloor:floor && floor.y+room.top});
    },
  });
  const drawSample = (progress: number) => {
    const duration = name === 'walk' ? 184 : name === 'slackline' ? 85 : 260;
    if (sampleFrame >= duration) return stop();
    const withdraw = exit ? Math.min(1,progress*2.6) : 0;
    if (withdraw === 1) return stop();
    w.figs.length = 0;
    if (name === 'peek') {
      const at = drawPeek(stage(),sampleFrame,withdraw);
      if (at) w.figs.push(fig(at.x,at.y));
      return;
    }
    if (!playSample) return;
    const p = playSample(sampleFrame);
    const scale = Math.min(1,room.width/320);
    const left = room.left+(room.width-320*scale)/2;
    const top = room.top+Math.max(0,(room.height-150*scale)/2);
    c.save();
    c.translate(left,top); c.scale(scale,scale);
    if (p.line) {
      c.strokeStyle='#36bdb5'; c.lineWidth=1.55; c.beginPath();
      p.line.forEach((dy,i) => i ? c.lineTo(40+6*i,100+dy) : c.moveTo(40,100));
      c.stroke();
      c.fillStyle='#f7b861';
      for (const x of [40,280]) { c.beginPath(); c.arc(x,100,2.2,0,Math.PI*2); c.fill(); }
    } else {
      c.strokeStyle='#525768'; c.beginPath(); c.moveTo(55,103.5); c.lineTo(265,103.5); c.stroke();
    }
    if (p.order.length) w.figs.push(fig(left+p.x*scale,top+p.y*scale));
    if (withdraw) p.scale *= 1-withdraw;
    paintSample(c,p,muse,name === 'walk' ? walkYaw(sampleFrame) : 1);
    c.restore();
  };
  const scroll = () => {
    const dy = body.scrollTop-scrollTop;
    scrollTop = body.scrollTop;
    if (!dy) return;
    if (exit) {
      if (wholeSample || rappelAt) return;
      if (dy > 0 && !fallen) {
        fallen = true;
        canvas.dataset.exit = 'rising';
        exit.moves = w.figs.map(f=>exitFor(c,w,f,1));
      }
      return;
    }
    scrollAt = performance.now();
    scrollBy = clamp(dy,-85,85);
    canvas.dataset.scroll = scrollMode;
    if (name === 'peek' || rappelAt) leave();
  };
  const down = (e: PointerEvent) => {
    const rect=canvas.getBoundingClientRect();
    if (w.figs.some(f=>Math.hypot(e.clientX-rect.left-f.x,e.clientY-rect.top-f.y+17)<25)) {
      press={x:e.clientX,y:e.clientY,at:e.timeStamp,id:e.pointerId};
    }
  };
  const up = (e: PointerEvent) => {
    if (!press || e.pointerId!==press.id) return;
    const distance=Math.hypot(e.clientX-press.x,e.clientY-press.y);
    if (distance>35 && distance>0.35*(e.timeStamp-press.at)) leave(true);
    press=undefined;
  };
  const catching = () => name === 'juggle' && w.balls.some(b=>!b.free);
  const atCatch = () => w.balls.some(b=>!b.free && b.y>=w.figs[0].y-24);
  const frame = (now: number) => {
    if (dead || document.hidden || !visible) return;
    const progress = exit ? (now - exit.at) / exit.duration : 0;
    if (progress >= 1) return stop();
    const dt = clamp((now - (last || now)) / 1000, 0, 0.04);
    last = now;
    const rejoin = (now-scrollAt)/540;
    if (!exit) w.t += dt;
    c.clearRect(0, 0, w.w, w.h);
    c.strokeStyle = accent; c.fillStyle = accent;
    c.lineWidth = 1.5; c.lineCap = 'round';
    c.globalAlpha = 1;
    if (!exit && (now-measured > 1000 || scrollAt > measured)) {
      measure();
      if (act) {
        const next = actRoom(name,variant);
        if (!next) leave();
        else room = next;
      }
    }
    if (!exit && rappelAt && rappelLayout !== w.plats) {
      const next = rappelLedge(w);
      if (!next || next.x2 !== rappelAt.x2 || next.y !== rappelAt.y ||
          w.w !== rappelSize.w || w.h !== rappelSize.h) { leave(); return; }
      rappelLayout = w.plats;
      rappelAt = next;
    }
    if (wholeSample) {
      sampleFrame = exit ? sampleExit : Math.floor(w.t * 24 + 1e-7);
      drawSample(progress);
    } else if (exit && name==='slackline') {
      c.save(); c.translate(room.left,room.top);
      w.figs.length=0;
      drawSlackExit(stage(),fallen?'fall':slackExit,progress);
      c.restore();
    } else if (exit) {
      for (const move of exit.moves) move(progress);
    } else if (rejoin < 1) {
      if (scrollMode==='drop' && rejoin>.28) { leave(); return; }
      w.figs.forEach((f,i) => {
        const k=clamp((rejoin-(scrollMode==='pair'?i*.13:0))*1.4,0,1);
        const bounce=Math.sin(k*Math.PI);
        drawFig(c,{...f,y:clamp(f.y-bounce*scrollBy,36,w.h-4),
          rot:f.rot+bounce*(scrollMode==='ride'?.28:-.4),
          pose:pose({...armsUp,expression:'shock',hipL:bounce,hipR:-bounce})},f.color??accent,muse);
      });
      if (scrollMode==='chase' && act) w.t=0;
    } else if (act) {
      if (w.t >= (durations[name] ?? 6)) { if (durations[name]) stop(); else leave(); return; }
      w.figs.length=0;
      c.save(); c.translate(room.left,room.top);
      c.beginPath();
      c.rect(0,0,room.width,room.height);
      c.clip();
      floors.length=0;
      act.draw(stage());
      c.restore();
    } else if (script) {
      if (onClearFloor && !floorRoom) { leave(); return; }
      if (name !== 'rappel' && w.figs.some(f=>f.y>w.h+14)) {
        script.return(undefined);
        w.figs.length=w.balls.length=w.draw.length=0;
        script=ROUTINES[name](w) ?? undefined;
      }
      if (!script || script.next(name === 'rappel' ? dt : dt * [1,.87,1.14][variant]).done) {
        if (name === 'rappel') stop();
        else leave();
        return;
      }
      step(w,dt);
      if (catchUntil && (now>=catchUntil || !catching() || atCatch())) { leave(true); return; }
      if (onClearFloor) for (const f of w.figs) f.bounds=floorRoom;
      for (const draw of w.draw) draw(c);
      for (const ball of w.balls) drawProp(c,ball,accent,w.t);
    }
    if (!wholeSample && !act) {
      if (onClearFloor && floorRoom) platform(c,floorRoom.left+3,floorRoom.left+floorRoom.width-3,w.floor);
      else {
        for (const p of w.plats) if (p !== rappelAt && (p === w.home || w.figs.some(f=>Math.abs(f.y-p.y)<48 &&
          f.x>=p.x1-8 && f.x<=p.x2+8))) platform(c,p.x1,p.x2,p.y);
        if (rappelAt) {
          const {x1,x2,y} = rappelAt, rail = y-rappelLip, ending = variant%3;
          const end = ending === 1 ? x2+rappelRampStart : ending === 2 ? w.w : x2;
          platform(c,x1,end,rail);
          if (ending === 1) platform(c,end,w.w,rail,rail+rappelDrop(w.w-x2,w.w-x2));
        }
      }
    }
    if (!wholeSample && ((exit && name!=='slackline') || (!exit && !act && rejoin>=1))) {
      for (const f of w.figs) drawFig(c,f,f.color ?? (f.hue ? '#ea7055' : accent),muse);
    }
    if (!dead) raf=requestAnimationFrame(frame);
  };
  const visibility = () => {
    cancelAnimationFrame(raf);
    if (dead) return;
    if (!visible || document.hidden) { if (exit || catchUntil) stop(); return; }
    last=0; raf=requestAnimationFrame(frame);
  };
  const onScreen=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting; visibility();});
  const observer = new ResizeObserver(measure);
  const stop = () => {
    dead = true;
    clearTimeout(exitTimer);
    cancelAnimationFrame(raf);
    observer.disconnect(); onScreen.disconnect();
    document.removeEventListener('visibilitychange',visibility);
    body.removeEventListener('scroll',scroll);
    body.removeEventListener('pointerdown',down,true);
    window.removeEventListener('pointerup',up,true);
    script?.return(undefined);
    canvas.remove();
  };
  const leave = (immediate = false) => {
    if (exit || dead) return;
    if (!visible || document.hidden || !w.figs.length) return stop();
    if (!immediate && catching() && !atCatch()) {
      catchUntil ||= performance.now()+100;
      canvas.dataset.exit='catch';
      return;
    }
    const duration = catchUntil ? EXIT_MS-clamp(performance.now()+100-catchUntil,0,100) : EXIT_MS;
    catchUntil=0;
    const kind = act?.exit ?? (name === 'rappel' ? 'wire' : (['wire','fall','run'] as const)[variant]);
    canvas.dataset.exit=kind;
    const first=kind==='fall'?1:kind==='run'?2:0;
    sampleExit = sampleFrame;
    const moves = wholeSample ? [] : w.figs.map((f,i) => {
      const onRung = name === 'barrels' && under(w,f.x,f.y-1,f.y+1,false) !== null;
      return exitFor(c,w,f,onRung ? 2 : name === 'family' ? first : (first+i)%3);
    });
    exit = {at:performance.now(),duration,moves};
    exitTimer=window.setTimeout(stop,duration);
    cancelAnimationFrame(raf); raf=requestAnimationFrame(frame);
  };
  observer.observe(body); onScreen.observe(canvas);
  document.addEventListener('visibilitychange',visibility);
  body.addEventListener('scroll',scroll,{passive:true});
  body.addEventListener('pointerdown',down,true);
  window.addEventListener('pointerup',up,true);
  raf=requestAnimationFrame(frame);
  return {stop,leave};
}
