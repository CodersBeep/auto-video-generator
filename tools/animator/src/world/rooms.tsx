import React from "react";
import type {Tradition} from "../spec/schema";
import {ADDITIONAL_ROOMS, Furnishings, ROOM_TRADITIONS} from "./furnishings";
import {random} from "remotion";
import {Clouds, Layer, type SettingProps, Sky} from "./kit";
import {Glints, Glow, LightPool, LightShaft, Reflect, TiledFloor, Valance, Vignette, daylight, flicker} from "./lighting";
import {type Palette, mix} from "./palette";
import {SEAT_PROPS} from "./seats";
import {Brazier, Dust, FIRE_GLOW, NearDressing, Pillar, WallCarving, Window, WindowShaft} from "./rich-room";

/**
 * Rooms: the parts of a building a story moves through (throne room, feast hall, treasury, kitchen, bedchamber,
 * garden, gate, shrine). A room is drawn once and dressed in the style of the place it belongs to, so Kubera's
 * treasury has saffron walls and cusped arches, Asgard's has timber and gold, Olympus's white marble. The story
 * keeps its continuity (the same palace) while the background changes with what each line is about.
 */

export type Arch = "cusped" | "round" | "pointed" | "square" | "timber" | "rough";

export type Style = {
  wall: string; shade: string; trim: string; floor: string; floorLines: string;
  /** Hangings, rugs and banners. */
  cloth: string;
  /** Precious metal: thrones, lamps, treasure. */
  metal: string;
  arch: Arch;
  /** Fire colour: warm for gods and kings, cold blue for giants, eerie green-blue for the dead. */
  fire: "warm" | "cold" | "eerie";
};

/** Which style each place's rooms take. Places not listed get a plain clay-and-timber house. */
const STYLE_OF: Record<string, string> = {
  Indian: "indian", Greek: "greek", Norse: "norse",
  "indian-palace": "indian", "hindu-temple": "indian", ashram: "indian", svarga: "indian", lanka: "lanka",
  palace: "greek", "ancient-courtyard": "greek", olympus: "olympian", "norse-hall": "norse", asgard: "norse",
  "giant-hall": "giant", jotunheim: "giant", underworld: "underworld", cave: "underworld",
  // The flat story worlds keep their tradition's rooms when a story walks inside them (stickman/places.py tours).
  "svarga-flat": "indian", "plum-royal-hall": "indian", "olympus-flat": "olympian", "asgard-flat": "norse",
  "jotunheim-flat": "giant", "underworld-flat": "underworld",
};

export function styleFor(place: string, p: Palette): Style {
  const kind = STYLE_OF[place] ?? "common";
  switch (kind) {
    case "indian": {
      // Cream walls with deep red trim and gold, and a rose-cream floor: contrasting colours like the reference's
      // palaces, not one saffron tone from wall to floor.
      const wall = mix(p.bone, p.cloth.saffron, 0.18);
      return {wall, shade: mix(wall, p.clay, 0.25), trim: mix(p.cloth.red, "#7a1428", 0.35),
        floor: mix(p.bone, p.cloth.rose, 0.3), floorLines: mix(p.cloth.red, p.bone, 0.45), cloth: mix(p.cloth.red, "#a0183a", 0.4),
        metal: p.cloth.gold, arch: "cusped", fire: "warm"};
    }
    case "lanka": {
      const wall = mix(p.cloth.red, p.night, 0.45);
      return {wall, shade: mix(wall, "#000000", 0.25), trim: mix(p.cloth.gold, p.shadow, 0.2),
        floor: mix(p.night, p.clay, 0.3), floorLines: mix(p.cloth.gold, p.night, 0.5), cloth: p.cloth.plum,
        metal: p.cloth.gold, arch: "cusped", fire: "warm"};
    }
    case "greek": {
      const wall = mix(p.stone, p.bone, 0.35);
      return {wall, shade: mix(wall, p.shadow, 0.2), trim: mix(p.stone, p.shadow, 0.15),
        floor: mix(p.bone, p.stone, 0.5), floorLines: mix(p.stone, p.shadow, 0.3), cloth: p.cloth.red,
        metal: p.cloth.bronze, arch: "round", fire: "warm"};
    }
    case "olympian": {
      const wall = mix(p.bone, "#ffffff", 0.45);
      return {wall, shade: mix(wall, p.mist, 0.3), trim: mix(p.cloth.gold, p.bone, 0.3),
        floor: mix(p.bone, p.mist, 0.3), floorLines: mix(p.mist, p.shadow, 0.2), cloth: p.cloth.blue,
        metal: p.cloth.gold, arch: "round", fire: "warm"};
    }
    case "norse": {
      const wall = mix(p.cloth.brown, p.clay, 0.5);
      return {wall, shade: mix(wall, p.shadow, 0.3), trim: mix(p.cloth.brown, p.night, 0.35),
        floor: mix(p.cloth.brown, p.stone, 0.45), floorLines: mix(p.cloth.brown, p.night, 0.4), cloth: p.cloth.blue,
        metal: p.cloth.gold, arch: "timber", fire: "warm"};
    }
    case "giant": {
      const wall = "#56636f";
      return {wall, shade: "#2f3943", trim: "#7d8b97", floor: mix("#56636f", "#d9ecf5", 0.18), floorLines: "#2f3943",
        cloth: mix(p.cloth.steel, p.night, 0.4), metal: mix(p.bone, "#c9d4da", 0.4), arch: "rough", fire: "cold"};
    }
    case "underworld": {
      // Deep royal indigo with crimson cloth and jade-gold metal: dark enough for the dead, rich rather than grey.
      const wall = "#3c3a96";
      return {wall, shade: mix(wall, "#120c40", 0.35), trim: mix("#6a5ac8", p.jade, 0.25), floor: mix(wall, p.stone, 0.22),
        floorLines: mix(p.jade, wall, 0.55), cloth: mix(p.cloth.red, p.cloth.plum, 0.4), metal: mix(p.cloth.gold, p.jade, 0.35), arch: "pointed",
        fire: "eerie"};
    }
    default: {
      const wall = mix(p.clay, p.bone, 0.55);
      return {wall, shade: mix(wall, p.shadow, 0.22), trim: mix(p.cloth.brown, p.clay, 0.4),
        floor: mix(p.cloth.brown, p.stone, 0.5), floorLines: mix(p.cloth.brown, p.shadow, 0.4), cloth: p.cloth.jade,
        metal: p.cloth.bronze, arch: "square", fire: "warm"};
    }
  }
}

/** An opening (door, window, niche) in the style's shape, centred on x, from top to bottom, w wide. */
export function arch(kind: Arch, x: number, top: number, bottom: number, w: number): string {
  const h = w / 2;
  switch (kind) {
    case "cusped": {
      const lobe = w * 0.16;
      return `M${x - h} ${bottom} L${x - h} ${top + w * 0.45} Q${x - h} ${top + w * 0.2} ${x - h + lobe} ${top + w * 0.22}
        Q${x - h + lobe} ${top + w * 0.02} ${x - lobe * 0.9} ${top + w * 0.06} Q${x - lobe * 0.4} ${top - w * 0.06} ${x} ${top}
        Q${x + lobe * 0.4} ${top - w * 0.06} ${x + lobe * 0.9} ${top + w * 0.06} Q${x + h - lobe} ${top + w * 0.02}
        ${x + h - lobe} ${top + w * 0.22} Q${x + h} ${top + w * 0.2} ${x + h} ${top + w * 0.45} L${x + h} ${bottom} Z`;
    }
    case "round":
      return `M${x - h} ${bottom} L${x - h} ${top + h} A${h} ${h} 0 0 1 ${x + h} ${top + h} L${x + h} ${bottom} Z`;
    case "pointed":
      return `M${x - h} ${bottom} L${x - h} ${top + w * 0.6} Q${x - h} ${top + w * 0.1} ${x} ${top}
        Q${x + h} ${top + w * 0.1} ${x + h} ${top + w * 0.6} L${x + h} ${bottom} Z`;
    case "rough":
      return `M${x - h} ${bottom} L${x - h * 1.04} ${top + w * 0.5} Q${x - h * 0.8} ${top + w * 0.05} ${x - h * 0.1} ${top}
        L${x + h * 0.3} ${top + w * 0.04} Q${x + h * 0.95} ${top + w * 0.15} ${x + h * 1.02} ${top + w * 0.55}
        L${x + h} ${bottom} Z`;
    default:
      return `M${x - h} ${bottom} L${x - h} ${top} L${x + h} ${top} L${x + h} ${bottom} Z`;
  }
}

/** A frame around an opening: the arch drawn larger in trim, then the opening itself. */
function Opening({s, x, top, bottom, w, fill, border = 22}: {s: Style; x: number; top: number; bottom: number;
  w: number; fill: string; border?: number}) {
  return (
    <>
      <path d={arch(s.arch, x, top - border, bottom, w + border * 2)} fill={s.trim} />
      <path d={arch(s.arch, x, top, bottom, w)} fill={fill} />
      {s.arch === "timber" && <>
        <rect x={x - w / 2 - border} y={top - border - 14} width={w + border * 2} height={18} fill={mix(s.trim, "#000000", 0.2)} />
        <path d={`M${x - w / 2 - border - 10} ${top - border - 14} L${x - w / 2 - border + 24} ${top - border - 50}
          M${x + w / 2 + border + 10} ${top - border - 14} L${x + w / 2 + border - 24} ${top - border - 50}`}
          stroke={s.trim} strokeWidth={10} strokeLinecap="round" />
      </>}
    </>
  );
}

