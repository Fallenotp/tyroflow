import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tyroflow/panel_faces.dart';
import 'package:tyroflow/panel_layout.dart';

void main() {
  for (final reduced in [false, true]) {
    testWidgets('panel faces respect reduced motion: $reduced', (tester) async {
      final semantics = tester.ensureSemantics();
      try {
        var face = Panel.canvas;
        await tester.pumpWidget(
          MaterialApp(
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(disableAnimations: reduced),
              child: child!,
            ),
            home: Scaffold(
              body: StatefulBuilder(
                builder: (context, update) => Column(
                  children: [
                    TextButton(
                      onPressed: () => update(() => face = Panel.scratch),
                      child: const Text('Flip to Scratch pad'),
                    ),
                    Expanded(
                      child: PanelFaces(
                        face: face,
                        children: const {
                          Panel.canvas: Text('Flowchart face'),
                          Panel.scratch: Text('Scratch pad face'),
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
        expect(find.semantics.byLabel('Flowchart face'), findsOneWidget);
        expect(find.semantics.byLabel('Scratch pad face'), findsNothing);
        await tester.tap(find.text('Flip to Scratch pad'));
        await tester.pump();
        expect(
          find.text('Flowchart face'),
          reduced ? findsNothing : findsOneWidget,
        );
        expect(find.semantics.byLabel('Flowchart face'), findsNothing);
        await tester.pumpAndSettle();
        expect(find.semantics.byLabel('Scratch pad face'), findsOneWidget);
        expect(find.text('Flowchart face'), findsNothing);
      } finally {
        semantics.dispose();
      }
    });
  }

  test(
    'four native slots have eight distinct panels after a narrow reveal',
    () {
      final original = PanelLayout(
        opened: Panel.values,
        added: Panel.values.where((panel) => panel.blank).toList(),
      );
      final phone = original.open(Panel.page2, 1, show: true);
      expect(phone.slots(1).single.face, Panel.page2);
      final restored = PanelLayout.fromMap(phone.toMap())!;
      expect(restored.slots(1).single.face, Panel.page2);
      final desktop = restored.slots(4);
      expect(
        desktop.expand((slot) => [slot.front, slot.back]).toSet(),
        Panel.values.toSet(),
      );
    },
  );
}
