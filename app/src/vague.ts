// Reads the AI's "vagueness" paper and says whether its shape is right. The AI decides what is vague; this file only checks
// the form of its answer and that every quote really is in the person's first message. It holds no word list and no pattern
// for vagueness, and it reads the request only to find quotes in it.
export type Part = { quote: string; missing: string; question: string };
export type Taken =
  | { ok: true; verdict: 'clear' | 'vague'; parts: Part[]; next: string; stuck: boolean }
  | { ok: false; reason: string };

const MAX_PARTS = 4;
// "## Heading" -> the words under it (same reading as the other papers)
const sections = (text: string) => new Map(String(text ?? '').split(/^## +/m).slice(1).map((s) => { const [head, ...rest] = s.split('\n'); return [head.trim(), rest.join('\n').trim()] as const; }));
// spaces collapsed, case ignored, curly quotes made straight
const norm = (s: string) => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
const within = (s: string, min: number, max: number) => s.length >= min && s.length <= max;
const fail = (reason: string): Taken => ({ ok: false, reason });

// one part: "quoted words" | what is missing | the question   (a "- " or "1. " in front is fine)
function readPart(line: string, request: string | null): Part | string {
  const m = line.replace(/^\s*(?:[-*]|\d+\.)\s+/, '').match(/^\s*["“]([^|]*?)["”]\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*$/);
  if (!m) return `a part is not in the form "quoted words" | what is missing | question: ${line.slice(0, 60)}`;
  const [, quote, missing, question] = m.map((s) => s.trim());
  if (!within(quote, 3, 120)) return `the quoted words "${quote.slice(0, 40)}" are not 3 to 120 characters`;
  if (request !== null && !norm(request).includes(norm(quote))) return `the words "${quote}" are not in the request`;
  if (!within(missing, 1, 140)) return `what is missing for "${quote}" is not 1 to 140 characters`;
  if (!within(question, 1, 140) || question.split('?').length !== 2 || !question.endsWith('?')) return `the question for "${quote}" is not 1 to 140 characters with one question mark at the end`;
  return { quote, missing, question };
}

// `request` null: a paper already accepted and stored, read again for its parts; its quotes were found in the request then
function read(body: string, request: string | null): Taken {
  const got = sections(body), verdict = norm(got.get('Verdict') ?? ''), partsText = got.get('Parts') ?? '', next = got.get('Next question') ?? '';
  if (verdict !== 'clear' && verdict !== 'vague') return fail('the Verdict heading is missing or is not the one word clear or vague');
  if (!partsText || !next) return fail('the Parts or Next question heading is missing or empty');
  const none = norm(partsText) === 'none';
  if (verdict === 'clear') return none && norm(next) === 'none' ? { ok: true, verdict, parts: [], next: '', stuck: false } : fail('a clear answer must have Parts none and Next question none');
  const lines = none ? [] : partsText.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 1 || lines.length > MAX_PARTS) return fail(`a vague answer needs 1 to ${MAX_PARTS} parts, this has ${lines.length}`);
  const parts: Part[] = [];
  for (const line of lines) { const part = readPart(line, request); if (typeof part === 'string') return fail(part); parts.push(part); }
  if (norm(next) !== norm(parts[0].question)) return fail('the Next question is not the first part\'s question');
  return { ok: true, verdict, parts, next: parts[0].question, stuck: false };
}

// The first answer. Accepted only when it is well formed and every quote is in the person's first message.
export const takeVagueness = (body: string, request: string): Taken => read(body, request);

// A later answer, written after the person replied. `before` is the parts of the paper just before it. Parts may only go away:
// a quote that was not there before is refused. The same quotes again means the walk is stuck.
export function takeRewrite(body: string, request: string, before: readonly Part[]): Taken {
  const got = read(body, request);
  if (!got.ok) return got;
  const was = new Set(before.map((p) => norm(p.quote)));
  const added = got.parts.find((p) => !was.has(norm(p.quote)));
  if (added) return fail(`the words "${added.quote}" were not in the paper before this one`);
  const key = (parts: readonly Part[]) => parts.map((p) => norm(p.quote)).sort().join('\n');
  return { ...got, stuck: got.parts.length > 0 && key(got.parts) === key(before) };
}

// ---- the walk at steps 1 and 2 ----
// The AI writes the paper at step 1; code only holds the path at step 2 while the AI's own list of parts is not empty.
type On = Record<string, boolean>; type Papers = Record<string, string>; type At = { step: number };
// stored by code, not by the AI: vagueness (the latest accepted paper), vague_first (the first, copied once), vague_unread,
// vague_released, vague_stuck (how many unchanged rewrites in a row)
export const UNREAD_VAGUE = 'I could not read the AI\'s check of your request, so I am going on without it.';
const off = (on: On) => !!on.no_path || !!on.no_vague;
const MAX_STUCK = 2;

// the parts still open in the stored paper (none when there is no paper)
const open = (papers: Papers): Part[] => { const got = papers.vagueness ? read(papers.vagueness, null) : null; return got?.ok ? got.parts : []; };
export const vagueWalking = (papers: Papers) => !papers.vague_unread && !papers.vague_released && open(papers).length > 0;
export const vagueDue = (p: At, on: On, papers: Papers) => !off(on) && p.step === 1 && !papers.vagueness && !papers.vague_unread;
export const vagueHolds = (p: At, on: On, papers: Papers, to: number) => !off(on) && p.step <= 2 && to > 2 && vagueWalking(papers);

const block = `PAPER vagueness:\n## Verdict\n(clear or vague)\n## Parts\n(none, or one line for each part that is vague, 1 to ${MAX_PARTS} lines, each: "the exact words from the person's first message" | what is missing | one question)\n## Next question\n(none, or the first part's question, exactly)\nEND PAPER`;

export function vagueGuide(p: At, on: On, papers: Papers): string {
  if (off(on)) return '';
  if (vagueDue(p, on, papers)) return `In your first reply at this step, before you say the idea back, decide for yourself whether the person's first message is clear enough to plan or vague, and write the result exactly like this, before any CHART line, on lines of their own:\n${block}\nA clear message gets Verdict clear, Parts none and Next question none. A vague one gets the words it is vague in, quoted exactly as written, what is missing there, and one plain question for each.`;
  const parts = vagueWalking(papers) && p.step === 2 ? open(papers) : [];
  if (!parts.length) return '';
  return `Some words in the request are still vague. Ask the person one question in this reply and nothing else: ${parts[0].question}\nIf the person's last message already answers it, or says "I don't know" or "skip", that part is closed: write the paper again, without that part, in this reply (same form as below, only the parts that are left), and ask the question that is now first. If no part is left, write the paper with Verdict clear, Parts none and Next question none, and carry on with the interview.\n${block}`;
}

// What the page records for a vagueness paper the AI wrote, and the one line to tell the person. An empty text takes the name away.
export function takeVague(body: string, request: string, papers: Papers): { sets: Record<string, string>; note: string } {
  if (papers.vague_unread || papers.vague_released) return { sets: {}, note: '' };
  const text = String(body ?? '').trim(), first = !papers.vagueness;
  const got = first ? takeVagueness(text, request) : takeRewrite(text, request, open(papers));
  if (!got.ok) return { sets: { vague_unread: 'unread' }, note: UNREAD_VAGUE };
  const sets: Record<string, string> = { vagueness: text };
  if (first) sets.vague_first = text;
  if (!got.parts.length) sets.vague_released = '1';
  else if (!first) {
    const stuck = got.stuck ? (Number(papers.vague_stuck) || 0) + 1 : 0;
    if (stuck || papers.vague_stuck) sets.vague_stuck = stuck ? String(stuck) : '';
    if (stuck >= MAX_STUCK) sets.vague_released = '1';
  }
  return { sets, note: '' };
}
