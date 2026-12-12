import { armToward, neutralPose, rig, rotationPivot, type Pose } from './muse-rig';
import type { TextRow } from './stick-layout';
import { hideSample, paintSample } from './muse-samples';

type Point = { x: number; y: number };
type Move = Partial<Pose>;
export type ActFrame = {
  c: CanvasRenderingContext2D;
  width: number; height: number; t: number; variant: number; ink: string; accent: string;
  rows?: TextRow[];
  muse?: string;
  ledges: { x1: number; x2: number; y: number }[];
  letters: Record<string, Point[]>;
  floor: (y: number, x1?: number, x2?: number) => void;
  actor: (x: number, y: number, pose?: Move, face?: number, angle?: number, scale?: number, color?: string,
    rolling?: boolean, heldProp?: (grip: Point) => void) => void;
};
type Act = {
  variants: number; scroll: 'drop' | 'chase' | 'ride' | 'pair';
  exit: 'fall' | 'run' | 'wire' | 'jump'; minWidth: number; minHeight: number;
  draw: (s: ActFrame) => void;
};

const pi = Math.PI, tau = pi * 2;
const honey = '#e99b28', coral = '#e55765', teal = '#17ac95', purple = '#9a73eb';
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const span = (t: number, start: number, end: number) => Math.max(0, Math.min(1, (t - start) / (end - start)));
const arc = (k: number) => 4 * k * (1 - k);
const reach = { shL: 1.4, shR: 1.15, elR: -0.5 };
const wide = { shL: -1.65, shR: 1.65 };
const cheer = { shL: -2.55, shR: 2.55 };
const tuck = { hipL: 1.55, hipR: 1.32, kneeL: 2.2, kneeR: 1.85, crouch: 0.65, ...reach };
const strides = (t: number, run = false): Move => {
  const a = t * (run ? 19 : 12), kick = Math.sin(a) * (run ? 0.94 : 0.58);
  return { hipL: kick, hipR: -kick, kneeL: Math.max(0, Math.cos(a)), kneeR: Math.max(0, -Math.cos(a)),
    shL: -kick, shR: kick, elR: run ? .9 : .45, elL: run ? .9 : .45, gait:run ? 'run' : 'walk', lean: run ? .24 : .07, planted: true };
};

function line(s: ActFrame, color: string, weight: number, ...points: number[]) {
  const { c } = s;
  c.beginPath();
  c.strokeStyle = color;
  c.lineWidth = weight;
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

function oval(s: ActFrame, x: number, y: number, rx: number, ry: number, color: string, stroke = 0, angle = 0) {
  const { c } = s;
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, tau);
  if (stroke) {
    c.lineWidth = stroke;
    c.strokeStyle = color;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}

function glyph(s: ActFrame, text: string, x: number, y: number, size = 15, angle = 0, color = s.accent) {
  const { c } = s;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 ' + size + 'px system-ui, sans-serif';
  c.fillText(text, 0, 0);
  c.restore();
}

function spark(s: ActFrame, x: number, y: number, radius: number, color = honey) {
  for (let i = 0; i < 7; i++) {
    const dx = Math.cos(i * tau / 7) * radius, dy = Math.sin(i * tau / 7) * radius;
    line(s, color, 1.7, x + dx * 0.48, y + dy * 0.48, x + dx, y + dy);
  }
}

function source(s: ActFrame, key: string, x: number, y: number, index = 0) {
  return s.letters[key]?.[index] ?? { x, y };
}

function bow(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor } = s;
  const x = w * 0.56, y = h - 34;
  s.floor(y+5,8,x+14);
  const walk = span(t, 0, 1), lean = span(t, 0.9, 1.65), crack = span(t, 2.8, 3.2);
  const fall = span(t, 3.2, 4.45), restore = span(t, 4.18, 4.7);
  const hinge = crack * (1 - restore), shake = Math.sin(t * 28) * arc(crack);
  const rail = v === 1 ? 'L' : 'H', end = x + 10;
  line(s, s.accent, 3.2, x - 10, y - 24, x - 10, y + 4, x, y + 4);
  const bar = y + (rail === 'H' ? -12 : 4);
  line(s, s.accent, 3.2, x - 10, bar, x, bar);
  s.c.save();
  s.c.translate(x, bar);
  s.c.rotate(hinge * 1.9);
  line(s, s.accent, 3.2, 0, 0, 10, 0);
  if (rail === 'H') line(s, s.accent, 3.2, 10, -12, 10, 16);
  s.c.restore();
  if (arc(crack)) spark(s, x, bar, 11 * arc(crack));
  const drift = v === 2 ? -32 : 31;
  const px = lerp(-20, end - 18, walk) + shake + drift * fall;
  const py = y + 5 + (h - y + 52) * fall ** 2 - 7 * arc(fall);
  const stance = {...neutralPose, planted:true, lean:lean * (v === 1 ? .82 : .47), hipL:-.3, hipR:.3};
  const shoulder = rig(stance,false).arms[1].start;
  const grip = armToward((end-px)/1.16-shoulder.x,(bar-py)/1.16-shoulder.y);
  actor(px, py, t < 1 ? strides(t) : { ...stance, planted:!fall, shL: 1.1 + crack * Math.sin(t * 26),
      shR:crack ? 1.6-crack*Math.cos(t*25) : grip.shoulder, elR:crack ? .35 : grip.elbow,
      expression: crack ? 'shock' : 'smile' },
    1, fall * (v === 2 ? -tau : pi));
}

function ape(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor } = s;
  const x = w / 2, y = h - 13, climb = span(t, 0, 1.6), down = span(t, 4.3, 5.35);
  const px = x - 14 + 10 * climb + down * (v === 2 ? -50 : 48), py = y - 37 * climb + (h - y + 92) * down ** 2;
  const swat = Math.sin(t * (v === 0 ? 8 : 12));
  s.floor(y);
  line(s,s.accent,3,x-14,y,x-14,y-80,x+11,y-80);
  glyph(s, 'H', x, y - 20, 62);
  actor(px, py, { crouch: 0.5, planted:!down, hipL: 0.75, hipR: -0.78, kneeL: 0.85, shL: -2 + swat, shR: 2 + swat },
    1, 0, 1.42, '#a67554');

  const flight = span(t, 1.1, 1.75) * (1 - span(t, 4.05, 4.9));
  for (let i = 0; i < 2; i++) {
    const p = source(s, 'T', i ? w - 18 : 18, y - 6, i);
    const a = (t - 1) * (v === 2 ? -4.8 : 4) + i * pi;
    const tx = lerp(p.x, x + 41 * Math.cos(a), flight);
    const ty = lerp(p.y, y - 69 + 17 * Math.sin(a * (v === 1 ? 2 : 1)), flight);
    if (t<4.95) glyph(s, 'T', tx, ty, 15, flight * Math.sin(a) * 1.3, i ? teal : coral);
    oval(s, tx - Math.sin(a) * 9, ty + 4, 2, 2, honey);
  }
}

