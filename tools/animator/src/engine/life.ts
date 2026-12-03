/** Actor phases use the full id, including when several ids have the same length. */
export function actorSeed(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export const BLINK_SECONDS = 0.12;

/** Openness over one actor-specific 3–6 second cycle on the sequence clock. */
export function blinkAt(id: string, time: number): number {
  const interval = 3 + 3 * actorSeed(id);
  const elapsed = (time + interval * actorSeed(`blink:${id}`)) % interval;
  return elapsed >= BLINK_SECONDS ? 1 : (1 + Math.cos(2 * Math.PI * elapsed / BLINK_SECONDS)) / 2;
}

export function breathAt(id: string, time: number): number {
  const seed = actorSeed(id);
  return Math.sin(time * (1.6 + seed * 0.6) + seed * 2 * Math.PI);
}

/** Local displacement shared by loose hair and clothing. Movement is in world units. */
export function swayAt(id: string, time: number, lag: number, weather: string): number {
  const phase = actorSeed(id) * 2 * Math.PI;
  const wind = weather === "wind" ? 4.5 : weather === "rain" ? 2.7 : 1;
  return Math.max(-14, Math.min(14, lag + wind *
    (1.1 * Math.sin(time * 2.1 + phase) + 0.55 * Math.sin(time * 3.7 + phase * 2))));
}

export function glintAt(id: string, time: number): number {
  const seed = actorSeed(`glint:${id}`);
  const cycle = 7 + seed * 7;
  const elapsed = (time + actorSeed(id) * cycle) % cycle;
  return elapsed < 0.28 ? Math.sin(Math.PI * elapsed / 0.28) ** 2 : 0;
}
