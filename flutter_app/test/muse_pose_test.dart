import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/muse_art.dart';
import 'package:tyroflow/muse_names.dart';
import 'package:tyroflow/muse_pose.dart';

double bend(List<Offset> part) {
  final upper = part[1] - part[0];
  final lower = part[2] - part[1];
  final dot = upper.dx * lower.dx + upper.dy * lower.dy;
  return math.acos((dot / (upper.distance * lower.distance)).clamp(-1.0, 1.0)) *
      180 /
      math.pi;
}

void main() {
  for (final clip in MuseClip.values) {
    test('${clip.name} checks every pose against the rig and exit rules', () {
      for (var frame = 0; frame < clip.frames; frame++) {
        final pose = clip.pose(frame);
        final reason = '${clip.name} frame $frame (${pose.beat})';
        expect(
          pose.exit,
          inInclusiveRange(frame, math.min(frame + 3, pose.end)),
          reason: reason,
        );
        expect(
          pose.order.every(
            (part) => pose.parts[part]!.every((p) => p.isFinite),
          ),
          isTrue,
          reason: reason,
        );
        final body = pose.parts[MusePart.body]!;
        for (final (i, length) in [9, 10, 6, 7].indexed) {
          expect(
            (body[i + 1] - body[i]).distance,
            closeTo(length, 1e-8),
            reason: reason,
          );
        }
        expect(pose.spine[0], inInclusiveRange(-35, 25), reason: reason);
        expect(pose.spine[1], inInclusiveRange(-30, 25), reason: reason);
        expect(pose.spine[2], inInclusiveRange(-50, 60), reason: reason);
        for (final part in [
          MusePart.farArm,
          MusePart.nearArm,
          MusePart.farLeg,
          MusePart.nearLeg,
        ]) {
          final points = pose.parts[part]!;
          final arm = part == MusePart.farArm || part == MusePart.nearArm;
          final length = arm ? 9.5 : 11.0;
          expect(
            (points[1] - points[0]).distance,
            closeTo(length, 1e-8),
            reason: reason,
          );
          expect(
            (points[2] - points[1]).distance,
            closeTo(length, 1e-8),
            reason: reason,
          );
          if (pose.order.contains(part)) {
            expect(
              bend(points),
              lessThanOrEqualTo(arm ? 145.000001 : 140.000001),
              reason: reason,
            );
          }
        }
        if (pose.order.contains(MusePart.body)) {
          expect(pose.order, fullMuse, reason: reason);
          if (pose.facing != MuseFacing.front) {
            expect(pose.shade, inInclusiveRange(.70, .85), reason: reason);
            expect(pose.weight, inInclusiveRange(.90, .95), reason: reason);
          }
        }
        for (final pin in pose.pins.entries) {
          if (pose.scale == 0) continue;
          final leg =
              pose.parts[pin.key == 0 ? MusePart.farLeg : MusePart.nearLeg]!;
          final bottom =
              pose.origin.dy + math.max(leg[2].dy, leg[3].dy) * pose.scale;
          expect(
            bottom,
            closeTo(pose.ground! - 1.5 * pose.scale, .55),
            reason: reason,
          );
        }
      }
    });
  }

  test(
    'peek keeps the approved four beats and draws only whole visible parts',
    () {
      final clip = MuseClip.peek;
      expect(clip.pose(35).order, [MusePart.head]);
      expect(clip.pose(91).order, [MusePart.head, MusePart.farHand]);
      final hang = clip.pose(164);
      expect(hang.facing, MuseFacing.right);
      expect(hang.rotation, closeTo(math.pi, .3));
      expect(hang.parts[MusePart.nearArm], isNot(hang.parts[MusePart.farArm]));
      final wave = clip.pose(230);
      expect(wave.order, [MusePart.head, MusePart.nearHand]);
      expect(wave.openHand, isTrue);
      expect(clip.pose(259).order, isEmpty);
      expect(museColors.keys, orderedEquals(approvedMuses));
      expect(museColors.values.toSet().length, approvedMuses.length);
    },
  );
}
