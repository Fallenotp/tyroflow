import 'dart:typed_data';

/// The helper accepts the same 16 kHz mono recording as the React app.
Uint8List dictationWave(Uint8List pcm) {
  if (pcm.length.isOdd) {
    throw const FormatException('The recording ended with an incomplete sample.');
  }
  final wav = Uint8List(44 + pcm.length);
  final header = ByteData.sublistView(wav);
  wav
    ..setRange(0, 4, 'RIFF'.codeUnits)
    ..setRange(8, 16, 'WAVEfmt '.codeUnits)
    ..setRange(36, 40, 'data'.codeUnits)
    ..setRange(44, wav.length, pcm);
  header
    ..setUint32(4, wav.length - 8, Endian.little)
    ..setUint32(16, 16, Endian.little)
    ..setUint16(20, 1, Endian.little)
    ..setUint16(22, 1, Endian.little)
    ..setUint32(24, 16000, Endian.little)
    ..setUint32(28, 32000, Endian.little)
    ..setUint16(32, 2, Endian.little)
    ..setUint16(34, 16, Endian.little)
    ..setUint32(40, pcm.length, Endian.little);
  return wav;
}
