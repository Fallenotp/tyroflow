// The frame: sliding panels around the canvas. Panels piece = react-resizable-panels.
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Group, Panel, Separator, useGroupRef } from 'react-resizable-panels';
import { Moon, Sun, Download, Layers, Plus, Pencil, Trash2, Check, MessageCircle, Workflow, StickyNote, FileText, PanelRight, PanelLeftClose, PanelRightClose, BookOpen, Columns3, X } from 'lucide-react';
const TAB_ICON: Record<string, any> = { chat: MessageCircle, canvas: Workflow, scratch: StickyNote, extra1: FileText, extra2: BookOpen };
import { log, useRecord, currentEvents, currentState, stateBefore, startsFromSample } from './record';
import { chartAt, changes, type Mini } from './chart-at';
import { useMemo } from 'react';
import { api } from './claude-runtime';
import { askChat, showPanel, onStepFocus, stepIntoView, onPanelCmd, setOnScreen } from './live';
import { Copy, RotateCcw, FolderOpen, ClipboardPaste, Folder, ChevronUp } from 'lucide-react';
import { fitChart } from './live';
import { toBlob } from 'html-to-image';
import { saveFile } from './claude-runtime';
import { History as HistoryIcon, Image as ImageIcon, ArrowLeft } from 'lucide-react';
import { setOpen, onShow } from './live';
import { cap } from './claude-runtime';
import { useTheme } from './theme';
import { UsageNotice } from './usage';
import { canMove, play } from './ui-motion';
import './shell.css';

export type PanelId = 'chat' | 'canvas' | 'scratch' | 'extra1' | 'extra2';
const LABELS: Record<PanelId, string> = {
  chat: 'Chat',
  canvas: 'Flowchart',
  scratch: 'Scratch pad',
  extra1: 'Plan',
  extra2: 'Details',
};
const MIN_PX = 260; // a panel can't be squeezed smaller than this; drag past it and it closes

