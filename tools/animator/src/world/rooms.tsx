import React from "react";
import {random} from "remotion";
import {Clouds, Layer, type SettingProps, Sky} from "./kit";
import {Foreground, Glints, Glow, LightPool, LightShaft, Reflect, TiledFloor, Valance, Vignette, daylight, flicker} from "./lighting";
import {type Palette, mix} from "./palette";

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
  "indian-palace": "indian", "hindu-temple": "indian", ashram: "indian", lanka: "lanka",
  palace: "greek", "ancient-courtyard": "greek", olympus: "olympian", "norse-hall": "norse", asgard: "norse",
  "giant-hall": "giant", jotunheim: "giant", underworld: "underworld", cave: "underworld",
};

export function styleFor(place: string, p: Palette): Style {
  const kind = STYLE_OF[place] ?? "common";
  switch (kind) {
    case "indian": {
      const wall = mix(p.cloth.saffron, p.bone, 0.62);
      return {wall, shade: mix(wall, p.shadow, 0.2), trim: mix(p.cloth.saffron, p.clay, 0.45),
        floor: mix(p.bone, p.clay, 0.25), floorLines: mix(p.clay, p.shadow, 0.3), cloth: p.cloth.red,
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
      const wall = mix(p.night, p.deep, 0.35);
      return {wall, shade: mix(wall, "#000000", 0.3), trim: mix(p.deep, p.jade, 0.25), floor: mix(p.night, p.stone, 0.2),
        floorLines: mix(p.jade, p.night, 0.6), cloth: p.cloth.plum, metal: mix(p.jade, p.bone, 0.3), arch: "pointed",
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
      <ellipse cx={0} cy={-14} rx={70} ry={40} fill={b} opacity={0.14 * f} />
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
    <circle cx={x} cy={y - 6} r={34} fill={FIRE[s.fire][1]} opacity={0.12} />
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

/** The interior frame every indoor room shares: wall, skirting, floor and its boards, in the place's style. */
function Interior({p, time, cam, s, children, back, onFloor, floor, front, overlay}: SettingProps & {s: Style;
  back: React.ReactNode; onFloor?: React.ReactNode; /** Replaces the plain floor. */ floor?: React.ReactNode;
  /** Near layers drawn after the people (see lighting.Foreground). */ front?: React.ReactNode;
  /** Screen-space effects on top of everything (vignette). */ overlay?: React.ReactNode}) {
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
        <rect x={-400} y={0} width={2080} height={26} fill={s.trim} />
        <rect x={-400} y={560} width={2080} height={14} fill={s.shade} />
        {back}
      </Layer>
      <Layer cam={cam} depth={1}>
        {floor ?? <>
          <rect x={-400} y={574} width={2080} height={700} fill={s.floor} />
          {Array.from({length: 18}, (_, i) => (
            <path key={i} stroke={s.floorLines} strokeWidth={2} opacity={0.35} d={`M${-300 + i * 110} 576 L${-560 + i * 150} 760`} />
          ))}
        </>}
        {onFloor}
        {children}
      </Layer>
      {front}
      {overlay}
    </>
  );
}

/** Outdoor rooms (garden, gate) stand under the sky, with the style in their walls. */
function Outdoor({p, time, t, cam, s, children, far, back, ground}: SettingProps & {s: Style; far?: React.ReactNode;
  back: React.ReactNode; ground: string}) {
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="room-out" sunX={1080} /><Clouds p={p} t={t} /></Layer>
      {far && <Layer cam={cam} depth={0.25}>{far}</Layer>}
      <Layer cam={cam} depth={0.5}>{back}</Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={574} width={2080} height={700} fill={ground} />
        <rect x={-400} y={574} width={2080} height={8} fill={mix(ground, p.shadow, 0.2)} />
        {children}
      </Layer>
    </>
  );
}

type RoomProps = SettingProps & {s: Style; empty?: boolean};

// --- The rooms -------------------------------------------------------------------------------------------------

/** A carved pillar standing on the floor line: plinth, fluted shaft with gold bands, lotus capital, rim light. */
function Pillar({id, x, s, lit}: {id: string; x: number; s: Style; lit: 1 | -1}) {
  const stone = mix(s.wall, "#f3dcb0", 0.14);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sh`} x1="0" x2="1">
          <stop offset="0" stopColor={lit > 0 ? mix(stone, "#ffffff", 0.2) : mix(stone, "#2a1608", 0.45)} />
          <stop offset="0.45" stopColor={stone} />
          <stop offset="1" stopColor={lit > 0 ? mix(stone, "#2a1608", 0.45) : mix(stone, "#ffffff", 0.2)} />
        </linearGradient>
      </defs>
      <rect x={x - 34} y={90} width={68} height={460} fill={`url(#${id}-sh)`} />
      {[-18, 0, 18].map((o) => <rect key={o} x={x + o - 1} y={96} width={2.5} height={448} fill={s.shade} opacity={0.35} />)}
      {Array.from({length: 7}, (_, i) => (
        <path key={i} d={`M${x} ${220 + i * 44} l10 11 l-10 11 l-10 -11 Z`} fill={s.metal} opacity={0.55} />
      ))}
      {[104, 486].map((y) => <rect key={y} x={x - 38} y={y} width={76} height={12} fill={s.metal} />)}
      {/* Lotus capital flaring up to a square slab. */}
      <path d={`M${x - 34} 92 Q${x - 54} 78 ${x - 66} 44 L${x + 66} 44 Q${x + 54} 78 ${x + 34} 92 Z`} fill={s.trim} />
      {[-40, -20, 0, 20, 40].map((o) => <path key={o} d={`M${x + o} 90 Q${x + o * 1.5} 70 ${x + o * 1.6} 50`}
        stroke={s.metal} strokeWidth={3} fill="none" opacity={0.7} />)}
      <rect x={x - 76} y={22} width={152} height={26} fill={mix(s.trim, "#000000", 0.12)} />
      <rect x={x - 76} y={22} width={152} height={5} fill={s.metal} />
      <rect x={x - 54} y={548} width={108} height={26} fill={s.trim} />
      <rect x={x - 46} y={536} width={92} height={14} fill={mix(s.trim, "#ffffff", 0.15)} />
      {/* Warm light catching the edge that faces the lamps. */}
      <rect x={lit > 0 ? x - 34 : x + 31} y={92} width={3.5} height={450} fill="#ffe2ae" opacity={0.75} />
    </g>
  );
}

/** Carved blind niches in a row along the lower wall, and a gold frieze under the ceiling. */
function WallCarving({s, skip}: {s: Style; skip: [number, number]}) {
  return (
    <>
      {Array.from({length: 22}, (_, i) => {
        const x = -300 + i * 110;
        if (x > skip[0] && x < skip[1]) return null;
        return (
          <g key={i}>
            <path d={arch(s.arch, x, 390, 548, 74)} fill={mix(s.wall, s.shade, 0.55)} />
            <path d={arch(s.arch, x, 404, 548, 50)} fill={mix(s.shade, "#000000", 0.2)} opacity={0.55} />
            <path d={arch(s.arch, x, 390, 548, 74)} fill="none" stroke={s.metal} strokeWidth={2} opacity={0.5} />
          </g>
        );
      })}
      <rect x={-400} y={360} width={2080} height={8} fill={s.metal} opacity={0.75} />
      {Array.from({length: 40}, (_, i) => (
        <path key={i} d={`M${-380 + i * 60} 42 l12 12 l-12 12 l-12 -12 Z`} fill={s.metal} opacity={0.7} />
      ))}
      <rect x={-400} y={74} width={2080} height={5} fill={s.metal} opacity={0.8} />
    </>
  );
}

/** A tall arched window with a lattice, full of daylight, with a haze of light around it. */
function Window({id, x, s, time}: {id: string; x: number; s: Style; time: string}) {
  const day = daylight(time);
  return (
    <g>
      <Glow id={`${id}-halo`} x={x} y={280} r={230} colour={day.window} opacity={0.4 * day.window_strength} />
      <path d={arch(s.arch, x, 128, 470, 150)} fill={s.trim} />
      <path d={arch(s.arch, x, 144, 470, 118)} fill={mix(day.window, s.wall, 0.12)} />
      <path d={arch(s.arch, x, 144, 470, 118)} fill="none" stroke={s.trim} strokeWidth={5} />
      {[-30, 0, 30].map((o) => <rect key={o} x={x + o - 1.5} y={150} width={3} height={320} fill={s.trim} opacity={0.8} />)}
      {[210, 270, 330, 390].map((y) => <rect key={y} x={x - 59} y={y} width={118} height={3} fill={s.trim} opacity={0.8} />)}
    </g>
  );
}

/** Dust motes drifting in a patch of light. */
function Dust({t, x0, x1, y0, y1, n, seed}: {t: number; x0: number; x1: number; y0: number; y1: number; n: number;
  seed: string}) {
  return (
    <g style={{mixBlendMode: "screen"}}>
      {Array.from({length: n}, (_, i) => {
        const r = (k: string) => random(`th-dust-${seed}-${i}-${k}`);
        const x = x0 + ((r("x") * (x1 - x0) + t * (3 + 4 * r("v"))) % (x1 - x0));
        const y = y0 + ((r("y") * (y1 - y0) + t * (2 + 3 * r("u"))) % (y1 - y0)) + 6 * Math.sin(t * 0.7 + i);
        return <circle key={i} cx={x} cy={y} r={1.4 + 1.4 * r("s")} fill="#fff2cc"
          opacity={0.35 + 0.35 * Math.sin(t * 1.2 + i * 1.9) ** 2} />;
      })}
    </g>
  );
}

function Throne(props: RoomProps) {
  const {s, t, p, time, cam} = props;
  const day = daylight(time);
  const lampLight = day.lamp;
  const gate = s.arch === "rough" ? "rough" : s.arch === "timber" ? "square" : s.arch;
  const fl = (i: number) => flicker(t, i);
  return (
    <Interior {...props} back={<>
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
      {/* The dais and the great seat on it. */}
      <rect x={430} y={500} width={420} height={60} fill={s.trim} />
      <rect x={430} y={500} width={420} height={6} fill={s.metal} opacity={0.8} />
      <rect x={470} y={460} width={340} height={44} fill={mix(s.trim, p.bone, 0.2)} />
      <path d={arch(gate, 640, 210, 460, 150)} fill={s.metal} />
      <path d={arch(gate, 640, 236, 420, 104)} fill={s.cloth} />
      <rect x={555} y={400} width={170} height={30} rx={6} fill={s.metal} />
      <rect x={550} y={420} width={20} height={42} fill={s.metal} />
      <rect x={710} y={420} width={20} height={42} fill={s.metal} />
      <Lamp x={430} y={300} s={s} t={t} />
      <Lamp x={850} y={300} s={s} t={t} i={1} />
      {/* Hanging cloth across the top. */}
      <Valance x0={-80} x1={1360} top={80} drop={34} cloth={s.cloth} trim={s.metal} t={t} scallops={12} />
      {/* The wall fades into shadow toward the sides so the centre stays the brightest. */}
      <defs>
        <linearGradient id="th-wallshade" x1="0" x2="1">
          <stop offset="0" stopColor="#1a0c05" stopOpacity={0.5} />
          <stop offset="0.28" stopColor="#1a0c05" stopOpacity={0} />
          <stop offset="0.72" stopColor="#1a0c05" stopOpacity={0} />
          <stop offset="1" stopColor="#1a0c05" stopOpacity={0.5} />
        </linearGradient>
      </defs>
      <rect x={0} y={-300} width={1280} height={900} fill="url(#th-wallshade)" />
      {/* Dim the whole wall first, so the lights added next read as light and not as paint. */}
      <rect x={-400} y={-300} width={2080} height={900} fill="#b3896a" style={{mixBlendMode: "multiply"}} />
      <Window id="th-w1" x={140} s={s} time={time} />
      <Window id="th-w2" x={1140} s={s} time={time} />
      <LightShaft id="th-s1" x1={90} x2={190} y1={150} x3={170} x4={440} y2={560} colour={day.window}
        opacity={0.2 * day.window_strength} />
      <LightShaft id="th-s2" x1={1090} x2={1190} y1={150} x3={840} x4={1110} y2={560} colour={day.window}
        opacity={0.2 * day.window_strength} />
      {/* Lamp glow, and a warm wash high on the wall behind the seat (kept off the faces). */}
      <Glow id="th-g0" x={640} y={170} r={330} colour={lampLight} opacity={0.2} />
      <Glow id="th-g1" x={430} y={296} r={170 * fl(0)} colour={lampLight} opacity={0.55} />
      <Glow id="th-g2" x={850} y={296} r={170 * fl(1)} colour={lampLight} opacity={0.55} />
      <Glints t={t} spots={[[478, 262, 9], [802, 270, 8], [640, 214, 10], [566, 404, 6], [430, 294, 7], [850, 294, 7],
        [345, 134, 6], [935, 134, 6]]} />
      <Dust t={t} x0={60} x1={330} y0={170} y1={520} n={7} seed="a" />
      <Dust t={t} x0={950} x1={1220} y0={170} y1={520} n={7} seed="b" />
    </>}
      floor={<>
        <TiledFloor id="th-floor" y={574} base={s.floor} alt={mix(s.floor, s.floorLines, 0.2)} grout={s.floorLines} />
        <rect x={-400} y={574} width={2080} height={700} fill="#b08a6c" style={{mixBlendMode: "multiply"}} />
      </>}
      onFloor={<>
        {/* Reflections first, so the carpet and light fall over them. */}
        <Reflect id="th-refl" y={574} fade={190} opacity={0.26}>
          <Pillar id="th-rp1" x={250} s={s} lit={-1} />
          <Pillar id="th-rp2" x={1030} s={s} lit={1} />
          <Glow id="th-rg1" x={430} y={296} r={120} colour={lampLight} opacity={0.5} />
          <Glow id="th-rg2" x={850} y={296} r={120} colour={lampLight} opacity={0.5} />
        </Reflect>
        <path fill={s.cloth} opacity={0.95} d="M560 574 L720 574 L940 760 L340 760 Z" />
        <path d="M560 574 L340 760 M720 574 L940 760" stroke={s.metal} strokeWidth={5} opacity={0.9} />
        <path d="M575 574 L405 760 M705 574 L875 760" stroke={s.metal} strokeWidth={1.5} opacity={0.6} />
        <LightPool id="th-p1" x={410} y={612} rx={230} colour={lampLight} opacity={0.75 * fl(0)} />
        <LightPool id="th-p2" x={870} y={612} rx={230} colour={lampLight} opacity={0.75 * fl(1)} />
        <LightPool id="th-p3" x={330} y={650} rx={260} ry={60} colour={day.window} opacity={0.6 * day.window_strength} />
        <LightPool id="th-p4" x={950} y={650} rx={260} ry={60} colour={day.window} opacity={0.6 * day.window_strength} />
        <Pillar id="th-p-l" x={250} s={s} lit={-1} />
        <Pillar id="th-p-r" x={1030} s={s} lit={1} />
        <Glints t={t} seed={3} spots={[[250, 110, 8], [250, 492, 7], [1030, 110, 8], [1030, 492, 7]]} />
      </>}
      front={<Foreground id="th-fg" cam={cam}>{({at}) => <>
        {/* Left: the edge of a nearer pillar. Right: a hanging drape. Bottom left: a brazier. */}
        <g transform={at(0, 360)}>
          <rect x={-60} y={-700} width={84} height={1400} fill={mix(s.trim, "#2a1608", 0.45)} />
          <rect x={-60} y={-700} width={10} height={1400} fill={s.metal} opacity={0.35} />
          {[-150, 120].map((y) => <rect key={y} x={-66} y={y} width={96} height={16} fill={s.metal} />)}
        </g>
        <g transform={at(1290, -10)}>
          <path fill={mix(s.cloth, "#2a1608", 0.2)} d={`M-70 -200 L40 -200 L${44 + 6 * Math.sin(t * 1.1)} 200
            Q${-20 + 6 * Math.sin(t * 1.1)} 235 -70 190 Z`} />
          <path d={`M-70 -200 L${-66 + 3 * Math.sin(t * 1.1)} 290 M-30 -200 L${-26 + 4 * Math.sin(t * 1.1)} 310`}
            stroke="#000" strokeWidth={9} opacity={0.25} />
          <rect x={-74} y={-200} width={114} height={14} fill={s.metal} />
        </g>
        <g transform={at(70, 720)}>
          <path d="M-50 -130 L50 -130 L26 -96 L18 0 L-18 0 L-26 -96 Z" fill={s.metal} />
          <rect x={-46} y={-140} width={92} height={14} rx={4} fill={mix(s.metal, "#ffffff", 0.2)} />
          <Flame x={0} y={-140} size={1.1} t={t} kind={s.fire} />
          <Glow id="th-fgglow" x={0} y={-190} r={220} colour={lampLight} opacity={0.5 * fl(3)} />
        </g>
      </>}</Foreground>}
      overlay={<Vignette id="th-vig" strength={0.55} />} />
  );
}

function FeastHall(props: RoomProps) {
  const {s, t, p, empty} = props;
  const food = [p.cloth.orange, p.cloth.green, p.cloth.red, p.honey, p.clay];
  return (
    <Interior {...props} back={<>
      {[200, 640, 1080].map((x) => <Opening key={x} s={s} x={x} top={90} bottom={360} w={170} fill="url(#room-sky)" />)}
      <Lamp x={420} y={230} s={s} t={t} />
      <Lamp x={860} y={230} s={s} t={t} i={1} />
      {/* The long table along the back wall, laid for a feast or bare. */}
      <rect x={60} y={452} width={1160} height={22} rx={4} fill={mix(s.trim, "#000000", 0.1)} />
      <rect x={60} y={448} width={1160} height={10} fill={mix(s.cloth, p.bone, 0.25)} />
      {[100, 1180].map((x) => <rect key={x} x={x} y={474} width={18} height={86} fill={s.trim} />)}
      {Array.from({length: 9}, (_, i) => {
        const x = 130 + i * 128;
        return (
          <g key={i}>
            <ellipse cx={x} cy={446} rx={44} ry={9} fill={s.metal} />
            {!empty && <>
              <circle cx={x - 14} cy={430} r={14} fill={food[i % 5]} />
              <circle cx={x + 10} cy={428} r={16} fill={food[(i + 2) % 5]} />
              <circle cx={x + 2} cy={414} r={11} fill={food[(i + 4) % 5]} />
            </>}
            {i % 2 === 0 && <path d={`M${x + 50} 446 l-8 -34 l20 0 l-8 34 Z`} fill={s.metal} />}
          </g>
        );
      })}
      <rect x={40} y={520} width={1200} height={16} rx={4} fill={s.trim} />
    </>} />
  );
}

function Treasury(props: RoomProps) {
  const {s, t, p, empty} = props;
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
  return (
    <Interior {...props} back={<>
      {/* The vault door in the middle, standing open on a deeper room: gold glowing inside, or nothing. */}
      <Opening s={s} x={640} top={140} bottom={560} w={260} fill={mix(s.shade, "#000000", 0.22)} />
      {/* The vault's own back wall and shelves, deeper in, so the doorway reads as a room and not a hole. */}
      <path d={arch(s.arch, 640, 190, 470, 190)} fill={mix(s.shade, "#000000", 0.42)} />
      {[300, 380].map((y) => <rect key={y} x={555} y={y} width={170} height={8} fill={mix(s.trim, "#000000", 0.3)} />)}
      <path d="M510 560 L770 560 L725 470 L555 470 Z" fill={mix(s.floor, s.shade, 0.55)} />
      {!empty
        ? <>
            <ellipse cx={640} cy={430} rx={150} ry={120} fill={gold} opacity={0.22 + 0.06 * Math.sin(t * 2)} />
            {[575, 625, 675].map((x) => heap(x, 300, 46, `s3${x}`))}
            {[580, 640, 700].map((x) => heap(x, 380, 46, `s4${x}`))}
            {heap(590, 560, 170, "v1")}{heap(700, 560, 140, "v2")}{heap(645, 520, 100, "v3")}
          </>
        : <ellipse cx={640} cy={540} rx={90} ry={6} fill="#000000" opacity={0.18} />}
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
      {!empty && Array.from({length: 6}, (_, i) => {
        const tw = Math.max(0, Math.sin(t * 2.2 + i * 1.7));
        const x = [120, 300, 980, 1150, 560, 720][i], y = [190, 430, 310, 190, 500, 520][i];
        return <path key={i} d={`M${x} ${y - 10 * tw} L${x + 3} ${y} L${x} ${y + 10 * tw} L${x - 3} ${y} Z M${x - 10 * tw} ${y}
          L${x} ${y - 3} L${x + 10 * tw} ${y} L${x} ${y + 3} Z`} fill="#ffffff" opacity={0.9 * tw} />;
      })}
    </>} onFloor={!empty ? <>
      {[[330, 600, 120], [960, 604, 140], [1210, 700, 160]].map(([x, y, w], i) => (
        <g key={`h${i}`}>
          <path d={`M${x - w / 2} ${y} Q${x} ${y - w * 0.5} ${x + w / 2} ${y} Z`} fill={gold} />
          {[0, 1, 2].map((k) => <ellipse key={k} cx={x - w / 3 + k * w / 3} cy={y + 4} rx={10} ry={4} fill={gold}
            stroke={mix(gold, "#000000", 0.3)} strokeWidth={1} />)}
        </g>
      ))}
      {[[150, 640], [1130, 650]].map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 60} y={y - 60} width={120} height={64} rx={6} fill={mix(s.trim, p.clay, 0.3)} />
          <path d={`M${x - 60} ${y - 60} Q${x} ${y - 100} ${x + 60} ${y - 60} Z`} fill={mix(s.trim, p.clay, 0.15)} />
          <rect x={x - 60} y={y - 40} width={120} height={8} fill={gold} />
          <rect x={x - 8} y={y - 48} width={16} height={20} fill={gold} />
        </g>
      ))}
    </> : undefined} />
  );
}

