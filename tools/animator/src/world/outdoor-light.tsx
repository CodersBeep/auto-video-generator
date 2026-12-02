import React from "react";
import {random} from "remotion";
import type {Camera} from "../engine/camera";
import {Foreground, Glints, Glow, LightPool, LightShaft, Vignette} from "./lighting";
import {Sky} from "./kit";
import {type Palette, mix} from "./palette";

/**
 * Light, depth and detail for outdoor places, built on lighting.tsx: a real sun or moon with a soft glow and god
 * rays, hazy far layers, drifting cumulus, birds and pollen, ground texture and swaying grass, a blurred near-frame
 * of foliage or rock at the screen edges, water glitter and a gentle vignette. Every helper that draws a gradient
 * takes a unique `id`; time of day ("day", "dawn", "dusk", "night") picks the colours.
 */

const screen = {mixBlendMode: "screen"} as const;

export type SkyLight = {
  /** Colour of the light source (sun or moon) and of its glow. */
  sun: string; glow: string; ray: string; rayStrength: number; haze: string; vignette: string; vignetteStrength: number;
  night: boolean; warm: boolean;
  /** Cloud colours: lit top and shaded underside. */
  cloudLit: string; cloudShade: string;
};

export function skyLight(time: string): SkyLight {
  switch (time) {
    case "night": return {sun: "#dfe6ff", glow: "#8fa6e6", ray: "#9fb4ea", rayStrength: 0.45, haze: "#34456e",
      vignette: "#05091a", vignetteStrength: 0.5, night: true, warm: false, cloudLit: "#6a7aa6", cloudShade: "#34426a"};
    case "dusk": return {sun: "#ffd9a0", glow: "#ff9a52", ray: "#ffc48a", rayStrength: 1.15, haze: "#e8a187",
      vignette: "#3a1710", vignetteStrength: 0.42, night: false, warm: true, cloudLit: "#ffd0a4", cloudShade: "#c67f88"};
    case "dawn": return {sun: "#ffe6cc", glow: "#ffb98a", ray: "#ffd9c0", rayStrength: 0.9, haze: "#f1c3b0",
      vignette: "#2c1a24", vignetteStrength: 0.38, night: false, warm: true, cloudLit: "#ffe6d6", cloudShade: "#c4a4bc"};
    default: return {sun: "#fff3cf", glow: "#ffe09a", ray: "#fff2c8", rayStrength: 1, haze: "#d6e6df",
      vignette: "#1d2b1c", vignetteStrength: 0.34, night: false, warm: false, cloudLit: "#fffaf0", cloudShade: "#b9cbd0"};
  }
}

/** The sun's (or moon's) halo: a wide soft glow plus a tighter warm core, drawn additively in the sky layer. */
export function SunGlow({id, time, x, y, r = 420, t}: {id: string; time: string; x: number; y: number; r?: number; t: number}) {
  const L = skyLight(time);
  const pulse = 1 + 0.04 * Math.sin(t * 0.7);
  return <>
    <Glow id={`${id}-sg1`} x={x} y={y} r={r * 1.5 * pulse} colour={L.glow} opacity={L.night ? 0.28 : 0.42} />
    <Glow id={`${id}-sg2`} x={x} y={y} r={r * 0.55} colour={L.sun} opacity={L.night ? 0.3 : 0.55} />
  </>;
}

/** Soft shafts of light fanning out from the sun toward the ground; they breathe slowly. Drawn in front of scenery. */
export function GodRays({id, time, x, y, ground, t, count = 6, spread = 560, slant = 0, strength = 1}: {id: string;
  time: string; x: number; y: number; ground: number; t: number; count?: number; spread?: number; slant?: number;
  strength?: number}) {
  const L = skyLight(time);
  return <>
    {Array.from({length: count}, (_, i) => {
      const f = count === 1 ? 0.5 : i / (count - 1);
      const w = 26 + random(`${id}-w${i}`) * 52;
      const mid = x + (f - 0.5) * spread + slant;
      const pulse = 0.7 + 0.3 * Math.sin(t * 0.45 + i * 1.9);
      return <LightShaft key={i} id={`${id}-r${i}`} x1={x - 4} x2={x + 4} y1={y} x3={mid - w * 1.4} x4={mid + w * 1.4}
        y2={ground} colour={L.ray} opacity={0.2 * L.rayStrength * strength * pulse} />;
    })}
  </>;
}

