import {execFileSync} from 'node:child_process';
import {stripTypeScriptTypes} from 'node:module';
import {writeFileSync} from 'node:fs';

const revision = 'c939750308be37db795eaffe62c0787e66579954';
const read = name => execFileSync('git', ['show', `${revision}:app/src/${name}.ts`], {encoding: 'utf8'});
const unwrap = source => stripTypeScriptTypes(source).replace(/^import .*$/gm, '').replace(/^export /gm, '');
const palette = new Function(unwrap(read('muses')) + `
  return Object.fromEntries(Object.entries(muses).map(([key, name]) => [name, maskColors[key]]));
`)();
const samples = new Function(unwrap(read('muse-samples')) + `
  return [[260, hideSample], [184, walkSample], [85, slackSample]].map(([length, pose]) =>
    Array.from({length}, (_, frame) => ({...pose(frame), yaw: pose === walkSample ? walkYaw(frame) : 1})));
`)();
const lines = [{revision, palette}, ...samples.flatMap((frames, clip) => frames.map(pose => ({clip, ...pose})))];
writeFileSync(new URL('../test/fixtures/muse-reference.jsonl', import.meta.url),
  lines.map(line => JSON.stringify(line)).join('\n') + '\n');
console.log(`Exported ${lines.length - 1} approved pose records from ${revision}`);
