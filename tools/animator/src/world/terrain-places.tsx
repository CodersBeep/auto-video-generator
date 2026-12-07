import React from "react";
import {random} from "remotion";
import {Layer, SkyDisc, type SettingProps} from "./kit";
import {mix, type Palette} from "./palette";
import {Birds, Boulder, Cumulus, Grass, Haze, NearClouds, NearFrame, OutdoorVignette, SunGlitter, SunGlow, Stones, skyLight}
  from "./outdoor-light";
import {Sky} from "./kit";
import {SceneryTrees} from "./scenery";
import {FarRange, Massif, Scree, Shoreline, Shrub, WaterBody, massPath, toneOf, type Pt, type Tone} from "./terrain-kit";
import type {Setting} from "./settings";

/**
 * Painted terrain for stories that happen on land beside the sea or among rock: a sandy shore with surf, a rocky
 * mountain, a summit a hero can stand on, a cliff over the sea, a rocky shore and the open sea seen from the sky.
 * Each has a hazy back, a lit middle and a foreground with rocks or grass; each follows the time of day (the mood
 * grades sit on top). Generic for any tradition.
 */

const OLD = ["ancient", "medieval"];
const GROUND = 620;

const SUN_X = 960;
const sunY = (time: string) => time === "dusk" ? 290 : time === "dawn" ? 300 : time === "night" ? 150 : 160;

/** Colour of a thing that stands on the ground, pulled toward the sky's light (and toward its dark at night). */
function paint(p: Palette, time: string) {
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const night = time === "night";
  return (c: string, a = 0.1) => night ? mix(c, "#d4defc", 0.62) : mix(c, horizon, a);
}

function Heaven({p, time, t, id, y, clouds = 5, horizon}: {p: Palette; time: string; t: number; id: string; y?: number;
  clouds?: number; horizon: number}) {
  const L = skyLight(time);
  const sy = y ?? sunY(time);
  return <>
    <Sky p={p} time={time} t={t} id={id} sunX={SUN_X} sunY={sy} />
    <SunGlow id={id} time={time} x={SUN_X} y={sy} t={t} />
    <Cumulus time={time} t={t} count={clouds} y={64} seed={`${id}-cu`} opacity={0.8} />
    <Birds time={time} t={t} count={3} y={sy + 70} seed={`${id}-bd`} size={1.2} />
    <Haze id={`${id}-hz`} y={horizon + 6} h={120} colour={L.haze} opacity={0.5} />
  </>;
}

/** A foreground rock bench the figures stand on: a lit top, a shaded front face with cracks and a bright rim. */
function Bench({id, seed, top, tone, x0 = -480, x1 = 1760, rough = 7}: {id: string; seed: string; top: number; tone: Tone;
  x0?: number; x1?: number; rough?: number}) {
  const edge: Pt[] = [];
  for (let x = x0; x <= x1; x += 40) edge.push([x, top + (random(`${seed}${x}`) - 0.5) * rough + 4 * Math.sin(x * 0.013)]);
  const d = massPath(edge, 900);
  const lip = edge.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y + 20 + (i % 3) * 3}`).join(" ");
  const cracks = edge.filter((_, i) => i % 4 === 1).map(([x, y], i) =>
    `M${x} ${y + 22} l${(i % 2 ? 6 : -6)} 22 l${(i % 2 ? -4 : 5)} 18 l${(i % 2 ? 7 : -3)} 20`).join(" ");
  return <g>
    <defs><clipPath id={`${id}-bc`}><path d={d} /></clipPath></defs>
    <path d={d} fill={tone.shade} />
    <g clipPath={`url(#${id}-bc)`}>
      <path d={`${edge.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ")} L${x1} ${top + 120} L${x0} ${top + 120} Z`} fill={tone.mid} />
      <path d={`${edge.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ")} L${x1} ${top + 24} L${x0} ${top + 24} Z`} fill={tone.lit} opacity={0.7} />
      <path d={lip} fill="none" stroke={tone.deep} strokeWidth={3} opacity={0.35} />
      <path d={cracks} fill="none" stroke={tone.deep} strokeWidth={2} opacity={0.5} strokeLinecap="round" />
    </g>
    <path d={edge.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ")} fill="none" stroke={tone.rim} strokeWidth={2.4}
      opacity={tone.night ? 0.5 : 0.55} />
  </g>;
}

/** Boulders with a shaded side, a lit top and a bright rim, standing at given places. */
function Rocks({tone, pieces}: {tone: Tone; pieces: readonly (readonly [x: number, y: number, w: number, h: number])[]}) {
  return <g>
    {pieces.map(([x, y, w, h], i) => <g key={i}>
      <ellipse cx={x + w * 0.1} cy={y + 2} rx={w * 0.62} ry={h * 0.12} fill={tone.deep} opacity={0.4} />
      <Boulder x={x} y={y} w={w} h={h} colour={tone.shade} light={tone.lit} />
      <path d={`M${x + w * 0.05} ${y - h * 0.95} Q${x + w * 0.35} ${y - h} ${x + w * 0.45} ${y - h * 0.65}`} fill="none"
        stroke={tone.rim} strokeWidth={2} opacity={tone.night ? 0.5 : 0.55} strokeLinecap="round" />
    </g>)}
  </g>;
}

/* ---------- Sandy shore ---------- */

function Shell({x, y, s, colour, line}: {x: number; y: number; s: number; colour: string; line: string}) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-9 0 Q-9 -12 0 -13 Q9 -12 9 0 Q0 3 -9 0 Z" fill={colour} />
    <path d="M0 -12 V0 M-4 -11 L-5 0 M4 -11 L5 0" stroke={line} strokeWidth={1} fill="none" opacity={0.7} />
  </g>;
}

