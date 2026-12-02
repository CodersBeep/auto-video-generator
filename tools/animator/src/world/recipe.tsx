import React from "react";
import {random} from "remotion";
import {z} from "zod";
import {Clouds, Ground, Layer, Ridge, Sky, Tree, type SettingProps} from "./kit";
import {mix, type Palette} from "./palette";
import {type Arch, Banner, Flame, Lamp, type Style, arch} from "./rooms";

/**
 * Places built from parts (ANIMATION_ENGINE_PLAN Phase 10): a recipe names a structure, its material, scale and light,
 * and the decor that makes it someone's. Ravana's court, Hades' hall and a frost giant's lodge are three recipes, not
 * three hand-drawn components, and the two sides of a story get two different places for the cost of one line of
 * JSON. Every part takes the palette, the time of day and the parallax depth like the hand-drawn settings do.
 */

export const MATERIALS = ["timber", "stone", "marble", "gold", "ice", "sandstone", "clay", "dark"] as const;
export const LIGHTS = ["warm", "cold", "eerie", "divine"] as const;
export const DECOR = ["antlers", "skull", "icicles", "shields", "banners", "lamps", "garlands", "torches", "tapestry",
  "weapons", "jali", "statues", "chains", "bones", "dragon-posts", "smoke-hole"] as const;
export const FEATURES = ["river", "sea", "mountains", "hills", "trees", "pines", "palms", "ruins", "lake"] as const;

export const Recipe = z.object({
  structure: z.enum(["hall", "palace", "land", "cave", "courtyard", "temple"]),
  material: z.enum(MATERIALS).default("stone"),
  /** giant: blocks, doors and pillars built for someone twice a person's height. */
  scale: z.enum(["normal", "giant"]).default("normal"),
  light: z.enum(LIGHTS).default("warm"),
  /** Shape of doors and arches; by default the material's own (timber frames, cusped sandstone, round marble). */
  arch: z.enum(["cusped", "round", "pointed", "square", "timber", "rough"]).optional(),
  decor: z.array(z.enum(DECOR)).max(6).default([]),
  fire: z.enum(["hearth", "pit", "none"]).default("none"),
  /** What is seen through the door or arches. */
  view: z.enum(["sky", "snow", "night", "garden", "sea"]).default("sky"),
  /** Open land and cave floors; features describe their background. */
  terrain: z.enum(["grass", "sand", "snow", "rock", "marsh"]).default("grass"),
  features: z.array(z.enum(FEATURES)).max(4).default([]),
});
export type RecipeSpec = z.infer<typeof Recipe>;

export const RECIPE_OPTIONS = {
  structure: Recipe.shape.structure.options, material: MATERIALS, light: LIGHTS, decor: DECOR, features: FEATURES,
  scale: Recipe.shape.scale.removeDefault().options, arch: Recipe.shape.arch.unwrap().options,
  fire: Recipe.shape.fire.removeDefault().options, view: Recipe.shape.view.removeDefault().options,
  terrain: Recipe.shape.terrain.removeDefault().options,
};

const DEFAULT_ARCH: Record<string, Arch> = {timber: "timber", stone: "round", marble: "round", gold: "round",
  ice: "rough", sandstone: "cusped", clay: "square", dark: "pointed"};

/** The colours a material paints a structure in: the same Style the rooms use, so rooms and recipes match. */
export function materialStyle(r: RecipeSpec, p: Palette): Style {
  const fire = r.light === "divine" ? "warm" : r.light;
  const base = (wall: string, trim: string, floor: string, cloth: string, metal: string): Style => ({
    wall, shade: mix(wall, p.shadow, 0.28), trim, floor, floorLines: mix(floor, p.shadow, 0.4), cloth, metal,
    arch: r.arch ?? DEFAULT_ARCH[r.material], fire,
  });
  switch (r.material) {
    case "timber": return base(mix(p.clay, p.shadow, 0.5), mix(mix(p.clay, p.shadow, 0.5), p.honey, 0.35),
      mix(mix(p.clay, p.shadow, 0.5), p.stone, 0.35), p.cloth.blue, p.cloth.gold);
    case "marble": return base(mix(p.bone, "#ffffff", 0.4), mix(p.cloth.gold, p.bone, 0.35), mix(p.bone, p.mist, 0.3),
      p.cloth.blue, p.cloth.gold);
    case "gold": return base(mix(p.cloth.gold, p.bone, 0.35), mix(p.cloth.gold, p.clay, 0.3), mix(p.cloth.gold, p.stone, 0.55),
      p.cloth.red, p.cloth.gold);
    case "ice": return base("#8fb9cc", "#d9ecf5", mix("#8fb9cc", "#d9ecf5", 0.4), mix(p.cloth.steel, p.night, 0.3),
      mix(p.bone, "#c9d4da", 0.4));
    case "sandstone": return base(mix(p.cloth.saffron, p.bone, 0.62), mix(p.cloth.saffron, p.clay, 0.45),
      mix(p.bone, p.clay, 0.25), p.cloth.red, p.cloth.gold);
    case "clay": return base(mix(p.clay, p.bone, 0.55), mix(p.cloth.brown, p.clay, 0.4), mix(p.cloth.brown, p.stone, 0.5),
      p.cloth.jade, p.cloth.bronze);
    case "dark": return base(mix(p.night, p.deep, 0.35), mix(p.deep, p.jade, 0.25), mix(p.night, p.stone, 0.2),
      p.cloth.plum, mix(p.jade, p.bone, 0.3));
    default: return base(r.scale === "giant" ? "#56636f" : mix(p.stone, p.shadow, 0.25), mix(p.stone, p.bone, 0.2),
      mix(p.stone, p.shadow, 0.15), p.cloth.red, p.cloth.bronze);
  }
}

