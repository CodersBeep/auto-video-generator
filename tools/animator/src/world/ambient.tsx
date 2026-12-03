import React from "react";
import {random} from "remotion";
import {type Camera, layerTransform} from "../engine/camera";
import type {Palette} from "./palette";

/**
 * Ambient life: small things that keep moving whatever the story does, so no frame is ever still. Embers rise
 * from fires, snow drifts, dust motes float in halls, fireflies wander at night, birds cross outdoor skies.
 * Drawn on their own parallax layers (birds far behind, motes and snow in front), so any camera move shows depth.
 */

type Kind = "embers" | "snow" | "motes" | "fireflies" | "birds" | "sand" | "wisps";

/** What moves in each place. A place not listed here has no ambient life (plain paper, graphics). */
export const AMBIENT: Record<string, Kind[]> = {
  "ancient-courtyard": ["birds", "motes"], sea: ["birds"], "sea-from-above": ["birds"], sky: ["birds"],
  "hindu-temple": ["motes", "embers"], forest: ["motes", "fireflies", "birds"], desert: ["sand"],
  mountains: ["snow", "birds"], village: ["birds", "motes"], city: ["birds"], battlefield: ["embers", "sand"],
  market: ["motes", "birds"], lab: ["motes"], workshop: ["motes"], home: ["motes"], classroom: ["motes"],
  palace: ["motes"], "indian-palace": ["motes"], "norse-hall": ["embers", "motes"], asgard: ["motes", "birds"],
  jotunheim: ["snow"], "giant-hall": ["snow", "motes"], lanka: ["birds"], olympus: ["motes", "birds"], svarga: ["motes"],
  cave: ["motes"], underworld: ["wisps"], ashram: ["embers", "fireflies", "birds"],
  riverbank: ["birds", "fireflies", "motes"],
  // Story and regional places, castles and the lodge.
  "sea-cliff": ["birds"], "fjord-shore": ["birds", "snow"], stepwell: ["motes", "birds"], "mountain-forge": ["embers"],
  "cedar-grove": ["motes", "fireflies", "birds"], "desert-oasis": ["sand", "birds"], "salt-flats": ["sand"],
  "volcanic-basin": ["embers"], "waterfall-gorge": ["birds", "motes"], "reed-marsh": ["birds", "fireflies"],
  "glacier-mouth": ["snow"], "sandstone-pass": ["sand"], "walled-harbor": ["birds"], "canal-city": ["birds"],
  "ruined-amphitheater": ["motes", "birds"], "terraced-fields": ["birds", "motes"], caravanserai: ["sand", "motes"],
  "cliff-monastery": ["birds", "snow"], "smoke-hole-lodge": ["embers", "motes"], "castle-ward": ["birds", "motes"],
  "castle-moat": ["birds"],
  "snowy-mountain-path": ["snow"], "desert-fortress": ["sand"],
  "plum-royal-hall": ["motes"], "chariot-battlefield": ["sand"],
  // Rooms (world/rooms) draw their own life by room, whichever place they belong to.
  throne: ["motes"], "feast-hall": ["motes"], treasury: ["motes"], kitchen: ["embers", "motes"],
  bedchamber: ["motes"], shrine: ["embers", "motes"], garden: ["birds", "motes", "fireflies"], gate: ["birds"],
};

/** Birds go to roost at night and fireflies only come out after dark. */
const DAYLIGHT: Partial<Record<Kind, string[]>> = {birds: ["dawn", "day", "dusk"], fireflies: ["night", "dusk"]};
const DEPTH: Record<Kind, number> = {embers: 1.1, snow: 1.2, motes: 1.15, fireflies: 1.05, birds: 0.35, sand: 1.1,
  wisps: 1.05};

const W = 1280, H = 720;
const wrap = (v: number, size: number) => ((v % size) + size) % size;

function Particles({kind, t, p, seed}: {kind: Kind; t: number; p: Palette; seed: string}) {
  const r = (i: number, k: string) => random(`${seed}-${kind}-${i}-${k}`);
  switch (kind) {
    case "embers":
      return <>{Array.from({length: 18}, (_, i) => {
        const period = 4 + 3 * r(i, "p"), life = wrap(t / period + r(i, "o"), 1);
        const x = 100 + r(i, "x") * 1080 + 26 * Math.sin(t * (0.8 + r(i, "w")) + i);
        return <circle key={i} cx={x} cy={H - 40 - life * 480} r={1.6 + 1.8 * r(i, "s")}
          fill={i % 3 ? p.honey : p.cloth.orange} opacity={0.85 * (1 - life) * (0.6 + 0.4 * Math.sin(t * 9 + i))} />;
      })}</>;
    case "snow":
      return <>{Array.from({length: 46}, (_, i) => {
        const fall = 28 + 30 * r(i, "f");
        const y = wrap(r(i, "y") * H + t * fall, H + 40) - 20;
        const x = wrap(r(i, "x") * W + 14 * Math.sin(t * 0.7 + i) + t * 6, W);
        return <circle key={i} cx={x} cy={y} r={1.2 + 1.8 * r(i, "s")} fill="#f4f8fb" opacity={0.75} />;
      })}</>;
    case "motes":
      return <>{Array.from({length: 26}, (_, i) => {
        const x = wrap(r(i, "x") * W + t * (4 + 6 * r(i, "v")), W);
        const y = 120 + r(i, "y") * 440 + 18 * Math.sin(t * 0.5 + i * 1.7);
        return <circle key={i} cx={x} cy={y} r={1.1 + r(i, "s")} fill={p.bone}
          opacity={0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.3 + i))} />;
      })}</>;
    case "fireflies":
      return <>{Array.from({length: 14}, (_, i) => {
        const x = 80 + r(i, "x") * 1120 + 40 * Math.sin(t * 0.6 + i * 2.1);
        const y = 330 + r(i, "y") * 260 + 24 * Math.sin(t * 0.9 + i);
        const glow = Math.max(0, Math.sin(t * (1.5 + r(i, "b")) + i * 3));
        return <g key={i} opacity={glow}>
          <circle cx={x} cy={y} r={7} fill="#e9f59a" opacity={0.25} />
          <circle cx={x} cy={y} r={2} fill="#f6ffc2" />
        </g>;
      })}</>;
    case "birds":
      return <>{Array.from({length: 3}, (_, i) => {
        const x = wrap(r(i, "x") * 1700 + t * (40 + 25 * r(i, "v")), 1700) - 200;
        const y = 70 + r(i, "y") * 140 + 10 * Math.sin(t * 0.8 + i);
        const flap = 6 * Math.sin(t * 9 + i * 2);
        return <path key={i} d={`M${x - 9} ${y - flap} Q${x - 4} ${y - 2} ${x} ${y} Q${x + 4} ${y - 2} ${x + 9} ${y - flap}`}
          stroke={p.night} strokeWidth={2} fill="none" opacity={0.55} strokeLinecap="round" />;
      })}</>;
    case "sand":
      return <>{Array.from({length: 30}, (_, i) => {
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

export function Ambient({setting, time, t, cam, p}: {setting: string; time: string; t: number; cam: Camera; p: Palette}) {
  const kinds = (AMBIENT[setting] ?? []).filter((k) => !DAYLIGHT[k] || DAYLIGHT[k]!.includes(time));
  return (
    <>
      {kinds.map((kind) => (
        <g key={kind} transform={layerTransform(cam, DEPTH[kind])}>
          <Particles kind={kind} t={t} p={p} seed={setting} />
        </g>
      ))}
    </>
  );
}
