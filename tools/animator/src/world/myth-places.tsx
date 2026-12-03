import React from "react";
import {ArchitecturalBand} from "../style/patterns";
import {random} from "remotion";
import type {Setting} from "./settings";
import {Clouds, Ground, Layer, Ridge, type SettingProps, Sky, Tree} from "./kit";
import {mix} from "./palette";
import {GiantHall} from "./giant-hall";
import {Foreground, Glints, Glow, LightPool, LightShaft, TiledFloor, Reflect, Vignette, daylight, flicker} from "./lighting";
import {CloudBank, Cracks, Dim, Flame, Mist, Motes, Smoke} from "./myth-light";

/**
 * Places from Indian, Greek and Norse myth: a Norse longhouse, Asgard and its rainbow bridge, icy Jotunheim,
 * golden Lanka across the sea, Olympus above the clouds, a cave, the underworld and a forest ashram.
 *
 * Each place has its own mood and its own light, built the way the throne room is: the background is dimmed so the
 * lights read as light, there are real sources with glows and pools, three depth layers (far at 0.5, the ground at 1
 * and a blurred, darkened near-foreground at the screen edges that never covers faces), texture, slow motion
 * (flicker, drifting specks, smoke, mist) and a vignette.
 */

/** A bare flame for the warm fires (hearth, sacred fire). */
const WarmFlame = (props: {id: string; x: number; y: number; size: number; t: number; seed?: number}) =>
  <Flame {...props} outer="#e8742c" mid="#ffb347" core="#fff0b8" halo="#ff9a40" />;

