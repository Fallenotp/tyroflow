// A text box that shows up to four lines. Longer text gets "Show more", which opens it to its full height, and
// "Show less" closes it again. It also grows as you type, so nothing you are writing scrolls out of sight.
import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';

const LINES = 4;
export function Grow({ testid, ...rest }: { testid: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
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
