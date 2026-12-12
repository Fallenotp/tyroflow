#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const app = path.resolve(process.argv[2] || path.join(root, 'app'));
const src = path.join(app, 'src');
const out = path.join(root, 'flutter_app', 'lib', 'generated');
const assets = path.join(root, 'flutter_app', 'assets');
const require = createRequire(path.join(app, 'package.json'));
const ts = require('typescript');

const controlTags = new Set(['button', 'input', 'textarea', 'select', 'Toggle', 'summary']);
const readAttr = (opening, name) => {
  const attr = opening.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name);
  if (!attr?.initializer) return '';
  const init = attr.initializer;
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression)) return init.expression.text;
  if (ts.isJsxExpression(init) && init.expression && ts.isTemplateExpression(init.expression)) {
    return init.expression.head.text + '[dynamic]';
  }
  return '';
};
const tagOf = (opening) => opening.tagName.getText();
const openingOf = (node) => ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
const isControl = (node) => {
  const opening = openingOf(node);
  return opening && controlTags.has(tagOf(opening));
};
const jsxChildren = (node) => ts.isJsxElement(node) ? node.children : [];
const staticStrings = (node, out = []) => {
  if (ts.isJsxText(node)) {
    const value = node.text.replace(/\s+/g, ' ').trim();
    if (value) out.push(value);
  } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    const value = node.text.trim();
    if (value) out.push(value);
  } else if (ts.isJsxElement(node)) {
    for (const child of node.children) {
      if (isControl(child)) continue;
      staticStrings(child, out);
    }
  } else if (ts.isJsxExpression(node) && node.expression) {
    const walk = (child) => {
      if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child)) {
        const value = child.text.trim();
        if (value) out.push(value);
      }
      ts.forEachChild(child, walk);
    };
    walk(node.expression);
  }
  return out;
};
const parentLabel = (node) => {
  for (let p = node.parent; p; p = p.parent) {
    if (!ts.isJsxElement(p) || tagOf(p.openingElement) !== 'label') continue;
    const spans = [];
    const walk = (child) => {
      if (isControl(child)) return;
      if (ts.isJsxElement(child) && tagOf(child.openingElement) === 'span') spans.push(...staticStrings(child));
      else if (ts.isJsxElement(child)) child.children.forEach(walk);
    };
    p.children.forEach(walk);
    if (spans.length) return spans.join(' ');
  }
  return '';
};
const collectControls = (node, into = [], excludeSettings = false) => {
  const opening = openingOf(node);
  if (excludeSettings && opening && readAttr(opening, 'data-testid') === 'settings') return into;
  if (isControl(node)) {
    const tag = tagOf(opening);
    let id = readAttr(opening, 'data-testid') || readAttr(opening, 'testid') || '';
    const attrLabel = readAttr(opening, 'aria-label') || readAttr(opening, 'name') || readAttr(opening, 'title');
    const text = staticStrings(node).join(' / ');
    const type = readAttr(opening, 'type');
    let kind = tag === 'Toggle' || (tag === 'input' && type === 'checkbox') ? 'switch' :
      tag === 'select' ? 'select' : tag === 'textarea' ? 'text' :
      tag === 'input' && type !== 'file' ? 'text' : tag === 'input' ? 'file' :
      tag === 'summary' ? 'summary' : 'button';
    const label = parentLabel(node) || attrLabel || text || (tag === 'input' && type === 'file' ? 'Choose a file' : id || 'Control');
    if (id && into.some((control) => control.id === id)) id = `${id}-source-${into.length + 1}`;
    const placeholder = readAttr(opening, 'placeholder');
    into.push({ id: id || `${tag}-source-${into.length + 1}`, tag, kind, label, placeholder, type });
  }
  if (ts.isJsxElement(node)) node.children.forEach((child) => collectControls(child, into, excludeSettings));
  else if (ts.isJsxSelfClosingElement(node)) return into;
  else ts.forEachChild(node, (child) => { collectControls(child, into, excludeSettings); });
  return into;
};
const parse = (filename) => {
  const text = fs.readFileSync(filename, 'utf8');
  return ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
};
const findTestId = (node, id) => {
  let found = null;
  const visit = (child) => {
    if (found) return;
    const opening = openingOf(child);
    if (opening && readAttr(opening, 'data-testid') === id) found = child;
    else ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
};
const findFunction = (source, name) => source.statements.find((s) => ts.isFunctionDeclaration(s) && s.name?.text === name);
const screenSpecs = [
  { screen: 'settings', file: 'side-panels.tsx', target: 'settings' },
  { screen: 'chat', file: 'side-panels.tsx', target: 'chat' },
  { screen: 'plan', file: 'plan-panel.tsx', target: 'PlanPanel', fn: true },
  { screen: 'shell', file: 'shell.tsx', target: 'Shell', fn: true },
  { screen: 'plans', file: 'shell.tsx', target: 'Plans', fn: true },
  { screen: 'scratch', file: 'side-panels.tsx', target: 'ScratchPad', fn: true },
  { screen: 'chart', file: 'editor.tsx', target: null },
  { screen: 'details', file: 'details-panel.tsx', target: 'DetailsPanel', fn: true },
];
const dartString = (text) => JSON.stringify(text).replace(/\$/g, '\\$');
const emitted = new Map();
const screenCounts = {};

for (const spec of screenSpecs) {
  const source = parse(path.join(src, spec.file));
  const target = !spec.target ? source : spec.fn ? findFunction(source, spec.target) : findTestId(source, spec.target);
  if (!target) throw new Error(`Could not find source screen ${spec.target}`);
  const controls = collectControls(target, [], spec.screen === 'chat');
  screenCounts[spec.screen] = controls.length;
  for (const { id, label, placeholder } of controls) {
    if (id.includes('[dynamic]') || /-source-\d+$/.test(id)) continue;
    if (emitted.has(id)) throw new Error(`Duplicate source control ID: ${id}`);
    emitted.set(id, [label, placeholder]);
  }
}

const header = '// Generated by tool/generate.mjs from Tyroflow React source.\n';
const rows = [...emitted].sort(([a], [b]) => a.localeCompare(b)).map(
  ([id, [label, hint]]) => `  ${dartString(id)}: (${dartString(label)}, ${dartString(hint)}),`,
);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(assets, { recursive: true });
fs.writeFileSync(path.join(out, 'controls.dart'),
  `${header}const sourceControls = <String, (String, String)>{\n${rows.join('\n')}\n};\n`);

const palette = (theme) => {
  const values = new Map();
  for (const file of ['chart.css', 'friendly.css']) {
    const text = fs.readFileSync(path.join(src, file), 'utf8');
    const block = text.match(new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]+)\\}`));
    if (!block) throw new Error(`Missing ${theme} palette in ${file}`);
    for (const [, name, hex] of block[1].matchAll(/--([\w-]+):\s*#([\da-f]{3,6})(?=;|\s|$)/gi)) {
      values.set(name, hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex);
    }
  }
  return [...values].map(([name, hex]) => `  '${name}': Color(0xff${hex}),`).join('\n');
};
fs.writeFileSync(path.join(out, 'palette.dart'),
  `${header}import 'package:flutter/material.dart';\n\nconst lightColors = {\n${palette('light')}\n};\n\nconst darkColors = {\n${palette('dark')}\n};\n`);
const chartSource = fs.readFileSync(path.join(src, 'generated', 'chart.json'), 'utf8');
fs.writeFileSync(path.join(assets, 'chart.json'), chartSource);
const bridge = ts.transpileModule(fs.readFileSync(path.join(src, 'archify-bridge.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { toSurface } = await import('data:text/javascript;base64,' + Buffer.from(bridge).toString('base64'));
const sample = JSON.parse(chartSource);
const sampleSurface = JSON.stringify({
  across: toSurface(sample, false),
  down: toSurface(sample, true),
}, null, 2) + '\n';
const sampleLines = sampleSurface.split('\n').slice(0, -1)
  .map((line) => '  ' + dartString(line + '\n')).join('\n');
fs.writeFileSync(path.join(out, 'sample_surface.dart'),
  `${header}const sampleSurfaceJson =\n${sampleLines};\n`);

const planSpec = parse(path.join(src, 'planning.ts'));
const kit = planSpec.statements
  .filter(ts.isVariableStatement)
  .flatMap((statement) => [...statement.declarationList.declarations])
  .find((declaration) => declaration.name.getText() === 'KIT_PATH')?.initializer;
if (!kit || !ts.isArrayLiteralExpression(kit)) throw new Error('Could not find the source paper pages');
const pageRows = kit.elements.map((page) => {
  if (!ts.isObjectLiteralExpression(page)) throw new Error('Expected a paper page declaration');
  const fields = ['id', 'paper', 'file', 'tab', 'what'].map((name) => {
    const value = page.properties.find((entry) => ts.isPropertyAssignment(entry) && entry.name.getText() === name)?.initializer;
    if (!value || !ts.isStringLiteral(value)) throw new Error(`Missing paper field ${name}`);
    return `${name}: ${dartString(value.text)}`;
  });
  return `  (${fields.join(', ')}),`;
});
fs.writeFileSync(path.join(out, 'papers.dart'),
  `${header}const samplePlanTitle = ${dartString(sample.doc.meta.title)};\n` +
  `const sourcePaperPages = <({String id, String paper, String file, String tab, String what})>[\n${pageRows.join('\n')}\n];\n`);

const planSource = fs.readFileSync(path.join(src, 'plan-text.js'), 'utf8');
const { toSteps, toMarkdown } = await import('data:text/javascript;base64,' + Buffer.from(planSource).toString('base64'));
const laneIds = sample.doc.lanes.map((lane) => lane.id);
const order = new Map([...sample.doc.nodes]
  .sort((a, b) => laneIds.indexOf(a.lane) - laneIds.indexOf(b.lane) || a.col - b.col)
  .map((node, i) => [node.id, i]));
const surface = toSurface(sample, false);
const planSteps = toSteps({
  nodes: [...surface.nodes].sort((a, b) => order.get(a.id) - order.get(b.id)),
  edges: surface.edges,
});
const fixtures = path.join(root, 'flutter_app', 'test', 'fixtures');
fs.mkdirSync(fixtures, { recursive: true });
fs.writeFileSync(path.join(fixtures, 'sample-plan.json'), JSON.stringify({
  full: toMarkdown(sample.doc.meta.title, planSteps),
  short: toMarkdown(sample.doc.meta.title, planSteps, { simple: true }),
}, null, 2) + '\n');

let total = 0;
for (const name of fs.readdirSync(src).filter((file) => file.endsWith('.tsx'))) {
  const visit = (node) => {
    if (isControl(node)) total++;
    ts.forEachChild(node, visit);
  };
  visit(parse(path.join(src, name)));
}
process.stdout.write(JSON.stringify({ screenCounts, total, stableIds: emitted.size }, null, 2) + '\n');