function dynamite(s: ActFrame) {
  const { t, variant: v, width: w, height: h, actor } = s;
  const y = h - 15, x = lerp(w * 0.39, w + 32, span(t, 1.2, 6));
  const centre = w * 0.23, toss = span(t, 0.58, 1.44), boom = span(t, 2.1, 3.05);
  const scatter = span(t, 2.1, 2.7) * (1 - span(t, 4.25, 5.2));
  const brush = arc(span(t, 3.68, 4.18));
  const letter = ['N', 'M', 'W'][v];
  for (let i = -1; i <= 1; i++) {
    glyph(s, i === 0 ? letter : i < 0 ? 'o' : 'e', centre + 17 * i + scatter * i * 16,
      y - 9 - (i === 0 ? 49 : 24) * scatter, 22, scatter * (i + 0.4) * 3);
  }
  if (t < 2.1) {
    const dx = lerp(w * 0.39 - 12, centre, toss), dy = y - 23 + toss * 13 - arc(toss) * (24 + v * 6);
    line(s, coral, 5, dx - 3, dy - 3, dx + 3, dy + 3);
    const fuse = 1 - t / 2.1;
    line(s, s.accent, 1.4, dx - 3, dy - 3, dx - 3 - fuse * 7, dy - 3 - fuse * 6);
    spark(s, dx - 3 - fuse * 7, dy - 3 - fuse * 6, 3 + Math.sin(t * 31));
  }
  if (arc(boom)) {
    spark(s, centre, y - 18, 38 * arc(boom), coral);
    oval(s, centre, y - 18, 23 * arc(boom), 21 * arc(boom), honey);
    spark(s, centre, y - 18, 17 * arc(boom), '#fff3bd');
  }
  actor(x, y, t < 1.2 ? { ...reach, shR: 1 + 1.7 * arc(toss) } :
    { ...strides(t), shL: t > 4.34 ? -2.95 : -0.45 - brush * 2, expression: t > 4.34 ? 'smile' : undefined }, t < 1.2 ? -1 : 1);
  if (t > 2.25 && t < 4.48) {
    const drop = span(t, 2.25, 3.45), away = span(t, 3.8, 4.48);
    glyph(s, ',', lerp(centre, x - 6, drop) - away * 43, y - 31 + 64 * away ** 2 - 49 * arc(drop),
      20, away * tau, purple);
  }
}

function soccer(s: ActFrame) {
  const { t, variant: v, width: w, height: h, actor } = s;
  const y = h - 14, x = w * 0.48, out = span(t, 5.3, 6.15);
  s.floor(y);
  const start = source(s, v === 1 ? 'i' : '.', x - 29, y - 3);
  const contact = [[13, -6], [10, -19], [0, -42], [-9, -17]];
  const order = [[0, 1, 0, 2, 2], [1, 3, 1, 0, 2], [0, 2, 3, 1, 2]][v];
  const beat = Math.min(4, Math.floor(t / 0.73)), k = span(t, beat * 0.73, (beat + 1) * 0.73);
  const a = contact[order[Math.max(0, beat - 1)]], b = contact[order[beat]];
  const bend = span(t, 3.65, 4.02) * (1 - span(t, 4.63, 5));
  const roll = span(t, 4.25, 4.85), back = span(t, 4.85, 5.5);
  const posture = {...neutralPose, ...wide, lean:bend*1.28, planted:true};
  const spine = rig(posture,false);
  const track = roll < .5 ? lerp(spine.neck.x, spine.shoulders.x, roll*2) :
    lerp(spine.shoulders.x, spine.back.x, roll*2-1);
  const trackY = roll < .5 ? lerp(spine.neck.y, spine.shoulders.y, roll*2) :
    lerp(spine.shoulders.y, spine.back.y, roll*2-1);
  const catchIt = span(t,3.65,4.02);
  const bx = t < 3.65 ? lerp(beat ? x + a[0] : start.x, x + b[0], k) :
    lerp(x+1.16*track*catchIt, start.x, back);
  const by = t < 3.65 ? lerp(beat ? y + a[1] : start.y, y + b[1], k) - arc(k) * 29 :
    lerp(lerp(y-42,y+1.16*trackY-4,catchIt), start.y, back) - arc(back) * 17;
  const lift = 1 - arc(k);
  actor(lerp(x, w + 24, out), y, out ? strides(t, true) : { ...wide, lean: bend * 1.28, planted:true,
    hipR: 0.32 + lift * (order[beat] === 1 ? 1.43 : 0.72), kneeR: order[beat] === 1 ? 1.65 : 0.2,
    hipL: order[beat] === 3 ? -0.86 : -0.1, shL: -1.4 - bend });
  if (back < 1) oval(s, bx, by, 3.9, 3.9, coral);
}

function broom(s: ActFrame) {
  const { t, variant: v, width: w, height: h, actor } = s;
  const x0 = w / 2 - 8, y = h - 24, run = span(t, 4.4, 5.5);
  s.floor(y-3);
  const x = lerp(x0 - 21 + Math.min(3, Math.floor(t)) * 9, w + 26, run);
  const sweep = arc(t % 1) * (1 - run);
  const tip = x + 14 + sweep * 11, base = y - sweep * (v === 1 ? 6 : 1);
  glyph(s, 'Thinking', x0 - 34, y + 5, 13);
  actor(x, y - 3, { ...strides(t), ...reach, lean: 0.12 + sweep * 0.45, shR: 0.65 + sweep },
    undefined, undefined, undefined, undefined, undefined, grip => {
      line(s, honey, 2, grip.x, grip.y, tip, base - 6);
      for (let i = -2; i <= 2; i++) line(s, honey, 2, tip, base - 6, tip + i * 2, base);
    });
  for (let i = 0; i < 4; i++) {
    const fly = span(t, i + .46, i + 1.12);
    oval(s, x0 + i * 9 + fly * (v === 2 ? 39 : 23), y + 6 + fly ** 2 * 26 - arc(fly) * (v * 7 + 4), 2.3, 2.3, coral);
  }
}

