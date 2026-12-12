import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';

typedef Event = Map<String, Object?>;

class SavedPlan {
  SavedPlan(this.id, this.name, {this.from});

  final String id;
  final String? from;
  String name;
  bool removed = false;
}

class TyroflowRecord extends ChangeNotifier {
  final List<Event> _events = [];
  final Random _random = Random.secure();
  final List<SavedPlan> plans = [];
  final Map<String, String> panelNames = {};
  final Map<String, String> panelText = {};
  final Map<String, String> notes = {};
  String current = 'first';

  TyroflowRecord() {
    _replay();
  }

  Iterable<Event> get events => _events;
  SavedPlan get plan => plans.firstWhere((item) => item.id == current);
  bool get sample {
    var item = plan;
    while (item.from != null) {
      item = plans.firstWhere((parent) => parent.id == item.from);
    }
    return item.id == 'first';
  }

  String id() {
    final timestamp = DateTime.now().microsecondsSinceEpoch.toRadixString(36);
    return 'p$timestamp${_random.nextInt(1 << 30).toRadixString(36)}';
  }

  void log(String type, [Event fields = const {}]) {
    _events.add({
      't': DateTime.now().millisecondsSinceEpoch,
      'k': id(),
      'type': type,
      'plan': current,
      ...fields,
    });
    _replay();
    notifyListeners();
  }

  String toNdjson() => _events.map(jsonEncode).join('\n');

  Iterable<Event> get planEvents sync* {
    final limits = <String, int>{current: _events.length};
    var cursor = current;
    for (var i = _events.length - 1; i >= 0; i--) {
      final event = _events[i];
      final from = event['from'];
      if (event['type'] == 'plan.new' &&
          event['id'] == cursor &&
          from is String) {
        if (limits.containsKey(from)) break;
        limits[from] = i;
        cursor = from;
      }
    }
    final disabled = <Object?>{
      for (final e in _events)
        if (e['type'] == 'rewind.off') e['k0'],
    };
    final hidden = <int>{};
    bool inPlan(int i) =>
        i < (limits[_events[i]['plan'] as String? ?? 'first'] ?? 0);
    for (var i = 0; i < _events.length; i++) {
      final event = _events[i];
      if (event['type'] != 'rewind' ||
          !inPlan(i) ||
          disabled.contains(event['k'])) {
        continue;
      }
      final start = _events.indexWhere((e) => e['k'] == event['before']);
      if (start < 0) continue;
      for (var j = start; j < i; j++) {
        if (inPlan(j) &&
            !const {
              'chat.msg',
              'chat.session',
              'point',
              'rewind',
              'rewind.off',
            }.contains(_events[j]['type'])) {
          hidden.add(j);
        }
      }
    }
    for (var i = 0; i < _events.length; i++) {
      if (inPlan(i) && !hidden.contains(i)) yield _events[i];
    }
  }

  static List<Event> decodeNdjson(String body) {
    final known = <String>{};
    final decodedEvents = <Event>[];
    for (final line in const LineSplitter().convert(body)) {
      if (line.trim().isEmpty) continue;
      final event = jsonDecode(line);
      if (event is! Event ||
          event['type'] is! String ||
          event['k'] is! String) {
        throw const FormatException(
          'An action in the record could not be read.',
        );
      }
      if (known.add(event['k'] as String)) decodedEvents.add(event);
    }
    return decodedEvents;
  }

  void mergeNdjson(String body) {
    final keys = _events.map((event) => event['k']).toSet();
    _installEvents([
      ..._events,
      for (final event in decodeNdjson(body))
        if (keys.add(event['k'])) event,
    ]);
  }

  void applySyncedEvents(List<Event> confirmed) {
    final known = <Object?>{};
    _installEvents([
      for (final event in confirmed)
        if (known.add(event['k'])) event,
      for (final event in _events)
        if (known.add(event['k'])) event,
    ]);
  }

  void _installEvents(List<Event> replacement) {
    if (listEquals(
      _events.map((e) => e['k']).toList(),
      replacement.map((e) => e['k']).toList(),
    ))
      return;
    final previous = List<Event>.of(_events);
    _events
      ..clear()
      ..addAll(replacement);
    try {
      _replay();
    } catch (_) {
      _events
        ..clear()
        ..addAll(previous);
      _replay();
      throw const FormatException('An action in the record could not be read.');
    }
    notifyListeners();
  }

  void _replay() {
    final byId = {'first': SavedPlan('first', 'Sample plan')};
    current = 'first';
    panelNames.clear();
    notes.clear();
    panelText.clear();
    for (final event in _events) {
      final id = event['id'] as String?;
      final item = byId[id];
      switch (event['type']) {
        case 'plan.new' when id != null:
          final from = event['from'] as String?;
          byId.putIfAbsent(
            id,
            () => SavedPlan(
              id,
              event['name'] as String? ?? 'New plan',
              from: byId.containsKey(from) ? from : null,
            ),
          );
          current = id;
        case 'plan.open' when item != null && !item.removed:
          current = item.id;
        case 'plan.rename' when item != null:
          item.name = event['name'] as String? ?? item.name;
        case 'plan.remove' when item != null:
          if (byId.values.where((plan) => !plan.removed).length <= 1) break;
          item.removed = true;
          if (current == id) {
            current = byId.values.firstWhere((plan) => !plan.removed).id;
          }
        case 'plan.restore' when item != null:
          item.removed = false;
          current = item.id;
        case 'panel.name' when id != null:
          final name = event['name'] as String? ?? '';
          if (name.isEmpty) {
            panelNames.remove(id);
          } else {
            panelNames[id] = name;
          }
      }
    }
    plans
      ..clear()
      ..addAll(byId.values);
    for (final event in planEvents) {
      final id = event['id'] as String?;
      if (id == null) continue;
      if (event['type'] == 'note.add') {
        notes[id] = event['text'] as String? ?? '';
      }
      if (event['type'] == 'note.remove') notes.remove(id);
      if (event['type'] == 'panel.text')
        panelText[id] = event['text'] as String? ?? '';
    }
  }
}
