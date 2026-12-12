import { TransformData, type FreeLayoutPluginContext } from '@flowgram.ai/free-layout-editor';
import { animate, inertia, spring } from 'motion';
import { canMove, play, stopWhenStill } from './ui-motion';
import { applyOp, removeStepsNow } from './live';
import { currentState, log } from './record';

type Point = { x: number; y: number };
type Sample = Point & { time: number };
type Flick = { end: Point; travel: Point; velocity: Point };
type Side = 'left' | 'right' | 'top' | 'bottom';

const FLICK_SPEED = 0.65;
const DELETE_SPEED = 1.25;
const DELETE_TRAVEL = 145;
const EDGE_MARGIN = 20;
const NORMALS: Record<Side, Point> = {
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
  top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 },
};
const length = ({ x, y }: Point) => Math.hypot(x, y);
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const sample = (e: MouseEvent): Sample => ({ x: e.clientX, y: e.clientY, time: e.timeStamp });
// Motion expects milliseconds for the decay and pixels per second for release speed.
const DECAY = -(1000 / 60) / Math.log(0.85);
const FLIGHT = 0.32;

export class FlickStroke {
  readonly start: Sample;
  private recent: Sample[];

  constructor(event: MouseEvent) {
    this.start = sample(event);
    this.recent = [this.start];
  }

  move(event: MouseEvent) {
    const now = sample(event), previous = this.recent[this.recent.length - 1];
    if (now.x === previous.x && now.y === previous.y) return;
    this.recent.push(now);
    while (this.recent.length > 2 && now.time - this.recent[1].time > 85) this.recent.shift();
  }

  release(event: MouseEvent): Flick | null {
    const end = sample(event);
    if (!Number.isFinite(end.x) || !Number.isFinite(end.y)) return null;
    this.move(event);
    const last = this.recent[this.recent.length - 1];
    if (end.time - last.time > 65) return null;
    const base = this.recent[0], dt = Math.max(16, end.time - base.time);
    const velocity = { x: (end.x - base.x) / dt, y: (end.y - base.y) / dt };
    return length(velocity) >= FLICK_SPEED ? { end, velocity, travel: minus(end, this.start) } : null;
  }
}

export function flickEdge(box: HTMLElement, event: PointerEvent): Side | undefined {
  const r = box.getBoundingClientRect(), x = event.clientX, y = event.clientY;
  const edges: [Side, number][] = [
    ['left', x - r.left], ['right', r.right - x], ['top', y - r.top], ['bottom', r.bottom - y],
  ];
  const [side, distance] = edges.reduce((a, b) => a[1] <= b[1] ? a : b);
  return distance >= 0 && distance < Math.min(9, r.height / 5) ? side : undefined;
}

const outside = (r: DOMRect, view: DOMRect) =>
  r.right <= view.left || r.left >= view.right || r.bottom <= view.top || r.top >= view.bottom;

function exitDistance(step: DOMRect, view: DOMRect, flick: Flick, aim: Point, reach: number) {
  const { end, velocity } = flick;
  const exits: [Side, number, number, number][] = [
    ['left', end.x - view.left, step.left - view.left, step.right - view.left],
    ['right', view.right - end.x, view.right - step.right, view.right - step.left],
    ['top', end.y - view.top, step.top - view.top, step.bottom - view.top],
    ['bottom', view.bottom - end.y, view.bottom - step.bottom, view.bottom - step.top],
  ];
  let distance = Infinity;
  for (const [side, pointerGap, stepGap, remaining] of exits) {
    const normal = NORMALS[side], along = dot(aim, normal);
    if (pointerGap <= EDGE_MARGIN && stepGap <= 32 && dot(flick.travel, normal) >= DELETE_TRAVEL
      && dot(velocity, normal) >= DELETE_SPEED && along * reach >= remaining + 6) {
      distance = Math.min(distance, Math.max(0, (remaining + 6) / along));
    }
  }
  return distance;
}

const flights = new WeakMap<HTMLElement, () => void>();

