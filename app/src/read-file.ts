// Reads a PDF or a text file so its words can go to the AI with a chat message.
// Two ways to read a PDF: Tyroflow's own reader (free, stays on the device, words only), or a converter service
// that turns the PDF into Markdown first (keeps headings and tables, reads scanned pages; the person turns it on in settings).
import { api } from './claude-runtime';

export const DOC_MAX = 20000; // the most characters of one file that go to the AI

const WORDS = 'txt md markdown csv tsv json yaml yml toml ini xml html css js jsx ts tsx py rb go rs java c h cpp sh sql log'.split(' ');
export const ACCEPT = 'image/*,.pdf,' + WORDS.map((x) => '.' + x).join(',');
const ext = (f: File) => f.name.toLowerCase().split('.').pop() || '';
const pdf = (f: File) => f.type === 'application/pdf' || ext(f) === 'pdf';
const words = (f: File) => f.type.startsWith('text/') || f.type === 'application/json' || WORDS.includes(ext(f));

export type Doc = { name: string; text: string; chars: number; cut: boolean; by?: string; note?: string };
export type Converter = { on?: boolean; via?: 'datalab' | 'mistral'; key?: string };
export const CONVERTERS = { datalab: 'Datalab', mistral: 'Mistral OCR' } as const;

// Older Safari and Chrome have iterator helpers without the global name the PDF reader looks for.
function nameIterator() {
  const g = globalThis as any; if (typeof g.Iterator !== 'undefined') return;
  function Iterator() {}
  Iterator.prototype = Object.getPrototypeOf(Object.getPrototypeOf(new Map().values()));
  g.Iterator = Iterator;
}
async function ownReader(f: File) {
  nameIterator();
  const { extractText } = await import('unpdf'); // only fetched when a PDF is attached
  const out = await extractText(new Uint8Array(await f.arrayBuffer()), { mergePages: true });
  return String(out.text || '');
}
const base64 = (f: File) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(',')[1] || ''); r.onerror = () => fail(new Error('read')); r.readAsDataURL(f); });

// Gives back the file's words, cut to DOC_MAX. Throws 'empty' when there are no words (a scan read without a converter), 'kind' for a file it cannot read.
export async function readDoc(f: File, conv: Converter = {}, helper = true): Promise<Doc> {
  let text = '', by: string | undefined, note: string | undefined;
  if (pdf(f)) {
    if (conv.on && conv.key && helper) {
      try {
        const j = await (await api('/api/pdf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.name, data: await base64(f), via: conv.via || 'datalab', key: conv.key }) })).json();
        if (j.ok && j.markdown) { text = String(j.markdown); by = CONVERTERS[conv.via || 'datalab']; }
        else note = `${CONVERTERS[conv.via || 'datalab']} could not convert it (${j.error || 'no answer'}), so Tyroflow read the words itself.`;
      } catch { note = `${CONVERTERS[conv.via || 'datalab']} could not be reached, so Tyroflow read the words itself.`; }
    }
    if (!text) text = await ownReader(f);
  } else if (words(f)) text = await f.text();
  else throw new Error('kind');
  text = text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error('empty');
  return { name: f.name, text: text.slice(0, DOC_MAX), chars: text.length, cut: text.length > DOC_MAX, by, note };
}
// a rough count, to show what an attachment costs before it is sent
export const tokensOf = (chars: number) => { const t = Math.min(chars, DOC_MAX) / 4; return t < 100 ? Math.max(1, Math.round(t)) : Math.round(t / 100) * 100; };