function Kitchen(props: RoomProps) {
  const {s, t, p, empty} = props;
  return (
    <Interior {...props} back={<>
      {/* The hearth: a big arched fireplace with a pot over the fire, steam rising. */}
      <Opening s={{...s, arch: s.arch === "timber" ? "square" : s.arch}} x={420} top={250} bottom={560} w={300}
        fill={mix(s.shade, "#000000", 0.3)} />
      <path d="M300 556 Q420 520 540 556 Z" fill={mix(s.shade, "#000000", 0.45)} />
      <Flame x={420} y={556} size={empty ? 0.45 : 1.1} t={t} kind={s.fire} />
      <path d="M420 250 L420 400" stroke={mix(p.ink, s.shade, 0.3)} strokeWidth={4} />
      <path d="M360 400 Q420 470 480 400 Z" fill={mix(p.ink, s.metal, 0.25)} />
      <rect x={352} y={394} width={136} height={12} rx={4} fill={mix(p.ink, s.metal, 0.35)} />
      {!empty && Array.from({length: 4}, (_, i) => {
        const life = ((t * 0.35 + i / 4) % 1);
        return <circle key={i} cx={420 + 14 * Math.sin(t + i * 2)} cy={384 - life * 150} r={10 + 16 * life}
          fill={p.bone} opacity={0.3 * (1 - life)} />;
      })}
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
    </>} onFloor={<>
      <rect x={760} y={600} width={300} height={22} rx={4} fill={mix(s.trim, p.bone, 0.15)} />
      {[780, 1030].map((x) => <rect key={x} x={x} y={620} width={16} height={60} fill={s.trim} />)}
      {!empty && <>
        <circle cx={850} cy={590} r={16} fill={p.cloth.green} /><circle cx={880} cy={592} r={13} fill={p.cloth.orange} />
        <path d="M940 600 l70 0 l-10 -16 l-50 0 Z" fill={p.honey} />
        {[60, 140, 1200].map((x, i) => (
          <path key={x} d={`M${x - 40} 700 Q${x - 46} 640 ${x - 20} 620 L${x + 20} 620 Q${x + 46} 640 ${x + 40} 700 Z`}
            fill={mix(p.stone, p.clay, 0.3 + i * 0.1)} />
        ))}
      </>}
    </>} />
  );
}

