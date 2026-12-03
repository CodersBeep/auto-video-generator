import {Hoofed, isHoofed} from "./Hoofed";
import React from "react";
import {CostumeHem, PatternContext, patternFill} from "../style/patterns";
import {EMOTIONS, type LookSpec} from "../spec/schema";
import {hoverBody, type ActorState} from "../engine/timeline";
import {type Palette, cloth, mix} from "../world/palette";
import {type Body, type Joints, type Point, blend, joints} from "./body";
import {FLYER_SCALE, Flyer, FoldedWing} from "./Flyer";
import {propShape} from "../world/props";
import {Raven} from "./Raven";
import {AnimalHead, ProfileElephantHead, ProfileFace, ProfileMonkeyHead, furOf, type ProfileExpression} from "./AnimalHeads";
import {Creatures} from "./Creatures";
import {Monster} from "./Monsters";
import {ExtraArms, Serpent, Tail, monkeyFur, mythHeadwear} from "./Myth";

/**
 * Characters in the flat Icarus style: no outlines, shading by darker shapes, one palette.
 * The skeleton (body.ts) gives joint positions; this file dresses them.
 */

type Garment = {
  sleeve: "none" | "short" | "long";
  legs: "skin" | "trousers";
  trousers?: string; // palette colour; defaults to the outfit colour
  skirt: number; // hem as a share of leg length, 0 for none
  flare: number;
  belt: boolean;
};

const GARMENTS: Record<string, Garment> = {
  tunic: {sleeve: "short", legs: "skin", skirt: 0.42, flare: 0.8, belt: true},
  robe: {sleeve: "long", legs: "skin", skirt: 0.97, flare: 1, belt: true},
  dress: {sleeve: "short", legs: "skin", skirt: 0.86, flare: 1.4, belt: true},
  sari: {sleeve: "short", legs: "skin", skirt: 0.97, flare: 1, belt: false},
  armour: {sleeve: "none", legs: "skin", skirt: 0.36, flare: 0.9, belt: true},
  suit: {sleeve: "long", legs: "trousers", skirt: 0, flare: 0, belt: false},
  jacket: {sleeve: "long", legs: "trousers", trousers: "ink", skirt: 0, flare: 0, belt: false},
  coat: {sleeve: "long", legs: "trousers", trousers: "ink", skirt: 0.62, flare: 0.8, belt: false},
  uniform: {sleeve: "long", legs: "trousers", skirt: 0, flare: 0, belt: true},
  spacesuit: {sleeve: "long", legs: "trousers", skirt: 0, flare: 0, belt: true},
  casual: {sleeve: "short", legs: "trousers", trousers: "denim", skirt: 0, flare: 0, belt: false},
};

type Face = Omit<ProfileExpression, "blink">;

const neutral: Face = {eye: 1, arc: 0, ring: 0, brow: 0, raise: 0, browOpacity: 0, curve: 0, open: 0, mouthOpacity: 0};
const FACES = {
  neutral,
  happy: {...neutral, arc: 1, curve: 0.85, mouthOpacity: 0.85},
  sad: {...neutral, eye: 0.85, brow: -0.18, browOpacity: 0.9, curve: -0.85, mouthOpacity: 0.9},
  angry: {...neutral, eye: 0.8, brow: 0.24, raise: -0.05, browOpacity: 1, mouthOpacity: 0.8},
  shock: {...neutral, eye: 1.28, ring: 1, raise: 0.12, browOpacity: 0.9, open: 1, mouthOpacity: 1},
  fear: {...neutral, eye: 1.14, ring: 0.8, brow: -0.12, raise: 0.06, browOpacity: 0.8, curve: -0.15, open: 0.68, mouthOpacity: 0.95},
  curious: {...neutral, eye: 1.09, brow: -0.05, raise: 0.055, browOpacity: 0.42},
  determined: {...neutral, eye: 0.84, brow: 0.08, raise: -0.02, browOpacity: 0.55, mouthOpacity: 0.48},
  smug: {...neutral, eye: 0.62, curve: 0.48, mouthOpacity: 0.72},
  laughing: {...neutral, arc: 1, curve: 1, open: 0.55, mouthOpacity: 1},
} satisfies Record<typeof EMOTIONS[number], Face>;

function faceAt(emotion: string): Face {
  return Object.hasOwn(FACES, emotion) ? FACES[emotion as keyof typeof FACES] : neutral;
}

const mixFace = (a: Face, b: Face, progress: number): Face => {
  const result = {...a};
  for (const key of Object.keys(a) as (keyof Face)[]) {
    result[key] += (b[key] - a[key]) * progress;
  }
  return result;
};

const line = (a: Point, b: Point, c: Point) => `M${a.x} ${a.y} L${b.x} ${b.y} L${c.x} ${c.y}`;
const seg = (a: Point, b: Point) => `M${a.x} ${a.y} L${b.x} ${b.y}`;
const lerpP = (a: Point, b: Point, p: number): Point => ({x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p});

