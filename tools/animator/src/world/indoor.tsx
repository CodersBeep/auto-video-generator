import React from "react";
import {ArchitecturalBand} from "../style/patterns";
import type {Setting} from "./settings";
import {Layer, type SettingProps} from "./kit";
import {type Palette, mix} from "./palette";
import {Glints, Glow, LightPool, Reflect, Valance, daylight, flicker} from "./lighting";
import {Brazier, Dust, NearDressing, Pillar, WallCarving, Window as RichWindow, WindowShaft} from "./rich-room";
import {Interior, styleFor} from "./rooms";

/** Indoor places: a back wall with windows that show the time of day, a floor, and furniture in depth. */

function Room({p, time, cam, wall, floor, floorLines, children, back, onFloor, front, ground = 620}: SettingProps & {
  wall: string; floor: string; floorLines?: string; back: React.ReactNode; onFloor?: React.ReactNode; front?: React.ReactNode;
  ground?: number}) {
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  return (
    <>
      <Layer cam={cam} depth={0.5}>
        <defs>
          <linearGradient id="window-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset="1" stopColor={horizon} />
          </linearGradient>
        </defs>
        <rect x={-400} y={-300} width={2080} height={1100} fill={wall} />
        <rect x={-400} y={ground - 60} width={2080} height={14} fill={mix(wall, p.shadow, 0.35)} />
        {back}
      </Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={ground - 46} width={2080} height={700} fill={floor} />
        {floorLines && Array.from({length: 18}, (_, i) => (
          <path key={i} stroke={floorLines} strokeWidth={2} opacity={0.35} d={`M${-300 + i * 110} ${ground - 44} L${-560 + i * 150} 760`} />
        ))}
        {onFloor}
        {children}
      </Layer>
      {front && <Layer cam={cam} depth={1.3}>{front}</Layer>}
    </>
  );
}

const Window = ({x, y, w, h, frame}: {x: number; y: number; w: number; h: number; frame: string}) => (
  <g>
    <rect x={x - 8} y={y - 8} width={w + 16} height={h + 16} fill={frame} />
    <rect x={x} y={y} width={w} height={h} fill="url(#window-sky)" />
    <path d={`M${x + w / 2} ${y} L${x + w / 2} ${y + h} M${x} ${y + h / 2} L${x + w} ${y + h / 2}`} stroke={frame} strokeWidth={8} />
  </g>
);

const Shelf = ({x, y, w, p, items}: {x: number; y: number; w: number; p: Palette; items: string[]}) => (
  <g>
    <rect x={x} y={y} width={w} height={10} fill={mix(p.shadow, p.clay, 0.3)} />
    {items.map((colour, i) => (
      <rect key={i} x={x + 12 + i * ((w - 24) / items.length)} y={y - 40 - (i % 3) * 8} width={(w - 24) / items.length - 8}
        height={40 + (i % 3) * 8} fill={colour} rx={3} />
    ))}
  </g>
);

function Lab(props: SettingProps) {
  const {p, t} = props;
  const glass = mix(p.jade, p.bone, 0.5);
  return (
    <Room {...props} wall={mix(p.mist, p.bone, 0.45)} floor={mix(p.stone, p.mist, 0.5)} floorLines={mix(p.mist, p.shadow, 0.3)}
      back={<>
        <Window x={880} y={120} w={260} h={200} frame={mix(p.mist, p.deep, 0.3)} />
        <Shelf x={80} y={260} w={420} p={p} items={[glass, p.honey, glass, p.clay, glass, p.jade]} />
        <Shelf x={80} y={380} w={420} p={p} items={[p.bone, glass, p.deep, glass, p.honey]} />
        {/* Bench with bubbling flasks. */}
        <rect x={560} y={470} width={600} height={24} fill={mix(p.deep, p.night, 0.2)} />
        <rect x={580} y={494} width={560} height={70} fill={mix(p.deep, p.mist, 0.3)} />
        {[640, 760, 900, 1040].map((x, i) => (
          <g key={x}>
            <path fill={glass} opacity={0.85} d={`M${x - 8} 420 L${x + 8} 420 L${x + 8} 440 L${x + 26} 470 L${x - 26} 470 L${x - 8} 440 Z`} />
            <path fill={[p.honey, p.clay, p.jade, p.cloth.plum][i]} d={`M${x - 20} 462 L${x + 20} 462 L${x + 26} 470 L${x - 26} 470 Z`} />
            <circle cx={x + Math.sin(t * 3 + i) * 4} cy={420 - ((t * 30 + i * 13) % 40)} r={3} fill={p.bone} opacity={0.7} />
          </g>
        ))}
      </>} />
  );
}

