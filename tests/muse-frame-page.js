// Loaded by test_muse_frames.py in a headless browser with a manual animation clock.
const fps = 60;
let now = 1, raf = new Map(), timers = new Map(), serial = 0;
let issues = new Map(), tick = 0, current = '', figures = 0;
window.requestAnimationFrame = cb => (raf.set(++serial, cb), serial);
window.cancelAnimationFrame = id => raf.delete(id);
window.setTimeout = (cb, delay) => (timers.set(++serial, [now + delay, cb]), serial);
window.clearTimeout = id => timers.delete(id);
Object.defineProperty(performance, 'now', {value: () => now});
window.ResizeObserver = class { observe() {} disconnect() {} };
window.IntersectionObserver = class { observe() {} disconnect() {} };
Math.random = () => .35;

const checks = new Map();
let familyBounds = [];
function requireRule(ok, name, detail) {
  checks.set(name, (checks.get(name) ?? 0) + 1);
  if (ok) return;
  const result = issues.get(name) ?? {first: tick, last: tick, frames: 0, detail};
  if (result.last !== tick || !result.frames) result.frames++;
  result.last = tick;
  issues.set(name, result);
}

const contexts = new WeakMap();
const methods = CanvasRenderingContext2D.prototype;
for (const method of ['save', 'restore', 'beginPath', 'rect', 'clip']) {
  const original = methods[method];
  methods[method] = function (...args) {
    if (!this.canvas.matches('.stick-stage')) return original.apply(this, args);
    const s = contexts.get(this) ?? {bounds: [], saved: [], rect: null};
    contexts.set(this, s);
    if (method === 'save') s.saved.push(s.bounds.slice());
    if (method === 'restore') s.bounds = s.saved.pop() ?? [];
    if (method === 'beginPath') s.rect = null;
    if (method === 'rect') {
      const m = this.getTransform();
      const [x, y, w, h] = args;
      s.rect = [x + m.e, y + m.f, x + w + m.e, y + h + m.f];
    }
    if (method === 'clip' && s.rect) s.bounds.push(s.rect);
    return original.apply(this, args);
  };
}

const mag = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const angle = (a, b) => Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI;
const norm = a => ((a + 180) % 360 + 360) % 360 - 180;
const limit = (v, lo, hi) => norm(v) >= lo - 1e-6 && norm(v) <= hi + 1e-6;
const exact = (a, b) => Math.abs(a - b) < 1e-4;
const sample = document.createElement('canvas');
sample.width = sample.height = 100;
const mask = sample.getContext('2d', {willReadFrequently: true});
const image = document.createElement('canvas');
const composite = image.getContext('2d');
let textBoxes = [];
let active = false;
function region(c, alpha, size, x0 = 0, y0 = 0) {
  const pixels = c.getImageData(0, 0, size[0], size[1]).data;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity, solid = 0;
  for (let y = 0, i = 3; y < size[1]; y++) for (let x = 0; x < size[0]; x++, i += 4) {
    if (pixels[i] < alpha) continue;
    left = Math.min(left, x); top = Math.min(top, y);
    right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    if (pixels[i] === 255) solid++;
  }
  return left === Infinity ? null : {left:left+x0, top:top+y0, right:right+x0, bottom:bottom+y0, solid, pixels};
}

function islands(pixels) {
  const seen = new Uint8Array(10000), boxes = [];
  for (let pixel=0;pixel<10000;pixel++) {
    if (seen[pixel] || pixels[pixel*4+3]<42) continue;
    const pending=[pixel];
    seen[pixel]=1;
    let l=100,t=100,r=0,b=0, ink=false;
    while (pending.length) {
      const i=pending.pop(), x=i%100, y=Math.floor(i/100);
      ink ||= pixels[i*4+3]>=100;
      l=Math.min(l,x); t=Math.min(t,y); r=Math.max(r,x); b=Math.max(b,y);
      for (const n of [i-100,i+100,...(x?[i-101,i-1,i+99]:[]),...(x<99?[i-99,i+1,i+101]:[])]) {
        if (n>=0 && n<10000 && !seen[n] && pixels[n*4+3]>=42) { seen[n]=1; pending.push(n); }
      }
    }
    if (ink) boxes.push([l,t,r-l+1,b-t+1]);
  }
  return boxes;
}

