import React from "react";
import {random} from "remotion";
import {Layer, type SettingProps} from "./kit";
import {mix} from "./palette";
import type {Setting} from "./settings";
import {CloudRow, FlatOverlay, Gradient, Ripples, Stars, Streaks, W0, W1, tone} from "./flat-places";

/**
 * Flat cut-out Greek worlds in the manner of the other flat places: a few shapes, two to four tones and a strong
 * silhouette. Olympus in white marble and gold light, the Underworld by the black Styx, the Aegean in deep flat blue.
 */

/** A fluted marble column: shaft, a lit and a shaded side, a gold capital and base. */
function Column({x, base, h, w, stone, shade, gold}: {x: number; base: number; h: number; w: number; stone: string; shade: string; gold: string}) {
  const top = base - h;
  return <g>
    <rect x={x - w * 0.62} y={base - 12} width={w * 1.24} height={12} fill={shade} />
    <rect x={x - w / 2} y={top} width={w} height={h - 10} fill={stone} />
    <rect x={x + w * 0.1} y={top} width={w * 0.4} height={h - 10} fill={shade} opacity={0.55} />
    {[-0.28, -0.05, 0.18].map(f => <rect key={f} x={x + w * f} y={top + 14} width={1.8} height={h - 36} fill={shade} opacity={0.5} />)}
    <rect x={x - w * 0.66} y={top - 12} width={w * 1.32} height={14} fill={gold} />
    <rect x={x - w * 0.54} y={top + 1} width={w * 1.08} height={8} fill={shade} opacity={0.5} />
  </g>;
}

// ---------------------------------------------------------------- olympus

