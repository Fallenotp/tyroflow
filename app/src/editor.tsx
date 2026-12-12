import { useEffect, useMemo, useRef, useState } from 'react';
import { toArchify } from './to-archify';
import { StepList } from './step-list';
import { api } from './claude-runtime';
import {
  EditorRenderer, FreeLayoutEditorProvider, FreeLayoutProps, WorkflowNodeRenderer, useNodeRender,
  usePlaygroundTools, useClientContext, LineType, WorkflowNodeProps, WorkflowDragService, TransformData,
} from '@flowgram.ai/free-layout-editor';
import { createFreeLinesPlugin } from '@flowgram.ai/free-lines-plugin';
import { LineLabel } from './line-card';
import { createFreeSnapPlugin } from '@flowgram.ai/free-snap-plugin';
import { Maximize, Plus, Minus, SquarePlus, Undo2, Redo2, Info, ChevronRight, X, ArrowRight, ArrowDown, ArrowDownRight , BroomSparkles } from 'lucide-react';
import { Rectangle } from '@flowgram.ai/utils';
import { useRecord, withEdits, startsFromSample } from './record';
import '@flowgram.ai/free-layout-editor/index.css';
import { PlaygroundDrag } from '@flowgram.ai/free-layout-editor';
// The library scrolls the chart when something is dragged to its edge, but it assumes a mouse has moved first.
// A finger or pen drag has no mouse move, so that step threw an error over and over. Skip it until there is one.
{ const P: any = (PlaygroundDrag as any)?.prototype; const was = P?.fireScroll;
  if (was && !P.__guarded) { P.__guarded = true; P.fireScroll = function (k: string, add: boolean) { if (!this._lastMouseMoveEvent) return; return was.call(this, k, add); }; } }

import './chart.css';
import chart from './generated/chart.json';
import { toSurface, NARROW } from './archify-bridge';
import { Box } from './box';
import { tidyPlaces } from './tidy';
import { KINDS, kindOf, areaOf } from './kinds';
import { PlanningStrip } from './planning-strip';
import { setSurface, registerApplier, applyOp, setOpen, useOpen, useSurface, setFileNote, useFileNote, registerFit, registerPan, sizeHeld, closeStep, onRemoveSteps } from './live';
import { skipBuild, building } from './buildup';
import { animate, spring } from 'motion';
import { canMove, stopWhenStill } from './ui-motion';
import { stepIntoView } from './live';
import { log, currentState, subscribe } from './record';
import { FlickStroke, flickStep } from './chart-flick';

const SIDES = ['left', 'right', 'top', 'bottom'] as const;
const ROLE_COLOR: Record<string, string> = { main: '#8a8a96', branch: '#f0a83a', async: '#0a84ff', return: '#34c759', error: '#ff5a52' };

// While code is changing the chart (replaying, re-arranging), changes are not treated as the person's own.
let busy = 0, ownRemove = 0;
const quietly = (f: () => void) => { busy++; try { f(); } finally { setTimeout(() => busy--, 120); } };
let lastGone: any = null;

const paintLines = (ctx: any) =>
  ctx.document.linesManager.getAllLines().forEach((l: any) => {
    const c = (ROLE_COLOR as any)[l.lineData?.role]; l.lockedColor = l.lineData?.role && l.lineData.role !== 'main' && c ? c : undefined;
  });

function useProps(startNarrow: boolean) {
  return useMemo<FreeLayoutProps>(
    () => ({
      background: { backgroundColor: 'transparent', dotColor: 'rgba(130, 145, 165, 0.28)', dotSize: 1, gridSize: 20 } as any,
      readonly: false,
      initialData: toSurface(chart as any, startNarrow),
      nodeRegistries: [
        {
          type: 'box',
          meta: {
            defaultPorts: SIDES.flatMap((s) => [
              { type: 'input', portID: `in-${s}`, location: s },
              { type: 'output', portID: `out-${s}`, location: s },
            ]),
          },
          formMeta: { render: ({ form }: any) => <Box data={form.values} /> },
        } as any,
      ],
      materials: {
        renderDefaultNode: (props: WorkflowNodeProps) => {
          const { form } = useNodeRender();
          return (
            <WorkflowNodeRenderer className="box-wrap" node={props.node}>
              {form?.render()}
            </WorkflowNodeRenderer>
          );
        },
      },
      lineColor: { hidden: 'transparent', default: '#64748b', drawing: '#0891b2', hovered: '#0891b2', selected: '#0891b2', error: '#e11d48', flowing: '#64748b' },
      setLineRenderType: () => LineType.LINE_CHART,
      setLineClassName: (_ctx, line) => `role-${line.lineData?.role ?? 'main'}`,
      twoWayConnection: true,
      nodeEngine: { enable: true },
      history: { enable: true, enableChangeNode: true },
      // lines are moved from their handoff card (Goes from / Goes to), not by dragging them: a stray finger must never pull a line off its box
      canResetLine: () => false,
      // a stray Delete or Backspace key (or anything else inside the chart engine) must never take a step away behind the record's back:
      // removals go through the app so they can be undone
      canDeleteNode: () => false,
      onContentChange(ctx, ev: any) {
        setSurface(ctx.document.toJSON());
        if (busy) return;
        // safety net: if the engine removes a step some other way, write it down, so the record and the chart never disagree and Undo brings it back
        if (ev?.type === 'DELETE_NODE' && !ownRemove && ev.entity?.id && ev.entity.id !== 'root') {
          log('chart.op', { op: { op: 'remove_box', id: ev.entity.id } });
          setTimeout(() => { try { ctx.selection.selection = ctx.selection.selection.filter((n: any) => !n.disposed); } catch {} }, 0);
          return;
        }
        // a line the person drew by hand, moved to another box, or deleted: keep it in the record so it comes back
        if (ev?.type === 'ADD_LINE') {
          setTimeout(() => {
            const line = ev.entity; if (!line || line.disposed || line.isDrawing || !line.from || !line.to) return;
            if (line.lineData?.id) return;
            const j = line.toJSON?.() || {};
            const reuse = lastGone && Date.now() - lastGone.t < 1500 && (lastGone.from === line.from.id || lastGone.to === line.to.id) ? lastGone : null; lastGone = null;
            let id = reuse?.id || `${line.from.id}_to_${line.to.id}`;
            while (!reuse && ctx.document.linesManager.getAllLines().some((l: any) => l !== line && l.lineData?.id === id)) id += '_2';
            line.lineData = { id, label: reuse?.label ?? '', role: reuse?.role ?? 'main' };
            log('chart.op', { op: { op: 'add_line', id, from: line.from.id, to: line.to.id, words: reuse?.label ?? '', fails: reuse?.role === 'error', fromPort: j.sourcePortID, toPort: j.targetPortID } });
            paintLines(ctx); setSurface(ctx.document.toJSON());
          }, 60);
        } else if (ev?.type === 'DELETE_LINE') {
          const d = ev.entity?.lineData; if (!d?.id) return;
          lastGone = { ...d, from: ev.entity?.from?.id, to: ev.entity?.to?.id, t: Date.now() };
          log('chart.op', { op: { op: 'remove_line', id: d.id } });
        }
      },
      onAllLayersRendered(ctx) {
        paintLines(ctx);
        setSurface(ctx.document.toJSON());
        ctx.document.fitView(false);
      },
      plugins: () => [
        createFreeSnapPlugin({ edgeColor: '#0891b2', alignColor: '#0891b2', edgeLineWidth: 1, alignLineWidth: 1, alignCrossWidth: 8 }),
        createFreeLinesPlugin({ renderInsideLine: LineLabel }),
      ],
    }),
    []
  );
}