const probe = window.probe = {
  fig: null,
  sample(c, p, muse, yaw, render) {
    if (active || !c.canvas.matches('.stick-stage')) return;
    if (p.order.length) figures++;
    if (frameMutation?.hand && p.order.includes('hand1')) p = {...p,order:['hand1']};
    const {face, parts, beat, order} = p, front = face === 'front';
    const side = face.startsWith('side');
    const point = ([x,y]) => ({x,y});
    const d = (a,b) => mag(point(a),point(b));
    const a = (u,v) => angle(point(u),point(v));
    const chain = (points,lengths) => lengths.every((l,i) => exact(d(points[i],points[i+1]),l));
    requireRule(['front','side left','side right','three-quarter'].includes(face),'sample facing');
    requireRule(p.frame <= p.exit && p.exit <= Math.min(p.end,p.frame+3),'sample exit');
    const [hip,back,chest,neck] = parts.body;
    const low = a(back,hip), up = a(chest,back);
    requireRule(chain(parts.body,[9,10,6,7]),'sample spine lengths');
    requireRule(limit(low,-25,35) && limit(up-low,-25,30) && limit(a(neck,chest)-up,-60,50),'sample spine angle');
    requireRule(front ? p.shade === 1 && p.weight === 1 :
      p.shade >= .7 && p.shade <= .85 && p.weight >= .9 && p.weight <= .95,'sample depth');
    for (const [i, leg] of [parts.leg0,parts.leg1].entries()) {
      const [root,knee,ankle,toe] = leg, [shoulder,elbow,wrist] = i ? parts.arm1 : parts.arm0;
      requireRule(chain(leg,[11,11,5]),'sample leg lengths');
      requireRule(chain([shoulder,elbow,wrist],[9.5,9.5]),'sample arm lengths');
      requireRule(limit(p.bend[i]*(a(root,knee)-a(knee,ankle)),0,140),'sample knee');
      requireRule(limit(p.bend[i]*(a(root,knee)-low),-20,120),'sample hip');
      const flex = p.fold[i]*(a(elbow,wrist)-a(shoulder,elbow));
      requireRule(limit(flex,0,145),'sample elbow');
      requireRule(limit(p.fold[i]*(a(shoulder,elbow)-up),-60,179.999999),'sample shoulder');
      if (current === 'walk' && side) {
        requireRule(limit(flex,0,40),'limb loop');
        requireRule(limit(p.bend[i]*(a(root,knee)-a(knee,ankle)),0,110),'walk knee');
      }
      if (p.ground !== undefined && !c.canvas.dataset.exit) {
        const node = toe[1] > ankle[1] ? toe : ankle;
        const floor = p.y+(node[1]+1.5)*p.scale;
        if (i in p.pins) {
          requireRule(exact(floor,p.ground),'sample contact');
          requireRule(exact(p.x+node[0]*p.scale,p.pins[i]),'sample sliding');
        } else requireRule(floor <= p.ground + .00001,'sample sunk foot');
      }
    }
    if (p.ground !== undefined && !p.air) requireRule(Object.keys(p.pins).length > 0,'sample support');
    if (p.line) requireRule(exact(100+p.line[20],p.ground) &&
      p.line.slice(18,23).every(y=>y===p.line[20]),'line contact');
    if (current === 'walk' && side && Object.keys(p.pins).length === 2) {
      const shoes = [parts.leg0,parts.leg1].map(leg=>leg.slice(2).map(p=>p[0]).sort((x,y)=>x-y)).sort((x,y)=>x[0]-y[0]);
      requireRule(shoes[1][0]-shoes[0][1]>=6,'collapsed stride');
    }
    const full = ['arm0','leg0','body','head','leg1','arm1'];
    const expected = !p.scale ? [] : beat === 'peek' ? ['head'] :
      beat === 'take' ? (p.scale>=.6 || order.length===2 ? ['head','hand0'] : ['head']) :
      current === 'peek' && beat === 'wave' ? ['head','hand1'] : full;
    requireRule(order.join() === expected.join(),'whole parts and paint order');
    if (!order.length) return;
    const matrix = c.getTransform(), center = matrix.transformPoint({x:p.x,y:p.y});
    const x0 = Math.round(center.x)-50, y0 = Math.round(center.y)-50;
    mask.reset();
    mask.setTransform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e-x0,matrix.f-y0);
    active = true;
    try { render(mask,p,muse,yaw); } finally { active=false; }
    const box = region(mask,100,[100,100],x0,y0);
    // The approved starts and withdrawals include subpixel frames.
    if (p.scale >= .23 && !c.canvas.dataset.exit) requireRule(!!box && box.solid>0,'whole opaque silhouette');
    if (!box) return;
    requireRule(box.left>=0 && box.right<=c.canvas.width && box.top>=0 && box.bottom<=c.canvas.height,'sample edge');
    if (current === 'walk' && !c.canvas.dataset.exit) requireRule(box.bottom-box.top >= 12,'minimum height');
    const radians = p.rotation, cs=Math.cos(radians), sn=Math.sin(radians);
    const screen = ([x,y]) => matrix.transformPoint({x:p.x+p.scale*(x*cs-y*sn),y:p.y+p.scale*(x*sn+y*cs)});
    const local = pt => ({x:pt.x-x0,y:pt.y-y0});
    const head = order.includes('head') ? local(screen(parts.head[0])) : null;
    const wrists = [0,1].filter(i=>order.includes('hand'+i) || order.includes('arm'+i)).map(i=>screen(parts['hand'+i][0]));
    const bodyShown = order.includes('body');
    checkParts(box,{x:x0,y:y0},head,wrists.map(local),p.scale,!bodyShown);
    if (!bodyShown) return;
    const legs = [parts.leg0,parts.leg1], arms = [parts.arm0,parts.arm1];
    const scale = Math.hypot(matrix.a,matrix.b)*p.scale;
    checkLimbs(legs.map(a=>a.slice(0,3).map(point)),arms.map(a=>a.map(point)),parts.body.map(point),scale,front);
    recordSupport(center.x,center.y,legs.flatMap(leg=>leg.slice(2).map(screen)),wrists,[],
      c.canvas.dataset.exit,[0,0,c.canvas.width,c.canvas.height]);

  },
  inspect(c, p, front, muse, parts, render) {
    if (active || !c.canvas.matches('.stick-stage')) return;
    figures++;
    const f = this.fig;
    const {hip, back, shoulders, neck, crown, legs, arms} = parts;
    const low = angle(back, hip), up = angle(shoulders, back);
    const heading = p.facing ?? f?.face;
    requireRule([0, 1, -1, .5, -.5].includes(heading), 'facing');
    requireRule([hip, back, shoulders, neck, crown, ...legs.flatMap(Object.values), ...arms.flatMap(Object.values)]
      .every(({x, y}) => Number.isFinite(x) && Number.isFinite(y)), 'finite geometry');
    requireRule(exact(mag(hip, back), 9 * .63) && exact(mag(back, shoulders), 10 * .63) &&
      exact(mag(shoulders, neck), 6 * .63) && exact(mag(neck, crown), 7 * .63 - .6), 'spine lengths');
    requireRule(limit(low, -25, 35) && limit(up - low, -25, 30) &&
      limit(angle(neck, shoulders) - up, -60, 50), 'spine angle');
    for (const [i, {start, joint, end}] of legs.entries()) {
      const sign = front && !i ? -1 : 1;
      requireRule(exact(mag(start, joint), 11 * .63) && exact(mag(joint, end), 11 * .63), 'leg lengths');
      requireRule(limit(sign * (angle(start, joint) - angle(joint, end)), 0, 140), 'knee');
      requireRule(front || limit(angle(start, joint) - low, -20, 120), 'hip');
    }
    for (const [i, {start, joint, end}] of arms.entries()) {
      const sign = front && !i ? -1 : 1;
      requireRule(exact(mag(start, joint), 9.5 * .63) && exact(mag(joint, end), 9.5 * .63), 'arm lengths');
      requireRule(limit(sign * (angle(joint, end) - angle(start, joint)), 0, 145), 'elbow');
      requireRule(limit(sign * (angle(start, joint) - up), -60, 179.999999), 'shoulder');
    }
    if (f?.ground && f.bike == null && !f.held && !f.rot && !parts.gait) {
      const foot = Math.max(...legs.map(leg => leg.end.y)) + 1.5;
      requireRule(Math.abs(foot) < .25, 'contact');
    }
    if (parts.gait && p.gait === 'walk' && !front) {
      for (const {start, joint, end} of arms) requireRule(limit(angle(joint, end)-angle(start, joint), 0, 40), 'limb loop');
      if (parts.gait.pins.every(pin => pin !== null)) {
        const dx = Math.abs(legs[0].end.x-legs[1].end.x);
        requireRule(dx >= 6 * .63, 'collapsed stride');
      }
    }
    requireRule(c.globalAlpha === 1, 'ghost');
    const m = c.getTransform(), center = m.transformPoint(hip);
    const x0 = Math.round(center.x)-50, y0 = Math.round(center.y)-50;
    mask.reset();
    mask.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
    active = true;
    try { render(mask, p, front, muse); } finally { active = false; }
    if (frameMutation?.part && tick === 55) {
      mask.resetTransform();
      mask.fillRect(79,66,3,3);
    }
    const box = region(mask, 100, [100,100], x0, y0);
    if (!box) return;
    const bounds = [[0, 0, c.canvas.width, c.canvas.height], ...(contexts.get(c)?.bounds ?? [])]
      .reduce(([l,t,r,b], [x,y,w,h]) => [Math.max(l,x),Math.max(t,y),Math.min(r,w),Math.min(b,h)]);
    const [l,t,r,b] = bounds;
    if (box.right <= l || box.left >= r || box.bottom <= t || box.top >= b) return;
    if (current === 'family') {
      requireRule(familyBounds.every(a => a.right <= box.left || box.right <= a.left ||
        a.bottom <= box.top || box.bottom <= a.top), 'family silhouettes overlap');
      familyBounds.push(box);
    }
    if (current !== 'peek') {
      requireRule(box.left >= l && box.top >= t && box.right <= r && box.bottom <= b, 'partial at edge');
      requireRule(p.headOnly || Math.abs(Math.cos(f?.rot ?? 0)) < .4 || box.bottom - box.top >= 12, 'minimum height');
      requireRule(box.solid > 0, 'opaque silhouette');
    }
    const screen = point => m.transformPoint(point);
    const local = pt => ({x:pt.x-x0,y:pt.y-y0});
    const wrists = arms.map(a=>screen(a.end));
    const scale = Math.hypot(m.a,m.b);
    checkParts(box,{x:x0,y:y0},local(screen(crown)),wrists.map(local),scale,!!p.headOnly);
    if (!p.headOnly) {
      const limb = a => [a.start,a.joint,a.end];
      const profiles = [limb(legs[0]),limb(legs[1])];
      const reach = [limb(arms[0]),limb(arms[1])];
      if (frameMutation?.legs && tick === 55) profiles[0]=profiles[1];
      if (frameMutation?.arm && tick === 55) reach[1]=[shoulders,back,hip];
      checkLimbs(profiles,reach,[hip,back,shoulders],scale,front);
      const feet = legs.flatMap(({end},i) => {
        const roll = parts.gait?.rolls[i] ?? (!front && !p.planted ? p.toes ?? 0 : 0);
        const x = front ? (i ? .8 : -.8) : 1.2;
        return [-1.8,0,1.8].map(dx=>{
          const xx = x+dx, yy = 1.25+roll*.24;
          return screen({x:end.x+xx*Math.cos(roll)-yy*Math.sin(roll),y:end.y+xx*Math.sin(roll)+yy*Math.cos(roll)});
        });
      });
      const rest = f.rolling ? [hip,back,shoulders,crown].map(screen) :
        Math.abs(Math.cos(f.rot))<.76 ? [hip,back,shoulders].map(screen) : [];
      if (f.rolling) for (let y=box.bottom-2;y<box.bottom;y++) {
        for (let x=box.left;x<box.right;x++) {
          if (box.pixels[((y-y0)*100+x-x0)*4+3]>=100) rest.push({x,y:y+.5});
        }
      }
      const [far,near] = legs;
      const lifted = far.end.y < near.end.y ? far : near;
      const planted = lifted === far ? near : far;
      const openStride = p.gait === 'sprint' || p.gait === 'glide' || current === 'rappel' || current === 'moonwalk';
      const stride = openStride && parts.gait && !front && !f.rot && !c.canvas.dataset.exit ? {
        face: f.face,
        gap: (Math.abs(far.end.x-near.end.x)-5.2)*scale,
        knee: (planted.end.y-lifted.end.y)*scale >= 5.5 && Math.abs(far.end.x-near.end.x) <= 4
          ? (lifted.joint.x-lifted.end.x)*scale : 0,
      } : undefined;
      recordSupport(f.x+(f.bounds && contexts.get(c)?.bounds.length ? f.bounds.left : 0),
        f.y+(f.bounds && contexts.get(c)?.bounds.length ? f.bounds.top : 0),feet,wrists,rest,
        c.canvas.dataset.exit,[l,t,r,b],stride,{bottom:box.bottom,rope:f.rope});
    }
    if (current === 'peek') return;
    for (const {left, top, right, bottom} of textBoxes) {
      let overlaps = false;
      for (let y = Math.max(Math.ceil(top), box.top); y < Math.min(bottom, box.bottom); y++) {
        for (let x = Math.max(Math.ceil(left), box.left); x < Math.min(right, box.right); x++) {
          if (box.pixels[((y-y0)*100+x-x0)*4 + 3] >= 100) overlaps = true;
        }
      }
      requireRule(!overlaps, 'text overlap', overlaps ? [f.x,f.y,f.rot,box.left,box.top,box.right,box.bottom,left,top,right,bottom] : undefined);
    }
  },
};

