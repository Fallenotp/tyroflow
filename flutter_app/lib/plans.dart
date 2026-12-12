import 'package:flutter/material.dart';

import 'look.dart';
import 'record.dart';

class PlansMenu extends StatefulWidget {
  const PlansMenu({
    required this.record,
    required this.onClose,
    this.addPanel,
    super.key,
  });

  final TyroflowRecord record;
  final VoidCallback onClose;
  final VoidCallback? addPanel;

  @override
  State<PlansMenu> createState() => _PlansMenuState();
}

class _PlansMenuState extends State<PlansMenu> {
  final name = TextEditingController();
  bool history = false;
  bool showRemoved = false;

  @override
  void dispose() {
    name.dispose();
    super.dispose();
  }

  void _make() {
    final value = name.text.trim();
    widget.record.log('plan.new', {
      'id': widget.record.id(),
      'name': value.isEmpty ? 'New plan' : value,
    });
    widget.onClose();
  }

  Future<void> _rename(SavedPlan plan) async {
    final editor = TextEditingController(text: plan.name);
    try {
      final value = await showDialog<String>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Rename'),
          content: TextField(
            controller: editor,
            autofocus: true,
            onSubmitted: (value) => Navigator.pop(context, value),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(context, editor.text),
              child: const Text('Save'),
            ),
          ],
        ),
      );
      if (mounted && value != null && value.trim().isNotEmpty) {
        widget.record.log('plan.rename', {'id': plan.id, 'name': value.trim()});
      }
    } finally {
      editor.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    final record = widget.record;
    final colors = colorsOf(context);
    final live = record.plans.where((plan) => !plan.removed).toList();
    final gone = record.plans.where((plan) => plan.removed).toList();
    return Material(
      elevation: 12,
      color: colors['chip'],
      borderRadius: BorderRadius.circular(14),
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (history) ...[
              Row(
                children: [
                  TextButton(
                    key: const ValueKey('history-back'),
                    onPressed: () => setState(() => history = false),
                    child: const Text('Back'),
                  ),
                  const Expanded(child: Text('What has happened in this plan')),
                ],
              ),
              if (record.planEvents.isEmpty)
                const Text('Nothing has been changed yet.'),
              for (final event in record.planEvents.toList().reversed)
                if (_historyLabel(event) case final String label)
                  ListTile(
                    title: Text(label),
                    trailing: event['type'] == 'rewind'
                        ? TextButton(
                            onPressed: () =>
                                record.log('rewind.off', {'k0': event['k']}),
                            child: const Text('Bring it all back'),
                          )
                        : TextButton(
                            onPressed: () =>
                                record.log('rewind', {'before': event['k']}),
                            child: const Text('Go back to before this'),
                          ),
                  ),
            ] else ...[
              if (widget.addPanel case final add?)
                TextButton.icon(
                  key: const ValueKey('add-blank-panel'),
                  onPressed: add,
                  icon: const Icon(Icons.add),
                  label: const Text('Add a blank panel'),
                ),
              Text(
                'Your plans',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: colors['muted'],
                ),
              ),
              const SizedBox(height: 8),
              for (final plan in live)
                Row(
                  children: [
                    Expanded(
                      child: TextButton(
                        key: ValueKey('plan-open-${plan.id}'),
                        onPressed: () {
                          record.log('plan.open', {'id': plan.id});
                          widget.onClose();
                        },
                        style: TextButton.styleFrom(
                          foregroundColor: colors['text'],
                          backgroundColor: plan.id == record.current
                              ? colors['panel']
                              : null,
                          alignment: Alignment.centerLeft,
                        ),
                        child: Row(
                          children: [
                            if (plan.id == record.current) ...[
                              const Icon(Icons.check, size: 14),
                              const SizedBox(width: 8),
                            ],
                            Expanded(
                              child: Text(
                                plan.name,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    QuietButton(
                      id: 'plan-rename-${plan.id}',
                      label: 'Rename ${plan.name}',
                      icon: Icons.edit_outlined,
                      onPressed: () => _rename(plan),
                    ),
                    QuietButton(
                      id: 'plan-copy-${plan.id}',
                      label: 'Make a copy of ${plan.name}',
                      icon: Icons.copy_outlined,
                      onPressed: () => record.log('plan.new', {
                        'id': record.id(),
                        'name': '${plan.name} copy',
                        'from': plan.id,
                      }),
                    ),
                    if (live.length > 1)
                      QuietButton(
                        id: 'plan-remove-${plan.id}',
                        label: 'Remove ${plan.name}',
                        icon: Icons.delete_outline,
                        onPressed: () =>
                            record.log('plan.remove', {'id': plan.id}),
                      ),
                  ],
                ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      key: const ValueKey('plan-new-name'),
                      controller: name,
                      decoration: InputDecoration(
                        hintText: controlHint(
                          'plan-new-name',
                          'Name a new plan',
                        ),
                      ),
                      onSubmitted: (_) => _make(),
                    ),
                  ),
                  const SizedBox(width: 6),
                  FilledButton(
                    key: const ValueKey('plan-new'),
                    onPressed: _make,
                    child: Text(controlLabel('plan-new', 'New plan')),
                  ),
                ],
              ),
              TextButton.icon(
                key: const ValueKey('open-history'),
                icon: const Icon(Icons.history, size: 14),
                onPressed: () => setState(() => history = true),
                label: Text(controlLabel('open-history', 'History')),
              ),
              if (gone.isNotEmpty)
                TextButton(
                  onPressed: () => setState(() => showRemoved = !showRemoved),
                  child: Text('Removed plans (${gone.length})'),
                ),
              if (showRemoved)
                for (final plan in gone)
                  ListTile(
                    title: Text(plan.name),
                    trailing: TextButton(
                      onPressed: () =>
                          record.log('plan.restore', {'id': plan.id}),
                      child: const Text('Bring back'),
                    ),
                  ),
            ],
          ],
        ),
      ),
    );
  }

  String? _historyLabel(Event event) => switch (event['type']) {
    'note.add' => 'Added a note to the scratch pad',
    'note.remove' => 'Removed a note',
    'rewind' => 'Went back to an earlier point',
    'chart.undo' => 'Undid a change',
    'chart.redo' => 'Redid a change',
    'chart.op' => 'Changed the chart',
    _ => null,
  };
}
