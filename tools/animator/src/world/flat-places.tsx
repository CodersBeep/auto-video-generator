import React from "react";
import {random} from "remotion";
import {Layer, type SettingProps} from "./kit";
import {mix} from "./palette";
import type {Setting} from "./settings";
import {NORSE_FLAT_PLACES} from "./flat-norse";

/**
 * Flat cut-out worlds in the manner of the Knowledge Stream reference: a few shapes, two to four tones, a soft
 * gradient sky and a strong silhouette. Every world ends with the same paper grain and vignette (FlatOverlay).
 */

export const ANCIENT = ["ancient", "medieval"];
export const W0 = -480, W1 = 1760; // layer extent, as in the other settings

/** Paper grain and a soft vignette over the finished picture. One component for every flat world. */
export function FlatOverlay({id, strength = 1}: {id: string; strength?: number}) {
  return <g pointerEvents="none">
    <defs>
      <radialGradient id={`${id}-vig`} cx="0.5" cy="0.5" r="0.75">
        <stop offset="0.55" stopColor="#05030c" stopOpacity={0} />
        <stop offset="1" stopColor="#05030c" stopOpacity={0.5 * strength} />
      </radialGradient>
      <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.45  0 0 0 0 0.5  0 0 0 0.9 -0.28" />
      </filter>
    </defs>
    <rect x={0} y={0} width={1280} height={720} filter={`url(#${id}-grain)`} opacity={0.22 * strength} />
    <rect x={0} y={0} width={1280} height={720} fill={`url(#${id}-vig)`} />
  </g>;
}

/** The engine multiplies night, dusk and dawn pictures by these tints; flat colours are lifted to cancel them where they can. */

/** Time of day nudges the flat tones (day is a lift, dusk a warm wash), then pre-compensates the engine's tint. */
export function tone(c: string, time: string, amount = 0.14) {
  const base = time === "day" ? mix(c, "#cfd8ee", amount) : time === "dusk" ? mix(c, "#e0906a", amount)
    : time === "dawn" ? mix(c, "#e8b8c8", amount) : c;
  return base;  // the engine skips its time-of-day tint over flat worlds (Scene.tsx), so no pre-lift is needed
}

export function Gradient({id, top, bottom, y0 = -300, y1 = 1000}: {id: string; top: string; bottom: string; y0?: number; y1?: number}) {
  return <>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient></defs>
    <rect x={W0} y={y0} width={W1 - W0} height={y1 - y0} fill={`url(#${id})`} />
  </>;
}

export function Stars({count, bottom, t, colour = "#f1ecff", seed = "fs"}: {count: number; bottom: number; t: number; colour?: string; seed?: string}) {
  return <>{Array.from({length: count}, (_, i) => (
    <circle key={i} cx={random(`${seed}x${i}`) * 1500 - 110} cy={random(`${seed}y${i}`) * bottom - 30}
      r={0.7 + random(`${seed}r${i}`) * 1.3} fill={colour}
      opacity={0.35 + 0.4 * random(`${seed}o${i}`) + 0.15 * Math.sin(t * 1.3 + i)} />
  ))}</>;
}

/** A scalloped cartoon cloud: a flat base with round bumps and a thin outline. */
export function Cloud({x, y, s = 1, fill, line}: {x: number; y: number; s?: number; fill: string; line: string}) {
  const d = "M-62 0 C-84 0 -84 -26 -58 -27 C-60 -52 -22 -58 -12 -38 C2 -62 44 -54 40 -28 C70 -34 80 0 56 0 Z";
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d={d} fill={fill} stroke={line} strokeWidth={2 / s} strokeLinejoin="round" />
    <path d="M-46 -12 q14 -10 28 0 M10 -14 q12 -8 24 0" fill="none" stroke={line} strokeWidth={1.6 / s} strokeLinecap="round" opacity={0.7} />
  </g>;
}

export function CloudRow({y, fill, line, t, speed = 3, gap = 270, scale = 1, jitter = 24, seed = "cr", from = -300}: {y: number; fill: string;
  line: string; t: number; speed?: number; gap?: number; scale?: number; jitter?: number; seed?: string; from?: number}) {
  const n = Math.ceil((W1 - from + 300) / gap);
  const span = n * gap;
  return <>{Array.from({length: n}, (_, i) => {
    const x = ((((i * gap + t * speed)) % span) + span) % span + from;
    return <Cloud key={i} x={x} y={y + (random(`${seed}${i}`) - 0.5) * jitter} s={scale * (0.85 + 0.3 * random(`${seed}s${i}`))} fill={fill} line={line} />;
  })}</>;
}