/** The wall's surface: planks and rafters, stone courses, marble veins, ice blocks. */
function Surface({r, s, p, top, bottom}: {r: RecipeSpec; s: Style; p: Palette; top: number; bottom: number}) {
  const big = r.scale === "giant" ? 1.6 : 1;
  switch (r.material) {
    case "timber":
      return <>
        {Array.from({length: 24}, (_, i) => <rect key={i} x={-400 + i * 92} y={top} width={6} height={bottom - top}
          fill={mix(s.shade, p.night, 0.3)} opacity={0.6} />)}
        {Array.from({length: 9}, (_, i) => <path key={`r${i}`} d={`M${-300 + i * 240} ${top} L${-180 + i * 240} ${top - 220}`}
          stroke={s.trim} strokeWidth={14} />)}
        <rect x={-400} y={top - 10} width={2080} height={18} fill={s.trim} />
      </>;
    case "marble":
      return <>{Array.from({length: 8}, (_, i) => <path key={i} d={`M${-300 + i * 260} ${top} q40 120 -20 240 t30 260`}
        stroke={mix(s.wall, p.stone, 0.5)} strokeWidth={2} fill="none" opacity={0.5} />)}</>;
    case "ice":
      return <>{Array.from({length: 4}, (_, row) => Array.from({length: 9}, (_, i) => (
        <rect key={`${row}-${i}`} x={-420 + i * 260 * big + (row % 2) * 130} y={top + row * 160 * big} width={252 * big - 8}
          height={152 * big} rx={10} fill={mix(s.wall, "#ffffff", 0.08 + 0.22 * random(`ice${row}${i}`))} opacity={0.9} />
      )))}</>;
    case "gold": case "sandstone": case "clay":
      return <>{Array.from({length: 7}, (_, i) => <rect key={i} x={-400} y={top + i * 80 * big} width={2080} height={4}
        fill={s.shade} opacity={0.35} />)}</>;
    default:
      return <>{Array.from({length: 5}, (_, row) => Array.from({length: Math.ceil(10 / big)}, (_, i) => (
        <rect key={`${row}-${i}`} x={-420 + i * 260 * big + (row % 2) * 130 * big} y={top + row * 160 * big}
          width={252 * big} height={152 * big} rx={6} fill={mix(s.wall, s.shade, 0.1 + 0.3 * random(`st${row}${i}`))} />
      )))}</>;
  }
}

/** A pillar in the material's manner: carved timber post, square stone pier, fluted marble column, ice pillar. */
function Pillar({x, top, bottom, w, r, s, p}: {x: number; top: number; bottom: number; w: number; r: RecipeSpec; s: Style;
  p: Palette}) {
  const shade = mix(s.trim, p.shadow, 0.35);
  if (r.material === "timber") {
    return <g>
      <rect x={x - w / 2} y={top} width={w} height={bottom - top} fill={s.trim} />
      <rect x={x + w * 0.1} y={top} width={w * 0.4} height={bottom - top} fill={s.shade} />
      {[0.25, 0.45, 0.65].map((f) => <path key={f} d={`M${x - w / 2} ${top + (bottom - top) * f} l${w} ${w / 2}
        M${x - w / 2} ${top + (bottom - top) * f + w / 2} l${w} ${-w / 2}`} stroke={s.shade} strokeWidth={3} />)}
      {r.decor.includes("dragon-posts") && <path fill={s.trim} d={`M${x - w / 2} ${top + 4} C${x - w / 2 + 4} ${top - 40}
        ${x + w / 4} ${top - 56} ${x + w} ${top - 46} L${x + w * 1.4} ${top - 34} L${x + w * 0.8} ${top - 28} C${x + w / 2} ${top - 28}
        ${x + w / 4} ${top - 16} ${x + w / 2} ${top + 4} Z`} />}
    </g>;
  }
  const fluted = r.material === "marble" || r.material === "gold";
  return <g>
    <rect x={x - w / 2 - 10} y={top - 18} width={w + 20} height={20} fill={s.trim} />
    <rect x={x - w / 2} y={top} width={w} height={bottom - top} fill={r.material === "ice" ? mix(s.wall, "#ffffff", 0.35) : s.trim}
      opacity={r.material === "ice" ? 0.85 : 1} />
    <rect x={x + w * 0.15} y={top} width={w * 0.35} height={bottom - top} fill={shade} opacity={0.5} />
    {fluted && [-0.25, 0, 0.25].map((f) => <rect key={f} x={x + f * w - 2} y={top + 6} width={4} height={bottom - top - 12}
      fill={shade} opacity={0.35} />)}
    <rect x={x - w / 2 - 10} y={bottom - 16} width={w + 20} height={16} fill={s.trim} />
  </g>;
}