/**
 * A tapered translucent streak along a path, thin at its start and full width at the end: the blur a fast swing leaves.
 * Drawn as one polygon from the path's normals.
 */
function Streak({points, width, colour, opacity}: {points: Point[]; width: number; colour: string; opacity: number}) {
  const n = points.length;
  const left: Point[] = [], right: Point[] = [];
  points.forEach((pt, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const half = (width / 2) * (i / (n - 1)) ** 1.3;
    left.push({x: pt.x - ((b.y - a.y) / len) * half, y: pt.y + ((b.x - a.x) / len) * half});
    right.push({x: pt.x + ((b.y - a.y) / len) * half, y: pt.y - ((b.x - a.x) / len) * half});
  });
  const d = [...left, ...right.reverse()].map((pt, i) => `${i ? "L" : "M"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ");
  return <path d={`${d} Z`} fill={colour} opacity={opacity} />;
}

function Limb({path, colour, width, arm}: {path: string; colour: string; width: number; arm?: "front" | "back"}) {
  return <path data-arm={arm} d={path} stroke={colour} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
}

/** Point a share of the way down a leg (hip → knee → ankle). */
function alongLeg(body: Body, hip: Point, knee: Point, ankle: Point, share: number): Point {
  const d = share * (body.thigh + body.shin);
  if (d <= body.thigh) return lerpP(hip, knee, d / body.thigh);
  return lerpP(knee, ankle, Math.min(1, (d - body.thigh) / body.shin));
}

const MATERIAL_COLOUR: Record<string, string> = {stone: "#a9aaa6", gold: "#e2b441"};

/** A figure turned to stone or gold: skin, clothes and hair all take the material, keeping a trace of their own tone. */
function materialised(look: LookSpec, p: Palette): {look: LookSpec; p: Palette} {
  const target = MATERIAL_COLOUR[look.material];
  if (!target) return {look, p};
  const toward = (c: string) => mix(c, target, 0.88);
  const skins = Object.fromEntries(Object.entries(p.skin).map(([k, v]) => [k, toward(v)]));
  return {
    look: {...look, colour: toward(cloth(p, look.colour)), accent: toward(cloth(p, look.accent)),
      hair_colour: toward(cloth(p, look.hair_colour))},
    p: {...p, skin: skins},
  };
}

/** Speed lines trailing behind a fast mover: tapered streaks at a few heights, opposite to where it is heading. */
function SpeedLines({state, p, height, fly}: {state: ActorState; p: Palette; height: number; fly: boolean}) {
  // Local x points where the actor faces; the actor moves toward world `blurDir`, so the trail is on the other side.
  const side = -state.blurDir * state.facing;
  const len = (fly ? 90 : 130) * (0.5 + state.blur);
  const lines = fly ? [-34, -12, 10, 30] : [0.18, 0.4, 0.6, 0.82].map((h) => -h * height);
  return (
    <g opacity={0.55 * Math.min(1, state.blur * 1.5)}>
      {lines.map((y, i) => {
        const x0 = side * ((fly ? 30 : 34) + 12 * (i % 2)), x1 = x0 + side * len * (0.7 + 0.3 * ((i * 7) % 3) / 2);
        const w = (fly ? 3 : 4) * (1 - 0.15 * i % 3);
        return <path key={i} d={`M${x0} ${y - w} L${x1} ${y} L${x0} ${y + w} Z`} fill={p.bone} />;
      })}
    </g>
  );
}

/** Places, sizes, tilts and shakes an actor, then draws the rig for its mode. */
export function Person({look: given, state, p: palette, t}: {look: LookSpec; state: ActorState; p: Palette; t: number}) {
  const patch = state.eyePatch ?? given.eye_patch;
  const attachments = patch === undefined ? given.attachments : [
    ...given.attachments.filter(item => item !== "eye-patch"), ...(patch ? ["eye-patch" as const] : []),
  ];
  const costume = state.costume ?? given.costume ?? [];
  const outfit = costume.includes("dress") ? "dress" : costume.includes("robe") ? "robe"
    : costume.includes("armour") ? "armour" : given.outfit;
  const {look, p} = materialised({...given, attachments, outfit,
    colour: costume.includes("dress") ? "white" : given.colour,
    headwear: costume.includes("veil") ? "none" : given.headwear}, palette);
  state = {...state, costume};
  const animal = state.form ?? given.rig;
  if (isHoofed(animal)) {
    return <g transform={`translate(${state.x} ${state.y}) rotate(${state.tilt}) scale(${state.facing * state.scale} ${state.scale})`}>
      <Hoofed kind={animal} stride={Math.sin(state.gaitPhase) * state.gaitAmount} />
    </g>;
  }
  if (state.form === "wolf") return <Creatures kind="wolf" state={state} p={p} t={t} />;
  if (state.form === "falcon" || state.form === "eagle" || state.form === "bird" || state.form === "swan") {
    return <Raven state={state} p={p} t={t} />;
  }
  if (state.form) {
    const shape = propShape(state.form === "horse" ? "horse-form" : state.form);
    return <g transform={`translate(${state.x} ${state.y}) scale(${state.facing * state.scale} ${state.scale})`}>
      <shape.Draw p={p} t={t} open={() => 0} era="ancient" />
    </g>;
  }
  if (look.rig === "raven") return <Raven state={state} p={p} t={t} />;
  if (look.rig === "cyclops" || look.rig === "stone-golem" || look.rig === "giant-spider" || look.rig === "griffin") {
    return <Monster rig={look.rig} state={state} p={p} t={t} />;
  }
  if (look.rig === "wolf" || look.rig === "wyvern" || look.rig === "dog") {
    return <Creatures kind={look.rig} state={state} p={p} t={t} />;
  }
  const shake = state.shake * 9;
  const dx = shake * Math.sin(t * 61), dy = shake * Math.sin(t * 47 + 1);
  if (state.mode === "fly" && state.flight === "fast") {
    const size = FLYER_SCALE * state.scale * (look.rig === "child" ? 0.75 : 1);
    return (
      <g transform={`translate(${state.x + dx} ${state.y + dy}) rotate(${state.tilt}) scale(${state.facing * size} ${size})`}>
        {state.blur > 0.05 && <SpeedLines state={state} p={p} height={0} fly />}
        <Flyer look={look} state={state} p={p} t={t} />
      </g>
    );
  }
  const hovering = state.mode === "fly";
  state = hoverBody(state);
  const lie = state.pose.lie;
  // Squash and stretch about the feet: a landing flattens and widens the body, a launch stretches it.
  const sq = Math.max(-0.5, Math.min(0.6, state.squash));
  const sx = 1 + 0.22 * sq, sy = 1 - 0.24 * sq;
  const height = state.body.thigh + state.body.shin + state.body.torso;
  return (
    <g transform={`translate(${state.x + dx} ${state.y + dy}) rotate(${state.tilt}) scale(${state.facing * state.scale * sx} ${state.scale * sy})`}>
      {state.blur > 0.05 && <SpeedLines state={state} p={p} height={height} fly={false} />}
      {!hovering && <ellipse cx={0} cy={2} rx={46 + 60 * lie} ry={8} fill={p.shadow} opacity={0.25} />}
      <g transform={`translate(${-40 * lie} ${-state.body.hips * lie}) rotate(${-90 * lie})`}>
        <Standing look={look} state={state} p={p} t={t} />
      </g>
    </g>
  );
}

function Standing({look, state, p, t}: {look: LookSpec; state: ActorState; p: Palette; t: number}) {
  const body = state.body;
  const j: Joints = joints(body, state.pose);
  const garment = GARMENTS[look.outfit];
  const skin = look.head === "monkey" ? monkeyFur(p) : look.head !== "human" && look.head !== "elephant" ? furOf(look.head, p) : p.skin[look.skin];
  const skinShade = mix(skin, p.shadow, 0.28);
  const top = cloth(p, look.colour);
  const {tradition, scope} = React.useContext(PatternContext);
  const fabric = look.material === "flesh" && look.outfit !== "armour" && look.outfit !== "spacesuit" ? tradition : undefined;
  const fabricFill = (part: "body" | "skirt" | "band", colour: string) => patternFill(fabric, look.role, part, colour, scope);
  const topShade = mix(top, p.shadow, 0.3);
  const accent = cloth(p, look.accent);
  const trousers = cloth(p, garment.trousers ?? look.colour);
  const legColour = garment.legs === "trousers" ? trousers : skin;
  const legShade = mix(legColour, p.shadow, 0.3);
  const shoe = look.outfit === "spacesuit" ? mix(top, p.ink, 0.2) : p.ink;
  const hairColour = cloth(p, look.rig === "elder" && look.hair_colour === "night" ? "grey" : look.hair_colour);

  const breathe = Math.sin(t * 2.1 + state.id.length * 0.73) * (2.1 - state.gaitAmount);
  // Hair and cloth lag behind the body: they trail opposite to its local velocity and swing on when it stops.
  const forward = (state.vx * state.facing) / state.scale;
  const trail = Math.max(-14, Math.min(14, -forward * 0.04));
  const shoulderF = {x: j.shoulder.x + 4, y: j.shoulder.y + 4 + breathe};
  const shoulderB = {x: j.shoulder.x - 6, y: j.shoulder.y + 4 + breathe};

  const arm = (front: boolean) => {
    const s = front ? shoulderF : shoulderB, e = front ? j.elbowF : j.elbowB, h = front ? j.handF : j.handB;
    const bare = front ? skin : skinShade;
    const sleeveColour = front ? top : topShade;
    const w = body.arm;
    const sleeveEnd = lerpP(s, e, 0.6);
    const cuffStart = lerpP(e, h, 0.35), cuffEnd = lerpP(e, h, 0.85);
    return (
      <g>
        <Limb arm={front ? "front" : "back"} path={line(s, e, h)}
          colour={garment.sleeve === "long" ? sleeveColour : bare} width={w} />
        {garment.sleeve === "short" && <line x1={s.x} y1={s.y} x2={sleeveEnd.x} y2={sleeveEnd.y}
          stroke={sleeveColour} strokeWidth={w + 3} strokeLinecap="round" />}
        {look.outfit === "armour" && <line x1={cuffStart.x} y1={cuffStart.y} x2={cuffEnd.x} y2={cuffEnd.y}
          stroke={mix(accent, p.shadow, front ? 0 : 0.3)} strokeWidth={w + 2} strokeLinecap="round" />}
        <circle cx={h.x} cy={h.y} r={w * 0.62} fill={bare} />
      </g>
    );
  };
  const leg = (front: boolean) => {
    const knee = front ? j.kneeF : j.kneeB, ankle = front ? j.ankleF : j.ankleB;
    const colour = front ? legColour : legShade;
    return (
      <g>
        <Limb path={line(j.hip, knee, ankle)} colour={colour} width={body.limb} />
        {look.outfit === "armour" && <Limb path={seg(lerpP(knee, ankle, 0.15), lerpP(knee, ankle, 0.85))}
          colour={mix(accent, p.shadow, front ? 0 : 0.3)} width={body.limb + 2} />}
        <ellipse cx={ankle.x + 7} cy={ankle.y + 2} rx={body.limb * 0.95} ry={body.limb * 0.45}
          fill={front ? shoe : mix(shoe, p.shadow, 0.3)} />
      </g>
    );
  };

  // Skirt, robe or coat tails: from the waist to a hem across both legs, so it swings with the stride.
  let skirt: React.ReactNode = null;
  if (garment.skirt > 0) {
    const hemF = alongLeg(body, j.hip, j.kneeF, j.ankleF, garment.skirt);
    const hemB = alongLeg(body, j.hip, j.kneeB, j.ankleB, garment.skirt);
    const front = hemF.x >= hemB.x ? hemF : hemB, back = hemF.x >= hemB.x ? hemB : hemF;
    const flare = (body.hips * 0.55 + garment.skirt * 12) * garment.flare * (1 + 0.4 * state.blur);
    const waistF = {x: j.hip.x + body.hips + body.belly * 0.4, y: j.hip.y - 6};
    const waistB = {x: j.hip.x - body.hips, y: j.hip.y - 6};
    const colour = look.outfit === "armour" ? accent : top;
    const hemFront = {x: front.x + flare + trail, y: front.y}, hemBack = {x: back.x - flare + trail, y: back.y};
    skirt = (
      <g>
        <path fill={fabricFill("skirt", colour)} d={`M${waistB.x} ${waistB.y} L${waistF.x} ${waistF.y}
          Q${front.x + flare * 0.7} ${(waistF.y + front.y) / 2} ${hemFront.x} ${hemFront.y}
          L${hemBack.x} ${hemBack.y} Q${back.x - flare * 0.6} ${(waistB.y + back.y) / 2} ${waistB.x} ${waistB.y} Z`} />
        {look.outfit === "armour"
          ? [0.2, 0.4, 0.6, 0.8].map((f) => {
              const a = lerpP(waistB, waistF, f), b = lerpP(hemBack, hemFront, f);
              return <path key={f} d={seg(a, b)} stroke={mix(accent, p.shadow, 0.35)} strokeWidth={2.5} />;
            })
          : <path fill={topShade} opacity={0.5} d={`M${(waistB.x + waistF.x) / 2} ${waistB.y} L${waistF.x} ${waistF.y}
              Q${front.x + flare * 0.7} ${(waistF.y + front.y) / 2} ${hemFront.x} ${hemFront.y}
              L${(front.x + back.x) / 2 + 4} ${(front.y + back.y) / 2} Z`} />}
        {fabric && <CostumeHem from={hemBack} to={hemFront} fill={fabricFill("band", accent)} />}
      </g>
    );
  }

  // Torso drawn in its own frame: hips at the origin, shoulders up the -y axis.
  const T = body.torso, C = body.chest, H = body.hips, B = body.belly;
  const torsoColour = look.outfit === "armour" ? cloth(p, look.colour === "clay" ? "bronze" : look.colour) : top;
  const torso = (
    <g transform={`translate(${j.hip.x} ${j.hip.y + breathe * 0.3}) rotate(${j.lean})`}>
      <path fill={fabricFill("body", torsoColour)} d={`M${-H} 0 L${H + B * 0.3} 0 C${H + B} ${-T * 0.3} ${C + B * 0.5} ${-T * 0.62} ${C * 0.85} ${-T}
        L${-C * 0.9} ${-T} C${-C * 1.02} ${-T * 0.6} ${-H} ${-T * 0.3} ${-H} 0 Z`} />
      <path fill={mix(torsoColour, p.shadow, 0.3)} opacity={0.45} d={`M${-H} 0 L${-H * 0.2} 0 L${-C * 0.3} ${-T}
        L${-C * 0.9} ${-T} C${-C * 1.02} ${-T * 0.6} ${-H} ${-T * 0.3} ${-H} 0 Z`} />
      {garment.belt && <path d={`M${-H - 1} -6 L${H + B * 0.35 + 1} -6`} stroke={look.outfit === "spacesuit" ? p.ink : fabricFill("band", accent)}
        strokeWidth={6} />}
      {look.outfit === "sari" && <path fill={fabricFill("skirt", accent)} opacity={0.9} d={`M${-C * 0.9} ${-T} L${-C * 0.2} ${-T}
        L${H + B * 0.3} ${-T * 0.25} L${H * 0.6} -4 Z`} />}
      {look.outfit === "robe" && <path d={`M${-C * 0.6} ${-T} L${H + B * 0.3} ${-T * 0.15}`} stroke={fabricFill("band", accent)} strokeWidth={9} />}
      {(look.outfit === "suit" || look.outfit === "jacket" || look.outfit === "coat") && (
        <g>
          <path fill={p.bone} d={`M${C * 0.3} ${-T} L${C * 0.85} ${-T} L${C * 0.7} ${-T * 0.7} Z`} />
          {look.outfit === "suit" && <path fill={accent} d={`M${C * 0.62} ${-T * 0.95} L${C * 0.74} ${-T * 0.95}
            L${C * 0.78} ${-T * 0.45} L${C * 0.64} ${-T * 0.5} Z`} />}
        </g>
      )}
      {look.outfit === "uniform" && [0.3, 0.5, 0.7].map((f) => <circle key={f} cx={C * 0.72} cy={-T * f} r={2.6} fill={accent} />)}
      {look.outfit === "spacesuit" && <rect x={-C * 0.2} y={-T * 0.7} width={C * 0.8} height={T * 0.3} rx={4} fill={accent} />}
      {state.costume?.includes("necklace") && <g transform={`translate(${C * 0.2} ${-T}) scale(${C / 22})`}>
        <path d="M-17 4 Q1 36 17 4" fill="none" stroke="#dda63d" strokeWidth={4} />
        <path d="M0 18 6 24 0 33 -6 24 Z" fill="#ffce64" stroke="#b87823" strokeWidth={2} />
      </g>}
      {look.outfit === "armour" && <path d={`M${-C * 0.6} ${-T * 0.62} Q${C * 0.3} ${-T * 0.52} ${C + B * 0.3} ${-T * 0.66}`}
        stroke={mix(torsoColour, p.shadow, 0.35)} strokeWidth={3} fill="none" />}
    </g>
  );

  return (
    <g>
      {state.costume?.includes("cloak") && <g transform={`translate(${j.shoulder.x} ${j.shoulder.y}) rotate(${j.lean})`}>
        <path d="M7 -6 Q-24 -14 -35 9 L-55 123 -43 111 -40 131 -30 115 -24 129 -17 110 -7 118 7 12 Z" fill={fabricFill("body", p.deep)} />
        <path d="M-12 3 -40 111 M-4 9 -30 116 M3 13 -17 110" stroke={p.stone} opacity={0.7} strokeWidth={3} />
      </g>}
      {look.attachments.includes("wings") && (
        <g transform={`translate(${j.shoulder.x + 4} ${j.shoulder.y + 182})`}><FoldedWing p={p} loss={state.wingLoss} /></g>
      )}
      {look.attachments.includes("tail") && (
        <Tail from={{x: j.hip.x - body.hips * 0.8, y: j.hip.y - 10}} size={body.thigh + body.shin}
          colour={look.head === "monkey" ? monkeyFur(p) : hairColour} t={t} />
      )}
      {look.attachments.includes("extra-arms") && (
        <ExtraArms shoulder={j.shoulder} width={body.arm} skin={skin} shade={skinShade} t={t} />
      )}
      {arm(false)}
      {leg(false)}
      {leg(true)}
      {skirt}
      {torso}
      <Limb path={seg({x: j.shoulder.x + 2, y: j.shoulder.y + 6}, j.neck)} colour={skin} width={body.headRx * 0.55} />
      <Head look={look} state={state} p={p} t={t} at={j.head} tilt={j.headTilt} skin={skin} hair={hairColour} />
      {look.attachments.includes("serpent") && <Serpent shoulder={j.shoulder} p={p} t={t} />}
      {arm(true)}
      {state.smear > 0 && state.smearFrom && <Smear state={state} p={p} />}
    </g>
  );
}

/** The swing's blur: the front hand's path (and the held prop's head, above it) from the wind-up to the current pose. */
function Smear({state, p}: {state: ActorState; p: Palette}) {
  const from = state.smearFrom!;
  const hands = Array.from({length: 9}, (_, k) => joints(state.body, blend(from, state.pose, k / 8)).handF);
  const tips = hands.map((h) => ({x: h.x, y: h.y - state.smearTip}));
  return (
    <g>
      {state.smearTip > 0 && <Streak points={tips} width={state.body.arm * 4.5} colour={p.bone} opacity={0.5 * state.smear} />}
      <Streak points={hands} width={state.body.arm * 3.4} colour={p.bone} opacity={0.4 * state.smear} />
    </g>
  );
}

function Head({look, state, p, t, at, tilt, skin, hair}: {look: LookSpec; state: ActorState; p: Palette; t: number;
  at: Point; tilt: number; skin: string; hair: string}) {
  const rx = state.body.headRx, ry = state.body.headRy;
  const ink = p.night;
  const accent = cloth(p, look.accent);
  const progress = Math.min(1, Math.max(0, (t - state.emotionAt) / 0.25));
  const settle = progress * progress * (3 - 2 * progress);
  const face = mixFace(faceAt(state.emotionFrom), faceAt(state.emotion), settle);
  const blinkPhase = (t + state.id.length * 0.9) % 3.6;
  const blink = Math.min(1, Math.abs(blinkPhase - 0.06) / 0.06) * (1 - state.eyesClosed);
  const speech = state.mouth < 0.16 ? 0 : state.mouth < 0.52 ? 0.42 : 0.85;
  const profile = {...face, blink, open: Math.max(face.open, speech),
    mouthOpacity: Math.max(face.mouthOpacity, speech > 0 ? 1 : 0)};
  const eye = {x: rx * 0.61, y: -ry * 0.12};
  const mouth = {x: rx * 0.72, y: ry * (look.beard ? 0.34 : 0.48)};
  const sway = Math.sin(t * 2.3) * 3 + Math.max(-9, Math.min(9, (-state.vx * state.facing / state.scale) * 0.045)) * 2.4;

  const cap = `M${rx * 0.62} ${-ry * 0.52} C${rx * 0.42} ${-ry * 1.28} ${-rx * 1.2} ${-ry * 1.08} ${-rx * 1.04} ${ry * 0.28}
    L${-rx * 0.62} ${ry * 0.46} C${-rx * 0.52} ${-ry * 0.08} ${-rx * 0.08} ${-ry * 0.44} ${rx * 0.62} ${-ry * 0.52} Z`;
  const back: Record<string, React.ReactElement> = {
    long: <path fill={hair} d={`M${-rx * 0.5} ${-ry * 0.7} C${-rx * 1.5} ${-ry * 0.2} ${-rx * 1.3 + sway * 0.3} ${ry * 1.4}
      ${-rx * 1.15 + sway * 0.4} ${ry * 2.05} L${-rx * 0.15} ${ry * 1.8} C${-rx * 0.3} ${ry * 1.0} ${-rx * 0.2} ${ry * 0.5}
      ${-rx * 0.1} ${ry * 0.2} Z`} />,
    ponytail: <path fill={hair} d={`M${-rx * 0.85} ${-ry * 0.35} C${-rx * 1.7} ${-ry * 0.2} ${-rx * 1.9 + sway} ${ry * 0.9}
      ${-rx * 1.5 + sway} ${ry * 1.35} C${-rx * 1.45} ${ry * 0.7} ${-rx * 1.2} ${ry * 0.1} ${-rx * 0.85} ${ry * 0.05} Z`} />,
  };
  const front: Record<string, React.ReactElement | null> = {
    short: <path fill={hair} d={cap} />,
    long: <path fill={hair} d={cap} />,
    ponytail: <path fill={hair} d={cap} />,
    bun: <g><path fill={hair} d={cap} /><circle cx={-rx * 0.8} cy={-ry * 0.78} r={rx * 0.4} fill={hair} /></g>,
    curly: <g><path fill={hair} d={cap} />{[[0.4, -0.95], [-0.1, -1.05], [-0.6, -0.9], [-0.95, -0.5], [-1.05, 0], [-0.85, 0.35]]
      .map(([cx, cy], i) => <circle key={i} cx={rx * cx} cy={ry * cy} r={rx * 0.36} fill={hair} />)}</g>,
    bald: look.rig === "elder"
      ? <path fill={hair} d={`M${-rx * 0.95} ${-ry * 0.25} C${-rx * 1.1} ${ry * 0.1} ${-rx * 0.8} ${ry * 0.45} ${-rx * 0.55} ${ry * 0.4}
          L${-rx * 0.7} ${-ry * 0.1} Z`} />
      : null,
  };
  const headwear: Record<string, React.ReactElement | null> = {
    none: null,
    crown: <path fill={cloth(p, "gold")} d={`M${-rx * 0.75} ${-ry * 0.62} L${rx * 0.6} ${-ry * 0.68} L${rx * 0.62} ${-ry * 1.25}
      L${rx * 0.3} ${-ry * 0.95} L0 ${-ry * 1.38} L${-rx * 0.32} ${-ry * 0.98} L${-rx * 0.7} ${-ry * 1.3} Z`} />,
    helmet: <g>
      <path fill={accent} d={`M${rx * 0.82} ${-ry * 0.2} C${rx * 0.9} ${-ry * 1.35} ${-rx * 1.3} ${-ry * 1.35} ${-rx * 1.1} ${ry * 0.4}
        L${-rx * 0.55} ${ry * 0.4} L${-rx * 0.5} ${-ry * 0.15} L${rx * 0.4} ${-ry * 0.25} L${rx * 0.5} ${ry * 0.25} L${rx * 0.82} ${ry * 0.2} Z`} />
      <path fill={cloth(p, "red")} d={`M${rx * 0.3} ${-ry * 1.0} C0 ${-ry * 1.75} ${-rx * 1.3} ${-ry * 1.6} ${-rx * 1.4} ${-ry * 0.6}
        C${-rx * 1.0} ${-ry * 1.1} ${-rx * 0.3} ${-ry * 1.25} ${rx * 0.3} ${-ry * 1.0} Z`} />
    </g>,
    laurel: <g>{Array.from({length: 7}, (_, i) => {
      const x = rx * (0.55 - i * 0.24), y = -ry * (0.62 + 0.1 * Math.sin((i / 6) * Math.PI));
      return <ellipse key={i} cx={x} cy={y} rx={6} ry={3} transform={`rotate(${-30 + i * 10} ${x} ${y})`} fill={cloth(p, "green")} />;
    })}</g>,
    hat: <g>
      <ellipse cx={-rx * 0.1} cy={-ry * 0.62} rx={rx * 1.55} ry={ry * 0.16} fill={accent} />
      <path fill={accent} d={`M${-rx * 0.8} ${-ry * 0.62} L${-rx * 0.7} ${-ry * 1.3} L${rx * 0.5} ${-ry * 1.3} L${rx * 0.6} ${-ry * 0.62} Z`} />
      <rect x={-rx * 0.78} y={-ry * 0.82} width={rx * 1.36} height={ry * 0.14} fill={mix(accent, p.shadow, 0.4)} />
    </g>,
    headscarf: <path fill={accent} d={`M${rx * 0.7} ${-ry * 0.45} C${rx * 0.6} ${-ry * 1.35} ${-rx * 1.4} ${-ry * 1.3} ${-rx * 1.25} ${ry * 0.4}
      C${-rx * 1.3} ${ry * 1.4} ${-rx * 0.9} ${ry * 1.9} ${-rx * 0.4} ${ry * 2.0} L${-rx * 0.1} ${ry * 0.9}
      C${-rx * 0.5} ${ry * 0.4} ${-rx * 0.3} ${-ry * 0.3} ${rx * 0.7} ${-ry * 0.45} Z`} />,
    turban: <g>
      <ellipse cx={-rx * 0.15} cy={-ry * 0.72} rx={rx * 1.12} ry={ry * 0.62} fill={accent} />
      {[0, 1, 2].map((i) => <path key={i} d={`M${-rx * 1.1} ${-ry * (0.5 + i * 0.2)} Q0 ${-ry * (0.95 + i * 0.25)} ${rx * 0.9} ${-ry * (0.45 + i * 0.25)}`}
        stroke={mix(accent, p.shadow, 0.35)} strokeWidth={2.5} fill="none" />)}
    </g>,
    hood: <path fill={cloth(p, look.colour)} d={`M${rx * 0.75} ${-ry * 0.3} C${rx * 0.7} ${-ry * 1.5} ${-rx * 1.5} ${-ry * 1.45} ${-rx * 1.35} ${ry * 0.5}
      L${-rx * 1.0} ${ry * 1.6} L${-rx * 0.2} ${ry * 1.4} C${-rx * 0.5} ${ry * 0.5} ${-rx * 0.2} ${-ry * 0.6} ${rx * 0.75} ${-ry * 0.3} Z`} />,
    cap: <g>
      <path fill={accent} d={`M${rx * 0.75} ${-ry * 0.42} C${rx * 0.6} ${-ry * 1.25} ${-rx * 1.2} ${-ry * 1.15} ${-rx * 1.0} ${-ry * 0.3} Z`} />
      <path fill={mix(accent, p.shadow, 0.3)} d={`M${rx * 0.5} ${-ry * 0.5} L${rx * 1.45} ${-ry * 0.38} L${rx * 0.75} ${-ry * 0.3} Z`} />
    </g>,
  };
  const covered = look.headwear === "headscarf" || look.headwear === "hood" || look.headwear === "turban"
    || look.headwear === "snakes";
  const myth = mythHeadwear(look.headwear, rx, ry, p, t);
  const hat = myth ?? headwear[look.headwear] ?? null;

  if (look.head !== "human") {
    // Animal heads draw their own face; headwear sits higher on the elephant's domed cranium.
    const lift = look.head === "elephant" ? -ry * 0.25 : -ry * 0.05;
    return (
      <g transform={`translate(${at.x} ${at.y}) rotate(${tilt})`}>
        {look.head === "elephant"
          ? <ProfileElephantHead rx={rx} ry={ry} skin={skin} p={p} t={t} face={profile} />
          : look.head === "monkey" ? <ProfileMonkeyHead rx={rx} ry={ry} p={p} face={profile} />
          : <AnimalHead kind={look.head} rx={rx} ry={ry} p={p} face={profile} />}
        {look.headwear !== "hood" && look.headwear !== "snakes" && <g transform={`translate(0 ${lift})`}>{hat}</g>}
      </g>
    );
  }

  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${tilt})`}>
      {!covered && back[look.hair]}
      {look.headwear === "hood" && headwear.hood}
      <ellipse cx={0} cy={0} rx={rx} ry={ry} fill={skin} />
      <path fill={skin} d={`M${rx * 0.95} ${-ry * 0.18} Q${rx * 1.02} 0 ${rx * 1.26} ${ry * 0.15}
        Q${rx * 1.29} ${ry * 0.20} ${rx * 0.92} ${ry * 0.36} Z`} />
      {look.attachments.includes("split-face") && <path fill={p.skin.dark}
        d={`M0 ${-ry} A${rx} ${ry} 0 0 0 0 ${ry} Z`} />}
      <ellipse cx={-rx * 0.35} cy={ry * 0.12} rx={rx * 0.15} ry={ry * 0.17} fill={mix(skin, p.shadow, 0.18)} />
      {look.beard && <path fill={hair} d={`M${rx * 0.96} ${ry * 0.3} C${rx * 0.9} ${ry * 1.35} ${-rx * 0.2} ${ry * 1.15} ${-rx * 0.3} ${ry * 0.3}
        L${-rx * 0.05} ${ry * 0.25} C${rx * 0.2} ${ry * 0.6} ${rx * 0.6} ${ry * 0.6} ${rx * 0.96} ${ry * 0.3} Z`} />}
      {look.beard && profile.mouthOpacity > 0 && <ellipse cx={mouth.x} cy={mouth.y} rx={rx * 0.18}
        ry={rx * (0.08 + 0.10 * profile.open)} fill={skin} opacity={profile.mouthOpacity} />}
      <ProfileFace rx={rx} eye={eye} mouth={mouth} face={profile} ink={ink} />
      {look.attachments.includes("eye-patch") && <g>
        <path d={`M${rx * 0.95} ${-ry * 0.5} L${-rx * 0.9} ${-ry * 0.2}`} stroke={ink} strokeWidth={rx * 0.09} />
        <ellipse cx={eye.x} cy={eye.y} rx={rx * 0.27} ry={rx * 0.23} fill={ink} />
      </g>}
      {look.glasses && <g fill="none" stroke={ink} strokeWidth={rx * 0.08}>
        <circle cx={eye.x + 1} cy={eye.y} r={rx * 0.3} />
        <path d={`M${eye.x - rx * 0.28} ${eye.y - 1} L${-rx * 0.15} ${eye.y - 3}`} />
      </g>}
      {!covered && front[look.hair]}
      {(state.costume?.includes("veil") || state.veilToss !== undefined) &&
        <g opacity={state.veilToss === undefined ? 1 : 1 - state.veilToss ** 3}
          transform={state.veilToss === undefined
            ? `translate(0 ${-(state.veilLift ?? 0) * ry * 1.4}) scale(1 ${1 - (state.veilLift ?? 0) * 0.48})`
            : `translate(${-rx * 7 * state.veilToss} ${-ry * 5 * Math.sin(state.veilToss * 2.2)}) rotate(${-120 * state.veilToss})`}>
        <path d={`M${-rx * 1.08} ${-ry * 0.55} Q0 ${-ry * 1.85} ${rx * 0.86} ${-ry * 0.72}
          Q${rx * 1.25} ${-ry * 0.1} ${rx * 1.04} ${ry * 0.55}
          Q${rx * 0.2} ${ry * 0.87} ${-rx * 0.38} ${ry * 0.64}
          Q${-rx * 0.74} ${ry * 1.12} ${-rx * 1.65} ${ry * 1.53} Z`}
          fill="#fffdf8" fillOpacity={0.88} stroke="#fffaf1" strokeWidth={2.4} strokeLinejoin="round" />
        <path d={`M${rx * 0.75} ${-ry * 0.7} Q0 ${-ry * 1.2} ${-rx * 0.9} ${-ry * 0.58}`}
          fill="none" stroke="#d89887" strokeWidth={4} />
      </g>}
      {look.headwear !== "hood" && hat}
      {look.attachments.includes("third-eye") && <g>
        <ellipse cx={rx * 0.5} cy={-ry * 0.36 - face.raise * rx} rx={rx * 0.1} ry={rx * 0.22} fill={cloth(p, "red")} />
        <ellipse cx={rx * 0.5} cy={-ry * 0.36 - face.raise * rx} rx={rx * 0.045} ry={rx * 0.11 * Math.max(0.2, blink)} fill={ink} />
      </g>}
    </g>
  );
}
