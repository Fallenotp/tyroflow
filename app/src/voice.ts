// Talking and listening. Three places a voice can come from, tried in this order:
//   1. Claude itself, when the app is opened inside Claude.
//   2. A voice server the helper knows about (any server that speaks the common speech format). No length limit.
//   3. The browser's own voice and speech recognition, when it has them.
// Swapping the voice is a matter of pointing the helper at a different server; nothing here names one.
import { cap, api } from './claude-runtime';

export type Ear = { start(): Promise<void>; stop(): Promise<void>; onFinal(cb: (e: { text: string }) => void): void; onState(cb: (e: { state: string }) => void): void };
export type VoiceInfo = { ok: boolean; say: boolean; hear: boolean; down?: boolean; engines?: string[]; engine?: string; url: string; sayModel: string; voice: string; voices: string[]; hearModel: string; speed: number; hasKey: boolean };

const inClaude = () => !!(window as any).claude?.use;
let known: Promise<VoiceInfo | null> | null = null;
export const voiceInfo = (fresh = false): Promise<VoiceInfo | null> =>
  (known = (!fresh && known) || (inClaude() ? Promise.resolve(null) : api('/api/voice').then((r) => (r.ok ? r.json() : null)).then((j) => (j && j.ok ? j : null)).catch(() => null)));