const rows = ['Here is how the book swap works.', 'Pick a book you want to trade.', 'Find a reader nearby.', 'Agree on a time and a place.', 'Bring your book to the swap.'];
function fixture(name) {
  const peek = name === 'peek', scripted = name in modules.stick.ROUTINES;
  document.body.innerHTML = '<main><section></section></main>';
  const body = document.querySelector('section');
  if (name === 'shooter') body.style.height = '386px';
  const floor = ['moonwalk','parkour','tag','swords','judo'].includes(name);
  const tiers = ['barrels','bop','swinging'].includes(name);
  const ys = name==='wire' ? [18,37,56,75,236] : peek ? [27,62,82,101,120] : floor ? [18,40,65,90,115] : tiers ? (name==='swinging' ? [16,36,83,157,249] : [19,88,157,233,308]) :
    scripted ? [20,52,83,113, name === 'basketball' ? 231 : 143] : [16,36,56,76,96];
  for (const [i, top] of ys.entries()) {
    const row = document.createElement('div');
    row.className = 'bubble';
    row.style.top = top + 'px';
    row.textContent = peek ? rows[i] : ['OUTLINE: Original words.', 'A HOME on this thinking line.', 'Little books to trade.',
      'Time, place, and more.', name === 'basketball' ? 'Pick an O for the hoop.' : 'Make a plan.'][i];
    if (tiers && i>=3) row.textContent=i===3?'Use the long line to land.':'ALTO on a lower platform.';
    if (name==='swinging' && i===3) { row.style.left='190px'; row.textContent='An upper line here.'; }
    if (name==='swinging' && i===4) row.textContent='Lower lane.';
    if (name==='barrels' && i>=2) row.textContent='An aligned ladder landing.';
    if (name==='wire' && i===4) row.textContent='An original T, i or O.';
    body.append(row);
  }
  const waiting = document.createElement('div');
  waiting.className = 'waiting';
  waiting.style.top = (peek ? 320 : floor ? 143 : name==='wire' ? 312 : tiers ? 337 : scripted ? 309 : 116) + 'px';
  waiting.innerHTML = '<span class="wait-word">Thinking....</span>';
  body.append(waiting);
  if (name === 'rappel') {
    const ledge = document.createElement('div');
    ledge.className = 'bubble';
    ledge.style.top = '309px';
    ledge.textContent = 'Bring the books back to the library.';
    body.insertBefore(ledge,waiting);
    ledge.style.left = 269-ledge.getBoundingClientRect().width+'px';
    waiting.style.cssText = 'top:335px;left:18px;width:74px';
    waiting.firstElementChild.style.width = '74px';
  }
  textBoxes = Array.from(body.children, element => {
    const node = element.querySelector('.wait-word')?.firstChild ?? element.firstChild;
    const r = document.createRange();
    return Array.from(node.textContent.matchAll(/\S+/g),word => {
      r.setStart(node,word.index);
      r.setEnd(node,word.index+word[0].length);
      const {left,top,right,bottom}=r.getBoundingClientRect();
      return {left,top:top+2,right,bottom:bottom-2};
    });
  }).flat();
  return body;
}