function Workshop(props: SettingProps) {
  const {p, t} = props;
  const wood = mix(p.clay, p.shadow, 0.35);
  return (
    <Room {...props} wall={mix(p.shadow, p.clay, 0.25)} floor={mix(p.shadow, p.honey, 0.3)} floorLines={mix(p.shadow, p.night, 0.3)}
      back={<>
        <Window x={140} y={120} w={200} h={220} frame={wood} />
        {/* Tools on a pegboard and a workbench. */}
        <rect x={520} y={150} width={520} height={240} fill={mix(p.stone, p.shadow, 0.35)} />
        {Array.from({length: 7}, (_, i) => (
          <g key={i}>
            <rect x={550 + i * 70} y={180} width={8} height={70 + (i % 3) * 30} fill={p.ink} />
            <rect x={540 + i * 70} y={180} width={28} height={16} fill={i % 2 ? p.clay : p.cloth.steel} />
          </g>
        ))}
        <rect x={480} y={460} width={640} height={26} fill={wood} />
        <rect x={500} y={486} width={20} height={80} fill={wood} />
        <rect x={1080} y={486} width={20} height={80} fill={wood} />
        <path fill={mix(p.honey, p.bone, 0.5)} opacity={0.12 + 0.03 * Math.sin(t * 2)} d="M140 120 L340 120 L640 720 L120 720 Z" />
      </>} />
  );
}

function Home(props: SettingProps) {
  const {p} = props;
  return (
    <Room {...props} wall={mix(p.honey, p.bone, 0.6)} floor={mix(p.clay, p.honey, 0.45)} floorLines={mix(p.clay, p.shadow, 0.3)}
      back={<>
        <Window x={760} y={140} w={240} h={220} frame={p.bone} />
        <rect x={720} y={120} width={30} height={300} fill={p.clay} opacity={0.8} />
        <rect x={1010} y={120} width={30} height={300} fill={p.clay} opacity={0.8} />
        <rect x={160} y={160} width={180} height={130} fill={mix(p.shadow, p.clay, 0.4)} />
        <rect x={172} y={172} width={156} height={106} fill={mix(p.jade, p.honey, 0.4)} />
        <path fill={mix(p.jade, p.deep, 0.3)} d="M172 278 L230 220 L270 250 L328 200 L328 278 Z" />
        {/* Sofa and a lamp. */}
        <rect x={140} y={440} width={340} height={110} rx={24} fill={p.deep} />
        <rect x={120} y={480} width={380} height={70} rx={20} fill={mix(p.deep, p.jade, 0.3)} />
        <rect x={560} y={330} width={8} height={230} fill={p.ink} />
        <path fill={p.honey} d="M524 330 L604 330 L588 280 L540 280 Z" />
      </>} />
  );
}

