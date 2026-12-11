import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/record.dart';

void main() {
  test('a copied plan keeps its notes as they were when copied', () {
    final record = TyroflowRecord()
      ..log('note.add', {'id': 'a', 'text': 'First'});
    addTearDown(record.dispose);
    record.log('plan.new', {'id': 'copy', 'name': 'A copy', 'from': 'first'});
    expect(record.sample, isTrue);
    expect(record.notes.values, ['First']);

    record.log('plan.open', {'id': 'first'});
    record.log('note.add', {'id': 'b', 'text': 'Later'});
    record.log('plan.open', {'id': 'copy'});
    expect(record.notes.values, ['First']);

    record.log('plan.remove', {'id': 'copy'});
    expect(record.current, 'first');
    record.log('plan.restore', {'id': 'copy'});
    expect(record.plan.name, 'A copy');
    expect(record.notes.values, ['First']);
  });

  test('rewind hides a note and bringing it back restores it', () {
    final record = TyroflowRecord();
    addTearDown(record.dispose);
    record.log('note.add', {'id': 'a', 'text': 'First'});
    final original = record.events.single['k'];
    record.log('rewind', {'before': original});
    final rewind = record.planEvents.last['k'];
    expect(record.notes, isEmpty);

    record.log('rewind.off', {'k0': rewind});
    expect(record.notes.values, ['First']);
  });

  test('replaying the same saved actions twice does not duplicate them', () {
    final writer = TyroflowRecord();
    final reader = TyroflowRecord();
    addTearDown(writer.dispose);
    addTearDown(reader.dispose);
    writer.log('plan.new', {'id': 'food', 'name': 'Bake bread'});
    writer.log('note.add', {'id': 'idea', 'text': 'Try sourdough'});
    final saved = writer.toNdjson();

    reader.mergeNdjson(saved);
    reader.mergeNdjson(saved);
    expect(reader.plan.name, 'Bake bread');
    expect(reader.events, hasLength(2));
    expect(reader.notes.values, ['Try sourdough']);
  });
}