type Position = { x: number; y: number };
type ChartMove = Position & { id: string };

function moveNodes(ctx: ReturnType<typeof useClientContext>, from: Map<string, Position>,
    moves: ChartMove[], tidy: boolean, land: () => void) {
  if (!canMove()) { land(); return; }
  const moving = moves.flatMap((move) => {
    const origin = from.get(move.id), node = ctx.document.getNode(move.id);
    if (!origin || !node) return [];
    const dx = move.x - origin.x, dy = move.y - origin.y, distance = Math.hypot(dx, dy);
    return distance < 1 ? [] : [{ origin, node, dx, dy, distance }];
  });
  if (!moving.length) { land(); return; }
  const duration = tidy ? 0.76 : 0.32;
  const farthest = Math.max(...moving.map(({ distance }) => distance));
  const tracks = moving.map(({ distance, ...move }, index) => {
    const delay = tidy ? duration * 0.16 * distance / farthest : Math.min(index, 6) * 0.012;
    const windup = tidy ? (duration - delay) * 0.2 : 0;
    const settle = duration - delay - windup;
    const tug = tidy ? Math.min(0.07, 16 / distance) : 0;
    // The approved tidy uses exp(-7t) cos(8t). Match its decay and frequency in the Motion spring.
    const curve = spring({ keyframes: [-tug, 1], stiffness: 113 / settle ** 2, damping: 14 / settle,
      velocity: 7 * (1 + tug) / settle, restSpeed: 0, restDelta: 0 });
    if (!tidy) move.node.getData(TransformData).update({ position: move.origin });
    return { ...move, delay, windup, tug, curve };
  });
  const animation = animate(0, duration, { duration, ease: 'linear', onUpdate: (elapsed) => {
    for (const { node, origin, dx, dy, delay, windup, tug, curve } of tracks) {
      if (node.disposed || elapsed <= delay) continue;
      const time = elapsed - delay;
      const k = time < windup ? -tug * Math.sin(time / windup * Math.PI / 2)
        : curve.next((time - windup) * 1000).value;
      node.getData(TransformData).update({ position: { x: origin.x + dx * k, y: origin.y + dy * k } });
    }
    stepIntoView();
  } });
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    unwatch();
    animation.stop();
    land();
  };
  const unwatch = stopWhenStill(finish);
  void animation.then(finish);
  return finish;
}

