import React from "react";
import {random} from "remotion";
import {Layer, type SettingProps} from "./kit";
import {mix} from "./palette";
import type {Setting} from "./settings";
import {FlatOverlay, Gradient, Stars, tone, W0, W1} from "./flat-places";

/**
 * Flat cut-out Norse worlds in the manner of the Knowledge Stream reference: dark or pale gradient skies, a few
 * bold silhouettes, two to four tones and the shared paper grain (FlatOverlay): the world tree on a night sky, golden
 * Asgard under the rainbow bridge, the ice mountains of Jotunheim and a fjord between dark cliffs.
 */

const ANCIENT = ["ancient", "medieval"];

/** A cluster of overlapping round leaves, two tones with a bright rim. */
function LeafMass({x, y, r, dark, mid, lit, seed, t = 0}: {x: number; y: number; r: number; dark: string; mid: string; lit: string; seed: string; t?: number}) {
  const blobs = Array.from({length: 9}, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + random(`${seed}a${i}`);
    const d = r * (0.2 + 0.55 * random(`${seed}d${i}`));
    return {cx: x + Math.cos(a) * d * 1.25, cy: y + Math.sin(a) * d * 0.8, rr: r * (0.38 + 0.2 * random(`${seed}r${i}`))};
  });
  const sway = Math.sin(t * 0.5 + x * 0.01) * 2;
  return <g transform={`translate(${sway} 0)`}>
    {blobs.map((b, i) => <circle key={`d${i}`} cx={b.cx + 3} cy={b.cy + 5} r={b.rr} fill={dark} />)}
    {blobs.map((b, i) => <circle key={`m${i}`} cx={b.cx} cy={b.cy} r={b.rr} fill={mid} />)}
    {blobs.map((b, i) => <path key={`l${i}`} d={`M${b.cx - b.rr * 0.7} ${b.cy - b.rr * 0.3} A${b.rr * 0.8} ${b.rr * 0.8} 0 0 1 ${b.cx + b.rr * 0.2} ${b.cy - b.rr * 0.76}`}
      fill="none" stroke={lit} strokeWidth={3} strokeLinecap="round" opacity={0.75} />)}
  </g>;
}

// ---------------------------------------------------------------- Yggdrasil

type Pt = [number, number];

/** A tapering limb along a cubic curve: a filled shape from width w0 at the start to w1 at the end. */
function Limb({a, b, c, d, w0, w1, fill, lit, edge}: {a: Pt; b: Pt; c: Pt; d: Pt; w0: number; w1: number; fill: string; lit: string; edge: string}) {
  const at = (u: number): [Pt, Pt] => {
    const k = 1 - u;
    const x = k * k * k * a[0] + 3 * k * k * u * b[0] + 3 * k * u * u * c[0] + u * u * u * d[0];
    const y = k * k * k * a[1] + 3 * k * k * u * b[1] + 3 * k * u * u * c[1] + u * u * u * d[1];
    const dx = 3 * k * k * (b[0] - a[0]) + 6 * k * u * (c[0] - b[0]) + 3 * u * u * (d[0] - c[0]);
    const dy = 3 * k * k * (b[1] - a[1]) + 6 * k * u * (c[1] - b[1]) + 3 * u * u * (d[1] - c[1]);
    const n = Math.hypot(dx, dy) || 1;
    return [[x, y], [-dy / n, dx / n]];
  };
  const steps = 14;
  const left: string[] = [], right: string[] = [], rim: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, [p, nrm] = at(u), w = (w0 + (w1 - w0) * u) / 2;
    left.push(`${(p[0] + nrm[0] * w).toFixed(1)} ${(p[1] + nrm[1] * w).toFixed(1)}`);
    right.push(`${(p[0] - nrm[0] * w).toFixed(1)} ${(p[1] - nrm[1] * w).toFixed(1)}`);
    rim.push(`${(p[0] + nrm[0] * w * 0.45).toFixed(1)} ${(p[1] + nrm[1] * w * 0.45).toFixed(1)}`);
  }
  return <g>
    <path d={`M${left.join(" L")} L${right.reverse().join(" L")}Z`} fill={fill} stroke={edge} strokeWidth={2.4} strokeLinejoin="round" />
    <path d={`M${rim.join(" L")}`} fill="none" stroke={lit} strokeWidth={Math.max(2, w0 * 0.07)} strokeLinecap="round" opacity={0.55} />
  </g>;
}

