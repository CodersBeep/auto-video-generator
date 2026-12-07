import React from "react";
import {random} from "remotion";
import type {EffectState} from "../engine/timeline";
import {SilhouetteCrowd} from "./silhouette-crowd";

/**
 * Effects for the shot types of the reference: a dark blot spreading over water or ground (poison, corruption, a
 * curse taking hold), and a silhouette crowd standing behind the lit figures. Both are backdrop effects, drawn over
 * the place and under the actors (see BACKDROP_EFFECTS in atmosphere.tsx).
 */

export const SHOT_BACKDROP_EFFECTS = ["spreading-stain", "silhouette-crowd"];

const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 2.2;

/** The outline of a blot: a ring of radii that wobble out of step, with a few thin spikes at the edge. */
function blotPath(cx: number, cy: number, r: number, age: number, seed: string) {
  const n = 36;
  const pts = Array.from({length: n}, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const lobe = 1 + 0.14 * Math.sin(a * 3 + random(`${seed}-a`) * 6 + age * 0.35) + 0.07 * Math.sin(a * 5 + age * 0.5 + random(`${seed}-b`) * 6);
    const spike = random(`${seed}-s${i}`) > 0.8 ? 1.1 + 0.1 * random(`${seed}-t${i}`) : 1;
    const rr = r * lobe * spike;
    return {x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.92};
  });
  // Quadratic curves through the midpoints, so the edge is soft with the odd ragged lobe.
  const mid = (a: {x: number; y: number}, b: {x: number; y: number}) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});
  const start = mid(pts[n - 1], pts[0]);
  let d = `M${start.x.toFixed(1)} ${start.y.toFixed(1)} `;
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i], pts[(i + 1) % n]);
    d += `Q${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${m.x.toFixed(1)} ${m.y.toFixed(1)} `;
  }
  return d + "Z";
}

/** A dark blot growing from a point; `amount` is how far it reaches (about 5 px each). Rings ride its edge. */
export function SpreadingStain({effect, t, x, y}: {effect: EffectState; t: number; x: number; y: number}) {
  const age = t - effect.start, seed = `st-${Math.round(effect.start * 10)}`;
  const colour = effect.colour ?? "#1c0c3a";
  const reach = Math.max(50, effect.amount * 5.5);
  const grow = 14 + reach * ease(age / Math.max(1, effect.duration * 0.8));
  const o = Math.min(1, age / 0.5, (effect.duration - age) / 0.8);
  const id = `${seed}-g`;
  return <g pointerEvents="none" opacity={o}>
    <defs>
      <radialGradient id={id}><stop stopColor="#05020c" /><stop offset="0.7" stopColor={colour} /><stop offset="1" stopColor={colour} stopOpacity={0.85} /></radialGradient>
      <filter id={`${id}-soft`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5" /></filter>
    </defs>
    {[1.5, 1.28].map((k, i) => <path key={i} d={blotPath(x, y, grow * k, age - i, seed)} fill="none" stroke={colour} strokeWidth={1.6}
      opacity={0.35 - i * 0.1} />)}
    <path d={blotPath(x, y, grow * 1.1, age, seed)} fill={colour} opacity={0.35} filter={`url(#${id}-soft)`} />
    <path d={blotPath(x, y, grow, age, seed)} fill={`url(#${id})`} />
    {Array.from({length: 7}, (_, i) => {
      const a = random(`${seed}-d${i}`) * Math.PI * 2, d = grow * (1.15 + 0.5 * random(`${seed}-e${i}`));
      return <circle key={i} cx={x + Math.cos(a) * d} cy={y + Math.sin(a) * d * 0.92} r={2 + 4 * random(`${seed}-f${i}`)} fill={colour} opacity={0.7} />;
    })}
  </g>;
}

/** Dark rows of figures with flags and tents along the bottom of the frame, behind whoever is lit in front. */
export function SilhouetteCrowdEffect({effect, t, y}: {effect: EffectState; t: number; y: number}) {
  const age = t - effect.start;
  const o = Math.min(1, age / 1, (effect.duration - age) / 0.8);
  return <g pointerEvents="none" opacity={o * 0.96}>
    <SilhouetteCrowd t={t} base={Math.max(430, Math.min(640, y))} dark={effect.colour ?? "#241a3c"} haze="#9a7ca8"
      rows={Math.max(1, Math.min(5, Math.round(effect.amount / 12)))} seed={`sce-${Math.round(effect.start * 10)}`} />
  </g>;
}
