// The words on a line, and the handoff card that opens when you step into it.
import { ownTouch, useZoom } from './box';
import { createPortal } from 'react-dom';
import { useClientContext } from '@flowgram.ai/free-layout-editor';
import type { LineRenderProps } from '@flowgram.ai/free-lines-plugin';
import { X, Trash2, Sparkles, Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import { BUILT_IN, DEFAULT_FIELDS, type Field, newId } from './record';
import { Settings2, Plus, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { Speak } from './speak';
import { log, useRecord } from './record';
import { lineWait } from './buildup';
import { useOpen, setOpen, isPhone, showPanel, askChat, useKeepInView, useSurface , askAI } from './live';

const quiet = { onMouseDown: (e: any) => e.stopPropagation(), onKeyDown: (e: any) => e.stopPropagation() };
export function LineLabel({ line }: LineRenderProps) {
  const d = line.lineData;
  const rec = useRecord();
  const zoom = useZoom();
  const openId = useOpen();
  const surface = useSurface();
  const cctx = useClientContext();
  const hold = useRef<any>(null);
  const [setup, setSetup] = useState(false);
  const [wait] = useState(() => lineWait());   // while the plan is being drawn, a line's words arrive with the line
  const fields: Field[] = rec.fields?.length ? rec.fields : DEFAULT_FIELDS;
  const shown = fields.filter((f) => !f.off && !f.gone);
  const has = (id: string) => shown.some((f) => f.id === id);
  const setFields = (next: Field[]) => log('fields.set', { fields: next });
  useKeepInView(!!d?.id && (openId === `line:${d.id}` || openId === `lineedit:${d.id}`), `${openId === `lineedit:${d?.id}` ? 'linedrop' : 'lineread'}-${d?.id}`, (dy) => cctx.playground.config.updateConfig({ scrollY: cctx.playground.config.config.scrollY + dy }));
  let center: any = null;
  try { center = line.center; } catch { center = null; }
  if (!d?.id || !center || (line as any).isDrawing) return null;
  const words = rec.words[d.id] ?? d.label ?? '';
  const c = rec.contracts[d.id] ?? {};
  const open = openId === `line:${d.id}`;
  const editing = openId === `lineedit:${d.id}`;
  const phone = isPhone();
  const sheet = (el: any) => (phone ? createPortal(el, document.body) : el);
  const remove = () => { const op = { op: 'remove_line', id: d.id }; setOpen(null); setTimeout(() => { log('chart.op', { op }); log('point', { id: null }); }, 0); };
  const from = (line.from as any)?.getExtInfo?.()?.label, to = (line.to as any)?.getExtInfo?.()?.label;
  const fromName = rec.edits[(line.from as any)?.id]?.name ?? (line.from as any)?.toJSON?.()?.data?.label ?? from ?? 'the step before';
  const toName = rec.edits[(line.to as any)?.id]?.name ?? (line.to as any)?.toJSON?.()?.data?.label ?? to ?? 'the next step';
  const pointed = rec.pointer?.kind === 'line' && rec.pointer.id === d.id;
  const spoken = `Handoff from ${fromName} to ${toName}. What is passed along: ${words || 'not written yet'}. ` +
    (c.goal ? `Goal: ${c.goal}. ` : '') + (c.grade ? `Good enough when: ${c.grade}. ` : 'Nothing says yet how to tell it is good enough. ') + (c.onFail ? `If it is not good enough: ${c.onFail}.` : '');
  const fromId = (line.from as any)?.id, toId = (line.to as any)?.id;
  const CHOICES = [`Go back to \"${fromName}\" and do it again`, 'Try again, up to 3 times, then ask me', 'Stop and ask me', 'Carry on, but write the problem down'];
  const setFail = (v: string) => {
    if (v !== (c.onFail ?? '')) log('contract.set', { line: d.id, field: 'onFail', value: v });
    // choosing "go back" also draws the red line back on the chart
    if (v === CHOICES[0] && fromId && toId && d.role !== 'error') { const op = { op: 'add_line', id: `${d.id}_back`, from: toId, to: fromId, words: 'not good enough', fails: true }; log('chart.op', { op }); }
  };
  const steps = (surface.nodes || []).map((n: any) => ({ id: n.id, name: rec.edits[n.id]?.name ?? n.data?.label }));
  // moving a line: take it off and put it back between the new pair, keeping its words and its handoff
  const move = (from: string, to: string) => {
    if (!from || !to || from === to || (from === fromId && to === toId)) return;
    setOpen(null);
    setTimeout(() => { const off = { op: 'remove_line', id: d.id }; log('chart.op', { op: off }); const on = { op: 'add_line', id: d.id, from, to, words, fails: d.role === 'error' }; log('chart.op', { op: on }); }, 0);
  };
  const KINDS: [string, string, string][] = [['main', 'Normal: work goes on to the next step', ''], ['error', 'Red: goes back if it fails', 'goes back if it fails'], ['branch', 'Amber: only happens sometimes', 'only sometimes'], ['async', 'Blue: happens in the background', 'in the background'], ['return', 'Green: sends an answer back', 'sends an answer back']];
  const setKind = (role: string) => { if (role === (d.role || 'main')) return; const op = { op: 'line_kind', id: d.id, role }; log('chart.op', { op }); };
  const pointAt = () => log('point', { kind: 'line', id: d.id, label: `${fromName} to ${toName}` });
  const edit = () => { setOpen(`lineedit:${d.id}`); pointAt(); };
  const aiFill = () => { log('point', { kind: 'line', id: d.id, label: `${fromName} to ${toName}` }); setOpen(null); askAI('Fill in this handoff for me: what it is for, how to tell it is good enough, and what should happen if it is not. Then tell me in one or two sentences what you put.'); };
  return (
    <div className={`line-anchor${wait != null ? ' enter-line' : ''}`} style={{ transform: `translate(-50%, -50%) translate(${center.labelX}px, ${center.labelY}px)`, ...(wait != null ? { ['--enter-wait' as any]: `${wait}ms` } : {}) }}>
      <button
        className={`line-label role-${d.role}${pointed ? ' pointed' : ''}${c.grade ? ' graded' : ''}`} data-testid={`line-${d.id}`} aria-expanded={open}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); if (hold.current === 'done') { hold.current = null; return; } if (editing) return; setOpen(open ? null : `line:${d.id}`); pointAt(); }}
        onDoubleClick={(e) => { e.stopPropagation(); edit(); }}
        onTouchStart={(e) => {
          if (e.touches.length > 1) return;
          hold.current = setTimeout(() => { hold.current = 'done'; over(); edit(); }, 550);
          // Heard on the window: the chart keeps a pinch to itself, and then the words never learn that the finger moved or was joined by another
          const ends = ['touchstart', 'touchmove', 'touchend', 'touchcancel'], over = () => ends.forEach((n) => window.removeEventListener(n, stop, true));
          const stop = () => { if (hold.current !== 'done') clearTimeout(hold.current); over(); };
          ends.forEach((n) => window.addEventListener(n, stop, true));
        }}
        title="Click to read this handoff. Double-click, or press and hold, to edit it"
      >
        {words || <em className="add-words">add words</em>}{has('grade') && !c.grade && <span className="nograde" data-testid={`nograde-${d.id}`} aria-label="No passing grade yet" title="No passing grade yet" />}
      </button>
      {d.role && d.role !== 'main' && KINDS.find((k) => k[0] === d.role) && <span className={`line-badge kind-${d.role}`} data-testid={`badge-${d.id}`}>{KINDS.find((k) => k[0] === d.role)![2]}</span>}
      {open && sheet(
        <div className={`drop line-drop read${phone ? ' sheet' : ''}`} style={phone ? undefined : { transform: `translateX(-50%) scale(${1 / (zoom || 1)})` }} data-testid={`lineread-${d.id}`} ref={ownTouch} {...quiet} onClick={(e) => e.stopPropagation()}>
          <div className="drop-head">
            <span>{fromName} to {toName}</span>
            <span className="drop-tools"><Speak text={spoken} label="this handoff" />
              <button className="speak" data-testid="drop-close" aria-label="Close" onClick={() => setOpen(null)}><X size={16} strokeWidth={1.5} /></button></span>
          </div>
          <p className="lead">"{fromName}" gives "{toName}" <strong>{words || 'something not named yet'}</strong>.</p>
          <dl className="facts" data-testid={`facts-${d.id}`}>
            {shown.map((f) => { const v = c[f.id]; const lab = f.id === 'grade' ? 'Good enough when' : f.id === 'onFail' ? 'If it is not' : f.label; return [<dt key={`t${f.id}`}>{lab}</dt>, <dd key={`d${f.id}`} className={v ? '' : 'none'}>{v || (f.id === 'onFail' ? 'Not decided yet' : 'Not written yet')}</dd>]; })}
          </dl>
          <div className="card-foot">
            <button data-testid={`ai-fill-${d.id}`} onClick={aiFill}><Sparkles size={14} strokeWidth={1.5} />Ask the AI to fill it in</button>
            <button data-testid={`to-editline-${d.id}`} onClick={edit}><Pencil size={14} strokeWidth={1.5} />Edit</button>
          </div>
        </div>
      )}
      {editing && sheet(
        <div className={`drop line-drop edit${phone ? ' sheet' : ''}`} style={phone ? undefined : { transform: `translateX(-50%) scale(${1 / (zoom || 1)})` }} data-testid={`linedrop-${d.id}`} ref={ownTouch} {...quiet} onClick={(e) => e.stopPropagation()}>
          <div className="drop-head">
            <span>Edit this handoff</span>
            <span className="drop-tools"><Speak text={spoken} label="this handoff" />
              <button className="speak" aria-label="Close" onClick={() => setOpen(null)}><X size={16} strokeWidth={1.5} /></button></span>
          </div>
          <p className="dim">This is what "{fromName}" gives to "{toName}". What you write here goes into the written plan, and whoever runs the plan has to meet it before moving on.</p>
          <label><span>What is passed along</span>
            <input data-testid={`words-${d.id}`} defaultValue={words} placeholder="for example: a list of questions"
              onBlur={(e) => { const v = e.target.value.trim(); if (v !== words) log('line.edit', { line: d.id, label: v }); }}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></label>
          {shown.filter((f) => f.id !== 'onFail').map((f) => (
            <label key={f.id}><span>{f.label}</span>
              <input data-testid={`contract-${f.id}-${d.id}`} defaultValue={c[f.id] ?? ''} placeholder={f.hint || ''}
                onBlur={(e) => { const v = e.target.value.trim(); if (v !== (c[f.id] ?? '')) log('contract.set', { line: d.id, field: f.id, value: v }); }}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
            </label>
          ))}
          {has('onFail') && (<>
          <label><span>{fields.find((f) => f.id === 'onFail')?.label}</span>
            <select data-testid={`fail-${d.id}`} value={CHOICES.includes(c.onFail ?? '') ? c.onFail : c.onFail ? '__own' : ''} onChange={(e) => { if (e.target.value !== '__own') setFail(e.target.value); }}>
              <option value="">Not decided yet</option>
              {CHOICES.map((x) => <option key={x} value={x}>{x}</option>)}
              {c.onFail && !CHOICES.includes(c.onFail) && <option value="__own">{c.onFail}</option>}
            </select></label>
          <label><span>Or say it in your own words</span>
            <input data-testid={`contract-onFail-${d.id}`} key={c.onFail ?? ''} defaultValue={CHOICES.includes(c.onFail ?? '') ? '' : c.onFail ?? ''} placeholder="for example: ask me before trying again"
              onBlur={(e) => { const v = e.target.value.trim(); if (v) setFail(v); }}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></label>
          </>)}
          <button className="quiet-row" data-testid="fields-edit" aria-expanded={setup} onClick={() => setSetup((s) => !s)}><Settings2 size={14} strokeWidth={1.5} />{setup ? 'Done changing the questions' : 'Change the questions on every handoff'}</button>
          {setup && (
            <div className="fields-setup" data-testid="fields-setup">
              <p className="dim">These questions appear on every handoff in all your plans. Answers already written are kept if you hide or remove a question.</p>
              {fields.filter((f) => !f.gone).map((f) => (
                <div className={`field-row${f.off ? ' off' : ''}`} key={f.id} data-testid={`field-${f.id}`}>
                  <input aria-label="The question" defaultValue={f.label} data-testid={`field-label-${f.id}`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== f.label) setFields(fields.map((x) => (x.id === f.id ? { ...x, label: v } : x))); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
                  <input aria-label="An example answer, shown as a hint" placeholder="an example answer (optional)" defaultValue={(f.hint || '').replace(/^for example: /, '')} data-testid={`field-hint-${f.id}`} onBlur={(e) => { const v = e.target.value.trim(); const h = v ? `for example: ${v}` : ''; if (h !== (f.hint || '')) setFields(fields.map((x) => (x.id === f.id ? { ...x, hint: h } : x))); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
                  {BUILT_IN.includes(f.id)
                    ? <button aria-label={f.off ? `Show "${f.label}" again` : `Hide "${f.label}"`} title={f.off ? 'Show again' : 'Hide'} data-testid={`field-toggle-${f.id}`} onClick={() => setFields(fields.map((x) => (x.id === f.id ? { ...x, off: !x.off } : x)))}>{f.off ? <EyeOff size={14} strokeWidth={1.5} /> : <Eye size={14} strokeWidth={1.5} />}</button>
                    : <button aria-label={`Remove "${f.label}"`} title="Remove" data-testid={`field-remove-${f.id}`} onClick={() => setFields(fields.map((x) => (x.id === f.id ? { ...x, gone: true } : x)))}><X size={14} strokeWidth={1.5} /></button>}
                </div>
              ))}
              {fields.some((f) => f.gone) && (
                <div className="fields-gone" data-testid="fields-gone"><span className="dim">Removed:</span>
                  {fields.filter((f) => f.gone).map((f) => <button key={f.id} data-testid={`field-restore-${f.id}`} title="Bring this question back, with the answers it had" onClick={() => setFields(fields.map((x) => (x.id === f.id ? { ...x, gone: false } : x)))}><RotateCcw size={12} strokeWidth={1.75} />{f.label}</button>)}
                </div>
              )}
              <form onSubmit={(e) => { e.preventDefault(); const inp = e.currentTarget.elements.namedItem('q') as HTMLInputElement; const v = inp.value.trim(); if (!v) return; setFields([...fields, { id: newId('q'), label: v }]); inp.value = ''; }}>
                <input name="q" data-testid="field-new" placeholder="Add your own question, then Enter" aria-label="Add your own question" onKeyDown={(e) => e.stopPropagation()} />
                <button type="submit" aria-label="Add the question" data-testid="field-add"><Plus size={14} strokeWidth={2} /></button>
              </form>
            </div>
          )}
          <label><span>Kind of line (its colour)</span>
            <select data-testid={`kind-${d.id}`} value={d.role || 'main'} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k[0]} value={k[0]}>{k[1]}</option>)}</select></label>
          <div className="pair">
            <label><span>Goes from</span><select data-testid={`from-${d.id}`} value={fromId} onChange={(e) => move(e.target.value, toId)}>{steps.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label><span>Goes to</span><select data-testid={`to-${d.id}`} value={toId} onChange={(e) => move(fromId, e.target.value)}>{steps.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          </div>
          <button className="danger-row" data-testid={`removeline-${d.id}`} onClick={remove}><Trash2 size={14} strokeWidth={1.5} />Remove this line</button>
        </div>
      )}
    </div>
  );
}
