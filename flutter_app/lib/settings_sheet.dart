import 'package:flutter/material.dart';

import 'look.dart';

class SettingsSection {
  const SettingsSection(this.id, this.title, this.content);

  final String id;
  final String title;
  final Widget content;
}

class SettingsSheet extends StatefulWidget {
  const SettingsSheet({required this.sections, super.key});

  final List<SettingsSection> sections;

  @override
  State<SettingsSheet> createState() => _SettingsSheetState();
}

class _SettingsSheetState extends State<SettingsSheet> {
  final anchors = <String, GlobalKey>{};

  void _showSection(String id) {
    final target = anchors[id]?.currentContext;
    if (target != null) {
      Scrollable.ensureVisible(
        target,
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : const Duration(milliseconds: 180),
      );
    }
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, available) {
      final window = available.biggest;
      final phone = window.width < 700;
      final theme = Theme.of(context);
      final colors = theme.colorScheme;
      final [navigation, content] = [
        SingleChildScrollView(
          scrollDirection: phone ? Axis.horizontal : Axis.vertical,
          padding: EdgeInsets.symmetric(
            horizontal: 10,
            vertical: phone ? 8 : 12,
          ),
          child: Flex(
            direction: phone ? Axis.horizontal : Axis.vertical,
            crossAxisAlignment: phone
                ? CrossAxisAlignment.center
                : CrossAxisAlignment.stretch,
            children: [
              for (final item in widget.sections)
                TextButton(
                  key: ValueKey('toc-${item.id}'),
                  onPressed: () => _showSection(item.id),
                  style: TextButton.styleFrom(
                    alignment: Alignment.centerLeft,
                    foregroundColor: colors.onSurfaceVariant,
                    minimumSize: const Size(0, 38),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                  ),
                  child: Text(item.title),
                ),
            ],
          ),
        ),
        SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(
            phone ? 14 : 20,
            phone ? 0 : 6,
            phone ? 14 : 20,
            phone ? 24 : 28,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final item in widget.sections)
                Column(
                  key: anchors.putIfAbsent(item.id, GlobalKey.new),
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(top: 18, bottom: 8),
                      child: Text(
                        item.title,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 15,
                        ),
                      ),
                    ),
                    DecoratedBox(
                      decoration: BoxDecoration(
                        border: Border.all(color: colors.outline),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 6,
                        ),
                        child: item.content,
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ),
      ];
      return Dialog(
        key: const ValueKey('settings'),
        insetPadding: phone ? EdgeInsets.zero : const EdgeInsets.all(16),
        constraints: phone
            ? BoxConstraints.loose(window)
            : const BoxConstraints(maxWidth: 860, maxHeight: 720),
        shape: RoundedRectangleBorder(
          side: BorderSide(color: colors.outline),
          borderRadius: BorderRadius.circular(phone ? 0 : 20),
        ),
        backgroundColor: colorsOf(context)['bg'],
        clipBehavior: Clip.antiAlias,
        child: SizedBox(
          width: phone ? window.width : 860,
          height: phone ? window.height : 720,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 8, 10, 8),
                child: Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Settings',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    IconButton(
                      key: const ValueKey('settings-close'),
                      tooltip: 'Close settings',
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close, size: 18),
                    ),
                  ],
                ),
              ),
              Divider(height: 1, color: colors.outline),
              Expanded(
                child: phone
                    ? Column(
                        children: [
                          navigation,
                          Divider(height: 1, color: colors.outline),
                          Expanded(child: content),
                        ],
                      )
                    : Row(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          SizedBox(width: 190, child: navigation),
                          VerticalDivider(width: 1, color: colors.outline),
                          Expanded(child: content),
                        ],
                      ),
              ),
            ],
          ),
        ),
      );
    },
  );
}
