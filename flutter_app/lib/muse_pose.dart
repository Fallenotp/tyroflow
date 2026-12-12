// The approved 24 fps sample poses from codex/muses-all.
import 'dart:math' as math;
import 'dart:ui';

const museFps = 24;
const _rad = math.pi / 180;
const _scale = .72;

enum MuseFacing { front, right, left, quarter }

enum MusePart {
  farArm,
  farLeg,
  body,
  head,
  nearLeg,
  nearArm,
  farHand,
  nearHand,
}

const fullMuse = [
  MusePart.farArm,
  MusePart.farLeg,
  MusePart.body,
  MusePart.head,
  MusePart.nearLeg,
  MusePart.nearArm,
];

enum MuseClip {
  peek(260),
  walk(184),
  slackline(85);

  const MuseClip(this.frames);
  final int frames;

  MusePose pose(int frame) {
    final f = frame.clamp(0, frames - 1).toInt();
    return switch (this) {
      peek => _peek(f),
      walk => _walk(f),
      slackline => _slackline(f),
    };
  }
}

class MusePose {
  MusePose(this.frame, this.beat, this.facing, this.end) {
    if (facing != MuseFacing.front) {
      shade = .76;
      weight = .93;
    }
  }

  final int frame, end;
  final String beat;
  final MuseFacing facing;
  int get exit => math.min(end, frame + 3 - frame % 4);
  Offset origin = const Offset(160, 86);
  double scale = _scale;
  double rotation = 0, tilt = 0, wrist = 0, yaw = 1;
  double shade = 1, weight = 1;
  bool openHand = false, airborne = false;
  double? ground;
  List<double> rope = const [];
  final pins = <int, double>{};
  final parts = <MusePart, List<Offset>>{};
  List<MusePart> order = fullMuse;
  List<double> spine = const [];
  final kneeSigns = <int>[];
  final elbowFolds = <double>[];
}

typedef _Beat = (int, String, MuseFacing);
const _front = MuseFacing.front;
const _right = MuseFacing.right;
const _quarter = MuseFacing.quarter;

MusePose _sample(int f, List<_Beat> beats) {
  final (end, name, facing) = beats.firstWhere((beat) => f <= beat.$1);
  return MusePose(f, name, facing, end);
}

double _ease(double value) {
  final t = value.clamp(0.0, 1.0).toDouble();
  return t * t * (3 - 2 * t);
}

double _at(num f, List<(num, num)> keys) {
  for (var i = 1; i < keys.length; i++) {
    final (a, x) = keys[i - 1];
    final (b, y) = keys[i];
    if (f <= b) return x + (y - x) * _ease((f - a) / (b - a));
  }
  return keys.last.$2.toDouble();
}

Offset _step(Offset p, double angle, double length) =>
    p + Offset(math.sin(angle * _rad), -math.cos(angle * _rad)) * length;

(Offset, Offset) _ik(Offset root, Offset target, double length, int bend) {
  final delta = target - root;
  final distance = delta.distance;
  final direction = distance > 0 ? delta / distance : const Offset(0, 1);
  final reach = math.min(distance, 2 * length - .01);
  final height = math.sqrt(math.max(0, length * length - reach * reach / 4));
  final sign = -direction.dy * bend < 0 ? -1 : 1;
  final end = root + direction * reach;
  final joint =
      (root + end) / 2 + Offset(-direction.dy, direction.dx) * (height * sign);
  return (joint, end);
}

List<Offset> _foot(double x, double floor, [double roll = 0, int facing = 1]) {
  final dy = 5 * math.sin(roll * _rad);
  final ankle = Offset(x, floor - 1.5 - math.max(0, dy));
  return [ankle, ankle + Offset(facing * 5 * math.cos(roll * _rad), dy)];
}

double _wave(int f) => 24 * math.sin(f * math.pi / 5) * _ease(f / 2);

