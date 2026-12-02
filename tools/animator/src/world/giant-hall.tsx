import React from "react";
import {random} from "remotion";
import {Layer, type SettingProps} from "./kit";
import {mix} from "./palette";

/**
 * A frost giant's hall: cold blue-grey stone built at a giant's scale (blocks, door and throne far too big for a
 * person), antlers and bones on the walls, icicles, and a pale blue fire. Its palette and props are the opposite of
 * the warm timber Norse longhouse, so a viewer always knows which side of the story they are on.
 */

const flicker = (t: number, k: number) => 0.85 + 0.15 * Math.sin(t * 7 + k) * Math.sin(t * 4.1 + k * 2);

function ColdFire({x, y, size, t}: {x: number; y: number; size: number; t: number}) {
  const f = flicker(t, x);
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <ellipse cx={0} cy={-14} rx={90} ry={50} fill="#bfe6ff" opacity={0.16 * f} />
      <path fill="#5f9fd0" d={`M-30 0 C-34 -24 -16 -${44 * f} 0 -${72 * f} C16 -${44 * f} 34 -24 30 0 Z`} />
      <path fill="#a9dcf5" d={`M-16 0 C-18 -16 -6 -${28 * f} 0 -${46 * f} C6 -${28 * f} 18 -16 16 0 Z`} />
      <path fill="#f2fbff" d={`M-7 0 C-8 -9 -2 -16 0 -${24 * f} C2 -16 8 -9 7 0 Z`} />
    </g>
  );
}

function Antlers({x, y, bone}: {x: number; y: number; bone: string}) {
  const side = (s: number) => (
    <path d={`M0 0 C${s * 30} -20 ${s * 60} -50 ${s * 70} -100 M${s * 30} -22 l${s * 26} -26 M${s * 52} -52 l${s * 30} -12
      M${s * 62} -78 l${s * 24} -24`} stroke={bone} strokeWidth={8} strokeLinecap="round" fill="none" />
  );
  return (
    <g transform={`translate(${x} ${y})`}>
      {side(-1)}{side(1)}
      <path d="M-20 -6 Q0 30 20 -6 Q0 6 -20 -6 Z" fill={bone} />
    </g>
  );
}

export function GiantHall({p, t, cam, children}: SettingProps) {
  const stone = "#56636f", deep = "#2f3943", light = "#7d8b97", frost = "#d9ecf5";
  const bone = mix(p.bone, "#c9d4da", 0.4);
  return (
    <>
      <Layer cam={cam} depth={0.5}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={deep} />
        {/* Stone blocks each taller than a man: the hall was built for giants. */}
        {Array.from({length: 4}, (_, row) => Array.from({length: 9}, (_, i) => (
          <rect key={`${row}-${i}`} x={-420 + i * 260 + (row % 2) * 130} y={-60 + row * 160} width={252} height={152}
            rx={6} fill={mix(stone, deep, 0.15 + 0.2 * random(`gh${row}${i}`))} />
        )))}
        {/* A doorway three times a person's height, with a strip of snowy night beyond it. */}
        <path d="M480 580 L480 120 Q640 -10 800 120 L800 580 Z" fill="#1a222b" />
        <path d="M520 580 L520 150 Q640 50 760 150 L760 580 Z" fill="#33475a" />
        {Array.from({length: 14}, (_, i) => {
          const fall = (t * (22 + (i % 4) * 6) + i * 53) % 420;
          return <circle key={i} cx={530 + ((i * 71) % 220) + 8 * Math.sin(t + i)} cy={150 + fall} r={2.5} fill={frost} opacity={0.8} />;
        })}
        {/* Trophies of the hunt instead of shields: antlers and a great skull. */}
        <Antlers x={180} y={280} bone={bone} />
        <Antlers x={1100} y={280} bone={bone} />
        <g transform="translate(240 420)">
          <ellipse rx={40} ry={34} fill={bone} />
          <circle cx={-14} cy={-4} r={9} fill={deep} /><circle cx={14} cy={-4} r={9} fill={deep} />
          <rect x={-16} y={18} width={32} height={14} rx={3} fill={bone} />
        </g>
        {/* Icicles along the lintel, swaying a little. */}
        {Array.from({length: 30}, (_, i) => {
          const len = 24 + 40 * random(`ice${i}`);
          return <path key={i} d={`M${-380 + i * 70} 0 l12 0 l-6 ${len} Z`} fill={frost} opacity={0.85}
            transform={`rotate(${Math.sin(t * 1.3 + i) * 1.5} ${-374 + i * 70} 0)`} />;
        })}
        <rect x={-400} y={-12} width={2080} height={16} fill={light} />
        {/* A throne of rough stone, its seat at a person's head height. */}
        <g transform="translate(1020 580)">
          <rect x={-10} y={-420} width={200} height={420} rx={10} fill={mix(stone, deep, 0.35)} />
          <rect x={-40} y={-200} width={260} height={60} rx={8} fill={light} />
          <rect x={-40} y={-140} width={260} height={140} fill={stone} />
        </g>
        <rect x={-400} y={560} width={2080} height={14} fill={mix(deep, stone, 0.4)} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={574} width={2080} height={700} fill={mix(stone, frost, 0.18)} />
        {Array.from({length: 12}, (_, i) => <path key={i} stroke={deep} strokeWidth={3} opacity={0.35}
          d={`M${-400 + i * 180} 576 L${-640 + i * 220} 820`} />)}
        {/* Frost creeping across the floor stones. */}
        {Array.from({length: 10}, (_, i) => <ellipse key={i} cx={-200 + i * 190} cy={640 + (i % 3) * 40} rx={70} ry={10}
          fill={frost} opacity={0.18} />)}
        {/* A pit of pale blue fire: the giants' cold hearth. */}
        <ellipse cx={330} cy={660} rx={120} ry={22} fill={mix(deep, "#000", 0.2)} />
        <ColdFire x={300} y={660} size={1.1} t={t} />
        <ColdFire x={370} y={662} size={0.8} t={t} />
        {children}
      </Layer>
    </>
  );
}
