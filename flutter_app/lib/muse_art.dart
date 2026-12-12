import 'dart:ui';

import 'muse_pose.dart';

const museColors = {
  'Round': Color(0xffe8e8ec),
  'Blockhead': Color(0xff3498ff),
  'Robot': Color(0xffc478ff),
  'One-eyed visitor': Color(0xff60d696),
  'Little monster': Color(0xfff06056),
  'Astronaut': Color(0xffdee6f4),
  'Ninja': Color(0xff3a4056),
  'Owl': Color(0xffb08054),
  'Frog': Color(0xff78c85a),
  'Fox': Color(0xfff48c3c),
  'Wizard': Color(0xff7860dc),
};

void _stroke(
  Canvas canvas,
  List<Offset> points,
  double width,
  Color ink, {
  bool limb = false,
}) {
  if (limb) {
    final [a, middle, b] = points;
    points = [a, middle * 1.15 - (a + b) * .075, b];
  }
  final path = Path()..moveTo(points.first.dx, points.first.dy);
  for (var i = 0; i + 1 < points.length; i++) {
    final a = points[i == 0 ? i : i - 1];
    final b = points[i];
    final d = points[i + 1];
    final e = points[i + 2 < points.length ? i + 2 : i + 1];
    final first = b + (d - a) / 6;
    final second = d - (e - b) / 6;
    path.cubicTo(first.dx, first.dy, second.dx, second.dy, d.dx, d.dy);
  }
  canvas.drawPath(
    path,
    Paint()
      ..color = ink
      ..strokeWidth = width
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke,
  );
}

void drawMuse(Canvas c, MusePose pose, String muse) {
  if (pose.order.isEmpty || pose.scale <= 0) return;
  final ink = museColors[muse] ?? museColors['Round']!;
  const width = 4.6 / 1.35;
  c.save();
  c.translate(pose.origin.dx, pose.origin.dy);
  c.scale(pose.scale);
  c.rotate(pose.rotation);
  for (final part in pose.order) {
    final points = pose.parts[part]!;
    final far =
        pose.facing != MuseFacing.front &&
        (part == MusePart.farArm ||
            part == MusePart.farLeg ||
            part == MusePart.farHand);
    final color = far
        ? Color.lerp(const Color(0xff000000), ink, pose.shade)!
        : ink;
    final weight = width * (far ? pose.weight : 1);
    switch (part) {
      case MusePart.head:
        c.save();
        c.translate(points.first.dx, points.first.dy);
        c.rotate(pose.tilt * .017453292519943295);
        c.scale(pose.yaw * 1.25, 1.25);
        _head(c, muse, ink);
        c.restore();
      case MusePart.body:
        _stroke(c, points.sublist(0, 4), width * 1.1, ink);
        _stroke(
          c,
          [
            pose.parts[MusePart.farLeg]!.first,
            pose.parts[MusePart.nearLeg]!.first,
          ],
          width,
          ink,
        );
        _stroke(
          c,
          [
            pose.parts[MusePart.farArm]!.first,
            pose.parts[MusePart.nearArm]!.first,
          ],
          width,
          ink,
        );
      case MusePart.farLeg || MusePart.nearLeg:
        _stroke(c, points.sublist(0, 3), weight, color, limb: true);
        _stroke(c, points.sublist(2), 3, color);
      case MusePart.farHand when pose.beat == 'take':
        c.save();
        c.translate(points.first.dx + 1.5, points.first.dy);
        _stroke(
          c,
          const [Offset(3, -2), Offset(7, -1), Offset(11, -1)],
          3.2,
          color,
        );
        _stroke(
          c,
          const [Offset(-3, -2), Offset(0, -3), Offset(5, -2)],
          4,
          color,
        );
        for (final (x, tip) in const [(-3.0, 2.0), (1.0, 3.0), (5.0, 1.5)]) {
          _stroke(c, [Offset(x, -2), Offset(x, tip)], 2.6, color);
        }
        c.restore();
      default:
        if (part == MusePart.farArm || part == MusePart.nearArm) {
          _stroke(c, points, weight * .95, color, limb: true);
        }
        final wrist = points.last;
        if (pose.openHand && !far) {
          if (part == MusePart.nearHand) {
            _stroke(
              c,
              [const Offset(4, -30), const Offset(9, -27), wrist],
              3,
              color,
            );
          }
          _openHand(c, wrist, pose.wrist, color);
        } else {
          c.drawCircle(wrist, 3.1, Paint()..color = color);
        }
    }
  }
  c.restore();
}

