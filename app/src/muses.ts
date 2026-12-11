export const muses = {
  round: 'Round', block: 'Blockhead', robot: 'Robot', visitor: 'One-eyed visitor',
  monster: 'Little monster', astronaut: 'Astronaut', ninja: 'Ninja', owl: 'Owl',
  frog: 'Frog', fox: 'Fox', wizard: 'Wizard',
};

export function variantFor(count: number, last: number) {
  if (count <= 1) return 0;
  const pick = Math.floor(Math.random() * (last < 0 ? count : count - 1));
  return last >= 0 && pick >= last ? pick + 1 : pick;
}

export type Expression = 'wink' | 'shock' | 'blink' | 'smile' | 'sleep' | 'laugh';
export function head(c: CanvasRenderingContext2D, name: string, expression?: Expression) {
  const dark = '#192643', white = '#fffdf5';
  const oval = (x: number, y: number, w: number, h: number, color: string, outline = false) => {
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI); c.fill();
    if (outline) c.stroke();
  };
  const triangle = (x: number, y: number, dx: number, height: number, color: string) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(x - dx, y); c.lineTo(x, y - height);
    c.lineTo(x + dx, y); c.closePath(); c.fill(); c.stroke();
  };
  c.save();
  c.lineWidth = .85;
  c.strokeStyle = dark;
  if (name === 'block' || name === 'robot') {
    if (name === 'robot') {
      c.beginPath(); c.moveTo(0,-4); c.lineTo(0,-7); c.stroke();
      oval(0,-7,1.2,1.2,'#ff7356',true);
      for (const side of [-1,1]) oval(5*side,0,1.3,2,'#799dc3',true);
    }
    c.strokeStyle = '#236cce'; c.lineWidth = 1.15;
    c.fillStyle = name === 'robot' ? '#bedcf5' : white;
    c.beginPath(); c.roundRect(-4.9,-4,9.8,8,2.1); c.fill(); c.stroke();
  } else {
    const colors: Record<string,string> = {
      visitor:'#9ce0ce', monster:'#c797fa', ninja:dark, owl:'#b77d52',
      frog:'#84d966', fox:'#ff884e', wizard:'#f6cca7',
    };
    if (['monster','owl','fox'].includes(name)) {
      for (const side of [-1,1]) triangle(side * 3.4,-1.5,1.9,4.8,colors[name]);
    }
    oval(0,0,4.9,4.65,colors[name] ?? white,true);
    if (name === 'wizard') {
      triangle(-.6,-2.7,5.4,6.6,'#815be0'); oval(0,-2.4,5.9,.9,'#51338f');
      oval(-.8,-5,.72,.72,'#ffe574');
      triangle(0,6.7,2.6,5,white);
    } else if (name === 'ninja') {
      oval(.4,.2,4.5,2.1,'#ffdebc');
      c.fillStyle = '#ff554e'; c.fillRect(-5,-3.2,10,1.7);
      triangle(-5,-2,2.9,1.7,'#ff554e');
    } else if (name === 'astronaut') {
      oval(.3,.15,4.1,3.25,'#294461',true);
      oval(-1,-1.65,1.55,.5,'#85d9ff');
      c.fillStyle = '#ff8c32'; c.fillRect(-5.7,-1,1.6,3);
    } else if (name === 'fox') {
      for (const side of [-1,1]) oval(side * 1.7,1.8,2.2,1.6,white);
      oval(.5,1.6,1,.7,dark);
    } else if (name === 'owl') {
      for (const side of [-1,1]) oval(side * 2,0,2.2,2.6,white,true);
      triangle(.25,2.8,1,1.6,'#ffcc42');
    } else if (name === 'frog') {
      for (const side of [-1,1]) oval(side * 2.4,-2.5,2,2,white,true);
    } else if (name === 'visitor') oval(.5,-.4,2.8,3,white,true);
  }
  const blink = expression === 'blink' || expression === 'sleep' || expression === 'laugh';
  const face = name === 'astronaut' ? white : dark;
  const eyes = name === 'visitor' ? [.6] : name === 'frog' ? [-2.4,2.4] : [-1.65,2];
  for (const x of eyes) oval(x,name === 'frog' ? -2.5 : 0,eyes.length === 1 ? 1.4 : .72,
    blink || (expression === 'wink' && x > 0) ? .2 : 1.04,face);
  if (expression === 'shock' || expression === 'laugh') oval(.4,2.4,1.25,1.05,face);
  else if (expression === 'smile' || expression === 'wink' || name === 'frog' || name === 'monster') {
    c.strokeStyle = face; c.beginPath(); c.arc(.2,.65,2,.35,Math.PI-.35); c.stroke();
  }
  c.restore();
}