MusePose _rig(
  MusePose p,
  List<double> spine,
  List<List<Offset>> feet,
  List<(double, double)> arms, {
  double chest = 0,
  double pelvis = 0,
  double lift = 0,
}) {
  final lumbar = spine[0].clamp(-35.0, 25.0).toDouble();
  final thoracic = spine[1].clamp(-30.0, 25.0).toDouble();
  final cervical = spine[2].clamp(-50.0, 60.0).toDouble();
  p.spine = [lumbar, thoracic, cervical];
  const hip = Offset.zero;
  final back = _step(hip, lumbar, 9);
  final shoulders = _step(back, lumbar + thoracic, 10);
  final headAngle = lumbar + thoracic + cervical;
  final neck = _step(shoulders, headAngle, 6);
  final crown = _step(neck, headAngle, 7);
  p.parts[MusePart.body] = [hip, back, shoulders, neck, crown];
  p.parts[MusePart.head] = [crown];
  for (var i = 0; i < 2; i++) {
    final near = i == 1;
    final side = near ? 1 : -1;
    final root = Offset(side * 3 * pelvis, 0);
    final bend = !near && pelvis >= .5 ? -1 : 1;
    p.kneeSigns.add(bend);
    final (knee, ankle) = _ik(root, feet[i].first, 11, bend);
    p.parts[near ? MusePart.nearLeg : MusePart.farLeg] = [
      root,
      knee,
      ankle,
      ankle + (feet[i].last - feet[i].first),
    ];
    final start = shoulders + Offset(side * 6 * chest, near ? -lift : 0);
    final (upper, elbow) = arms[i];
    final fold = (!near && chest >= .5 ? -1 : 1) * elbow.clamp(0.0, 145.0);
    p.elbowFolds.add(fold.toDouble());
    final joint = _step(start, 180 - upper, 9.5);
    final wrist = _step(joint, 180 - upper - fold, 9.5);
    p.parts[near ? MusePart.nearArm : MusePart.farArm] = [start, joint, wrist];
    p.parts[near ? MusePart.nearHand : MusePart.farHand] = [wrist];
  }
  if (p.scale == 0) p.order = const [];
  return p;
}

MusePose _peek(int f) {
  final p = _sample(f, const [
    (9, 'behind', _front),
    (52, 'peek', _front),
    (71, 'behind', _front),
    (122, 'take', _front),
    (139, 'behind', _right),
    (190, 'hang', _right),
    (213, 'behind', _front),
    (251, 'wave', _front),
    (259, 'behind', _front),
  ]);
  final chest = p.facing == _front ? 1.0 : 0.0;
  final arms = <(double, double)>[(-15, 16), (20, 20)];
  var neck = 0.0;
  switch (p.beat) {
    case 'peek':
      final u = _at(f, [(9, 0), (18, .8), (26, 1), (50, 1), (53, 0)]);
      p.scale *= math.min(1, 2 * u + .09);
      p.origin = Offset(
        145 + 2 * math.sin((f - 15) * .19),
        53 + 31 * p.scale - 1.4 * u + .35 * math.sin(f * .55),
      );
      neck = _at(f, [(10, 0), (27, 0), (32, -9), (45, -9), (50, 3), (53, 0)]);
      p.order = const [MusePart.head];
    case 'take':
      final u = _at(f, [
        (71, 0),
        (84, 1),
        (96, 1),
        (99, .28),
        (104, .28),
        (106, 1.14),
        (119, 1.14),
        (123, 0),
      ]);
      p.scale *= math.max(.70, math.min(1, u * 4 + .12));
      p.tilt = _at(f, [
        (72, 0),
        (86, 12),
        (96, 12),
        (99, -14),
        (104, -14),
        (106, 19),
        (111, 8),
        (120, 8),
        (123, 0),
      ]);
      p.origin = Offset(
        158 + (12 + 4 * u) * p.scale,
        93 + 32 * p.scale - 4 * u,
      );
      neck = 9 * u;
      arms[0] = (-113, 54);
      p.order = [MusePart.head, if (p.scale >= .6) MusePart.farHand];
    case 'hang':
      final u = _at(f, [(139, 0), (150, 1), (188, 1), (191, 0)]);
      p.scale *= u;
      final swing =
          17 *
          _rad *
          math.sin((f - 147) / 24 * math.sqrt(9.81 / (.6 * 1.75))) *
          u;
      p.rotation = math.pi + swing;
      p.origin = Offset(
        126 - math.sin(swing) * 21 * p.scale,
        140 + math.cos(swing) * 21 * p.scale,
      );
      arms[0] = (166 + 6 * math.sin(f * .22), 58);
      arms[1] = (112 + 9 * math.sin(f * .22 - .8), 25);
      neck = 4 * math.sin((f - 149) * .13);
    case 'wave':
      final u = _at(f, [(213, 0), (222, 1), (246, 1), (252, 0)]);
      final v = _at(f, [(213, 0), (220, 1), (246, 1), (252, 0)]);
      p.scale *= math.max(.70, math.min(1, 2 * v + .1));
      p.openHand = true;
      p.origin = Offset(99, 24 + 23 * p.scale - 3 * u);
      p.wrist = _wave(f - 220) * .74;
      neck = 5 * u;
      arms[1] = (129, 45 + _wave(f - 219));
      p.order = const [MusePart.head, MusePart.nearHand];
    default:
      p.scale = 0;
  }
  final feet = p.beat == 'hang'
      ? [_foot(-10, 17 + math.sin(f * .21)), _foot(0, 21)]
      : [_foot(-6, 22, 0, -1), _foot(6, 22)];
  _rig(
    p,
    [0, 0, neck],
    feet,
    arms,
    chest: chest,
    pelvis: chest,
    lift: p.openHand ? 1 : 0,
  );
  if (p.beat == 'take') {
    final start = p.parts[MusePart.farArm]!.first;
    final (joint, wrist) = _ik(
      start,
      (const Offset(158, 93) - p.origin) / p.scale,
      9.5,
      -1,
    );
    p.parts[MusePart.farArm] = [start, joint, wrist];
    p.parts[MusePart.farHand] = [wrist];
  }
  return p;
}

