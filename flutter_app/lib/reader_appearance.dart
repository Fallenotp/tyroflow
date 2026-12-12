enum AppearanceTheme {
  system('Device'),
  light('Light'),
  dark('Dark');

  const AppearanceTheme(this.label);
  final String label;
}

enum ReaderFont {
  round('Rounded', 'Nunito'),
  system('System', 'sans-serif'),
  serif('Serif', 'serif'),
  mono('Typewriter', 'monospace');

  const ReaderFont(this.label, this.family);
  final String label;
  final String family;
}

enum ReaderSpacing {
  compact('Compact', 'compact', 1.3),
  normal('Default', 'default', 1.5),
  relaxed('Relaxed', 'relaxed', 1.75);

  const ReaderSpacing(this.label, this.value, this.height);
  final String label;
  final String value;
  final double height;
}

class ReaderAppearance {
  const ReaderAppearance({
    this.theme = AppearanceTheme.system,
    this.size = 1,
    this.font = ReaderFont.round,
    this.spacing = ReaderSpacing.normal,
    this.playful = true,
  });

  factory ReaderAppearance.fromMap(Map<String, Object?> saved) {
    final value = saved['size'];
    final spacing = saved['spacing'];
    final playful = saved['playful'];
    return ReaderAppearance(
      theme:
          AppearanceTheme.values.asNameMap()[saved['theme']] ??
          AppearanceTheme.system,
      size: value is num && value.isFinite
          ? value.clamp(.8, 1.5).toDouble()
          : 1,
      font: ReaderFont.values.asNameMap()[saved['font']] ?? ReaderFont.round,
      spacing: ReaderSpacing.values.firstWhere(
        (style) => style.value == spacing,
        orElse: () => ReaderSpacing.normal,
      ),
      playful: playful is bool ? playful : true,
    );
  }

  final AppearanceTheme theme;
  final double size;
  final ReaderFont font;
  final ReaderSpacing spacing;
  final bool playful;

  ReaderAppearance copyWith({
    AppearanceTheme? theme,
    double? size,
    ReaderFont? font,
    ReaderSpacing? spacing,
    bool? playful,
  }) => ReaderAppearance(
    theme: theme ?? this.theme,
    size: size?.clamp(.8, 1.5).toDouble() ?? this.size,
    font: font ?? this.font,
    spacing: spacing ?? this.spacing,
    playful: playful ?? this.playful,
  );

  Map<String, Object?> toMap() => {
    'theme': theme.name,
    'size': size,
    'font': font.name,
    'spacing': spacing.value,
    'playful': playful,
  };
}
