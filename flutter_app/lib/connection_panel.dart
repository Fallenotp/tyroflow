import 'package:flutter/material.dart';

import 'helper_origin.dart';

class ConnectionPanel extends StatefulWidget {
  const ConnectionPanel({this.address, required this.connect, super.key});

  final Uri? address;
  final Future<String?> Function(Uri address, String passcode) connect;

  @override
  State<ConnectionPanel> createState() => _ConnectionPanelState();
}

class _ConnectionPanelState extends State<ConnectionPanel> {
  late final address = TextEditingController(text: widget.address?.toString());
  final passcode = TextEditingController();
  bool connecting = false;
  String? notice;

  @override
  void dispose() {
    address.dispose();
    passcode.dispose();
    super.dispose();
  }

  Future<void> _connect() async {
    if (connecting) return;
    final origin = helperOriginOf(address.text);
    if (origin == null) {
      setState(
        () => notice = 'Enter the secure address shown on your computer.',
      );
      return;
    }
    setState(() {
      connecting = true;
      notice = null;
    });
    String? failure;
    try {
      failure = await widget.connect(origin, passcode.text.trim());
    } on Exception {
      failure = 'Your computer did not answer.';
    }
    if (!mounted) return;
    if (failure == null) passcode.clear();
    setState(() {
      connecting = false;
      notice = failure ?? 'Connected to your computer.';
    });
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Text(
        'Connect to the computer that runs Tyroflow to share your plans between devices.',
      ),
      const SizedBox(height: 12),
      TextField(
        key: const ValueKey('helper-address'),
        controller: address,
        enabled: !connecting,
        keyboardType: TextInputType.url,
        decoration: const InputDecoration(
          labelText: 'Address for your computer',
        ),
      ),
      const SizedBox(height: 8),
      TextField(
        key: const ValueKey('helper-passcode'),
        controller: passcode,
        enabled: !connecting,
        obscureText: true,
        enableSuggestions: false,
        autocorrect: false,
        onSubmitted: (_) => _connect(),
        decoration: const InputDecoration(labelText: 'Passcode'),
      ),
      const SizedBox(height: 8),
      FilledButton(
        key: const ValueKey('helper-connect'),
        onPressed: connecting ? null : _connect,
        child: Text(connecting ? 'Connecting…' : 'Connect and share plans'),
      ),
      if (notice case final String message)
        Semantics(
          liveRegion: true,
          child: Text(message, key: const ValueKey('connection-status')),
        ),
    ],
  );
}