function vault(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor } = s;
  const y = h - 13, jump = span(t, 0.42, 1.65), launch = span(t, 1.85, 2.35);
  const step = span(t, 2.36, 3.1), kick = span(t, 2.95, 3.6), hoop = span(t, 3.55, 4.1);
  const hat = span(t, 4.84, 5.5), drop = span(t, 5.72, 6.24), exit = span(t, 5.92, 7);
  s.floor(y);
  const x = lerp(w * 0.18, w * 0.46, jump) + step * 16 + (w * 0.54 + 20) * exit;
  const lift = arc(jump) * Math.min(32+5*v,h-76), swing = Math.sin(t * (11 + 3 * v));
  const f = y - lift;
  const arms = t < 2.35 ? { ...reach, shR: 1.4 + 1.2 * arc(launch) } : wide;
  actor(x + swing * 2 * hoop * (1 - drop), f, { ...(t>=5.5 && t<5.92 ? {planted:true} : strides(t)), ...arms, hipR: 1.45 * arc(kick) + 0.7 * arc(jump),
    shL: -1.25 - arc(hat) * 1.4, lean: swing * 0.16 * hoop }, 1, v === 2 ? jump * tau : 0);
  const quiver = Math.sin((t - 2.35) * 34) * Math.exp(-3 * Math.max(0, t - 2.35));
  const base = lerp(w * 0.32, w - 1, launch), top = lerp(x + 9, w - 40, launch);
  const bottom = lerp(y, y - 31, launch), head = lerp(f - 27, y - 31 + quiver * 8, launch);
  line(s, honey, 3.5, base, bottom, top, head);
  glyph(s, 'l', base - 2, bottom - 3, 13, launch * pi / 2, honey);
  if (arc(launch)) spark(s, base, bottom, 6 * arc(launch));
  const ix = w * 0.46 + 30;
  glyph(s, 'i', ix + 30 * kick, y - 7 - arc(kick) * (30 + v * 6), 17, 7.7 * kick, coral);
  const waist = w * 0.46 + 16;
  const ox = lerp(waist + 19, waist + swing * 4 * (1 - drop), hoop);
  oval(s, ox, y - 5 - 13 * hoop * (1 - drop) - arc(hoop) * 11,
    5 + 10 * hoop, 6 - 3 * hoop, teal, 2.3, (1 - drop) * swing * 0.26);
  glyph(s, 'A', lerp(waist - 20, x, hat), y - 7 - 35 * hat - arc(hat) * 16, 16, (1 - hat) * -0.48, purple);
}

function sit(s: ActFrame) {
  const { c, t, width: w, height: h, variant: v, actor } = s;
  const x = w * 0.48, y = h - 33, hop = span(t, 0.58, 1.35);
  s.floor(y+5,x-34,x+34);
  s.floor(h-12);
  const watch = span(t,1.45,1.72)*(1-span(t,2.06,2.26)), shrug = arc(span(t, 2.58, 3.18)), ending = span(t, 3.2, 3.82);
  const lean = v === 2 ? -1.5 * ending : 0, roll = span(t, 4.48, 5.6);
  const sleep = v === 1 && t > 3.72, tip = v === 2 && t > 3.2;
  const approach = v === 0 ? ending : 0, knock = arc(span(t, 3.72, 4.3));
  const size = 1.16 + approach * 0.35;
  const px = x + (sleep ? roll * 27 : 0) + (v === 0 ? span(t, 5.7, 6.35) * (w - x + 26) : 0);
  const edge = y+5;
  const fromSeat = sleep ? roll : tip ? ending : 0;
  const py = t<.58 ? lerp(y+38,edge,span(t,0,.55)) : approach ? lerp(edge,h-12,approach**2) :
    lerp(edge,h-12,fromSeat**2)-10*arc(hop);
  const thumbs = tip ? span(t,3.96,4.3)*(1-span(t,5.25,5.6)) : 0;
  const reachGlass = span(t, 4.4, 5.41);
  const drawing = reachGlass > 0 && reachGlass < 1;
  const seated: Move = { hipL: 1.45, hipR: 1.35, kneeL: 1.5 + Math.sin(t * 14) * 0.28, kneeR: 1.36,
    lean: watch * 0.52, shL: -0.35 - shrug, shR: 0.5 + watch * 0.6 + shrug, elR: -watch * 2,
    expression: t > 2.34 && t < 2.48 ? 'blink' : undefined, headOnly:t<.55 };
  actor(px, py, thumbs ? {planted:true,shR:1.9,elR:.65,handR:'thumb',expression:'smile'} : approach ? { shR: 1.16 + knock + (drawing ? 0.65 - reachGlass : 0), elR: -0.62,
    handR: drawing ? 'point' : knock ? 'fist' : undefined, expression: 'smile' } :
    sleep ? { ...seated, expression: 'sleep' } : v === 1 && ending ? { ...cheer, expression: 'shock' } : seated,
    approach || thumbs ? 0 : 1, thumbs ? 0 : lean + (sleep ? -ending * 1.57 + roll * tau : 0), size);
  glyph(s, 'Thinking', x - 3, y + 6, 15);
  if (watch) {
    oval(s, x + 11, y - 11, 4, 4, honey);
    line(s, s.ink, 1, x + 11, y - 14, x + 11, y - 11, x + 13, y - 11);
  }
  if (v === 0 && t > 3.72) {
    const gx = x + 21, gy = y - 37;
    for (const start of [3.72, 3.94]) {
      const ping = span(t, start, start + 0.38);
      if (arc(ping)) oval(s, gx, gy, 15 * ping, 15 * ping, s.accent, 1.4 * (1 - ping));
    }
    const fog = span(t, 4.12, 4.45) * (1 - span(t, 5.42, 5.95));
    if (!fog) return;
    c.globalAlpha *= fog;
    oval(s, gx, gy, 17, 15, 'rgba(143,199,225,0.48)');
    if (reachGlass > 0.1) oval(s, gx - 4, gy - 4, 1.6, 2.2, s.accent);
    if (reachGlass > 0.3) oval(s, gx + 4, gy - 4, 1.6, 2.2, s.accent);
    c.beginPath();
    c.arc(gx, gy, 9, 0.28, 0.28 + 2.55 * span(reachGlass, 0.36, 1));
    c.strokeStyle = s.accent;
    c.lineWidth = 1.9;
    c.stroke();
  } else if (sleep && !roll) {
    glyph(s, 'z', x - 20, y - 18 - 6 * Math.sin(t * 5), 12, -0.2, purple);
  }
}

