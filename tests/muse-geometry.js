// The frame probe uses the same coordinate space and pixel scale as the canvas.
const scenery = document.createElement('canvas');
const sceneryInk = scenery.getContext('2d', {willReadFrequently:true});
let tracking = null, paintingActor = false, frameActors = [], tracks = new Map();
let frameMutation, actorSlot = -1, looseHands = [];

for (const method of ['save','restore','beginPath','closePath','rect','clip','moveTo','lineTo','arc',
  'ellipse','arcTo','quadraticCurveTo','bezierCurveTo','fill','stroke','fillRect','strokeRect','fillText','clearRect']) {
  const original = methods[method];
  methods[method] = function (...args) {
    if (this === tracking && !paintingActor) {
      sceneryInk.setTransform(this.getTransform());
      if (['fill','stroke','fillRect','strokeRect','fillText'].includes(method)) {
        for (const prop of ['globalAlpha','lineWidth','lineCap','lineJoin','font','textAlign','textBaseline']) sceneryInk[prop] = this[prop];
      }
      original.apply(sceneryInk,args);
    }
    return original.apply(this,args);
  };
}

function pointToSegment(p, a, b) {
  const dx = b.x-a.x, dy = b.y-a.y;
  const k = Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy || 1)));
  return Math.hypot(p.x-a.x-k*dx,p.y-a.y-k*dy);
}

function checkLimbs(legs, arms, spine, scale, front) {
  if (front || scale < .38) return;
  const [far, near] = legs;
  const spread = Math.max(...[1,2].flatMap(i => [
    Math.min(pointToSegment(near[i],far[0],far[1]),pointToSegment(near[i],far[1],far[2])),
    Math.min(pointToSegment(far[i],near[0],near[1]),pointToSegment(far[i],near[1],near[2])),
  ])) * scale;
  requireRule(spread >= Math.min(2.4,3*scale), 'merged legs', +spread.toFixed(2));
  const [shoulder, elbow, hand] = arms[1];
  const hip = spine[0], back = spine[1], chest = spine[2];
  const folded = pointToSegment(hand,hip,back)*scale < Math.min(2.8,3.5*scale) &&
    Math.min(pointToSegment(elbow,hip,back), pointToSegment(elbow,back,chest))*scale < Math.min(4,5*scale);
  requireRule(!folded,'arm folded over hip',[hand.x-hip.x,hand.y-hip.y]);
}

function checkParts(box, origin, head, wrists, scale, hiddenBody = false) {
  if (scale < .38) return;
  const components = box ? islands(box.pixels) : [];
  const contains = (p,[x,y,w,h]) => p.x >= x-1 && p.x <= x+w+1 && p.y >= y-1 && p.y <= y+h+1;
  const heads = components.filter(b => head && contains(head,b));
  requireRule(!components.length || heads.length || !hiddenBody,'lone hand');
  for (const b of components) {
    if (heads.includes(b)) continue;
    const hand = wrists.find(p=>contains(p,b));
    const occluded = hiddenBody && heads.length && hand && b[2]>=3 && b[3]>=3 &&
      textBoxes.some(({left,top,right,bottom}) =>
        origin.x+b[0] <= right+2 && origin.x+b[0]+b[2] >= left-2 &&
        origin.y+b[1] <= bottom+3 && origin.y+b[1]+b[3] >= top-3);
    requireRule(!!occluded,'detached part',b);
  }
}

function recordSupport(x, y, feet, wrists, rest, mode, view, stride, silhouette) {
  if (!tracking) return;
  frameActors[actorSlot < 0 ? frameActors.length : actorSlot] = {x,y,feet,wrists,rest,mode,view,stride,silhouette};
}

function checkSupportFrame(canvas) {
  if (!frameActors.length) return;
  const pixels = sceneryInk.getImageData(0,0,canvas.width,canvas.height).data;
  const touches = ({x,y}, r, vertical = r) => {
    for (let py=Math.max(0,Math.ceil(y-vertical));py<=Math.min(canvas.height-1,y+vertical);py++) {
      for (let px=Math.max(0,Math.ceil(x-r));px<=Math.min(canvas.width-1,x+r);px++) {
        if (pixels[(py*canvas.width+px)*4+3]>=120) return true;
      }
    }
    return false;
  };
  frameActors.forEach((actor,index) => {
    if (!actor) return;
    const {x,y,feet,wrists,rest,mode,view,stride,silhouette} = actor;
    const grounded = feet.some(p=>touches(p,2.5,2)) || rest.some(p=>touches(p,2.5,1.8));
    const grip = !grounded && wrists.some(p=>touches(p,2.5));
    const supported = frameMutation?.support !== false && (grounded || grip);
    if (current === 'rappel' && silhouette) {
      const {bottom,rope} = silhouette;
      const lineBelow = touches({x,y:bottom+1},2,3);
      const textBelow = textBoxes.some(t=>t.left<=x && x<t.right && t.top>=bottom-2 && t.top<=bottom+4);
      requireRule(grounded || lineBelow || textBelow || (rope && touches(wrists[1],2.5)),
        'Rappel visible support',[+x.toFixed(1),bottom,mode ?? null]);
    }
    const trace = tracks.get(index) ?? [];
    trace.push({x,y,tick,supported,grip,mode,view,stride});
    tracks.set(index,trace);
  });
}