function OlympusFlat({time, t, cam, children}: SettingProps) {
  const ground = 610;
  const top = tone("#6fa8e0", time, 0.12), low = tone("#fbe8b6", time, 0.1);
  const stone = tone("#f6f0e2", time, 0.08), shade = tone("#d6cbb2", time, 0.1), gold = tone("#dba43e", time, 0.08);
  const far = tone("#c9d6ee", time, 0.1), cloudA = tone("#ffffff", time, 0.05), cloudB = tone("#e9eefc", time, 0.08);
  const line = tone("#a9b4d6", time, 0.1);
  const sunX = 640, sunY = 190;
  const rays = Array.from({length: 8}, (_, i) => {
    const a = (-84 + i * 24) * Math.PI / 180 + 0.01 * Math.sin(t * 0.4 + i), a2 = a + 0.08;
    return `M${sunX} ${sunY} L${sunX + Math.sin(a) * 1500} ${sunY - Math.cos(a) * 1500} L${sunX + Math.sin(a2) * 1500} ${sunY - Math.cos(a2) * 1500}Z`;
  });
  const cols = [150, 330, 510, 770, 950, 1130];
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="ol-sky" top={top} bottom={low} y1={ground} />
      <defs><radialGradient id="ol-sun"><stop stopColor="#fffdf0" /><stop offset="0.3" stopColor="#fff0b8" stopOpacity={0.8} /><stop offset="1" stopColor="#ffe08a" stopOpacity={0} /></radialGradient></defs>
      <g opacity={0.2}>{rays.map((d, i) => <path key={i} d={d} fill="#fffbe0" />)}</g>
      <circle cx={sunX} cy={sunY} r={300} fill="url(#ol-sun)" />
      <circle cx={sunX} cy={sunY} r={50} fill="#fffef4" />
      <Stars count={time === "night" ? 70 : 0} bottom={330} t={t} seed="ol" />
    </Layer>
    <Layer cam={cam} depth={0.12}>
      <path d={`M-480 480 L-300 400 L-120 440 L60 330 L240 430 L420 380 L560 450 L760 360 L940 440 L1100 340 L1300 430 L1500 380 L1760 470 V620 H-480Z`} fill={far} />
      <path d="M520 420 L640 340 L760 420Z" fill={mix(far, "#ffffff", 0.35)} />
    </Layer>
    <Layer cam={cam} depth={0.3}>
      <CloudRow y={ground - 120} fill={cloudB} line={line} t={t} speed={2} gap={240} scale={1.6} jitter={14} seed="ol1" />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <rect x={60} y={ground - 372} width={1160} height={26} fill={stone} />
      <rect x={60} y={ground - 346} width={1160} height={8} fill={shade} />
      <rect x={60} y={ground - 374} width={1160} height={5} fill={gold} />
      <path d={`M40 ${ground - 372} L640 ${ground - 470} L1240 ${ground - 372}Z`} fill={stone} />
      <path d={`M640 ${ground - 470} L1240 ${ground - 372} L640 ${ground - 372}Z`} fill={shade} opacity={0.35} />
      <path d={`M130 ${ground - 392} L640 ${ground - 468} L1150 ${ground - 392}`} fill="none" stroke={gold} strokeWidth={4} />
      <circle cx={640} cy={ground - 422} r={18} fill={gold} />
      <rect x={60} y={ground - 346} width={1160} height={346} fill={tone("#8fa6d8", time, 0.1)} opacity={0.75} />
      <rect x={60} y={ground - 346} width={1160} height={26} fill={shade} opacity={0.45} />
      {cols.map(x => <Column key={x} x={x} base={ground - 8} h={342} w={50} stone={stone} shade={shade} gold={gold} />)}
      <rect x={560} y={ground - 346} width={160} height={340} fill={mix(low, "#fff6d0", 0.5)} opacity={0.55} />
      <rect x={560} y={ground - 346} width={160} height={340} fill={gold} opacity={0.12} />
    </Layer>
    <Layer cam={cam} depth={0.7}>
      <CloudRow y={ground + 6} fill={cloudA} line={line} t={t} speed={3} gap={210} scale={1.7} jitter={16} seed="ol2" />
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#f2ead6", time, 0.06)} />
      <rect x={W0} y={ground} width={W1 - W0} height={5} fill={gold} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <path key={i} d={`M${-300 + i * 260} ${ground + 6} L${-420 + i * 340} 720`} stroke={shade} strokeWidth={1.6} opacity={0.5} />)}
      <rect x={W0} y={ground + 60} width={W1 - W0} height={2} fill={shade} opacity={0.5} />
      {children}
      {Array.from({length: 22}, (_, i) => {
        const x = random(`olx${i}`) * 1300 + 20 * Math.sin(t * 0.5 + i), y = ((random(`oly${i}`) * 700 - t * (6 + 6 * random(`ols${i}`))) % 700 + 700) % 700;
        return <circle key={i} cx={x} cy={y} r={1.4 + 1.6 * random(`olr${i}`)} fill="#fff4b8" opacity={0.35 + 0.3 * Math.sin(t * 1.4 + i)} />;
      })}
    </Layer>
    <FlatOverlay id="ol" strength={0.6} />
  </>;
}

// ---------------------------------------------------------------- underworld

