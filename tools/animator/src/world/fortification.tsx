import React from "react";
import {Clouds, Ground, Layer, Ridge, Sky, type SettingProps} from "./kit";
import {mix, type Palette} from "./palette";
import type {PropShape} from "./props";
import type {Setting} from "./settings";

const ERAS = ["ancient", "medieval"];
const stone = (p: Palette) => mix(p.stone, p.shadow, 0.34);
const mortar = (p: Palette) => mix(p.stone, p.shadow, 0.57);
const timber = (p: Palette) => mix(p.clay, p.shadow, 0.56);

function Masonry({p, width, height}: {p: Palette; width: number; height: number}) {
  return <>
    <rect x={-width / 2} y={-height} width={width} height={height} fill={stone(p)} />
    <rect x={width * 0.31} y={-height} width={width * 0.19} height={height} fill={mortar(p)} opacity={0.45} />
    <g stroke={mortar(p)} strokeWidth={2} opacity={0.44}>
      {Array.from({length: Math.ceil(height / 35) - 1}, (_, i) => {
        const y = -height + (i + 1) * 35;
        const x = -width / 2 + (i % 2 ? 32 : 67);
        return <path key={i} d={`M${-width / 2} ${y} H${width / 2} M${x} ${y} v${Math.min(35, -y)}
          M${x + width * 0.4} ${y} v${Math.min(35, -y)}`} />;
      })}
    </g>
  </>;
}

function Battlements({p, width, height}: {p: Palette; width: number; height: number}) {
  const count = Math.round(width / 49);
  return <>
    <rect x={-width / 2 - 5} y={-height + 18} width={width + 10} height={13} fill={mortar(p)} />
    {Array.from({length: count}, (_, i) => {
      const spacing = width / count;
      return <rect key={i} x={-width / 2 + i * spacing + 3} y={-height} width={spacing * 0.66}
        height={21} fill={stone(p)} stroke={mortar(p)} strokeWidth={2} />;
    })}
  </>;
}

const WALL_HEIGHT = 143;
const TOWER_HEIGHT = 280;
const GATE_HEIGHT = 242;

const wall: PropShape = {
  height: WALL_HEIGHT,
  description: "Modular castle curtain wall with a walkable top. Place several side by side behind the actors.",
  eras: ERAS, parts: {top: {x: 0, y: -WALL_HEIGHT}},
  Draw: ({p}) => <g><Masonry p={p} width={300} height={WALL_HEIGHT - 19} />
    <Battlements p={p} width={300} height={WALL_HEIGHT} /></g>,
};

const tower: PropShape = {
  height: TOWER_HEIGHT,
  description: "Tall castle watchtower with arrow slits and a flat lookout for actors or flags placed on it.",
  eras: ERAS, parts: {top: {x: 0, y: -TOWER_HEIGHT}},
  Draw: ({p}) => <g>
    <Masonry p={p} width={162} height={TOWER_HEIGHT - 20} />
    <Battlements p={p} width={182} height={TOWER_HEIGHT} />
    <path d="M-37 -181 q9 -16 18 0 v54 h-18 Z M14 -141 q9 -16 18 0 v51 h-18 Z" fill={p.night} />
    <path d="M-90 -11 H90 V0 H-90 Z" fill={mortar(p)} />
  </g>,
};

const gatehouse: PropShape = {
  height: GATE_HEIGHT,
  description: "Fortified gatehouse with an animated iron portcullis. Open gate to lift the bars; close gate to lower them. Threshold is at its base.",
  eras: ERAS, parts: {gate: {x: 0, y: -64}, threshold: {x: 0, y: 0}, top: {x: 0, y: -GATE_HEIGHT}},
  Draw: ({p, open}) => {
    const lift = open("gate");
    const arch = "M-67 0 V-113 Q0 -206 67 -113 V0 Z";
    return <g>
      <Masonry p={p} width={244} height={GATE_HEIGHT - 20} />
      <Battlements p={p} width={255} height={GATE_HEIGHT} />
      <path d={arch} fill={mix(p.night, p.shadow, 0.29)} stroke={mortar(p)} strokeWidth={16} />
      <path d="M-44 -7 H44" stroke={p.honey} strokeWidth={4} opacity={lift * 0.55} />
      <svg x={-68} y={-148} viewBox="-68 -148 136 148" width={136} height={148} overflow="hidden">
        <g transform={`translate(0 ${-123 * lift})`} stroke={mix(p.night, p.stone, 0.3)} strokeWidth={7}>
          {[-47, -24, 0, 24, 47].map(x => <path key={x}
            d={`M${x} ${Math.abs(x) > 30 ? -126 : -143} V-4 l-3 4`} />)}
          <path d="M-53 -29 H53 M-53 -75 H53 M-51 -119 H51" />
        </g>
      </svg>
    </g>;
  },
};

