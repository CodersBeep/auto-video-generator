import React from "react";
import {random} from "remotion";
import type {EffectState} from "../engine/timeline";
import {SHOT_BACKDROP_EFFECTS, SilhouetteCrowdEffect, SpreadingStain} from "./shot-effects";

/**
 * Atmosphere effects in the manner of the Knowledge Stream reference. Each draws one flat, soft shape for its whole
 * duration. light-cone and radiant-burst give off light (drawn after time-of-day shading); dark-entity and
 * arch-inset are full-frame backdrops drawn behind the actors.
 */

export const BACKDROP_EFFECTS = new Set(["dark-entity", "arch-inset", ...SHOT_BACKDROP_EFFECTS]);
export const ATMOSPHERE_KINDS = ["light-cone", "radiant-burst", "dark-entity", "arch-inset", ...SHOT_BACKDROP_EFFECTS];

const EXTENT = {x: -400, y: -200, width: 2080, height: 1120};
const fadeInOut = (age: number, duration: number, inTime = 0.8, outTime = 0.8) =>
  Math.max(0, Math.min(1, age / inTime, (duration - age) / outTime));

/** A pale trapezoid beam from above the frame down onto the subject, with a soft pool of light where it lands. */
function LightCone({effect, t, x, y}: {effect: EffectState; t: number; x: number; y: number}) {
  const age = t - effect.start, id = `lc-${Math.round(effect.start * 10)}-${Math.round(x)}`;
  const colour = effect.colour ?? "#cfe0ff";
  const spread = 120 + effect.amount * 2.2;   // half width at the feet
  const feet = y + 10, top = -60, narrow = spread * 0.32;
  return <g pointerEvents="none" opacity={fadeInOut(age, effect.duration) * (0.92 + 0.08 * Math.sin(age * 1.7))}>
    <defs>
      <linearGradient id={id} x1="0" x2="0" y1={top} y2={feet} gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor={colour} stopOpacity={0.5} />
        <stop offset="0.7" stopColor={colour} stopOpacity={0.3} />
        <stop offset="1" stopColor={colour} stopOpacity={0.4} />
      </linearGradient>
      <radialGradient id={`${id}-pool`}><stop stopColor="#ffffff" stopOpacity={0.55} /><stop offset="1" stopColor={colour} stopOpacity={0} /></radialGradient>
      <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter>
    </defs>
    <path filter={`url(#${id}-soft)`} fill={`url(#${id})`}
      d={`M${x - narrow} ${top} L${x + narrow} ${top} L${x + spread} ${feet} L${x - spread} ${feet} Z`} />
    <ellipse cx={x} cy={feet} rx={spread * 1.05} ry={spread * 0.16} fill={`url(#${id}-pool)`} />
  </g>;
}

