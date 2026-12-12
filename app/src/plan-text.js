// Plain code, no AI: turns what is on the chart into a written, step-by-step plan.
// Used by the Plan panel (live) and by scripts/write-plan.mjs (the file an agent reads).
export function toSteps(surface) {
  const nodes = surface.nodes || [];
  const edges = surface.edges || [];
  const name = new Map(nodes.map((n) => [n.id, n.data?.label || 'Untitled']));
  return nodes.map((n, i) => {
    const into = edges.filter((e) => e.targetNodeID === n.id);
    const out = edges.filter((e) => e.sourceNodeID === n.id);
    const fail = (e) => e.data?.role === 'error';
    return {
      number: i + 1,
      uses: (surface.pins && surface.pins[n.id]) || [],
      id: n.id,
      name: n.data?.label || 'Untitled',
      summary: n.data?.sublabel || '',
      explanation: n.data?.explanation || '',
      proof: n.data?.proof || '',
      decision: n.data?.shape === 'decision',
      stage: n.data?.lane || '',
      human: n.data?.madeBy === 'human',
      status: n.data?.status || '',
      owner: n.data?.owner || '',
      days: n.data?.days || '',
      priority: n.data?.priority || '',
      start: n.data?.start || '',
      due: n.data?.due || '',
      checks: (surface.checks && surface.checks[n.id]) || [],
      receives: into.filter((e) => !fail(e)).map((e) => ({ what: e.data?.label || 'something', from: name.get(e.sourceNodeID) })),
      handsOn: out.filter((e) => !fail(e)).map((e) => ({ what: e.data?.label || 'something', to: name.get(e.targetNodeID), goal: e.data?.goal, grade: e.data?.grade, onFail: e.data?.onFail, more: (surface.fields || []).filter((f) => !f.off && !f.gone && !['goal', 'grade', 'onFail'].includes(f.id) && e.data?.[f.id]).map((f) => ({ label: f.label, value: e.data[f.id] })) })),
      ifItFails: out.filter(fail).map((e) => ({ what: e.data?.label || 'failed', backTo: name.get(e.targetNodeID) })),
      comesBackFrom: into.filter(fail).map((e) => ({ what: e.data?.label || 'failed', from: name.get(e.sourceNodeID) })),
    };
  });
}

const lower = (t) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const list = (xs) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
const endSentence = (text) => {
  const trimmed = text.trimEnd();
  return /[.!?]$/.test(trimmed) ? trimmed : trimmed + '.';
};

