import 'dart:convert';
import 'dart:io';
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/muse_art.dart';
import 'package:tyroflow/muse_pose.dart';

const _parts = {
  MusePart.body: 'body',
  MusePart.head: 'head',
  MusePart.farArm: 'arm0',
  MusePart.nearArm: 'arm1',
  MusePart.farLeg: 'leg0',
  MusePart.nearLeg: 'leg1',
  MusePart.farHand: 'hand0',
  MusePart.nearHand: 'hand1',
};

const _faces = {
  MuseFacing.front: 'front',
  MuseFacing.right: 'side right',
  MuseFacing.left: 'side left',
  MuseFacing.quarter: 'three-quarter',
};

Matcher _reference(Object? value) => switch (value) {
  num value => closeTo(value, 1e-9),
  List<Object?> value => orderedEquals(value.map(_reference)),
  _ => equals(value),
};

void main() {
  final rows = File('test/fixtures/muse-reference.jsonl').readAsLinesSync();
  final palette = (jsonDecode(rows.first) as Map)['palette'] as Map;

  for (final clip in MuseClip.values) {
    test('${clip.name} matches every approved sample pose', () {
      final frames = rows
          .skip(1)
          .map((line) => jsonDecode(line) as Map<String, dynamic>)
          .where((row) => row['clip'] == clip.index)
          .toList();
      expect(frames, hasLength(clip.frames));
      final differences = <String>[];
      for (final (i, reference) in frames.indexed) {
        final p = clip.pose(i);
        final values = {
          'frame': p.frame,
          'beat': p.beat,
          'face': _faces[p.facing],
          'end': p.end,
          'exit': p.exit,
          'x': p.origin.dx,
          'y': p.origin.dy,
          'scale': p.scale,
          'rotation': p.rotation,
          'tilt': p.tilt,
          'wrist': p.wrist,
          'yaw': p.yaw,
          'open': p.openHand,
          'shade': p.shade,
          'weight': p.weight,
          'bend': p.kneeSigns,
          'fold': p.elbowFolds.map((x) => x < 0 ? -1 : 1).toList(),
          'order': p.order.map((part) => _parts[part]).toList(),
          'ground': p.ground,
          'air': p.airborne,
          'line': p.rope,
          'pins': p.pins.values.toList(),
          for (final entry in p.parts.entries)
            _parts[entry.key]!: [
              for (final q in entry.value) [q.dx, q.dy],
            ],
        };
        expect(
          p.pins.keys.map((key) => '$key'),
          (reference['pins'] as Map).keys,
        );
        for (final entry in values.entries) {
          final key = entry.key;
          final expected = switch (key) {
            'pins' => (reference['pins'] as Map).values.toList(),
            'air' => reference[key] ?? false,
            'line' => reference[key] ?? const [],
            _ =>
              _parts.containsValue(key)
                  ? reference['parts'][key]
                  : reference[key],
          };
          if (!_reference(expected).matches(entry.value, {})) {
            differences.add('${clip.name} frame $i $key');
          }
        }
      }
      expect(
        differences.take(12),
        isEmpty,
        reason: '${differences.length} field differences',
      );
    });
  }

  test('every approved head draws its reference colour', () async {
    expect(museColors.keys, orderedEquals(palette.keys));
    for (final entry in museColors.entries) {
      final expected =
          0xff000000 |
          int.parse((palette[entry.key] as String).substring(1), radix: 16);
      expect(entry.value.toARGB32(), expected, reason: entry.key);
      final recorder = PictureRecorder();
      final canvas = Canvas(recorder)..scale(3);
      final pose = MuseClip.peek.pose(35)..origin = const Offset(25, 44);
      drawMuse(canvas, pose, entry.key);
      final picture = recorder.endRecording();
      final image = await picture.toImage(150, 150);
      final pixels = (await image.toByteData())!;
      var matching = 0;
      for (var offset = 0; offset < pixels.lengthInBytes; offset += 4) {
        if (pixels.getUint32(offset) == ((expected & 0xffffff) << 8 | 0xff)) {
          matching++;
        }
      }
      image.dispose();
      picture.dispose();
      expect(matching, greaterThan(5), reason: entry.key);
    }
  });
}