/** Thin concentric ripple rings on a flat ground, in perspective. */
export function Ripples({cx, cy, rings, line, opacity = 0.4, scaleY = 0.2}: {cx: number; cy: number; rings: number; line: string; opacity?: number; scaleY?: number}) {
  return <>{Array.from({length: rings}, (_, i) => {
    const r = 70 + i * i * 9 + i * 80;
    return <ellipse key={i} cx={cx} cy={cy} rx={r * 1.9} ry={r * scaleY * 1.9} fill="none" stroke={line}
      strokeWidth={1 + i * 0.12} opacity={opacity * (1 - i / (rings + 2))} />;
  })}</>;
}

export function Streaks({y0, y1, n, colour, opacity, seed, t = 0}: {y0: number; y1: number; n: number; colour: string; opacity: number; seed: string; t?: number}) {
  return <>{Array.from({length: n}, (_, i) => {
    const k = random(`${seed}${i}`);
    const y = y0 + (y1 - y0) * k * k;
    const w = 120 + random(`${seed}w${i}`) * 520 * (0.4 + k);
    const x = ((random(`${seed}x${i}`) * 2000 + t * (2 + k * 6)) % 1900) - 400;
    return <rect key={i} x={x} y={y} width={w} height={1.2 + k * 1.8} fill={colour} opacity={opacity * (0.4 + 0.6 * k)} />;
  })}</>;
}

// ---------------------------------------------------------------- milk ocean

function MilkOcean({time, t, cam, children}: SettingProps) {
  const top = tone("#141a4a", time, 0.18), low = tone("#3b3f86", time, 0.2);
  const horizon = 330;
  const milk = tone("#f6f4f8", time, 0.1), milkFar = tone("#dcdbed", time, 0.12);
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="mo-sky" top={top} bottom={low} y1={horizon} />
      <Stars count={time === "day" ? 0 : 90} bottom={horizon - 40} t={t} seed="mo" />
      <ellipse cx={640} cy={horizon} rx={820} ry={70} fill={tone("#a9a6e8", time, 0.1)} opacity={0.22} />
      <ellipse cx={640} cy={horizon} rx={420} ry={26} fill="#f0ecff" opacity={0.2} />
    </Layer>
    <Layer cam={cam} depth={0.12}>
      <defs><linearGradient id="mo-sea" x1="0" y1="0" x2="0" y2="1"><stop stopColor={milkFar} /><stop offset="0.35" stopColor={milk} /><stop offset="1" stopColor={tone("#ffffff", time, 0.04)} /></linearGradient></defs>
      <rect x={W0} y={horizon} width={W1 - W0} height={900} fill="url(#mo-sea)" />
      <rect x={W0} y={horizon} width={W1 - W0} height={2.5} fill="#ffffff" opacity={0.7} />
      <Streaks y0={horizon + 6} y1={720} n={30} colour="#b4b0d4" opacity={0.35} seed="mo-s" t={t} />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <Ripples cx={640} cy={560} rings={8} line="#9c98bf" opacity={0.55} />
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="mo" />
  </>;
}

// ---------------------------------------------------------------- sky of clouds

function SkyClouds({time, t, cam, children}: SettingProps) {
  const horizon = 400;
  const top = tone("#161c52", time, 0.2), low = tone("#444a96", time, 0.2);
  const cloud = tone("#b9b3dc", time, 0.12), line = tone("#6f6aa6", time, 0.12);
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="sc-sky" top={top} bottom={low} y1={horizon} />
      <Stars count={time === "day" ? 0 : 80} bottom={horizon - 120} t={t} seed="sc" />
    </Layer>
    <Layer cam={cam} depth={0.1}>
      <CloudRow y={200} fill={cloud} line={line} t={t} speed={2} gap={330} scale={0.9} seed="sc1" from={-420} />
    </Layer>
    <Layer cam={cam} depth={0.3}>
      <CloudRow y={horizon - 14} fill={mix(cloud, "#dcd8f2", 0.3)} line={line} t={t} speed={3.5} gap={230} scale={1.15} jitter={14} seed="sc2" />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <rect x={W0} y={horizon} width={W1 - W0} height={900} fill={tone("#f5f3f7", time, 0.1)} />
      <rect x={W0} y={horizon} width={W1 - W0} height={3} fill="#ffffff" opacity={0.7} />
      <rect x={W0} y={horizon + 3} width={W1 - W0} height={50} fill="#d8d6ec" opacity={0.35} />
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="sc" />
  </>;
}

