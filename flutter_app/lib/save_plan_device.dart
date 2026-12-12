import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:file_selector_linux/file_selector_linux.dart';
import 'package:file_selector_platform_interface/file_selector_platform_interface.dart';

Future<bool> saveMarkdown(String filename, String text) async {
  final bytes = Uint8List.fromList(utf8.encode(text));
  final path = Platform.isLinux
      ? (await FileSelectorLinux().getSaveLocation(
          options: SaveDialogOptions(suggestedName: filename),
        ))?.path
      : await FilePicker.platform.saveFile(
          fileName: filename,
          type: FileType.custom,
          allowedExtensions: const ['md'],
          bytes: bytes,
        );
  if (path == null) return false;
  if (!Platform.isAndroid && !Platform.isIOS) {
    await File(path).writeAsBytes(bytes, flush: true);
  }
  return true;
}
