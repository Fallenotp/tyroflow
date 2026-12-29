// The chart as plain data, worked out from the list of changes without touching the drawing surface.
// It follows the same placing rules as the editor, so a small picture of any moment in History can be drawn.
import { makeRoom, near, sides, sidesAfter } from './room';
import { areaOf } from './kinds';
import chart from './generated/chart.json';
import { toSurface } from './archify-bridge';

export type Step = { id: string; x: number; y: number; w: number; h: number; label: string; kind?: string; lane?: string; op?: any };   // op: how it was added; without it, a step of the sample
export type Line = { id: string; from: string; to: string; role?: string; label?: string; ports: [string, string]; made?: boolean; drawn?: boolean };   // made: not of the sample; drawn: by hand in this layout, from side to side as the person chose
export type Mini = { nodes: Step[]; lines: Line[] };

// The chart, worked out from the list of changes alone: which steps, where, which lines, and on which sides. The editor paints this
// and the history draws it small, so the same changes look the same on every device, now and when they are opened again.
export function chartAt(ops: any[], fromSample: boolean, names: Record<string, { name?: string }> = {}, narrow = false): Mini {
  const base: any = fromSample ? toSurface(chart as any, narrow) : { nodes: [], edges: [] };
  const nodes: Step[] = base.nodes.map((n: any) => ({ id: n.id, x: n.meta.position.x, y: n.meta.position.y, w: n.data?.w || 175, h: 64, label: n.data?.label || '', kind: n.data?.kind, lane: n.data?.lane }));
  let lines: Line[] = base.edges.map((e: any) => ({ id: e.data?.id, from: e.sourceNodeID, to: e.targetNodeID, role: e.data?.role, label: e.data?.label, ports: [e.sourcePortID, e.targetPortID] }));
  // A line can arrive before one of the steps it joins (the AI sometimes lists them in that order). It waits, and is drawn once both are there.
  let waiting: any[] = [];
  const added = new Set<string>(), placed = new Set<string>(), node = (id: string) => nodes.find((n) => n.id === id), name = (op: any) => op.id || `${op.from}_to_${op.to}`;
  const draw = (op: any) => {
    const a = node(op.from), b = node(op.to), id = name(op); if (!a || !b) return false;
    const [from, to] = sides(a, b, narrow), own = !!(op.fromPort || op.toPort) && (op.narrow === undefined || op.narrow === narrow);   // drawn by hand: from side to side as the person chose, in that layout; older ones do not say in which, and count in both
    if (!lines.some((l) => l.id === id)) lines.push({ id, from: op.from, to: op.to, role: op.fails ? 'error' : 'main', label: op.words ?? 'next', ports: own ? [op.fromPort || from, op.toPort || to] : [from, to], made: true, drawn: own });
    return true;
  };
  const put = (m: any) => { const n = node(m.id); if (n) { n.x = m.x; n.y = m.y; } }, spots = new Map<string, any>(); let tidied = false;   // spots: where a person put a step last
  // One column: the sample's steps in their own places, and below them every other step, each after the ones that lead to it. Then what a
  // person put somewhere goes there. (The places in saved plans were chosen in this column: do not change how it is counted.)
  const column = () => {
    const sample = toSurface(chart as any, true) as any, own = new Map<string, any>(sample.nodes.map((n: any) => [n.id, n.meta.position])), rank = new Map(nodes.map((n) => [n.id, 0]));
    for (let pass = 0; pass < nodes.length; pass++) lines.forEach((l) => { if (l.role !== 'error') rank.set(l.to, Math.max(rank.get(l.to)!, Math.min(rank.get(l.from)! + 1, nodes.length))); });
    let slot = sample.nodes.length;
    [...nodes].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!).forEach((n) => Object.assign(n, own.get(n.id) ?? { x: 0, y: slot++ * 150 }));
    spots.forEach(put); makeRoom(nodes, [...spots.keys()], (id) => added.has(id) && !placed.has(id)).forEach(put);
    // red lines go around the right side, as the sample's own does, so none lies hidden under the line that goes on
    lines.forEach((l) => { if (!l.drawn && (l.made || tidied)) l.ports = l.role === 'error' ? ['out-right', 'in-right'] : sides(node(l.from)!, node(l.to)!, true); });
  };
  for (const op of ops) {
    if (op.op === 'add_box') {
      if (!op.id || node(op.id)) continue;
      const after = op.after && node(op.after);
      let pos = { x: nodes.length ? Math.min(...nodes.map((n) => n.x)) : 0, y: (nodes.length ? Math.max(...nodes.map((n) => n.y)) : -170) + 170 };
      if (after && !narrow) { pos = { x: after.x + 300, y: after.y }; while (nodes.some((n) => near(n, pos))) pos = { x: pos.x, y: pos.y + 170 }; }
      added.add(op.id); placed.delete(op.id); spots.delete(op.id);
      nodes.push({ id: op.id, ...pos, w: 175, h: 64, label: op.name || 'New idea', kind: op.by === 'human' ? 'external' : 'backend', lane: op.area !== undefined ? areaOf(op.area) || undefined : after ? after.lane : undefined, op });
      waiting = waiting.filter((w) => !draw(w));
    } else if (op.op === 'add_line') {
      if (op.from && op.to && op.from !== op.to && !draw(op) && !waiting.some((w) => name(w) === name(op))) waiting.push(op);
    } else if (op.op === 'line_kind') { const l = lines.find((x) => x.id === op.id); if (l) l.role = op.role || 'main'; }
    else if (op.op === 'move') {
      if (!!op.narrow !== narrow) continue;   // the wide chart and the single column each keep their own places
      const moved = (op.moves || []).map((m: any) => m.id);
      (op.moves || []).forEach((m: any) => { put(m); if (node(m.id)) spots.set(m.id, m); }); moved.forEach((id: string) => placed.add(id));
      if (op.tidy || op.faces) { tidied = true; lines.forEach((l) => { l.drawn = false; }); }   // a tidy-up chooses every side anew
      if (narrow) continue;
      makeRoom(nodes, moved, (id) => added.has(id) && !placed.has(id)).forEach(put);
      if (op.tidy || op.faces) lines.forEach((l) => { if (l.role !== 'error') l.ports = sidesAfter(op, node(l.from)!, node(l.to)!, narrow); });
    } else if (op.op === 'remove_box') {
      const i = nodes.findIndex((n) => n.id === op.id); if (i >= 0) nodes.splice(i, 1);
      const free = (l: { from: string; to: string }) => l.from !== op.id && l.to !== op.id; lines = lines.filter(free); waiting = waiting.filter(free);
    } else if (op.op === 'remove_line') { lines = lines.filter((l) => l.id !== op.id); waiting = waiting.filter((w) => name(w) !== op.id); }
  }
  if (narrow) column();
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
