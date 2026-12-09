// Tyroflow's own check on a chart file, run every time the chart is saved. Plain code, no AI, no outside tool.
// It answers one question: does this file hold a chart that can be opened and drawn again without guessing?
const KINDS = ['frontend', 'backend', 'database', 'cloud', 'security', 'messagebus', 'external'];
const ICONS = ['calendar', 'clock', 'person', 'briefcase', 'flag', 'moon', 'frontend', 'backend', 'database', 'cloud', 'security', 'messagebus', 'external', 'start', 'active', 'waiting', 'decision', 'success', 'failure', 'stop', 'neutral', 'none'];
const ROLES = ['main', 'branch', 'async', 'return', 'error'];
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const list = (v) => (Array.isArray(v) ? v : null);

// Returns '' when the chart is sound, or one plain sentence naming the first thing wrong.
export function checkChart(doc) {
  if (!doc || typeof doc !== 'object') return 'The file does not hold a chart.';
  const lanes = list(doc.lanes), nodes = list(doc.nodes), edges = list(doc.edges);
  if (!lanes || !nodes || !edges) return 'The file is missing its areas, its steps or its lines.';
  if (!text(doc.meta?.title)) return 'The chart has no title.';
  const laneIds = new Set();
  for (const l of lanes) {
    if (!text(l?.id) || !text(l?.label)) return 'An area has no name.';
    if (laneIds.has(l.id)) return `Two areas share one id ("${l.id}").`;
    laneIds.add(l.id);
  }
  const ids = new Set(), spots = new Set();
  for (const n of nodes) {
    if (!text(n?.id)) return 'A step has no id.';
    if (ids.has(n.id)) return `Two steps share one id ("${n.id}").`;
    ids.add(n.id);
    if (!text(n.label)) return `The step "${n.id}" has no name.`;
    if (n.label.length > 22) return `The name of the step "${n.label}" is too long for its box.`;
    if (n.sublabel != null && String(n.sublabel).length > 26) return `The second line of the step "${n.label}" is too long for its box.`;
    if (!laneIds.has(n.lane)) return `The step "${n.label}" sits in an area that is not in the file.`;
    if (!Number.isInteger(n.col) || n.col < 0 || n.col > 5) return `The step "${n.label}" has no proper place across its area.`;
    if (spots.has(`${n.lane}|${n.col}`)) return `Two steps sit on the same spot in one area ("${n.label}" is one of them).`;
    spots.add(`${n.lane}|${n.col}`);
    if (!KINDS.includes(n.type)) return `The step "${n.label}" has a kind Tyroflow does not know ("${n.type}").`;
    if (!ICONS.includes(n.icon)) return `The step "${n.label}" has a mark Tyroflow does not know ("${n.icon}").`;
  }
  const lineIds = new Set();
  for (const e of edges) {
    if (!text(e?.id)) return 'A line has no id.';
    if (lineIds.has(e.id)) return `Two lines share one id ("${e.id}").`;
    lineIds.add(e.id);
    if (!ids.has(e.from) || !ids.has(e.to)) return `The line "${e.id}" joins a step that is not in the file.`;
    if (!text(e.label)) return `The line "${e.id}" has no words on it.`;
    if (e.label.length > 24) return `The words on the line "${e.id}" are too long.`;
    if (!ROLES.includes(e.role)) return `The line "${e.id}" has a role Tyroflow does not know ("${e.role}").`;
  }
  for (const l of lanes) if (!nodes.some((n) => n.lane === l.id)) return `The area "${l.label}" has no steps in it.`;
  return '';
}
