import 'package:web/web.dart' as web;

const _key = 'tyroflow.reader-settings.v1';

Future<String?> readReaderPreferences() async =>
    web.window.localStorage.getItem(_key);

Future<void> writeReaderPreferences(String text) async =>
    web.window.localStorage.setItem(_key, text);
