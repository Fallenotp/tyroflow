import 'dart:convert';
import 'dart:js_interop';
import 'dart:typed_data';

import 'package:web/web.dart' as web;

Future<bool> saveMarkdown(String filename, String text) async {
  final bytes = Uint8List.fromList(utf8.encode(text));
  final blob = web.Blob(
    <JSAny>[bytes.toJS].toJS,
    web.BlobPropertyBag(type: 'text/markdown'),
  );
  final url = web.URL.createObjectURL(blob);
  try {
    web.HTMLAnchorElement()
      ..href = url
      ..download = filename
      ..click();
    await Future<void>.delayed(const Duration(seconds: 1));
    return true;
  } finally {
    web.URL.revokeObjectURL(url);
  }
}