function mower(s: ActFrame) {
  const { t, width: w, height: h, variant: v, actor, c } = s;
  const y = h - 18, stop = w * 0.4;
  s.floor(y);
  const at = lerp(5, stop, span(t, 0, 1.58)), kick = arc(span(t, 2.31, 2.8));
  const chase = v >= 2, trip = chase ? span(t, 1.42, 1.9) : 0;
  const turn = span(t, 2.72, 3.21), returnRun = span(t, 3.03, 4.51);
  const leave = span(t, v === 0 ? 3 : 5.44, 6.63);
  const far = w - 29, pivot = stop + 22;
  let mx = at + 25, px = at, py = y, rot = 0, tilt = 0, face = 1;
  let motion: Move = { ...strides(t), ...reach };
  if (!chase) {
    const dead = t > 1.58 && t < 2.8;
    if (dead) motion = { planted:true, lean: 0.5 - arc(span(t, 1.65, 2.28)) * 0.75, shR: 1.4, hipR: kick * 1.6 };
    if (v === 0) {
      mx += leave * (w - stop + 28);
      px = mx - 25;
      if (t > 2.82 && t < 3.7) {
        for (let i = 0; i < 3; i++) {
          const puff = ((t - 2.82) * 1.8 + i / 3) % 1;
          oval(s, mx - 6 - puff * 12, y - 12 - puff * 19, 2 + puff * 4, 2 + puff * 4, '#93a1b5', 1);
        }
      }
    } else if (t >= 2.8) {
      const sore = t < 4.08, shake = Math.sin(t * 28);
      py -= sore ? Math.abs(Math.sin(t * 9)) * 11 : 0;
      px += sore ? -6 : 4 + shake * 1.7;
      motion = sore ? { ...cheer, planted:true, hipR: 1.6, kneeR: 1.1, expression: 'shock' } :
        { ...reach, planted:true, lean: 0.65, hipL: -0.9, hipR: 0.9, crouch: 0.5 + shake * 0.23 };
      if (leave) {
        px = lerp(px, -25, leave);
        motion = strides(t, true);
        face = -1;
      }
    }
  } else {
    const runaway = span(t, 1.58, 2.7), recover = span(t, 3.5, 4.05);
    mx = lerp(mx, far, runaway) - 7 * arc(turn) - (far - pivot) * returnRun ** 2;
    face = t > 3.96 ? -1 : 1;
    rot = trip * (1 - recover) * pi / 2;
    if (v!==2) py += trip * (1 - recover) * 7;
    px -= 10 * returnRun;
    if (trip) motion = { ...wide, hipL: Math.sin(t * 13), kneeR: 1.2, expression: 'shock' };
    if (v === 2) {
      px = lerp(px, -40, span(t, 3.98, 5.96));
      if (t > 3.98) motion = strides(t, true);
      mx = lerp(mx, -40, span(t, 4.51, 6.61));
    } else if (v === 3) {
      mx = lerp(mx, -40, span(t, 4.51, 6.64));
      const jump = span(t, 4, 4.64);
      px = lerp(px, mx - 7, jump);
      py -= arc(jump) * 23 + 6 * jump;
      rot -= jump * pi / 2;
    } else {
      const swing = span(t, 3.92, 4.95), catchIt = arc(span(t, 4.44, 5.07));
      mx = lerp(mx, -49, leave);
      px = lerp(px, mx + 25, swing);
      py -= arc(swing) * 40;
      rot += swing * tau;
      tilt = catchIt * 0.86;
      if (swing === 1) motion = leave ? { ...strides(t), ...reach } :
        { shR: 1.6, elR: 1.15, handR: 'open', expression: 'wink', planted:true };
    }
  }
  const dir = chase ? Math.cos(turn * pi) : 1;
  glyph(s, 'Thinking', w * 0.52, y + 7, 14);
  if (chase) glyph(s, 'L', far + 13, y - 8, 24, arc(turn) * 0.4, purple);
  const holding = !chase ? v === 0 || t < 2.8 || t >= 4.08 && !leave :
    t < 1.58 || v === 4 && (t >= 4.69 && t < 4.95 || !!leave);
  const mountX = mx + dir * (-4 * Math.cos(tilt) + 5 * Math.sin(tilt));
  const mountY = y - 4 * Math.sin(tilt) - 5 * Math.cos(tilt);
  let gripped = false;
  actor(px, py, motion, motion.handR === 'open' ? 0 : face, rot, undefined, undefined, v===2 && !!rot,
    holding ? grip => {
      gripped = true;
      line(s, s.accent, 2, grip.x, grip.y, mountX, mountY);
    } : undefined);
  c.save();
  c.translate(mx, y);
  c.scale(dir, 1);
  c.rotate(tilt);
  if (!gripped) line(s, s.accent, 2, -8, -14, -4, -5);
  line(s, teal, 7, -9, -6, 9, -6);
  line(s, teal, 5, -2, -11, 5, -11);
  for (const dx of [-7, 7]) oval(s, dx, -2, 3.1, 3.1, s.accent);
  if (t < 1.58 || (v === 0 && t > 2.8) || (chase && t < 4.51) || (v === 4 && leave)) {
    for (let i = 0; i < 3; i++) {
      const f = (t * 2 + i / 3) % 1;
      glyph(s, 'ink'[i], -10 - f * 23, -5 - 15 * arc(f), 9, f * tau, teal);
    }
  }
  c.restore();
}

function paint(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor } = s;
  const y = h - 19, stopped = span(t, 0.1, 2.9), caught = span(t, 2.9, 3.37), hide = span(t, 3.46, 3.91);
  s.floor(y);
  const x = lerp(w * 0.5 - 59, w * 0.5 + 16, stopped) + span(t, 5.12, 6.15) * (w / 2 + 15);
  const color = [teal, purple, coral][v];
  glyph(s, 'Thinking', w / 2, y + 6, 15);
  line(s, color, 13, w / 2 - 35, y + 6, w / 2 - 35 + 69 * stopped, y + 6);
  const tip = x + 19 - 27 * hide, ty = y + 6 - 19 * hide;
  line(s, s.accent, 1.7, x + 10 - hide * 17, y - 18, tip + 6, ty - 5, tip + 6, ty);
  line(s, color, 6, tip - 5, ty, tip + 5, ty);
  actor(x, y, { ...(t<2.9 || t>5.12 ? strides(t) : {planted:true}), lean: 0.42 * (1 - caught), shR: 0.67 - hide * 1.5, shL: -0.18,
    expression: caught && !hide ? 'shock' : v === 2 && hide ? 'wink' : undefined }, t>=2.9 && t<5.12 ? 0 : 1);
  if (hide && t < 5.35) {
    for (let i = 0; i <= v; i++) {
      const p = (t * 2 + i / 3) % 1;
      oval(s, x + 9 + p * 17, y - 33 - p * (6 + v * 3), 2 + p * 3, 1.6 + p * 2, color, 1);
    }
  }
}