/** Greek or European palace hall, in the Greek style of rooms.tsx: dimmed marble, braziers and window light. */
function Palace(props: SettingProps) {
  const {p, t, time, cam} = props;
  const s = styleFor("palace", p);
  const day = daylight(time);
  const fl = (i: number) => flicker(t, i);
  return (
    <Interior {...props} s={s} lit back={<>
      <WallCarving s={s} skip={[560, 720]} />
      {[400, 880].map((x, i) => (
        <g key={x}>
          <rect x={x - 38} y={86} width={76} height={10} fill={s.metal} />
          <path fill={i ? p.deep : p.cloth.red} d={`M${x - 30} 96 L${x + 30} 96 L${x + 30} ${300 + 4 * Math.sin(t * 2 + i)} L${x} ${270 + 4 * Math.sin(t * 2 + i)} L${x - 30} ${300 + 4 * Math.sin(t * 2 + i)} Z`} />
        </g>
      ))}
      <Valance x0={-80} x1={1360} top={80} drop={22} cloth={s.cloth} trim={s.metal} t={t} scallops={12} />
    </>}
      lights={<>
        {[140, 1140].map((x, i) => <RichWindow key={x} id={`pa-w${i}`} x={x} s={s} time={time} fill="url(#room-sky)" />)}
        <WindowShaft id="pa-s1" x={140} dir={1} colour={day.window} opacity={0.2 * day.window_strength} />
        <WindowShaft id="pa-s2" x={1140} dir={-1} colour={day.window} opacity={0.2 * day.window_strength} />
        <Glow id="pa-g0" x={640} y={200} r={340} colour={day.lamp} opacity={0.16} />
        <Glints t={t} spots={[[400, 92, 7], [880, 92, 7], [140, 130, 7], [1140, 130, 7]]} />
        <Dust t={t} x0={60} x1={330} y0={170} y1={520} n={7} seed="pa" />
        <Dust t={t} x0={950} x1={1220} y0={170} y1={520} n={7} seed="pb" />
      </>}
      onFloor={<>
        <Reflect id="pa-refl" y={574} fade={190} opacity={0.24}>
          <Pillar id="pa-rp1" x={270} s={s} lit={-1} />
          <Pillar id="pa-rp2" x={1010} s={s} lit={1} />
        </Reflect>
        <path fill={p.cloth.red} d="M560 574 L720 574 L940 760 L340 760 Z" opacity={0.9} />
        <ArchitecturalBand x={428} y={704} width={424} height={24} tradition="Greek" />
        <path d="M560 574 L340 760 M720 574 L940 760" stroke={s.metal} strokeWidth={5} opacity={0.8} />
        <LightPool id="pa-p3" x={330} y={650} rx={260} ry={60} colour={day.window} opacity={0.6 * day.window_strength} />
        <LightPool id="pa-p4" x={950} y={650} rx={260} ry={60} colour={day.window} opacity={0.6 * day.window_strength} />
        <Pillar id="pa-p-l" x={270} s={s} lit={-1} />
        <Pillar id="pa-p-r" x={1010} s={s} lit={1} />
        <Brazier id="pa-b1" x={470} y={590} s={s} t={t} seed={0} />
        <Brazier id="pa-b2" x={810} y={590} s={s} t={t} seed={1} />
        <Glints t={t} seed={3} spots={[[270, 110, 8], [270, 492, 7], [1010, 110, 8], [1010, 492, 7]]} />
      </>}
      front={<NearDressing id="pa-fg" cam={cam} s={s} t={t} time={time} items={["pillar-l", "brazier-r"]} />} />
  );
}

function Classroom(props: SettingProps) {
  const {p} = props;
  return (
    <Room {...props} wall={mix(p.mist, p.bone, 0.55)} floor={mix(p.honey, p.shadow, 0.25)} floorLines={mix(p.shadow, p.honey, 0.3)}
      back={<>
        <rect x={300} y={130} width={640} height={300} fill={mix(p.deep, p.night, 0.3)} />
        <rect x={300} y={430} width={640} height={14} fill={mix(p.shadow, p.clay, 0.3)} />
        <rect x={290} y={120} width={660} height={10} fill={mix(p.shadow, p.clay, 0.3)} />
        <path d="M360 220 Q440 180 520 230 T680 210" stroke={p.bone} strokeWidth={4} fill="none" opacity={0.7} />
        <path d="M380 320 L520 320 M380 360 L600 360" stroke={p.bone} strokeWidth={4} opacity={0.6} />
        <Window x={1060} y={150} w={160} h={220} frame={p.bone} />
        <circle cx={160} cy={190} r={50} fill={p.bone} />
        <circle cx={160} cy={190} r={42} fill={mix(p.bone, p.mist, 0.2)} />
        <path d="M160 190 L160 160 M160 190 L180 200" stroke={p.ink} strokeWidth={4} strokeLinecap="round" />
      </>} />
  );
}

