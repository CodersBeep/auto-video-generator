import React from "react";
import {random} from "remotion";
import {type Camera, layerTransform} from "../engine/camera";
import {STAGE} from "../engine/layout";
import {type Palette, mix} from "./palette";

/** Shared pieces for settings: depth layers, sky, clouds, hills, ground and floating dust. */

export type SettingProps = {p: Palette; time: string; t: number; cam: Camera; children: React.ReactNode};

/**
 * Views of one place: the far layers (sky, hills, buildings, trees: depth below 1) mirrored and/or slid sideways
 * behind the ground layer, where the people stand. Far layers slide more, as they would if the camera had moved
 * along the ground, so the other side of the place comes into view.
 */
export const SET_VIEWS = {
  left: {mirror: false, shift: 340}, right: {mirror: false, shift: -340}, mirror: {mirror: true, shift: 0},
  "mirror-left": {mirror: true, shift: 300}, "mirror-right": {mirror: true, shift: -300},
} as const;
export type SetView = keyof typeof SET_VIEWS;
export const SetViewContext = React.createContext<SetView | undefined>(undefined);

export const Layer = ({cam, depth, children}: {cam: Camera; depth: number; children: React.ReactNode}) => {
  const view = React.useContext(SetViewContext);
  const spec = view && depth < 1 ? SET_VIEWS[view] : undefined;
  const inner = spec ? `translate(${spec.shift * (1 - depth)} 0)${spec.mirror ? ` translate(${STAGE.width} 0) scale(-1 1)` : ""}` : "";
  return <g transform={layerTransform(cam, depth)}>{inner ? <g transform={inner}>{children}</g> : children}</g>;
};

/** Broad pale discs with low-contrast bands, painted on the sky layer. */
export function SkyDisc({x, y, night}: {x: number; y: number; night: boolean}) {
  const radius = night ? 108 : 93;
  const colour = night ? "#dce6ef" : "#ffedbf";
  return <g>
    <circle cx={x} cy={y} r={radius + 34} fill={colour} opacity={0.09} />
    <circle cx={x} cy={y} r={radius + 15} fill={colour} opacity={0.16} />
    <circle cx={x} cy={y} r={radius} fill={colour} opacity={night ? 0.76 : 0.96} />
  </g>;
}

/** Sky gradient with the sun (or the moon and stars at night). `id` keeps gradient ids unique per setting. */
export function Sky({p, time, t, id, sunX = 960, sunY, tint, compact = false}: {p: Palette; time: string; t: number; id: string;
  sunX?: number; sunY?: number; tint?: string; compact?: boolean}) {
  let [top, horizon] = p.sky[time] ?? p.sky.day;
  if (tint) [top, horizon] = [mix(top, tint, 0.3), mix(horizon, tint, 0.2)];
  const night = time === "night";
  const y = sunY ?? (time === "dusk" ? 300 : time === "dawn" ? 320 : night ? 140 : 150);
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="0.8" stopColor={horizon} />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={night ? "#d8dcf0" : "#ffd58c"} stopOpacity={night ? 0.25 : 0.5} />
          <stop offset="1" stopColor="#ffd58c" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={-400} y={-300} width={2080} height={1320} fill={`url(#${id}-sky)`} />
      {night && Array.from({length: 70}, (_, i) => (
        <circle key={i} cx={random(`star-x-${i}`) * 1400 - 60} cy={random(`star-y-${i}`) * 420 - 40}
          r={0.8 + random(`star-r-${i}`) * 1.4} fill="#f4efe0"
          opacity={0.5 + 0.5 * Math.sin(t * (1 + random(`star-s-${i}`) * 2) + i)} />
      ))}
      {compact ? <>
        <circle cx={sunX} cy={y} r={170} fill={`url(#${id}-glow)`} />
        <circle cx={sunX} cy={y} r={night ? 44 : 58} fill={night ? "#e8e4d0" : p.bone} />
        {night && <circle cx={sunX + 16} cy={y - 10} r={38} fill={top} opacity={0.85} />}
      </> : <SkyDisc x={sunX} y={y} night={night} />}
    </>
  );
}

export function Clouds({p, t, count = 4, y = 120, opacity = 0.35}: {p: Palette; t: number; count?: number; y?: number;
  opacity?: number}) {
  return (
    <>
      {Array.from({length: count}, (_, j) => {
        const x = (((90 + 340 * j - 9 * t) % 1700) + 1700) % 1700 - 200;
        const cy = y + ((j * 97) % 150);
        return <path key={j} fill={p.bone} opacity={opacity}
          d={`M${x} ${cy} l52 -11 l53 3 l45 6 l48 3 l-128 2 z`} />;
      })}
    </>
  );
}

