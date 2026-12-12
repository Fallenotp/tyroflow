import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';

import 'appearance_panel.dart';
import 'generated/papers.dart';
import 'look.dart';
import 'plan_data.dart';
import 'plan_renderer.dart';
import 'record.dart';
import 'save_plan_device.dart'
    if (dart.library.js_interop) 'save_plan_web.dart';

class PlanPanel extends StatefulWidget {
  const PlanPanel({
    required this.record,
    required this.askAbout,
    this.save = saveMarkdown,
    super.key,
  });

  final TyroflowRecord record;
  final ValueChanged<String> askAbout;
  final Future<bool> Function(String filename, String text) save;

  @override
  State<PlanPanel> createState() => _PlanPanelState();
}

class _PlanPanelState extends State<PlanPanel> {
  final editor = TextEditingController();
  final scroll = ScrollController();
  String page = '';
  String picked = '';
  bool short = false;
  bool? detailsChoice;
  bool editing = false;
  bool copied = false;
  Timer? copyTimer;

  @override
  void dispose() {
    copyTimer?.cancel();
    editor.dispose();
    scroll.dispose();
    super.dispose();
  }

  void _page(String next) {
    if (scroll.hasClients) scroll.jumpTo(0);
    setState(() {
      page = next;
      editing = false;
      picked = '';
    });
  }

  Future<void> _copy(String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    setState(() => copied = true);
    copyTimer?.cancel();
    copyTimer = Timer(const Duration(milliseconds: 1500), () {
      if (mounted) setState(() => copied = false);
    });
  }