/** Light bursting out of a point: a big white core, soft wide rays and a halo. */
function RadiantBurst({effect, t, x, y}: {effect: EffectState; t: number; x: number; y: number}) {
  const age = t - effect.start, id = `rb-${Math.round(effect.start * 10)}-${Math.round(x)}`;
  const colour = effect.colour ?? "#fff1c4";
  const swell = Math.min(1, age / 0.9);
  const strength = fadeInOut(age, effect.duration, 0.35, 1.0);
  const count = Math.max(8, Math.min(24, Math.round(effect.amount / 2)));
  return <g pointerEvents="none" opacity={strength}>
    <defs>
      <radialGradient id={id}>
        <stop stopColor="#ffffff" stopOpacity={0.95} /><stop offset="0.2" stopColor="#fffbe8" stopOpacity={0.7} />
        <stop offset="0.55" stopColor={colour} stopOpacity={0.25} /><stop offset="1" stopColor={colour} stopOpacity={0} />
      </radialGradient>
      <radialGradient id={`${id}-ray`} gradientUnits="userSpaceOnUse" cx={x} cy={y} r={1300}>
        <stop stopColor="#ffffff" stopOpacity={0.75} /><stop offset="0.5" stopColor={colour} stopOpacity={0.3} />
        <stop offset="1" stopColor={colour} stopOpacity={0} />
      </radialGradient>
      <filter id={`${id}-soft`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3" /></filter>
    </defs>
    <g filter={`url(#${id}-soft)`} fill={`url(#${id}-ray)`}>
      {Array.from({length: count}, (_, i) => {
        const a = (i / count) * Math.PI * 2 + age * 0.05 + (random(`rb-a-${i}`) - 0.5) * 0.25;
        const w = (0.025 + 0.05 * random(`rb-w-${i}`)) * (0.6 + 0.4 * swell);
        const far = 1300 * (0.55 + 0.45 * swell) * (0.75 + 0.25 * random(`rb-l-${i}`));
        return <path key={i} opacity={0.55 + 0.45 * Math.sin(age * 1.3 + i * 2.1) ** 2}
          d={`M${x} ${y} L${x + Math.cos(a - w) * far} ${y + Math.sin(a - w) * far} L${x + Math.cos(a + w) * far} ${y + Math.sin(a + w) * far} Z`} />;
      })}
    </g>
    <circle cx={x} cy={y} r={(230 + 120 * swell) * (1 + 0.04 * Math.sin(age * 3))} fill={`url(#${id})`} />
    <circle cx={x} cy={y} r={30 + 30 * swell} fill="#ffffff" opacity={0.55} />
  </g>;
}

/** A huge dark form filling the frame: two glowing violet eyes, smoky tendrils and floating embers (the Halahala). */
function DarkEntity({effect, t, x, y}: {effect: EffectState; t: number; x: number; y: number}) {
  const age = t - effect.start, id = `de-${Math.round(effect.start * 10)}`;
  const colour = effect.colour ?? "#b068ff";
  const o = fadeInOut(age, effect.duration, 1.2, 1);
  const cx = x, ey = Math.max(150, Math.min(330, y - 40)), gap = 118;
  const blink = Math.max(0.12, Math.min(1, Math.abs(((age + 1.3) % 5.2) - 0.1) * 6));
  const tendril = (i: number) => {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const x0 = cx + side * (180 + row * 40), y0 = 430 + row * 55;
    const sway = (k: number) => Math.sin(age * 0.5 + i * 1.3 + k) * 26;
    return `M${x0} ${y0} C${x0 + side * 160} ${y0 + 60 + sway(0)} ${x0 + side * 320} ${y0 - 40 + sway(1)} ${x0 + side * (470 + row * 60)} ${y0 + 70 + sway(2)}`;
  };
  return <g pointerEvents="none" opacity={o}>
    <defs>
      <radialGradient id={id}>
        <stop stopColor="#0f0719" /><stop offset="0.6" stopColor="#060309" /><stop offset="1" stopColor="#020106" />
      </radialGradient>
      <radialGradient id={`${id}-eye`}><stop stopColor="#f0d8ff" stopOpacity={0.95} /><stop offset="0.25" stopColor={colour} stopOpacity={0.75} />
        <stop offset="1" stopColor={colour} stopOpacity={0} /></radialGradient>
      <filter id={`${id}-smoke`} x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
    </defs>
    <rect {...EXTENT} fill="#030108" />
    <ellipse cx={cx} cy={300} rx={560} ry={420} fill={`url(#${id})`} />
    <g filter={`url(#${id}-smoke)`} fill="none" stroke="#150a26" strokeLinecap="round" opacity={0.95}>
      {Array.from({length: 6}, (_, i) => <path key={i} d={tendril(i)} strokeWidth={30 - 3 * Math.floor(i / 2)} />)}
      <path d={`M${cx - 360} 140 Q${cx} ${60 + 12 * Math.sin(age * 0.6)} ${cx + 360} 140`} strokeWidth={70} opacity={0.8} />
    </g>
    <g fill="#e0a640" opacity={0.6}>
      {[-3, -2, -1, 0, 1, 2, 3].map(k => <path key={k} d={`M${cx + k * 52 - 14} 118 L${cx + k * 52} ${72 - Math.abs(k) * 6} L${cx + k * 52 + 14} 118 Z`}
        transform={`rotate(${k * 6} ${cx + k * 52} 118)`} />)}
    </g>
    {[-1, 1].map(s => <g key={s} transform={`translate(${cx + s * gap} ${ey})`}>
      <ellipse rx={92} ry={64 * blink} fill={`url(#${id}-eye)`} opacity={0.7} />
      <path d={`M${-s * 46} 0 Q${s * 6} ${-24 * blink} ${s * 50} ${-12 * blink} Q${s * 8} ${22 * blink} ${-s * 46} 0 Z`} fill="#efdcff" />
      <path d={`M${-s * 20} ${-2 * blink} Q${s * 6} ${-14 * blink} ${s * 30} ${-9 * blink}`} fill="none" stroke={colour} strokeWidth={3} opacity={0.8} />
    </g>)}
    {Array.from({length: Math.min(40, effect.amount)}, (_, i) => {
      const life = ((age * (0.05 + 0.04 * random(`de-s-${i}`)) + random(`de-p-${i}`)) % 1);
      const px = cx + (random(`de-x-${i}`) - 0.5) * 900 + 24 * Math.sin(age + i);
      const py = 760 - life * 840;
      return <ellipse key={i} cx={px} cy={py} rx={3 + 3 * random(`de-r-${i}`)} ry={5 + 6 * random(`de-r-${i}`)}
        fill={i % 3 ? "#e8a838" : colour} opacity={0.85 * Math.sin(Math.PI * life)} />;
    })}
  </g>;
}

/** A gold-edged pointed, cusped arch over a dark swirling field, framing a small glowing vignette. */
function ArchInset({effect, t, x}: {effect: EffectState; t: number; x: number}) {
  const age = t - effect.start, id = `ai-${Math.round(effect.start * 10)}`;
  const glow = effect.colour ?? "#ffb04a";
  const o = fadeInOut(age, effect.duration, 1, 0.8);
  const cx = x, w = 150, bottom = 600, spring = 330, apex = 110, gold = "#f1c158", goldDark = "#9c6a1c";
  // Pointed arch: two circular arcs meeting at the apex.
  const arch = (inset: number) => {
    const ww = w - inset, a = apex + inset, b = bottom - inset * 0.3;
    const r = ((ww * ww) + (spring - a) ** 2) / (2 * ww);
    return `M${cx - ww} ${b} L${cx - ww} ${spring} A${r} ${r} 0 0 1 ${cx} ${a} A${r} ${r} 0 0 1 ${cx + ww} ${spring} L${cx + ww} ${b} Z`;
  };
  // Cusps: beads along the inner edge of the arch.
  const beads = Array.from({length: 13}, (_, i) => {
    const f = i / 12, side = f < 0.5 ? -1 : 1, u = side < 0 ? f * 2 : (1 - f) * 2; // u: 0 at the spring line, 1 at the apex
    const yy = spring + (apex + 22 - spring) * u;
    const half = (w - 22) * (1 - u ** 1.6 * 0.995);
    return {x: cx + side * half, y: yy};
  });
  return <g pointerEvents="none" opacity={o}>
    <defs>
      <radialGradient id={id} cx="0.5" cy="0.62" r="0.62"><stop stopColor="#ffe9a8" /><stop offset="0.35" stopColor={glow} /><stop offset="1" stopColor="#5a1f3a" /></radialGradient>
      <radialGradient id={`${id}-bg`} cx="0.5" cy="0.5" r="0.7"><stop stopColor="#1d1030" /><stop offset="1" stopColor="#05030c" /></radialGradient>
      <clipPath id={`${id}-clip`}><path d={arch(14)} /></clipPath>
      <filter id={`${id}-soft`}><feGaussianBlur stdDeviation="10" /></filter>
    </defs>
    <rect {...EXTENT} fill={`url(#${id}-bg)`} />
    <g fill="none" stroke="#7a5aa8" strokeWidth={1.4}>
      {Array.from({length: 6}, (_, i) => <ellipse key={i} cx={cx} cy={380} rx={260 + i * 140} ry={110 + i * 60} opacity={0.32 - i * 0.04}
        transform={`rotate(${-14 + 4 * i + Math.sin(age * 0.1 + i)} ${cx} 380)`} />)}
    </g>
    <path d={arch(-14)} fill={glow} opacity={0.35} filter={`url(#${id}-soft)`} />
    <path d={arch(0)} fill={`url(#${id})`} />
    <g clipPath={`url(#${id}-clip)`}>
      {Array.from({length: 14}, (_, i) => {
        const a = (i / 14) * Math.PI * 2, far = 400;
        return <path key={i} d={`M${cx} 500 L${cx + Math.cos(a - 0.05) * far} ${500 + Math.sin(a - 0.05) * far} L${cx + Math.cos(a + 0.05) * far} ${500 + Math.sin(a + 0.05) * far}Z`}
          fill="#ffe9a8" opacity={0.18 + 0.1 * Math.sin(age * 1.4 + i)} />;
      })}
      <ellipse cx={cx} cy={bottom} rx={w} ry={46} fill="#2a0f24" opacity={0.7} />
      <circle cx={cx} cy={470} r={44} fill="#fff4cf" opacity={0.65} />
    </g>
    <path d={arch(0)} fill="none" stroke={gold} strokeWidth={9} strokeLinejoin="round" />
    <path d={arch(14)} fill="none" stroke={goldDark} strokeWidth={2.5} opacity={0.9} />
    <path d={arch(-9)} fill="none" stroke={gold} strokeWidth={2.5} opacity={0.8} />
    {beads.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={5} fill={gold} />)}
    <path d={`M${cx - 10} ${apex - 4} L${cx} ${apex - 30} L${cx + 10} ${apex - 4} Z`} fill={gold} />
  </g>;
}

export function AtmosphereEffect({effect, t}: {effect: EffectState; t: number}) {
  const age = t - effect.start;
  if (age < 0 || age > effect.duration) return null;
  const {x, y} = effect.originAt(t);
  switch (effect.kind) {
    case "light-cone": return <LightCone effect={effect} t={t} x={x} y={y} />;
    case "radiant-burst": return <RadiantBurst effect={effect} t={t} x={x} y={y} />;
    case "dark-entity": return <DarkEntity effect={effect} t={t} x={x} y={y} />;
    case "arch-inset": return <ArchInset effect={effect} t={t} x={x} />;
    case "spreading-stain": return <SpreadingStain effect={effect} t={t} x={x} y={y} />;
    case "silhouette-crowd": return <SilhouetteCrowdEffect effect={effect} t={t} y={y} />;
    default: return null;
  }
}
