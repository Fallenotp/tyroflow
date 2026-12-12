import 'dart:async';
import 'dart:typed_data';

import 'package:audio_io/audio_io.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class VoiceCapture {
  static const _permission = MethodChannel('tyroflow/microphone');
  final _pcm = BytesBuilder(copy: true);
  StreamSubscription<Uint8List>? _input;
  AudioIo? _audio;
  bool _closed = false;

  Future<void> start() async {
    if (_closed || _audio != null) return;
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      if (await _permission.invokeMethod<bool>('request') != true) {
        throw const FormatException('Allow microphone access to talk instead of typing.');
      }
    }
    if (_closed) return;
    final audio = AudioIo.instance;
    _pcm.clear();
    await audio.startWith(const AudioIoConfig(
      format: AudioIoFormat.pcm16,
      sampleRate: AudioIoSampleRate.rate16000,
    ));
    if (_closed) {
      await audio.stop();
      return;
    }
    _audio = audio;
    _input = audio.inputBytes.listen((part) {
      if (_pcm.length + part.length <= 96 * 1024 * 1024 - 44) {
        _pcm.add(part);
      }
    });
  }

  Future<Uint8List> finish() async {
    final audio = _audio;
    final input = _input;
    _input = null;
    _audio = null;
    await input?.cancel();
    await audio?.stop();
    return _pcm.takeBytes();
  }

  Future<void> close() async {
    _closed = true;
    try {
      await finish();
    } on Exception {
      _pcm.clear();
    }
  }
}
