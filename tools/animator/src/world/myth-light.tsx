import React from "react";
import {random} from "remotion";
import {flicker} from "./lighting";

/**
 * Extra light and atmosphere pieces for the myth places (on top of lighting.tsx): a dimming wash, drifting motes,
 * rising smoke, ground mist, rock cracks, cloud banks and a flame that carries its own glow. Every piece that
 * draws a gradient takes a unique `id`.
 */

const screen = {mixBlendMode: "screen"} as const;

/** Dim what is drawn before it, so the lights added afterwards read as light and not as paint. */
export const Dim = ({colour, y = -300, h = 1100}: {colour: string; y?: number; h?: number}) =>
  <rect x={-400} y={y} width={2080} height={h} fill={colour} style={{mixBlendMode: "multiply"}} />;

/** Small specks drifting through `x0..x1` x `y0..y1`: speed > 0 rises (embers, pollen), speed < 0 falls (snow, drips). */
export function Motes({t, x0, x1, y0, y1, n, seed, colour = "#ffffff", size = 2, speed = 8, drift = 6, opacity = 0.7,
  additive = true}: {t: number; x0: number; x1: number; y0: number; y1: number; n: number; seed: string; colour?: string;
  size?: number; speed?: number; drift?: number; opacity?: number; additive?: boolean}) {
  const h = y1 - y0;
  return (
    <g style={additive ? screen : undefined}>
      {Array.from({length: n}, (_, i) => {
        const rate = speed / h * (0.6 + random(`${seed}-s${i}`) * 0.8);
        const ph = (((random(`${seed}-p${i}`) + t * rate) % 1) + 1) % 1;
        const x = x0 + random(`${seed}-x${i}`) * (x1 - x0) + Math.sin(t * 0.7 + i * 1.9) * drift;
        const y = speed >= 0 ? y1 - ph * h : y0 + ph * h;
        const a = Math.sin(ph * Math.PI) * (0.65 + 0.35 * Math.sin(t * 2.2 + i));
        return <circle key={i} cx={x} cy={y} r={size * (0.6 + random(`${seed}-r${i}`) * 0.9)} fill={colour} opacity={opacity * a} />;
      })}
    </g>
  );
}

/** Smoke rising from (x, y): soft puffs that swell, drift with the wind and fade. */
export function Smoke({id, x, y, t, h = 240, colour = "#cfc8c0", n = 8, opacity = 0.22, spread = 40, wind = 30}: {
  id: string; x: number; y: number; t: number; h?: number; colour?: string; n?: number; opacity?: number; spread?: number;
  wind?: number}) {
  return (
    <g>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={colour} stopOpacity={1} />
          <stop offset="1" stopColor={colour} stopOpacity={0} />
        </radialGradient>
      </defs>
      {Array.from({length: n}, (_, i) => {
        const ph = (((t * 0.1 + i / n) % 1) + 1) % 1;
        const cx = x + wind * ph * ph + Math.sin(t * 0.8 + i * 2.1) * spread * ph * 0.5;
        const r = 14 + ph * 50;
        return <circle key={i} cx={cx} cy={y - ph * h} r={r} fill={`url(#${id})`} opacity={opacity * Math.sin(ph * Math.PI)} />;
      })}
    </g>
  );
}

/** Low drifting mist: wide soft ellipses sliding slowly along `y`. */
export function Mist({id, y, h, t, colour, opacity = 0.2, n = 5, seed = "mist", speed = 6}: {id: string; y: number;
  h: number; t: number; colour: string; opacity?: number; n?: number; seed?: string; speed?: number}) {
  return (
    <g>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={colour} stopOpacity={1} />
          <stop offset="1" stopColor={colour} stopOpacity={0} />
        </radialGradient>
      </defs>
      {Array.from({length: n}, (_, i) => {
        const r = random(`${seed}-${i}`);
        const x = (((r * 1800 + t * speed * (0.5 + r)) % 1800) + 1800) % 1800 - 260;
        return <ellipse key={i} cx={x} cy={y + (r - 0.5) * h * 0.7} rx={260 + 160 * r} ry={h * (0.4 + 0.4 * r)}
          fill={`url(#${id})`} opacity={opacity * (0.6 + 0.4 * Math.sin(t * 0.4 + i))} />;
      })}
    </g>
  );
}

