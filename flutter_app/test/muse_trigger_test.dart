import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:tyroflow/chat.dart';
import 'package:tyroflow/record.dart';

void main() {
  test('only the app’s own write-up job gets the muse cue', () async {
    final record = TyroflowRecord();
    final answers = [Completer<http.Response>(), Completer<http.Response>()];
    var next = 0;
    final session = ChatSession(
      record,
      HelperChat(
        Uri.parse('http://127.0.0.1:4489'),
        client: MockClient((_) => answers[next++].future),
      ),
    );
    addTearDown(record.dispose);
    addTearDown(session.dispose);

    final chat = session.send(
      'What does this mean?',
      about: 'plan',
      context: '',
    );
    expect(session.busy, true);
    expect(session.writingPage, false);
    answers[0].complete(
      http.Response('{"ok":true,"text":"It starts here."}', 200),
    );
    await chat;

    final write = session.send(
      'Write up the step.',
      about: 'box:idea',
      context: '',
      writePage: true,
    );
    expect(session.busy, true);
    expect(session.writingPage, true);
    answers[1].complete(
      http.Response('{"ok":true,"text":"The step is ready."}', 200),
    );
    await write;
    expect(session.writingPage, false);
  });
}
