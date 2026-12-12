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
import 'offline_plans.dart';
import 'panel_layout.dart';
import 'panel_faces.dart';
import 'plan_panel.dart';
import 'plans.dart';
import 'record.dart';
import 'reader_appearance.dart';
import 'record_sync.dart';
import 'settings_sheet.dart';
import 'step_panel.dart';

class TyroflowShell extends StatefulWidget {
  const TyroflowShell({
    required this.changeTheme,
    this.helperOrigin,
    this.reader,
    this.changeReader,
    this.offlinePlans,
    super.key,
  });
  final ValueChanged<ThemeMode> changeTheme;
  final Uri? helperOrigin;
  final ValueNotifier<ReaderAppearance>? reader;
  final ValueChanged<ReaderAppearance>? changeReader;
  final OfflinePlans? offlinePlans;

  @override
  State<TyroflowShell> createState() => _TyroflowShellState();
}

class _TyroflowShellState extends State<TyroflowShell> {
  final record = TyroflowRecord();
  late ChatSession chat;
  RecordSync? recordSync;
  Future<void>? offlineReady;
  int helperAttempt = 0;
  final order = Panel.values.toList();
  PanelLayout? localPanels;
  int localMax = maxFrontPanels;
  int limit = maxFrontPanels;
  bool phoneLayout = false;
  PanelLayout get panels =>
      widget.reader?.value.panels ??
      localPanels ??
      PanelLayout.initial(phoneLayout);
  int get maxPanels => widget.reader?.value.maxPanels ?? localMax;
  final draftNote = TextEditingController();
  Panel focus = Panel.canvas;
  Panel? naming;
  Panel? lastTapped;
  final tapClock = Stopwatch();
  bool plansOpen = false;
  List<double>? sizes;
  PanelLayout? stepAside;
  ChartStep? selectedStep;
  String? chatStep;

  @override
  void initState() {
    super.initState();
    chat = ChatSession(record, HelperChat(widget.helperOrigin));
    if (widget.helperOrigin != null) {
      unawaited(_startInitialSync());
    } else {
      _restoreOffline();
    }
  }

