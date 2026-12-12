import 'dart:async';
import 'dart:convert';
import 'dart:ui' show LineMetrics;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';

import 'appearance_panel.dart';
import 'chart_data.dart';
import 'chat.dart';
import 'generated/sample_surface.dart';
import 'look.dart';
import 'muse_peek.dart';
import 'voice_bytes.dart';
import 'voice_capture.dart';

class ChatPanel extends StatefulWidget {
  const ChatPanel({
    required this.session,
    required this.stepId,
    required this.whole,
    this.settings,
    this.showTour,
    this.skipTour,
    super.key,
  });

  final ChatSession session;
  final String? stepId;
  final VoidCallback whole;
  final VoidCallback? settings;
  final VoidCallback? showTour;
  final VoidCallback? skipTour;

  @override
  State<ChatPanel> createState() => _ChatPanelState();
}

class _ChatPanelState extends State<ChatPanel> {
  static final sample = jsonDecode(sampleSurfaceJson) as Fields;
  final draft = TextEditingController();
  final scroll = ScrollController();
  final name = TextEditingController();
  final microphone = VoiceCapture();
  AudioPlayer? _speaker;
  int _speechRun = 0;
  bool renaming = false;
  bool listening = false;
  bool voiceBusy = false;
  String? listeningToScope;
  String? voiceNote;
  bool dictated = false;
  final conversation = GlobalKey();
  final museLine = GlobalKey();
  Object? museMessage;
  String? museText;
  bool wasWritingPage = false;
  BoxConstraints? measuredConstraints;
  String? measuredText;
  TextStyle? measuredStyle;
  TextScaler? measuredScale;
  List<LineMetrics> measuredLines = const [];

