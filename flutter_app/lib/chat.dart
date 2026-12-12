import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import 'record.dart';
import 'record_sync.dart';
import 'voice_bytes.dart';

class HelperChat {
  HelperChat(this.origin, {http.Client? client, this.passcode = ''})
    : _client = client ?? http.Client();

  final Uri? origin;
  final http.Client _client;
  final String passcode;

  Uri _url(String path) {
    if (origin == null) {
      throw const FormatException('The chat is not connected.');
    }
    return origin!.resolve(path);
  }

  Map<String, String> _headers([String? content]) => {
    'accept': 'application/json',
    if (content != null) 'content-type': content,
    if (passcode.isNotEmpty) 'x-tyroflow-code': passcode,
  };

  Future<http.Response> _send(
    String path,
    Map<String, String> headers, {
    Object? body,
    Duration? timeout,
  }) {
    final request = http.Request(body == null ? 'GET' : 'POST', _url(path))
      ..followRedirects = false
      ..headers.addAll(headers);
    if (body is String) request.body = body;
    if (body is List<int>) request.bodyBytes = body;
    return _client
        .send(request)
        .then(http.Response.fromStream)
        .timeout(
          timeout ??
              (body == null
                  ? const Duration(seconds: 8)
                  : const Duration(minutes: 4)),
        );
  }

  Future<Event> request(String path, [Event? body]) async => _json(
    await _send(
      path,
      _headers(body == null ? null : 'application/json'),
      body: body == null ? null : jsonEncode(body),
    ),
  );

  Future<String> readRecord() async {
    final response = await _send(
      '/api/log',
      _headers(),
      timeout: const Duration(seconds: 12),
    );
    _checkRecordAccess(response);
    if (response.statusCode != 200) {
      throw const FormatException('The plans could not be shared.');
    }
    return utf8.decode(response.bodyBytes);
  }

  Future<void> appendRecord(Event event) async {
    final response = await _send(
      '/api/log',
      _headers('application/json'),
      body: jsonEncode(event),
      timeout: const Duration(seconds: 12),
    );
    _checkRecordAccess(response);
    if (_json(response)['ok'] != true) {
      throw const FormatException('The change could not be saved.');
    }
  }

  void _checkRecordAccess(http.Response response) {
    if (response.statusCode == 401 || response.statusCode == 429) {
      throw const RecordAccessDenied();
    }
  }

  Event _json(http.Response response) {
    if (response.statusCode != 200) {
      throw const FormatException('The helper did not answer.');
    }
    final decoded = jsonDecode(utf8.decode(response.bodyBytes));
    if (decoded is Event) return decoded;
    throw const FormatException('The helper did not answer.');
  }

  Future<String> transcribe(Uint8List pcm) async {
    final response = await _send(
      '/api/voice/hear',
      _headers('audio/wav'),
      body: dictationWave(pcm),
    );
    final value = _json(response);
    if (value['ok'] == true && value['text'] is String)
      return value['text'] as String;
    throw const FormatException('That recording could not be written down.');
  }

  Future<({String mimeType, Uint8List bytes})> speak(String text) async {
    final response = await _send('/api/voice/say', {
      ..._headers('application/json'),
      'accept': 'audio/wav',
    }, body: jsonEncode({'text': text}));
    final type = response.headers['content-type']?.split(';').first;
    if (response.statusCode != 200 ||
        type == null ||
        !type.startsWith('audio/')) {
      throw const FormatException('The voice did not answer.');
    }
    return (mimeType: type, bytes: response.bodyBytes);
  }

  void close() => _client.close();
}

class ChatSession extends ChangeNotifier {
  ChatSession(this.record, this.helper);

  final TyroflowRecord record;
  final HelperChat helper;
  bool ready = false;
  bool canDictate = false;
  bool canSpeak = false;
  bool busy = false;
  String? writingPageAbout;
  bool get writingPage => writingPageAbout != null;
  bool _disposed = false;

  List<Event> messages(String about) => record.planEvents
      .where((event) => event['type'] == 'chat.msg' && event['about'] == about)
      .toList(growable: false);

  Future<void> checkConnection() async {
    try {
      final status = await helper.request('/api/health');
      ready = status['ok'] == true && status['locked'] != true;
    } on Exception {
      ready = false;
    }
    if (_disposed) return;
    canDictate = false;
    canSpeak = false;
    notifyListeners();
    if (!ready) return;
    try {
      final voice = await helper.request('/api/voice');
      canDictate = voice['ok'] == true && voice['hear'] == true;
      canSpeak = voice['ok'] == true && voice['say'] == true;
    } on Exception {
      canDictate = false;
    }
    if (!_disposed) notifyListeners();
  }

