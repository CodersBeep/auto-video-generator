import React from "react";
import {random} from "remotion";
import {type Camera, layerTransform} from "../engine/camera";
import type {RecipeSpec} from "./recipe";
import type {Palette} from "./palette";

/**
 * Ambient life: small things that keep moving whatever the story does, so no frame is ever still. Embers rise
 * from fires, snow drifts, dust motes float in halls, fireflies wander at night, birds cross outdoor skies.
 * Drawn on their own parallax layers (birds far behind, motes and snow in front), so any camera move shows depth.
 */

type Kind = "embers" | "smoke" | "snow" | "motes" | "fireflies" | "birds" | "sand" | "wisps" | "leaves";

/** What moves in each place. A place not listed here has no ambient life (plain paper, graphics). */
export const AMBIENT: Record<string, Kind[]> = {
  "ancient-courtyard": ["birds", "motes"], sea: ["birds"], "sea-from-above": ["birds"], sky: ["birds"],
  "hindu-temple": ["motes", "embers"], forest: ["motes", "fireflies", "birds", "leaves"], desert: ["sand"],
  mountains: ["snow", "birds"], village: ["birds", "motes"], city: ["birds"], battlefield: ["embers", "sand"],
  market: ["motes", "birds"], lab: ["motes"], workshop: ["motes"], home: ["motes"], classroom: ["motes"],
  palace: ["motes"], "indian-palace": ["motes"], "norse-hall": ["embers", "motes"], asgard: ["motes", "birds"],
  jotunheim: ["snow"], "giant-hall": ["snow", "motes"], lanka: ["birds"], olympus: ["motes", "birds"], svarga: ["motes"],
  cave: ["motes"], underworld: ["wisps"], ashram: ["embers", "fireflies", "birds", "leaves"],
  riverbank: ["birds", "fireflies", "motes"],
  // Story and regional places, castles and the lodge.
  "sea-cliff": ["birds"], "fjord-shore": ["birds", "snow"], stepwell: ["motes", "birds"], "mountain-forge": ["embers"],
  "cedar-grove": ["motes", "fireflies", "birds", "leaves"], "desert-oasis": ["sand", "birds"], "salt-flats": ["sand"],
  "volcanic-basin": ["embers"], "waterfall-gorge": ["birds", "motes"], "reed-marsh": ["birds", "fireflies"],
  "glacier-mouth": ["snow"], "sandstone-pass": ["sand"], "walled-harbor": ["birds"], "canal-city": ["birds"],
  "ruined-amphitheater": ["motes", "birds"], "terraced-fields": ["birds", "motes"], caravanserai: ["sand", "motes"],
  "cliff-monastery": ["birds", "snow"], "smoke-hole-lodge": ["embers", "motes"], "castle-ward": ["birds", "motes"],
  "castle-moat": ["birds"],
  "snowy-mountain-path": ["snow"], "desert-fortress": ["sand"],
  "plum-royal-hall": ["motes"], "chariot-battlefield": ["sand"],
  kailash: ["snow"], "norse-pine-forest": ["snow"], "greek-grove": ["birds"],
  "hill-road": ["birds"], "desert-road": ["sand"], "snowfield-road": ["snow"], "rocky-coast": ["birds"],
  "sandy-shore": ["birds"], "rocky-mountain": ["birds", "motes"], "mountain-summit": ["birds"], "cliff-over-sea": ["birds"],
  "rocky-shore": ["birds"], "sea-crossing": ["birds"],
  // Rooms (world/rooms) draw their own life by room, whichever place they belong to.
  throne: ["motes"], "feast-hall": ["motes"], treasury: ["motes"], kitchen: ["embers", "motes"],
  "council-hall": ["motes"], forge: ["embers", "smoke"], cottage: ["motes", "smoke"],
  "cave-dwelling": ["motes", "smoke"], prison: ["motes"], "weaving-room": ["motes"],
  hermitage: ["motes"], "ship-cabin": ["motes"], library: ["motes"],
  bedchamber: ["motes"], shrine: ["embers", "motes", "smoke"], garden: ["birds", "motes", "fireflies", "leaves"], gate: ["birds"],
};

