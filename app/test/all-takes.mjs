// The real 42 routines, read from the stage's own source files, turned into the director's takes.
import { readFileSync } from 'node:fs';
import { takeList } from '../src/muse-story.ts';

const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

const scripted = source('stick.ts').match(/const ROUTINES[^\n]*\{\n\s*(.*),\n([\s\S]*?)\n\};/);
const scriptNames = [
  ...scripted[1].split(',').map((name) => name.trim()),
  ...[...scripted[2].matchAll(/^\s*(\w+)\(w\)/gm)].map((m) => m[1]),
];

const catalog = [...source('stick-acts.ts')
  .matchAll(/^\s*(\w+): act\(\w+, ([\d./ ]+), (\d+), [^\[\n]*(?:\[([\d, ]*)\])?\),$/gm)]
  .map(([, name, seconds, variants, held]) => ({
    name,
    seconds: seconds.split('/').map(Number).reduce((a, b) => a / b),
    variants: Number(variants),
    held: held ? held.split(',').map(Number) : [],
  }));

const words = [...source('word-acts.ts').match(/const rules = \{([\s\S]*?)\} as const;/)[1]
  .matchAll(/(\w+):\[/g)].map((m) => m[1]);

export const routines = [
  ...scriptNames.map((name) => ({ name, variants: 3, held: [] })),
  ...catalog,
  ...words.map((name) => ({ name, variants: 3, held: [] })),
];
export const takes = routines.flatMap((r) => takeList(r.name, r.variants, r.held, r.seconds));
