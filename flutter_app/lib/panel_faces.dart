import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'panel_layout.dart';

class PanelFaces extends StatefulWidget {
  const PanelFaces({required this.face, required this.children, super.key});

  final Panel face;
  final Map<Panel, Widget> children;

  @override
  State<PanelFaces> createState() => _PanelFacesState();
}

class _PanelFacesState extends State<PanelFaces>
    with SingleTickerProviderStateMixin {
  late final AnimationController turn = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 180),
    value: 1,
  );
  Panel? departing;

  @override
  void didUpdateWidget(PanelFaces oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.face == widget.face) return;
    if (widget.children.containsKey(oldWidget.face) &&
        widget.children.containsKey(widget.face) &&
        !MediaQuery.disableAnimationsOf(context)) {
      departing = oldWidget.face;
      turn.forward(from: 0);
    } else {
      turn.value = 1;
    }
  }

  @override
  void dispose() {
    turn.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: turn,
    builder: (context, _) {
      final progress = MediaQuery.disableAnimationsOf(context)
          ? 1.0
          : Curves.easeInOut.transform(turn.value);
      final leaving = progress < .5 && widget.children.containsKey(departing);
      final shown = leaving ? departing : widget.face;
      final angle = progress == 1
          ? 0.0
          : math.pi * (leaving ? progress : progress - 1);
      return Transform(
        alignment: Alignment.center,
        transform: Matrix4.identity()
          ..setEntry(3, 2, angle == 0 ? 0 : .001)
          ..rotateY(angle),
        child: Stack(
          fit: StackFit.expand,
          children: [
            for (final entry in widget.children.entries)
              Offstage(
                key: ValueKey(entry.key),
                offstage: entry.key != shown,
                child: ExcludeSemantics(
                  excluding: entry.key != widget.face,
                  child: ExcludeFocus(
                    excluding: entry.key != widget.face,
                    child: IgnorePointer(
                      ignoring: entry.key != widget.face,
                      child: entry.value,
                    ),
                  ),
                ),
              ),
          ],
        ),
      );
    },
  );
}