function YggdrasilFlat({time, t, cam, children}: SettingProps) {
  const ground = 610;
  const top = tone("#070b26", time, 0.1), low = tone("#1d2f5c", time, 0.1);
  const bark = tone("#3a2438", time, 0.06), barkLit = tone("#7a5068", time, 0.08), barkEdge = tone("#170d1d", time, 0.05);
  const leafDark = tone("#0c3a3a", time, 0.08), leafMid = tone("#17806c", time, 0.1), leafLit = tone("#8ff0c0", time, 0.1);
  const goldDark = tone("#7a5418", time, 0.08), goldMid = tone("#d9a441", time, 0.08), goldLit = tone("#ffe9a0", time, 0.08);
  const earth = tone("#0b1624", time, 0.06);
  const limb = (a: Pt, b: Pt, c: Pt, d: Pt, w0: number, w1: number) =>
    <Limb a={a} b={b} c={c} d={d} w0={w0} w1={w1} fill={bark} lit={barkLit} edge={bark} />;
  const crowns: [number, number, number, boolean][] = [[170, 270, 100, false], [300, 120, 92, true], [1110, 270, 100, true], [980, 120, 92, false],
    [640, 40, 112, false], [470, 235, 78, true], [810, 235, 78, false], [540, 130, 66, false], [740, 130, 66, true]];
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="yg-sky" top={top} bottom={low} y1={ground} />
      <Stars count={time === "day" ? 20 : 130} bottom={ground - 140} t={t} seed="yg" colour="#e8f0ff" />
      <defs><radialGradient id="yg-glow" cx="0.5" cy="0.4" r="0.55"><stop stopColor="#7fe8c8" stopOpacity={0.3} /><stop offset="1" stopColor="#7fe8c8" stopOpacity={0} /></radialGradient></defs>
      <ellipse cx={640} cy={250} rx={640} ry={350} fill="url(#yg-glow)" />
      {[[110, 90, 20], [1180, 150, 26], [90, 380, 14], [1200, 400, 16], [420, 40, 10]].map(([x, y, r], i) =>
        <g key={i}><circle cx={x} cy={y} r={r * 2.4} fill="#9fd8ff" opacity={0.08} /><circle cx={x} cy={y} r={r} fill={i % 2 ? "#f5d98a" : "#a8d4ff"} opacity={0.8} />
          <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.4} fill="#ffffff" opacity={0.5} /></g>)}
    </Layer>
    <Layer cam={cam} depth={0.22}>
      {limb([640, 420], [630, 330], [660, 250], [640, 70], 76, 14)}
      {limb([640, 380], [560, 330], [440, 320], [300, 130], 58, 10)}
      {limb([640, 380], [720, 330], [840, 320], [980, 130], 58, 10)}
      {limb([620, 400], [500, 380], [330, 350], [170, 275], 56, 10)}
      {limb([660, 400], [780, 380], [950, 350], [1110, 275], 56, 10)}
      {limb([560, 340], [520, 300], [490, 270], [470, 238], 30, 8)}
      {limb([720, 340], [760, 300], [790, 270], [810, 238], 30, 8)}
      {crowns.map(([x, y, r, gold], i) => <LeafMass key={i} x={x} y={y} r={r} dark={gold ? goldDark : leafDark} mid={gold ? goldMid : leafMid}
        lit={gold ? goldLit : leafLit} seed={`yl${i}`} t={t} />)}
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <rect x={W0} y={ground - 22} width={W1 - W0} height={300} fill={earth} />
      {limb([610, ground - 6], [600, 540], [630, 470], [630, 410], 130, 70)}
      {limb([670, ground - 6], [680, 540], [650, 470], [650, 410], 130, 70)}
      <path d={`M560 ${ground - 6} C590 520 600 430 640 400 C680 430 690 520 720 ${ground - 6}Z`} fill={bark} />
      <path d="M648 420 C664 470 690 540 716 600 L700 604 C690 530 668 480 648 420Z" fill={barkEdge} opacity={0.45} />
      <path d="M612 450 q22 20 40 -2 q-18 -30 -40 2Z M600 540 q16 12 32 0 q-16 -22 -32 0Z" fill="#7fe8c8" opacity={0.28} />
      {[-1, 1].map(s => <g key={s}>
        {limb([640 + s * 60, ground - 20], [640 + s * 140, ground - 30], [640 + s * 220, ground + 6], [640 + s * 380, ground + 14], 54, 8)}
        {limb([640 + s * 40, ground - 50], [640 + s * 110, ground - 70], [640 + s * 190, ground - 50], [640 + s * 260, ground - 18], 34, 6)}
      </g>)}
      {Array.from({length: 22}, (_, i) => {
        const life = ((t * (0.04 + 0.04 * random(`yp${i}`)) + random(`yq${i}`)) % 1);
        return <circle key={i} cx={random(`yx${i}`) * 1300 + 24 * Math.sin(t * 0.6 + i)} cy={640 - life * 560} r={1.5 + 1.5 * random(`yr${i}`)}
          fill={i % 3 ? "#9ff0d0" : "#f5d98a"} opacity={0.8 * Math.sin(life * Math.PI)} />;
      })}
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#0a121c", time, 0.05)} />
      <rect x={W0} y={ground} width={W1 - W0} height={3} fill="#4cc6a6" opacity={0.5} />
      {children}
    </Layer>
    <FlatOverlay id="yg" strength={1.1} />
  </>;
}

