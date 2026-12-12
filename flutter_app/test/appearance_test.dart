import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/main.dart';

Finder byId(String id) => find.byKey(ValueKey(id));

void main() {
  testWidgets('reading preferences are scoped to reading panels', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 844);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    await tester.pumpWidget(const TyroflowApp());
    await tester.pumpAndSettle();

    await tester.tap(byId('btn-chat'));
    await tester.pumpAndSettle();
    await tester.tap(byId('chat-settings-toggle'));
    await tester.pumpAndSettle();
    expect(byId('settings'), findsOneWidget);

    await tester.ensureVisible(byId('theme-dark'));
    await tester.tap(byId('theme-dark'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<MaterialApp>(find.byType(MaterialApp)).themeMode,
      ThemeMode.dark,
    );
    await tester.ensureVisible(byId('set-playful'));
    await tester.tap(byId('set-playful'));
    await tester.pumpAndSettle();
    expect(tester.widget<SwitchListTile>(byId('set-playful')).value, false);

    await tester.ensureVisible(byId('set-acts'));
    await tester.tap(byId('set-acts'));
    await tester.pumpAndSettle();
    expect(tester.widget<SwitchListTile>(byId('set-acts')).value, false);

    final slider = byId('text-size');
    await tester.ensureVisible(slider);
    await tester.drag(slider, const Offset(85, 0));
    await tester.pumpAndSettle();
    final readingSize = tester.widget<Slider>(slider).value;
    expect(readingSize, greaterThan(1));

    await tester.tap(byId('settings-close'));
    await tester.pumpAndSettle();
    final chat = tester.element(byId('chat-input'));
    expect(MediaQuery.textScalerOf(chat).scale(16), 16 * readingSize);
    await tester.tap(byId('btn-canvas'));
    await tester.pumpAndSettle();
    final chart = tester.element(byId('chart'));
    expect(MediaQuery.textScalerOf(chart).scale(16), 16);
    expect(MediaQuery.disableAnimationsOf(chart), true);
  });
}
