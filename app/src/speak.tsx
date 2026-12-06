// One small speaker button. Reads the text aloud using the device's own built-in voice.
// This is the stand-in slot for the voice piece (Telecorvus) when it is ready.
import { useEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';
import { cap } from './claude-runtime';

export function Speak({ text, label }: { text: string; label: string }) {
  const [on, setOn] = useState(false);
  const stopped = useRef(false);
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch {} }, []);
  const toggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const t = await cap('tts');
    if (t) {
      if (on) { stopped.current = true; try { t.stop(); } catch {} setOn(false); return; }
      setOn(true);
      // long write-ups are read in pieces, sentence by sentence, so nothing is cut off
      const parts: string[] = []; let cur = '';
      for (const s of text.split(/(?<=[.!?])\s+/)) { if ((cur + ' ' + s).length > 1700) { if (cur) parts.push(cur); cur = s.slice(0, 1700); } else cur = cur ? `${cur} ${s}` : s; }
      if (cur) parts.push(cur);
      stopped.current = false;
      try { for (const part of parts) { if (stopped.current) break; await t.speak(part); } } catch {}
      setOn(false);
      return;
    }
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (on) { synth.cancel(); setOn(false); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.onend = () => setOn(false); u.onerror = () => setOn(false);
    synth.speak(u); setOn(true);
  };
  return (
    <button className="speak" data-testid="speak" aria-label={on ? `Stop reading ${label}` : `Listen to ${label}`} title={on ? 'Stop' : 'Listen'} aria-pressed={on} onMouseDown={(e) => e.stopPropagation()} onClick={toggle}>
      {on ? <Square size={14} strokeWidth={1.5} /> : <Volume2 size={16} strokeWidth={1.5} />}
    </button>
  );
}
