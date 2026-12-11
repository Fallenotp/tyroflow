import 'package:flutter/material.dart';

import 'generated/controls.dart';
import 'generated/palette.dart';

Map<String, Color> colorsOf(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? darkColors : lightColors;

String controlLabel(String id, [String? fallback]) =>
    sourceControls[id]?.$1 ?? fallback ?? id;

String controlHint(String id, [String fallback = '']) {
  final hint = sourceControls[id]?.$2 ?? '';
  return hint.isEmpty ? fallback : hint;
}

class QuietButton extends StatelessWidget {
  const QuietButton({
    required this.id,
    required this.icon,
    required this.onPressed,
    this.label,
    this.size = 36,
    this.glyph = 16,
    this.filled = false,
    super.key,
  });

  final String id;
  final IconData icon;
  final VoidCallback? onPressed;
  final String? label;
  final double size;
  final double glyph;
  final bool filled;

  @override
  Widget build(BuildContext context) {
    final colors = colorsOf(context);
    return Tooltip(
      message: label ?? controlLabel(id),
      child: IconButton(
        key: ValueKey(id),
        onPressed: onPressed,
        iconSize: glyph,
        style: IconButton.styleFrom(
          minimumSize: Size.square(size),
          fixedSize: Size.square(size),
          padding: EdgeInsets.zero,
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          foregroundColor: colors['muted'],
          backgroundColor: filled ? colors['chip'] : null,
        ),
        icon: Icon(icon),
      ),
    );
  }
}
