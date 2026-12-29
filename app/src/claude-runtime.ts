// When the app is opened inside Claude (as a hosted page or installed as a desktop app), Claude offers it extras:
// asking Claude, a store that follows the person across devices, a voice, dictation, and installing as an app.
// Outside Claude every one of these is simply absent and the app falls back.
const made: Record<string, Promise<any>> = {};
export const cap = (name: string): Promise<any> =>
  (made[name] ??= (window as any).claude?.use ? (window as any).claude.use(name).catch(() => null) : Promise.resolve(null));

// Gives a call up after a while. (AbortSignal.timeout does the same, but older browsers do not have it.)
export const within = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

// Calls to the helper on the person's own computer. Devices other than that computer send the passcode it shows.
export const signIn = (code: string) => fetch('/api/passcode/login', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }),
});
const saveKey = (kind: string, key: string, address?: string) => fetch('/api/credentials', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, key, address }),
});

export function localPreferences(name: string) {
  try {
    const { key, ...preferences } = JSON.parse(localStorage.getItem(name) || '{}');
    return preferences;
  } catch { return {}; }
}

let migrated: Promise<unknown> | undefined;
const migrate = () => (migrated ??= (async () => {
  try {
    const code = localStorage.getItem('tyroflow.code');
    if (code) {
      localStorage.removeItem('tyroflow.code');
      await signIn(code);
    }
  } catch {}
  for (const name of ['tyroflow.other', 'tyroflow.pdf']) {
    try {
      const { key, ...preferences } = JSON.parse(localStorage.getItem(name) || '{}');
      if (typeof key !== 'string') continue;
      if (key && (name === 'tyroflow.pdf' || preferences.baseUrl)) {
        const reply = await saveKey(name === 'tyroflow.other' ? 'provider' : preferences.via || 'datalab', key, preferences.baseUrl);
        if (!reply.ok) continue;
      }
      localStorage.setItem(name, JSON.stringify(preferences));
    } catch {}
  }
})());

export const api = async (path: string, opts: RequestInit = {}) => { await migrate(); return fetch(path, opts); };
export const storeKey = async (kind: string, key: string, address?: string) => { await migrate(); return (await saveKey(kind, key, address)).ok; };

// Hand a file to the person: inside Claude through its own save sheet, elsewhere as an ordinary download.
export const saveFile = async (filename: string, data: Blob | string): Promise<'saved' | 'declined' | 'failed'> => {
  const d = await cap('downloads');
  if (d) { try { await d.save({ filename, data }); return 'saved'; } catch (e: any) { return e?.code === 'declined' ? 'declined' : 'failed'; } }
  try {
    const blob = typeof data === 'string' ? new Blob([data], { type: 'text/plain' }) : data;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    return 'saved';
  } catch { return 'failed'; }
};
