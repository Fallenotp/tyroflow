import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readOwn, writeOwn } from './own-files.mjs';

const formats = {
  audio: {
    label: 'Audio overview', file: 'm4a', options: ['--format', 'brief', '--length', 'short'], seconds: 1200,
    preset: 'The listener is a complete beginner who is planning their own app, {PLAN}, and has never written code. Explain only one idea: {CONCEPT}. Start with why it matters for their app: {WHY}. Use everyday words and one simple real-life comparison. Define any technical word the moment you use it. Skip history, edge cases and other topics. End by saying the idea again in one sentence, and one question the listener should now be able to answer.',
  },
  podcast: { label: 'Two-person podcast' },
  video: {
    label: 'Video overview', file: 'mp4', options: ['--format', 'brief'], seconds: 1800,
    preset: 'Make a short explainer for a complete beginner with no coding background who is planning {PLAN}. Cover only {CONCEPT}. First show why it matters for their app: {WHY}. Then walk through it in three simple steps with one picture per step. Use plain words, large text, no code. End with a one-sentence summary.',
  },
  'cinematic-video': { label: 'Cinematic video' },
  infographic: {
    label: 'Infographic', file: 'png', options: ['--orientation', 'portrait', '--detail', 'concise'],
    preset: 'One page for a complete beginner. Title: what {CONCEPT} is, in under 8 words. Show why it matters for {PLAN}: {WHY}. Break it into 3 key points with one icon each. Use one everyday comparison. Large, legible text. No code, no jargon.',
  },
  'mind-map': { label: 'Mind map', file: 'json' },
  'slide-deck': {
    label: 'Slide deck', file: 'pdf', options: ['--format', 'presenter', '--length', 'short'], seconds: 900,
    preset: 'About 5 slides for a complete beginner planning {PLAN}. One idea per slide. Slide 1: why {CONCEPT} matters for their app. Slides 2 to 4: what it is, using a simple everyday comparison. Slide 5: a one-sentence summary and one question to check understanding. Plain words, large text, no code.',
  },
  quiz: {
    label: 'Quiz', file: 'md', options: ['--quantity', 'fewer', '--difficulty', 'easy'],
    preset: 'Write questions for a complete beginner about {CONCEPT} only, as it applies to {PLAN}. Test understanding of why and when to use it, not definitions or vocabulary. Explain each right answer in one plain sentence.',
  },
  flashcards: {
    label: 'Flashcards', file: 'md', options: ['--quantity', 'fewer', '--difficulty', 'easy'],
    preset: 'Make cards about {CONCEPT} only, for a complete beginner. Front: a plain question about their app. Back: an answer under 20 words in everyday language.',
  },
  report: {
    label: 'Report', file: 'md', options: ['--format', 'custom'],
    preset: 'Write a one-page explainer of {CONCEPT} for a complete beginner planning {PLAN}. Start with why it matters: {WHY}. Use short sentences, one real-life comparison, and define every technical word. End with three things they should now be able to decide.',
  },
};

const artifactId = /^[a-z0-9_-]{1,80}$/i;
const fileTypes = { json: 'application/json', m4a: 'audio/mp4', mp4: 'video/mp4', pdf: 'application/pdf', png: 'image/png' };
export const explainerType = (name) => {
  const match = /^[a-f0-9-]{36}\.(json|m4a|mp4|pdf|png)$/.exec(name);
  return match && fileTypes[match[1]];
};

const failed = (error) => ({ ok: false, error });
const GENERATION_ERROR = 'Your notebook could not make this. Check that it is signed in and has sources about the topic.';

export async function explainInNotebook({ concept, format, planName, id, data, run }) {
  if (typeof concept !== 'string' || !concept.trim() || concept.length > 180 || typeof format !== 'string' || !Object.hasOwn(formats, format)) {
    return failed('Choose a topic and a format your notebook can make.');
  }
  if (!id) return failed('No notebook is set up for this plan.');
  const call = async (args, ms) => {
    const result = await run(args, ms);
    if (result.code !== 0) return null;
    try { return JSON.parse(result.out); } catch { return null; }
  };
  const command = format === 'podcast' ? 'audio' : format === 'cinematic-video' ? 'video' : format;
  const spec = formats[command];
  const title = `Notebook ${formats[format].label.toLowerCase()} on ${concept.trim()}`;
  const notebook = ['-n', id];
  const generate = ['generate', command, ...notebook, '--json'];
  if (format === 'mind-map') {
    const listed = await call(['source', 'list', ...notebook, '--status', 'ready', '--json'], 45000);
    if (!Array.isArray(listed?.sources)) return failed(GENERATION_ERROR);
    const topic = concept.trim().toLowerCase();
    const sources = listed.sources.filter((s) => s && artifactId.test(s.id || '') &&
      typeof s.title === 'string' && s.title.toLowerCase().includes(topic));
    if (!sources.length) return failed('Your notebook has no ready source with that topic in its title.');
    const made = await call([...generate, ...sources.flatMap((s) => ['--source', s.id])], 330000);
    if (!made?.mind_map) return failed(GENERATION_ERROR);
    const name = `${randomUUID()}.json`;
    await writeOwn(data, join(data, 'explainers', name), JSON.stringify(made.mind_map, null, 2));
    return { ok: true, text: title, file: name };
  }
  const plan = typeof planName === 'string' && planName.trim() ? planName.trim().slice(0, 160) : 'your plan';
  const fields = { PLAN: plan, CONCEPT: concept.trim(), WHY: `understanding ${concept.trim()} helps you decide how to use it in ${plan}` };
  const preset = spec.preset.replace(/\{(PLAN|CONCEPT|WHY)\}/g, (_match, key) => fields[key]);
  const options = format === 'podcast' ? ['--format', 'deep-dive', '--length', 'short'] :
    format === 'cinematic-video' ? ['--format', 'cinematic'] : spec.options;
  const seconds = format === 'cinematic-video' ? 3600 : spec.seconds || 300;
  const task = await call([...generate, ...options, '--wait', '--timeout', String(seconds), '--interval', '5', '--', preset], (seconds + 30) * 1000);
  if (task?.status !== 'completed' || typeof task.task_id !== 'string' || !artifactId.test(task.task_id)) return failed(GENERATION_ERROR);

  const temp = await mkdtemp(join(data, 'notebook-'));
  try {
    const file = join(temp, `result.${spec.file}`);
    const asMarkdown = format === 'quiz' || format === 'flashcards' ? ['--format', 'markdown'] : [];
    const download = format === 'podcast' ? 'audio' : format;
    const downloaded = await run(['download', download, ...notebook, '--artifact', task.task_id, ...asMarkdown, file], 180000);
    if (downloaded.code !== 0) return failed('Your notebook made this, but Tyroflow could not open it.');
    const size = (await stat(file)).size;
    if (!size || size > 128 * 1024 * 1024) return failed('Your notebook made this, but Tyroflow could not open it.');
    if (spec.file === 'md') {
      const content = (await readOwn(temp, file, { limit: 60000 })).trim();
      return content ? { ok: true, text: `${title}\n\n${content}` } : failed(GENERATION_ERROR);
    }
    const name = `${randomUUID()}.${spec.file}`;
    await writeOwn(data, join(data, 'explainers', name), await readOwn(temp, file, { encoding: null }));
    return { ok: true, text: title, file: name };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
