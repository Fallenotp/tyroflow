import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'generated/palette.dart';
import 'reader_appearance.dart';
import 'shell.dart';

void main() => runApp(const TyroflowApp());

class TyroflowApp extends StatefulWidget {
  const TyroflowApp({super.key});

  @override
  State<TyroflowApp> createState() => _TyroflowAppState();
}

class _TyroflowAppState extends State<TyroflowApp> {
  final reader = ValueNotifier(const ReaderAppearance());

  @override
  void dispose() {
    reader.dispose();
    super.dispose();
  }

  Uri? get helperOrigin {
    const configured = String.fromEnvironment('TYROFLOW_HELPER_URL');
    final uri = configured.isEmpty
        ? (kIsWeb ? Uri.base : null)
        : Uri.tryParse(configured);
    return uri != null &&
            uri.hasAuthority &&
            uri.userInfo.isEmpty &&
            (uri.scheme == 'http' || uri.scheme == 'https')
        ? uri
        : null;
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
        changeTheme: (next) => reader.value = reader.value.copyWith(
          theme: AppearanceTheme.values.byName(next.name),
        ),
        reader: reader,
        helperOrigin: helperOrigin,
      ),
    ),
  );
}
