import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/plan_panel.dart';
import 'package:tyroflow/record.dart';
import 'package:tyroflow/step_panel.dart';

Finder byId(String id) => find.byKey(ValueKey(id));

void main() {
  testWidgets(
    'the plan saves and copies the shown version and asks about selected words',
    (tester) async {
      final record = TyroflowRecord();
      addTearDown(record.dispose);
      String? copied;
      String? selected;
      (String, String)? saved;
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          copied = (call.arguments as Map)['text'] as String;
        }
        return null;
      });
      addTearDown(
        () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(splashFactory: NoSplash.splashFactory),
          home: Scaffold(
            body: PlanPanel(
              record: record,
              askAbout: (text) => selected = text,
              save: (name, text) async {
                saved = (name, text);
                return true;
              },
            ),
          ),
        ),
      );

      await tester.tap(byId('plan-simple'));
      await tester.pumpAndSettle();
      expect(find.text('Short version'), findsOneWidget);
      await tester.tap(byId('plan-copy'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 2));
      await tester.tap(byId('plan-save'));
      await tester.pump();
      expect(saved, ('plan.md', copied));
      expect(copied, contains('## Overview'));
      expect(copied, isNot(contains('When it is finished, it passes')));
      tester
          .widget<SelectionArea>(find.byType(SelectionArea).first)
          .onSelectionChanged
          ?.call(const SelectedContent(plainText: 'Your idea'));
      await tester.pump();
      await tester.tap(byId('plan-ask'));
      expect(selected, 'Your idea');
    },
  );

  testWidgets('narrow plan buttons keep words readable', (tester) async {
    final record = TyroflowRecord();
    addTearDown(record.dispose);
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(
          fontFamily: 'Nunito',
          splashFactory: NoSplash.splashFactory,
        ),
        home: Scaffold(
          body: Align(
            alignment: Alignment.topLeft,
            child: SizedBox(
              width: 264,
              child: PlanPanel(record: record, askAbout: (_) {}),
            ),
          ),
        ),
      ),
    );
    final label = find.descendant(
      of: byId('plan-simple'),
      matching: find.text('Full version'),
    );
    final paragraph = tester.renderObject<RenderParagraph>(label);
    expect(paragraph.text.style?.fontFamily, 'Nunito');
    expect(paragraph.constraints.maxWidth, greaterThanOrEqualTo(52));
    expect(
      find.byKey(const ValueKey('plan-save')).hitTestable(),
      findsOneWidget,
    );
  });

  testWidgets('a step can update its status and mark checklist items done', (
    tester,
  ) async {
    final record = TyroflowRecord();
    addTearDown(record.dispose);
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(splashFactory: NoSplash.splashFactory),
        home: Scaffold(
          body: StepPanel(
            record: record,
            stepId: 'idea',
            close: () {},
            chat: (_) {},
            ask: (_, _) {},
          ),
        ),
      ),
    );
    await tester.tap(byId('status-doing'));
    await tester.pumpAndSettle();
    expect((record.planEvents.last['fields'] as Map)['status'], 'doing');
    await tester.scrollUntilVisible(
      byId('check-input'),
      130,
      scrollable: find
          .descendant(of: byId('details'), matching: find.byType(Scrollable))
          .first,
    );
    await tester.enterText(byId('check-input'), 'Find an oven');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    final id = record.planEvents.last['id'];
    await tester.ensureVisible(byId('check-$id'));
    await tester.tap(byId('check-$id'));
    await tester.pumpAndSettle();
    expect(record.planEvents.last['type'], 'check.toggle');
    expect(find.text('Checklist (1 of 1 done)'), findsOneWidget);
  });
}
