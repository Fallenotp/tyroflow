import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/plan_data.dart';
import 'package:tyroflow/plan_renderer.dart';
import 'package:tyroflow/record.dart';

void main() {
  test('sample plan matches React in both versions', () {
    final record = TyroflowRecord();
    addTearDown(record.dispose);
    final plan = PlanData(record);
    final fixture = jsonDecode(
      File('test/fixtures/sample-plan.json').readAsStringSync(),
    ) as Map;
    expect(renderPlanMarkdown(plan.title, plan.steps), fixture['full']);
    expect(
      renderPlanMarkdown(plan.title, plan.steps, simple: true),
      fixture['short'],
    );
  });

  test('step edits and checks are replayed into the written plan', () {
    final record = TyroflowRecord();
    addTearDown(record.dispose);
    record.log('box.edit', {
      'box': 'idea',
      'fields': {'name': 'Open a bakery', 'status': 'doing'},
    });
    record.log('check.add', {
      'id': 'check1',
      'box': 'idea',
      'text': 'Find an oven',
    });
    record.log('check.toggle', {'id': 'check1'});
    record.log('paper.set', {
      'name': 'rules',
      'text': 'Keep the kitchen clean.',
    });
    final live = PlanData(record);
    final document = renderPlanMarkdown(live.title, live.steps);
    expect(document, contains('**Open a bakery**'));
    expect(document, contains('Status: in progress.'));
    expect(document, contains('- [x] Find an oven'));
    expect(live.papers['rules'], 'Keep the kitchen clean.');
  });
}