// Contact poses follow the Slackline Industries trick library. A landing loads the webbing before the rebound.
const combos = [
  ['walk', 'seat', 'feet', 'split', 'feet'],
  ['chest', 'feet', 'chest', 'seat', 'feet'],
  ['back', 'chest', 'back', 'feet', 'split'],
  ['seat', 'spin', 'feet', 'seat', 'spin'],
  ['split', 'seat', 'flip', 'feet', 'flip'],
];

function slackline(s: ActFrame) {
  const { t, width: w, height: h, variant: v, actor } = s;
  const left = 17, right = w - 17, y = h - 36;
  const tie = span(t, 0.12, 1.02), start = span(t, 1.02, 1.56), elapsed = Math.max(0, t - 1.56);
  const index = Math.min(4, Math.floor(elapsed / 0.86)), step = span(elapsed, index * 0.86, (index + 1) * 0.86);
  const move = combos[v][index], previous = combos[v][index - 1];
  const load = Math.cos(step * tau), bounce = arc(step);
  const x = lerp(lerp(left, right, tie), w / 2 + Math.sin(elapsed * 2) * w * 0.12, start);
  const sag = start * (12 * Math.max(0, load) - 2 * Math.max(0, -load));
  const exit = span(t, 5.86, 6.72);
  glyph(s, 'H', left, y + 7, 30);
  glyph(s, 'L', right, y + 7, 30);
  line(s, teal, 2.4, left, y, x, y + sag, lerp(left, right, tie), y);
  oval(s, left, y, 4, 3, honey, 1.7);
  if (tie === 1) oval(s, right, y, 4, 3, honey, 1.7);
  if (!start) {
    actor(x, y + 16, { ...strides(t, true), shL: -0.87, shR: 0.96, lean: 0.32 });
    return;
  }
  const poseWeight = (kind: string) => lerp(previous === kind ? 1 : 0, move === kind ? 1 : 0, step);
  const seat = poseWeight('seat'), chest = poseWeight('chest'), back = poseWeight('back');
  const split = move === 'split' ? bounce : 0;
  const angle = (chest - back) * pi / 2 - (move === 'flip' ? tau * step : 0);
  const py = y + sag + seat * 17 + (chest + back) * 8 - 36 * bounce - arc(start) * 24 + 16 * (1 - start);
  actor(x, lerp(py, -40, exit ** 2), move === 'flip' && bounce > 0.32 ? tuck :
    { ...wide, hipL: 1.52 * (seat + split) + 0.3, hipR: 1.52 * (seat - split) - 0.3,
      shL: -1.6 - 0.62 * load, shR: 1.6 + 0.62 * load, crouch: 0.3 * Math.max(0, load) },
    move === 'spin' && step > 0.5 ? -1 : 1, angle);
}

export function drawSlackExit(s: ActFrame, kind: 'up' | 'side' | 'bow' | 'fall', progress: number) {
  if (!progress) return slackline(s);
  const { width: w, height: h, actor } = s;
  // Sample the exact launch pose without painting another athlete.
  s.c.save();
  s.c.globalAlpha = 0;
  let x = 0, y = 0, angle = 0;
  slackline({ ...s, actor(px, py, _pose, _face, a = 0) { x = px; y = py; angle = a; } });
  s.c.restore();
  const p = progress, y0 = h - 36;
  if (kind === 'fall') {
    actor(x + 8 * Math.sin(p * 10), lerp(y, h + 50, p ** 2), cheer, 1, angle + tau * p);
  } else if (kind === 'side') {
    const px = lerp(x, w + 40, p);
    line(s, teal, 2, 17, y0, px, y - 10 - 11 * arc(p), px + 12, y + 4);
    actor(px, y - 16 * arc(p), wide, 1, angle + pi * p);
  } else if (kind === 'up') {
    if (p < 0.5) line(s, teal, 2, 17, y0, x, y0 + 10 * Math.cos(p * 13), w - 17, y0);
    actor(x, lerp(y, -48, p * (2 - p)), cheer, 1, angle * (1 - p));
  } else {
    const flip = span(p, 0, 0.33), bow = arc(span(p, 0.33, 0.63)), coil = span(p, 0.5, 0.73);
    const run = span(p, 0.67, 1), px = lerp(x, w + 38, run);
    if (coil < 1) line(s, teal, 2, lerp(17, px, coil), y0, lerp(w - 17, px, coil), y0);
    const py = lerp(y, h - 9, flip) - arc(flip) * 16;
    actor(px, py, run ? strides(p * 3, true) : flip < 1 ? tuck : { lean: bow * 1.34 }, 1, angle * (1 - flip) + tau * flip);
    if (coil) for (const dx of [-2, 1]) oval(s, px - 5 + dx, py - 24, 5 * coil, 9 * coil, teal, 1.6);
  }
}