/** Norse longhouse: dark timber, carved dragon-head posts, shields on the walls, a long hearth fire, smoke hole light. */
function NorseHall({p, time, t, cam, children}: SettingProps) {
  // Warm timber lit gold by the hearth: the opposite of the giants' cold stone hall.
  const wood = mix(p.clay, p.shadow, 0.5), dark = mix(wood, p.night, 0.3), light = mix(wood, p.honey, 0.35);
  const shields = [p.cloth.red, p.cloth.blue, p.cloth.gold, p.cloth.green, p.cloth.red, p.cloth.gold];
  const day = daylight(time), fl = (i: number) => flicker(t, i);
  return (
    <>
      <Layer cam={cam} depth={0.5}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={dark} />
        {/* Wall planks (with grain) and the roof's slanting rafters. */}
        {Array.from({length: 22}, (_, i) => <rect key={i} x={-380 + i * 96} y={160} width={6} height={420} fill={mix(dark, p.night, 0.3)} />)}
        <Cracks seed="nh-grain" x0={-380} x1={1660} y0={170} y1={560} n={60} len={70} colour={mix(dark, p.night, 0.5)} opacity={0.45} width={1.5} />
        {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-300 + i * 240} 160 L${-180 + i * 240} -40`} stroke={wood} strokeWidth={14} />)}
        <rect x={-400} y={150} width={2080} height={18} fill={wood} />
        <rect x={-400} y={140} width={2080} height={8} fill={p.cloth.gold} />
        {/* Dim the whole wall, so the hearth and the smoke hole read as light. */}
        <Dim colour="#9a7a66" />
        {/* The smoke hole in the roof and its cold shaft of sky. */}
        <LightShaft id="nh-shaft" x1={590} x2={690} y1={-60} x3={430} x4={850} y2={600} colour={day.window}
          opacity={0.2 * Math.max(day.window_strength, 0.5)} />
        {/* Round shields along the wall, rimmed in iron. */}
        {shields.map((c, i) => (
          <g key={i} transform={`translate(${-120 + i * 290} 300)`}>
            <circle r={47} fill={mix(p.cloth.steel, "#000", 0.35)} />
            <circle r={42} fill={c} />
            {[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 -42 L0 42" stroke={mix(c, p.shadow, 0.4)} strokeWidth={4} />)}
            <path d="M-34 -22 A40 40 0 0 1 4 -40" stroke="#fff" strokeWidth={4} opacity={0.25} fill="none" />
            <circle r={12} fill={p.cloth.steel} />
          </g>
        ))}
        {/* Carved posts topped with dragon heads. */}
        {[120, 1160].map((x) => (
          <g key={x}>
            <rect x={x - 22} y={120} width={44} height={460} fill={light} />
            <rect x={x + 4} y={120} width={18} height={460} fill={wood} />
            <ArchitecturalBand x={0} y={0} width={424} height={24} transform={`translate(${x + 4} 142) rotate(90)`} tradition="Norse" />
            {[200, 300, 400].map((y) => <path key={y} d={`M${x - 22} ${y} l44 20 M${x - 22} ${y + 20} l44 -20`} stroke={wood} strokeWidth={3} />)}
            <path fill={light} d={`M${x - 24} 124 C${x - 20} 80 ${x + 10} 64 ${x + 44} 74 L${x + 60} 86 L${x + 36} 92 C${x + 20} 92 ${x + 10} 104 ${x + 22} 124 Z`} />
            <circle cx={x + 30} cy={80} r={3} fill={p.cloth.red} />
          </g>
        ))}
        <rect x={-400} y={560} width={2080} height={14} fill={mix(dark, p.shadow, 0.4)} />
        {/* Firelight climbing the back wall, strongest at the middle, and a glow around each shield nearest it. */}
        <Glow id="nh-wall" x={640} y={430} r={560} squash={0.8} colour="#ff8a3a" opacity={0.42 * fl(0)} />
        <Glow id="nh-wall2" x={640} y={250} r={300} colour="#ffb15a" opacity={0.14} />
        <Glints t={t} spots={[[570, 300, 7], [860, 296, 7], [280, 296, 6], [1150, 296, 6]]} colour="#ffd9a0" />
        <Smoke id="nh-smoke" x={640} y={560} t={t} h={620} colour="#b9aca0" n={9} opacity={0.2} spread={60} wind={-40} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={574} width={2080} height={700} fill={mix(wood, p.stone, 0.35)} />
        {Array.from({length: 18}, (_, i) => <path key={i} stroke={dark} strokeWidth={2} opacity={0.3}
          d={`M${-300 + i * 110} 576 L${-560 + i * 150} 760`} />)}
        <Cracks seed="nh-floor" x0={-200} x1={1500} y0={590} y1={740} n={40} len={80} colour={dark} opacity={0.3} width={1.5} />
        <rect x={-400} y={574} width={2080} height={700} fill="#8a6a58" style={{mixBlendMode: "multiply"}} />
        {/* The long hearth: a stone-lined fire down the middle of the hall, with benches either side. */}
        <LightPool id="nh-pool" x={640} y={660} rx={560} ry={90} colour="#ff8a3a" opacity={0.6 * fl(1)} />
        <LightPool id="nh-pool2" x={640} y={650} rx={260} ry={46} colour="#ffc875" opacity={0.5 * fl(2)} />
        <rect x={360} y={640} width={560} height={30} rx={10} fill={mix(p.stone, p.shadow, 0.7)} />
        <rect x={360} y={640} width={560} height={6} rx={3} fill="#ff9a40" opacity={0.5} />
        {[400, 460, 520, 580, 640, 700, 760, 820, 880].map((x, i) =>
          <path key={x} d={`M${x} 646 q${6 + (i % 3) * 3} -10 ${14} 0 z`} fill="#ff7a28" opacity={0.7 * fl(i)} />)}
        <WarmFlame id="nh-f1" x={520} y={650} size={1.5} t={t} seed={1} />
        <WarmFlame id="nh-f2" x={760} y={650} size={1.7} t={t} seed={2} />
        <rect x={-200} y={600} width={420} height={22} fill={wood} />
        <rect x={1060} y={600} width={420} height={22} fill={wood} />
        <rect x={-200} y={600} width={420} height={4} fill="#ff9a40" opacity={0.25} />
        <rect x={1060} y={600} width={420} height={4} fill="#ff9a40" opacity={0.25} />
        <Motes t={t} x0={420} x1={860} y0={330} y1={650} n={22} seed="nh-e" colour="#ffb15a" size={2.2} speed={70} drift={14} />
        {children}
      </Layer>
      <Foreground id="nh-fg" cam={cam} dim={0.45}>{({at}) => <>
        {/* A near roof post on each side, and a bench end. */}
        <g transform={at(0, 360)}><rect x={-50} y={-700} width={90} height={1400} fill={mix(wood, "#000", 0.35)} />
          <rect x={-50} y={-700} width={10} height={1400} fill="#ff9a40" opacity={0.35} /></g>
        <g transform={at(1280, 360)}><rect x={-30} y={-700} width={80} height={1400} fill={mix(wood, "#000", 0.4)} />
          <rect x={30} y={-700} width={8} height={1400} fill="#ff9a40" opacity={0.3} /></g>
        <g transform={at(1180, 740)}><rect x={-200} y={-30} width={300} height={60} fill={mix(wood, "#000", 0.3)} /></g>
      </>}</Foreground>
      <Vignette id="nh-vig" colour="#1c0c06" strength={0.6} />
    </>
  );
}

/** Asgard: golden halls of the gods on a high crag, the rainbow bridge Bifrost arching down out of the clouds. */
function Asgard({p, time, t, cam, children}: SettingProps) {
  const gold = p.cloth.gold, goldShade = mix(gold, p.shadow, 0.3);
  const rainbow = [p.cloth.red, p.cloth.orange, p.cloth.yellow, p.cloth.green, p.cloth.blue, p.cloth.purple];
  const warm = "#ffd27a", fl = (i: number) => flicker(t, i);
  // Points along the arc of Bifrost, for its glow.
  const arc = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map((u) => ({
    x: (1 - u) ** 2 * -200 + 2 * (1 - u) * u * 300 + u * u * 820,
    y: (1 - u) ** 2 * 650 + 2 * (1 - u) * u * 70 + u * u * 390,
  }));
  return (
    <>
      <Layer cam={cam} depth={0}>
        <Sky p={{...p, sky: {...p.sky, day: ["#d9a85a", "#fff0c4"] as [string, string]}}} time={time} t={t} id="asgard" sunX={1000} sunY={150} />
        <Dim colour="#e0c8a0" />
        <Glow id="as-sun" x={1000} y={150} r={520} colour={warm} opacity={0.5} />
        <Glow id="as-haze" x={640} y={540} r={900} squash={0.3} colour={warm} opacity={0.4} />
      </Layer>
      <Layer cam={cam} depth={0.15}>
        {/* Bifrost: bands of colour arching from the left out of the clouds, glowing along its length. */}
        {arc.map((a, i) => <Glow key={i} id={`as-bf${i}`} x={a.x} y={a.y} r={150} colour={rainbow[i % 6]} opacity={0.3} />)}
        {rainbow.map((c, i) => <path key={i} d={`M-200 ${620 + i * 10} Q300 ${40 + i * 10} 820 ${360 + i * 10}`}
          stroke={c} strokeWidth={11} fill="none" opacity={0.88} />)}
        <path d="M-200 616 Q300 36 820 356" stroke="#fff" strokeWidth={3} fill="none" opacity={0.35} />
        <Motes t={t} x0={-100} x1={820} y0={140} y1={560} n={26} seed="as-bf" colour="#fff4c8" size={2.2} speed={14} drift={18} opacity={0.8} />
        {/* The crag and the golden halls with steep roofs, their doors alight. */}
        <path fill={mix(p.stone, p.mist, 0.4)} d="M700 520 L780 300 L900 250 L1060 270 L1180 330 L1300 520 Z" />
        <path fill={mix(p.stone, p.shadow, 0.35)} opacity={0.4} d="M900 250 L1060 270 L1180 330 L1300 520 L1000 520 Z" />
        <Cracks seed="as-crag" x0={720} x1={1280} y0={310} y1={510} n={14} len={44} colour={mix(p.stone, p.shadow, 0.5)} opacity={0.4} />
        {[[820, 300, 90, 120], [930, 250, 120, 160], [1070, 290, 100, 130]].map(([x, y, w, h], i) => (
          <g key={i}>
            <Glow id={`as-hall${i}`} x={x} y={y - h * 0.5} r={w * 1.5} colour={warm} opacity={0.4 * fl(i)} />
            <rect x={x - w / 2} y={y - h * 0.55} width={w} height={h * 0.55} fill={gold} />
            <rect x={x} y={y - h * 0.55} width={w / 2} height={h * 0.55} fill={goldShade} />
            <path fill={mix(gold, p.clay, 0.3)} d={`M${x - w / 2 - 10} ${y - h * 0.55} L${x} ${y - h} L${x + w / 2 + 10} ${y - h * 0.55} Z`} />
            <rect x={x - 10} y={y - h * 0.32} width={20} height={h * 0.32} fill="#fff0b8" />
            <Glints t={t} seed={i} spots={[[x - w / 2 + 6, y - h * 0.55, 6], [x, y - h, 8]]} />
          </g>
        ))}
      </Layer>
      {/* Clouds below, in two banks at different depths. */}
      <Layer cam={cam} depth={0.3}>
        {[0, 1, 2, 3, 4, 5].map((i) => <CloudBank key={i} seed={`as-c${i}`} x={(i * 330 - 60 + t * -4 + 4000) % 1900 - 250} y={500 + (i % 2) * 40}
          w={300 + 80 * (i % 3)} colour="#fff6e0" shade="#e8c690" opacity={0.85} />)}
      </Layer>
      <Layer cam={cam} depth={0.6}>
        {[0, 1, 2, 3].map((i) => <CloudBank key={i} seed={`as-d${i}`} x={(i * 520 + 40 + t * 6) % 1900 - 250} y={640 + (i % 2) * 20}
          w={460} colour="#ffefd0" shade="#d9ac70" opacity={0.9} />)}
      </Layer>
      <Layer cam={cam} depth={1}>
        {/* The plaza at the bridge's foot: pale stone with gold inlay, lit gold. */}
        <Ground y={600} colour={mix(p.bone, p.stone, 0.35)} p={p} />
        <rect x={-400} y={600} width={2080} height={700} fill="#c8b89a" style={{mixBlendMode: "multiply"}} />
        {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-200 + i * 200} 610 L${-280 + i * 230} 760`} stroke={gold} strokeWidth={3} opacity={0.55} />)}
        {[0, 1, 2].map((i) => <path key={i} d={`M-400 ${640 + i * 50} L1700 ${640 + i * 50}`} stroke={gold} strokeWidth={2} opacity={0.3} />)}
        <LightPool id="as-pool" x={640} y={650} rx={620} ry={80} colour={warm} opacity={0.5} />
        <LightPool id="as-pool2" x={1000} y={620} rx={260} ry={34} colour="#fff0b8" opacity={0.45} />
        <Glints t={t} seed={2} spots={[[150, 640, 8], [420, 700, 9], [860, 690, 8], [1130, 640, 8], [640, 740, 7]]} />
        <Motes t={t} x0={0} x1={1280} y0={300} y1={640} n={16} seed="as-gold" colour="#ffe9a0" size={2} speed={9} drift={14} opacity={0.6} />
        {children}
      </Layer>
      <Foreground id="as-fg" cam={cam} dim={0.62}>{({at, k}) => <>
        {/* A gilded column at the left edge, and cloud wisps spilling into the bottom corners. */}
        <g transform={at(0, 360)}>
          <rect x={-60} y={-700} width={84} height={1400} fill="#c99a3e" />
          <rect x={-60} y={-700} width={12} height={1400} fill="#ffe8a8" opacity={0.7} />
          {[-150, 130].map((y) => <rect key={y} x={-68} y={y} width={100} height={16} fill="#ffe08a" />)}
        </g>
        <g transform={at(80, 730)}><CloudBank seed="as-f1" x={0} y={0} w={360 * k + 120} colour="#fff6e0" shade="#e8c690" opacity={0.9} /></g>
        <g transform={at(1230, 740)}><CloudBank seed="as-f2" x={0} y={0} w={420 * k + 120} colour="#fff6e0" shade="#e8c690" opacity={0.9} /></g>
      </>}</Foreground>
      <Vignette id="as-vig" colour="#3a2410" strength={0.45} />
    </>
  );
}

