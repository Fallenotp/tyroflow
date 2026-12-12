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
}
