import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'muse_art.dart';
import 'muse_pose.dart';

List<Offset> musePeekAnchors(List<Rect> rows, Size window, double scale) {
  for (var i = 0; i + 4 < rows.length; i++) {
    final take = rows.sublist(i, i + 5);
    final [top, eyes, side, _, bottom] = take;
    final above = i > 0 ? rows[i - 1].bottom : 0;
    final below = i + 5 < rows.length ? rows[i + 5].top : window.height;
    if (top.top - above < 24 * scale ||
        eyes.top - top.bottom < 15 * scale ||
        window.width - side.right < 27 * scale ||
        below - bottom.bottom < 55 * scale) {
      continue;
    }
    if (!take.indexed.every((entry) {
      final (index, row) = entry;
      return row.width >= 48 * scale &&
          row.left >= 0 &&
          row.right <= window.width &&
          (index == 0 || row.top >= take[index - 1].bottom);
    })) {
      continue;
    }
    return [
      Offset(eyes.left + eyes.width * .57, eyes.top),
      side.bottomRight,
      Offset(bottom.left + bottom.width * .55, bottom.bottom),
      Offset(top.left + top.width * .37, top.top),
    ];
  }
  return const [];
}

class MusePeek extends StatefulWidget {
  const MusePeek({
    required this.muse,
    required this.anchors,
    required this.scale,
    required this.playing,
    super.key,
  });

  final String muse;
  final List<Offset> Function() anchors;
  final double scale;
  final bool playing;

  @override
  State<MusePeek> createState() => _MusePeekState();
}

class _MusePeekState extends State<MusePeek>
    with SingleTickerProviderStateMixin {
  late final clock = AnimationController.unbounded(vsync: this);
  static const clip = MuseClip.peek;
  int? departing;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      clock.value = 0;
    } else if (widget.playing && !clock.isAnimating && clock.value == 0) {
      _start();
    }
  }

  void _start() {
    departing = null;
    clock.value = 0;
    clock.animateTo(clip.frames.toDouble(), duration: _time(clip.frames));
  }

  Duration _time(int frames) =>
      Duration(microseconds: (frames * 1000000 / museFps).round());

  @override
  void didUpdateWidget(MusePeek oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.playing == oldWidget.playing ||
        MediaQuery.disableAnimationsOf(context))
      return;
    if (widget.playing) {
      _start();
    } else if (clock.isAnimating) {
      final pose = clip.pose(clock.value.floor());
      if (pose.order.isEmpty || widget.anchors().length != 4) {
        clock.stop();
        clock.value = clip.frames.toDouble();
      } else {
        departing = pose.exit;
        clock.animateTo(
          pose.exit + 5,
          duration: _time(pose.exit - pose.frame + 5),
        );
      }
    }
  }

  @override
  void dispose() {
    clock.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return const SizedBox.expand();
    return AnimatedBuilder(
      animation: clock,
      child: IgnorePointer(
        child: RepaintBoundary(
          child: CustomPaint(
            key: const ValueKey('stick-stage'),
            painter: _PeekPainter(
              clock,
              widget.muse,
              widget.anchors,
              widget.scale,
              Theme.of(context).colorScheme.primary,
              () => departing,
            ),
            child: const SizedBox.expand(),
          ),
        ),
      ),
      builder: (context, child) =>
          clock.isAnimating ? child! : const SizedBox.expand(),
    );
  }
}

class _PeekPainter extends CustomPainter {
  _PeekPainter(
    this.clock,
    this.muse,
    this.anchors,
    this.scale,
    this.accent,
    this.departing,
  ) : super(repaint: clock);

  final Animation<double> clock;
  final String muse;
  final List<Offset> Function() anchors;
  final double scale;
  final Color accent;
  final int? Function() departing;

  @override
  void paint(Canvas canvas, Size size) {
    final exit = departing();
    if (clock.value >= MuseClip.peek.frames ||
        (exit != null && clock.value >= exit + 5))
      return;
    final frame =
        (exit == null ? clock.value : clock.value.clamp(0.0, exit.toDouble()))
            .floor();
    final pose = MuseClip.peek.pose(frame);
    if (pose.order.isEmpty) return;

    final points = anchors();
    if (points.length != 4) return;
    final (anchor, sampleOrigin) = switch (pose.beat) {
      'peek' => (points[0], const Offset(145, 62)),
      'take' => (points[1], const Offset(158, 96)),
      'hang' => (points[2], const Offset(126, 140)),
      _ => (points[3], const Offset(99, 26)),
    };
    pose.origin -= sampleOrigin;
    if (exit != null && clock.value > exit) {
      final withdraw = (clock.value - exit) / 5;
      final head = pose.parts[MusePart.head]!.first * pose.scale;
      final cosine = math.cos(pose.rotation);
      final sine = math.sin(pose.rotation);
      pose.origin +=
          Offset(
            head.dx * cosine - head.dy * sine,
            head.dx * sine + head.dy * cosine,
          ) *
          withdraw;
      pose.scale *= 1 - withdraw;
    }
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    canvas.translate(anchor.dx, anchor.dy);
    canvas.scale(scale);
    if (pose.beat == 'hang') {
      canvas.drawLine(
        const Offset(0, -5),
        Offset.zero,
        Paint()
          ..strokeWidth = 1.5
          ..color = accent,
      );
    }
    drawMuse(canvas, pose, muse);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PeekPainter oldDelegate) => true;
}
