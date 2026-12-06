// Plain code, no AI: turns what is on the chart back into an Archify chart file, inside Archify's own size rules
// (six columns at most per band, its fixed list of box kinds and icons, no extra fields).
const KINDS = ['frontend', 'backend', 'database', 'cloud', 'security', 'messagebus', 'external'];
const ICONS = ['calendar', 'clock', 'person', 'briefcase', 'flag', 'moon', 'frontend', 'backend', 'database', 'cloud', 'security', 'messagebus', 'external', 'start', 'active', 'waiting', 'decision', 'success', 'failure', 'stop', 'neutral', 'none'];
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
const cut = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
// groups numbers that are close together: [0, 10, 300] -> ranks 0, 0, 1
const ranks = (vals, gap) => {
  const sorted = [...new Set(vals)].sort((a, b) => a - b); const rank = new Map(); let r = -1, last = -Infinity;
  for (const v of sorted) { if (v - last > gap) r++; rank.set(v, r); last = v; }
  return rank;
};

export function toArchify(title, surface, contracts = {}) {
  const nodes = surface.nodes || [], edges = surface.edges || [];
  const xr = ranks(nodes.map((n) => n.meta.position.x), 120), yr = ranks(nodes.map((n) => n.meta.position.y), 90);
  const lanes = [], laneId = new Map(), used = new Set();
  const lane = (label) => { if (!laneId.has(label)) { const id = slug(label) + (lanes.some((l) => l.id === slug(label)) ? `_${lanes.length}` : ''); laneId.set(label, id); lanes.push({ id, label }); } return laneId.get(label); };
  const ids = new Map(nodes.map((n) => [n.id, slug(n.id)]));
  const out = [...nodes].sort((a, b) => yr.get(a.meta.position.y) - yr.get(b.meta.position.y) || a.meta.position.x - b.meta.position.x).map((n) => {
    const d = n.data || {};
    const base = d.lane || `Row ${yr.get(n.meta.position.y) + 1}`;
    let col = xr.get(n.meta.position.x), part = 1;
    // more than six across, or two boxes in one spot: carry on in a "continued" band
    for (;;) {
      const name = part === 1 ? base : `${base} (continued ${part})`;
      const c = col - (part - 1) * 6;
      if (c >= 0 && c <= 5 && !used.has(`${name}|${c}`)) { used.add(`${name}|${c}`); col = c; var laneName = name; break; }
      if (c > 5 || c < 0) part++; else col++;
      if (part > 50) { laneName = `${base} (more)`; col = 0; break; }
    }
    const node = { id: ids.get(n.id), lane: lane(laneName), col, type: KINDS.includes(d.kind) ? d.kind : 'backend', label: cut(d.label || 'Step', 22), icon: d.shape === 'decision' ? 'decision' : ICONS.includes(d.icon) ? d.icon : 'none' };
    if (d.sublabel) node.sublabel = cut(d.sublabel, 26);
    const about = [d.explanation, d.madeBy === 'human' ? '(Added by hand; not worked out yet.)' : ''].filter(Boolean).join(' ');
    if (about) node.explanation = about;
    return node;
  });
  const seen = new Set();
  const outEdges = edges.filter((e) => ids.has(e.sourceNodeID) && ids.has(e.targetNodeID)).map((e, i) => {
    let id = slug(e.data?.id || `${e.sourceNodeID}_to_${e.targetNodeID}`); while (seen.has(id)) id += `_${i}`; seen.add(id);
    return { id, from: ids.get(e.sourceNodeID), to: ids.get(e.targetNodeID), label: cut(e.data?.label || 'next', 24), role: ['main', 'branch', 'async', 'return', 'error'].includes(e.data?.role) ? e.data.role : 'main' };
  });
  return { schema_version: 2, diagram_type: 'workflow', meta: { title: cut(title || 'Plan', 80), output: 'plan.html', locale: 'en' }, lanes, nodes: out, edges: outEdges };
}
