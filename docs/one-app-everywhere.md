# One Tyroflow app everywhere

**Flutter can build Tyroflow for all six requested platforms from one Dart codebase. This trial found no acceptable tool that converts the current React app into that app. A local script moved 62 of 197 visible control declarations, but not their behavior.**

## What the trial proved

The source was the React app at `141674d`. I extracted Settings, Chat, and Plan in that order, then built a small Flutter app from the generated controls and a separate chart sample.

- The script generated 40 Settings controls, 11 Chat controls, and 11 Plan controls: 62 of 197 JSX control declarations in the source TSX files (31.5%). This is a count of declaration sites, not screens, functionality, or lines of code.
- The controls accepted basic taps or text entry in Flutter widget tests. Their callbacks are placeholders, dropdowns have no real choices, and text does not connect to Tyroflow state or storage. This is not feature or visual parity.
- Flutter analysis and the focused widget tests passed. The Flutter web build completed and the debug web app returned HTTP 200 on port 4441.
- Xcode aborted before compiling the macOS or iOS projects. The iPhone simulator could not run: `simctl` could not connect to CoreSimulatorService, and the selected Xcode installation had no `Simulator.app` or simulator runtime directory. I did not change Xcode settings, sign an app, or install on a real device.
- I could not capture the requested side-by-side pictures. The computer-use host had no browser surface; Playwright Chromium stopped with `SIGTRAP`, and WebKit stopped with `Abort trap: 6`. The screenshot folder is empty, so there is no visual-parity claim.

The fallback script and trial app are local in `flutter-trial/` and are not part of this commit. The source controls are in [Settings](../app/src/side-panels.tsx), [Chat](../app/src/side-panels.tsx), and [Plan](../app/src/plan-panel.tsx). The script's coverage counts and the test receipts are in the local trial folder.

## Converter findings

I read each candidate's own documentation, source, and licence before using or rejecting it. I ran only local tools; no service received Tyroflow source code.

