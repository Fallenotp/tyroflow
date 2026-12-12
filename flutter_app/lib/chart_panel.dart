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
  (Node<ChartStep>, Port)? grapple;
  static final sample = jsonDecode(sampleSurfaceJson) as Fields;
  ChartData? chart;
  var direction = ChartDirection.automatic;
  bool? narrow;
  double? layoutWidth;
  Timer? resizeFit;
  bool showKey = false;
  bool showSteps = false;
  String? expandedStep;
  final laneChanges = ValueNotifier(0);
  final stopWatchingNodes = <VoidCallback>[];
  AnimationController? motion;

  @override
  void initState() {
    super.initState();
    widget.record.addListener(_refresh);
  }

  @override
  void dispose() {
    widget.record.removeListener(_refresh);
    resizeFit?.cancel();
    motion?.dispose();
    for (final stop in stopWatchingNodes) {
      stop();
    }
    laneChanges.dispose();
    controller.dispose();
    super.dispose();
  }

  static const stepHeight = 100.0;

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
    for (final stop in stopWatchingNodes) {
      stop();
    }
    stopWatchingNodes.clear();
    controller.loadGraph(
      NodeGraph(
        viewport: controller.viewport,
        nodes: [
          for (final step in next.steps.values)
            Node<ChartStep>(
              id: step.id,
              type: 'step',
              position: step.position,
              size: Size(step.width, stepHeight),
              data: step,
              ports: [
                for (final entry in ports.entries)
                  for (final output in [false, true])
                    Port(
                      id: '${output ? 'out' : 'in'}-${entry.key}',
                      name: output ? 'Out' : 'In',
                      position: entry.value,
                      offset:
                          entry.value == PortPosition.left ||
                              entry.value == PortPosition.right
                          ? const Offset(0, stepHeight / 2)
                          : Offset(step.width / 2, 0),
                      type: output ? PortType.output : PortType.input,
                    ),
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
              data: line,
              label: ConnectionLabel.center(
                text: line.label.isEmpty ? 'add words' : line.label,
                id: line.id,
              ),
              color: _lineColor(line.role),
            ),
        ],
      ),
    );
    for (final node in controller.nodes.values.where(
      (n) => n.data.lane.isNotEmpty,
    )) {
      stopWatchingNodes.add(
        node.observeSceneChanges(() => laneChanges.value++),
      );
    }
    setState(() => chart = next);
  }

  void _layout(double width) {
    final down = switch (direction) {
      ChartDirection.automatic => width < 560,
      ChartDirection.down => true,
      ChartDirection.across => false,
    };
    final changedDirection = narrow != down;
    final changedWidth =
        layoutWidth == null || (layoutWidth! - width).abs() > 2;
    if (!changedDirection && !changedWidth) return;
    narrow = down;
    layoutWidth = width;
    resizeFit?.cancel();
    if (changedDirection) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || narrow != down) return;
        _refresh();
      });
    }
    resizeFit = Timer(const Duration(milliseconds: 150), () {
      if (chart?.steps.isNotEmpty == true) _fitChart();
    });
  }

  void _fitChart() {
    final view = chartKey.currentContext?.size;
    final nodes = controller.nodes.values;
    if (view == null || view.isEmpty || nodes.isEmpty) return;
    final bounds = nodes
        .map((node) => node.position.value & node.size.value)
        .reduce((a, b) => a.expandToInclude(b));
    if (narrow == true) {
      final zoom = math.min(
        1.0,
        view.width / math.max(325, bounds.width + 150),
      );
      controller.setViewport(
        GraphViewport(
          x: view.width / 2 - bounds.center.dx * zoom,
          y: (44 - bounds.top) * zoom,
          zoom: zoom,
        ),
      );
      return;
    }
    final pad = math.min(90.0, view.width * .07);
    final zoom = math.min(
      1.25,
      math.min(
        view.width / (bounds.width + 2 * pad),
        view.height / (bounds.height + 2 * pad + 70),
      ),
    );
    controller.setViewport(
      GraphViewport(
        x: view.width / 2 - bounds.center.dx * zoom,
        y: view.height / 2 - (bounds.center.dy + 5) * zoom,
        zoom: zoom,
      ),
    );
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
      _fitChart();
      return;
    }
    final animation = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 760),
    );
    final longest = next.entries.fold(
      1.0,
      (longest, entry) =>
          math.max(longest, (entry.value - from[entry.key]!).distance),
    );
    motion = animation
      ..addListener(() {
        for (final entry in next.entries) {
          final distance = (entry.value - from[entry.key]!).distance;
          final progress = tidyProgress(animation.value, distance, longest);
          controller.setNodePosition(
            entry.key,
            Offset.lerp(from[entry.key], entry.value, progress)!,
          );
        }
      });
    animation.forward().whenCompleteOrCancel(() {
      if (!mounted || motion != animation || !animation.isCompleted) return;
      _move(next);
      _fitChart();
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

  (Offset, double) _release(PointerDownEvent origin) {
    if (recent.length < 2 || recent.last is! PointerUpEvent)
      return (Offset.zero, 0);
    final end = recent.last;
    final first = recent.first;
    final elapsed = math.max(
      16000,
      (end.timeStamp - first.timeStamp).inMicroseconds,
    );
    return (
      (end.position - first.position) * (1000000 / elapsed),
      (end.position - origin.position).distance,
    );
  }

  void _dropped(Node<ChartStep> node) {
    final origin = start;
    scheduleMicrotask(() {
      if (!mounted || controller.nodes[node.id] != node) return;
      final position = node.position.value;
      final box = chartKey.currentContext?.findRenderObject() as RenderBox?;
      if (origin != null && box != null) {
        final (velocity, travel) = _release(origin);
        final top = controller.graphToScreen(GraphPosition(position)).offset;
        final zoom = controller.viewport.zoom;
        final step = top & (node.size.value * zoom);
        if (shouldFlick(
          Offset.zero & box.size,
          step,
          travel,
          velocity.distance,
        )) {
          _op({'op': 'remove_box', 'id': node.id});
          return;
        }
        if (travel >= 25 &&
            velocity.distance >= 380 &&
            (Offset.zero & box.size).contains(step.center) &&
            !MediaQuery.disableAnimationsOf(context)) {
          _glide(node, velocity, step, box.size, zoom);
          return;
        }
      }
      if (chart?.steps[node.id]?.position != position)
        _move({node.id: position});
    });
  }

  void _glide(
    Node<ChartStep> node,
    Offset speed,
    Rect step,
    Size bounds,
    double zoom,
  ) {
    final from = node.position.value;
    final screen = step.topLeft;
    var landed = from;
    motion?.dispose();
    final animation = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 280),
    );
    motion = animation
      ..addListener(() {
        if (controller.nodes[node.id] != node) return;
        final drift = flickTravel(speed, animation.value * .28);
        final x = (screen.dx + drift.dx).clamp(
          math.min(0, screen.dx),
          math.max(screen.dx, bounds.width - step.width),
        );
        final y = (screen.dy + drift.dy).clamp(
          math.min(0, screen.dy),
          math.max(screen.dy, bounds.height - step.height),
        );
        landed = from + (Offset(x.toDouble(), y.toDouble()) - screen) / zoom;
        controller.setNodePosition(node.id, landed);
      });
    animation.forward().whenCompleteOrCancel(() {
      if (mounted &&
          motion == animation &&
          animation.isCompleted &&
          controller.nodes[node.id] == node &&
          chart?.steps[node.id]?.position != landed) {
        _move({node.id: landed});
      }
    });
  }

  void _throwLine(Node<ChartStep>? target) {
    final edge = grapple;
    final origin = start;
    grapple = null;
    if (edge == null || origin == null || target != null) return;
    final (source, port) = edge;
    scheduleMicrotask(() {
      if (!mounted || controller.nodes[source.id] != source) return;
      final (velocity, travel) = _release(origin);
      if (travel < 35 || velocity.distance < 750) return;
      final from =
          source.position.value + source.size.value.center(Offset.zero);
      final closest = grappleTarget(from, velocity, {
        for (final node in controller.nodes.values)
          if (node.id != source.id &&
              !controller.connections.any(
                (line) =>
                    line.sourceNodeId == source.id &&
                    line.targetNodeId == node.id,
              ))
            node.id: node.position.value + node.size.value.center(Offset.zero),
      });
      if (closest == null) return;
      final delta =
          controller.nodes[closest]!.position.value - source.position.value;
      final endSide = delta.dx.abs() > delta.dy.abs()
          ? (delta.dx > 0 ? 'left' : 'right')
          : (delta.dy > 0 ? 'top' : 'bottom');
      _op({
        'op': 'add_line',
        'id': widget.record.id(),
        'from': source.id,
        'to': closest,
        'fromSide': port.id.split('-').last,
        'toSide': endSide,
      });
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

  static Color? _lineColor(String role) => switch (role) {
    'error' => const Color(0xfff0726c),
    'branch' => const Color(0xfff59e0b),
    'async' => const Color(0xff60a5fa),
    'return' => const Color(0xff30d158),
    _ => null,
  };

  Future<void> _readLine(ChartLine line, ChartData data) async {
    final from = data.steps[line.from]?.name ?? 'Another step';
    final to = data.steps[line.to]?.name ?? 'Another step';
    var words = line.label;
    widget.record.log('point', {
      'kind': 'line',
      'id': line.id,
      'label': '$from to $to',
    });
    final saved = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('$from → $to'),
        content: TextFormField(
          initialValue: words,
          decoration: const InputDecoration(labelText: 'What gets handed over'),
          onChanged: (value) => words = value,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (mounted && saved == true && words.trim() != line.label) {
      widget.record.log('line.edit', {'line': line.id, 'label': words.trim()});
    }
  }

  void _closeSteps() {
    setState(() => showSteps = false);
    _fitChart();
  }

  Widget _steps(ChartData data, Map<String, Color> colors) {
    final ordered = data.tidyPositions().keys.map((id) => data.steps[id]!);
    return Material(
      key: const ValueKey('steplist'),
      color: colors['chip'],
      borderRadius: const BorderRadius.horizontal(right: Radius.circular(20)),
      clipBehavior: Clip.antiAlias,
      elevation: 6,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 18, 10),
            child: Row(
              children: [
                const Expanded(
                  child: Text(
                    'Steps, in order',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                  ),
                ),
                QuietButton(
                  id: 'steps-close',
                  icon: Icons.close,
                  label: 'Hide the list',
                  onPressed: _closeSteps,
                ),
              ],
            ),
          ),
          if (data.steps.isEmpty) const Text('No steps yet.'),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 68),
              children: [
                for (final (index, step) in ordered.indexed) ...[
                  InkWell(
                    key: ValueKey('steprow-${step.name}'),
                    borderRadius: BorderRadius.circular(14),
                    onTap: () {
                      controller.centerOnNode(step.id);
                      widget.record.log('point', {
                        'kind': 'box',
                        'id': step.id,
                        'label': step.name,
                      });
                      setState(
                        () => expandedStep = expandedStep == step.id
                            ? null
                            : step.id,
                      );
                    },
                    child: Container(
                      constraints: const BoxConstraints(minHeight: 52),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: expandedStep == step.id
                            ? colors['text']!.withValues(alpha: .06)
                            : null,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 14,
                            backgroundColor: colors['${step.kind}-fill'],
                            foregroundColor: colors['text'],
                            child: Text(
                              step.fields['status'] == 'done'
                                  ? '✓'
                                  : '${index + 1}',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  step.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                if (step.short.isNotEmpty)
                                  Text(
                                    step.short,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: colors['muted'],
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 10),
                          Icon(
                            expandedStep == step.id
                                ? Icons.expand_less
                                : Icons.expand_more,
                            size: 18,
                            color: colors['muted'],
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (expandedStep == step.id)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            (step.fields['about'] ?? step.fields['explanation'])
                                    as String? ??
                                'Nothing written about this step yet.',
                          ),
                          TextButton.icon(
                            key: ValueKey('stepdetails-${step.name}'),
                            onPressed: () => widget.openStep(step),
                            icon: const Icon(
                              Icons.menu_book_outlined,
                              size: 16,
                            ),
                            label: const Text('Open its details'),
                          ),
                        ],
                      ),
                    ),
                  const SizedBox(height: 4),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      _layout(constraints.maxWidth);
      final data = chart;
      if (data == null) return const SizedBox.expand();
      final colors = colorsOf(context);
      final dark = Theme.of(context).brightness == Brightness.dark;
      final theme = dark ? NodeFlowTheme.dark : NodeFlowTheme.light;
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
              theme: theme.copyWith(
                backgroundColor: colors['panel'],
                gridTheme: theme.gridTheme.copyWith(
                  color: colors['muted']!.withValues(alpha: .16),
                  size: 14,
                  minScreenSpacing: 12,
                  thickness: .65,
                ),
                nodeTheme: theme.nodeTheme.copyWith(
                  backgroundColor: Colors.transparent,
                  borderColor: Colors.transparent,
                  borderWidth: 0,
                  borderRadius: BorderRadius.circular(14),
                ),
                labelTheme: LabelTheme(
                  textStyle: TextStyle(
                    color: colors['muted'],
                    fontFamily: 'Nunito',
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                  backgroundColor: colors['chip'],
                  borderRadius: BorderRadius.circular(99),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 11,
                    vertical: 4,
                  ),
                ),
              ),
              labelBuilder: (context, connection, label, rect, _) {
                final line = connection.data;
                if (line == null) return const SizedBox.shrink();
                final from = controller.nodes[line.from];
                final to = controller.nodes[line.to];
                var offset = Offset.zero;
                if (from != null &&
                    to != null &&
                    (line.fromSide == 'top' || line.fromSide == 'bottom') &&
                    (line.toSide == 'top' || line.toSide == 'bottom')) {
                  final start =
                      from.visualPosition.value.dx + from.size.value.width / 2;
                  final end =
                      to.visualPosition.value.dx + to.size.value.width / 2;
                  if ((start - end).abs() < 1)
                    offset = Offset(start - rect.center.dx, 0);
                }
                return Transform.translate(
                  offset: offset,
                  child: Material(
                    color: colors['chip'],
                    borderRadius: BorderRadius.circular(99),
                    child: InkWell(
                      key: ValueKey('line-${line.id}'),
                      borderRadius: BorderRadius.circular(99),
                      onTap: () => _readLine(line, data),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 11,
                          vertical: 4,
                        ),
                        child: Text(
                          label.text,
                          style: TextStyle(
                            color: line.label.isEmpty
                                ? colors['accent']
                                : _lineColor(line.role) ?? colors['muted'],
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  ),
                );
              },
              events: NodeFlowEvents<ChartStep, ChartLine>(
                onInit: _fitChart,
                node: NodeEvents<ChartStep>(
                  onTap: (node) => widget.openStep(node.data),
                  onDragStop: _dropped,
                  onDeleted: (node) => _op({'op': 'remove_box', 'id': node.id}),
                ),
                connection: ConnectionEvents<ChartStep, ChartLine>(
                  onCreated: _connected,
                  onConnectStart: (node, port) {
                    grapple = port.id.startsWith('out-') ? (node, port) : null;
                  },
                  onConnectEnd: (target, _, _) => _throwLine(target),
                  onDeleted: (line) =>
                      _op({'op': 'remove_line', 'id': line.id}),
                ),
              ),
              nodeBuilder: (context, node) => _StepCard(step: node.data),
            ),
            IgnorePointer(
              child: CustomPaint(
                key: const ValueKey('chart-lanes'),
                painter: _ChartLanes(controller, laneChanges, colors),
              ),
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
                  maxWidth: math.max(0, constraints.maxWidth - 80),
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
                    if (constraints.maxWidth >= 460)
                      QuietButton(
                        id: 'zoom-out',
                        icon: Icons.remove,
                        onPressed: () => controller.zoomBy(-0.12),
                      ),
                    ValueListenableBuilder(
                      valueListenable: controller.cameraViewportListenable,
                      builder: (context, viewport, _) => TextButton(
                        key: const ValueKey('zoom'),
                        onPressed: () => controller.zoomTo(1),
                        style: TextButton.styleFrom(
                          foregroundColor: colors['muted'],
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          minimumSize: const Size(36, 36),
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        child: Text('${(viewport.zoom * 100).round()}%'),
                      ),
                    ),
                    if (constraints.maxWidth >= 460)
                      QuietButton(
                        id: 'zoom-in',
                        icon: Icons.add,
                        onPressed: () => controller.zoomBy(0.12),
                      ),
                    QuietButton(
                      id: 'fit',
                      icon: Icons.fullscreen,
                      onPressed: _fitChart,
                    ),
                  ],
                ),
              ),
            ),
            Positioned(
              left: 14,
              bottom: 14,
              child: QuietButton(
                id: 'steps-btn',
                label: showSteps
                    ? 'Hide the list of steps'
                    : 'Show the list of steps',
                icon: Icons.format_list_numbered,
                filled: true,
                size: 48,
                glyph: 18,
                onPressed: showSteps
                    ? _closeSteps
                    : () => setState(() => showSteps = true),
              ),
            ),
            Positioned(
              top: 0,
              bottom: 0,
              left: 0,
              width: math.min(320, constraints.maxWidth * .86),
              child: AnimatedSwitcher(
                duration: MediaQuery.disableAnimationsOf(context)
                    ? Duration.zero
                    : const Duration(milliseconds: 260),
                switchInCurve: const Cubic(.3, .8, .3, 1),
                switchOutCurve: const Cubic(.3, .8, .3, 1).flipped,
                transitionBuilder: (child, motion) =>
                    child.key == const ValueKey('steplist')
                    ? SlideTransition(
                        position: Tween(
                          begin: const Offset(-1.05, 0),
                          end: Offset.zero,
                        ).animate(motion),
                        child: child,
                      )
                    : child,
                layoutBuilder: (current, previous) => Stack(
                  fit: StackFit.expand,
                  clipBehavior: Clip.none,
                  children: [
                    for (final child in previous)
                      ExcludeSemantics(child: IgnorePointer(child: child)),
                    ?current,
                  ],
                ),
                child: showSteps
                    ? _steps(data, colors)
                    : const SizedBox.shrink(),
              ),
            ),
          ],
        ),
      );
    },
  );
}

