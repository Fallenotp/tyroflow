import { head, museColor, type Expression } from './muses';

export type Point = { x: number; y: number };
type Hand = 'point' | 'thumb' | 'open' | 'peace' | 'fist';
type Limb = { start: Point; joint: Point; end: Point };

export type Pose = {
  hipL: number; hipR: number; kneeL: number; kneeR: number;
  shL: number; shR: number; elL: number; elR: number;
  lean: number; crouch: number;
  lumbar?: number; thoracic?: number; cervical?: number; toes?: number;
  handL?: Hand; handR?: Hand; expression?: Expression; planted?: boolean;
  gait?: 'walk' | 'run' | 'sprint' | 'slide' | 'glide'; distance?: number; headOnly?: boolean; gloves?: string;
};

export const neutralPose: Pose = {
  hipL: .12, hipR: -.12, kneeL: 0, kneeR: 0, shL: .25, shR: -.25,
  elL: .2, elR: -.2, lean: 0, crouch: 0,
};

const unit = .63;
const armLength = 9.5 * unit, legLength = 11 * unit, radius = 7 * unit;
const width = 4.6 / 1.35 * unit, mitten = 4.2 / 1.35 * unit;
const tau = 2 * Math.PI, rad = Math.PI / 180;
const clamp = (n: number, from: number, to: number) => Math.max(from, Math.min(to, n));
const move = (p: Point, angle: number, length: number) => ({
  x: p.x + Math.sin(angle) * length, y: p.y + Math.cos(angle) * length,
});
const jointed = (start: Point, first: number, second: number, length: number): Limb => {
  const joint = move(start, first, length);
  return { start, joint, end: move(joint, second, length) };
};

export function armToward(x: number, y: number) {
  const halfBend = Math.acos(Math.min(1, Math.hypot(x, y) / (2 * armLength)));
  return { shoulder: Math.atan2(x, y) - halfBend, elbow: 2 * halfBend };
}

export const rotationPivot = (p: Pose) => 12.825 - p.crouch * 6;