/** What shows through an opening: sky, a snowy night, a garden, the sea. */
function View({r, p, time, t, x, top, bottom, w}: {r: RecipeSpec; p: Palette; time: string; t: number; x: number;
  top: number; bottom: number; w: number}) {
  const [sky, horizon] = p.sky[r.view === "night" || r.view === "snow" ? "night" : time] ?? p.sky.day;
  const left = x - w / 2;
  return <g>
    <rect x={left} y={top - w} width={w} height={bottom - top + w} fill={mix(sky, horizon, 0.4)} />
    {r.view === "garden" && <>
      <rect x={left} y={bottom - 90} width={w} height={90} fill={mix(p.jade, p.deep, 0.2)} />
      {[0.2, 0.55, 0.85].map((f) => <circle key={f} cx={left + w * f} cy={bottom - 110} r={w * 0.18} fill={mix(p.jade, p.deep, 0.35)} />)}
    </>}
    {r.view === "sea" && <rect x={left} y={bottom - 120} width={w} height={120} fill={mix(p.deep, p.jade, 0.4)} />}
    {r.view === "sky" && <rect x={left} y={bottom - 60} width={w} height={60} fill={mix(horizon, p.mist, 0.5)} />}
    {r.view === "snow" && Array.from({length: 12}, (_, i) => {
      const fall = (t * (22 + (i % 4) * 6) + i * 53) % (bottom - top);
      return <circle key={i} cx={left + 10 + ((i * 71) % Math.max(20, w - 20)) + 8 * Math.sin(t + i)} cy={top + fall} r={2.5}
        fill="#d9ecf5" opacity={0.8} />;
    })}
  </g>;
}

