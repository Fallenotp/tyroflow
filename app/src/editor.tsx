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
import { Maximize, Plus, Minus, SquarePlus, Undo2, Redo2, Info, ChevronRight, X, ArrowRight, ArrowDown, ArrowDownRight, Boxes, FolderClosed, FolderOpen } from 'lucide-react';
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
import { setSurface, registerApplier, applyOp, setOpen, useOpen, useSurface, setFileNote, useFileNote, registerFit, useKeepInView } from './live';
import { log, currentState, subscribe } from './record';

const SIDES = ['left', 'right', 'top', 'bottom'] as const;
const ROLE_COLOR: Record<string, string> = { main: '#8a8a96', branch: '#f0a83a', async: '#0a84ff', return: '#34c759', error: '#ff5a52' };

// While code is changing the chart (replaying, re-arranging), changes are not treated as the person's own.
let busy = 0;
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
      onContentChange(ctx, ev: any) {
        setSurface(ctx.document.toJSON());
        if (busy) return;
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
        ctx.playground.config.fitView(new Rectangle(l - pad, t - pad, r - l + pad * 2, b - t + pad * 2 + 40), false, 0);
        if (ctx.playground.config.config.zoom > 1.25) ctx.playground.config.updateConfig({ zoom: 1.25 });
        return;
      }
      const json = ctx.document.toJSON() as any; if (!json.nodes.length) return;
      const w = box.current.clientWidth, h = box.current.clientHeight, bw = 175 + 150;
      const top = Math.min(...json.nodes.map((n: any) => n.meta.position.y));
      ctx.playground.config.fitView(new Rectangle(-bw / 2, top - 24, bw, (bw * h) / w), false, 0);
    } catch {}
  };
  const fitRef = useRef(fit); fitRef.current = fit;
  useEffect(() => { registerFit(() => fitRef.current()); return () => registerFit(null); }, []);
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
    const now = ctx.document.toJSON() as any;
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
    setSurface(ctx.document.toJSON());
  };
  const arrangeRef = useRef(arrange); arrangeRef.current = arrange;
  const cycleFlow = () => {
    const nextFlow = flow === 'auto' ? 'down' : flow === 'down' ? 'across' : 'auto';
    setFlow(nextFlow); flowRef.current = nextFlow; try { localStorage.setItem('tyroflow.flow', nextFlow); } catch {}
    setOpen(null);
    const next = want(box.current?.clientWidth || 1000);
    if (next !== (mode.current ?? 'wide')) arrange(next);
    [60, 400].forEach((ms) => setTimeout(() => fitRef.current(), ms));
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
        if (changed && !openRef.current) [60, 400].forEach((ms) => setTimeout(() => fitRef.current(), ms));
      }, 150);
    });
    ro.observe(box.current);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [ctx, box]);

  // one place that changes the chart: add a box, add a line. Used by the + button, the AI's reply, and replay on reopening.
  useEffect(() => {
    const apply = (op: any): boolean => { let done = false; quietly(() => { done = apply0(op); }); return done; };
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
          data: { lane: op.group || after?.data?.lane, shape: op.shape === 'decision' ? 'decision' : undefined, label: op.name || 'New idea', sublabel: op.short || (op.by === 'human' ? 'Not worked out yet' : ''), explanation: op.about, kind: op.by === 'human' ? 'external' : 'backend', w: 175, madeBy: op.by === 'human' ? 'human' : 'ai' },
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
        setSurface(doc.toJSON());
        return true;
      } else if (op.op === 'remove_box') {
        const n = doc.getNode(op.id); if (!n) return false;
        doc.linesManager.getAllLines().filter((l: any) => l.from?.id === op.id || l.to?.id === op.id).forEach((l: any) => l.dispose());
        n.dispose();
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
      busy++; setTimeout(() => busy--, 200);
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
    const drag = ctx.get<WorkflowDragService>(WorkflowDragService).onNodesDrag((ev: any) => {
      if (ev.type !== 'onDragEnd') return;
      setTimeout(() => {
        const json = ctx.document.toJSON() as any; const ids = new Set(ev.nodes.map((n: any) => n.id));
        const moves = json.nodes.filter((n: any) => ids.has(n.id)).map((n: any) => ({ id: n.id, x: Math.round(n.meta.position.x), y: Math.round(n.meta.position.y) }));
        const was = new Map(ev.nodes.map((n: any, i: number) => [n.id, ev.startPositions?.[i]]));
        if (moves.some((m: any) => { const s: any = was.get(m.id); return !s || Math.abs(s.x - m.x) > 2 || Math.abs(s.y - m.y) > 2; })) log('chart.op', { op: { op: 'move', moves, narrow: mode.current === 'narrow' } });
      }, 30);
    });
    return () => { registerApplier(null); clearTimeout(t); t2.forEach(clearTimeout); un(); drag.dispose(); };
  }, [ctx]);

  const addBox = () => {
    const op = { op: 'add_box', id: `mine_${Date.now()}`, name: 'New idea', by: 'human' };
    log('chart.op', { op });
    applyOp(op);
  };

  // Hold a finger or the pen still on empty space, then drag: a box appears, and everything inside it is picked.
  // Drag any picked step and they all move together. (With a mouse, just drag on empty space.)
  const anyOpen = useOpen(); openRef.current = anyOpen;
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
  const zoomNow = Math.round(((tools as any).zoom || 1) * 100);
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
      if (t.closest('.drop, .box, .line-anchor, .band-name, .groupblock, .corner, .mapkey, .plans, .shell-bar, .picked, .trail, .details-wrap, .steplist, .steps-btn')) return;
      close();
      if (t.closest('.chart') && !t.closest('[class*="gedit-selector-bounds"]')) {
        if (ctx.selection.selection.length) { ctx.selection.selection = []; setPicked(0); }
        if (currentState().pointer) log('point', { id: null });
      }
    };
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') close(); };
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
  const closedRef = useRef<Set<string>>(new Set());
  const [spots, setSpots] = useState<Record<string, any>>({});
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
      // a closed group hides its own steps and every line that touches them; the block and plain lines between blocks stand in for them
      const laneOf = new Map<string, string>(); const where: Record<string, any> = {};
      host.querySelectorAll<HTMLElement>('.box[data-node-id]').forEach((el) => {
        const id = el.dataset.nodeId || ''; laneOf.set(id, el.dataset.lane || '');
        const r = el.getBoundingClientRect(); where[id] = { left: Math.round(r.left - h.left), top: Math.round(r.top - h.top), width: Math.round(r.width), height: Math.round(r.height) };
        const f = focusRef.current; const hide = f ? (el.dataset.lane || '') !== f : closedRef.current.has(el.dataset.lane || ''); if ((el.style.visibility === 'hidden') !== hide) el.style.visibility = hide ? 'hidden' : '';
      });
      host.querySelectorAll<HTMLElement>('.gedit-flow-activity-line').forEach((el) => { const f = focusRef.current, la = laneOf.get(el.dataset.fromNodeId || '') || '', lb = laneOf.get(el.dataset.toNodeId || '') || ''; const hide = f ? !(la === f && lb === f) : closedRef.current.has(la) || closedRef.current.has(lb); if ((el.style.visibility === 'hidden') !== hide) el.style.visibility = hide ? 'hidden' : ''; });
      setSpots((old) => (JSON.stringify(old) === JSON.stringify(where) ? old : where));
    };
    const iv = setInterval(measure, 250); measure();
    return () => clearInterval(iv);
  }, [box]);

  // ---- groups: the big parts of the plan. Each can be shown open (its steps) or closed (one block).
  // "The big picture" closes them all at once; zooming far out does the same on its own.
  const [big, setBig] = useState(false);
  // Pressing a closed block opens that group on its own, like opening the chart inside a step: only its steps, with a way back.
  const [focus, setFocus] = useState('');
  const focusRef = useRef(''); focusRef.current = focus;
  useEffect(() => { setFocus(''); }, [rec.current]);
  const [autoFar, setAutoFar] = useState(() => { try { return localStorage.getItem('tyroflow.groups.auto') !== '0'; } catch { return true; } });
  const [groupName, setGroupName] = useState('');
  // zooming far out closes the groups, but never while a card is open on a step: that step must not vanish from under it
  const seen = withEdits(surface, rec.edits);
  const groupInfo = (label: string) => {
    const mine = (seen.nodes || []).filter((n: any) => n.data?.lane === label);
    const meta = rec.groups[label] || {};
    return { meta, count: mine.length, done: mine.filter((n: any) => n.data?.status === 'done').length, closed: focus ? label !== focus : big || far || !!meta.closed };
  };
  const openGroup = anyOpen?.startsWith('group:') ? anyOpen.slice(6) : '';
  const far = autoFar && !anyOpen && ((tools as any).zoom || 1) < 0.3;
  closedRef.current = new Set(bands.filter((b) => groupInfo(b.label).closed).map((b) => b.label));
  useKeepInView(!!openGroup, `groupcard-${openGroup}`, (dy) => ctx.playground.config.updateConfig({ scrollY: ctx.playground.config.config.scrollY + dy }));
  // show one group's area filling the chart (used when a closed block is tapped from the big picture)
  const zoomTo = (b: any) => {
    const c = ctx.playground.config.config; const z = c.zoom || 1;
    ctx.playground.config.fitView(new Rectangle((b.left + c.scrollX) / z - 40, (b.top + c.scrollY) / z - 60, b.width / z + 80, b.height / z + 120), false, 0);
  };
  const tapBlock = (b: any) => { setOpen(null); setFocus(b.label); setTimeout(() => zoomTo(b), 80); };
  // A closed block can be dragged: every step inside moves with it, so the big picture can be arranged too. A press without a drag opens it.
  const dragBlock = useRef<any>(null);
  const blockDown = (ev: any, b: any) => {
    const ids = (seen.nodes || []).filter((n: any) => n.data?.lane === b.label).map((n: any) => n.id);
    const nodes = ids.map((id: string) => ctx.document.getNode(id)).filter(Boolean).map((n: any) => { const q = n.getData(TransformData).position; return { n, p: { x: q.x, y: q.y } }; });
    dragBlock.current = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: false, nodes, b };
    try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch {}
  };
  const blockMove = (ev: any) => {
    const s = dragBlock.current; if (!s || s.id !== ev.pointerId) return;
    const dx = ev.clientX - s.x, dy = ev.clientY - s.y; if (!s.moved && Math.hypot(dx, dy) < 8) return;
    s.moved = true; const z = ctx.playground.config.config.zoom || 1;
    s.nodes.forEach(({ n, p }: any) => n.getData(TransformData).update({ position: { x: p.x + dx / z, y: p.y + dy / z } }));
  };
  const blockUp = (ev: any) => {
    const s = dragBlock.current; if (!s || s.id !== ev.pointerId) return; dragBlock.current = null;
    if (!s.moved) return tapBlock(s.b);
    const moves = s.nodes.map(({ n }: any) => { const p = n.getData(TransformData).position; return { id: n.id, x: Math.round(p.x), y: Math.round(p.y) }; });
    if (moves.length) log('chart.op', { op: { op: 'move', moves, narrow: mode.current === 'narrow' } });
  };
  const leaveGroup = () => { setOpen(null); setFocus(''); setTimeout(() => fitRef.current(), 80); };
  const renameGroup = (from: string, to: string) => {
    if (!to || to === from) return;
    (seen.nodes || []).filter((n: any) => n.data?.lane === from).forEach((n: any) => log('box.edit', { box: n.id, fields: { group: to } }));
    log('group.rename', { from, to }); if (focus === from) setFocus(to); setOpen(`group:${to}`);
  };
  const groupPicked = () => {
    const v = groupName.trim(); if (!v) return;
    ctx.selection.selection.forEach((n: any) => n?.id && log('box.edit', { box: n.id, fields: { group: v } }));
    setGroupName('');
  };
  const SWATCH = ['#64d2ff', '#30d158', '#ff9f0a', '#bf5af2', '#ff6482'];
  // A closed group is a small card in the middle of the space its steps took up (not a slab the size of that space).
  const blockOf = (b: any) => { const s = Math.max(0.45, Math.min(1, Math.min(b.width / 230, b.height / 120))); const w = 230 * s, h = 120 * s; return { left: b.left + b.width / 2 - w / 2, top: b.top + b.height / 2 - h / 2, width: w, height: h, s }; };
  // The plain lines that stand in for the hidden ones: one between every pair of things that were joined (block to block, block to step).
  const joins = (() => {
    const blocks: Record<string, any> = {}; bands.forEach((b) => { if (groupInfo(b.label).closed) blocks[b.label] = blockOf(b); });
    if (focus || !Object.keys(blocks).length) return [] as any[];
    const laneOfId: Record<string, string> = {}; (seen.nodes || []).forEach((n: any) => { laneOfId[n.id] = n.data?.lane || ''; });
    const end = (id: string) => (blocks[laneOfId[id]] ? { key: `g:${laneOfId[id]}`, r: blocks[laneOfId[id]] } : spots[id] ? { key: `n:${id}`, r: spots[id] } : null);
    const out: any[] = []; const had = new Set<string>();
    (seen.edges || []).forEach((x: any) => {
      const a = end(x.sourceNodeID), z = end(x.targetNodeID); if (!a || !z || a.key === z.key || (a.key[0] === 'n' && z.key[0] === 'n')) return;
      const k = `${a.key}>${z.key}`; if (had.has(k) || had.has(`${z.key}>${a.key}`)) return; had.add(k);
      const ax = a.r.left + a.r.width / 2, ay = a.r.top + a.r.height / 2, zx = z.r.left + z.r.width / 2, zy = z.r.top + z.r.height / 2;
      // stop each end at the edge of its card
      const edge = (r: any, fx: number, fy: number, tx: number, ty: number) => { const dx = tx - fx, dy = ty - fy; if (!dx && !dy) return [fx, fy]; const t = Math.min(dx ? (r.width / 2 + 6) / Math.abs(dx) : Infinity, dy ? (r.height / 2 + 6) / Math.abs(dy) : Infinity); return [fx + dx * Math.min(t, 1), fy + dy * Math.min(t, 1)]; };
      const [x1, y1] = edge(a.r, ax, ay, zx, zy), [x2, y2] = edge(z.r, zx, zy, ax, ay);
      out.push({ k, x1, y1, x2, y2 });
    });
    return out;
  })();

  // write every change back to the chart's Archify file (only when the helper on the computer is there to hold the file)
  const edits = rec.edits, current = rec.current;
  useEffect(() => {
    if ((window as any).claude?.use) return;
    const t = setTimeout(() => {
      const title = trail[trail.length - 1]?.name || 'Plan';
      const doc = toArchify(title, withEdits(surface, edits, rec.words));
      api('/api/chart', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: current, doc }) })
        .then((r) => r.json()).then((j) => setFileNote(!j.ok ? '' : !j.checked ? 'Chart file saved.' : j.passes ? "Chart file saved. It passes Archify's check." : `Chart file saved, but Archify's check found a problem: ${j.problem}`))
        .catch(() => setFileNote(''));
    }, 1200);
    return () => clearTimeout(t);
  }, [surface, edits, current]);

  return (<>
    {pick && <div className={`pickbox${pick.armed ? ' armed' : ''}`} data-testid="pickbox" style={{ left: pick.left, top: pick.top, width: pick.width, height: pick.height }} />}
    {picked > 0 && pickedByBox.current && <div className="picked" data-testid="picked">{picked === 1 ? '1 step picked. Drag it to move it.' : `${picked} steps picked. Drag any one of them to move them all.`} <input data-testid="group-picked" value={groupName} onChange={(ev) => setGroupName(ev.target.value)} onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Enter') groupPicked(); }} placeholder="Put in a group: type its name, Enter" aria-label="Put the picked steps in a group" /> <button onClick={() => { ctx.selection.selection = []; setPicked(0); }}>Let go</button></div>}
    {joins.length > 0 && (
      <svg className="joins" data-testid="joins" aria-hidden="true">
        <defs><marker id="join-head" orient="auto" markerWidth="8" markerHeight="8" refX="6" refY="4"><path d="M0 0 L8 4 L0 8 Z" /></marker></defs>
        {joins.map((j) => <line key={j.k} x1={j.x1} y1={j.y1} x2={j.x2} y2={j.y2} markerEnd="url(#join-head)" />)}
      </svg>
    )}
    {bands.map((b) => {
      const g = groupInfo(b.label); const blk = blockOf(b); const tintOf = (a: number) => (g.meta.color ? `color-mix(in srgb, ${g.meta.color} ${a}%, transparent)` : undefined);
      if (g.closed && focus) return null;
      if (g.closed) return (
        <button key={b.label} className="groupblock" data-testid={`groupblock-${b.label}`} style={{ left: blk.left, top: blk.top, width: blk.width, height: blk.height, borderColor: g.meta.color, ['--tint' as any]: g.meta.color || 'var(--muted)' }}
          title="Press to open this group. Drag to move it." onPointerDown={(ev) => blockDown(ev, b)} onPointerMove={blockMove} onPointerUp={blockUp} onPointerCancel={() => { dragBlock.current = null; }} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tapBlock(b); } }}>
          <span className="gb-in" style={{ transform: `scale(${blk.s})` }}>
            <FolderClosed size={20} strokeWidth={1.5} />
            <b>{b.label}</b>
            {g.meta.about && <em>{g.meta.about}</em>}
            <small>{g.count} {g.count === 1 ? 'step' : 'steps'} · {g.done} done</small>
            <i className="gb-bar"><i style={{ width: `${g.count ? Math.round((g.done / g.count) * 100) : 0}%` }} /></i>
          </span>
        </button>
      );
      if (anyOpen && !openGroup) return null;
      return (
        <div key={b.label} className="band" data-testid="band" style={{ left: b.left, top: b.top, width: b.width, height: b.height, background: tintOf(9), boxShadow: g.meta.color ? `inset 0 0 0 1px ${tintOf(45)}` : undefined }}>
          <button className="band-name" data-testid={`group-${b.label}`} aria-expanded={openGroup === b.label} title="About this group" style={{ color: g.meta.color }} onClick={() => setOpen(openGroup === b.label ? null : `group:${b.label}`)}><FolderOpen size={12} strokeWidth={1.75} />{b.label}</button>
          {openGroup === b.label && (
            <div className="drop edit group-card" data-testid={`groupcard-${b.label}`} style={{ left: Math.max(8 - b.left, Math.min(6, (box.current?.clientWidth || 9999) - b.left - 312)) }} onClick={(ev) => ev.stopPropagation()} onPointerDown={(ev) => ev.stopPropagation()} onMouseDown={(ev) => ev.stopPropagation()} onTouchStart={(ev) => ev.stopPropagation()} onWheel={(ev) => ev.stopPropagation()}>
              <div className="drop-head"><span>This group</span><span className="drop-tools"><button className="speak" aria-label="Close" data-testid="group-close" onClick={() => setOpen(null)}><X size={16} strokeWidth={1.5} /></button></span></div>
              <p className="dim">{g.count} {g.count === 1 ? 'step' : 'steps'}, {g.done} done. A group is one of the big parts of the plan. Closed, it shows as a single block.</p>
              <label><span>Name</span><input data-testid="group-name" defaultValue={b.label} onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); }} onBlur={(ev) => renameGroup(b.label, ev.target.value.trim())} /></label>
              <label><span>What it is for (one line)</span><input data-testid="group-about" defaultValue={g.meta.about || ''} placeholder="for example: what people see and tap" onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); }} onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== (g.meta.about || '')) log('group.set', { name: b.label, fields: { about: v } }); }} /></label>
              <div className="swatches" role="group" aria-label="Colour of this group">
                {SWATCH.map((c) => <button key={c} aria-label={`Colour ${c}`} aria-pressed={g.meta.color === c} data-testid={`group-colour-${c.slice(1)}`} style={{ background: c }} onClick={() => log('group.set', { name: b.label, fields: { color: c } })} />)}
                <button className="none" aria-label="No colour" aria-pressed={!g.meta.color} data-testid="group-colour-none" onClick={() => log('group.set', { name: b.label, fields: { color: '' } })}><X size={12} strokeWidth={2} /></button>
              </div>
              <div className="card-foot">{g.meta.closed
                ? <button data-testid="group-open" onClick={() => { log('group.set', { name: b.label, fields: { closed: false } }); leaveGroup(); }}><FolderOpen size={14} strokeWidth={1.5} />Keep this group open on the main chart</button>
                : <button data-testid="group-shut" onClick={() => { log('group.set', { name: b.label, fields: { closed: true } }); leaveGroup(); }}><FolderClosed size={14} strokeWidth={1.5} />Close this group into one block</button>}</div>
            </div>
          )}
        </div>
      );
    })}
    <StepList host={box as any} />
    {(surface.nodes || []).length === 0 && (
      <div className="empty-chart" data-testid="empty-chart">
        <h2>{trail.length > 1 ? `Nothing inside "${trail[trail.length - 1].name}" yet` : 'This plan is empty'}</h2>
        <p>Tell the chat what should happen here, or press + to add a step yourself.</p>
        {trail.length > 1 && <button data-testid="empty-back" onClick={() => { setOpen(null); log('plan.open', { id: trail[trail.length - 2].id }); }}>Back to {trail[trail.length - 2].name}</button>}
      </div>
    )}
    {(trail.length > 1 || focus) && (
      <nav className="trail" data-testid="trail" aria-label="Where you are">
        {trail.map((p, i) => (
          <span key={p.id}>
            {i > 0 && <ChevronRight size={14} strokeWidth={1.5} aria-hidden />}
            {i < trail.length - 1 ? <button data-testid={`trail-${i}`} onClick={() => { setOpen(null); log('plan.open', { id: p.id }); }}>{p.name}</button> : focus ? <button data-testid="trail-out" onClick={leaveGroup}>{p.name}</button> : <strong>{p.name}</strong>}
          </span>
        ))}
        {focus && <span><ChevronRight size={14} strokeWidth={1.5} aria-hidden /><strong>{focus}</strong></span>}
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
          <li><i className="k-band" />A group: steps that belong to the same part of the plan. Tap its name to rename, colour or close it</li>
          <li><label className="k-check"><input type="checkbox" data-testid="groups-auto" checked={autoFar} onChange={(ev) => { setAutoFar(ev.target.checked); try { localStorage.setItem('tyroflow.groups.auto', ev.target.checked ? '1' : '0'); } catch {} }} />Close every group into a block when zoomed far out</label></li>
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
      <button aria-label={`Direction: ${flow === 'auto' ? 'chosen by the width of the screen' : flow === 'down' ? 'top to bottom' : 'left to right'}. Click to change`} title={`Direction: ${flow === 'auto' ? 'automatic' : flow === 'down' ? 'top to bottom' : 'left to right'}. Click to change`} data-testid="flow" data-flow={flow} onClick={cycleFlow}>
        {flow === 'auto' ? <ArrowDownRight size={18} strokeWidth={1.5} /> : flow === 'down' ? <ArrowDown size={18} strokeWidth={1.5} /> : <ArrowRight size={18} strokeWidth={1.5} />}
      </button>
<span className="zoomer" role="group" aria-label="Zoom">
        <button aria-label="Zoom out" title="Zoom out" data-testid="zoom-out" onClick={() => (tools as any).zoomout?.()}><Minus size={16} strokeWidth={1.75} /></button>
        <button className="zoom" aria-label="Back to regular size" title="Back to regular size (100%)" data-testid="zoom" onClick={() => ctx.playground.config.updateConfig({ zoom: 1 })}>{zoomNow}%</button>
        <button aria-label="Zoom in" title="Zoom in" data-testid="zoom-in" onClick={() => (tools as any).zoomin?.()}><Plus size={16} strokeWidth={1.75} /></button>
      </span>
      {bands.length > 0 && <button aria-label={big ? 'Show the steps again' : 'The big picture: only the groups'} title={big ? 'Show the steps again' : 'The big picture: only the groups'} data-testid="overview" aria-pressed={big} onClick={() => { if (focus) { setBig(true); leaveGroup(); return; } setBig((v) => !v); setOpen(null); setTimeout(() => fitRef.current(), 60); }}>
        <Boxes size={18} strokeWidth={1.5} />
      </button>}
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
        <EditorRenderer className="chart-surface" />
        <Surface box={box} />
      </div>
    </FreeLayoutEditorProvider>
  );
};
