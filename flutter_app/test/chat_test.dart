import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:tyroflow/chat.dart';
import 'package:tyroflow/record.dart';

void main() {
  test('speech checks that the helper returned audio', () async {
    final helper = HelperChat(
      Uri.parse('http://127.0.0.1:4480'),
      client: MockClient((request) async {
        expect(request.url.path, '/api/voice/say');
        expect(jsonDecode(request.body), {'text': 'Your idea.'});
        return http.Response.bytes(
          [1, 2, 3],
          200,
          headers: {'content-type': 'audio/wav'},
        );
      }),
    );
    addTearDown(helper.close);
    final result = await helper.speak('Your idea.');
    expect(result.mimeType, 'audio/wav');
    expect(result.bytes, [1, 2, 3]);
  });

  test('dictation posts WAV and returns the helper transcript', () async {
    final helper = HelperChat(
      Uri.parse('http://127.0.0.1:4480'),
      client: MockClient((request) async {
        expect(request.url.path, '/api/voice/hear');
        expect(request.headers['content-type'], 'audio/wav');
        expect(ascii.decode(request.bodyBytes.sublist(0, 4)), 'RIFF');
        return http.Response('{"ok":true,"text":"Add an oven"}', 200);
      }),
    );
    addTearDown(helper.close);
    expect(await helper.transcribe(Uint8List(320)), 'Add an oven');
  });

  test(
    'the helper receives the right conversation and the reply keeps its scope',
    () async {
      final record = TyroflowRecord();
      addTearDown(record.dispose);
      record.log('chat.msg', {
        'who': 'you',
        'about': 'plan',
        'text': 'A bakery',
      });
      record.log('chat.msg', {
        'who': 'you',
        'about': 'box:oven',
        'text': 'Gas?',
      });
      final requests = <Map<String, Object?>>[];
      final session = ChatSession(
        record,
        HelperChat(
          Uri.parse('http://127.0.0.1:4480'),
          client: MockClient((request) async {
            expect(request.url.path, '/api/chat');
            requests.add(jsonDecode(request.body) as Map<String, Object?>);
            return http.Response(
              jsonEncode({'ok': true, 'text': 'Electric.'}),
              200,
            );
          }),
        ),
      );
      addTearDown(session.dispose);

      await session.send('  Which kind? ', about: 'box:oven', context: 'Oven');

      expect(requests.single['message'], 'Which kind?');
      expect(requests.single['context'], 'Oven');
      expect(requests.single['history'], [
        {'role': 'user', 'content': 'Gas?'},
      ]);
      expect(session.messages('box:oven').map((message) => message['text']), [
        'Gas?',
        'Which kind?',
        'Electric.',
      ]);
      expect(session.messages('plan').single['text'], 'A bakery');
    },
  );

  test(
    'a chart reply records its supported changes and preserves following prose',
    () async {
      final record = TyroflowRecord();
      addTearDown(record.dispose);
      final session = ChatSession(
        record,
        HelperChat(
          Uri.parse('http://127.0.0.1:4480'),
          client: MockClient(
            (_) async => http.Response(
              jsonEncode({
                'ok': true,
                'text': 'I added it.\nCHART:\n[{"op":"add_box","id":"oven","name":"Set oven [first]"}]\nNext, check it.',
              }),
              200,
            ),
          ),
        ),
      );
      addTearDown(session.dispose);

      await session.send('Add an oven.', about: 'plan', context: '');

      final op = record.planEvents.singleWhere(
        (event) => event['type'] == 'chart.op',
      );
      expect((op['op'] as Map)['id'], 'oven');
      expect(
        session.messages('plan').last['text'],
        'I added it.\n\nNext, check it.',
      );
    },
  );

  test('helper failure is recorded as a problem', () async {
    final record = TyroflowRecord();
    addTearDown(record.dispose);
    final session = ChatSession(
      record,
      HelperChat(
        Uri.parse('http://127.0.0.1:4480'),
        client: MockClient((_) async => http.Response('Unavailable', 503)),
      ),
    );
    addTearDown(session.dispose);

    await session.send('Hello', about: 'plan', context: '');

    expect(session.messages('plan').last['who'], 'problem');
    expect(session.busy, isFalse);
  });
}
