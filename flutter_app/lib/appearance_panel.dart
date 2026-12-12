import 'package:flutter/material.dart';

import 'muse_names.dart';
import 'reader_appearance.dart';

class AppearancePanel extends StatelessWidget {
  const AppearancePanel({
    required this.value,
    required this.change,
    this.tour,
    super.key,
  });

  final ReaderAppearance value;
  final ValueChanged<ReaderAppearance> change;
  final VoidCallback? tour;

  Widget _row(String label, Widget control, {double width = 210}) =>
      LayoutBuilder(
        builder: (context, constraints) => constraints.maxWidth < width + 92
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [Text(label), const SizedBox(height: 5), control],
              )
            : Row(
                children: [
                  Expanded(child: Text(label)),
                  SizedBox(width: width, child: control),
                ],
              ),
      );

  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SwitchListTile(
          key: const ValueKey('set-fewer-panels'),
          title: const Text(
            'Show fewer panels at once and keep the rest on the back',
          ),
          contentPadding: EdgeInsets.zero,
          value: value.fewerPanels,
          onChanged: (next) => change(value.copyWith(fewerPanels: next)),
        ),
        const Divider(),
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
        SwitchListTile(
          key: const ValueKey('set-acts'),
          title: const Text('Show a muse during longer waits'),
          contentPadding: EdgeInsets.zero,
          value: value.showMuse,
          onChanged: (next) => change(value.copyWith(showMuse: next)),
        ),
        const Divider(),
        Row(
          children: [
            const Expanded(child: Text('Pick your muse')),
            DropdownButton<String>(
              key: const ValueKey('muse-choice'),
              value: value.muse,
              items: [
                for (final muse in approvedMuses)
                  DropdownMenuItem(value: muse, child: Text(muse)),
              ],
              onChanged: (muse) {
                if (muse != null) change(value.copyWith(muse: muse));
              },
            ),
          ],
        ),
        const Divider(),
        if (tour != null) ...[
          Row(
            children: [
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('The tour'),
                    Text(
                      'A one-minute walk round the screen, with a few choices to make on the way.',
                      style: TextStyle(fontSize: 12),
                    ),
                  ],
                ),
              ),
              OutlinedButton(
                key: const ValueKey('set-tour'),
                onPressed: tour,
                child: const Text('Take the tour'),
              ),
            ],
          ),
          const Divider(),
        ],
        _row(
          'Theme',
          SegmentedButton<AppearanceTheme>(
            showSelectedIcon: false,
            segments: [
              for (final theme in AppearanceTheme.values)
                ButtonSegment(
                  value: theme,
                  label: Text(
                    theme.label,
                    key: ValueKey('theme-${theme.name}'),
                  ),
                ),
            ],
            selected: {value.theme},
            onSelectionChanged: (next) =>
                change(value.copyWith(theme: next.single)),
          ),
        ),
        const Divider(),
        _row(
          'Text size',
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
        _row(
          'Line spacing',
          SegmentedButton<ReaderSpacing>(
            showSelectedIcon: false,
            style: SegmentedButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 8),
            ),
            segments: [
              for (final spacing in ReaderSpacing.values)
                ButtonSegment(
                  value: spacing,
                  label: Text(
                    spacing.label,
                    key: ValueKey('spacing-${spacing.value}'),
                    maxLines: 1,
                  ),
                ),
            ],
            selected: {value.spacing},
            onSelectionChanged: (next) =>
                change(value.copyWith(spacing: next.single)),
          ),
          width: 255,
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

  static ReaderAppearance of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<_ReaderLook>()?.value ??
      const ReaderAppearance();

  static String museOf(BuildContext context) => of(context).muse;

  static double spacingOf(BuildContext context, double fallback) =>
      context
          .dependOnInheritedWidgetOfExactType<_ReaderLook>()
          ?.value
          .spacing
          .height ??
      fallback;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final current = Theme.of(context);
    final font = value.font.family;
    return _ReaderLook(
      value: value,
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
  const _ReaderLook({required this.value, required super.child});

  final ReaderAppearance value;

  @override
  bool updateShouldNotify(_ReaderLook oldWidget) => value != oldWidget.value;
}
