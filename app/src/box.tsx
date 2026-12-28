// One box on the chart, in Archify's look, with a drop-down that opens inside it.
import { Grow } from './grow';
import { useState, useRef, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useNodeRender, useClientContext, TransformData, WorkflowNodeEntity } from '@flowgram.ai/free-layout-editor';
import {
  User, Clock, Flag, Play, Hourglass, GitBranch, CircleCheck, CircleX, CircleStop, Calendar, Briefcase,
  Moon, Monitor, Server, Database, Cloud, Shield, Share2, ExternalLink, Circle, ChevronDown, CircleHelp, Check, X, Trash2, Layers, Pencil, Sparkles, ArrowRight, ArrowLeft,
} from 'lucide-react';
import { Speak } from './speak';
import { log, useRecord } from './record';
import { KINDS, areaOf } from './kinds';
import { useOpen, setOpen, isPhone, applyOp, useSurface, useKeepInView, showPanel, askChat , focusStep , askAI } from './live';
import { entrance, building } from './buildup';
import { FlickStroke, flickEdge, flickStep, grapple, isGrapple } from './chart-flick';

const ICONS: Record<string, any> = {
  person: User, clock: Clock, flag: Flag, start: Play, active: Play, waiting: Hourglass, decision: GitBranch,
  success: CircleCheck, failure: CircleX, stop: CircleStop, calendar: Calendar, briefcase: Briefcase, moon: Moon,
  frontend: Monitor, backend: Server, database: Database, cloud: Cloud, security: Shield, messagebus: Share2,
  external: ExternalLink, neutral: Circle,
};
const quiet = { onMouseDown: (e: any) => e.stopPropagation(), onKeyDown: (e: any) => e.stopPropagation() };
// The chart library's own zoom hook starts at 1 and only hears later changes, so a card on a box or line drawn after the last zoom opened too small.
export const useZoom = () => { const { playground } = useClientContext(); return useSyncExternalStore((f) => { const d = playground.onZoom(f); return () => d.dispose(); }, () => playground.config.zoom); };
// a finger moving inside a card belongs to the card: the chart underneath never sees it, so it cannot slide
export const ownTouch = (el: HTMLElement | null) => {
  if (!el || (el as any).__own) return; (el as any).__own = true;
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach((t) => el.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
  // a card that would hang off the side of the chart is slid back in, so all of it can be reached
  requestAnimationFrame(() => {
    if (el.classList.contains('sheet')) return; const host = el.closest('.chart') as HTMLElement | null; if (!host) return;
    const r = el.getBoundingClientRect(), h = host.getBoundingClientRect(); const z = (r.width / el.offsetWidth) || 1;   // how much the chart's zoom and the card's own scale stretch it on screen
    const dx = r.left < h.left + 8 ? h.left + 8 - r.left : r.right > h.right - 8 ? h.right - 8 - r.right : 0;
    if (dx) el.style.marginLeft = `${dx / z / (parseFloat(getComputedStyle(el).zoom as any) || 1)}px`;
  });
};

export function Box({ data }: { data: any }) {
  const { node, startDrag } = useNodeRender();
  const touch = useRef({ x: 0, y: 0, t: 0, end: 0 });
  const rec = useRecord();
  const zoom = useZoom();
  const openId = useOpen();
  const [pin, setPin] = useState('');
  const el = useRef<HTMLDivElement>(null);
  const [ent] = useState(() => entrance());   // how this step comes in when it is first drawn (nothing, when the plan was already there)
  const press = useRef<any>(null);
  const lastTap = useRef(0);
  const Icon = ICONS[data?.icon as string];
  const human = data?.madeBy === 'human';
  const id = node.id;
  const open = openId === `box:${id}`;
  const editing = openId === `edit:${id}`;
  const phone = isPhone();
  const cctx = useClientContext();
  useKeepInView(open || editing, `${editing ? 'editcard' : 'drop'}-${rec.edits[id]?.name ?? data?.label}`, (dy) => cctx.playground.config.updateConfig({ scrollY: cctx.playground.config.config.scrollY + dy }));
  const toggle = () => { if (phone) { setOpen(null); show(0); return; } setOpen(open ? null : `box:${id}`); log('point', { kind: 'box', id, label: data?.label }); };
  const remove = () => { const op = { op: 'remove_box', id }; setOpen(null); setTimeout(() => { log('chart.op', { op }); log('point', { id: null }); applyOp(op); }, 0); };
  const pins = rec.pins[id] ?? [];
  const surface = useSurface();
  const ed = rec.edits[id] || {};
  data = { ...data, label: ed.name ?? data?.label, sublabel: ed.short ?? data?.sublabel, explanation: ed.about ?? data?.explanation, how: ed.how ?? data?.how, watch: ed.watch ?? data?.watch, proof: ed.proof ?? data?.proof, shape: ed.shape ?? data?.shape, status: ed.status ?? data?.status, kind: ed.kind ?? data?.kind, lane: ed.area !== undefined ? (ed.area || undefined) : data?.lane };
  const areas = Array.from(new Set<string>((surface.nodes || []).map((n: any) => (rec.edits[n.id]?.area !== undefined ? rec.edits[n.id].area : n.data?.lane) as string).filter(Boolean)));
  const others = (surface.nodes || []).filter((n: any) => n.id !== id).map((n: any) => ({ id: n.id, name: rec.edits[n.id]?.name ?? n.data?.label }));
  const save = (field: string, v: string) => { const t = v.trim(); const key = field === 'name' ? 'label' : field === 'short' ? 'sublabel' : field === 'about' ? 'explanation' : field; if ((t || field === 'how' || field === 'watch' || field === 'proof') && t !== ((data as any)[key] || '')) log('box.edit', { box: id, fields: { [field]: t } }); };
  const connect = (to: string) => { if (!to) return; const op = { op: 'add_line', from: id, to, words: 'next' }; log('chart.op', { op }); applyOp(op); };
  const child = rec.plans.find((p) => p.parent === rec.current && p.box === id && !p.removed);
  const drill = () => { setOpen(null); if (child) log('plan.open', { id: child.id }); else log('plan.new', { id: `p${Date.now().toString(36)}`, name: data?.label || 'Step', parent: rec.current, box: id }); };
  const pointed = rec.pointer?.kind === 'box' && rec.pointer.id === id;
  const explanation = data?.explanation || (human ? 'This is your own idea. It has not been worked out yet.' : 'Nothing written about this step yet.');
  const sheet = (elx: any) => (phone ? createPortal(elx, document.body) : elx);
  const nameOf = (nid: string) => rec.edits[nid]?.name ?? (surface.nodes || []).find((n: any) => n.id === nid)?.data?.label ?? 'another step';
  const wordsOf = (x: any) => rec.words[x.data?.id] ?? x.data?.label ?? '';
  const ins = (surface.edges || []).filter((x: any) => x.targetNodeID === id), outs = (surface.edges || []).filter((x: any) => x.sourceNodeID === id);
  const point = () => log('point', { kind: 'box', id, label: data?.label });
  // Pressing a step (not its "?" and not its pencil) opens its panel beside the chart. It waits a moment so that a
  // double press, which edits the step, is not thrown off by the screen rearranging under the finger.
  const later = useRef<any>(null);
  const downAt = useRef({ x: 0, y: 0 });
  const show = (ms = 270) => { point(); clearTimeout(later.current); later.current = setTimeout(() => focusStep(), ms); };
  const edit = () => { clearTimeout(later.current); setOpen(`edit:${id}`); point(); };
  const explain = () => { point(); setOpen(null); askAI('Explain this step for me in plain English and put the explanation on the step.', 'how'); };
  const spoken = `${data?.label}. ${explanation} ${data?.how ? `How it works: ${data.how} ` : ''}${data?.watch ? `Watch out for: ${data.watch} ` : ''}${data?.proof ? `Proof it works: ${data.proof} ` : ''}` +
    (ins.length ? `It receives ${ins.map((x: any) => `${wordsOf(x) || 'something'} from ${nameOf(x.sourceNodeID)}`).join(', and ')}. ` : '') +
    (outs.length ? `It passes on ${outs.map((x: any) => `${wordsOf(x) || 'something'} to ${nameOf(x.targetNodeID)}`).join(', and ')}.` : '');

  // A finger or the pen on a box: move it to drag (the whole picked group, if it is one of them), tap to open or point,
  // tap twice or hold still to edit. A mouse keeps the ordinary drag; double-click edits.
  useEffect(() => {
    const box = el.current; if (!box) return;
    let s: {
      id: number;
      stroke: FlickStroke;
      edge: ReturnType<typeof flickEdge>;
      moved: boolean;
      mouse: boolean;
      button: Element | null;
      nodes: { n: typeof node; p: { x: number; y: number } }[];
    } | null = null;
    const mode = () => (document.querySelector('[data-testid="chart"]')?.getAttribute('data-mode') === 'narrow');
    // The step's own buttons reach far past their picture for a finger. A finger that moves there moves the step; one that does not presses the button.
    const ownButton = (t: EventTarget | null) => { const b = t instanceof Element ? t.closest('button') : null; return b?.parentElement === box ? b : null; };
    const elsewhere = (t: EventTarget | null) => t instanceof Element && !!t.closest('button, input') && !ownButton(t);
    const stop = (e: TouchEvent) => { if (e.touches.length === 1 && !elsewhere(e.target)) e.stopPropagation(); };
    // On a tablet the browser's own drag-and-drop would grab the box and cancel the finger drag, so it is switched off for fingers and the pen.
    const wrap = box.closest('[draggable]');
    const clear = () => {
      s = null;
      clearTimeout(press.current);
      document.removeEventListener('pointerdown', interrupt, true);
    };
    const cancel = () => {
      if (s?.moved) s.nodes.forEach(({ n, p }) => {
        if (!n.disposed) n.getData(TransformData).update({ position: p });
      });
      clear();
    };
    const interrupt = (e: PointerEvent) => {
      if (s && e.pointerType === 'touch' && e.pointerId !== s.id) cancel();
    };
    const down = (e: PointerEvent) => {
      // A mouse or trackpad on a device that also has a touch screen (an iPad with a trackpad): the chart library's own
      // mouse drag does nothing there, so the pointer is handled here like a finger, for dragging only.
      const mouse = e.pointerType === 'mouse'; const padMouse = mouse && (navigator.maxTouchPoints || 0) > 0;
      const button = ownButton(e.target);
      if (!e.isPrimary || e.button !== 0 || elsewhere(e.target) || (mouse && button)) return;
      const sel = cctx.selection.selection;
      const group = sel.length > 1 && sel.some((n) => n.id === id)
        ? sel.filter((n): n is WorkflowNodeEntity => n instanceof WorkflowNodeEntity) : [node];
      const edge = group.length === 1 ? flickEdge(box, e) : undefined;
      const nativeDrag = mouse && !padMouse && !edge;
      wrap?.setAttribute('draggable', String(nativeDrag));
      if (nativeDrag) return;
      const nodes = group.map((n) => {
        const { x, y } = n.getData(TransformData).position;
        return { n, p: { x, y } };
      });
      s = { id: e.pointerId, stroke: new FlickStroke(e), edge, moved: false, mouse, button, nodes };
      try { (button ?? box).setPointerCapture(e.pointerId); } catch {}   // to the button, or a tap on it would be lost
      document.addEventListener('pointerdown', interrupt, true);
      if (!mouse && !button) press.current = setTimeout(() => { if (s && !s.moved) { clear(); edit(); } }, 550);
    };
    const dragBy = (drag: NonNullable<typeof s>, dx: number, dy: number) => {
      const z = cctx.playground.config.config.zoom || 1;
      drag.nodes.forEach(({ n, p }) => n.getData(TransformData).update({ position: { x: p.x + dx / z, y: p.y + dy / z } }));
    };
    const move = (e: PointerEvent) => {
      if (!s || e.pointerId !== s.id) return;
      s.stroke.move(e);
      const dx = e.clientX - s.stroke.start.x, dy = e.clientY - s.stroke.start.y;
      if (!s.moved && Math.hypot(dx, dy) < 7) return;
      s.moved = true; clearTimeout(press.current); e.preventDefault();
      if (s.edge && s.stroke.release(e)) return;
      dragBy(s, dx, dy);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') touch.current.end = Date.now();   // the click a finger leaves behind is never a second press
      if (!s || e.pointerId !== s.id) return;
      if (e.type === 'pointercancel') { cancel(); return; }
      const was = s; clear();
      if (was.moved) {
        touch.current.end = Date.now();
        const flick = was.stroke.release(e), narrow = mode();
        if (was.edge && flick && isGrapple(was.edge, flick)) {
          dragBy(was, 0, 0);
          grapple(cctx, box, was.edge, was.stroke, flick);
        } else if (was.edge || !(flick && was.nodes.length === 1 && flickStep(cctx, box, flick, narrow))) {
          if (was.edge) dragBy(was, e.clientX - was.stroke.start.x, e.clientY - was.stroke.start.y);
          const moves = was.nodes.map(({ n }) => { const p = n.getData(TransformData).position; return { id: n.id, x: Math.round(p.x), y: Math.round(p.y) }; });
          log('chart.op', { op: { op: 'move', moves, narrow } });
        }
        // the click that follows a finger's or the pen's drag from a button must not press it; a new touch or a key still does
        if (was.button) {
          const b = was.button;
          const eat = (c: MouseEvent) => { if (c.detail > 0 && c.target instanceof Node && b.contains(c.target)) { c.stopPropagation(); c.preventDefault(); off(); } };
          const off = () => { window.removeEventListener('click', eat, true); window.removeEventListener('pointerdown', off, true); };
          window.addEventListener('click', eat, true); window.addEventListener('pointerdown', off, true); setTimeout(off, 350);
        }
        // the click that follows a mouse drag must not also open or point at the box
        if (was.mouse) { const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; window.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', eat, { capture: true } as any), 80); }
        return;
      }
      if (was.mouse || was.button) return;   // a plain mouse click is left to the ordinary click handling
      const now = Date.now();
      if ((cctx.selection.selection as any[]).length > 1) cctx.selection.selection = [node] as any;   // a tap on one box lets go of a picked group
      if (now - lastTap.current < 380) { lastTap.current = 0; edit(); return; }
      lastTap.current = now;
      show(400);   // a finger gets the whole double-tap window
    };
    box.addEventListener('touchstart', stop, { passive: true });
    box.addEventListener('pointerdown', down); box.addEventListener('pointermove', move); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    return () => { cancel(); box.removeEventListener('touchstart', stop); box.removeEventListener('pointerdown', down); box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); };
  }, [id, open, node]);

  const kd = (e: any) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); };
  return (
    <div className={`box-holder${ent ? ` enter enter-${ent.style}` : ''}`} style={{ width: data?.w ?? 175, ...(ent ? { ['--enter-wait' as any]: `${ent.delay}ms`, ['--enter-chars' as any]: Math.max(4, String(data?.label || '').length) } : {}) }}>
      <div
        ref={el}
        className={`box kind-${data?.kind ?? 'external'}${human ? ' human' : ''}${pointed ? ' pointed' : ''}${data?.shape === 'decision' ? ' decision' : ''}`} data-shape={data?.shape || 'step'} data-status={data?.status || 'todo'}
        data-testid={`box-${data?.label}`} data-lane={data?.lane || ''}
        data-node-id={id}
        onMouseDownCapture={(e) => { downAt.current = { x: e.clientX, y: e.clientY }; }}
        onClick={(e) => { if (Date.now() - touch.current.end < 700) return; if (Math.hypot(e.clientX - downAt.current.x, e.clientY - downAt.current.y) > 6) { point(); return; }   // the end of a drag is not a press
          show(); }}
        onDoubleClick={() => { if (Date.now() - touch.current.end < 700) return; edit(); }}
      >
        {Icon && <Icon className="box-icon" size={16} strokeWidth={1.5} aria-hidden />}
        <div className="box-label">{data?.label}</div>
        <button className="box-pencil" aria-label={`Edit ${data?.label}`} title="Edit this step (or double-click it)" data-testid={`edit-${data?.label}`} {...quiet} onClick={(e) => { e.stopPropagation(); editing ? setOpen(null) : edit(); }}><Pencil size={13} strokeWidth={1.75} /></button>
        {data?.sublabel && <div className="box-sub">{data.sublabel}</div>}
        {data?.status === 'done' && <span className="box-status done" data-testid={`status-${data?.label}`} title="Done"><Check size={12} strokeWidth={2.5} /></span>}
        {data?.status === 'doing' && <span className="box-status doing" data-testid={`status-${data?.label}`} title="In progress" />}
        {child && <span className="box-inside" data-testid={`inside-${data?.label}`} title="Has more steps inside"><Layers size={12} strokeWidth={1.5} /></span>}
        <button
          className="box-more" data-testid={`more-${data?.label}`} aria-expanded={open}
          aria-label={open ? `Close the summary of ${data?.label}` : `What ${data?.label} does`}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); toggle(); }}
        >
          <CircleHelp size={16} strokeWidth={1.5} />
        </button>
      </div>
      {open && sheet(
        <div className={`drop read${phone ? ' sheet' : ''}`} style={phone ? undefined : { transform: `translateX(-50%) scale(${1 / (zoom || 1)})` }} data-testid={`drop-${data?.label}`} ref={ownTouch} {...quiet} onClick={(e) => e.stopPropagation()}>
          <div className="drop-head"><span>{data?.label}</span><span className="drop-tools"><Speak text={spoken} label={data?.label} /><button className="speak" data-testid="drop-close" aria-label="Close" onClick={() => setOpen(null)}><X size={16} strokeWidth={1.5} /></button></span></div>
          <p className="lead" data-testid="read-about">{explanation}</p>
          {data?.how && <><h4>How it works</h4><p data-testid="read-how">{data.how}</p></>}
          {data?.watch && <><h4>Watch out for</h4><p data-testid="read-watch">{data.watch}</p></>}
          {data?.proof && <><h4>Proof it works</h4><p data-testid="read-proof">{data.proof}</p></>}
          {(ins.length > 0 || outs.length > 0) && (
            <ul className="flows" data-testid="read-flows">
              {ins.map((x: any) => <li key={x.data?.id}><ArrowRight size={14} strokeWidth={1.75} /><span>{wordsOf(x) ? <>Gets <strong>{wordsOf(x)}</strong> from {nameOf(x.sourceNodeID)}</> : <>Comes after <strong>{nameOf(x.sourceNodeID)}</strong>. The line between them has no words yet.</>}</span></li>)}
              {outs.map((x: any) => <li key={x.data?.id} className={x.data?.role === 'error' ? 'bad' : ''}><ArrowLeft size={14} strokeWidth={1.75} style={{ transform: 'scaleX(-1)' }} /><span>{x.data?.role === 'error' ? 'If it fails, sends ' : 'Gives '}{wordsOf(x) ? <><strong>{wordsOf(x)}</strong>{x.data?.role === 'error' ? ' back to ' : ' to '}{nameOf(x.targetNodeID)}</> : <>{x.data?.role === 'error' ? 'work back to ' : 'its work to '}<strong>{nameOf(x.targetNodeID)}</strong>. The line has no words yet.</>}</span></li>)}
            </ul>
          )}
          {pins.length > 0 && <><h4>Uses</h4><ul className="pins read-pins">{pins.map((p, i) => <li key={i}>{p}</li>)}</ul></>}
          {child && <button className="plain-row" data-testid={`open-inside-${data?.label}`} onClick={drill}><Layers size={14} strokeWidth={1.5} />Open the steps inside</button>}
          <div className="card-foot">
            <button data-testid={`explain-${data?.label}`} onClick={explain}><Sparkles size={14} strokeWidth={1.5} />{data?.how ? 'Explain it again' : 'Ask the AI to explain it'}</button>
            <button data-testid={`to-edit-${data?.label}`} onClick={edit}><Pencil size={14} strokeWidth={1.5} />Edit</button>
          </div>
        </div>
      )}
      {editing && sheet(
        <div className={`drop edit${phone ? ' sheet' : ''}`} style={phone ? undefined : { transform: `translateX(-50%) scale(${1 / (zoom || 1)})` }} data-testid={`editcard-${data?.label}`} ref={ownTouch} {...quiet} onClick={(e) => e.stopPropagation()}>
          <div className="drop-head"><span>Edit this step</span><span className="drop-tools"><button className="speak" data-testid="drop-close" aria-label="Close" onClick={() => setOpen(null)}><X size={16} strokeWidth={1.5} /></button></span></div>
          <label><span>Name</span><input data-testid="edit-name" autoFocus={!phone && !window.matchMedia?.('(pointer: coarse)').matches} defaultValue={data?.label || ''} onBlur={(e) => save('name', e.target.value)} onKeyDown={kd} /></label>
          <label><span>Small line under the name</span><input data-testid="edit-short" defaultValue={data?.sublabel || ''} placeholder="a few words, shown on the box" onBlur={(e) => save('short', e.target.value)} onKeyDown={kd} /></label>
          <label><span>What this step does</span><Grow testid="edit-about" defaultValue={data?.explanation || ''} placeholder="in your own words" onBlur={(e) => save('about', e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></label>
          <label><span>How it works</span><Grow testid="edit-how" defaultValue={data?.how || ''} placeholder="what happens, in order" onBlur={(e) => save('how', e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></label>
          <label><span>Watch out for</span><input data-testid="edit-watch" defaultValue={data?.watch || ''} placeholder="anything that could go wrong" onBlur={(e) => save('watch', e.target.value)} onKeyDown={kd} /></label>
          <label><span>Proof it works</span><Grow testid="edit-proof" defaultValue={data?.proof || ''} placeholder="what you can see or try that shows this step is really done" onBlur={(e) => save('proof', e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></label>
          <div className="pair">
            <label><span>Shape</span><select data-testid="edit-shape" value={data?.shape === 'decision' ? 'decision' : 'step'} onChange={(e) => log('box.edit', { box: id, fields: { shape: e.target.value } })}><option value="step">A step</option><option value="decision">A yes-or-no question</option></select></label>
            <label><span>How far along</span><select data-testid="edit-status" value={data?.status || 'todo'} onChange={(e) => log('box.edit', { box: id, fields: { status: e.target.value } })}><option value="todo">Not started</option><option value="doing">In progress</option><option value="done">Done</option></select></label>
          </div>
          <label><span>Kind</span><select data-testid="edit-kind" value={data?.kind || 'external'} onChange={(e) => log('box.edit', { box: id, fields: { kind: e.target.value } })}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}: {k.plain}</option>)}</select></label>
          <label><span>Area</span><input data-testid="edit-area" list={`areas-${id}`} defaultValue={data?.lane || ''} placeholder="the part of the plan it belongs to" onBlur={(e) => { const v = areaOf(e.target.value); if (v !== (data?.lane || '')) log('box.edit', { box: id, fields: { area: v } }); }} onKeyDown={kd} /><datalist id={`areas-${id}`}>{areas.map((x) => <option key={x} value={x} />)}</datalist></label>
          <div className="drop-head"><span>Skills and tools for this step</span></div>
          {pins.length === 0 && <p className="dim">None pinned yet.</p>}
          {pins.length > 0 && (
            <ul className="pins">
              {pins.map((p, i) => (
                <li key={i}>{p}
                  <button aria-label={`Remove ${p}`} onClick={() => log('pin.remove', { box: id, index: i })}><X size={12} strokeWidth={1.5} /></button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => { e.preventDefault(); const v = pin.trim(); if (v) { log('pin.add', { box: id, text: v }); setPin(''); } }}>
            <input data-testid={`pin-input-${data?.label}`} value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Name a skill or tool, then Enter" aria-label="Pin a skill or tool to this step" />
          </form>
          {others.length > 0 && (
            <label><span>Connect this step to</span>
              <select data-testid="connect-to" value="" onChange={(e) => connect(e.target.value)}>
                <option value="">Choose a step…</option>
                {others.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select></label>
          )}
          <button className="plain-row" data-testid={`drill-${data?.label}`} onClick={drill}><Layers size={14} strokeWidth={1.5} />{child ? 'Open the steps inside' : 'Break this into its own steps'}</button>
          <button className="danger-row" data-testid={`remove-${data?.label}`} onClick={remove}><Trash2 size={14} strokeWidth={1.5} />Remove this step</button>
        </div>
      )}
    </div>
  );
}
