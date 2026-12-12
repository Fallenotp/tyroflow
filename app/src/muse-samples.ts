import { head, museColor } from './muses';

type Point = [number, number];
type Part = 'head' | 'body' | 'arm0' | 'arm1' | 'leg0' | 'leg1' | 'hand0' | 'hand1';
type Facing = 'front' | 'side right' | 'side left' | 'three-quarter';
export type Sample = {
  frame: number; beat: string; face: Facing; end: number; exit: number; x: number; y: number;
  scale: number; rotation: number; tilt: number; wrist: number; open: boolean;
  shade: number; weight: number; parts: Record<Part, Point[]>; order: Part[];
  bend: [number, number]; fold: [number, number];
  ground?: number; pins: Record<number, number>; air?: boolean; line?: number[];
};

const {PI, sin, cos, min, max} = Math, rad = PI / 180, S = .72;
const order: Part[] = ['arm0', 'leg0', 'body', 'head', 'leg1', 'arm1'];
const clamp = (x: number) => max(0, min(1, x));
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const at = (f: number, ...keys: [number, number][]) => {
  for (let i = 1; i < keys.length; i++) {
    const [a, x] = keys[i - 1], [b, y] = keys[i];
    if (f <= b) return x + (y - x) * ease((f - a) / (b - a));
  }
  return keys[keys.length - 1][1];
};
const step = ([x, y]: Point, a: number, l: number): Point => [x + l * sin(a * rad), y - l * cos(a * rad)];
const down = (p: Point, a: number, l: number) => step(p, 180 - a, l);

function ik([x, y]: Point, target: Point, length: number, bend: number): [Point, Point] {
  const dx = target[0] - x, dy = target[1] - y;
  const d = Math.hypot(dx,dy) || .01, reach = min(d,2*length-.01);
  const ux = dx/d, uy = dy/d, height = Math.sqrt(max(0,length*length-reach*reach/4));
  const sign = -uy*bend < 0 ? -1 : 1;
  const end: Point = [x+ux*reach,y+uy*reach];
  return [[(x+end[0])/2-uy*height*sign,(y+end[1])/2+ux*height*sign],end];
}

const foot = (x: number, floor: number, roll = 0, side = 1): [Point, Point] => {
  const dx = side * 5 * cos(roll * rad), dy = 5 * sin(roll * rad);
  const y = floor - 1.5 - max(0, dy);
  return [[x, y], [x + dx, y + dy]];
};
const wave = (f: number) => 24 * sin(f * PI / 5) * ease(f / 2);

function sample(f: number, beat: string, face: Facing, end: number): Sample {
  return {frame:f, beat, face, end, exit:min(end, f + 3 - f % 4), x:160, y:86, scale:S, rotation:0, tilt:0, wrist:0,
    open:false, shade:face === 'front' ? 1 : .76, weight:face === 'front' ? 1 : .93, order:order.slice(),
    parts:{head:[],body:[],arm0:[],arm1:[],leg0:[],leg1:[],hand0:[],hand1:[]}, bend:[1,1], fold:[1,1], pins:{}};
}

function rig(p: Sample, [a,b,c]: number[], feet: Point[][], arms: number[][], chest = 0, pelvis = 0, lift = 0) {
  const hip: Point = [0, 0], mid = step(hip, a, 9), sh = step(mid, a + b, 10);
  const neck = step(sh, a + b + c, 6), crown = step(neck, a + b + c, 7);
  p.parts.body = [hip, mid, sh, neck, crown];
  p.parts.head = [crown];
  p.fold = chest >= .5 ? [-1, 1] : [1, 1];
  p.bend = pelvis >= .5 ? [-1, 1] : [1, 1];
  for (const i of [0, 1] as const) {
    const side = i * 2 - 1, root: Point = [side * 3 * pelvis, 0];
    const [ankle, toe] = feet[i], [knee] = ik(root, ankle, 11, p.bend[i]);
    p.parts[`leg${i}`] = [root, knee, ankle, toe];
    const start: Point = [sh[0] + side * 6 * chest, sh[1] - (i ? lift : 0)];
    const [upper, bend] = arms[i], elbow = down(start, upper, 9.5);
    const wrist = down(elbow, upper + p.fold[i] * bend, 9.5);
    p.parts[`arm${i}`] = [start, elbow, wrist];
    p.parts[`hand${i}`] = [wrist];
  }
  if (!p.scale) p.order = [];
  return p;
}