window.runMuse = (name, variant, seconds, render = false, seed = .35) => {
  Math.random = () => seed;
  const {startStick} = modules.stick;
  current = name;
  const body = fixture(name);
  const approved = name === 'slackline-approved';
  const captureRate = approved || name === 'peek' || name === 'walk' ? 24 : 30;
  const actual = approved ? 'slackline' : name;
  const stage = startStick(body, actual + ':' + (approved ? 'approved' : variant),
    ({peek:'frog', slackline:'fox', walk:'robot'})[actual] ?? 'block');
  const canvas = document.querySelector('.stick-stage');
  if (!stage || canvas.dataset.routine !== actual || canvas.dataset.variant !== String(variant)) {
    stage?.stop();
    return {setup: canvas?.dataset.routine ?? '(no stage)'};
  }
  const c = canvas.getContext('2d');
  issues = new Map();
  checks.clear();
  const frames = [];
  tracks = new Map();
  scenery.width = canvas.width; scenery.height = canvas.height;
  tracking = c;
  let sampled = -1;
  let actorFrames = 0, frameCount = 0, exiting = false, sawCatch = false, lastActorTick = -1;
  image.width = 320;
  image.height = canvas.height;
  for (tick = 0; tick <= Math.ceil(seconds * fps) + 36 && canvas.isConnected; tick++) {
    if (!exiting && tick === Math.ceil(seconds * fps)) { stage.leave(); exiting = true; }
    figures = 0;
    frameActors = [];
    familyBounds = [];
    actorSlot = -1;
    looseHands = [];
    now += 1000 / fps;
    const callbacks = Array.from(raf.values());
    raf.clear();
    callbacks.forEach(cb => cb(now));
    for (const [id, [at, cb]] of timers) if (now >= at) { timers.delete(id); cb(); }
    if (!canvas.isConnected) break;
    if (canvas.dataset.exit==='catch') sawCatch=true;
    requireRule(raf.size === 1 && (!exiting || canvas.dataset.exit), 'exit and frame loop');
    for (const hand of looseHands) {
      const anchor = frameActors.some(actor=>actor?.wrists.some(wrist=>mag(wrist,hand)<3));
      requireRule(anchor,'lone hand',[hand.x,hand.y]);
    }
    checkSupportFrame(canvas);
    frameCount++;
    if (figures) {
      if (name === 'rappel' && modules.rappel && !exiting && lastActorTick !== -1) {
        requireRule(tick === lastActorTick+1, 'Rappel visible continuity', [lastActorTick,tick]);
      }
      actorFrames++;
      lastActorTick = tick;
    }
    const sampleTick = Math.floor(tick*captureRate/fps+1e-7);
    if (render && sampleTick > sampled) {
      sampled=sampleTick;
      composite.fillStyle = '#121214';
      composite.fillRect(0, 0, image.width, image.height);
      composite.font = '14px Arial';
      composite.fillStyle = '#dce0e8';
      Array.from(body.children).forEach(child =>
        composite.fillText(child.textContent, child.getBoundingClientRect().left,child.getBoundingClientRect().bottom-3));
      composite.drawImage(canvas, 0, 0);
      frames.push(image.toDataURL().split(',')[1]);
    }
  }
  tracking = null;
  checkArcs();
  checkStrides();
  requireRule(actorFrames > 0, 'actor coverage');
  requireRule(!canvas.isConnected, 'exit cleanup');
  stage.stop();
  return {frameCount, actorFrames, captureRate, sawCatch, issues:Object.fromEntries(issues), checks:Object.fromEntries(checks), frames};
};

