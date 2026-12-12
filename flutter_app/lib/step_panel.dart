import 'package:flutter/material.dart';

import 'chart_data.dart';
import 'look.dart';
import 'plan_data.dart';
import 'record.dart';

enum StepQuestion {
  proof(
    'Write the proof line for this step in plain English and put it on the step.',
  ),
  fullPage(
    'Write this step up in full detail for me, in plain English, and put it on the step.',
  );

  const StepQuestion(this.message);
  final String message;
}

class StepPanel extends StatefulWidget {
  const StepPanel({
    required this.record,
    required this.stepId,
    required this.close,
    required this.chat,
    required this.ask,
    super.key,
  });

  final TyroflowRecord record;
  final String? stepId;
  final VoidCallback close;
  final ValueChanged<ChartStep> chat;
  final void Function(ChartStep, StepQuestion) ask;

  @override
  State<StepPanel> createState() => _StepPanelState();
}

class _StepPanelState extends State<StepPanel> {
  final checkDraft = TextEditingController();

  @override
  void dispose() {
    checkDraft.dispose();
    super.dispose();
  }

  void _set(ChartStep step, String field, String text) {
    widget.record.log('box.edit', {
      'box': step.id,
      'fields': {field: text},
    });
  }

  Future<void> _edit(ChartStep step, {bool detailOnly = false}) async {
    final fields = detailOnly
        ? {'detail': 'In detail'}
        : {
            'name': 'Name',
            'short': 'Short description',
            'about': 'What it is',
            'how': 'How it works',
            'watch': 'Watch out for',
            'proof': 'Proof it works',
            'area': 'Area',
          };
    final draft = <String, String>{
      for (final key in fields.keys)
        key: switch (key) {
          'name' => step.name,
          'short' => step.short,
          'about' =>
            (step.fields['about'] ?? step.fields['explanation']) as String? ??
                '',
          'area' =>
            (step.fields['area'] ?? step.fields['lane']) as String? ?? '',
          _ => step.fields[key] as String? ?? '',
        },
    };
    final changes = <String, String>{};
    final saved = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(detailOnly ? step.name : 'Edit this step'),
        content: SizedBox(
          width: 520,
          child: ListView(
            shrinkWrap: true,
            children: [
              for (final entry in fields.entries)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: TextFormField(
                    initialValue: draft[entry.key],
                    minLines: detailOnly ? 5 : 1,
                    maxLines: detailOnly ? 15 : 5,
                    decoration: InputDecoration(labelText: entry.value),
                    onChanged: (text) => changes[entry.key] = text,
                  ),
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Keep my changes'),
          ),
        ],
      ),
    );
    if (!mounted || saved != true) return;
    changes.removeWhere(
      (key, value) =>
          value == draft[key] || (key == 'name' && value.trim().isEmpty),
    );
    if (changes.isNotEmpty)
      widget.record.log('box.edit', {'box': step.id, 'fields': changes});
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.record,
    builder: (context, _) {
      final data = PlanData(widget.record);
      final step = data.chart.steps[widget.stepId];
      if (step == null)
        return const Center(child: Text('Pick a step or a line on the chart.'));
      final colors = colorsOf(context);
      final proof = step.fields['proof'] as String? ?? '';
      final detail = step.fields['detail'] as String? ?? '';
      final area =
          (step.fields['area'] ?? step.fields['lane']) as String? ?? '';
      final about =
          (step.fields['about'] ?? step.fields['explanation']) as String?;
      final checks = data.checks(step.id).toList();
      final incoming = data.into(step.id);
      final outgoing = data.outOf(step.id);
      final kind = switch (step.kind) {
        'frontend' => 'Front end',
        'backend' => 'Back end',
        'database' => 'Data',
        'cloud' => 'Online service',
        'security' => 'Safety',
        _ => 'Outside',
      };
      return ListView(
        key: const ValueKey('details'),
        padding: const EdgeInsets.fromLTRB(24, 22, 24, 28),
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      step.name,
                      style: const TextStyle(
                        fontSize: 26,
                        fontWeight: FontWeight.w800,
                        height: 1.15,
                        letterSpacing: -.52,
                      ),
                    ),
                    if (step.short.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          step.short,
                          style: TextStyle(
                            color: colors['muted'],
                            fontWeight: FontWeight.w600,
                            fontSize: 14,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              QuietButton(
                id: 'details-close',
                label: 'Close this step',
                icon: Icons.close,
                onPressed: widget.close,
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            key: const ValueKey('details-kind'),
            children: [
              Container(
                width: 20,
                height: 13,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(4),
                  color: colors['${step.kind}-fill'],
                  border: Border.all(
                    color: colors['${step.kind}-stroke'] ?? colors['muted']!,
                  ),
                ),
              ),
              const SizedBox(width: 7),
              Flexible(
                child: Text(
                  area.isEmpty
                      ? '$kind · in no area yet'
                      : '$kind · in the area $area',
                  style: TextStyle(color: colors['muted'], fontSize: 13),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            about ?? 'Nothing written about this step yet.',
            style: const TextStyle(
              fontSize: 17,
              height: 1.5,
              fontWeight: FontWeight.w500,
            ),
          ),
          if (step.fields['how'] case final String how when how.isNotEmpty) ...[
            _heading('How it works'),
            Text(how),
          ],
          if (step.fields['watch'] case final String watch
              when watch.isNotEmpty) ...[
            _heading('Watch out for'),
            Text(watch),
          ],
          _heading('Proof it works'),
          if (proof.isNotEmpty)
            Text(proof, key: const ValueKey('details-proof'))
          else
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                const Text(
                  'Nothing yet says how you will know this step is really done.',
                ),
                TextButton(
                  key: const ValueKey('proof-ask'),
                  onPressed: () => widget.ask(step, StepQuestion.proof),
                  child: const Text('Ask the AI to write it'),
                ),
              ],
            ),
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerLeft,
            child: Wrap(
              spacing: 4,
              runSpacing: 4,
              children: [
                for (final (id, label) in [
                  ('todo', 'Not started'),
                  ('doing', 'In progress'),
                  ('done', 'Done'),
                ])
                  ChoiceChip(
                    key: ValueKey('status-$id'),
                    label: Text(label),
                    selected: (step.fields['status'] ?? 'todo') == id,
                    showCheckmark: false,
                    onSelected: (selected) {
                      if (selected) _set(step, 'status', id);
                    },
                  ),
              ],
            ),
          ),
          _heading('Who and how important'),
          _StepField(
            key: ValueKey('owner-${step.id}'),
            id: 'pm-owner',
            label: 'Who is doing it (a person or an AI)',
            value: step.fields['owner'] as String? ?? '',
            onSave: (text) => _set(step, 'owner', text),
          ),
          const SizedBox(height: 8),
          DropdownButtonFormField<String>(
            key: const ValueKey('pm-priority'),
            initialValue: step.fields['priority'] as String? ?? '',
            decoration: const InputDecoration(labelText: 'How important'),
            items: const [
              DropdownMenuItem(value: '', child: Text('Not set')),
              DropdownMenuItem(value: 'low', child: Text('Low')),
              DropdownMenuItem(value: 'normal', child: Text('Normal')),
              DropdownMenuItem(value: 'high', child: Text('High')),
            ],
            onChanged: (priority) {
              if (priority != null) _set(step, 'priority', priority);
            },
          ),
          _heading(
            checks.isEmpty
                ? 'Checklist'
                : 'Checklist (${checks.where((check) => check['done'] == true).length} of ${checks.length} done)',
          ),
          for (final item in checks)
            Row(
              children: [
                Expanded(
                  child: CheckboxListTile(
                    key: ValueKey('check-${item['id']}'),
                    value: item['done'] == true,
                    title: Text(item['text'] as String),
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    onChanged: (_) =>
                        widget.record.log('check.toggle', {'id': item['id']}),
                  ),
                ),
                QuietButton(
                  id: 'remove-${item['id']}',
                  label: 'Remove ${item['text']}',
                  icon: Icons.close,
                  onPressed: () =>
                      widget.record.log('check.remove', {'id': item['id']}),
                ),
              ],
            ),
          TextField(
            key: const ValueKey('check-input'),
            controller: checkDraft,
            decoration: const InputDecoration(
              labelText: 'Add to the checklist',
            ),
            onSubmitted: (text) {
              final next = text.trim();
              if (next.isEmpty) return;
              widget.record.log('check.add', {
                'id': widget.record.id(),
                'box': step.id,
                'text': next,
              });
              checkDraft.clear();
            },
          ),
          _heading('In detail'),
          _StepField(
            key: ValueKey('detail-${step.id}'),
            id: 'detail-text',
            label: 'The fine detail of this step',
            value: detail,
            lines: 4,
            onSave: (next) => _set(step, 'detail', next),
          ),
          if (incoming.isNotEmpty || outgoing.isNotEmpty)
            _heading('What comes in and goes out'),
          for (final line in incoming)
            Text('From ${data.nameOf(line.from)}: ${line.label}'),
          for (final line in outgoing)
            Text(
              '${line.role == 'error' ? 'Back to' : 'To'} ${data.nameOf(line.to)}: ${line.label}',
            ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 5,
            children: [
              TextButton.icon(
                key: const ValueKey('details-ask'),
                onPressed: () => widget.ask(step, StepQuestion.fullPage),
                icon: const Icon(Icons.auto_awesome, size: 15),
                label: Text(
                  detail.isEmpty
                      ? 'Ask the AI to write it up in detail'
                      : 'Write it up again',
                ),
              ),
              TextButton.icon(
                key: const ValueKey('details-edit'),
                onPressed: () => _edit(step),
                icon: const Icon(Icons.edit_outlined, size: 15),
                label: const Text('Edit'),
              ),
              TextButton.icon(
                key: const ValueKey('details-page'),
                onPressed: () => _edit(step, detailOnly: true),
                icon: const Icon(Icons.description_outlined, size: 15),
                label: const Text('Blank page'),
              ),
              TextButton(
                key: const ValueKey('step-chat'),
                onPressed: () => widget.chat(step),
                child: const Text('Talk about this step'),
              ),
              TextButton.icon(
                key: const ValueKey('details-remove'),
                onPressed: () {
                  widget.record.log('chart.op', {
                    'op': {'op': 'remove_box', 'id': step.id},
                  });
                  widget.close();
                },
                icon: const Icon(Icons.delete_outline, size: 15),
                label: const Text('Remove this step'),
              ),
            ],
          ),
        ],
      );
    },
  );

  Widget _heading(String label) => Padding(
    padding: const EdgeInsets.only(top: 22, bottom: 6),
    child: Text(
      label,
      style: TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w800,
        letterSpacing: .26,
        color: colorsOf(context)['muted'],
      ),
    ),
  );
}

class _StepField extends StatefulWidget {
  const _StepField({
    required this.id,
    required this.label,
    required this.value,
    required this.onSave,
    this.lines = 1,
    super.key,
  });

  final String id;
  final String label;
  final String value;
  final ValueChanged<String> onSave;
  final int lines;

  @override
  State<_StepField> createState() => _StepFieldState();
}

class _StepFieldState extends State<_StepField> {
  late final TextEditingController controller = TextEditingController(
    text: widget.value,
  );
  final focus = FocusNode();

  @override
  void didUpdateWidget(_StepField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!focus.hasFocus && widget.value != oldWidget.value)
      controller.text = widget.value;
  }

  @override
  void dispose() {
    controller.dispose();
    focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Focus(
    onFocusChange: (focused) {
      if (mounted && !focused && controller.text != widget.value) {
        widget.onSave(controller.text);
      }
    },
    child: TextField(
      key: ValueKey(widget.id),
      controller: controller,
      focusNode: focus,
      minLines: widget.lines,
      maxLines: widget.lines == 1 ? 1 : 12,
      decoration: InputDecoration(labelText: widget.label),
    ),
  );
}
