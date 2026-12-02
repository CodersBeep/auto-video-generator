import React from "react";
import {random} from "remotion";
import {Layer, type SettingProps} from "./kit";
import {mix} from "./palette";
import {Foreground, Glints, Glow, LightPool, LightShaft, Vignette, flicker} from "./lighting";
import {Cracks, Dim, Flame, Mist, Motes} from "./myth-light";

/**
 * A frost giant's hall: cold blue-grey stone built at a giant's scale (blocks, door and throne far too big for a
 * person), antlers and bones on the walls, icicles, and giant braziers of pale blue fire. Its palette and props are
 * the opposite of the warm timber Norse longhouse, so a viewer always knows which side of the story they are on.
 */

/** A pale blue fire that lights its surroundings. */
const ColdFlame = (a: {id: string; x: number; y: number; size: number; t: number; seed?: number}) =>
  <Flame {...a} outer="#5f9fd0" mid="#a9dcf5" core="#f2fbff" halo="#9fd4ff" />;

/** A giant's brazier: an iron bowl on a tall stand, far bigger than a person, burning cold fire. */
function Brazier({id, x, t, seed}: {id: string; x: number; t: number; seed: number}) {
  const iron = "#1b2430", fl = flicker(t, seed);
  return (
    <g>
      <Glow id={`${id}-g`} x={x} y={300} r={420 * fl} squash={0.9} colour="#9fd4ff" opacity={0.5} />
      <rect x={x - 12} y={360} width={24} height={214} fill={iron} />
      <rect x={x - 40} y={560} width={80} height={14} fill={iron} />
      <path d={`M${x - 24} 372 L${x + 24} 372 L${x + 12} 400 L${x - 12} 400 Z`} fill={iron} />
      <path d={`M${x - 78} 330 L${x + 78} 330 L${x + 52} 372 L${x - 52} 372 Z`} fill={iron} />
      <rect x={x - 82} y={324} width={164} height={10} rx={4} fill="#3c4a5c" />
      <ColdFlame id={`${id}-f`} x={x} y={332} size={1.7} t={t} seed={seed} />
      <Glow id={`${id}-g2`} x={x} y={300} r={130} colour="#e8f6ff" opacity={0.35 * fl} />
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
  const stone = "#56636f", deep = "#2f3943", light = "#7d8b97", frost = "#d9ecf5", cold = "#9fd4ff";
  const bone = mix(p.bone, "#c9d4da", 0.4), fl = (i: number) => flicker(t, i);
  return (
    <>
      <Layer cam={cam} depth={0.5}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={deep} />
        {/* Stone blocks each taller than a man: the hall was built for giants. */}
        {Array.from({length: 4}, (_, row) => Array.from({length: 9}, (_, i) => (
          <rect key={`${row}-${i}`} x={-420 + i * 260 + (row % 2) * 130} y={-60 + row * 160} width={252} height={152}
            rx={6} fill={mix(stone, deep, 0.15 + 0.2 * random(`gh${row}${i}`))} />
        )))}
        <Cracks seed="gh-crack" x0={-380} x1={1660} y0={-40} y1={560} n={60} len={70} colour={mix(deep, "#000000", 0.5)} opacity={0.5} />
        {/* Frost rimming the lower edge of every block. */}
        {Array.from({length: 4}, (_, row) => <rect key={row} x={-400} y={88 + row * 160} width={2080} height={4} fill={frost} opacity={0.14} />)}
        {/* Dim the stone, so the braziers and the cold light from the door read as light. */}
        <Dim colour="#8795ab" />
        {/* A doorway three times a person's height, with a strip of snowy night beyond it. */}
        <path d="M480 580 L480 120 Q640 -10 800 120 L800 580 Z" fill="#1a222b" />
        <path d="M520 580 L520 150 Q640 50 760 150 L760 580 Z" fill="#33475a" />
        <path d="M520 580 L520 150 Q640 50 760 150 L760 580 Z" fill="#6a8fb8" opacity={0.35} />
        {Array.from({length: 14}, (_, i) => {
          const fall = (t * (22 + (i % 4) * 6) + i * 53) % 420;
          return <circle key={i} cx={530 + ((i * 71) % 220) + 8 * Math.sin(t + i)} cy={150 + fall} r={2.5} fill={frost} opacity={0.8} />;
        })}
        <Glow id="gh-door" x={640} y={380} r={360} squash={1.1} colour={cold} opacity={0.4} />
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
          <rect x={-40} y={-200} width={260} height={5} fill={cold} opacity={0.5} />
        </g>
        <rect x={-400} y={560} width={2080} height={14} fill={mix(deep, stone, 0.4)} />
        {/* Two giant braziers flank the door, their cold light climbing the wall. */}
        <Brazier id="gh-b1" x={110} t={t} seed={1} />
        <Brazier id="gh-b2" x={1170} t={t} seed={2} />
        <LightShaft id="gh-shaft" x1={560} x2={720} y1={120} x3={400} x4={880} y2={570} colour={cold} opacity={0.12} />
        <Glints t={t} colour="#e8f6ff" spots={[[180, 190, 8], [1100, 190, 8], [640, 60, 9], [1020, 160, 7]]} />
        <Mist id="gh-mist" y={540} h={80} t={t} colour="#a8c8e8" opacity={0.22} n={5} seed="gh-m" speed={4} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={574} width={2080} height={700} fill={mix(stone, frost, 0.18)} />
        {Array.from({length: 12}, (_, i) => <path key={i} stroke={deep} strokeWidth={3} opacity={0.35}
          d={`M${-400 + i * 180} 576 L${-640 + i * 220} 820`} />)}
        <Cracks seed="gh-floor" x0={-200} x1={1500} y0={590} y1={740} n={30} len={80} colour={deep} opacity={0.4} />
        <rect x={-400} y={574} width={2080} height={700} fill="#7e8da6" style={{mixBlendMode: "multiply"}} />
        {/* Frost creeping across the floor stones. */}
        {Array.from({length: 10}, (_, i) => <ellipse key={i} cx={-200 + i * 190} cy={640 + (i % 3) * 40} rx={70} ry={10}
          fill={frost} opacity={0.18} />)}
        {/* Cold light from the braziers and from the door, pooled on the stone. */}
        <LightPool id="gh-p1" x={150} y={630} rx={300} ry={52} colour={cold} opacity={0.6 * fl(1)} />
        <LightPool id="gh-p2" x={1130} y={630} rx={300} ry={52} colour={cold} opacity={0.6 * fl(2)} />
        <LightPool id="gh-p3" x={640} y={680} rx={360} ry={60} colour="#cfe6ff" opacity={0.35} />
        <Glints t={t} colour="#e8f6ff" seed={2} spots={[[300, 640, 7], [560, 700, 8], [820, 660, 7], [1060, 700, 8], [140, 690, 6]]} />
        <Motes t={t} x0={200} x1={1080} y0={300} y1={620} n={16} seed="gh-sp" colour="#cfe6ff" size={2} speed={30} drift={16} />
        {children}
      </Layer>
      <Foreground id="gh-fg" cam={cam} dim={0.4}>{({at}) => <>
        {/* A great stone column at each edge, and icicles hanging in from the top. */}
        <g transform={at(0, 360)}><rect x={-60} y={-700} width={100} height={1400} fill="#4a5664" />
          <rect x={-60} y={-700} width={10} height={1400} fill={cold} opacity={0.4} /></g>
        <g transform={at(1280, 360)}><rect x={-40} y={-700} width={90} height={1400} fill="#47525f" />
          <rect x={40} y={-700} width={8} height={1400} fill={cold} opacity={0.3} /></g>
        <g transform={at(230, 0)}>{[0, 1, 2, 3].map((i) => <path key={i} d={`M${i * 40 - 70} -30 L${i * 40 - 54} ${50 + 36 * random(`gfi${i}`)} L${i * 40 - 38} -30 Z`} fill="#c0dff0" />)}</g>
        <g transform={at(1060, 0)}>{[0, 1, 2, 3].map((i) => <path key={i} d={`M${i * 40 - 70} -30 L${i * 40 - 54} ${50 + 36 * random(`gfj${i}`)} L${i * 40 - 38} -30 Z`} fill="#c0dff0" />)}</g>
      </>}</Foreground>
      <Vignette id="gh-vig" colour="#040914" strength={0.6} />
    </>
  );
}