function plank(s: ActFrame) {
  const { t, width: w, height: h, variant: v, actor } = s;
  const y = h - 19, walk = span(t, 0, 1.19), centre = w * 0.47;
  s.floor(y);
  const hit = span(t, 1.21, 1.63), caught = span(t, 1.58, 2.06), help = span(t, 2, 2.5);
  const raise = span(t, 3.15, 3.72), again = span(t, 3.86, 4.24), fling = span(t, 4.16, 5.2);
  const run = span(t, 5.05, 5.96), bridge = span(t, 5.85, 6.24), leave = span(t, 6.16, 7);
  const px = lerp(-14, centre, walk) - 17 * (help - raise) + run * (w - centre - 55);
  const slide = span(t,5.2,5.96);
  const x = lerp(px, w + 28, leave), friend = lerp(-39, centre - 29, walk) - fling * (centre - 63) - 76 * slide;
  const brush = Math.sin(t * 26) * arc(span(t, 2.41, 3.13));
  const turn = hit - raise + again, flat = caught - raise;
  const dir = Math.cos(turn * pi);
  const grip = lerp(px, w - 54, bridge), my = y - 22 + 24 * bridge + 18 * flat;
  const end = grip + lerp(47 * dir, 55, bridge);
  line(s, honey, 5, grip, my, end, my + 4 * Math.sin(t * 5) * (1 - bridge));
  if (arc(hit) || arc(again)) spark(s, centre - 25, y - 23, 11 * (arc(hit) + arc(again)), coral);
  actor(friend, y - (22 + v * 9) * arc(fling), caught ? { ...cheer, expression: 'shock' } : strides(t),
    1, -flat * pi / 2 - (fling<1?fling:0) * (1 + v) * tau, 1.08, teal,!fling && !!flat);
  actor(x, y, { ...(t<2.5 || t>=3.15 ? strides(t, !!run && !leave) : {planted:true}), shR: 1.25 + brush * 0.72, lean: flat * 0.75, crouch: flat,
    expression: again ? 'smile' : caught && !raise ? 'shock' : undefined }, turn > 0.5 && !again ? -1 : 1);
  if (again) for (const d of [-1, 1]) {
    line(s, coral, 2.8, x + 4 * d, y - 37, x + d * 7, y - 38 - 6 * again, x + d * 3, y - 40);
  }
}

function skateboard(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor, c } = s;
  const y = h - 20, ride = span(t, 0, 4.68), exit = span(t, 5, 6.15);
  const x = lerp(6, w - 42, ride) + 84 * exit;
  const ollie = span(t, 0.58, 1.45), trick = span(t, 1.76, 2.86), flip = span(t, 3.76, 4.5);
  const air = arc(ollie) * 21 + arc(trick) * 30 + arc(flip) * 23;
  const manual = v === 1 ? arc(span(t, 1.36, 1.86)) : 0;
  const slide = span(t, 2.68, 2.9) * (1 - span(t, 3.55, 3.91));
  const crash = v === 0 ? span(t, 4.47, 5.58) : 0;
  const grab = v === 2 ? span(t, 4.52, 5.01) : 0;
  const deckY = y - 4 - air - slide * 9;
  glyph(s, 'Thinking', w * 0.36, y + 6, 14);
  const rail = lerp(6, w - 42, 2.86 / 4.68);
  line(s, teal, 2.7, rail - 6, y - 8, rail + w * 0.18, y - 8);
  for (const dx of [0, w * 0.16]) line(s, teal, 2, rail + dx, y - 7, rail + dx, y);
  if (slide > 0.9) spark(s, x - 10, y - 10, 6 * Math.abs(Math.sin(t * 22)));
  c.save();
  c.translate(x + crash * 46 + grab * 10, deckY - grab * 18 - arc(grab) * 11);
  c.rotate(-0.5 * arc(ollie) - manual * 0.46 + grab * pi / 2 + crash * tau);
  // A shove-it turns flat. A kickflip rolls the deck along its length, wheels and all.
  c.scale((1 - slide * 0.62) * Math.cos(pi * (v === 1 ? trick : flip)), Math.cos(tau * (v === 1 ? flip : trick)));
  line(s, coral, 2.6, -13, -3, -10, 0, 10, 0, 13, -3);
  for (const dx of [-8, 8]) oval(s, dx, 2.8, 2.1, 2.1, s.accent);
  c.restore();
  actor(x, deckY - 2 - 4 * arc(trick) + 64 * crash ** 2 + grab * 5, grab ? strides(t) :
    { ...wide, hipL: -0.44, hipR: 0.7, kneeR: 0.46, crouch: air / 42, lean: manual * -0.4,
      expression: crash ? 'shock' : undefined }, v === 2 && trick > 0.5 ? -1 : 1, crash * tau);
}

function gym(s: ActFrame) {
  const { t, width: w, height: h, actor, variant: v } = s;
  const base = h - 16, middle = base - 45, upper = base - 90, x = w / 2;
  s.floor(base+3);
  s.floor(middle,x+1,w-8);
  s.floor(upper,x-70,w-8);
  s.floor(base);
  const reachUp = span(t, 0.26, 0.76), rep = Math.sin(t * 6.7), accident = span(t, 2.65, 3.46);
  const point = span(t, 3.88, 4.22), climb = v === 1 ? span(t, 4.38, 5.75) : 0;
  const shove = v === 2 ? arc(span(t, 4.66, 5.31)) : 0, leave = span(t, 5.85, 7.1);
  const laugh = v === 0 ? point : 0, panic = v === 1 ? span(t, 5.16, 6.78) : 0;
  const ax = lerp(x - 49, w + 32, panic || leave), bx = lerp(x + 29 - 5 * accident, w + 45, leave);
  const cx = lerp(x - 5 - 14 * shove, w + 23, leave);
  for (const [i, yy] of [upper, middle, base].entries()) {
    glyph(s, ['Training', 'Thinking', 'Stretch'][i], x - 14, yy + 7, 13);
  }
  const plate = span(t, 0, 0.62), bar = base - 18 - 3.6 * rep + 13 * accident;
  const benchPose = { ...neutralPose, hipR: .7, kneeR: 1.6 };
  const shoulder = rig(benchPose, false).arms[0].start;
  const pivot = rotationPivot(benchPose);
  // The bench rotates the body's local x axis down and its y axis sideways.
  const grip = (base + 3) - pivot - bar - shoulder.x;
  const left = armToward(grip, -2);
  const right = armToward(grip, 2);
  glyph(s, 'M', x + 4, base - 5, 22, plate * pi / 2, teal);
  line(s, honey, 2.4, x - 14, bar, x + 24, bar);
  for (const dx of [-13, 23]) line(s, honey, 5.5, x + dx, bar - 4, x + dx, bar + 4);
  glyph(s, 'l', x + 6, bar, 16, pi / 2, honey);
  const pullY = lerp(upper + 7, base - 10, v === 0 ? accident ** 2 : 0);
  glyph(s, 'H', x + 19, pullY, 17, v === 0 ? accident * pi : 0, coral);
  const lift = 6 * (1 + rep) * reachUp * (1 - accident);
  const middleY = lerp(middle,base,accident**2);
  const ladderX = x+22;
  if (v===1) {
    for (const dx of [-6,6]) line(s,teal,1.7,ladderX+dx,upper,ladderX+dx,base);
    for (let y=upper+6;y<base;y+=8) line(s,teal,1.7,ladderX-6,y,ladderX+6,y);
  }
  const trainerX = climb ? lerp(ladderX,bx,leave) : bx+shove*12;
  const fist = Math.sin(t * 21);
  actor(trainerX, lerp(middleY,upper,climb),
    point ? { ...strides(t, true), shR: 1.85 + 0.45 * fist, elR: -1, expression: 'shock' } :
      { shL: -2.91, shR: 2.91, elL: -lift * 0.09, elR: lift * 0.09, kneeR: 0.74 },
    climb ? 1 : -1, v === 0 ? -.6 * arc(accident) : 0, 1, purple);
  const benchY = base + 3 - pivot;
  if (!point) s.floor(benchY+1.4,cx-8,cx+21);
  actor(cx - 18 * point, lerp(base+3,base,point),
    point ? { ...strides(t, true), shR: 1.7 - fist * 0.56, elR: -0.9, expression: 'shock' } :
      { ...benchPose, shL: left.shoulder, shR: right.shoulder,
        elL: left.elbow, elR: right.elbow }, point ? 1 : -1, pi / 2 * (1 - point), 1, teal);
  actor(ax, upper, panic || leave ? strides(t, true) :
    { lean: 0.24 + laugh*.66, shL: -1.4, shR: 1.95 + 0.58 * fist, elR: -1.24, hipL: -0.45 + laugh * fist,
      kneeR: laugh * 1.55, handR: laugh ? 'point' : undefined, expression: laugh ? 'laugh' : 'smile' }, 1, 0, 1);
  const fx = ax + 9 + 13 * panic, fy = upper - 24 - 7 * Math.sin(t * 4) - 29 * arc(panic);
  if (!laugh) {
    line(s, honey, 6, fx - 4, fy, fx + 4, fy);
    line(s, coral, 2, fx - 6, fy + 1, fx + 6, fy + 1);
    line(s, teal, 1.6, fx - 5, fy - 1, fx + 5, fy - 1);
  } else {
    if (fist>.7) spark(s, ax+24, upper+6, 3, honey);
  }
  if (v && accident && !point) oval(s, lerp(x - 25, bx, accident), upper - 25 + 67 * accident ** 2, 3.5, 3, honey);
}

