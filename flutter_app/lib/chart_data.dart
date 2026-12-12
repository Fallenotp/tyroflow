import 'dart:math' as math;
import 'dart:ui';

import 'record.dart';

typedef Fields = Map<String, Object?>;

class ChartStep {
  ChartStep(this.id, this.position, this.fields);
  final String id;
  Offset position;
  final Fields fields;

  String get name =>
      fields['name'] as String? ?? fields['label'] as String? ?? 'New idea';
  String get short =>
      fields['short'] as String? ?? fields['sublabel'] as String? ?? '';
  String get kind => fields['kind'] as String? ?? 'external';
  String get lane => (fields['area'] ?? fields['lane']) as String? ?? '';
  bool get human => fields['by'] == 'human' || fields['madeBy'] == 'human';
  double get width => (fields['w'] as num? ?? 175).toDouble();
}

class ChartLine {
  ChartLine(
    this.id,
    this.from,
    this.to,
    this.label,
    this.role,
    this.fromSide,
    this.toSide,
  );
  final String id;
  final String from;
  final String to;
  String label;
  String role;
  final String fromSide;
  final String toSide;
}

class ChartData {
  ChartData._(this.narrow);
  final bool narrow;
  final steps = <String, ChartStep>{};
  final lines = <String, ChartLine>{};
  bool canUndo = false;
  bool canRedo = false;

  factory ChartData.replay(
    Fields? sample,
    Iterable<Event> events, {
    required bool narrow,
  }) {
    final result = ChartData._(narrow);
    final surface = sample?[narrow ? 'down' : 'across'] as Fields?;
    for (final node
        in (surface?['nodes'] as List? ?? const []).cast<Fields>()) {
      final id = node['id'] as String;
      final meta = node['meta'] as Fields;
      result.steps[id] = ChartStep(
        id,
        _position(meta['position'] as Fields),
        Map.of(node['data'] as Fields),
      );
    }
    for (final edge
        in (surface?['edges'] as List? ?? const []).cast<Fields>()) {
      final fields = edge['data'] as Fields;
      final id = fields['id'] as String;
      result.lines[id] = ChartLine(
        id,
        edge['sourceNodeID'] as String,
        edge['targetNodeID'] as String,
        fields['label'] as String? ?? '',
        fields['role'] as String? ?? 'main',
        (edge['sourcePortID'] as String).split('-').last,
        (edge['targetPortID'] as String).split('-').last,
      );
    }

    final operations = <Fields>[];
    final redo = <Fields>[];
    final stepEdits = <String, Fields>{};
    final lineEdits = <String, String>{};
    for (final event in events) {
      switch (event['type']) {
        case 'chart.op':
          if (event['op'] case final Fields op) {
            operations.add(op);
            redo.clear();
          }
        case 'chart.undo' when operations.isNotEmpty:
          redo.add(operations.removeLast());
        case 'chart.redo' when redo.isNotEmpty:
          operations.add(redo.removeLast());
        case 'box.edit':
          if ((event['box'], event['fields']) case (
            final String id,
            final Fields fields,
          )) {
            (stepEdits[id] ??= {}).addAll(fields);
          }
        case 'line.edit':
          if ((event['line'], event['label']) case (
            final String id,
            final String label,
          )) {
            lineEdits[id] = label;
          }
      }
    }
    final waiting = <String, Fields>{};
    for (final op in operations) {
      result._apply(op, waiting);
    }
    for (final step in result.steps.values) {
      step.fields.addAll(stepEdits[step.id] ?? const {});
    }
    for (final line in result.lines.values) {
      line.label = lineEdits[line.id] ?? line.label;
    }
    return result
      ..canUndo = operations.isNotEmpty
      ..canRedo = redo.isNotEmpty;
  }

  static Offset _position(Fields fields) =>
      Offset((fields['x'] as num).toDouble(), (fields['y'] as num).toDouble());