function UnderworldFlat({time, t, cam, children}: SettingProps) {
  const ground = 610;
  const top = tone("#07060d", time, 0.04), mid = tone("#17142a", time, 0.06);
  const rock = tone("#0d0b18", time, 0.04), river = tone("#0f3a46", time, 0.06), riverLight = tone("#2d7f8a", time, 0.08);
  const stalactites = Array.from({length: 16}, (_, i) => {
    const x = -300 + i * 120 + random(`ux${i}`) * 60, h = 90 + random(`uh${i}`) * 150, w = 34 + random(`uw${i}`) * 40;
    return `M${x - w / 2} -40 L${x + w / 2} -40 L${x + (random(`uo${i}`) - 0.5) * 10} ${h}Z`;
  });
  const flowers = Array.from({length: 46}, (_, i) => {
    const x = random(`afx${i}`) * 1700 - 250, y = ground + 8 + random(`afy${i}`) * 100, s = 0.7 + (y - ground) / 120;
    return {x, y, s, i};
  });
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="uw-sky" top={top} bottom={mid} y1={ground - 120} />
      <defs><radialGradient id="uw-glow" cx="0.5" cy="0.62" r="0.55"><stop stopColor="#2d7f8a" stopOpacity={0.28} /><stop offset="1" stopColor="#2d7f8a" stopOpacity={0} /></radialGradient></defs>
      <rect x={W0} y={-200} width={W1 - W0} height={1000} fill="url(#uw-glow)" />
      <Stars count={40} bottom={300} t={t} colour="#9fe0e8" seed="uw" />
    </Layer>
    <Layer cam={cam} depth={0.14}>
      <path d={stalactites.join(" ")} fill={rock} />
      <path d="M-480 420 L-260 330 L-90 400 L120 300 L300 390 L560 330 L760 410 L1000 310 L1200 400 L1420 320 L1760 410 V600 H-480Z" fill={mix(rock, "#2a2347", 0.5)} />
      <g transform="translate(640 330)">
        <rect x={-120} y={-40} width={240} height={90} fill={mix(rock, "#3a2f5e", 0.5)} />
        <rect x={-150} y={-52} width={300} height={14} fill={mix(rock, "#3a2f5e", 0.7)} />
        <path d="M-120 -40 L0 -110 L120 -40Z" fill={mix(rock, "#3a2f5e", 0.4)} />
        <path d="M-40 50 V-6 Q0 -34 40 -6 V50Z" fill="#05040a" />
        {[-92, -62, 62, 92].map(x => <rect key={x} x={x - 7} y={-34} width={14} height={84} fill={mix(rock, "#4a3f78", 0.6)} />)}
        <circle cx={0} cy={-18} r={3} fill="#9fe0e8" opacity={0.7 + 0.3 * Math.sin(t * 2)} />
      </g>
    </Layer>
    <Layer cam={cam} depth={0.4}>
      <rect x={W0} y={ground - 130} width={W1 - W0} height={150} fill={river} />
      <rect x={W0} y={ground - 130} width={W1 - W0} height={3} fill={riverLight} opacity={0.8} />
      <Streaks y0={ground - 124} y1={ground + 14} n={26} colour={riverLight} opacity={0.5} seed="uw-s" t={t} />
      <Ripples cx={640} cy={ground - 54} rings={5} line={riverLight} opacity={0.35} scaleY={0.12} />
      <path d={`M-480 ${ground - 8} Q400 ${ground - 26} 1760 ${ground - 8} V${ground + 10} H-480Z`} fill={tone("#1a1630", time, 0.05)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={W0} y={ground} width={W1 - W0} height={500} fill={tone("#141126", time, 0.05)} />
      <rect x={W0} y={ground} width={W1 - W0} height={3} fill={riverLight} opacity={0.4} />
      {flowers.map(({x, y, s, i}) => <g key={i} transform={`translate(${x} ${y}) scale(${s})`} opacity={0.9}>
        <path d={`M0 0 Q${3 * Math.sin(t * 0.6 + i)} -22 ${(i % 3 - 1) * 4} -40`} stroke="#6f7a62" strokeWidth={1.6} fill="none" />
        {Array.from({length: 6}, (_, k) => <ellipse key={k} cx={(i % 3 - 1) * 4 + Math.cos(k * 1.047) * 5} cy={-42 + Math.sin(k * 1.047) * 5}
          rx={3.6} ry={1.7} transform={`rotate(${k * 60} ${(i % 3 - 1) * 4 + Math.cos(k * 1.047) * 5} ${-42 + Math.sin(k * 1.047) * 5})`}
          fill="#e8e4d6" stroke="#8d8a7c" strokeWidth={0.5} />)}
        <circle cx={(i % 3 - 1) * 4} cy={-42} r={2} fill="#f0d27a" />
      </g>)}
      {children}
      {Array.from({length: 14}, (_, i) => {
        const life = ((t * (0.04 + 0.04 * random(`sw${i}`)) + random(`sl${i}`)) % 1);
        const x = random(`sx${i}`) * 1300 + 40 * Math.sin(t * 0.5 + i), y = 560 - life * 420;
        return <g key={i} opacity={0.4 * Math.sin(life * Math.PI)}>
          <ellipse cx={x} cy={y} rx={9} ry={14} fill="#bfeff2" />
          <path d={`M${x - 9} ${y + 6} Q${x} ${y + 30} ${x + 9} ${y + 6}`} fill="#bfeff2" />
        </g>;
      })}
    </Layer>
    <FlatOverlay id="uw" strength={1.25} />
  </>;
}

// ---------------------------------------------------------------- aegean sea

function Island({x, base, w, h, rock, house, roof, dome}: {x: number; base: number; w: number; h: number; rock: string; house: string; roof: string; dome: string}) {
  return <g>
    <path d={`M${x - w / 2} ${base} Q${x - w * 0.3} ${base - h} ${x} ${base - h * 0.95} Q${x + w * 0.35} ${base - h} ${x + w / 2} ${base}Z`} fill={rock} />
    {[-0.28, -0.08, 0.12, 0.3].map((f, i) => <g key={i} transform={`translate(${x + w * f} ${base - h * (0.78 - Math.abs(f) * 0.6)})`}>
      <rect x={-9} y={-12} width={18} height={14} fill={house} />
      {i % 2 === 0 ? <path d="M-9 -12 A9 9 0 0 1 9 -12Z" fill={dome} /> : <rect x={-9} y={-14} width={18} height={3} fill={roof} />}
    </g>)}
  </g>;
}

function AegeanSeaFlat({time, t, cam, children}: SettingProps) {
  const horizon = 330, ground = 620;
  const skyTop = tone("#5aa6e6", time, 0.12), skyLow = tone("#d9eefa", time, 0.1);
  const seaTop = tone("#1c5fb0", time, 0.1), seaDeep = tone("#0f3c80", time, 0.12), seaLine = tone("#9ad0f4", time, 0.1);
  const white = tone("#f8f6ee", time, 0.06), rock = tone("#dad2bc", time, 0.08);
  const sand = tone("#ecdfbd", time, 0.08), sandDark = tone("#cdb98c", time, 0.1);
  const waves = Array.from({length: 38}, (_, i) => {
    const k = random(`aw${i}`), y = horizon + 14 + (ground - horizon - 40) * k * k, w = 30 + 80 * k;
    const x = ((random(`ax${i}`) * 1900 + t * (3 + 8 * k)) % 1800) - 300;
    return {x, y, w, k, i};
  });
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="ae-sky" top={skyTop} bottom={skyLow} y1={horizon} />
      <defs><radialGradient id="ae-sun"><stop stopColor="#fffef0" /><stop offset="0.4" stopColor="#fff2b0" stopOpacity={0.6} /><stop offset="1" stopColor="#ffe9a0" stopOpacity={0} /></radialGradient></defs>
      <circle cx={920} cy={150} r={230} fill="url(#ae-sun)" />
      <circle cx={920} cy={150} r={40} fill="#fffef4" />
      <Stars count={time === "night" ? 80 : 0} bottom={horizon - 20} t={t} seed="ae" />
      <CloudRow y={190} fill="#ffffff" line={tone("#a6c4e4", time, 0.1)} t={t} speed={1.5} gap={420} scale={0.8} jitter={26} seed="ae-c" from={-500} />
    </Layer>
    <Layer cam={cam} depth={0.1}>
      <path d={`M-480 ${horizon} L-200 ${horizon - 50} L-40 ${horizon - 22} L140 ${horizon - 70} L300 ${horizon - 20} V${horizon}Z`} fill={tone("#9bb8d8", time, 0.1)} opacity={0.8} />
      <Island x={1060} base={horizon + 2} w={300} h={64} rock={tone("#b9c6d8", time, 0.1)} house={white} roof={rock} dome={seaTop} />
    </Layer>
    <Layer cam={cam} depth={0.3}>
      <rect x={W0} y={horizon} width={W1 - W0} height={ground - horizon + 160} fill={seaTop} />
      <rect x={W0} y={horizon + 120} width={W1 - W0} height={ground} fill={seaDeep} opacity={0.55} />
      <rect x={W0} y={horizon} width={W1 - W0} height={2.5} fill="#ffffff" opacity={0.8} />
      <Island x={360} base={horizon + 34} w={420} h={96} rock={rock} house={white} roof={tone("#d9533d", time, 0.1)} dome={seaTop} />
      <Island x={800} base={horizon + 24} w={200} h={44} rock={rock} house={white} roof={rock} dome={seaTop} />
      <path d={`M${W0} ${horizon + 34} H${W1}`} stroke={white} strokeWidth={1} opacity={0.3} />
      {waves.map(({x, y, w, k, i}) => <path key={i} d={`M${x} ${y} q${w * 0.25} ${-5 - 4 * k} ${w * 0.5} 0 t${w * 0.5} 0`} fill="none" stroke={seaLine}
        strokeWidth={1.2 + k * 1.6} strokeLinecap="round" opacity={0.35 + 0.45 * k} />)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <path d={`M${W0} ${ground - 14} Q300 ${ground - 38} 700 ${ground - 16} T${W1} ${ground - 12} V${ground + 600} H${W0}Z`} fill={sand} />
      <path d={`M${W0} ${ground - 14} Q300 ${ground - 38} 700 ${ground - 16} T${W1} ${ground - 12}`} fill="none" stroke="#ffffff" strokeWidth={6} opacity={0.85} />
      <rect x={W0} y={ground + 40} width={W1 - W0} height={300} fill={sandDark} opacity={0.35} />
      {[200, 520, 940, 1180].map((x, i) => <ellipse key={x} cx={x} cy={ground + 28 + (i % 2) * 22} rx={26} ry={5} fill={sandDark} opacity={0.5} />)}
      {children}
    </Layer>
    <FlatOverlay id="ae" strength={0.55} />
  </>;
}

export const GREEK_FLAT_PLACES: Record<string, Setting> = {
  "olympus-flat": {ground: 610, eras: ["ancient", "medieval"], name: "Mount Olympus, Home of the Gods", traditions: ["Greek"], tags: ["olympus", "gods", "heaven", "clouds", "marble"], Draw: OlympusFlat,
    description: "Flat cut-out look: Mount Olympus, a pale blue and gold sky with a bright sun, a white marble temple of tall fluted columns with gold capitals standing on clouds, and a pale marble floor; for the Greek gods' assembly, Zeus's court, divine councils and anyone in the Greek heavens"},
  "underworld-flat": {ground: 610, eras: ["ancient", "medieval"], name: "The Underworld, Realm of Hades", traditions: ["Greek"], tags: ["underworld", "hades", "death", "river", "dark"], Draw: UnderworldFlat,
    description: "Flat cut-out look: the Greek Underworld, a near-black violet cavern with stalactites, the dark teal river Styx, the dim palace of Hades in the distance, pale asphodel flowers on the ground and drifting ghost wisps; for Hades, Persephone below, the dead, Charon, Cerberus, katabasis and any journey to the land of the dead"},
  "aegean-sea-flat": {ground: 620, eras: ["ancient", "medieval"], name: "The Aegean Sea", traditions: ["Greek"], tags: ["sea", "aegean", "islands", "ocean", "coast", "voyage"], Draw: AegeanSeaFlat,
    description: "Flat cut-out look: the deep blue Aegean under a bright sky, white wave strokes, white islands with whitewashed houses on the horizon and a pale sandy shore in front; for Poseidon, Greek sailors and voyages, Odysseus, Theseus, the shore, harbours and any Greek sea scene"},
};
