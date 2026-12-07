import React from "react";
import {random} from "remotion";
import {mix} from "./palette";

/**
 * Silhouette crowds in the manner of the Knowledge Stream's Kumbh shot: dark, layered rows of the same few figure
 * shapes behind the lit front row, with flags on poles, pointed tents and arms raised in prayer. Every row is a
 * little paler and smaller than the one in front of it, so the rows read as depth. Nothing here is tied to one myth:
 * pilgrims, an army, a court, a festival.
 */

/** One figure: head, neck and shoulders, with the arms raised, a flag on a pole or a lamp held up for some. */
function Figure({x, base, s, fill, kind, flag, t, i}: {x: number; base: number; s: number; fill: string;
  kind: number; flag: string; t: number; i: number}) {
  const sway = Math.sin(t * 1.1 + i * 1.7) * 1.2;
  return <g transform={`translate(${x + sway} ${base}) scale(${s})`} fill={fill}>
    <path d="M-17 0 C-18 -26 -14 -38 -5 -42 L5 -42 C14 -38 18 -26 17 0 Z" />
    <circle cx={0} cy={-52} r={10} />
    {kind === 1 && <path d="M-15 -30 L-26 -62 L-21 -64 L-10 -38 Z M15 -30 L26 -62 L21 -64 L10 -38 Z" />}
    {kind === 2 && <g>
      <rect x={13} y={-120} width={2.6} height={92} />
      <path d={`M15.6 -120 q16 ${-4 + sway} 30 ${sway} q-12 ${7 + sway} -30 9 Z`} fill={flag} />
    </g>}
    {kind === 3 && <path d="M-3 -42 L-3 -64 L3 -64 L3 -42 Z" />}
  </g>;
}

/** A pointed tent with a short pole and a flag. */
export function Tent({x, base, s, fill, flag, t, i}: {x: number; base: number; s: number; fill: string; flag: string;
  t: number; i: number}) {
  const w = 3 * Math.sin(t * 3 + i);
  return <g transform={`translate(${x} ${base}) scale(${s})`}>
    <path d="M-62 0 L0 -96 L62 0 Z" fill={fill} />
    <path d="M0 -96 L62 0 L8 0 Z" fill="#000000" opacity={0.22} />
    <path d="M-12 0 L0 -34 L12 0 Z" fill="#000000" opacity={0.4} />
    <rect x={-1.5} y={-130} width={3} height={36} fill={fill} />
    <path d={`M1.5 -130 q18 ${-4 + w} 34 ${w} q-14 ${8 + w} -34 10 Z`} fill={flag} />
  </g>;
}

export type CrowdProps = {
  t: number;
  /** y of the feet of the front silhouette row. */
  base: number;
  /** Colour of the nearest row; farther rows mix toward `haze`. */
  dark: string;
  haze: string;
  flag?: string;
  rows?: number;
  /** x extent to fill. */
  x0?: number;
  x1?: number;
  seed?: string;
  tents?: boolean;
};

/** Rows from the far back to the front, dark figures with flags; tents stand behind the farthest row. */
export function SilhouetteCrowd({t, base, dark, haze, flag = "#f08a2e", rows = 3, x0 = -120, x1 = 1400, seed = "sc", tents = true}: CrowdProps) {
  const out: React.ReactNode[] = [];
  if (tents) {
    const gap = 170;
    for (let k = 0, x = x0 + 30; x < x1; k++, x += gap + random(`${seed}-tg${k}`) * 60) {
      out.push(<Tent key={`tent${k}`} x={x} base={base - rows * 22 + 12} s={1.15 + 0.5 * random(`${seed}-ts${k}`)}
        fill={mix(dark, haze, 0.55)} flag={flag} t={t} i={k} />);
    }
  }
  for (let row = 0; row < rows; row++) {
    const depth = rows === 1 ? 0 : row / (rows - 1);            // 0 far .. 1 near
    const s = 0.72 + 0.38 * depth, y = base - (rows - 1 - row) * 22;
    const fill = mix(mix(dark, haze, 0.42 * (1 - depth)), "#000000", 0.04 * depth);
    const step = 40 * s + 8;
    for (let k = 0, x = x0 + random(`${seed}-o${row}`) * step; x < x1; k++, x += step * (0.8 + 0.5 * random(`${seed}-g${row}-${k}`))) {
      const r = random(`${seed}-k${row}-${k}`);
      out.push(<Figure key={`${row}-${k}`} x={x} base={y} s={s * (0.92 + 0.16 * random(`${seed}-h${row}-${k}`))} fill={fill}
        kind={r < 0.2 ? 1 : r < 0.32 ? 2 : r < 0.4 ? 3 : 0} flag={flag} t={t} i={row * 31 + k} />);
    }
  }
  return <g>{out}</g>;
}

/** A small oil lamp in a leaf boat, glowing, bobbing on water. */
export function FloatingLamp({x, y, s = 1, t, i}: {x: number; y: number; s?: number; t: number; i: number}) {
  const bob = Math.sin(t * 1.3 + i * 2.1) * 1.8, flicker = 0.85 + 0.15 * Math.sin(t * 7 + i * 3);
  return <g transform={`translate(${x} ${y + bob}) scale(${s})`}>
    <ellipse cx={0} cy={2} rx={30} ry={8} fill="#ffb347" opacity={0.18 * flicker} />
    <ellipse cx={0} cy={0} rx={13} ry={3.4} fill="#ffcf6a" opacity={0.4 * flicker} transform="translate(0 7)" />
    <path d="M-11 0 Q0 8 11 0 Q6 -3 0 -3 Q-6 -3 -11 0 Z" fill="#9a4b1f" />
    <path d="M-9 -1 Q0 4 9 -1" fill="none" stroke="#e8a23c" strokeWidth={1.2} />
    <path d={`M0 -4 Q-3.6 -11 0 -${15 + 2 * flicker} Q3.6 -11 0 -4 Z`} fill="#ffe08a" />
    <circle cx={0} cy={-8} r={9} fill="#ffcf6a" opacity={0.25 * flicker} />
  </g>;
}
