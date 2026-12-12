import { neutralPose, type Pose } from './muse-rig';
import { variantFor } from './muses';

type Frame = {
  x: number; y: number; rot: number; face: number;
  pose: Pose; rope: boolean; rolling: boolean;
};
type Key = Frame & { at: number; motion?: 'run' | 'fall' };
type Clip = readonly Key[];

const pose = (p: Partial<Pose> = {}): Pose => ({
  ...neutralPose, lumbar: 0, thoracic: 0, cervical: 0, ...p,
});
const rest = pose({ planted: true });
const landing = pose({
  planted: true, hipL: .8, hipR: .48, kneeL: 1.5, kneeR: .9,
  shL: -.32, shR: .98, elR: .55, lumbar: .30, thoracic: .20, cervical: -.42, crouch: .68,
});
const reaching = pose({ shL: 1.97, shR: 2.66, elL: .65, elR: .27, hipL: .28, hipR: -.23, kneeL: .6, kneeR: .16 });
const hanging = pose({
  shL: 2.38, shR: 2.70, elL: .64, elR: .22, hipL: .45, hipR: .21, kneeL: .9, kneeR: .34,
  lumbar: .10, thoracic: -.14, cervical: .16,
});
const straight = pose({ ...reaching, hipL: .12, hipR: -.15, kneeL: .14, kneeR: .06, toes: .5 });
const inverted = pose({ ...hanging, shL: .46, shR: .88, elL: .8, elR: .65, hipL: .68, hipR: .2, kneeL: 1.1 });
const folded = pose({
  hipL: 1.24, hipR: .8, kneeL: 1.7, kneeR: 1.58, shL: .88, shR: 1.37,
  elL: .56, elR: .76, lumbar: .34, thoracic: .31, cervical: .47, crouch: .59,
});
const brake = pose({
  ...landing, hipL: .92, hipR: -.26, kneeL: .38, kneeR: .57,
  shL: .70, shR: 1.41, elL: .42, elR: .18, lumbar: -.25, thoracic: -.22, cervical: .4,
});
const trip = pose({
  ...landing, hipL: .46, hipR: .32, kneeL: 1.34, kneeR: .55,
  shL: -.54, shR: 1.75, elL: .65, elR: .16, lumbar: .37, thoracic: .34, cervical: -.70,
  expression: 'shock',
});

// Positions are pixels from the right end and top of the text ledge.
const key = (at: number, x: number, y: number, p: Pose = rest, extra: Partial<Key> = {}): Key =>
  ({ at, x, y, pose:p, face:-1, rot:0, rope:false, rolling:false, ...extra });
const grip = (at: number, x: number, y: number, p: Pose, rot = 0) => key(at,x,y,p,{rope:true,rot});
const roll = (at: number, x: number, rot: number, y = 0, motion?: Key['motion']) =>
  key(at,x,y,folded,{ face:1, rolling:true, rot, motion });
const run = (at: number, x: number, face = -1) => key(at,x,0,rest,{ face, motion:'run' });
const landed = key(0,-16,0);
const balanced = key(0,-77,0,rest,{face:1});

