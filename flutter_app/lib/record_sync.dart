import 'dart:async';

import 'package:flutter/foundation.dart';

import 'record.dart';

class RecordAccessDenied implements Exception {
  const RecordAccessDenied();
}

enum RecordSyncState { syncing, synced, offline }

class RecordSync extends ChangeNotifier {
  RecordSync({
    required this.record,
    required this.read,
    required this.append,
    this.interval = const Duration(milliseconds: 2500),
  });

  final TyroflowRecord record;
  final Future<String> Function() read;
  final Future<void> Function(Event) append;
  final Duration interval;
  Timer? _timer;
  bool _running = false;
  bool _disposed = false;
  RecordSyncState state = RecordSyncState.offline;

  Future<void> start() async {
    if (_timer != null || _disposed) return;
    _timer = Timer.periodic(interval, (_) => unawaited(refresh()));
    await refresh();
  }

  Future<void> refresh() async {
    if (_running || _disposed) return;
    _running = true;
    _state(RecordSyncState.syncing);
    try {
      final remote = TyroflowRecord.decodeNdjson(await read());
      if (_disposed) return;

      final known = remote.map((event) => event['k']).toSet();
      final pending = record.events
          .where((event) => !known.contains(event['k']))
          .toList();
      for (final event in pending) {
        await append(event);
        if (_disposed) return;
      }

      final confirmed = pending.isEmpty
          ? remote
          : TyroflowRecord.decodeNdjson(await read());
      if (!_disposed) {
        record.applySyncedEvents(confirmed);
        _state(RecordSyncState.synced);
      }
    } on RecordAccessDenied {
      _timer?.cancel();
      if (!_disposed) _state(RecordSyncState.offline);
    } on Exception {
      if (!_disposed) _state(RecordSyncState.offline);
    } finally {
      _running = false;
    }
  }

  void _state(RecordSyncState next) {
    if (state == next) return;
    state = next;
    notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _timer?.cancel();
    super.dispose();
  }
}
