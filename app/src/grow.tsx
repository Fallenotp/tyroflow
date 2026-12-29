// A text box that shows up to four lines. Longer text gets "Show more", which opens it to its full height, and
// "Show less" closes it again. It also grows as you type, so nothing you are writing scrolls out of sight.
import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { after, type Said } from './record';

// What is saved can change while someone is typing. What is typed and not saved yet stays as it is, whatever another device writes;
// only words dictated for this box (said) are added to it.
function useDraft(saved: string, said: Said[] = []) {
  const ref = useRef<HTMLTextAreaElement>(null), base = useRef({ saved, said });
  // Until a box was changed once, React starts it anew each time it draws it, and the cursor jumps to the front
  useLayoutEffect(() => { const el = ref.current; if (el) el.value = saved; }, []);
  useLayoutEffect(() => {
    const el = ref.current, was = base.current; base.current = { saved, said };
    if (!el || el.value === saved) return;
    if (el.value === was.saved) { el.value = saved; return; }
    const more = said.filter((x) => !was.said.some((y) => y.k === x.k)).map((x) => x.text); if (!more.length) return;   // by name: words said on another device can come in before others
    const at = [el.selectionStart, el.selectionEnd] as const; el.value = more.reduce(after, el.value); el.setSelectionRange(...at);
  }, [saved, said.length]);
  return ref;
}
type Box = { said?: Said[] } & TextareaHTMLAttributes<HTMLTextAreaElement>;
export function Draft({ said, ...rest }: Box) { return <textarea {...rest} ref={useDraft(String(rest.defaultValue ?? ''), said)} />; }

const LINES = 4;
export function Grow({ testid, said, ...rest }: { testid: string } & Box) {
  const ref = useDraft(String(rest.defaultValue ?? ''), said);
  const [open, setOpen] = useState(false), [typing, setTyping] = useState(false), [long, setLong] = useState(false);
  const fit = () => {
    const el = ref.current; if (!el) return;
    const cs = getComputedStyle(el), line = parseFloat(cs.lineHeight) || 20;
    const edge = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    el.style.height = 'auto';
    const full = el.scrollHeight + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth), four = Math.ceil(line * LINES + edge);
    setLong(full > four + 2);
    el.style.height = `${open || typing ? Math.max(full, four) : four}px`;
    el.style.overflowY = open || typing ? 'hidden' : 'auto';
  };
  useLayoutEffect(fit);
  return (
    <div className="grow">
      <textarea {...rest} ref={ref} data-testid={testid} rows={LINES}
        onInput={(e) => { fit(); rest.onInput?.(e); }} onFocus={(e) => { setTyping(true); rest.onFocus?.(e); }} onBlur={(e) => { setTyping(false); rest.onBlur?.(e); }} />
      {long && !typing && <button type="button" className="grow-more" data-testid={`${testid}-more`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? 'Show less ▴' : 'Show more ▾'}</button>}
    </div>
  );
}