function Bedchamber(props: RoomProps) {
  const {s, t, p, time} = props;
  return (
    <Interior {...props} back={<>
      <Opening s={s} x={300} top={110} bottom={400} w={210} fill="url(#room-sky)" />
      {time === "night" && <><circle cx={340} cy={190} r={28} fill="#e8e4d0" /><circle cx={352} cy={182} r={24}
        fill={p.sky.night[0]} /></>}
      {/* Curtains drawn back from the window, moving in the night air. */}
      {[-1, 1].map((side) => (
        <path key={side} fill={s.cloth} opacity={0.9} d={`M${300 + side * 140} 90 L${300 + side * 80} 90
          Q${300 + side * (95 + 6 * Math.sin(t))} 260 ${300 + side * 120} 420 L${300 + side * 150} 420 Z`} />
      ))}
      {/* The bed with its canopy. */}
      <rect x={720} y={150} width={14} height={410} fill={s.trim} />
      <rect x={1150} y={150} width={14} height={410} fill={s.trim} />
      <path d="M700 140 L1184 140 L1184 176 Q942 220 700 176 Z" fill={s.cloth} />
      <path d={`M724 176 Q760 360 740 520 L760 520 Q786 360 750 180 Z`} fill={mix(s.cloth, p.bone, 0.3)} opacity={0.8} />
      <rect x={740} y={330} width={60} height={230} rx={8} fill={s.trim} />
      <rect x={760} y={420} width={410} height={90} rx={10} fill={mix(p.bone, s.cloth, 0.12)} />
      <rect x={780} y={400} width={110} height={40} rx={18} fill={p.bone} />
      <path d="M900 420 L1170 420 L1170 510 L900 510 Z" fill={mix(s.cloth, p.bone, 0.45)} />
      <rect x={760} y={508} width={410} height={52} fill={s.trim} />
      <Lamp x={560} y={330} s={s} t={t} />
    </>} onFloor={<ellipse cx={640} cy={680} rx={360} ry={50} fill={s.cloth} opacity={0.7} />} />
  );
}

