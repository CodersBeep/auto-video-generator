import {SCENERY_SETTINGS} from "./scenery-settings";
import {SceneryClouds} from "./scenery";
import React from "react";
import {type Palette, mix} from "./palette";
import {Clouds, Dust, Layer, type SettingProps, Sky, SkyDisc, Tree} from "./kit";
import {Birds, Cumulus, NearClouds, SunGlitter, WaterSparkle, GodRays, Grass, Haze, Motes, NearFrame, OutdoorVignette, Stones, SunGlow, SunPool, skyLight} from "./outdoor-light";
import {Reflect, TiledFloor} from "./lighting";
import {OUTDOOR} from "./outdoor";
import {INDOOR} from "./indoor";
import {MYTH_PLACES} from "./myth-places";
import {Paper} from "../graphics/Infographic";
import {Riverbank} from "./river";
import {MOUNT_MERU, WELL_HOLLOW, WORLD_TREE_GROVE} from "./myth-landmarks";
import {CASTLE_MOAT, CASTLE_WARD} from "./fortification";
import {SMOKE_HOLE_LODGE} from "./raven-components";
import {REGIONAL_SETTINGS} from "./regional-settings";
import {MYTH_TERRAIN} from "./myth-terrain";
import {STORY_SETTINGS} from "./story-settings";
import {FLAT_PLACES} from "./flat-places";
import {TERRAIN_PLACES} from "./terrain-places";
import {CINEMATIC, Vista, type VistaSpec} from "./vista";
import {PLACE_VISTAS} from "./vista-places";

export type Setting = {
  /** y of the floor actors and props stand on, in stage coordinates. */
  ground: number;
  description: string;
  name?: string;
  tags?: string[];
  traditions?: string[];
  /** Periods the place belongs to; props from other periods are flagged by the checker. */
  eras: string[];
  /** The ground is water: people need a boat, a prop to stand on, or wings. */
  water?: boolean;
  Draw: (props: SettingProps) => React.ReactElement;
};

const SUN_Y: Record<string, number> = {day: 150, dusk: 300, dawn: 320, night: 140};

