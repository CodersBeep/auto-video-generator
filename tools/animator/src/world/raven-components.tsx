import React from "react";
import {Ground, Layer, Sky, type SettingProps} from "./kit";
import {mix, type Palette} from "./palette";
import type {PropShape} from "./props";
import type {Setting} from "./settings";

function SmokeHoleLodge({p, time, t, cam, children}: SettingProps) {
  const wood = mix(p.clay, p.shadow, 0.55);
  const dark = mix(wood, p.night, 0.62);
  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={time} t={t} id="lodge-sky" sunX={1000} />
    </Layer>
    <Layer cam={cam} depth={1}>
      {/* The roof sections leave the opening centred at x=640, y=180 in stage coordinates. */}
      <path d="M-400 342 L562 154 581 212 616 279 H665 L709 154 1680 342 V760 H-400 Z" fill={wood} />
      <path d="M-400 342 L562 154 579 200 -400 399 Z M709 154 L1680 342 V399 L690 201 Z" fill={dark} />
      <path d="M581 212 L616 279 H665 L690 201 705 241 683 302 H598 L565 241 Z" fill={dark} />
      <path d="M585 226 L610 282 H672 L697 226" stroke={mix(p.honey, wood, 0.3)} strokeWidth={5} fill="none" />
      {[384, 427, 470, 513, 556].map(y => <path key={y} d={`M-400 ${y} H1680`} stroke={dark} strokeWidth={4} opacity={0.38} />)}
      {[144, 380, 903, 1140].map(x => <rect key={x} x={x} y={325} width={21} height={288} rx={5} fill={dark} />)}
      <path d="M-400 551 L-400 594 H507 L462 550 Z M1680 551 V594 H775 L818 550 Z" fill={dark} />
      <Ground y={598} colour={mix(wood, p.honey, 0.26)} p={p} lines={dark} />
      {[0, 1, 2].map(i => <ellipse key={i} cx={640 + Math.sin(t + i) * 19}
        cy={235 - i * 41 - (t * 18) % 40} rx={14 + i * 10} ry={8 + i * 3} fill={p.mist} opacity={0.15} />)}
      {children}
      {/* Near edge of the opening. The flight goes up its centre, behind the sill. */}
      <path d="M569 152 Q640 161 715 152 L706 164 Q640 175 575 165 Z" fill={mix(wood, p.night, 0.78)} />
    </Layer>
  </>;
}

function Sunlight({p, progress}: {p: Palette; progress: number}) {
  return <g opacity={progress} transform={`translate(0 ${-31 - progress * 155})`}>
    <ellipse rx={115} ry={91} fill={p.honey} opacity={0.12} />
    <ellipse rx={81} ry={73} fill={p.honey} opacity={0.22} />
    {[0, 45, 90, 135].map(angle => <path key={angle} d="M-104 0 H-47 M47 0 H104"
      transform={`rotate(${angle})`} stroke={p.honey} strokeWidth={4} strokeLinecap="round" />)}
    <circle r={35} fill={p.honey} opacity={0.9} />
    <circle r={27} fill="#fff0ab" />
  </g>;
}

export const SUN_BOX: PropShape = {
  height: 43,
  description: "hand-sized carved wooden sun box that releases a bright rising sun when its lid opens; use for a box containing daylight",
  eras: ["ancient", "medieval"],
  parts: {lid: {x: 11, y: -43}, clasp: {x: 17, y: -25}},
  Draw: ({p, open}) => {
    const lid = open("lid");
    const wood = mix(p.clay, p.shadow, 0.41);
    const dark = mix(wood, p.night, 0.57);
    return <g>
      {lid > 0 && <>
        <path d={`M-39 -41 L${-80 * lid} ${-57 - 139 * lid} H${80 * lid} L39 -41 Z`}
          fill={p.honey} opacity={0.26 * lid} />
        <Sunlight p={p} progress={lid} />
      </>}
      <path d="M-41 -38 H42 L33 -4 Q0 4 -34 -4 Z" fill={wood} stroke={dark} strokeWidth={3} />
      <path d="M-38 -38 Q0 -53 39 -38 Q0 -27 -38 -38 Z" fill={lid > 0 ? p.honey : dark} />
      <path d="M-30 -22 Q-19 -35 -8 -22 T14 -22 T36 -22 M-30 -12 Q-19 -25 -8 -12 T14 -12 T36 -12"
        stroke={p.honey} strokeWidth={2.3} opacity={0.68} fill="none" />
      <g transform={`translate(-40 -39) rotate(${-61 * lid})`}>
        <path d="M0 0 L7 -10 H77 L82 0 Z" fill={wood} stroke={dark} strokeWidth={2.6} />
        <path d="M10 -6 H70" stroke={p.honey} opacity={0.72} strokeWidth={2} />
      </g>
      <rect x={14} y={-30} width={8} height={11} rx={1.5} fill={p.honey} />
    </g>;
  },
};

export const SMOKE_HOLE_LODGE: Setting = {
  ground: 620, eras: ["ancient", "medieval", "modern"], Draw: SmokeHoleLodge,
  description: "Wooden lodge interior in roof cutaway, with a central smoke hole at x=0.5 around y=0.25. Start a bird below it, then fly up through the centre.",
};
