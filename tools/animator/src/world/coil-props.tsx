import React from "react";
import {mix} from "./palette";
import type {Palette} from "./palette";
import type {PropShape} from "./props";

/**
 * Coil-around set pieces and a dark entity, for any myth: a great serpent wrapped round a mountain or a pillar,
 * its head reared on one side and its tail running out on the other (the churning of the ocean, a naga round a
 * world-tree, a dragon round a column); and a dark mass with glowing eyes and a ragged grin (poison, a shadow
 * spirit, a night demon). Drawn about x = 0 on y = 0.
 */

const serpentColours = (p: Palette) => {
  const body = mix("#1f7a58", p.cloth.green, 0.3);
  return {body, dark: mix(body, p.night, 0.55), lit: mix(body, "#cdf7d6", 0.35), belly: mix(body, p.bone, 0.55), gold: p.cloth.gold};
};

function Stroke({d, w, c}: {d: string; w: number; c: ReturnType<typeof serpentColours>}) {
  return <g fill="none" strokeLinecap="round">
    <path d={d} stroke={c.dark} strokeWidth={w + 7} />
    <path d={d} stroke={c.body} strokeWidth={w} />
    <path d={d} stroke={c.lit} strokeWidth={w * 0.18} transform="translate(0 -6)" opacity={0.7} />
    <path d={d} stroke={c.dark} strokeWidth={w * 0.82} strokeDasharray="2 17" opacity={0.45} />
  </g>;
}

function CobraHead({c, p, t, flip}: {c: ReturnType<typeof serpentColours>; p: Palette; t: number; flip: 1 | -1}) {
  const sway = Math.sin(t * 1.4) * 4;
  return <g transform={`scale(${flip} 1)`}>
    <path d={`M0 0 C-4 -50 6 -90 ${10 + sway} -130`} fill="none" stroke={c.dark} strokeWidth={50} strokeLinecap="round" />
    <path d={`M0 0 C-4 -50 6 -90 ${10 + sway} -130`} fill="none" stroke={c.body} strokeWidth={42} strokeLinecap="round" />
    <g transform={`translate(${10 + sway} -150)`}>
      <path d="M-62 -4 C-70 -50 -20 -78 4 -78 C30 -78 74 -50 64 -4 C52 24 24 40 0 56 C-26 40 -52 24 -62 -4Z" fill={c.body} stroke={c.dark} strokeWidth={5} strokeLinejoin="round" />
      <path d="M-40 0 C-40 -34 -10 -52 4 -52 C22 -52 48 -34 44 0 C34 20 16 30 0 40 C-18 30 -32 20 -40 0Z" fill={c.belly} opacity={0.5} />
      <path d="M-30 -30 Q0 -64 34 -30" stroke={c.gold} strokeWidth={5} fill="none" strokeLinecap="round" />
      <ellipse cx={-3} cy={4} rx={26} ry={24} fill={c.body} stroke={c.dark} strokeWidth={4} />
      {[-1, 1].map(s => <g key={s} transform={`translate(${s * 12 - 3} -2)`}>
        <ellipse rx={7} ry={9} fill="#ffd34a" stroke={c.dark} strokeWidth={2} /><ellipse rx={2.2} ry={7} fill={p.night} />
      </g>)}
      <path d="M-3 22 V40 L-10 50 M-3 40 L4 50" stroke="#d62b3a" strokeWidth={3} fill="none" strokeLinecap="round" />
    </g>
  </g>;
}