// Re-arranges the chart when its panel is squeezed or widened, and holds the two quiet corner controls.
function Surface({ box }: { box: React.RefObject<HTMLDivElement> }) {
  const tools = usePlaygroundTools();
  const ctx = useClientContext();
  const mode = useRef<'wide' | 'narrow' | null>(null);
  (window as any).__tf = ctx;
  const rec = useRecord();
  // show the whole chart; in the single-column view fill the width and start at the top, so boxes stay readable
  const fit = () => {
    try {
      if (mode.current !== 'narrow' || !box.current || box.current.clientWidth >= NARROW) {
        // show everything with room around it, and clear of the corner controls
        const j = ctx.document.toJSON() as any; if (!j.nodes.length) return;
        const l = Math.min(...j.nodes.map((n: any) => n.meta.position.x - (n.data?.w ?? 175) / 2)), r = Math.max(...j.nodes.map((n: any) => n.meta.position.x + (n.data?.w ?? 175) / 2));
        const t = Math.min(...j.nodes.map((n: any) => n.meta.position.y)), b = Math.max(...j.nodes.map((n: any) => n.meta.position.y + 110));
        const pad = Math.min(90, (box.current?.clientWidth || 800) * 0.07);
        // room is left at the top for the planning strip
        ctx.playground.config.fitView(new Rectangle(l - pad, t - pad - 30, r - l + pad * 2, b - t + pad * 2 + 40 + 30), false, 0);
        if (ctx.playground.config.config.zoom > 1.25) ctx.playground.config.updateConfig({ zoom: 1.25 });
        return;
      }
      const json = ctx.document.toJSON() as any; if (!json.nodes.length) return;
      const w = box.current.clientWidth, h = box.current.clientHeight, bw = 175 + 150;
      const top = Math.min(...json.nodes.map((n: any) => n.meta.position.y));
      const fh = (bw * h) / w;   // before the chart is laid out its width is 0: do not fit to a size that is not a number
      if (!Number.isFinite(fh) || !Number.isFinite(top) || w <= 0) return;
      ctx.playground.config.fitView(new Rectangle(-bw / 2, top - 44, bw, fh), false, 0);   // the first step starts clear of the progress bar
    } catch {}
  };
  const fitRef = useRef(fit); fitRef.current = fit;
  useEffect(() => { registerFit(() => fitRef.current()); return () => registerFit(null); }, []);
  useEffect(() => { registerPan((dx, dy) => { const c = ctx.playground.config.config; ctx.playground.config.updateConfig({ scrollX: c.scrollX + dx, scrollY: c.scrollY + dy }); }, { get: () => ctx.playground.config.config.zoom || 1, set: (zoom) => ctx.playground.config.updateConfig({ zoom }) }); }, [ctx]);
  const reflow = useRef<() => void>();
  useEffect(() => () => reflow.current?.(), []);
  const lastW = useRef(0);
  const openRef = useRef<string | null>(null);
  const doneRef = useRef<string[]>(['plan:first']);
  const wideSaved = useRef<Map<string, { x: number; y: number }>>(new Map());
  const wasWide = useRef(true);

  // Which way the chart runs: left to right, top to bottom, or chosen by the width of its panel.
  const [flow, setFlow] = useState<'auto' | 'across' | 'down'>(() => { try { return (localStorage.getItem('tyroflow.flow') as any) || 'auto'; } catch { return 'auto'; } });
  const flowRef = useRef(flow); flowRef.current = flow;
  const want = (w: number) => (flowRef.current === 'down' ? 'narrow' : flowRef.current === 'across' ? 'wide' : w < NARROW ? 'narrow' : 'wide');
  // re-arranges every box and line for the new direction
  const arrange = (next: 'wide' | 'narrow') => {
    reflow.current?.();
    skipBuild();
    const laidOut = mode.current !== null;
    const now = ctx.document.toJSON() as any;
    const from = new Map<string, Position>(now.nodes.map((n: any) => [n.id, { ...n.meta.position }]));
    const target = toSurface(chart as any, next === 'narrow');
    const known = new Map<string, any>(target.nodes.map((n: any) => [n.id, n]));
    if (next === 'narrow') wideSaved.current = new Map(now.nodes.map((n: any) => [n.id, n.meta.position]));
    // boxes that are not in the starting chart are placed by following the lines: each one after the boxes that lead to it
    const rank = new Map<string, number>(); const ids = now.nodes.map((n: any) => n.id);
    ids.forEach((id: string) => rank.set(id, 0));
    for (let pass = 0; pass < ids.length; pass++) now.edges.forEach((x: any) => { if (x.data?.role !== 'error' && rank.has(x.sourceNodeID) && rank.has(x.targetNodeID)) rank.set(x.targetNodeID, Math.max(rank.get(x.targetNodeID)!, Math.min(rank.get(x.sourceNodeID)! + 1, ids.length))); });
    const knownNow = now.nodes.filter((n: any) => known.has(n.id));
    const baseY = knownNow.length ? Math.max(...knownNow.map((n: any) => known.get(n.id).meta.position.y)) + 200 : 0;
    const baseX = knownNow.length ? Math.min(...knownNow.map((n: any) => known.get(n.id).meta.position.x)) : 0;
    const slots = new Map<number, number>(); let extra = target.nodes.length;
    [...now.nodes].sort((p: any, q: any) => rank.get(p.id)! - rank.get(q.id)!).forEach((n: any) => {
      const k = known.get(n.id);
      if (next === 'narrow') n.meta.position = k ? k.meta.position : { x: 0, y: extra++ * 150 };
      else if (k) n.meta.position = wideSaved.current.get(n.id) ?? k.meta.position;
      else if (wideSaved.current.has(n.id) && wasWide.current) n.meta.position = wideSaved.current.get(n.id);
      else { const r = rank.get(n.id)!; const s = slots.get(r) ?? 0; slots.set(r, s + 1); n.meta.position = { x: baseX + r * 300, y: baseY + s * 170 }; }
    });
    const ports = new Map<string, any>(target.edges.map((x: any) => [x.data.id, x]));
    now.edges.forEach((x: any) => {
      const k = ports.get(x.data?.id);
      if (k) { x.sourcePortID = k.sourcePortID; x.targetPortID = k.targetPortID; }
      else if (x.data?.role !== 'error') { x.sourcePortID = next === 'narrow' ? 'out-bottom' : 'out-right'; x.targetPortID = next === 'narrow' ? 'in-top' : 'in-left'; }
    });
    quietly(() => {
      ctx.document.linesManager.getAllLines().forEach((l) => l.dispose());
      ctx.document.fromJSON(now);
      paintLines(ctx);
      // positions the person chose for this direction
      mode.current = next;
      currentState().ops.filter((o: any) => o.op === 'move').forEach((o: any) => applyOp(o));
    });
    if (next === 'wide') wasWide.current = true;
    box.current?.setAttribute('data-mode', next);
    const layout = ctx.document.toJSON() as any;
    const moves = layout.nodes.map((n: any) => ({ id: n.id, ...n.meta.position }));
    if (laidOut) {
      reflow.current = moveNodes(ctx, from, moves, false, () => {
        reflow.current = undefined;
        for (const { id, x, y } of moves) ctx.document.getNode(id)?.getData(TransformData).update({ position: { x, y } });
        stepIntoView();
      });
    }
    setSurface(layout);
  };
  const arrangeRef = useRef(arrange); arrangeRef.current = arrange;
  const cycleFlow = () => {
    const nextFlow = flow === 'auto' ? 'down' : flow === 'down' ? 'across' : 'auto';
    setFlow(nextFlow); flowRef.current = nextFlow; try { localStorage.setItem('tyroflow.flow', nextFlow); } catch {}
    setOpen(null);
    const next = want(box.current?.clientWidth || 1000);
    if (next !== (mode.current ?? 'wide')) arrange(next);
    [60, 400].forEach((ms) => setTimeout(() => { fitRef.current(); stepIntoView(); }, ms));
  };

  useEffect(() => {
    if (!box.current) return;
    let t: any;
    const ro = new ResizeObserver(([e]) => {
      clearTimeout(t);
      t = setTimeout(() => {
        const w = e.contentRect.width;
        if (w < 2) return;
        // only a real change of width re-fits the chart; otherwise your own zoom and position are left alone
        const changed = Math.abs(w - lastW.current) > 2; lastW.current = w;
        const next = want(w);
        if (next !== (mode.current ?? 'wide')) arrangeRef.current(next);
        mode.current = next;
        box.current?.setAttribute('data-mode', next);
        if (changed && !openRef.current && !sizeHeld()) [60, 400].forEach((ms) => setTimeout(() => { fitRef.current(); stepIntoView(); }, ms));
      }, 150);
    });
    ro.observe(box.current);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [ctx, box]);

  const waitingRef = useRef<any[]>([]);
  // one place that changes the chart: add a box, add a line. Used by the + button, the AI's reply, and replay on reopening.
  useEffect(() => {
    // A line can arrive before one of the steps it joins (the AI sometimes lists them in that order). Such a line waits here
    // and is drawn as soon as both its steps exist, so it is there whether the plan is being made or opened again later.
    const waiting: any[] = waitingRef.current;
    const apply = (op: any): boolean => {
      let done = false; quietly(() => { done = apply0(op); });
      if (op?.op === 'add_line' && !done && op.from && op.to && op.from !== op.to && (!ctx.document.getNode(op.from) || !ctx.document.getNode(op.to))) {
        const id = op.id || `${op.from}_to_${op.to}`; if (!waiting.some((w) => (w.id || `${w.from}_to_${w.to}`) === id)) waiting.push(op);
      }
      if (op?.op === 'remove_line') { const i = waiting.findIndex((w) => (w.id || `${w.from}_to_${w.to}`) === op.id); if (i >= 0) waiting.splice(i, 1); }
      if (op?.op === 'remove_box') { for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].from === op.id || waiting[i].to === op.id) waiting.splice(i, 1); }
      if (op?.op === 'add_box' && done && waiting.length) {
        for (let i = 0; i < waiting.length; ) { const w = waiting[i]; if (ctx.document.getNode(w.from) && ctx.document.getNode(w.to)) { waiting.splice(i, 1); quietly(() => { apply0(w); }); } else i++; }
      }
      return done;
    };
    const apply0 = (op: any) => {
      const doc = ctx.document;
      const json = doc.toJSON() as any;
      if (op.op === 'add_box') {
        if (!op.id || doc.getNode(op.id)) return false;
        const after = op.after && json.nodes.find((x: any) => x.id === op.after);
        const maxY = json.nodes.length ? Math.max(...json.nodes.map((x: any) => x.meta.position.y)) : -170;
        const minX = json.nodes.length ? Math.min(...json.nodes.map((x: any) => x.meta.position.x)) : 0;
        const narrow = mode.current === 'narrow';
        let pos = { x: minX, y: maxY + 170 };
        if (after && !narrow) {
          pos = { x: after.meta.position.x + 300, y: after.meta.position.y };
          while (json.nodes.some((x: any) => Math.abs(x.meta.position.x - pos.x) < 200 && Math.abs(x.meta.position.y - pos.y) < 120)) pos = { x: pos.x, y: pos.y + 170 };
        }
        doc.createWorkflowNodeByType('box', pos, {
          id: op.id,
          data: { lane: op.area !== undefined ? (areaOf(op.area) || undefined) : after?.data?.lane, shape: op.shape === 'decision' ? 'decision' : undefined, label: op.name || 'New idea', sublabel: op.short || (op.by === 'human' ? 'Not worked out yet' : ''), explanation: op.about, proof: op.proof ? String(op.proof) : undefined, kind: kindOf(op.kind) ?? (op.by === 'human' ? 'external' : 'backend'), w: 175, madeBy: op.by === 'human' ? 'human' : 'ai' },
        } as any);
      } else if (op.op === 'add_line') {
        const a = doc.getNode(op.from), b = doc.getNode(op.to);
        if (!a || !b || a === b) return false;
        const id = op.id || `${op.from}_to_${op.to}`;
        if (doc.linesManager.getAllLines().some((l: any) => l.lineData?.id === id)) return false;
        const narrow = mode.current === 'narrow';
        // a line that goes backwards runs around the outside, so it does not cut through the boxes and words in between
        const pa = json.nodes.find((x: any) => x.id === op.from)?.meta.position, pb = json.nodes.find((x: any) => x.id === op.to)?.meta.position;
        const back = pa && pb && (narrow ? pb.y < pa.y : pb.x < pa.x - 40);
        const fp = op.fromPort || (narrow ? (back ? 'out-right' : 'out-bottom') : back ? 'out-bottom' : 'out-right');
        const tp = op.toPort || (narrow ? (back ? 'in-right' : 'in-top') : back ? 'in-bottom' : 'in-left');
        const line = doc.linesManager.createLine({ from: op.from, to: op.to, fromPort: fp, toPort: tp } as any);
        if (line) line.lineData = { id, label: op.words ?? 'next', role: op.fails ? 'error' : 'main' };
        paintLines(ctx);
      } else if (op.op === 'line_kind') {
        const line = doc.linesManager.getAllLines().find((l: any) => l.lineData?.id === op.id); if (!line) return false;
        line.lineData = { ...line.lineData, role: op.role || 'main' }; paintLines(ctx); setSurface(doc.toJSON());
        return true;
      } else if (op.op === 'move') {
        // where the person put boxes. Kept apart for the wide chart and the single column.
        if (!!op.narrow !== (mode.current === 'narrow')) return false;
        (op.moves || []).forEach((m: any) => { const n = doc.getNode(m.id); if (n) n.getData(TransformData).update({ position: { x: m.x, y: m.y } }); });
        if (op.tidy || op.faces) {
          // after a tidy-up every ordinary line leaves and arrives on the sides that face each other
          const narrow = mode.current === 'narrow'; const j = doc.toJSON() as any; const p = new Map<string, any>(j.nodes.map((n: any) => [n.id, n.meta.position]));
          j.edges.forEach((x: any) => {
            if (x.data?.role === 'error') return; const a = p.get(x.sourceNodeID), b = p.get(x.targetNodeID); if (!a || !b) return;
            // a layout that places steps above and below each other as well as side by side: each line takes the pair of sides that face
            if (op.faces && !narrow) { const dx = b.x - a.x, dy = b.y - a.y; const across = Math.abs(dx) * 0.6 >= Math.abs(dy); x.sourcePortID = across ? (dx >= 0 ? 'out-right' : 'out-left') : dy >= 0 ? 'out-bottom' : 'out-top'; x.targetPortID = across ? (dx >= 0 ? 'in-left' : 'in-right') : dy >= 0 ? 'in-top' : 'in-bottom'; return; }
            const back = narrow ? b.y < a.y : b.x < a.x - 40;
            x.sourcePortID = narrow ? (back ? 'out-right' : 'out-bottom') : back ? 'out-bottom' : 'out-right'; x.targetPortID = narrow ? (back ? 'in-right' : 'in-top') : back ? 'in-bottom' : 'in-left';
          });
          quietly(() => { doc.linesManager.getAllLines().forEach((l) => l.dispose()); doc.fromJSON(j); }); paintLines(ctx);
        }
        setSurface(doc.toJSON());
        return true;
      } else if (op.op === 'remove_box') {
        const n = doc.getNode(op.id); if (!n) return false;
        doc.linesManager.getAllLines().filter((l: any) => l.from?.id === op.id || l.to?.id === op.id).forEach((l: any) => l.dispose());
        ownRemove++; try { n.dispose(); } finally { setTimeout(() => ownRemove--, 120); }
      } else if (op.op === 'remove_line') {
        const l = doc.linesManager.getAllLines().find((x: any) => x.lineData?.id === op.id); if (!l) return false;
        l.dispose();
      } else return false;
      setSurface(doc.toJSON());
      setTimeout(() => fitRef.current(), 80);
      return true;
    };
    registerApplier(apply);
    // bring back everything added in earlier sittings
    // bring back everything added earlier, and pick up changes made on another device.
    // If the list of changes got shorter or different (an undo), start again from the original chart and re-apply.
    const all = () => {
      let done = doneRef.current;
      const st = currentState(); const ops = st.ops; const sig = [`plan:${st.current}`, ...ops.map((o: any) => JSON.stringify(o))];
      const extends_ = done.every((s, i) => sig[i] === s);
      if (!extends_) {
        doc0();
        done = [sig[0]];
      }
      ops.slice(Math.max(0, done.length - 1)).forEach(apply); doneRef.current = sig;
    };
    const doc0 = () => {
      busy++; setTimeout(() => busy--, 200); waitingRef.current.length = 0;
      ctx.document.linesManager.getAllLines().forEach((l: any) => l.dispose());
      ctx.document.getAllNodes().filter((n: any) => n.id !== 'root').forEach((n: any) => n.dispose());
      // the first plan is the sample; every other plan starts empty
      ctx.document.fromJSON(startsFromSample(currentState().current) ? toSurface(chart as any, mode.current === 'narrow') : { nodes: [], edges: [] });
      paintLines(ctx); setSurface(ctx.document.toJSON());
    };
    const t = setTimeout(all, 700);
    // once everything has been drawn and measured, show the whole chart
    const t2 = [1000, 1700].map((ms) => setTimeout(() => fitRef.current(), ms));
    const un = subscribe(() => setTimeout(all, 0));
    // when the person lets go of a box (or a group of boxes), remember where they put it
    let flick: { step: HTMLElement; stroke: FlickStroke } | undefined;
    const drag = ctx.get<WorkflowDragService>(WorkflowDragService).onNodesDrag((ev) => {
      if (ev.type === 'onDragStart') {
        reflow.current?.();
        const target = ev.triggerEvent.target;
        const step = target instanceof Element && (target.closest<HTMLElement>('.box')
          ?? target.closest('.box-wrap')?.querySelector<HTMLElement>('.box'));
        flick = step && ev.nodes.length === 1 && step.dataset.nodeId === ev.nodes[0].id
          ? { step, stroke: new FlickStroke(ev.dragEvent) } : undefined;
        return;
      }
      if (ev.type === 'onDragging') flick?.stroke.move(ev.dragEvent);
      if (ev.type !== 'onDragEnd') return;
      const start = flick, release = ev.dragEvent.isTrusted && start?.stroke.release(ev.dragEvent);
      flick = undefined;
      const plan = currentState().current;
      setTimeout(() => {
        if (currentState().current !== plan) return;
        const narrow = mode.current === 'narrow';
        if (start?.step.isConnected && release && flickStep(ctx, start.step, release, narrow)) return;
        const json = ctx.document.toJSON() as any; const ids = new Set(ev.nodes.map((n: any) => n.id));
        const moves = json.nodes.filter((n: any) => ids.has(n.id)).map((n: any) => ({ id: n.id, x: Math.round(n.meta.position.x), y: Math.round(n.meta.position.y) }));
        const was = new Map(ev.nodes.map((n: any, i: number) => [n.id, ev.startPositions?.[i]]));
        if (moves.some((m: any) => { const s: any = was.get(m.id); return !s || Math.abs(s.x - m.x) > 2 || Math.abs(s.y - m.y) > 2; })) log('chart.op', { op: { op: 'move', moves, narrow } });
      }, 30);
    });
    return () => { registerApplier(null); clearTimeout(t); t2.forEach(clearTimeout); un(); drag.dispose(); };
  }, [ctx]);

  // Tidy up: every step back to an even, readable spacing for the direction the chart is in. One Undo puts it back.
  const tidy = () => {
    skipBuild();
    setOpen(null);
    if (reflow.current) return;
    const plan = currentState().current;
    const j = ctx.document.toJSON() as any, narrow = mode.current === 'narrow';
    const moves = tidyPlaces(j.nodes, j.edges, narrow); if (!moves.length) return;
    const op = { op: 'move', moves, narrow, tidy: true };
    const from = new Map<string, Position>(j.nodes.map((n: any) => [n.id, { ...n.meta.position }]));
    reflow.current = moveNodes(ctx, from, moves, true, () => {
      reflow.current = undefined;
      if (currentState().current !== plan) return;
      log('chart.op', { op });
      applyOp(op);
      setTimeout(() => { fitRef.current(); stepIntoView(); }, 80);
    });
  };
  const addBox = () => {
    const op = { op: 'add_box', id: `mine_${Date.now()}`, name: 'New idea', by: 'human' }; building();
    log('chart.op', { op });
    applyOp(op);
  };

  // Hold a finger or the pen still on empty space, then drag: a box appears, and everything inside it is picked.
  // Drag any picked step and they all move together. (With a mouse, just drag on empty space.)
  const anyOpen = useOpen(); openRef.current = anyOpen;
  useEffect(() => {
    if (anyOpen) { skipBuild(); reflow.current?.(); }
  }, [anyOpen]);
  const [pick, setPick] = useState<any>(null);
  const [picked, setPicked] = useState(0);
  const pickedByBox = useRef(false);   // the note shows for a pick made with the pick box (or for any group), not for a plain tap on one box
  useEffect(() => {
    const host = box.current; if (!host) return;
    let timer: any, start: any = null, on = false, frameTap: any = null;
    const blank = (t: any) => t?.classList?.contains('gedit-flow-background-layer') || t?.classList?.contains('gedit-playground-pipeline') || t?.classList?.contains('gedit-playground');
    const rect = (a: any, b: any) => ({ left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
    const down = (ev: TouchEvent) => {
      clearTimeout(timer); on = false;
      // a finger on the frame around picked boxes drags the whole group
      if (ev.touches.length === 1 && (ev.target as HTMLElement)?.closest?.('[class*="gedit-selector-bounds"]')) { start = null; frameTap = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, t: Date.now() }; try { ctx.get<WorkflowDragService>(WorkflowDragService).startDragSelectedNodes(ev as any); } catch {} return; }
      if (ev.touches.length !== 1 || !blank(ev.target)) { start = null; return; }
      const h = host.getBoundingClientRect(); start = { x: ev.touches[0].clientX - h.left, y: ev.touches[0].clientY - h.top, cx: ev.touches[0].clientX, cy: ev.touches[0].clientY, t: Date.now() };
      timer = setTimeout(() => { on = true; setPick({ left: start.x - 14, top: start.y - 14, width: 28, height: 28, armed: true }); }, 380);
    };
    const move = (ev: TouchEvent) => {
      if (!start) return; const c = ev.touches[0]; if (!c) return;
      if (!on) { if (Math.hypot(c.clientX - start.cx, c.clientY - start.cy) > 10) clearTimeout(timer); return; }
      ev.preventDefault(); ev.stopPropagation();
      const h = host.getBoundingClientRect(); setPick(rect(start, { x: c.clientX - h.left, y: c.clientY - h.top }));
    };
    const up = (ev: TouchEvent) => {
      if (frameTap) { const c0 = ev.changedTouches[0], f = frameTap; frameTap = null; if (c0 && Math.hypot(c0.clientX - f.x, c0.clientY - f.y) < 8 && Date.now() - f.t < 400) setTimeout(() => { ctx.selection.selection = []; setPicked(0); }, 0); }
      clearTimeout(timer); if (!start) return;
      const c = ev.changedTouches[0]; const s = start; start = null;
      if (!on) { if (c && Math.hypot(c.clientX - s.cx, c.clientY - s.cy) < 8 && Date.now() - s.t < 350) { ctx.selection.selection = []; setPicked(0); } return; }
      on = false; setPick(null);
      const h = host.getBoundingClientRect(); const r = rect(s, { x: c.clientX - h.left, y: c.clientY - h.top });
      const hit = Array.from(host.querySelectorAll<HTMLElement>('.box[data-node-id]')).filter((el) => { const b = el.getBoundingClientRect(); return b.left - h.left < r.left + r.width && b.right - h.left > r.left && b.top - h.top < r.top + r.height && b.bottom - h.top > r.top; });
      const nodes = hit.map((el) => ctx.document.getNode(el.dataset.nodeId!)).filter(Boolean);
      pickedByBox.current = nodes.length > 0; ctx.selection.selection = nodes as any; setPicked(nodes.length);
    };
    host.addEventListener('touchstart', down, { capture: true, passive: true });
    document.addEventListener('touchmove', move, { capture: true, passive: false });
    document.addEventListener('touchend', up, true); document.addEventListener('touchcancel', up, true);
    const sel = ctx.selection.onSelectionChanged(() => { const n = ctx.selection.selection.length; if (n !== 1) pickedByBox.current = n > 1; setPicked(n); });
    return () => { clearTimeout(timer); host.removeEventListener('touchstart', down, true); document.removeEventListener('touchmove', move, true); document.removeEventListener('touchend', up, true); document.removeEventListener('touchcancel', up, true); sel.dispose(); };
  }, [ctx, box]);
  // the steps that are picked right now; if none, the one step being pointed at
  const pickedIds = (): string[] => {
    const sel = (ctx.selection.selection as any[]).map((n) => n?.id).filter((id) => id && id !== 'root' && ctx.document.getNode(id));
    if (sel.length) return sel;
    const p = currentState().pointer; return p?.kind === 'box' && ctx.document.getNode(p.id) ? [p.id] : [];
  };
  const removeSteps = (ids: string[]) => {
    setOpen(null); ctx.selection.selection = []; setPicked(0);
    ids.forEach((id) => { const op = { op: 'remove_box', id }; log('chart.op', { op }); applyOp(op); });
    log('point', { id: null }); closeStep();
  };
  useEffect(() => onRemoveSteps((ids) => removeSteps(ids)), [ctx]);
  const zoomNow = Math.round(((tools as any).zoom || 1) * 100);
  useEffect(() => { stepIntoView(); }, [zoomNow]);
  // A reading card closes when you zoom the chart a good way. Any card closes when you tap or click (not drag) outside it, or press Escape.
  // A tap on empty chart also lets go of whatever was picked or pointed at.
  const zoomAtOpen = useRef(1);
  useEffect(() => { if (anyOpen) zoomAtOpen.current = (tools as any).zoom || 1; }, [anyOpen]);
  useEffect(() => { const z = (tools as any).zoom || 1; const reading = anyOpen?.startsWith('box:') || anyOpen?.startsWith('line:'); if (reading && (z / zoomAtOpen.current > 1.25 || z / zoomAtOpen.current < 0.8)) setOpen(null); }, [zoomNow]);
  useEffect(() => {
    let at: any = null;
    const close = () => { (document.activeElement as HTMLElement | null)?.blur?.(); setTimeout(() => setOpen(null), 0); };   // leaving a field saves it first
    const dn = (ev: PointerEvent) => { at = { x: ev.clientX, y: ev.clientY, t: ev.target }; };
    const upp = (ev: PointerEvent) => {
      const s = at; at = null; const t = s?.t as HTMLElement; if (!t?.closest || Math.hypot(ev.clientX - s.x, ev.clientY - s.y) > 8) return;
      skipBuild();   // a tap on the chart while steps are still arriving lands them all at once
      if (t.closest('.drop, .box, .line-anchor, .corner, .mapkey, .plans, .shell-bar, .picked, .trail, .details-wrap, .steplist, .steps-btn, .pstrip')) return;
      // a press on an arrow itself (or within a finger's width of it) opens that handoff, the same as pressing its words
      if (t.closest('.chart')) {
        for (const [dx, dy] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7], [5, 5], [-5, 5], [5, -5], [-5, -5], [13, 0], [-13, 0], [0, 13], [0, -13], [9, 9], [-9, 9], [9, -9], [-9, -9]]) {
          const el = document.elementFromPoint(ev.clientX + dx, ev.clientY + dy); const edge = el?.closest?.('.gedit-flow-activity-edge');
          const words = edge && el!.closest('svg') ? edge.querySelector<HTMLElement>('.line-label') : null;
          if (words) { if (words.getAttribute('aria-expanded') !== 'true') setTimeout(() => words.click(), 0); return; }
        }
      }
      close();
      if (t.closest('.chart') && !t.closest('[class*="gedit-selector-bounds"]')) {
        if (ctx.selection.selection.length) { ctx.selection.selection = []; setPicked(0); }
        if (currentState().pointer) log('point', { id: null });
      }
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') { close(); return; }
      // Delete or Backspace removes the picked steps (or the one being pointed at), unless the person is typing somewhere
      if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
      const t = ev.target as HTMLElement | null; if (t?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const ids = pickedIds(); if (!ids.length) return;
      ev.preventDefault(); ev.stopPropagation(); removeSteps(ids);
    };
    document.addEventListener('pointerdown', dn, true); document.addEventListener('pointerup', upp, true); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', dn, true); document.removeEventListener('pointerup', upp, true); document.removeEventListener('keydown', key, true); };
  }, [ctx]);
  // Two fingers moving together slide the chart (as on a map), also while pinching.
  useEffect(() => {
    const host = box.current; if (!host) return;
    let mid: { x: number; y: number } | null = null;
    const m = (ev: TouchEvent) => ({ x: (ev.touches[0].clientX + ev.touches[1].clientX) / 2, y: (ev.touches[0].clientY + ev.touches[1].clientY) / 2 });
    const start = (ev: TouchEvent) => { mid = ev.touches.length === 2 && host.contains(ev.target as Node) && !(ev.target as HTMLElement).closest?.('.drop') ? m(ev) : null; };
    const move = (ev: TouchEvent) => {
      if (!mid || ev.touches.length !== 2) return;
      const now = m(ev); const c = ctx.playground.config.config;
      ctx.playground.config.updateConfig({ scrollX: c.scrollX - (now.x - mid.x), scrollY: c.scrollY - (now.y - mid.y) });
      mid = now;
    };
    const end = (ev: TouchEvent) => { if (ev.touches.length !== 2) mid = null; };
    document.addEventListener('touchstart', start, { capture: true, passive: true }); document.addEventListener('touchmove', move, { capture: true, passive: true });
    document.addEventListener('touchend', end, true); document.addEventListener('touchcancel', end, true);
    return () => { document.removeEventListener('touchstart', start, true); document.removeEventListener('touchmove', move, true); document.removeEventListener('touchend', end, true); document.removeEventListener('touchcancel', end, true); };
  }, [ctx, box]);
  // A trackpad pinch on an iPad (and in Safari on a Mac) arrives as a "gesture", which would otherwise zoom the whole page. Zoom the chart instead.
  useEffect(() => {
    const host = box.current; if (!host) return;
    let z0 = 1;
    const stopPage = (ev: any) => ev.preventDefault();
    const start = (ev: any) => { ev.preventDefault(); z0 = ctx.playground.config.config.zoom || 1; };
    const change = (ev: any) => { ev.preventDefault(); ev.stopPropagation(); const z = Math.min(2, Math.max(0.15, z0 * (ev.scale || 1))); ctx.playground.config.updateConfig({ zoom: z }); };
    document.addEventListener('gesturestart', stopPage as any, { passive: false } as any); document.addEventListener('gesturechange', stopPage as any, { passive: false } as any);
    host.addEventListener('gesturestart', start as any, { passive: false } as any); host.addEventListener('gesturechange', change as any, { passive: false } as any);
    return () => { document.removeEventListener('gesturestart', stopPage as any); document.removeEventListener('gesturechange', stopPage as any); host.removeEventListener('gesturestart', start as any); host.removeEventListener('gesturechange', change as any); };
  }, [ctx, box]);

  // the trail back: which plan this chart sits inside
  const trail: any[] = []; { let p: any = rec.plans.find((x) => x.id === rec.current); while (p) { trail.unshift(p); p = p.parent ? rec.plans.find((x) => x.id === p.parent) : null; } }
  const [keyOpen, setKeyOpen] = useState(false);
  const surface = useSurface();
  const note = useFileNote();

  // bands behind the boxes that belong together (Archify's lanes), drawn from where the boxes really are on screen
  const [bands, setBands] = useState<any[]>([]);
  useEffect(() => {
    const measure = () => {
      const host = box.current; if (!host) return;
      const h = host.getBoundingClientRect(); const groups = new Map<string, DOMRect[]>();
      host.querySelectorAll<HTMLElement>('.box[data-lane]').forEach((el) => { const k = el.dataset.lane; if (!k) return; const rr = el.getBoundingClientRect(); if (rr.width < 2 || rr.height < 2) return; (groups.get(k) || groups.set(k, []).get(k)!).push(el.getBoundingClientRect()); });
      const next = [...groups].map(([label, rs]) => {
        const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top)), r = Math.max(...rs.map((x) => x.right)), b = Math.max(...rs.map((x) => x.bottom));
        const pad = Math.min(15, Math.max(6, (rs[0].height || 60) * 0.3));
        return { label, left: Math.round(l - h.left - pad), top: Math.round(t - h.top - pad * 1.4), width: Math.round(r - l + pad * 2), height: Math.round(b - t + pad * 2.4) };
      });
      setBands((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    const iv = setInterval(measure, 250); measure();
    return () => clearInterval(iv);
  }, [box]);

  // write every change back to the chart's file (only when the helper on the computer is there to hold the file)
  const edits = rec.edits, current = rec.current;
  useEffect(() => {
    if ((window as any).claude?.use) return;
    const t = setTimeout(() => {
      const title = trail[trail.length - 1]?.name || 'Plan';
      const doc = toArchify(title, withEdits(surface, edits, rec.words));
      api('/api/chart', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: current, doc }) })
        .then((r) => r.json()).then((j) => setFileNote(!j.ok ? '' : !j.checked ? 'Chart file saved.' : j.passes ? 'Chart file saved. It passes the check.' : `Chart file saved, but the check found a problem: ${j.problem}`))
        .catch(() => setFileNote(''));
    }, 1200);
    return () => clearTimeout(t);
  }, [surface, edits, current]);

  return (<>
    {pick && <div className={`pickbox${pick.armed ? ' armed' : ''}`} data-testid="pickbox" style={{ left: pick.left, top: pick.top, width: pick.width, height: pick.height }} />}
    {picked > 0 && pickedByBox.current && <div className="picked" data-testid="picked">{picked === 1 ? '1 step picked. Drag it to move it.' : `${picked} steps picked. Drag any one of them to move them all.`} <button onClick={() => { ctx.selection.selection = []; setPicked(0); }}>Let go</button> <button className="picked-remove" data-testid="picked-remove" onClick={() => removeSteps(pickedIds())}>Remove</button></div>}
    {!anyOpen && bands.map((b) => <div key={b.label} className="band" data-testid="band" style={{ left: b.left, top: b.top, width: b.width, height: b.height }}><span>{b.label}</span></div>)}
    <StepList host={box as any} />
    {(surface.nodes || []).length === 0 && (
      <div className="empty-chart" data-testid="empty-chart">
        <h2>{trail.length > 1 ? `Nothing inside "${trail[trail.length - 1].name}" yet` : 'This plan is empty'}</h2>
        <p>Tell the chat what should happen here, or press + to add a step yourself.</p>
        {trail.length > 1 && <button data-testid="empty-back" onClick={() => { setOpen(null); log('plan.open', { id: trail[trail.length - 2].id }); }}>Back to {trail[trail.length - 2].name}</button>}
      </div>
    )}
    {trail.length > 1 && (
      <nav className="trail" data-testid="trail" aria-label="Where you are">
        {trail.map((p, i) => (
          <span key={p.id}>
            {i > 0 && <ChevronRight size={14} strokeWidth={1.5} aria-hidden />}
            {i < trail.length - 1 ? <button data-testid={`trail-${i}`} onClick={() => { setOpen(null); log('plan.open', { id: p.id }); }}>{p.name}</button> : <strong>{p.name}</strong>}
          </span>
        ))}
      </nav>
    )}
    {keyOpen && (
      <div className="mapkey" data-testid="mapkey">
        <div className="drop-head"><span>What the marks mean</span><button className="speak" aria-label="Close" onClick={() => setKeyOpen(false)}><X size={16} strokeWidth={1.5} /></button></div>
        <ul>
          <li><i className="k-box" />A step the AI worked out</li>
          <li><i className="k-box dotted" />Your own idea, not worked out yet</li>
          <li><i className="k-line" />Work handed to the next step. Click the words to read the handoff</li>
          <li><i className="k-line red" />Red: where the work goes back to if a check fails</li>
          <li><i className="k-line amber" />Amber: only happens sometimes</li>
          <li><i className="k-line blue" />Blue: happens in the background while other steps carry on</li>
          <li><i className="k-line green" />Green: sends an answer back</li>
          <li><i className="k-dot" />This handoff has no passing grade yet</li>
          <li><i className="k-band" />Steps that belong to the same area of the plan</li>
          {KINDS.map((k) => <li key={k.id} data-testid={`key-${k.id}`}><i className={`k-box kind-${k.id}`} />{k.name}: {k.plain}</li>)}
          <li><i className="k-dir"><BroomSparkles size={13} strokeWidth={1.75} /></i>The broom button tidies the chart: every step evenly spaced, in order. Undo puts it back</li>
          <li><i className="k-dir">↘</i>The arrow button in the corner switches the chart between left to right, top to bottom, and automatic</li>
          <li><i className="k-in" />This step has more steps inside. Open it from its drop-down</li>
        </ul>
        {note && <p className="dim" data-testid="file-note">{note}</p>}
      </div>
    )}
    <div className="corner">
      <button aria-label="What the marks mean" title="What the marks mean" data-testid="key" aria-expanded={keyOpen} onClick={() => setKeyOpen((o) => !o)}>
        <Info size={18} strokeWidth={1.5} />
      </button>
      <button aria-label="Undo the last change to the chart" title="Undo" data-testid="undo" disabled={rec.ops.length === 0} onClick={() => { setOpen(null); log('chart.undo'); }}>
        <Undo2 size={18} strokeWidth={1.5} />
      </button>
      <button aria-label="Redo" title="Redo" data-testid="redo" disabled={rec.undone.length === 0} onClick={() => { setOpen(null); log('chart.redo'); }}>
        <Redo2 size={18} strokeWidth={1.5} />
      </button>
      <button aria-label="Add your own box" title="Add your own box" data-testid="add-box" onClick={addBox}>
        <SquarePlus size={18} strokeWidth={1.5} />
      </button>
      <button aria-label="Tidy up: space the steps evenly" title="Tidy up: space the steps evenly" data-testid="tidy" onClick={tidy}>
        <BroomSparkles size={18} strokeWidth={1.5} />
      </button>
      <button aria-label={`Direction: ${flow === 'auto' ? 'chosen by the width of the screen' : flow === 'down' ? 'top to bottom' : 'left to right'}. Click to change`} title={`Direction: ${flow === 'auto' ? 'automatic' : flow === 'down' ? 'top to bottom' : 'left to right'}. Click to change`} data-testid="flow" data-flow={flow} onClick={cycleFlow}>
        {flow === 'auto' ? <ArrowDownRight size={18} strokeWidth={1.5} /> : flow === 'down' ? <ArrowDown size={18} strokeWidth={1.5} /> : <ArrowRight size={18} strokeWidth={1.5} />}
      </button>
<span className="zoomer" role="group" aria-label="Zoom">
        <button aria-label="Zoom out" title="Zoom out" data-testid="zoom-out" onClick={() => (tools as any).zoomout?.()}><Minus size={16} strokeWidth={1.75} /></button>
        <button className="zoom" aria-label="Back to regular size" title="Back to regular size (100%)" data-testid="zoom" onClick={() => ctx.playground.config.updateConfig({ zoom: 1 })}>{zoomNow}%</button>
        <button aria-label="Zoom in" title="Zoom in" data-testid="zoom-in" onClick={() => (tools as any).zoomin?.()}><Plus size={16} strokeWidth={1.75} /></button>
      </span>
      <button aria-label="Show the whole chart" title="Show the whole chart" data-testid="fit" onClick={() => fit()}>
        <Maximize size={18} strokeWidth={1.5} />
      </button>
    </div>
  </>);
}

export const Editor = () => {
  const box = useRef<HTMLDivElement>(null);
  const props = useProps(false);
  return (
    <FreeLayoutEditorProvider {...props}>
      <div className="chart" ref={box} data-testid="chart">
        <PlanningStrip />
        <EditorRenderer className="chart-surface" />
        <Surface box={box} />
      </div>
    </FreeLayoutEditorProvider>
  );
};
