import React from "react";
import {random} from "remotion";
import {type Camera, layerTransform} from "../engine/camera";
import {type Palette, mix} from "./palette";

type SettingProps = {p: Palette; time: string; t: number; cam: Camera; children: React.ReactNode};

export type Setting = {
  /** y of the floor actors and props stand on, in stage coordinates. */
  ground: number;
  description: string;
  Draw: (props: SettingProps) => React.ReactElement;
};

const Layer = ({cam, depth, children}: {cam: Camera; depth: number; children: React.ReactNode}) => (
  <g transform={layerTransform(cam, depth)}>{children}</g>
);

function Sky({p, time, t}: {p: Palette; time: string; t: number}) {
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const sunY = time === "dusk" ? 300 : time === "dawn" ? 320 : time === "night" ? 140 : 150;
  const sun = time === "night" ? "#e8e4d0" : p.bone;
  return (
    <>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="0.8" stopColor={horizon} />
        </linearGradient>
        <radialGradient id="sun-glow">
          <stop offset="0" stopColor="#ffd58c" stopOpacity={0.5} />
          <stop offset="1" stopColor="#ffd58c" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={-400} y={-300} width={2080} height={1320} fill="url(#sky)" />
      <circle cx={960} cy={sunY} r={170} fill="url(#sun-glow)" />
      <circle cx={960} cy={sunY} r={58} fill={sun} />
      {[0, 1, 2, 3].map((j) => {
        const x = ((90 + 340 * j - 9 * t) % 1700) - 200;
        const y = 120 + ((j * 97) % 150);
        return <path key={j} fill={p.bone} opacity={0.35}
          d={`M${x} ${y} l52 -11 l53 3 l45 6 l48 3 l-128 2 z`} />;
      })}
    </>
  );
}

function Dust({t, count, colour, ground}: {t: number; count: number; colour: string; ground: number}) {
  return (
    <>
      {Array.from({length: count}, (_, i) => {
        const x = (random(`dust-x-${i}`) * 1500 + t * (6 + random(`dust-s-${i}`) * 10)) % 1500 - 100;
        const y = ground - 40 - random(`dust-y-${i}`) * 420 + 8 * Math.sin(t * 0.8 + i);
        const r = 1.2 + random(`dust-r-${i}`) * 2;
        return <circle key={i} cx={x} cy={y} r={r} fill={colour} opacity={0.35 + 0.3 * Math.sin(t + i)} />;
      })}
    </>
  );
}

function AncientCourtyard({p, time, t, cam, children}: SettingProps) {
  const ground = 600;
  const warm = time === "dusk" || time === "dawn";
  const stone = warm ? mix(p.stone, p.honey, 0.25) : p.stone;
  const shade = mix(stone, p.shadow, 0.45);
  const column = (x: number, top: number, bottom: number, w: number, key: string) => (
    <g key={key}>
      <rect x={x - w / 2} y={top} width={w} height={bottom - top} fill={stone} />
      <rect x={x + w * 0.12} y={top} width={w * 0.38} height={bottom - top} fill={shade} opacity={0.55} />
      {[0.25, 0.5].map((f) => (
        <rect key={f} x={x - w / 2 + w * f} y={top + 8} width={2} height={bottom - top - 16} fill={shade}
          opacity={0.5} />
      ))}
      <rect x={x - w * 0.72} y={top - 18} width={w * 1.44} height={20} fill={stone} />
      <rect x={x - w * 0.62} y={bottom - 4} width={w * 1.24} height={16} fill={shade} />
    </g>
  );
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} /></Layer>
      <Layer cam={cam} depth={0.25}>
        <path fill={p.mist} d="M-300 470 L-100 430 L90 445 L260 405 L470 440 L640 418 L860 446 L1060 410
          L1260 438 L1580 420 L1580 520 L-300 520 Z" />
        <path fill={mix(p.mist, p.jade, 0.35)} d="M-300 490 L60 470 L320 488 L700 462 L1000 486 L1580 466
          L1580 540 L-300 540 Z" />
      </Layer>
      <Layer cam={cam} depth={0.55}>
        {/* Temple: steps, columns and a roof behind the actors. */}
        <path fill={mix(stone, p.honey, 0.15)} d="M150 215 L640 120 L1130 215 Z" />
        <rect x={150} y={215} width={980} height={34} fill={stone} />
        <rect x={150} y={243} width={980} height={8} fill={shade} />
        {[220, 360, 500, 640, 780, 920, 1060].map((x) => column(x, 268, 520, 50, `c${x}`))}
        <rect x={100} y={515} width={1080} height={18} fill={shade} />
        <rect x={70} y={530} width={1140} height={20} fill={mix(shade, stone, 0.4)} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={ground - 50} width={2080} height={600} fill={mix(p.clay, stone, 0.55)} />
        <rect x={-400} y={ground - 50} width={2080} height={16} fill={mix(p.clay, p.shadow, 0.3)} opacity={0.4} />
        {Array.from({length: 22}, (_, i) => (
          <path key={i} stroke={mix(p.clay, p.shadow, 0.35)} strokeWidth={2} opacity={0.35}
            d={`M${-300 + i * 90} ${ground - 34} L${-420 + i * 110} 760`} />
        ))}
        {children}
        <Dust t={t} count={26} colour={p.bone} ground={ground} />
      </Layer>
      <Layer cam={cam} depth={1.35}>
        {/* Out-of-focus foreground column frames the shot. */}
        <rect x={-170} y={-100} width={150} height={900} fill={mix(shade, p.night, 0.55)} />
        <path fill={p.jade} opacity={0.7}
          d={`M-30 ${120 + 6 * Math.sin(t)} q60 40 30 110 q-20 -40 -60 -50 z
              M-30 ${260 + 5 * Math.sin(t + 1)} q70 30 50 100 q-25 -35 -70 -40 z`} />
      </Layer>
    </>
  );
}