/** Birds go to roost at night and fireflies only come out after dark. */
const DAYLIGHT: Partial<Record<Kind, string[]>> = {birds: ["dawn", "day", "dusk"], fireflies: ["night", "dusk"]};
const DEPTH: Record<Kind, number> = {smoke: .5, embers: 1.1, snow: 1.2, motes: 1.15, fireflies: 1.05, birds: 0.35, sand: 1.1,
  wisps: 1.05, leaves: 1.12};

const W = 1280, H = 720;
const wrap = (v: number, size: number) => ((v % size) + size) % size;

function Particles({kind, t, p, seed, sparse}: {kind: Kind; t: number; p: Palette; seed: string; sparse: boolean}) {
  const r = (i: number, k: string) => random(`${seed}-${kind}-${i}-${k}`);
  switch (kind) {
    case "embers":
      return <>{Array.from({length: sparse ? 8 : 18}, (_, i) => {
        const period = 4 + 3 * r(i, "p"), life = wrap(t / period + r(i, "o"), 1);
        const x = 100 + r(i, "x") * 1080 + 26 * Math.sin(t * (0.8 + r(i, "w")) + i);
        return <circle key={i} cx={x} cy={H - 40 - life * 480} r={1.6 + 1.8 * r(i, "s")}
          fill={i % 3 ? p.honey : p.cloth.orange} opacity={0.85 * (1 - life) * (0.6 + 0.4 * Math.sin(t * 9 + i))} />;
      })}</>;
    case "smoke": {
      const origins: Record<string, readonly (readonly [number, number])[]> = {
        shrine: [[300, 470], [980, 470]],
        forge: [[1155, 568]],
        cottage: [[430, 478]],
        "cave-dwelling": [[108, 568]],
      };
      return <>{origins[seed]?.flatMap(([x, y], j) => Array.from({length: 5}, (_, i) => {
        const life = wrap(t * .24 + i / 5 + j * .3, 1);
        return <ellipse key={`${j}/${i}`} cx={x + life * 21 * Math.sin(t * .8 + j + i)}
          cy={y - life * 142} rx={4 + life * 12} ry={7 + life * 15} fill={p.bone}
          opacity={.19 * Math.sin(life * Math.PI)}/>;
      }))}</>;
    }
    case "snow":
      return <>{Array.from({length: sparse ? 16 : 36}, (_, i) => {
        const fall = 28 + 30 * r(i, "f");
        const y = wrap(r(i, "y") * H + t * fall, H + 40) - 20;
        const x = wrap(r(i, "x") * W + 14 * Math.sin(t * 0.7 + i) + t * 6, W);
        return <circle key={i} cx={x} cy={y} r={1.2 + 1.8 * r(i, "s")} fill="#f4f8fb" opacity={0.75} />;
      })}</>;
    case "motes":
      return <>{Array.from({length: sparse ? 10 : 24}, (_, i) => {
        const x = wrap(r(i, "x") * W + t * (4 + 6 * r(i, "v")), W);
        const y = 120 + r(i, "y") * 440 + 18 * Math.sin(t * 0.5 + i * 1.7);
        return <circle key={i} cx={x} cy={y} r={1.1 + r(i, "s")} fill={p.bone}
          opacity={0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.3 + i))} />;
      })}</>;
    case "fireflies":
      return <>{Array.from({length: sparse ? 6 : 14}, (_, i) => {
        const x = 80 + r(i, "x") * 1120 + 40 * Math.sin(t * 0.6 + i * 2.1);
        const y = 330 + r(i, "y") * 260 + 24 * Math.sin(t * 0.9 + i);
        const glow = Math.max(0, Math.sin(t * (1.5 + r(i, "b")) + i * 3));
        return <React.Fragment key={i}>
          <circle cx={x} cy={y} r={7} fill="#e9f59a" opacity={0.25 * glow} />
          <circle cx={x} cy={y} r={2} fill="#f6ffc2" opacity={glow} />
        </React.Fragment>;
      })}</>;
    case "birds": {
      // A single flock crosses, then the space between crossings leaves the sky quiet.
      const travel = wrap(t + 31 * r(0, "offset"), 38);
      const x = -260 + travel * 78;
      if (x > W + 300) return null;
      const altitude = 80 + 95 * r(0, "y");
      return <>{[0, 1, 2].map(i => {
        const bx = x - i * 32, y = altitude + i * 9 + 5 * Math.sin(t * 0.8 + i);
        const flap = 6 * Math.sin(t * 9 + i * 2);
        return <path key={i} d={`M${bx - 9} ${y - flap} Q${bx - 4} ${y - 2} ${bx} ${y} Q${bx + 4} ${y - 2} ${bx + 9} ${y - flap}`}
          stroke={p.night} strokeWidth={2} fill="none" opacity={0.43} strokeLinecap="round" />;
      })}</>;
    }
    case "leaves":
      return <>{Array.from({length: 5}, (_, i) => {
        const life = wrap(t / (7 + r(i, "speed") * 4) + r(i, "life"), 1);
        const x = r(i, "x") * W + 100 * life + 25 * Math.sin(t * 1.3 + i);
        const y = 180 + 445 * life;
        const size = 0.55 + 0.45 * r(i, "size");
        return <path key={i} d="M-6 0 Q0 -6 7 0 Q0 5 -6 0Z" fill={i % 2 ? p.jade : p.honey}
          opacity={0.48 * Math.sin(Math.PI * life)}
          transform={`translate(${x} ${y}) rotate(${t * (28 + 4 * i)}) scale(${size} ${size * Math.cos(t * 1.2 + i)})`} />;
      })}</>;
    case "sand":
      return <>{Array.from({length: sparse ? 14 : 30}, (_, i) => {
        const x = wrap(r(i, "x") * W + t * (160 + 120 * r(i, "v")), W + 200) - 100;
        const y = 480 + r(i, "y") * 220;
        return <path key={i} d={`M${x} ${y} l${-18 - 20 * r(i, "l")} 1`} stroke={p.stone} strokeWidth={1.6}
          opacity={0.45} strokeLinecap="round" />;
      })}</>;
    case "wisps":
      return <>{Array.from({length: 10}, (_, i) => {
        const period = 6 + 4 * r(i, "p"), life = wrap(t / period + r(i, "o"), 1);
        const x = 100 + r(i, "x") * 1080 + 30 * Math.sin(t * 0.6 + i);
        return <ellipse key={i} cx={x} cy={H - 80 - life * 420} rx={9} ry={16} fill="#bfe3f2"
          opacity={0.35 * Math.sin(life * Math.PI)} />;
      })}</>;
  }
}