const FIRE = {warm: ["#d9793a", "#eaaa52", "#fae6b9"], cold: ["#5f9fd0", "#a9dcf5", "#f2fbff"],
  eerie: ["#3f8f88", "#8fd6c4", "#e2fff6"]};

export function Flame({x, y, size, t, kind}: {x: number; y: number; size: number; t: number; kind: Style["fire"]}) {
  const f = 0.85 + 0.15 * Math.sin(t * 7 + x) * Math.sin(t * 4.1 + x * 2);
  const [a, b, c] = FIRE[kind];
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <ellipse cx={0} cy={-14} rx={70 * (0.65 + 0.4 * f)} ry={40 * (0.65 + 0.4 * f)} fill={b} opacity={0.14 * f} />
      <path fill={a} d={`M-26 0 C-30 -22 -14 -${40 * f} 0 -${64 * f} C14 -${40 * f} 30 -22 26 0 Z`} />
      <path fill={b} d={`M-14 0 C-16 -14 -5 -${25 * f} 0 -${40 * f} C5 -${25 * f} 16 -14 14 0 Z`} />
      <path fill={c} d={`M-6 0 C-7 -8 -2 -14 0 -${21 * f} C2 -14 7 -8 6 0 Z`} />
    </g>
  );
}

export const Lamp = ({x, y, s, t, i = 0}: {x: number; y: number; s: Style; t: number; i?: number}) => (
  <g>
    <path d={`M${x} ${y - 190} L${x} ${y}`} stroke={mix(s.metal, "#000000", 0.3)} strokeWidth={2} />
    <path d={`M${x - 22} ${y} Q${x} ${y + 30} ${x + 22} ${y} Z`} fill={s.metal} />
    <ellipse cx={x} cy={y - 6 - 2 * Math.sin(t * 11 + i)} rx={5} ry={9 + 2 * Math.sin(t * 13 + i)}
      fill={FIRE[s.fire][1]} />
    <circle cx={x} cy={y - 6} r={36 * flicker(t, i)} fill={FIRE[s.fire][1]} opacity={0.14 * flicker(t, i)} />
  </g>
);

export const Banner = ({x, top, len, colour, trim, t, i = 0}: {x: number; top: number; len: number; colour: string;
  trim: string; t: number; i?: number}) => {
  const sway = 4 * Math.sin(t * 1.6 + i);
  return (
    <g>
      <rect x={x - 40} y={top - 8} width={80} height={10} fill={trim} />
      <path fill={colour} d={`M${x - 32} ${top} L${x + 32} ${top} L${x + 32 + sway} ${top + len} L${x + sway} ${top + len - 26}
        L${x - 32 + sway} ${top + len} Z`} />
      <circle cx={x + sway / 2} cy={top + len * 0.4} r={14} fill={trim} opacity={0.8} />
    </g>
  );
};

/** Which ornament a room style carries: the reference's palaces are covered in pattern, never a flat painted wall. */
function ornament(s: Style): "floral" | "lattice" | "dots" | undefined {
  return s.arch === "cusped" ? "floral" : s.arch === "pointed" ? "lattice" : s.arch === "round" ? "dots" : undefined;
}

/** A faint repeating motif over the wall and a patterned border above the floor, in the style's trim and metal. */
function WallMotif({s}: {s: Style}) {
  const kind = ornament(s);
  if (!kind) return null;
  const id = `wall-motif-${kind}-${s.wall.slice(1)}`;
  const ink = mix(s.trim, s.metal, 0.4);
  return <>
    <defs>
      <pattern id={id} width={kind === "lattice" ? 56 : 64} height={kind === "lattice" ? 48 : 64} patternUnits="userSpaceOnUse">
        {kind === "floral" && <g fill={ink}>
          {[0, 90, 180, 270].map(a => <ellipse key={a} cx={32} cy={23} rx={4} ry={8} transform={`rotate(${a} 32 32)`} />)}
          <circle cx={32} cy={32} r={3.2} fill={s.metal} />
          <circle cx={0} cy={0} r={2.4} /><circle cx={64} cy={0} r={2.4} /><circle cx={0} cy={64} r={2.4} /><circle cx={64} cy={64} r={2.4} />
        </g>}
        {kind === "lattice" && <path d="M14 0 L42 0 L56 24 L42 48 L14 48 L0 24 Z" fill="none" stroke={ink} strokeWidth={2.2} />}
        {kind === "dots" && <g fill={ink}><circle cx={16} cy={16} r={3} /><circle cx={48} cy={48} r={3} /></g>}
      </pattern>
    </defs>
    <rect x={-400} y={26} width={2080} height={514} fill={`url(#${id})`} opacity={0.3} />
    {/* The border above the floor: a band of the style's cloth colour with diamonds in its metal. */}
    <rect x={-400} y={528} width={2080} height={32} fill={mix(s.cloth, s.trim, 0.25)} />
    <rect x={-400} y={528} width={2080} height={3} fill={s.metal} />
    {Array.from({length: 66}, (_, i) => <path key={i} d={`M${-400 + i * 32 + 16} 533 l9 11 l-9 11 l-9 -11 Z`} fill={s.metal} opacity={0.85} />)}
  </>;
}

/** A scalloped valance with pearl strings along the top of the wall, like the reference's palace arcades. */
function PearlValance({s}: {s: Style}) {
  if (!ornament(s)) return null;
  const w = 80, n = Math.ceil(2080 / w);
  let d = "M-400 26 ";
  for (let i = 0; i < n; i++) d += `Q${-400 + i * w + w / 2} 74 ${-400 + (i + 1) * w} 26 `;
  return <g>
    <path d={d + "Z"} fill={s.cloth} />
    <path d={d} fill="none" stroke={s.metal} strokeWidth={3} />
    {Array.from({length: n}, (_, i) => {
      const x = -400 + i * w + w / 2;
      return <g key={i}>
        {Array.from({length: 7}, (_, j) => <circle key={j} cx={x - 30 + j * 10} cy={60 + 14 * Math.sin((j / 6) * Math.PI)} r={2.6} fill="#fff6e4" opacity={0.9} />)}
        <circle cx={x - w / 2} cy={30} r={4.5} fill={s.metal} />
      </g>;
    })}
  </g>;
}

/**
 * The interior frame every indoor room shares: wall, skirting, floor and its boards, in the place's style.
 * With `lit` the frame also gives the richer look: it dims the wall (so the room's `lights` read as light and not
 * as paint), shades the wall toward its sides, tiles the floor and puts a vignette over the picture. The room then
 * only supplies what is bright: `lights` (drawn over the dimmed wall: windows, glows, shafts, flames), `onFloor`
 * (light pools, reflections, pillars) and `front` (the blurred near layer, see rich-room.NearDressing).
 */
export function Interior({p, time, cam, s, children, back, onFloor, floor, front, overlay, lit, lights, dim = "#d4b08e",
  floorDim = "#d0ae8e", vig = 0.4, dressing}: SettingProps & {s: Style; back: React.ReactNode; onFloor?: React.ReactNode;
  /** Replaces the plain floor. */ floor?: React.ReactNode;
  /** Near layers drawn after the people (see lighting.Foreground). */ front?: React.ReactNode;
  /** Screen-space effects on top of everything (vignette). */ overlay?: React.ReactNode;
  lit?: boolean; /** Bright things drawn over the dimmed wall (only with `lit`). */ lights?: React.ReactNode;
  /** Multiply colours for the wall and the floor: warm for day, cool for night. */ dim?: string; floorDim?: string;
  vig?: number; dressing?: Dressing}) {
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  return (
    <>
      <Layer cam={cam} depth={0.5}>
        <defs>
          <linearGradient id="room-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset="1" stopColor={horizon} />
          </linearGradient>
        </defs>
        <rect x={-400} y={-300} width={2080} height={1100} fill={s.wall} />
        {s.arch === "timber" && Array.from({length: 22}, (_, i) => (
          <rect key={i} x={-400 + i * 100} y={-300} width={6} height={860} fill={s.shade} opacity={0.5} />
        ))}
        {s.arch === "rough" && Array.from({length: 3}, (_, row) => Array.from({length: 9}, (_, i) => (
          <rect key={`${row}-${i}`} x={-420 + i * 260 + (row % 2) * 130} y={-60 + row * 160} width={252} height={152}
            rx={6} fill={mix(s.wall, s.shade, 0.15 + 0.25 * random(`rm${row}${i}`))} />
        )))}
        <WallMotif s={s} />
        <rect x={-400} y={0} width={2080} height={26} fill={s.trim} />
        <rect x={-400} y={560} width={2080} height={14} fill={s.shade} />
        {back}
        <PearlValance s={s} />
        {dressing?.wall}
        {lit && <>
          {/* The wall fades into shadow toward the sides so the centre stays the brightest. */}
          <defs>
            <linearGradient id="rm-wallshade" x1="0" x2="1">
              <stop offset="0" stopColor="#1a0c05" stopOpacity={0.5} />
              <stop offset="0.28" stopColor="#1a0c05" stopOpacity={0} />
              <stop offset="0.72" stopColor="#1a0c05" stopOpacity={0} />
              <stop offset="1" stopColor="#1a0c05" stopOpacity={0.5} />
            </linearGradient>
          </defs>
          <rect x={0} y={-300} width={1280} height={900} fill="url(#rm-wallshade)" />
          {/* Dim the whole wall first, so the lights added next read as light and not as paint. */}
          <rect x={-400} y={-300} width={2080} height={900} fill={dim} style={{mixBlendMode: "multiply"}} />
          {lights}
        </>}
      </Layer>
      <Layer cam={cam} depth={1}>
        {floor ?? (lit
          ? <>
              <TiledFloor id="rm-floor" y={574} base={s.floor} alt={mix(s.floor, s.floorLines, 0.2)} grout={s.floorLines} />
              <rect x={-400} y={574} width={2080} height={700} fill={floorDim} style={{mixBlendMode: "multiply"}} />
            </>
          : <>
              <rect x={-400} y={574} width={2080} height={700} fill={s.floor} />
              {Array.from({length: 18}, (_, i) => (
                <path key={i} stroke={s.floorLines} strokeWidth={2} opacity={0.35} d={`M${-300 + i * 110} 576 L${-560 + i * 150} 760`} />
              ))}
            </>)}
        {dressing?.floor}
        {onFloor}
        {children}
      </Layer>
      {front}
      {dressing?.front}
      {overlay ?? (lit && <Vignette id="rm-vig" strength={vig} />)}
    </>
  );
}

