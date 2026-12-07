// Reading a PDF or a text file in the browser, so its words can go to the AI with a chat message.
// Adapted from next-ai-draw-io (lib/pdf-utils.ts, Apache-2.0, https://github.com/DayuanJiang/next-ai-draw-io).
// Tyroflow sends far less of a file than they do: the cap below keeps one attachment to a few thousand tokens.
export const DOC_MAX = 20000; // characters of a file that go to the AI

const TEXT_EXTENSIONS = ['.txt', '.md', '.markdown', '.json', '.csv', '.xml', '.html', '.css', '.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.h', '.go', '.rs', '.yaml', '.yml', '.toml', '.ini', '.log', '.sh'];
export const ACCEPT = ['image/*', '.pdf', ...TEXT_EXTENSIONS].join(',');

export const isPdf = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
export const isText = (f: File) => { const n = f.name.toLowerCase(); return f.type.startsWith('text/') || f.type === 'application/json' || TEXT_EXTENSIONS.some((x) => n.endsWith(x)); };

// The PDF reader looks for Iterator as it loads; Safari before 18.4 and Chrome before 122 have the thing but not the name.
function ensureIterator() {
  if ('Iterator' in globalThis) return;
  const iterator = () => {};
  iterator.prototype = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  Object.assign(globalThis, { Iterator: iterator });
}

export type Doc = { name: string; text: string; chars: number; cut: boolean };

// Gives back the file's words, cut to DOC_MAX. Throws 'empty' for a file with no words in it (a scanned PDF), 'kind' for a file it cannot read.
export async function readDoc(f: File): Promise<Doc> {
  let text = '';
  if (isPdf(f)) {
    ensureIterator();
    const { extractText } = await import('unpdf'); // loaded only when a PDF is attached
    text = String((await extractText(new Uint8Array(await f.arrayBuffer()), { mergePages: true })).text || '');
  } else if (isText(f)) text = await f.text();
  else throw new Error('kind');
  text = text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error('empty');
  return { name: f.name, text: text.slice(0, DOC_MAX), chars: text.length, cut: text.length > DOC_MAX };
}
// a rough count, for showing the person what an attachment costs
export const tokensOf = (chars: number) => Math.max(1, Math.round(Math.min(chars, DOC_MAX) / 4 / 100) * 100 || Math.round(chars / 4));