/** A ridge of hills or mountains from a seed, so each setting gets its own skyline. */
export function Ridge({seed, base, height, colour, peaks = 7, sharp = false}: {seed: string; base: number;
  height: number; colour: string; peaks?: number; sharp?: boolean}) {
  const step = 1900 / peaks;
  let d = `M-320 ${base + 400} L-320 ${base}`;
  for (let i = 0; i <= peaks; i++) {
    const x = -320 + i * step;
    const top = base - height * (0.45 + 0.55 * random(`${seed}-${i}`));
    if (sharp) d += ` L${x + step * 0.5} ${top} L${x + step} ${base - height * 0.2 * random(`${seed}-v${i}`)}`;
    else d += ` Q${x + step * 0.5} ${top} ${x + step} ${base - height * 0.15 * random(`${seed}-v${i}`)}`;
  }
  d += ` L1580 ${base + 400} Z`;
  return <path fill={colour} d={d} />;
}

/** Flat ground from `y` down, with a soft edge line and faint perspective strokes. */
export function Ground({y, colour, lines, p}: {y: number; colour: string; lines?: string; p: Palette}) {
  return (
    <>
      <rect x={-400} y={y} width={2080} height={700} fill={colour} />
      <rect x={-400} y={y} width={2080} height={10} fill={mix(colour, p.shadow, 0.25)} opacity={0.35} />
      {lines && Array.from({length: 18}, (_, i) => (
        <path key={i} stroke={lines} strokeWidth={2} opacity={0.25} d={`M${-300 + i * 110} ${y + 12} L${-520 + i * 140} 760`} />
      ))}
    </>
  );
}

export function Dust({t, count, colour, ground, seed = "dust"}: {t: number; count: number; colour: string;
  ground: number; seed?: string}) {
  return (
    <>
      {Array.from({length: count}, (_, i) => {
        const x = (random(`${seed}-x-${i}`) * 1500 + t * (6 + random(`${seed}-s-${i}`) * 10)) % 1500 - 100;
        const y = ground - 40 - random(`${seed}-y-${i}`) * 420 + 8 * Math.sin(t * 0.8 + i);
        return <circle key={i} cx={x} cy={y} r={1.2 + random(`${seed}-r-${i}`) * 2} fill={colour}
          opacity={0.35 + 0.3 * Math.sin(t + i)} />;
      })}
    </>
  );
}

/** A tree: trunk and layered crown. `kind` picks broadleaf, pine or palm. */
export function Tree({x, base, size, p, kind = "broad", t, seed}: {x: number; base: number; size: number; p: Palette;
  kind?: "broad" | "pine" | "palm"; t: number; seed: string}) {
  const sway = Math.sin(t * 0.9 + random(seed) * 6) * 2 * size;
  const trunk = mix(p.shadow, p.clay, 0.2);
  if (kind === "pine") {
    return (
      <g transform={`translate(${x} ${base}) scale(${size})`}>
        <rect x={-6} y={-40} width={12} height={40} fill={trunk} />
        {[0, 1, 2].map((i) => (
          <path key={i} fill={mix(p.jade, p.deep, 0.35 + i * 0.12)}
            d={`M${-62 + i * 12 + sway * (i / 3)} ${-34 - i * 52} L${sway * (0.5 + i / 3)} ${-128 - i * 52} L${62 - i * 12 + sway * (i / 3)} ${-34 - i * 52} Z`} />
        ))}
      </g>
    );
  }
  if (kind === "palm") {
    return (
      <g transform={`translate(${x} ${base}) scale(${size})`}>
        <path d={`M0 0 Q${-10} -90 ${12 + sway} -170`} stroke={trunk} strokeWidth={12} fill="none" strokeLinecap="round" />
        {[-150, -110, -60, -20, 20].map((a, i) => (
          <path key={i} fill={mix(p.jade, p.deep, 0.2)} transform={`translate(${12 + sway} -170) rotate(${a + sway})`}
            d="M0 0 Q50 -22 96 6 Q48 -4 0 0 Z" />
        ))}
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${base}) scale(${size})`}>
      <path d="M-8 0 L-6 -70 L6 -70 L8 0 Z" fill={trunk} />
      <circle cx={-30 + sway * 0.6} cy={-96} r={42} fill={mix(p.jade, p.deep, 0.45)} />
      <circle cx={28 + sway * 0.7} cy={-102} r={46} fill={mix(p.jade, p.deep, 0.3)} />
      <circle cx={0 + sway} cy={-140} r={46} fill={mix(p.jade, p.deep, 0.15)} />
      <circle cx={14 + sway} cy={-150} r={20} fill={mix(p.jade, p.bone, 0.15)} opacity={0.5} />
    </g>
  );
}