function usePhone() {
  const [phone, setPhone] = useState(() => window.innerWidth < 700);
  useEffect(() => {
    const f = () => setPhone(window.innerWidth < 700);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return phone;
}

const ago = (t: number) => { const s = Math.max(1, Math.round((Date.now() - t) / 1000)); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString(); };
// what each recorded change means, in plain words
const say = (e: any): string | null => {
  const o = e.op || {};
  if (e.type === 'chart.op') return o.op === 'add_box' ? `Added the step "${o.name || 'New idea'}"` : o.op === 'remove_box' ? 'Removed a step' : o.op === 'add_line' ? 'Drew a line' : o.op === 'remove_line' ? 'Removed a line' : o.op === 'move' ? `Moved ${o.moves?.length === 1 ? 'a step' : `${o.moves?.length || ''} steps`}` : o.op === 'line_kind' ? "Changed a line's colour" : 'Changed the chart';
  if (e.type === 'chart.undo') return 'Undid a change'; if (e.type === 'chart.redo') return 'Redid a change';
  if (e.type === 'box.edit') { const f = Object.keys(e.fields || {}); return f.includes('name') ? `Renamed a step to "${e.fields.name}"` : f.includes('status') ? `Marked a step ${e.fields.status === 'done' ? 'done' : e.fields.status === 'doing' ? 'in progress' : 'not started'}` : f.includes('shape') ? 'Changed the shape of a step' : "Changed a step's write-up"; }
  if (e.type === 'contract.set') return 'Filled in part of a handoff'; if (e.type === 'line.edit') return `Changed the words on a line to "${e.label}"`;
  if (e.type === 'check.add') return `Added "${e.text}" to a checklist`; if (e.type === 'check.toggle') return 'Ticked or unticked a checklist item'; if (e.type === 'check.remove') return 'Removed a checklist item';
  if (e.type === 'pin.add') return `Pinned "${e.text}" to a step`; if (e.type === 'pin.remove') return 'Unpinned a skill or tool';
  if (e.type === 'note.add') return 'Added a note to the scratch pad'; if (e.type === 'note.remove') return 'Removed a note'; if (e.type === 'panel.text') return 'Wrote on the blank page';
  if (e.type === 'rewind') return 'Went back to an earlier point';
  if (e.type === 'chat.msg' && e.who === 'you') return `You said: "${String(e.text).slice(0, 60)}${String(e.text).length > 60 ? '…' : ''}"`;
  return null;
};
// A small drawing of the chart: boxes and the lines between them, no words. Enough to recognise a moment by its shape.
function MiniChart({ m, label }: { m: Mini; label: string }) {
  if (!m.nodes.length) return <svg className="mini" role="img" aria-label={`${label}: an empty chart`} viewBox="0 0 120 70"><text x="60" y="38" textAnchor="middle" fontSize="9" fill="currentColor" opacity=".5">empty</text></svg>;
  const x0 = Math.min(...m.nodes.map((n) => n.x)) - 30, y0 = Math.min(...m.nodes.map((n) => n.y)) - 30;
  const x1 = Math.max(...m.nodes.map((n) => n.x + n.w)) + 30, y1 = Math.max(...m.nodes.map((n) => n.y + n.h)) + 30;
  const at = new Map(m.nodes.map((n) => [n.id, n]));
  return (
    <svg className="mini" role="img" aria-label={`${label}: ${m.nodes.length} steps`} viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} preserveAspectRatio="xMidYMid meet">
      {m.lines.map((l, i) => { const a = at.get(l.from), b = at.get(l.to); return a && b ? <line key={i} x1={a.x + a.w / 2} y1={a.y + a.h / 2} x2={b.x + b.w / 2} y2={b.y + b.h / 2} className={l.role === 'error' ? 'mini-back' : 'mini-line'} vectorEffect="non-scaling-stroke" /> : null; })}
      {m.nodes.map((n) => <rect key={n.id} x={n.x} y={n.y} width={n.w} height={n.h} rx={14} className={n.kind === 'external' ? 'mini-box mini-yours' : 'mini-box'} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}
const CHART_CHANGE = new Set(['chart.op', 'chart.undo', 'chart.redo']);
function HistoryList({ onBack }: { onBack: () => void }) {
  const rec = useRecord();
  const [compare, setCompare] = useState<string | null>(null);
  const sample = startsFromSample(rec.current);
  const now = useMemo(() => chartAt(rec.ops, sample, rec.edits), [rec.ops, rec.edits, sample]);
  // the chart as it was just before each change to it, drawn small
  const before = useMemo(() => {
    const out = new Map<string, Mini>();
    currentEvents().filter((e) => CHART_CHANGE.has(e.type)).slice(-40).forEach((e) => { const s = stateBefore(e.k); if (s) out.set(e.k, chartAt(s.ops, sample, s.edits)); });
    return out;
  }, [rec, sample]);
  if (compare && before.has(compare)) {
    const b = before.get(compare)!; const d = changes(b, now);
    const parts = [d.added.length && `Added since: ${d.added.slice(0, 5).join(', ')}${d.added.length > 5 ? ` and ${d.added.length - 5} more` : ''}.`, d.removed.length && `Removed since: ${d.removed.slice(0, 5).join(', ')}${d.removed.length > 5 ? ` and ${d.removed.length - 5} more` : ''}.`, d.renamed.length && `Renamed: ${d.renamed.slice(0, 5).join(', ')}.`, d.moved > 0 && `${d.moved} ${d.moved === 1 ? 'step has' : 'steps have'} moved.`, d.lines !== 0 && `${Math.abs(d.lines)} ${Math.abs(d.lines) === 1 ? 'line' : 'lines'} ${d.lines > 0 ? 'added' : 'removed'}.`].filter(Boolean) as string[];
    return (
      <div className="history" data-testid="compare">
        <div className="plans-head"><button className="back" data-testid="compare-close" onClick={() => setCompare(null)}><ArrowLeft size={14} strokeWidth={1.75} />Back</button> Then and now</div>
        <div className="compare">
          <figure data-testid="compare-before"><MiniChart m={b} label="The chart then" /><figcaption>Then: {b.nodes.length} steps</figcaption></figure>
          <figure data-testid="compare-now"><MiniChart m={now} label="The chart now" /><figcaption>Now: {now.nodes.length} steps</figcaption></figure>
        </div>
        <p className="compare-changes" data-testid="compare-changes">{parts.length ? parts.join(' ') : 'The chart is the same now as it was then.'}</p>
        <button className="compare-go" data-testid="compare-restore" onClick={() => { log('rewind', { before: compare }); setCompare(null); }}>Go back to how it was then</button>
      </div>
    );
  }
  const rows = currentEvents().map((e) => ({ e, text: say(e) })).filter((x) => x.text).slice(-80).reverse();
  return (
    <div className="history" data-testid="history">
      <div className="plans-head"><button className="back" data-testid="history-back" onClick={onBack}><ArrowLeft size={14} strokeWidth={1.75} />Back</button> What has happened in this plan</div>
      {rows.length === 0 && <p className="dim">Nothing has been changed yet.</p>}
      <ul>
        {rows.map(({ e, text }) => {
          const talk = e.type === 'chat.msg';
          return (
            <li key={e.k} data-testid="history-row" className={before.has(e.k) ? 'with-pic' : undefined}>
              {before.has(e.k) && <button className="history-pic" data-testid="history-pic" title="See the chart as it was before this, next to how it is now" aria-label="Compare the chart before this change with now" onClick={() => setCompare(e.k)}><MiniChart m={before.get(e.k)!} label="The chart before this change" /></button>}
              <span><strong>{text}</strong><em>{ago(e.t)}</em></span>
              {e.type === 'rewind'
                ? <button data-testid="history-forward" title="Puts back everything that going back took away." onClick={() => log('rewind.off', { k0: e.k })}>Bring it all back</button>
                : !talk && <button data-testid="history-undo" title="Takes the whole plan back to how it was just before this: the chart, the write-ups, handoffs, checklists and notes. The chat stays. You can bring it all back afterwards." onClick={() => log('rewind', { before: e.k })}>Go back to before this</button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
const savePicture = async (name: string, onDone: (t: string) => void) => {
  const el = document.querySelector<HTMLElement>('[data-testid="chart"]'); if (!el) return onDone('Open the Flowchart panel first.');
  fitChart(); await new Promise((r) => setTimeout(r, 500));
  try {
    const bg = getComputedStyle(document.body).backgroundColor;
    const blob = await toBlob(el, { pixelRatio: 2, backgroundColor: bg, filter: (n: any) => !(n.classList && ['corner', 'steps-btn', 'steplist', 'mapkey', 'picked', 'trail'].some((c) => n.classList.contains(c))) });
    if (!blob) return onDone('Could not make the picture here.');
    // trim the empty space around the chart
    let out: Blob = blob;
    try {
      const frame = el.getBoundingClientRect(); const parts = Array.from(el.querySelectorAll('.box, .line-label, .band')).map((n) => n.getBoundingClientRect()).filter((r) => r.width && r.height);
      if (parts.length) {
        const pad = 28, k = 2;
        const x0 = Math.max(0, Math.min(...parts.map((r) => r.left)) - frame.left - pad), y0 = Math.max(0, Math.min(...parts.map((r) => r.top)) - frame.top - pad);
        const x1 = Math.min(frame.width, Math.max(...parts.map((r) => r.right)) - frame.left + pad), y1 = Math.min(frame.height, Math.max(...parts.map((r) => r.bottom)) - frame.top + pad);
        const img = await createImageBitmap(blob); const cv = document.createElement('canvas'); cv.width = Math.round((x1 - x0) * k); cv.height = Math.round((y1 - y0) * k);
        cv.getContext('2d')!.drawImage(img, Math.round(x0 * k), Math.round(y0 * k), cv.width, cv.height, 0, 0, cv.width, cv.height);
        const cut: Blob | null = await new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
        if (cut && cv.width > 50 && cv.height > 50) out = cut;
      }
    } catch {}

    const r = await saveFile(`${name.replace(/[^\w -]+/g, '').trim() || 'chart'}.png`, out);
    onDone(r === 'saved' ? 'Saved the picture.' : r === 'declined' ? 'Not saved.' : 'Could not save the picture here.');
  } catch (err) { onDone('Could not make the picture here.'); }
};

// Picking a folder on the computer Tyroflow runs on: tap a folder to go in, then "Use this folder".
function FolderPick({ onUse, onBack }: { onUse: (path: string) => void; onBack: () => void }) {
  const [at, setAt] = useState<any>(null); const [bad, setBad] = useState('');
  const go = (p: string) => api(`/api/folders?at=${encodeURIComponent(p)}`).then((r) => r.json()).then((j) => { if (j.ok) { setAt(j); setBad(''); } else setBad(j.error || 'That folder cannot be opened.'); }).catch(() => setBad('Folders can only be reached when Tyroflow is opened from your computer.'));
  useEffect(() => { go(''); }, []);
  return (
    <div className="history folder-pick" data-testid="folder-pick">
      <div className="plans-head"><button className="back" data-testid="folder-back" onClick={onBack}><ArrowLeft size={14} strokeWidth={1.75} />Back</button> Pick a folder on your computer</div>
      {bad && <p className="dim" data-testid="folder-bad">{bad}</p>}
      {at && (<>
        <p className="here" data-testid="folder-here"><Folder size={14} strokeWidth={1.5} />{at.name}</p>
        <ul>
          {at.parent && <li><button className="plan-open" data-testid="folder-up" onClick={() => go(at.parent)}><ChevronUp size={14} strokeWidth={1.75} />Up one folder</button></li>}
          {at.folders.map((n: string) => <li key={n}><button className="plan-open" data-testid="folder-row" onClick={() => go(`${at.at}/${n}`)}><Folder size={14} strokeWidth={1.5} />{n}</button></li>)}
          {!at.folders.length && <li className="dim">No folders inside this one.</li>}
        </ul>
        <button className="use" data-testid="folder-use" onClick={() => onUse(at.at)}>Use this folder</button>
      </>)}
    </div>
  );
}

function Plans({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<'plans' | 'history' | 'writing' | 'folder'>('plans');
  const [note, setNote] = useState('');
  const rec = useRecord();
  const [name, setName] = useState('');
  const [writing, setWriting] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const live = rec.plans.filter((p) => !p.removed && !p.parent);
  const gone = rec.plans.filter((p) => p.removed && !p.parent);
  const top = (id: string): string => { const p = rec.plans.find((x) => x.id === id); return p?.parent ? top(p.parent) : id; };
  const here = top(rec.current);
  const inClaude = !!(window as any).claude?.use;
  const nid = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const make = () => { const n = name.trim() || 'New plan'; log('plan.new', { id: nid(), name: n }); setName(''); setOpen(null); onClose(); };
  // a copy carries everything the plan has now, including the charts inside its steps, then goes its own way
  const copy = (p: any) => {
    const id = nid(); log('plan.new', { id, name: `${p.name} copy`, from: p.id });
    const kids = (was: string, now: string) => currentState().plans.filter((c) => c.parent === was && !c.removed).forEach((c) => { if (c.id === now) return; const cid = nid(); log('plan.new', { id: cid, name: c.name, parent: now, box: c.box, from: c.id }); kids(c.id, cid); });
    kids(p.id, id); log('plan.open', { id });
  };
  // start a plan from words: the AI reads them and draws the chart
  const fromWriting = () => {
    const w = writing.trim(); if (!w) return;
    log('plan.new', { id: nid(), name: name.trim() || w.split('\n')[0].replace(/^#+\s*/, '').slice(0, 40) || 'New plan' });
    setWriting(''); setName(''); setOpen(null); onClose(); showPanel('chat');
    askChat('Turn this writing into a flowchart for me: the steps in order, each with a short line and a plain-English explanation, and the lines between them with what is passed along.', '', { name: 'Pasted writing', text: w.slice(0, 12000) });
  };
  const fromFolder = async (path: string) => {
    setNote('Reading the folder…'); setView('plans');
    try {
      const j = await api('/api/folder/read', { method: 'POST', body: JSON.stringify({ path }) }).then((r) => r.json());
      if (!j.ok) return setNote(j.error || 'That folder cannot be read.');
      log('plan.new', { id: nid(), name: j.name || 'New plan' }); setOpen(null); onClose(); showPanel('chat');
      askChat('Make a flowchart of what this folder holds and how its parts work together, in plain English, for someone who is not an engineer.', '', {
        name: j.name, text: `Its files and folders:\n${j.files.join('\n')}${j.readme ? `\n\nIts own read-me says:\n${j.readme}` : ''}`,
      });
    } catch { setNote('That folder cannot be read.'); }
  };
  if (view === 'history') return <div className="plans" data-testid="plans"><HistoryList onBack={() => setView('plans')} /></div>;
  if (view === 'folder') return <div className="plans" data-testid="plans"><FolderPick onBack={() => setView('plans')} onUse={fromFolder} /></div>;
  if (view === 'writing') return (
    <div className="plans" data-testid="plans">
      <div className="history">
        <div className="plans-head"><button className="back" data-testid="writing-back" onClick={() => setView('plans')}><ArrowLeft size={14} strokeWidth={1.75} />Back</button> Start a plan from writing</div>
        <p className="dim">Paste notes, an outline, or a description. Your AI reads it and draws the chart.</p>
        <textarea data-testid="writing-text" value={writing} onChange={(e) => setWriting(e.target.value)} placeholder="Paste or type here" rows={7} aria-label="The writing to start from" />
        <button className="use" data-testid="writing-go" disabled={!writing.trim()} onClick={fromWriting}>Make the plan</button>
      </div>
    </div>
  );
  return (
    <div className="plans" data-testid="plans">
      <div className="plans-head">Your plans</div>
      <ul>
        {live.map((p) => (
          <li key={p.id} className={p.id === here ? 'on' : ''} data-testid="plan-row">
            {editing === p.id ? (
              <input autoFocus defaultValue={p.name} data-testid="plan-rename-input" onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) log('plan.rename', { id: p.id, name: v }); setEditing(null); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
            ) : (
              <button className="plan-open" onClick={() => { setOpen(null); log('plan.open', { id: p.id }); onClose(); }}>{p.id === here && <Check size={14} strokeWidth={2} />}{p.name}</button>
            )}
            <button aria-label={`Rename ${p.name}`} title="Rename" data-testid="plan-rename" onClick={() => setEditing(p.id)}><Pencil size={14} strokeWidth={1.5} /></button>
            <button aria-label={`Make a copy of ${p.name}`} title="Make a copy" data-testid="plan-copy-btn" onClick={() => copy(p)}><Copy size={14} strokeWidth={1.5} /></button>
            {live.length > 1 && <button aria-label={`Remove ${p.name}`} title="Remove" data-testid="plan-remove" onClick={() => log('plan.remove', { id: p.id })}><Trash2 size={14} strokeWidth={1.5} /></button>}
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); make(); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name a new plan" data-testid="plan-new-name" aria-label="Name a new plan" />
        <button type="submit" data-testid="plan-new"><Plus size={14} strokeWidth={2} />New plan</button>
      </form>
      <div className="plan-extras">
        <button data-testid="from-writing" onClick={() => setView('writing')}><ClipboardPaste size={14} strokeWidth={1.5} />Start from writing</button>
        {!inClaude && <button data-testid="from-folder" onClick={() => setView('folder')}><FolderOpen size={14} strokeWidth={1.5} />Start from a folder</button>}
        <button data-testid="open-history" onClick={() => setView('history')}><HistoryIcon size={14} strokeWidth={1.5} />History</button>
        <button data-testid="save-picture" onClick={() => { setNote('Making the picture…'); savePicture(live.find((p) => p.id === here)?.name || 'chart', setNote); }}><ImageIcon size={14} strokeWidth={1.5} />Save the chart as a picture</button>
      </div>
      {note && <p className="dim" data-testid="picture-note">{note}</p>}
      {gone.length > 0 && (
        <details className="gone" data-testid="removed-plans">
          <summary>Removed plans ({gone.length})</summary>
          <ul>{gone.map((p) => <li key={p.id}><span>{p.name}</span><button data-testid="plan-restore" onClick={() => { setOpen(null); log('plan.restore', { id: p.id }); }}><RotateCcw size={14} strokeWidth={1.5} />Bring back</button></li>)}</ul>
        </details>
      )}
    </div>
  );
}

export function Shell({ panels, talk }: { panels: Record<PanelId, ReactNode>; talk?: ReactNode }) {
  const phone = usePhone();
  const [open, setOpen] = useState<Record<PanelId, boolean>>({
    chat: true, canvas: true, scratch: false, extra1: false, extra2: false,
  });
  // the order of the panels, left to right. Drag a panel's name in the top switch to move it.
  const ALL: PanelId[] = ['chat', 'canvas', 'scratch', 'extra1', 'extra2'];
  const [order, setOrder] = useState<PanelId[]>(() => { try { const o = JSON.parse(localStorage.getItem('tyroflow.order') || '[]'); return ALL.every((x) => o.includes(x)) && o.length === ALL.length ? o : ALL; } catch { return ALL; } });
  const dragTab = useRef<any>(null);
  const [dragging, setDragging] = useState<{ id: PanelId; dx: number } | null>(null);
  const [phoneTab, setPhoneTab] = useState<PanelId>('canvas');
  const [theme, toggleTheme] = useTheme();
  const [install, setInstall] = useState<any>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const rec = useRecord();
  // the panel you are on (last one you opened or touched); a highlight slides to its name
  const [focus, setFocus] = useState<PanelId>('canvas');
  const [naming, setNaming] = useState<PanelId | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number; top: number; height: number } | null>(null);
  const nameOf = (id: PanelId) => rec.panelNames[id] || LABELS[id];
  const hold = useRef<any>(null);
  const namingAt = useRef(0);
  const startNaming = (id: PanelId) => { namingAt.current = Date.now(); setNaming(id); };
  const topPlan = (id: string): any => { const p = rec.plans.find((x) => x.id === id); return p?.parent ? topPlan(p.parent) : p; };
  const planName = topPlan(rec.current)?.name || 'Plan';
  useEffect(() => onShow((id) => { setPhoneTab(id as PanelId); setOpen((o) => ({ ...o, [id]: true })); }), []);
  // A step was pressed: the chart and the step's panel, side by side. What was open before is remembered in `aside`
  // and comes back when the step panel is closed. Opening or closing any other panel yourself keeps things as you set them.
  // How many panels show at once (1 to 4, kept on this device). Opening one more puts away the one that was opened first.
  const [max, setMaxState] = useState(() => { try { const n = Number(localStorage.getItem('tyroflow.maxPanels')); return n >= 1 && n <= 4 ? n : 4; } catch { return 4; } });
  const setMax = (n: number) => { setMaxState(n); try { localStorage.setItem('tyroflow.maxPanels', String(n)); } catch {} };
  const since = useRef<Record<string, number>>({ chat: 1, canvas: 2 }), turn = useRef(3), before = useRef<Record<string, boolean>>({});
  useEffect(() => {
    (Object.keys(open) as PanelId[]).forEach((id) => { if (open[id] && !before.current[id]) since.current[id] = turn.current++; });
    before.current = open;
    const on = (Object.keys(open) as PanelId[]).filter((id) => open[id]);
    if (!phone && on.length > max) { const first = [...on].sort((x, y) => (since.current[x] || 0) - (since.current[y] || 0))[0]; setOpen((o) => ({ ...o, [first]: false })); }
  }, [open, max, phone]);
  // the AI is told what is on screen, left to right, and can show or hide a panel when asked
  useEffect(() => { setOnScreen(phone ? `On screen now: ${LABELS[phoneTab]} (a phone shows one panel at a time).` : `Panels on screen now, left to right: ${order.filter((id) => open[id]).map((id) => LABELS[id]).join(', ')}. At most ${max} show at once.`); });
  useEffect(() => onPanelCmd((c) => {
    const find = (w?: string) => { const t = String(w || '').toLowerCase(); return (Object.keys(LABELS) as PanelId[]).find((id) => id === t || LABELS[id].toLowerCase() === t) || ({ chat: 'chat', flowchart: 'canvas', chart: 'canvas', flow: 'canvas', scratch: 'scratch', 'scratch pad': 'scratch', notes: 'scratch', plan: 'extra1', details: 'extra2', step: 'extra2' } as Record<string, PanelId>)[t]; };
    const show = find(c.show), hide = find(c.hide);
    if (show) { setPhoneTab(show); setOpen((o) => ({ ...o, [show]: true })); }
    if (hide) setOpen((o) => (o[hide] && Object.values(o).filter(Boolean).length > 1 ? { ...o, [hide]: false } : o));
  }), []);
  const aside = useRef<Record<PanelId, boolean> | null>(null);
  const [stepView, setStepView] = useState(false);
  const phoneRef = useRef(phone); phoneRef.current = phone;
  useEffect(() => onStepFocus((on) => {
    if (phoneRef.current) { setPhoneTab(on ? 'extra2' : 'canvas'); return; }
    if (on) setOpen((o) => { if (o.canvas && o.extra2 && !o.chat && !o.scratch && !o.extra1) return o; if (!aside.current) aside.current = o; return { chat: false, canvas: true, scratch: false, extra1: false, extra2: true }; });
    else setOpen((o) => { const back = aside.current; aside.current = null; return back ? { ...back, extra2: false, canvas: true } : { ...o, extra2: false, canvas: true }; });
    setStepView(on); setFocus(on ? 'extra2' : 'canvas'); setTimeout(on ? stepIntoView : fitChart, 420);
  }), []);
  useEffect(() => {
    cap('desktop').then(async (d) => { try { if (d?.install && (await d.install.state()) === 'available') setInstall(() => d.install); } catch {} });
  }, []);

  const shown = order.filter((id) => open[id]);

  // when a panel is opened or closed, share the width out again: chat a third when it is
  // with one other panel, otherwise equal shares
  const groupRef = useGroupRef();
  const shownKey = shown.join(',');
  useLayoutEffect(() => {
    if (phone || !groupRef.current) return;
    const layout: Record<string, number> = {};
    if (shown.length === 2 && shown.includes('chat')) {
      shown.forEach((id) => (layout[id] = id === 'chat' ? 100 / 3 : 200 / 3));
    } else shown.forEach((id) => (layout[id] = 100 / shown.length));
    const apply = () => { try { groupRef.current?.setLayout(layout); } catch {} };
    apply(); const t = setTimeout(apply, 0);
    return () => clearTimeout(t);
  }, [shownKey, phone, order.join()]);

  const shellRef = useRef<HTMLDivElement>(null);
  const lastPanes = useRef<PanelId[]>();
  useLayoutEffect(() => {
    const visible = phone ? [phoneTab] : shown;
    const previous = lastPanes.current;
    lastPanes.current = visible;
    if (!previous || !canMove()) return;
    const cleanups = visible.flatMap((id, index) => {
      const pane = shellRef.current?.querySelector<HTMLElement>(`[data-testid="pane-${id}"]`);
      if (!pane || previous.includes(id)) return [];
      const from = phone && order.indexOf(phoneTab) < order.indexOf(previous[0]) ? -18 : 18;
      return [play(pane, { transform: [`translateX(${from}px)`, 'none'], opacity: [0.85, 1] },
        { duration: 0.26, delay: Math.min(index, 3) * 0.025,
          transform: { type: 'spring', duration: 0.26, bounce: 0.12 } })];
    });
    return () => cleanups.forEach((clear) => clear?.());
  }, [phone, phone ? phoneTab : shownKey]);

  const toggle = (id: PanelId) =>
    setOpen((o) => {
      if (aside.current) {
        // closing the step panel from its name in the bar brings the other panels back; any other change keeps things as they are now
        const back = aside.current; aside.current = null; setStepView(false);
        if (id === 'extra2' && o.extra2) { setFocus('canvas'); setTimeout(fitChart, 420); return { ...back, extra2: false, canvas: true }; }
      }
      const next = { ...o, [id]: !o[id] };
      if (next[id] && Object.values(next).some(Boolean)) setFocus(id);
      // never leave the screen empty
      return Object.values(next).some(Boolean) ? next : o;
    });

  const current: PanelId = phone ? phoneTab : (open[focus] ? focus : shown[0]);
  useLayoutEffect(() => {
    const place = () => {
      const el = tabsRef.current?.querySelector<HTMLElement>(`[data-testid="btn-${current}"]`);
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth, top: el.offsetTop, height: el.offsetHeight });
    };
    place(); const t = setTimeout(place, 250);
    window.addEventListener('resize', place);
    return () => { clearTimeout(t); window.removeEventListener('resize', place); };
  }, [current, phone, shownKey, naming, JSON.stringify(rec.panelNames)]);

  const bar = (
    <div className="shell-bar" data-testid="shell-bar">
      {!phone && <span className="brand" data-testid="brand">Tyroflow</span>}
      <button data-testid="btn-plans" className="plans-btn" aria-expanded={plansOpen} aria-label="Your plans" onClick={() => setPlansOpen((o) => !o)}><Layers size={14} strokeWidth={1.5} />{!phone && <span>{planName}</span>}</button>
      {plansOpen && <Plans onClose={() => setPlansOpen(false)} />}
      <div className="tabs" role="group" aria-label="What is on screen" ref={tabsRef}>
      {thumb && <span className="thumb" data-testid="thumb" data-on={current} style={{ transform: `translate(${thumb.left}px, ${thumb.top}px)`, width: thumb.width, height: thumb.height }} />}
      {order.map((id) => { const Ic = TAB_ICON[id]; return (
        <button
          key={id}
          data-testid={`btn-${id}`}
          className={`${(phone ? phoneTab === id : open[id]) ? 'on' : ''}${current === id ? ' here' : ''}`}
          aria-pressed={phone ? phoneTab === id : open[id]}
          aria-current={current === id ? 'true' : undefined}
          title="Drag to move this panel. Double-click, or press and hold, to rename"
          style={dragging?.id === id ? { transform: `translateX(${dragging.dx}px)`, zIndex: 3, transition: 'none' } : undefined}
          onPointerDown={(e) => { if (naming) return; dragTab.current = { id, x: e.clientX, on: false }; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {} }}
          onPointerMove={(e) => {
            const d = dragTab.current; if (!d || d.id !== id) return; const dx = e.clientX - d.x;
            if (!d.on && Math.abs(dx) < 10) return;
            d.on = true; if (hold.current !== 'done') clearTimeout(hold.current); setDragging({ id, dx });
          }}
          onPointerUp={(e) => {
            const d = dragTab.current; dragTab.current = null; if (!d?.on) return;
            setDragging(null); hold.current = 'done';   // swallow the click that follows a drag
            setTimeout(() => { if (hold.current === 'done') hold.current = null; }, 300);
            // where it was let go: before the first name whose middle is to the right of the pointer
            const others = order.filter((x) => x !== id);
            const mids = others.map((x) => { const r = tabsRef.current?.querySelector(`[data-testid="btn-${x}"]`)?.getBoundingClientRect(); return r ? r.left + r.width / 2 : 0; });
            let at = mids.findIndex((m) => e.clientX < m); if (at < 0) at = others.length;
            const next = [...others.slice(0, at), id, ...others.slice(at)];
            if (next.join() !== order.join()) { setOrder(next); try { localStorage.setItem('tyroflow.order', JSON.stringify(next)); } catch {} setFocus(id); }
          }}
          onPointerCancel={() => { dragTab.current = null; setDragging(null); }}
          onClick={() => { if (naming === id) return; if (hold.current === 'done') { hold.current = null; return; } phone ? setPhoneTab(id) : toggle(id); }}
          onDoubleClick={() => { startNaming(id); setOpen((o) => ({ ...o, [id]: true })); }}
          onTouchStart={() => { hold.current = setTimeout(() => { hold.current = 'done'; startNaming(id); }, 550); }}
          onTouchMove={() => { if (hold.current !== 'done') clearTimeout(hold.current); }}
          onTouchEnd={() => { if (hold.current !== 'done') clearTimeout(hold.current); }}
        >
          <Ic size={phone ? 20 : 16} strokeWidth={1.75} aria-hidden />
          {naming === id
            ? <input autoFocus className="tab-name" data-testid="tab-name-input" defaultValue={nameOf(id)} size={Math.max(4, nameOf(id).length)} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
                onBlur={(e) => { if (Date.now() - namingAt.current < 900) { const el = e.target; setTimeout(() => el.focus(), 0); return; } const v = e.target.value.trim(); if (v !== nameOf(id)) log('panel.name', { id, name: v === LABELS[id] ? '' : v }); setNaming(null); }}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { namingAt.current = 0; (e.target as HTMLInputElement).blur(); } if (e.key === 'Escape') { namingAt.current = 0; setNaming(null); } }} />
            : <span>{nameOf(id)}</span>}
        </button>
      ); })}
      </div>
      {!phone && (
        <button data-testid="max-panels" className="max-panels" aria-label={`Panels shown at once: ${max}. Press to change`} title={`At most ${max} panel${max === 1 ? '' : 's'} at once. Opening another puts away the one you opened first. Press to change`}
          onClick={() => setMax(max >= 4 ? 1 : max + 1)}><Columns3 size={15} strokeWidth={1.5} /><b>{max}</b></button>
      )}
      <span className="spacer" />
      {install && (
        <button data-testid="btn-install" className="side" onClick={() => { try { install.request(); } catch {} }}>
          <Download size={14} strokeWidth={1.5} style={{ verticalAlign: '-2px', marginRight: 6 }} />Install as app
        </button>
      )}
      <button
        data-testid="btn-theme"
        className="icon"
        aria-label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
        title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
        onClick={toggleTheme}
      >
        {theme === 'dark' ? <Sun size={16} strokeWidth={1.5} /> : <Moon size={16} strokeWidth={1.5} />}
      </button>
    </div>
  );

  if (phone) {
    return (
      <div ref={shellRef} className="shell phone">
        <UsageNotice />
        <div className="shell-body">
          {(Object.keys(LABELS) as PanelId[]).map((id) => (
            <div key={id} className="shell-pane" data-testid={`pane-${id}`} hidden={phoneTab !== id}>
              {panels[id]}
            </div>
          ))}
        </div>
        {bar}
        {phoneTab !== 'chat' && talk}
      </div>
    );
  }

  return (
    <div ref={shellRef} className="shell">
      {bar}
      <UsageNotice />
      <Group className="shell-body" orientation="horizontal" key={order.join()} groupRef={groupRef}>
        {shown.flatMap((id, i) => {
          const els = [
            <Panel
              key={id}
              id={id}
              minSize={MIN_PX}
              collapsible
              collapsedSize={0}
              defaultSize={String(shown.length === 2 && shown.includes('chat') ? (id === 'chat' ? 100 / 3 : 200 / 3) : 100 / shown.length)}
              onResize={(size) => {
                if (size.inPixels < 2) setOpen((o) => ({ ...o, [id]: false }));
              }}
            >
              <div className="shell-pane" data-testid={`pane-${id}`} onPointerDownCapture={() => setFocus(id)}>
                {shown.length > 1 && <button className="pane-x" data-testid={`pane-x-${id}`} aria-label={`Put the ${LABELS[id]} panel away`} title="Put this panel away" onClick={() => toggle(id)}><X size={13} strokeWidth={2} /></button>}
                {panels[id]}
              </div>
            </Panel>,
          ];
          if (i < shown.length - 1)
            els.push(<Separator key={`sep-${id}`} className="shell-sep" data-testid={`sep-${i}`} />);
          return els;
        })}
      </Group>
      {/* with the chat closed, the voice button stays on screen */}
      {!(phone ? phoneTab === 'chat' : open.chat) && talk}
    </div>
  );
}