function SandyShore({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const tone = toneOf(p, time);
  const tint = paint(p, time);
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const sand = tint(mix(p.stone, p.honey, 0.38), 0.12);
  const dune = tint(mix(sand, p.clay, 0.3));
  const wet = mix(tint(mix(p.stone, p.shadow, 0.5)), horizon, 0.12);
  const foam = L.night ? "#ffffff" : mix(p.cloth.white, horizon, 0.12);
  const sheen = L.night ? "#ffffff" : mix(horizon, "#ffffff", 0.55);
  const HZ = 346, WATER = 500;
  const hills = tone.haze;
  return <>
    <Layer cam={cam} depth={0}><Heaven p={p} time={time} t={t} id="shore" horizon={HZ} clouds={6} /></Layer>
    <Layer cam={cam} depth={0.22}>
      {/* A hazy headland and a low island on the far water. */}
      <FarRange seed="shore-a" x0={-480} x1={420} base={HZ + 4} amp={58} colour={tone.mid} haze={hills} mist={0.72} crest={tone.rim}
        env={(x) => Math.max(0, Math.min(1, (420 - x) / 620))} />
      <FarRange seed="shore-b" x0={980} x1={1500} base={HZ + 3} amp={20} colour={tone.mid} haze={hills} mist={0.78}
        env={(x) => Math.sin(Math.PI * Math.max(0, Math.min(1, (x - 980) / 520)))} />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <WaterBody id="shore-sea" p={p} time={time} t={t} horizon={HZ} bottom={760} strokes={80} />
      <SunGlitter id="shore-gl" time={time} t={t} x={SUN_X} y0={HZ + 4} y1={WATER - 6} width={420} count={80} />
      <Haze id="shore-hz2" y={HZ + 60} h={64} colour={L.haze} opacity={0.35} />
    </Layer>
    <Layer cam={cam} depth={0.9}>
      {/* Rocks standing in the shallows, with white water round their feet. */}
      {[[210, 470, 120, 62], [1040, 482, 86, 40]].map(([x, y, w, h], i) => <g key={i}>
        <Rocks tone={tone} pieces={[[x, y, w, h]]} />
        <ellipse cx={x} cy={y + 3} rx={w * 0.7 + 4 * Math.sin(t * 1.6 + i)} ry={5} fill={foam} opacity={0.55} />
      </g>)}
    </Layer>
    <Layer cam={cam} depth={1}>
      <Shoreline id="shore-edge" t={t} y={WATER} bottom={900} swash={26} foam={foam} wet={wet} sheen={sheen} sand={sand} />
      {/* Ripples the wind has combed into the dry sand, and the pale crest of a low dune. */}
      {Array.from({length: 16}, (_, i) => {
        const y = 580 + (i % 8) * 16 + (i > 7 ? 6 : 0), x = -420 + random(`sr${i}`) * 1900;
        const w = 80 + random(`sw${i}`) * 220;
        return <path key={i} d={`M${x} ${y} q${w / 4} -7 ${w / 2} 0 t${w / 2} 0`} fill="none" stroke={dune} strokeWidth={3}
          opacity={0.45} strokeLinecap="round" />;
      })}
      <path d="M-480 700 Q-180 660 120 690 T700 700 T1280 686 T1760 700 V900 H-480 Z" fill={dune} opacity={0.38} />
      <Stones x0={-440} x1={1700} y0={610} y1={730} n={46} size={0.55} colour={mix(sand, p.shadow, 0.35)} light={mix(sand, L.sun, 0.3)} seed="shore-st" />
      {/* Shells, driftwood and a line of weed where the high tide left it. */}
      {[[130, 706, 1], [356, 668, 0.8], [905, 696, 1.1], [1180, 672, 0.9], [640, 722, 0.8]].map(([x, y, s], i) =>
        <Shell key={i} x={x} y={y} s={s} colour={mix(p.cloth.white, p.cloth.rose, 0.25 * (i % 3))} line={mix(sand, p.shadow, 0.5)} />)}
      <path d="M-100 650 q60 -8 120 2 t130 -2 M720 710 q70 -10 150 0" fill="none" stroke={mix(p.deep, p.night, 0.4)} strokeWidth={5} opacity={0.55} strokeLinecap="round" />
      <Rocks tone={tone} pieces={[[60, 650, 90, 44], [1210, 640, 110, 54], [820, 730, 64, 28]]} />
      <Grass x0={-440} x1={140} y={722} n={14} colour={mix(p.jade, p.deep, 0.35)} tip={mix(p.jade, p.honey, 0.35)} t={t} seed="shore-g1" h={34} jitterY={10} />
      <Grass x0={1130} x1={1700} y={730} n={14} colour={mix(p.jade, p.deep, 0.35)} tip={mix(p.jade, p.honey, 0.35)} t={t} seed="shore-g2" h={34} jitterY={10} />
      {children}
    </Layer>
    <NearFrame id="shore-near" cam={cam} t={t} p={p} time={time} kind="rocks" />
    <OutdoorVignette id="shore-vig" time={time} />
  </>;
}

/* ---------- Rocky mountain ---------- */

/** Cool grey-brown granite with a warm lit face. */
const granite = (p: Palette, time: string) =>
  toneOf(p, time, mix(mix(p.cloth.steel, p.cloth.grey, 0.4), p.shadow, 0.28), 0.22);

function RockyMountain({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const tone = granite(p, time);
  const HZ = 330;
  const left = (x: number) => Math.pow(Math.max(0, Math.min(1, (560 - x) / 1040)), 0.8);
  const right = (x: number) => Math.pow(Math.max(0, Math.min(1, (x - 720) / 1040)), 0.8);
  const bump = (x: number) => Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, (x - 250) / 800))), 0.8);
  const pines = (xs: number[], base: number, h: number) => xs.map((x, i): [number, number, number] => [x, base + (i % 3) * 6, h * (0.8 + (i * 37 % 10) / 25)]);
  return <>
    <Layer cam={cam} depth={0}><Heaven p={p} time={time} t={t} id="rm" y={sunY(time) + 10} horizon={HZ + 60} clouds={4} /></Layer>
    <Layer cam={cam} depth={0.12}>
      <FarRange seed="rm-f1" base={HZ + 40} amp={140} colour={tone.mid} haze={tone.haze} mist={0.55} crest={tone.rim} />
    </Layer>
    <Layer cam={cam} depth={0.2}>
      <FarRange seed="rm-f2" base={HZ + 100} amp={150} colour={tone.mid} haze={tone.haze} mist={0.4} crest={tone.rim} />
    </Layer>
    <Layer cam={cam} depth={0.3}>
      {/* The main peak: a summit with a cap of snow, standing behind the walls. */}
      <Massif id="rm-peak" seed="rm-P" x0={250} x1={1050} base={560} amp={470} tone={tone} hazeAmount={0.1} env={bump} jag={0.8} snowCap={300} />
      <Haze id="rm-hz1" y={520} h={90} colour={L.haze} opacity={0.3} />
    </Layer>
    <Layer cam={cam} depth={0.45}>
      <Massif id="rm-mid" seed="rm-m" x0={-480} x1={1760} base={540} amp={160} tone={tone} hazeAmount={0.15} detail={0} scale={1.3} />
      <SceneryTrees p={p} time={time} kind="pine" distance={0.15} trees={pines([-380, -250, -120, 860, 1000, 1140, 1290, 1420], 545, 90)} />
    </Layer>
    <Layer cam={cam} depth={0.6}>
      {/* Two walls of layered rock frame the peak. */}
      <Massif id="rm-left" seed="rm-L" x0={-480} x1={560} base={600} amp={420} tone={tone} env={left} />
      <Massif id="rm-right" seed="rm-R" x0={720} x1={1760} base={600} amp={380} tone={tone} env={right} scale={1.15} />
      <Scree seed="rm-sl" x0={-300} x1={470} top={510} foot={610} n={90} tone={tone} size={0.8} />
      <Scree seed="rm-sr" x0={820} x1={1560} top={520} foot={610} n={90} tone={tone} size={0.8} />
      <SceneryTrees p={p} time={time} kind="pine" trees={pines([-300, -190, -90, 30, 1130, 1230, 1340, 1450], 598, 130)} />
      <Shrub x={470} y={604} s={0.9} p={p} time={time} seed="rm-s1" />
      <Shrub x={850} y={606} s={0.8} p={p} time={time} seed="rm-s2" />
    </Layer>
    <Layer cam={cam} depth={1}>
      <Bench id="rm-bench" seed="rm-bench" top={604} tone={tone} rough={9} />
      <Scree seed="rm-sc" x0={-440} x1={1700} top={610} foot={740} n={110} tone={tone} size={0.9} />
      <Stones x0={-440} x1={1700} y0={640} y1={740} n={34} size={0.6} colour={tone.deep} light={tone.lit} seed="rm-st" />
      <Shrub x={110} y={690} s={1.3} p={p} time={time} seed="rm-s3" />
      <Shrub x={1190} y={684} s={1.1} p={p} time={time} seed="rm-s4" />
      <Grass x0={-300} x1={300} y={700} n={9} colour={mix(p.cloth.olive, p.deep, 0.4)} tip={mix(p.cloth.olive, p.honey, 0.4)} t={t} seed="rm-g" h={24} jitterY={8} />
      <Rocks tone={tone} pieces={[[40, 640, 120, 66], [1150, 650, 150, 78], [860, 724, 70, 32]]} />
      {children}
    </Layer>
    <NearFrame id="rm-near" cam={cam} t={t} p={p} time={time} kind="rocks" />
    <OutdoorVignette id="rm-vig" time={time} />
  </>;
}