/** A band of atmospheric haze that fades in toward its bottom edge: put it at the foot of a far layer. */
export function Haze({id, y, h = 160, colour, opacity = 0.5}: {id: string; y: number; h?: number; colour: string; opacity?: number}) {
  return <g>
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={colour} stopOpacity={0} />
        <stop offset="1" stopColor={colour} stopOpacity={opacity} />
      </linearGradient>
    </defs>
    <rect x={-400} y={y - h} width={2080} height={h} fill={`url(#${id})`} />
  </g>;
}

/** Puffy cumulus with a sunlit top and a shaded belly, drifting slowly. */
export function Cumulus({time, t, count = 5, y = 110, speed = 7, opacity = 0.9, size = 1, seed = "cu"}: {time: string;
  t: number; count?: number; y?: number; speed?: number; opacity?: number; size?: number; seed?: string}) {
  const L = skyLight(time);
  const body = "M-96 0 Q-112 -26 -70 -34 Q-60 -66 -18 -58 Q14 -84 52 -52 Q100 -56 100 -18 Q118 2 92 6 Z";
  return <>
    {Array.from({length: count}, (_, i) => {
      const s = size * (0.7 + random(`${seed}-s${i}`) * 0.8);
      const x = (((random(`${seed}-x${i}`) * 1700) - speed * (0.6 + s * 0.4) * t) % 1700 + 1700) % 1700 - 200;
      const cy = y + random(`${seed}-y${i}`) * 150;
      return <g key={i} opacity={opacity} transform={`translate(${x} ${cy}) scale(${s} ${s * 0.85})`}>
        <path d={body} fill={L.cloudShade} />
        <path d={body} fill={L.cloudLit} transform="translate(-2 -9) scale(0.96 0.86)" />
        <path d="M-60 -34 Q-40 -48 -18 -50" stroke="#fff" strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.35} />
      </g>;
    })}
  </>;
}

/** Small birds flapping across the sky (not at night). */
export function Birds({time, t, count = 4, y = 190, seed = "bd", size = 1}: {time: string; t: number; count?: number;
  y?: number; seed?: string; size?: number}) {
  if (time === "night") return null;
  const ink = time === "day" ? "#3a4a52" : "#5a3a46";
  return <>
    {Array.from({length: count}, (_, i) => {
      const x = (((random(`${seed}-x${i}`) * 1500) + t * (22 + 10 * random(`${seed}-v${i}`))) % 1700) - 200;
      const by = y + random(`${seed}-y${i}`) * 110 + 8 * Math.sin(t * 0.8 + i * 2);
      const f = 6 * Math.sin(t * 7 + i * 1.7) * size;
      return <path key={i} fill="none" stroke={ink} strokeWidth={2.2 * size} strokeLinecap="round" opacity={0.7}
        d={`M${x - 11 * size} ${by - f} Q${x - 5 * size} ${by - f * 0.4 - 6 * size} ${x} ${by} Q${x + 5 * size} ${by - f * 0.4 - 6 * size} ${x + 11 * size} ${by - f}`} />;
    })}
  </>;
}

/** Pollen, seeds and dust turning gold in the light: small glowing motes that drift and twinkle. */
export function Motes({time, t, count = 30, top = 120, bottom = 600, seed = "mote", size = 1, rise = 0}: {time: string;
  t: number; count?: number; top?: number; bottom?: number; seed?: string; size?: number; rise?: number}) {
  const L = skyLight(time);
  return <g style={screen}>
    {Array.from({length: count}, (_, i) => {
      const x = ((random(`${seed}-x${i}`) * 1500 + t * (5 + random(`${seed}-s${i}`) * 9)) % 1500) - 110 + 14 * Math.sin(t * 0.6 + i);
      const y0 = top + random(`${seed}-y${i}`) * (bottom - top);
      const y = rise ? bottom - ((bottom - top) * ((random(`${seed}-y${i}`) + t * rise * 0.02) % 1)) : y0 + 9 * Math.sin(t * 0.8 + i * 1.3);
      const tw = 0.35 + 0.65 * Math.max(0, Math.sin(t * (0.8 + random(`${seed}-t${i}`)) + i * 2.4));
      const r = (1.2 + random(`${seed}-r${i}`) * 2.2) * size;
      return <g key={i} opacity={tw * (L.night ? 0.7 : 0.85)}>
        <circle cx={x} cy={y} r={r * 3.2} fill={L.glow} opacity={0.18} />
        <circle cx={x} cy={y} r={r} fill={L.sun} />
      </g>;
    })}
  </g>;
}