export function rig(p: Pose, front: boolean) {
  const toes = p.toes ?? 0;
  const lumbar = clamp(p.lumbar ?? p.lean * .43, -35 * rad, 25 * rad);
  const thoracic = lumbar + clamp(p.thoracic ?? p.lean * .57, -30 * rad, 25 * rad);
  const cervical = thoracic + clamp(p.cervical ?? -p.lean * .82, -50 * rad, 60 * rad);
  const hip = { x: front ? 0 : -3 * p.crouch, y: -2 * legLength - 1.5 + 5 * p.crouch };
  const gait = !front && p.gait && p.distance !== undefined ? strideFeet(p.gait,p.distance) : undefined;
  if (gait) { hip.x = 0; hip.y = -gait.height-1.5; }
  const leg = (side: number, thigh: number, knee: number) => {
    const angle = -lumbar + clamp(thigh + lumbar, -20 * rad, 120 * rad);
    const fold = clamp(Math.abs(knee), 0, 2.4434609);
    if (front) {
      const start = { x: hip.x + side * 3 * unit, y: hip.y };
      const first = side * (fold / 2 + .08);
      return jointed(start, first, first - side * fold, legLength);
    }
    const root = { x:hip.x+(side<0?-2.8:1.1), y:hip.y };
    return jointed(root, angle, angle - fold, legLength);
  };
  const legs = gait ? gait.feet.map(end => {
    const dx = end.x-hip.x, dy = end.y-hip.y;
    const axis = Math.atan2(dx,dy), reach = Math.hypot(dx,dy);
    const first = axis+Math.acos(Math.min(1,reach/(2*legLength)));
    return {start:hip,joint:move(hip,first,legLength),end};
  }) : [leg(-1, p.hipL, p.kneeL), leg(1, p.hipR, p.kneeR)];
  if (!front && !(gait && (p.gait === 'sprint' || p.gait === 'glide'))) {
    const [far,near] = legs;
    const segmentGap = (p: Point,a: Point,b: Point) => {
      const x=b.x-a.x, y=b.y-a.y;
      const k=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y),0,1);
      return Math.hypot(p.x-a.x-k*x,p.y-a.y-k*y);
    };
    const clearance = (a: Limb,b: Limb) => Math.max(...[a.joint,a.end].map(p=>
      Math.min(segmentGap(p,b.start,b.joint),segmentGap(p,b.joint,b.end))));
    const gap = Math.max(clearance(far,near),clearance(near,far));
    if (gap<3.2) {
      const shift = (dx: number) => {
        const move = ({x,y}: Point) => ({x:x+dx,y});
        return {start:move(far.start),joint:move(far.joint),end:move(far.end)};
      };
      const left = shift(gap-5.1), right = shift(5.1-gap);
      legs[0] = clearance(left,near)>=clearance(right,near) ? left : right;
    }
  }
  if (p.planted && !gait) {
    const offset = -1.5 - Math.max(...legs.map(({end}) => end.y));
    const moved = new Set(legs.flatMap(({start, joint, end}) => [start, joint, end]));
    moved.add(hip);
    for (const point of moved) point.y += offset;
  }
  const back = move(hip, Math.PI - lumbar, 9 * unit);
  const shoulders = move(back, Math.PI - thoracic, 10 * unit);
  const neck = move(shoulders, Math.PI - cervical, 6 * unit);
  const crown = move(neck, Math.PI - cervical, radius - .6);
  const arm = (side: number, shoulder: number, elbow: number) => {
    const fold = clamp(Math.abs(elbow), 0, 2.5307274);
    const sign = front ? side : 1;
    const aim = front ? side*Math.abs(shoulder) : shoulder;
    const wrapped = (sign*(aim+thoracic)+3*Math.PI)%tau-Math.PI;
    const relative = wrapped < -120*rad ? wrapped+tau : wrapped;
    const first = -thoracic+sign*clamp(relative,-60*rad,Math.PI-1e-7);
    const start = { x: shoulders.x + (front ? side * 6 * unit : 0), y: shoulders.y + unit };
    const limb = jointed(start,first,first+sign*fold,armLength);
    if (front || side < 0 || limb.end.y < back.y-1 || limb.end.y > hip.y+2 ||
        Math.abs(limb.end.x-hip.x) > 3.6 || Math.abs(limb.joint.x-back.x) > 5.3) return limb;
    const dir = limb.end.x < hip.x ? -1 : 1;
    const reach = armToward(hip.x + dir * 5.6 - start.x,limb.end.y-start.y);
    const outside = -thoracic+clamp(reach.shoulder+thoracic,-60*rad,Math.PI-1e-7);
    return jointed(start,outside,outside+Math.min(2.53,reach.elbow),armLength);
  };
  return { hip, back, shoulders, neck, crown, toes, legs, gait, arms: [arm(-1, p.shL, p.elL), arm(1, p.shR, p.elR)] };
}

const ease = (u: number) => u * u * (3 - 2 * u);

export function strideFeet(kind: NonNullable<Pose['gait']>, distance: number) {
  const sprint = kind === 'sprint', glide = kind === 'glide';
  const run = kind === 'run' || sprint;
  const stride = sprint ? 28 : glide ? 24 : run ? 22 : 18;
  const stance = run ? .42 : .60;
  const lap = ((distance/stride)%1+1)%1;
  const rise = Math.cos(lap*4*Math.PI);
  const height = sprint ? 11.5-.55*rise : glide ? 11.45-.65*rise : run ? 11.55-.45*rise : 12.25-.4*rise;
  const pins: (number | null)[] = [];
  const rolls: number[] = [];
  const feet = [0,.5].map(offset => {
    const q = (lap+offset)%1, swing = Math.max(0,(q-stance)/(1-stance));
    const x = stride*(stance/2-q+ease(swing));
    const flight = Math.sin(Math.PI*swing)**2;
    const lift = (sprint ? 7.2 : glide ? 6.5 : run ? 5 : 3.5)*flight;
    const roll = glide ? .34 - .54*flight : kind === 'slide' ? (swing ? -.2 : .34) : 0;
    rolls.push(roll);
    pins.push(swing ? null : x);
    return {x,y:-1.5-lift-(roll>0 ? Math.sin(roll)*1.35 : 0)};
  });
  return {height,feet,pins,rolls};
}


