import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:tyroflow/chat.dart';
import 'package:tyroflow/muse_peek.dart';
import 'package:tyroflow/record.dart';

void main() {
  test('the peek needs five visible lines with room for whole shapes', () {
    final rows = [
      const Rect.fromLTRB(30, 25, 150, 41),
      const Rect.fromLTRB(30, 57, 170, 73),
      const Rect.fromLTRB(30, 85, 140, 101),
      const Rect.fromLTRB(30, 113, 150, 129),
      const Rect.fromLTRB(30, 141, 170, 157),
    ];
    final anchors = musePeekAnchors(rows, const Size(240, 240), 1);
    final expected = [
      const Offset(109.8, 57),
      const Offset(140, 101),
      const Offset(107, 157),
      const Offset(74.4, 25),
    ];
    expect(anchors, hasLength(4));
    for (final (i, anchor) in anchors.indexed) {
      expect((anchor - expected[i]).distance, closeTo(0, 1e-9));
    }
    expect(musePeekAnchors(rows, const Size(160, 240), 1), isEmpty);
    expect(musePeekAnchors(rows, const Size(240, 200), 1), isEmpty);
    rows[1] = rows[1].translate(0, -8);
    expect(musePeekAnchors(rows, const Size(240, 240), 1), isEmpty);
  });

  testWidgets(
    'the code-drawn muse finishes its exit and respects motion settings',
    (tester) async {
      Widget waiting({required bool playing, bool calm = false}) => MediaQuery(
        data: MediaQueryData(disableAnimations: calm),
        child: Center(
          child: SizedBox(
            width: 300,
            height: 200,
            child: MusePeek(
              muse: 'Frog',
              anchors: () => const [
                Offset(125, 70),
                Offset(210, 95),
                Offset(145, 115),
                Offset(95, 55),
              ],
              scale: .7,
              playing: playing,
            ),
          ),
        ),
      );

      final stage = find.byKey(const ValueKey('stick-stage'));
      await tester.pumpWidget(waiting(playing: true));
      await tester.pump(const Duration(milliseconds: 850));
      expect(stage, findsOneWidget);
      expect(tester.widget<CustomPaint>(stage).painter, isNotNull);
      await tester.pumpWidget(waiting(playing: false));
      await tester.pump(const Duration(milliseconds: 380));
      expect(stage, findsNothing);

      await tester.pumpWidget(waiting(playing: true, calm: true));
      await tester.pump(const Duration(milliseconds: 850));
      expect(stage, findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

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