window.runMuseLifecycle = () => {
  const body = fixture('mime'), {startStick} = modules.stick;
  const live = () => {
    const callbacks = Array.from(raf.values());
    raf.clear();
    now += 1000 / fps;
    callbacks.forEach(cb => cb(now));
  };
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const holds = new Set(['plane','shooter','dynamite','slackline','skateboard','ballet','twist','walk']);
  for (let i=0;i<42;i++) {
    Math.random = () => i/43;
    const stick = startStick(body);
    const canvas = document.querySelector('.stick-stage');
    assert(stick && canvas && !holds.has(canvas.dataset.routine),'Preview leaked into the wait picker');
    assert(document.querySelectorAll('.stick-stage').length===1,'More than one routine');
    stick.stop();
  }
  Math.random = () => .35;
  const stick = startStick(body,'mime:0');
  const canvas = document.querySelector('.stick-stage');
  for (let i=0;i<20;i++) live();
  Object.defineProperty(document,'hidden',{value:true,configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
  assert(!raf.size && canvas.isConnected,'The hidden tab must stop drawing');
  delete document.hidden;
  document.dispatchEvent(new Event('visibilitychange'));
  assert(raf.size===1,'Resume must schedule one frame');
  live();
  const data = region(canvas.getContext('2d'),150,[canvas.width,canvas.height]);
  const x=(data.left+data.right)/2, y=(data.top+data.bottom)/2;
  body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,clientX:x,clientY:y}));
  body.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,clientX:x+90,clientY:y}));
  assert(canvas.dataset.exit,'Flick did not initiate exit');
  for (let i=0;i<37;i++) live();
  assert(!canvas.isConnected && !raf.size,'Flick left a canvas or animation callback');
  stick.stop();
  return ['PASS one routine per fixture wait and seven holds excluded from the picker',
    'PASS hidden-tab pause and resume, flick-away and exit cleanup'];
};