  Future<void> _save(String filename, String text) async {
    try {
      await widget.save(filename, text);
    } on Exception {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The file could not be saved.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.record,
    builder: (context, _) {
      final data = PlanData(widget.record);
      final docs = {
        for (final paper in sourcePaperPages)
          if (data.papers.containsKey(paper.paper)) paper.paper: paper,
      };
      final current = docs[page];
      final content = current == null
          ? renderPlanMarkdown(
              data.title,
              data.steps,
              simple: short,
              papers: docs.values.map((item) => item.file).toList(),
            )
          : data.papers[current.paper]!;
      final name = current?.file.split('/').last ?? 'plan.md';
      final colors = colorsOf(context);
      final details =
          detailsChoice ?? ReaderAppearanceView.of(context).paperDetails;
      final toolbar = [
        _PlanButton(
          id: 'plan-simple',
          icon: Icons.short_text,
          label: short ? 'Short version' : 'Full version',
          press: () => setState(() => short = !short),
        ),
        _PlanButton(
          id: 'plan-copy',
          icon: Icons.copy_outlined,
          label: copied ? 'Copied' : 'Copy the plan',
          press: () => _copy(content),
        ),
        _PlanButton(
          id: 'plan-save',
          icon: Icons.download_outlined,
          label: 'Save as a file',
          press: () => _save(name, content),
        ),
      ];
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            decoration: BoxDecoration(
              border: Border(bottom: BorderSide(color: colors['hair']!)),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: LayoutBuilder(
              builder: (context, constraints) {
                if (constraints.maxWidth >= 200 && constraints.maxWidth < 420) {
                  return Row(
                    children: [
                      for (final (index, item) in toolbar.indexed) ...[
                        if (index > 0) const SizedBox(width: 8),
                        Expanded(child: item),
                      ],
                    ],
                  );
                }
                return Wrap(spacing: 8, runSpacing: 6, children: toolbar);
              },
            ),
          ),
          if (docs.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  ChoiceChip(
                    key: const ValueKey('paper-plan'),
                    selected: current == null,
                    label: const Text('The plan'),
                    onSelected: (_) => _page(''),
                  ),
                  for (final paper in docs.values)
                    ChoiceChip(
                      key: ValueKey('paper-${paper.paper}'),
                      selected: page == paper.paper,
                      label: Text(paper.tab),
                      onSelected: (_) => _page(paper.paper),
                    ),
                  TextButton(
                    key: const ValueKey('paper-details'),
                    onPressed: () => setState(() {
                      detailsChoice = !details;
                      if (details) editing = false;
                    }),
                    child: Text(details ? 'Hide details' : 'Show details'),
                  ),
                ],
              ),
            ),
          if (docs.isNotEmpty && details)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 6, 20, 6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    current == null
                        ? 'Saved as plan.md. This page is written from the chart, so it is changed by changing the chart.'
                        : 'Saved as ${current.file}. ${current.what}',
                    key: const ValueKey('paper-info'),
                  ),
                  if (current != null)
                    Wrap(
                      children: [
                        if (editing) ...[
                          TextButton(
                            key: const ValueKey('paper-keep'),
                            onPressed: () {
                              final next = editor.text.trim();
                              if (next.isNotEmpty && next != content) {
                                widget.record.log('paper.set', {
                                  'name': current.paper,
                                  'text': next,
                                });
                              }
                              setState(() => editing = false);
                            },
                            child: const Text('Keep my changes'),
                          ),
                          TextButton(
                            key: const ValueKey('paper-drop'),
                            onPressed: () => setState(() => editing = false),
                            child: const Text('Leave it as it was'),
                          ),
                        ] else
                          TextButton(
                            key: const ValueKey('paper-edit'),
                            onPressed: () => setState(() {
                              editor.text = content;
                              editing = true;
                            }),
                            child: const Text('Change this page'),
                          ),
                      ],
                    ),
                ],
              ),
            ),
          Expanded(
            child: editing
                ? Padding(
                    padding: const EdgeInsets.all(20),
                    child: TextField(
                      key: const ValueKey('paper-write'),
                      controller: editor,
                      maxLines: null,
                      expands: true,
                      decoration: InputDecoration(
                        labelText: 'The page ${current?.tab ?? ''}',
                      ),
                    ),
                  )
                : SingleChildScrollView(
                    controller: scroll,
                    padding: const EdgeInsets.fromLTRB(38, 22, 28, 60),
                    child: SelectionArea(
                      onSelectionChanged: (selection) {
                        final text = selection?.plainText.trim() ?? '';
                        if (text != picked) setState(() => picked = text);
                      },
                      child: MarkdownBody(
                        key: ValueKey(current == null ? 'plan' : 'paper'),
                        data: content,
                        imageBuilder: (_, _, alt) => Text(alt ?? ''),
                        styleSheet: MarkdownStyleSheet(
                          h1: TextStyle(
                            color: colors['text'],
                            fontSize: 24,
                            fontWeight: FontWeight.w800,
                          ),
                          h2: TextStyle(
                            color: colors['text'],
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                          ),
                          h3: TextStyle(
                            color: colors['text'],
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                          p: TextStyle(
                            color: colors['text'],
                            fontSize: 15,
                            height: ReaderAppearanceView.spacingOf(
                              context,
                              1.55,
                            ),
                          ),
                          blockSpacing: 20,
                        ),
                      ),
                    ),
                  ),
          ),
          if (picked.length > 1 && current == null && !editing)
            Align(
              alignment: Alignment.center,
              child: FilledButton.icon(
                key: const ValueKey('plan-ask'),
                onPressed: () => widget.askAbout(picked),
                icon: const Icon(Icons.chat_bubble_outline, size: 16),
                label: const Text('Ask about the highlighted words'),
              ),
            ),
        ],
      );
    },
  );
}

class _PlanButton extends StatelessWidget {
  const _PlanButton({
    required this.id,
    required this.icon,
    required this.label,
    required this.press,
  });

  final String id;
  final IconData icon;
  final String label;
  final VoidCallback press;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final compact = constraints.maxWidth < 112;
      final colors = colorsOf(context);
      return TextButton(
        key: ValueKey(id),
        onPressed: press,
        style: TextButton.styleFrom(
          foregroundColor: colors['text'],
          backgroundColor: colors['chip'],
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          minimumSize: const Size(0, 32),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          textStyle: const TextStyle(fontSize: 13),
          padding: EdgeInsets.symmetric(
            horizontal: compact ? 4 : 10,
            vertical: 5,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!compact) ...[Icon(icon, size: 14), const SizedBox(width: 6)],
            Flexible(
              child: Text(
                label,
                textAlign: TextAlign.center,
                style: TextStyle(color: colors['text'], fontSize: 13),
              ),
            ),
          ],
        ),
      );
    },
  );
}
