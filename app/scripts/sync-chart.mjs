// Plain code, no AI: asks Archify's own layout engine where every box and line goes,
// then hands the app one file: the chart data + the positions.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const ARCHIFY = process.env.ARCHIFY_BIN || '/home/claude/refs/archify/archify/bin/archify.mjs';
const input = process.argv[2] || 'data/plan.workflow.json';
const doc = JSON.parse(readFileSync(input, 'utf8'));
let layout;
try {
  layout = JSON.parse(execFileSync('node', [ARCHIFY, 'validate', doc.diagram_type, input, '--layout-json'], { encoding: 'utf8' }));
} catch (e) {
  layout = JSON.parse(e.stdout || '{}');
}
if (!layout.ok) { console.error('Archify rejected the chart:', JSON.stringify(layout.diagnostics?.[0] ?? layout, null, 1)); process.exit(1); }
mkdirSync('src/generated', { recursive: true });
writeFileSync('src/generated/chart.json', JSON.stringify({ doc, layout }, null, 1));
console.log(`chart synced: ${doc.nodes.length} boxes, ${doc.edges.length} lines`);