// The plan as one written document, laid out the way a plan is normally written:
// title, context, overview, one section per stage with its steps as short written paragraphs, then a checklist.
const WHY = 'Ask why up to five times before patching. Write the cause in one line, fix it, and rerun the check.';
const STATUS = { done: 'done', doing: 'in progress', todo: 'not started' };
export function toMarkdown(title, steps, opts = {}) {
  const simple = !!opts.simple;
  const real = steps.filter((s) => !s.human);
  const loose = steps.filter((s) => s.human);
  const stages = [];
  for (const s of real) {
    const name = s.stage || 'Steps';
    let st = stages.find((x) => x.name === name);
    if (!st) stages.push((st = { name, steps: [] }));
    st.steps.push(s);
  }
  const out = [`# ${title}`, ''];

  if (!simple && (real.length || opts.papers?.length)) {
    out.push('## Building this', '',
      'Follow the house rules. Work through the task list in order. Give each agent only what its current task needs: the task, its inputs, what to hand back, and its proof.',
      'Put long output in a log file and pass back its path. Read and update build-progress.md with what was checked, what is open, and what to do next.',
      `If a test, code check or must-fix from the second checker blocks the build: ${WHY}`,
      'Check the result against the plan. Add missing work to the task list and repeat until nothing is missing.', '');
    if (opts.papers?.length) out.push(`Use these documents where relevant: ${opts.papers.join(', ')}.`, '');
  }

  out.push('## Context', '');
  if (real.length === 0) out.push('Nothing has been planned yet.', '');
  else {
    const first = real[0].name, last = real[real.length - 1].name;
    out.push(
      `This plan has ${real.length} step${real.length === 1 ? '' : 's'}` +
        (stages.length > 1 ? ` in ${stages.length} stages: ${list(stages.map((x) => x.name))}.` : '.') +
        ` It starts with "${first}" and ends with "${last}".`,
      ''
    );
    const marked = real.filter((s) => s.status);
    if (marked.length) out.push(`So far ${real.filter((s) => s.status === 'done').length} of ${real.length} steps are done${real.some((s) => s.status === 'doing') ? ` and ${real.filter((s) => s.status === 'doing').length} in progress` : ''}.`, '');
  }

  if (real.length) {
    out.push('## Overview', '');
    real.forEach((s, i) => out.push(`${i + 1}. **${s.name}**${s.summary ? `: ${lower(s.summary)}` : ''}${s.status && s.status !== 'todo' ? ` (${STATUS[s.status] || s.status})` : ''}`));
    out.push('');
  }

  let n = 0;
  stages.forEach((st, si) => {
    out.push(`## ${stages.length > 1 ? `Stage ${si + 1}: ` : ''}${st.name}`, '');
    for (const s of st.steps) {
      n += 1;
      out.push(`### ${n}. ${s.name}`, '');
      if (s.explanation) out.push(s.explanation, '');
      if (s.proof) out.push(`**Proof it works:** ${s.proof} Do not call this step done until this has been checked for real.`, '');
      else if (!s.decision) out.push('**Proof it works:** not written yet.', '');
      if (s.status) out.push(`Status: ${STATUS[s.status] || s.status}.`, '');
      // who does it, how long, how important, when: one line, only when at least one is set
      const pm = [];
      if (s.owner) pm.push(`Who: ${s.owner}`);
      if (s.priority) pm.push(`Importance: ${s.priority}`);
      if (pm.length) out.push(`${pm.join('; ')}.`, '');
      if (s.checks.length) { out.push('To do in this step:', ''); s.checks.forEach((c) => out.push(`- [${c.done ? 'x' : ' '}] ${c.text}`)); out.push(''); }
      if (simple) continue;
      const lines = [];
      if (s.receives.length) lines.push(`It starts once it has ${list(s.receives.map((r) => `${r.what} from "${r.from}"`))}.`);
      if (s.handsOn.length) lines.push(`When it is finished, it passes ${list(s.handsOn.map((h) => `${h.what} to "${h.to}"`))}.`);
      if (s.ifItFails.length) lines.push(`If it does not pass, the work goes back to ${list(s.ifItFails.map((f) => `"${f.backTo}"`))} to be done again. For a build check: ${WHY}`);
      if (!s.handsOn.length && !s.ifItFails.length && s.receives.length) lines.push('This is the last step.');
      for (const h of s.handsOn) {
        if (h.goal) lines.push(endSentence(`The point of handing over ${h.what} is: ${h.goal}`));
        if (h.grade) lines.push(endSentence(`It only moves on to "${h.to}" when: ${h.grade}`));
        if (h.onFail) lines.push(`${endSentence(`If that fails: ${h.onFail}`)} For a build check: ${WHY}`);
        (h.more || []).forEach((m) => lines.push(endSentence(`${m.label}: ${m.value}`)));
      }
      if (lines.length) out.push(lines.join(' '), '');
      if (s.uses.length) out.push(`Uses: ${list(s.uses)}.`, '');
    }
  });

  if (loose.length) {
    out.push('## Ideas not worked out yet', '', 'These were added by hand and are not part of the plan until they are worked out.', '');
    loose.forEach((s) => out.push(`- ${s.name}${s.summary ? `: ${lower(s.summary)}` : ''}`));
    out.push('');
  }

  return out.join('\n');
}