export function drawPeek(s: ActFrame, frame: number, withdraw = 0) {
  if (!s.rows) return;
  const [top,eyes,side,,bottom] = s.rows;
  const p = hideSample(frame);
  const middle = (row: TextRow, k: number) => lerp(row.left,row.right,k);
  if (p.beat === 'peek') { p.x += middle(eyes,.57)-145; p.y += eyes.top-62; }
  else if (p.beat === 'take') { p.x += side.right-158; p.y += side.bottom-96; }
  else if (p.beat === 'hang') {
    const x = middle(bottom,.55), y = bottom.bottom;
    line(s,s.accent,1.5,x,y-5,x,y);
    p.x += x-126; p.y += y-140;
  } else if (p.beat === 'wave') { p.x += middle(top,.37)-99; p.y += top.top-26; }
  if (withdraw) {
    const head = p.parts.head[0];
    const x = head[0]*p.scale, y = head[1]*p.scale;
    p.x += (x*Math.cos(p.rotation)-y*Math.sin(p.rotation))*withdraw;
    p.y += (x*Math.sin(p.rotation)+y*Math.cos(p.rotation))*withdraw;
    p.scale *= 1-withdraw;
  }
  paintSample(s.c,p,s.muse ?? 'frog');
  return p.order.length ? {x:p.x,y:p.y} : undefined;
}

function peek(s: ActFrame) {
  drawPeek(s,Math.floor(s.t*24+1e-7));
}

function boxing(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor } = s;
  const y = h - 18, x = w / 2, enter = span(t, 0, 0.92), beat = Math.sin(t * 14);
  s.floor(y);
  const trade = span(t, 1.85, 2.12) * (1 - span(t, 2.88, 3.12)), wind = arc(span(t, 2.94, 3.56));
  const punch = span(t, 3.33, 3.63), drop = span(t, 3.6, 4.28), exit = span(t, 5.39, 6.82);
  const miss = v === 0, medic = v === 1, carry = v === 2, accident = v > 1;
  const pickup = span(t, 4.62, 5.33), tumble = v >= 3 ? span(t, 4.36, 5.45) : 0;
  const a = lerp(-15, x - 13, enter) + trade * beat * 4 - wind * 4 + punch * 5;
  const b = lerp(w + 15, x + 13, enter) + trade * beat * 4 + (miss ? punch * 10 : 0);
  if (!drop) {
    for (const side of [1, -1]) {
      const px = side > 0 ? a : b, jab = Math.max(0, side * beat) * trade;
      const bounce = side < 0 ? Math.abs(beat) * .4 : 0;
      const pump = t < 1.88 && side > 0 ? beat * 0.67 : 0;
      const swing = side > 0 ? punch : 0;
      actor(px, y - bounce, { ...strides(t), gait:'slide', hipL: 0.54, hipR: -0.53, shL: 0.33 + pump, elL: -1.8,
        shR: 0.8 + jab - wind + swing, elR: -1.84 + 1.8 * (jab + swing), lean: jab * 0.32 - wind * 0.35,crouch:side<0?.13*Math.abs(beat):0,
        gloves:side>0?coral:purple },
        side, 0, 1.07, side > 0 ? s.accent : teal);
    }
    if (arc(punch) && !miss) spark(s, b - 4, y - (accident ? 14 : 29), arc(punch) * 13);
    return;
  }
  const haul = lerp(miss ? b : a, miss ? a + 26 : b - 4, pickup);
  const leadX = lerp(medic ? a : haul, medic || v === 4 ? -48 : w + 63, exit);
  const jump = v === 3 ? (h - y + 48) * span(leadX,w-12,w+35)**2 : 0;
  const shocked = accident && !pickup;
  const winner: Move = exit ? strides(t, true) : shocked ? { shL: 0.92, shR: 0.71, elL: -2.4, elR: -2.25, gloves:coral, expression: 'shock' } :
    pickup && (miss || carry) ? { ...reach, lean: arc(pickup), crouch: arc(pickup) } : cheer;
  actor(leadX, y + jump, winner, miss || medic || v === 4 ? -1 : 1, v === 3 ? exit * pi : 0, 1.08, miss ? teal : s.accent);
  const downX = miss ? a : b;
  const fallenX = lerp(downX, miss ? leadX - 26 : carry ? leadX : w + 46, miss || carry ? pickup : exit);
  const falling = v===3 ? span(fallenX+28*tumble,w-12,w+35) : 0;
  const fallenY = y - (carry ? 19 : medic ? 11 : 0) * pickup + (h-y+44)*falling**2;
  if (carry && pickup) line(s,honey,3,fallenX-20,fallenY,fallenX+16,fallenY);
  actor(fallenX + 28 * tumble, fallenY, accident && drop < 0.6 ? tuck : wide, 1,
    drop * (miss ? -2.5 * pi : pi / 2) + tumble * tau, 1.06, miss ? s.accent : teal,!falling);
  if (medic) {
    const arrive = span(t, 4.04, 4.85), stretcher = lerp(w + 31, fallenX, arrive);
    line(s, honey, 3, stretcher - 24, fallenY, stretcher + 24, fallenY);
    for (const d of [-1, 1]) actor(stretcher + 22 * d, y, { ...strides(t, true), ...reach },
      exit ? 1 : -1, 0, 0.72, purple);
  }
}