function fly(step: HTMLElement, speed: number, distance: number, draw: (travel: number) => void,
    finishFlight: () => void, settle: boolean) {
  flights.get(step)?.();
  if (!canMove() || distance <= 0) { finishFlight(); return; }
  const reach = speed * DECAY;
  const curve = inertia({ keyframes: [0], velocity: speed * 1000, timeConstant: DECAY, power: DECAY / 1000, restDelta: 0 });
  const edgeTime = -DECAY * Math.log1p(-distance / reach);
  const coast = Math.min(settle ? 0.155 : FLIGHT, edgeTime / 1000);
  const reached = curve.next(coast * 1000).value;
  const rebound = settle && reached < distance ? spring({ keyframes: [reached, distance],
    velocity: (reach - reached) / DECAY * 1000, stiffness: 2300, damping: 35 }) : null;
  const duration = rebound ? coast + 0.19 : coast;
  // Use the individual translate property so the box's hover transform does not ease each flight sample.
  const before = step.style.translate;
  draw(0);
  const animation = animate(0, duration, { duration, ease: 'linear', onUpdate: (t) => {
    if (step.isConnected) draw(t <= coast || !rebound ? curve.next(t * 1000).value : rebound.next((t - coast) * 1000).value);
  } });
  const finish = () => {
    if (flights.get(step) !== finish) return;
    flights.delete(step);
    unwatch();
    animation.stop();
    draw(distance);
    finishFlight();
    step.style.translate = before;
  };
  const unwatch = stopWhenStill(finish);
  flights.set(step, finish);
  void animation.then(finish);
}

export function flickStep(ctx: FreeLayoutPluginContext, step: HTMLElement, flick: Flick, narrow: boolean) {
  const host = step.closest('.chart'), id = step.dataset.nodeId;
  const node = id && ctx.document.getNode(id);
  if (!host || !id || !node || node.disposed) return false;
  const rect = step.getBoundingClientRect(), view = host.getBoundingClientRect();
  const scale = ctx.playground.config.finalScale || 1;
  const speed = length(flick.velocity);
  const state = currentState();
  const { x, y } = node.getData(TransformData).position;
  const aim = { x: flick.velocity.x / speed, y: flick.velocity.y / speed };
  const reach = speed * DECAY, flightReach = reach * (1 - Math.exp(-FLIGHT * 1000 / DECAY));
  const leave = exitDistance(rect, view, flick, aim, flightReach);
  if (Number.isFinite(leave)) {
    const stillAtRelease = () => {
      const position = node.getData(TransformData).position;
      return step.isConnected && !node.disposed && currentState().current === state.current
        && position.x === x && position.y === y;
    };
    if (outside(rect, view) || !canMove()) {
      if (stillAtRelease()) removeStepsNow([id]);
    } else {
      fly(step, speed, leave, (travel) => {
        step.style.translate = `${aim.x * travel / scale}px ${aim.y * travel / scale}px`;
      }, () => {
        if (!stillAtRelease()) return;
        if (outside(step.getBoundingClientRect(), host.getBoundingClientRect())) removeStepsNow([id]);
        else log('chart.op', { op: { op: 'move', narrow, moves: [{ id, x: Math.round(x), y: Math.round(y) }] } });
      }, false);
    }
    return true;
  }

  const added = state.ops.some((op) => op.op === 'add_box' && op.id === id);
  const placed = state.ops.some((op) => op.op === 'move'
    && !!op.narrow === narrow && op.moves?.some((move: { id: string }) => move.id === id));
  if (!added || placed || length(flick.travel) < 45 || outside(rect, view)) return false;

  const toX = aim.x > 0 ? (view.right - 12 - rect.right) / aim.x
    : aim.x < 0 ? (view.left + 12 - rect.left) / aim.x : Infinity;
  const toY = aim.y > 0 ? (view.bottom - 12 - rect.bottom) / aim.y
    : aim.y < 0 ? (view.top + 12 - rect.top) / aim.y : Infinity;
  const boundary = Math.max(0, Math.min(toX, toY));
  const distance = Math.min(reach, boundary);
  const op = {
    op: 'move', narrow,
    moves: [{ id, x: Math.round(x + aim.x * distance / scale), y: Math.round(y + aim.y * distance / scale) }],
  };
  log('chart.op', { op });
  applyOp(op);
  fly(step, speed, distance, (travel) => {
    const remaining = travel - distance;
    step.style.translate = `${aim.x * remaining / scale}px ${aim.y * remaining / scale}px`;
  }, () => {}, distance === reach);
  return true;
}