function recipeKinds(recipe: RecipeSpec): Kind[] {
  const kinds: Kind[] = [];
  if (recipe.structure === "land" || recipe.structure === "courtyard" || recipe.structure === "temple") {
    kinds.push("birds");
    if (recipe.terrain === "snow" || recipe.view === "snow") kinds.push("snow");
    if (recipe.terrain === "sand") kinds.push("sand");
    if (recipe.features.includes("trees") || recipe.view === "garden") kinds.push("leaves", "fireflies");
  }
  if (recipe.structure !== "land" || recipe.terrain === "grass") kinds.push("motes");
  if (recipe.fire !== "none" || recipe.decor.includes("torches")) kinds.push("embers");
  return kinds;
}

export function Ambient({setting, recipe, time, t, cam, p, weather}: {
  setting: string; recipe?: RecipeSpec; time: string; t: number; cam: Camera; p: Palette; weather?: string;
}) {
  const kinds = (recipe ? recipeKinds(recipe) : AMBIENT[setting] ?? [])
    .filter(k => (!DAYLIGHT[k] || DAYLIGHT[k]!.includes(time)) && (k !== "leaves" || weather !== "wind"));
  return <>{kinds.map(kind => (
    <g key={kind} data-ambient={kind} transform={layerTransform(cam, DEPTH[kind])}>
      <Particles kind={kind} t={t} p={p} seed={setting} sparse={!!recipe} />
    </g>
  ))}</>;
}
