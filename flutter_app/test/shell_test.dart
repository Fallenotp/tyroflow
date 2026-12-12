import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/main.dart';
import 'package:tyroflow/offline_plans.dart';
import 'package:tyroflow/reader_preferences.dart';
import 'package:flutter/services.dart';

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
    expect(control('steps-btn').hitTestable(), findsOneWidget);
    await tester.tap(control('steps-btn'));
    await tester.pumpAndSettle();
    expect(find.text('Steps, in order'), findsOneWidget);
    await tester.tap(control('steps-close'));
    await tester.pumpAndSettle();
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

  testWidgets('the panel limit stacks rather than closing an open panel', (
    tester,
  ) async {
    await openApp(tester, const Size(1440, 900));
    expect(control('flip-panel'), findsNothing);
    await tester.tap(control('max-panels'));
    await tester.pumpAndSettle();
    expect(control('pane-chat'), findsOneWidget);
    expect(control('pane-canvas'), findsNothing);
    expect(control('panel-back-dot'), findsOneWidget);
    await tester.tap(find.byTooltip('Flip to Flowchart'));
    await tester.pumpAndSettle();
    expect(control('pane-chat'), findsNothing);
    expect(control('pane-canvas'), findsOneWidget);
  });

  testWidgets('tablet puts the third panel behind the flowchart', (
    tester,
  ) async {
    await openApp(tester, const Size(800, 1024));
    expect(control('flip-panel'), findsNothing);
    await tester.tap(control('btn-scratch'));
    await tester.pumpAndSettle();
    expect(control('pane-chat'), findsOneWidget);
    expect(control('pane-canvas'), findsOneWidget);
    expect(control('panel-back-dot'), findsOneWidget);
    expect(control('pane-scratch'), findsNothing);
    final flip = control('flip-panel');
    final button = tester.widget<IconButton>(flip);
    expect(button.onPressed, isNotNull);
    await tester.tap(find.byTooltip('Flip to Scratch pad'));
    await tester.pumpAndSettle();
    expect(control('pane-scratch'), findsOneWidget);
    expect(find.byTooltip('Flip to Flowchart'), findsOneWidget);
  });

  testWidgets('the Settings switch uses backs sooner and restores them', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(800, 1024));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    String? saved;
    final settings = ReaderPreferences(
      read: () async => saved,
      write: (json) async {
        saved = json;
      },
    );
    Future<void> open() async {
      await tester.pumpWidget(TyroflowApp(readerPreferences: settings));
      await tester.pumpAndSettle();
    }

    await open();
    await tester.tap(control('chat-settings-toggle'));
    await tester.pumpAndSettle();
    final fewer = control('set-fewer-panels');
    expect(tester.widget<SwitchListTile>(fewer).value, isFalse);
    await tester.tap(fewer);
    await tester.pumpAndSettle();
    Navigator.of(tester.element(fewer)).pop();
    await tester.pumpAndSettle();
    expect(find.byTooltip('Flip to Flowchart'), findsOneWidget);
    await tester.tap(control('flip-panel'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Flip to Chat'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await open();
    expect(control('pane-canvas'), findsOneWidget);
    expect(control('pane-chat'), findsNothing);
    expect(find.byTooltip('Flip to Chat'), findsOneWidget);
  });

  testWidgets('desktop holds eight panels and a keyboard can flip a face', (
    tester,
  ) async {
    await openApp(tester, const Size(1440, 900));
    for (final id in ['scratch', 'extra1']) {
      await tester.tap(control('btn-$id'));
      await tester.pumpAndSettle();
    }
    expect(control('flip-panel'), findsNothing);
    await tester.tap(control('btn-extra2'));
    await tester.pumpAndSettle();
    expect(control('flip-panel'), findsOneWidget);
    for (var index = 0; index < 3; index++) {
      await tester.tap(control('btn-plans'));
      await tester.pumpAndSettle();
      await tester.tap(control('add-blank-panel'));
      await tester.pumpAndSettle();
    }
    expect(control('panel-back-dot'), findsNWidgets(4));
    expect(control('flip-panel'), findsNWidgets(4));
    final detailFlip = find.byTooltip('Flip to Details');
    final detailButton = find.descendant(
      of: detailFlip,
      matching: find.byType(IconButton),
    );
    expect(detailButton, findsOneWidget);
    for (var attempt = 0; attempt < 70; attempt++) {
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      final context = FocusManager.instance.primaryFocus?.context;
      if (context is Element &&
          context.findAncestorWidgetOfExactType<Tooltip>()?.message ==
              'Flip to Details') {
        break;
      }
    }
    expect(
      FocusManager.instance.primaryFocus?.context
          ?.findAncestorWidgetOfExactType<Tooltip>()
          ?.message,
      'Flip to Details',
    );
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(control('pane-extra2'), findsOneWidget);
    for (final label in ['Blank page 1', 'Blank page 2', 'Blank page 3']) {
      await tester.tap(find.byTooltip('Flip to $label'));
      await tester.pumpAndSettle();
    }
    for (final id in ['extra2', 'page1', 'page2', 'page3']) {
      expect(control('pane-$id'), findsOneWidget);
    }
  });

  testWidgets('a phone restores the hidden scratch pad and its offline note', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    String? savedSettings;
    String? savedPlans;
    final settings = ReaderPreferences(
      read: () async => savedSettings,
      write: (json) async {
        savedSettings = json;
      },
    );
    final store = OfflinePlans(
      read: () async => savedPlans,
      write: (ndjson) async {
        savedPlans = ndjson;
      },
    );

    Future<void> open() async {
      await tester.pumpWidget(
        TyroflowApp(readerPreferences: settings, offlinePlans: store),
      );
      await tester.pumpAndSettle();
    }

    await open();
    expect(control('flip-panel'), findsNothing);
    await tester.tap(control('btn-scratch'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Flip to Flowchart'), findsOneWidget);
    await tester.enterText(
      control('note-input'),
      'This note stays on the back.',
    );
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    await tester.tap(control('flip-panel'));
    await tester.pumpAndSettle();
    expect(control('pane-scratch'), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await open();
    expect(find.byTooltip('Flip to Scratch pad'), findsOneWidget);
    await tester.tap(control('flip-panel'));
    await tester.pumpAndSettle();
    expect(find.text('This note stays on the back.'), findsOneWidget);
    await tester.tap(control('pane-x-scratch'));
    await tester.pumpAndSettle();
    expect(control('pane-canvas'), findsOneWidget);
    expect(control('flip-panel'), findsNothing);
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
