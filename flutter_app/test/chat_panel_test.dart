import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:tyroflow/chat.dart';
import 'package:tyroflow/chat_panel.dart';
import 'package:tyroflow/record.dart';

Finder byId(String id) => find.byKey(ValueKey(id));

void main() {
  testWidgets('the welcome is shown only when the helper is connected', (
    tester,
  ) async {
    final record = TyroflowRecord();
    final session = ChatSession(
      record,
      HelperChat(
        Uri.parse('http://127.0.0.1:4558'),
        client: MockClient((_) async => http.Response('{"ok":true}', 200)),
      ),
    );
    addTearDown(record.dispose);
    addTearDown(session.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ChatPanel(session: session, stepId: null, whole: () {}),
        ),
      ),
    );
    expect(byId('chat-off'), findsOneWidget);
    expect(find.text('What do you want to make?'), findsNothing);
    await session.checkConnection();
    await tester.pump();
    expect(byId('chat-off'), findsNothing);
    expect(find.text('What do you want to make?'), findsOneWidget);
  });

  testWidgets(
    'a step chat can be renamed, send, and return to the whole plan',
    (tester) async {
      final record = TyroflowRecord();
      final session = ChatSession(
        record,
        HelperChat(
          Uri.parse('http://127.0.0.1:4480'),
          client: MockClient(
            (request) async => http.Response(switch (request.url.path) {
              '/api/health' => '{"ok":true,"locked":false}',
              '/api/voice' => '{"ok":true,"hear":false,"say":false}',
              _ => '{"ok":true,"text":"Start with the menu."}',
            }, 200),
          ),
        ),
      );
      addTearDown(record.dispose);
      addTearDown(session.dispose);
      await session.checkConnection();
      String? step = 'idea';
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(splashFactory: NoSplash.splashFactory),
          home: StatefulBuilder(
            builder: (context, setState) => Scaffold(
              body: ChatPanel(
                session: session,
                stepId: step,
                whole: () => setState(() => step = null),
              ),
            ),
          ),
        ),
      );

      expect(find.text('Your idea'), findsOneWidget);
      await tester.tap(byId('chat-name'));
      await tester.pump();
      await tester.enterText(byId('chat-name-edit'), 'Bakery');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      expect(find.text('Bakery'), findsOneWidget);
      expect(
        record.planEvents
            .where((action) => action['type'] == 'box.edit')
            .single['box'],
        'idea',
      );

      await tester.enterText(byId('chat-input'), 'Where do I start?');
      await tester.pump();
      await tester.tap(byId('chat-send'));
      await tester.pumpAndSettle();
      expect(find.text('Start with the menu.'), findsOneWidget);
      expect(session.messages('box:idea'), hasLength(2));

      await tester.tap(byId('chat-back'));
      await tester.pumpAndSettle();
      expect(find.text('Whole plan'), findsOneWidget);
      expect(find.text('Start with the menu.'), findsNothing);
    },
  );

  testWidgets('highlighted plan words keep their own conversation', (
    tester,
  ) async {
    final record = TyroflowRecord();
    record.log('point', {
      'kind': 'text',
      'id': 'excerpt',
      'label': 'Your idea',
    });
    String? sentContext;
    final session = ChatSession(
      record,
      HelperChat(
        Uri.parse('http://127.0.0.1:4482'),
        client: MockClient((request) async {
          switch (request.url.path) {
            case '/api/health':
              return http.Response('{"ok":true,"locked":false}', 200);
            case '/api/voice':
              return http.Response('{"ok":true,"hear":false,"say":false}', 200);
            default:
              sentContext = jsonDecode(request.body)['context'] as String;
              return http.Response(
                '{"ok":true,"text":"Describe the end result."}',
                200,
              );
          }
        }),
      ),
    );
    addTearDown(record.dispose);
    addTearDown(session.dispose);
    await session.checkConnection();
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(splashFactory: NoSplash.splashFactory),
        home: Scaffold(
          body: ChatPanel(
            session: session,
            stepId: null,
            whole: () => record.log('point', {'id': null}),
          ),
        ),
      ),
    );
    expect(find.text('Nothing said about these words yet.'), findsOneWidget);
    await tester.enterText(byId('chat-input'), 'What belongs here?');
    await tester.pump();
    await tester.tap(byId('chat-send'));
    await tester.pumpAndSettle();
    expect(sentContext, contains('highlighted these words'));
    expect(session.messages('text:excerpt'), hasLength(2));
    expect(session.messages('plan'), isEmpty);
    await tester.tap(byId('chat-back'));
    await tester.pumpAndSettle();
    expect(find.text('Describe the end result.'), findsNothing);
  });
}