function Shrine(props: RoomProps) {
  const {s, t, p} = props;
  return (
    <Interior {...props} back={<>
      <Opening s={s} x={640} top={130} bottom={470} w={280} fill={mix(s.shade, s.cloth, 0.25)} />
      <path d={arch(s.arch, 640, 160, 470, 230)} fill={mix(s.shade, "#000000", 0.55)} />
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
      {Array.from({length: 7}, (_, k) => (
        <path key={k} d={`M${562 + k * 26} 440 Q${575 + k * 26} 404 ${588 + k * 26} 440 Z`}
          fill={k % 2 ? p.cloth.pink : mix(p.cloth.pink, p.bone, 0.4)} />
      ))}
      {/* Steps with lamps burning on them, and garlands. */}
      <rect x={440} y={470} width={400} height={40} fill={s.trim} />
      <rect x={400} y={510} width={480} height={50} fill={mix(s.trim, p.bone, 0.2)} />
      {[460, 540, 620, 700, 780].map((x, i) => (
        <g key={x}>
          <path d={`M${x - 12} 470 Q${x + 4} 482 ${x + 20} 470 Z`} fill={s.metal} />
          <Flame x={x + 4} y={468} size={0.22} t={t + i} kind={s.fire} />
        </g>
      ))}
      <path d={`M490 130 Q640 ${190 + 3 * Math.sin(t * 1.5)} 790 130`} stroke={p.cloth.saffron} strokeWidth={10}
        strokeDasharray="10 4" fill="none" />
      {/* Incense smoke curling up on both sides. */}
      {[300, 980].map((x, i) => (
        <g key={x}>
          <rect x={x - 6} y={480} width={12} height={80} fill={s.metal} />
          {Array.from({length: 5}, (_, k) => {
            const life = (t * 0.25 + k / 5 + i * 0.1) % 1;
            return <circle key={k} cx={x + 18 * Math.sin(t * 1.3 + k * 1.4)} cy={470 - life * 280} r={6 + 18 * life}
              fill={p.bone} opacity={0.28 * (1 - life)} />;
          })}
        </g>
      ))}
      {[180, 1100].map((x, i) => (
        <g key={x} transform={`rotate(${4 * Math.sin(t * 1.1 + i)} ${x} 26)`}>
          <path d={`M${x} 26 L${x} 150`} stroke={s.metal} strokeWidth={2} />
          <path d={`M${x - 20} 190 Q${x - 20} 150 ${x} 148 Q${x + 20} 150 ${x + 20} 190 Z`} fill={s.metal} />
        </g>
      ))}
    </>} />
  );
}

