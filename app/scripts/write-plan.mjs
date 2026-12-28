// Writes the plan file an agent reads (Markdown), straight from the chart data. No AI.
import { readFileSync, writeFileSync } from 'node:fs';
import { toSteps, toMarkdown } from '../src/plan-text.js';
// takes either the plain chart file or the app's own sample file (which wraps the chart together with its positions)
const raw = JSON.parse(readFileSync(process.argv[2] || 'data/plan.workflow.json', 'utf8'));
const doc = raw.doc || raw;
const lanes = doc.lanes.map((l) => l.id);
const laneLabel = Object.fromEntries(doc.lanes.map((l) => [l.id, l.label]));
const nodes = [...doc.nodes]
  .sort((a, b) => lanes.indexOf(a.lane) - lanes.indexOf(b.lane) || a.col - b.col)
  .map((n) => ({ id: n.id, data: { label: n.label, sublabel: n.sublabel, explanation: n.explanation, proof: n.proof, owner: n.owner, lane: laneLabel[n.lane], madeBy: 'ai' } }));
const edges = doc.edges.map((e) => ({ sourceNodeID: e.from, targetNodeID: e.to, data: { label: e.label, role: e.role ?? 'main' } }));
const out = process.argv[3] || 'data/plan.md';
writeFileSync(out, toMarkdown(doc.meta.title, toSteps({ nodes, edges })));
console.log('plan written:', out);