/** Tufts of grass swaying in the breeze along a baseline, in one or two paths. */
export function Grass({x0, x1, y, n, colour, tip, t, seed, h = 26, sway = 1, jitterY = 0}: {x0: number; x1: number; y: number;
  n: number; colour: string; tip?: string; t: number; seed: string; h?: number; sway?: number; jitterY?: number}) {
  let a = "", b = "";
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * ((i + random(`${seed}-g${i}`)) / n);
    const by = y + (random(`${seed}-j${i}`) - 0.5) * 2 * jitterY;
    const hh = h * (0.6 + random(`${seed}-h${i}`) * 0.8);
    const lean = Math.sin(t * 1.3 + x * 0.012 + i) * 6 * sway;
    const blades = 3 + Math.floor(random(`${seed}-b${i}`) * 3);
    for (let k = 0; k < blades; k++) {
      const dx = (k - (blades - 1) / 2) * 5, l = lean * (0.7 + k * 0.15), bh = hh * (1 - Math.abs(k - (blades - 1) / 2) * 0.18);
      const d = `M${x + dx - 2.2} ${by} Q${x + dx + l * 0.3} ${by - bh * 0.6} ${x + dx + l + (k - 1) * 3} ${by - bh} Q${x + dx + 1 + l * 0.2} ${by - bh * 0.5} ${x + dx + 2.2} ${by} Z `;
      if (k % 2 && tip) b += d; else a += d;
    }
  }
  return <g><path d={a} fill={colour} />{tip && <path d={b} fill={tip} />}</g>;
}

/** Pebbles and flagstones scattered over a band of ground: ground texture. */
export function Stones({x0, x1, y0, y1, n, colour, light, seed, size = 1}: {x0: number; x1: number; y0: number; y1: number;
  n: number; colour: string; light: string; seed: string; size?: number}) {
  return <g>
    {Array.from({length: n}, (_, i) => {
      const f = random(`${seed}-y${i}`);
      const x = x0 + random(`${seed}-x${i}`) * (x1 - x0), y = y0 + f * (y1 - y0);
      const rx = (4 + random(`${seed}-r${i}`) * 12) * (0.6 + f * 0.7) * size;
      return <g key={i}>
        <ellipse cx={x} cy={y + rx * 0.12} rx={rx} ry={rx * 0.42} fill={colour} />
        <ellipse cx={x - rx * 0.1} cy={y - rx * 0.06} rx={rx * 0.8} ry={rx * 0.3} fill={light} opacity={0.7} />
      </g>;
    })}
  </g>;
}

/** Light landed on the ground: a wide warm (or moon-cool) pool where the sun reaches. */
export function SunPool({id, time, x, y, rx = 380, ry = 70, strength = 1}: {id: string; time: string; x: number; y: number;
  rx?: number; ry?: number; strength?: number}) {
  const L = skyLight(time);
  return <LightPool id={id} x={x} y={y} rx={rx} ry={ry} colour={L.night ? "#8fa6e6" : L.sun} opacity={(L.night ? 0.2 : 0.38) * strength} />;
}

/** Vignette tinted by the time of day. */
export const OutdoorVignette = ({id, time, strength = 1}: {id: string; time: string; strength?: number}) => {
  const L = skyLight(time);
  return <Vignette id={id} colour={L.vignette} strength={L.vignetteStrength * strength} />;
};

