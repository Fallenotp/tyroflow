import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'generated/palette.dart';
import 'helper_origin.dart';
import 'offline_plans.dart';
import 'reader_appearance.dart';
import 'reader_preferences.dart';
import 'shell.dart';

void main() => runApp(const TyroflowApp());

class TyroflowApp extends StatefulWidget {
  const TyroflowApp({this.readerPreferences, this.offlinePlans, super.key});

  final ReaderPreferences? readerPreferences;
  final OfflinePlans? offlinePlans;

  @override
  State<TyroflowApp> createState() => _TyroflowAppState();
}

class _TyroflowAppState extends State<TyroflowApp> {
  final reader = ValueNotifier(const ReaderAppearance());
  late final preferences = widget.readerPreferences ?? ReaderPreferences();
  late final offlinePlans = widget.offlinePlans ?? OfflinePlans();

  @override
  void initState() {
    super.initState();
    unawaited(_restoreReader());
  }

  Future<void> _restoreReader() async {
    final defaultValue = reader.value;
    final saved = await preferences.load();
    if (mounted && identical(reader.value, defaultValue)) reader.value = saved;
  }

  void _updateReader(ReaderAppearance next) {
    reader.value = next;
    unawaited(preferences.save(next));
  }

  @override
  void dispose() {
    reader.dispose();
    super.dispose();
  }

  Uri? get helperOrigin {
    const configured = String.fromEnvironment('TYROFLOW_HELPER_URL');
    if (configured.isNotEmpty) return helperOriginOf(configured);
    if (!kIsWeb ||
        !Uri.base.hasAuthority ||
        !const {'http', 'https'}.contains(Uri.base.scheme))
      return null;
    return helperOriginOf(Uri.base.origin);
  }

  ThemeData appearance(Brightness brightness, Map<String, Color> colors) {
    final base = ThemeData(
      colorScheme:
          ColorScheme.fromSeed(
            seedColor: colors['accent']!,
            brightness: brightness,
          ).copyWith(
            primary: colors['accent'],
            surface: colors['panel'],
            onSurface: colors['text'],
            outline: colors['hair'],
          ),
      scaffoldBackgroundColor: colors['panel'],
      fontFamily: 'Nunito',
      visualDensity: VisualDensity.standard,
      inputDecorationTheme: InputDecorationTheme(
        isDense: true,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
    return base.copyWith(
      textTheme: base.textTheme.apply(
        bodyColor: colors['text'],
        displayColor: colors['text'],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: reader,
    builder: (context, value, _) => MaterialApp(
      title: 'Tyroflow',
      debugShowCheckedModeBanner: false,
      themeMode: ThemeMode.values.byName(value.theme.name),
      theme: appearance(Brightness.light, lightColors),
      darkTheme: appearance(Brightness.dark, darkColors),
      builder: (context, child) {
        final media = MediaQuery.of(context);
        return MediaQuery(
          data: media.copyWith(
            disableAnimations: media.disableAnimations || !value.playful,
          ),
          child: child!,
        );
      },
      home: TyroflowShell(
        changeTheme: (next) => _updateReader(
          reader.value.copyWith(
            theme: AppearanceTheme.values.byName(next.name),
          ),
        ),
        reader: reader,
        changeReader: _updateReader,
        helperOrigin: helperOrigin,
        offlinePlans: offlinePlans,
      ),
    ),
  );
}