// ---------------------------------------------------------------- Asgard

function HallRoof({x, base, w, h, fill, dark, gold, lit}: {x: number; base: number; w: number; h: number; fill: string; dark: string; gold: string; lit: string}) {
  const half = w / 2, eave = base - h * 0.34, tier = base - h * 0.66;
  return <g>
    <rect x={x - half * 0.82} y={eave} width={w * 0.82} height={base - eave} fill={dark} />
    {Array.from({length: 5}, (_, i) => <rect key={i} x={x - half * 0.78 + i * (w * 0.78 / 4.4)} y={eave + 4} width={9} height={base - eave} fill={fill} opacity={0.95} />)}
    <path d={`M${x - half} ${eave + 6} Q${x - half * 0.8} ${eave - 6} ${x - half * 0.62} ${tier} L${x + half * 0.62} ${tier} Q${x + half * 0.8} ${eave - 6} ${x + half} ${eave + 6} L${x + half * 0.9} ${eave + 14} L${x - half * 0.9} ${eave + 14}Z`} fill={fill} />
    <path d={`M${x - half * 0.62} ${tier} L${x - half * 0.36} ${tier - h * 0.12} Q${x - half * 0.2} ${base - h * 0.9} ${x} ${base - h} Q${x + half * 0.2} ${base - h * 0.9} ${x + half * 0.36} ${tier - h * 0.12} L${x + half * 0.62} ${tier}Z`} fill={fill} />
    <path d={`M${x} ${base - h} Q${x + half * 0.2} ${base - h * 0.9} ${x + half * 0.36} ${tier - h * 0.12} L${x + half * 0.62} ${tier} Q${x + half * 0.8} ${eave - 6} ${x + half} ${eave + 6} L${x + half * 0.9} ${eave + 14} L${x} ${eave + 14}Z`} fill={dark} opacity={0.4} />
    <path d={`M${x - half * 0.7} ${tier + 12} H${x + half * 0.7} M${x - half * 0.3} ${tier - h * 0.1} H${x + half * 0.3}`} stroke={lit} strokeWidth={2.4} opacity={0.6} />
    {Array.from({length: 7}, (_, i) => <circle key={i} cx={x - half * 0.78 + i * (half * 1.56 / 6)} cy={eave + 3} r={8} fill={i % 2 ? gold : lit} stroke={dark} strokeWidth={1.6} />)}
    {[-1, 1].map(s => <path key={s} d={`M${x} ${base - h + 2} L${x + s * 20} ${base - h - 26} L${x + s * 25} ${base - h - 22} L${x + s * 6} ${base - h + 6}Z`} fill={lit} stroke={dark} strokeWidth={1.2} />)}
    <rect x={x - 17} y={base - h * 0.22} width={34} height={h * 0.22} rx={17} fill={tone("#2a1c0e", "day", 0)} opacity={0.8} />
  </g>;
}