/** Wall decor at a spot: hunting trophies for giants, shields for warriors, lamps and garlands for a temple court. */
function Decor({kind, x, y, size, s, p, t, i}: {kind: string; x: number; y: number; size: number; s: Style; p: Palette;
  t: number; i: number}) {
  const bone = mix(p.bone, "#c9d4da", 0.4);
  switch (kind) {
    case "antlers": {
      const side = (k: number) => <path d={`M0 0 C${k * 30} -20 ${k * 60} -50 ${k * 70} -100 M${k * 30} -22 l${k * 26} -26
        M${k * 52} -52 l${k * 30} -12 M${k * 62} -78 l${k * 24} -24`} stroke={bone} strokeWidth={8} strokeLinecap="round" fill="none" />;
      return <g transform={`translate(${x} ${y}) scale(${size})`}>{side(-1)}{side(1)}<path d="M-20 -6 Q0 30 20 -6 Q0 6 -20 -6 Z" fill={bone} /></g>;
    }
    case "skull": case "bones":
      return <g transform={`translate(${x} ${y + 60}) scale(${size})`}>
        <ellipse rx={40} ry={34} fill={bone} />
        <circle cx={-14} cy={-4} r={9} fill={s.shade} /><circle cx={14} cy={-4} r={9} fill={s.shade} />
        <rect x={-16} y={18} width={32} height={14} rx={3} fill={bone} />
        {kind === "bones" && <path d="M-70 50 L70 20 M-70 20 L70 50" stroke={bone} strokeWidth={10} strokeLinecap="round" />}
      </g>;
    case "shields": {
      const c = [p.cloth.red, p.cloth.blue, p.cloth.gold, p.cloth.green][i % 4];
      return <g transform={`translate(${x} ${y}) scale(${size})`}>
        <circle r={44} fill={c} />
        {[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 -44 L0 44" stroke={mix(c, p.shadow, 0.35)} strokeWidth={4} />)}
        <circle r={12} fill={p.cloth.steel} />
      </g>;
    }
    case "banners": return <Banner x={x} top={y - 140} len={220 * size} colour={s.cloth} trim={s.metal} t={t} i={i} />;
    case "tapestry":
      return <g transform={`translate(${x} ${y - 120}) scale(${size})`}>
        <rect x={-70} y={0} width={140} height={220} fill={s.cloth} />
        <rect x={-58} y={12} width={116} height={196} fill="none" stroke={s.metal} strokeWidth={4} />
        <path d="M-40 160 L0 60 L40 160 Z" fill={s.metal} opacity={0.6} />
      </g>;
    case "weapons":
      return <g transform={`translate(${x} ${y}) scale(${size})`} stroke={p.cloth.steel} strokeWidth={7} strokeLinecap="round">
        <path d="M-50 70 L50 -70 M50 70 L-50 -70" /><path d="M-62 -58 l24 -8 M62 -58 l-24 -8" stroke={s.metal} />
      </g>;
    case "torches":
      return <g>
        <rect x={x - 5} y={y - 10} width={10} height={60} fill={s.trim} />
        <Flame x={x} y={y - 8} size={0.45 * size} t={t} kind={s.fire} />
      </g>;
    case "lamps": return <Lamp x={x} y={y - 40} s={s} t={t} i={i} />;
    case "garlands":
      return <path d={`M${x - 120} ${y - 120} Q${x} ${y - 40} ${x + 120} ${y - 120}`} stroke={p.cloth.saffron} strokeWidth={10}
        strokeDasharray="10 6" fill="none" />;
    case "jali":
      return <g transform={`translate(${x} ${y - 60})`}>
        <path d={arch("cusped", 0, -80, 120, 150)} fill={s.shade} />
        {Array.from({length: 5}, (_, k) => <path key={k} d={`M-60 ${-40 + k * 34} L60 ${-40 + k * 34}`} stroke={s.trim} strokeWidth={3} />)}
        {Array.from({length: 4}, (_, k) => <path key={`v${k}`} d={`M${-45 + k * 30} -60 L${-45 + k * 30} 120`} stroke={s.trim} strokeWidth={3} />)}
      </g>;
    case "statues":
      return <g transform={`translate(${x} ${y + 120}) scale(${size})`} fill={mix(s.wall, "#ffffff", 0.25)}>
        <rect x={-40} y={-30} width={80} height={30} />
        <circle cx={0} cy={-170} r={20} /><path d="M-28 -150 L28 -150 L34 -30 L-34 -30 Z" />
      </g>;
    case "chains":
      return <g stroke={p.cloth.steel} strokeWidth={5} fill="none">
        {Array.from({length: 7}, (_, k) => <ellipse key={k} cx={x + Math.sin(t + k) * 2} cy={y - 140 + k * 26} rx={8} ry={14} />)}
      </g>;
    default: return null;
  }
}

/** Icicles along a lintel, swaying a little. */
const Icicles = ({y, t}: {y: number; t: number}) => <>{Array.from({length: 30}, (_, i) => {
  const len = 24 + 40 * random(`kit-ice${i}`);
  return <path key={i} d={`M${-380 + i * 70} ${y} l12 0 l-6 ${len} Z`} fill="#d9ecf5" opacity={0.85}
    transform={`rotate(${Math.sin(t * 1.3 + i) * 1.5} ${-374 + i * 70} ${y})`} />;
})}</>;

/** Light: cold and eerie places are washed blue or green; divine ones have gold light falling from above. */
function Mood({r, p}: {r: RecipeSpec; p: Palette}) {
  if (r.light === "cold") return <rect x={-400} y={-300} width={2080} height={1300} fill="#7fb3d6" opacity={0.1} />;
  if (r.light === "eerie") return <rect x={-400} y={-300} width={2080} height={1300} fill={p.jade} opacity={0.12} />;
  if (r.light === "divine") return <>
    <path d="M440 -300 L840 -300 L1040 620 L240 620 Z" fill={p.honey} opacity={0.14} />
    <path d="M560 -300 L720 -300 L820 620 L460 620 Z" fill="#fff6d8" opacity={0.12} />
  </>;
  return null;
}

/** Where each decor item hangs on the back wall: in the two bays between the posts, then one above the door (not in a
 * giant hall, whose door is too tall). A sixth item would crowd the bays, so it is left out. */
const WALL_SPOTS = [[260], [1020], [175, 1105], [345, 935], [640]];

function Hall({r, p, time, t, cam, children}: SettingProps & {r: RecipeSpec}) {
  const s = materialStyle(r, p);
  const giant = r.scale === "giant";
  const top = r.material === "timber" ? 150 : 0;
  const door = giant ? {w: 300, top: 120} : {w: 170, top: 330};
  const posts = giant ? [80, 1200] : [120, 400, 880, 1160];
  return <>
    <Layer cam={cam} depth={0.5}>
      <rect x={-400} y={-300} width={2080} height={1100} fill={r.material === "timber" ? mix(s.wall, p.night, 0.3) : s.wall} />
      <Surface r={r} s={s} p={p} top={top} bottom={580} />
      {r.decor.includes("smoke-hole") && <path d="M560 -60 L720 -60 L820 600 L460 600 Z" fill={p.honey} opacity={0.15} />}
      <path d={arch(s.arch, 640, door.top - 26, 580, door.w + 52)} fill={s.trim} />
      <path d={arch(s.arch, 640, door.top, 580, door.w)} fill={mix(s.shade, "#000000", 0.4)} />
      <clipPath id="kit-door"><path d={arch(s.arch, 640, door.top + 14, 580, door.w - 28)} /></clipPath>
      <g clipPath="url(#kit-door)"><View r={r} p={p} time={time} t={t} x={640} top={door.top} bottom={580} w={door.w} /></g>
      {r.decor.filter((d) => d !== "smoke-hole" && d !== "dragon-posts" && d !== "icicles").map((kind, k) =>
        (WALL_SPOTS[k] ?? []).filter(() => k < 4 || !giant).map((x, j) => <Decor key={`${kind}${j}`} kind={kind} x={x}
          y={k === 4 ? 200 : giant ? 260 : 290}
          size={giant ? 1.5 : 1} s={s} p={p} t={t} i={k * 2 + j} />))}
      {posts.map((x) => <Pillar key={x} x={x} top={top + 20} bottom={580} w={giant ? 110 : 46} r={r} s={s} p={p} />)}
      {r.decor.includes("icicles") && <Icicles y={top + 4} t={t} />}
      <rect x={-400} y={560} width={2080} height={14} fill={mix(s.shade, p.shadow, 0.4)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={-400} y={574} width={2080} height={700} fill={s.floor} />
      {Array.from({length: giant ? 12 : 18}, (_, i) => <path key={i} stroke={s.floorLines} strokeWidth={giant ? 3 : 2} opacity={0.35}
        d={giant ? `M${-400 + i * 180} 576 L${-640 + i * 220} 820` : `M${-300 + i * 110} 576 L${-560 + i * 150} 760`} />)}
      {r.material === "ice" && Array.from({length: 10}, (_, i) => <ellipse key={`f${i}`} cx={-200 + i * 190} cy={640 + (i % 3) * 40}
        rx={70} ry={10} fill="#d9ecf5" opacity={0.18} />)}
      {r.fire === "hearth" && <>
        <rect x={360} y={640} width={560} height={30} rx={10} fill={mix(p.stone, p.shadow, 0.35)} />
        <Flame x={520} y={652} size={0.9} t={t} kind={s.fire} /><Flame x={760} y={652} size={1} t={t} kind={s.fire} />
      </>}
      {r.fire === "pit" && <>
        <ellipse cx={330} cy={660} rx={120} ry={22} fill={mix(s.shade, "#000000", 0.3)} />
        <Flame x={300} y={660} size={1.1} t={t} kind={s.fire} /><Flame x={370} y={662} size={0.8} t={t} kind={s.fire} />
      </>}
      {children}
      <Mood r={r} p={p} />
    </Layer>
  </>;
}

function Palace({r, p, time, t, cam, children}: SettingProps & {r: RecipeSpec}) {
  const s = materialStyle(r, p);
  const giant = r.scale === "giant";
  const w = giant ? 230 : 150, gap = giant ? 330 : 230;
  const xs = Array.from({length: giant ? 5 : 7}, (_, i) => 640 + (i - (giant ? 2 : 3)) * gap);
  const top = giant ? 110 : 220;
  return <>
    <Layer cam={cam} depth={0.5}>
      <rect x={-400} y={-300} width={2080} height={1100} fill={s.wall} />
      <Surface r={r} s={s} p={p} top={-40} bottom={580} />
      <rect x={-400} y={top - 90} width={2080} height={26} fill={s.trim} />
      {xs.map((x, i) => <g key={x}>
        <path d={arch(s.arch, x, top - 18, 580, w + 36)} fill={s.trim} />
        <clipPath id={`kit-arch${i}`}><path d={arch(s.arch, x, top, 580, w)} /></clipPath>
        <g clipPath={`url(#kit-arch${i})`}><View r={r} p={p} time={time} t={t} x={x} top={top} bottom={580} w={w} /></g>
        {r.decor.includes("jali") && i % 2 === 1 && <path d={arch(s.arch, x, top, 580, w)} fill={s.shade} opacity={0.55} />}
      </g>)}
      {r.decor.includes("lamps") && xs.slice(0, -1).map((x, i) => <Lamp key={x} x={x + gap / 2} y={top + 120} s={s} t={t} i={i} />)}
      {r.decor.includes("banners") && [xs[1], xs[xs.length - 2]].map((x, i) =>
        <Banner key={x} x={x + gap / 2} top={top - 60} len={240} colour={s.cloth} trim={s.metal} t={t} i={i} />)}
      {r.decor.includes("garlands") && xs.slice(0, -1).map((x) => <path key={x} d={`M${x} ${top - 70} Q${x + gap / 2} ${top - 10} ${x + gap} ${top - 70}`}
        stroke={p.cloth.saffron} strokeWidth={10} strokeDasharray="10 6" fill="none" />)}
      {r.decor.includes("statues") && [xs[0] - gap / 2, xs[xs.length - 1] + gap / 2].map((x, i) =>
        <Decor key={x} kind="statues" x={x} y={420} size={1} s={s} p={p} t={t} i={i} />)}
      {r.decor.includes("icicles") && <Icicles y={top - 64} t={t} />}
      <rect x={-400} y={560} width={2080} height={14} fill={mix(s.shade, p.shadow, 0.4)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <rect x={-400} y={574} width={2080} height={700} fill={s.floor} />
      {Array.from({length: 18}, (_, i) => <path key={i} stroke={s.floorLines} strokeWidth={2} opacity={0.3}
        d={`M${-300 + i * 110} 576 L${-560 + i * 150} 760`} />)}
      {/* A runner down the middle of the floor, toward whoever holds court here. */}
      <path d="M520 574 L760 574 L900 720 L380 720 Z" fill={s.cloth} opacity={0.85} />
      <path d="M545 574 L735 574 L860 720 L420 720 Z" fill="none" stroke={s.metal} strokeWidth={4} opacity={0.7} />
      {r.fire !== "none" && [200, 1080].map((x) => <g key={x}>
        <rect x={x - 26} y={560} width={52} height={60} fill={s.metal} />
        <Flame x={x} y={562} size={0.7} t={t} kind={s.fire} />
      </g>)}
      {children}
      <Mood r={r} p={p} />
    </Layer>
  </>;
}

const TERRAIN: Record<string, (p: Palette) => string> = {
  grass: (p) => mix(p.jade, p.cloth.olive, 0.25), sand: (p) => mix(p.stone, p.honey, 0.35),
  snow: () => "#e6eef2", rock: (p) => mix(p.stone, p.shadow, 0.35), marsh: (p) => mix(p.jade, p.shadow, 0.4),
};

type RecipeSettingProps = SettingProps & {r: RecipeSpec};

function Cave({r, p, time, t, cam, children}: RecipeSettingProps) {
  const s = materialStyle(r, p);
  const tint = r.material === "ice" ? "#739aaa" : s.wall;
  const rock = mix(tint, p.night, 0.35);
  const shadow = mix(tint, p.night, 0.63);
  const horizon = mix(r.light === "warm" ? p.honey : p.mist, rock, time === "night" ? 0.74 : 0.5);
  const tall = r.scale === "giant";
  const archHeight = tall ? -54 : 94;
  return <>
    <Layer cam={cam} depth={0.1}>
      <rect x={-400} y={-300} width={2080} height={1100} fill={horizon} />
      <Ridge seed="kit-cave-far" base={535} height={280} colour={mix(horizon, shadow, 0.42)} peaks={5} sharp />
    </Layer>
    <Layer cam={cam} depth={0.42}>
      <path d={`M-400 -300 H1680 V610 L1390 594 1224 480 1106 321 1004 231 863 ${archHeight + 61}
        620 ${archHeight - 7} 424 ${archHeight + 52} 325 209 216 303 166 479 45 591 -400 610 Z`} fill={rock} />
      <path d={`M-400 -300 H1680 V410 L1290 236 1101 173 965 ${archHeight + 30} 837 ${archHeight + 50}
        620 ${archHeight - 7} 424 ${archHeight + 52} 325 209 216 303 166 347 -400 511 Z`} fill={shadow} />
      <path d="M-240 557 L80 512 174 425 237 476 335 548 525 495 752 553 1051 487 1153 527 1270 490 1680 550 V633 H-240 Z"
        fill={mix(shadow, rock, 0.52)} />
      {r.decor.includes("icicles") && <Icicles y={archHeight + 24} t={t} />}
      {r.decor.filter(kind => kind === "torches" || kind === "lamps" || kind === "bones" || kind === "chains").map((kind, i) =>
        <Decor key={kind} kind={kind} x={i % 2 ? 1130 : 160} y={kind === "bones" ? 459 : 323}
          size={0.84} s={s} p={p} t={t} i={i} />)}
    </Layer>
    <Layer cam={cam} depth={0.68}>
      {r.features.includes("lake") && <path d="M-400 543 Q16 562 247 545 T830 552 Q1101 518 1680 542 V578 H-400 Z"
        fill={mix(horizon, p.deep, 0.48)} />}
      {r.features.includes("river") && <path d="M-400 550 Q159 536 437 557 Q807 586 1179 545 L1680 537 V574
        Q1297 551 1012 576 Q819 602 445 576 T-400 578 Z" fill={mix(horizon, p.deep, 0.54)} />}
      {r.light === "divine" && <path d="M460 -60 H630 L862 568 H394 Z" fill={p.bone} opacity={0.23} />}
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={576} colour={mix(s.floor, rock, 0.33)} p={p} />
      <path d="M-400 608 Q151 564 415 583 T913 594 Q1240 567 1680 601" stroke={horizon} opacity={0.21} strokeWidth={16} fill="none" />
      {r.fire !== "none" && <Flame x={1080} y={611} size={0.8} t={t} kind={s.fire} />}
      {children}
      <Mood r={r} p={p} />
    </Layer>
  </>;
}

function Courtyard({r, p, time, t, cam, children}: RecipeSettingProps) {
  const s = materialStyle(r, p);
  const temple = r.structure === "temple";
  const giant = r.scale === "giant";
  const top = giant ? 205 : temple ? 277 : 340;
  const pillars = giant ? [126, 398, 882, 1154] : [160, 383, 897, 1120];
  const gate = giant ? 270 : 186;
  const roof = r.arch ?? DEFAULT_ARCH[r.material];
  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={r.view === "night" ? "night" : time} t={t} id="kit-court" sunX={1024} />
      <Clouds p={p} t={t} />
      {r.view === "snow" && <Ridge seed="kit-court-snow" base={500} height={316} colour={p.mist} peaks={6} sharp />}
      {r.view === "sea" && <rect x={-400} y={370} width={2080} height={200} fill={p.deep} />}
      {r.view === "garden" && <Ridge seed="kit-court-garden" base={535} height={212} colour={mix(p.mist, p.jade, 0.35)} peaks={6} />}
    </Layer>
    <Layer cam={cam} depth={0.48}>
      <path d="M-400 411 H420 V452 H476 V550 H-400 Z M1680 411 H860 V452 H804 V550 H1680 Z" fill={s.wall} />
      <path d="M-400 411 H420 M1680 411 H860" stroke={s.trim} strokeWidth={24} />
      <path d={`M392 ${top} H888 V568 H392 Z`} fill={s.wall} />
      {temple
        ? <g>
            <path d={roof === "cusped" || roof === "pointed"
              ? `M346 ${top + 8} H934 L886 ${top - 55} H813 L761 ${top - 105} H708 L640 ${top - 167} L574 ${top - 105}
                H523 L471 ${top - 55} H396 Z`
              : `M340 ${top + 8} L640 ${top - 150} L940 ${top + 8} Z`} fill={s.trim} stroke={s.shade} strokeWidth={6} />
            <circle cx={640} cy={top - 30} r={18} fill={s.metal} />
            <path d="M375 531 H905 L935 568 H345 Z M330 568 H950 L974 580 H306 Z" fill={s.trim} stroke={s.shade} strokeWidth={3} />
          </g>
        : <rect x={360} y={top - 12} width={560} height={25} fill={s.trim} />}
      <path d={arch(s.arch, 640, top + 28, 548, gate + 42)} fill={s.trim} />
      <path d={arch(s.arch, 640, top + 45, 548, gate)} fill={mix(s.shade, p.night, 0.73)} />
      {pillars.map(x => <Pillar key={x} x={x} top={x < 300 || x > 980 ? 408 : top + 16} bottom={550}
        w={giant ? 74 : 42} r={r} s={s} p={p} />)}
      {r.view === "garden" && [-63, 280, 1008, 1318].map((x, i) => <Tree key={x} x={x} base={540} size={0.95}
        kind={r.material === "sandstone" ? "palm" : "broad"} seed={`kit-court${i}`} p={p} t={t} />)}
      {r.decor.filter(kind => kind !== "dragon-posts" && kind !== "smoke-hole" && kind !== "icicles").map((kind, i) =>
        <Decor key={kind} kind={kind} x={[491, 783, 265, 1015, 68, 1212][i]} y={482} size={0.66} s={s} p={p} t={t} i={i} />)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={575} colour={s.floor} lines={s.floorLines} p={p} />
      {r.fire !== "none" && [195, 1085].map(x => <g key={x}>
        <ellipse cx={x} cy={622} rx={57} ry={11} fill={s.shade} />
        <Flame x={x} y={614} size={0.72} t={t} kind={s.fire} />
      </g>)}
      {children}
      <Mood r={r} p={p} />
    </Layer>
  </>;
}

function Land({r, p, time, t, cam, children}: SettingProps & {r: RecipeSpec}) {
  const ground = (TERRAIN[r.terrain] ?? TERRAIN.grass)(p);
  const has = (f: string) => r.features.includes(f as typeof FEATURES[number]);
  const snowy = r.terrain === "snow";
  return <>
    <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="kit-land" sunX={1000} /><Clouds p={p} t={t} /></Layer>
    <Layer cam={cam} depth={0.25}>
      {has("mountains") && <Ridge seed="kit-m" base={470} height={260} colour={mix(p.mist, p.deep, snowy ? 0.2 : 0.4)} peaks={6} sharp />}
      {has("hills") && <Ridge seed="kit-h" base={500} height={120} colour={mix(p.jade, p.mist, 0.5)} peaks={4} />}
      {(has("sea") || has("lake")) && <rect x={-400} y={455} width={2080} height={80} fill={mix(p.deep, p.jade, 0.45)} />}
    </Layer>
    <Layer cam={cam} depth={0.5}>
      {has("pines") && Array.from({length: 9}, (_, i) => <Tree key={i} x={-300 + i * 230 + 60 * random(`kp${i}`)} base={545}
        size={0.9 + 0.4 * random(`kps${i}`)} p={p} kind="pine" t={t} seed={`kp${i}`} />)}
      {has("trees") && Array.from({length: 6}, (_, i) => <Tree key={i} x={-260 + i * 330 + 80 * random(`kt${i}`)} base={548}
        size={0.9 + 0.3 * random(`kts${i}`)} p={p} kind="broad" t={t} seed={`kt${i}`} />)}
      {has("palms") && Array.from({length: 5}, (_, i) => <Tree key={i} x={-200 + i * 390 + 70 * random(`kpa${i}`)} base={548}
        size={1} p={p} kind="palm" t={t} seed={`kpa${i}`} />)}
      {has("ruins") && [180, 330, 980, 1120].map((x, i) => <g key={x}>
        <rect x={x - 22} y={548 - (i % 2 ? 140 : 220)} width={44} height={i % 2 ? 140 : 220} fill={mix(p.stone, p.bone, 0.3)} />
        <rect x={x - 32} y={548 - (i % 2 ? 150 : 232)} width={64} height={14} fill={mix(p.stone, p.shadow, 0.2)} />
      </g>)}
      <rect x={-400} y={540} width={2080} height={40} fill={mix(ground, p.shadow, 0.12)} />
      {has("river") && <path d="M-400 548 C100 531 400 574 800 550 S1400 533 1680 548 L1680 575
        C1300 558 900 586 500 571 S0 558 -400 573 Z" fill={mix(p.deep, p.jade, 0.5)} />}
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={575} colour={ground} p={p} />
      {r.terrain === "marsh" && Array.from({length: 24}, (_, i) => <path key={i} d={`M${-380 + i * 90} 620 q-4 -30 ${6 + Math.sin(t + i) * 4} -56`}
        stroke={mix(p.jade, p.shadow, 0.5)} strokeWidth={4} fill="none" strokeLinecap="round" />)}
      {children}
      <Mood r={r} p={p} />
    </Layer>
  </>;
}

/** Draws a recipe as a setting. */
export function RecipeView({recipe, ...props}: SettingProps & {recipe: RecipeSpec}) {
  const r = Recipe.parse(recipe);
  switch (r.structure) {
    case "land": return <Land r={r} {...props} />;
    case "palace": return <Palace r={r} {...props} />;
    case "cave": return <Cave r={r} {...props} />;
    case "courtyard": case "temple": return <Courtyard r={r} {...props} />;
    case "hall": return <Hall r={r} {...props} />;
  }
}

/** Recipes for places the library draws by hand, to compare the kit against them (plan step 1). */
export const KIT_TRIALS: Record<string, RecipeSpec> = {
  "norse-hall": Recipe.parse({structure: "hall", material: "timber", light: "warm", fire: "hearth",
    decor: ["shields", "dragon-posts", "smoke-hole"]}),
  "giant-hall": Recipe.parse({structure: "hall", material: "stone", scale: "giant", light: "cold", fire: "pit",
    view: "snow", decor: ["antlers", "skull", "icicles"]}),
  "indian-palace": Recipe.parse({structure: "palace", material: "sandstone", light: "warm", view: "garden",
    decor: ["lamps", "garlands", "jali"]}),
};