function Garden(props: RoomProps) {
  const {s, t, p} = props;
  const indian = s.arch === "cusped";
  return (
    <Outdoor {...props} ground={mix(p.jade, p.honey, 0.25)}
      far={<>{[[-100, 330], [250, 300], [900, 310], [1250, 340]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={170} fill={mix(p.jade, p.mist, 0.45)} />))}</>}
      back={<>
        {/* The garden wall in the building's style, with a gateway through it. */}
        <rect x={-400} y={390} width={2080} height={190} fill={s.wall} />
        <rect x={-400} y={374} width={2080} height={20} fill={s.trim} />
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
      </>}>
      {/* A pool in front: lotuses for an Indian garden, a fountain basin elsewhere. */}
      <ellipse cx={640} cy={690} rx={260} ry={40} fill={s.trim} />
      <ellipse cx={640} cy={688} rx={240} ry={32} fill={mix(p.deep, p.jade, 0.4)} />
      {Array.from({length: 5}, (_, k) => {
        const x = 460 + k * 90 + 6 * Math.sin(t * 0.7 + k);
        return indian
          ? <g key={k}><ellipse cx={x} cy={690} rx={22} ry={6} fill={p.jade} />
              <path d={`M${x - 10} 688 Q${x} 664 ${x + 10} 688 Z`} fill={p.cloth.pink} /></g>
          : <path key={k} d={`M${x - 30} ${690 + 2 * Math.sin(t * 2 + k)} q15 -4 30 0 t30 0`} stroke={p.bone}
              strokeWidth={2} fill="none" opacity={0.6} />;
      })}
      {props.children}
    </Outdoor>
  );
}

