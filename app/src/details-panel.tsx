// The Details panel: the full write-up of whichever step you last tapped, with more context than the quick drop-down.
// When no step is chosen it is the blank page (which the AI can also write on).
import { Grow, Draft } from './grow';
import { useEffect, useState } from 'react';
import { Sparkles, Pencil, FileText, ArrowRight, Layers, X, Trash2 } from 'lucide-react';
import { after, log, useRecord, withEdits, newId } from './record';
import { KINDS, kindName } from './kinds';
import { useSurface, setOpen, showPanel, askChat, usePageView, setPageView, closeStep , askAI, removeStepsNow } from './live';
import { Speak, Dictate } from './speak';
import { FlipPanel } from './flip-panel';

const heard = (said: { k: string }[] = []) => said.map((x) => x.k);

function FreePage({ id }: { id: string }) {
  const rec = useRecord();
  const text = rec.panelText[id] ?? '';
  return (
    <div className="freepage">
      <div className="page-tools"><Dictate key={`${rec.current}:${id}`} testid="page-mic" label="the blank page" onText={(t) => log('panel.text', { id, text: after(text, t), said: t }, rec.current)} /></div>
      <Draft key={rec.current} said={rec.said[`page:${id}`]} data-testid={`page-${id}`} defaultValue={text} placeholder="A blank page. Write anything you want to keep with this plan. Tap a step on the chart to see its details here instead." aria-label="Blank page"
        onBlur={(e) => { if (e.target.value !== text) log('panel.text', { id, text: e.target.value, heard: heard(rec.said[`page:${id}`]) }); }} />
    </div>
  );
}

