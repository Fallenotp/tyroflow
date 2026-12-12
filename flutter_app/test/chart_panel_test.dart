import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/chart_panel.dart';
import 'package:tyroflow/record.dart';

Finder widget(String id) => find.byKey(ValueKey(id));

void main() {
  testWidgets('draws the sample and records add, move, undo, redo and tidy', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(1440, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final record = TyroflowRecord();
    addTearDown(record.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ChartPanel(record: record, openStep: (_) {}),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(widget('box-Your idea'), findsOneWidget);
    expect(widget('box-Working app'), findsOneWidget);
    expect(
      tester.widget<Icon>(widget('mark-Your idea')).icon,
      Icons.person_outline,
    );
    expect(widget('chart-lanes'), findsOneWidget);
    final idea = tester.getRect(widget('box-Your idea'));
    final handoff = tester.getRect(widget('line-idea_to_questions'));
    expect(handoff.center.dy, closeTo(idea.center.dy, 4));
    final questions = tester.getRect(widget('box-Questions'));
    expect(handoff.center.dx, inInclusiveRange(idea.right, questions.left));
    await tester.tap(widget('steps-btn'));
    await tester.pumpAndSettle();
    expect(find.text('Steps, in order'), findsOneWidget);
    await tester.tap(widget('steprow-Your idea'));
    await tester.pumpAndSettle();
    expect(widget('stepdetails-Your idea'), findsOneWidget);
    await tester.tap(widget('steps-close'));
    await tester.pumpAndSettle();

    await tester.tap(widget('add-box'));
    await tester.pumpAndSettle();
    await tester.tap(widget('fit'));
    await tester.pumpAndSettle();
    expect(widget('box-New idea'), findsOneWidget);

    await tester.drag(widget('box-Your idea'), const Offset(80, 40));
    await tester.pumpAndSettle();
    expect((record.events.last['op'] as Map)['op'], 'move');

    await tester.tap(widget('undo'));
    await tester.pumpAndSettle();
    expect(record.events.last['type'], 'chart.undo');
    await tester.tap(widget('redo'));
    await tester.pumpAndSettle();
    expect(record.events.last['type'], 'chart.redo');

    await tester.tap(widget('flow'));
    await tester.pumpAndSettle();
    await tester.tap(widget('tidy'));
    await tester.pumpAndSettle();
    expect((record.events.last['op'] as Map)['narrow'], isTrue);
    expect(tester.takeException(), isNull);
  });

  testWidgets('resizing a chart panel keeps the sample in view', (
    tester,
  ) async {
    final width = ValueNotifier(1350.0);
    final record = TyroflowRecord();
    addTearDown(width.dispose);
    addTearDown(record.dispose);
    await tester.binding.setSurfaceSize(const Size(1440, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Align(
            alignment: Alignment.topLeft,
            child: ValueListenableBuilder(
              valueListenable: width,
              child: ChartPanel(record: record, openStep: (_) {}),
              builder: (_, value, child) =>
                  SizedBox(width: value, child: child),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Opening another panel reduces the chart width without changing direction.
    width.value = 650;
    await tester.pumpAndSettle();
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pumpAndSettle();

    final chart = tester.getRect(widget('chart'));
    for (final step in ['Your idea', 'Working app']) {
      final box = tester.getRect(widget('box-$step'));
      expect(chart.contains(box.center), isTrue, reason: '$step is in view');
    }

    // A three-pane layout also switches the chart from across to down.
    width.value = 480;
    await tester.pumpAndSettle();
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pumpAndSettle();
    final narrowChart = tester.getRect(widget('chart'));
    final idea = tester.getRect(widget('box-Your idea'));
    final handoff = tester.getRect(widget('line-idea_to_questions'));
    expect(handoff.center.dx, closeTo(idea.center.dx, 4));
    for (final step in ['Your idea', 'Working app']) {
      final box = tester.getRect(widget('box-$step'));
      expect(box.left, greaterThanOrEqualTo(narrowChart.left));
      expect(box.right, lessThanOrEqualTo(narrowChart.right));
    }
  });
}
