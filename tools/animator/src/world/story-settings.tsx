import React from "react";
import {Clouds, Dust, Ground, Layer, Ridge, Sky, Tree, type SettingProps} from "./kit";
import {mix} from "./palette";
import type {Setting} from "./settings";

const GROUND = 620;
const HISTORICAL = ["ancient", "medieval"];
const ALL_ERAS = [...HISTORICAL, "modern", "future"];

function Water({p, time, t, horizon}: Pick<SettingProps, "p" | "time" | "t"> & {horizon: number}) {
  const colour = time === "night" ? mix(p.deep, p.night, 0.55) : mix(p.jade, p.deep, 0.35);
  return <>
    <rect x={-400} y={horizon} width={2080} height={1000} fill={colour} />
    {Array.from({length: 56}, (_, i) => {
      const depth = (i * 31 % 59) / 59;
      const x = (i * 137 + t * (5 + depth * 16)) % 2000 - 360;
      const y = horizon + 6 + depth ** 2 * (770 - horizon);
      return <path key={i} d={`M${x} ${y} h${12 + depth * 60}`} stroke={p.bone}
        strokeWidth={1 + depth * 2} strokeLinecap="round" opacity={0.12 + depth * 0.23} />;
    })}
  </>;
}

function SeaCliff({p, time, t, cam, children}: SettingProps) {
  const rock = mix(p.stone, p.clay, 0.45);
  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={time} t={t} id="sea-cliff" sunX={1000} /><Clouds p={p} t={t} />
    </Layer>
    <Layer cam={cam} depth={0.3}>
      <Water p={p} time={time} t={t} horizon={378} />
      <path d="M930 378 l40 -17 47 -7 54 -34 91 20 62 -17 121 55 Z" fill={mix(p.mist, p.deep, 0.45)} />
      <path d="M833 565 l42 -58 25 -3 55 80 -103 7 Z" fill={mix(rock, p.deep, 0.65)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <path d="M-400 587 L1020 587 1260 620 1134 661 1102 760 -400 940 Z" fill={rock} />
      <path d="M-400 620 H1260 L1134 661 1102 760 -400 940 Z" fill={mix(rock, p.shadow, 0.42)} />
      <path d="M-250 675 L482 661 627 680 1118 659 M-200 719 L390 700 550 716 1106 704"
        stroke={rock} strokeWidth={8} opacity={0.55} fill="none" />
      {children}
    </Layer>
  </>;
}

function FjordShore({p, time, t, cam, children}: SettingProps) {
  const stone = mix(p.stone, p.deep, 0.6);
  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={time} t={t} id="fjord" tint={p.mist} sunX={702} /><Clouds p={p} t={t} />
    </Layer>
    <Layer cam={cam} depth={0.25}>
      <Ridge seed="fjord-far" base={465} height={220} colour={p.mist} sharp />
      <Water p={p} time={time} t={t} horizon={454} />
      <path d="M-400 65 H75 L169 104 252 171 286 269 379 390 560 486 -400 517 Z
               M1680 142 H1370 L1243 190 1195 307 1103 411 915 476 1680 513 Z" fill={stone} />
      <path d="M-400 65 H75 L169 104 252 171 162 147 93 184 25 139 -400 163 Z
               M1680 142 H1370 L1243 190 1195 307 1295 230 1348 257 1494 190 1680 209 Z"
        fill={mix(p.bone, p.mist, 0.3)} />
      <path d="M229 186 Q250 288 297 361 L318 441" stroke={p.mist} strokeWidth={9}
        opacity={0.8} strokeDasharray="44 5" strokeDashoffset={-t * 35} fill="none" />
    </Layer>
    <Layer cam={cam} depth={1}>
      <path d="M-400 548 Q-30 541 305 577 T871 586 Q1250 550 1680 566 V1000 H-400 Z"
        fill={mix(stone, p.jade, 0.4)} />
      <Ground y={GROUND - 12} colour={mix(stone, p.clay, 0.45)} p={p} />
      {[75, 215, 1150, 1320].map((x, i) => <Tree key={x} x={x} base={603} size={0.52 + i * 0.11}
        p={p} kind="pine" seed={`fjord-${x}`} t={t} />)}
      {children}
    </Layer>
  </>;
}

function Stepwell({p, time, t, cam, children}: SettingProps) {
  const stone = mix(p.clay, p.honey, 0.42);
  const shadow = mix(stone, p.shadow, 0.58);
  return <>
    <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="stepwell" /></Layer>
    <Layer cam={cam} depth={0.55}>
      <rect x={-400} y={180} width={2080} height={445} fill={stone} />
      {[160, 400, 640, 880, 1120].map((x) => <path key={x} fill={shadow}
        d={`M${x - 50} 325 v-77 q50 -83 100 0 v77 Z`} />)}
      <path d="M-400 325 H1680 V568 H-400 Z" fill={shadow} />
      {Array.from({length: 8}, (_, i) => {
        const left = -180 + i * 83;
        const y = 334 + i * 28;
        return <g key={i}>
          <path d={`M${left} ${y} H${1280 - left} l-59 18 H${left + 59} Z`} fill={mix(stone, p.bone, 0.19)} />
          <rect x={left + 59} y={y + 18} width={1162 - 2 * left} height={10} fill={stone} />
        </g>;
      })}
      <path d="M448 558 H832 L932 609 H348 Z" fill={p.deep} />
      {[0, 1, 2, 3].map(i => <path key={i} d={`M${441 + Math.sin(t * 2 + i) * 12} ${569 + i * 9} h${190 + i * 42}`}
        stroke={p.bone} opacity={0.32} strokeWidth={2} />)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={608} colour={stone} lines={shadow} p={p} />
      {children}
    </Layer>
  </>;
}

function MountainForge({p, t, cam, children}: SettingProps) {
  const rock = mix(p.night, p.stone, 0.33);
  const hearth = mix(p.clay, p.shadow, 0.5);
  return <>
    <Layer cam={cam} depth={0.3}>
      <rect x={-400} y={-300} width={2080} height={1300} fill={rock} />
      <path d="M-400 533 L-12 176 187 194 330 130 520 179 810 117 1010 150 1680 477 V600 H-400 Z"
        fill={mix(rock, p.stone, 0.25)} />
      <defs><radialGradient id="mountain-forge-glow">
        <stop offset="0" stopColor={p.honey} stopOpacity={0.7} />
        <stop offset="1" stopColor={p.clay} stopOpacity={0} />
      </radialGradient></defs>
      <ellipse cx={830} cy={416} rx={440} ry={285} fill="url(#mountain-forge-glow)" />
      <path d="M617 554 V406 Q617 281 835 281 Q1053 281 1053 406 V554 Z" fill={hearth} />
      <path d="M658 516 V420 Q658 328 835 328 Q1012 328 1012 420 V516 Z" fill={p.night} />
      <path d={`M684 516 Q730 443 757 ${402 + 11 * Math.sin(t * 8)}
        Q813 493 845 ${365 + 14 * Math.sin(t * 11)} Q874 476 943 ${418 + 10 * Math.cos(t * 9)}
        L984 516 Z`} fill={p.honey} />
      <Dust t={t} count={23} colour={p.honey} ground={518} seed="forge-embers" />
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={584} colour={mix(rock, p.clay, 0.27)} lines={hearth} p={p} />
      {children}
    </Layer>
  </>;
}

function CedarGrove({p, time, t, cam, children}: SettingProps) {
  const bark = mix(p.clay, p.shadow, 0.6);
  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={time} t={t} id="cedar-grove" tint={p.jade} sunX={650} />
    </Layer>
    <Layer cam={cam} depth={0.28}>
      <Ridge seed="cedar-hills" base={565} height={230} colour={mix(p.mist, p.jade, 0.45)} />
      {Array.from({length: 13}, (_, i) => <Tree key={i} x={i * 134 - 190} base={561 + i % 3 * 13}
        size={1.25 + i % 4 * 0.23} p={p} kind="pine" t={t} seed={`cedar-${i}`} />)}
      <path d="M649 0 H746 L1035 585 H855 Z" fill={p.bone} opacity={time === "night" ? 0.05 : 0.14} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={573} colour={mix(p.jade, p.shadow, 0.48)} p={p} />
      <path d="M-400 785 Q205 624 550 594 Q760 574 950 573 Q552 642 510 895 H-400 Z"
        fill={mix(p.clay, p.jade, 0.32)} />
      {[96, 1108].map(x => <g key={x} transform={`translate(${x} 0)`}>
        <path d="M-88 601 Q-35 532 -25 -90 H40 Q29 473 91 602 Q36 575 2 606 Q-32 580 -88 601 Z" fill={bark} />
        <path d="M2 547 Q24 328 15 -50" stroke={mix(bark, p.clay, 0.45)} strokeWidth={9} fill="none" />
      </g>)}
      {children}
      <Dust t={t} count={17} colour={p.bone} ground={GROUND} seed="cedar-motes" />
    </Layer>
  </>;
}

export const STORY_SETTINGS: Record<string, Setting> = {
  "sea-cliff": {ground: GROUND, eras: ALL_ERAS, Draw: SeaCliff,
    description: "Rocky headland above the open ocean, with solid footing and a visible drop on the right. Use for a clifftop lookout or a leap from land into the sea."},
  "fjord-shore": {ground: GROUND, eras: ALL_ERAS, Draw: FjordShore,
    description: "Walkable gravel shore beside a narrow fjord, between snow-capped cliffs and a waterfall. Use for Norse coastal arrivals and departures on land."},
  stepwell: {ground: GROUND, eras: HISTORICAL, Draw: Stepwell,
    description: "Open-air Indian stepwell with descending sandstone terraces and a pool behind the actors. Use for a meeting or a water ritual at a stepped well."},
  "mountain-forge": {ground: GROUND, eras: HISTORICAL, Draw: MountainForge,
    description: "An enclosed stone forge in a mountain, lit by a glowing furnace behind the actors. Use for smiths, weapon making and dwarven workshops."},
  "cedar-grove": {ground: GROUND, eras: ALL_ERAS, Draw: CedarGrove,
    description: "A narrow trail between tall cedars with deep layers of trees and filtered light. Use for sacred cedar forests, hidden meetings and journeys through dense woods."},
};
