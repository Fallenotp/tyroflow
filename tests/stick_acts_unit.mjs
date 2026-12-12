// Run with node tests/stick_acts_unit.mjs on Node 22.18+.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve(specifier, context, next) {
  return next(['./muse-rig', './muses', './muse-samples'].includes(specifier) ? specifier + '.ts' : specifier, context);
} });
const { acts, durations, previewVariants, drawSlackExit } = await import('../app/src/stick-acts.ts');
const { neutralPose, rig, rotationPivot } = await import('../app/src/muse-rig.ts');
const { hideSample } = await import('../app/src/muse-samples.ts');

function bend({ start, joint, end }) {
  return (joint.x - start.x) * (end.y - joint.y) - (joint.y - start.y) * (end.x - joint.x);
}

const names = 'bow ape dynamite soccer broom vault sit mower paint slackline plank skateboard gym peek boxing ballet twist'.split(' ');
assert.deepEqual(Object.keys(acts).sort(), names.sort());
assert.ok(previewVariants.sit.includes(0));
assert.deepEqual(previewVariants.skateboard, [0, 1, 2]);

function frame(name, variant, t, size = 1, exit) {
  const { minWidth, minHeight } = acts[name];
  const width = minWidth * size, height = minHeight * size;
  const shapes = [], actors = [];
  let depth = 0;
  const record = (...args) => {
    for (const value of args) {
      if (typeof value === 'number') assert.ok(Number.isFinite(value), name + ' has nonfinite coordinates');
    }
    shapes.push(args);
  };
  const c = new Proxy({ globalAlpha: 1, save() { depth++; }, restore() { depth--; } }, {
    get(target, key) { return target[key] ?? ((...args) => record(key, ...args)); },
  });
  const actor = (x, y, pose = {}, ...rest) => {
    record('actor', x, y, ...Object.values(pose), ...rest);
    if (rest[0] !== 0) {
      const { legs, arms } = rig({ ...neutralPose, ...pose }, false);
      assert.ok(legs.every(leg => bend(leg) >= -1e-8), `${name} knee direction at ${t}s`);
      assert.ok(arms.every(arm => bend(arm) <= 1e-8), `${name} elbow direction at ${t}s`);
    }
    const heldProp = rest[5];
    if (heldProp) {
      const grip = {x: x+7.25, y: y-18.75};
      const before = shapes.length;
      heldProp(grip);
      const start = shapes.slice(before).find(([method]) => method === 'moveTo');
      assert.deepEqual(start, ['moveTo',grip.x,grip.y], name + ' handle must start at the grip');
    }
    actors.push({ x, y, pose, angle: rest[1], holding: !!heldProp });
  };
  const letters = size === 1 ? {} : { T: [{x: 9, y: 12}, {x: 51, y: 18}], i: [{x: 20, y: 35}] };
  const rows = Array.from({length: 5}, (_, i) => ({left: 12, right: width - 26, top: 20 + i * 22, bottom: 34 + i * 22}));
  const floor = (...args) => record('floor', ...args);
  const scene = {c, width, height, t, variant, ink: '#333', accent: '#07b', ledges: [], letters, actor, rows, floor};
  if (exit) drawSlackExit(scene, ...exit);
  else acts[name].draw(scene);
  assert.equal(depth, 0, name + ' must restore canvas state');
  return {shapes, actors, width, height};
}

