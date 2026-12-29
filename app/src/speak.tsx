// One small speaker button. Reads the text aloud with whichever voice the app has (see voice.ts).
import { useEffect, useRef, useState } from 'react';
import { Volume2, Square, Mic } from 'lucide-react';
import { sayAloud, hush, primeAudio } from './voice';
import { useMicrophone } from './mic';

export function Speak({ text, label }: { text: string; label: string }) {
  const [on, setOn] = useState(false);
  const mine = useRef(0);
  useEffect(() => () => { if (mine.current) hush(); }, []);
  const toggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (on) { hush(); setOn(false); return; }
    primeAudio(); const turn = ++mine.current; setOn(true);
    await sayAloud(text);
    if (mine.current === turn) { setOn(false); mine.current = 0; }
  };
  return (
    <button className="speak" data-testid="speak" aria-label={on ? `Stop reading ${label}` : `Listen to ${label}`} title={on ? 'Stop' : 'Listen'} aria-pressed={on} onMouseDown={(e) => e.stopPropagation()} onClick={toggle}>
      {on ? <Square size={14} strokeWidth={1.5} /> : <Volume2 size={16} strokeWidth={1.5} />}
    </button>
  );
}

// A small microphone for a text box: press, say it, press again. What was said is handed to the box.
// It writes to the plan itself. Give it a key for what it writes to, so it never changes its mind about where the words go.
export function Dictate({ onText, label, testid }: { onText: (t: string) => void; label: string; testid: string }) {
  const d = useMicrophone(onText, { lasting: true }); if (!d.ready) return null;
  return (
    <button ref={d.button} type="button" className={`speak mic${d.on ? ' on' : ''}`} data-testid={testid} aria-pressed={d.on} disabled={d.busy} aria-label={d.on ? 'Stop listening' : `Say it instead of typing: ${label}`} title={d.on ? 'Stop listening' : 'Say it instead of typing'} onClick={(e) => { e.stopPropagation(); d.toggle(); }}>
      <Mic size={16} strokeWidth={1.5} />
    </button>
  );
}
