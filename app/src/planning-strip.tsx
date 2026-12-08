// The five words across the top of the chart: where you are in planning. Press a word to see the steps behind it,
// jump to one, or switch extra checks on. Suggested extra checks show up underneath as a card: Yes, or Not now.
import { useState } from 'react';
import { Check as Tick, X, ChevronRight, Sparkles } from 'lucide-react';
import { log, useRecord, topOf, planningOf } from './record';
import { STAGES, STEPS, CHECKS, stageOf, stepAt, type Stage } from './planning';
import { showPanel, askChat, askGate } from './live';

export function PlanningStrip() {
  const rec = useRecord(); const top = topOf(rec), p = planningOf(rec);
  const [open, setShown] = useState<Stage | null>(null);
  const cur = stageOf(p.step), at = STAGES.findIndex((s) => s.id === cur), now = stepAt(p.step);
  const asked = CHECKS.filter((c) => p.offered[c.id] === 'asked');
  const answer = (id: string, yes: boolean) => { log('planning.answer', { plan: top, id, yes }); if (yes) log('planning.switch', { id, on: true }); };
  const here = open ? STAGES.find((s) => s.id === open)! : null;
  const extra = open ? CHECKS.filter((c) => stageOf(c.at) === open) : [];
  return (
    <div className="pstrip" data-testid="pstrip" onPointerDown={(e) => e.stopPropagation()}>
      <ol aria-label="Where you are in planning">
        {STAGES.map((s, i) => (
          <li key={s.id}>
            {i > 0 && <ChevronRight size={12} strokeWidth={2} className="pstrip-sep" aria-hidden />}
            <button data-testid={`stage-${s.id}`} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined} aria-expanded={open === s.id} title={s.says}
              onClick={() => setShown(open === s.id ? null : s.id)}>{i < at && <Tick size={12} strokeWidth={2.5} />}{s.id}</button>
          </li>
        ))}
      </ol>
      {!open && <p className="pstrip-now" data-testid="pstrip-now">Step {now.n} of 19: {now.name}</p>}
      {here && (
        <div className="pstrip-card" data-testid="stage-card">
          <header><div><strong>{here.id}</strong><span>{here.says}</span></div><button className="speak" aria-label="Close" data-testid="stage-close" onClick={() => setShown(null)}><X size={16} strokeWidth={1.5} /></button></header>
          <ul>
            {STEPS.filter((s) => s.stage === here.id).map((s) => (
              <li key={s.n} className={`${s.n === p.step ? 'now' : s.n < p.step ? 'done' : ''}${p.short && s.light ? ' skipped' : ''}`}>
                <button data-testid={`pstep-${s.n}`} aria-current={s.n === p.step ? 'step' : undefined} title="Go to this step" onClick={() => log('planning.step', { plan: top, step: s.n })}>
                  <i>{s.n < p.step ? <Tick size={12} strokeWidth={2.5} /> : s.n}</i><span><b>{s.name}</b>{s.what}{p.short && s.light ? ' (skipped on the short path)' : ''}</span>
                </button>
              </li>
            ))}
          </ul>
          {extra.length > 0 && <>
            <h4>Extra checks (all off unless you switch them on)</h4>
            {extra.map((c) => (
              <label key={c.id} className="check"><input type="checkbox" data-testid={`check-${c.id}`} checked={!!rec.switches[c.id]} onChange={(e) => log('planning.switch', { id: c.id, on: e.target.checked })} /><span><b>{c.name}.</b> {c.what}</span></label>
            ))}
          </>}
          {here.id === 'Check' && <>
            <label className="check"><input type="checkbox" data-testid="path-short" checked={p.short} onChange={(e) => log('planning.short', { plan: top, short: e.target.checked })} /><span><b>Short path.</b> Skip the optional steps. Right for a small project.</span></label>
            <button className="quiet-row" data-testid="gate-run" onClick={() => askGate()}><Sparkles size={14} strokeWidth={1.5} />Let a small AI decide how deep to go</button>
          </>}
          <button className="pstrip-go" data-testid="stage-talk" onClick={() => { setShown(null); showPanel('chat'); askChat(`Let's work on step ${p.step}: ${now.name}.`); }}>Carry on with "{now.name}"</button>
        </div>
      )}
      {asked.map((c) => (
        <div key={c.id} className="offer" data-testid={`offer-${c.id}`} role="group" aria-label={`Suggested extra check: ${c.name}`}>
          <p><b>Your AI suggests an extra check: {c.name}.</b> {c.what}</p>
          <span><button data-testid={`offer-yes-${c.id}`} className="yes" onClick={() => answer(c.id, true)}>Yes</button><button data-testid={`offer-no-${c.id}`} onClick={() => answer(c.id, false)}>Not now</button></span>
        </div>
      ))}
    </div>
  );
}
