// pstack skills run at set points on the planning path. The AI writes each result as a PAPER block; code here
// checks it, and holds the path (and at step 8 the drawing) until it is there.
import { hearAnswer, type Planning } from './planning';
import { REFRAME } from './skills/reframe';
import { SHARPEN } from './skills/sharpen';
import { PROJECT_TYPES } from './project-types.js';
import { vagueGuide, vagueHolds, takeVagueness, type Part } from './vague';

export type SkillPaper = 'sharpened' | 'reframed';
type Papers = Record<string, string>; type On = Record<string, boolean>;
const HEADS = ['A top professional would also', 'Raw material', 'Methods and tools', 'What would show it is right', 'Rewritten request'];
// "## Heading" -> the words under it
const parts = (text: string) => new Map(String(text).split(/^## +/m).slice(1).map((s) => { const [head, ...rest] = s.split('\n'); return [head.trim(), rest.join('\n').trim()] as const; }));

export function takePaper(name: string, body: string): { ok: boolean; text: string; missing: string[] } {
  const text = String(body).trim(), got = parts(text);
  if (name === 'project_type') { const ok = /^[^\n]{1,60}$/.test(text); return { ok, text, missing: ok ? [] : ['one short line'] }; }
  let missing = HEADS.filter((h) => !got.get(h));
  if (name === 'reframed') {
    const items = (head: string) => (got.get(head) || '').split('\n').filter((l) => /^\s*([-*]|\d+\.) /.test(l));
    const words = items('Words'), problems = got.get('Problems it could be');
    missing = [
      words.length < 8 || words.length > 12 || words.some((l) => !/https?:\/\//.test(l)) ? '8 to 12 words, each with a link' : '',
      problems !== undefined && (items('Problems it could be').length < 2 || items('Problems it could be').length > 3) ? 'two or three problems' : '',
      got.get('Rewritten description') ? '' : 'Rewritten description',
    ].filter(Boolean);
  }
  return { ok: !missing.length, text, missing };
}
// A sharpen answer that cannot be read is recorded once as "sharpen_unread" and the person is told; that releases the drawing.
export const UNREAD_SHARPEN = 'I could not read the AI\'s sharpened request, so I am going on without it. You can draw now.';
export function takeSharpen(body: string): { name: 'sharpened' | 'sharpen_unread'; text: string; note: string } {
  const got = takePaper('sharpened', body);
  return got.ok ? { name: 'sharpened', text: got.text, note: '' } : { name: 'sharpen_unread', text: 'unread', note: UNREAD_SHARPEN };
}
// ---- reframe and sharpen on the unclear parts only (the walk's first paper decides) ----
// The first accepted vagueness paper is kept as "vague_first". Clear: reframe is skipped. Vague: both skills are told the quoted
// parts. Missing, unread, or no_vague / no_path set: both skills are exactly as they were. Code only reads the AI's verdict here.
type Chat = { who: string; text: string }[];
// the stored paper was accepted once against the request, so each quote is in the paper's own text: that is the "request" to read it against
function firstVerdict(on: On, papers: Papers): { parts: Part[] } | null {
  if (on.no_path || on.no_vague || !papers.vague_first) return null;
  const got = takeVagueness(papers.vague_first, papers.vague_first);
  return got.ok ? { parts: got.parts } : null;
}
const reframeSkipped = (on: On, papers: Papers) => firstVerdict(on, papers)?.parts.length === 0;
// each part's answer: the person's next message after the AI's message that holds the part's question; null when there is none
export function answersTo(parts: readonly Part[], chat: Chat = []): (string | null)[] {
  return parts.map((part) => {
    const asked = chat.findIndex((m) => m.who === 'ai' && String(m.text).includes(part.question));
    const reply = asked < 0 ? undefined : chat.slice(asked + 1).find((m) => m.who === 'you');
    return reply ? String(reply.text).replace(/\s+/g, ' ').trim().slice(0, 300) : null;
  });
}
// the one line added before a skill's text; empty when the skill runs on the whole request
function focusLine(on: On, papers: Papers, chat: Chat | undefined, withAnswers: boolean): string {
  const first = firstVerdict(on, papers); if (!first?.parts.length) return '';
  const answers = withAnswers ? answersTo(first.parts, chat) : [];
  const list = first.parts.map((p, i) => `"${p.quote}"${withAnswers ? ` (${p.missing}; the person answered: ${answers[i] ? `"${answers[i]}"` : 'no answer'})` : ''}`).join('; ');
  return `Work only on these quoted parts of the person's first message, the parts that were unclear: ${list}. Leave the rest of the request as it is.`;
}
// What the person is shown for an accepted reframe paper: one plain line when the run was focused, else the paper as before.
export const REFRAMED_LINE = 'I found the right words for the parts that were unclear. They are saved with your plan.';
export const shownReframe = (on: On, papers: Papers, text: string) => (firstVerdict(on, papers)?.parts.length ? REFRAMED_LINE : text);

const sharpenDue = (on: On, papers: Papers) => !on.no_sharpen && !papers.sharpened && !papers.sharpen_unread;
export function skillDue(p: Planning, on: On, papers: Papers): SkillPaper | null {
  if (on.no_path) return null;
  // while the idea is still being questioned, before the say-it-back at step 3. Ships on; "no_reframe" turns it off.
  if (p.step === 3 && !on.no_reframe && !papers.reframed && !reframeSkipped(on, papers)) return 'reframed';
  if (p.step === 8 && sharpenDue(on, papers)) return 'sharpened';
  return null;
}
export const skillHolds = (p: Planning, on: On, papers: Papers, to: number) => !on.no_path && (
  (p.step <= 3 && to > 3 && !on.no_reframe && !papers.reframed && !reframeSkipped(on, papers)) || (p.step <= 8 && to > 8 && sharpenDue(on, papers)) || vagueHolds(p, on, papers, to));
// a yes to the summary counts only once the reframe is written: the person has to be agreeing to the newer wording
export const sayBack = (p: Planning, on: On, papers: Papers, lastAi: string, said: string) => (skillDue(p, on, papers) === 'reframed' ? null : hearAnswer(p, lastAi, said));
export const drawingHeld = (op: any, due: SkillPaper | null) => due === 'sharpened' && (op?.op === 'add_box' || op?.op === 'add_line');

const block = (name: SkillPaper, heads: string[]) => `Give the result in your reply before any CHART line, exactly like this, on lines of their own:\nPAPER ${name}:\n${heads.map((h) => `## ${h}\n(your words)`).join('\n')}\nEND PAPER`;

export function skillGuide(p: Planning, on: On, papers: Papers, chat?: Chat): string {
  if (on.no_path) return '';
  // the vagueness walk comes first, at steps 1 and 2 (nothing else is due then)
  const vague = vagueGuide(p, on, papers); if (vague) return vague;
  const focus = (skill: 'sharpen' | 'reframe') => { const line = focusLine(on, papers, chat, skill === 'sharpen'); return line ? `\n${line}` : ''; };
  if (skillDue(p, on, papers) === 'sharpened') return `Before you draw or fix anything at this step, run the skill below on what the person is building. Add no new card or connection and do not move on until it is written.${focus('sharpen')}\n\nSkill "sharpen":\n${SHARPEN}\n${block('sharpened', HEADS)}`;
  if (skillDue(p, on, papers) === 'reframed') return `In your first reply at this step, before you sum the idea up and ask "Is that right?", run the skill below on the idea.${focus('reframe')}\n\nSkill "reframe":\n${REFRAME}\nIf the description names one problem, leave out "## Problems it could be". If you cannot open links here, say so plainly and mark each one (not opened).\n${block('reframed', ['Problems it could be', 'Words', 'Rewritten description'])}\nUnder Words put one "- " line for each word, with its link.`;
  if (!on.no_reframe && papers.reframed && p.step >= 3 && p.step <= 7) return `The idea in the expert words:\n${parts(papers.reframed).get('Rewritten description')}`;
  if (!on.no_sharpen && papers.sharpened && p.step >= 8 && p.step <= 15) return `The sharpened request. Draw and plan from it:\n${parts(papers.sharpened).get('Rewritten request')}`;
  return '';
}

// The plan step (from the technical plan at step 8) says what kind of project this is. A pick is only a hint,
// and a plan that already has its project_type keeps it.
export const pickDue = (p: Planning, on: On, papers: Papers) => !on.no_path && p.step >= 8 && !papers.project_type;
export function pickGuide(p: Planning, on: On, papers: Papers, pick: { kind: string | null; why?: string } | null): string {
  if (on.no_path || p.step < 8) return '';
  if (papers.project_type) return `Project type: ${papers.project_type}. Name it in the plan.`;
  const hint = pick?.kind ? `Your template picker suggests "${pick.kind}" (${pick.why}). This is only a hint: decide for yourself, and name the template in the plan if you use it.\n` : '';
  return `${hint}Decide what type of project this is, name it in the plan, and record it before any CHART line, exactly like this, on lines of their own:\nPAPER project_type:\n(one short line)\nEND PAPER`;
}

// The accepted plan ("Ready to run", step 19) starts a real project folder with your tool, once per plan, only when
// the plan names a project type the tool knows. Ships on; "no_start_project" turns it off. The person gets one plain line.
export const startDue = (p: Planning, on: On, papers: Papers) => !on.no_path && !on.no_start_project && p.step === 19 && !p.started && PROJECT_TYPES.includes(papers.project_type);
export const startLine = (r: { started: boolean; folder?: string; why?: string }) => (r.started ? `Your project folder is ready: ${r.folder}` : `The project folder was not started: ${String(r.why || 'no reason was given').replace(/[.\s]+$/, '')}. Your plan is still accepted.`);
