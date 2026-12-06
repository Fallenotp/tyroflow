// When the app is opened inside Claude (as a hosted page or installed as a desktop app), Claude offers it extras:
// asking Claude, a store that follows the person across devices, a voice, dictation, and installing as an app.
// Outside Claude every one of these is simply absent and the app falls back.
const made: Record<string, Promise<any>> = {};
export const cap = (name: string): Promise<any> =>
  (made[name] ??= (window as any).claude?.use ? (window as any).claude.use(name).catch(() => null) : Promise.resolve(null));

// Calls to the helper on the person's own computer. Devices other than that computer send the passcode it shows.
export const getCode = () => { try { return localStorage.getItem('tyroflow.code') || ''; } catch { return ''; } };
export const setCode = (v: string) => { try { localStorage.setItem('tyroflow.code', v); } catch {} };
export const api = (path: string, opts: RequestInit = {}) =>
  fetch(path, { ...opts, headers: { ...(opts.headers || {}), 'x-tyroflow-code': getCode() } });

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
