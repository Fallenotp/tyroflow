import 'dart:io';

import 'package:path_provider/path_provider.dart';

Future<String?> readReaderPreferences() async {
  final directory = await getApplicationSupportDirectory();
  final file = File('${directory.path}/reader-settings.json');
  return await file.exists() ? await file.readAsString() : null;
}

Future<void> writeReaderPreferences(String text) async {
  final directory = await getApplicationSupportDirectory();
  await directory.create(recursive: true);
  final staging = await directory.createTemp('reader-settings-');
  try {
    final next = File('${staging.path}/settings.json');
    await next.writeAsString(text, flush: true);
    await next.rename('${directory.path}/reader-settings.json');
  } finally {
    await staging.delete(recursive: true);
  }
}
