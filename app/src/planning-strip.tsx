// Planning progress: a thin rail down the far left of the screen that fills from the bottom up, one marker per planning
// step this plan goes through. It only shows where you are (point at a marker or tap it for the step's name): the AI
// leads the way through the steps. Suggested extra checks show as cards at the top of the chart.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { log, useRecord, topOf, planningOf } from './record';
import { CHECKS, KIT_PATH, pathSteps, shortOptions, stepAt, type ShortChoices, type Step } from './planning';
import { expertBusy, onExpertBusy } from './live';
import { REVIEWS } from './reviewer.js';

function ShortPathOffer({ steps, plan, kit }: { steps: Step[]; plan: string; kit: boolean }) {
  const [choices, setChoices] = useState<ShortChoices>({});
  const save = (all?: 'keep' | 'skip') => log('planning.short.answer', {
    plan, choices: Object.fromEntries(steps.map(({ n }) => [n, all ?? choices[n] ?? 'keep'])),
  });
  return (
    <div className="offer short-path" data-testid="short-path-offer" role="group" aria-label="Short path for this plan">
      <p><b>This looks like a small plan.</b> Which of these steps would you like to skip?</p>
      {steps.map((s) => (
        <fieldset key={s.n}>
          <legend>{s.n === 11 ? 'Design check (a second opinion)' : s.name}</legend>
          <p>{s.what}{kit && KIT_PATH.filter((k) => k.at === s.n).map((k) => ` This includes “${k.name}”.`).join('')}</p>
          {(['keep', 'skip'] as const).map((choice) => (
            <label key={choice}><input type="radio" name={`short-${s.n}`} data-testid={`short-${choice}-${s.n}`}
              checked={(choices[s.n] ?? 'keep') === choice} onChange={() => setChoices({ ...choices, [s.n]: choice })} />
              {choice === 'keep' ? 'Keep' : 'Skip'}
            </label>
          ))}
        </fieldset>
      ))}
      <span>
        <button type="button" data-testid="short-keep-all" onClick={() => save('keep')}>Keep all</button>
        <button type="button" data-testid="short-skip-all" onClick={() => save('skip')}>Skip all</button>
        <button type="button" data-testid="short-apply" className="yes" onClick={() => save()}>Save choices</button>
      </span>
    </div>
  );
}

export function PlanningStrip() {
  const rec = useRecord(); const top = topOf(rec), p = planningOf(rec);
  const [shown, setShown] = useState<number | null>(null);
  const off = !!rec.switches.no_path;
  const [, tick] = useState(0); useEffect(() => onExpertBusy(() => tick((n) => n + 1)), []);
  const working = expertBusy();
  useEffect(() => { if (shown == null) return; const t = setTimeout(() => setShown(null), 3500); return () => clearTimeout(t); }, [shown]);
  useEffect(() => { document.body.classList.toggle('has-rail', !off); return () => document.body.classList.remove('has-rail'); }, [off]);
  if (off) return null;
  const steps = pathSteps(p, rec.switches); const at = Math.max(0, steps.findIndex((s) => s.n >= p.step)), last = Math.max(1, steps.length - 1);
  const options = p.short?.state === 'offered' ? shortOptions(p, rec.switches) : [];
  const asked = CHECKS.filter((c) => p.offered[c.id] === 'asked');
  const answer = (id: string, yes: boolean) => { log('planning.answer', { plan: top, id, yes }); if (yes) log('planning.switch', { id, on: true }); };
  const tipAt = shown != null ? steps.findIndex((s) => s.n === shown) : -1;
  return (
    <>
      {createPortal(
        <div className="prail" data-testid="pbar" role="progressbar" aria-orientation="vertical" aria-label="Planning progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1} aria-valuetext={`Step ${at + 1} of ${steps.length}: ${stepAt(p.step).name}`}>
          <span className="prail-fill" style={{ height: `${(at / last) * 100}%` }} />
          {steps.map((s, i) => (
            <button key={s.n} type="button" className={`prail-dot${i < at ? ' done' : i === at ? ' now' : ''}`} style={{ bottom: `${(i / last) * 100}%` }} data-testid={`pdot-${s.n}`}
              aria-label={`${s.name}${i === at ? ' (you are here)' : i < at ? ' (done)' : ''}`} aria-current={i === at ? 'step' : undefined}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setShown(s.n); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setShown(null); }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setShown(s.n); }} onClick={() => setShown(s.n)} />
          ))}
          {tipAt >= 0 && <div className="prail-tip" data-testid="pbar-tip" role="status" style={{ bottom: `${(tipAt / last) * 100}%` }}><b>{steps[tipAt].name}</b>{tipAt === at ? <span> · you are here</span> : tipAt < at ? <span> · done</span> : null}</div>}
        </div>, document.body)}
      {(options.length > 0 || asked.length > 0 || working) && (
        <div className="pstrip" data-testid="pstrip" onPointerDown={(e) => e.stopPropagation()}>
          {options.length > 0 && <ShortPathOffer key={top} plan={top} steps={options} kit={!rec.switches.no_kit} />}
          {working && <div className="expert-note" data-testid="expert-note" role="status">
            {Object.values(REVIEWS).some((review) => review.name === working)
              ? <b>Checking the plan…</b>
              : <><b>An expert is looking into "{working}".</b> Carry on. The findings will land on your scratch pad.</>}
          </div>}
          {asked.map((c) => (
            <div key={c.id} className="offer" data-testid={`offer-${c.id}`} role="group" aria-label={`Suggested extra check: ${c.name}`}>
              <p><b>Your AI suggests an extra check: {c.name}.</b> {c.what}</p>
              <span><button data-testid={`offer-yes-${c.id}`} className="yes" onClick={() => answer(c.id, true)}>Yes</button><button data-testid={`offer-no-${c.id}`} onClick={() => answer(c.id, false)}>Not now</button></span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
