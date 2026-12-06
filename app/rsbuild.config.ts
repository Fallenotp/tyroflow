/**
 * Copyright (c) 2025 Bytedance Ltd. and/or its affiliates
 * SPDX-License-Identifier: MIT
 */

import { pluginReact } from '@rsbuild/plugin-react';
import { defineConfig } from '@rsbuild/core';

export default defineConfig({
  plugins: [pluginReact()],
  source: {
    entry: {
      index: './src/app.tsx',
    },
  },
  // react-resizable-panels checks for an optional React 19 feature; don't fail the build over it on React 18
  tools: { rspack: { module: { parser: { javascript: { exportsPresence: false } } } } },
  // relative file paths, so the same build works from the Mac helper and as a hosted page inside Claude
  output: { assetPrefix: './', dataUriLimit: { font: 200000 } },
  html: {
    title: 'Tyroflow',
    meta: { viewport: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover', 'theme-color': '#000000', 'apple-mobile-web-app-capable': 'yes', 'mobile-web-app-capable': 'yes', 'apple-mobile-web-app-status-bar-style': 'black-translucent', 'apple-mobile-web-app-title': 'Tyroflow' },
    tags: [
      { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' } },
      { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './apple-touch-icon.png' } },
    ],
  },
});
