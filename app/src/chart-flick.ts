import { TransformData, type FreeLayoutPluginContext } from '@flowgram.ai/free-layout-editor';
import { playful } from './buildup';
import { removeStepsNow } from './live';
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
const motion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

function throwLeaves(step: DOMRect, view: DOMRect, flick: Flick, travel: Point) {
  const { end, velocity } = flick;
  const exits: [Side, number, number, number][] = [
    ['left', end.x - view.left, step.left - view.left, step.right - view.left],
    ['right', view.right - end.x, view.right - step.right, view.right - step.left],
    ['top', end.y - view.top, step.top - view.top, step.bottom - view.top],
    ['bottom', view.bottom - end.y, view.bottom - step.bottom, view.bottom - step.top],
  ];
  return exits.some(([side, pointerGap, stepGap, remaining]) => {
    const normal = NORMALS[side];
    return pointerGap <= EDGE_MARGIN && stepGap <= 32 && dot(flick.travel, normal) >= DELETE_TRAVEL
      && dot(velocity, normal) >= DELETE_SPEED && dot(travel, normal) >= remaining + 6;
  });
}

const translate = (x: number, y: number) => `translate(${x}px, ${y}px)`;
const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high);

export function flickStep(ctx: FreeLayoutPluginContext, step: HTMLElement, flick: Flick, narrow: boolean) {
  const host = step.closest('.chart'), id = step.dataset.nodeId;
  const node = id && ctx.document.getNode(id);
  if (!host || !id || !node || node.disposed) return false;
  const rect = step.getBoundingClientRect(), view = host.getBoundingClientRect();
  const scale = ctx.playground.config.finalScale || 1;
  const speed = length(flick.velocity);
  const state = currentState();
  const { x, y } = node.getData(TransformData).position;
  const factor = Math.min(125, 220 / speed);
  const throwBy = { x: flick.velocity.x * factor, y: flick.velocity.y * factor };
  if (throwLeaves(rect, view, flick, throwBy)) {
    const finish = () => {
      if (currentState().current !== state.current || node.disposed || !step.isConnected) return;
      const position = node.getData(TransformData).position;
      if (position.x !== x || position.y !== y) return;
      if (outside(step.getBoundingClientRect(), host.getBoundingClientRect())) removeStepsNow([id]);
      else log('chart.op', { op: { op: 'move', narrow, moves: [{ id, x: Math.round(x), y: Math.round(y) }] } });
    };
    if (outside(rect, view)) finish();
    else {
      const flight = step.animate([
        { transform: 'none' }, { transform: translate(throwBy.x / scale, throwBy.y / scale) },
      ], { duration: motion() ? 120 : 0, easing: 'ease-out', fill: 'forwards' });
      void flight.finished.then(finish, finish).finally(() => flight.cancel());
    }
    return true;
  }

  const added = state.ops.some((op) => op.op === 'add_box' && op.id === id);
  const placed = state.ops.some((op) => op.op === 'move'
    && !!op.narrow === narrow && op.moves?.some((move: { id: string }) => move.id === id));
  if (!added || placed || length(flick.travel) < 45 || outside(rect, view)) return false;

  const dx = clamp(throwBy.x * 0.64, view.left + 12 - rect.left, view.right - 12 - rect.right);
  const dy = clamp(throwBy.y * 0.64, view.top + 12 - rect.top, view.bottom - 12 - rect.bottom);
  const op = {
    op: 'move', narrow,
    moves: [{ id, x: Math.round(x + dx / scale), y: Math.round(y + dy / scale) }],
  };
  log('chart.op', { op });
  if (motion()) {
    const arrive = { transform: 'none' };
    const from = { transform: translate(-dx / scale, -dy / scale) };
    const bounce = { transform: translate(dx * 0.07 / scale, dy * 0.07 / scale), offset: 0.7 };
    const lively = playful();
    step.animate(lively ? [from, bounce, arrive] : [from, arrive], {
      duration: lively ? 300 : 160, easing: 'ease-out',
    });
  }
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
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', `M ${x - view.left} ${y - view.top} L ${end.x} ${end.y}
    M ${wing(0.55)} L ${end.x} ${end.y} L ${wing(-0.55)}`);
  path.setAttribute('pathLength', '1');
  svg.append(path);
  host.append(svg);

  const shot = path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
    duration: 140, easing: 'ease-out', fill: 'both',
  });
  void shot.finished.then(() => {
    if (hit) { land(); return; }
    return svg.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(12px)' }], {
      duration: 140, fill: 'forwards',
    }).finished;
  }).finally(() => svg.remove());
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
    if (motion()) shoot(host, origin, { x: origin.x + aim.x * 145, y: origin.y + aim.y * 145 }, false, () => {});
    return;
  }

  const delta = minus(origin, center(nearest.rect));
  const across = Math.abs(delta.x) * nearest.rect.height >= Math.abs(delta.y) * nearest.rect.width;
  const face = across ? (delta.x >= 0 ? 'right' : 'left') : (delta.y >= 0 ? 'bottom' : 'top');
  const plan = currentState().current;
  const land = () => {
    if (currentState().current !== plan || !step.isConnected || target.disposed || hasLine()) return;
    const op = { op: 'add_line', from, to, words: '', fromPort: `out-${side}`, toPort: `in-${face}`, narrow: host.closest('[data-mode]')?.getAttribute('data-mode') === 'narrow' };
    log('chart.op', { op });
  };
  if (motion()) shoot(host, origin, edgeCenter(nearest.rect, face), true, land);
  else land();
}