/**
 * Outdoor rooms (garden, gate) stand under the sky, with the style in their walls. With `lit` they get the richer
 * look: the room's `lights` (sun shaft, glows) over its wall, a dimmed ground for the sun's pool to read on, a
 * `front` near layer and a light vignette.
 */
function Outdoor({p, time, t, cam, s, children, far, back, ground, lit, lights, front, vig = 0.4, dressing}: SettingProps & {s: Style;
  far?: React.ReactNode; back: React.ReactNode; ground: string; lit?: boolean; lights?: React.ReactNode;
  front?: React.ReactNode; vig?: number; dressing?: Dressing}) {
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="room-out" sunX={1080} /><Clouds p={p} t={t} /></Layer>
      {far && <Layer cam={cam} depth={0.25}>{far}</Layer>}
      <Layer cam={cam} depth={0.5}>{back}{dressing?.wall}{lit && lights}</Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={574} width={2080} height={700} fill={ground} />
        <rect x={-400} y={574} width={2080} height={8} fill={mix(ground, p.shadow, 0.2)} />
        {lit && <rect x={-400} y={574} width={2080} height={700} fill="#cfc2a8" style={{mixBlendMode: "multiply"}} />}
        {dressing?.floor}
        {children}
      </Layer>
      {front}
      {dressing?.front}
      {lit && <Vignette id="rm-out-vig" colour="#1d2616" strength={vig} />}
    </>
  );
}

type Dressing = Record<"wall" | "floor" | "front", React.ReactNode>;
type RoomProps = SettingProps & {hasBed?: boolean; s: Style; empty?: boolean; dressing: Dressing; seed: string; tradition: Tradition};

const NIGHT_DIM = "#8f8aa8", NIGHT_FLOOR = "#8c88a2";

// --- The rooms -------------------------------------------------------------------------------------------------

function Throne(props: RoomProps) {
  const {s, t, p, time} = props;
  const day = daylight(time);
  const lampLight = day.lamp;
  const fl = (i: number) => flicker(t, i);
  return (
    <Interior {...props} lit dim={time === "night" ? NIGHT_DIM : undefined} floorDim={time === "night" ? NIGHT_FLOOR : undefined} back={<>
      <WallCarving s={s} skip={[380, 900]} />
      <Opening s={s} x={640} top={110} bottom={470} w={240} fill={mix(s.cloth, "#000000", 0.25)} />
      {/* A drape behind the seat, falling in folds, each with a lit edge. */}
      {Array.from({length: 6}, (_, i) => (
        <g key={i}>
          <rect x={530 + i * 37} y={110} width={30} height={360} fill={mix(s.cloth, "#000000", i % 2 ? 0.05 : 0.18)} />
          <rect x={530 + i * 37} y={110} width={5} height={360} fill={mix(s.cloth, "#ffd9a0", 0.25)} opacity={0.5} />
        </g>
      ))}
      <Banner x={345} top={96} len={250} colour={s.cloth} trim={s.metal} t={t} />
      <Banner x={935} top={96} len={250} colour={s.cloth} trim={s.metal} t={t} i={2} />
      <rect x={430} y={500} width={420} height={60} fill={s.trim} />
      <rect x={430} y={500} width={420} height={6} fill={s.metal} opacity={0.8} />
      <rect x={470} y={460} width={340} height={44} fill={mix(s.trim, p.bone, 0.2)} />
      {props.tradition === "Indian"
        ? <g data-detail="chhatra">
          <path d="M640 117V181M640 204V348" stroke={s.metal} strokeWidth={6} />
          <path d="M479 220Q513 125 640 141Q767 125 801 220Q640 252 479 220Z" fill={s.cloth} stroke={s.metal} strokeWidth={5} />
          {[498, 546, 593, 640, 687, 734, 782].map(x => <path key={x} d={`M${x} 222v21`} stroke={s.metal} strokeWidth={5}/>)}
        </g>
        : <path d="M478 150H802V183Q640 234 478 183Z" fill={s.cloth} stroke={s.metal} strokeWidth={5} />}
      <Lamp x={430} y={300} s={s} t={t} />
      <Lamp x={850} y={300} s={s} t={t} i={1} />
      {/* Hanging cloth across the top. */}
      <Valance x0={-80} x1={1360} top={80} drop={34} cloth={s.cloth} trim={s.metal} t={t} scallops={12} />
    </>}
      lights={<>
        <Window id="th-w1" x={140} s={s} time={time} />
        <Window id="th-w2" x={1140} s={s} time={time} />
        <WindowShaft id="th-s1" x={140} dir={1} colour={day.window} opacity={0.2 * day.window_strength} />
        <WindowShaft id="th-s2" x={1140} dir={-1} colour={day.window} opacity={0.2 * day.window_strength} />
        {/* Lamp glow, and a warm wash high on the wall behind the seat (kept off the faces). */}
        <Glow id="th-g0" x={640} y={170} r={330} colour={lampLight} opacity={0.2} />
        <Glow id="th-g1" x={430} y={296} r={170 * fl(0)} colour={lampLight} opacity={0.55} />
        <Glow id="th-g2" x={850} y={296} r={170 * fl(1)} colour={lampLight} opacity={0.55} />
        <Glints t={t} spots={[[478, 262, 9], [802, 270, 8], [640, 214, 10], [566, 404, 6], [430, 294, 7], [850, 294, 7],
          [345, 134, 6], [935, 134, 6]]} />
        <Dust t={t} x0={60} x1={330} y0={170} y1={520} n={7} seed="a" />
        <Dust t={t} x0={950} x1={1220} y0={170} y1={520} n={7} seed="b" />
      </>}
      onFloor={<>
        {/* Reflections first, so the carpet and light fall over them. */}
        <Reflect id="th-refl" y={574} fade={190} opacity={0.26}>
          <Pillar id="th-rp1" x={250} s={s} lit={-1} />
          <Pillar id="th-rp2" x={1030} s={s} lit={1} />
          <Glow id="th-rg1" x={430} y={296} r={120} colour={lampLight} opacity={0.5} />
          <Glow id="th-rg2" x={850} y={296} r={120} colour={lampLight} opacity={0.5} />
        </Reflect>
        <LightPool id="th-p1" x={410} y={612} rx={230} colour={lampLight} opacity={0.75 * fl(0)} />
        <LightPool id="th-p2" x={870} y={612} rx={230} colour={lampLight} opacity={0.75 * fl(1)} />
        <LightPool id="th-p3" x={330} y={650} rx={260} ry={60} colour={day.window} opacity={0.6 * day.window_strength} />
        <LightPool id="th-p4" x={950} y={650} rx={260} ry={60} colour={day.window} opacity={0.6 * day.window_strength} />
        <Pillar id="th-p-l" x={250} s={s} lit={-1} />
        <Pillar id="th-p-r" x={1030} s={s} lit={1} />
        <Glints t={t} seed={3} spots={[[250, 110, 8], [250, 492, 7], [1030, 110, 8], [1030, 492, 7]]} />
      </>}
      front={<NearDressing id="th-fg" cam={props.cam} s={s} t={t} time={time} items={["pillar-l", "drape-r"]} />} />
  );
}

