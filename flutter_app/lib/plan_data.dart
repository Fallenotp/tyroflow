import 'dart:convert';

import 'package:tyroflow/chart_data.dart';
import 'package:tyroflow/generated/papers.dart';
import 'package:tyroflow/generated/sample_surface.dart';
import 'package:tyroflow/record.dart';

class PlanData {
  PlanData(TyroflowRecord record)
    : chart = ChartData.replay(
        record.sample ? _sample : null,
        record.planEvents,
        narrow: false,
      ),
      title = record.current == 'first' ? samplePlanTitle : record.plan.name {
    for (final event in record.planEvents) {
      final id = event['id'];
      final box = event['box'];
      final text = event['text'];
      final paper = event['name'];
      final index = event['index'];
      final line = event['line'];
      final field = event['field'];
      final value = event['value'];
      switch (event['type']) {
        case 'check.add' when id is String && box is String && text is String:
          _checks[id] = (box: box, text: text, done: false);
        case 'check.toggle' when id is String && _checks[id] != null:
          final item = _checks[id]!;
          _checks[id] = (box: item.box, text: item.text, done: !item.done);
        case 'check.remove':
          _checks.remove(id);
        case 'paper.set' when paper is String:
          if (text is String && text.isNotEmpty) {
            papers[paper] = text;
          } else {
            papers.remove(paper);
          }
        case 'pin.add' when box is String && text is String:
          (_pins[box] ??= []).add(text);
        case 'pin.remove' when index is int:
          final pins = _pins[box];
          if (pins != null && index >= 0 && index < pins.length)
            pins.removeAt(index);
        case 'contract.set'
            when line is String && field is String && value is String:
          (_contracts[line] ??= {})[field] = value;
      }
    }
  }

  static final _sample = jsonDecode(sampleSurfaceJson) as Fields;
  final ChartData chart;
  final String title;
  final papers = <String, String>{};
  final _checks = <String, ({String box, String text, bool done})>{};
  final _pins = <String, List<String>>{};
  final _contracts = <String, Map<String, String>>{};

  Iterable<Fields> checks(String box) sync* {
    for (final entry in _checks.entries) {
      if (entry.value.box == box) {
        yield {
          'id': entry.key,
          'text': entry.value.text,
          'done': entry.value.done,
        };
      }
    }
  }

  String nameOf(String id) => chart.steps[id]?.name ?? 'another step';

  Iterable<ChartLine> into(String id) =>
      chart.lines.values.where((line) => line.to == id);
  Iterable<ChartLine> outOf(String id) =>
      chart.lines.values.where((line) => line.from == id);

  List<Fields> get steps => [
    for (final step in chart.steps.values)
      {
        'id': step.id,
        'name': step.name,
        'summary': step.short,
        'explanation': step.fields['about'] ?? step.fields['explanation'],
        'proof': step.fields['proof'],
        'decision': step.fields['shape'] == 'decision',
        'stage': step.fields['area'] ?? step.fields['lane'],
        'human':
            step.fields['madeBy'] == 'human' || step.fields['by'] == 'human',
        'status': step.fields['status'],
        'owner': step.fields['owner'],
        'priority': step.fields['priority'],
        'checks': checks(step.id).toList(growable: false),
        'uses': _pins[step.id] ?? const <String>[],
        'receives': <Fields>[
          for (final line in into(step.id))
            if (line.role != 'error')
              {
                'what': line.label.isEmpty ? 'something' : line.label,
                'from': nameOf(line.from),
              },
        ],
        'handsOn': <Fields>[
          for (final line in outOf(step.id))
            if (line.role != 'error')
              {
                'what': line.label.isEmpty ? 'something' : line.label,
                'to': nameOf(line.to),
                ...?_contracts[line.id],
              },
        ],
        'ifItFails': <Fields>[
          for (final line in outOf(step.id))
            if (line.role == 'error')
              {
                'what': line.label.isEmpty ? 'failed' : line.label,
                'backTo': nameOf(line.to),
              },
        ],
      },
  ];
}
