import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/voice_bytes.dart';

void main() {
  test('speech removes URLs and sends long replies in pieces', () {
    final long = List.filled(820, 'word').join(' ');
    final pieces = speechPieces('Say [help](https://example.test) $long')
        .toList();
    expect(pieces, hasLength(3));
    expect(pieces.every((piece) => piece.length <= 1500), isTrue);
    expect(pieces.join(' '), 'Say help $long');
  });

  test('dictation sends 16 kHz mono WAV without changing PCM samples', () {
    final pcm = Uint8List.fromList([0, 128, 255, 127, 0, 0]);
    final wave = dictationWave(pcm);
    final view = ByteData.sublistView(wave);
    expect(ascii.decode(wave.sublist(0, 4)), 'RIFF');
    expect(view.getUint32(4, Endian.little), wave.length - 8);
    expect(ascii.decode(wave.sublist(8, 16)), 'WAVEfmt ');
    expect(view.getUint16(20, Endian.little), 1);
    expect(view.getUint16(22, Endian.little), 1);
    expect(view.getUint32(24, Endian.little), 16000);
    expect(view.getUint16(34, Endian.little), 16);
    expect(ascii.decode(wave.sublist(36, 40)), 'data');
    expect(view.getUint32(40, Endian.little), pcm.length);
    expect(wave.sublist(44), pcm);
  });
}
