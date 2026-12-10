import { useEffect, useState } from 'react';
import { api } from './claude-runtime';

export const usageDescription = 'Tyroflow sends its maintainer numbers about how long work takes, how much text the AI reads and writes, and whether the work failed. Plans and chats stay out of these reports.';
const noticeKey = 'tyroflow.usageNoticeSeen';

type Usage = { enabled: boolean; configured: boolean };

async function usageRequest(enabled?: boolean): Promise<Usage | null> {
  try {
    const response = await api('/api/usage', enabled === undefined ? {} : {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (data && typeof data === 'object' && 'enabled' in data && 'configured' in data
        && typeof data.enabled === 'boolean' && typeof data.configured === 'boolean') {
      return { enabled: data.enabled, configured: data.configured };
    }
  } catch {}
  return null;
}

export const readUsage = () => usageRequest();
export const changeUsage = (enabled: boolean) => usageRequest(enabled);

export function UsageNotice() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let live = true;
    try { if (localStorage.getItem(noticeKey)) return; } catch {}
    void readUsage().then((usage) => { if (live && usage) setVisible(true); });
    return () => { live = false; };
  }, []);

  if (!visible) return null;
  return (
    <aside className="usage-notice" aria-label="Usage sharing" data-testid="usage-notice">
      <p><strong>Usage sharing starts on.</strong> When a receiver is set up, {usageDescription}
        {' '}You can turn sharing off in Settings.</p>
      <button type="button" className="set-btn" onClick={() => {
        try { localStorage.setItem(noticeKey, 'seen'); } catch {}
        setVisible(false);
      }}>Got it</button>
    </aside>
  );
}
