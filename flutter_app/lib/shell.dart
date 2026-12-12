import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import 'appearance_panel.dart';
import 'chart_data.dart';
import 'chart_panel.dart';
import 'chat.dart';
import 'chat_panel.dart';
import 'connection_panel.dart';
import 'look.dart';
import 'plan_panel.dart';
import 'plans.dart';
import 'record.dart';
import 'reader_appearance.dart';
import 'record_sync.dart';
import 'settings_sheet.dart';
import 'step_panel.dart';

enum Panel {
  chat('chat', 'Chat', Icons.chat_bubble_outline),
  canvas('canvas', 'Flowchart', Icons.account_tree_outlined),
  scratch('scratch', 'Scratch pad', Icons.sticky_note_2_outlined),
  plan('extra1', 'Plan', Icons.description_outlined),
  details('extra2', 'Details', Icons.menu_book_outlined);

  const Panel(this.id, this.label, this.icon);

  final String id;
  final String label;
  final IconData icon;
}

class TyroflowShell extends StatefulWidget {
  const TyroflowShell({
    required this.changeTheme,
    this.helperOrigin,
    this.reader,
    this.changeReader,
    super.key,
  });
  final ValueChanged<ThemeMode> changeTheme;
  final Uri? helperOrigin;
  final ValueNotifier<ReaderAppearance>? reader;
  final ValueChanged<ReaderAppearance>? changeReader;

  @override
  State<TyroflowShell> createState() => _TyroflowShellState();
}

class _TyroflowShellState extends State<TyroflowShell> {
  final record = TyroflowRecord();
  late ChatSession chat;
  RecordSync? recordSync;
  int helperAttempt = 0;
  final order = Panel.values.toList();
  final opened = <Panel>[Panel.chat, Panel.canvas];
  final draftNote = TextEditingController();
  Panel phoneTab = Panel.canvas;
  Panel focus = Panel.canvas;
  Panel? naming;
  Panel? lastTapped;
  final tapClock = Stopwatch();
  int maxPanels = 4;
  bool plansOpen = false;
  List<double>? sizes;
  List<Panel>? stepAside;
  ChartStep? selectedStep;
  String? chatStep;

  @override
  void initState() {
    super.initState();
    chat = ChatSession(record, HelperChat(widget.helperOrigin));
    if (widget.helperOrigin != null) unawaited(_startInitialSync());
  }

  @override
  void dispose() {
    draftNote.dispose();
    recordSync?.dispose();
    chat.dispose();
    record.dispose();
    super.dispose();
  }

  String nameOf(Panel panel) => record.panelNames[panel.id] ?? panel.label;

  void _limit() {
    while (opened.length > maxPanels) {
      opened.removeAt(0);
    }
    if (!opened.contains(focus)) focus = opened.last;
  }

  void tapTab(Panel panel, bool phone) {
    setState(() {
      if (phone) {
        phoneTab = panel;
        return;
      }
      if (stepAside case final saved?) {
        stepAside = null;
        if (panel == Panel.details && opened.contains(panel)) {
          opened
            ..clear()
            ..addAll(saved.where((item) => item != Panel.details));
          if (!opened.contains(Panel.canvas)) opened.add(Panel.canvas);
          focus = Panel.canvas;
          sizes = null;
          return;
        }
      }
      if (opened.contains(panel)) {
        if (opened.length > 1) opened.remove(panel);
      } else {
        opened.add(panel);
        focus = panel;
      }
      _limit();
      sizes = null;
    });
  }

  void _tabPressed(Panel panel, bool phone) {
    if (lastTapped == panel && tapClock.elapsed < kDoubleTapTimeout) {
      lastTapped = null;
      _startNaming(panel, phone);
      return;
    }
    lastTapped = panel;
    tapClock
      ..reset()
      ..start();
    tapTab(panel, phone);
  }

  void _startNaming(Panel panel, bool phone) {
    setState(() {
      naming = panel;
      if (!phone && !opened.contains(panel)) {
        opened.add(panel);
        focus = panel;
        _limit();
        sizes = null;
      }
    });
  }

