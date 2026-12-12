import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/helper_origin.dart';
import 'package:tyroflow/record.dart';
import 'package:tyroflow/record_sync.dart';

void main() {
  test('accepts a secure helper address and allows HTTP on this device', () {
    expect(
      helperOriginOf('https://helper.example'),
      Uri.parse('https://helper.example'),
    );
    expect(helperOriginOf('http://127.0.0.1:4482')?.port, 4482);
    expect(helperOriginOf('http://helper.example'), isNull);
    expect(helperOriginOf('https://name@helper.example'), isNull);
    expect(helperOriginOf('https://helper.example?code=test'), isNull);
  });

  test('a lost response cannot duplicate a shared edit', () async {
    final record = TyroflowRecord();
    record.log('note.add', {'id': 'draft', 'text': 'An idea'});
    final remote = <Event>[
      {
        'k': 'r1',
        't': 1,
        'type': 'plan.rename',
        'id': 'first',
        'name': 'Shared plan',
      },
    ];
    var posted = 0;
    final sync = RecordSync(
      record: record,
      read: () async => remote.map(jsonEncode).join('\n'),
      append: (event) async {
        remote.add(event);
        posted++;
        throw const FormatException('Lost test response');
      },
    );
    addTearDown(record.dispose);
    addTearDown(sync.dispose);
    await sync.refresh();
    expect(sync.state, RecordSyncState.offline);
    expect(record.notes['draft'], 'An idea');
    await sync.refresh();
    expect(sync.state, RecordSyncState.synced);
    expect(posted, 1);
    expect(record.plan.name, 'Shared plan');
    expect(record.notes['draft'], 'An idea');
    expect(record.events, hasLength(2));
  });

  test('malformed remote data leaves local edits in place', () async {
    final record = TyroflowRecord();
    record.log('note.add', {'id': 'draft', 'text': 'Keep this'});
    final sync = RecordSync(
      record: record,
      read: () async => '{broken',
      append: (_) async => fail('Unexpected write'),
    );
    addTearDown(record.dispose);
    addTearDown(sync.dispose);
    await sync.refresh();
    expect(sync.state, RecordSyncState.offline);
    expect(record.notes['draft'], 'Keep this');
  });

  test('an expired passcode stops automatic requests', () async {
    final record = TyroflowRecord();
    var requests = 0;
    final sync = RecordSync(
      record: record,
      interval: const Duration(milliseconds: 5),
      read: () async {
        requests++;
        throw const RecordAccessDenied();
      },
      append: (_) async => fail('Unexpected write'),
    );
    addTearDown(record.dispose);
    addTearDown(sync.dispose);
    await sync.start();
    await Future<void>.delayed(const Duration(milliseconds: 40));
    expect(sync.state, RecordSyncState.offline);
    expect(requests, 1);
  });
}