export function jumpPose(phase: 'wind' | 'push' | 'air' | 'land', progress: number): Pose {
  const k = ease(progress);
  const load = phase === 'wind' ? k : phase === 'push' ? 1 - k : phase === 'land' ? Math.sin(Math.PI * k) * .72 : 0;
  const swing = phase === 'wind' ? -.8 * k : phase === 'push' ? -.8 + 3.75 * k
    : phase === 'air' ? 2.95 - 1.6 * k : 1.35 * (1 - k);
  return {
    ...neutralPose, hipL: .63 * load, hipR: .63 * load, kneeL: 1.28 * load, kneeR: 1.28 * load,
    shL: swing, shR: swing, elL: .25 * load, elR: .25 * load, lean: .73 * load, crouch: load,
    cervical: -.45 * load,
    planted: phase === 'wind' || phase === 'land',
    toes: phase === 'push' ? 1.2 * k : phase === 'air' ? 1.2 - .75 * k : phase === 'land' ? .45 * (1 - k) : 0,
  };
}

// Scene jumps that use a fixed animation arc keep the guide's 8-frame wind-up,
// 4-frame push, straight flight, and 8-frame landing within their existing timing.
export function jumpPoseAt(progress: number): Pose {
  const frame = clamp(progress, 0, 1) * 32;
  if (frame < 8) return jumpPose('wind', frame / 8);
  if (frame < 12) return jumpPose('push', (frame - 8) / 4);
  if (frame < 24) return jumpPose('air', (frame - 12) / 12);
  return jumpPose('land', (frame - 24) / 8);
}

const path = (c: CanvasRenderingContext2D, points: Point[], thickness: number, ink: string) => {
  c.beginPath();
  c.moveTo(points[0].x, points[0].y);
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i];
    const d = points[i + 1], e = points[Math.min(i + 2, points.length - 1)];
    c.bezierCurveTo(b.x + (d.x - a.x) / 6, b.y + (d.y - a.y) / 6,
      d.x - (e.x - b.x) / 6, d.y - (e.y - b.y) / 6, d.x, d.y);
  }
  c.lineWidth = thickness;
  c.strokeStyle = ink;
  c.stroke();
};

function oval(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, ink: string) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, tau);
  c.fillStyle = ink;
  c.fill();
}