function AncientCourtyard({p, time, t, cam, children}: SettingProps) {
  const ground = 600;
  const L = skyLight(time);
  const warm = time === "dusk" || time === "dawn";
  const stone = warm ? mix(p.stone, p.honey, 0.25) : p.stone;
  const shade = mix(stone, p.shadow, 0.45);
  const sx = 1120, sy = SUN_Y[time] ?? 150;
  // The temple stands a little way off, so it takes some of the haze: paler and lower in contrast than the people.
  const far = mix(stone, L.haze, L.night ? 0.25 : 0.18);
  const farShade = mix(shade, L.haze, 0.15);
  const column = (x: number, top: number, bottom: number, w: number, key: string) => (
    <g key={key}>
      <rect x={x - w / 2} y={top} width={w} height={bottom - top} fill={far} />
      {/* The sun is on the right, so the left flank of each column is in shade and the right edge catches light. */}
      <rect x={x - w / 2} y={top} width={w * 0.4} height={bottom - top} fill={farShade} opacity={0.6} />
      <rect x={x + w / 2 - 4} y={top} width={4} height={bottom - top} fill={L.sun} opacity={L.night ? 0.25 : 0.5} />
      {[0.25, 0.5, 0.75].map((f) => (
        <rect key={f} x={x - w / 2 + w * f} y={top + 8} width={2} height={bottom - top - 16} fill={farShade} opacity={0.5} />
      ))}
      <rect x={x - w * 0.72} y={top - 18} width={w * 1.44} height={20} fill={far} />
      <rect x={x - w * 0.72} y={top - 18} width={w * 1.44} height={4} fill={L.sun} opacity={0.35} />
      <rect x={x - w * 0.62} y={bottom - 4} width={w * 1.24} height={16} fill={farShade} />
    </g>
  );
  return (
    <>
      <Layer cam={cam} depth={0}>
        <Sky p={p} time={time} t={t} id="courtyard" sunX={sx} />
        <SunGlow id="courtyard" time={time} x={sx} y={sy} t={t} />
        <Cumulus time={time} t={t} count={6} y={70} seed="cy" />
        <Birds time={time} t={t} count={4} y={170} seed="cyb" />
      </Layer>
      <Layer cam={cam} depth={0.18}>
        {/* Far hills, hazy, with a small hilltop shrine for scale. */}
        <path fill={mix(p.mist, L.haze, 0.5)} d="M-300 440 L-100 400 L90 415 L260 372 L470 410 L640 388 L860 416 L1060 380 L1260 408 L1580 390 L1580 520 L-300 520 Z" />
        <g fill={mix(p.mist, L.haze, 0.35)}>
          <path d="M1000 392 L1070 370 L1140 392 Z" />
          {[1008, 1028, 1048, 1068, 1088, 1108, 1128].map((x) => <rect key={x} x={x - 2} y={392} width={4} height={16} />)}
        </g>
        <Haze id="cy-h1" y={470} h={110} colour={L.haze} opacity={0.55} />
      </Layer>
      <Layer cam={cam} depth={0.3}>
        <path fill={mix(p.mist, p.jade, 0.4)} d="M-300 490 L60 466 L320 486 L700 458 L1000 484 L1580 462 L1580 540 L-300 540 Z" />
        {/* Cypresses and olive trees on the near hill. */}
        {[120, 210, 1130, 1210, 1290].map((x, i) => (
          <path key={x} fill={mix(p.jade, p.deep, 0.45 + 0.1 * (i % 2))}
            d={`M${x} ${500} Q${x - 14} ${450} ${x + Math.sin(t * 0.8 + i) * 2} ${382 - (i % 3) * 14} Q${x + 14} ${450} ${x} ${500} Z`} />
        ))}
        {[330, 960].map((x, i) => <Tree key={x} x={x} base={500} size={0.5} p={{...p, jade: mix(p.jade, p.stone, 0.25)}} t={t} seed={`ol${i}`} />)}
        <Haze id="cy-h2" y={520} h={90} colour={L.haze} opacity={0.4} />
      </Layer>
      <Layer cam={cam} depth={0.55}>
        {/* Temple: steps, columns and a roof behind the actors, over a dim cella so people stand out against it. */}
        <rect x={160} y={250} width={960} height={270} fill={mix(shade, p.night, L.night ? 0.55 : 0.4)} />
        <rect x={160} y={250} width={960} height={270} fill={mix(shade, L.haze, 0.1)} opacity={0.18} />
        <defs><linearGradient id="cy-cella" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.night} stopOpacity={0.3} /><stop offset="1" stopColor={p.night} stopOpacity={0} />
        </linearGradient></defs>
        <rect x={160} y={250} width={960} height={270} fill="url(#cy-cella)" />
        <path d="M600 520 L600 400 Q640 360 680 400 L680 520 Z" fill={mix(p.night, p.shadow, 0.4)} opacity={0.7} />
        <path fill={mix(far, p.honey, 0.12)} d="M150 215 L640 120 L1130 215 Z" />
        <path fill={mix(far, p.shadow, 0.25)} d="M220 208 L640 134 L1060 208 Z" opacity={0.55} />
        <path d="M640 120 L1130 215 L1090 215 L640 138 Z" fill={L.sun} opacity={L.night ? 0.12 : 0.3} />
        <rect x={150} y={215} width={980} height={34} fill={far} />
        {Array.from({length: 40}, (_, i) => <rect key={i} x={166 + i * 24.2} y={222} width={9} height={20} fill={farShade} opacity={0.55} />)}
        <rect x={150} y={243} width={980} height={8} fill={farShade} />
        {[220, 360, 500, 640, 780, 920, 1060].map((x) => column(x, 268, 520, 50, `c${x}`))}
        <rect x={100} y={515} width={1080} height={18} fill={farShade} />
        <rect x={70} y={530} width={1140} height={20} fill={mix(farShade, far, 0.4)} />
        <rect x={70} y={530} width={1140} height={3} fill={L.sun} opacity={0.3} />
        {/* Laurel and potted shrubs on the steps. */}
        {[40, 1240].map((x) => <g key={x}>
          <path d={`M${x - 26} 530 L${x + 26} 530 L${x + 18} 564 L${x - 18} 564 Z`} fill={mix(p.clay, p.shadow, 0.25)} />
          <circle cx={x} cy={504 + 2 * Math.sin(t + x)} r={34} fill={mix(p.jade, p.deep, 0.35)} />
          <circle cx={x + 14} cy={494} r={18} fill={mix(p.jade, p.bone, 0.15)} opacity={0.6} />
        </g>)}
      </Layer>
      <Layer cam={cam} depth={0.62}>
        <GodRays id="cy-rays" time={time} x={sx} y={sy} ground={ground} t={t} count={6} spread={760} slant={-120} />
        <Motes time={time} t={t} count={34} top={160} bottom={590} seed="cy-m" />
      </Layer>
      <Layer cam={cam} depth={1}>
        <TiledFloor id="cy-floor" y={ground - 50} base={mix(p.clay, stone, 0.55)} alt={mix(p.clay, stone, 0.5)}
          grout={mix(p.clay, p.shadow, 0.45)} vx={640} vy={330} cols={150} />
        <rect x={-400} y={ground - 50} width={2080} height={16} fill={mix(p.clay, p.shadow, 0.3)} opacity={0.35} />
        {/* Shadows of the columns fall across the paving, away from the sun. */}
        {[220, 360, 500, 640, 780, 920, 1060].map((x) => (
          <path key={x} d={`M${x - 20} ${ground - 50} L${x + 24} ${ground - 50} L${x - 70} ${ground + 40} L${x - 150} ${ground + 40} Z`}
            fill={p.night} opacity={L.night ? 0.12 : 0.15} />
        ))}
        <SunPool id="cy-pool" time={time} x={760} y={ground + 40} rx={460} ry={90} />
        <Stones x0={-200} x1={1500} y0={ground - 20} y1={ground + 130} n={30} size={0.7} colour={mix(p.clay, p.shadow, 0.4)}
          light={mix(stone, L.sun, 0.25)} seed="cy-st" />
        {/* Weeds in the cracks between the slabs. */}
        <Grass x0={-200} x1={1500} y={ground - 20} n={26} colour={mix(p.jade, p.deep, 0.35)} tip={mix(p.jade, p.honey, 0.3)}
          t={t} seed="cy-gr" h={16} sway={0.8} jitterY={50} />
        {children}
      </Layer>
      <NearFrame id="cy-near" cam={cam} t={t} p={p} time={time} kind="column" />
      <OutdoorVignette id="cy-vig" time={time} />
    </>
  );
}