window.runSampleControls = () => {
  const {hideSample, walkSample, paintSample} = modules['muse-samples'];
  const canvas = document.createElement('canvas');
  canvas.className = 'stick-stage';
  canvas.width=320; canvas.height=196;
  const c=canvas.getContext('2d');
  const fail = (name,p,label,change,render=paintSample) => {
    current=name;
    issues=new Map();
    change(p);
    probe.sample(c,p,'robot',1,render);
    if (!issues.has(label)) throw new Error('Negative control missed '+label);
  };
  fail('peek',hideSample(88),'detached part', () => {}, (ctx,p) => {
    paintSample(ctx,{...p,order:['head']},'frog');
    ctx.beginPath(); ctx.arc(197,120,1.8,0,Math.PI*2); ctx.fill();
  });
  fail('peek',hideSample(230),'lone hand',p=>{p.order=['hand1'];});
  fail('walk',walkSample(133),'collapsed stride',p=>{
    p.parts.leg1=p.parts.leg0;
    p.pins[1]=p.pins[0];
  });
  fail('walk',walkSample(138),'limb loop',p=>{
    const limb=p.parts.arm1, down=([x,y],angle)=>[
      x+9.5*Math.sin(angle*Math.PI/180),y+9.5*Math.cos(angle*Math.PI/180)
    ];
    limb[1]=down(limb[0],-54);
    limb[2]=down(limb[1],52);
  });
  fail('walk',walkSample(177),'minimum height',p=>{p.scale=.12;});
  fail('walk',walkSample(120),'sample sliding',p=>{p.x+=2;});
  fail('walk',walkSample(130),'sample elbow',p=>{p.fold[0]*=-1;});
  fail('peek',hideSample(160),'whole parts and paint order',p=>p.order.reverse());
  fail('walk',walkSample(120),'sample exit',p=>{p.exit=p.frame+7;});
  fail('walk',walkSample(120),'sample edge',p=>{p.x=0;});
  return ['PASS 10 negative controls for frame rules'];
};

