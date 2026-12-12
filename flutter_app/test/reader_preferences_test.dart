import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/main.dart';
import 'package:tyroflow/reader_preferences.dart';

void main() {
  testWidgets('appearance preferences are restored and changed locally', (
    tester,
  ) async {
    var saved = '{"theme":"dark","size":1.15,"spacing":"compact"}';
    final preferences = ReaderPreferences(
      read: () async => saved,
      write: (value) async {
        saved = value;
      },
    );
    await tester.pumpWidget(TyroflowApp(readerPreferences: preferences));
    await tester.pumpAndSettle();
    expect(
      tester.widget<MaterialApp>(find.byType(MaterialApp)).themeMode,
      ThemeMode.dark,
    );
    await tester.tap(find.byKey(const ValueKey('btn-theme')));
    await tester.pumpAndSettle();
    expect(jsonDecode(saved)['theme'], 'light');
    expect(jsonDecode(saved)['size'], 1.15);
  });
}
