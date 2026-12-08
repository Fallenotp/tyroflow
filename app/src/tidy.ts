// Tidy up: works out a clean place for every step, evenly spaced, following the lines.
// Steps that come first sit first; steps that branch from the same step sit side by side, centred on it.
// It only works out the places. The caller records them as one ordinary "move", so Undo puts everything back.
type N = { id: string; meta: { position: { x: number; y: number } } };
type E = { sourceNodeID: string; targetNodeID: string; data?: { role?: string } };
export const GAP = { across: 300, row: 170, down: 150 };

export function tidyPlaces(nodes: N[], edges: E[], narrow: boolean): { id: string; x: number; y: number }[] {
  if (!nodes.length) return [];
  const at = new Map(nodes.map((n) => [n.id, n.meta.position]));
  const along = (id: string) => (narrow ? at.get(id)!.y : at.get(id)!.x), side = (id: string) => (narrow ? at.get(id)!.x : at.get(id)!.y);
  const lines = edges.filter((e) => e.data?.role !== 'error' && at.has(e.sourceNodeID) && at.has(e.targetNodeID) && e.sourceNodeID !== e.targetNodeID);
  const outs = new Map<string, string[]>(), ins = new Map<string, string[]>();
  nodes.forEach((n) => { outs.set(n.id, []); ins.set(n.id, []); });
  // a line that loops back to an earlier step does not count for the order, or the order would never settle
  const seen = new Map<string, 1 | 2>();
  const byPlace = [...nodes].sort((a, b) => along(a.id) - along(b.id) || side(a.id) - side(b.id)).map((n) => n.id);
  const next = new Map<string, string[]>(byPlace.map((id) => [id, lines.filter((e) => e.sourceNodeID === id).map((e) => e.targetNodeID).sort((a, b) => along(a) - along(b))]));
  const hasIn = new Set(lines.map((e) => e.targetNodeID));
  const walk = (id: string) => { seen.set(id, 1); for (const t of next.get(id)!) { if (seen.get(t) === 1) continue; outs.get(id)!.push(t); ins.get(t)!.push(id); if (!seen.has(t)) walk(t); } seen.set(id, 2); };
  [...byPlace.filter((id) => !hasIn.has(id)), ...byPlace].forEach((id) => { if (!seen.has(id)) walk(id); });
  // how far along each step is: one further than the furthest step that leads to it
  const rank = new Map<string, number>(); const left = new Map(byPlace.map((id) => [id, ins.get(id)!.length])); const ready = byPlace.filter((id) => !left.get(id));
  while (ready.length) { const id = ready.shift()!; rank.set(id, Math.max(0, ...ins.get(id)!.map((p) => (rank.get(p) ?? 0) + 1))); for (const t of outs.get(id)!) { left.set(t, left.get(t)! - 1); if (!left.get(t)) ready.push(t); } }
  const loose = byPlace.filter((id) => !outs.get(id)!.length && !ins.get(id)!.length && nodes.length > 1 && lines.length > 0);
  const tied = byPlace.filter((id) => !loose.includes(id));
  const rows: string[][] = []; tied.forEach((id) => (rows[rank.get(id) ?? 0] ??= []).push(id));
  const slot = new Map<string, number>();
  rows.forEach((row) => {
    // side by side in the order of the steps they come from, then as they were
    const key = (id: string) => { const p = ins.get(id)!.filter((x) => slot.has(x)); return p.length ? p.reduce((s, x) => s + slot.get(x)!, 0) / p.length : null; };
    row.sort((a, b) => { const ka = key(a), kb = key(b); return (ka ?? 0) - (kb ?? 0) || side(a) - side(b); });
    row.forEach((id, i) => slot.set(id, i - (row.length - 1) / 2));
  });
  const out: { id: string; x: number; y: number }[] = [];
  if (narrow) {
    // one column on a narrow screen: top to bottom, nothing beside anything else
    let i = 0; rows.forEach((row) => row.forEach((id) => out.push({ id, x: 0, y: i++ * GAP.down })));
    loose.forEach((id) => out.push({ id, x: 0, y: i++ * GAP.down }));
  } else {
    const tall = Math.max(1, ...rows.map((r) => r.length));
    rows.forEach((row, r) => row.forEach((id) => out.push({ id, x: r * GAP.across, y: Math.round(slot.get(id)! * GAP.row) })));
    loose.forEach((id, i) => out.push({ id, x: i * GAP.across, y: Math.round(((tall - 1) / 2 + 1) * GAP.row) }));
  }
  return out;
}
