import React from "react";
import {random} from "remotion";
import {type Palette, mix} from "./palette";
import {skyLight} from "./outdoor-light";

/**
 * Painted terrain pieces shared by the shore, mountain, cliff and sea places: ridged skylines, rock faces with a lit
 * and a shaded side (light comes from the right), cracks, strata, scree, shrubs and water with foam. Every colour
 * comes from the palette and the time of day, so a place takes the mood grades like any other. Nothing here names a myth.
 */

export type Tone = {
  lit: string; mid: string; shade: string; deep: string; rim: string; haze: string; sun: string; night: boolean;
  top: string; horizon: string;
};

/** Rock tones for a time of day: warm lit faces, cool shaded ones, all pulled toward the sky at night. */
export function toneOf(p: Palette, time: string, base?: string, cool = 0): Tone {
  const L = skyLight(time);
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const rock0 = base ?? mix(mix(p.stone, p.clay, 0.34), p.shadow, 0.18);
  const rock = L.night ? mix(rock0, "#d4defc", 0.62) : rock0; // moonlight washes the stone blue and lifts it off the sky
  const sky = (c: string, a = 0.14) => L.night ? mix(c, "#9fb0e0", 0.12) : mix(c, horizon, a);
  const litBase = mix(rock, L.sun, L.night ? 0.5 : L.warm ? 0.34 : 0.26);
  return {
    lit: sky(litBase, 0.08), mid: sky(rock), shade: sky(mix(mix(rock, p.shadow, L.night ? 0.4 : 0.5), p.cloth.blue, cool), 0.06),
    deep: sky(mix(mix(rock, p.night, 0.68), p.cloth.blue, cool * 0.5), 0.04), rim: mix(L.sun, "#ffffff", L.night ? 0.55 : 0.45),
    haze: L.haze, sun: L.sun, night: L.night, top, horizon,
  };
}

/** Smooth value noise on a lattice, 0..1. */
function noise(seed: string, x: number) {
  const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
  return random(`${seed}-n${i}`) * (1 - s) + random(`${seed}-n${i + 1}`) * s;
}

export type Pt = readonly [number, number];

/** A ridged skyline across [x0, x1]: sharp peaks and saddles. `amp` is the peak height above `base`. */
export function skyline(seed: string, x0: number, x1: number, base: number, amp: number, step = 22, scale = 1, env?: (x: number) => number): Pt[] {
  const pts: Pt[] = [];
  for (let x = x0; x <= x1 + step; x += step) {
    const r = (k: number, w: number) => 1 - Math.abs(2 * noise(`${seed}${k}`, x / (w * scale)) - 1);
    const h = 0.55 * r(1, 300) + 0.3 * r(2, 120) + 0.15 * r(3, 48);
    pts.push([x, base - amp * Math.pow(h, 1.35) * (env ? env(x) : 1)]);
  }
  return pts;
}

