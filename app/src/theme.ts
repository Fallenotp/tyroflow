// Dark or light. First visit follows the device; after that, the person's own choice sticks on this device.
import { useEffect, useState } from 'react';
export type Theme = 'dark' | 'light';
const KEY = 'flowchart.theme';
function initial(): Theme {
  try { const v = localStorage.getItem(KEY); if (v === 'dark' || v === 'light') return v; } catch {}
  try { if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light'; } catch {}
  return 'dark';
}
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(initial);
  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); }, [theme]);
  const toggle = () => setTheme((t) => { const n = t === 'dark' ? 'light' : 'dark'; try { localStorage.setItem(KEY, n); } catch {} return n; });
  return [theme, toggle];
}