function coiled(kind: "mountain" | "pillar", description: string): PropShape {
  return {
    height: 560, width: 1500, description, parts: {head: {x: -640, y: -150}, top: {x: 0, y: -520}}, eras: ["ancient", "medieval"],
    Draw: ({p, t}) => {
      const c = serpentColours(p);
      const levels = [0, 1, 2, 3];
      const cy = (i: number) => -60 - i * 100;
      const rx = (i: number) => kind === "mountain" ? 232 - (60 + i * 100) * 0.46 : 92;
      const ry = 24;
      const wob = (i: number) => Math.sin(t * 1.2 + i) * 2;
      const rock = mix(p.cloth.purple, p.stone, 0.45), rockDark = mix(rock, p.night, 0.45), moss = mix(p.cloth.green, rock, 0.45);
      const back = levels.map(i => `M${-rx(i)} ${cy(i)} A${rx(i)} ${ry} 0 0 1 ${rx(i)} ${cy(i) - 38 + wob(i)}`);
      const front = levels.map(i => `M${-rx(i)} ${cy(i)} A${rx(i)} ${ry} 0 0 0 ${rx(i)} ${cy(i) - 38 + wob(i)}`);
      const link = levels.slice(0, 3).map(i => `M${rx(i)} ${cy(i) - 38} C${rx(i) + 24} ${cy(i) - 56} ${-rx(i + 1) - 24} ${cy(i) - 30} ${-rx(i + 1)} ${cy(i + 1)}`);
      return <g>
        <ellipse cx={0} cy={4} rx={640} ry={16} fill={p.shadow} opacity={0.25} />
        {/* The coils at the back, then the mountain or pillar, then the coils at the front. */}
        {back.map((d, i) => <Stroke key={`b${i}`} d={d} w={28} c={c} />)}
        {kind === "mountain" ? <g>
          <path d="M-262 0 C-230 -150 -140 -310 -40 -430 C-10 -500 10 -530 28 -520 C60 -450 150 -280 200 -170 C230 -100 262 -40 262 0Z" fill={rock} stroke={rockDark} strokeWidth={5} strokeLinejoin="round" />
          <path d="M28 -520 C60 -450 150 -280 200 -170 C230 -100 262 -40 262 0 L110 0 C130 -140 90 -330 28 -520Z" fill={rockDark} opacity={0.5} />
          {[[-150, -120], [-80, -290], [50, -380], [140, -140], [-90, -60], [90, -50], [-30, -450]].map(([x, y], i) =>
            <ellipse key={i} cx={x} cy={y} rx={22 + (i % 3) * 8} ry={9} fill={moss} opacity={0.8} />)}
          <path d="M-40 -430 C-5 -495 12 -514 28 -520 C20 -470 0 -440 -40 -430Z" fill={mix(rock, "#ffffff", 0.35)} />
        </g> : <g>
          <path d="M-84 0 L-72 -440 Q0 -462 72 -440 L84 0Z" fill={rock} stroke={rockDark} strokeWidth={5} strokeLinejoin="round" />
          <path d="M20 -446 L84 0 L36 0 L10 -440Z" fill={rockDark} opacity={0.5} />
          <rect x={-100} y={-470} width={200} height={34} rx={8} fill={mix(p.cloth.gold, rockDark, 0.3)} stroke={rockDark} strokeWidth={4} />
        </g>}
        {link.map((d, i) => <Stroke key={`l${i}`} d={d} w={28} c={c} />)}
        {front.map((d, i) => <Stroke key={`f${i}`} d={d} w={32} c={c} />)}
        {/* The ends run out along the ground: the head and hood reared on the left, the tail tapering on the right. */}
        <Stroke d={`M${-rx(0)} ${cy(0)} C${-rx(0) - 60} ${cy(0) + 26} ${-rx(0) - 100} -20 -520 -24`} w={40} c={c} />
        <Stroke d={`M${rx(0)} ${cy(0) - 38} C${rx(0) + 80} ${cy(0) - 20} ${rx(0) + 150} -30 460 -20 C560 -18 620 -30 700 -48`} w={30} c={c} />
        <g transform="translate(-560 0) scale(1.5)"><CobraHead c={c} p={p} t={t} flip={-1} /></g>
      </g>;
    },
  };
}