function FeastHall(props: RoomProps) {
  const {s, t, p, empty, time, seed, tradition} = props;
  const day = daylight(time), lamp = day.lamp;
  const fl = (i: number) => flicker(t, i);
  const food = [p.cloth.orange, p.cloth.green, p.cloth.red, p.honey, p.clay];
  const night = time === "night";
  return (
    <Interior {...props} lit dim={night ? NIGHT_DIM : "#b3896a"} floorDim={night ? NIGHT_FLOOR : "#b08a6c"} back={<>
      <WallCarving s={s} skip={[0, 0]} niches={false} />
      <Lamp x={420} y={230} s={s} t={t} />
      <Lamp x={860} y={230} s={s} t={t} i={1} />
      {/* The near side of the table opens onto the staging floor. */}
      <g data-detail="feast-table" data-seating-line="225 620 1055 620">
      <rect x={60} y={452} width={1160} height={22} rx={4} fill={mix(s.trim, "#000000", 0.1)} />
      <rect x={60} y={448} width={1160} height={10} fill={mix(s.cloth, p.bone, 0.25)} />
      {[100, 1180].map((x) => <rect key={x} x={x} y={474} width={18} height={86} fill={s.trim} />)}
      {Array.from({length: 9}, (_, i) => {
        const x = 130 + i * 128;
        return (
          <g key={i} transform={`translate(${Math.round((random(`${seed}/platter/${i}`) - .5) * 19)} 0)`}>
            <ellipse cx={x} cy={446} rx={44} ry={9} fill={s.metal} />
            {!empty && <>
              <circle cx={x - 14} cy={430} r={14} fill={food[i % 5]} />
              <circle cx={x + 10} cy={428} r={16} fill={food[(i + 2) % 5]} />
              <circle cx={x + 2} cy={414} r={11} fill={food[(i + 4) % 5]} />
            </>}
            {i % 2 === 0 && <path data-detail={tradition === "Norse" ? "horn" : "goblet"}
              d={tradition === "Norse" ? `M${x + 34} 420q19 40 42 3q-6 14 -25 2l-7 -15Z`
                : `M${x + 40} 413h20q-2 14 -8 16v14h7v3h-18v-3h7v-14q-6 -2 -8 -16Z`}
              fill={s.metal} />}
          </g>
        );
      })}
      </g>
      <Valance x0={-80} x1={1360} top={80} drop={26} cloth={s.cloth} trim={s.metal} t={t} scallops={12} />
    </>}
      lights={<>
        {tradition === "Norse" ? <>
          <g data-detail="smoke-hole">
            <path d="M552 106L598 82H682L728 106L684 127H596Z" fill={s.trim} stroke={s.shade} strokeWidth={6} />
            <path d="M605 117Q640 72 672 117Z" fill={day.window} opacity={0.58} />
            <path d={`M620 209Q${660 + 12 * Math.sin(t)} 169 642 117`} fill="none"
              stroke={p.mist} strokeWidth={16} opacity={0.23} />
          </g>
          {[205, 1075].map(x => <g key={x} data-detail="wall-shield" transform={`translate(${x} 258)`}>
            <circle r={55} fill={s.cloth} stroke={s.metal} strokeWidth={5} />
            <path d="M-50 0H50M0-50V50" stroke={s.trim} strokeWidth={5} />
            <circle r={13} fill={s.metal} />
          </g>)}
        </> : <>
          {[200, 640, 1080].map((x, i) => <Window key={x} id={`fh-w${i}`} x={x} s={s} time={time} w={170} top={140} bottom={384}
            fill="url(#room-sky)" />)}
          <WindowShaft id="fh-s1" x={200} dir={1} colour={day.window} opacity={0.2 * day.window_strength} y1={170} />
          <WindowShaft id="fh-s2" x={1080} dir={-1} colour={day.window} opacity={0.2 * day.window_strength} y1={170} />
        </>}
        {/* The lamps, and the long glow the table gives back to the wall. */}
        <Glow id="fh-g1" x={420} y={226} r={190 * fl(0)} colour={lamp} opacity={0.55} />
        <Glow id="fh-g2" x={860} y={226} r={190 * fl(1)} colour={lamp} opacity={0.55} />
        <Glow id="fh-gt" x={640} y={436} r={620} squash={0.2} colour={lamp} opacity={empty ? 0.2 : 0.42} />
        <Glints t={t} spots={Array.from({length: 9}, (_, i) => [118 + i * 128, 441, 8] as [number, number, number])} />
        <Glints t={t} seed={2} spots={[[420, 224, 8], [860, 224, 8], [345, 520, 5], [1100, 520, 5]]} />
        <Dust t={t} x0={90} x1={420} y0={180} y1={430} n={6} seed="fa" />
        <Dust t={t} x0={860} x1={1190} y0={180} y1={430} n={6} seed="fb" />
      </>}
      onFloor={<>
        <LightPool id="fh-p1" x={420} y={630} rx={260} colour={lamp} opacity={0.6 * fl(0)} />
        <LightPool id="fh-p2" x={860} y={630} rx={260} colour={lamp} opacity={0.6 * fl(1)} />
        {tradition === "Norse" ? <LightPool id="fh-smoke-light" x={640} y={663} rx={120}
          colour={day.window} opacity={0.28 * day.window_strength} /> : <>
          <LightPool id="fh-p3" x={400} y={680} rx={280} ry={60} colour={day.window} opacity={0.55 * day.window_strength} />
          <LightPool id="fh-p4" x={900} y={680} rx={280} ry={60} colour={day.window} opacity={0.55 * day.window_strength} />
        </>}
        <Glints t={t} seed={5} spots={[[330, 612, 6], [960, 640, 6], [640, 700, 7]]} />
      </>}
      front={<NearDressing id="fh-fg" cam={props.cam} s={s} t={t} time={time} items={["pillar-r"]} />} />
  );
}