/** Thin cracks and strata scratched across rock or stone. */
export function Cracks({seed, x0, x1, y0, y1, n, colour, opacity = 0.4, width = 2, len = 60}: {seed: string; x0: number;
  x1: number; y0: number; y1: number; n: number; colour: string; opacity?: number; width?: number; len?: number}) {
  let d = "";
  for (let i = 0; i < n; i++) {
    let x = x0 + random(`${seed}-x${i}`) * (x1 - x0), y = y0 + random(`${seed}-y${i}`) * (y1 - y0);
    d += `M${x.toFixed(0)} ${y.toFixed(0)}`;
    for (let k = 0; k < 3; k++) {
      x += (random(`${seed}-dx${i}${k}`) - 0.35) * len;
      y += (random(`${seed}-dy${i}${k}`) - 0.3) * len * 0.8;
      d += ` L${x.toFixed(0)} ${y.toFixed(0)}`;
    }
  }
  return <path d={d} stroke={colour} strokeWidth={width} opacity={opacity} fill="none" strokeLinecap="round" />;
}

/** A puffy cloud bank: a flat base and rounded lit tops, drifting slowly. */
export function CloudBank({x, y, w, colour, shade, opacity = 0.9, seed}: {x: number; y: number; w: number; colour: string;
  shade: string; opacity?: number; seed: string}) {
  const puffs = Math.max(4, Math.round(w / 70));
  return (
    <g opacity={opacity}>
      <ellipse cx={x} cy={y + 14} rx={w * 0.5} ry={22} fill={shade} opacity={0.6} />
      {Array.from({length: puffs}, (_, i) => {
        const f = (i + 0.5) / puffs;
        const r = 34 + 38 * random(`${seed}-r${i}`) * Math.sin(f * Math.PI);
        return <circle key={i} cx={x - w / 2 + f * w} cy={y - r * 0.35} r={r} fill={colour} />;
      })}
      <ellipse cx={x} cy={y + 8} rx={w * 0.5} ry={14} fill={shade} opacity={0.35} />
    </g>
  );
}

/** A flame that carries its own light: a flickering tongue in three tones over a soft halo. */
export function Flame({id, x, y, size, t, outer, mid, core, halo, seed = x}: {id: string; x: number; y: number;
  size: number; t: number; outer: string; mid: string; core: string; halo: string; seed?: number}) {
  const f = 0.88 + 0.22 * flicker(t, seed) - 0.1 + 0.05 * Math.sin(t * 11 + seed);
  const lean = 5 * Math.sin(t * 3.1 + seed);
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <g style={screen}>
        <defs>
          <radialGradient id={id}>
            <stop offset="0" stopColor={halo} stopOpacity={0.55} />
            <stop offset="1" stopColor={halo} stopOpacity={0} />
          </radialGradient>
        </defs>
        <ellipse cx={0} cy={-26} rx={110 * f} ry={90 * f} opacity={Math.min(1, 0.92 * f)} fill={`url(#${id})`} />
      </g>
      <path fill={outer} d={`M-28 0 C-34 -22 -16 -${40 * f} ${lean} -${70 * f} C16 -${40 * f} 34 -22 28 0 Z`} />
      <path fill={mid} d={`M-16 0 C-18 -15 -6 -${26 * f} ${lean * 0.6} -${46 * f} C6 -${26 * f} 18 -15 16 0 Z`} />
      <path fill={core} d={`M-7 0 C-8 -9 -2 -15 ${lean * 0.3} -${24 * f} C2 -15 8 -9 7 0 Z`} />
    </g>
  );
}
