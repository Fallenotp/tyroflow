# Tyroflow for Flutter

The Flutter app shares a codebase across desktop, mobile, and web. Start a local web build with `flutter pub get` and `flutter build web --no-web-resources-cdn` from this directory.

The app uses the labels, palette, and sample chart from the React source. To refresh them, install the React development dependencies in `app/`, then run `node flutter_app/tool/generate.mjs` from the repository root.

Run `flutter analyze` and the Flutter tests for the screen you are changing. The desktop and mobile runners live beside `lib/`.
