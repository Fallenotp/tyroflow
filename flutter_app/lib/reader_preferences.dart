import 'dart:convert';

import 'reader_appearance.dart';
import 'reader_preferences_device.dart'
    if (dart.library.js_interop) 'reader_preferences_web.dart';

class ReaderPreferences {
  ReaderPreferences({
    this.read = readReaderPreferences,
    this.write = writeReaderPreferences,
  });

  final Future<String?> Function() read;
  final Future<void> Function(String) write;
  Future<void> _pending = Future.value();

  Future<ReaderAppearance> load() async {
    try {
      final raw = await read();
      if (raw == null) return const ReaderAppearance();
      final saved = jsonDecode(raw);
      if (saved is Map<String, Object?>) {
        return ReaderAppearance.fromMap(saved);
      }
    } catch (_) {
      // Keep the app usable when device storage is unavailable.
    }
    return const ReaderAppearance();
  }

  Future<void> save(ReaderAppearance value) {
    final text = jsonEncode(value.toMap());
    _pending = _pending.then((_) => write(text)).catchError((Object _) {});
    return _pending;
  }
}
