// Turns an Archify chart (data + Archify's own computed positions) into what the drawing surface needs.
// Archify stays the source of truth; the drawing surface only supplies drag, draw and connect.
import type { WorkflowJSON } from '@flowgram.ai/free-layout-editor';

const SCALE = 1.9; // Archify lays out in small drawing units; this is the on-screen size
// The sample plan's proof lines: what shows each step is really done.
const SAMPLE_PROOF: Record<string, string> = {
  idea: 'You can read the idea back in two or three sentences and it says what you meant.',
  questions: 'Every question has a written answer, and none of them is "not sure".',
  steps: 'Each step has a name, one job, and its own proof line.',
  build: 'The new part runs, and you can try it yourself and see it do its one job.',
  check: 'The test for the step was run for real, and its result is written down as pass or fail.',
  done: 'You can use the whole app from start to finish without it breaking.',
};
export const NARROW = 560; // below this width the chart becomes a single column

type Pt = [number, number];
const side = (a: Pt, b: Pt, at: 'from' | 'to') => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (Math.abs(dx) >= Math.abs(dy)) return at === 'from' ? (dx >= 0 ? 'right' : 'left') : dx >= 0 ? 'left' : 'right';
  return at === 'from' ? (dy >= 0 ? 'bottom' : 'top') : dy >= 0 ? 'top' : 'bottom';
};

export function toSurface(chart: { doc: any; layout: any }, narrow: boolean): WorkflowJSON {
  const { doc, layout } = chart;
  const pos = new Map<string, any>(layout.nodes.map((n: any) => [n.id, n]));
  const route = new Map<string, Pt[]>(layout.edges.map((e: any) => [e.id, e.points]));
  const laneOrder = new Map<string, number>(doc.lanes.map((l: any, i: number) => [l.id, i]));
  const laneLabel = new Map<string, string>(doc.lanes.map((l: any) => [l.id, l.label]));
  // reading order for the single-column view: lane by lane, left to right
  const ordered = [...doc.nodes].sort(
    (a: any, b: any) => (laneOrder.get(a.lane)! - laneOrder.get(b.lane)!) || a.col - b.col
  );
  const colIndex = new Map<string, number>(ordered.map((n: any, i: number) => [n.id, i]));

  const nodes = doc.nodes.map((n: any) => {
    const p = pos.get(n.id);
    const w = Math.round(p.width * SCALE);
    const position = narrow
      ? { x: 0, y: colIndex.get(n.id)! * 150 }
      : { x: Math.round((p.x + p.width / 2) * 1.62), y: Math.round(p.y * 1.7) }; // boxes keep their size; the gaps between them are tighter so the chart reads larger
    return {
      id: n.id,
      type: 'box',
      meta: { position },
      data: {
        label: n.label, sublabel: n.sublabel, kind: n.type, icon: n.icon, tag: n.tag,
        explanation: n.explanation, proof: n.proof ?? SAMPLE_PROOF[n.id], lane: laneLabel.get(n.lane), w, madeBy: 'ai',
      },
    };
  });

  const edges = doc.edges.map((e: any) => {
    const pts = route.get(e.id) ?? [];
    let from = 'right', to = 'left';
    if (narrow) {
      const down = colIndex.get(e.to)! > colIndex.get(e.from)!;
      from = down ? 'bottom' : 'right';
      to = down ? 'top' : 'right';
    } else if (pts.length >= 2) {
      from = side(pts[0], pts[1], 'from');
      to = side(pts[pts.length - 2], pts[pts.length - 1], 'to');
    }
    return {
      sourceNodeID: e.from, targetNodeID: e.to,
      sourcePortID: `out-${from}`, targetPortID: `in-${to}`,
      data: { id: e.id, label: e.label, role: e.role ?? 'main' },
    };
  });
  return { nodes, edges };
}
