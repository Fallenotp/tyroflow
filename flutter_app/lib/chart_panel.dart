import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:vyuh_node_flow/vyuh_node_flow.dart';

import 'chart_data.dart';
import 'generated/sample_surface.dart';
import 'look.dart';
import 'record.dart';

enum ChartDirection { automatic, down, across }

class ChartPanel extends StatefulWidget {
  const ChartPanel({required this.record, required this.openStep, super.key});

  final TyroflowRecord record;
  final ValueChanged<ChartStep> openStep;

  @override
  State<ChartPanel> createState() => _ChartPanelState();
}

class _ChartPanelState extends State<ChartPanel> with TickerProviderStateMixin {
  final controller = NodeFlowController<ChartStep, ChartLine>();
  final chartKey = GlobalKey();
  final recent = <PointerEvent>[];
  PointerDownEvent? start;
  static final sample = jsonDecode(sampleSurfaceJson) as Fields;
  ChartData? chart;
  var direction = ChartDirection.automatic;
  bool? narrow;
  bool showKey = false;
  AnimationController? motion;

  @override
  void initState() {
    super.initState();
    widget.record.addListener(_refresh);
  }

  @override
  void dispose() {
    widget.record.removeListener(_refresh);
    motion?.dispose();
    controller.dispose();
    super.dispose();
  }

  static const ports = {
    'left': PortPosition.left,
    'right': PortPosition.right,
    'top': PortPosition.top,
    'bottom': PortPosition.bottom,
  };

  void _refresh() {
    if (narrow == null) return;
    final next = ChartData.replay(
      widget.record.sample ? sample : null,
      widget.record.planEvents,
      narrow: narrow!,
    );
    controller.loadGraph(
      NodeGraph(
        viewport: controller.viewport,
        nodes: [
          for (final step in next.steps.values)
            Node<ChartStep>(
              id: step.id,
              type: 'step',
              position: step.position,
              size: Size(step.width, 96),
              data: step,
              ports: [
                for (final entry in ports.entries) ...[
                  Port(
                    id: 'in-${entry.key}',
                    name: 'In',
                    position: entry.value,
                    type: PortType.input,
                  ),
                  Port(
                    id: 'out-${entry.key}',
                    name: 'Out',
                    position: entry.value,
                    type: PortType.output,
                  ),
                ],
              ],
            ),
        ],
        connections: [
          for (final line in next.lines.values)
            Connection<ChartLine>(
              id: line.id,
              sourceNodeId: line.from,
              sourcePortId: 'out-${line.fromSide}',
              targetNodeId: line.to,
              targetPortId: 'in-${line.toSide}',
              label: line.label.isEmpty
                  ? null
                  : ConnectionLabel.center(text: line.label, id: line.id),
              color: line.role == 'error' ? const Color(0xfff0726c) : null,
            ),
        ],
      ),
    );
    setState(() => chart = next);
  }