/** A curved stem with paired leaves, for near foliage. Drawn about its own origin, pointing along `angle` degrees. */
export function Sprig({len = 220, angle = 0, leaf, leaf2, count = 7, t, seed, size = 1}: {len?: number; angle?: number;
  leaf: string; leaf2?: string; count?: number; t: number; seed: string; size?: number}) {
  const sw = 2.5 * Math.sin(t * 0.8 + random(seed) * 6);
  const pts = Array.from({length: count}, (_, i) => {
    const f = (i + 1) / count;
    return {x: f * len + sw * f * f, y: -Math.sin(f * 1.4) * len * 0.12 * f, f};
  });
  return <g transform={`rotate(${angle})`}>
    <path d={`M0 0 ${pts.map((q) => `L${q.x} ${q.y}`).join(" ")}`} stroke={leaf} strokeWidth={5 * size} fill="none" strokeLinecap="round" />
    {pts.map((q, i) => {
      const s = (1 - q.f * 0.55) * 46 * size;
      return <g key={i} transform={`translate(${q.x} ${q.y})`}>
        <path d={`M0 0 Q${s * 0.5} ${-s * 0.55} ${s} ${-s * 0.2} Q${s * 0.5} ${s * 0.08} 0 0 Z`} fill={i % 2 ? leaf : (leaf2 ?? leaf)}
          transform={`rotate(${-35 + 6 * Math.sin(t * 1.1 + i)})`} />
        <path d={`M0 0 Q${s * 0.5} ${s * 0.55} ${s} ${s * 0.2} Q${s * 0.5} ${-s * 0.08} 0 0 Z`} fill={i % 2 ? (leaf2 ?? leaf) : leaf}
          transform={`rotate(${30 + 6 * Math.sin(t * 1.1 + i + 2)})`} />
      </g>;
    })}
  </g>;
}

/** A rounded boulder with a lit top, for the near frame and for dressing the ground. */
export function Boulder({x, y, w, h, colour, light}: {x: number; y: number; w: number; h: number; colour: string; light: string}) {
  return <g transform={`translate(${x} ${y})`}>
    <path d={`M${-w / 2} 0 Q${-w / 2 - 6} ${-h * 0.7} ${-w * 0.2} ${-h} Q${w * 0.2} ${-h * 1.05} ${w * 0.45} ${-h * 0.7} Q${w / 2 + 8} ${-h * 0.2} ${w / 2} 0 Z`} fill={colour} />
    <path d={`M${-w * 0.42} ${-h * 0.5} Q${-w * 0.3} ${-h * 0.95} ${-w * 0.05} ${-h * 0.97} Q${w * 0.25} ${-h * 0.98} ${w * 0.3} ${-h * 0.8} Q${0} ${-h * 0.72} ${-w * 0.42} ${-h * 0.5} Z`} fill={light} opacity={0.6} />
  </g>;
}

export type NearKind = "leaves" | "rocks" | "column" | "reeds" | "trunk" | "none";

/**
 * The blurred, darkened near-foreground that frames a shot from the outer edges of the screen: foliage with a
 * bush at one corner, boulders, a column edge, reeds or a tree trunk. Kept to the outer ~12% so it never covers a face.
 */