  Future<String?> send(
    String draft, {
    required String about,
    required String context,
    bool writePage = false,
  }) async {
    final message = draft.trim();
    if (_disposed || busy || message.isEmpty) return null;
    final plan = record.current;
    final thread = messages(about)
        .where((entry) => entry['who'] == 'you' || entry['who'] == 'ai')
        .toList();
    final history = thread
        .skip(thread.length > 8 ? thread.length - 8 : 0)
        .map(
          (entry) => {
            'role': entry['who'] == 'you' ? 'user' : 'assistant',
            'content': entry['text'],
          },
        )
        .toList(growable: false);
    busy = true;
    writingPageAbout = writePage ? about : null;
    record.log('chat.msg', {'who': 'you', 'about': about, 'text': message});
    notifyListeners();
    try {
      final reply = await helper.request('/api/chat', {
        'message': message,
        'context': context,
        'history': history,
        'plan': plan,
        'returning': true,
        'connections': false,
      });
      if (_disposed) return null;
      if (reply['ok'] == true && reply['text'] is String) {
        final text = _readReply(reply['text'] as String, plan);
        record.log('chat.msg', {
          'plan': plan,
          'about': about,
          'who': 'ai',
          'text': text,
          if (reply['by'] is String) 'by': reply['by'],
        });
        return text;
      } else {
        final detail = reply['error'];
        _problem(
          plan,
          about,
          detail is String ? detail : 'The helper did not answer.',
        );
      }
    } on Exception {
      if (!_disposed) _problem(plan, about, 'The helper did not answer.');
    } finally {
      busy = false;
      writingPageAbout = null;
      if (!_disposed) notifyListeners();
    }
    return null;
  }

  void _problem(String plan, String about, String problem) {
    record.log('chat.msg', {
      'plan': plan,
      'about': about,
      'who': 'problem',
      'text': 'That did not go through. $problem',
    });
  }

  String _readReply(String reply, String plan) {
    final paper = RegExp(
      r'^PAPER (rules|spec|clarify|design|checklist|tasks|analysis):[ \t]*\n([\s\S]*?)\nEND PAPER[ \t]*$',
      multiLine: true,
    );
    final text = reply.replaceAllMapped(paper, (match) {
      final document = match[2]!.trim();
      if (document.isNotEmpty) {
        record.log('paper.set', {
          'plan': plan,
          'name': match[1],
          'text': document,
        });
      }
      return '';
    });
    final mark = text.lastIndexOf('CHART:');
    if (mark < 0) return text.trim();
    final block = text
        .substring(mark + 6)
        .replaceFirst(RegExp(r'^\s*```(?:json)?\s*'), '')
        .trimLeft();
    final end = _jsonEnd(block);
    if (end == null) return text.trim();
    final Object? value;
    try {
      value = jsonDecode(block.substring(0, end));
    } on FormatException {
      return text.trim();
    }
    for (final op in value is List ? value : [value]) {
      if (op is Event) _applyChart(op, plan);
    }
    final suffix = block
        .substring(end)
        .replaceFirst(RegExp(r'^\s*```\s*'), '')
        .trim();
    return [
      text.substring(0, mark).trim(),
      suffix,
    ].where((part) => part.isNotEmpty).join('\n\n');
  }

  static int? _jsonEnd(String text) {
    if (!text.startsWith('[') && !text.startsWith('{')) return null;
    var depth = 0;
    var quoted = false;
    for (var i = 0; i < text.length; i++) {
      final char = text[i];
      if (quoted) {
        if (char == r'\') {
          i++;
        } else if (char == '"') {
          quoted = false;
        }
      } else if (char == '"') {
        quoted = true;
      } else if (char == '[' || char == '{') {
        depth++;
      } else if (char == ']' || char == '}') {
        depth--;
        if (depth == 0) return i + 1;
      }
    }
    return null;
  }

  void _applyChart(Event op, String plan) {
    final id = op['id'];
    switch (op['op']) {
      case 'add_box' when id is String && op['name'] is String:
        record.log('chart.op', {
          'plan': plan,
          'op': {
            'op': 'add_box',
            'id': id,
            'name': op['name'],
            if (op['after'] is String) 'after': op['after'],
            if (op['short'] is String) 'short': op['short'],
          },
        });
      case 'add_line' when op['from'] is String && op['to'] is String:
        record.log('chart.op', {
          'plan': plan,
          'op': {
            'op': 'add_line',
            if (id is String) 'id': id,
            'from': op['from'],
            'to': op['to'],
            if (op['label'] is String) 'label': op['label'],
            if (op['role'] is String) 'role': op['role'],
          },
        });
      case 'remove_box' || 'remove_line' when id is String:
        record.log('chart.op', {
          'plan': plan,
          'op': {'op': op['op'], 'id': id},
        });
      case 'rename' when id is String && op['name'] is String:
        record.log('box.edit', {
          'plan': plan,
          'box': id,
          'fields': {'name': op['name']},
        });
      case 'explain' when id is String:
        record.log('box.edit', {
          'plan': plan,
          'box': id,
          'fields': {
            for (final key in [
              'about',
              'how',
              'watch',
              'proof',
              'short',
              'detail',
            ])
              if (op[key] is String) key: op[key],
          },
        });
    }
  }

  @override
  void dispose() {
    _disposed = true;
    helper.close();
    super.dispose();
  }
}