const drawbridge: PropShape = {
  height: 12,
  description: "Wooden castle drawbridge seen in side view. Open deck to lower it toward the right; close deck to raise it. Base is at the hinge.",
  eras: ERAS, parts: {deck: {x: 0, y: -10}, hinge: {x: 0, y: 0}},
  Draw: ({p, open}) => {
    const angle = (1 - open("deck")) * 73;
    const end = {x: Math.cos(angle * Math.PI / 180) * 144, y: -Math.sin(angle * Math.PI / 180) * 144};
    return <g>
      <path d={`M-18 -112 L${end.x} ${end.y}`} stroke={mix(p.night, p.stone, 0.25)}
        strokeWidth={4} strokeDasharray="7 3" />
      <g transform={`rotate(${-angle})`}>
        <rect x={-8} y={-12} width={160} height={19} rx={3} fill={timber(p)} stroke={p.night} strokeWidth={3} />
        {[19, 42, 65, 88, 111, 134].map(x => <path key={x} d={`M${x} -11 V6`} stroke={p.honey}
          opacity={0.48} strokeWidth={2} />)}
      </g>
      <circle r={8} fill={mortar(p)} stroke={p.night} strokeWidth={2} />
    </g>;
  },
};

const stair: PropShape = {
  height: 118,
  description: "Stone castle stair with a broad upper landing at its centre. Face left to mirror the stairs. Actors can climb to the landing.",
  eras: ERAS, parts: {landing: {x: 0, y: -118}},
  Draw: ({p}) => <g>
    <path d="M-132 0 V-23 H-109 V-46 H-85 V-69 H-61 V-92 H-37 V-118 H67 V0 Z" fill={stone(p)} />
    <path d="M-132 -23 H-109 M-109 -46 H-85 M-85 -69 H-61 M-61 -92 H-37 M-37 -118 H67"
      stroke={p.bone} opacity={0.54} strokeWidth={5} />
    <path d="M-126 -10 H65 M-108 -34 H65 M-85 -58 H65 M-61 -82 H65 M-36 -106 H65"
      stroke={mortar(p)} opacity={0.5} strokeWidth={3} />
  </g>,
};

const ladder: PropShape = {
  height: 204,
  description: "Tall wooden siege ladder with open rungs. Place against a wall; the top rung is a climb target.",
  eras: ERAS, parts: {top: {x: 0, y: -204}},
  Draw: ({p}) => <g stroke={timber(p)} strokeLinecap="round">
    <path d="M-53 0 L-23 -204 M-4 0 L23 -204" strokeWidth={10} />
    {Array.from({length: 8}, (_, i) => <path key={i}
      d={`M${-50 + i * 3.6} ${-18 - i * 25} h49`} strokeWidth={7} />)}
  </g>,
};

const banner: PropShape = {
  height: 137,
  description: "Watchtower or hall banner with wind-animated swallowtail cloth. Set it on a tower or on the ground as a standard.",
  eras: ERAS, parts: {pole: {x: 0, y: -124}},
  Draw: ({p, t}) => {
    const wave = Math.sin(t * 3) * 9;
    return <g>
      <path d="M0 0 V-130" stroke={timber(p)} strokeWidth={7} strokeLinecap="round" />
      <circle cy={-132} r={6} fill={p.honey} />
      <path d={`M4 -123 Q42 ${-137 + wave} 90 -121 L73 ${-103 + wave} 90 -87 Q43 ${-101 + wave} 4 -87 Z`}
        fill={p.cloth.red} stroke={p.honey} strokeWidth={2} />
      <path d={`M23 -113 Q40 ${-116 + wave * 0.5} 57 -111 M23 -100 Q40 ${-103 + wave * 0.5} 57 -98`}
        fill="none" stroke={p.bone} strokeWidth={3} opacity={0.7} />
    </g>;
  },
};

