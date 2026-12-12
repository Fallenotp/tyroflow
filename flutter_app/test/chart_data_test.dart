import 'dart:convert';
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/chart_data.dart';
import 'package:tyroflow/generated/sample_surface.dart';
import 'package:tyroflow/record.dart';

final sample = jsonDecode(sampleSurfaceJson) as Map<String, Object?>;

void main() {
  test('the sample uses the React chart in both directions', () {
    final across = ChartData.replay(sample, [], narrow: false);
    final down = ChartData.replay(sample, [], narrow: true);
    expect(across.steps, hasLength(6));
    expect(across.lines, hasLength(6));
    expect(
      across.steps['idea']!.position.dx,
      lessThan(across.steps['done']!.position.dx),
    );
    expect(down.steps['idea']!.position.dx, down.steps['done']!.position.dx);
    expect(
      down.steps['idea']!.position.dy,
      lessThan(down.steps['done']!.position.dy),
    );
    expect(
      down.lines.values.where((line) => line.role == 'error'),
      hasLength(1),
    );
  });

  test('removing a step removes connected lines and undo brings them back', () {
    final log = <Event>[
      {
        'type': 'chart.op',
        'op': {'op': 'remove_box', 'id': 'check'},
      },
    ];
    var chart = ChartData.replay(sample, log, narrow: false);
    expect(chart.steps['check'], isNull);
    expect(
      chart.lines.values.any(
        (line) => line.from == 'check' || line.to == 'check',
      ),
      isFalse,
    );

    log.add({'type': 'chart.undo'});
    chart = ChartData.replay(sample, log, narrow: false);
    expect(chart.steps['check'], isNotNull);
    expect(chart.lines, hasLength(6));

    log.add({'type': 'chart.redo'});
    chart = ChartData.replay(sample, log, narrow: false);
    expect(chart.steps['check'], isNull);
  });

  test(
    'a branch waits for its step and replay keeps each direction independent',
    () {
      final events = <Event>[
        {
          'type': 'chart.op',
          'op': {
            'op': 'add_line',
            'from': 'idea',
            'to': 'other',
            'label': 'If needed',
          },
        },
        {
          'type': 'chart.op',
          'op': {
            'op': 'add_box',
            'id': 'other',
            'name': 'Try again',
            'after': 'idea',
          },
        },
        {
          'type': 'chart.op',
          'op': {
            'op': 'move',
            'narrow': false,
            'moves': [
              {'id': 'other', 'x': 99, 'y': 200},
            ],
          },
        },
      ];
      final across = ChartData.replay(sample, events, narrow: false);
      final down = ChartData.replay(sample, events, narrow: true);
      expect(across.lines['idea_to_other']!.label, 'If needed');
      expect(across.steps['other']!.position, const Offset(99, 200));
      expect(down.steps['other']!.position, isNot(const Offset(99, 200)));
      expect(down.tidyPositions().values.map((point) => point.dx).toSet(), {
        0.0,
      });
    },
  );

  test('only a fast long drag that leaves the chart counts as a flick', () {
    const view = Rect.fromLTWH(0, 0, 400, 400);
    const visible = Rect.fromLTWH(200, 100, 120, 100);
    const outside = Rect.fromLTWH(410, 100, 120, 100);
    expect(shouldFlick(view, outside, 165, 1500), isTrue);
    expect(shouldFlick(view, outside, 165, 150), isFalse);
    expect(shouldFlick(view, outside, 30, 1500), isFalse);
    expect(shouldFlick(view, visible, 165, 1500), isFalse);
  });
}