const darkMass: PropShape = {
  height: 420, width: 640, eras: ["ancient", "medieval", "modern", "future"],
  description: "a dark entity: a huge black smoky mass with two burning violet eyes, a ragged grin of pale teeth and curling tendrils (poison, a shadow spirit, a night demon, dread), for any place",
  parts: {},
  Draw: ({t}) => {
    const blink = Math.max(0.15, Math.min(1, Math.abs(((t + 1.3) % 5.2) - 0.1) * 6));
    const wave = (k: number) => Math.sin(t * 0.9 + k) * 14;
    return <g>
      <defs>
        <radialGradient id="dm-body"><stop offset="0" stopColor="#1c1030" /><stop offset="0.7" stopColor="#0a0615" /><stop offset="1" stopColor="#05030c" /></radialGradient>
        <radialGradient id="dm-eye"><stop offset="0" stopColor="#f6e6ff" /><stop offset="0.3" stopColor="#c27bff" /><stop offset="1" stopColor="#c27bff" stopOpacity="0" /></radialGradient>
      </defs>
      <g fill="none" stroke="#0b0618" strokeLinecap="round">
        {[-1, 1].flatMap(s => [0, 1, 2].map(i => <path key={`${s}${i}`} strokeWidth={34 - i * 7}
          d={`M${s * (150 + i * 30)} ${-90 + i * 30} C${s * (260 + i * 50)} ${-60 + wave(i)} ${s * (330 + i * 40)} ${-150 + wave(i + 2)} ${s * (420 + i * 40)} ${-70 + i * 20 + wave(i + 4)}`} />))}
      </g>
      <path d={`M-300 0 C-330 -150 -250 -300 -120 -350 C-40 -400 60 -400 130 -350 C260 -300 330 -150 300 0Z`} fill="url(#dm-body)" />
      {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-250 + i * 62} ${-300 + Math.abs(i - 4) * 26} q${6 + wave(i) * 0.3} -34 18 -${50 + (i % 3) * 14}`}
        stroke="#0b0618" strokeWidth={22} fill="none" strokeLinecap="round" />)}
      {[-1, 1].map(s => <g key={s} transform={`translate(${s * 92} -255)`}>
        <ellipse rx={92} ry={62 * blink} fill="url(#dm-eye)" opacity={0.75} />
        <path d={`M${-s * 48} 0 Q${s * 4} ${-30 * blink} ${s * 56} ${-14 * blink} Q${s * 6} ${26 * blink} ${-s * 48} 0Z`} fill="#f4e4ff" />
        <ellipse cx={s * 6} cy={0} rx={7} ry={Math.max(2, 16 * blink)} fill="#2a0a44" />
      </g>)}
      <path d="M-120 -170 Q0 -130 120 -170 Q70 -100 0 -96 Q-70 -100 -120 -170Z" fill="#06030b" />
      {Array.from({length: 11}, (_, i) => {
        const x = -108 + i * 21.6, h = 20 + (i % 2) * 14 + (5 - Math.abs(i - 5)) * 1.5;
        return <path key={i} d={`M${x - 8} ${-162 + Math.abs(i - 5) * 2} L${x} ${-162 + h + Math.abs(i - 5) * 2} L${x + 8} ${-162 + Math.abs(i - 5) * 2}Z`} fill="#e9dff2" />;
      })}
      {Array.from({length: 14}, (_, i) => {
        const a = (t * 0.35 + i * 0.37) % 1;
        return <circle key={i} cx={-260 + ((i * 97) % 520) + 10 * Math.sin(t + i)} cy={-60 - a * 340} r={3 + (i % 3)} fill="#c27bff" opacity={0.7 * (1 - a)} />;
      })}
    </g>;
  },
};

export const COIL_PROPS: Record<string, PropShape> = {
  "coiled-mountain": coiled("mountain", "a mountain with a great green serpent wrapped round it in four coils, the head and hood reared at the left foot and the tail running out along the ground on the right (Vasuki on Mandara, any serpent round a peak)"),
  "coiled-pillar": coiled("pillar", "a tall pillar, world-tree or column with a great serpent wrapped round it, its head reared at the left and its tail on the right"),
  "dark-mass": darkMass,
};