const hideBeats: [number, string, Facing][] = [
  [9,'behind','front'], [52,'peek','front'], [71,'behind','front'],
  [122,'take','front'], [139,'behind','side right'], [190,'hang','side right'],
  [213,'behind','front'], [251,'wave','front'], [259,'behind','front'],
];
export function hideSample(f: number): Sample {
  const [end, beat, face] = hideBeats.find(([n]) => f <= n) ?? hideBeats[8];
  const p = sample(f, beat, face, end);
  const front = Number(face === 'front'), arms = [[-15,16],[20,20]];
  let neck = 0;
  if (beat === 'peek') {
    const u = at(f, [9,0],[18,.8],[26,1],[50,1],[53,0]);
    p.scale *= min(1,2*u+.09);
    p.x = 145 + 2 * sin((f-15)*.19);
    p.y = 53 + 31*p.scale - 1.4*u + .35*sin(f*.55);
    neck = at(f,[10,0],[27,0],[32,-9],[45,-9],[50,3],[53,0]);
    p.order = ['head'];
  } else if (beat === 'take') {
    const u = at(f,[71,0],[84,1],[96,1],[99,.28],[104,.28],[106,1.14],[119,1.14],[123,0]);
    p.scale *= max(.70,min(1,u*4+.12));
    p.tilt = at(f,[72,0],[86,12],[96,12],[99,-14],[104,-14],[106,19],[111,8],[120,8],[123,0]);
    p.x = 158+(12+4*u)*p.scale;
    p.y = 93+32*p.scale-4*u;
    neck = 9*u;
    arms[0] = [-113,54];
    p.order = p.scale >= .6 ? ['head','hand0'] : ['head'];
  } else if (beat === 'hang') {
    const u = at(f,[139,0],[150,1],[188,1],[191,0]);
    p.scale *= u;
    const swing = 17*rad*sin((f-147)/24*Math.sqrt(9.81/(.6*1.75)))*u;
    p.rotation = PI+swing;
    p.x = 126-sin(swing)*21*p.scale;
    p.y = 140+cos(swing)*21*p.scale;
    arms[0] = [166+6*sin(f*.22),58];
    arms[1] = [112+9*sin(f*.22-.8),25];
    neck = 4*sin((f-149)*.13);
  } else if (beat === 'wave') {
    const u = at(f,[213,0],[222,1],[246,1],[252,0]);
    const v = at(f,[213,0],[220,1],[246,1],[252,0]);
    p.scale *= max(.70,min(1,2*v+.1));
    p.open = true;
    p.x = 99;
    p.y = 24+23*p.scale-3*u;
    p.wrist = wave(f-220)*.74;
    neck = 5*u;
    arms[1] = [129,45+wave(f-219)];
    p.order = ['head','hand1'];
  } else p.scale = 0;
  const feet = beat === 'hang' ? [foot(-10,17+sin(f*.21)),foot(0,21)] : [foot(-6,22,0,-1),foot(6,22)];
  rig(p,[0,0,neck],feet,arms,front,front,Number(p.open));
  if (beat === 'take') {
    const start = p.parts.arm0[0];
    const [elbow,wrist] = ik(start,[(158-p.x)/p.scale,(93-p.y)/p.scale],9.5,-1);
    p.parts.arm0 = [start,elbow,wrist];
    p.parts.hand0 = [wrist];
  }
  return p;
}

const walkBeats: [number, string, Facing][] = [
  [60,'enter','side right'], [65,'stop','side right'], [68,'turn','three-quarter'],
  [74,'look','front'], [109,'wave','front'], [115,'lower','front'],
  [118,'pivot','three-quarter'], [183,'leave','side right'],
];
export const walkYaw = (f: number) => at(f,[62,.87],[66,1],[112,1],[116,.87]);