/** Open sea under the sun, ported from IcarusScene.coast(). `high` looks down from altitude: a lower horizon. */
function Sea({p, time, t, cam, children, high}: SettingProps & {high: boolean}) {
  const L = skyLight(time);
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
        <SkyDisc x={948} y={sunY} night={night} />
        <SunGlow id="sea" time={time} x={948} y={sunY} t={t} />
        <Birds time={time} t={t} count={high ? 2 : 5} y={sunY + 40} seed="sea-gull" size={1.3} />
      </Layer>
      <Layer cam={cam} depth={0.1}>
        <SceneryClouds p={p} time={time} t={t} y={high ? 80 : 54} />
      </Layer>
      <Layer cam={cam} depth={0.3}>
        <path fill={mix(p.mist, L.haze, 0.3)} d={hillPath} />
        <Haze id="sea-hz" y={horizon + 2} h={90} colour={L.haze} opacity={0.5} />
        <rect x={-400} y={horizon} width={2080} height={1000} fill="url(#sea-water)" />
        <Reflect id="sea-refl" y={horizon} fade={130} opacity={0.35}><path fill={mix(p.mist, L.haze, 0.3)} d={hillPath} /></Reflect>
        {Array.from({length: 95}, (_, i) => {
          const depth = ((i * 41) % 97) / 97;
          const y = horizon + 4 + depth * depth * (716 - horizon);
          const x = ((i * 109 + t * (4 + depth * 12)) % 1380) - 55;
          const w = 7 + 33 * depth;
          return <path key={i} d={`M${x} ${y} L${x + w * 0.6} ${y - 1.8} L${x + w} ${y}`} fill="none"
            stroke="#d4e1c2" strokeOpacity={(65 + depth * 47) / 255} strokeWidth={1 + depth}
            strokeLinecap="round" strokeLinejoin="round" />;
        })}
        <SunGlitter id="sea-gl" time={time} t={t} x={948} y0={horizon + 3} y1={high ? 740 : 720} width={high ? 360 : 300} count={90} />
        <WaterSparkle id="sea-sp" time={time} t={t} x0={-100} x1={1400} y0={horizon + 20} y1={730} count={30} />
      </Layer>
      <Layer cam={cam} depth={0.62}>
        <GodRays id="sea-rays" time={time} x={948} y={sunY} ground={horizon + 120} t={t} count={6} spread={800} slant={-60} strength={0.8} />
        <Motes time={time} t={t} count={16} top={120} bottom={680} seed="sea-m" size={0.8} />
      </Layer>
      <Layer cam={cam} depth={1}>{children}</Layer>
      {high ? <NearClouds id="sea-near" cam={cam} time={time} t={t} /> : <NearFrame id="sea-near" cam={cam} t={t} p={p} time={time} kind="rocks" />}
      <OutdoorVignette id="sea-vig" time={time} />
    </>
  );
}

