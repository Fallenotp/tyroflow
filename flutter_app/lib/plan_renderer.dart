typedef PlanFields = Map<String, Object?>;

const _status = {'done': 'done', 'doing': 'in progress', 'todo': 'not started'};
final _leadingWord = RegExp(r'^[A-Z][a-z]');

String _text(PlanFields fields, String key) => fields[key] as String? ?? '';

Iterable<PlanFields> _items(PlanFields fields, String key) =>
    (fields[key] as List? ?? const []).cast<PlanFields>();

String _list(Iterable<String> values) {
  final items = values.toList(growable: false);
  if (items.length < 2) return items.join();
  return '${items.take(items.length - 1).join(', ')} and ${items.last}';
}

String _lower(String value) => _leadingWord.hasMatch(value)
    ? '${value[0].toLowerCase()}${value.substring(1)}'
    : value;

/// The full and short plan texts that the React app makes from the chart.
String renderPlanMarkdown(
  String title,
  List<PlanFields> steps, {
  bool simple = false,
  List<String> papers = const [],
}) {
  final real = steps.where((step) => step['human'] != true).toList();
  final loose = steps.where((step) => step['human'] == true).toList();
  final stages = <String, List<PlanFields>>{};
  for (final step in real) {
    final stage = _text(step, 'stage');
    (stages[stage.isEmpty ? 'Steps' : stage] ??= []).add(step);
  }
  final out = ['# $title', '', '## Context', ''];
  if (real.isEmpty) {
    out.addAll(['Nothing has been planned yet.', '']);
  } else {
    final plural = real.length == 1 ? 'step' : 'steps';
    final grouping = stages.length > 1
        ? ' in ${stages.length} stages: ${_list(stages.keys)}.'
        : '.';
    out.addAll([
      'This plan has ${real.length} $plural$grouping It starts with '
          '"${_text(real.first, 'name')}" and ends with "${_text(real.last, 'name')}".',
      '',
    ]);
    if (real.any((step) => _text(step, 'status').isNotEmpty)) {
      final done = real.where((step) => step['status'] == 'done').length;
      final doing = real.where((step) => step['status'] == 'doing').length;
      final progress = doing == 0 ? '' : ' and $doing in progress';
      out.addAll([
        'So far $done of ${real.length} steps are done$progress.',
        '',
      ]);
    }
    out.addAll(['## Overview', '']);
    for (final (index, step) in real.indexed) {
      final summary = _text(step, 'summary');
      final state = _text(step, 'status');
      final description = summary.isEmpty ? '' : ': ${_lower(summary)}';
      final suffix = state.isEmpty || state == 'todo'
          ? ''
          : ' (${_status[state] ?? state})';
      out.add('${index + 1}. **${_text(step, 'name')}**$description$suffix');
    }
    out.add('');
  }

  var number = 0;
  for (final (stageIndex, stage) in stages.entries.indexed) {
    final prefix = stages.length > 1 ? 'Stage ${stageIndex + 1}: ' : '';
    out.addAll(['## $prefix${stage.key}', '']);
    for (final step in stage.value) {
      number++;
      out.addAll(['### $number. ${_text(step, 'name')}', '']);
      final explanation = _text(step, 'explanation');
      final proof = _text(step, 'proof');
      final state = _text(step, 'status');
      if (explanation.isNotEmpty) out.addAll([explanation, '']);
      if (proof.isNotEmpty) {
        out.addAll([
          '**Proof it works:** $proof Do not call this step done until this has been checked for real.',
          '',
        ]);
      } else if (step['decision'] != true) {
        out.addAll(['**Proof it works:** not written yet.', '']);
      }
      if (state.isNotEmpty)
        out.addAll(['Status: ${_status[state] ?? state}.', '']);
      final owner = _text(step, 'owner');
      final priority = _text(step, 'priority');
      final responsibility = [
        if (owner.isNotEmpty) 'Who: $owner',
        if (priority.isNotEmpty) 'Importance: $priority',
      ];
      if (responsibility.isNotEmpty)
        out.addAll(['${responsibility.join('; ')}.', '']);
      final checks = _items(step, 'checks');
      if (checks.isNotEmpty) {
        out.addAll(['To do in this step:', '']);
        for (final check in checks) {
          out.add(
            '- [${check['done'] == true ? 'x' : ' '}] ${_text(check, 'text')}',
          );
        }
        out.add('');
      }
      if (simple) continue;
      _writeHandoffs(step, out);
      final uses = (step['uses'] as List? ?? const []).cast<String>();
      if (uses.isNotEmpty) out.addAll(['Uses: ${_list(uses)}.', '']);
    }
  }
  if (loose.isNotEmpty) {
    out.addAll([
      '## Ideas not worked out yet',
      '',
      'These were added by hand and are not part of the plan until they are worked out.',
      '',
    ]);
    for (final step in loose) {
      final summary = _text(step, 'summary');
      out.add(
        '- ${_text(step, 'name')}${summary.isEmpty ? '' : ': ${_lower(summary)}'}',
      );
    }
    out.add('');
  }
  if (papers.isNotEmpty) {
    out.addAll([
      '## Building this',
      '',
      'This plan comes with these documents: ${papers.join(', ')}. They are the source of truth for the work, and the rules in constitution.md are never broken.',
      '',
      '1. **Build it**: carry out tasks.md one task at a time, in its order.',
      '2. **Close the gap**: when the tasks are done, hold what was built against spec.md, plan.md and tasks.md, and add anything still missing to tasks.md as new tasks.',
      '3. Do 1 and 2 again until the second step finds nothing missing.',
      '',
    ]);
  }
  return out.join('\n');
}

void _writeHandoffs(PlanFields step, List<String> out) {
  final receives = _items(step, 'receives');
  final handsOn = _items(step, 'handsOn');
  final failed = _items(step, 'ifItFails');
  final lines = <String>[
    if (receives.isNotEmpty)
      'It starts once it has ${_list(receives.map((line) => '${_text(line, 'what')} from "${_text(line, 'from')}"'))}.',
    if (handsOn.isNotEmpty)
      'When it is finished, it passes ${_list(handsOn.map((line) => '${_text(line, 'what')} to "${_text(line, 'to')}"'))}.',
    if (failed.isNotEmpty)
      'If it does not pass, the work goes back to ${_list(failed.map((line) => '"${_text(line, 'backTo')}"'))} to be done again.',
    if (handsOn.isEmpty && failed.isEmpty && receives.isNotEmpty)
      'This is the last step.',
  ];
  for (final line in handsOn) {
    final goal = _text(line, 'goal');
    final grade = _text(line, 'grade');
    final onFail = _text(line, 'onFail');
    if (goal.isNotEmpty)
      lines.add('The point of handing over ${_text(line, 'what')} is: $goal.');
    if (grade.isNotEmpty)
      lines.add('It only moves on to "${_text(line, 'to')}" when: $grade.');
    if (onFail.isNotEmpty) lines.add('If that fails: $onFail.');
    for (final extra in _items(line, 'more')) {
      lines.add('${_text(extra, 'label')}: ${_text(extra, 'value')}.');
    }
  }
  if (lines.isNotEmpty) out.addAll([lines.join(' '), '']);
}