const IN_ALL = ["ancient", "medieval", "modern", "future"];

/** A cusped (multifoil) arch, the shape of Rajput and Mughal doorways: centred on x, springing at y. */
function cuspedArch(x: number, top: number, bottom: number, w: number) {
  const h = w / 2, lobe = w * 0.16;
  return `M${x - h} ${bottom} L${x - h} ${top + w * 0.45}
    Q${x - h} ${top + w * 0.2} ${x - h + lobe} ${top + w * 0.22} Q${x - h + lobe * 1.2} ${top + w * 0.02} ${x - lobe * 0.9} ${top + w * 0.06}
    Q${x - lobe * 0.4} ${top - w * 0.08} ${x} ${top - w * 0.16} Q${x + lobe * 0.4} ${top - w * 0.08} ${x + lobe * 0.9} ${top + w * 0.06}
    Q${x + h - lobe * 1.2} ${top + w * 0.02} ${x + h - lobe} ${top + w * 0.22} Q${x + h} ${top + w * 0.2} ${x + h} ${top + w * 0.45}
    L${x + h} ${bottom} Z`;
}

function IndianPalace(props: SettingProps) {
  const {p, t, time, cam} = props;
  const s = styleFor("indian-palace", p);
  const day = daylight(time);
  const fl = (i: number) => flicker(t, i);
  const wall = s.wall, trim = s.trim;
  const deepTeal = mix(p.deep, p.jade, 0.3);
  const marigold = [p.cloth.saffron, p.cloth.yellow, p.cloth.orange];
  const lamp = (x: number, i: number) => (
    <g key={x}>
      <path d={`M${x} 60 L${x} 250`} stroke={mix(p.cloth.gold, p.shadow, 0.3)} strokeWidth={2} />
      <path d={`M${x - 22} 250 Q${x} 280 ${x + 22} 250 Z`} fill={p.cloth.gold} />
      <ellipse cx={x} cy={244 - 2 * Math.sin(t * 11 + i)} rx={5} ry={9 + 2 * Math.sin(t * 13 + i)} fill={p.cloth.yellow} />
      <Glow id={`ip-gl${i}`} x={x} y={240} r={170 * fl(i)} colour={day.lamp} opacity={0.6} />
    </g>
  );
  return (
    <Interior {...props} s={s} lit back={<>
      <WallCarving s={s} skip={[0, 0]} niches={false} />
      {/* Arcade: three cusped arches, the middle one a doorway onto the sky, the outer two latticed screens. */}
      {[[260, 200], [640, 260], [1020, 200]].map(([x, w], i) => (
        <g key={x}>
          <path d={cuspedArch(x, 150, 560, w + 40)} fill={trim} />
          {i === 1
            ? <path d={cuspedArch(x, 168, 560, w)} fill="url(#room-sky)" />
            : <>
                <path d={cuspedArch(x, 168, 520, w)} fill={deepTeal} />
                {/* Jali: a lattice of small lozenges over the window. */}
                {Array.from({length: 9}, (_, r) => Array.from({length: 7}, (_, c) => (
                  <path key={`${r}-${c}`} transform={`translate(${x - w / 2 + 16 + c * ((w - 32) / 6)} ${206 + r * 34})`}
                    d="M0 -9 L7 0 L0 9 L-7 0 Z" fill={mix(wall, p.bone, 0.4)} opacity={0.85} />
                )))}
              </>}
        </g>
      ))}
      {/* Pillars between the arches, with lotus capitals. */}
      {[450, 830].map((x) => (
        <g key={x}>
          <rect x={x - 18} y={140} width={36} height={420} fill={mix(wall, p.bone, 0.35)} />
          <rect x={x + 4} y={140} width={14} height={420} fill={mix(wall, p.shadow, 0.18)} />
          <path d={`M${x - 34} 150 Q${x} 110 ${x + 34} 150 Z`} fill={trim} />
        </g>
      ))}
    </>}
      lights={<>
        {/* The jali screens and the doorway are bright with day: their light spills on the wall and the floor. */}
        <Glow id="ip-gj1" x={260} y={360} r={250} colour={day.window} opacity={0.3 * day.window_strength} />
        <Glow id="ip-gj2" x={1020} y={360} r={250} colour={day.window} opacity={0.3 * day.window_strength} />
        <Glow id="ip-gd" x={640} y={380} r={300} colour={day.window} opacity={0.45 * day.window_strength} />
        <WindowShaft id="ip-s1" x={260} dir={1} colour={day.window} opacity={0.2 * day.window_strength} y1={180} />
        <WindowShaft id="ip-s2" x={1020} dir={-1} colour={day.window} opacity={0.2 * day.window_strength} y1={180} />
        {/* Toran: a marigold garland swagged across the doorway, swaying a little. */}
        <path d={`M500 150 Q640 ${205 + 3 * Math.sin(t * 1.5)} 780 150`} stroke={p.cloth.green} strokeWidth={3} fill="none" />
        {Array.from({length: 15}, (_, i) => {
          const u = i / 14, x = 500 + u * 280, y = 150 + 4 * (55 + 3 * Math.sin(t * 1.5)) * u * (1 - u);
          return <circle key={i} cx={x} cy={y + 6} r={7} fill={marigold[i % 3]} />;
        })}
        {/* Brass lamps hanging on chains, flames flickering. */}
        {[150, 1130].map(lamp)}
        <Glints t={t} spots={[[150, 246, 8], [1130, 246, 8], [640, 176, 8], [560, 176, 6], [720, 176, 6]]} />
        <Dust t={t} x0={140} x1={420} y0={180} y1={520} n={7} seed="ia" />
        <Dust t={t} x0={860} x1={1140} y0={180} y1={520} n={7} seed="ib" />
      </>}
      onFloor={<>
        {/* A patterned rug: a border and a central medallion. */}
        <path fill={p.cloth.red} d="M500 576 L780 576 L980 760 L300 760 Z" opacity={0.92} />
        <path fill="none" stroke={p.cloth.gold} strokeWidth={6} d="M520 590 L760 590 L940 750 L340 750 Z" opacity={0.8} />
        <ellipse cx={640} cy={665} rx={90} ry={26} fill="none" stroke={p.cloth.gold} strokeWidth={4} opacity={0.6} />
        <ellipse cx={640} cy={665} rx={44} ry={13} fill={p.cloth.gold} opacity={0.45} />
        <LightPool id="ip-p1" x={150} y={630} rx={260} colour={day.lamp} opacity={0.6 * fl(0)} />
        <LightPool id="ip-p2" x={1130} y={630} rx={260} colour={day.lamp} opacity={0.6 * fl(1)} />
        <LightPool id="ip-p3" x={440} y={690} rx={260} ry={55} colour={day.window} opacity={0.55 * day.window_strength} />
        <LightPool id="ip-p4" x={840} y={690} rx={260} ry={55} colour={day.window} opacity={0.55 * day.window_strength} />
        <Glints t={t} seed={3} spots={[[640, 660, 9], [520, 600, 6], [760, 600, 6]]} />
      </>}
      front={<NearDressing id="ip-fg" cam={cam} s={s} t={t} time={time} items={["pillar-r", "drape-l", "brazier-r"]} />} />
  );
}