function Gate(props: RoomProps) {
  const {s, t, p} = props;
  return (
    <Outdoor {...props} ground={mix(p.stone, p.clay, 0.25)}
      back={<>
        {/* City walls with towers either side of a great gate, open on the road beyond. */}
        <rect x={-400} y={250} width={2080} height={330} fill={s.wall} />
        {Array.from({length: 26}, (_, i) => <rect key={i} x={-400 + i * 80} y={226} width={46} height={30} fill={s.wall} />)}
        {[330, 950].map((x) => (
          <g key={x}>
            <rect x={x - 90} y={120} width={180} height={460} fill={mix(s.wall, s.shade, 0.35)} />
            {Array.from({length: 4}, (_, i) => <rect key={i} x={x - 90 + i * 50} y={96} width={30} height={30}
              fill={mix(s.wall, s.shade, 0.35)} />)}
            <path d={arch(s.arch === "timber" ? "square" : s.arch, x, 190, 260, 40)} fill={mix(s.shade, "#000000", 0.4)} />
          </g>
        ))}
        <path d={arch(s.arch === "timber" ? "square" : s.arch, 640, 216, 580, 290)} fill={s.trim} />
        <path d={arch(s.arch === "timber" ? "square" : s.arch, 640, 240, 580, 250)} fill="url(#room-out-sky)" />
        <path d="M515 580 L765 580 L700 470 L580 470 Z" fill={mix(p.stone, p.honey, 0.3)} />
        <path d="M515 470 Q640 430 765 470 L765 480 L515 480 Z" fill={mix(p.jade, p.mist, 0.4)} />
        {[-1, 1].map((side) => (
          <path key={side} d={`M${640 + side * 125} 250 L${640 + side * 190} 270 L${640 + side * 190} 580 L${640 + side * 125} 580 Z`}
            fill={mix(s.trim, "#000000", 0.3)} />
        ))}
        <Banner x={330} top={130} len={150} colour={s.cloth} trim={s.metal} t={t} />
        <Banner x={950} top={130} len={150} colour={s.cloth} trim={s.metal} t={t} i={3} />
      </>}>
      <path d="M520 574 L760 574 L1000 760 L280 760 Z" fill={mix(p.stone, p.honey, 0.35)} />
      {props.children}
    </Outdoor>
  );
}