export const rappelClips = [
  [
    // Normal slide. Knees give as the rope goes slack.
    [grip(0,23,-364,hanging), grip(.92,23,-57,hanging),
      grip(1.27,-16,0,landing), key(1.36,-16,0,landing), {...landed,at:1.61}],
    // Feet first. The long legs find the line before the knees take the weight.
    [grip(0,23,-364,straight), grip(.97,23,-69,straight), grip(1.29,-16,0,pose({...straight,planted:true})),
      key(1.38,-16,0,landing), {...landed,at:1.63}],
    // Upside down. One leg hooks out first and leads the swing onto the ledge.
    [grip(0,23,-364,inverted,Math.PI), grip(.87,23,-83,inverted,Math.PI),
      grip(.98,8,-72,inverted,2.67), grip(1.08,2,-57,hanging,2.03),
      grip(1.25,-5,-31,straight,.74),
      grip(1.44,-16,0,landing), key(1.52,-16,0,landing), {...landed,at:1.76}],
  ],
  [
    // Clear run, then spot the edge and turn back.
    [landed, key(.13,-16,0,landing), run(.68,-77), key(.81,-79,0,landing),
      {...balanced,at:1.05}],
    // Stop too hard, lean back, then get the feet back under the body.
    [landed, key(.12,-16,0,landing), run(.50,-60), key(.76,-85,0,brake),
      key(.94,-85,0,brake), key(1.12,-82,0,landing,{face:1}), {...balanced,at:1.32}],
    // One foot catches. Pitch forward, catch the fall, then straighten up.
    [landed, key(.12,-16,0,landing), run(.42,-45), key(.61,-62,0,trip),
      key(.81,-62,0,trip), key(1.03,-68,0,landing,{face:1}), {...balanced,at:1.31}],
  ],
  [
    // Roll back to the rope and get hauled up.
    [balanced, key(.18,-79,0,folded,{face:1}), roll(.37,-65,1.7), roll(.63,-35,4.7),
      roll(.80,-22,2*Math.PI), key(.97,-16,0,landing,{face:1,rot:2*Math.PI}),
      grip(1.11,-16,0,reaching), grip(1.47,23,-55,hanging), grip(2.23,23,-364,straight)],
    // Sprint into a roll and tumble under the end of the line.
    [balanced, key(.12,-77,0,landing,{face:1}), run(.51,-31,1),
      key(.64,-23,0,folded,{face:1}), roll(.79,-14,1.65),
      roll(.99,32,3.6), roll(1.30,32,2*Math.PI,100,'fall')],
    // Finish the roll on the line, salute, then jog off.
    [balanced, key(.12,-77,0,landing,{face:1}), run(.37,-52,1),
      key(.49,-48,0,folded,{face:1}), roll(.67,-39,1.8), roll(.86,-27,4.7),
      roll(1.03,-20,2*Math.PI), key(1.15,-17,0,landing,{face:1,rot:2*Math.PI}),
      key(1.32,-17,0,rest,{face:0}),
      key(1.48,-17,0,pose({...rest, shL:.27, shR:1.11, elR:2.21, expression:'smile'}),{face:0}),
      key(1.75,-17,0,pose({...rest, shL:.27, shR:1.11, elR:2.21, expression:'smile'}),{face:0}),
      key(1.91,-17,0,rest,{face:1}), run(2.23,0,1),
      key(2.61,85,55,straight,{face:1,motion:'fall'})],
  ],
] satisfies readonly Clip[][];

const mix = (a: number, b: number, u: number) => a+(b-a)*u;

export function rappelFrame(clip: Clip, time: number): Frame {
  const next = clip.findIndex(k => k.at >= time);
  if (next === -1) return clip[clip.length-1];
  if (next === 0 || clip[next].at === time) return clip[next];

  const a = clip[next-1], b = clip[next];
  const u = (time-a.at)/(b.at-a.at);
  const eased = u*u*(3-2*u);
  const k = b.motion === 'run' ? u : eased;
  const blend = {...(u < .5 ? a.pose : b.pose)};
  for (const key of Object.keys(blend) as (keyof Pose)[]) {
    const from = a.pose[key], to = b.pose[key];
    if (typeof from === 'number' && typeof to === 'number') Object.assign(blend,{[key]:mix(from,to,eased)});
  }
  const x = mix(a.x,b.x,b.motion === 'fall' ? u : k);
  const face = u < .5 ? a.face : b.face;
  if (b.motion === 'run') {
    const swing = Math.sin(x*Math.PI/14)*face;
    Object.assign(blend,{
      gait:'sprint', shL:.25-swing*.78, shR:.35+swing*.81, elL:1, elR:1.22,
      lumbar:.16, thoracic:.22-swing*.05, cervical:-.32+swing*.04,
    });
  }
  // 360° and 0° are the same orientation. Take the short path after a roll.
  const turn = b.rolling || Math.abs(b.rot-a.rot)<=Math.PI ? b.rot : b.rot+2*Math.PI;
  return {
    x, y:mix(a.y,b.y,b.motion === 'fall' ? u*u : k),
    rot:mix(a.rot,turn,k)%(2*Math.PI), face, pose:blend,
    rope:a.rope || b.rope, rolling:a.rolling || b.rolling,
  };
}

export const pickRappel = (last: number) =>
  variantFor(3,-1)*9+variantFor(3,-1)*3+variantFor(3,last%3);
