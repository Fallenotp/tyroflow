// The kinds a step can be, in plain words. The colour of a step comes from its kind.
// The ids are Archify's own component kinds, so a plan can go to Archify and back without translation.
export const KINDS = [
  { id: 'frontend', name: 'Front end', plain: 'what people see and press' },
  { id: 'backend', name: 'Back end', plain: 'the work done behind the screen' },
  { id: 'database', name: 'Data', plain: 'where things are kept' },
  { id: 'cloud', name: 'Online service', plain: 'something that runs on the internet' },
  { id: 'security', name: 'Safety', plain: 'sign-in, permissions, keeping things private' },
  { id: 'external', name: 'Outside', plain: "someone else's system, or not decided yet" },
];
const OTHER = { 'front end': 'frontend', front: 'frontend', ui: 'frontend', screen: 'frontend', 'back end': 'backend', back: 'backend', server: 'backend', logic: 'backend', data: 'database', storage: 'database', store: 'database', service: 'cloud', online: 'cloud', 'online service': 'cloud', safety: 'security', auth: 'security', outside: 'external', other: 'external' };
// what the AI or a person wrote, as one of the kinds; nothing when it is not one
export function kindOf(v) {
  const t = String(v ?? '').trim().toLowerCase(); if (!t) return undefined;
  if (KINDS.some((k) => k.id === t)) return t;
  return OTHER[t] || KINDS.find((k) => k.name.toLowerCase() === t)?.id;
}
export const kindName = (id) => KINDS.find((k) => k.id === id)?.name || 'Outside';
// an area's name: short, one line
export const areaOf = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