  void _apply(Fields operation, Map<String, Fields> waiting) {
    final id = operation['id'] as String?;
    switch (operation['op']) {
      case 'add_box' when id != null && !steps.containsKey(id):
        final after = steps[operation['after']];
        final positions = steps.values.map((step) => step.position);
        final position = after == null
            ? Offset(
                narrow ? 0 : positions.map((p) => p.dx).fold(0.0, math.min),
                positions
                        .map((p) => p.dy)
                        .fold(narrow ? -150.0 : -170.0, math.max) +
                    (narrow ? 150 : 170),
              )
            : _after(after.position);
        steps[id] = ChartStep(id, position, {
          ...operation,
          'kind': operation['by'] == 'human' ? 'external' : 'backend',
        });
        waiting.removeWhere((id, pending) => _link(id, pending));
      case 'remove_box' when id != null:
        steps.remove(id);
        lines.removeWhere((_, line) => line.from == id || line.to == id);
        waiting.removeWhere(
          (_, line) => line['from'] == id || line['to'] == id,
        );
      case 'add_line':
        final from = operation['from'];
        final to = operation['to'];
        if (from is String && to is String && from != to) {
          final key = id ?? '${from}_to_$to';
          if (!_link(key, operation)) waiting[key] = operation;
        }
      case 'remove_line' when id != null:
        lines.remove(id);
        waiting.remove(id);
      case 'line_kind' when id != null && lines.containsKey(id):
        lines[id]!.role = operation['role'] as String? ?? 'main';
      case 'move' when (operation['narrow'] == true) == narrow:
        for (final move in (operation['moves'] as List? ?? []).cast<Fields>()) {
          if (steps[move['id']] case final ChartStep step) {
            step.position = _position(move);
          }
        }
    }
  }

  Offset _after(Offset point) {
    var candidate = narrow
        ? point + const Offset(0, 150)
        : point + const Offset(300, 0);
    while (steps.values.any(
      (step) =>
          (step.position.dx - candidate.dx).abs() < 200 &&
          (step.position.dy - candidate.dy).abs() < 120,
    )) {
      candidate += Offset(0, narrow ? 150 : 170);
    }
    return candidate;
  }

  bool _link(String id, Fields operation) {
    final from = steps[operation['from']];
    final to = steps[operation['to']];
    if (from == null || to == null) return false;
    final delta = to.position - from.position;
    final vertical = narrow || delta.dy.abs() > delta.dx.abs();
    final sourceSide = vertical
        ? (delta.dy >= 0 ? 'bottom' : 'top')
        : (delta.dx >= 0 ? 'right' : 'left');
    final targetSide = switch (sourceSide) {
      'bottom' => 'top',
      'top' => 'bottom',
      'left' => 'right',
      _ => 'left',
    };
    lines.putIfAbsent(
      id,
      () => ChartLine(
        id,
        from.id,
        to.id,
        (operation['words'] ?? operation['label']) as String? ?? '',
        operation['fails'] == true ? 'error' : 'main',
        (operation['fromPort'] as String?)?.split('-').last ??
            operation['fromSide'] as String? ??
            sourceSide,
        (operation['toPort'] as String?)?.split('-').last ??
            operation['toSide'] as String? ??
            targetSide,
      ),
    );
    return true;
  }