  void _rename(Panel panel, String value) {
    final name = value.trim();
    if (name != nameOf(panel)) {
      record.log('panel.name', {'id': panel.id, 'name': name});
    }
    setState(() => naming = null);
  }

  void _reorder(Panel source, Panel target) {
    if (source == target) return;
    setState(() {
      final index = order.indexOf(target);
      order.remove(source);
      order.insert(index, source);
      focus = source;
      sizes = null;
    });
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: record,
    builder: (context, _) => Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, box) {
            final phone = box.maxWidth < 700;
            final visible = phone
                ? [phoneTab]
                : order.where(opened.contains).toList();
            final current = phone
                ? phoneTab
                : visible.contains(focus)
                ? focus
                : visible.first;
            final bar = _bar(phone, box.maxWidth, visible, current);
            return Stack(
              children: [
                Column(
                  children: [
                    if (!phone) bar,
                    Expanded(child: _panes(visible, phone)),
                    if (phone) bar,
                  ],
                ),
                if (!visible.contains(Panel.chat))
                  Positioned(
                    left: 16,
                    bottom: (phone ? 80.0 : 16.0) +
                        (visible.contains(Panel.canvas) ? 64.0 : 0.0),
                    child: FloatingActionButton(
                      key: const ValueKey('talk-float'),
                      heroTag: null,
                      tooltip: 'Talk',
                      elevation: 0,
                      backgroundColor: colorsOf(context)['accent'],
                      foregroundColor: Colors.white,
                      shape: const CircleBorder(),
                      onPressed: () => tapTab(Panel.chat, phone),
                      child: const Icon(Icons.mic_none, size: 22),
                    ),
                  ),
                if (plansOpen)
                  Positioned.fill(
                    child: GestureDetector(
                      behavior: HitTestBehavior.translucent,
                      onTap: () => setState(() => plansOpen = false),
                    ),
                  ),
                if (plansOpen)
                  Positioned(
                    left: 12,
                    top: phone ? null : 62,
                    bottom: phone ? 66 : null,
                    width: math.min(364, box.maxWidth - 24),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        maxHeight: box.maxHeight - 80,
                      ),
                      child: PlansMenu(
                        record: record,
                        onClose: () => setState(() => plansOpen = false),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    ),
  );

  Widget _bar(bool phone, double width, List<Panel> visible, Panel current) {
    final colors = colorsOf(context);
    final dark = Theme.of(context).brightness == Brightness.dark;
    final plans = Tooltip(
      message: 'Your plans',
      child: TextButton(
        key: const ValueKey('btn-plans'),
        style: TextButton.styleFrom(
          padding: EdgeInsets.symmetric(horizontal: phone ? 0 : 14),
          minimumSize: Size(phone ? 44 : 0, phone ? 44 : 36),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          backgroundColor: colors['chip'],
          foregroundColor: colors['text'],
        ),
        onPressed: () => setState(() => plansOpen = !plansOpen),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.layers_outlined, size: 14),
            if (!phone) ...[
              const SizedBox(width: 6),
              ConstrainedBox(
                constraints: BoxConstraints(maxWidth: width <= 980 ? 112 : 175),
                child: Text(record.plan.name, overflow: TextOverflow.ellipsis),
              ),
            ],
          ],
        ),
      ),
    );
    final tabs = Container(
      decoration: BoxDecoration(
        color: phone ? null : colors['chip'],
        borderRadius: BorderRadius.circular(12),
      ),
      padding: phone ? EdgeInsets.zero : const EdgeInsets.all(3),
      child: Row(
        mainAxisSize: phone ? MainAxisSize.max : MainAxisSize.min,
        mainAxisAlignment: phone
            ? MainAxisAlignment.spaceAround
            : MainAxisAlignment.start,
        children: [
          for (final panel in order)
            if (phone)
              Flexible(child: _tab(panel, phone, true, visible, current))
            else ...[
              if (panel != order.first) const SizedBox(width: 2),
              _tab(
                panel,
                phone,
                width > 980 || panel == current,
                visible,
                current,
              ),
            ],
        ],
      ),
    );
    return Padding(
      key: const ValueKey('shell-bar'),
      padding: phone
          ? const EdgeInsets.fromLTRB(8, 6, 8, 8)
          : const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      child: Row(
        children: [
          if (width > 760) ...[
            const Padding(
              padding: EdgeInsets.only(left: 4, right: 6),
              child: Text(
                'Tyroflow',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
              ),
            ),
            const SizedBox(width: 8),
          ],
          plans,
          SizedBox(width: phone ? 4 : 12),
          if (phone) Expanded(child: tabs) else tabs,
          if (!phone) ...[
            const SizedBox(width: 8),
            TextButton(
              key: const ValueKey('max-panels'),
              onPressed: () => setState(() {
                maxPanels = maxPanels % 4 + 1;
                _limit();
                sizes = null;
              }),
              style: TextButton.styleFrom(foregroundColor: colors['muted']),
              child: Row(
                children: [
                  const Icon(Icons.view_column_outlined, size: 15),
                  const SizedBox(width: 4),
                  Text(
                    '$maxPanels',
                    semanticsLabel: 'Panels shown at once: $maxPanels',
                  ),
                ],
              ),
            ),
            const Spacer(),
          ],
          QuietButton(
            id: 'btn-theme',
            icon: dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
            label: dark ? 'Switch to light' : 'Switch to dark',
            size: phone ? 44 : 36,
            onPressed: () =>
                widget.changeTheme(dark ? ThemeMode.light : ThemeMode.dark),
          ),
        ],
      ),
    );
  }

  Widget _tab(
    Panel panel,
    bool phone,
    bool showName,
    List<Panel> visible,
    Panel current,
  ) {
    final colors = colorsOf(context);
    final selected = current == panel;
    final color = selected && phone
        ? colors['accent']
        : visible.contains(panel)
        ? colors['text']
        : colors['faint'];
    final name = nameOf(panel);
    if (naming == panel) {
      return SizedBox(
        width: phone ? 67 : 102,
        height: 34,
        child: TextFormField(
          key: const ValueKey('tab-name-input'),
          initialValue: name,
          autofocus: true,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 12),
          onFieldSubmitted: (value) => _rename(panel, value),
        ),
      );
    }
    final text = Text(
      name,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: TextStyle(
        fontSize: phone ? 11 : 14,
        fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
        color: color,
      ),
    );
    final icon = Icon(panel.icon, size: phone ? 20 : 16, color: color);
    final tab = AnimatedContainer(
      duration: const Duration(milliseconds: 180),
      height: phone ? 48 : 32,
      padding: EdgeInsets.symmetric(
        horizontal: phone
            ? 4
            : showName
            ? 12
            : 10,
      ),
      decoration: BoxDecoration(
        color: !selected
            ? null
            : phone
            ? colors['accent']!.withValues(alpha: 0.16)
            : colors['raise'],
        borderRadius: BorderRadius.circular(phone ? 14 : 9),
      ),
      child: phone
          ? Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                icon,
                const SizedBox(height: 3),
                FittedBox(fit: BoxFit.scaleDown, child: text),
              ],
            )
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                icon,
                if (showName) ...[
                  const SizedBox(width: 7),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 120),
                    child: text,
                  ),
                ],
              ],
            ),
    );
    return DragTarget<Panel>(
      onAcceptWithDetails: (details) => _reorder(details.data, panel),
      builder: (context, _, _) => Draggable<Panel>(
        data: panel,
        axis: Axis.horizontal,
        feedback: Material(color: Colors.transparent, child: tab),
        childWhenDragging: Opacity(opacity: 0.4, child: tab),
        child: Semantics(
          button: true,
          selected: selected,
          label: name,
          child: InkWell(
            key: ValueKey('btn-${panel.id}'),
            borderRadius: BorderRadius.circular(10),
            onTap: () => _tabPressed(panel, phone),
            onLongPress: () => _startNaming(panel, phone),
            child: tab,
          ),
        ),
      ),
    );
  }

  Widget _panes(List<Panel> visible, bool phone) {
    if (phone) return _enterPane(visible.single, true, false);
    return LayoutBuilder(
      builder: (context, box) {
        final available = box.maxWidth - (visible.length - 1) * 11;
        final widths = sizes?.length == visible.length
            ? sizes!.map((share) => share * available).toList()
            : [
                for (final panel in visible)
                  if (visible.length == 2 && visible.contains(Panel.chat))
                    available / 3 * (panel == Panel.chat ? 1 : 2)
                  else
                    available / visible.length,
              ];
        return Row(
          children: [
            for (var i = 0; i < visible.length; i++) ...[
              SizedBox(
                key: ValueKey(visible[i]),
                width: widths[i],
                child: _enterPane(visible[i], false, visible.length > 1),
              ),
              if (i + 1 < visible.length)
                _separator(i, widths, available, visible),
            ],
          ],
        );
      },
    );
  }

  Widget _enterPane(Panel panel, bool phone, bool canClose) {
    final child = _pane(panel, phone, canClose);
    if (MediaQuery.disableAnimationsOf(context)) return child;
    return TweenAnimationBuilder<double>(
      key: ValueKey(panel),
      tween: Tween(begin: 0, end: 1),
      duration: const Duration(milliseconds: 200),
      curve: Curves.easeInOut,
      child: child,
      builder: (_, progress, child) => Opacity(
        opacity: progress,
        child: Transform.translate(
          offset: Offset(0, 6 * (1 - progress)),
          child: child,
        ),
      ),
    );
  }

  Widget _separator(
    int index,
    List<double> widths,
    double available,
    List<Panel> visible,
  ) => MouseRegion(
    cursor: SystemMouseCursors.resizeLeftRight,
    child: GestureDetector(
      key: ValueKey('sep-$index'),
      behavior: HitTestBehavior.opaque,
      onHorizontalDragUpdate: (delta) => setState(() {
        final minimum = math.min(260.0, available / widths.length);
        final total = widths[index] + widths[index + 1];
        final next = widths[index] + delta.delta.dx;
        if (next < minimum / 2) {
          tapTab(visible[index], false);
          return;
        }
        if (next > total - minimum / 2) {
          tapTab(visible[index + 1], false);
          return;
        }
        final left = next.clamp(
          math.min(minimum, total / 2),
          math.max(total - minimum, total / 2),
        );
        widths[index] = left.toDouble();
        widths[index + 1] = total - left;
        sizes = widths.map((width) => width / available).toList();
      }),
      child: SizedBox(
        width: 11,
        height: double.infinity,
        child: Center(
          child: Container(
            width: 3,
            height: 32,
            decoration: BoxDecoration(
              color: colorsOf(context)['grip']!.withValues(alpha: 0.6),
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ),
      ),
    ),
  );

  void _openStep(ChartStep step, bool phone) {
    setState(() {
      selectedStep = step;
      if (phone) {
        phoneTab = Panel.details;
        return;
      }
      stepAside ??= List.of(opened);
      opened
        ..clear()
        ..addAll([Panel.canvas, Panel.details]);
      focus = Panel.details;
      sizes = null;
    });
  }

  void _showStepChat(ChartStep step, bool phone, [StepQuestion? prompt]) {
    setState(() {
      chatStep = step.id;
      record.log('point', {'kind': 'box', 'id': step.id, 'label': step.name});
      _showChat(phone);
    });
    if (prompt != null && chat.ready) {
      unawaited(
        chat.send(
          prompt.message,
          about: 'box:${step.id}',
          writePage: prompt == StepQuestion.fullPage,
          context:
              'The person is pointing at "${step.name}" [id ${step.id}]. ${step.short}',
        ),
      );
    }
  }

  void _showChat(bool phone) {
    if (phone) {
      phoneTab = Panel.chat;
      return;
    }
    if (!opened.contains(Panel.chat)) opened.add(Panel.chat);
    focus = Panel.chat;
    sizes = null;
    _limit();
  }

  void _askAboutWords(String selection, bool phone) => setState(() {
    final text = String.fromCharCodes(selection.runes.take(400));
    var hash = 0;
    for (final unit in text.codeUnits) {
      hash = (hash * 31 + unit) & 0xffffffff;
    }
    chatStep = null;
    record.log('point', {
      'kind': 'text',
      'id': 't${hash.toRadixString(36)}',
      'label': text,
    });
    _showChat(phone);
  });

  Future<void> _startInitialSync() async {
    final initial = chat;
    await initial.checkConnection();
    if (!mounted || chat != initial || !initial.ready) return;
    final helper = initial.helper;
    final sync = RecordSync(
      record: record,
      read: helper.readRecord,
      append: helper.appendRecord,
    );
    recordSync = sync;
    await sync.start();
  }

  Future<String?> _connectHelper(Uri address, String passcode) async {
    final attempt = ++helperAttempt;
    final helper = HelperChat(address, passcode: passcode);
    final session = ChatSession(record, helper);
    await session.checkConnection();
    if (!mounted || attempt != helperAttempt || !session.ready) {
      session.dispose();
      return 'Could not connect. Check the address and passcode.';
    }

    final nextSync = RecordSync(
      record: record,
      read: helper.readRecord,
      append: helper.appendRecord,
    );
    final previous = chat;
    recordSync?.dispose();
    setState(() {
      chat = session;
      recordSync = nextSync;
    });
    previous.dispose();
    await nextSync.start();
    return nextSync.state == RecordSyncState.offline
        ? 'Chat is connected. Your plans could not be shared yet.'
        : null;
  }

  void _showSettings() {
    final reader = widget.reader;
    if (reader == null) return;
    unawaited(
      showDialog<void>(
        context: context,
        builder: (_) => ValueListenableBuilder(
          valueListenable: reader,
          builder: (context, value, _) => SettingsSheet(
            sections: [
              SettingsSection(
                'look',
                'Look and text',
                AppearancePanel(
                  value: value,
                  change: _saveReader,
                  tour: () {
                    Navigator.of(context).pop();
                    unawaited(_showTour());
                  },
                ),
              ),
              SettingsSection(
                'devices',
                'Other devices',
                ConnectionPanel(
                  address: chat.helper.origin,
                  connect: _connectHelper,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _saveReader(ReaderAppearance value) {
    final change = widget.changeReader;
    if (change == null) {
      widget.reader?.value = value;
    } else {
      change(value);
    }
  }

  void _skipTour() {
    final reader = widget.reader;
    if (reader != null) _saveReader(reader.value.copyWith(tourSeen: true));
  }

  Future<void> _showTour() async {
    final reader = widget.reader;
    if (reader == null) return;
    _skipTour();
    var index = 0;
    const stops = [
      (
        'Talk here',
        'Say your idea however it comes out. Your AI asks questions and draws the plan as you go.',
      ),
      (
        'Your plan is drawn here',
        'Each box is a step. Press one to read what it does. Press a line to see what one step hands to the next.',
      ),
      (
        'What is on screen',
        'The tabs open the chat, the scratch pad and the written plan.',
      ),
      (
        'The broom',
        'If the chart gets messy, this puts every step back in a neat, even order.',
      ),
      (
        'How should it move?',
        'Playful gives each step its own entrance. Calm keeps it simple.',
      ),
      (
        'The box you type in',
        'It can grow as a long message gets longer, or it can stay small.',
      ),
      (
        'How the plan pages are named',
        'Use plain names such as Rules and Jobs to do, or show the file names too.',
      ),
      (
        'Everything can be changed later',
        'You can take this tour again from Settings. Say your idea and watch it get drawn.',
      ),
    ];
    await showDialog<void>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, update) {
          final value = reader.value;
          final (title, copy) = stops[index];
          final choices = switch (index) {
            4 => ('Playful', 'Calm', !value.playful),
            5 => ('Grow as I type', 'Keep it small', value.smallComposer),
            6 => ('Plain names', 'Show the file names too', value.paperDetails),
            _ => null,
          };
          return AlertDialog(
            key: const ValueKey('tour-pop'),
            title: Text(title),
            scrollable: true,
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(copy),
                if (choices case (final first, final second, final selected))
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final option in [false, true])
                        ChoiceChip(
                          label: Text(option ? second : first),
                          selected: option == selected,
                          onSelected: (_) => update(
                            () => _saveReader(switch (index) {
                              4 => value.copyWith(playful: !option),
                              5 => value.copyWith(smallComposer: option),
                              _ => value.copyWith(paperDetails: option),
                            }),
                          ),
                        ),
                    ],
                  ),
              ],
            ),
            actions: [
              Text('${index + 1} of ${stops.length}'),
              TextButton(
                onPressed: () => Navigator.of(context).pop(),
                child: const Text('Close'),
              ),
              if (index > 0)
                TextButton(
                  onPressed: () => update(() => index--),
                  child: const Text('Back'),
                ),
              FilledButton(
                onPressed: index == stops.length - 1
                    ? () => Navigator.of(context).pop()
                    : () => update(() => index++),
                child: Text(index == stops.length - 1 ? 'Done' : 'Next'),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _readerPanel(Panel panel, Widget child) {
    final reader = widget.reader;
    if (reader == null || panel == Panel.canvas) return child;
    return ValueListenableBuilder(
      valueListenable: reader,
      child: child,
      builder: (_, value, body) =>
          ReaderAppearanceView(value: value, child: body!),
    );
  }

  Widget _pane(Panel panel, bool phone, bool canClose) => Listener(
    onPointerDown: (_) {
      if (!phone && focus != panel) setState(() => focus = panel);
    },
    child: Stack(
      key: ValueKey('pane-${panel.id}'),
      fit: StackFit.expand,
      children: [
        _readerPanel(panel, switch (panel) {
          Panel.scratch => _scratch(),
          Panel.chat => ChatPanel(
            key: ValueKey((record.current, chat)),
            session: chat,
            stepId: chatStep,
            settings: widget.reader == null ? null : _showSettings,
            showTour: widget.reader == null ? null : _showTour,
            skipTour: widget.reader == null ? null : _skipTour,
            whole: () => setState(() {
              chatStep = null;
              record.log('point', {'id': null});
            }),
          ),
          Panel.canvas => ChartPanel(
            key: ValueKey(record.current),
            record: record,
            openStep: (step) => _openStep(step, phone),
          ),
          Panel.plan => PlanPanel(
            key: ValueKey(record.current),
            record: record,
            askAbout: (selection) => _askAboutWords(selection, phone),
          ),
          Panel.details => StepPanel(
            key: ValueKey('${record.current}-${selectedStep?.id}'),
            record: record,
            stepId: selectedStep?.id,
            close: () => tapTab(phone ? Panel.canvas : Panel.details, phone),
            chat: (step) => _showStepChat(step, phone),
            ask: (step, prompt) => _showStepChat(step, phone, prompt),
          ),
        }),
        if (canClose)
          Positioned(
            top: 5,
            right: 6,
            child: QuietButton(
              id: 'pane-x-${panel.id}',
              icon: Icons.close,
              label: 'Put the ${panel.label} panel away',
              filled: true,
              size: 22,
              glyph: 13,
              onPressed: () => tapTab(panel, phone),
            ),
          ),
      ],
    ),
  );

  Widget _scratch() => Padding(
    padding: const EdgeInsets.fromLTRB(14, 14, 14, 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'Scratch pad',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
        ),
        Expanded(
          child: record.notes.isEmpty
              ? const Center(child: Text('Keep ideas here while you work.'))
              : ListView(
                  children: [
                    for (final (index, note) in record.notes.entries.indexed)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: SelectableText(note.value),
                        trailing: QuietButton(
                          id: 'note-remove-$index',
                          icon: Icons.close,
                          label: 'Remove this idea',
                          onPressed: () =>
                              record.log('note.remove', {'id': note.key}),
                        ),
                      ),
                  ],
                ),
        ),
        TextField(
          key: const ValueKey('note-input'),
          controller: draftNote,
          decoration: InputDecoration(
            hintText: controlHint(
              'note-input',
              'Hold an idea or a web address, then Enter',
            ),
          ),
          textInputAction: TextInputAction.done,
          onSubmitted: (value) {
            final text = value.trim();
            if (text.isEmpty) return;
            record.log('note.add', {'id': record.id(), 'text': text});
            draftNote.clear();
          },
        ),
      ],
    ),
  );
}
