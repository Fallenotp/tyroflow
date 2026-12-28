// The two-faced panel: one tap turns the panel over. Both faces stay mounted, so nothing typed on the front is lost.
// The face turned away is `inert` (no Tab, no screen reader). With reduced motion, Playful motion off or Acts off
// the panel switches at once with no rotation and the back shows a still poster; no picture is started then.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { ARCHIVE_NOTE, type KeptPicture } from './archive';
import { PLAYFUL_CHANGE, playful } from './buildup';
import { keptPictures, logKeptPicture, useRecord } from './record';
import { startStick, type Stick } from './stick';

export const motionIsStill = () => {
  let reduced = false; try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}
  let acts = true; try { acts = localStorage.getItem('tyroflow.acts') !== '0'; } catch {}
  return reduced || !playful() || !acts;
};

const hidden = (away: boolean) => (away ? ({ inert: '' } as any) : {});

export function FlipPanel({ panel, front, caption = 'A small stick-figure picture to keep you company.' }: { panel: string; front: ReactNode; caption?: string }) {
  const { current: plan } = useRecord();
  const [face, setFace] = useState<'front' | 'back'>('front');
  const [turning, setTurning] = useState(false);
  const [still, setStill] = useState(motionIsStill);
  const [playing, setPlaying] = useState(false);
  const [replay, setReplay] = useState<KeptPicture | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const onBack = face === 'back';
  const saved = replay?.plan === plan ? replay : null;
  const pictures = onBack ? keptPictures() : [];
  const flip = () => {
    const s = motionIsStill();
    setStill(s);
    setTurning(!s);
    setReplay(null);
    setFace((f) => (f === 'front' ? 'back' : 'front'));
  };

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      const s = motionIsStill();
      setStill(s);
      if (s) setTurning(false);
    };
    reduced.addEventListener('change', update);
    window.addEventListener(PLAYFUL_CHANGE, update);
    window.addEventListener('storage', update);
    return () => {
      reduced.removeEventListener('change', update);
      window.removeEventListener(PLAYFUL_CHANGE, update);
      window.removeEventListener('storage', update);
    };
  }, []);

  useEffect(() => {
    const text = body.current;
    if (!onBack || turning || still || !text) {
      setPlaying(false);
      return;
    }

    // The stage measures its text box. At rest, that box is no longer foreshortened.
    const seed = saved?.seed ?? Date.now();
    const only = saved ? `${saved.act}:${saved.variant}` : undefined;
    let stage: Stick | null = null;
    const start = () => {
      stage ??= startStick(text, seed, only);
      setPlaying(!!stage);
    };
    const stop = () => {
      stage?.stop();
      stage = null;
    };
    const leavePage = () => {
      stop();
      setPlaying(false);
    };
    start();
    window.addEventListener('pagehide', leavePage);
    window.addEventListener('pageshow', start);
    return () => {
      window.removeEventListener('pagehide', leavePage);
      window.removeEventListener('pageshow', start);
      stop();
    };
  }, [onBack, turning, still, saved]);

  const keep = () => {
    const canvas = body.current?.parentElement?.querySelector('canvas');
    if (!canvas) return;
    const { seed, routine, variant } = canvas.dataset;
    const { width, height } = canvas.getBoundingClientRect();
    logKeptPicture({
      seed: Number(seed), act: routine ?? '', variant: Number(variant),
      window: [Math.round(width), Math.round(height)], panel, plan, when: Date.now(),
    });
  };

  return (
    <div className="flip-panel" data-testid="flip-panel" data-face={face} data-turning={turning ? 'yes' : 'no'} data-still={still ? 'yes' : 'no'}>
      <button className="flip-btn" data-testid="flip-btn" aria-pressed={onBack} aria-label={onBack ? 'Turn the panel back over' : 'Turn the panel over'} title={onBack ? 'Turn back' : 'Turn over'} onClick={flip}><RefreshCw size={13} strokeWidth={2} /></button>
      <div className="flip-scene">
        <div className="flip-turner" onTransitionEnd={(e) => { if (e.target === e.currentTarget) setTurning(false); }}>
          <div className="flip-face flip-front" data-flip-face="front" {...hidden(onBack)}>{front}</div>
          <div className="flip-face flip-back" data-flip-face="back" {...hidden(!onBack)}>
            {still && <div className="flip-poster" data-testid="flip-poster" role="img" aria-label="A still picture of two stick figures"><svg viewBox="0 0 120 70" width="120" height="70" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="38" cy="16" r="7" /><path d="M38 23v22M38 30l-12 9M38 30l12 9M38 45l-9 17M38 45l9 17" /><circle cx="86" cy="22" r="7" /><path d="M86 29v20M86 36l-12 6M86 36l12 -7M86 49l-8 14M86 49l8 14" /></svg></div>}
            {still
              ? <p className="flip-caption" data-testid="flip-caption">{caption}</p>
              : <div className="flip-picture">
                <div className="flip-stage" style={saved ? { width: saved.window[0], height: saved.window[1] } : undefined}>
                  <div className="flip-picture-text" ref={body}>
                    <p className="wait-line flip-caption" data-testid="flip-caption">{caption}</p>
                  </div>
                </div>
              </div>}
            {!still && <button className="plain-row flip-keep" disabled={!playing || turning} onClick={keep}>Keep</button>}
            <details className="flip-archive">
              <summary>Kept pictures</summary>
              <p>{ARCHIVE_NOTE}</p>
              {pictures.length ? <ol>{pictures.map(({ position, recipe }) => (
                <li key={position}>
                  <button className="plain-row" disabled={still || turning} onClick={() => setReplay({ ...recipe })}>Replay {recipe.act}</button>
                </li>
              ))}</ol> : <p>No kept pictures yet.</p>}
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
