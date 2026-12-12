import { papersOf, planningOf, topOf, withEdits, type State } from './record';

export function reviewMaterial(rec: State, surface: Parameters<typeof withEdits>[0]) {
  const { nodes, edges } = withEdits(surface, rec.edits, rec.words);
  const title = rec.plans.find((item) => item.id === topOf(rec))?.name || 'Plan';
  const cards = nodes.map(({ id, data = {} }: any) => ({
    id, name: data.label, summary: data.sublabel, about: data.explanation, how: data.how,
    details: data.detail, watch: data.watch, proof: data.proof, owner: data.owner, status: data.status,
    stage: data.lane, kind: data.kind, shape: data.shape,
    ...(rec.checks[id]?.length ? { checks: rec.checks[id].map(({ text, done }) => ({ text, done })) } : {}),
    ...(rec.pins[id]?.length ? { tools: rec.pins[id] } : {}),
  }));
  const handoffs = edges.map((edge: any) => ({
    from: edge.sourceNodeID, to: edge.targetNodeID, passes: edge.data?.label, role: edge.data?.role,
    ...rec.contracts[edge.data?.id],
  }));
  const papers = papersOf(rec);
  const written = Object.keys(papers).sort().map((name) => `## ${name}\n${papers[name]}`);
  const accepted = Object.values(planningOf(rec).findings || {}).filter((finding) => finding.choice === 'accept');
  const steps = [title, 'Steps', ...cards.map(({ id, name, summary }: any) => JSON.stringify({ id, name, summary }))].join('\n');
  const full = [
    [title, 'Steps', ...cards.map((card: unknown) => JSON.stringify(card))].join('\n'),
    handoffs.length && ['Handoffs', ...handoffs.map((handoff: unknown) => JSON.stringify(handoff))].join('\n'),
    ...written,
    accepted.length && ['Accepted review findings', ...accepted.map(({ kind, step, text }) => JSON.stringify({ kind, step, text }))].join('\n'),
  ].filter(Boolean).join('\n\n');
  return { full, steps };
}