const line = (pts: readonly Pt[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

/** The mass under a skyline, closed down to `bottom`. */
export const massPath = (pts: readonly Pt[], bottom: number) =>
  `${line(pts)} L${pts[pts.length - 1][0]} ${bottom} L${pts[0][0]} ${bottom} Z`;

/** Distant range painted flat and pulled into haze: no detail, just a layered silhouette with a pale crest. */
export function FarRange({seed, x0 = -480, x1 = 1760, base, amp, colour, haze, mist = 0.5, crest, bottom = 900, env}: {
  seed: string; x0?: number; x1?: number; base: number; amp: number; colour: string; haze: string; mist?: number;
  crest?: string; bottom?: number; env?: (x: number) => number}) {
  const pts = skyline(seed, x0, x1, base, amp, 26, 1.2, env);
  const fill = mix(colour, haze, mist);
  return <g>
    <path d={massPath(pts, bottom)} fill={fill} />
    {crest && <path d={line(pts)} fill="none" stroke={crest} strokeWidth={2} opacity={0.35} />}
  </g>;
}

/**
 * A rock mass with a lit right flank and a shaded left flank on every peak, faceted, cracked and banded with strata.
 * `id` keeps the clip path unique in the scene.
 */
export function Massif({id, seed, x0, x1, base, amp, tone, bottom = 900, detail = 1, scale = 1, hazeAmount = 0, jag = 1, env, snowCap}: {
  id: string; seed: string; x0: number; x1: number; base: number; amp: number; tone: Tone; bottom?: number; detail?: number;
  scale?: number; hazeAmount?: number; jag?: number; env?: (x: number) => number; snowCap?: number}) {
  const pts = skyline(seed, x0, x1, base, amp, 22 * jag, scale, env);
  const capPaths: string[] = [];
  if (snowCap !== undefined) {
    let run: Pt[] = [];
    const flush = () => {
      if (run.length > 1) {
        const back = [...run].reverse().map(([x, y], i) => [x, Math.min(snowCap + 6, y + 18 + 16 * random(`${seed}cap${i}${x}`))] as Pt);
        capPaths.push(`${line(run)} ${back.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")} Z`);
      }
      run = [];
    };
    for (const pt of pts) { if (pt[1] < snowCap) run.push(pt); else flush(); }
    flush();
  }
  const haze = (c: string) => hazeAmount ? mix(c, tone.haze, hazeAmount) : c;
  const peaks: number[] = [], valleys: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    if (pts[i][1] < pts[i - 1][1] && pts[i][1] <= pts[i + 1][1]) peaks.push(i);
    if (pts[i][1] > pts[i - 1][1] && pts[i][1] >= pts[i + 1][1]) valleys.push(i);
  }
  const rnd = (k: string, i: number) => random(`${seed}${k}${i}`);
  const lit: string[] = [], shaded: string[] = [], litB: string[] = [], cracks: string[] = [], rims: string[] = [];
  peaks.forEach((pi, n) => {
    const P = pts[pi];
    const next = valleys.find((v) => v > pi) ?? pts.length - 1;
    const prev = [...valleys].reverse().find((v) => v < pi) ?? 0;
    const V = pts[next], U = pts[prev];
    const reach = Math.min(1, (base - P[1]) / Math.max(1, bottom - P[1]));
    const spineBottom: Pt = [P[0] + 6 + rnd("s", n) * 22, P[1] + (bottom - P[1]) * Math.min(0.92, 0.3 + reach * 0.9)];
    const spineMid: Pt = [P[0] + (rnd("m", n) - 0.3) * 18, P[1] + (spineBottom[1] - P[1]) * 0.45];
    const right = pts.slice(pi, next + 1);
    const left = pts.slice(prev, pi + 1);
    const vLow: Pt = [V[0] + 8, Math.min(bottom, V[1] + (spineBottom[1] - V[1]) * 0.7)];
    const uLow: Pt = [U[0] - 8, Math.min(bottom, U[1] + (spineBottom[1] - U[1]) * 0.7)];
    lit.push(`${line(right)} L${vLow[0]} ${vLow[1]} L${spineBottom[0]} ${spineBottom[1]} L${spineMid[0]} ${spineMid[1]} Z`);
    shaded.push(`${line(left)} L${spineMid[0]} ${spineMid[1]} L${spineBottom[0]} ${spineBottom[1]} L${uLow[0]} ${uLow[1]} Z`);
    // A brighter facet on the lit flank, the face the sun strikes squarely.
    const q = right[Math.floor(right.length / 2)];
    litB.push(`M${P[0] + 3} ${P[1] + 6} L${q[0]} ${q[1] + 4} L${q[0] - 6} ${q[1] + (spineBottom[1] - q[1]) * 0.45} L${spineMid[0] + 8} ${spineMid[1]} Z`);
    if (detail > 0) {
      const crack = (f: number, side: number) => {
        let x = P[0] + side * 6 * (1 + rnd("c", n)), y = P[1] + (spineBottom[1] - P[1]) * f, d = `M${x} ${y}`;
        for (let k = 0; k < 4; k++) {
          x += side * (4 + rnd(`cx${k}`, n) * 12); y += 10 + rnd(`cy${k}`, n) * 16;
          d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
        }
        return d;
      };
      cracks.push(crack(0.12, 1), crack(0.3, -1), crack(0.22, 1));
    }
    rims.push(line(right.slice(0, Math.max(2, right.length - 1))));
  });
  const bands: number[] = [];
  const span = bottom - (base - amp);
  for (let y = base - amp + 18; y < bottom; y += 20 + 12 * ((bands.length * 7) % 5)) bands.push(y);
  const clip = `${id}-clip`;
  return <g>
    <defs><clipPath id={clip}><path d={massPath(pts, bottom)} /></clipPath></defs>
    <path d={massPath(pts, bottom)} fill={haze(tone.mid)} />
    <g clipPath={`url(#${clip})`}>
      <path d={shaded.join(" ")} fill={haze(tone.shade)} />
      <path d={lit.join(" ")} fill={haze(tone.lit)} />
      <path d={litB.join(" ")} fill={haze(mix(tone.lit, tone.rim, 0.28))} opacity={0.55} />
      {detail > 0 && <>
        {bands.map((y, i) => <path key={i}
          d={`M${x0 - 20} ${y} Q${(x0 + x1) / 2} ${y - 10 - (i % 3) * 5} ${x1 + 20} ${y - 6 - (i % 4) * 10}`}
          fill="none" stroke={i % 2 ? tone.deep : tone.rim} strokeWidth={i % 2 ? 2.2 : 1.4} opacity={i % 2 ? 0.2 : 0.12} />)}
        <path d={cracks.join(" ")} fill="none" stroke={tone.deep} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" opacity={0.55} />
      </>}
      <rect x={x0} y={base - amp * 0.2} width={x1 - x0} height={Math.max(0, span)} fill={tone.deep} opacity={0}/>
    </g>
    {capPaths.length > 0 && <path d={capPaths.join(" ")} fill={mix("#f4f7fb", tone.haze, tone.night ? 0.55 : 0.18)} opacity={0.95} />}
    <path d={rims.join(" ")} fill="none" stroke={tone.rim} strokeWidth={tone.night ? 3 : 2.2} strokeLinejoin="round" strokeLinecap="round" opacity={tone.night ? 0.5 : 0.55} />
  </g>;
}

/** Fallen stones piled in a slope: small angular lit-and-shaded fragments between two edges, denser toward the foot. */
export function Scree({seed, x0, x1, top, foot, n, tone, size = 1, slopeLeft = 0}: {
  seed: string; x0: number; x1: number; top: number; foot: number; n: number; tone: Tone; size?: number; slopeLeft?: number}) {
  return <g>
    {Array.from({length: n}, (_, i) => {
      const f = Math.pow(random(`${seed}y${i}`), 0.7);
      const y = top + f * (foot - top);
      const x = x0 + random(`${seed}x${i}`) * (x1 - x0) + slopeLeft * (1 - f);
      const w = (5 + random(`${seed}w${i}`) * 15) * (0.5 + f * 0.9) * size, h = w * (0.45 + random(`${seed}h${i}`) * 0.3);
      const skew = (random(`${seed}k${i}`) - 0.5) * w * 0.4;
      return <g key={i}>
        <path d={`M${x - w / 2} ${y} L${x - w * 0.25 + skew} ${y - h} L${x + w * 0.3 + skew} ${y - h * 0.85} L${x + w / 2} ${y} Z`} fill={tone.shade} />
        <path d={`M${x + w * 0.05} ${y} L${x + w * 0.05 + skew} ${y - h * 0.95} L${x + w * 0.3 + skew} ${y - h * 0.85} L${x + w / 2} ${y} Z`} fill={tone.lit} />
      </g>;
    })}
  </g>;
}

/** A sparse dry shrub: a few dark leafy clumps with a lit tip, on a short stem. */
export function Shrub({x, y, s = 1, p, time, seed}: {x: number; y: number; s?: number; p: Palette; time: string; seed: string}) {
  const L = skyLight(time);
  const [top] = p.sky[time] ?? p.sky.day;
  const dark = L.night ? mix(mix(p.deep, p.night, 0.5), top, 0.4) : mix(p.jade, p.deep, 0.5);
  const leaf = L.night ? mix(dark, top, 0.2) : mix(p.cloth.olive, p.jade, 0.3);
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-2 0 L-4 -14 M2 0 L5 -16" stroke={mix(p.shadow, p.night, 0.3)} strokeWidth={2.4} fill="none" />
    {[[-12, -20, 14], [8, -24, 16], [-2, -32, 12], [16, -14, 9]].map(([cx, cy, r], i) => (
      <circle key={i} cx={cx + (random(`${seed}${i}`) - 0.5) * 4} cy={cy} r={r} fill={i % 2 ? dark : mix(dark, leaf, 0.35)} />
    ))}
    <circle cx={5} cy={-32} r={7} fill={leaf} opacity={0.8} />
    <circle cx={-6} cy={-37} r={4} fill={mix(leaf, L.sun, L.night ? 0.05 : 0.3)} opacity={0.7} />
  </g>;
}

/**
 * Surf at the foot of a shore: the sand starts at an animated waterline that runs up and falls back. Under the edge lie
 * a band of wet sand with a glossy sheen, then dry sand to `bottom`; foam trails along the edge.
 */
export function Shoreline({id, t, y, x0 = -480, x1 = 1760, bottom = 1000, swash = 22, foam, wet, sheen, sand, delay = 0}: {
  id: string; t: number; y: number; x0?: number; x1?: number; bottom?: number; swash?: number; foam: string; wet: string;
  sheen: string; sand: string; delay?: number}) {
  const phase = t * 0.72 + delay;
  const run = (Math.sin(phase) + 1) / 2; // 0 retreating, 1 at its highest reach
  const edge = (x: number, k: number, extra = 0) =>
    y + extra - run * swash * k + 5 * Math.sin(x * 0.011 + phase * 0.6) + 3 * Math.sin(x * 0.033 + phase);
  const trace = (extra: number, k: number, scallop = 0) => {
    let d = "";
    for (let x = x0; x <= x1; x += 24) d += `${d ? "L" : "M"}${x} ${(edge(x, k, extra) + scallop * 3 * Math.sin(x * 0.09 + phase * 2)).toFixed(1)} `;
    return d;
  };
  return <g>
    <defs><linearGradient id={`${id}-wet`} gradientUnits="userSpaceOnUse" x1="0" y1={y - swash} x2="0" y2={y + 90}>
      <stop offset="0" stopColor={wet} /><stop offset="0.55" stopColor={wet} stopOpacity={0.75} /><stop offset="1" stopColor={wet} stopOpacity={0} />
    </linearGradient></defs>
    <path d={`${trace(0, 1)} L${x1} ${bottom} L${x0} ${bottom} Z`} fill={sand} />
    <path d={`${trace(0, 1)} L${x1} ${y + 120} L${x0} ${y + 120} Z`} fill={`url(#${id}-wet)`} />
    <path d={trace(16, 0.7, 1)} fill="none" stroke={sheen} strokeWidth={6} opacity={0.3} strokeLinecap="round" />
    <path d={trace(34, 0.45, 1)} fill="none" stroke={sheen} strokeWidth={3} opacity={0.22} strokeLinecap="round" />
    <path d={trace(-1, 1, 1)} fill="none" stroke={foam} strokeWidth={11} opacity={0.95} strokeLinecap="round" strokeLinejoin="round" />
    <path d={trace(-10, 1.08, 1)} fill="none" stroke={foam} strokeWidth={4} opacity={0.5} strokeLinecap="round" strokeDasharray="46 22 14 18" />
    <path d={trace(7, 0.85, 1)} fill="none" stroke={foam} strokeWidth={3} opacity={0.4} strokeLinecap="round" strokeDasharray="22 30" strokeDashoffset={-t * 14} />
  </g>;
}

/** Water from a horizon down: a gradient, perspective wave strokes that drift, and a glossy band at the horizon. */
export function WaterBody({id, p, time, t, horizon, bottom, drift = 1, strokes = 70, x0 = -480, x1 = 1760, deepen = 0.55}: {
  id: string; p: Palette; time: string; t: number; horizon: number; bottom: number; drift?: number; strokes?: number;
  x0?: number; x1?: number; deepen?: number}) {
  const L = skyLight(time);
  const [top, hz] = p.sky[time] ?? p.sky.day;
  const far = L.night ? "#b4c4f0" : mix(hz, p.jade, 0.5);
  const near = L.night ? "#6478b8" : mix(p.jade, p.deep, deepen);
  const crest = L.night ? "#ffffff" : mix(hz, "#fffbe8", 0.55);
  return <g>
    <defs><linearGradient id={`${id}-w`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={far} /><stop offset="0.35" stopColor={mix(far, near, 0.55)} /><stop offset="1" stopColor={near} />
    </linearGradient></defs>
    <rect x={x0} y={horizon} width={x1 - x0} height={bottom - horizon} fill={`url(#${id}-w)`} />
    {Array.from({length: strokes}, (_, i) => {
      const d = Math.pow(random(`${id}d${i}`), 1.6);
      const y = horizon + 3 + d * (bottom - horizon - 6);
      const span = x1 - x0;
      const x = x0 + ((random(`${id}x${i}`) * span + t * (3 + d * 10) * drift) % span);
      const w = 8 + 70 * d;
      return <path key={i} d={`M${x} ${y} Q${x + w * 0.5} ${y - 2 - d * 4} ${x + w} ${y}`} fill="none"
        stroke={crest} strokeWidth={1 + d * 1.8} strokeLinecap="round" opacity={0.25 + d * 0.4} />;
    })}
    <rect x={x0} y={horizon} width={x1 - x0} height={L.night ? 5 : 4} fill={crest} opacity={L.night ? 0.9 : 0.35} />
    {L.night && Array.from({length: 26}, (_, i) => <rect key={`g${i}`} x={x0 + random(`${id}gx${i}`) * (x1 - x0)} y={horizon + 6 + random(`${id}gy${i}`) * 26} width={20 + random(`${id}gw${i}`) * 50} height={2.5} rx={1.2} fill="#e4ecff" opacity={0.35 + 0.4 * Math.max(0, Math.sin(t * 1.6 + i * 2.3))} />)}
  </g>;
}