MusePose _walk(int f) {
  final p = _sample(f, const [
    (60, 'enter', _right),
    (65, 'stop', _right),
    (68, 'turn', _quarter),
    (74, 'look', _front),
    (109, 'wave', _front),
    (115, 'lower', _front),
    (118, 'pivot', _quarter),
    (183, 'leave', _right),
  ]);
  const ground = 103.0;
  final k = math.min(f - 61, 0) + math.max(f - 122, 0);
  final t = (k + 61) / 24;
  final stage = _at(f, [(0, 0), (15, 1), (168, 1), (183, 0)]);
  p.scale *= stage >= .3 ? stage : 0;
  final x = 160 + k * 17.5 * _scale / 12 + (1 - stage) * (f < 61 ? -15 : 15);
  final chest = _at(f, [(65, 0), (68, 1), (115, 1), (118, 0)]);
  final pelvis = _at(f, [(66, 0), (69, 1), (116, 1), (119, 0)]);
  final pace = _at(f, [(53, 1), (65, 0), (119, 0), (132, 1)]);
  if (p.facing == _right) p.shade = .70;
  final reach = _at(f, [(74, 0), (78, -.08), (84, 1), (105, 1), (113, 0)]);
  final sway = math.sin(2 * math.pi * t) * pace;
  final nod = _at(f, [(62, 0), (66, 1), (70, 0), (112, 0), (116, 1), (120, 0)]);
  p.yaw = _at(f, [(62, .87), (66, 1), (112, 1), (116, .87)]);
  p.tilt = _at(f, [
    (61, 0),
    (66, -7),
    (70, 0),
    (82, 5),
    (108, 5),
    (112, 0),
    (116, 8),
    (120, 0),
  ]);
  p.wrist = _wave(f - 85) * .78 * reach;
  p.openHand = reach > .82;
  final height =
      _at(t % .5, [(0, 18.9), (.09, 18.65), (.29, 21.45), (.5, 18.9)]) +
      pelvis * 1.65 +
      .14 * math.sin(f * .31) * (1 - pace);
  p.ground = ground;
  p.origin = Offset(x, ground - (height + 1.5) * p.scale);
  final feet = <List<Offset>>[];
  final arms = <(double, double)>[];
  for (var i = 0; i < 2; i++) {
    final q = (t + .5 * i) % 1;
    final cycle = math.cos(2 * math.pi * (q + 1 / 48));
    final swing = cycle.sign * math.pow(cycle.abs(), .4).toDouble();
    var roll =
        _at(q, [(0, -12), (.06, 0), (.45, 0), (.60, 15), (.8, 4), (1, -12)]) *
        pace;
    final flight = math.max(0.0, (q - .60) / .40);
    final arc = math.pow(math.sin(math.pi * flight), 2).toDouble();
    roll += 10 * pace * arc;
    final offset = 35 * (.29 - q) + 35 * _ease(flight);
    feet.add(
      _foot(
        offset + (roll > 0 ? 5 * (1 - math.cos(roll * _rad)) : 0),
        height + 1.5 - (3.65 + 2 * pace) * arc,
        roll,
        i == 0 && pelvis >= .5 ? -1 : 1,
      ),
    );
    if (q <= .60)
      p.pins[i] = x + (35 * (.29 - q) + (roll > 0 ? 5 : 0)) * p.scale;
    var bend = 12 + 10 * swing * swing;
    var upper =
        (-3.5 * pace - 44 * swing - bend / 2) * (1 - chest) +
        (i * 2 - 1) * 19 * chest;
    bend = bend * (1 - chest) + 22 * chest;
    if (i == 1) {
      upper += 106 * reach;
      bend += (26 + _wave(f - 84)) * reach;
    }
    arms.add((upper, bend));
  }
  final lean = 3.5 * pace;
  return _rig(
    p,
    [lean + sway, -1.5 * sway, -.7 * lean + .5 * sway + nod * 5],
    feet,
    arms,
    chest: chest,
    pelvis: pelvis,
    lift: 1.6 * reach,
  );
}

final _ropeFrames = _makeRope();

