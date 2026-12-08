// Talking and listening. Inside Claude the app is given a microphone and a voice; in an ordinary browser it uses the
// browser's own, when the browser has them. This is the stand-in slot for the voice piece (Telecorvus) when it is ready.
import { cap } from './claude-runtime';

export type Ear = { start(): Promise<void>; stop(): Promise<void>; onFinal(cb: (e: { text: string }) => void): void; onState(cb: (e: { state: string }) => void): void };

export async function getEar(): Promise<Ear | null> {
  const given = await cap('dictation'); if (given) return given;
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) return null;
  const finals: any[] = [], states: any[] = []; let r: any = null;
  const tell = (state: string) => states.forEach((f) => f({ state }));
  return {
    start: async () => {
      r = new SR(); r.lang = navigator.language || 'en-US'; r.interimResults = false; r.continuous = false;
      r.onstart = () => tell('listening'); r.onend = () => tell('idle'); r.onerror = () => tell('idle');
      r.onresult = (e: any) => { const t = Array.from(e.results as any[]).filter((x: any) => x.isFinal).map((x: any) => x[0].transcript).join(' ').trim(); if (t) finals.forEach((f) => f({ text: t })); };
      r.start();
    },
    stop: async () => { try { r?.stop(); } catch {} },
    onFinal: (f) => { finals.push(f); }, onState: (f) => { states.push(f); },
  };
}

let quiet: (() => void) | null = null;
export function hush() { try { quiet?.(); } catch {} quiet = null; }
// Reads a reply out loud. A long one is read in pieces so nothing is cut off. A new call, or hush(), stops the last one.
export async function sayAloud(text: string) {
  hush(); if (!text.trim()) return;
  const t = await cap('tts');
  if (t) {
    let stopped = false; quiet = () => { stopped = true; try { t.stop(); } catch {} };
    const parts: string[] = []; let cur = '';
    for (const s of text.split(/(?<=[.!?])\s+/)) { if ((cur + ' ' + s).length > 1700) { if (cur) parts.push(cur); cur = s.slice(0, 1700); } else cur = cur ? `${cur} ${s}` : s; }
    if (cur) parts.push(cur);
    try { for (const part of parts) { if (stopped) break; await t.speak(part); } } catch {}
    return;
  }
  const synth = window.speechSynthesis; if (!synth) return;
  synth.cancel(); quiet = () => synth.cancel(); synth.speak(new SpeechSynthesisUtterance(text));
}
