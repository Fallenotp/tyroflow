import 'reader_preferences_device.dart'
    if (dart.library.js_interop) 'reader_preferences_web.dart';

class OfflinePlans {
  OfflinePlans({this.read = readOfflinePlans, this.write = writeOfflinePlans});

  final Future<String?> Function() read;
  final Future<void> Function(String) write;
  Future<void> _pending = Future.value();

  void save(String record) {
    _pending = _pending.then((_) => write(record)).catchError((Object _) {});
  }
}