export const ROOMS: Record<string, {description: string; outdoor?: boolean; Draw: (props: RoomProps) => React.ReactElement}> = {
  throne: {description: "throne room: a dais and great seat, pillars and banners (a ruler giving orders, an audience)", Draw: Throne},
  "feast-hall": {description: "feast hall: a long table laid with food, or bare when the food is gone", Draw: FeastHall},
  treasury: {description: "treasury or storehouse: a vault door open on heaped gold, shelves of coins and gems, or bare and dusty when empty", Draw: Treasury},
  kitchen: {description: "kitchen: a hearth with a steaming pot, hanging pans, jars, sacks of grain", Draw: Kitchen},
  bedchamber: {description: "bedchamber: a canopied bed and a window on the sky (sleep, dreams, secrets at night)", Draw: Bedchamber},
  shrine: {description: "shrine: a god's image in a niche, lamps on the steps, incense (prayer, vows, offerings)", Draw: Shrine},
  garden: {description: "garden: flowering trees, a walled garden with a pool (walks, meetings, rest)", outdoor: true, Draw: Garden},
  gate: {description: "city gate: walls and towers around a great open gate (arrivals, departures, sieges)", outdoor: true, Draw: Gate},
};

export const ROOM_IDS = Object.keys(ROOMS);

/** A place drawn as one of its rooms, in the place's style. */
export function RoomView({room, place, empty, ...props}: SettingProps & {room: string; place: string; empty?: boolean}) {
  const r = ROOMS[room];
  return <r.Draw {...props} s={styleFor(place, props.p)} empty={empty} />;
}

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
