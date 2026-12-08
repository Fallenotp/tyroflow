// The slide-out list of steps, in order. Tap a step to go to it and read the same explanation its box gives;
// from there open its Details panel or edit it.
import { useEffect, useRef, useState } from 'react';
import { useClientContext } from '@flowgram.ai/free-layout-editor';
import { ListOrdered, X, ChevronDown, BookOpen, Pencil, ArrowRight, Layers } from 'lucide-react';
import { log, useRecord, withEdits } from './record';
import { useSurface, setOpen, showPanel, fitChart } from './live';
import { Speak } from './speak';

export function StepList({ host }: { host: React.RefObject<HTMLDivElement> }) {
  const ctx = useClientContext();
  const rec = useRecord();
  const surface = withEdits(useSurface(), rec.edits, rec.words);
  const [open, setShown] = useState(false);
  const [wide, setWide] = useState<string | null>(null);
  const el = useRef<HTMLDivElement>(null);
  // scrolling the list must not slide or zoom the chart underneath
  useEffect(() => {
    const n = el.current; if (!n) return;
    const stop = (e: Event) => e.stopPropagation();
    ['touchstart', 'touchmove', 'wheel', 'pointerdown', 'mousedown'].forEach((t) => n.addEventListener(t, stop, { passive: true }));
    return () => ['touchstart', 'touchmove', 'wheel', 'pointerdown', 'mousedown'].forEach((t) => n.removeEventListener(t, stop));
  }, [open]);

  const nodes: any[] = surface.nodes || [], edges: any[] = surface.edges || [];
  // order: each step after the steps that lead to it; ties by where they sit on the chart
  const rank = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass < nodes.length; pass++) edges.forEach((x) => { if (x.data?.role !== 'error' && rank.has(x.sourceNodeID) && rank.has(x.targetNodeID)) rank.set(x.targetNodeID, Math.max(rank.get(x.targetNodeID)!, Math.min(rank.get(x.sourceNodeID)! + 1, nodes.length))); });
  // a box with no lines at all is not part of the order yet: it goes at the end
  const loose = new Set(nodes.filter((n) => nodes.length > 1 && !edges.some((x) => x.sourceNodeID === n.id || x.targetNodeID === n.id)).map((n) => n.id));
  loose.forEach((id) => rank.set(id, 9999));
  const list = [...nodes].sort((a, b) => rank.get(a.id)! - rank.get(b.id)! || a.meta.position.y - b.meta.position.y || a.meta.position.x - b.meta.position.x);
  // steps on the same level are branches: 4a, 4b ...
  const levels = [...new Set(list.map((n) => rank.get(n.id)!))];
  const label = (n: any) => { if (loose.has(n.id)) return '•'; const lv = rank.get(n.id)!; const same = list.filter((x) => rank.get(x.id) === lv); return `${levels.indexOf(lv) + 1}${same.length > 1 ? 'abcdefghij'[same.indexOf(n)] || '' : ''}`; };
  const firstLoose = (n: any) => loose.has(n.id) && list.find((x) => loose.has(x.id)) === n;
  const firstOfBranch = (n: any) => { if (loose.has(n.id)) return 0; const same = list.filter((x) => rank.get(x.id) === rank.get(n.id)); return same.length > 1 && same[0] === n ? same.length : 0; };
  const doneCount = list.filter((n) => n.data?.status === 'done').length;
  const close = () => { setShown(false); setTimeout(fitChart, 280); };
  const nameOf = (id: string) => nodes.find((n) => n.id === id)?.data?.label ?? 'another step';

  const goTo = (n: any) => {
    log('point', { kind: 'box', id: n.id, label: n.data?.label });
    setWide((w) => (w === n.id ? null : n.id));
    // bring the box to the middle of what is left of the chart
    setTimeout(() => {
      const h = host.current, b = h?.querySelector<HTMLElement>(`.box[data-node-id="${CSS.escape(n.id)}"]`); if (!h || !b) return;
      const hr = h.getBoundingClientRect(), br = b.getBoundingClientRect(); const listW = el.current?.getBoundingClientRect().width || 0;
      const cx = hr.left + listW + (hr.width - listW) / 2, cy = hr.top + hr.height / 2; const c = ctx.playground.config.config;
      ctx.playground.config.updateConfig({ scrollX: c.scrollX + (br.left + br.width / 2 - cx), scrollY: c.scrollY + (br.top + br.height / 2 - cy) });
    }, 30);
  };

  return (<>
    <button className="steps-btn" data-testid="steps-btn" aria-expanded={open} aria-label={open ? 'Hide the list of steps' : 'Show the list of steps'} title="List of steps" onClick={() => { setOpen(null); if (open) close(); else setShown(true); }}>
      <ListOrdered size={18} strokeWidth={1.5} />
    </button>
    <div ref={el} className={`steplist${open ? ' on' : ''}`} data-testid="steplist" aria-hidden={!open}>
      <div className="steplist-head"><span>Steps, in order{list.length > 0 && doneCount > 0 && <em data-testid="steps-progress"> · {doneCount} of {list.length} done</em>}</span><button className="speak" aria-label="Hide the list" data-testid="steps-close" onClick={close}><X size={16} strokeWidth={1.5} /></button></div>
      {list.length === 0 && <p className="dim">No steps yet.</p>}
      <ol>
        {list.map((n, i) => {
          const d = n.data || {}; const on = wide === n.id; const here = rec.pointer?.kind === 'box' && rec.pointer.id === n.id;
          const ins = edges.filter((x) => x.targetNodeID === n.id), outs = edges.filter((x) => x.sourceNodeID === n.id);
          const child = rec.plans.find((x) => x.parent === rec.current && x.box === n.id && !x.removed);
          const about = d.explanation || (d.madeBy === 'human' ? 'This is your own idea. It has not been worked out yet.' : 'Nothing written about this step yet.');
          const spoken = `${d.label}. ${about} ${d.how ? `How it works: ${d.how} ` : ''}${d.watch ? `Watch out for: ${d.watch} ` : ''}${d.proof ? `Proof it works: ${d.proof}` : ''}`;
          return (
            <li key={n.id} data-branch={firstOfBranch(n) || undefined} className={`${here ? 'here' : ''}${on ? ' open' : ''}${d.madeBy === 'human' ? ' human' : ''}`} data-testid={`step-${d.label}`}>
              {firstLoose(n) && <div className="branch-note" data-testid="loose-note">Not connected to anything yet</div>}
              {firstOfBranch(n) > 0 && <div className="branch-note" data-testid="branch-note">The plan splits here: {firstOfBranch(n)} ways on</div>}
              <button className="step-row" data-testid={`steprow-${d.label}`} aria-expanded={on} onClick={() => goTo(n)}>
                <span className={`num kind-${d.kind ?? 'external'} st-${d.status || 'todo'}`} data-testid={`stepnum-${d.label}`}>{d.status === 'done' ? '✓' : label(n)}</span>
                <span className="txt"><strong>{d.label}</strong>{d.sublabel && <em>{d.sublabel}</em>}</span>
                <ChevronDown size={16} strokeWidth={1.5} style={{ transform: on ? 'rotate(180deg)' : undefined, transition: 'transform 150ms' }} />
              </button>
              {on && (
                <div className="step-body" data-testid={`stepbody-${d.label}`}>
                  <div className="step-top"><p className="lead">{about}</p><Speak text={spoken} label={d.label} /></div>
                  {d.how && <><h4>How it works</h4><p>{d.how}</p></>}
                  {d.watch && <><h4>Watch out for</h4><p>{d.watch}</p></>}
                  {d.proof && <><h4>Proof it works</h4><p>{d.proof}</p></>}
                  {(ins.length > 0 || outs.length > 0) && (
                    <ul className="flows">
                      {ins.map((x) => <li key={x.data?.id}><ArrowRight size={14} strokeWidth={1.75} /><span>{x.data?.label ? <>Gets <strong>{x.data.label}</strong> from {nameOf(x.sourceNodeID)}</> : <>Comes after <strong>{nameOf(x.sourceNodeID)}</strong></>}</span></li>)}
                      {outs.map((x) => <li key={x.data?.id} className={x.data?.role === 'error' ? 'bad' : ''}><ArrowRight size={14} strokeWidth={1.75} /><span>{x.data?.role === 'error' ? 'If it fails, goes back to ' : x.data?.label ? <>Gives <strong>{x.data.label}</strong> to </> : 'Leads to '}{nameOf(x.targetNodeID)}</span></li>)}
                    </ul>
                  )}
                  {outs.filter((x) => x.data?.role !== 'error').length > 1 && <p className="dim" data-testid="splits">From here the plan can go {outs.filter((x) => x.data?.role !== 'error').length} ways: {outs.filter((x) => x.data?.role !== 'error').map((x) => nameOf(x.targetNodeID)).join(', ')}.</p>}
                  {child && <button className="plain-row" onClick={() => log('plan.open', { id: child.id })}><Layers size={14} strokeWidth={1.5} />Open the steps inside</button>}
                  <div className="card-foot">
                    <button data-testid={`stepdetails-${d.label}`} onClick={() => showPanel('extra2')}><BookOpen size={14} strokeWidth={1.5} />Open its details</button>
                    <button data-testid={`stepedit-${d.label}`} onClick={() => { setShown(false); setOpen(`edit:${n.id}`); }}><Pencil size={14} strokeWidth={1.5} />Edit</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  </>);
}
