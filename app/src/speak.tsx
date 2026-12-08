// One small speaker button. Reads the text aloud with whichever voice the app has (see voice.ts).
import { useEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';
import { sayAloud, hush, primeAudio } from './voice';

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