export const setVoice = async (fields: Partial<VoiceInfo> & { key?: string; engine?: string }): Promise<VoiceInfo | null> => {
  const j = await api('/api/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields) }).then((r) => r.json()).catch(() => null);
  known = Promise.resolve(j && j.ok ? j : null); return j;
};

// One sound output for the page. Phones only let sound start from a press, so every voice button calls this first.
let ctx: AudioContext | null = null;
export const primeAudio = (): AudioContext | null => {
  try { ctx ??= new ((window as any).AudioContext || (window as any).webkitAudioContext)(); if (ctx!.state === 'suspended') ctx!.resume(); } catch {}
  return ctx;
};

// What the person has to know about the voice: it is slow, or a recording is kept because it could not be written down.
export type VoiceNote = { state: 'slow' | 'kept'; again?: () => void; drop?: () => void } | null;
let note: VoiceNote = null; const notes = new Set<() => void>();
const tellNote = (n: VoiceNote) => { note = n; notes.forEach((f) => f()); };
export const voiceNote = () => note;
let reading = false; const tellReading = (on: boolean) => { reading = on; notes.forEach((f) => f()); };   // of its own: it never takes the place of what is said about a recording
export const readingNote = () => reading;
export const onVoiceNote = (f: () => void) => { notes.add(f); return () => { notes.delete(f); }; };

// ---- listening ----
// A recording is let go only when it is written down, or when the person says so.
const hear = (sound: Blob, signal: AbortSignal) => api('/api/voice/hear', { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: sound, signal }).then((x) => x.json());
export async function writeDown(sound: Blob, ask: (sound: Blob, signal: AbortSignal) => Promise<any> = hear): Promise<string> {
  for (;;) {
    const stopper = new AbortController(); let dropped = false; const drop = () => { dropped = true; stopper.abort(); };
    const slow = setTimeout(() => tellNote({ state: 'slow', drop }), 8000), over = setTimeout(() => stopper.abort(), 600000);
    let got: any = null; try { got = await ask(sound, stopper.signal); } catch {} finally { clearTimeout(slow); clearTimeout(over); }
    if (got?.ok || dropped) { tellNote(null); return got?.text || ''; }
    const again = await new Promise<boolean>((ok) => tellNote({ state: 'kept', again: () => ok(true), drop: () => ok(false) }));
    tellNote(null); if (!again) return '';
  }
}
// Through the voice server: the microphone is recorded for as long as you like (16,000 samples a second, one channel,
// about 2 MB a minute), and the whole recording is written down when you stop.
const RATE = 16000;
const wav = (parts: Int16Array[], n: number) => {
  const out = new DataView(new ArrayBuffer(44 + n * 2)); const str = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, RATE, true); out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 2, true);
  let at = 44; for (const p of parts) for (let i = 0; i < p.length; i++, at += 2) out.setInt16(at, p[i], true);
  return new Blob([out], { type: 'audio/wav' });
};
const serverEar = (): Ear => {
  const finals: any[] = [], states: any[] = []; const tell = (state: string) => states.forEach((f) => f({ state }));
  let stream: MediaStream | null = null, node: ScriptProcessorNode | null = null, src: MediaStreamAudioSourceNode | null = null, mute: GainNode | null = null;
  let parts: Int16Array[] = [], n = 0, carry = 0, live = false;
  const close = () => { try { node?.disconnect(); src?.disconnect(); mute?.disconnect(); } catch {} stream?.getTracks().forEach((t) => t.stop()); stream = null; node = null; };
  return {
    start: async () => {
      if (live) return; const c = primeAudio(); if (!c) { tell('idle'); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); } catch { tell('denied'); tell('idle'); return; }
      parts = []; n = 0; carry = 0; live = true;
      src = c.createMediaStreamSource(stream); node = c.createScriptProcessor(4096, 1, 1); mute = c.createGain(); mute.gain.value = 0;
      const step = c.sampleRate / RATE;
      node.onaudioprocess = (e) => {
        if (!live) return;
        const data = e.inputBuffer.getChannelData(0); const out = new Int16Array(Math.ceil((data.length - carry) / step) + 1); let k = 0, pos = carry;
        // each kept sample is the average of the ones it stands for, which keeps speech clear when slowing the rate down
        for (; pos < data.length; pos += step) { const a = Math.floor(pos), b = Math.min(data.length, Math.floor(pos + step) || a + 1); let sum = 0; for (let i = a; i < Math.max(b, a + 1); i++) sum += data[i]; const v = Math.max(-1, Math.min(1, sum / Math.max(1, b - a))); out[k++] = v < 0 ? v * 0x8000 : v * 0x7fff; }
        carry = pos - data.length; parts.push(out.subarray(0, k)); n += k;
      };
      src.connect(node); node.connect(mute); mute.connect(c.destination);
      tell('listening');
    },
    stop: async () => {
      if (!live) return; live = false; close();
      if (n < RATE / 4) { tell('idle'); return; }
      tell('working');
      const text = await writeDown(wav(parts, n)); if (text) finals.forEach((f) => f({ text }));
      parts = []; n = 0; tell('idle');
    },
    onFinal: (f) => { finals.push(f); }, onState: (f) => { states.push(f); },
  };
};
export const browserEar = (): Ear | null => {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) return null;
  const finals: any[] = [], states: any[] = []; let r: any = null;
  const tell = (state: string) => states.forEach((f) => f({ state }));
  return {
    start: async () => {
      const me = r = new SR(), mine = (f: (e: any) => void) => (e: any) => { if (r === me) f(e); };
      r.lang = navigator.language || 'en-US'; r.interimResults = false; r.continuous = false;
      r.onstart = mine(() => tell('listening'));
      // a mistake is told at once, but it is over only when the browser says so; silence, or being stopped, is no mistake
      r.onerror = mine((e) => { if (!/no-speech|aborted/.test(e?.error || '')) tell(/not-allowed/.test(e?.error || '') ? 'denied' : 'failed'); });
      r.onend = mine(() => { r = null; tell('idle'); });
      r.onresult = mine((e) => { const t = Array.from(e.results as any[]).filter((x: any) => x.isFinal).map((x: any) => x[0].transcript).join(' ').trim(); if (t) finals.forEach((f) => f({ text: t })); });
      r.start();
    },
    stop: async () => { if (!r) return; tell('working'); try { r.stop(); } catch { tell('idle'); } },
    onFinal: (f) => { finals.push(f); }, onState: (f) => { states.push(f); },
  };
};
export async function getEar(): Promise<Ear | null> {
  const given = await cap('dictation'); if (given) return given;
  const v = await voiceInfo();
  if (v?.hear && !!navigator.mediaDevices && ((window as any).AudioContext || (window as any).webkitAudioContext)) return serverEar();
  return browserEar();
}

