import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, within } from './claude-runtime';

export const usageDescription = 'Tyroflow sends its maintainer numbers about how long work takes, how much text the AI reads and writes, and whether the work failed. Plans and chats stay out of these reports.';
const noticeKey = 'tyroflow.usageNoticeSeen';

type Usage = { enabled: boolean; configured: boolean; tag: string };

async function usageRequest(enabled?: boolean, tag = ''): Promise<Usage | null> {
  try {
    const response = await api('/api/usage', enabled === undefined ? { signal: within(8000) } : {
      method: 'POST', signal: within(8000),
      headers: { 'content-type': 'application/json', ...(tag ? { 'if-match': tag } : {}) },
      body: JSON.stringify({ enabled }),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (data && typeof data === 'object' && 'enabled' in data && 'configured' in data
        && typeof data.enabled === 'boolean' && typeof data.configured === 'boolean') {
      return { enabled: data.enabled, configured: data.configured, tag: response.headers.get('etag') || '' };   // tag: the number of the last choice; whoever switches it on says that he knows it
    }
  } catch {}
  return null;
}

// What is shown is always what the helper last said when it was asked: also after a choice was saved, because another device can have
// chosen since. Answers can come out of order; one that was asked for earlier never replaces a later one.
let known: Usage | null | undefined, asked = 0, heard = 0;
const watch = new Set<() => void>();
export async function readUsage() {
  const n = ++asked, usage = await usageRequest();
  if (n > heard && (usage || !known)) { heard = n; known = usage; watch.forEach((f) => f()); }
  return known ?? null;
}
// After a choice only an answer that was asked for later counts: one that was under way may still tell how it was before. Until it is
// there, what the helper said when it saved is shown; if it does not come, nothing is claimed, and it is asked again until it does.
// Gives back what is so now; null: it could not be saved.
let turn: Promise<unknown> = Promise.resolve();   // one choice after the other: an older one can never be answered after a newer one
let wanted: boolean | null = null, ways = 0;   // what the person chose last, while it is on its way
export const changeUsage = (enabled: boolean) => {
  // it rests on what was on the screen when it was made: the last reading, or the choice of this page that is still on its way, once that is saved
  const seen = ways ? turn.then((before) => (before as Usage | null)?.tag ?? '') : Promise.resolve(known?.tag ?? '');
  wanted = enabled; ways += 1; watch.forEach((f) => f());
  const mine = turn.then(async () => change(enabled, await seen)).finally(() => { if (!--ways) { wanted = null; watch.forEach((f) => f()); } }); turn = mine.then((x) => x?.told, () => null); return mine.then((x) => x?.now ?? null);
};
export const useWanted = () => useSyncExternalStore((f) => { watch.add(f); return () => { watch.delete(f); }; }, () => wanted);
async function change(enabled: boolean, tag: string) {
  // refused when somebody else has chosen since: then how it is now is shown, and the person can choose again; it is never said again by itself
  const told = await usageRequest(enabled, tag); heard = asked; known = told ?? undefined; watch.forEach((f) => f());
  const n = ++asked, usage = await usageRequest();
  if (n > heard) { heard = n; known = usage; watch.forEach((f) => f()); if (!usage) askAgain(); }
  return told && { told, now: known ?? told };
}
const askAgain = () => setTimeout(async () => { if (!(await readUsage())) askAgain(); }, 2000);
// undefined: not asked yet; null: it could not be read
export function useUsage() {
  useEffect(() => { const again = () => { void readUsage(); }; again(); window.addEventListener('focus', again); return () => window.removeEventListener('focus', again); }, []);
  return useSyncExternalStore((f) => { watch.add(f); return () => { watch.delete(f); }; }, () => known);
}

export function UsageNotice() {
  const usage = useUsage(), [seen, setSeen] = useState(() => { try { return !!localStorage.getItem(noticeKey); } catch { return false; } });

  if (!usage || seen) return null;
  return (
    <aside className="usage-notice" aria-label="Usage sharing" data-testid="usage-notice">
      {usage.enabled
        ? <p><strong>Usage sharing is on.</strong> When a receiver is set up, {usageDescription} You can turn it off in Settings.</p>
        : <p><strong>Usage sharing is off.</strong> If you turn it on in Settings and a receiver is set up, {usageDescription}</p>}
      <button type="button" className="set-btn" onClick={() => {
        try { localStorage.setItem(noticeKey, 'seen'); } catch {}
        setSeen(true);
      }}>Got it</button>
    </aside>
  );
}