// ---------------------------------------------------------------- svarga (heaven)

function Spire({x, base, h, w, fill, shade, light}: {x: number; base: number; h: number; w: number; fill: string; shade: string; light: string}) {
  return <g>
    <path d={`M${x - w / 2} ${base} L${x - w / 2} ${base - h * 0.45} Q${x - w * 0.62} ${base - h * 0.62} ${x} ${base - h} Q${x + w * 0.62} ${base - h * 0.62} ${x + w / 2} ${base - h * 0.45} L${x + w / 2} ${base} Z`} fill={fill} />
    <path d={`M${x} ${base - h} Q${x + w * 0.62} ${base - h * 0.62} ${x + w / 2} ${base - h * 0.45} L${x + w / 2} ${base} L${x + 2} ${base} Z`} fill={shade} opacity={0.55} />
    {[0.2, 0.33, 0.46].map((f) => <rect key={f} x={x - w / 2 - 3} y={base - h * f} width={w + 6} height={4} fill={light} opacity={0.7} />)}
    <rect x={x - 1.5} y={base - h - 22} width={3} height={24} fill={fill} />
    <circle cx={x} cy={base - h - 24} r={4} fill={light} />
  </g>;
}

function SvargaFlat({time, t, cam, children}: SettingProps) {
  const horizon = 440;
  const top = tone("#f2b8a8", time, 0.1), low = tone("#fde7b8", time, 0.08);
  const gold = tone("#d9a441", time, 0.08), goldDark = tone("#a8741f", time, 0.1), goldLight = "#fff1b8";
  const cloudA = tone("#cdbfe8", time, 0.1), cloudB = tone("#e1d6f2", time, 0.08), line = tone("#8b7fb8", time, 0.1);
  const sunX = 640, sunY = 215;
  const rays = Array.from({length: 7}, (_, i) => {
    const a = (-78 + i * 26) * Math.PI / 180 + 0.012 * Math.sin(t * 0.4 + i);
    const a2 = a + 0.09;
    return `M${sunX} ${sunY} L${sunX + Math.sin(a) * 1500} ${sunY - Math.cos(a) * 1500} L${sunX + Math.sin(a2) * 1500} ${sunY - Math.cos(a2) * 1500} Z`;
  });
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="sv-sky" top={top} bottom={low} y1={horizon + 40} />
      <defs><radialGradient id="sv-sun"><stop stopColor="#fffbe6" /><stop offset="0.3" stopColor="#ffe9a0" stopOpacity={0.8} /><stop offset="1" stopColor="#ffd890" stopOpacity={0} /></radialGradient></defs>
      <g opacity={0.22}>{rays.map((d, i) => <path key={i} d={d} fill="#fffbe0" />)}</g>
      <circle cx={sunX} cy={sunY} r={330} fill="url(#sv-sun)" />
      <circle cx={sunX} cy={sunY} r={52} fill="#fffdf0" />
    </Layer>
    <Layer cam={cam} depth={0.14}>
      {[[70, 230, 62], [190, 160, 50], [330, 270, 70], [470, 190, 54], [810, 200, 54], [950, 280, 70], [1090, 170, 50], [1210, 240, 62]]
        .map(([x, h, w], i) => <Spire key={i} x={x} base={horizon + 10} h={h} w={w} fill={gold} shade={goldDark} light={goldLight} />)}
      <rect x={W0} y={horizon + 6} width={W1 - W0} height={10} fill={goldDark} opacity={0.5} />
    </Layer>
    <Layer cam={cam} depth={0.3}>
      <CloudRow y={horizon + 24} fill={cloudB} line={line} t={t} speed={2.5} gap={190} scale={1.5} jitter={12} seed="sv1" />
    </Layer>
    <Layer cam={cam} depth={0.55}>
      <CloudRow y={horizon + 78} fill={cloudA} line={line} t={t} speed={3.5} gap={210} scale={1.8} jitter={18} seed="sv2" />
      <rect x={W0} y={horizon + 64} width={W1 - W0} height={900} fill={cloudA} />
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="sv" strength={0.7} />
  </>;
}

// ---------------------------------------------------------------- dark forest

