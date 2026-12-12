import { createContext, useSyncExternalStore } from 'react';

export const PanelFaceVisible = createContext(true);

export const MIN_PANEL_WIDTH = 260;
export const PANEL_DIVIDER_WIDTH = 11;
export const MAX_FRONT_PANELS = 4;

export const PANEL_LABELS = {
  chat: 'Chat', canvas: 'Flowchart', scratch: 'Scratch pad', extra1: 'Plan', extra2: 'Details',
  page1: 'Blank page 1', page2: 'Blank page 2', page3: 'Blank page 3',
} as const;

export type PanelId = keyof typeof PANEL_LABELS;
export const BLANK_PANELS = ['page1', 'page2', 'page3'] as const;
export const BUILT_IN_PANELS = ['chat', 'canvas', 'scratch', 'extra1', 'extra2'] as const;

export type PanelLayout = { open: PanelId[]; turned: PanelId[]; added: PanelId[] };
export type PanelSlot = { front: PanelId; back?: PanelId; face: PanelId };

const LAYOUT_KEY = 'tyroflow.panelLayout';
const FEWER_KEY = 'tyroflow.fewerPanels';
const isPanel = (id: unknown): id is PanelId =>
  typeof id === 'string' && Object.prototype.hasOwnProperty.call(PANEL_LABELS, id);

function ids(value: unknown): PanelId[] {
  return Array.isArray(value) ? [...new Set(value.filter(isPanel))] : [];
}

export function readPanelLayout(phone: boolean): PanelLayout {
  const initial: PanelId[] = phone ? ['canvas'] : ['chat', 'canvas'];
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
    if (saved) {
      const added = ids(saved.added).filter((id) => id.startsWith('page'));
      const available: PanelId[] = [...BUILT_IN_PANELS, ...added];
      const open = ids(saved.open).filter((id) => available.includes(id));
      return { open: open.length ? open : initial, turned: ids(saved.turned), added };
    }
  } catch {}
  return { open: initial, turned: [], added: [] };
}

export function savePanelLayout(layout: PanelLayout) {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch {}
}

export function frontLimit(width: number, max: number, fewer: boolean) {
  const fits = Math.floor((width + PANEL_DIVIDER_WIDTH) / (MIN_PANEL_WIDTH + PANEL_DIVIDER_WIDTH));
  return Math.max(1, Math.min(fits, max) - Number(fewer));
}

export function panelSlots({ open, turned }: PanelLayout, limit: number): PanelSlot[] {
  return open.slice(0, limit).map((front, index) => {
    const back = open[2 * limit - index - 1];
    return { front, back, face: back && turned.includes(back) ? back : front };
  });
}

export function openPanel(layout: PanelLayout, id: PanelId, limit: number, show: boolean): PanelLayout {
  const open = layout.open.includes(id) ? [...layout.open] : [...layout.open, id];
  let index = open.indexOf(id);
  if (index >= 2 * limit) {
    // A narrower view can still reach any open panel from its pill.
    const back = limit;
    [open[back], open[index]] = [open[index], open[back]];
    index = back;
  }
  const pair = open[2 * limit - index - 1];
  const turned = layout.turned.filter((panel) => panel !== id && panel !== pair);
  if (show && index >= limit) turned.push(id);
  return { ...layout, open, turned };
}

export function closePanel(layout: PanelLayout, id: PanelId): PanelLayout {
  if (layout.open.length === 1) return layout;
  return {
    ...layout,
    open: layout.open.filter((panel) => panel !== id),
    turned: layout.turned.filter((panel) => panel !== id),
  };
}

function subscribeFewerPanels(change: () => void) {
  window.addEventListener(FEWER_KEY, change);
  window.addEventListener('storage', change);
  return () => {
    window.removeEventListener(FEWER_KEY, change);
    window.removeEventListener('storage', change);
  };
}

function readFewerPanels() {
  try { return localStorage.getItem(FEWER_KEY) === '1'; } catch { return false; }
}

export function useFewerPanels() {
  return useSyncExternalStore(subscribeFewerPanels, readFewerPanels);
}

export function setFewerPanels(on: boolean) {
  try { localStorage.setItem(FEWER_KEY, on ? '1' : '0'); } catch { return; }
  window.dispatchEvent(new Event(FEWER_KEY));
}
