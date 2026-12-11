export const muses = {
  round: 'Round', block: 'Blockhead', robot: 'Robot', visitor: 'One-eyed visitor',
  monster: 'Little monster', astronaut: 'Astronaut', ninja: 'Ninja', owl: 'Owl',
  frog: 'Frog', fox: 'Fox', wizard: 'Wizard',
};

const maskColors: Record<keyof typeof muses, string> = {
  round: '#e8e8ec', block: '#3498ff', robot: '#c478ff', visitor: '#60d696',
  monster: '#f06056', astronaut: '#dee6f4', ninja: '#3a4056', owl: '#b08054',
  frog: '#78c85a', fox: '#f48c3c', wizard: '#7860dc',
};

export const museColor = (muse: string) => maskColors[muse as keyof typeof muses] ?? maskColors.round;

export function variantFor(count: number, last: number) {
  if (count <= 1) return 0;
  const pick = Math.floor(Math.random() * (last < 0 ? count : count - 1));
  return last >= 0 && pick >= last ? pick + 1 : pick;
}

export type Expression = 'wink' | 'shock' | 'blink' | 'smile' | 'sleep' | 'laugh';

// Coordinates are shared with tools/muse-preview/muses.py, with the origin at the head centre.
export function head(c: CanvasRenderingContext2D, name: string, expression?: Expression) {
  const dark = '#0e0e12', white = '#fafafa', cream = '#ecceb0';
  const mask = museColor(name);
  const oval = (x: number, y: number, rx: number, ry: number, color: string, outline?: string) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
    if (outline) {
      c.strokeStyle = outline; c.lineWidth = .65; c.stroke();
    }
  };
  const poly = (color: string, points: number[], width = 0) => {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    if (width) {
      c.strokeStyle = color; c.lineWidth = width; c.stroke();
    } else {
      c.closePath(); c.fillStyle = color; c.fill();
    }
  };
  const rect = (x: number, y: number, w: number, h: number, r: number, color: string, stroke?: string) => {
    c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = color; c.fill();
    if (stroke) {
      c.strokeStyle = stroke; c.lineWidth = 1.15; c.stroke();
    }
  };
  const blink = expression === 'blink' || expression === 'sleep' || expression === 'laugh';
  const eyes = (y: number, gap: number, r: number, color = dark) => {
    for (const x of [-gap, gap]) oval(x, y, r, blink || (expression === 'wink' && x > 0) ? .22 : r, color);
  };
  c.save();
  switch (name) {
    case 'block':
      rect(-6.5,-4.6,13,9.2,2.6,'#162234',mask);
      eyes(-.4,2.4,.9,'#e8e8ec');
      break;
    case 'robot':
      rect(-6,-4,12,8.4,1.6,'#2c1a34',mask);
      poly(mask, [0,-4,0,-7], .6);
      oval(0,-7.3,1.1,1.1,mask);
      rect(-4,-1.6,8,2.4,1.2,mask);
      eyes(-.4,2,.7,'#2c1a34');
      break;
    case 'visitor':
      oval(0,0,5.6,5.2,mask);
      for (const side of [-1,1]) {
        poly('#60d696', [side*2,-4.6,side*3.2,-7.4], .6);
        oval(side*3.2,-7.6,.9,.9,'#60d696');
      }
      oval(0,-.4,2.6,2.6,white);
      oval(.4,-.2,1.2,blink ? .22 : 1.2,dark);
      poly('#14462d', [-1.6,3.2,0,3.8,1.6,3.2], .4);
      break;
    case 'monster':
      for (const side of [-1,1]) poly('#fae0aa', [side*4.6,-2.6,side*6.4,-7.6,side*1.8,-4.4]);
      rect(-5.8,-4.6,11.6,9.4,3.2,mask);
      eyes(-.8,2.4,1.3,white); eyes(-.6,2.4,.6);
      poly(white, [-2.4,2,2.4,2,1.2,3.6,0,2.4,-1.2,3.6]);
      break;
    case 'astronaut':
      oval(0,0,6.2,6,mask,'#535867');
      rect(-4.4,-3.2,8.8,5.8,2.6,'#1a2846');
      poly('#78aaff', [-3,-1.8,-1.2,-2.4], .5);
      eyes(0,1.9,.7,white);
      poly(mask, [5.4,-3.4,7,-6.4], .5); oval(7,-6.8,.9,.9,'#ff5a50');
      break;
    case 'ninja':
      oval(0,0,5.6,5.4,mask,'#697083');
      rect(-4.8,-2.2,9.6,2.8,1.3,cream); eyes(-.8,2.1,.75);
      poly('#d63c3c', [4.6,-3,9.4,-5.6,8,-2.6]);
      poly('#d63c3c', [4.6,-2.6,9.8,-1.4,7.6,.2]);
      rect(-5.5,-3.65,11,1.45,.5,'#d63c3c');
      break;
    case 'owl':
      for (const side of [-1,1]) poly('#b08054', [side*5.4,-3,side*5.8,-7.2,side*2,-4.6]);
      oval(0,0,5.8,5.4,mask);
      for (const x of [-2.5,2.5]) oval(x,-.8,2.5,2.5,'#faf4e4');
      eyes(-.8,2.5,1.1); poly('#fab43c', [-1.1,.9,1.1,.9,0,3]);
      break;
    case 'frog':
      for (const x of [-3.2,3.2]) oval(x,-3.8,2.5,2.5,'#78c85a');
      oval(0,.4,6.4,4.6,mask);
      for (const x of [-3.2,3.2]) oval(x,-3.9,1.5,1.5,white);
      eyes(-3.9,3.2,.75);
      poly('#1e501e', [-3.4,1.4,0,2.6,3.4,1.4], .45);
      break;
    case 'fox':
      for (const side of [-1,1]) poly('#f48c3c', [side*5.6,-1.6,side*5.4,-8,side*1.2,-4]);
      poly(mask, [-6.4,-2,6.4,-2,0,5.4]); oval(0,-2,6.4,3.4,mask);
      poly('#fcf4e8', [-3.4,1,3.4,1,0,5.4]); eyes(-1.4,2.6,.85); oval(0,4.6,.9,.75,dark);
      break;
    case 'wizard':
      poly(mask, [-6.6,-2.4,6.6,-2.4,1.4,-12]);
      rect(-7.8,-3.2,15.6,1.6,.8,'#7860dc'); oval(.6,-6.4,.9,.9,'#fad646');
      oval(0,.6,4.8,4.4,cream); eyes(-.2,2,.75);
      poly('#f4f4f8', [-4.6,1.6,4.6,1.6,0,9]);
      break;
    default:
      oval(0,0,5.6,5.6,mask,'#535867');
      eyes(-.28,2.016,.952);
  }
  if (expression === 'shock' || expression === 'laugh') oval(0,2.4,1.25,1.05,dark);
  else if (expression === 'smile' || expression === 'wink') {
    c.strokeStyle = dark; c.lineWidth = .55; c.beginPath(); c.arc(0,.65,2,.35,Math.PI-.35); c.stroke();
  }
  c.restore();
}
