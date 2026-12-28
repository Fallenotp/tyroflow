// Plain code: splits chat text so **word** shows as bold and the star marks go away.
// A pair must close on the same line and hold something; anything else stays as typed.
export function boldParts(text) {
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(/\*\*([^*\n]+)\*\*/g)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length || !parts.length) parts.push({ text: text.slice(last) });
  return parts;
}