function Treasury(props: RoomProps) {
  const {s, t, p, empty, time} = props;
  // Treasure is gold in every style; the style's metal (bronze for Greek halls) is for doors and fittings.
  const gold = p.cloth.gold, glint = mix(gold, "#ffffff", 0.6);
  const heap = (x: number, y: number, w: number, k: string) => (
    <g key={k}>
      <path d={`M${x - w / 2} ${y} Q${x} ${y - w * 0.55} ${x + w / 2} ${y} Z`} fill={gold} />
      <path d={`M${x - w / 4} ${y - w * 0.12} Q${x} ${y - w * 0.38} ${x + w / 5} ${y - w * 0.16}`} stroke={glint}
        strokeWidth={3} fill="none" opacity={0.7} />
    </g>
  );
  const shelves = [200, 320, 440];
  const pulse = 1 + 0.06 * Math.sin(t * 2);
  return (
    <Interior {...props} lit dim="#c0997a" back={<>
      <WallCarving s={s} skip={[0, 0]} niches={false} />
      {/* The vault door in the middle, standing open on a deeper room: gold glowing inside, or nothing. */}
      <Opening s={s} x={640} top={140} bottom={560} w={260} fill={mix(s.shade, "#000000", 0.22)} />
      {/* The vault's own back wall and shelves, deeper in, so the doorway reads as a room and not a hole. */}
      <path d={arch(s.arch, 640, 190, 470, 190)} fill={mix(s.shade, "#000000", 0.42)} />
      {[300, 380].map((y) => <rect key={y} x={555} y={y} width={170} height={8} fill={mix(s.trim, "#000000", 0.3)} />)}
      <path d="M510 560 L770 560 L725 470 L555 470 Z" fill={mix(s.floor, s.shade, 0.55)} />
      {empty && <ellipse cx={640} cy={540} rx={90} ry={6} fill="#000000" opacity={0.18} />}
      {/* Door leaves swung back against the wall. */}
      {[-1, 1].map((side) => (
        <g key={side}>
          <path d={`M${640 + side * 152} 140 L${640 + side * 214} 160 L${640 + side * 214} 556 L${640 + side * 152} 560 Z`}
            fill={mix(s.trim, "#000000", 0.25)} />
          {[220, 340, 460].map((y) => <circle key={y} cx={640 + side * 184} cy={y} r={6} fill={gold} />)}
        </g>
      ))}
      {/* Shelves on both walls: heaped with gold and gems, or bare and dusty. */}
      {[-1, 1].map((side) => shelves.map((y, row) => {
        const x0 = side < 0 ? 40 : 880;
        return (
          <g key={`${side}${y}`}>
            <rect x={x0} y={y} width={360} height={12} fill={s.trim} />
            {!empty
              ? Array.from({length: 4}, (_, i) => {
                  const x = x0 + 50 + i * 88;
                  return (i + row) % 3 === 0
                    ? <g key={i}><rect x={x - 26} y={y - 46} width={52} height={46} rx={4} fill={mix(s.trim, p.clay, 0.3)} />
                        <rect x={x - 26} y={y - 46} width={52} height={12} rx={4} fill={gold} /></g>
                    : (i + row) % 3 === 1
                      ? <g key={i}>{[0, 1, 2, 3].map((k) => <ellipse key={k} cx={x} cy={y - 6 - k * 9} rx={20} ry={6} fill={gold}
                          stroke={mix(gold, "#000000", 0.25)} strokeWidth={1.5} />)}</g>
                      : heap(x, y, 70, `${i}`);
                })
              : <>
                  <path d={`M${x0 + 20} ${y - 2} l${330} 0`} stroke={p.bone} strokeWidth={2} opacity={0.25} />
                  {row === 1 && side > 0 && <ellipse cx={x0 + 200} cy={y - 4} rx={9} ry={3} fill={gold} />}
                </>}
          </g>
        );
      }))}
      {empty && [[40, 26], [1240, 26]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y} l${i ? -70 : 70} 0 M${x} ${y} l0 70 M${x} ${y} l${i ? -50 : 50} 50
          M${x + (i ? -24 : 24)} ${y} Q${x + (i ? -20 : 20)} ${y + 20} ${x} ${y + 24} M${x + (i ? -48 : 48)} ${y}
          Q${x + (i ? -40 : 40)} ${y + 40} ${x} ${y + 48}`} stroke={p.bone} strokeWidth={1.5} fill="none" opacity={0.5} />
      ))}
      <Valance x0={-80} x1={1360} top={80} drop={22} cloth={s.cloth} trim={s.metal} t={t} scallops={12} />
    </>}
      lights={!empty ? <>
        {/* The vault's gold, glowing: it is the room's light, spilling out of the door and onto the shelves either side. */}
        <Glow id="tr-gv" x={640} y={420} r={330 * pulse} colour={gold} opacity={0.45} />
        <Glow id="tr-gs1" x={230} y={320} r={300} colour={gold} opacity={0.16} />
        <Glow id="tr-gs2" x={1050} y={320} r={300} colour={gold} opacity={0.16} />
        <ellipse cx={640} cy={430} rx={150} ry={120} fill={gold} opacity={0.22 + 0.06 * Math.sin(t * 2)} />
        {[575, 625, 675].map((x) => heap(x, 300, 46, `s3${x}`))}
        {[580, 640, 700].map((x) => heap(x, 380, 46, `s4${x}`))}
        {heap(590, 560, 170, "v1")}{heap(700, 560, 140, "v2")}{heap(645, 520, 100, "v3")}
        <Glow id="tr-gv2" x={640} y={500} r={170} colour="#fff0b8" opacity={0.3} />
        <Glints t={t} colour="#fffadc" spots={[[575, 270, 10], [675, 272, 9], [640, 350, 8], [590, 520, 12], [700, 530, 10],
          [640, 480, 9], [700, 360, 8], [120, 190, 9], [300, 430, 9], [980, 310, 10], [1150, 190, 9], [330, 170, 7],
          [1100, 430, 8]]} />
        <Dust t={t} x0={500} x1={780} y0={200} y1={520} n={10} seed="tv" colour="#ffe9a8" />
      </> : <Glow id="tr-ge" x={640} y={300} r={260} colour={daylight(time).window} opacity={0.12} />}
      onFloor={<>
        {!empty && <>
          <LightPool id="tr-p1" x={640} y={610} rx={330} ry={64} colour={gold} opacity={0.7 * pulse} />
          <LightPool id="tr-p2" x={640} y={670} rx={200} ry={40} colour="#fff0b8" opacity={0.3} />
        </>}
        {!empty && <>
          {[[75, 588, 120], [1190, 590, 140], [1210, 700, 136]].map(([x, y, w], i) => (
            <g key={`h${i}`}>
              <path d={`M${x - w / 2} ${y} Q${x} ${y - w * 0.5} ${x + w / 2} ${y} Z`} fill={gold} />
              {[0, 1, 2].map((k) => <ellipse key={k} cx={x - w / 3 + k * w / 3} cy={y + 4} rx={10} ry={4} fill={gold}
                stroke={mix(gold, "#000000", 0.3)} strokeWidth={1} />)}
            </g>
          ))}
          <Glints t={t} seed={4} colour="#fffadc" spots={[[330, 570, 10], [960, 570, 11], [1210, 660, 12], [150, 575, 8], [1130, 585, 8]]} />
        </>}
      </>}
      front={<NearDressing id="tr-fg" cam={props.cam} s={s} t={t} time={time}
        items={empty ? ["pillar-l", "drape-r"] : ["pillar-l", "coins-r", "drape-r"]} />} />
  );
}

function Kitchen(props: RoomProps) {
  const {s, t, p, empty, time} = props;
  const fl = (i: number) => flicker(t, i);
  const fire = FIRE_GLOW[s.fire];
  const hearth = {...s, arch: s.arch === "timber" ? "square" as const : s.arch};
  return (
    <Interior {...props} lit dim={time === "night" ? NIGHT_DIM : "#a98466"} floorDim={time === "night" ? NIGHT_FLOOR : "#a8856a"} back={<>
      {/* The hearth: a big arched fireplace (its fire, pot and steam are drawn with the lights). */}
      <Opening s={hearth} x={420} top={250} bottom={560} w={300} fill={mix(s.shade, "#000000", 0.3)} />
      <path d="M300 556 Q420 520 540 556 Z" fill={mix(s.shade, "#000000", 0.45)} />
      {/* Pots and ladles hanging from a rail. */}
      <rect x={700} y={110} width={480} height={8} fill={s.trim} />
      {[740, 820, 900, 990, 1080, 1150].map((x, i) => (
        <g key={x} transform={`rotate(${2 * Math.sin(t * 1.2 + i)} ${x} 118)`}>
          <path d={`M${x} 118 L${x} 150`} stroke={s.trim} strokeWidth={2} />
          {i % 2 ? <path d={`M${x - 4} 150 l8 0 l0 50 a12 12 0 1 1 -8 0 Z`} fill={mix(s.metal, "#000000", 0.2)} />
            : <path d={`M${x - 26} 150 l52 0 l-6 40 l-40 0 Z`} fill={mix(p.clay, s.metal, 0.4)} />}
        </g>
      ))}
      {/* Shelves of jars and spices. */}
      {[300, 410].map((y, row) => (
        <g key={y}>
          <rect x={700} y={y} width={480} height={10} fill={s.trim} />
          {Array.from({length: 7}, (_, i) => (
            <path key={i} d={`M${725 + i * 66} ${y} l-14 0 q-6 -30 6 -42 l16 0 q12 12 6 42 Z`}
              fill={[p.clay, p.cloth.saffron, p.jade, p.cloth.red][(i + row) % 4]} opacity={empty && i % 2 ? 0 : 1} />
          ))}
        </g>
      ))}
      <rect x={-400} y={40} width={2080} height={22} fill={mix(s.trim, "#000000", 0.35)} />
    </>}
      lights={<>
        <Flame x={420} y={556} size={empty ? 0.6 : 1.5} t={t} kind={s.fire} />
        <path d="M420 250 L420 400" stroke={mix(p.ink, s.shade, 0.3)} strokeWidth={4} />
        <path d="M360 400 Q420 470 480 400 Z" fill={mix(p.ink, s.metal, 0.25)} />
        <rect x={352} y={394} width={136} height={12} rx={4} fill={mix(p.ink, s.metal, 0.35)} />
        {!empty && Array.from({length: 4}, (_, i) => {
          const life = ((t * 0.35 + i / 4) % 1);
          return <circle key={i} cx={420 + 14 * Math.sin(t + i * 2)} cy={384 - life * 150} r={10 + 16 * life}
            fill={p.bone} opacity={0.3 * (1 - life)} />;
        })}
        {/* The hearth is the room's light: a hot core, a wide wash across the wall and on the jars. */}
        <Glow id="ki-g1" x={420} y={540} r={240 * fl(0)} colour={fire} opacity={empty ? 0.3 : 0.5} />
        <Glow id="ki-g2" x={420} y={330} r={560} squash={0.8} colour={fire} opacity={empty ? 0.12 : 0.24 * fl(2)} />
        <Glow id="ki-g3" x={900} y={330} r={300} colour={fire} opacity={0.16 * fl(1)} />
        <Dust t={t} x0={360} x1={480} y0={240} y1={540} n={9} seed="em" colour={fire} rise />
        <Dust t={t} x0={650} x1={1200} y0={150} y1={500} n={6} seed="kd" colour={fire} />
        <Glints t={t} colour="#ffe3b0" spots={[[740, 196, 6], [900, 196, 6], [1080, 190, 6], [420, 410, 7], [780, 262, 5], [1000, 372, 5]]} />
      </>}
      onFloor={<>
        <LightPool id="ki-p1" x={430} y={630} rx={380} ry={80} colour={fire} opacity={0.75 * fl(0)} />
        <LightPool id="ki-p2" x={900} y={612} rx={200} ry={30} colour={fire} opacity={0.4 * fl(1)} />
      </>}
      front={<NearDressing id="ki-fg" cam={props.cam} s={s} t={t} time={time} items={["pillar-l", "pans-r"]} />} />
  );
}

function Bedchamber(props: RoomProps) {
  const {s, t, p, time} = props;
  const bedStyle = props.tradition === "Greek" ? "greek" : props.tradition === "Indian" ? "indian"
    : props.tradition === "Norse" ? "norse" : "plain";
  const Bed = SEAT_PROPS[`${bedStyle}-bed`].Draw;
  const day = daylight(time), lamp = day.lamp;
  const night = time === "night";
  const k = night ? 0.9 : day.window_strength;
  const fl = (i: number) => flicker(t, i);
  return (
    <Interior {...props} lit dim={night ? NIGHT_DIM : "#b3896a"} floorDim={night ? NIGHT_FLOOR : "#b08a6c"} back={<>
      <WallCarving s={s} skip={[0, 0]} niches={false} />
      {/* The canopy sits above the bed at the back of the room. */}
      <path data-detail="bed-canopy" d="M700 140H1184V176Q942 220 700 176Z" fill={s.cloth} stroke={s.metal} strokeWidth={4}/>
      <path d="M710 177Q745 300 705 378L759 378Q782 260 750 181ZM1134 181Q1102 260 1125 378H1179Q1139 300 1174 177Z"
        fill={mix(s.cloth, p.bone, 0.24)} stroke={s.metal} strokeWidth={3} />
      <Lamp x={560} y={330} s={s} t={t} />
    </>}
      lights={<>
        {/* The window on the sky, bright against the dimmed wall: moonlight at night, sun by day. */}
        <Window id="bd-w" x={300} s={s} time={time} w={210} top={110} bottom={400} fill="url(#room-sky)" strength={k} />
        {night && <><circle cx={340} cy={190} r={28} fill="#e8e4d0" /><circle cx={352} cy={182} r={24} fill={p.sky.night[0]} /></>}
        {/* Curtains drawn back from the window, moving in the night air. */}
        {[-1, 1].map((side) => (
          <path key={side} fill={mix(s.cloth, "#000000", 0.2)} opacity={0.95} d={`M${300 + side * 140} 90 L${300 + side * 80} 90
            Q${300 + side * (95 + 6 * Math.sin(t))} 260 ${300 + side * 120} 420 L${300 + side * 150} 420 Z`} />
        ))}
        <WindowShaft id="bd-s" x={300} dir={1} colour={day.window} opacity={0.22 * k} y1={150} />
        <Glow id="bd-gm" x={560} y={340} r={150} colour={lamp} opacity={0.14} />
        <Glow id="bd-gl" x={560} y={324} r={200 * fl(0)} colour={lamp} opacity={0.55} />
        <Glow id="bd-gb" x={960} y={330} r={300} squash={0.6} colour={lamp} opacity={0.14 * fl(1)} />
        <Glints t={t} spots={[[560, 322, 8], [1184, 150, 7], [724, 150, 7], [1000, 140, 6]]} />
        <Dust t={t} x0={300} x1={640} y0={200} y1={540} n={9} seed="bm" colour={night ? "#cfe0ff" : "#fff2cc"} />
      </>}
      onFloor={<>
        {!props.hasBed && <g data-detail="bed" transform="translate(943 582) scale(1.35)">
          <Bed p={p} t={t} era="ancient" open={() => 0} />
        </g>}
          <LightPool id="bd-p1" x={560} y={640} rx={240} colour={lamp} opacity={0.6 * fl(0)} />
        <LightPool id="bd-p2" x={460} y={680} rx={260} ry={60} colour={day.window} opacity={0.6 * k} />
      </>}
      front={<NearDressing id="bd-fg" cam={props.cam} s={s} t={t} time={time} items={["drape-l", "post-r"]} />} />
  );
}

function Shrine(props: RoomProps) {
  const {s, t, p, time} = props;
  const lamp = FIRE_GLOW[s.fire];
  const fl = (i: number) => flicker(t, i + 1);
  const lampXs = [460, 540, 620, 700, 780];
  return (
    <Interior {...props} lit dim="#a98466" floorDim="#a8856a" back={<>
      <WallCarving s={s} skip={[330, 950]} />
      <Opening s={s} x={640} top={130} bottom={470} w={280} fill={mix(s.shade, s.cloth, 0.25)} />
      <path d={arch(s.arch, 640, 160, 470, 230)} fill={mix(s.shade, "#000000", 0.55)} />
      {/* Steps with the lamps' cups, and garlands. */}
      <rect x={440} y={470} width={400} height={40} fill={s.trim} />
      <rect x={400} y={510} width={480} height={50} fill={mix(s.trim, p.bone, 0.2)} />
      {Array.from({length: 7}, (_, k) => (
        <path key={k} d={`M${562 + k * 26} 440 Q${575 + k * 26} 404 ${588 + k * 26} 440 Z`}
          fill={k % 2 ? p.cloth.pink : mix(p.cloth.pink, p.bone, 0.4)} />
      ))}
      {lampXs.map((x) => <path key={x} d={`M${x - 12} 470 Q${x + 4} 482 ${x + 20} 470 Z`} fill={s.metal} />)}
      <path d={`M490 130 Q640 ${190 + 3 * Math.sin(t * 1.5)} 790 130`} stroke={p.cloth.saffron} strokeWidth={10}
        strokeDasharray="10 4" fill="none" />
      {[300, 980].map((x) => <rect key={x} x={x - 6} y={480} width={12} height={80} fill={s.metal} />)}
      <Valance x0={-80} x1={1360} top={80} drop={22} cloth={s.cloth} trim={s.metal} t={t} scallops={12} />
    </>}
      lights={<>
        {/* The image of the god in its niche: a seated figure in the style's metal, with a halo that breathes. */}
        <circle cx={640} cy={260} r={82 + 4 * Math.sin(t * 1.4)} fill={FIRE[s.fire][2]} opacity={0.22} />
        <circle cx={640} cy={260} r={70} fill="none" stroke={s.metal} strokeWidth={5} opacity={0.8} />
        {/* Seated in meditation: crowned head, shoulders, hands in the lap, crossed legs on a lotus seat. */}
        <path d="M622 214 L630 196 L640 208 L650 196 L658 214 Z" fill={s.metal} />
        <circle cx={640} cy={240} r={26} fill={s.metal} />
        <path d="M606 270 Q640 258 674 270 L686 360 Q640 372 594 360 Z" fill={s.metal} />
        <path d="M606 276 Q584 320 610 352 L626 346 Q610 318 618 284 Z M674 276 Q696 320 670 352 L654 346 Q670 318 662 284 Z"
          fill={mix(s.metal, "#000000", 0.12)} />
        <ellipse cx={640} cy={352} rx={26} ry={10} fill={mix(s.metal, "#ffffff", 0.25)} />
        <path d="M570 380 Q640 340 710 380 Q712 404 640 410 Q568 404 570 380 Z" fill={s.metal} />
        <LightShaft id="sh-sh" x1={600} x2={680} y1={60} x3={500} x4={780} y2={540} colour={lamp} opacity={0.2} />
        <Glow id="sh-gg" x={640} y={300} r={250 * (1 + 0.03 * Math.sin(t * 1.4))} colour={lamp} opacity={0.4} />
        {lampXs.map((x, i) => (
          <g key={x}>
            <Flame x={x + 4} y={468} size={0.22} t={t + i} kind={s.fire} />
            <Glow id={`sh-gl${i}`} x={x + 4} y={456} r={78 * fl(i)} colour={lamp} opacity={0.6} />
          </g>
        ))}
        <Glow id="sh-gw" x={640} y={470} r={380} squash={0.4} colour={lamp} opacity={0.22} />
        <Glints t={t} spots={[[640, 196, 9], [626, 238, 7], [670, 300, 7], [600, 390, 8], [700, 392, 7], [570, 188, 6]]} />
        {/* Incense cups and the haze around the niche. */}
        <Glow id="sh-hz" x={640} y={330} r={560} squash={0.55} colour="#ffeccc" opacity={0.1} />
        {[300, 980].map((x, i) => (
          <g key={x}>
            <circle cx={x} cy={478} r={4} fill={lamp} opacity={0.9} />
            <Glow id={`sh-gi${i}`} x={x} y={476} r={46} colour={lamp} opacity={0.5} />
          </g>
        ))}
        {[180, 1100].map((x, i) => (
          <g key={x} transform={`rotate(${4 * Math.sin(t * 1.1 + i)} ${x} 26)`}>
            <path d={`M${x} 26 L${x} 150`} stroke={s.metal} strokeWidth={2} />
            <path d={`M${x - 20} 190 Q${x - 20} 150 ${x} 148 Q${x + 20} 150 ${x + 20} 190 Z`} fill={s.metal} />
            <ellipse cx={x} cy={170} rx={5} ry={9 + 2 * Math.sin(t * 9 + i)} fill={FIRE[s.fire][1]} />
            <Glow id={`sh-gh${i}`} x={x} y={170} r={120 * fl(i + 5)} colour={lamp} opacity={0.5} />
          </g>
        ))}
        <Dust t={t} x0={420} x1={860} y0={150} y1={500} n={10} seed="sd" colour="#ffe8c0" />
      </>}
      onFloor={<>
        <Reflect id="sh-refl" y={574} fade={190} opacity={0.24}>
          <Pillar id="sh-rp1" x={150} s={s} lit={-1} />
          <Pillar id="sh-rp2" x={1130} s={s} lit={1} />
        </Reflect>
        <LightPool id="sh-p1" x={640} y={620} rx={400} ry={70} colour={lamp} opacity={0.7 * fl(1)} />
        <LightPool id="sh-p2" x={300} y={600} rx={160} ry={30} colour={lamp} opacity={0.4} />
        <LightPool id="sh-p3" x={980} y={600} rx={160} ry={30} colour={lamp} opacity={0.4} />
        <Pillar id="sh-p-l" x={150} s={s} lit={1} />
        <Pillar id="sh-p-r" x={1130} s={s} lit={-1} />
        <Glints t={t} seed={3} spots={[[150, 110, 8], [150, 492, 7], [1130, 110, 8], [1130, 492, 7]]} />
      </>}
      front={<NearDressing id="sh-fg" cam={props.cam} s={s} t={t} time={time} items={["pillar-r"]} />} />
  );
}

function Garden(props: RoomProps) {
  const {s, t, p, time} = props;
  const indian = s.arch === "cusped";
  const day = daylight(time);
  const leaf = mix(p.jade, "#0d1f12", 0.3);
  return (
    <Outdoor {...props} lit ground={mix(p.jade, p.honey, 0.25)}
      far={<>{[[-100, 330], [250, 300], [900, 310], [1250, 340]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={170} fill={mix(p.jade, p.mist, 0.45)} />))}</>}
      back={<>
        {/* The garden wall in the building's style, with a gateway through it. */}
        <rect x={-400} y={390} width={2080} height={190} fill={s.wall} />
        <rect x={-400} y={374} width={2080} height={20} fill={s.trim} />
        <rect x={-400} y={374} width={2080} height={210} fill="#cdbfa8" style={{mixBlendMode: "multiply"}} />
        {Array.from({length: 22}, (_, i) => <path key={i} d={arch(s.arch === "timber" || s.arch === "rough" ? "square" : s.arch,
          -300 + i * 110, 450, 560, 44)} fill={mix(s.wall, s.shade, 0.5)} opacity={0.6} />)}
        <Opening s={s} x={640} top={260} bottom={580} w={170} fill="url(#room-out-sky)" />
        {/* Trees and flowering bushes along it. */}
        {[[160, 300], [1110, 290]].map(([x, y], i) => (
          <g key={x} transform={`rotate(${1.2 * Math.sin(t * 0.8 + i)} ${x} 580)`}>
            <rect x={x - 12} y={y + 60} width={24} height={220} fill={p.shadow} />
            <circle cx={x} cy={y} r={110} fill={p.jade} />
            <circle cx={x - 40} cy={y - 30} r={70} fill={mix(p.jade, p.bone, 0.15)} />
            {Array.from({length: 7}, (_, k) => <circle key={k} cx={x - 70 + (k * 41) % 140} cy={y - 40 + (k * 53) % 110}
              r={8} fill={indian ? p.cloth.saffron : p.cloth.rose} />)}
          </g>
        ))}
        {[340, 940].map((x, i) => (
          <g key={x}>
            <ellipse cx={x} cy={560} rx={90} ry={50} fill={mix(p.jade, p.deep, 0.3)} />
            {Array.from({length: 6}, (_, k) => <circle key={k} cx={x - 60 + k * 24} cy={540 - (k % 2) * 18} r={9}
              fill={[p.cloth.red, p.cloth.pink, p.cloth.yellow][(k + i) % 3]} />)}
          </g>
        ))}
      </>}
      lights={<>
        {/* The sun comes in from the upper right: a shaft across the wall and trees, motes and petals in it. */}
        <LightShaft id="ga-s1" x1={860} x2={1140} y1={-60} x3={230} x4={560} y2={600} colour={day.window}
          opacity={0.26 * day.window_strength} />
        <LightShaft id="ga-s2" x1={1050} x2={1200} y1={-60} x3={700} x4={820} y2={600} colour={day.window}
          opacity={0.16 * day.window_strength} />
        <Glow id="ga-g" x={1080} y={80} r={420} colour={day.window} opacity={0.3 * day.window_strength} />
        <Dust t={t} x0={200} x1={1000} y0={60} y1={560} n={14} seed="ga" />
        <Dust t={t} x0={100} x1={1180} y0={200} y1={620} n={7} seed="gp" colour={p.cloth.pink} />
      </>}
      front={<NearDressing id="ga-fg" cam={props.cam} s={s} t={t} time={time} items={["leaves-l", "leaves-r"]} leaf={leaf} />}>
      {/* A pool in front: lotuses for an Indian garden, a fountain basin elsewhere. */}
      <LightPool id="ga-p1" x={500} y={650} rx={340} ry={70} colour={day.window} opacity={0.5 * day.window_strength} />
      <ellipse data-detail="garden-basin" cx={640} cy={690} rx={260} ry={40} fill={s.trim} />
      <ellipse cx={640} cy={688} rx={240} ry={32} fill={mix(p.deep, p.jade, 0.4)} />
      <ellipse cx={700} cy={684} rx={150} ry={14} fill={day.window} opacity={0.22} />
      {!indian && <g data-detail="fountain" fill="none" stroke={p.mist} strokeWidth={3} opacity=".7">
        <path d="M640 677V653M640 674Q634 647 613 674M640 674Q646 647 667 674"/>
        <ellipse cx="640" cy="679" rx="39" ry="7"/>
      </g>}
      {Array.from({length: 5}, (_, k) => {
        const x = 460 + k * 90 + 6 * Math.sin(t * 0.7 + k);
        return indian
          ? <g key={k}><ellipse cx={x} cy={690} rx={22} ry={6} fill={p.jade} />
              <path d={`M${x - 10} 688 Q${x} 664 ${x + 10} 688 Z`} fill={p.cloth.pink} /></g>
          : <path key={k} d={`M${x - 30} ${690 + 2 * Math.sin(t * 2 + k)} q15 -4 30 0 t30 0`} stroke={p.bone}
              strokeWidth={2} fill="none" opacity={0.6} />;
      })}
      <Glints t={t} seed={1} spots={[[560, 684, 9], [700, 692, 8], [620, 676, 6], [770, 686, 8], [500, 692, 6]]} />
      {props.children}
    </Outdoor>
  );
}

function Gate(props: RoomProps) {
  const {s, t, p, time} = props;
  const day = daylight(time);
  const shape = s.arch === "timber" ? "square" : s.arch;
  return (
    <Outdoor {...props} lit ground={mix(p.stone, p.clay, 0.25)}
      back={<>
        {/* City walls with towers either side of a great gate, open on the road beyond. */}
        <rect x={-400} y={250} width={2080} height={330} fill={s.wall} />
        {Array.from({length: 26}, (_, i) => <rect key={i} x={-400 + i * 80} y={226} width={46} height={30} fill={s.wall} />)}
        {[330, 950].map((x) => (
          <g key={x}>
            <rect x={x - 90} y={120} width={180} height={460} fill={mix(s.wall, s.shade, 0.35)} />
            {Array.from({length: 4}, (_, i) => <rect key={i} x={x - 90 + i * 50} y={96} width={30} height={30}
              fill={mix(s.wall, s.shade, 0.35)} />)}
            <path d={arch(shape, x, 190, 260, 40)} fill={mix(s.shade, "#000000", 0.4)} />
            {/* Courses of stone. */}
            {[300, 380, 460, 540].map((y) => <path key={y} d={`M${x - 90} ${y} l180 0`} stroke={s.shade} strokeWidth={2} opacity={0.5} />)}
          </g>
        ))}
        {[150, 520, 760, 1120].map((x, i) => [300, 400, 500].map((y, r) => (
          <path key={`${i}${r}`} d={`M${x + (r % 2) * 40} ${y} l70 0`} stroke={s.shade} strokeWidth={2} opacity={0.4} />)))}
        <rect x={-400} y={96} width={2080} height={490} fill="#cbbca5" style={{mixBlendMode: "multiply"}} />
        <path d={arch(shape, 640, 216, 580, 290)} fill={s.trim} />
        <path d={arch(shape, 640, 240, 580, 250)} fill="url(#room-out-sky)" />
        <path d="M515 580 L765 580 L700 470 L580 470 Z" fill={mix(p.stone, p.honey, 0.3)} />
        <path d="M515 470 Q640 430 765 470 L765 480 L515 480 Z" fill={mix(p.jade, p.mist, 0.4)} />
        {[-1, 1].map((side) => (
          <path data-detail="gate-door" key={side} d={`M${640 + side * 125} 250 L${640 + side * 190} 270 L${640 + side * 190} 580 L${640 + side * 125} 580 Z`}
            fill={mix(s.trim, "#000000", 0.3)} />
        ))}
        <Banner x={330} top={130} len={150} colour={s.cloth} trim={s.metal} t={t} />
        <Banner x={950} top={130} len={150} colour={s.cloth} trim={s.metal} t={t} i={3} />
      </>}
      lights={<>
        <LightShaft id="gt-s1" x1={900} x2={1160} y1={-60} x3={300} x4={600} y2={600} colour={day.window}
          opacity={0.24 * day.window_strength} />
        <Glow id="gt-g" x={640} y={420} r={300} colour={day.window} opacity={0.3 * day.window_strength} />
        <Glints t={t} spots={[[330, 160, 7], [950, 160, 7], [330, 205, 6], [950, 205, 6]]} />
        <Dust t={t} x0={300} x1={1000} y0={100} y1={560} n={12} seed="gt" />
      </>}
      front={<NearDressing id="gt-fg" cam={props.cam} s={s} t={t} time={time} items={["stone-l", "stone-r"]} />}>
      <path d="M520 574 L760 574 L1000 760 L280 760 Z" fill={mix(p.stone, p.honey, 0.35)} />
      <LightPool id="gt-p1" x={640} y={630} rx={320} ry={70} colour={day.window} opacity={0.6 * day.window_strength} />
      <Brazier id="gt-b1" x={148} y={565} s={s} t={t} seed={0} />
      <Brazier id="gt-b2" x={1132} y={565} s={s} t={t} seed={1} />
      {props.children}
    </Outdoor>
  );
}


const NEW_ROOM_IDS = Object.keys(ADDITIONAL_ROOMS) as (keyof typeof ADDITIONAL_ROOMS)[];

function AdditionalRoom({kind, ...props}: RoomProps & {kind: keyof typeof ADDITIONAL_ROOMS}) {
  const {s, p, time, tradition} = props;
  const day = daylight(time);
  const dark = mix(s.shade, p.night, 0.62);
  const cave = kind === "cave-dwelling";
  const cell = kind === "prison";
  const ship = kind === "ship-cabin";
  const rustic = kind === "cottage" || kind === "hermitage";
  const enclosed = cave || kind === "forge";
  const stone = cave || cell || kind === "forge";
  const windowX = 640;
  return <Interior {...props} lit dim={time === "night" ? NIGHT_DIM : undefined}
    floorDim={time === "night" ? NIGHT_FLOOR : undefined} back={<>
      {stone && [0, 1, 2, 3, 4, 5].map(row => <g key={row} opacity={.52}>
        {Array.from({length: 9}, (_, column) => <rect key={column}
          x={column * 175 - 165 + (row % 2) * 85} y={row * 90 + 20} width={168} height={84}
          rx={cave ? 32 : 6} fill={mix(s.shade, s.wall, random(`${props.seed}/masonry/${row}/${column}`) * .72)}/>)}
      </g>)}
      {cave ? <path d="M0 0H1280V560L1110 512L1063 360L970 290L893 167L739 133L670 99L556 158L457 140L321 234L264 377L171 473L0 560Z"
        fill={dark} opacity=".66" />
        : ship ? <>
          <path d="M0 160Q640 338 1280 160V562H0Z" fill={mix(s.trim,p.clay,.24)} />
          {[0,1,2,3].map(i => <path key={i} d={`M0 ${220+i*69}Q640 ${398+i*52} 1280 ${220+i*69}`}
            fill="none" stroke={dark} strokeWidth={i === 0 ? 12 : 4} />)}
          {[210,1070].map(x => <path key={x} d={`M${x} 40Q${x+38} 253 ${x-25} 558`} stroke={s.metal} opacity=".62"
            strokeWidth={9} strokeDasharray="4 4" fill="none" />)}
        </> : rustic ? <>
          <path d="M-80 77L640 -82L1360 77M-80 167L640 12L1360 167" stroke={dark} strokeWidth={21} fill="none"/>
          {tradition === "Norse"
            ? <path d="M205 560V147L640 42L1075 147V560M447 88V560M833 88V560" stroke={s.trim} strokeWidth={21} fill="none"/>
            : <path d="M0 205H1280M0 235H1280" stroke={s.trim} strokeWidth={11} strokeDasharray={tradition === "Indian" ? "4 6" : undefined}/>}
        </> : !stone && <>
          <WallCarving s={s} skip={[360, 920]} />
          {[280, 1000].map((x, i) => <Pillar key={x} id={`new-room-p${i}`} x={x} s={s} lit={i ? 1 : -1}/>)}
        </>}
      {kind === "library" && [375, 905].map(x => <g key={x}>
        <rect x={x-80} y="236" width="160" height="281" fill={dark} stroke={s.trim} strokeWidth="9" />
        {[310,400,490].map(y => <g key={y}>
          <path d={`M${x-77} ${y}h154`} stroke={s.trim} strokeWidth="11"/>
          {Array.from({length: 7}, (_, i) => <rect key={i} x={x-65+i*19} y={y-30-i%3*8} width="14" height={25+i%3*8}
            rx="3" fill={i%2 ? s.metal : p.clay}/>)}
        </g>)}
      </g>)}
    </>} lights={<>
      {!enclosed && <>
        <Window id="new-room-window" x={windowX} s={ship ? {...s, arch:"round"} : s} time={time}
          top={ship ? 230 : 130} bottom={ship ? 374 : 343} w={ship ? 218 : 178} fill="url(#room-sky)"/>
        {ship && <path d="M533 337Q553 326 573 337T613 337T653 337T693 337T733 337L747 342V369H533Z" fill={p.deep}/>}
        {cell && [-58,-29,0,29,58].map(x => <path key={x} d={`M${windowX+x} 213V341`} stroke={dark} strokeWidth="8"/>)}
        <WindowShaft id="new-room-sun" x={windowX} dir={1} colour={day.window} opacity={.23*day.window_strength} y1={185}/>
      </>}
      {enclosed && <Glow id="new-room-fire" x={cave ? 115 : 1160} y={500} r={290} colour={FIRE_GLOW[s.fire]} opacity={.36}/>}
    </>} />;
}

export const ROOMS: Record<string, {description: string; outdoor?: boolean; Draw: (props: RoomProps) => React.ReactElement}> = {
  throne: {description: "throne room: a dais, canopy, pillars and banners (a ruler giving orders, an audience)", Draw: Throne},
  "feast-hall": {description: "feast hall: a long table laid with food, or bare when the food is gone", Draw: FeastHall},
  treasury: {description: "treasury or storehouse: a vault door open on heaped gold, shelves of coins and gems, or bare and dusty when empty", Draw: Treasury},
  kitchen: {description: "kitchen: a hearth with a steaming pot, hanging pans, jars, sacks of grain", Draw: Kitchen},
  bedchamber: {description: "bedchamber: a canopy, storage chest and a window on the sky (sleep, dreams, secrets at night)", Draw: Bedchamber},
  shrine: {description: "shrine: a god's image in a niche, lamps on the steps, incense (prayer, vows, offerings)", Draw: Shrine},
  garden: {description: "garden: flowering trees, a walled garden with a pool (walks, meetings, rest)", outdoor: true, Draw: Garden},
  ...Object.fromEntries(NEW_ROOM_IDS.map(kind => [kind, {description: ADDITIONAL_ROOMS[kind],
    Draw: (props: RoomProps) => <AdditionalRoom {...props} kind={kind} />}])),
  gate: {description: "city gate: walls and towers around a great open gate (arrivals, departures, sieges)", outdoor: true, Draw: Gate},
};

export const ROOM_IDS = Object.keys(ROOMS);

/** A place drawn as one of its rooms, in the place's style. */
export function RoomView({room, place, empty, tradition, seed = place, ...props}: SettingProps & {
  room: string; place: string; empty?: boolean; hasBed?: boolean; tradition?: Tradition; seed?: string;
}) {
  const r = ROOMS[room];
  const inferred = STYLE_OF[place];
  const localTradition: Tradition = tradition ?? (
    inferred === "indian" || inferred === "lanka" ? "Indian"
      : inferred === "greek" || inferred === "olympian" ? "Greek"
      : inferred === "norse" || inferred === "giant" ? "Norse" : "other");
  const s = styleFor(inferred ? place : localTradition, props.p);
  const decor = {...props, s, room, tradition: localTradition, seed, empty};
  const dressing = {
    wall: <Furnishings {...decor} layer="wall" />,
    floor: <Furnishings {...decor} layer="floor" />,
    front: <Furnishings {...decor} layer="front" />,
  };
  return <r.Draw {...props} s={s} empty={empty} dressing={dressing} seed={seed} tradition={localTradition} />;
}

export {ROOM_TRADITIONS};

// --- The riverbank ---------------------------------------------------------------------------------------------

/** A river crossing the frame between a far bank of trees and the near bank people stand on. */
export function Riverbank({p, time, t, cam, children}: SettingProps) {
  const water = mix(p.deep, p.jade, 0.45), light = mix(p.mist, p.bone, 0.4);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="river" sunX={980} /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.2}>
        <path d="M-400 400 L-100 320 L200 370 L520 300 L860 360 L1160 310 L1680 380 L1680 440 L-400 440 Z"
          fill={mix(p.mist, p.jade, 0.35)} />
      </Layer>
      <Layer cam={cam} depth={0.45}>
        <rect x={-400} y={420} width={2080} height={40} fill={mix(p.jade, p.deep, 0.25)} />
        {Array.from({length: 16}, (_, i) => (
          <g key={i} transform={`rotate(${1.5 * Math.sin(t * 0.9 + i)} ${-360 + i * 130} 440)`}>
            <rect x={-366 + i * 130} y={390} width={10} height={50} fill={p.shadow} />
            <circle cx={-360 + i * 130} cy={380 - (i % 3) * 14} r={38 + (i % 2) * 14} fill={mix(p.jade, p.deep, 0.15 + (i % 3) * 0.1)} />
          </g>
        ))}
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <rect x={-400} y={456} width={2080} height={130} fill={water} />
        {/* Light on the current, sliding downstream. */}
        {Array.from({length: 22}, (_, i) => {
          const x = ((i * 157 + t * (30 + (i % 4) * 8)) % 2080) - 400;
          const y = 470 + ((i * 37) % 100);
          return <path key={i} d={`M${x} ${y} l${40 + (i % 3) * 20} 0`} stroke={light} strokeWidth={3}
            strokeLinecap="round" opacity={0.55} />;
        })}
      </Layer>
      <Layer cam={cam} depth={1}>
        <path d="M-400 586 Q200 566 640 578 T1680 580 L1680 1020 L-400 1020 Z" fill={mix(p.honey, p.stone, 0.45)} />
        <path d="M-400 586 Q200 566 640 578 T1680 580" stroke={mix(p.honey, p.bone, 0.4)} strokeWidth={6} fill="none" />
        {/* Reeds at the water's edge, bending in the breeze. */}
        {[[-40, 1], [80, 0], [1120, 1], [1240, 0]].map(([x, k]) => (
          <g key={x} transform={`rotate(${3 * Math.sin(t * 1.4 + x)} ${x} 600)`}>
            {Array.from({length: 6}, (_, i) => (
              <path key={i} d={`M${x + i * 9} 600 Q${x + i * 9 + 6} 540 ${x + i * 12 - 10 + k * 8} ${500 - (i % 3) * 20}`}
                stroke={mix(p.jade, p.cloth.olive, 0.4)} strokeWidth={4} fill="none" strokeLinecap="round" />
            ))}
          </g>
        ))}
        {children}
      </Layer>
    </>
  );
}