  @override
  void didUpdateWidget(ChatPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.stepId != oldWidget.stepId) renaming = false;
  }

  @override
  void dispose() {
    _speechRun++;
    unawaited(_speaker?.dispose());
    unawaited(microphone.close());
    draft.dispose();
    scroll.dispose();
    name.dispose();
    super.dispose();
  }

  Future<void> _dictate(String about) async {
    if (voiceBusy) return;
    final wasListening = listening;
    setState(() {
      voiceBusy = true;
      listening = false;
      voiceNote = wasListening ? 'Writing down what you said…' : null;
    });
    try {
      if (wasListening) {
        final pcm = await microphone.finish();
        if (pcm.isNotEmpty) {
          final words = await widget.session.helper.transcribe(pcm);
          if (!mounted) return;
          if (listeningToScope == _scope && words.trim().isNotEmpty) {
            dictated = true;
            final next = [
              draft.text.trimRight(),
              words.trim(),
            ].where((part) => part.isNotEmpty).join(' ');
            draft.value = TextEditingValue(
              text: next,
              selection: TextSelection.collapsed(offset: next.length),
            );
          }
        }
        if (mounted) setState(() => voiceNote = null);
      } else {
        listeningToScope = about;
        _speechRun++;
        await _speaker?.stop();
        if (!mounted) return;
        await microphone.start();
        if (mounted) {
          setState(() {
            listening = true;
            voiceNote =
                'Listening. Press the microphone again when you are done.';
          });
        }
      }
    } on Exception catch (error) {
      if (mounted) {
        setState(() {
          voiceNote = error is FormatException
              ? error.message
              : 'The microphone could not be used.';
        });
      }
    } finally {
      if (mounted) {
        setState(() => voiceBusy = false);
      }
    }
  }

  String get _scope {
    final event = widget.session.record.planEvents.lastWhere(
      (event) => event['type'] == 'point',
      orElse: () => const {},
    );
    if (event['kind'] == 'text' && event['label'] is String) {
      return 'text:${event['id']}';
    }
    return widget.stepId == null ? 'plan' : 'box:${widget.stepId}';
  }

  Future<void> _send(
    ChartData data,
    ChartStep? step,
    String? quote,
    String about,
  ) async {
    final text = draft.text.trim();
    if (text.isEmpty || widget.session.busy || !widget.session.ready) return;
    final speak = dictated && widget.session.canSpeak;
    dictated = false;
    draft.clear();
    final packet = StringBuffer('The plan so far, as short cards:\n');
    for (final box in data.steps.values) {
      packet.writeln('[id ${box.id}] ${box.name}: ${box.short}');
    }
    for (final line in data.lines.values) {
      packet.writeln(
        '[id ${line.id}] ${line.from} → ${line.to}: ${line.label}',
      );
    }
    if (quote != null) {
      packet.write(
        'The person highlighted these words in the written plan: "$quote".',
      );
    } else if (step == null) {
      packet.write('The person is talking about the whole plan.');
    } else {
      packet.writeln(
        'The person is pointing at "${step.name}" [id ${step.id}].',
      );
      for (final key in ['about', 'how', 'watch', 'proof', 'detail']) {
        if (step.fields[key] case final String description) {
          packet.writeln('$key: $description');
        }
      }
    }
    final reply = await widget.session.send(
      text,
      about: about,
      context: packet.toString(),
    );
    if (mounted && speak && reply != null && about == _scope) {
      unawaited(_readAloud(reply));
    }
  }

  Future<void> _readAloud(String reply) async {
    final run = ++_speechRun;
    try {
      final speaker = _speaker ??= AudioPlayer();
      await speaker.stop();
      for (final piece in speechPieces(reply)) {
        if (!mounted || run != _speechRun) return;
        final sound = await widget.session.helper.speak(piece);
        if (!mounted || run != _speechRun) return;
        final completed = Completer<void>();
        final states = speaker.onPlayerStateChanged.listen((state) {
          if (!completed.isCompleted &&
              (state == PlayerState.completed ||
                  state == PlayerState.stopped)) {
            completed.complete();
          }
        });
        try {
          await speaker.play(
            BytesSource(sound.bytes, mimeType: sound.mimeType),
          );
          await completed.future.timeout(const Duration(minutes: 4));
        } finally {
          await states.cancel();
        }
      }
    } on Exception {
      if (mounted && run == _speechRun) {
        setState(() => voiceNote = 'The voice did not answer.');
      }
    }
  }

  Widget _title(ChartStep? step, String? quote) => LayoutBuilder(
    builder: (context, constraints) {
      final palette = colorsOf(context);
      return DecoratedBox(
        decoration: BoxDecoration(
          border: Border(bottom: BorderSide(color: palette['hair']!)),
        ),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 8, 36, 8),
          child: Row(
            children: [
              if (step != null || quote != null) ...[
                TextButton(
                  key: const ValueKey('chat-back'),
                  onPressed: widget.whole,
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 9),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.undo, size: 15),
                      if (constraints.maxWidth > 300) const Text('Whole chat'),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
              ],
              Expanded(
                child: quote != null
                    ? Text(
                        quote,
                        key: const ValueKey('chat-name'),
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                        ),
                      )
                    : step == null
                    ? Text(
                        'Whole plan',
                        key: const ValueKey('chat-name'),
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: palette['muted'],
                        ),
                      )
                    : renaming
                    ? TextField(
                        key: const ValueKey('chat-name-edit'),
                        controller: name,
                        autofocus: true,
                        decoration: const InputDecoration(
                          labelText: 'Name of this step',
                        ),
                        onSubmitted: (value) {
                          final next = value.trim();
                          if (next.isNotEmpty && next != step.name) {
                            widget.session.record.log('box.edit', {
                              'box': step.id,
                              'fields': {'name': next},
                            });
                          }
                          setState(() => renaming = false);
                        },
                      )
                    : InkWell(
                        key: const ValueKey('chat-name'),
                        onTap: () => setState(() {
                          name.text = step.name;
                          name.selection = TextSelection(
                            baseOffset: 0,
                            extentOffset: name.text.length,
                          );
                          renaming = true;
                        }),
                        child: Row(
                          children: [
                            Flexible(
                              child: Text(
                                step.name,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            const SizedBox(width: 7),
                            Icon(
                              Icons.edit_outlined,
                              size: 13,
                              color: palette['muted'],
                            ),
                          ],
                        ),
                      ),
              ),
            ],
          ),
        ),
      );
    },
  );

  Widget _offlineNotice(Map<String, Color> palette) => Text(
    'The chat is not connected. It connects to your own AI when the app is opened from the helper on your computer.',
    key: const ValueKey('chat-off'),
    style: TextStyle(color: palette['muted'], fontSize: 15),
  );

  List<Offset> _museAnchors() {
    final body = conversation.currentContext?.findRenderObject();
    final paragraph = museLine.currentContext?.findRenderObject();
    final text = museText;
    if (body is! RenderBox ||
        !body.hasSize ||
        paragraph is! RenderBox ||
        !paragraph.hasSize ||
        text == null)
      return [];
    final position = paragraph.localToGlobal(Offset.zero, ancestor: body);
    final constraints = BoxConstraints(maxWidth: paragraph.size.width);
    final style = DefaultTextStyle.of(museLine.currentContext!).style
        .copyWith(height: ReaderAppearanceView.spacingOf(context, 1.5));
    final scale = MediaQuery.textScalerOf(context);
    if (measuredConstraints != constraints ||
        measuredText != text ||
        measuredStyle != style ||
        measuredScale != scale) {
      final painter = TextPainter(
        text: TextSpan(text: text, style: style),
        textDirection: Directionality.of(context),
        textScaler: scale,
      )..layout(maxWidth: constraints.maxWidth);
      measuredLines = painter.computeLineMetrics();
      painter.dispose();
      measuredText = text;
      measuredConstraints = constraints;
      measuredStyle = style;
      measuredScale = scale;
    }
    return musePeekAnchors(
      [
        for (final line in measuredLines)
          Rect.fromLTRB(
            position.dx + line.left,
            position.dy + line.baseline - line.ascent,
            position.dx + line.left + line.width,
            position.dy + line.baseline + line.descent,
          ),
      ],
      body.size,
      scale.scale(15) / 24,
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([
      widget.session,
      widget.session.record,
      draft,
    ]),
    builder: (context, _) {
      final session = widget.session;
      final record = session.record;
      final data = ChartData.replay(
        record.sample ? sample : null,
        record.planEvents,
        narrow: false,
      );
      final step = data.steps[widget.stepId];
      final pointer = record.planEvents.lastWhere(
        (event) => event['type'] == 'point',
        orElse: () => const {},
      );
      final quote = pointer['kind'] == 'text'
          ? pointer['label'] as String?
          : null;
      final about = _scope;
      final messages = session.messages(about);
      final writingPage = session.writingPageAbout == about;
      if (writingPage && !wasWritingPage) {
        final anchor = messages.lastWhere(
          (entry) =>
              entry['text'] is String &&
              (entry['text'] as String).length >= 100,
          orElse: () => const {},
        );
        museMessage = anchor['k'];
        museText = anchor['text'] as String?;
      }
      wasWritingPage = writingPage;
      final palette = colorsOf(context);
      final enabled =
          session.ready && !session.busy && !voiceBusy && !listening;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _title(step, quote),
          Expanded(
            child: ClipRect(
              child: Stack(
                key: conversation,
                fit: StackFit.expand,
                children: [
                  if (!session.ready && messages.isEmpty && !session.busy)
                    Align(
                      alignment: Alignment.topLeft,
                      child: Padding(
                        padding: const EdgeInsets.all(22),
                        child: _offlineNotice(palette),
                      ),
                    )
                  else if (messages.isEmpty &&
                      !session.busy &&
                      step == null &&
                      quote == null)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 380),
                        child: SingleChildScrollView(
                          padding: const EdgeInsets.fromLTRB(26, 8, 22, 24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'What do you want to make?',
                                style: TextStyle(
                                  fontSize: 26,
                                  fontWeight: FontWeight.w800,
                                  height: 1.15,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                'Say it however it comes out. I will ask questions and draw it as we go.',
                                style: TextStyle(
                                  fontSize: 16,
                                  height: ReaderAppearanceView.spacingOf(
                                    context,
                                    1.5,
                                  ),
                                  color: palette['muted'],
                                ),
                              ),
                              if (widget.showTour != null &&
                                  !ReaderAppearanceView.of(context).tourSeen)
                                Padding(
                                  padding: const EdgeInsets.only(top: 18),
                                  child: Wrap(
                                    key: const ValueKey('tour-offer'),
                                    spacing: 8,
                                    crossAxisAlignment:
                                        WrapCrossAlignment.center,
                                    children: [
                                      Text(
                                        'First time here?',
                                        style: TextStyle(
                                          color: palette['muted'],
                                          fontSize: 14,
                                        ),
                                      ),
                                      FilledButton(
                                        key: const ValueKey('tour-yes'),
                                        onPressed: widget.showTour,
                                        child: const Text('Show me around'),
                                      ),
                                      TextButton(
                                        key: const ValueKey('tour-skip'),
                                        onPressed: widget.skipTour,
                                        child: const Text(
                                          'Skip',
                                          style: TextStyle(
                                            decoration:
                                                TextDecoration.underline,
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
                    )
                  else
                    ListView(
                      controller: scroll,
                      reverse: true,
                      padding: const EdgeInsets.all(22),
                      children: [
                        if (session.busy)
                          _bubble('Thinking....', false, palette),
                        for (final message in messages.reversed)
                          _bubble(
                            message['text'] as String? ?? '',
                            message['who'] == 'you',
                            palette,
                            key:
                                museMessage != null &&
                                    museMessage == message['k']
                                ? museLine
                                : null,
                          ),
                        if (!session.ready) _offlineNotice(palette),
                        if (session.ready &&
                            messages.isEmpty &&
                            !session.busy &&
                            (step != null || quote != null))
                          Text(
                            quote != null
                                ? 'Nothing said about these words yet.'
                                : 'Nothing said about this step yet.',
                          ),
                      ],
                    ),
                  if (museMessage != null &&
                      ReaderAppearanceView.of(context).showMuse)
                    MusePeek(
                      muse: ReaderAppearanceView.museOf(context),
                      anchors: _museAnchors,
                      scale: MediaQuery.textScalerOf(context).scale(15) / 24,
                      playing: writingPage,
                    ),
                ],
              ),
            ),
          ),
          if (voiceNote case final String note)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Text(note, key: const ValueKey('chat-mic-note')),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 10, 18, 18),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final input = TextField(
                  key: const ValueKey('chat-input'),
                  controller: draft,
                  onChanged: (value) {
                    if (value.isEmpty) dictated = false;
                  },
                  enabled: enabled,
                  minLines: 1,
                  maxLines: ReaderAppearanceView.of(context).smallComposer
                      ? 1
                      : 6,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => _send(data, step, quote, about),
                  decoration: InputDecoration(
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(23),
                      borderSide: BorderSide.none,
                    ),
                    filled: true,
                    fillColor: palette['chip'],
                    hintText: session.ready ? 'Type here' : 'Not connected',
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 11,
                    ),
                  ),
                );
                final settings = widget.settings == null
                    ? null
                    : QuietButton(
                        id: 'chat-settings-toggle',
                        label: 'Settings',
                        icon: Icons.tune,
                        size: 44,
                        onPressed: widget.settings,
                      );
                final controls = [
                  if (session.canDictate) ...[
                    QuietButton(
                      id: 'chat-mic',
                      label: listening
                          ? 'Stop listening'
                          : 'Talk instead of typing',
                      size: 44,
                      icon: listening ? Icons.mic : Icons.mic_none,
                      onPressed: voiceBusy || session.busy
                          ? null
                          : () => _dictate(about),
                    ),
                    const SizedBox(width: 6),
                  ],
                  IconButton.filled(
                    key: const ValueKey('chat-send'),
                    tooltip: 'Send',
                    onPressed: enabled && draft.text.trim().isNotEmpty
                        ? () => _send(data, step, quote, about)
                        : null,
                    icon: const Icon(Icons.arrow_upward, size: 18),
                  ),
                ];
                final composer = constraints.maxWidth < 360
                    ? Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          input,
                          const SizedBox(height: 6),
                          Row(
                            children: [
                              if (settings != null) settings,
                              const Spacer(),
                              ...controls,
                            ],
                          ),
                        ],
                      )
                    : Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          if (settings != null) settings,
                          Expanded(child: input),
                          const SizedBox(width: 6),
                          ...controls,
                        ],
                      );
                if (MediaQuery.disableAnimationsOf(context)) return composer;
                return AnimatedSize(
                  alignment: Alignment.bottomCenter,
                  duration: const Duration(milliseconds: 300),
                  curve: const Cubic(.2, .8, .2, 1),
                  child: composer,
                );
              },
            ),
          ),
        ],
      );
    },
  );

  Widget _bubble(
    String text,
    bool you,
    Map<String, Color> palette, {
    Key? key,
  }) => Align(
    alignment: you ? Alignment.centerRight : Alignment.centerLeft,
    child: Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 10),
      decoration: BoxDecoration(
        color: palette[you ? 'accent' : 'chip'],
        borderRadius: BorderRadius.circular(20).copyWith(
          bottomLeft: you ? null : const Radius.circular(6),
          bottomRight: you ? const Radius.circular(6) : null,
        ),
      ),
      child: SelectableText(
        text,
        key: key,
        style: TextStyle(
          height: ReaderAppearanceView.spacingOf(context, 1.5),
          color: you ? Colors.white : palette['text'],
        ),
      ),
    ),
  );
}