export function walkSample(f: number): Sample {
  const [end,beat,face] = walkBeats.find(([n]) => f <= n) ?? walkBeats[7];
  const p = sample(f,beat,face,end);
  p.ground = 103;
  const k = min(f-61,0)+max(f-122,0), t = (k+61)/24;
  const stage = at(f,[0,0],[15,1],[168,1],[183,0]);
  p.scale *= stage >= .3 ? stage : 0;
  p.x = 160+k*17.5*S/12+(1-stage)*(f<61?-15:15);
  const chest = at(f,[65,0],[68,1],[115,1],[118,0]);
  const pelvis = at(f,[66,0],[69,1],[116,1],[119,0]);
  const pace = at(f,[53,1],[65,0],[119,0],[132,1]);
  if (face === 'side right') p.shade = .70;
  const reach = at(f,[74,0],[78,-.08],[84,1],[105,1],[113,0]);
  const sway = sin(2*PI*t)*pace;
  const nod = at(f,[62,0],[66,1],[70,0],[112,0],[116,1],[120,0]);
  p.tilt = at(f,[61,0],[66,-7],[70,0],[82,5],[108,5],[112,0],[116,8],[120,0]);
  p.wrist = wave(f-85)*.78*reach;
  p.open = reach > .82;
  let height = at(t%.5,[0,18.9],[.09,18.65],[.29,21.45],[.5,18.9]);
  height += pelvis*1.65+.14*sin(f*.31)*(1-pace);
  p.y = p.ground-(height+1.5)*p.scale;
  const feet: Point[][] = [], arms: number[][] = [];
  for (const i of [0,1]) {
    const side = i*2-1, q = (t+.5*i)%1;
    const swing = Math.sign(cos(2*PI*(q+1/48)))*Math.abs(cos(2*PI*(q+1/48)))**.4;
    let roll = at(q,[0,-12],[.06,0],[.45,0],[.6,15],[.8,4],[1,-12])*pace;
    const flight = max(0,(q-.60)/.40);
    roll += 10*pace*sin(PI*flight)**2;
    const lift = (3.65+2*pace)*sin(PI*flight)**2;
    const x = 35*(.29-q)+35*ease(flight);
    feet.push(foot(x+(roll>0?5*(1-cos(roll*rad)):0),height+1.5-lift,roll,!i&&pelvis>=.5?-1:1));
    if (q<=.6) p.pins[i] = p.x+(35*(.29-q)+(roll>0?5:0))*p.scale;
    let bend = 12+10*swing*swing;
    let upper = (-3.5*pace-44*swing-bend/2)*(1-chest)+side*19*chest;
    bend = bend*(1-chest)+22*chest;
    if (i) { upper += 106*reach; bend += (26+wave(f-84))*reach; }
    arms.push([upper,bend]);
  }
  const lean = 3.5*pace;
  return rig(p,[lean+sway,-1.5*sway,-.7*lean+.5*sway+nod*5],feet,arms,chest,pelvis,1.6*reach);
}

function makeLine() {
  let y = Array.from({length:41},(_,i)=>5*(1-Math.abs(i-20)/20));
  y.fill(y[20],18,23);
  let old = y.slice();
  const frames = [y];
  for (let tick = 1; tick <= 215; tick++) {
    const load = at(tick*24/60,[0,1],[6,1],[14,2.3],[18,0],[36,0],[39,2.5],[45,1],[53,1],[61,1.8],[65,0]);
    const next = y.map((v,i)=>v+(.99-.042)*(v-old[i]));
    next[20] += .59*load;
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 1; i < 40; i++) next[i] += .11*(next[i-1]+next[i+1]-2*next[i]);
      next.fill(next.slice(18,23).reduce((sum,v)=>sum+v,0)/5,18,23);
    }
    old = y;
    y = next;
    frames.push(y);
  }
  return frames;
}
let web: number[][] | undefined;
const ropeAt = (f: number) => {
  // Python's round chooses the even step at a half-tick.
  const tick = f * 2.5, lo = Math.floor(tick);
  return (web ??= makeLine())[tick % 1 === .5 ? lo + lo % 2 : Math.round(tick)];
};
const slackBeats: [number, string][] = [[5,'balance'],[13,'load'],[17,'push'],[35,'flight'],
  [42,'absorb'],[53,'recover'],[61,'dip'],[65,'spring'],[84,'away']];
export function slackSample(f: number): Sample {
  const [end,beat] = slackBeats.find(([n]) => f <= n) ?? slackBeats[8];
  const p = sample(f,beat,'side right',end);
  p.line = ropeAt(f);
  p.ground = 100+p.line[20];
  const launch = f >= 54 ? 65 : 18, k = f-launch;
  p.air = k > 0 && (launch === 65 || k < 18);
  const load = at(k,[-12,0],[-5,1],[-3,1],[-.5,0],[16,0],[22,.76],[24,.76],[31,-.08],[35,0]);
  const hip = at(k,[-12,0],[-4,1],[0,0],[16,0],[22,.7],[24,.7],[31,-.05],[35,0]);
  p.x = 156.4-4*hip;
  const roll = at(k,[-2,0],[0,18],[5,37],[13,33],[18,14],[20,0]);
  const height = at(k,[-12,20.9],[-4,15.35],[-3,15.35],[0,21.12],[16,21.12],
    [18,20.7],[22,18.85],[24,18.85],[31,21.4],[35,20.9]);
  if (launch === 65 && k > 0) { p.x += k*4; p.scale *= 1-ease(k/18); }
  const flight = max(0,k*(18-k)), elapsed = k/24;
  const floor = p.air ? 100+at(k,[0,ropeAt(launch)[20]],[18,launch===18?ropeAt(36)[20]:-14]) -
    .5*(9.81*44/1.75*1.65)*elapsed*(.75-elapsed) : p.ground;
  p.y = floor-(height+1.5+5*sin(roll*rad))*p.scale;
  const feet = [0,1].map(i => {
    const pin = 160+(i ? 3.1 : -3.1);
    const x = p.air ? (i ? 9.3 : .7) : (pin-p.x)/S;
    const toe = roll+(1-i)*flight*.07;
    if (!p.air) p.pins[i] = pin-(roll>0?0:5*S);
    return foot(x-5*(roll>0?cos(toe*rad):1),height+1.5+5*sin(toe*rad),toe);
  });
  const arms = [0,1].map(i => {
    const q = k-(1-i)*2;
    const upper = at(q,[-12,i?18:-43],[-6,i?-37:-58],[-4,i?-37:-58],[1,i?139:102],[6,i?147:105],
      [15,i?45:-43],[22,i?58:15],[33,i?18:-43]);
    return [upper,at(q,[-6,17],[2,20],[16,37],[25,30],[34,23])];
  });
  const lo = 18*load, up = 17*at(k,[-10,0],[-4,1],[0,0],[17,0],[23,.7],[32,0]);
  return rig(p,[lo,up,-.91*(lo+up)],feet,arms);
}