  void _setDirection(double width) {
    final down = switch (direction) {
      ChartDirection.automatic => width < 560,
      ChartDirection.down => true,
      ChartDirection.across => false,
    };
    if (narrow == down) return;
    narrow = down;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || narrow != down) return;
      _refresh();
      if (chart != null) controller.fitToView();
    });
  }

  void _op(Fields op) => widget.record.log('chart.op', {'op': op});

  void _move(Map<String, Offset> positions) => _op({
    'op': 'move',
    'narrow': narrow == true,
    'moves': [
      for (final entry in positions.entries)
        {
          'id': entry.key,
          'x': entry.value.dx.round(),
          'y': entry.value.dy.round(),
        },
    ],
  });

  void _tidy() {
    final next = chart!.tidyPositions();
    if (next.isEmpty) return;
    final from = {
      for (final node in controller.nodes.values) node.id: node.position.value,
    };
    motion?.dispose();
    motion = null;
    if (MediaQuery.disableAnimationsOf(context)) {
      _move(next);
      controller.fitToView();
      return;
    }
    final animation = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 560),
    );
    motion = animation
      ..addListener(() {
        final progress = Curves.easeOutBack.transform(animation.value);
        for (final entry in next.entries) {
          controller.setNodePosition(
            entry.key,
            Offset.lerp(from[entry.key], entry.value, progress)!,
          );
        }
      });
    animation.forward().whenCompleteOrCancel(() {
      if (!mounted || motion != animation || !animation.isCompleted) return;
      _move(next);
      controller.fitToView();
    });
  }

  void _samplePointer(PointerEvent event) {
    if (event is PointerDownEvent && start == null) {
      start = event;
      recent.clear();
    }
    if (start?.pointer != event.pointer) return;
    if (event is PointerCancelEvent) {
      start = null;
      recent.clear();
      return;
    }
    recent.add(event);
    while (recent.length > 1 &&
        event.timeStamp - recent[0].timeStamp >
            const Duration(milliseconds: 120)) {
      recent.removeAt(0);
    }
    if (event is PointerUpEvent) {
      scheduleMicrotask(() {
        if (start?.pointer == event.pointer) start = null;
      });
    }
  }

  void _dropped(Node<ChartStep> node) {
    final origin = start;
    scheduleMicrotask(() {
      if (!mounted || !controller.nodes.containsKey(node.id)) return;
      final position = node.position.value;
      final box = chartKey.currentContext?.findRenderObject() as RenderBox?;
      if (origin != null && recent.length > 1 && box != null) {
        final end = recent.last;
        final first = recent.first;
        final elapsed = math.max(
          16000,
          (end.timeStamp - first.timeStamp).inMicroseconds,
        );
        final speed =
            (end.position - first.position).distance * 1000000 / elapsed;
        final travel = (end.position - origin.position).distance;
        final topLeft = controller
            .graphToScreen(GraphPosition(position))
            .offset;
        final zoom = controller.viewport.zoom;
        final step = topLeft & (node.size.value * zoom);
        if (shouldFlick(Offset.zero & box.size, step, travel, speed)) {
          _op({'op': 'remove_box', 'id': node.id});
          return;
        }
      }
      if (chart?.steps[node.id]?.position != position) {
        _move({node.id: position});
      }
    });
  }

  void _connected(Connection<ChartLine> line) {
    if (line.sourceNodeId == line.targetNodeId) return;
    final record = widget.record;
    scheduleMicrotask(() {
      if (!mounted) return;
      _op({
        'op': 'add_line',
        'id': record.id(),
        'from': line.sourceNodeId,
        'to': line.targetNodeId,
        'fromSide': line.sourcePortId.split('-').last,
        'toSide': line.targetPortId.split('-').last,
      });
    });
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      _setDirection(constraints.maxWidth);
      final data = chart;
      if (data == null) return const SizedBox.expand();
      final colors = colorsOf(context);
      final dark = Theme.of(context).brightness == Brightness.dark;
      return Listener(
        key: chartKey,
        onPointerDown: _samplePointer,
        onPointerMove: _samplePointer,
        onPointerUp: _samplePointer,
        onPointerCancel: _samplePointer,
        child: Stack(
          fit: StackFit.expand,
          children: [
            NodeFlowEditor<ChartStep, ChartLine>(
              key: const ValueKey('chart'),
              controller: controller,
              theme: dark ? NodeFlowTheme.dark : NodeFlowTheme.light,
              events: NodeFlowEvents<ChartStep, ChartLine>(
                onInit: controller.fitToView,
                node: NodeEvents<ChartStep>(
                  onTap: (node) => widget.openStep(node.data),
                  onDragStop: _dropped,
                  onDeleted: (node) => _op({'op': 'remove_box', 'id': node.id}),
                ),
                connection: ConnectionEvents<ChartStep, ChartLine>(
                  onCreated: _connected,
                  onDeleted: (line) =>
                      _op({'op': 'remove_line', 'id': line.id}),
                ),
              ),
              nodeBuilder: (context, node) => _StepCard(step: node.data),
            ),
            if (data.steps.isEmpty)
              const IgnorePointer(
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'This chart is empty',
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      SizedBox(height: 8),
                      Text('Talk through an idea or add a step.'),
                    ],
                  ),
                ),
              ),
            if (showKey)
              Positioned(
                bottom: 72,
                right: 12,
                left: constraints.maxWidth < 460 ? 12 : null,
                child: Material(
                  color: colors['chip'],
                  borderRadius: BorderRadius.circular(14),
                  child: const Padding(
                    padding: EdgeInsets.all(14),
                    child: Text(
                      'Boxes are steps. Lines show what passes to the next step. Red lines show what to do if a check fails.',
                    ),
                  ),
                ),
              ),
            Positioned(
              right: 12,
              bottom: 12,
              child: Container(
                constraints: BoxConstraints(
                  maxWidth: constraints.maxWidth - 24,
                ),
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: colors['chip'],
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Wrap(
                  alignment: WrapAlignment.end,
                  children: [
                    QuietButton(
                      id: 'key',
                      icon: Icons.info_outline,
                      onPressed: () => setState(() => showKey = !showKey),
                    ),
                    QuietButton(
                      id: 'undo',
                      icon: Icons.undo,
                      onPressed: data.canUndo
                          ? () => widget.record.log('chart.undo')
                          : null,
                    ),
                    QuietButton(
                      id: 'redo',
                      icon: Icons.redo,
                      onPressed: data.canRedo
                          ? () => widget.record.log('chart.redo')
                          : null,
                    ),
                    QuietButton(
                      id: 'add-box',
                      icon: Icons.add_box_outlined,
                      onPressed: () => _op({
                        'op': 'add_box',
                        'id': widget.record.id(),
                        'name': 'New idea',
                        'by': 'human',
                      }),
                    ),
                    QuietButton(
                      id: 'tidy',
                      icon: Icons.auto_awesome,
                      onPressed: _tidy,
                    ),
                    QuietButton(
                      id: 'flow',
                      icon: switch (direction) {
                        ChartDirection.automatic => Icons.south_east,
                        ChartDirection.down => Icons.south,
                        ChartDirection.across => Icons.east,
                      },
                      label: switch (direction) {
                        ChartDirection.automatic => 'Direction: automatic',
                        ChartDirection.down => 'Direction: top to bottom',
                        ChartDirection.across => 'Direction: left to right',
                      },
                      onPressed: () => setState(
                        () => direction =
                            ChartDirection.values[(direction.index + 1) %
                                ChartDirection.values.length],
                      ),
                    ),
                    QuietButton(
                      id: 'zoom-out',
                      icon: Icons.remove,
                      onPressed: () => controller.zoomBy(-0.12),
                    ),
                    QuietButton(
                      id: 'zoom',
                      icon: Icons.zoom_out_map,
                      onPressed: () => controller.zoomTo(1),
                    ),
                    QuietButton(
                      id: 'zoom-in',
                      icon: Icons.add,
                      onPressed: () => controller.zoomBy(0.12),
                    ),
                    QuietButton(
                      id: 'fit',
                      icon: Icons.fullscreen,
                      onPressed: controller.fitToView,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
    },
  );
}

class _StepCard extends StatelessWidget {
  const _StepCard({required this.step});
  final ChartStep step;

  @override
  Widget build(BuildContext context) {
    final colors = colorsOf(context);
    final stroke = colors['${step.kind}-stroke'] ?? colors['external-stroke']!;
    return Container(
      key: ValueKey('box-${step.name}'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: colors['${step.kind}-fill'] ?? colors['external-fill'],
        border: Border.all(color: stroke.withValues(alpha: 0.55), width: 1.5),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            step.name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
          ),
          if (step.short.isNotEmpty)
            Text(
              step.short,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 14, color: colors['muted']),
            ),
        ],
      ),
    );
  }
}
