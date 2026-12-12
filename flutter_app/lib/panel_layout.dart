import 'dart:math' as math;

import 'package:flutter/material.dart';

const minPanelWidth = 260.0;
const panelDividerWidth = 11.0;
const maxFrontPanels = 4;

enum Panel {
  chat('chat', 'Chat', Icons.chat_bubble_outline),
  canvas('canvas', 'Flowchart', Icons.account_tree_outlined),
  scratch('scratch', 'Scratch pad', Icons.sticky_note_2_outlined),
  plan('extra1', 'Plan', Icons.description_outlined),
  details('extra2', 'Details', Icons.menu_book_outlined),
  page1('page1', 'Blank page 1', Icons.note_outlined),
  page2('page2', 'Blank page 2', Icons.note_outlined),
  page3('page3', 'Blank page 3', Icons.note_outlined);

  const Panel(this.id, this.label, this.icon);

  final String id;
  final String label;
  final IconData icon;

  bool get blank => index >= Panel.page1.index;
}

int frontLimit(double width, int max, bool fewer) {
  if (width < 700) return 1;
  final fits =
      (width + panelDividerWidth) ~/ (minPanelWidth + panelDividerWidth);
  return math.max(1, math.min(fits, max) - (fewer ? 1 : 0));
}

typedef PanelSlot = ({Panel front, Panel? back, Panel face});

class PanelLayout {
  const PanelLayout({
    required this.opened,
    this.turned = const [],
    this.added = const [],
  });

  factory PanelLayout.initial(bool phone) => PanelLayout(
    opened: phone ? const [Panel.canvas] : const [Panel.chat, Panel.canvas],
  );

  static PanelLayout? fromMap(Object? value) {
    if (value is! Map) return null;
    List<Panel> read(Object? ids) {
      if (ids is! List) return [];
      return ids
          .whereType<String>()
          .map((name) => Panel.values.asNameMap()[name])
          .whereType<Panel>()
          .toSet()
          .toList();
    }

    final added = read(value['added']).where((panel) => panel.blank).toList();
    final opened = read(value['open'])
        .where((panel) => !panel.blank || added.contains(panel))
        .toList();
    return opened.isEmpty
        ? null
        : PanelLayout(
            opened: opened,
            turned: read(value['turned']),
            added: added,
          );
  }

  final List<Panel> opened;
  final List<Panel> turned;
  final List<Panel> added;

  Map<String, Object?> toMap() => {
    'open': opened.map((panel) => panel.name).toList(),
    'turned': turned.map((panel) => panel.name).toList(),
    'added': added.map((panel) => panel.name).toList(),
  };

  List<PanelSlot> slots(int limit) => opened.take(limit).indexed.map((entry) {
    final (index, front) = entry;
    final back = opened.elementAtOrNull(2 * limit - index - 1);
    return (
      front: front,
      back: back,
      face: turned.contains(back) ? back! : front,
    );
  }).toList();

  PanelLayout open(Panel panel, int limit, {required bool show}) {
    final next = [...opened];
    if (!next.contains(panel)) next.add(panel);
    var index = next.indexOf(panel);
    if (index >= 2 * limit) {
      next[index] = next[limit];
      next[limit] = panel;
      index = limit;
    }
    final pair = next.elementAtOrNull(2 * limit - index - 1);
    return PanelLayout(
      opened: next,
      turned: [
        ...turned.where((item) => item != panel && item != pair),
        if (show && index >= limit) panel,
      ],
      added: added,
    );
  }

  PanelLayout close(Panel panel) => opened.length == 1
      ? this
      : PanelLayout(
          opened: opened.where((item) => item != panel).toList(),
          turned: turned.where((item) => item != panel).toList(),
          added: added,
        );

  PanelLayout add(Panel panel, int limit, {required bool show}) => PanelLayout(
    opened: opened,
    turned: turned,
    added: [...added, panel],
  ).open(panel, limit, show: show);
}