let total = 0;
for (const name of names) {
  const count = name === 'peek' ? 1 : ['mower','slackline','boxing'].includes(name) ? 5 : 3;
  assert.equal(acts[name].variants, count, name);
  assert.ok(durations[name] > 0, name);
  for (const size of [1, 2.2]) {
    const takes = new Set();
    for (let variant = 0; variant < count; variant++) {
      const sequence = [];
      for (let i = 0; i < 60; i++) {
        const {shapes, actors, width, height} = frame(name, variant, durations[name] * i / 60, size);
        sequence.push(shapes);
        if (i > 8 && i < 43 && name !== 'peek') {
          assert.ok(actors.some(({x,y}) => x >= -5 && x <= width + 5 && y >= 0 && y <= height + 20),
            name + ' v' + variant + ' actor missing at frame ' + i);
        }
      }
      assert.ok(new Set(sequence.map(s => JSON.stringify(s))).size > 22, name + ' should move');
      assert.equal(frame(name, variant, durations[name], size).shapes.length, 0, name + ' should finish');
      takes.add(JSON.stringify(sequence));
      total++;
    }
    assert.equal(takes.size, count, name + ' needs distinct choreography');
  }
}
const printed = (name, variant, t) => frame(name, variant, t).shapes.filter(s => s[0] === 'fillText').map(s => s[1]);
assert.equal(printed('ape', 0, 2.5).filter(text => text === 'T').length, 2);
assert.ok(printed('dynamite', 0, 3.7).includes(','));
assert.ok(printed('vault', 0, 5.6).includes('A'));
assert.ok(printed('broom', 0, 2.1).includes('Thinking'));
for (const name of ['broom','mower']) assert.ok(frame(name,0,1).actors[0].holding, name + ' must hold its handle');
assert.ok(frame('bow', 0, 4.4).actors[0].y > acts.bow.minHeight);
assert.ok(frame('soccer', 0, 4.2).actors[0].pose.lean > 1);
assert.ok(frame('paint', 0, 3.33).actors[0].pose.expression === 'shock');
assert.deepEqual(previewVariants.peek, []);
assert.equal(durations.peek, 260 / 24);
for (const f of [9, 63, 130, 204, 252]) assert.deepEqual(hideSample(f).order, []);
assert.deepEqual(hideSample(27).order, ['head']);
assert.deepEqual(hideSample(90).order, ['head','hand0']);
assert.ok(hideSample(90).x > hideSample(100).x, 'looks away');
assert.ok(hideSample(112).x > hideSample(90).x, 'double-take reaches farther');
assert.ok(Math.abs(hideSample(160).rotation - Math.PI) < .35, 'upside-down swing');
for (const f of [223, 244]) {
  assert.ok(hideSample(f).open, 'wave uses an open hand');
  assert.deepEqual(hideSample(f).order, ['head','hand1']);
}
assert.equal(frame('gym', 0, 2.4).actors.length, 3);
// At each end of the press, the hands should meet the bar, including on the lowest lift.
for (const time of [1.17, 1.64, 2.11]) {
  const {actors, shapes} = frame('gym', 0, time);
  const {x, y, pose} = actors[1];
  const bar = shapes.find(a => a[0] === 'moveTo');
  const press = { ...neutralPose, ...pose };
  for (const {end} of rig(press, false).arms) {
    const gripY = y - rotationPivot(press) - end.x;
    const gripX = x - rotationPivot(press) - end.y;
    assert.ok(Math.abs(gripY - bar[2]) < 1 && gripX >= bar[1] && gripX < bar[1] + 38,
      'the bench press should connect to the moving bar');
  }
}
assert.equal(frame('gym', 0, 4.6).actors[2].pose.expression, 'laugh');
assert.ok(new Set(frame('gym', 1, 2).actors.map(a => a.y)).size === 3);
assert.ok(frame('gym', 1, 5.8).actors[0].y < frame('gym', 2, 5.8).actors[0].y);
assert.equal(frame('boxing', 2, 4.38).actors[0].pose.expression, 'shock');
assert.ok(frame('boxing', 2, 5.4).actors[1].y < frame('boxing', 2, 5.4).actors[0].y);
assert.ok(frame('boxing', 3, 6.8).actors.every(a => a.y > acts.boxing.minHeight));
assert.ok(frame('boxing', 4, 6.8).actors[0].x < 0);
assert.equal(frame('twist', 1, 2).actors.length, 2);
assert.equal(frame('boxing', 1, 5.2).actors.length, 4);
assert.ok(frame('sit', 1, 4.2).actors.some(a => a.pose.expression === 'sleep'));
assert.ok(frame('mower', 4, 5.2).actors.some(a => a.pose.expression === 'wink'));
assert.ok(frame('plank', 0, 4.9).actors.some(a => a.pose.expression === 'smile'));
for (const kind of ['up', 'side', 'bow', 'fall']) {
  const a = frame('slackline', 1, 2.7, 1, [kind, 0]);
  assert.deepEqual(a.actors, frame('slackline', 1, 2.7).actors, kind + ' starts in place');
  const b = frame('slackline', 1, 2.7, 1, [kind, 1]);
  assert.ok(b.actors.every(({x,y}) => x < -10 || x > b.width + 10 || y < -10 || y > b.height + 38), kind);
}
process.stdout.write(total + ' scene runs plus four slackline exits passed.\n');
