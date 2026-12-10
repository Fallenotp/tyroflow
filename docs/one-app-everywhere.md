# One Tyroflow app everywhere

**Flutter can give Tyroflow one app codebase. The trial found no tool that can turn the current React app into that app.** A local script can carry over many controls and their wording. The work that makes them behave like Tyroflow still needs to be built.

## What the tools did

The trial used the Tyroflow source at `141674d`. The search started with source repositories and package registries. It excluded tools that needed a paid or unknown service to receive source code.

| Tool | Licence read from source or package | Result |
| --- | --- | --- |
| NTRN, GitHub Flutter converter 0.7.0 | Root licence GPLv3. Package metadata says Apache-2.0. | Excluded by the licence rule. The code analyses component trees, hooks, CSS, and dependencies. Its Flutter generator handles simple JSX. [Source and licence](https://github.com/AmeyKuradeAK/ntrn/tree/a399b498e86352b863dd2fd74a46262ce8623c18) |
| `ntrn` 4.1.8 on npm | The package metadata says MIT. The packaged licence text says Apache-2.0. | This release targets React Native, and its code includes AI service integrations. It cannot answer the Flutter question. [npm package](https://www.npmjs.com/package/ntrn/v/4.1.8) |
| Flutter TSX 0.3.3 | MIT | Local, and the closest direct TypeScript trial. Its intended input uses Flutter widget names in JSX. Given Tyroflow's React source, it wrote three Dart files that Dart could not parse. [Source and licence](https://github.com/archan937/flutter-tsx) |
| Motarjim | MIT | Local HTML/CSS compiler with a Flutter emitter. It can start from a captured page. Its emitter creates empty dropdowns, disabled checkboxes, and buttons with empty action callbacks. The page snapshot has no React state or event handlers to port. [Source and licence](https://github.com/abdelrzz9/motarjim) |

Flutter TSX processed Settings, Chat, and Plan in that order. Settings is a JSX subtree inside `ChatPanel`. The trial wrapped that unchanged subtree in an exported function for the tool. Chat and Plan came from the original files. Dart's formatter failed on all three outputs. It reported an invalid named argument in Settings, HTML and JavaScript left in Chat, and JavaScript operators such as `===` in Plan. The output also still references React's `localStorage`, `document`, and helper state.

| Screen | What a conversion has to preserve | What the Flutter TSX output could show |
| --- | --- | --- |
| Settings | Section links, model and font choices, conditional fields, switches, stored values, and actions like starting the tour. | No screen. The generated file failed to parse. |
| Chat | Wait and reply, composing, scoped chat and rename, attaching files, microphone, and helper connection states. | No screen. The generated file failed to parse. |
| Plan | Full and short view, generated markdown, document tabs, edit and discard, copy, save, and ask about a selection. | No screen. The generated file failed to parse. |

Flutter TSX's supported repair is to express each widget in its Flutter dialect, then reconnect its state in Flutter. Changing a tag or operator at a time would leave all of the browser calls and event handlers. The direct conversion gave no screen to use for click-for-click parity. The Motarjim CLI also compiled static outlines derived from those three screens. Full HTML produced an invalid class declaration inside each widget body. The HTML fragment form from its examples repaired the Dart syntax and returned an empty container for each screen. Adding a column layout to the inputs did not recover the controls. Compiling the Settings markup captured from the running React app produced the same invalid Dart.

## What ran

The original React build served the test page, and its unchanged Node helper answered a fake AI chat turn. WebKit opened Settings and captured the real screen. The local report shows the Settings picture beside the compiler error. The right-hand panel is an error receipt. Browser timeouts prevented the Chat and Plan captures. Since neither converter rendered the three screens, the interaction comparison could not run.

The raw Flutter TSX project failed in both macOS and web builds because its Dart was invalid. The separate Flutter preview resolved its packages. Its macOS release and debug builds timed out. Its default and JavaScript-only web builds also timed out. The iOS simulator configuration completed. Xcode's simulator build and the simulator's runtime query timed out. Full control parity, gesture parity, and on-device performance remain unmeasured.

## What a script can carry over

The local fallback reads TypeScript's syntax tree. It takes control labels, IDs, plain options, field types, notes, and slider bounds from the React files. It expands known static lists such as the Settings sections and the plan document tabs. Its Flutter preview uses standard widgets for switches, text fields, menus, sliders, and buttons. Its supplied callbacks cover a few preview actions, such as toggling a switch, changing the theme, and showing the short sample plan. Actions such as Send, microphone, export, and file picking need a working backend or a platform API.

| Trial scope | Mechanical output | Untranslated declarations within the scope |
| --- | ---: | ---: |
| Settings | 64 control definitions | 1 |
| Chat | 13 control definitions | 5 |
| Plan | 16 control definitions | 1 |

Across all top-level React TSX files, the script reached **68 of 196 control declaration sites, about 35%**. The denominator counts intrinsic buttons, inputs, text areas, selects, disclosures, and the shared `Toggle` at their source locations. It counts a loop once. The table above expands known static loops into individual definitions. These measures count mechanical UI output. They give no percentage for application behavior, the chart engine, data replay, tests, or the work needed for release. The generation test reran the script byte for byte and changed a React label to verify that the Dart output followed the source.

## The chart is a separate piece

| Editor | Licence read | What the package supplies |
| --- | --- | --- |
| `vyuh_node_flow` 0.32.0 | MIT | The trial choice. Nodes built with Flutter widgets, drag, pan and zoom, viewport control, and labels on connections. It exposes methods for repositioning cards. [Package source](https://pub.dev/packages/vyuh_node_flow/versions/0.32.0) |
| `node_flow` 0.2.2, called NodeFlow | MIT | Draggable nodes on an infinite canvas, pan and zoom, and an editor with no dependencies beyond Flutter. The trial found no stock connection label equivalent to Vyuh's `ConnectionLabel`. [NodeFlow source and licence](https://github.com/btwld/nodeflow) |
| `diagram_editor` 2.0.0 | MIT | Editable nodes and links, including pan, zoom, and joint control. A useful option if link-joint editing matters more than the built-in connection labels. [Diagram Editor source](https://github.com/Arokip/flutter_diagram_editor) |
| `fl_nodes_v2` 1.5.0 | MIT | Flutter widgets inside nodes, pan and zoom, ports, and editable connections. The app supplies the node rendering and can integrate its own layout. [FL Nodes v2 source](https://github.com/ConnectingTheDots-DCWK/fl_nodes_v2) |
| `interactive_graphs` 0.2.2 | Apache-2.0 | Labelled edges, node drag, and hierarchical and force-directed layout. Its layout features are worth comparing if automatic arranging becomes the deciding requirement. [Interactive Graphs source](https://github.com/mikeb2k/flutter_interactive_graphs_package) |

The Vyuh trial uses the six cards from Tyroflow's shipped sample plan. The input uses the same newline-delimited JSON events as the saved record. The Dart check replayed six cards, six labelled lines including the retry, and a saved card move. It rejects record operations outside the tested slice. The trial's Tidy button uses a fixed two-row arrangement for the sample. The first widget run found that some card text overflowed. The prototype now gives cards more room and keeps each label to one line. The rerun stalled while loading the test, leaving drag, zoom, and Tidy without a passing widget check. Tyroflow's full replay still needs plan scoping, inherited copies, rewind, undo and redo, edits, and record synchronization. A full Tidy also needs layout for branched plans, failing paths, and narrow screens. [Saved record and replay](../app/src/record.ts), [chart operations and Tidy](../app/src/editor.tsx).

- **Build-up.** Reuse the operation order. Port revealing each step, writing its name, drawing each new line, and finishing the reveal on a tap. Test interruption and reduced motion. [React build-up](../app/src/buildup.ts)
- **Tidy spring.** Use the Flutter editor's card-position API. Give all cards one animation timeline, recalculate lines during the motion, and save one final move event. The sample only proves the inputs for this work.
- **Stick figure.** Reuse the routine timings and poses as data. Dart drawing needs its own Flutter text measurements for word ledges, handling for text reflow and scrolling, clipping, reduced motion, and an immediate exit when a reply starts. The later companion is separate work. A node editor supplies none of the chat text geometry.

## How a phone reaches the AI

The phone app talks to the Node helper on a computer. The computer stays awake and runs the helper and its configured AI. The phone pairs with a reachable HTTPS address on the same trusted network or a private network, then sends the existing `x-tyroflow-code` passcode header. The helper already accepts requests for `/api/chat` and the saved record at `/api/log`. The app needs pairing, safe passcode storage, connection-loss feedback, and record sync. A web build needs a same-origin route to the helper or an explicitly designed cross-origin path. [Helper routes and access](../app/helper/server.mjs), [existing browser client](../app/src/claude-runtime.ts).

## Work before release

Flutter supports building the targets below from shared Dart code. Each target still needs its own packaged build and platform checks. [Flutter platform support](https://docs.flutter.dev/reference/supported-platforms), [release guides](https://docs.flutter.dev/deployment).

| Target | Work left |
| --- | --- |
| Windows | Build on Windows with Visual Studio's C++ toolchain. Package the app and test helper start and discovery, keyboard shortcuts, file dialogs, audio and per-user storage. Test the supported processor architectures. |
| Linux | Build with the Linux desktop toolchain. Choose packages for the supported distributions and test GTK file dialogs, X11 and Wayland input, clipboard, audio, and helper launch. |
| macOS | Test the desktop runner, resizing, keyboard shortcuts, drag, file access, audio, and the helper. For distribution, decide the signing, notarization and sandbox path and test it on a clean machine. |
| Android phone and tablet | Build the Android app bundle. Test phone and tablet layouts, touch and pinch, the software keyboard, Android file pickers, microphone permission, and reaching the paired helper over the network. |
| iPhone | Test the iOS runner in a simulator and then a supported physical iPhone before release. Check the narrow layout, safe areas, keyboard, local network permissions, documents, and microphone. Distribution needs Apple's signing and release setup. |
| iPad | Use the same iOS build with iPad support. Check portrait, landscape and multitasking widths, plus Apple Pencil, trackpad, keyboard, pinch, and file export on the tablet. |
| Web trial | Compare with the React baseline in a real browser. Check bootstrap resources, browser clipboard and downloads, keyboard controls, touch, and same-origin helper access. |

The proof needed for a release decision is a repackaged build that can reopen an existing plan, edit a chart and save it, and complete a chat turn on each target. The script and the chart sample explain which pieces can be reused to get there.