  void _restoreOffline() {
    if (widget.offlinePlans case final store?) {
      offlineReady ??= _readOfflinePlans(store);
    }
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

  void _savePanels(PanelLayout next) {
    localPanels = next;
    if (widget.reader case final reader?) {
      _saveReader(reader.value.copyWith(panels: next));
    }
  }

  void _select(Panel panel, {required bool show}) {
    _savePanels(panels.open(panel, limit, show: show));
    focus = panel;
  }

  void _close(Panel panel) {
    setState(() {
      final saved = stepAside;
      stepAside = null;
      if (panel == Panel.details && saved != null) {
        _savePanels(saved.close(panel).open(Panel.canvas, limit, show: true));
        focus = Panel.canvas;
      } else {
        _savePanels(panels.close(panel));
      }
      sizes = null;
    });
  }

  void tapTab(Panel panel, bool phone) {
    if (!phone && panels.slots(limit).any((slot) => slot.face == panel)) {
      _close(panel);
      return;
    }
    setState(() {
      stepAside = null;
      _select(panel, show: phone || panels.opened.contains(panel));
    });
  }

  void _addBlankPanel() {
    final next = Panel.values
        .where((panel) => panel.blank && !panels.added.contains(panel))
        .firstOrNull;
    if (next == null) return;
    setState(() {
      stepAside = null;
      _savePanels(panels.add(next, limit, show: phoneLayout));
      focus = next;
      plansOpen = false;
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
      if (!phone) _select(panel, show: true);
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
            final phone = phoneLayout = box.maxWidth < 700;
            limit = frontLimit(
              box.maxWidth,
              maxPanels,
              widget.reader?.value.fewerPanels ?? false,
            );
            final slots = panels.slots(limit)
              ..sort(
                (a, b) =>
                    order.indexOf(a.front).compareTo(order.indexOf(b.front)),
              );
            final visible = slots.map((slot) => slot.face).toList();
            final current = visible.contains(focus) ? focus : visible.first;
            final bar = _bar(phone, box.maxWidth, slots, visible, current);
            return Stack(
              children: [
                Column(
                  children: [
                    if (!phone) bar,
                    Expanded(child: _panes(slots, phone)),
                    if (phone) bar,
                  ],
                ),
                if (!visible.contains(Panel.chat))
                  Positioned(
                    left: 16,
                    bottom:
                        (phone ? 80.0 : 16.0) +
                        (visible.contains(Panel.canvas) ? 64.0 : 0.0),
                    child: ListenableBuilder(
                      listenable: chat,
                      builder: (context, _) => chat.ready
                          ? FloatingActionButton(
                              key: const ValueKey('talk-float'),
                              heroTag: null,
                              tooltip: 'Talk',
                              elevation: 0,
                              backgroundColor: colorsOf(context)['accent'],
                              foregroundColor: Colors.white,
                              shape: const CircleBorder(),
                              onPressed: () => setState(() => _showChat(phone)),
                              child: const Icon(Icons.mic_none, size: 22),
                            )
                          : const SizedBox.shrink(),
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
                        addPanel:
                            panels.added.length <
                                Panel.values
                                    .where((panel) => panel.blank)
                                    .length
                            ? _addBlankPanel
                            : null,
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

  Widget _bar(
    bool phone,
    double width,
    List<PanelSlot> slots,
    List<Panel> visible,
    Panel current,
  ) {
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
    final tabsShown = order.where(
      (panel) => !panel.blank || panels.added.contains(panel),
    );
    final backs = {for (final slot in slots) slot.front: slot.back};
    final tabs = Container(
      decoration: BoxDecoration(
        color: phone ? null : colors['chip'],
        borderRadius: BorderRadius.circular(12),
      ),
      padding: phone ? EdgeInsets.zero : const EdgeInsets.all(3),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final panel in tabsShown)
            if (phone)
              SizedBox(
                width: math.max(47, (width - 108) / tabsShown.length),
                child: _tab(panel, phone, true, visible, current, backs[panel]),
              )
            else ...[
              if (panel != tabsShown.first) const SizedBox(width: 2),
              _tab(
                panel,
                phone,
                width > 980 || panel == current,
                visible,
                current,
                backs[panel],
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
          if (phone || panels.added.isNotEmpty)
            Flexible(
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: tabs,
              ),
            )
          else
            tabs,
          if (!phone) ...[
            const SizedBox(width: 8),
            TextButton(
              key: const ValueKey('max-panels'),
              onPressed: () => setState(() {
                localMax = maxPanels % maxFrontPanels + 1;
                if (widget.reader case final reader?) {
                  _saveReader(
                    reader.value.copyWith(maxPanels: localMax, panels: panels),
                  );
                }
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
    Panel? back,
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
    final icon = Stack(
      clipBehavior: Clip.none,
      children: [
        Icon(panel.icon, size: phone ? 20 : 16, color: color),
        if (back != null)
          const Positioned(
            top: -2,
            right: -5,
            child: DecoratedBox(
              key: ValueKey('panel-back-dot'),
              decoration: BoxDecoration(
                color: Color(0xffc88b16),
                shape: BoxShape.circle,
              ),
              child: SizedBox.square(dimension: 7),
            ),
          ),
      ],
    );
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
          label: back == null
              ? name
              : '$name, with ${nameOf(back)} on the back',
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

  Widget _panes(List<PanelSlot> slots, bool phone) {
    Widget body(PanelSlot slot) {
      final canClose = slots.length > 1 || slot.back != null;
      final other = slot.face == slot.front ? slot.back : slot.front;
      final faces = {slot.front: _pane(slot.front, phone, canClose)};
      if (slot.back case final back?)
        faces[back] = _pane(back, phone, canClose);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (other != null)
            Align(
              alignment: Alignment.topRight,
              child: Padding(
                padding: const EdgeInsets.only(right: 6),
                child: QuietButton(
                  id: 'flip-panel',
                  icon: Icons.swap_horiz,
                  label: 'Flip to ${nameOf(other)}',
                  size: 32,
                  filled: true,
                  onPressed: () => setState(() => _select(other, show: true)),
                ),
              ),
            ),
          Expanded(
            child: PanelFaces(face: slot.face, children: faces),
          ),
        ],
      );
    }

    if (phone) return body(slots.single);
    final visible = slots.map((slot) => slot.face).toList();
    final fronts = slots.map((slot) => slot.front).toList();
    return LayoutBuilder(
      builder: (context, box) {
        final available = box.maxWidth - (slots.length - 1) * panelDividerWidth;
        final widths = sizes?.length == slots.length
            ? sizes!.map((share) => share * available).toList()
            : [
                for (final front in fronts)
                  if (slots.length == 2 &&
                      fronts.contains(Panel.chat) &&
                      available >= 3 * minPanelWidth)
                    available / 3 * (front == Panel.chat ? 1 : 2)
                  else
                    available / slots.length,
              ];
        return Row(
          children: [
            for (var i = 0; i < slots.length; i++) ...[
              SizedBox(
                key: ValueKey(slots[i].front),
                width: widths[i],
                child: body(slots[i]),
              ),
              if (i + 1 < slots.length)
                _separator(i, widths, available, visible),
            ],
          ],
        );
      },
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
        final minimum = math.min(minPanelWidth, available / widths.length);
        final total = widths[index] + widths[index + 1];
        final next = widths[index] + delta.delta.dx;
        if (next < minimum / 2) {
          _close(visible[index]);
          return;
        }
        if (next > total - minimum / 2) {
          _close(visible[index + 1]);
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
        width: panelDividerWidth,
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
        _select(Panel.details, show: true);
        return;
      }
      stepAside ??= panels;
      _savePanels(
        PanelLayout(
          opened: [Panel.canvas],
          added: panels.added,
        ).open(Panel.details, limit, show: true),
      );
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

  void _showChat(bool phone) => _select(Panel.chat, show: true);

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

  Future<void> _readOfflinePlans(OfflinePlans store) async {
    try {
      final saved = await store.read();
      if (!mounted) return;
      if (saved != null) {
        record.applySyncedEvents(TyroflowRecord.decodeNdjson(saved));
      }
    } catch (_) {
      // The app remains usable when this device cannot read its saved plans.
    }
    if (!mounted) return;
    void save() {
      if (recordSync == null) store.save(record.toNdjson());
    }

    record.addListener(save);
    if (record.events.isNotEmpty) save();
  }

  Future<void> _startInitialSync() async {
    final initial = chat;
    await initial.checkConnection();
    if (!mounted || chat != initial) return;
    if (!initial.ready) {
      _restoreOffline();
      return;
    }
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
    await offlineReady;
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
        barrierColor: Colors.black.withValues(alpha: .45),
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
            close: () => phone
                ? setState(() => _select(Panel.canvas, show: true))
                : _close(Panel.details),
            chat: (step) => _showStepChat(step, phone),
            ask: (step, prompt) => _showStepChat(step, phone, prompt),
          ),
          Panel.page1 || Panel.page2 || Panel.page3 => Padding(
            padding: const EdgeInsets.fromLTRB(14, 34, 14, 12),
            child: TextFormField(
              key: ValueKey((record.current, panel)),
              initialValue: record.panelText[panel.id] ?? '',
              maxLines: null,
              expands: true,
              textAlignVertical: TextAlignVertical.top,
              decoration: const InputDecoration(labelText: 'Blank page'),
              onChanged: (text) =>
                  record.log('panel.text', {'id': panel.id, 'text': text}),
            ),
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
              onPressed: () => _close(panel),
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