window.runGeometryControls = () => {
  const examples = [
    ['rappel','merged legs',{legs:true},1.4],
    ['moonwalk','arm folded over hip',{arm:true},1.4],
    ['rappel','detached part',{part:true},1.4],
    ['peek','lone hand',{hand:true},10.8],
    ['family','missing support',{support:false},6],
  ];
  for (const [name,rule,mutation,seconds] of examples) {
    frameMutation = mutation;
    try {
      if (!runMuse(name,0,seconds).issues[rule]) throw new Error(name+' negative control missed '+rule);
    } finally { frameMutation=undefined; }
  }
  return ['PASS 5 geometry negative controls from live routine frames'];
};

window.runPeekInterruptions = () => {
  for (const approvedFrame of [32,90,160,232,63]) {
    fixture('peek');
    const body = document.querySelector('section');
    const stick = modules.stick.startStick(body,'peek:0','frog');
    const canvas = document.querySelector('.stick-stage');
    const c = canvas.getContext('2d');
    current='peek';
    const advance=()=>{
      const callbacks=Array.from(raf.values());
      raf.clear();
      now+=1000/fps;
      callbacks.forEach(cb=>cb(now));
    };
    for (let t=0;t<=Math.ceil(approvedFrame*fps/24);t++) advance();
    const before=region(c,100,[canvas.width,canvas.height]);
    stick.leave();
    for (let t=0;t<37 && canvas.isConnected;t++) {
      advance();
      const after=region(c,100,[canvas.width,canvas.height]);
      if (after && (!before || after.right-after.left>before.right-before.left+3 ||
          after.bottom-after.top>before.bottom-before.top+3)) throw new Error('Peek grew on interruption');
    }
    if (canvas.isConnected) throw new Error('Peek left its canvas after interruption');
  }
  const juggle = runMuse('juggle',0,1.4);
  if (!juggle.sawCatch || Object.keys(juggle.issues).length) throw new Error('Juggle interruption: '+JSON.stringify(juggle.issues));
  return ['PASS all four hide-and-seek beats and a hidden hold exit cleanly',
    'PASS interrupted juggle waits for a catch and keeps the exit deadline'];
};