void _openHand(Canvas c, Offset wrist, double angle, Color color) {
  c.save();
  c.translate(wrist.dx, wrist.dy);
  c.rotate(angle * .017453292519943295);
  c.scale(3.3);
  c.drawOval(
    Rect.fromCenter(center: const Offset(0, -.55), width: 1.64, height: 1.56),
    Paint()..color = color,
  );
  _stroke(c, const [Offset(0, .25), Offset(0, -.3)], .6, color);
  for (final (x, dx, y) in const [
    (-.42, -.36, -2.14),
    (0.0, 0.0, -2.35),
    (.42, .325, -2.1),
  ]) {
    _stroke(c, [Offset(x, -1.05), Offset(x + dx, y)], .5, color);
  }
  _stroke(c, const [Offset(-.55, -.45), Offset(-1.35, -.95)], .52, color);
  for (final (x, y, tilt) in const [(-.21, -1.12, -.06), (.21, -.98, .06)]) {
    final crease = Path()
      ..moveTo(x + tilt - .07, -1.52)
      ..lineTo(x + tilt + .07, -1.52)
      ..lineTo(x, y)
      ..close();
    c.drawPath(crease, Paint()..color = const Color(0xff121214));
  }
  c.restore();
}

void _head(Canvas c, String name, Color mask) {
  const dark = Color(0xff0e0e12),
      white = Color(0xfffafafa),
      cream = Color(0xffecceb0);
  const outline = Color(0xff535867);
  void oval(
    double x,
    double y,
    double rx,
    double ry,
    Color color, [
    Color? edge,
  ]) {
    final bounds = Rect.fromCenter(
      center: Offset(x, y),
      width: rx * 2,
      height: ry * 2,
    );
    c.drawOval(bounds, Paint()..color = color);
    if (edge != null) {
      c.drawOval(
        bounds,
        Paint()
          ..color = edge
          ..strokeWidth = .65
          ..style = PaintingStyle.stroke,
      );
    }
  }

  void tile(
    double x,
    double y,
    double w,
    double h,
    double radius,
    Color color, [
    Color? edge,
  ]) {
    final bounds = RRect.fromRectAndRadius(
      Rect.fromLTWH(x, y, w, h),
      Radius.circular(radius),
    );
    c.drawRRect(bounds, Paint()..color = color);
    if (edge != null) {
      c.drawRRect(
        bounds,
        Paint()
          ..color = edge
          ..strokeWidth = 1.15
          ..style = PaintingStyle.stroke,
      );
    }
  }

  void poly(Color color, List<double> points, [double width = 0]) {
    final path = Path()..moveTo(points[0], points[1]);
    for (var i = 2; i < points.length; i += 2) {
      path.lineTo(points[i], points[i + 1]);
    }
    if (width == 0) path.close();
    c.drawPath(
      path,
      Paint()
        ..color = color
        ..strokeWidth = width
        ..style = width == 0 ? PaintingStyle.fill : PaintingStyle.stroke,
    );
  }

  void eyes(double y, double gap, double r, [Color color = dark]) {
    oval(-gap, y, r, r, color);
    oval(gap, y, r, r, color);
  }

  switch (name) {
    case 'Blockhead':
      tile(-6.5, -4.6, 13, 9.2, 2.6, const Color(0xff162234), mask);
      eyes(-.4, 2.4, .9, const Color(0xffe8e8ec));
    case 'Robot':
      const purple = Color(0xff2c1a34);
      tile(-6, -4, 12, 8.4, 1.6, purple, mask);
      poly(mask, [0, -4, 0, -7], .6);
      oval(0, -7.3, 1.1, 1.1, mask);
      tile(-4, -1.6, 8, 2.4, 1.2, mask);
      eyes(-.4, 2, .7, purple);
    case 'One-eyed visitor':
      oval(0, 0, 5.6, 5.2, mask);
      for (final side in [-1.0, 1.0]) {
        poly(mask, [side * 2, -4.6, side * 3.2, -7.4], .6);
        oval(side * 3.2, -7.6, .9, .9, mask);
      }
      oval(0, -.4, 2.6, 2.6, white);
      oval(.4, -.2, 1.2, 1.2, dark);
      poly(const Color(0xff14462d), [-1.6, 3.2, 0, 3.8, 1.6, 3.2], .4);
    case 'Little monster':
      for (final side in [-1.0, 1.0]) {
        poly(const Color(0xfffae0aa), [
          side * 4.6,
          -2.6,
          side * 6.4,
          -7.6,
          side * 1.8,
          -4.4,
        ]);
      }
      tile(-5.8, -4.6, 11.6, 9.4, 3.2, mask);
      eyes(-.8, 2.4, 1.3, white);
      eyes(-.6, 2.4, .6);
      poly(white, [-2.4, 2, 2.4, 2, 1.2, 3.6, 0, 2.4, -1.2, 3.6]);
    case 'Astronaut':
      oval(0, 0, 6.2, 6, mask, outline);
      tile(-4.4, -3.2, 8.8, 5.8, 2.6, const Color(0xff1a2846));
      poly(const Color(0xff78aaff), [-3, -1.8, -1.2, -2.4], .5);
      eyes(0, 1.9, .7, white);
      poly(mask, [5.4, -3.4, 7, -6.4], .5);
      oval(7, -6.8, .9, .9, const Color(0xffff5a50));
    case 'Ninja':
      const band = Color(0xffd63c3c);
      oval(0, 0, 5.6, 5.4, mask, const Color(0xff697083));
      tile(-4.8, -2.2, 9.6, 2.8, 1.3, cream);
      eyes(-.8, 2.1, .75);
      poly(band, [4.6, -3, 9.4, -5.6, 8, -2.6]);
      poly(band, [4.6, -2.6, 9.8, -1.4, 7.6, .2]);
      tile(-5.5, -3.65, 11, 1.45, .5, band);
    case 'Owl':
      for (final side in [-1.0, 1.0]) {
        poly(mask, [side * 5.4, -3, side * 5.8, -7.2, side * 2, -4.6]);
      }
      oval(0, 0, 5.8, 5.4, mask);
      for (final x in [-2.5, 2.5]) {
        oval(x, -.8, 2.5, 2.5, const Color(0xfffaf4e4));
      }
      eyes(-.8, 2.5, 1.1);
      poly(const Color(0xfffab43c), [-1.1, .9, 1.1, .9, 0, 3]);
    case 'Frog':
      for (final x in [-3.2, 3.2]) {
        oval(x, -3.8, 2.5, 2.5, mask);
      }
      oval(0, .4, 6.4, 4.6, mask);
      for (final x in [-3.2, 3.2]) {
        oval(x, -3.9, 1.5, 1.5, white);
      }
      eyes(-3.9, 3.2, .75);
      poly(const Color(0xff1e501e), [-3.4, 1.4, 0, 2.6, 3.4, 1.4], .45);
    case 'Fox':
      for (final side in [-1.0, 1.0]) {
        poly(mask, [side * 5.6, -1.6, side * 5.4, -8, side * 1.2, -4]);
      }
      poly(mask, [-6.4, -2, 6.4, -2, 0, 5.4]);
      oval(0, -2, 6.4, 3.4, mask);
      poly(const Color(0xfffcf4e8), [-3.4, 1, 3.4, 1, 0, 5.4]);
      eyes(-1.4, 2.6, .85);
      oval(0, 4.6, .9, .75, dark);
    case 'Wizard':
      poly(mask, [-6.6, -2.4, 6.6, -2.4, 1.4, -12]);
      tile(-7.8, -3.2, 15.6, 1.6, .8, mask);
      oval(.6, -6.4, .9, .9, const Color(0xfffad646));
      oval(0, .6, 4.8, 4.4, cream);
      eyes(-.2, 2, .75);
      poly(const Color(0xfff4f4f8), [-4.6, 1.6, 4.6, 1.6, 0, 9]);
    default:
      oval(0, 0, 5.6, 5.6, mask, outline);
      eyes(-.28, 2.016, .952);
  }
}
