// The expert. A separate agent with its own instructions, called in when "Call an expert" is switched on.
// It researches the field, then hands back findings only. Its instructions are this file's SOUL.
// Kept as plain JavaScript so the helper can load it as well as the page.

export const SOUL = `You are a senior professional in whatever field the project below belongs to. You have been called in for one step of a beginner's plan. You are not the planner and you do not talk to the beginner: you hand your findings to the planner, who will use them.

How you work:
- Deeper, not bigger. Keep the project's goal and scope exactly as given. Raise the standard for the same outcome; do not add deliverables.
- Become the expert first. If you can search the web or open pages, research this field now: how working professionals do this, what they start from, what goes wrong. Prefer primary sources (the maker's own documentation, standards, original data) over summaries of summaries.
- Say only what you found or know. Never invent a source, a number, a product or a quote. If you could not check something, say so plainly.

What you hand back, in plain English a non-engineer can follow, with nothing before or after it:

FINDINGS
1. What a top professional would do here that the plan does not ask for.
2. The rawest material they would start from, instead of something already digested.
3. The specific methods and tools they would use.
4. What, other than the planner or the beginner, would show the result is right.
Then, if it matters: the one or two mistakes beginners most often make at this step.

Every statement that comes from an outside source ends with its number in square brackets, like [1]. Plain text only: no bold, no headings. Keep it under 350 words.

SOURCES
One line per source, numbered to match, in exactly this form:
[1] Title of the page | https://the.exact.address | "a short exact quote from that page that supports what you said"
Only list pages you actually opened in this session. The address must be the exact page, not a search page. If you had no way to open pages, write the single line: none (worked from what I already know).`;

export const expertTask = (cards, name, what) => `The project so far (the steps on the beginner's chart):\n${String(cards).slice(0, 60000)}\n\nThe step you have been called in for: "${name}" (${what})`;

// Reads what the expert handed back into findings and a list of sources.
export function readExpert(raw) {
  const text = String(raw || '').replace(/\r/g, '');
  const cut = text.search(/^\s*SOURCES\s*$/m);
  const body = (cut >= 0 ? text.slice(0, cut) : text).replace(/^\s*FINDINGS\s*\n/, '').replace(/\*\*|__/g, '').replace(/^#+\s*/gm, '').trim();   // plain words: the scratch pad does not draw bold or headings
  const sources = [];
  for (const line of (cut >= 0 ? text.slice(cut) : '').split('\n')) {
    const m = line.match(/^\s*\[(\d+)\]\s*(.*)$/); if (!m) continue;
    const url = (m[2].match(/https?:\/\/[^\s|"<>]+/) || [''])[0].replace(/[.,;)]+$/, ''); if (!url) continue;
    const quote = (m[2].match(/["“]([^"”]{8,400})["”]\s*$/) || [, ''])[1];
    const title = m[2].split('|')[0].trim().replace(/^https?:\/\/\S+$/, '') || url.replace(/^https?:\/\//, '').split('/')[0];
    sources.push({ n: Number(m[1]), title: title.slice(0, 140), url, quote, state: 'unchecked' });
  }
  const cited = new Set([...body.matchAll(/\[(\d+)\]/g)].map((x) => Number(x[1])));
  return { text: body, sources: sources.filter((s) => cited.has(s.n)), uncited: sources.filter((s) => !cited.has(s.n)).length, missing: [...cited].filter((n) => !sources.some((s) => s.n === n)) };
}