class _ChartLanes extends CustomPainter {
  _ChartLanes(this.controller, ChangeNotifier changes, this.colors)
    : super(
        repaint: Listenable.merge([
          controller.cameraViewportListenable,
          changes,
        ]),
      );

  final NodeFlowController<ChartStep, ChartLine> controller;
  final Map<String, Color> colors;

  @override
  void paint(Canvas canvas, Size size) {
    final groups = <String, Rect>{};
    final pads = <String, double>{};
    final zoom = controller.viewport.zoom;
    for (final node in controller.nodes.values) {
      final lane = node.data.lane;
      if (lane.isEmpty) continue;
      final top = controller
          .graphToScreen(GraphPosition(node.visualPosition.value))
          .offset;
      final bounds = top & (node.size.value * zoom);
      pads.putIfAbsent(
        lane,
        () => (bounds.height * .3).clamp(6, 15).toDouble(),
      );
      groups.update(
        lane,
        (old) => old.expandToInclude(bounds),
        ifAbsent: () => bounds,
      );
    }
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    for (final entry in groups.entries) {
      final pad = pads[entry.key]!;
      final bounds = entry.value;
      final box = Rect.fromLTWH(
        (bounds.left - pad).roundToDouble(),
        (bounds.top - pad * 1.4).roundToDouble(),
        (bounds.width + pad * 2).roundToDouble(),
        (bounds.height + pad * 2.4).roundToDouble(),
      );
      final rounded = RRect.fromRectAndRadius(box, const Radius.circular(22));
      canvas.drawRRect(
        rounded,
        Paint()..color = colors['text']!.withValues(alpha: .05),
      );
      final text = TextPainter(
        text: TextSpan(
          text: entry.key,
          style: TextStyle(
            color: colors['muted'],
            fontFamily: 'Nunito',
            fontSize: 12,
            fontWeight: FontWeight.w700,
            letterSpacing: .24,
          ),
        ),
        textDirection: TextDirection.ltr,
        maxLines: 1,
        ellipsis: '…',
      )..layout(maxWidth: math.max(0, box.width - 28));
      text.paint(canvas, box.topLeft + const Offset(14, 6));
      text.dispose();
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_ChartLanes oldDelegate) => true;
}

void _dash(Canvas canvas, Path path, Color color, double width) {
  final paint = Paint()
    ..color = color
    ..strokeWidth = width
    ..style = PaintingStyle.stroke;
  for (final metric in path.computeMetrics()) {
    for (var start = 0.0; start < metric.length; start += 8) {
      canvas.drawPath(
        metric.extractPath(start, math.min(start + 4, metric.length)),
        paint,
      );
    }
  }
}

class _CardBorder extends CustomPainter {
  const _CardBorder(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) => _dash(
    canvas,
    Path()..addRRect(
      RRect.fromRectAndRadius(
        (Offset.zero & size).deflate(.75),
        const Radius.circular(14),
      ),
    ),
    color,
    1.5,
  );