/** Jotunheim: the land of the frost giants, jagged ice peaks, snow, and a giant's hall of rough stone. */
function Jotunheim({p, t, cam, children}: SettingProps) {
  // Always cold and moonlit: the frost giants' land does not get a warm day.
  const moon = "#cfe6ff", ice = "#9fbfda", iceShade = "#3d5f88", rock = "#3a4a63", snow = "#aac1da";
  const nightSky = {...p, sky: {...p.sky, night: ["#0b1530", "#35527f"] as [string, string]}};
  const peaks = [[-150, 300], [120, 380], [420, 280], [700, 400], [980, 320], [1260, 380], [1520, 300]];
  return (
    <>
      <Layer cam={cam} depth={0}>
        <Sky p={nightSky} time="night" t={t} id="jotun" sunX={260} sunY={190} />
        <Glow id="jo-moon" x={260} y={190} r={460} colour={moon} opacity={0.45} />
        {/* A faint aurora drifting along the top. */}
        {[0, 1, 2].map((i) => (
          <g key={i} style={{mixBlendMode: "screen"}} opacity={0.2 + 0.06 * Math.sin(t * 0.5 + i)}>
            <defs><linearGradient id={`jo-au${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6fffc9" stopOpacity={0} /><stop offset="0.5" stopColor={i === 1 ? "#7fa8ff" : "#6fffc9"} stopOpacity={0.7} />
              <stop offset="1" stopColor="#6fffc9" stopOpacity={0} /></linearGradient></defs>
            <path fill={`url(#jo-au${i})`} d={`M-100 ${40 + i * 40} Q${300 + 40 * Math.sin(t * 0.4 + i)} ${-20 + i * 40} ${640} ${50 + i * 36}
              T1400 ${30 + i * 40} L1400 ${120 + i * 40} Q${900} ${150 + i * 40} ${640} ${130 + i * 36} T-100 ${140 + i * 40} Z`} />
          </g>
        ))}
      </Layer>
      <Layer cam={cam} depth={0.15}>
        {peaks.map(([x, h], i) => (
          <g key={i}>
            <path fill={mix(ice, iceShade, i % 2 ? 0.25 : 0.5)} d={`M${x - 170} 520 L${x - 40} ${520 - h * 0.7} L${x} ${520 - h} L${x + 50} ${520 - h * 0.75} L${x + 170} 520 Z`} />
            <path fill={iceShade} opacity={0.75} d={`M${x} ${520 - h} L${x + 50} ${520 - h * 0.75} L${x + 170} 520 L${x + 30} 520 Z`} />
            {/* The moon-side edge of each peak catches light. */}
            <path d={`M${x - 170} 520 L${x - 40} ${520 - h * 0.7} L${x} ${520 - h}`} stroke={moon} strokeWidth={3} fill="none" opacity={0.7} />
          </g>
        ))}
        <Glints t={t} colour="#dff1ff" spots={[[420, 270, 9], [700, 150, 9], [980, 220, 8], [120, 190, 7], [1260, 160, 8]]} />
        <Mist id="jo-mist" y={500} h={70} t={t} colour="#9fbce0" opacity={0.3} seed="jo-m" speed={5} />
      </Layer>
      <Layer cam={cam} depth={0.4}>
        {/* A giant's hall: huge rough blocks, a dark door twice a man's height, a cold light inside. */}
        <path fill={rock} d="M820 560 L830 300 L1180 280 L1200 560 Z" />
        <path fill="#1d2840" opacity={0.5} d="M1020 290 L1180 280 L1200 560 L1020 560 Z" />
        {Array.from({length: 4}, (_, r) => Array.from({length: 3}, (_, c) => (
          <path key={`${r}-${c}`} d={`M${830 + c * 120 + (r % 2) * 50} ${300 + r * 65} l110 0`} stroke={mix(rock, p.night, 0.5)} strokeWidth={3} />
        )))}
        <Cracks seed="jo-hall" x0={840} x1={1180} y0={310} y1={550} n={10} len={40} colour="#1d2840" opacity={0.5} />
        <path fill="#bfe0ff" d="M960 560 L960 400 Q1010 360 1060 400 L1060 560 Z" opacity={0.85} />
        <path fill="#2a4060" d="M972 560 L972 408 Q1010 376 1048 408 L1048 560 Z" />
        <Glow id="jo-door" x={1010} y={500} r={230} colour="#8fd0ff" opacity={0.5} />
        <path fill={ice} d="M810 300 L1210 276 L1190 300 L830 312 Z" />
        {Array.from({length: 6}, (_, i) => <path key={i} fill={ice} d={`M${850 + i * 60} 308 l8 ${26 + 14 * random(`ic${i}`)} l8 -${26 + 14 * random(`ic${i}`)} Z`} />)}
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={snow} p={p} />
        <rect x={-400} y={590} width={2080} height={700} fill="#8aa0c8" style={{mixBlendMode: "multiply"}} />
        {/* Moonlight on the snow, and a cold pool of the hall's light before its door. */}
        <LightPool id="jo-pool1" x={330} y={650} rx={560} ry={70} colour={moon} opacity={0.5} />
        <LightPool id="jo-pool2" x={1010} y={620} rx={200} ry={26} colour="#8fd0ff" opacity={0.55} />
        {/* Wind-blown drifts: long soft ridges with a blue shadow side. */}
        {[[100, 640, 420], [700, 700, 520], [1100, 660, 380], [380, 740, 440]].map(([x, y, w], i) => (
          <g key={i}>
            <path d={`M${x} ${y} Q${x + w / 2} ${y - 22} ${x + w} ${y} Q${x + w / 2} ${y + 10} ${x} ${y} Z`} fill="#c6d8ee" opacity={0.28} />
            <path d={`M${x} ${y} Q${x + w / 2} ${y + 12} ${x + w} ${y}`} stroke="#4a6690" strokeWidth={3} fill="none" opacity={0.35} />
          </g>
        ))}
        {/* Snow blown low along the ground, and snow falling. */}
        <Motes t={t} x0={-100} x1={1400} y0={600} y1={700} n={22} seed="jo-drift" colour="#e6f2ff" size={2.2} speed={0} drift={60} opacity={0.5} />
        <Glints t={t} colour="#e8f6ff" seed={4} spots={[[120, 650, 7], [520, 700, 8], [880, 720, 7], [1180, 670, 8], [700, 640, 6]]} />
        {Array.from({length: 30}, (_, i) => {
          const x = (random(`sx${i}`) * 1600 - 160 + t * 30 * (0.5 + random(`sv${i}`))) % 1600 - 160;
          const y = (random(`sy${i}`) * 720 + t * 60 * (0.6 + random(`sw${i}`))) % 720;
          return <circle key={i} cx={x} cy={y} r={2 + 2 * random(`sr${i}`)} fill="#ffffff" opacity={0.75} />;
        })}
        {children}
      </Layer>
      <Foreground id="jo-fg" cam={cam} dim={0.55}>{({at}) => <>
        {/* Ice spikes at the bottom corners, and big out-of-focus flakes at the edges. */}
        <g transform={at(0, 740)}>{[[-30, 150, 40], [30, 230, 46], [90, 120, 34]].map(([x, h, w], i) =>
          <path key={i} d={`M${x - w} 40 L${x} ${-h} L${x + w} 40 Z`} fill="#7fa6cf" />)}</g>
        <g transform={at(1280, 740)}>{[[-60, 130, 38], [0, 210, 46], [60, 160, 36]].map(([x, h, w], i) =>
          <path key={i} d={`M${x - w} 40 L${x} ${-h} L${x + w} 40 Z`} fill="#7fa6cf" />)}</g>
        {Array.from({length: 10}, (_, i) => {
          const left = i % 2 === 0;
          const sx = (left ? 40 : 1240) + 60 * random(`jf${i}`) * (left ? 1 : -1) + 14 * Math.sin(t + i);
          const sy = (random(`jfy${i}`) * 720 + t * (50 + 20 * random(`jfs${i}`))) % 720;
          return <g key={i} transform={at(sx, sy)}><circle r={5 + 5 * random(`jfr${i}`)} fill="#fff" opacity={0.7} /></g>;
        })}
      </>}</Foreground>
      <Vignette id="jo-vig" colour="#040a1c" strength={0.6} />
    </>
  );
}

/** Lanka: Ravana's golden city on its island, seen across the water from a palm-lined shore. */
function Lanka({p, time, t, cam, children}: SettingProps) {
  const gold = p.cloth.gold, goldShade = mix(gold, p.shadow, 0.3), sea = mix(p.deep, p.jade, 0.4);
  const warm = "#ffc46a", fl = (i: number) => flicker(t, i);
  const towers = (
    <>
      {[[520, 70], [600, 120], [690, 170], [780, 130], [860, 90], [930, 60]].map(([x, h], i) => (
        <g key={i}>
          <rect x={x - 26} y={440 - h} width={52} height={h} fill={i % 2 ? gold : goldShade} />
          {[0.3, 0.6].map((k) => <rect key={k} x={x - 30} y={440 - h * k} width={60} height={6} fill={mix(gold, p.clay, 0.3)} />)}
          <path fill={gold} d={`M${x - 26} ${440 - h} Q${x} ${400 - h - 30} ${x + 26} ${440 - h} Z`} />
          <path d={`M${x} ${400 - h - 18} l0 -18`} stroke={gold} strokeWidth={3} />
        </g>
      ))}
    </>
  );
  return (
    <>
      <Layer cam={cam} depth={0}>
        <Sky p={p} time={time} t={t} id="lanka" sunX={1050} sunY={200} /><Clouds p={p} t={t} />
        <Dim colour="#d6b4a0" />
        <Glow id="la-sun" x={1050} y={200} r={560} colour="#ffbd66" opacity={0.6} />
        <Glow id="la-haze" x={700} y={440} r={760} squash={0.3} colour="#ffc27a" opacity={0.5} />
      </Layer>
      <Layer cam={cam} depth={0.2}>
        <defs>
          <linearGradient id="la-sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={mix(sea, "#e89a52", 0.4)} /><stop offset="0.5" stopColor={sea} /><stop offset="1" stopColor={mix(sea, "#000", 0.4)} />
          </linearGradient>
        </defs>
        <rect x={-400} y={440} width={2080} height={200} fill="url(#la-sea)" />
        {/* The city's reflection and the sun's glitter on the water. */}
        <Reflect id="la-refl" y={440} fade={140} opacity={0.4}>{towers}
          <Glow id="la-rg" x={700} y={380} r={260} colour={warm} opacity={0.5} /></Reflect>
        {Array.from({length: 8}, (_, i) => <path key={i} d={`M${-300 + i * 230 + 20 * Math.sin(t + i)} ${470 + (i % 3) * 22} q20 -6 40 0`}
          stroke={mix(sea, "#ffe2b0", 0.45)} strokeWidth={3} fill="none" />)}
        {Array.from({length: 14}, (_, i) => <path key={`w${i}`} d={`M${560 + (i * 53) % 420 + 14 * Math.sin(t * 1.2 + i)} ${452 + (i * 17) % 90} l${30 + (i % 3) * 14} 0`}
          stroke="#ffd58c" strokeWidth={2.5} opacity={0.35 + 0.3 * Math.sin(t * 2 + i)} />)}
        <Glints t={t} colour="#fff0c0" seed={1} spots={[[600, 490, 8], [760, 510, 9], [880, 480, 8], [1040, 500, 8], [660, 540, 7], [820, 560, 7]]} />
        {/* The island and its gleaming city: stepped towers with domes, all gold, windows lit. */}
        <path fill={mix(p.jade, p.deep, 0.5)} d="M420 460 Q700 380 1000 460 Z" />
        {towers}
        {[[520, 70], [600, 120], [690, 170], [780, 130], [860, 90], [930, 60]].map(([x, h], i) => (
          <g key={i}>
            {[0.25, 0.5, 0.75].map((k) => <rect key={k} x={x - 4} y={440 - h * k - 10} width={8} height={12} rx={3} fill="#fff4c8" opacity={0.85 * fl(i + k * 5)} />)}
            <Glow id={`la-tw${i}`} x={x} y={440 - h * 0.5} r={70} colour={warm} opacity={0.35} />
          </g>
        ))}
        <Glow id="la-city" x={700} y={340} r={420} squash={0.7} colour={warm} opacity={0.42} />
        <Glints t={t} seed={5} spots={[[520, 330, 8], [690, 262, 9], [860, 342, 8], [930, 372, 7]]} />
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <Tree x={60} base={610} size={1.1} p={p} kind="palm" t={t} seed="lanka-palm-1" />
        <Tree x={1240} base={610} size={0.95} p={p} kind="palm" t={t} seed="lanka-palm-2" />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={600} colour={mix(p.bone, p.honey, 0.35)} p={p} />
        <rect x={-400} y={600} width={2080} height={700} fill="#d0a888" style={{mixBlendMode: "multiply"}} />
        {/* Wet sand at the water's edge catching the glow. */}
        <LightPool id="la-pool" x={760} y={618} rx={560} ry={40} colour={warm} opacity={0.6} />
        <LightPool id="la-pool2" x={760} y={680} rx={440} ry={50} colour="#ffd9a0" opacity={0.3} />
        <Motes t={t} x0={0} x1={1280} y0={380} y1={640} n={14} seed="la-m" colour="#ffe3b0" size={2} speed={8} drift={16} opacity={0.5} />
        {children}
      </Layer>
      <Foreground id="la-fg" cam={cam} dim={0.45}>{({at}) => <>
        {/* Palms leaning in from both edges, near and out of focus. */}
        <g transform={at(30, 760)}><Tree x={0} base={0} size={2.3} p={p} kind="palm" t={t} seed="lanka-fg-1" /></g>
        <g transform={at(1260, 760)}><g transform="scale(-1 1)"><Tree x={0} base={0} size={2.0} p={p} kind="palm" t={t} seed="lanka-fg-2" /></g></g>
      </>}</Foreground>
      <Vignette id="la-vig" colour="#3a1408" strength={0.45} />
    </>
  );
}

/** Svarga, Indra's heaven: golden temple spires on a sea of clouds, a great cusped gate of gold, a floor of cloud. */
function Svarga({p, time, t, cam, children}: SettingProps) {
  const gold = p.cloth.gold, deepGold = mix(gold, "#8a4a10", 0.35), pale = mix(gold, "#fff6dc", 0.55);
  const floor = mix("#fff8ec", gold, 0.12), sun = "#fff2c8", fl = (i: number) => flicker(t, i);
  const spire = (x: number, h: number, w: number, key: string) => <g key={key}>
    <path fill={mix(pale, p.mist, 0.35)} d={`M${x - w} 470 L${x - w * 0.8} ${470 - h * 0.55} Q${x - w * 0.5} ${470 - h * 0.95} ${x} ${470 - h}
      Q${x + w * 0.5} ${470 - h * 0.95} ${x + w * 0.8} ${470 - h * 0.55} L${x + w} 470 Z`} />
    <circle cx={x} cy={470 - h - 8} r={7} fill={pale} />
  </g>;
  return (
    <>
      <Layer cam={cam} depth={0}>
        <Sky p={{...p, sky: {...p.sky, day: ["#e9b48a", "#fff0cf"] as [string, string]}}} time={time} t={t} id="svarga" sunX={640} sunY={150} />
        <Glow id="sv-sun" x={640} y={160} r={620} colour={sun} opacity={0.65} />
      </Layer>
      <Layer cam={cam} depth={0.12}>
        {[[110, 170, 60], [300, 230, 70], [990, 250, 76], [1190, 180, 62], [1480, 210, 66]].map(([x, h, w], i) => spire(x, h, w, `s${i}`))}
      </Layer>
      <Layer cam={cam} depth={0.25}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <CloudBank key={i} seed={`sv-a${i}`} x={(i * 290 - 80 + t * -5 + 4000) % 1900 - 260} y={470 + (i % 3) * 22}
          w={280 + 60 * (i % 3)} colour="#fffaf0" shade="#ead2c4" opacity={0.95} />)}
      </Layer>
      <Layer cam={cam} depth={0.5}>
        {/* The gate of heaven: two golden towers and a cusped arch full of light. */}
        <Glow id="sv-gate" x={640} y={360} r={330} colour={sun} opacity={0.55 * fl(1)} />
        {[400, 880].map((x) => <g key={x}>
          <rect x={x - 46} y={250} width={92} height={330} fill={gold} />
          <rect x={x + 18} y={250} width={28} height={330} fill={deepGold} opacity={0.45} />
          <path fill={gold} d={`M${x - 56} 252 Q${x - 40} 170 ${x} 140 Q${x + 40} 170 ${x + 56} 252 Z`} />
          <circle cx={x} cy={132} r={9} fill={pale} />
          {[300, 380, 460].map((y) => <rect key={y} x={x - 46} y={y} width={92} height={8} fill={deepGold} opacity={0.5} />)}
        </g>)}
        <path fill={gold} d="M446 300 L834 300 L834 580 L446 580 Z" />
        <path fill="#fff6dc" d="M490 580 L490 400 Q500 330 548 318 Q560 268 600 262 Q620 218 640 210 Q660 218 680 262 Q720 268 732 318 Q780 330 790 400 L790 580 Z" />
        <path fill={sun} opacity={0.8} d="M530 580 L530 410 Q540 350 580 338 Q600 290 640 270 Q680 290 700 338 Q740 350 750 410 L750 580 Z" />
        <rect x={446} y={290} width={388} height={14} fill={deepGold} opacity={0.6} />
        <Glints t={t} colour="#fffbe0" spots={[[400, 150, 9], [880, 150, 9], [640, 226, 8], [470, 320, 7], [810, 320, 7]]} />
        <LightShaft id="sv-s1" x1={560} x2={720} y1={300} x3={380} x4={900} y2={640} colour={sun} opacity={0.3} />
      </Layer>
      <Layer cam={cam} depth={0.7}>
        {[0, 1, 2, 3].map((i) => <CloudBank key={i} seed={`sv-b${i}`} x={(i * 480 + 100 + t * 7) % 1900 - 260} y={600 + (i % 2) * 30}
          w={440} colour="#fffaf2" shade="#ecd6c8" opacity={0.95} />)}
      </Layer>
      <Layer cam={cam} depth={1}>
        {/* A floor of packed cloud, warm where the gate's light lands on it. */}
        <rect x={-400} y={588} width={2080} height={390} fill={floor} />
        <path d="M-400 588 Q-200 572 0 588 T400 588 T800 588 T1200 588 T1680 588" fill="none" stroke="#ffffff" strokeWidth={10} opacity={0.8} />
        <LightPool id="sv-p1" x={640} y={640} rx={320} ry={50} colour={sun} opacity={0.75 * fl(0)} />
        <LightPool id="sv-p2" x={300} y={660} rx={200} ry={34} colour={sun} opacity={0.35} />
        <Motes t={t} x0={100} x1={1180} y0={160} y1={600} n={22} seed="sv-m" colour="#fff4c8" size={2.2} speed={7} drift={14} opacity={0.7} />
        {children}
      </Layer>
      <Foreground id="sv-fg" cam={cam} dim={0.6}>{({at, k}) => <>
        <g transform={at(1180, 744)}><CloudBank seed="sv-f1" x={0} y={0} w={420 * k + 160} colour="#fffaf2" shade="#e8d2c6" opacity={0.92} /></g>
        <g transform={at(140, 750)}><CloudBank seed="sv-f2" x={0} y={0} w={320 * k + 120} colour="#fffaf2" shade="#e8d2c6" opacity={0.92} /></g>
      </>}</Foreground>
      <Vignette id="sv-vig" colour="#5a3a20" strength={0.25} />
    </>
  );
}

/** Mount Olympus: a marble terrace of the gods high above a sea of clouds, other peaks breaking through. */
function Olympus({p, time, t, cam, children}: SettingProps) {
  const marble = mix(p.bone, "#ffffff", 0.4), vein = mix(p.stone, p.bone, 0.4), gold = p.cloth.gold;
  const sun = "#fff4d0", fl = (i: number) => flicker(t, i);
  return (
    <>
      <Layer cam={cam} depth={0}>
        <Sky p={{...p, sky: {...p.sky, day: ["#79b8e6", "#fbf1d6"] as [string, string]}}} time={time} t={t} id="olympus" sunX={980} sunY={160} />
        <Dim colour="#f0ece0" />
        <Glow id="ol-sun" x={980} y={160} r={560} colour={sun} opacity={0.6} />
      </Layer>
      <Layer cam={cam} depth={0.12}>
        {[[100, 200], [400, 140], [1150, 220], [1450, 160]].map(([x, h], i) => (
          <g key={i}>
            <path fill={mix(p.mist, p.bone, 0.3)} d={`M${x - 160} 470 L${x} ${470 - h} L${x + 160} 470 Z`} />
            <path fill="#fff" opacity={0.7} d={`M${x} ${470 - h} L${x + 34} ${470 - h * 0.78} L${x + 8} ${470 - h * 0.82} L${x - 16} ${470 - h * 0.74} L${x - 34} ${470 - h * 0.78} Z`} />
          </g>
        ))}
      </Layer>
      {/* The sea of clouds below, in banks that drift at different speeds. */}
      <Layer cam={cam} depth={0.25}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <CloudBank key={i} seed={`ol-a${i}`} x={(i * 290 - 80 + t * -5 + 4000) % 1900 - 260} y={470 + (i % 3) * 22}
          w={280 + 60 * (i % 3)} colour="#ffffff" shade="#c9d8e0" opacity={0.92} />)}
      </Layer>
      <Layer cam={cam} depth={0.5}>
        {/* A colonnade with gilded capitals and a pediment with a golden sun. */}
        <Glow id="ol-ped" x={640} y={170} r={200} colour={sun} opacity={0.4} />
        <path fill={marble} d="M240 200 L640 110 L1040 200 Z" />
        <path fill={vein} opacity={0.4} d="M640 110 L1040 200 L640 200 Z" />
        <circle cx={640} cy={170} r={22} fill={gold} />
        <rect x={240} y={200} width={800} height={24} fill={vein} />
        {Array.from({length: 7}, (_, i) => {
          const x = 280 + i * 120;
          return <g key={i}>
            <rect x={x - 18} y={224} width={36} height={340} fill={marble} />
            <rect x={x + 6} y={224} width={12} height={340} fill={vein} opacity={0.6} />
            {[-8, 0].map((o) => <path key={o} d={`M${x + o} 240 L${x + o} 548`} stroke={vein} strokeWidth={1.5} opacity={0.5} />)}
            <rect x={x - 26} y={224} width={52} height={14} fill={gold} />
            <rect x={x - 24} y={552} width={48} height={12} fill={vein} />
          </g>;
        })}
        <rect x={200} y={564} width={880} height={20} fill={vein} />
        <Glints t={t} colour="#fffbe0" spots={Array.from({length: 7}, (_, i) => [280 + i * 120 + 12, 228, 8] as [number, number, number])} />
        {/* Sun shafts raking down through the colonnade from the upper right. */}
        <LightShaft id="ol-s1" x1={760} x2={880} y1={-20} x3={300} x4={470} y2={600} colour={sun} opacity={0.26} />
        <LightShaft id="ol-s2" x1={920} x2={1010} y1={-20} x3={600} x4={720} y2={600} colour={sun} opacity={0.2} />
        <LightShaft id="ol-s3" x1={620} x2={690} y1={-20} x3={60} x4={160} y2={600} colour={sun} opacity={0.16} />
      </Layer>
      <Layer cam={cam} depth={0.7}>
        {[0, 1, 2, 3].map((i) => <CloudBank key={i} seed={`ol-b${i}`} x={(i * 480 + 100 + t * 7) % 1900 - 260} y={600 + (i % 2) * 30}
          w={440} colour="#ffffff" shade="#c4d4de" opacity={0.95} />)}
      </Layer>
      <Layer cam={cam} depth={1}>
        {/* Polished marble flags, bright, with the shafts landing on them. */}
        <TiledFloor id="ol-floor" y={590} base={marble} alt={mix(marble, vein, 0.28)} grout={mix(vein, "#000", 0.2)} />
        <LightPool id="ol-p1" x={400} y={650} rx={250} ry={44} colour={sun} opacity={0.65 * fl(0)} />
        <LightPool id="ol-p2" x={680} y={640} rx={230} ry={40} colour={sun} opacity={0.55} />
        <LightPool id="ol-p3" x={190} y={620} rx={200} ry={34} colour={sun} opacity={0.4} />
        <Glints t={t} seed={7} colour="#ffffff" spots={[[300, 640, 9], [560, 700, 9], [820, 660, 8], [1050, 700, 8], [140, 700, 7], [1200, 640, 7]]} />
        <Motes t={t} x0={100} x1={1180} y0={200} y1={600} n={18} seed="ol-m" colour="#fff8d8" size={2} speed={8} drift={14} opacity={0.6} />
        {children}
      </Layer>
      <Foreground id="ol-fg" cam={cam} dim={0.7}>{({at, k}) => <>
        {/* The shaft of a nearer column on the left, and clouds spilling over the terrace edge at the bottom. */}
        <g transform={at(0, 360)}>
          <rect x={-60} y={-700} width={84} height={1400} fill="#d6d0c0" />
          <rect x={-60} y={-700} width={12} height={1400} fill="#fff" opacity={0.7} />
          {[-120, 150].map((y) => <rect key={y} x={-68} y={y} width={100} height={16} fill={gold} />)}
        </g>
        <g transform={at(1180, 744)}><CloudBank seed="ol-f1" x={0} y={0} w={420 * k + 160} colour="#ffffff" shade="#cdd9e2" opacity={0.92} /></g>
        <g transform={at(160, 750)}><CloudBank seed="ol-f2" x={0} y={0} w={320 * k + 120} colour="#ffffff" shade="#cdd9e2" opacity={0.92} /></g>
      </>}</Foreground>
      <Vignette id="ol-vig" colour="#4a4030" strength={0.3} />
    </>
  );
}

/** A cave: rough rock framing the frame, stalactites, the bright mouth behind, a torch glow on the walls. */
function Cave({p, time, t, cam, children}: SettingProps) {
  const rock = mix(p.stone, p.night, 0.66), rockLight = mix(rock, "#9fb0c8", 0.22), deep = mix(p.night, rock, 0.3);
  const day = daylight(time), fl = (i: number) => flicker(t, i), str = Math.max(day.window_strength, 0.45);
  const tips = [[250, 170], [520, 160], [790, 175], [1010, 160]];
  return (
    <>
      <Layer cam={cam} depth={0.2}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={deep} />
        <Cracks seed="cv-back" x0={-300} x1={1600} y0={-100} y1={560} n={46} len={80} colour={mix(deep, "#000", 0.5)} opacity={0.5} width={2} />
        {/* The mouth: daylight (or night) in an irregular opening at the back. */}
        <clipPath id="cave-mouth"><path d="M480 560 Q470 330 560 260 Q660 200 760 270 Q840 340 820 560 Z" /></clipPath>
        <g clipPath="url(#cave-mouth)"><Sky p={p} time={time} t={t} id="cave-sky" compact sunX={650} sunY={380} /></g>
        <path d="M480 560 Q470 330 560 260 Q660 200 760 270 Q840 340 820 560" stroke={rock} strokeWidth={30} fill="none" />
        <path d="M498 560 Q488 336 566 276 Q660 220 748 280" stroke={rockLight} strokeWidth={4} fill="none" opacity={0.7} />
        <Glow id="cv-mouth" x={650} y={400} r={440} squash={0.95} colour={day.window} opacity={0.4 * str} />
      </Layer>
      <Layer cam={cam} depth={0.6}>
        <path fill={rock} d="M-400 -300 L1680 -300 L1680 120 Q1400 60 1200 160 Q1000 90 800 150 Q600 80 400 160 Q200 70 -400 130 Z" />
        <Cracks seed="cv-roof" x0={-300} x1={1600} y0={-120} y1={110} n={30} len={70} colour={mix(rock, "#000", 0.5)} opacity={0.5} />
        {Array.from({length: 14}, (_, i) => {
          const x = -280 + i * 130 + 40 * random(`st${i}`), y = 110 + 40 * random(`sy${i}`), h = 40 + 70 * random(`sh${i}`);
          return <g key={i}><path fill={i % 2 ? rock : rockLight} d={`M${x - 16} ${y} L${x} ${y + h} L${x + 16} ${y} Z`} />
            <path d={`M${x - 16} ${y} L${x} ${y + h}`} stroke={rockLight} strokeWidth={2} opacity={0.6} /></g>;
        })}
        <path fill={rock} d="M-400 -300 L-60 -300 Q60 200 0 620 L-400 620 Z" />
        <path fill={rock} d="M1680 -300 L1340 -300 Q1220 220 1290 620 L1680 620 Z" />
        <path d="M1340 -300 Q1220 220 1290 620" stroke={rockLight} strokeWidth={3} fill="none" opacity={0.5} />
        {/* A torch in an iron bracket on the right wall: it lights the rock around it. */}
        <rect x={1146} y={352} width={8} height={90} fill="#2a2018" />
        <path d="M1130 350 L1170 350 L1162 372 L1138 372 Z" fill="#3a2e22" />
        <WarmFlame id="cv-torch" x={1150} y={352} size={0.9} t={t} seed={7} />
        <Glow id="cv-tg" x={1150} y={330} r={300 * fl(7)} colour="#ff9440" opacity={0.6} />
        <Glow id="cv-tg2" x={1150} y={330} r={120} colour="#ffd08a" opacity={0.4 * fl(8)} />
        <Motes t={t} x0={1110} x1={1190} y0={200} y1={340} n={7} seed="cv-sp" colour="#ffb15a" size={2} speed={30} drift={10} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={mix(rock, p.stone, 0.3)} p={p} />
        <rect x={-400} y={590} width={2080} height={700} fill="#7a8396" style={{mixBlendMode: "multiply"}} />
        <Cracks seed="cv-floor" x0={-200} x1={1500} y0={600} y1={740} n={22} len={70} colour={deep} opacity={0.4} />
        {/* Daylight from the mouth lands on the floor in a cool pool; the torch's warm pool is on the right. */}
        <LightShaft id="cv-shaft" x1={560} x2={740} y1={300} x3={400} x4={900} y2={610} colour={day.window} opacity={0.2 * str} />
        <LightPool id="cv-p1" x={650} y={630} rx={340} ry={56} colour={day.window} opacity={0.6 * str} />
        <LightPool id="cv-p2" x={1130} y={650} rx={300} ry={50} colour="#ff9440" opacity={0.55 * fl(7)} />
        {/* Damp: puddles that reflect the mouth and the torch, with drips falling into them and rippling. */}
        {[[300, 670, 90], [640, 700, 120], [1010, 660, 80], [1180, 720, 70]].map(([x, y, rx], i) => {
          const warm = x > 900, ph = ((t * 0.7 + i * 0.37) % 1);
          return (
            <g key={i}>
              <ellipse cx={x} cy={y} rx={rx} ry={rx * 0.16} fill={mix(deep, "#000", 0.3)} opacity={0.45} />
              <ellipse cx={x} cy={y} rx={rx * 0.85} ry={rx * 0.13} fill={warm ? "#ffa04e" : day.window} opacity={0.4 * (warm ? fl(7) : str)} style={{mixBlendMode: "screen"}} />
              <ellipse cx={x} cy={y} rx={rx * (0.2 + ph * 0.6)} ry={rx * (0.2 + ph * 0.6) * 0.18} fill="none" stroke="#fff" strokeWidth={1.5} opacity={0.3 * (1 - ph)} />
            </g>
          );
        })}
        {tips.map(([x, y], i) => {
          const ph = ((t * 0.55 + i * 0.29) % 1), fall = ph * ph;
          return <ellipse key={i} cx={x} cy={y + fall * (i % 2 ? 490 : 520)} rx={2.2} ry={4} fill="#cfe0f0" opacity={0.8 * Math.min(1, ph * 6) * (ph > 0.97 ? 0 : 1)} />;
        })}
        {/* Stalagmites rising at the edges of the floor. */}
        {[[40, 70], [1230, 90], [1090, 50]].map(([x, h], i) => <path key={i} fill={i % 2 ? rock : rockLight} d={`M${x - 22} 610 L${x} ${610 - h} L${x + 22} 610 Z`} />)}
        <Mist id="cv-mist" y={640} h={60} t={t} colour="#8fa6c0" opacity={0.18} n={4} seed="cv-m" speed={4} />
        <Motes t={t} x0={480} x1={860} y0={260} y1={600} n={16} seed="cv-d" colour={day.window} size={1.8} speed={6} drift={14} opacity={0.6} />
        {children}
      </Layer>
      <Foreground id="cv-fg" cam={cam} dim={0.35}>{({at}) => <>
        {/* Stalactites hanging in from the top corners, a dark boulder at the bottom left. */}
        <g transform={at(110, 0)}>{[[-60, 110], [0, 190], [60, 130]].map(([x, h], i) =>
          <path key={i} d={`M${x - 30} -40 L${x} ${h} L${x + 30} -40 Z`} fill="#6a7690" />)}</g>
        <g transform={at(1190, 0)}>{[[-40, 150], [20, 220], [80, 120]].map(([x, h], i) =>
          <path key={i} d={`M${x - 34} -40 L${x} ${h} L${x + 34} -40 Z`} fill="#6a7690" />)}</g>
        <g transform={at(40, 760)}><path d="M-200 80 Q-160 -40 0 -55 Q150 -50 190 80 Z" fill="#59647c" /></g>
        <g transform={at(1270, 765)}><path d="M-160 80 Q-120 -25 20 -38 Q120 -32 150 80 Z" fill="#59647c" /></g>
      </>}</Foreground>
      <Vignette id="cv-vig" colour="#03060d" strength={0.65} />
    </>
  );
}

/** The underworld: Hades or Patala or Hel. A vast dark cavern, a glowing river, pale flowers and a great gate. */
function Underworld({p, t, cam, children}: SettingProps) {
  // Lit by cold green fire and the river, not the sky: dark, but never so dark that the people disappear.
  const dark = mix(mix(p.night, p.cloth.purple, 0.3), p.stone, 0.12), rock = mix(dark, p.stone, 0.3),
    glow = mix(p.jade, "#9fe8e0", 0.55), fire = "#59ffd0", fl = (i: number) => flicker(t, i);
  const GreenFlame = (a: {id: string; x: number; y: number; size: number; seed: number}) =>
    <Flame {...a} t={t} outer="#1fa88c" mid="#59ffd0" core="#eafff8" halo="#3dffc8" />;
  return (
    <>
      <Layer cam={cam} depth={0.1}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={dark} />
        <Ridge seed="under-far" base={430} height={220} peaks={8} sharp colour={mix(dark, p.night, 0.4)} />
        <Cracks seed="uw-back" x0={-300} x1={1600} y0={-100} y1={420} n={36} len={80} colour={p.night} opacity={0.5} />
        <Dim colour="#8f98b0" />
        {/* The gate: two black pillars and an arch, cold green light between, and rays out of it. */}
        <Glow id="uw-gate" x={680} y={320} r={420} colour={glow} opacity={0.35 + 0.05 * Math.sin(t * 2)} />
        <rect x={600} y={180} width={160} height={260} fill={glow} opacity={0.35 + 0.06 * Math.sin(t * 2)} />
        <rect x={620} y={200} width={120} height={240} fill="#e8fff8" opacity={0.2} />
        <LightShaft id="uw-ray1" x1={600} x2={760} y1={200} x3={380} x4={980} y2={560} colour={fire} opacity={0.22} />
        <rect x={560} y={160} width={40} height={280} fill={p.night} />
        <rect x={760} y={160} width={40} height={280} fill={p.night} />
        <path d="M540 170 Q680 60 820 170" stroke={p.night} strokeWidth={30} fill="none" />
        <path d="M560 160 L560 440 M760 160 L760 440" stroke={glow} strokeWidth={2} opacity={0.6} />
        {/* Cold braziers on the gate pillars. */}
        {[540, 820].map((x, i) => <g key={x}><path d={`M${x - 26} 150 L${x + 26} 150 L${x + 14} 176 L${x - 14} 176 Z`} fill="#10181e" />
          <GreenFlame id={`uw-gf${i}`} x={x} y={150} size={0.7} seed={i + 3} /></g>)}
      </Layer>
      <Layer cam={cam} depth={0.4}>
        {/* The river of the dead, glowing and slow, with wisps rising and mist over it. */}
        <path fill={mix(dark, glow, 0.6)} d="M-400 470 Q200 440 640 470 Q1100 500 1680 460 L1680 540 Q1100 560 640 530 Q200 510 -400 540 Z" />
        <Glow id="uw-river" x={640} y={500} r={760} squash={0.18} colour={fire} opacity={0.5} />
        {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-300 + i * 230 + 30 * Math.sin(t * 0.8 + i)} ${480 + (i % 3) * 20} q28 -7 56 0`}
          stroke="#c8fff0" strokeWidth={2.5} fill="none" opacity={0.45 + 0.25 * Math.sin(t * 1.5 + i)} />)}
        {Array.from({length: 9}, (_, i) => {
          const x = -200 + i * 220, rise = ((t * 18 + i * 40) % 140);
          return <g key={i} style={{mixBlendMode: "screen"}}><ellipse cx={x + 12 * Math.sin(t + i)} cy={480 - rise} rx={8} ry={16}
            fill={fire} opacity={0.35 * (1 - rise / 140)} /></g>;
        })}
        <Mist id="uw-mist" y={470} h={110} t={t} colour="#7fd8c8" opacity={0.3} n={6} seed="uw-m" speed={7} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={rock} p={p} />
        <rect x={-400} y={590} width={2080} height={700} fill="#8890a8" style={{mixBlendMode: "multiply"}} />
        <Cracks seed="uw-floor" x0={-200} x1={1500} y0={600} y1={740} n={24} len={70} colour={p.night} opacity={0.45} />
        {/* Green light from the river and the gate pooling on the dark floor. */}
        <LightPool id="uw-p1" x={640} y={610} rx={700} ry={70} colour={fire} opacity={0.5 + 0.06 * Math.sin(t * 2)} />
        <LightPool id="uw-p2" x={640} y={640} rx={300} ry={36} colour="#d8fff4" opacity={0.3} />
        <Mist id="uw-mist2" y={620} h={90} t={t} colour="#6fc9b8" opacity={0.28} n={6} seed="uw-m2" speed={5} />
        {/* Asphodel: pale flowers in the dark ground, faintly glowing. */}
        {Array.from({length: 26}, (_, i) => {
          const x = -300 + i * 72 + 30 * random(`as${i}`), y = 610 + 120 * random(`ay${i}`);
          return <g key={i}><path d={`M${x} ${y} l0 -14`} stroke={mix(p.jade, dark, 0.4)} strokeWidth={2} />
            <circle cx={x} cy={y - 16} r={4} fill={mix(p.bone, glow, 0.3)} opacity={0.85} />
            <circle cx={x} cy={y - 16} r={11} fill={fire} opacity={0.14 * (0.7 + 0.3 * Math.sin(t * 1.5 + i))} style={{mixBlendMode: "screen"}} /></g>;
        })}
        <Motes t={t} x0={0} x1={1280} y0={260} y1={620} n={22} seed="uw-w" colour="#a8ffe8" size={2.4} speed={12} drift={22} opacity={0.7} />
        {children}
      </Layer>
      <Foreground id="uw-fg" cam={cam} dim={0.4}>{({at}) => <>
        {/* Black stalactites at the top corners, a rock spur at the bottom, a green brazier at the right edge. */}
        <g transform={at(90, 0)}>{[[-50, 140], [10, 220], [70, 120]].map(([x, h], i) =>
          <path key={i} d={`M${x - 32} -40 L${x} ${h} L${x + 32} -40 Z`} fill="#3a4258" />)}</g>
        <g transform={at(1200, 0)}>{[[-60, 120], [0, 190], [60, 150]].map(([x, h], i) =>
          <path key={i} d={`M${x - 32} -40 L${x} ${h} L${x + 32} -40 Z`} fill="#3a4258" />)}</g>
        <g transform={at(30, 745)}><path d="M-180 80 Q-140 -80 10 -100 Q130 -80 160 80 Z" fill="#323a50" /></g>
        <g transform={at(1250, 720)}>
          <path d="M-46 -120 L46 -120 L24 -86 L16 0 L-16 0 L-24 -86 Z" fill="#1a232c" />
          <Flame id="uw-fgf" x={0} y={-120} size={1.1} t={t} outer="#1fa88c" mid="#59ffd0" core="#eafff8" halo="#3dffc8" seed={9} />
        </g>
      </>}</Foreground>
      <Vignette id="uw-vig" colour="#02070a" strength={0.6} />
    </>
  );
}

/** A forest ashram: a sage's thatched hut under a banyan, a sacred fire, a tulsi plant on its stand. */
function Ashram({p, time, t, cam, children}: SettingProps) {
  const thatch = mix(p.honey, p.clay, 0.35), mud = mix(p.clay, p.stone, 0.45), mudShade = mix(mud, p.shadow, 0.3);
  const leafDark = mix(p.jade, p.deep, 0.6), sun = "#fff0b0", day = daylight(time), fl = (i: number) => flicker(t, i);
  const sunk = Math.max(day.window_strength, 0.35);
  return (
    <>
      <Layer cam={cam} depth={0}>
        <Sky p={p} time={time} t={t} id="ashram" sunX={1000} sunY={170} />
        <Dim colour="#b2c09a" />
        <Glow id="ash-sun" x={1000} y={170} r={460} colour={sun} opacity={0.45 * sunk} />
      </Layer>
      <Layer cam={cam} depth={0.2}>
        <Ridge seed="ashram-hills" base={470} height={90} colour={mix(p.jade, p.mist, 0.5)} />
        {Array.from({length: 8}, (_, i) => <Tree key={i} x={-200 + i * 230} base={490} size={0.7} p={{...p, jade: mix(p.jade, p.deep, 0.35)}}
          kind="broad" t={t} seed={`af${i}`} />)}
        <Mist id="ash-mist" y={480} h={90} t={t} colour="#dfe9c0" opacity={0.35} n={5} seed="ash-m" speed={4} />
      </Layer>
      <Layer cam={cam} depth={0.5}>
        <Dim colour="#a8b890" />
        {/* The banyan: a broad canopy with hanging aerial roots. */}
        <rect x={110} y={250} width={46} height={340} fill={mix(p.clay, p.shadow, 0.5)} />
        <Cracks seed="ash-bark" x0={114} x1={152} y0={270} y1={580} n={10} len={30} colour={p.shadow} opacity={0.5} />
        <ellipse cx={140} cy={230} rx={240} ry={120} fill={mix(p.jade, p.deep, 0.5)} />
        <ellipse cx={60} cy={200} rx={120} ry={80} fill={mix(p.jade, p.deep, 0.35)} />
        {[[40, 170, 60], [150, 150, 70], [260, 200, 55], [-40, 230, 50]].map(([x, y, r], i) =>
          <ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.6} fill={mix(p.jade, "#e8f0a0", 0.25)} opacity={0.5} />)}
        {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-60 + i * 45} 290 Q${-55 + i * 45 + 4 * Math.sin(t + i)} 440 ${-60 + i * 45} 580`}
          stroke={mix(p.clay, p.shadow, 0.45)} strokeWidth={3} fill="none" />)}
        {/* The hut: mud walls and a deep thatched roof; its doorway glows from the fire. */}
        <rect x={820} y={440} width={260} height={140} fill={mud} />
        <rect x={960} y={440} width={120} height={140} fill={mudShade} />
        <Cracks seed="ash-mud" x0={830} x1={1070} y0={450} y1={570} n={8} len={30} colour={p.shadow} opacity={0.3} />
        <rect x={920} y={490} width={50} height={90} fill={mix(p.night, mud, 0.3)} />
        <rect x={925} y={500} width={40} height={80} fill="#ffb15a" opacity={0.35 * fl(2)} />
        <path fill={thatch} d="M780 450 L950 330 L1120 450 Z" />
        {Array.from({length: 8}, (_, i) => <path key={i} d={`M${800 + i * 40} 448 L${950} 336`} stroke={mix(thatch, p.shadow, 0.25)} strokeWidth={2} />)}
        <Cracks seed="ash-thatch" x0={800} x1={1100} y0={350} y1={440} n={14} len={26} colour={mix(thatch, p.shadow, 0.4)} opacity={0.4} width={1.5} />
        {/* Tulsi on its little stand. */}
        <rect x={660} y={530} width={50} height={50} fill={mix(p.bone, p.clay, 0.25)} />
        <ellipse cx={685} cy={515} rx={30} ry={22} fill={p.cloth.green} />
        {/* Sun through gaps in the canopy: green-gold shafts with pollen turning in them. */}
        <LightShaft id="ash-s1" x1={440} x2={540} y1={-40} x3={300} x4={470} y2={600} colour={sun} opacity={0.26 * sunk} />
        <LightShaft id="ash-s2" x1={700} x2={760} y1={-40} x3={640} x4={740} y2={600} colour={sun} opacity={0.2 * sunk} />
        <LightShaft id="ash-s3" x1={980} x2={1080} y1={-40} x3={1010} x4={1180} y2={600} colour={sun} opacity={0.22 * sunk} />
        <Motes t={t} x0={300} x1={1180} y0={100} y1={580} n={26} seed="ash-pol" colour="#fff4b8" size={2} speed={6} drift={20} opacity={0.7} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={mix(p.jade, p.stone, 0.55)} p={p} />
        <rect x={-400} y={590} width={2080} height={700} fill="#8fa077" style={{mixBlendMode: "multiply"}} />
        {/* Dappled light: leaf-shaped patches of sun and shade moving across the ground. */}
        {Array.from({length: 18}, (_, i) => {
          const x = -100 + random(`dp${i}`) * 1480 + 8 * Math.sin(t * 0.6 + i), y = 610 + 130 * random(`dq${i}`);
          return <ellipse key={i} cx={x} cy={y} rx={22 + 26 * random(`dr${i}`)} ry={5 + 6 * random(`dr${i}`)}
            fill="#143018" opacity={0.16} />;
        })}
        {Array.from({length: 14}, (_, i) => {
          const x = -60 + random(`dl${i}`) * 1400 + 10 * Math.sin(t * 0.5 + i * 2), y = 605 + 130 * random(`dm${i}`);
          return <ellipse key={i} cx={x} cy={y} rx={20 + 24 * random(`dn${i}`)} ry={5 + 6 * random(`dn${i}`)}
            fill={sun} opacity={0.3 * sunk} style={{mixBlendMode: "screen"}} />;
        })}
        {/* The sacred fire in its square pit, with its smoke curling up through the canopy. */}
        <LightPool id="ash-fp" x={545} y={650} rx={230} ry={36} colour="#ff9440" opacity={0.6 * fl(1)} />
        <rect x={500} y={630} width={90} height={20} fill={mix(p.stone, p.shadow, 0.4)} />
        <WarmFlame id="ash-fire" x={545} y={636} size={0.85} t={t} seed={4} />
        <Smoke id="ash-smoke" x={545} y={600} t={t} h={420} colour="#d8d2c4" n={9} opacity={0.24} spread={50} wind={90} />
        <Motes t={t} x0={500} x1={600} y0={400} y1={630} n={10} seed="ash-em" colour="#ffb15a" size={2} speed={50} drift={12} />
        {children}
      </Layer>
      <Foreground id="ash-fg" cam={cam} dim={0.42}>{({at}) => <>
        {/* Leafy branches hanging into the top corners, a tree trunk at the right, grass at the bottom edges. */}
        <g transform={at(60, -10)}>
          <path d="M-200 -20 Q0 40 140 0" stroke="#3a2a1c" strokeWidth={10} fill="none" />
          {Array.from({length: 9}, (_, i) => <ellipse key={i} cx={-100 + i * 36} cy={20 + 14 * Math.sin(i * 1.7)} rx={34} ry={14}
            transform={`rotate(${-30 + i * 14} ${-100 + i * 36} 20)`} fill={i % 2 ? "#4f7a46" : "#3d6a3c"} />)}
        </g>
        <g transform={at(1230, -10)}>
          <path d="M200 -20 Q10 50 -120 10" stroke="#3a2a1c" strokeWidth={10} fill="none" />
          {Array.from({length: 8}, (_, i) => <ellipse key={i} cx={120 - i * 36} cy={26 + 14 * Math.sin(i * 1.3)} rx={34} ry={14}
            transform={`rotate(${30 - i * 14} ${120 - i * 36} 26)`} fill={i % 2 ? "#4f7a46" : "#3d6a3c"} />)}
        </g>
        <g transform={at(1290, 360)}><rect x={-30} y={-700} width={70} height={1400} fill="#3a2a1c" /></g>
        <g transform={at(0, 735)}>{Array.from({length: 7}, (_, i) =>
          <path key={i} d={`M${i * 22 - 20} 60 Q${i * 22 - 14 + 4 * Math.sin(t + i)} -50 ${i * 22 + 10 + 6 * Math.sin(t * 1.2 + i)} -${70 + (i % 3) * 30} Q${i * 22 + 6} -10 ${i * 22 + 20} 60 Z`} fill="#52863f" />)}</g>
      </>}</Foreground>
      <Vignette id="ash-vig" colour="#0a1a08" strength={0.5} />
    </>
  );
}

const ANCIENT = ["ancient", "medieval"];

export const MYTH_PLACES: Record<string, Setting> = {
  "norse-hall": {ground: 620, eras: ANCIENT, description: "Norse longhouse hall of the gods: warm timber and gold, "
    + "dragon-head posts, shields on the walls and a long hearth fire; for Norse gods, Vikings and their feasts", Draw: NorseHall},
  "giant-hall": {ground: 620, eras: ANCIENT, description: "a frost giant's hall: cold blue-grey stone built at a giant's "
    + "scale, a huge doorway onto snow, antlers and bones on the walls, a pale blue fire; for giants' feasts and "
    + "weddings, never the gods' hall", Draw: GiantHall},
  asgard: {ground: 600, eras: ANCIENT, description: "Asgard, home of the Norse gods: golden halls on a high crag, the "
    + "rainbow bridge Bifrost, clouds below", Draw: Asgard},
  jotunheim: {ground: 590, eras: ANCIENT, description: "Jotunheim, land of the frost giants: jagged ice peaks, snow "
    + "falling and a giant's stone hall", Draw: Jotunheim},
  lanka: {ground: 600, eras: ANCIENT, description: "a palm-lined shore facing golden Lanka, Ravana's island city "
    + "across the sea; for the Ramayana", Draw: Lanka},
  svarga: {ground: 590, eras: ANCIENT, description: "Svarga, heaven of the Hindu gods (Indra's heaven): golden "
    + "gates and temple spires on a floor of clouds; for anyone arriving in or standing in heaven", Draw: Svarga},
  olympus: {ground: 590, eras: ANCIENT, description: "Mount Olympus, home of the Greek gods: a marble colonnade above "
    + "a sea of clouds", Draw: Olympus},
  cave: {ground: 590, eras: ["ancient", "medieval", "modern"], description: "inside a cave: rough rock, stalactites "
    + "and the bright mouth behind; a lair, a hiding place or a hermit's home", Draw: Cave},
  underworld: {ground: 590, eras: ANCIENT, description: "the underworld (Hades, Patala or Hel): a dark cavern, a "
    + "glowing river of the dead, pale flowers and a great gate", Draw: Underworld},
  ashram: {ground: 590, eras: ANCIENT, description: "a sage's forest ashram: a thatched hut under a banyan tree, a "
    + "sacred fire and a tulsi plant; for Indian sages, exiles and lessons", Draw: Ashram},
};