List<List<double>> _makeRope() {
  var y = List.generate(41, (i) => 5 * (1 - (i - 20).abs() / 20));
  y.fillRange(18, 23, y[20]);
  var old = y;
  final frames = [y];
  for (var tick = 1; tick <= 215; tick++) {
    final load = _at(tick * 24 / 60, [
      (0, 1),
      (6, 1),
      (14, 2.3),
      (18, 0),
      (36, 0),
      (39, 2.5),
      (45, 1),
      (53, 1),
      (61, 1.8),
      (65, 0),
    ]);
    final next = List.generate(
      41,
      (i) => y[i] + (.99 - .042) * (y[i] - old[i]),
    );
    next[20] += .59 * load;
    for (var pass = 0; pass < 8; pass++) {
      for (var i = 1; i < 40; i++) {
        next[i] += .11 * (next[i - 1] + next[i + 1] - 2 * next[i]);
      }
      next.fillRange(18, 23, next.sublist(18, 23).reduce((a, b) => a + b) / 5);
    }
    old = y;
    y = next;
    frames.add(y);
  }
  return frames;
}

List<double> _ropeAt(int frame) {
  final tick = frame * 2.5;
  final low = tick.floor();
  return _ropeFrames[tick % 1 == .5 ? low + low % 2 : tick.round()];
}

MusePose _slackline(int f) {
  final p = _sample(f, const [
    (5, 'balance', _right),
    (13, 'load', _right),
    (17, 'push', _right),
    (35, 'flight', _right),
    (42, 'absorb', _right),
    (53, 'recover', _right),
    (61, 'dip', _right),
    (65, 'spring', _right),
    (84, 'away', _right),
  ]);
  p.rope = _ropeAt(f);
  final ground = 100 + p.rope[20];
  p.ground = ground;
  final launch = f >= 54 ? 65 : 18;
  final k = f - launch;
  p.airborne = k > 0 && (launch == 65 || k < 18);
  final load = _at(k, [
    (-12, 0),
    (-5, 1),
    (-3, 1),
    (-.5, 0),
    (16, 0),
    (22, .76),
    (24, .76),
    (31, -.08),
    (35, 0),
  ]);
  final hip = _at(k, [
    (-12, 0),
    (-4, 1),
    (0, 0),
    (16, 0),
    (22, .7),
    (24, .7),
    (31, -.05),
    (35, 0),
  ]);
  var x = 156.4 - 4 * hip;
  final roll = _at(k, [(-2, 0), (0, 18), (5, 37), (13, 33), (18, 14), (20, 0)]);
  final height = _at(k, [
    (-12, 20.9),
    (-4, 15.35),
    (-3, 15.35),
    (0, 21.12),
    (16, 21.12),
    (18, 20.7),
    (22, 18.85),
    (24, 18.85),
    (31, 21.4),
    (35, 20.9),
  ]);
  if (launch == 65 && k > 0) {
    x += k * 4;
    p.scale *= 1 - _ease(k / 18);
  }
  final elapsed = k / 24;
  final floor = p.airborne
      ? 100 +
            _at(k, [
              (0, _ropeAt(launch)[20]),
              (18, launch == 18 ? _ropeAt(36)[20] : -14),
            ]) -
            .5 * (9.81 * 44 / 1.75 * 1.65) * elapsed * (.75 - elapsed)
      : ground;
  p.origin = Offset(
    x,
    floor - (height + 1.5 + 5 * math.sin(roll * _rad)) * p.scale,
  );
  final feet = <List<Offset>>[];
  final arms = <(double, double)>[];
  for (var i = 0; i < 2; i++) {
    final pin = 160 + (i == 1 ? 3.1 : -3.1);
    final forward = p.airborne ? (i == 1 ? 9.3 : .7) : (pin - x) / _scale;
    final toe = roll + (1 - i) * math.max(0, k * (18 - k)) * .07;
    if (!p.airborne) p.pins[i] = pin - (roll > 0 ? 0 : 5 * _scale);
    feet.add(
      _foot(
        forward - 5 * (roll > 0 ? math.cos(toe * _rad) : 1),
        height + 1.5 + 5 * math.sin(toe * _rad),
        toe,
      ),
    );
    final q = k - (1 - i) * 2;
    final near = i == 1;
    final upper = _at(q, [
      (-12, near ? 18 : -43),
      (-6, near ? -37 : -58),
      (-4, near ? -37 : -58),
      (1, near ? 139 : 102),
      (6, near ? 147 : 105),
      (15, near ? 45 : -43),
      (22, near ? 58 : 15),
      (33, near ? 18 : -43),
    ]);
    arms.add((
      upper,
      _at(q, [(-6, 17), (2, 20), (16, 37), (25, 30), (34, 23)]),
    ));
  }
  final lower = 18 * load;
  final upper =
      17 * _at(k, [(-10, 0), (-4, 1), (0, 0), (17, 0), (23, .7), (32, 0)]);
  return _rig(p, [lower, upper, -.91 * (lower + upper)], feet, arms);
}
