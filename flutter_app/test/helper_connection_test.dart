import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:tyroflow/chat.dart';

void main() {
  test(
    'plans use the existing helper log and scoped passcode header',
    () async {
      final helper = HelperChat(
        Uri.parse('https://helper.example'),
        passcode: 'fixture-code',
        client: MockClient((request) async {
          expect(request.url.path, '/api/log');
          expect(request.headers['x-tyroflow-code'], 'fixture-code');
          expect(request.followRedirects, false);
          if (request.method == 'GET') {
            return http.Response('{"k":"plan1","type":"plan.new"}', 200);
          }
          expect(request.method, 'POST');
          expect(jsonDecode(request.body), {'k': 'note1', 'type': 'note.add'});
          return http.Response('{"ok":true}', 200);
        }),
      );
      addTearDown(helper.close);
      expect(await helper.readRecord(), contains('"plan1"'));
      await helper.appendRecord({'k': 'note1', 'type': 'note.add'});
    },
  );
}