function PlumRoyalHall({p, t, cam, children}: SettingProps) {
  const wall = mix(p.cloth.plum, p.night, 0.52);
  const base = mix(wall, p.night, 0.22);
  const pillar = mix(wall, p.cloth.rose, 0.22);
  const trim = mix(pillar, p.cloth.bronze, 0.34);
  const floor = mix(p.cloth.rose, p.shadow, 0.45);
  const flame = 1 + 0.13 * Math.sin(t * 11);
  return (
    <Layer cam={cam} depth={1}>
      <defs><linearGradient id="plum-hall-wall" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor={wall} /><stop offset="1" stopColor={base} />
      </linearGradient></defs>
      <rect x={-480} y={-250} width={2240} height={900} fill="url(#plum-hall-wall)" />
      <rect x={-480} y={122} width={2240} height={9} fill={trim} />
      <rect x={-480} y={394} width={2240} height={4} fill={pillar} />
      {[237, 1051].map((x) => <g key={x}>
        <path d={cuspedArch(x, 224, 589, 205)} fill={trim} />
        <path d={cuspedArch(x, 248, 589, 165)} fill={mix(wall, p.night, 0.58)} />
        <path d={cuspedArch(x, 271, 589, 130)} fill={base} />
      </g>)}
      {[-65, 434, 846, 1345].map((x) => <g key={x}>
        <rect x={x - 22} y={142} width={44} height={424} fill={pillar} />
        <rect x={x + 9} y={142} width={13} height={424} fill={base} opacity={0.48} />
        <path d={`M${x - 32} 134 h64 v21 h-64 Z M${x - 24} 566 h48 l12 23 h-72 Z`} fill={trim} />
      </g>)}
      <path d={cuspedArch(640, 284, 392, 85)} fill={pillar} />
      <path d={cuspedArch(640, 299, 387, 62)} fill={base} />
      <Glow id="plum-hall-lamp" x={640} y={363} r={58 * flame} colour={p.honey} opacity={0.3} />
      <path d="M619 370 H661 Q652 385 640 385 Q628 385 619 370 Z" fill={p.cloth.bronze} />
      <path d="M640 370 Q626 366 639 345 Q652 365 640 370 Z" fill={p.cloth.yellow}
        transform={`translate(640 370) scale(1 ${flame}) translate(-640 -370)`} />
      <rect x={-480} y={589} width={2240} height={13} fill={trim} />
      <rect x={-480} y={602} width={2240} height={450} fill={floor} />
      <rect x={-480} y={677} width={2240} height={6} fill={trim} />
      <rect x={-480} y={688} width={2240} height={190} fill={mix(floor, pillar, 0.27)} />
      {children}
    </Layer>
  );
}

export const INDOOR: Record<string, Setting> = {
  lab: {ground: 620, eras: ["modern", "future"], description: "science laboratory with flasks and shelves", Draw: Lab},
  workshop: {ground: 620, eras: IN_ALL, description: "craftsman's workshop with tools and a workbench", Draw: Workshop},
  home: {ground: 620, eras: ["modern"], description: "living room at home with a sofa and window", Draw: Home},
  palace: {ground: 620, eras: ["ancient", "medieval"], description: "European or Greek palace throne hall with columns, banners and a carpet", Draw: Palace},
  "indian-palace": {ground: 620, eras: ["ancient", "medieval"], description: "Indian palace hall with cusped arches, "
    + "latticed jali windows, a marigold garland, brass lamps and a rug; for Hindu myths and Indian kings", Draw: IndianPalace},
  "plum-royal-hall": {ground: 620, eras: ["ancient", "medieval"], Draw: PlumRoyalHall,
    description: "Dim royal audience hall with deep plum walls, tall cusped arches, pillars and a small oil lamp in a wall niche. For court conversations, tributes and nighttime palace meetings."},
  classroom: {ground: 620, eras: ["modern"], description: "classroom with a blackboard and a clock", Draw: Classroom},
};