export function drawMuseHand(c: CanvasRenderingContext2D, end: Point, joint: Point, side: number, kind: Hand | undefined, ink: string) {
  if (!kind) {
    oval(c, end.x, end.y, mitten, mitten, ink);
    return;
  }
  const edge = '#171823';
  c.save();
  c.translate(end.x, end.y);
  c.lineCap = 'round';
  const line = (w: number, x1: number, y1: number, x2: number, y2: number, color = ink) =>
    path(c, [{x: x1, y: y1}, {x: x2, y: y2}], w, color);
  if (kind === 'point') {
    c.rotate(Math.atan2(end.y - joint.y, end.x - joint.x));
    oval(c, .7, .25, 1.7, 1.5, ink);
    line(1.12, .55, -.92, 4.6, -.93);
    oval(c, 2.05, .27, .85, .54, ink);
    oval(c, 1.8, 1.16, .72, .54, ink);
    line(.78, .2, -.15, 1.6, .32);
    line(.22, 1.5, .64, 2.1, .72, edge);
  } else {
    c.scale(side, 1);
    oval(c, 0, -.35, 1.92, 1.76, ink);
    if (kind === 'thumb' || kind === 'fist') {
      for (const [y, r] of [[-1.38, 1.27], [-.41, 1.48], [.58, 1.19]]) oval(c, -.8, y, r, .65, ink);
      if (kind === 'thumb') line(1.68, .79, -.84, .92, -3.55);
      else line(1.2, .89, .47, -.39, .81);
      for (const y of [-.88, .1]) line(.22, -1.89, y, -.75, y + .14, edge);
    } else {
      line(1.13, -.98, -.26, -2.79, -1.42);
      line(1.09, -.95, -1.23, -1.65, -3.68);
      line(1.09, 0, -1.39, .1, -3.96);
      if (kind === 'open') line(1.09, .95, -1.17, 1.55, -3.52);
      else oval(c, 1.15, -1.22, .86, .55, ink);
      c.fillStyle = edge;
      for (const [x, deep] of [[-.5, -1.39], [.48, -1.06]]) {
        c.beginPath();
        c.moveTo(x - .12, -1.95);
        c.lineTo(x + .12, -1.95);
        c.lineTo(x, deep);
        c.closePath();
        c.fill();
      }
    }
  }
  c.restore();
}

export function drawMuse(c: CanvasRenderingContext2D, p: Pose, front: boolean, muse: string, geometry = rig(p,front)) {
  const {hip, back, shoulders, neck, crown, toes, arms, legs, gait} = geometry;
  const mask = () => {
    c.save();
    c.translate(crown.x,crown.y);
    c.scale(radius/5.6,radius/5.6);
    head(c,muse,p.expression);
    c.restore();
  };
  if (p.headOnly) { mask(); return arms[1].end; }
  const ink = museColor(muse);
  const far = `color-mix(in srgb, ${ink} 68%, black)`;
  const pale = muse === 'round' || muse === 'astronaut';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const limb = ({start, joint, end}: Limb, thickness: number, color: string) => {
    const bend = { x: 1.15 * joint.x - .075 * (start.x + end.x), y: 1.15 * joint.y - .075 * (start.y + end.y) };
    if (pale) path(c, [start, bend, end], thickness + .6, '#535867');
    path(c, [start, bend, end], thickness, color);
  };
  const leg = (index: number, color: string) => {
    limb(legs[index], !index && !front ? width * .93 : width, color);
    const {end} = legs[index];
    c.save();
    c.translate(end.x, end.y);
    const roll = gait?.rolls[index] ?? (!front && !p.planted ? toes : 0);
    if (roll) c.rotate(roll);
    const x = front ? (index ? .8 : -.8) : 1.2;
    if (pale) oval(c, x, -.29 + roll * .24, 2.88, 1.79, '#535867');
    oval(c, x, roll * .24, 2.6, 1.49, color);
    c.restore();
  };
  const arm = (index: number, color: string) => {
    limb(arms[index], (index || front ? .95 : .88) * width, color);
    const {end, joint} = arms[index];
    if (p.gloves) oval(c,end.x,end.y,2.9,2.9,index || front ? p.gloves :
      `color-mix(in srgb, ${p.gloves} 76%, black)`);
    else drawMuseHand(c, end, joint, index ? 1 : -1, index ? p.handR : p.handL, color);
  };
  arm(0, front ? ink : far);
  leg(0, front ? ink : far);
  if (pale) path(c, [hip, back, shoulders, neck, crown], width * 1.1 + .6, '#535867');
  path(c, [hip, back, shoulders, neck, crown], width * 1.1, ink);
  if (front) {
    path(c, [arms[0].start, arms[1].start], width, ink);
  }
  path(c, [legs[0].start, hip, legs[1].start], width, ink);
  mask();
  leg(1, ink);
  arm(1, ink);
  return arms[1].end;
}