export const SETTINGS: Record<string, Setting> = {
  riverbank: {ground: 640, name: "Wooded Riverbank", tags: ["river", "crossing"], eras: ["ancient", "medieval", "modern"],
    description: "riverbank: a flowing river between a far bank of trees and a sandy near bank with reeds (sacred rivers, washing, crossings, meetings by water)", Draw: Riverbank},
  "ancient-courtyard": {ground: 600, eras: ["ancient"],
    description: "Greek temple courtyard with columns, for Greek and Roman myths and history (not Indian or Norse stories)", Draw: AncientCourtyard},
  sea: {ground: 760, name: "Open Sea", tags: ["sea", "sailing"], eras: ["ancient", "medieval", "modern", "future"], water: true,
    description: "open sea to the horizon under a big sun; add a cliff or boat prop", Draw: (props) => <Sea {...props} high={false} />},
  "sea-from-above": {ground: 760, name: "Sea from Above", tags: ["sky", "sea", "flight"], eras: ["ancient", "medieval", "modern", "future"], water: true,
    description: "high in the sky above the sea, horizon low in the frame", Draw: (props) => <Sea {...props} high />},
  plain: {ground: 620, eras: ["ancient", "medieval", "modern", "future"], description: "plain paper backdrop for ideas and graphics",
    Draw: ({p, cam, children}) => <><Layer cam={cam} depth={0}><Paper p={p} id="plain" /></Layer><Layer cam={cam} depth={1}>{children}</Layer></>},
  ...OUTDOOR,
  ...INDOOR,
  ...MYTH_PLACES,
  ...STORY_SETTINGS,
  ...REGIONAL_SETTINGS,
  ...MYTH_TERRAIN,
  ...SCENERY_SETTINGS,
  ...FLAT_PLACES,
  ...TERRAIN_PLACES,
  "smoke-hole-lodge": SMOKE_HOLE_LODGE,
  "castle-ward": CASTLE_WARD,
  "castle-moat": CASTLE_MOAT,
  "world-tree-well": WELL_HOLLOW,
  "world-tree-grove": WORLD_TREE_GROVE,
  "mount-meru": MOUNT_MERU,
};

// The most-used places draw in the cinematic style (approved 2026-12-08); their catalogue entries stay as they were.
for (const [id, look] of Object.entries(CINEMATIC)) SETTINGS[id] = {...SETTINGS[id], ...look};
// The rest of the outdoor library, written for a horizon at 470 and moved to each place's own ground.
for (const [id, {description, horizon: fixed, ...vista}] of Object.entries(PLACE_VISTAS)) {
  const old = SETTINGS[id];
  if (!old) throw new Error(`cinematic place ${id} is not in the library`);
  const horizon = fixed ?? old.ground - 140, shift = fixed === undefined ? horizon - 470 : 0;
  const spec: VistaSpec = {...vista, id: `v-${id}`, ground: old.ground, horizon,
    bands: vista.bands.map((band) => ({...band, base: band.base + shift})),
    water: vista.water && {bottom: vista.water.bottom + shift}};
  SETTINGS[id] = {...old, description: description ?? old.description, Draw: (props) => <Vista spec={spec} {...props} />};
}

export function setting(id: string): Setting {
  const s = SETTINGS[id];
  if (!s) throw new Error(`cannot draw setting ${id}; known: ${Object.keys(SETTINGS).join(", ")}`);
  return s;
}
