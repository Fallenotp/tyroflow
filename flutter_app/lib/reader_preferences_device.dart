import 'dart:io';

import 'package:path_provider/path_provider.dart';

Future<String?> readReaderPreferences() => _read('reader-settings.json');
Future<void> writeReaderPreferences(String text) =>
    _write('reader-settings.json', text);

Future<String?> readOfflinePlans() => _read('offline-plans.ndjson');
Future<void> writeOfflinePlans(String text) =>
    _write('offline-plans.ndjson', text);

Future<String?> _read(String name) async {
  final directory = await getApplicationSupportDirectory();
  final file = File('${directory.path}/$name');
  return await file.exists() ? await file.readAsString() : null;
}

Future<void> _write(String name, String text) async {
  final directory = await getApplicationSupportDirectory();
  await directory.create(recursive: true);
  final staging = await directory.createTemp('tyroflow-save-');
  try {
    final next = File('${staging.path}/settings.json');
    await next.writeAsString(text, flush: true);
    await next.rename('${directory.path}/$name');
  } finally {
    await staging.delete(recursive: true);
  }
}
