import assert from 'node:assert/strict';
import { head, muses } from '../app/src/muses.ts';
import { registerHooks } from 'node:module';

registerHooks({ resolve(specifier, context, next) {
  return next(specifier === './muses' ? './muses.ts' : specifier, context);
} });
const { drawMuse, jumpPose, jumpPoseAt, neutralPose, rig } = await import('../app/src/muse-rig.ts');

const operations = [];
const canvas = new Proxy({}, {
  set(target, key, value) {
    if (key === 'fillStyle' || key === 'strokeStyle') operations.push([key, value]);
    target[key] = value;
    return true;
  },
  get(target, key) {
    return target[key] ?? ((...args) => operations.push([key, ...args]));
  },
});
head(canvas, 'round');
const eyes = operations.filter(([kind]) => kind === 'ellipse').slice(1);
assert.equal(eyes.length, 2);
assert.equal(eyes[0][1], -eyes[1][1]);
assert.equal(eyes[0][2], eyes[1][2]);

const approvedColors = ['#e8e8ec', '#3498ff', '#c478ff', '#60d696', '#f06056', '#dee6f4',
  '#3a4056', '#b08054', '#78c85a', '#f48c3c', '#7860dc'];
for (const [i, muse] of Object.keys(muses).entries()) {
  operations.length = 0;
  drawMuse(canvas, neutralPose, false, muse);
  const color = approvedColors[i];
  assert.ok(operations.some(([key, value]) => key === 'strokeStyle' && value === color),
    `${muse} body must match the approved mask color ${color}`);
  operations.length = 0;
  head(canvas, muse);
  assert.ok(operations.some(([key, value]) => (key === 'fillStyle' || key === 'strokeStyle') && value === color),
    `${muse} must have the approved mask color ${color}`);
}

const pose = {...neutralPose, lumbar: .22, thoracic: .16, cervical: -.35};
const joints = rig(pose, false);
assert.ok(joints.hip.y > joints.back.y && joints.back.y > joints.shoulders.y);
assert.ok(joints.shoulders.x > joints.back.x && joints.back.x > joints.hip.x);
assert.ok(Math.abs(joints.neck.x - joints.shoulders.x) < .25);
const relaxed = rig(neutralPose, false);
const bent = rig({...neutralPose, hipL: 0, hipR: 0, kneeL: -1, kneeR: 1, shL: 0, shR: 0, elL: -1, elR: 1}, false);
for (const leg of bent.legs) assert.ok(leg.end.x < leg.joint.x, 'knees only fold backwards');
for (const arm of bent.arms) assert.ok(arm.end.x > arm.joint.x, 'elbows only fold forwards');
assert.ok(relaxed.legs.every(({end}) => end.y <= 0));
const push = jumpPose('push', 1), air = jumpPose('air', .5), landing = jumpPose('land', .5);
for (const p of [push, air]) {
  assert.ok(p.hipL === 0 && p.hipR === 0 && p.kneeL === 0 && p.kneeR === 0);
  assert.ok(p.toes > 0);
}
assert.ok(landing.kneeL > air.kneeL);
assert.ok(jumpPose('wind', 1).lean > landing.lean);
const windup = jumpPoseAt(0.16), pushOff = jumpPoseAt(0.31), flight = jumpPoseAt(0.57), touchdown = jumpPoseAt(0.91);
assert.ok(windup.crouch > 0 && windup.kneeL > 0, 'a scene jump loads before takeoff');
assert.ok(pushOff.toes > 0 && pushOff.kneeL >= 0, 'a scene jump pushes from the toes');
assert.equal(flight.kneeL, 0, 'ordinary flight keeps the knees below the hips');
assert.ok(flight.toes > 0, 'ordinary flight points the toes down');
assert.ok(touchdown.kneeL > flight.kneeL, 'a scene jump absorbs its landing');
operations.length = 0;
drawMuse(canvas, {...neutralPose, handR: 'open'}, true, 'round');
assert.ok(operations.some(([kind]) => kind === 'bezierCurveTo'), 'bendy limbs');
assert.ok(operations.some(([kind]) => kind === 'closePath'), 'finger notches');
console.log('PASS round eyes, spine articulation, joint directions, phased jumps, and shaped wave');