export function NearFrame({id, cam, t, p, time, kind, dim = 0.6, blur = 3.2}: {id: string; cam: Camera; t: number; p: Palette;
  time: string; kind: NearKind; dim?: number; blur?: number}) {
  const L = skyLight(time);
  const leaf = mix(p.deep, p.night, L.night ? 0.7 : 0.35), leaf2 = mix(p.jade, p.deep, 0.5);
  const rock = mix(mix(p.stone, p.deep, 0.35), p.shadow, 0.5), rockLit = mix(p.stone, L.sun, 0.35);
  const bark = mix(p.shadow, p.night, 0.4);
  return <Foreground id={id} cam={cam} blur={blur} dim={dim}>{({at}) => <>
    {kind === "leaves" && <>
      <g transform={at(-10, -10)}><Sprig len={201} angle={38} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}a`} size={1.3} /></g>
      <g transform={at(1290, -10)}><Sprig len={180} angle={142} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}b`} size={1.2} /></g>
      <g transform={at(1300, 740)}><Sprig len={187} angle={-148} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}c`} size={1.35} /></g>
      <g transform={at(-20, 740)}><Sprig len={172} angle={-32} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}d`} size={1.2} /></g>
    </>}
    {kind === "rocks" && <>
      <g transform={at(30, 740)}><Boulder x={0} y={0} w={300} h={200} colour={rock} light={rockLit} /></g>
      <g transform={at(1260, 740)}><Boulder x={0} y={0} w={260} h={170} colour={rock} light={rockLit} /></g>
      <g transform={at(1290, 20)}><Sprig len={165} angle={150} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}e`} size={1.1} /></g>
    </>}
    {kind === "column" && <>
      <g transform={at(0, 360)}>
        <rect x={-62} y={-700} width={88} height={1400} fill={mix(p.stone, p.night, 0.55)} />
        <rect x={-62} y={-700} width={12} height={1400} fill={mix(p.stone, p.bone, 0.3)} opacity={0.35} />
        {[-190, 150].map((y) => <rect key={y} x={-70} y={y} width={102} height={18} fill={mix(p.stone, p.night, 0.4)} />)}
      </g>
      <g transform={at(1292, 20)}><Sprig len={180} angle={148} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}f`} size={1.25} /></g>
      <g transform={at(1270, 745)}><Sprig len={151} angle={-140} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}g`} size={1.2} /></g>
    </>}
    {kind === "reeds" && <>
      {[-10, 40, 90, 1190, 1240, 1290].map((x, i) => <g key={x} transform={at(x, 740)}>
        <path d={`M0 0 Q${(i < 3 ? 1 : -1) * 30 + 6 * Math.sin(t * 1.2 + i)} -200 ${(i < 3 ? 1 : -1) * 50 + 10 * Math.sin(t * 1.2 + i)} ${-210 - (i % 3) * 30}`}
          stroke={leaf} strokeWidth={9} fill="none" strokeLinecap="round" />
        {i % 2 === 0 && <ellipse cx={(i < 3 ? 1 : -1) * 50 + 10 * Math.sin(t * 1.2 + i)} cy={-225 - (i % 3) * 30} rx={10} ry={36} fill={mix(p.clay, p.night, 0.5)} />}
      </g>)}
    </>}
    {kind === "trunk" && <>
      <g transform={at(0, 360)}>
        <path d="M-80 700 L-80 -700 L30 -700 Q18 -300 36 0 Q40 300 80 700 Z" fill={bark} />
        <path d="M0 -700 Q-6 0 16 700" stroke={mix(bark, p.clay, 0.4)} strokeWidth={10} fill="none" opacity={0.6} />
      </g>
      <g transform={at(1290, -10)}><Sprig len={180} angle={150} leaf={leaf} leaf2={leaf2} t={t} seed={`${id}h`} size={1.25} /></g>
    </>}
  </>}</Foreground>;
}

/** The sun's glitter path on water: broken dashes that widen toward the viewer, shimmering, with sparkles on top. */
export function SunGlitter({id, time, t, x, y0, y1, width = 260, count = 70}: {id: string; time: string; t: number; x: number;
  y0: number; y1: number; width?: number; count?: number}) {
  const L = skyLight(time);
  const colour = L.night ? "#cfdcff" : L.warm ? "#ffd9a0" : "#fff6d6";
  const sparks: [number, number, number][] = Array.from({length: 14}, (_, i) => {
    const f = random(`${id}-sf${i}`);
    return [x + (random(`${id}-sx${i}`) - 0.5) * width * (0.3 + f), y0 + f * f * (y1 - y0), 5 + f * 9];
  });
  return <g style={screen}>
    <Glow id={`${id}-col`} x={x} y={(y0 + y1) / 2 + 20} r={(y1 - y0) * 0.6} squash={1.6} colour={colour} opacity={L.night ? 0.12 : 0.2} />
    {Array.from({length: count}, (_, i) => {
      const f = random(`${id}-f${i}`);
      const y = y0 + f * f * (y1 - y0);
      const half = width * (0.12 + 0.88 * f);
      const dx = (random(`${id}-d${i}`) - 0.5) * 2 * half + 6 * Math.sin(t * 1.1 + i);
      const len = 8 + 46 * f * (0.4 + random(`${id}-l${i}`));
      const tw = 0.25 + 0.75 * Math.max(0, Math.sin(t * (1.4 + random(`${id}-t${i}`) * 1.4) + i * 3.1));
      return <rect key={i} x={x + dx - len / 2} y={y} width={len} height={1.6 + f * 2.2} rx={1.5} fill={colour}
        opacity={(L.night ? 0.5 : 0.8) * tw * (1 - f * 0.25)} />;
    })}
    <Glints spots={sparks} t={t} colour={colour} seed={3} />
  </g>;
}

/** Sky-coloured sparkle across a stretch of water, for rivers and lakes with no strong sun path. */
export function WaterSparkle({id, time, t, x0, x1, y0, y1, count = 26}: {id: string; time: string; t: number; x0: number;
  x1: number; y0: number; y1: number; count?: number}) {
  const L = skyLight(time);
  const spots: [number, number, number][] = Array.from({length: count}, (_, i) => {
    const f = random(`${id}-y${i}`);
    return [x0 + random(`${id}-x${i}`) * (x1 - x0) + 14 * Math.sin(t * 0.5 + i), y0 + f * (y1 - y0), 3 + f * 6];
  });
  return <Glints spots={spots} t={t} colour={L.night ? "#cfdcff" : "#fffbe8"} seed={7} />;
}

/** Where the sun (or moon) sits in the sky for a time of day, matching kit.Sky's default height. */
export const sunHeight = (time: string) => time === "dusk" ? 300 : time === "dawn" ? 320 : time === "night" ? 140 : 150;

/** Sky gradient with sun or moon, a halo, drifting cumulus and a few birds, all in one layer. */
export function SkyScene({p, time, t, id, sunX = 960, sunY, tint, clouds = 5, birds = 3, cloudY = 70}: {p: Palette;
  time: string; t: number; id: string; sunX?: number; sunY?: number; tint?: string; clouds?: number; birds?: number; cloudY?: number}) {
  const y = sunY ?? sunHeight(time);
  return <>
    <Sky p={p} time={time} t={t} id={id} sunX={sunX} sunY={y} tint={tint} />
    <SunGlow id={id} time={time} x={sunX} y={y} t={t} />
    {clouds > 0 && <Cumulus time={time} t={t} count={clouds} y={cloudY} seed={`${id}-cu`} />}
    {birds > 0 && <Birds time={time} t={t} count={birds} y={y + 20} seed={`${id}-bd`} />}
  </>;
}

/** Ground texture in one call: sunlit pool, pebbles and swaying grass over a band from `y` down. */
export function GroundDetail({p, time, t, seed, y, x0 = -200, x1 = 1500, pool = 760, stones = 28, grass = 26, grassColour, tip, stone,
  depth = 130}: {p: Palette; time: string; t: number; seed: string; y: number; x0?: number; x1?: number; pool?: number | false;
  stones?: number; grass?: number; grassColour?: string; tip?: string; stone?: string; depth?: number}) {
  const L = skyLight(time);
  const sc = stone ?? p.stone;
  return <g>
    {pool !== false && <SunPool id={`${seed}-pool`} time={time} x={pool} y={y + 50} rx={480} ry={95} />}
    {stones > 0 && <Stones x0={x0} x1={x1} y0={y + 6} y1={y + depth} n={stones} size={0.8} colour={mix(sc, p.shadow, 0.45)}
      light={mix(sc, L.sun, 0.3)} seed={`${seed}-st`} />}
    {grass > 0 && <Grass x0={x0} x1={x1} y={y + 4} n={grass} colour={grassColour ?? mix(p.jade, p.deep, 0.35)}
      tip={tip ?? mix(p.jade, p.honey, 0.3)} t={t} seed={`${seed}-gr`} h={18} sway={0.9} jitterY={depth * 0.4} />}
  </g>;
}

/** Soft low clouds blurred and bright, filling the corners of a sky shot (the near layer of a flight). */
export function NearClouds({id, cam, time, t}: {id: string; cam: Camera; time: string; t: number}) {
  const L = skyLight(time);
  return <Foreground id={id} cam={cam} blur={9} dim={1} depth={1.6}>{({at}) => <>
    {[[-30, 760, 330, 120], [1300, 770, 360, 130], [1280, 10, 250, 70]].map(([x, y, w, h], i) => (
      <g key={i} transform={at(x, y)} opacity={0.75}>
        <ellipse cx={0} cy={4 * Math.sin(t * 0.4 + i)} rx={w} ry={h} fill={L.cloudLit} />
        <ellipse cx={-w * 0.3} cy={-h * 0.4} rx={w * 0.55} ry={h * 0.7} fill={L.cloudLit} />
        <ellipse cx={0} cy={h * 0.3} rx={w * 0.9} ry={h * 0.5} fill={L.cloudShade} opacity={0.6} />
      </g>
    ))}
  </>}</Foreground>;
}
