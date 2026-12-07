import React from "react";
import {mix} from "./palette";
import type {PropShape} from "./props";

/**
 * Seats for a front-facing meditating or enthroned figure in the style of the reference: a lotus with its petals
 * opening round the seat, a serpent coiled into a couch under its own hood, and a tall gilded throne with a halo
 * arch. Each has a "seat" part where a sitting, lotus or kneeling figure rests (set `on` to the prop's id).
 */

const lotusSeat: PropShape = {
  height: 40, width: 260, eras: ["ancient", "medieval"],
  description: "a lotus seat: a wide open pink lotus with layered petals and a gold centre, for a meditating or cross-legged god to sit on (pose lotus, on it)",
  parts: {seat: {x: 0, y: -34}},
  Draw: ({p}) => {
    const pink = mix(p.cloth.pink, p.cloth.red, 0.15), deep = mix(pink, p.cloth.red, 0.35), pale = mix(pink, "#fff4f4", 0.55);
    const petal = (a: number, len: number, w: number, fill: string, k: string) => <path key={k}
      transform={`translate(0 -22) rotate(${a}) scale(1 0.62)`} d={`M0 0 C${w} ${-len * 0.3} ${w * 0.7} ${-len * 0.85} 0 ${-len} C${-w * 0.7} ${-len * 0.85} ${-w} ${-len * 0.3} 0 0Z`}
      fill={fill} stroke={deep} strokeWidth={3} strokeLinejoin="round" />;
    return <g>
      <ellipse cx={0} cy={2} rx={130} ry={9} fill={p.shadow} opacity={0.25} />
      {[-84, -62, -40, 40, 62, 84].map((a, i) => petal(a, 160, 40, deep, `b${i}`))}
      {[-74, -50, -26, 0, 26, 50, 74].map((a, i) => petal(a, 148, 38, pink, `m${i}`))}
      {[-40, -18, 0, 18, 40].map((a, i) => petal(a, 124, 32, pale, `f${i}`))}
      <ellipse cx={0} cy={-31} rx={78} ry={9} fill={p.cloth.gold} stroke={mix(p.cloth.gold, p.night, 0.4)} strokeWidth={3} />
    </g>;
  },
};

const serpentSeat: PropShape = {
  height: 70, width: 340, eras: ["ancient", "medieval"],
  description: "a seat of coiled serpent: wide green coils round a flat gold-edged cushion, with a five-headed hood fanned behind, for a god or king to sit on (Vishnu on Shesha, a naga throne)",
  parts: {seat: {x: 0, y: -52}},
  Draw: ({p, t}) => {
    const body = mix("#1f7a58", p.cloth.green, 0.3), dark = mix(body, p.night, 0.5), lit = mix(body, "#cdf7d6", 0.3);
    const ring = (rx: number, cy: number, w: number) => <g fill="none" strokeLinecap="round">
      <path d={`M${-rx} ${cy} A${rx} 20 0 0 0 ${rx} ${cy}`} stroke={dark} strokeWidth={w + 6} />
      <path d={`M${-rx} ${cy} A${rx} 20 0 0 0 ${rx} ${cy}`} stroke={body} strokeWidth={w} />
      <path d={`M${-rx + 14} ${cy + 2} A${rx} 20 0 0 0 ${rx - 14} ${cy + 2}`} stroke={lit} strokeWidth={3} opacity={0.6} />
    </g>;
    return <g>
      {[-2, -1, 0, 1, 2].map(k => {
        const a = k * 0.5, sway = Math.sin(t * 1.3 + k) * 3;
        return <g key={k} transform={`translate(${Math.sin(a) * 118} ${-120 - Math.cos(a) * 58 + Math.abs(k) * 20 + sway})`}>
          <circle r={30} fill={dark} /><circle r={26} fill={body} stroke={dark} strokeWidth={3} />
          {[-1, 1].map(s => <ellipse key={s} cx={s * 9} cy={-3} rx={4} ry={6} fill="#ffd34a" stroke={dark} strokeWidth={1.4} />)}
          <path d="M-10 12 Q0 18 10 12" stroke={dark} strokeWidth={2.4} fill="none" />
        </g>;
      })}
      <path d="M-110 -52 C-130 -130 -60 -178 0 -178 C60 -178 130 -130 110 -52Z" fill={dark} />
      {ring(160, -20, 34)}
      {ring(128, -44, 30)}
      <ellipse cx={0} cy={-56} rx={96} ry={13} fill={p.cloth.red} stroke={p.cloth.gold} strokeWidth={4} />
    </g>;
  },
};

const haloThrone: PropShape = {
  height: 70, width: 220, eras: ["ancient", "medieval"],
  description: "a tall gilded throne with a round halo arch behind the sitter and a red cushion, for an enthroned god or king shown from the front (pose sit, on it)",
  parts: {seat: {x: 0, y: -62}},
  Draw: ({p}) => {
    const gold = p.cloth.gold, dark = mix(gold, p.night, 0.4), red = p.cloth.red;
    return <g>
      <ellipse cx={0} cy={2} rx={110} ry={8} fill={p.shadow} opacity={0.25} />
      <circle cx={0} cy={-190} r={118} fill={gold} stroke={dark} strokeWidth={5} />
      <circle cx={0} cy={-190} r={96} fill={mix(gold, "#fff0b0", 0.4)} opacity={0.5} />
      <circle cx={0} cy={-190} r={104} fill="none" stroke={dark} strokeWidth={2.5} strokeDasharray="2 8" strokeLinecap="round" />
      <path d="M-98 -60 V-150 Q-98 -170 -76 -170 H-60 V-60Z M98 -60 V-150 Q98 -170 76 -170 H60 V-60Z" fill={gold} stroke={dark} strokeWidth={4} />
      <rect x={-100} y={-70} width={200} height={26} rx={6} fill={red} stroke={dark} strokeWidth={4} />
      <rect x={-108} y={-48} width={216} height={48} rx={5} fill={gold} stroke={dark} strokeWidth={4} />
      {[-72, -36, 0, 36, 72].map(x => <path key={x} d={`M${x - 10} -10 Q${x} -36 ${x + 10} -10`} fill="none" stroke={dark} strokeWidth={3} />)}
      {[-100, 100].map(x => <circle key={x} cx={x} cy={-176} r={8} fill={red} stroke={dark} strokeWidth={3} />)}
    </g>;
  },
};

export const LOTUS_PROPS: Record<string, PropShape> = {"lotus-seat": lotusSeat, "serpent-seat": serpentSeat, "halo-throne": haloThrone};