function Rays({t}: {t: number}) {
  return <g opacity={0.07}>{[260, 520, 800, 1010].map((x, i) =>
    <path key={x} d={`M${x} -60 L${x + 70 + 8 * Math.sin(t * 0.3 + i)} -60 L${x - 90} 620 L${x - 210} 620 Z`} fill="#b8e8b0" />)}</g>;
}

function ForestDark({time, t, cam, children}: SettingProps) {
  const ground = 600;
  const sky = tone("#08180f", time, 0.12), trunkA = tone("#0d2917", time, 0.1), trunkB = tone("#143a22", time, 0.1);
  const canopy = tone("#0a2216", time, 0.1);
  const trunks = (n: number, seed: string, c1: string, c2: string, wmin: number, wmax: number) => Array.from({length: n}, (_, i) => {
    const x = -120 + (i + random(`${seed}${i}`) * 0.6) * (1500 / n);
    const w = wmin + random(`${seed}w${i}`) * (wmax - wmin);
    return <g key={i}><rect x={x} y={-100} width={w} height={ground + 120} fill={i % 2 ? c1 : c2} />
      <rect x={x + w * 0.65} y={-100} width={w * 0.35} height={ground + 120} fill="#000" opacity={0.18} /></g>;
  });
  const flowers = Array.from({length: 22}, (_, i) => {
    const x = random(`ff${i}`) * 1500 - 120, y = ground + 18 + random(`fy${i}`) * 120;
    const c = ["#f3d36b", "#f2a9c8", "#ffffff", "#f3d36b"][i % 4];
    return <g key={i} transform={`translate(${x} ${y})`}>
      <circle r={3 + (y - ground) / 40} fill={c} opacity={0.9} />
      <circle r={9} fill={c} opacity={0.12} />
    </g>;
  });
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="fd-sky" top={mix(sky, "#000000", 0.35)} bottom={mix(sky, "#2f6a3f", 0.25)} y1={ground} />
      <defs><radialGradient id="fd-glow" cx="0.5" cy="0.35" r="0.6"><stop stopColor="#7fbf8a" stopOpacity={0.16} /><stop offset="1" stopColor="#7fbf8a" stopOpacity={0} /></radialGradient></defs>
      <rect x={W0} y={-100} width={W1 - W0} height={ground} fill="url(#fd-glow)" />
    </Layer>
    <Layer cam={cam} depth={0.2}>{trunks(26, "ft1", mix(trunkA, sky, 0.4), mix(trunkB, sky, 0.5), 30, 60)}</Layer>
    <Layer cam={cam} depth={0.45}>
      <g opacity={0.9}>{trunks(14, "ft2", trunkA, trunkB, 50, 90)}</g>
      <Rays t={t} />
    </Layer>
    <Layer cam={cam} depth={0.8}>
      {Array.from({length: 18}, (_, i) => <ellipse key={i} cx={-100 + i * 85 + random(`cn${i}`) * 30} cy={-10 + random(`cm${i}`) * 50} rx={70} ry={52 + random(`cr${i}`) * 26} fill={canopy} />)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#1c1a0b", time, 0.08)} />
      <rect x={W0} y={ground} width={W1 - W0} height={4} fill="#3b5a26" opacity={0.7} />
      {flowers}
      {Array.from({length: 14}, (_, i) => {
        const fx = (random(`fl${i}`) * 1300 + 40 * Math.sin(t * 0.3 + i)), fy = 250 + random(`fq${i}`) * 330 + 10 * Math.sin(t * 0.5 + i * 2);
        return <g key={i}><circle cx={fx} cy={fy} r={2.2} fill="#f6ec9a" opacity={0.5 + 0.5 * Math.sin(t * 2 + i)} /><circle cx={fx} cy={fy} r={7} fill="#f6ec9a" opacity={0.08} /></g>;
      })}
      {children}
    </Layer>
    <FlatOverlay id="fd" strength={1.1} />
  </>;
}

// ---------------------------------------------------------------- cosmic void

function CosmicVoid({time, t, cam, children}: SettingProps) {
  const ground = 600;
  // Deep violet with long smoky swirl bands, as in the Halahala shots of the reference, kept rich rather than
  // black: a vivid violet glow low in the frame lights the swirls.
  const top = tone("#120838", time, 0.03), mid = tone("#2a1462", time, 0.04);
  const band = (i: number) => {
    const y = 90 + i * 78, a = 26 + 18 * (i % 3), ph = i * 1.7 + t * 0.07;
    let d = `M${W0} ${y}`;
    for (let x = W0; x <= W1; x += 160) d += ` Q${x + 80} ${y + Math.sin(ph + x / 260) * a * 2} ${x + 160} ${y + Math.sin(ph + (x + 160) / 260) * a}`;
    return d;
  };
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="cv-sky" top={top} bottom={mid} y1={ground} />
      <defs>
        <radialGradient id="cv-glow" cx="0.5" cy="0.6" r="0.55"><stop stopColor="#8a44e0" stopOpacity={0.42} /><stop offset="1" stopColor="#5a2f8a" stopOpacity={0} /></radialGradient>
        <filter id="cv-smoke" x="-5%" y="-50%" width="110%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>
      <rect x={W0} y={-300} width={W1 - W0} height={1100} fill="url(#cv-glow)" />
      <g filter="url(#cv-smoke)" fill="none" strokeLinecap="round">
        {Array.from({length: 7}, (_, i) => <path key={i} d={band(i)} stroke={i % 2 ? "#3a1f80" : "#1e0f4e"}
          strokeWidth={34 + 12 * (i % 3)} opacity={0.55} />)}
      </g>
    </Layer>
    <Layer cam={cam} depth={0.12}>
      {Array.from({length: 9}, (_, i) => {
        const r = 150 + i * 96;
        return <ellipse key={i} cx={640} cy={430} rx={r * 1.6} ry={r * 0.42} fill="none" stroke="#7a5aa8"
          strokeWidth={1.2} opacity={0.16 * (1 - i / 10)} transform={`rotate(${Math.sin(t * 0.08 + i) * 1.2} 640 430)`} />;
      })}
      <Stars count={60} bottom={620} t={t} colour="#bfa8e8" seed="cv" />
    </Layer>
    <Layer cam={cam} depth={0.4}>
      {Array.from({length: 26}, (_, i) => <circle key={i} cx={((random(`dx${i}`) * 1700 - 200 + t * (2 + (i % 4))) % 1700)} cy={random(`dy${i}`) * 700}
        r={1.2 + random(`dr${i}`) * 2.2} fill="#a98ad6" opacity={0.08 + 0.14 * random(`do${i}`)} />)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill="#020106" opacity={0.7} />
      <ellipse cx={640} cy={ground + 6} rx={900} ry={26} fill="#7a50b8" opacity={0.07} />
      {children}
    </Layer>
    <FlatOverlay id="cv" strength={1.2} />
  </>;
}

// ---------------------------------------------------------------- asura camp

function Tent({x, base, s, fill, flag, t, i}: {x: number; base: number; s: number; fill: string; flag: string; t: number; i: number}) {
  const w = 3 * Math.sin(t * 3 + i);
  return <g transform={`translate(${x} ${base}) scale(${s})`}>
    <path d="M-70 0 L0 -86 L70 0 Z" fill={fill} />
    <path d="M0 -86 L70 0 L8 0 Z" fill="#000000" opacity={0.25} />
    <path d="M-14 0 L0 -34 L14 0 Z" fill="#000000" opacity={0.45} />
    <rect x={-1.5} y={-122} width={3} height={38} fill={fill} />
    <path d={`M1.5 -122 q18 ${-4 + w} 34 ${w} q-14 ${8 + w} -34 10 Z`} fill={flag} />
  </g>;
}

function AsuraCamp({time, t, cam, children}: SettingProps) {
  const ground = 610;
  const top = tone("#3c0a14", time, 0.1), low = tone("#b0402a", time, 0.1);
  const mount = tone("#1a0a0e", time, 0.05), tent = tone("#43181c", time, 0.05);
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="ac-sky" top={top} bottom={low} y1={ground - 120} />
      <defs><radialGradient id="ac-sun"><stop stopColor="#ffb25a" stopOpacity={0.55} /><stop offset="1" stopColor="#ff7a3a" stopOpacity={0} /></radialGradient></defs>
      <circle cx={880} cy={400} r={300} fill="url(#ac-sun)" />
      <circle cx={880} cy={400} r={46} fill="#ffb868" opacity={0.85} />
      <Streaks y0={40} y1={300} n={9} colour="#e47a52" opacity={0.18} seed="ac-s" t={t} />
    </Layer>
    <Layer cam={cam} depth={0.18}>
      <path d="M-480 470 L-300 380 L-170 430 L40 250 L190 360 L300 330 L520 440 L700 300 L850 380 L1010 200 L1180 380 L1330 330 L1500 430 L1760 360 V620 H-480 Z" fill={mount} />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <rect x={W0} y={ground - 30} width={W1 - W0} height={200} fill={mix(mount, "#3a1612", 0.4)} />
      {[70, 280, 490, 790, 1000, 1210].map((x, i) => <Tent key={x} x={x} base={ground - 24} s={1.25 + 0.15 * (i % 2)} fill={tent} flag="#f08a2e" t={t} i={i} />)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#1a0b0d", time, 0.05)} />
      <rect x={W0} y={ground} width={W1 - W0} height={3} fill="#e0603a" opacity={0.5} />
      {children}
      {Array.from({length: 32}, (_, i) => {
        const life = ((t * (0.05 + 0.06 * random(`es${i}`)) + random(`em${i}`)) % 1);
        const x = random(`ex${i}`) * 1300 + 30 * Math.sin(t + i), y = 700 - life * 600;
        return <circle key={i} cx={x} cy={y} r={1.4 + 2 * random(`er${i}`)} fill={i % 3 ? "#ff9a3c" : "#ffd27a"} opacity={0.85 * Math.sin(life * Math.PI)} />;
      })}
    </Layer>
    <FlatOverlay id="ac" strength={1.1} />
  </>;
}

export const FLAT_PLACES: Record<string, Setting> = {
  "milk-ocean": {ground: 620, eras: ANCIENT, name: "Ocean of Milk", traditions: ["Indian"], tags: ["ocean", "sea", "milk", "churning"], Draw: MilkOcean,
    description: "Flat cut-out look: the cosmic ocean of milk, a pure white ocean with thin ripple rings under a starry indigo night sky. For the churning of the ocean, Vishnu on the waters and any ocean-of-milk or primordial sea scene (people can stand on it)"},
  "sky-clouds": {ground: 620, eras: ANCIENT, name: "Starry Sky of Clouds", tags: ["sky", "clouds", "stars", "night"], Draw: SkyClouds,
    description: "Flat cut-out look: an indigo starry sky with a row of lavender cartoon clouds on the horizon and plain white ground; for gods in the heavens above the world, divine announcements, prayers and the sky at night"},
  "svarga-flat": {ground: 610, eras: ANCIENT, name: "Svarga, Golden Heaven", traditions: ["Indian"], tags: ["heaven", "gods", "clouds"], Draw: SvargaFlat,
    description: "Flat cut-out look: heaven (Svarga, Indra's court) with a pale pink-gold sky, a bright sun with rays, tall golden spires and lavender clouds in front; for the gods' assembly, Indra, devas and anyone in heaven or paradise"},
  "forest-dark": {ground: 600, eras: ANCIENT, name: "Dark Forest", traditions: ["Indian"], tags: ["forest", "sage", "night"], Draw: ForestDark,
    description: "Flat cut-out look: a dark green forest of tall tree trunks over a dark ground with tiny glowing flowers and fireflies; for sages, hermits, curses, wandering in the woods and the wild"},
  "cosmic-void": {ground: 600, eras: ANCIENT, name: "Cosmic Void", tags: ["monster", "poison", "dark", "cosmos"], Draw: CosmicVoid,
    description: "Flat cut-out look: near-black purple space with faint swirling rings and drifting dust; for monsters, poison, primordial darkness, destruction and cosmic dread"},
  "asura-camp": {ground: 610, eras: ANCIENT, name: "Asura Camp", traditions: ["Indian"], tags: ["asura", "demon", "war", "camp"], Draw: AsuraCamp,
    description: "Flat cut-out look: a deep red dusk, a black mountain silhouette and a row of dark tents with orange flags and drifting embers; for the asuras, demons, armies gathering and war councils"},
};

// Greek flat worlds (flat-places-greek) register themselves here; that file only uses helpers from this one.
import {GREEK_FLAT_PLACES} from "./flat-places-greek";
Object.assign(FLAT_PLACES, GREEK_FLAT_PLACES);
// Norse flat worlds live in flat-norse.tsx (added here so the engine sees one table).
Object.assign(FLAT_PLACES, NORSE_FLAT_PLACES);
// Diagram, top-down, underwater, nebula and festival worlds live in shot-places.tsx.
import {SHOT_PLACES} from "./shot-places";
Object.assign(FLAT_PLACES, SHOT_PLACES);