/** Open sea under the sun, ported from IcarusScene.coast(). `high` looks down from altitude: a lower horizon. */
function Sea({p, time, t, cam, children, high}: SettingProps & {high: boolean}) {
  const evening = time === "dusk" || time === "dawn";
  const night = time === "night";
  const top = night ? p.sky.night[0] : evening ? p.sky.dusk[0] : high ? "#3e7291" : p.sky.day[0];
  const bottom = night ? p.sky.night[1] : evening ? p.sky.dusk[1] : p.bone;
  const horizon = high ? 550 : 395;
  const sunY = evening ? 270 : high ? 133 : 158;
  const hills = [0, -25, 108, -42, 205, -14, 389, -68, 475, -47, 603, -10, 798, -36, 939, -17, 1134, -48, 1280, -23];
  const hillPath = "M-300 " + horizon + " L-300 " + (horizon - 25) + " " +
    Array.from({length: hills.length / 2}, (_, i) => `L${hills[2 * i]} ${horizon + hills[2 * i + 1]}`).join(" ") +
    ` L1580 ${horizon - 23} L1580 ${horizon} Z`;
  return (
    <>
      <Layer cam={cam} depth={0}>
        <defs>
          <linearGradient id="sea-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="210" y2="540">
            <stop offset="0" stopColor={top} />
            <stop offset="1" stopColor={bottom} />
          </linearGradient>
          <linearGradient id="sea-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={night ? mix(p.jade, p.night, 0.6) : p.jade} />
            <stop offset="1" stopColor={night ? p.night : p.deep} />
          </linearGradient>
        </defs>
        <rect x={-400} y={-300} width={2080} height={1320} fill="url(#sea-sky)" />
        {[3, 2, 1, 0].map((j) => (
          <circle key={j} cx={948} cy={sunY} r={57 + j * 20} fill={j === 0 ? (night ? "#e8e4d0" : p.bone) : "#ffd58c"}
            opacity={j === 0 ? 1 : 0.137} />
        ))}
      </Layer>
      <Layer cam={cam} depth={0.1}>
        {[0, 1, 2, 3].map((j) => {
          const x = ((80 + 330 * j - 9 * t) % 1600 + 1600) % 1600 - 200;
          const y = 140 + ((j * 97) % 155);
          return <path key={j} fill="#f8e3c4" opacity={0.35}
            d={`M${x} ${y} L${x + 52} ${y - 11} L${x + 105} ${y - 8} L${x + 150} ${y - 2} L${x + 198} ${y + 1} L${x + 70} ${y + 3} Z`} />;
        })}
      </Layer>
      <Layer cam={cam} depth={0.3}>
        <path fill={p.mist} d={hillPath} />
        <rect x={-400} y={horizon} width={2080} height={1000} fill="url(#sea-water)" />
        {Array.from({length: 95}, (_, i) => {
          const depth = ((i * 41) % 97) / 97;
          const y = horizon + 4 + depth * depth * (716 - horizon);
          const x = ((i * 109 + t * (4 + depth * 12)) % 1380) - 55;
          const w = 7 + 33 * depth;
          return <path key={i} d={`M${x} ${y} L${x + w * 0.6} ${y - 1.8} L${x + w} ${y}`} fill="none"
            stroke="#d4e1c2" strokeOpacity={(65 + depth * 47) / 255} strokeWidth={1 + depth}
            strokeLinecap="round" strokeLinejoin="round" />;
        })}
      </Layer>
      <Layer cam={cam} depth={1}>{children}</Layer>
    </>
  );
}

export const SETTINGS: Record<string, Setting> = {
  "ancient-courtyard": {ground: 600, description: "Greek temple courtyard with columns, for myths and early history",
    Draw: AncientCourtyard},
  sea: {ground: 760, description: "open sea to the horizon under a big sun; add a cliff prop for a coast",
    Draw: (props) => <Sea {...props} high={false} />},
  "sea-from-above": {ground: 760, description: "high in the sky above the sea, horizon low in the frame",
    Draw: (props) => <Sea {...props} high />},
};

export function setting(id: string): Setting {
  const s = SETTINGS[id];
  if (!s) throw new Error(`cannot draw setting ${id}; known: ${Object.keys(SETTINGS).join(", ")}`);
  return s;
}