function DetailsFront({ id }: { id: string }) {
  const rec = useRecord();
  const surface = withEdits(useSurface(), rec.edits, rec.words);
  const page = usePageView();
  const [last, setLast] = useState<string | null>(null);
  const p = rec.pointer;
  useEffect(() => { if (p?.kind === 'box') { setLast(p.id); setPageView(false); } }, [p?.kind, p?.id]);
  const node = (surface.nodes || []).find((n: any) => n.id === (p?.kind === 'box' ? p.id : last));
  if (!node || page) {
    return (
      <div className="details-wrap">
        {node && <div className="details-switch"><button data-testid="details-back" onClick={() => setPageView(false)}><ArrowRight size={14} strokeWidth={1.75} style={{ transform: 'scaleX(-1)' }} />Back to the details of "{node.data?.label}"</button></div>}
        <FreePage id={id} />
      </div>
    );
  }
  const d = node.data || {}; const nid = node.id;
  const nameOf = (x: string) => (surface.nodes || []).find((n: any) => n.id === x)?.data?.label ?? 'another step';
  const ins = (surface.edges || []).filter((x: any) => x.targetNodeID === nid), outs = (surface.edges || []).filter((x: any) => x.sourceNodeID === nid);
  const pins = rec.pins[nid] ?? [];
  const child = rec.plans.find((x) => x.parent === rec.current && x.box === nid && !x.removed);
  const detail = rec.edits[nid]?.detail ?? d.detail ?? '';
  const status = d.status || 'todo';
  const checks = rec.checks[nid] ?? [];
  // who does it, how long, how important, and when: saved as step edits, blank when not set
  const pm = { owner: d.owner ?? '', days: d.days ?? '', priority: d.priority ?? '', start: d.start ?? '', due: d.due ?? '' };
  const savePm = (field: 'owner' | 'days' | 'start' | 'due', el: HTMLInputElement) => {
    const v = el.value.trim();
    // a number of days: digits, optionally with a decimal part, above zero; anything else is ignored
    if (field === 'days' && v !== '' && !(/^\d+(\.\d+)?$/.test(v) && Number(v) > 0)) { el.value = pm.days; return; }
    if (v !== pm[field]) log('box.edit', { box: nid, fields: { [field]: v } });
  };
  const fact =(x: any) => { const c: any = rec.contracts[x.data?.id] || {}; return (rec.fields || []).filter((f) => !f.off && !f.gone && c[f.id]).map((f) => `${f.id === 'goal' ? 'It is for' : f.id === 'grade' ? 'Good enough when' : f.id === 'onFail' ? 'If not' : f.label}: ${c[f.id]}.`).join(' '); };
  const spoken = [`${d.label}.`, d.explanation, d.how && `How it works. ${d.how}`, d.watch && `Watch out for. ${d.watch}`, d.proof && `Proof it works. ${d.proof}`, detail && `In detail. ${detail}`,
    ...ins.map((x: any) => `It gets ${x.data?.label || 'its work'} from ${nameOf(x.sourceNodeID)}. ${fact(x)}`), ...outs.map((x: any) => `It gives ${x.data?.label || 'its work'} to ${nameOf(x.targetNodeID)}. ${fact(x)}`),
    pins.length ? `It uses ${pins.join(', ')}.` : ''].filter(Boolean).join(' ');
  const point = () => log('point', { kind: 'box', id: nid, label: d.label });
  const askProof = () => { point(); askAI('Write the proof line for this step: one plain sentence saying what I can see or try myself that shows the step is really done. Put it on the step.'); };
  const ask = () => { point(); askAI('Write this step up in full detail for me, in plain English, and put it on the step.', 'how'); };
  return (
    <div className="details-wrap">
      <article className="details" data-testid="details" data-step={nid}>
        <header>
          <div><h1>{d.label}</h1>{d.sublabel && <p className="sub">{d.sublabel}</p>}</div>
          <span className="details-tools"><Speak text={spoken} label={`all the details of ${d.label}`} />
            <button className="speak" data-testid="details-close" aria-label="Close this step and go back to how the screen was" title="Close" onClick={() => closeStep()}><X size={16} strokeWidth={1.5} /></button></span>
        </header>
        <p className="kind-line" data-testid="details-kind"><i className={`k-box kind-${d.kind || 'external'}`} /><span>{d.lane ? <>Part of <strong>{d.lane}</strong>. </> : 'Not part of an area yet. '}{kindName(d.kind)}: {(KINDS.find((k) => k.id === d.kind) || KINDS[KINDS.length - 1]).plain}.</span></p>
        <p className="lead">{d.explanation || 'Nothing written about this step yet.'}</p>
        {d.how && <><h2>How it works</h2><p>{d.how}</p></>}
        {d.watch && <><h2>Watch out for</h2><p>{d.watch}</p></>}
        <h2>Proof it works</h2>
        {d.proof ? <p data-testid="details-proof">{d.proof}</p>
          : <p className="proof-none" data-testid="details-proof-none">Nothing yet says how you will know this step is really done. <button data-testid="proof-ask" onClick={askProof}>Ask the AI to write it</button></p>}
        <div className="status" role="group" aria-label="How far along this step is">
          {([['todo', 'Not started'], ['doing', 'In progress'], ['done', 'Done']] as const).map(([v, t]) => (
            <button key={v} data-testid={`status-${v}`} className={status === v ? `on ${v}` : ''} aria-pressed={status === v} onClick={() => status !== v && log('box.edit', { box: nid, fields: { status: v } })}>{t}</button>
          ))}
        </div>
        <h2>Who and how important</h2>
        <div className="pm-grid">
          <label className="pm-field"><span>Who is doing it (a person or an AI)</span>
            <input key={nid + ':owner:' + pm.owner} data-testid="pm-owner" type="text" defaultValue={pm.owner}
              onBlur={(e) => savePm('owner', e.currentTarget)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </label>
          <label className="pm-field"><span>How important</span>
            <select key={nid + ':priority:' + pm.priority} data-testid="pm-priority" defaultValue={pm.priority}
              onChange={(e) => { const v = e.currentTarget.value; if (v !== pm.priority) log('box.edit', { box: nid, fields: { priority: v } }); }} onKeyDown={(e) => e.stopPropagation()}>
              <option value="">Not set</option><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option>
            </select>
          </label>
        </div>
        <h2>Checklist{checks.length > 0 && ` (${checks.filter((c) => c.done).length} of ${checks.length} done)`}</h2>
        <ul className="checks" data-testid="checks">
          {checks.map((c) => (
            <li key={c.id} className={c.done ? 'done' : ''}>
              <label><input type="checkbox" checked={c.done} onChange={() => log('check.toggle', { id: c.id })} /><span>{c.text}</span></label>
              <button aria-label={`Remove ${c.text}`} onClick={() => log('check.remove', { id: c.id })}><X size={12} strokeWidth={1.75} /></button>
            </li>
          ))}
        </ul>
        <form className="check-add" onSubmit={(e) => { e.preventDefault(); const i = (e.currentTarget.elements.namedItem('c') as HTMLInputElement); const v = i.value.trim(); if (v) { log('check.add', { box: nid, id: newId('c'), text: v }); i.value = ''; } }}>
          <input name="c" data-testid="check-input" placeholder="Something to do, then Enter" aria-label="Add to the checklist" />
        </form>
        <h2 className="with-mic">In detail <Dictate key={`${rec.current}:${nid}`} testid="detail-mic" label="the details of this step" onText={(t) => log('box.edit', { box: nid, fields: { detail: after(detail, t) }, said: t, base: d.detail }, rec.current)} /></h2>
        <Grow key={`${rec.current}:${nid}`} said={rec.said[`step:${nid}`]} className="detail-text" testid="detail-text" defaultValue={detail}
          placeholder="The fine detail of this step. Ask the AI to write it, or write your own."
          onBlur={(e) => { if (e.target.value !== detail) log('box.edit', { box: nid, fields: { detail: e.target.value }, heard: heard(rec.said[`step:${nid}`]) }); }} />
        {(ins.length > 0 || outs.length > 0) && <h2>What comes in and goes out</h2>}
        {ins.map((x: any) => <div className="flowline" key={x.data?.id}><strong>From {nameOf(x.sourceNodeID)}:</strong> {x.data?.label || 'no words on the line yet'}{fact(x) && <span> {fact(x)}</span>}</div>)}
        {outs.map((x: any) => <div className={`flowline${x.data?.role === 'error' ? ' bad' : ''}`} key={x.data?.id}><strong>{x.data?.role === 'error' ? 'Back to' : 'To'} {nameOf(x.targetNodeID)}:</strong> {x.data?.label || 'no words on the line yet'}{fact(x) && <span> {fact(x)}</span>}</div>)}
        {pins.length > 0 && <><h2>Uses</h2><ul className="pins read-pins">{pins.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
        {child && <button className="plain-row" data-testid="details-inside" onClick={() => log('plan.open', { id: child.id })}><Layers size={14} strokeWidth={1.5} />Open the steps inside</button>}
        <div className="card-foot">
          <button data-testid="details-ask" onClick={ask}><Sparkles size={14} strokeWidth={1.5} />{detail ? 'Write it up again' : 'Ask the AI to write it up in detail'}</button>
          <button data-testid="details-edit" onClick={() => { point(); showPanel('canvas'); setOpen(`edit:${nid}`); }}><Pencil size={14} strokeWidth={1.5} />Edit</button>
          <button data-testid="details-page" onClick={() => setPageView(true)}><FileText size={14} strokeWidth={1.5} />Blank page</button>
          <button className="foot-remove" data-testid="details-remove" onClick={() => removeStepsNow([nid])}><Trash2 size={14} strokeWidth={1.5} />Remove this step</button>
        </div>
      </article>
    </div>
  );
}

export const DetailsPanel = ({ id }: { id: string }) => <FlipPanel panel={id} front={<DetailsFront id={id} />} />;