const center = (r: DOMRect): Point => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const edgeCenter = (r: DOMRect, side: Side): Point => {
  const mid = center(r), n = NORMALS[side];
  return { x: mid.x + n.x * r.width / 2, y: mid.y + n.y * r.height / 2 };
};

function shoot(host: Element, { x, y }: Point, tip: Point, hit: boolean, land: () => void) {
  const view = host.getBoundingClientRect(), end = minus(tip, view);
  const angle = Math.atan2(tip.y - y, tip.x - x);
  const wing = (a: number) => `${end.x - 8 * Math.cos(angle + a)} ${end.y - 8 * Math.sin(angle + a)}`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('grapple-shot');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `M ${x - view.left} ${y - view.top} L ${end.x} ${end.y}
    M ${wing(0.55)} L ${end.x} ${end.y} L ${wing(-0.55)}`);
  path.setAttribute('pathLength', '1');
  svg.append(path);
  host.append(svg);

  play(path, { strokeDashoffset: [1, 0] }, { duration: 0.14, ease: 'easeOut' }, () => {
    if (hit) { land(); svg.remove(); return; }
    play(svg, { opacity: [1, 0], transform: ['none', 'translateY(12px)'] },
      { duration: 0.14 }, () => svg.remove());
  });
}

export function isGrapple(side: Side, flick: Flick) {
  const n = NORMALS[side];
  return length(flick.travel) >= 34 && dot(flick.travel, n) >= 18
    && dot(flick.velocity, n) >= length(flick.velocity) / 2;
}

export function grapple(ctx: FreeLayoutPluginContext, step: HTMLElement, side: Side, stroke: FlickStroke, flick: Flick) {
  const host = step.closest('.chart'), from = step.dataset.nodeId;
  if (!host || !from) return;
  const view = host.getBoundingClientRect(), origin = edgeCenter(step.getBoundingClientRect(), side);
  const aim = { x: flick.velocity.x / length(flick.velocity), y: flick.velocity.y / length(flick.velocity) };
  let nearest: { step: HTMLElement; rect: DOMRect; distance: number } | undefined;
  for (const other of Array.from(host.querySelectorAll<HTMLElement>('.box[data-node-id]'))) {
    if (other === step) continue;
    const rect = other.getBoundingClientRect(), delta = minus(center(rect), stroke.start);
    const distance = length(delta);
    if (outside(rect, view) || dot(delta, aim) < distance * 0.866) continue;
    if (!nearest || distance < nearest.distance) nearest = { step: other, rect, distance };
  }
  const to = nearest?.step.dataset.nodeId;
  const target = to && ctx.document.getNode(to);
  const hasLine = () => ctx.document.linesManager.getAllLines().some((line) => line.from?.id === from && line.to?.id === to);
  if (!nearest || !target || !to || hasLine()) {
    const reach = length(flick.velocity) * DECAY;
    const tip = {
      x: Math.max(view.left, Math.min(view.right, origin.x + aim.x * reach)),
      y: Math.max(view.top, Math.min(view.bottom, origin.y + aim.y * reach)),
    };
    if (canMove()) shoot(host, origin, tip, false, () => {});
    return;
  }

  const delta = minus(origin, center(nearest.rect));
  const across = Math.abs(delta.x) * nearest.rect.height >= Math.abs(delta.y) * nearest.rect.width;
  const face = across ? (delta.x >= 0 ? 'right' : 'left') : (delta.y >= 0 ? 'bottom' : 'top');
  const plan = currentState().current;
  const land = () => {
    if (currentState().current !== plan || !step.isConnected || target.disposed || hasLine()) return;
    const op = { op: 'add_line', from, to, words: '', fromPort: `out-${side}`, toPort: `in-${face}` };
    log('chart.op', { op });
    applyOp(op);
  };
  if (canMove()) shoot(host, origin, edgeCenter(nearest.rect, face), true, land);
  else land();
}