/* ---------- Mountain summit ---------- */

function MountainSummit({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const tone = granite(p, time);
  const HZ = 400;
  const top = GROUND - 6;
  // A narrow rock top with a sheer drop on both sides, so the hero stands out against the air and the world far below.
  const crown: Pt[] = [[-480, 1000], [250, 1000], [300, 930], [270, 840], [335, 760], [318, 700], [380, 650], [420, top + 4],
    [520, top], [640, top - 2], [760, top + 1], [860, top - 1], [900, top + 6], [945, 650], [930, 700], [985, 770], [960, 850], [1010, 930], [990, 1000], [1760, 1000]];
  const topLine = crown.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  const body = `${topLine} Z`;
  return <>
    <Layer cam={cam} depth={0}><Heaven p={p} time={time} t={t} id="sm" horizon={HZ} clouds={3} /></Layer>
    <Layer cam={cam} depth={0.1}>
      <WaterBody id="sm-sea" p={p} time={time} t={t} horizon={HZ} bottom={560} strokes={20} drift={0.4} />
      <FarRange seed="sm-r1" base={HZ + 56} amp={70} colour={tone.mid} haze={tone.haze} mist={0.6} crest={tone.rim} />
    </Layer>
    <Layer cam={cam} depth={0.24}>
      <FarRange seed="sm-r2" base={HZ + 120} amp={100} colour={tone.mid} haze={tone.haze} mist={0.45} crest={tone.rim} />
      <Cumulus time={time} t={t} count={6} y={HZ + 60} seed="sm-cl" size={1.3} opacity={0.75} speed={4} />
    </Layer>
    <Layer cam={cam} depth={0.4}>
      <Massif id="sm-far" seed="sm-f" x0={-480} x1={1760} base={HZ + 230} amp={170} tone={tone} hazeAmount={0.22} detail={0} scale={1.2} snowCap={HZ + 110} />
      <Cumulus time={time} t={t + 20} count={5} y={HZ + 200} seed="sm-cl2" size={1.7} opacity={0.85} speed={5} />
      <Haze id="sm-hz" y={HZ + 230} h={110} colour={L.haze} opacity={0.35} />
    </Layer>
    <Layer cam={cam} depth={0.7}>
      {/* Neighbouring crags, lower and behind, so the drop beside the top stays open. */}
      <Massif id="sm-cl" seed="sm-cragL" x0={-480} x1={140} base={760} amp={400} tone={tone} env={(x) => Math.sin(Math.PI * Math.max(0, Math.min(1, (x + 480) / 620)))} jag={1.1} />
      <Massif id="sm-cr" seed="sm-cragR" x0={1100} x1={1760} base={780} amp={420} tone={tone} env={(x) => Math.sin(Math.PI * Math.max(0, Math.min(1, (x - 1100) / 660)))} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <defs><clipPath id="sm-body"><path d={body} /></clipPath></defs>
      <path d={body} fill={tone.shade} />
      <g clipPath="url(#sm-body)">
        <path d={`${topLine} L1760 ${top + 70} L-480 ${top + 70} Z`} fill={tone.mid} />
        <path d={`${topLine} L1760 ${top + 24} L-480 ${top + 24} Z`} fill={tone.lit} />
        {/* The right-hand drop catches the sun, the left one is in shade. */}
        <path d="M900 640 L945 650 L930 700 L985 770 L960 850 L1010 930 L990 1000 L900 1000 Z" fill={tone.lit} opacity={0.85} />
        <path d="M420 640 L380 650 L318 700 L335 760 L270 840 L300 930 L250 1000 L420 1000 Z" fill={tone.deep} opacity={0.55} />
        {[470, 560, 700, 820].map((x, i) => <path key={x} d={`M${x} ${top + 2} l${8 - i * 2} 22`} stroke={tone.deep} strokeWidth={2} opacity={0.4} />)}
        {Array.from({length: 9}, (_, i) => <path key={i}
          d={`M-480 ${top + 70 + i * 34} Q300 ${top + 62 + i * 34} 640 ${top + 74 + i * 34} T1760 ${top + 68 + i * 34}`}
          fill="none" stroke={i % 2 ? tone.deep : tone.rim} strokeWidth={i % 2 ? 2.4 : 1.4} opacity={i % 2 ? 0.28 : 0.16} />)}
        <path d={[440, 600, 780, 925].map((x, i) => `M${x} ${top + 40} l${6 - i * 3} 28 l${-4 + i * 2} 24 l7 30 l-5 32`).join(" ")}
          fill="none" stroke={tone.deep} strokeWidth={2} opacity={0.6} strokeLinecap="round" />
      </g>
      <path d={topLine} fill="none" stroke={tone.rim} strokeWidth={tone.night ? 3.2 : 2.6} opacity={tone.night ? 0.8 : 0.6} />
      <Stones x0={420} x1={880} y0={top + 14} y1={top + 36} n={14} size={0.45} colour={tone.deep} light={tone.lit} seed="sm-st" />
      <Grass x0={410} x1={480} y={top + 4} n={3} colour={mix(p.cloth.olive, p.deep, 0.45)} tip={mix(p.cloth.olive, p.honey, 0.4)} t={t} seed="sm-g1" h={20} />
      <Grass x0={820} x1={890} y={top + 5} n={3} colour={mix(p.cloth.olive, p.deep, 0.45)} tip={mix(p.cloth.olive, p.honey, 0.4)} t={t} seed="sm-g2" h={20} />
      {children}
    </Layer>
    <NearClouds id="sm-near" cam={cam} time={time} t={t} />
    <OutdoorVignette id="sm-vig" time={time} />
  </>;
}

/* ---------- Cliff over the sea ---------- */

function Surf({t, x, y, w, foam, seed}: {t: number; x: number; y: number; w: number; foam: string; seed: string}) {
  return <g>
    {Array.from({length: 7}, (_, i) => {
      const cx = x + (i / 6) * w + 8 * Math.sin(t * 1.2 + i);
      const r = 14 + 14 * random(`${seed}${i}`) + 5 * Math.sin(t * 1.7 + i * 2);
      return <ellipse key={i} cx={cx} cy={y + 4 * Math.sin(t * 1.3 + i)} rx={r * 1.6} ry={r * 0.32} fill={foam} opacity={0.6} />;
    })}
  </g>;
}

function CliffOverSea({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const tone = toneOf(p, time);
  const tint = paint(p, time);
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const foam = L.night ? "#ffffff" : mix(p.cloth.white, horizon, 0.12);
  const HZ = 350, lip = GROUND - 8, FOOT = 704;
  const edge = `M-480 ${lip + 14} Q-200 ${lip + 6} 100 ${lip} T520 ${lip - 2} T860 ${lip} L900 ${lip + 6} L930 ${lip + 30} L912 ${lip + 62} L944 ${FOOT - 10} L920 ${FOOT} L560 ${FOOT + 5} L120 ${FOOT - 3} L-480 ${FOOT + 2} Z`;
  return <>
    <Layer cam={cam} depth={0}><Heaven p={p} time={time} t={t} id="cs" horizon={HZ} clouds={5} /></Layer>
    <Layer cam={cam} depth={0.2}>
      <FarRange seed="cs-a" x0={1000} x1={1760} base={HZ + 3} amp={85} colour={tone.mid} haze={tone.haze} mist={0.74} crest={tone.rim}
        env={(x) => Math.max(0, Math.min(1, (x - 1000) / 380))} />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <WaterBody id="cs-sea" p={p} time={time} t={t} horizon={HZ} bottom={800} strokes={110} drift={1.2} />
      <SunGlitter id="cs-gl" time={time} t={t} x={SUN_X} y0={HZ + 4} y1={640} width={440} count={90} />
      <Haze id="cs-hz2" y={HZ + 70} h={70} colour={L.haze} opacity={0.35} />
    </Layer>
    <Layer cam={cam} depth={0.75}>
      {/* Stacks of rock out in the water, white at the foot. */}
      <Massif id="cs-stack" seed="cs-st" x0={1060} x1={1240} base={520} amp={150} tone={tone} bottom={530} hazeAmount={0.1} jag={0.7}
        env={(x) => Math.sin(Math.PI * Math.max(0, Math.min(1, (x - 1060) / 180)))} />
      <Surf t={t} x={1040} y={528} w={220} foam={foam} seed="cs-s1" />
    </Layer>
    <Layer cam={cam} depth={1}>
      <defs><clipPath id="cs-cliff"><path d={edge} /></clipPath></defs>
      <path d={edge} fill={tone.shade} />
      <g clipPath="url(#cs-cliff)">
        <path d={`M-480 ${lip + 14} Q-200 ${lip + 6} 100 ${lip} T520 ${lip - 2} T860 ${lip} L900 ${lip + 6} L1000 ${lip + 6} L1000 ${lip + 40} L-480 ${lip + 40} Z`} fill={tone.lit} />
        <path d={`M-480 ${lip + 40} H1000 V${lip + 120} H-480 Z`} fill={tone.mid} />
        {Array.from({length: 8}, (_, i) => <path key={i}
          d={`M-480 ${lip + 56 + i * 26} Q300 ${lip + 48 + i * 26} 900 ${lip + 60 + i * 26}`} fill="none"
          stroke={i % 2 ? tone.deep : tone.rim} strokeWidth={i % 2 ? 2.4 : 1.4} opacity={i % 2 ? 0.25 : 0.14} />)}
        <path d={[-60, 210, 470, 700, 860].map((x, i) => `M${x} ${lip + 30} l${5 - i} 26 l${-5 + i * 2} 26 l${6} 30 l${-4} 28`).join(" ")}
          fill="none" stroke={tone.deep} strokeWidth={2.2} opacity={0.55} strokeLinecap="round" />
        {/* The face drops to the water and the surf works at its foot. */}
        <path d={`M840 ${lip + 40} L900 ${lip + 60} L925 ${lip + 200} L960 960 L820 960 Z`} fill={tone.deep} opacity={0.35} />
        <rect x={-480} y={FOOT - 26} width={1500} height={30} fill={tone.deep} opacity={0.35} />
      </g>
      <path d={`M-480 ${lip + 14} Q-200 ${lip + 6} 100 ${lip} T520 ${lip - 2} T860 ${lip} L900 ${lip + 6}`} fill="none" stroke={tone.rim} strokeWidth={2.6} opacity={tone.night ? 0.55 : 0.6} />
      <Stones x0={-440} x1={840} y0={lip + 8} y1={lip + 50} n={22} size={0.5} colour={tone.deep} light={tone.lit} seed="cs-stn" />
      <Grass x0={-400} x1={870} y={lip + 8} n={30} colour={mix(p.cloth.olive, p.deep, 0.4)} tip={mix(p.cloth.olive, p.honey, 0.4)} t={t} seed="cs-g" h={22} sway={1.4} jitterY={4} />
      <Shrub x={-20} y={lip + 16} s={1.1} p={p} time={time} seed="cs-s1" />
      <Shrub x={760} y={lip + 6} s={0.8} p={p} time={time} seed="cs-s2" />
      <Rocks tone={tone} pieces={[[90, lip + 30, 80, 40], [800, lip + 8, 56, 30]]} />
      <Surf t={t + 1} x={-420} y={FOOT + 4} w={1320} foam={foam} seed="cs-s2" />
      <Surf t={t + 2} x={800} y={FOOT - 4} w={260} foam={foam} seed="cs-s3" />
      <path d={`M-480 ${FOOT + 6} Q-100 ${FOOT + 1} 300 ${FOOT + 5} T1000 ${FOOT + 3}`} fill="none" stroke={foam} strokeWidth={6} opacity={0.8} strokeDasharray="40 16 18 22" strokeDashoffset={-t * 12} strokeLinecap="round" />
      {children}
    </Layer>
    <NearFrame id="cs-near" cam={cam} t={t} p={p} time={time} kind="rocks" />
    <OutdoorVignette id="cs-vig" time={time} />
  </>;
}

/* ---------- Rocky shore ---------- */

function RockyShore({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const tone = toneOf(p, time);
  const tint = paint(p, time);
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const foam = L.night ? "#ffffff" : mix(p.cloth.white, horizon, 0.12);
  const HZ = 340;
  const reef: [number, number, number, number][] = [[170, 470, 150, 80], [470, 440, 90, 46], [880, 460, 130, 66], [1140, 448, 100, 54]];
  const slab = tint(mix(p.stone, p.shadow, 0.28));
  return <>
    <Layer cam={cam} depth={0}><Heaven p={p} time={time} t={t} id="rs" horizon={HZ} clouds={5} /></Layer>
    <Layer cam={cam} depth={0.2}>
      <Massif id="rs-head" seed="rs-h" x0={-480} x1={460} base={HZ + 12} amp={130} tone={tone} hazeAmount={0.55} detail={0}
        env={(x) => Math.max(0, Math.min(1, (460 - x) / 700))} />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <WaterBody id="rs-sea" p={p} time={time} t={t} horizon={HZ} bottom={780} strokes={110} drift={1.5} />
      <SunGlitter id="rs-gl" time={time} t={t} x={SUN_X} y0={HZ + 4} y1={520} width={400} count={70} />
      {/* Swells that break white along the reef. */}
      {[0, 1, 2, 3, 4].map((i) => {
        const y = 400 + i * 24 + 5 * Math.sin(t * 0.9 + i), x = ((i * 410 + t * 16) % 1700) - 300;
        return <path key={i} d={`M${x} ${y} q40 -16 80 -2 t80 -2 t60 4`} fill="none" stroke={foam} strokeWidth={3 + i * 0.6} strokeLinecap="round" opacity={0.45} />;
      })}
    </Layer>
    <Layer cam={cam} depth={0.85}>
      {reef.map(([x, y, w, h], i) => <g key={i}>
        <Rocks tone={tone} pieces={[[x, y, w, h]]} />
        <ellipse cx={x} cy={y + 2} rx={w * 0.78 + 8 * Math.sin(t * 1.5 + i)} ry={6 + 2 * Math.sin(t * 2 + i)} fill={foam} opacity={0.75} />
        <ellipse cx={x + w * 0.2} cy={y - h - 6 - 8 * Math.max(0, Math.sin(t * 1.1 + i * 2))} rx={w * 0.2} ry={7 + 6 * Math.max(0, Math.sin(t * 1.1 + i * 2))} fill={foam}
          opacity={0.55 * Math.max(0, Math.sin(t * 1.1 + i * 2))} />
      </g>)}
    </Layer>
    <Layer cam={cam} depth={1}>
      {/* A shelf of dark wet rock the figures stand on, running down to the water. */}
      <Bench id="rs-bench" seed="rs-bench" top={566} tone={{...tone, lit: slab, mid: mix(slab, tone.shade, 0.4)}} rough={26} />
      <path d={Array.from({length: 33}, (_, i) => `${i ? "L" : "M"}${-480 + i * 70} ${566 + 4 * Math.sin(i * 1.3 + t * 1.2) - 8 + (random(`rsf${i}`) - 0.5) * 8}`).join(" ")}
        fill="none" stroke={foam} strokeWidth={7} opacity={0.75} strokeLinecap="round" strokeDasharray="38 16 12 20" strokeDashoffset={-t * 10} />
      {/* Slab joints, tide pools that hold the sky, barnacles and weed. */}
      <path d="M-300 640 L100 618 L300 650 M400 700 L700 640 L1000 676 M1100 622 L1300 660" fill="none" stroke={tone.deep} strokeWidth={3} opacity={0.45} strokeLinecap="round" />
      {[[240, 690, 90], [840, 664, 70], [1130, 704, 100]].map(([x, y, w], i) => <g key={i}>
        <ellipse cx={x} cy={y} rx={w} ry={w * 0.16} fill={mix(tone.horizon, tone.deep, 0.35)} />
        <ellipse cx={x - w * 0.15} cy={y - 2} rx={w * 0.6} ry={w * 0.07} fill={mix(tone.horizon, "#ffffff", 0.4)} opacity={0.55} />
      </g>)}
      <Stones x0={-440} x1={1700} y0={610} y1={750} n={50} size={0.65} colour={tone.deep} light={tone.lit} seed="rs-st" />
      <path d="M520 650 q10 -22 22 0 q10 -20 20 0 M-60 710 q12 -24 24 0 q12 -22 26 2" fill="none" stroke={mix(p.deep, p.night, 0.45)} strokeWidth={5} opacity={0.6} strokeLinecap="round" />
      <Rocks tone={tone} pieces={[[30, 660, 160, 90], [1190, 676, 200, 112], [700, 740, 80, 34]]} />
      {children}
    </Layer>
    <NearFrame id="rs-near" cam={cam} t={t} p={p} time={time} kind="rocks" />
    <OutdoorVignette id="rs-vig" time={time} />
  </>;
}

/* ---------- Sea crossing, from the sky ---------- */

function SeaCrossing({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const tone = toneOf(p, time);
  const HZ = 420;
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={time} t={t} id="sx" sunX={SUN_X} sunY={sunY(time) + 40} />
      <SunGlow id="sx" time={time} x={SUN_X} y={sunY(time) + 40} t={t} />
      <Cumulus time={time} t={t} count={5} y={70} seed="sx-cu" opacity={0.85} />
      <Haze id="sx-hz" y={HZ + 8} h={110} colour={L.haze} opacity={0.55} />
    </Layer>
    <Layer cam={cam} depth={0.2}>
      {/* A far coast and a small island on the rim of the world. */}
      <FarRange seed="sx-c" x0={-100} x1={820} base={HZ + 3} amp={52} colour={tone.mid} haze={tone.haze} mist={0.8} crest={tone.rim}
        env={(x) => Math.sin(Math.PI * Math.max(0, Math.min(1, (x + 100) / 920)))} />
      <FarRange seed="sx-i" x0={1020} x1={1260} base={HZ + 3} amp={20} colour={tone.mid} haze={tone.haze} mist={0.85}
        env={(x) => Math.sin(Math.PI * Math.max(0, Math.min(1, (x - 1020) / 240)))} />
    </Layer>
    <Layer cam={cam} depth={0.45}>
      <WaterBody id="sx-sea" p={p} time={time} t={t} horizon={HZ} bottom={800} strokes={150} drift={2} deepen={0.7} />
      <SunGlitter id="sx-gl" time={time} t={t} x={SUN_X} y0={HZ + 4} y1={700} width={520} count={110} />
      {/* Shadows of clouds drifting over the water. */}
      {[0, 1, 2].map((i) => <ellipse key={i} cx={((i * 560 + t * 22) % 1900) - 300} cy={520 + i * 60} rx={170 + i * 40} ry={22 + i * 8}
        fill={mix(p.night, p.deep, 0.5)} opacity={L.night ? 0.12 : 0.2} />)}
      <Haze id="sx-hz2" y={HZ + 90} h={80} colour={L.haze} opacity={0.35} />
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <NearClouds id="sx-near" cam={cam} time={time} t={t} />
    <OutdoorVignette id="sx-vig" time={time} />
  </>;
}

const SHORE_NOTE = "Painted flat-vector place; follows the time of day and the mood grades.";

export const TERRAIN_PLACES: Record<string, Setting> = {
  "sandy-shore": {
    ground: GROUND, eras: [...OLD, "modern"], name: "Sandy Shore", tags: ["shore", "sand", "beach", "sea", "coast", "gathering"],
    description: "A wide sandy beach with wet sand, foam and waves lapping at the water's edge, rocks and shells on the sand and the sea to the horizon. Room for a row of figures standing on the sand: an army or crowd gathered by the sea, a landing, a farewell, a quiet sit on the beach. No boat. " + SHORE_NOTE,
    Draw: SandyShore,
  },
  "rocky-mountain": {
    ground: GROUND, eras: [...OLD, "modern"], name: "Rocky Mountain", tags: ["mountains", "rock", "crag", "cliffs", "journey"],
    description: "Rugged bare mountainside: tall layered rock walls with cracks and strata, a lit side and a shaded side, scree slopes, sparse shrubs and hazy far ranges between. A ledge to walk and stand on. For a climb, a mountain pass, hermits and monkeys on crags, rocky wilderness.",
    Draw: RockyMountain,
  },
  "mountain-summit": {
    ground: GROUND, eras: [...OLD, "modern"], name: "Mountain Summit", tags: ["mountains", "peak", "summit", "rock", "flight"],
    description: "The flat rocky top of a peak a hero can stand on, with crags to either side and the sea, clouds and far ranges a long way below. For 'climbed to the peak', 'stood on the mountain', a leap or a call from the top of the world.",
    Draw: MountainSummit,
  },
  "cliff-over-sea": {
    ground: GROUND, eras: [...OLD, "modern"], name: "Cliff over the Sea", tags: ["cliff", "sea", "coast", "edge", "rock"],
    description: "A grassy cliff top with an edge that drops to the sea far below, rock stacks and surf at the foot, the sea to the horizon. For standing at the edge, looking out over the water, a leap from a cliff, a lookout.",
    Draw: CliffOverSea,
  },
  "rocky-shore": {
    ground: GROUND, eras: [...OLD, "modern"], name: "Rocky Shore", tags: ["shore", "rock", "boulders", "sea", "coast", "surf"],
    description: "A shelf of dark wet rock and boulders where the waves break in white surf, tide pools, weed and a rocky headland beyond. For a stormy landing, a rough coast, crossing the rocks at the water's edge.",
    Draw: RockyShore,
  },
  "sea-crossing": {
    ground: 760, eras: [...OLD, "modern"], name: "Sea Crossing", tags: ["sea", "sky", "flight", "ocean", "crossing"], water: true,
    description: "A wide open sea seen from the sky, with a far coast on the rim of the world, sun glitter, cloud shadows and clouds close by. Figures fly or leap through it. For a flying leap across the ocean, an aerial crossing, a long flight over the sea.",
    Draw: SeaCrossing,
  },
};
