// The written plan: one readable document, the same text the agent's plan file holds.
// It rewrites itself as the chart changes. (Reader piece to be swapped for Plannotator's, which adds highlight-to-ask.)
import { useMemo } from 'react';
import { marked } from 'marked';
import chart from './generated/chart.json';
import { useSurface, showPanel } from './live';
import { saveFile } from './claude-runtime';
import { useRecord, withEdits, log, papersOf, planningOf, topOf } from './record';
import { KIT_PATH } from './planning';
import { Copy, Download, MessageCircle, AlignLeft, Pencil } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { toSteps, toMarkdown } from './plan-text';
import type { PlanFinding } from './reviewer.js';
import './plan-panel.css';

function ReviewFindings({ items, names, plan }: {
  items: Record<string, PlanFinding>; names: Map<string, string>; plan: string;
}) {
  const visible = Object.entries(items).filter(([, item]) => item.choice !== 'ignore');
  if (!visible.length) return null;
  const choose = (id: string, choice: 'accept' | 'ignore') => log('planning.finding.choice', { plan, id, choice });
  return (
    <section className="review-findings" data-testid="review-findings" aria-label="Review findings">
      <h2>Review findings</h2>
      <ul>
        {visible.map(([id, item]) => (
          <li key={id}>
            <strong>{item.kind === 'add' ? 'Suggested addition' : 'Flag'}{item.step ? ` · ${names.get(item.step) || item.step}` : ''}</strong>
            <p>{item.text}</p>
            {item.choice === 'accept' ? <span>Accepted</span> : <div className="plan-tools">
              <button type="button" onClick={() => choose(id, 'accept')}>Accept</button>
              <button type="button" onClick={() => choose(id, 'ignore')}>Ignore</button>
            </div>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const plainMarkdown = (text: string) => text.replace(/[\r\n]+/g, ' ').replace(/([\\`*_[\]<>])/g, '\\$1');

export function PlanPanel() {
  const surface = useSurface();
  const rec = useRecord();
  const [copied, setCopied] = useState(false);
  // the short version leaves out the handoff rules and the final checks: just the steps and what each one does
  const [simple, setSimple] = useState(() => { try { return localStorage.getItem('tyroflow.plan.simple') === '1'; } catch { return false; } });
  const findings = planningOf(rec).findings;
  const { html, md, names } = useMemo(() => {
    const doc = (chart as any).doc;
    const lanes = doc.lanes.map((l: any) => l.id);
    const order = new Map<string, number>(
      [...doc.nodes]
        .sort((a: any, b: any) => lanes.indexOf(a.lane) - lanes.indexOf(b.lane) || a.col - b.col)
        .map((n: any, i: number) => [n.id, i])
    );
    const sample = rec.current === 'first';
    const title = sample ? doc.meta.title : (rec.plans.find((x) => x.id === rec.current)?.name || 'Plan');
    const nodes = [...(withEdits(surface, rec.edits).nodes || [])].sort(
      (a: any, b: any) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999)
    );
    const base = toMarkdown(title, toSteps({ nodes, edges: (withEdits(surface, {}, rec.words).edges || []).map((x: any) => ({ ...x, data: { ...x.data, ...(rec.contracts[x.data?.id] ?? {}) } })), pins: rec.pins, fields: rec.fields, checks: rec.checks }), { simple, papers: KIT_PATH.filter((k) => papersOf(rec)[k.paper]).map((k) => k.file) });
    const names = new Map<string, string>(nodes.map((node: any) => [node.id, node.data?.label || node.id]));
    const additions = Object.values(findings || {}).filter((item) => item.kind === 'add' && item.choice === 'accept');
    const md = additions.length ? `${base}\n\n## Accepted review additions\n\n${additions.map((item) =>
      `- ${item.step ? `${plainMarkdown(names.get(item.step) || item.step)}: ` : ''}${plainMarkdown(item.text)}`).join('\n')}\n` : base;
    // step names and write-ups come from the person or their AI; any HTML in them is shown as plain words, never run
    // ...and a backslash the person typed is shown as a backslash, so the written plan reads the same as the chart
    const safe = base.replace(/\\/g, '\\\\').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const html = (marked.parse(safe, { gfm: true }) as string).replace(/(href|src)="(?!https?:|mailto:|#)[^"]*"/gi, '$1="#"');
    return { html, md, names };
  }, [surface, rec, simple, findings]);
  // Spec Kit's documents sit beside the plan: pick one to read it, copy it or save it under Spec Kit's own file name
  const papers = papersOf(rec); const kit = KIT_PATH.filter((k) => papers[k.paper]);
  const [paper, setPaper] = useState('');
  const findingCount = Object.keys(findings || {}).length;
  useEffect(() => { if (findingCount) setPaper(''); }, [findingCount]);
  const cur = kit.find((k) => k.paper === paper);
  // plain names to start; "show details" adds the file each page is saved as and lets the page be changed by hand
  const [details, setDetails] = useState(() => { try { return localStorage.getItem('tyroflow.paperDetails') === '1'; } catch { return false; } });
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => { setDraft(null); }, [paper]);
  const keep = () => { if (cur && draft != null && draft.trim() && draft !== papers[cur.paper]) log('paper.set', { plan: topOf(rec), name: cur.paper, text: draft.trim().slice(0, 60000) }); setDraft(null); };
  // every page opens at its top: the two pages share one scrolling box, so its place is put back to the start on each switch
  useEffect(() => { wrap.current?.querySelectorAll('.plan').forEach((e) => { (e as HTMLElement).scrollTop = 0; }); }, [paper]);
  const paperHtml = useMemo(() => (cur ? (marked.parse(papers[cur.paper].replace(/&/g, '&amp;').replace(/</g, '&lt;'), { gfm: true }) as string).replace(/(href|src)="(?!https?:|mailto:|#)[^"]*"/gi, '$1="#"') : ''), [cur, papers]);
  // highlight any words in the plan, then ask about them in the same chat
  const art = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState('');
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = () => {
      const s = document.getSelection(); const t = s && !s.isCollapsed && art.current && s.anchorNode && art.current.contains(s.anchorNode) && s.focusNode && art.current.contains(s.focusNode) ? s.toString().replace(/\s+/g, ' ').trim() : '';
      setPicked(t.length > 1 ? t.slice(0, 400) : '');
      if (t.length > 1 && s && wrap.current) {
        const r = s.getRangeAt(0).getBoundingClientRect(), w = wrap.current.getBoundingClientRect();
        const below = r.bottom - w.top + 10, above = r.top - w.top - 54;
        setSpot({ left: Math.min(Math.max(r.left + r.width / 2 - w.left, 150), w.width - 150), top: below + 50 < w.height ? below : Math.max(above, 8) });
      }
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);
  const askAbout = () => {
    let h = 0; for (const ch of picked) h = (h * 31 + ch.charCodeAt(0)) | 0;
    log('point', { kind: 'text', id: `t${(h >>> 0).toString(36)}`, label: picked });
    document.getSelection()?.removeAllRanges(); setPicked(''); showPanel('chat');
  };
  const inClaude = !!(window as any).claude?.use;
  const copy = () => { navigator.clipboard?.writeText(cur ? papers[cur.paper] : md).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); };
  const save = () => { if (cur) saveFile(cur.file.split('/').pop()!, papers[cur.paper]); else saveFile('plan.md', md); };
  return (
    <div className="plan-wrap" ref={wrap}>
      <div className="plan-tools">
        <button data-testid="plan-simple" aria-pressed={simple} title="The short version shows just the steps and what each one does. The full version adds the rules for every handoff." onClick={() => { const v = !simple; setSimple(v); try { localStorage.setItem('tyroflow.plan.simple', v ? '1' : '0'); } catch {} }}><AlignLeft size={14} strokeWidth={1.5} />{simple ? 'Short version' : 'Full version'}</button>
        <button data-testid="plan-copy" onClick={copy}><Copy size={14} strokeWidth={1.5} />{copied ? 'Copied' : 'Copy the plan'}</button>
        {<button data-testid="plan-save" onClick={save}><Download size={14} strokeWidth={1.5} />Save as a file</button>}
      </div>
      {kit.length > 0 && <div className="plan-papers" role="group" aria-label="Which document to read">
        <button data-testid="paper-plan" aria-pressed={!cur} onClick={() => setPaper('')}>The plan</button>
        {kit.map((k) => <button key={k.id} data-testid={`paper-${k.paper}`} aria-pressed={cur?.id === k.id} title={k.what} onClick={() => setPaper(k.paper)}>{k.tab}</button>)}
        <button className="paper-details" data-testid="paper-details" aria-pressed={details} onClick={() => { const v = !details; setDetails(v); if (!v) setDraft(null); try { localStorage.setItem('tyroflow.paperDetails', v ? '1' : '0'); } catch {} }}>{details ? 'Hide details' : 'Show details'}</button>
      </div>}
      {kit.length > 0 && details && <p className="paper-info" data-testid="paper-info">
        {cur ? <>Saved as <code>{cur.file}</code>. {cur.what} Works like Spec Kit's "{cur.id}".{' '}
          {draft == null ? <button data-testid="paper-edit" onClick={() => setDraft(papers[cur.paper])}><Pencil size={12} strokeWidth={1.75} />Change this page</button>
            : <><button data-testid="paper-keep" onClick={keep}>Keep my changes</button><button data-testid="paper-drop" onClick={() => setDraft(null)}>Leave it as it was</button></>}</>
          : <>Saved as <code>plan.md</code>. This page is written from the chart, so it is changed by changing the chart.</>}
      </p>}
      {cur && draft != null ? <textarea className="plan paper-write" data-testid="paper-write" value={draft} aria-label={`The page ${cur.tab}`} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        : cur ? <article className="plan" data-testid="paper" dangerouslySetInnerHTML={{ __html: paperHtml }} />
        : <article className="plan" data-testid="plan" ref={art}>
          {findings && <ReviewFindings items={findings} names={names} plan={topOf(rec)} />}
          <div dangerouslySetInnerHTML={{ __html: html }} />
        </article>}
      {picked && <button className="plan-ask" data-testid="plan-ask" style={spot ? { left: spot.left, top: spot.top, bottom: 'auto' } : undefined} onMouseDown={(e) => e.preventDefault()} onClick={askAbout}><MessageCircle size={16} strokeWidth={1.5} />Ask about the highlighted words</button>}
    </div>
  );
}