const brazier: PropShape = {
  height: 69,
  description: "Freestanding iron bowl on legs. Open fire to light it with animated flames, glow and embers; close fire to extinguish it.",
  eras: ERAS, parts: {fire: {x: 0, y: -68}},
  Draw: ({p, t, open}) => {
    const lit = open("fire");
    const flicker = Math.sin(t * 12) * 6 + Math.sin(t * 21) * 3;
    return <g>
      <path d="M-15 -44 L-26 0 M15 -44 L26 0 M0 -45 V0" stroke={p.night} strokeWidth={6} strokeLinecap="round" />
      <path d="M-38 -65 H38 Q25 -41 0 -39 Q-25 -41 -38 -65 Z" fill={mix(p.night, p.stone, 0.24)} />
      <ellipse cy={-63} rx={37} ry={8} fill={p.night} />
      {lit > 0 && <g opacity={lit}>
        <ellipse cy={-79} rx={84} ry={61} fill={p.honey} opacity={0.14} />
        <path d={`M-30 -64 Q-29 -94 -9 -${87 + flicker} Q-15 -110 4 -${130 + flicker}
          Q4 -106 21 -100 Q39 -80 28 -64 Z`} fill={p.cloth.orange} />
        <path d={`M-15 -64 Q-22 -80 0 -${108 + flicker} Q18 -79 13 -64 Z`} fill={p.honey} />
        {[0, 1, 2, 3, 4].map(i => {
          const age = (t * (0.65 + i * 0.04) + i * 0.21) % 1;
          return <circle key={i} cx={Math.sin(age * 6 + i) * (10 + age * 14)} cy={-88 - age * 81}
            r={2.5 - age * 1.5} opacity={1 - age} fill={p.bone} />;
        })}
      </g>}
    </g>;
  },
};

export const FORTIFICATION_PROPS: Record<string, PropShape> = {
  "castle-wall": wall, "watchtower": tower, gatehouse, drawbridge, "castle-stairs": stair,
  "siege-ladder": ladder, "castle-banner": banner, brazier,
};

function CastleWard({p, time, t, cam, children}: SettingProps) {
  return <>
    <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="castle-ward" /><Clouds p={p} t={t} /></Layer>
    <Layer cam={cam} depth={0.42}>
      <Ridge seed="castle-ward" base={463} height={102} colour={mix(p.mist, p.deep, 0.28)} />
      <path d="M-400 404 H1680 V600 H-400 Z" fill={mortar(p)} />
      {[-140, 90, 320, 550, 780, 1010, 1240, 1470].map((x, i) =>
        <g key={x} transform={`translate(${x} ${i % 2 ? 567 : 574}) scale(0.69)`}>
          <Masonry p={p} width={329} height={218} /><Battlements p={p} width={329} height={240} />
        </g>)}
    </Layer>
    <Layer cam={cam} depth={1}><Ground y={559} colour={mix(p.stone, p.clay, 0.3)} lines={mortar(p)} p={p} />{children}</Layer>
  </>;
}

export const CASTLE_WARD: Setting = {
  ground: 620, eras: ERAS, Draw: CastleWard,
  description: "Open castle courtyard with a distant fortified wall and unobstructed paving. Add gatehouses, towers, stairs or braziers as movable props.",
};

function CastleMoat({p, time, t, cam, children}: SettingProps) {
  const water = mix(p.jade, p.deep, 0.55);
  return <>
    <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="castle-moat" /><Clouds p={p} t={t} /></Layer>
    <Layer cam={cam} depth={0.38}>
      <Ridge seed="moat-hills" base={524} height={183} colour={mix(p.mist, p.jade, 0.42)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={-400} y={585} width={2080} height={470} fill={mix(p.clay, p.stone, 0.42)} />
      <path d="M557 585 H729 L924 746 H644 Z" fill={water} />
      <path d="M557 585 H580 L673 746 H644 Z M710 585 H729 L924 746 H899 Z" fill={mortar(p)} />
      {[0, 1, 2, 3, 4, 5].map(i => <path key={i}
        d={`M${592 + i * 24 + Math.sin(t * 1.7 + i) * 14} ${614 + i * 19} h${35 + i * 7}`}
        stroke={p.bone} strokeWidth={2} opacity={0.3} strokeLinecap="round" />)}
      {children}
    </Layer>
  </>;
}

export const CASTLE_MOAT: Setting = {
  ground: 620, eras: ERAS, Draw: CastleMoat,
  description: "Castle approach with a water-filled moat dividing two solid banks. Put a drawbridge hinge at x=0.45, y=0.86 at scale 1.35 and keep actors on the banks until its deck is lowered.",
};