function stroke(c: CanvasRenderingContext2D, points: Point[], width: number, ink: string, curved = false) {
  c.beginPath();
  if (curved) {
    const [a,m,b] = points;
    points = [a,[1.15*m[0]-.075*(a[0]+b[0]),1.15*m[1]-.075*(a[1]+b[1])],b];
  }
  c.moveTo(...points[0]);
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[max(0,i-1)], b = points[i], d = points[i+1], e = points[min(points.length-1,i+2)];
    c.bezierCurveTo(b[0]+(d[0]-a[0])/6,b[1]+(d[1]-a[1])/6,
      d[0]-(e[0]-b[0])/6,d[1]-(e[1]-b[1])/6,...d);
  }
  c.lineWidth = width;
  c.strokeStyle = ink;
  c.stroke();
}

export function paintSample(c: CanvasRenderingContext2D, p: Sample, muse: string, yaw = 1) {
  if (!p.order.length) return;
  const ink = museColor(muse), width = 4.6 / 1.35;
  c.save();
  c.translate(p.x,p.y);
  c.scale(p.scale,p.scale);
  c.rotate(p.rotation);
  c.lineCap = c.lineJoin = 'round';
  for (const key of p.order) {
    const points = p.parts[key], far = p.face !== 'front' && key.endsWith('0');
    const color = far ? `color-mix(in srgb, ${ink} ${p.shade*100}%, black)` : ink;
    const weight = width*(far?p.weight:1);
    if (key === 'head') {
      c.save();
      c.translate(...points[0]); c.rotate(p.tilt*rad); c.scale(yaw*1.25,1.25);
      head(c,muse); c.restore();
    } else if (key === 'body') {
      stroke(c,points.slice(0,4),width*1.1,ink);
      for (const limb of ['leg','arm'] as const) stroke(c,[p.parts[`${limb}0`][0],p.parts[`${limb}1`][0]],width,ink);
    } else if (key.startsWith('leg')) {
      stroke(c,points.slice(0,3),weight,color,true);
      stroke(c,points.slice(2),3,color);
    } else if (key === 'hand0' && p.beat === 'take') {
      c.save();
      c.translate(points[0][0]+1.5,points[0][1]);
      stroke(c,[[3,-2],[7,-1],[11,-1]],3.2,color);
      stroke(c,[[-3,-2],[0,-3],[5,-2]],4,color);
      for (const [x,tip] of [[-3,2],[1,3],[5,1.5]]) stroke(c,[[x,-2],[x,tip]],2.6,color);
      c.restore();
    } else {
      if (key.startsWith('arm')) stroke(c,points,weight*.95,color,true);
      const wrist = points[points.length-1];
      if (p.open && !far) {
        if (key === 'hand1') stroke(c,[[4,-30],[9,-27],wrist],3,color);
        c.save();
        c.translate(...wrist); c.rotate(p.wrist*rad);
        c.scale(3.3,3.3);
        c.beginPath(); c.ellipse(0,-.55,.82,.78,0,0,2*PI); c.fillStyle=color; c.fill();
        stroke(c,[[0,.25],[0,-.3]],.6,color);
        for (const [x,a,l] of [[-.42,-.32,1.15],[0,0,1.3],[.42,.3,1.1]]) {
          stroke(c,[[x,-1.05],[x+sin(a)*l,-1.05-cos(a)*l]],.5,color);
        }
        stroke(c,[[-.55,-.45],[-1.35,-.95]],.52,color);
        for (const [x,y,tilt] of [[-.21,-1.12,-.06],[.21,-.98,.06]]) {
          c.beginPath(); c.moveTo(x+tilt-.07,-1.52); c.lineTo(x+tilt+.07,-1.52); c.lineTo(x,y);
          c.closePath(); c.fillStyle = '#121214'; c.fill();
        }
        c.restore();
      } else stroke(c,[[wrist[0]-.01,wrist[1]],wrist],6.2,color);
    }
  }
  c.restore();
}