  @override
  bool shouldRepaint(_CardBorder oldDelegate) => oldDelegate.color != color;
}

class _StepCard extends StatelessWidget {
  const _StepCard({required this.step});
  final ChartStep step;

  @override
  Widget build(BuildContext context) {
    final colors = colorsOf(context);
    final stroke = colors['${step.kind}-stroke'] ?? colors['external-stroke']!;
    final icon = switch (step.fields['icon'] ?? step.kind) {
      'person' => Icons.person_outline,
      'clock' => Icons.schedule,
      'flag' => Icons.flag_outlined,
      'start' || 'active' => Icons.play_arrow_outlined,
      'waiting' => Icons.hourglass_empty,
      'decision' => Icons.call_split,
      'success' => Icons.check_circle_outline,
      'failure' => Icons.highlight_off,
      'stop' => Icons.stop_circle_outlined,
      'calendar' => Icons.calendar_today_outlined,
      'briefcase' => Icons.work_outline,
      'moon' => Icons.nightlight_round,
      'frontend' => Icons.monitor_outlined,
      'backend' => Icons.dns_outlined,
      'database' => Icons.storage_outlined,
      'cloud' => Icons.cloud_outlined,
      'security' => Icons.shield_outlined,
      'messagebus' => Icons.share_outlined,
      'external' => Icons.open_in_new,
      _ => Icons.circle_outlined,
    };
    return Container(
      key: ValueKey('box-${step.name}'),
      decoration: BoxDecoration(
        color: colors['panel'],
        borderRadius: BorderRadius.circular(14),
      ),
      child: CustomPaint(
        foregroundPainter: step.human ? _CardBorder(stroke) : null,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: step.human
                ? null
                : colors['${step.kind}-fill'] ?? colors['external-fill'],
            border: step.human ? null : Border.all(color: stroke, width: 1.5),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Stack(
            fit: StackFit.expand,
            children: [
              Positioned(
                left: 10,
                top: 10,
                child: Icon(
                  icon,
                  key: ValueKey('mark-${step.name}'),
                  size: 16,
                  color: stroke,
                ),
              ),
              if (step.fields['status'] case 'done' || 'doing')
                Positioned(
                  right: 10,
                  top: 10,
                  child: Icon(
                    step.fields['status'] == 'done'
                        ? Icons.check
                        : Icons.circle,
                    size: 12,
                    color: colors['accent'],
                  ),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 16, 12, 10),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      step.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (step.short.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          step.short,
                          maxLines: 2,
                          textAlign: TextAlign.center,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            color: colors['muted'],
                            height: 1.3,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
