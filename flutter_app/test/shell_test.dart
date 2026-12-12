import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/main.dart';

Future<void> openApp(WidgetTester tester, Size size) async {
  await tester.binding.setSurfaceSize(size);
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(const TyroflowApp());
  await tester.pumpAndSettle();
}

Finder control(String name) => find.byKey(ValueKey(name));

void main() {
  testWidgets('phone uses a bottom bar and one visible panel', (tester) async {
    await openApp(tester, const Size(390, 844));
    expect(control('pane-canvas'), findsOneWidget);
    expect(control('pane-chat'), findsNothing);
    expect(tester.getTopLeft(control('shell-bar')).dy, greaterThan(750));
    for (final panel in ['chat', 'scratch', 'extra1', 'extra2', 'canvas']) {
      await tester.tap(control('btn-$panel'));
      await tester.pumpAndSettle();
      expect(control('pane-$panel'), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (widget) =>
              widget.key is ValueKey<String> &&
              (widget.key! as ValueKey<String>).value.startsWith('pane-') &&
              !(widget.key! as ValueKey<String>).value.startsWith('pane-x-'),
        ),
        findsOneWidget,
      );
    }
  });

  testWidgets('phone panels slide in unless the system reduces motion', (
    tester,
  ) async {
    await openApp(tester, const Size(390, 844));
    await tester.tap(control('btn-chat'));
    await tester.pump();
    expect(tester.getTopLeft(control('pane-chat')).dx, -18);
    await tester.pumpAndSettle();
    expect(tester.getTopLeft(control('pane-chat')).dx, 0);

    tester.binding.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(
      tester.binding.platformDispatcher.clearAccessibilityFeaturesTestValue,
    );
    await tester.pumpAndSettle();
    await tester.tap(control('btn-canvas'));
    await tester.pump();
    expect(tester.getTopLeft(control('pane-canvas')).dx, 0);
  });

  testWidgets(
    'tablet and desktop show resizable panels and retain a last panel',
    (tester) async {
      for (final width in [800.0, 1440.0]) {
        await openApp(tester, Size(width, 900));
        expect(tester.getTopLeft(control('shell-bar')).dy, 0);
        expect(control('pane-chat'), findsOneWidget);
        expect(control('pane-canvas'), findsOneWidget);
        final before = tester.getSize(control('pane-chat')).width;
        await tester.drag(control('sep-0'), const Offset(48, 0));
        await tester.pumpAndSettle();
        expect(tester.getSize(control('pane-chat')).width, greaterThan(before));
        await tester.tap(control('pane-x-chat'));
        await tester.pumpAndSettle();
        expect(control('pane-chat'), findsNothing);
        await tester.tap(control('btn-canvas'));
        await tester.pumpAndSettle();
        expect(control('pane-canvas'), findsOneWidget);
        await tester.pumpWidget(const SizedBox());
      }
    },
  );

  testWidgets('the panel limit puts away the oldest panels', (tester) async {
    await openApp(tester, const Size(1440, 900));
    await tester.tap(control('max-panels'));
    await tester.pumpAndSettle();
    expect(control('pane-chat'), findsNothing);
    expect(control('pane-canvas'), findsOneWidget);
    await tester.tap(control('btn-extra1'));
    await tester.pumpAndSettle();
    expect(control('pane-canvas'), findsNothing);
    expect(control('pane-extra1'), findsOneWidget);
  });

  testWidgets('scratch pad keeps and removes ideas across panel switches', (
    tester,
  ) async {
    await openApp(tester, const Size(390, 844));
    await tester.tap(control('btn-scratch'));
    await tester.pumpAndSettle();
    await tester.enterText(control('note-input'), 'Try a second route');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    await tester.tap(control('btn-chat'));
    await tester.pumpAndSettle();
    await tester.tap(control('btn-scratch'));
    await tester.pumpAndSettle();
    expect(find.text('Try a second route'), findsOneWidget);
    await tester.tap(control('note-remove-0'));
    await tester.pumpAndSettle();
    expect(find.text('Try a second route'), findsNothing);
  });

  testWidgets('the plans menu opens, creates and opens a named plan', (
    tester,
  ) async {
    await openApp(tester, const Size(1440, 900));
    await tester.tap(control('btn-plans'));
    await tester.pumpAndSettle();
    expect(find.text('Your plans'), findsOneWidget);
    await tester.enterText(control('plan-new-name'), 'Bake bread');
    await tester.tap(control('plan-new'));
    await tester.pumpAndSettle();
    expect(find.text('Your plans'), findsNothing);
    expect(find.text('Bake bread'), findsOneWidget);
  });

  testWidgets('theme changes and a panel can be renamed and reordered', (
    tester,
  ) async {
    await openApp(tester, const Size(1440, 900));
    final tab = control('btn-chat');
    final previousTheme = Theme.of(tester.element(tab)).brightness;
    await tester.tap(control('btn-theme'));
    await tester.pumpAndSettle();
    expect(Theme.of(tester.element(tab)).brightness, isNot(previousTheme));

    await tester.longPress(tab);
    await tester.pumpAndSettle();
    await tester.enterText(control('tab-name-input'), 'Conversation');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(find.text('Conversation'), findsOneWidget);

    final from = tester.getCenter(tab);
    final to = tester.getCenter(control('btn-scratch'));
    await tester.dragFrom(from, Offset(to.dx - from.dx, 0));
    await tester.pumpAndSettle();
    expect(
      tester.getCenter(tab).dx,
      greaterThan(tester.getCenter(control('btn-scratch')).dx),
    );
  });
}
