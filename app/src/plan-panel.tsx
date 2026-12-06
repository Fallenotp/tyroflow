// The written plan: one readable document, the same text the agent's plan file holds.
// It rewrites itself as the chart changes. (Reader piece to be swapped for Plannotator's, which adds highlight-to-ask.)
import { useMemo } from 'react';
import { marked } from 'marked';
import chart from './generated/chart.json';
import { useSurface, showPanel } from './live';
import { saveFile } from './claude-runtime';
import { useRecord, withEdits, log } from './record';
import { Copy, Download, MessageCircle, AlignLeft } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { toSteps, toMarkdown } from './plan-text';
import './plan-panel.css';

export function PlanPanel() {
  const surface = useSurface();
  const rec = useRecord();
  const [copied, setCopied] = useState(false);
  // the short version leaves out the handoff rules and the final checks: just the steps and what each one does
  const [simple, setSimple] = useState(() => { try { return localStorage.getItem('tyroflow.plan.simple') === '1'; } catch { return false; } });
  const { html, md } = useMemo(() => {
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
    const md = toMarkdown(title, toSteps({ nodes, edges: (withEdits(surface, {}, rec.words).edges || []).map((x: any) => ({ ...x, data: { ...x.data, ...(rec.contracts[x.data?.id] ?? {}) } })), pins: rec.pins, fields: rec.fields, checks: rec.checks }), { simple });
    // step names and write-ups come from the person or their AI; any HTML in them is shown as plain words, never run
    const safe = md.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const html = (marked.parse(safe, { gfm: true }) as string).replace(/(href|src)="(?!https?:|mailto:|#)[^"]*"/gi, '$1="#"');
    return { html, md };
  }, [surface, rec, simple]);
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
  const copy = () => { navigator.clipboard?.writeText(md).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); };
  const save = () => { saveFile('plan.md', md); };
  return (
    <div className="plan-wrap" ref={wrap}>
      <div className="plan-tools">
        <button data-testid="plan-simple" aria-pressed={simple} title="The short version shows just the steps and what each one does. The full version adds the rules for every handoff." onClick={() => { const v = !simple; setSimple(v); try { localStorage.setItem('tyroflow.plan.simple', v ? '1' : '0'); } catch {} }}><AlignLeft size={14} strokeWidth={1.5} />{simple ? 'Short version' : 'Full version'}</button>
        <button data-testid="plan-copy" onClick={copy}><Copy size={14} strokeWidth={1.5} />{copied ? 'Copied' : 'Copy the plan'}</button>
        {<button data-testid="plan-save" onClick={save}><Download size={14} strokeWidth={1.5} />Save as a file</button>}
      </div>
      <article className="plan" data-testid="plan" ref={art} dangerouslySetInnerHTML={{ __html: html }} />
      {picked && <button className="plan-ask" data-testid="plan-ask" style={spot ? { left: spot.left, top: spot.top, bottom: 'auto' } : undefined} onMouseDown={(e) => e.preventDefault()} onClick={askAbout}><MessageCircle size={16} strokeWidth={1.5} />Ask about the highlighted words</button>}
    </div>
  );
}
