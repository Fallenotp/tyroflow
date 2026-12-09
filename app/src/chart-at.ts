// The chart as plain data, worked out from the list of changes without touching the drawing surface.
// It follows the same placing rules as the editor, so a small picture of any moment in History can be drawn.
import chart from './generated/chart.json';
import { toSurface } from './archify-bridge';

export type Mini = { nodes: { id: string; x: number; y: number; w: number; h: number; label: string; kind?: string }[]; lines: { from: string; to: string; role?: string }[] };

export function chartAt(ops: any[], fromSample: boolean, names: Record<string, { name?: string }> = {}): Mini {
  const base: any = fromSample ? toSurface(chart as any, false) : { nodes: [], edges: [] };
  const nodes: any[] = base.nodes.map((n: any) => ({ id: n.id, x: n.meta.position.x, y: n.meta.position.y, w: n.data?.w || 175, h: 64, label: n.data?.label || '', kind: n.data?.kind }));
  let lines: any[] = base.edges.map((e: any) => ({ id: e.data?.id, from: e.sourceNodeID, to: e.targetNodeID, role: e.data?.role }));
  const waiting: any[] = [];   // lines that arrived before one of their steps (see the editor)
  const draw = (op: any) => { const id = op.id || `${op.from}_to_${op.to}`; if (op.from !== op.to && nodes.some((n) => n.id === op.from) && nodes.some((n) => n.id === op.to)) { if (!lines.some((l) => l.id === id)) lines.push({ id, from: op.from, to: op.to, role: op.fails ? 'error' : 'main' }); return true; } return false; };
  for (const op of ops) {
    if (op.op === 'add_box') {
      if (!op.id || nodes.some((n) => n.id === op.id)) continue;
      const after = op.after && nodes.find((n) => n.id === op.after);
      let pos = { x: nodes.length ? Math.min(...nodes.map((n) => n.x)) : 0, y: (nodes.length ? Math.max(...nodes.map((n) => n.y)) : -170) + 170 };
      if (after) { pos = { x: after.x + 300, y: after.y }; while (nodes.some((n) => Math.abs(n.x - pos.x) < 200 && Math.abs(n.y - pos.y) < 120)) pos = { x: pos.x, y: pos.y + 170 }; }
      nodes.push({ id: op.id, ...pos, w: 175, h: 64, label: op.name || 'New idea', kind: op.by === 'human' ? 'external' : 'backend' });
      for (let i = 0; i < waiting.length; ) { if (draw(waiting[i])) waiting.splice(i, 1); else i++; }
    } else if (op.op === 'add_line') {
      if (!draw(op) && op.from && op.to && op.from !== op.to) waiting.push(op);
    } else if (op.op === 'line_kind') { const l = lines.find((x) => x.id === op.id); if (l) l.role = op.role || 'main'; }
    else if (op.op === 'move') { if (!op.narrow) (op.moves || []).forEach((m: any) => { const n = nodes.find((x) => x.id === m.id); if (n) { n.x = m.x; n.y = m.y; } }); }
    else if (op.op === 'remove_box') { const i = nodes.findIndex((n) => n.id === op.id); if (i >= 0) { nodes.splice(i, 1); lines = lines.filter((l) => l.from !== op.id && l.to !== op.id); } }
    else if (op.op === 'remove_line') { lines = lines.filter((l) => l.id !== op.id); const i = waiting.findIndex((w) => (w.id || `${w.from}_to_${w.to}`) === op.id); if (i >= 0) waiting.splice(i, 1); }
  }
  nodes.forEach((n) => { const e = names[n.id]; if (e?.name) n.label = e.name; });
  return { nodes, lines };
}
// what is different between two moments, in words a person would use
export function changes(before: Mini, now: Mini) {
  const b = new Map(before.nodes.map((n) => [n.id, n])), a = new Map(now.nodes.map((n) => [n.id, n]));
  return {
    added: now.nodes.filter((n) => !b.has(n.id)).map((n) => n.label),
    removed: before.nodes.filter((n) => !a.has(n.id)).map((n) => n.label),
    renamed: now.nodes.filter((n) => b.has(n.id) && b.get(n.id)!.label !== n.label).map((n) => `${b.get(n.id)!.label} → ${n.label}`),
    moved: now.nodes.filter((n) => b.has(n.id) && (Math.abs(b.get(n.id)!.x - n.x) > 2 || Math.abs(b.get(n.id)!.y - n.y) > 2)).length,
    lines: now.lines.length - before.lines.length,
  };
}
