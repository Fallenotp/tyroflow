// How the app looks on this device: light, dark or following the device, and how the reading text is set
// (size, font, line spacing). Each choice is kept on the device it was made on.
import { useEffect, useState } from 'react';
export type Theme = 'dark' | 'light';
export type ThemeChoice = Theme | 'system';
const KEY = 'flowchart.theme', TEXT = 'tyroflow.text';
const device = (): Theme => { try { if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light'; } catch {} return 'dark'; };
export const themeChoice = (): ThemeChoice => { try { const v = localStorage.getItem(KEY); if (v === 'dark' || v === 'light') return v; } catch {} return 'system'; };
const resolved = (): Theme => { const c = themeChoice(); return c === 'system' ? device() : c; };
const subs = new Set<() => void>();
const apply = () => { document.documentElement.setAttribute('data-theme', resolved()); subs.forEach((f) => f()); };
export const setThemeChoice = (c: ThemeChoice) => { try { if (c === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, c); } catch {} apply(); };
try { window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (themeChoice() === 'system') apply(); }); } catch {}
export function useTheme(): [Theme, () => void] {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); apply(); return () => { subs.delete(f); }; }, []);
  return [resolved(), () => setThemeChoice(resolved() === 'dark' ? 'light' : 'dark')];
}
export function useThemeChoice(): ThemeChoice { const [, tick] = useState(0); useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); return themeChoice(); }

// Reading text: the chat, the step panel, the written plan and the scratch pad. The chart keeps its own zoom.
export type TextLook = { size: number; font: 'round' | 'system' | 'serif' | 'mono'; spacing: 'compact' | 'default' | 'relaxed' };
export const TEXT_DEFAULT: TextLook = { size: 1, font: 'round', spacing: 'default' };
export const FONTS: Record<TextLook['font'], { name: string; css: string }> = {
  round: { name: 'Rounded', css: '"Nunito Variable", ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif' },
  system: { name: 'System', css: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif' },
  serif: { name: 'Serif', css: 'ui-serif, "New York", Georgia, "Times New Roman", serif' },
  mono: { name: 'Typewriter', css: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
};
const LINE = { compact: 1.3, default: 1.5, relaxed: 1.75 };
export const textLook = (): TextLook => { try { const j = JSON.parse(localStorage.getItem(TEXT) || '{}'); return { size: Math.min(1.5, Math.max(0.8, Number(j.size) || 1)), font: j.font in FONTS ? j.font : 'round', spacing: j.spacing in LINE ? j.spacing : 'default' }; } catch { return TEXT_DEFAULT; } };
const applyText = () => { const t = textLook(), r = document.documentElement.style; r.setProperty('--read-zoom', String(t.size)); r.setProperty('--read-lh', String(LINE[t.spacing])); r.setProperty('--font', FONTS[t.font].css); subs.forEach((f) => f()); };
export const setTextLook = (t: Partial<TextLook> | null) => { try { if (!t) localStorage.removeItem(TEXT); else localStorage.setItem(TEXT, JSON.stringify({ ...textLook(), ...t })); } catch {} applyText(); };
export function useTextLook(): TextLook { const [, tick] = useState(0); useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); return textLook(); }
try { applyText(); } catch {}
