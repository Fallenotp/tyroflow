import 'package:flutter/material.dart';

import 'reader_appearance.dart';

class AppearancePanel extends StatelessWidget {
  const AppearancePanel({required this.value, required this.change, super.key});

  final ReaderAppearance value;
  final ValueChanged<ReaderAppearance> change;

  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SwitchListTile(
          key: const ValueKey('set-playful'),
          title: const Text('Playful motion'),
          subtitle: const Text(
            'Turn off the extra movement if you prefer the calmer version.',
          ),
          contentPadding: EdgeInsets.zero,
          value: value.playful,
          onChanged: (next) => change(value.copyWith(playful: next)),
        ),
        const Divider(),
        const Text('Theme'),
        const SizedBox(height: 5),
        SegmentedButton<AppearanceTheme>(
          showSelectedIcon: false,
          segments: [
            for (final theme in AppearanceTheme.values)
              ButtonSegment(
                value: theme,
                label: Text(theme.label, key: ValueKey('theme-${theme.name}')),
              ),
          ],
          selected: {value.theme},
          onSelectionChanged: (next) =>
              change(value.copyWith(theme: next.single)),
        ),
        const Divider(),
        Text('Text size', style: TextStyle(color: muted)),
        Row(
          children: [
            const Text('A'),
            Expanded(
              child: Slider(
                key: const ValueKey('text-size'),
                min: .8,
                max: 1.5,
                divisions: 14,
                value: value.size,
                onChanged: (size) => change(value.copyWith(size: size)),
              ),
            ),
            const Text('A', style: TextStyle(fontSize: 20)),
          ],
        ),
        const Divider(),
        Row(
          children: [
            const Expanded(child: Text('Font')),
            DropdownButton<ReaderFont>(
              key: const ValueKey('text-font'),
              value: value.font,
              items: [
                for (final font in ReaderFont.values)
                  DropdownMenuItem(value: font, child: Text(font.label)),
              ],
              onChanged: (font) {
                if (font != null) change(value.copyWith(font: font));
              },
            ),
          ],
        ),
        const Divider(),
        const Text('Line spacing'),
        const SizedBox(height: 5),
        SegmentedButton<ReaderSpacing>(
          showSelectedIcon: false,
          segments: [
            for (final spacing in ReaderSpacing.values)
              ButtonSegment(
                value: spacing,
                label: Text(
                  spacing.label,
                  key: ValueKey('spacing-${spacing.value}'),
                ),
              ),
          ],
          selected: {value.spacing},
          onSelectionChanged: (next) =>
              change(value.copyWith(spacing: next.single)),
        ),
        TextButton.icon(
          key: const ValueKey('text-reset'),
          onPressed: () => change(
            value.copyWith(
              size: 1,
              font: ReaderFont.round,
              spacing: ReaderSpacing.normal,
            ),
          ),
          icon: const Icon(Icons.refresh, size: 16),
          label: const Text('Reset text settings'),
        ),
        Text(
          'Text size and spacing change the chat, the step panel, the written plan and the scratch pad. The chart has its own zoom.',
          style: TextStyle(color: muted, fontSize: 13),
        ),
      ],
    );
  }
}

class ReaderAppearanceView extends StatelessWidget {
  const ReaderAppearanceView({
    required this.value,
    required this.child,
    super.key,
  });

  final ReaderAppearance value;
  final Widget child;

  static double spacingOf(BuildContext context, double fallback) =>
      context.dependOnInheritedWidgetOfExactType<_ReaderLook>()?.spacing ??
      fallback;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final current = Theme.of(context);
    final font = value.font.family;
    return _ReaderLook(
      spacing: value.spacing.height,
      child: MediaQuery(
        data: media.copyWith(
          textScaler: TextScaler.linear(
            value.size * media.textScaler.scale(16) / 16,
          ),
        ),
        child: Theme(
          data: current.copyWith(
            textTheme: current.textTheme.apply(
              fontFamily: font,
              heightFactor: value.spacing.height / ReaderSpacing.normal.height,
            ),
          ),
          child: DefaultTextStyle.merge(
            style: TextStyle(fontFamily: font, height: value.spacing.height),
            child: child,
          ),
        ),
      ),
    );
  }
}

class _ReaderLook extends InheritedWidget {
  const _ReaderLook({required this.spacing, required super.child});

  final double spacing;

  @override
  bool updateShouldNotify(_ReaderLook oldWidget) =>
      spacing != oldWidget.spacing;
}
