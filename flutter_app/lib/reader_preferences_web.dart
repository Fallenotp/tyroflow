import 'package:web/web.dart' as web;

const _key = 'tyroflow.reader-settings.v1';

Future<String?> readReaderPreferences() async =>
    web.window.localStorage.getItem(_key);

Future<void> writeReaderPreferences(String text) async =>
    web.window.localStorage.setItem(_key, text);

const _plansKey = 'tyroflow.offline-plans.v1';

Future<String?> readOfflinePlans() async =>
    web.window.localStorage.getItem(_plansKey);

Future<void> writeOfflinePlans(String text) async =>
    web.window.localStorage.setItem(_plansKey, text);