function checkStrides() {
  const end = tick;
  for (const trace of tracks.values()) {
    let start = 0;
    while (start < trace.length - 1) {
      const first = trace[start], next = trace[start+1];
      const direction = Math.sign(next.x-first.x);
      let stop = start+1;
      while (direction && first.stride && stop < trace.length) {
        const a = trace[stop-1], b = trace[stop];
        if (!b.stride || b.stride.face !== first.stride.face || b.tick !== a.tick+1 ||
            (b.x-a.x)*direction <= 0 || Math.abs(b.y-a.y) > .5) break;
        stop++;
      }
      const last = trace[stop-1];
      if (Math.abs(last.x-first.x) >= 38) {
        const poses = trace.slice(start,stop).map(f=>f.stride);
        const gap = Math.max(...poses.map(p=>p.gap));
        const knee = Math.max(...poses.map(p=>p.knee));
        tick = first.tick;
        requireRule(gap >= 7.25 && knee >= 4.5,'narrow side stride',[+gap.toFixed(2),+knee.toFixed(2)]);
      }
      start = stop;
    }
  }
  tick = end;
}

function jumpFrames(trace) {
  const covered = new Uint8Array(trace.length);
  for (let start=0;start<trace.length-2;start++) {
    const from = trace[start];
    if (!from.supported || from.y-trace[start+1].y < .05) continue;
    let apex = from.y, descending = false;
    for (let end=start+1;end<Math.min(start+241,trace.length);end++) {
      const to = trace[end], last = trace[end-1];
      if (to.tick !== last.tick+1 || (descending && to.y<last.y-.8)) break;
      apex = Math.min(apex,to.y);
      descending ||= to.y-apex>.8;
      if (descending && to.supported && apex <= Math.min(from.y,to.y)-2.5) covered.fill(1,start+1,end);
    }
  }
  return covered;
}

function checkArcs() {
  const end = tick, failed = new Map(), runs = [];
  for (const [index,trace] of tracks) {
    const jumps = jumpFrames(trace);
    let start = 0;
    while (start < trace.length) {
      if (trace[start].supported || jumps[start]) { start++; continue; }
      let stop = start+1;
      while (stop < trace.length && !trace[stop].supported && !jumps[stop] &&
        trace[stop].tick === trace[stop-1].tick+1) stop++;
      const before = trace[start-1], after = trace[stop];
      const first = trace[start], last = trace[stop-1], span = trace.slice(start,stop);
      const bounded = before?.supported && after?.supported && first.tick === before.tick+1 && after.tick === last.tick+1;
      const grabbed = bounded && ((after.mode && !first.mode && span.length<=80) ||
        (after.grip && span.length<=28 && before.y-after.y>6 &&
          span.every((f,i)=>!i || f.y<=span[i-1].y+1)));
      const dropped = bounded && span.length <= 42 && after.y-before.y>6 &&
        span.every((f,i)=>!i || f.y >= span[i-1].y-1);
      // A departing actor only has to cross the edge within its observed fall.
      const nearEdge = f => f.x-f.view[0]<28 || f.view[2]-f.x<28 ||
        f.y-f.view[1]<38 || f.view[3]-f.y<26;
      const entry = trace.slice(Math.max(0,start-16),start+1).find(f=>f.tick>=first.tick-16);
      const departing = (!after || after.tick > last.tick+1) && nearEdge(last) && span.length <= 76 &&
        (Math.abs(last.x-entry.x)>10 || Math.abs(last.y-entry.y)>10);
      if (!dropped && !departing && !grabbed && !(bounded && span.length <= 3)) {
        if (runs.length<12) runs.push([index,first.tick,last.tick,Math.round(first.x),Math.round(first.y),first.mode??null]);
        for (const f of span) failed.set(f.tick,[index,+f.x.toFixed(1),+f.y.toFixed(1),f.mode??null,first.tick,last.tick]);
      }
      start=stop;
    }
  }
  for (const [at,detail] of [...failed].sort(([a],[b])=>a-b)) {
    tick=at;
    requireRule(false,'missing support',detail);
  }
  if (failed.size) issues.get('missing support').runs = runs;
  tick=end;
}