function AsgardFlat({time, t, cam, children}: SettingProps) {
  const ground = 610, horizon = 470;
  const top = tone("#1b2a63", time, 0.1), mid = tone("#6a58a8", time, 0.1), low = tone("#f3b894", time, 0.08);
  const gold = tone("#f0b942", time, 0.06), goldDark = tone("#8f5f1a", time, 0.08), goldLit = "#fff0b0", roofDark = tone("#7a5420", time, 0.06);
  const stone = tone("#e9d6a8", time, 0.08), stoneDark = tone("#bfa66c", time, 0.08);
  const bands = ["#e8574f", "#f09a45", "#f6dc5c", "#6dc27a", "#5aa8e0", "#6a6ad2", "#a068c8"];
  const arc = (r: number) => `M${640 - r * 1.55} ${horizon + 40} A${r * 1.55} ${r} 0 0 1 ${640 + r * 1.55} ${horizon + 40}`;
  return <>
    <Layer cam={cam} depth={0}>
      <defs><linearGradient id="as-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor={top} /><stop offset="0.55" stopColor={mid} /><stop offset="1" stopColor={low} /></linearGradient></defs>
      <rect x={W0} y={-300} width={W1 - W0} height={horizon + 340} fill="url(#as-sky)" />
      <Stars count={time === "day" ? 0 : 70} bottom={260} t={t} seed="as" />
      {bands.map((c, i) => <path key={c} d={arc(330 - i * 17)} fill="none" stroke={c} strokeWidth={17.5} opacity={0.62} />)}
      <path d={arc(210)} fill="none" stroke="#ffffff" strokeWidth={4} opacity={0.12} />
    </Layer>
    <Layer cam={cam} depth={0.14}>
      <rect x={W0} y={horizon + 18} width={W1 - W0} height={500} fill={goldDark} />
      <HallRoof x={150} base={horizon + 20} w={230} h={190} fill={gold} dark={roofDark} gold={goldLit} lit={goldLit} />
      <HallRoof x={1130} base={horizon + 20} w={250} h={210} fill={gold} dark={roofDark} gold={goldLit} lit={goldLit} />
      <HallRoof x={640} base={horizon + 20} w={310} h={240} fill={gold} dark={roofDark} gold={goldLit} lit={goldLit} />
    </Layer>
    <Layer cam={cam} depth={0.4}>
      <rect x={W0} y={horizon + 16} width={W1 - W0} height={22} fill={goldDark} />
      <rect x={W0} y={horizon + 38} width={W1 - W0} height={900} fill={stone} />
      {Array.from({length: 16}, (_, i) => <rect key={i} x={-400 + i * 150} y={horizon + 40} width={4} height={160} fill={stoneDark} opacity={0.5} />)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#d9bf86", time, 0.06)} />
      <rect x={W0} y={ground} width={W1 - W0} height={4} fill="#fff2c4" opacity={0.7} />
      {children}
      {Array.from({length: 18}, (_, i) => {
        const life = ((t * (0.05 + 0.04 * random(`ap${i}`)) + random(`aq${i}`)) % 1);
        return <circle key={i} cx={random(`ax${i}`) * 1300} cy={620 - life * 520} r={1.4 + 1.6 * random(`ar${i}`)} fill="#ffe9a0" opacity={0.7 * Math.sin(life * Math.PI)} />;
      })}
    </Layer>
    <FlatOverlay id="as" strength={0.9} />
  </>;
}

// ---------------------------------------------------------------- Jotunheim

function IcePeak({x, base, h, w, fill, shadeC, snow}: {x: number; base: number; h: number; w: number; fill: string; shadeC: string; snow: string}) {
  const peak = {x: x + w * 0.04, y: base - h};
  return <g>
    <path d={`M${x - w / 2} ${base} L${x - w * 0.22} ${base - h * 0.55} L${x - w * 0.1} ${base - h * 0.62} L${peak.x} ${peak.y} L${x + w * 0.16} ${base - h * 0.6} L${x + w * 0.26} ${base - h * 0.66} L${x + w / 2} ${base}Z`} fill={fill} />
    <path d={`M${peak.x} ${peak.y} L${x + w * 0.16} ${base - h * 0.6} L${x + w * 0.26} ${base - h * 0.66} L${x + w / 2} ${base} L${x + w * 0.02} ${base}Z`} fill={shadeC} opacity={0.55} />
    <path d={`M${peak.x} ${peak.y} L${x - w * 0.1} ${base - h * 0.62} L${x - w * 0.02} ${base - h * 0.52} L${x + w * 0.06} ${base - h * 0.6} L${x + w * 0.12} ${base - h * 0.5} L${x + w * 0.16} ${base - h * 0.6}Z`} fill={snow} />
  </g>;
}

function JotunheimFlat({time, t, cam, children}: SettingProps) {
  const ground = 610;
  const top = tone("#8fb6d6", time, 0.12), low = tone("#e6f2fa", time, 0.1);
  const far = tone("#b4cfe4", time, 0.1), farS = tone("#8aa9c6", time, 0.1), mid = tone("#7fa2c4", time, 0.1), midS = tone("#4f7396", time, 0.1);
  const near = tone("#3f6286", time, 0.1), nearS = tone("#274560", time, 0.08), snow = tone("#f5fbff", time, 0.08);
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="jf-sky" top={top} bottom={low} y1={ground - 100} />
      <defs><radialGradient id="jf-sun"><stop stopColor="#ffffff" stopOpacity={0.9} /><stop offset="1" stopColor="#ffffff" stopOpacity={0} /></radialGradient></defs>
      <circle cx={900} cy={190} r={230} fill="url(#jf-sun)" opacity={0.55} />
      <circle cx={900} cy={190} r={38} fill="#ffffff" opacity={0.9} />
      <g opacity={0.28}>
        <path d="M-200 150 Q200 70 560 130 T1500 100 V160 Q1100 140 760 190 T-200 210Z" fill="#9fe8d8" />
        <path d="M-200 210 Q300 130 700 190 T1500 170 V190 Q1000 200 640 240 T-200 260Z" fill="#c8b8f0" opacity={0.7} />
      </g>
    </Layer>
    <Layer cam={cam} depth={0.1}>
      <rect x={W0} y={ground - 72} width={W1 - W0} height={500} fill={far} />
      {[[130, 260, 340], [470, 330, 400], [820, 280, 360], [1150, 340, 420]].map(([x, h, w], i) =>
        <IcePeak key={i} x={x} base={ground - 70} h={h} w={w} fill={far} shadeC={farS} snow={snow} />)}
    </Layer>
    <Layer cam={cam} depth={0.3}>
      <rect x={W0} y={ground - 22} width={W1 - W0} height={500} fill={mid} />
      {[[-20, 330, 440], [330, 270, 380], [690, 380, 470], [1070, 300, 420], [1340, 340, 400]].map(([x, h, w], i) =>
        <IcePeak key={i} x={x} base={ground - 20} h={h} w={w} fill={mid} shadeC={midS} snow={snow} />)}
    </Layer>
    <Layer cam={cam} depth={0.6}>
      {[[60, 150, 330], [620, 120, 360], [1180, 160, 340]].map(([x, h, w], i) =>
        <IcePeak key={i} x={x} base={ground + 30} h={h} w={w} fill={near} shadeC={nearS} snow={snow} />)}
      <rect x={W0} y={ground - 10} width={W1 - W0} height={400} fill={tone("#dcebf6", time, 0.08)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#eaf4fb", time, 0.08)} />
      <rect x={W0} y={ground} width={W1 - W0} height={4} fill="#ffffff" />
      <path d={`M-100 ${ground + 70} Q200 ${ground + 50} 500 ${ground + 80} T1000 ${ground + 70} T1500 ${ground + 84}`} fill="none" stroke="#b9d3e6" strokeWidth={3} opacity={0.7} />
      {children}
      {Array.from({length: 70}, (_, i) => {
        const speed = 0.04 + 0.08 * random(`js${i}`);
        const life = (t * speed + random(`jl${i}`)) % 1;
        return <circle key={i} cx={(random(`jx${i}`) * 1500 - 100 + 60 * life + 14 * Math.sin(t + i)) % 1400} cy={-20 + life * 760} r={1.4 + 2.2 * random(`jr${i}`)} fill="#ffffff" opacity={0.8} />;
      })}
    </Layer>
    <FlatOverlay id="jf" strength={0.8} />
  </>;
}

// ---------------------------------------------------------------- fjord

function Pines({x0, x1, base, h, fill, seed}: {x0: number; x1: number; base: number; h: number; fill: string; seed: string}) {
  const n = Math.floor((x1 - x0) / 26);
  return <>{Array.from({length: n}, (_, i) => {
    const x = x0 + i * 26 + random(`${seed}${i}`) * 12, k = 0.7 + random(`${seed}h${i}`) * 0.7, hh = h * k;
    return <path key={i} d={`M${x - 14} ${base} L${x - 8} ${base - hh * 0.4} L${x - 11} ${base - hh * 0.4} L${x - 5} ${base - hh * 0.7} L${x - 8} ${base - hh * 0.7} L${x} ${base - hh} L${x + 8} ${base - hh * 0.7} L${x + 5} ${base - hh * 0.7} L${x + 11} ${base - hh * 0.4} L${x + 8} ${base - hh * 0.4} L${x + 14} ${base}Z`} fill={fill} />;
  })}</>;
}

function FjordFlat({time, t, cam, children}: SettingProps) {
  const ground = 610, shore = 470;
  const top = tone("#4a6a92", time, 0.12), low = tone("#f0d6c0", time, 0.1);
  const cliffA = tone("#2a3a4e", time, 0.08), cliffB = tone("#1a2634", time, 0.06), mist = tone("#c8d8e6", time, 0.1);
  const water = tone("#3c6c90", time, 0.1), waterLow = tone("#1f405e", time, 0.1);
  const cliffPath = (side: -1 | 1) => side < 0
    ? `M-480 -200 H210 C300 -80 330 40 290 130 C250 220 330 300 300 ${shore} V${shore + 30} H-480Z`
    : `M1760 -200 H1070 C980 -60 940 60 990 150 C1030 240 950 320 975 ${shore} V${shore + 30} H1760Z`;
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="fj-sky" top={top} bottom={low} y1={shore} />
      <defs><radialGradient id="fj-sun"><stop stopColor="#fff4d8" stopOpacity={0.9} /><stop offset="1" stopColor="#fff4d8" stopOpacity={0} /></radialGradient></defs>
      <circle cx={640} cy={shore - 70} r={250} fill="url(#fj-sun)" opacity={0.6} />
      <circle cx={640} cy={shore - 70} r={34} fill="#fff8e6" />
    </Layer>
    <Layer cam={cam} depth={0.12}>
      <path d={`M300 ${shore} L420 250 L500 300 L580 190 L640 250 L720 200 L820 300 L900 240 L980 ${shore}Z`} fill={mix(mist, top, 0.35)} />
    </Layer>
    <Layer cam={cam} depth={0.32}>
      <path d={cliffPath(-1)} fill={cliffA} />
      <path d={cliffPath(1)} fill={cliffA} />
      <Pines x0={-200} x1={300} base={shore + 6} h={120} fill={cliffB} seed="fjl" />
      <Pines x0={950} x1={1500} base={shore + 6} h={120} fill={cliffB} seed="fjr" />
      <rect x={W0} y={shore - 24} width={W1 - W0} height={30} fill={mist} opacity={0.35} />
    </Layer>
    <Layer cam={cam} depth={0.55}>
      <defs><linearGradient id="fj-water" x1="0" y1="0" x2="0" y2="1"><stop stopColor={water} /><stop offset="1" stopColor={waterLow} /></linearGradient></defs>
      <rect x={W0} y={shore} width={W1 - W0} height={ground - shore + 40} fill="url(#fj-water)" />
      {Array.from({length: 18}, (_, i) => {
        const y = shore + 8 + (i / 18) * (ground - shore - 10), w = 60 + 140 * random(`fw${i}`);
        const x = ((random(`fx${i}`) * 1600 + t * (6 + i)) % 1700) - 300;
        return <rect key={i} x={x} y={y} width={w} height={1.6 + i * 0.12} fill="#cfe6f4" opacity={0.28} />;
      })}
      <g transform={`translate(700 ${shore + 34})`} fill="#101a26">
        <path d="M-120 -4 Q-70 24 0 24 Q70 24 120 -4 Q132 -34 118 -52 Q112 -44 108 -30 Q70 6 0 6 Q-70 6 -108 -30 Q-112 -44 -118 -52 Q-132 -34 -120 -4Z" />
        <path d="M-118 -52 q-10 -14 2 -20 q4 8 8 14Z" />
        <rect x={-3} y={-96} width={6} height={100} />
        <path d="M-64 -92 H64 V-26 H-64Z" fill="#b8453e" />
        <path d="M-32 -92 V-26 M0 -92 V-26 M32 -92 V-26" stroke="#ecd9b4" strokeWidth={9} />
        {Array.from({length: 6}, (_, i) => <circle key={i} cx={-84 + i * 34} cy={4} r={7} fill="#c9a452" stroke="#101a26" strokeWidth={2} />)}
      </g>
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#4a5848", time, 0.06)} />
      <path d={`M-480 ${ground} H1760 V${ground - 6} Q1100 ${ground - 22} 640 ${ground - 8} T-480 ${ground - 10}Z`} fill={tone("#5e7058", time, 0.06)} />
      <rect x={W0} y={ground} width={W1 - W0} height={3} fill="#b9c8a4" opacity={0.5} />
      {children}
    </Layer>
    <FlatOverlay id="fj" strength={1} />
  </>;
}

export const NORSE_FLAT_PLACES: Record<string, Setting> = {
  "yggdrasil-flat": {ground: 610, eras: ANCIENT, name: "Yggdrasil, the World Tree", traditions: ["Norse"], tags: ["tree", "world", "fate", "night", "cosmos"], Draw: YggdrasilFlat,
    description: "Flat cut-out look: Yggdrasil, a giant stylised world tree with a gnarled trunk, wide roots and glowing teal leaf clouds over a dark starry night sky with small worlds as glowing orbs; for the nine worlds, the Norns, creation, fate, Ragnarok and any scene at the world tree"},
  "asgard-flat": {ground: 610, eras: ANCIENT, name: "Asgard, Hall of the Gods", traditions: ["Norse"], tags: ["asgard", "gods", "hall", "rainbow", "bifrost"], Draw: AsgardFlat,
    description: "Flat cut-out look: Asgard with golden hall roofs hung with shields and dragon-prow gables under a twilight sky crossed by the rainbow bridge Bifrost, golden stone ground; for the Aesir gathered, Odin's court, Valhalla, Heimdall at the bridge and any scene in the gods' home"},
  "jotunheim-flat": {ground: 610, eras: ANCIENT, name: "Jotunheim, Land of Frost Giants", traditions: ["Norse"], tags: ["jotunheim", "giants", "ice", "snow", "mountain"], Draw: JotunheimFlat,
    description: "Flat cut-out look: pale blue ice mountains in layers with snowcaps, a washed-out sky with a faint aurora and falling snow over a white snowfield; for the frost giants, Utgard, Thrym, Ymir, Thor's journeys among giants and any harsh cold wilderness"},
  "fjord-flat": {ground: 610, eras: ANCIENT, name: "Norse Fjord", traditions: ["Norse"], tags: ["fjord", "sea", "coast", "longship", "water"], Draw: FjordFlat,
    description: "Flat cut-out look: a still fjord between steep dark cliffs with pine silhouettes, a pale dawn sky with a low sun and a longship on the water, grassy shore in front; for Vikings, voyages, landings, funerals by water and the coast of the north"},
};
