import React from "react";
import type {PropShape} from "./props";
import {mix, type Palette} from "./palette";

export function Banner({colour, pole, t}: {colour: string; pole: string; t: number}) {
  const flutter = 4 * Math.sin(t * 4);
  return <g>
    <path d="M-3 0 V-198 L0 -208 L3 -198 V0 Z" fill={pole} />
    <path d={`M2 -192 Q34 ${-201 + flutter} 78 -187 L65 -173 L80 -158 Q43 ${-172 + flutter} 2 -160 Z`}
      fill={colour} />
  </g>;
}

export function ArmySilhouettes({colour, banner, t}: {colour: string; banner: string; t: number}) {
  return <g>
    {[0, 1, 2].map((row) => <g key={row} transform={`translate(${row * 7} ${row * 17 - 34})`}
      opacity={0.48 + row * 0.26}>
      {Array.from({length: 19}, (_, i) => {
        const stagger = (i * 7 + row * 3) % 8;
        return <g key={i} transform={`translate(${i * 18 - 168} ${-stagger})`} fill={colour}>
          <path d="M4 0 V-57 L6 -64 L8 -57 V0 Z" />
          <circle cx={-4} cy={-37} r={5} />
          <path d="M-9 -31 L1 -31 L5 -13 H0 L-1 0 H-5 L-6 -13 L-9 0 H-13 Z" />
        </g>;
      })}
    </g>)}
    <g transform="translate(-130 -16) scale(.62)">
      <Banner colour={banner} pole={colour} t={t} />
    </g>
    <g transform="translate(87 -8) scale(.54)">
      <Banner colour={banner} pole={colour} t={t + 1} />
    </g>
  </g>;
}

export function BrokenWheel({p}: {p: Palette}) {
  const wood = mix(p.cloth.brown, p.clay, 0.24);
  const rim = mix(wood, p.cloth.bronze, 0.42);
  return <g>
    <ellipse cy={-3} rx={58} ry={7} fill={p.shadow} opacity={0.2} />
    <g transform="translate(-5 -35) rotate(-22) scale(1 .77)">
      <path d="M21 -42 A46 46 0 1 0 45 -10 L35 -12 A36 36 0 1 1 17 -33 Z" fill={rim} />
      {[-130, -85, 1, 54, 101, 146, 185].map((angle) =>
        <rect key={angle} x={0} y={-2.5} width={38} height={5} transform={`rotate(${angle})`} fill={wood} />)}
      <path d="M0 -3 L19 -14 L27 -18 L22 -9 L0 5 Z" fill={wood} />
      <circle r={8} fill={p.cloth.bronze} />
    </g>
    <path d="M20 -7 L82 -15 L73 -8 L87 -8 L22 -2 Z" fill={wood} />
  </g>;
}

const ancient = ["ancient", "medieval"];

export const BATTLE_PROPS: Record<string, PropShape> = {
  "broken-chariot-wheel": {
    height: 74, width: 175, eras: ancient, parts: {},
    description: "Broken wooden chariot wheel with snapped rim, splintered spokes and a piece of axle on the ground. Battlefield wreckage or a damaged wagon.",
    Draw: ({p}) => <BrokenWheel p={p} />,
  },
  "gold-table": {
    height: 101, width: 136, eras: ancient, parts: {top: {x: 0, y: -57}, gold: {x: 0, y: -86}},
    description: "Heap of gold coins and ingots on a low wooden table for tributes, bribes, royal audiences and treasure offerings.",
    Draw: ({p}) => {
      const wood = mix(p.cloth.brown, p.clay, 0.3);
      const gold = p.cloth.gold;
      return <g>
        <ellipse cy={0} rx={67} ry={6} fill={p.shadow} opacity={0.18} />
        <path d="M-52 -49 H-42 L-45 0 H-55 Z M42 -49 H52 L55 0 H45 Z" fill={wood} />
        <rect x={-68} y={-57} width={136} height={12} fill={wood} />
        <rect x={-68} y={-57} width={136} height={4} fill={p.cloth.bronze} />
        <path d="M-47 -57 L-37 -70 L-23 -72 L-14 -87 L1 -88 L9 -101 L31 -99 L34 -83 L46 -72 L49 -57 Z" fill={gold} />
        <path d="M-17 -79 L10 -84 L20 -76 L-7 -71 Z M11 -99 L30 -98 L23 -90 L8 -91 Z"
          fill={mix(gold, p.bone, 0.6)} />
        {[-36, -24, 7, 32, 45].map((x, i) => <ellipse key={x} cx={x} cy={-62 - i % 2 * 5} rx={8} ry={3}
          fill={mix(gold, p.bone, 0.44)} />)}
      </g>;
    },
  },
  "war-banner": {
    height: 208, width: 160, eras: ancient, parts: {pole: {x: 0, y: -105}},
    description: "Tall war standard with a fluttering swallowtail banner on a spear-point pole for an army, battlement or chariot.",
    Draw: ({p, t}) => <Banner colour={p.cloth.red} pole={p.cloth.brown} t={t} />,
  },
  "army-silhouette": {
    height: 145, width: 364, eras: ancient, parts: {},
    description: "Distant army formation in several rows of miniature soldier silhouettes with spears and war banners. Place along the horizon behind the main cast.",
    Draw: ({p, t}) => <ArmySilhouettes colour={mix(p.shadow, p.stone, 0.25)} banner={p.cloth.red} t={t} />,
  },
};
