import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/main.dart';
import 'package:tyroflow/reader_preferences.dart';

void main() {
  testWidgets('the first-run tour can set motion and stays dismissed', (
    tester,
  ) async {
    String? saved;
    final preferences = ReaderPreferences(
      read: () async => saved,
      write: (value) async => saved = value,
    );
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(TyroflowApp(readerPreferences: preferences));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('btn-chat')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('chat-settings-toggle')));
    await tester.pumpAndSettle();
    final offer = find.byKey(const ValueKey('set-tour'));
    await tester.ensureVisible(offer);
    expect(offer.hitTestable(), findsOneWidget);
    await tester.tap(offer);
    await tester.pumpAndSettle();
    expect(find.text('Talk here'), findsOneWidget);
    for (var i = 0; i < 4; i++) {
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.text('Calm'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    expect(jsonDecode(saved!)['playful'], false);
    expect(jsonDecode(saved!)['tourSeen'], true);
    expect(find.byKey(const ValueKey('tour-offer')), findsNothing);
  });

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