| Candidate | Licence and what it does | Result for Tyroflow |
| --- | --- | --- |
| [NTRN](https://github.com/AmeyKuradeAK/ntrn/tree/a399b498e86352b863dd2fd74a46262ce8623c18) | The GitHub converter README describes a local Next.js/React to Flutter CLI with basic JSX conversion. Its checked-in `LICENSE` is GPL-3.0, while package metadata says Apache-2.0. | Rejected before execution because the checked-in licence is outside the allowed set and the two licence records disagree. A separate npm package called `ntrn` 4.1.8 targets React Native and has different metadata; it is not the GitHub converter lead. |
| [Flutter TSX](https://github.com/archan937/flutter-tsx/tree/dc4c7c517830e0ac8ac06bc38e05155e2918c06f) | MIT. It lets developers author Flutter-style widgets in a TypeScript/JSX dialect and transpile them to Dart. | It is a local tool, but Tyroflow's React DOM source is outside that dialect. Settings output retained an invalid `data-testid` argument; Chat retained JSX and browser APIs; Plan retained JavaScript operators and `localStorage`. Dart rejected all three outputs. |
| [Motarjim](https://github.com/abdelrzz9/motarjim/tree/b6440f703aeecc8df352c9fb0c247fc789df6160) | MIT. Its documentation and source describe an HTML/CSS-to-Flutter compiler. | It does not translate React state or event handlers. The previous report describes a Motarjim run, but its output and logs were absent from this checker's checkout, so I could not independently verify those detailed results. |
| [C2F](https://github.com/drawcall/c2f) | MIT. A CSS-to-Flutter style conversion tool. | It does not convert React components, state, or browser behavior. |
| [React Native to Flutter](https://github.com/GeekyAnts/react-native-to-flutter) | MIT. It maps React Native components and properties to Flutter. | Its input is React Native, not Tyroflow's web React DOM. |

The sources I found either require Flutter-specific JSX, convert only HTML/CSS or CSS, target React Native, or fail the licence rule. None converted these screens into runnable Tyroflow screens. That is the result of this scoped search, not a claim that no converter could ever exist.

## The mechanical script

The local generator reads the named React TSX subtrees and emits Flutter widgets for buttons, text fields, switches, selects, summaries, and their visible labels. It covers 40 Settings, 11 Chat, and 11 Plan control sites. The count compares those 62 emitted widget declarations with 197 matching declarations across the source `.tsx` files.

It does not translate CSS/layout, React state, event logic, conditional rendering, browser APIs, helper requests, persistence, or the rest of Tyroflow. The generated widget callbacks are empty. The dropdowns contain an empty placeholder item. The trial tests show only that the widgets accept an interaction; they do not show that a Tyroflow action works. A complete migration still needs Flutter screens and behavior designed against the current app.

## The chart sample

I chose [Vyuh Node Flow](https://pub.dev/packages/vyuh_node_flow) for the small editor proof. Its package is MIT-licensed; its docs and source provide draggable nodes, labelled connections, pan, zoom, fit-to-view, and JSON serialization. The other lead, [NodeFlow](https://pub.dev/packages/node_flow), is also MIT and provides an endless pan/zoom canvas and draggable nodes, but the tested package did not supply the edge-label treatment or tidy layout used in the sample. I also inspected `diagram_editor`, `fl_nodes_v2`, and `interactive_graphs`; Vyuh gave the closest ready-made editor for this piece.

The Flutter sample reads a copy of Tyroflow's saved chart JSON and one `chart.op` move event in the same append-only event shape. It renders six steps and six labelled connections. The widget test exercised dragging a step, zooming in and out, Fit, and Tidy; after dragging, it found a movement event. The fixture test confirms the copied source JSON has the same SHA-256 as the app's source chart.

The sample's Tidy button places these six nodes on a simple grid with a 600 ms ease-out animation. It is not the product's spring layout, and the sample does not save changes back to Tyroflow's record. Tyroflow's current chart also has branch and failure routes, node and line editing, selection, touch gestures, and append-only edits. A full port needs those rules, persistence/replay and undo behavior, responsive card sizing, accessibility, and visual testing.

The current React build-up staggers new steps, traces line paths, observes inserted chart elements, respects reduced-motion preference, and lets a tap skip the animation ([source](../app/src/buildup.ts)). Flutter would need equivalent insertion events, edge drawing, timing, skip behavior, and reduced-motion handling. The existing tidy operation animates node positions with a spring-like curve and stores one final move operation ([source](../app/src/editor.tsx#L363), [record shape](../app/src/record.ts#L7)). The trial uses none of that spring physics. The current chart maps its `person` icon to a user icon; I found no dedicated stick-figure animation in the source ([icon mapping](../app/src/box.tsx#L17)). A Flutter version of one would need its own drawing and animation code.

## How a phone reaches the AI

The Node helper stays on the computer. A phone app would send requests to that computer at a reachable HTTPS address and include Tyroflow's existing `x-tyroflow-code` passcode header. The helper exposes chat and record endpoints ([server](../app/helper/server.mjs), [browser client](../app/src/claude-runtime.ts)). The phone still needs pairing, secure passcode storage, local-network permission handling, reconnect/error states, and record synchronization. The helper must remain running on the computer; it does not move into the phone app.

## Work left for each target

Flutter supports shared Dart code across the targets below, but it still produces separate platform builds with separate packaging and platform checks. [Flutter platform support](https://docs.flutter.dev/reference/supported-platforms), [deployment guides](https://docs.flutter.dev/deployment).

| Target | Work left before release |
| --- | --- |
| Windows | Build and test on Windows with the Visual Studio C++ toolchain. Package and test window behavior, file dialogs, keyboard shortcuts, audio, storage, helper discovery, and updates. |
| Linux | Build with the Linux desktop toolchain. Choose supported distributions and test GTK file dialogs, X11 and Wayland input, clipboard, audio, packaging, and helper discovery. |
| macOS | Resolve the Xcode build failure, then test the desktop runner, resize behavior, keyboard and pointer input, file access, audio, and helper connection. Decide and test signing, notarization, and sandboxing before distribution. |
| Android phones and tablets | Build with the Android toolchain. Test narrow and tablet layouts, touch and pinch, keyboard, document picker, microphone permission, network pairing, and release packaging. |
| iPhone | Restore a working Xcode simulator environment and test the iOS runner, then test supported physical devices before release. Check safe areas, keyboard, documents, microphone, local-network permission, and signing. |
| iPad | Test the iOS build at portrait, landscape, and multitasking widths. Check Pencil, keyboard, trackpad, pinch, file export, and signing. |

The web run is a preview check, not one of the six requested platforms. It still needs visual comparison with React, keyboard and touch checks in a real browser, downloads/clipboard checks, and a designed path to the computer helper.