function ballet(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor } = s;
  const y = h - 13, x = lerp(16, w - 32, span(t, 0, 4.35)), count = t * (1.2 + v * 0.13);
  const leap = arc(count % 1), pirouette = span(t, 1.6, 2.87), bow = arc(span(t, 4.13, 4.83));
  const exit = span(t, 4.85, 5.82), spin = Math.cos(pirouette * tau * (v + 1));
  const px = lerp(x, w + 29, exit), py = y - leap * (v === 1 ? 22 : 11) * (1 - bow) - arc(exit) * 22;
  const leg = v === 2 ? 1.37 * Math.sin(t * 6) : 1.31 * leap;
  actor(px, py, { shL: -2.52 + 0.7 * leap, shR: 2.52 - 0.7 * leap, elL: 1.2, elR: -1.2,
    hipL: -leg, hipR: v === 1 ? leg : 0.18, lean: bow * 1.1, expression: 'smile' },
    spin > 0 ? 1 : -1, v === 0 ? exit * tau : 0);
  const hem = 8 + 5 * Math.abs(spin);
  for (const offset of [-1, 0, 1]) line(s, purple, 2.6, px + offset * 4, py - 19, px + offset * hem, py - 13);
  line(s, purple, 2.3, px - hem, py - 13, px + hem, py - 13);
}

function twist(s: ActFrame) {
  const { width: w, height: h, t, variant: v, actor } = s;
  const y = h - 13, intro = span(t, 0, 0.78), exit = span(t, 4.86, 5.85);
  for (const side of [-1, 1]) {
    const phase = t * (9 + v) + (side > 0 ? v * 1.35 : 0), sway = Math.sin(phase);
    const sweep = span(t, 1.57 + side * 0.2, 2.42 + side * 0.2);
    const x = w / 2 + side * lerp(w / 2 + 19, 23 + 7 * Math.cos(t * 4), intro * (1 - exit));
    const py = y - (v === 1 ? 7 : 3) * Math.abs(sway);
    const eyes = sweep > 0 && sweep < 1;
    actor(x, py, { hipL: 0.44 + sway * 0.59, hipR: -0.44 + sway * 0.59, kneeL: 0.44, kneeR: -0.44,
      crouch: 0.3 + 0.25 * sway, shL: -1.24 - sway * 0.83, shR: eyes ? 1.7 : 1.14 + sway,
      elR: eyes ? -1.68 : -0.67, lean: 0.16 * sway, expression: 'smile' }, -side, 0, 1.1, side > 0 ? teal : s.accent);
    if (eyes) for (const d of [-1, 1]) {
      const fx = x + side * lerp(-11, 7, sweep);
      line(s, honey, 1.6, fx - 4 * side, py - 28, fx, py - 32 + d * 2);
    }
    for (const d of [-1, 1]) oval(s, x + d * 5 + sway * 5, py - 1, 4.3, 1.8, honey, 0, sway * 0.28);
  }
}

function act(draw: Act['draw'], seconds: number, variants: number, minWidth: number, minHeight: number,
  scroll: Act['scroll'], exit: Act['exit'], preview: number[] = []) {
  return { seconds, variants, minWidth, minHeight, scroll, exit, preview,
    draw(s: ActFrame) {
      if (s.t >= seconds) return;
      s.c.save();
      s.c.lineCap = 'round';
      s.c.lineJoin = 'round';
      draw(s);
      s.c.restore();
    } };
}

// Keep the scene, its room requirement, scroll reaction and reply exit together.
const catalog = {
  bow: act(bow, 4.7, 3, 120, 82, 'drop', 'fall', [1, 2]),
  ape: act(ape, 5.35, 3, 144, 122, 'chase', 'fall', [1, 2]),
  dynamite: act(dynamite, 6, 3, 174, 104, 'chase', 'run', [0, 1, 2]),
  soccer: act(soccer, 6.15, 3, 128, 98, 'chase', 'jump', [1, 2]),
  broom: act(broom, 5.5, 3, 166, 80, 'drop', 'run', [1, 2]),
  vault: act(vault, 7, 3, 186, 115, 'chase', 'jump', [1, 2]),
  sit: act(sit, 6.35, 3, 130, 99, 'drop', 'fall', [0]),
  mower: act(mower, 6.63, 5, 178, 112, 'ride', 'run'),
  paint: act(paint, 6.15, 3, 180, 80, 'drop', 'run', [1, 2]),
  slackline: act(slackline, 6.72, 5, 158, 126, 'chase', 'jump', [0, 1, 2, 3, 4]),
  plank: act(plank, 7, 3, 182, 105, 'pair', 'run', [1, 2]),
  skateboard: act(skateboard, 6.15, 3, 194, 102, 'ride', 'jump', [0, 1, 2]),
  gym: act(gym, 7.1, 3, 160, 161, 'pair', 'run'),
  peek: act(peek, 260 / 24, 1, 86, 134, 'drop', 'wire'),
  boxing: act(boxing, 6.82, 5, 170, 93, 'pair', 'run'),
  ballet: act(ballet, 5.82, 3, 160, 103, 'chase', 'jump', [0, 1, 2]),
  twist: act(twist, 5.85, 3, 135, 80, 'pair', 'run', [0, 1, 2]),
};

export const acts: Record<string, Act> = catalog;
export const durations: Record<string, number> = Object.fromEntries(Object.entries(catalog).map(([key, a]) => [key, a.seconds]));
export const previewVariants: Record<string, number[]> = Object.fromEntries(Object.entries(catalog).map(([key, a]) => [key, a.preview]));