// ---- speaking ----
// What is read aloud is the words, not the marks around them.
export const forSpeech = (text: string) => text.replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, ' a link ')
  .replace(/^\s*#{1,6}\s*/gm, '').replace(/^\s*[-*•]\s+/gm, '').replace(/^\s*(\d+)[.)]\s+/gm, '$1. ').replace(/[*_~|>]/g, '').replace(/\s*\n+\s*/g, '. ').replace(/([.!?:;])\s*\.(\s|$)/g, '$1$2').replace(/\s{2,}/g, ' ').trim();
// A long reply is cut into pieces at sentence ends. The first piece is one short sentence so sound starts quickly, and
// each piece after it is a little longer than the last: a voice that talks only a bit faster than it can be made
// still never runs dry, because every piece is ready before the one ahead of it has finished playing.
export const GROW = [70, 110, 160, 230, 320, 400];
export const pieces = (text: string, sizes: number[] = GROW) => {
  const out: string[] = []; let cur = '';
  const max = () => sizes[Math.min(out.length, sizes.length - 1)];
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    if (cur && (cur + ' ' + s).length > max()) push();
    const top = Math.max(max(), 400);
    if (s.length > top) { push(); for (const bit of s.match(new RegExp(`[\\s\\S]{1,${top}}(\\s|$)`, 'g')) || [s]) out.push(bit.trim()); } else cur = cur ? `${cur} ${s}` : s;
  }
  push(); return out.filter(Boolean);
};

let quiet: (() => void) | null = null;
export function hush() { const q = quiet; quiet = null; try { q?.(); } catch {} }

const sayByServer = (text: string) => new Promise<boolean>((done) => {
  const c = primeAudio(); if (!c) return done(false);
  const list = pieces(text); if (!list.length) return done(true);
  const stopper = new AbortController(); const playing: AudioBufferSourceNode[] = []; let over = false, started = false;
  const finish = (ok: boolean) => { if (over) return; over = true; if (quiet === stop) quiet = null; done(ok); };
  const stop = () => { stopper.abort(); playing.forEach((p) => { try { p.stop(); } catch {} }); finish(true); };
  quiet = stop;
  setTimeout(() => { if (!started && !over) { stopper.abort(); finish(false); } }, 12000);   // it is there but not ready: somebody else reads, instead of silence
  const get = (i: number) => api('/api/voice/say', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: list[i] }), signal: stopper.signal })
    .then(async (r) => { if (!/^audio\//.test(r.headers.get('content-type') || '')) throw new Error('no sound'); return c.decodeAudioData(await r.arrayBuffer()); });
  (async () => {
    let at = 0, playingNow = 0;
    for (let i = 0; i < list.length && !over; i++) {
      // pieces are made one after another without waiting, but never more than two ahead of what is being heard,
      // so stopping wastes little and a slower voice still keeps up
      while (!over && i - playingNow > 2) await new Promise((r) => setTimeout(r, 60));
      if (over) return;
      let buf: AudioBuffer;
      try { buf = await get(i); } catch { if (!over) finish(started); return; }
      if (over) return;
      const src = c.createBufferSource(); src.buffer = buf; src.connect(c.destination);
      at = Math.max(at, c.currentTime + 0.03); src.start(at); at += buf.duration; playing.push(src); started = true;
      src.onended = () => { playingNow = Math.max(playingNow, i + 1); if (i === list.length - 1) finish(true); };
    }
  })();
});

// Reads text out loud, however long. A new call, or hush(), stops whatever was being read. Settles when the reading ends.
export async function sayAloud(text: string): Promise<void> {
  hush(); text = forSpeech(text); if (!text) return;
  const t = await cap('tts');
  if (t) {
    let stopped = false; quiet = () => { stopped = true; try { t.stop(); } catch {} };
    try { for (const part of pieces(text, [1700])) { if (stopped) break; await t.speak(part); } } catch {}
    return;
  }
  const v = await voiceInfo();
  if (v?.say && (await sayByServer(text))) return;
  const synth = window.speechSynthesis; if (!synth) return;
  if (v?.say) tellReading(true);
  await new Promise<void>((ok) => {
    const done = () => { tellReading(false); ok(); };
    synth.cancel(); quiet = () => { synth.cancel(); done(); };
    const u = new SpeechSynthesisUtterance(text); u.onend = () => done(); u.onerror = () => done(); synth.speak(u);
  });
}

// whether replies should be spoken with the chat out of sight (a microphone and a voice are there to carry the conversation)
let aside = false; export const setChatAside = (v: boolean) => { aside = v; }; export const chatAside = () => aside;
