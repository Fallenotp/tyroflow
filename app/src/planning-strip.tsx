// A thin progress bar across the top of the chart: one marker for each planning step this plan goes through, green up to
// where you are. Point at a marker (or tap it) to see that step's name. Suggested extra checks, and a note when an
// expert has been called in, show underneath. The switches for all of this live in Settings, under Planning.
import { useEffect, useState } from 'react';
import { log, useRecord, topOf, planningOf } from './record';
import { CHECKS, pathSteps, stepAt } from './planning';

export function PlanningStrip() {
  const rec = useRecord(); const top = topOf(rec), p = planningOf(rec);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => { if (shown == null) return; const t = setTimeout(() => setShown(null), 4000); return () => clearTimeout(t); }, [shown]);
  if (rec.switches.no_path) return null;
  const steps = pathSteps(p.short, rec.switches); const at = Math.max(0, steps.findIndex((s) => s.n >= p.step));
  const asked = CHECKS.filter((c) => p.offered[c.id] === 'asked');
  const answer = (id: string, yes: boolean) => { log('planning.answer', { plan: top, id, yes }); if (yes) log('planning.switch', { id, on: true }); };
  const expert = rec.switches.expert ? p.expert?.[p.step] : null;
  const tip = shown != null ? stepAt(shown) : null;
  return (
    <div className="pstrip" data-testid="pstrip" onPointerDown={(e) => e.stopPropagation()}>
      <div className="pbar" role="progressbar" aria-label="Planning progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1} aria-valuetext={`Step ${at + 1} of ${steps.length}: ${stepAt(p.step).name}`} data-testid="pbar">
        <span className="pbar-fill" style={{ width: `${steps.length > 1 ? (at / (steps.length - 1)) * 100 : 100}%` }} />
        {steps.map((s, i) => (
          <button key={s.n} type="button" className={`pbar-dot${i < at ? ' done' : i === at ? ' now' : ''}`} style={{ left: `${steps.length > 1 ? (i / (steps.length - 1)) * 100 : 50}%` }} data-testid={`pdot-${s.n}`}
            aria-label={`${s.name}${i === at ? ' (you are here)' : i < at ? ' (done)' : ''}`} aria-current={i === at ? 'step' : undefined}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setShown(s.n); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setShown(null); }} onFocus={() => setShown(s.n)} onClick={() => setShown(s.n)} />
        ))}
      </div>
      {tip && (
        <div className="pbar-tip" data-testid="pbar-tip" role="status">
          <b>{tip.name}</b>{tip.n === p.step ? <span> · you are here</span> : <button type="button" data-testid="pbar-go" onClick={() => { log('planning.step', { plan: top, step: tip.n }); setShown(null); }}>Go here</button>}
        </div>
      )}
      {expert?.yes && <div className="expert-note" data-testid="expert-note" role="status"><b>An expert is being called in for this step.</b> {expert.why}</div>}
      {asked.map((c) => (
        <div key={c.id} className="offer" data-testid={`offer-${c.id}`} role="group" aria-label={`Suggested extra check: ${c.name}`}>
          <p><b>Your AI suggests an extra check: {c.name}.</b> {c.what}</p>
          <span><button data-testid={`offer-yes-${c.id}`} className="yes" onClick={() => answer(c.id, true)}>Yes</button><button data-testid={`offer-no-${c.id}`} onClick={() => answer(c.id, false)}>Not now</button></span>
        </div>
      ))}
    </div>
  );
}