  Map<String, Offset> tidyPositions() {
    double along(ChartStep step) =>
        narrow ? step.position.dy : step.position.dx;
    double side(ChartStep step) => narrow ? step.position.dx : step.position.dy;
    final sorted = steps.values.toList()
      ..sort((a, b) {
        final order = along(a).compareTo(along(b));
        return order == 0 ? side(a).compareTo(side(b)) : order;
      });
    final out = {for (final step in sorted) step.id: <String>[]};
    final inbound = {for (final step in sorted) step.id: <String>[]};
    final routes = {for (final step in sorted) step.id: <String>[]};
    final targets = <String>{};
    for (final line in lines.values) {
      if (line.role == 'error') continue;
      routes[line.from]!.add(line.to);
      targets.add(line.to);
    }
    final visiting = <String>{};
    final visited = <String>{};
    void visit(String id) {
      if (!visited.add(id)) return;
      visiting.add(id);
      final next = routes[id]!
        ..sort((a, b) => along(steps[a]!).compareTo(along(steps[b]!)));
      for (final target in next) {
        if (visiting.contains(target)) continue;
        out[id]!.add(target);
        inbound[target]!.add(id);
        visit(target);
      }
      visiting.remove(id);
    }

    for (final step in sorted.where((step) => !targets.contains(step.id))) {
      visit(step.id);
    }
    for (final step in sorted) {
      visit(step.id);
    }

    final rank = <String, int>{};
    int depth(String id) => rank[id] ??= inbound[id]!.fold(
      0,
      (highest, parent) => math.max(highest, depth(parent) + 1),
    );
    final rows = <int, List<ChartStep>>{};
    final loose = <ChartStep>[];
    for (final step in sorted) {
      if (targets.isNotEmpty &&
          inbound[step.id]!.isEmpty &&
          out[step.id]!.isEmpty) {
        loose.add(step);
      } else {
        (rows[depth(step.id)] ??= []).add(step);
      }
    }
    final positions = <String, Offset>{};
    final slots = <String, double>{};
    final levels = rows.keys.toList()..sort();
    double parentSlot(String id) {
      final parents = inbound[id]!.where(slots.containsKey).toList();
      if (parents.isEmpty) return 0;
      return parents.fold(0.0, (sum, parent) => sum + slots[parent]!) /
          parents.length;
    }

    var rowIndex = 0;
    var tallest = 1;
    for (final level in levels) {
      final row = rows[level]!
        ..sort((a, b) {
          final order = parentSlot(a.id).compareTo(parentSlot(b.id));
          return order == 0 ? side(a).compareTo(side(b)) : order;
        });
      tallest = math.max(tallest, row.length);
      for (final (index, step) in row.indexed) {
        final slot = index - (row.length - 1) / 2;
        slots[step.id] = slot;
        positions[step.id] = narrow
            ? Offset(0, rowIndex++ * 150.0)
            : Offset(level * 300.0, slot * 170);
      }
    }
    for (final (index, step) in loose.indexed) {
      positions[step.id] = narrow
          ? Offset(0, rowIndex++ * 150.0)
          : Offset(index * 300.0, ((tallest - 1) / 2 + 1) * 170);
    }
    return positions;
  }
}

bool shouldFlick(Rect chart, Rect step, double travel, double speed) =>
    travel >= 145 && speed >= 1250 && !chart.overlaps(step);

double tidyProgress(double time, double distance, double longest) {
  if (time >= 1 || distance < 1) return 1;
  final delay = .16 * distance / longest;
  final progress = math.max(0.0, (time - delay) / (1 - delay));
  final tug = math.min(.07, 16 / distance);
  if (progress < .2) return -tug * math.sin(progress / .2 * math.pi / 2);
  final settle = (progress - .2) / .8;
  return -tug + (1 + tug) * (1 - math.exp(-7 * settle) * math.cos(8 * settle));
}

Offset flickTravel(Offset velocity, double seconds) {
  const keep = .85;
  return velocity * ((1 - math.pow(keep, seconds * 60)) / (60 * (1 - keep)));
}

String? grappleTarget(
  Offset origin,
  Offset direction,
  Map<String, Offset> targets,
) {
  if (direction.distance == 0) return null;
  final unit = direction / direction.distance;
  String? target;
  var nearest = double.infinity;
  for (final entry in targets.entries) {
    final delta = entry.value - origin;
    final projected = delta.dx * unit.dx + delta.dy * unit.dy;
    if (projected < delta.distance * .82 ||
        projected <= 0 ||
        delta.distance >= nearest)
      continue;
    nearest = delta.distance;
    target = entry.key;
  }
  return target;
}