window.runRappelChecks = () => {
  const {rappelClips, rappelFrame, pickRappel} = modules.rappel ?? {};
  if (!rappelClips) throw new Error('Rappel still has one script with three speeds');
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const distance = (a,b) => Math.max(...[
    Math.abs(a.x-b.x), Math.abs(a.y-b.y), Math.abs(a.rot-b.rot),
    ...Array.from(new Set([...Object.keys(a.pose),...Object.keys(b.pose)]), key => typeof a.pose[key] === 'number'
      ? Math.abs(a.pose[key]-(b.pose[key] ?? 0)) : Number(a.pose[key] !== b.pose[key])),
  ]);
  let joins = 0;
  for (let phase = 0; phase < 2; phase++) {
    for (const a of rappelClips[phase]) for (const b of rappelClips[phase+1]) {
      const end = rappelFrame(a, a.at(-1).at), start = rappelFrame(b, 0);
      check(distance(end,start) <= .01 && end.face === start.face &&
        end.rope === start.rope && end.rolling === start.rolling, 'Rappel join drift');
      const before = rappelFrame(a,a.at(-1).at-.001), after = rappelFrame(b,.001);
      check(distance(before,end) <= .01 && distance(after,start) <= .01, 'Rappel join has a snap');
      joins++;
    }
  }
  let bits = 271;
  Math.random = () => {
    bits = (Math.imul(1664525,bits)+1013904223) >>> 0;
    return bits/2**32;
  };
  const counts = [0,0,0], combinations = new Set();
  let last = -1;
  for (let run = 0; run < 12000; run++) {
    const next = pickRappel(last);
    check(Number.isInteger(next) && next >= 0 && next < 27, 'Rappel picked an invalid combination');
    check(last === -1 || next%3 !== last%3, 'Rappel repeated its ending kind');
    counts[next%3]++;
    combinations.add(next);
    last = next;
  }
  check(counts.every(n => n >= 3600 && n <= 4400), 'Rappel ending imbalance: '+counts);
  check(combinations.size === 27, 'Rappel random choices missed combinations');
  const body = fixture('rappel');
  const {startStick} = modules.stick;
  last = -1;
  for (let run = 0; run < 36; run++) {
    const stage = startStick(body,'rappel');
    const canvas = body.parentNode.querySelector('.stick-stage');
    const next = Number(canvas?.dataset.variant);
    check(canvas?.dataset.routine === 'rappel' && next >= 0 && next < 27, 'Rappel did not start normally');
    check(last === -1 || next%3 !== last%3, 'Player repeated a Rappel ending kind');
    last = next;
    stage.stop();
  }
  body.style.width = '290px';
  const crowded = startStick(body,'rappel');
  check(body.parentNode.querySelector('.stick-stage')?.dataset.routine !== 'rappel',
    'Rappel started without a clear gutter');
  crowded?.stop();
  for (const [variant, time] of [[18,.74],[0,2.12],[13,3.5]]) {
    const replay = runMuse('rappel',variant,time);
    check(!replay.setup && !Object.keys(replay.issues).length,
      'Rappel reply interruption lost a frame rule: '+JSON.stringify(replay.issues));
  }
  return [
    'PASS Rappel reply exits interrupted a rope descent, a sprint, and a roll',
    'PASS player picked 36 Rappel takes with no consecutive ending repeats and skipped the narrow layout',
    'PASS all '+joins+' Rappel joins within 0.01 px/rad, including near-boundary samples',
    'PASS 12,000 Rappel choices | ending counts '+counts.join('/')+' | 0 consecutive repeats | 27 combinations',
  ];
};
