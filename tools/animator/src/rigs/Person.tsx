import React from "react";
import type {LookSpec} from "../spec/schema";
import type {ActorState} from "../engine/timeline";
import {type Palette, cloth, mix} from "../world/palette";
import {type Body, type Joints, type Point, blend, joints} from "./body";
import {FLYER_SCALE, Flyer, FoldedWing} from "./Flyer";
import {Raven} from "./Raven";
import {AnimalHead, furOf} from "./AnimalHeads";
import {Creatures} from "./Creatures";
import {Monster} from "./Monsters";
import {ElephantHead, ExtraArms, MonkeyHead, Serpent, Tail, monkeyFur, mythHeadwear} from "./Myth";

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

/**
 * brow: tilt of the brow's inner (front) end, positive = down (angry); raise: lift of the brows; curve: mouth corners,
 * positive = smile; open: mouth opening; eye: eye height (1 = rest, >1 wide, <1 narrow); lid: share of the eye's top
 * covered by a flat lid (squint, hard stare); arc: eyes shut in happy ^ arcs; jaw: set jaw line.
 */
type Face = {brow: number; raise: number; curve: number; open: number; eye: number; lid: number; arc: number; jaw: number};
const FACES: Record<string, Face> = {
  neutral: {brow: 0, raise: 0, curve: 0.05, open: 0, eye: 1, lid: 0, arc: 0, jaw: 0},
  happy: {brow: -4, raise: 2, curve: 1, open: 0.4, eye: 0.95, lid: 0, arc: 0, jaw: 0},
  sad: {brow: -22, raise: 1, curve: -1, open: 0, eye: 0.85, lid: 0.35, arc: 0, jaw: 0},
  angry: {brow: 26, raise: -3, curve: -0.8, open: 0.2, eye: 0.8, lid: 0.5, arc: 0, jaw: 0.4},
  shock: {brow: -6, raise: 9, curve: 0, open: 1, eye: 1.55, lid: 0, arc: 0, jaw: 0},
  fear: {brow: -18, raise: 6, curve: -0.5, open: 0.6, eye: 1.4, lid: 0, arc: 0, jaw: 0},
  curious: {brow: -10, raise: 4, curve: 0.25, open: 0, eye: 1.12, lid: 0, arc: 0, jaw: 0},
  determined: {brow: 20, raise: -3, curve: -0.3, open: 0, eye: 0.9, lid: 0.45, arc: 0, jaw: 1},
  smug: {brow: 12, raise: -1, curve: 0.6, open: 0, eye: 0.62, lid: 0.7, arc: 0, jaw: 0},
  laughing: {brow: -8, raise: 3, curve: 1, open: 0.85, eye: 0.2, lid: 0, arc: 1, jaw: 0},
};

const mixFace = (a: Face, b: Face, p: number): Face => {
  const m = (x: number, y: number) => x + (y - x) * p;
  return {brow: m(a.brow, b.brow), raise: m(a.raise, b.raise), curve: m(a.curve, b.curve), open: m(a.open, b.open),
    eye: m(a.eye, b.eye), lid: m(a.lid, b.lid), arc: m(a.arc, b.arc), jaw: m(a.jaw, b.jaw)};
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

function Limb({path, colour, width}: {path: string; colour: string; width: number}) {
  return <path d={path} stroke={colour} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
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
  const {look, p} = materialised({...given, attachments}, palette);
  if (look.rig === "raven") return <Raven state={state} p={p} t={t} />;
  if (look.rig === "cyclops" || look.rig === "stone-golem" || look.rig === "giant-spider" || look.rig === "griffin") {
    return <Monster rig={look.rig} state={state} p={p} t={t} />;
  }
  if (look.rig === "wolf" || look.rig === "wyvern" || look.rig === "dog") {
    return <Creatures kind={look.rig} state={state} p={p} t={t} />;
  }
  const shake = state.shake * 9;
  const dx = shake * Math.sin(t * 61), dy = shake * Math.sin(t * 47 + 1);
  if (state.mode === "fly") {
    const size = FLYER_SCALE * state.scale * (look.rig === "child" ? 0.75 : 1);
    return (
      <g transform={`translate(${state.x + dx} ${state.y + dy}) rotate(${state.tilt}) scale(${state.facing * size} ${size})`}>
        {state.blur > 0.05 && <SpeedLines state={state} p={p} height={0} fly />}
        <Flyer look={look} state={state} p={p} t={t} />
      </g>
    );
  }
  const lie = state.pose.lie;
  // Squash and stretch about the feet: a landing flattens and widens the body, a launch stretches it.
  const sq = Math.max(-0.5, Math.min(0.6, state.squash));
  const sx = 1 + 0.22 * sq, sy = 1 - 0.24 * sq;
  const height = state.body.thigh + state.body.shin + state.body.torso;
  return (
    <g transform={`translate(${state.x + dx} ${state.y + dy}) rotate(${state.tilt}) scale(${state.facing * state.scale * sx} ${state.scale * sy})`}>
      {state.blur > 0.05 && <SpeedLines state={state} p={p} height={height} fly={false} />}
      <ellipse cx={0} cy={2} rx={46 + 60 * lie} ry={8} fill={p.shadow} opacity={0.25} />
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
  const topShade = mix(top, p.shadow, 0.3);
  const accent = cloth(p, look.accent);
  const trousers = cloth(p, garment.trousers ?? look.colour);
  const legColour = garment.legs === "trousers" ? trousers : skin;
  const legShade = mix(legColour, p.shadow, 0.3);
  const shoe = look.outfit === "spacesuit" ? mix(top, p.ink, 0.2) : p.ink;
  const hairColour = cloth(p, look.rig === "elder" && look.hair_colour === "night" ? "grey" : look.hair_colour);

  const breathe = Math.sin(t * 2.1) * 1.2;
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
    return (
      <g>
        <Limb path={line(s, e, h)} colour={garment.sleeve === "long" ? sleeveColour : bare} width={w} />
        {garment.sleeve === "short" && <Limb path={seg(s, lerpP(s, e, 0.6))} colour={sleeveColour} width={w + 3} />}
        {look.outfit === "armour" && <Limb path={seg(lerpP(e, h, 0.35), lerpP(e, h, 0.85))}
          colour={mix(accent, p.shadow, front ? 0 : 0.3)} width={w + 2} />}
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
        <path fill={colour} d={`M${waistB.x} ${waistB.y} L${waistF.x} ${waistF.y}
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
      </g>
    );
  }

  // Torso drawn in its own frame: hips at the origin, shoulders up the -y axis.
  const T = body.torso, C = body.chest, H = body.hips, B = body.belly;
  const torsoColour = look.outfit === "armour" ? cloth(p, look.colour === "clay" ? "bronze" : look.colour) : top;
  const torso = (
    <g transform={`translate(${j.hip.x} ${j.hip.y + breathe * 0.3}) rotate(${j.lean})`}>
      <path fill={torsoColour} d={`M${-H} 0 L${H + B * 0.3} 0 C${H + B} ${-T * 0.3} ${C + B * 0.5} ${-T * 0.62} ${C * 0.85} ${-T}
        L${-C * 0.9} ${-T} C${-C * 1.02} ${-T * 0.6} ${-H} ${-T * 0.3} ${-H} 0 Z`} />
      <path fill={mix(torsoColour, p.shadow, 0.3)} opacity={0.45} d={`M${-H} 0 L${-H * 0.2} 0 L${-C * 0.3} ${-T}
        L${-C * 0.9} ${-T} C${-C * 1.02} ${-T * 0.6} ${-H} ${-T * 0.3} ${-H} 0 Z`} />
      {garment.belt && <path d={`M${-H - 1} -6 L${H + B * 0.35 + 1} -6`} stroke={look.outfit === "spacesuit" ? p.ink : accent}
        strokeWidth={6} />}
      {look.outfit === "sari" && <path fill={accent} opacity={0.9} d={`M${-C * 0.9} ${-T} L${-C * 0.2} ${-T}
        L${H + B * 0.3} ${-T * 0.25} L${H * 0.6} -4 Z`} />}
      {look.outfit === "robe" && <path d={`M${-C * 0.6} ${-T} L${H + B * 0.3} ${-T * 0.15}`} stroke={accent} strokeWidth={5} />}
      {(look.outfit === "suit" || look.outfit === "jacket" || look.outfit === "coat") && (
        <g>
          <path fill={p.bone} d={`M${C * 0.3} ${-T} L${C * 0.85} ${-T} L${C * 0.7} ${-T * 0.7} Z`} />
          {look.outfit === "suit" && <path fill={accent} d={`M${C * 0.62} ${-T * 0.95} L${C * 0.74} ${-T * 0.95}
            L${C * 0.78} ${-T * 0.45} L${C * 0.64} ${-T * 0.5} Z`} />}
        </g>
      )}
      {look.outfit === "uniform" && [0.3, 0.5, 0.7].map((f) => <circle key={f} cx={C * 0.72} cy={-T * f} r={2.6} fill={accent} />)}
      {look.outfit === "spacesuit" && <rect x={-C * 0.2} y={-T * 0.7} width={C * 0.8} height={T * 0.3} rx={4} fill={accent} />}
      {look.outfit === "armour" && <path d={`M${-C * 0.6} ${-T * 0.62} Q${C * 0.3} ${-T * 0.52} ${C + B * 0.3} ${-T * 0.66}`}
        stroke={mix(torsoColour, p.shadow, 0.35)} strokeWidth={3} fill="none" />}
    </g>
  );

  return (
    <g>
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
  const settle = Math.min(1, Math.max(0, (t - state.emotionAt) / 0.25));
  const face = mixFace(FACES[state.emotionFrom] ?? FACES.neutral, FACES[state.emotion] ?? FACES.neutral, settle);
  const blink = ((t + state.id.length * 0.9) % 3.6) < 0.12 ? 0 : 1;
  const eyeOpen = Math.max(0, face.eye * blink * (1 - state.eyesClosed));
  // Turning toward the camera slides the features across the face and brings the far eye into view.
  const u = state.turn;
  const k = rx / 25; // the faces were drawn for a 25 px head
  const eye = {x: rx * (0.5 - 0.2 * u), y: -ry * 0.06};
  const far = {x: rx * (0.5 - 0.78 * u), y: -ry * 0.06};
  const mouthX = rx * (0.72 - 0.32 * u);
  const mouthY = ry * 0.46;
  const open = Math.max(face.open, state.mouth);
  const sway = Math.sin(t * 2.3) * 3 + Math.max(-9, Math.min(9, (-state.vx * state.facing / state.scale) * 0.045)) * 2.4;
  const browInk = look.beard || look.rig === "elder" ? hair : ink;
  const sclera = Math.min(1, Math.max(0, (face.eye - 1.15) * 5)); // wide eyes show white around the pupil

  /** One eye of radius r: a dot, a flat-lidded half dot, a wide eye with white, a ^ of laughter, or a shut line. */
  const eyeAt = (x: number, y: number, r: number, alpha: number) => {
    const w = rx * 0.08;
    if (face.arc > 0.5) {
      return <path d={`M${x - r * 1.1} ${y + r * 0.45} Q${x} ${y - r * 1.5} ${x + r * 1.1} ${y + r * 0.45}`} stroke={ink}
        strokeWidth={w} fill="none" strokeLinecap="round" opacity={alpha} />;
    }
    if (eyeOpen < 0.15) {
      return <path d={`M${x - r} ${y} Q${x} ${y + r * 0.5} ${x + r} ${y}`} stroke={ink} strokeWidth={w * 0.85} fill="none"
        strokeLinecap="round" opacity={alpha} />;
    }
    const low = r * 1.2 * Math.min(1.5, eyeOpen), up = low * (1 - face.lid);
    return (
      <g opacity={alpha}>
        {sclera > 0 && <ellipse cx={x} cy={y} rx={r * (1 + 0.45 * sclera)} ry={low * (1 + 0.1 * sclera)} fill={p.bone} />}
        {sclera > 0
          ? <circle cx={x + r * 0.25} cy={y} r={r * (0.9 - 0.35 * sclera)} fill={ink} />
          : <path d={`M${x - r} ${y} A${r} ${low} 0 0 0 ${x + r} ${y} A${r} ${Math.max(0.01, up)} 0 0 0 ${x - r} ${y} Z`} fill={ink} />}
      </g>
    );
  };
  /** One brow centred on cx: the inner (front) end drops for anger and lifts for worry; thick, so it reads at a glance. */
  const brow = (cx: number, hw: number, alpha: number) => {
    const y = -ry * 0.34 - face.raise * k, tilt = face.brow * 0.42 * k;
    return <path d={`M${cx - hw} ${y - tilt * 0.3} L${cx + hw} ${y + tilt}`} stroke={browInk} strokeWidth={rx * 0.15}
      strokeLinecap="round" opacity={alpha} />;
  };

  // Mouth: a curve, a smirk, or an opening that is a round O when shocked and a wide D when laughing, with a tongue.
  const lip = rx * 0.1;
  let mouthEl: React.ReactNode;
  if (open > 0.08) {
    const hw = rx * (0.17 + 0.1 * Math.max(0, face.curve)) + 1.5 * u, h = rx * (0.03 + 0.25 * open);
    const flat = Math.max(0, face.curve) * 0.85;
    mouthEl = (
      <g>
        {look.beard && <ellipse cx={mouthX} cy={mouthY} rx={hw * 1.3} ry={h * 1.1 + 4} fill={mix(skin, p.shadow, 0.12)} />}
        <path d={`M${mouthX - hw} ${mouthY - h * 0.3} A${hw} ${Math.max(0.01, h * (1 - flat) * 0.6)} 0 0 1 ${mouthX + hw} ${mouthY - h * 0.3}
          A${hw} ${h} 0 0 1 ${mouthX - hw} ${mouthY - h * 0.3} Z`} fill={ink} />
        {open > 0.35 && <ellipse cx={mouthX} cy={mouthY + h * 0.55} rx={hw * 0.6} ry={h * 0.36} fill={mix(cloth(p, "red"), ink, 0.1)} />}
      </g>
    );
  } else {
    const hw = rx * 0.25, smirk = state.emotion === "smug";
    const d = smirk
      ? `M${mouthX - hw} ${mouthY + 1} Q${mouthX} ${mouthY + 4 * k} ${mouthX + hw} ${mouthY - 6 * k}`
      : `M${mouthX - hw} ${mouthY - face.curve * 2 * k} Q${mouthX} ${mouthY + face.curve * 7 * k} ${mouthX + hw} ${mouthY - face.curve * 3 * k}`;
    mouthEl = (
      <g>
        {look.beard && <ellipse cx={mouthX} cy={mouthY} rx={hw * 1.25} ry={rx * 0.1} fill={mix(skin, p.shadow, 0.12)} />}
        <path d={d} stroke={ink} strokeWidth={lip * (1 + 0.3 * face.jaw)} fill="none" strokeLinecap="round" />
        {face.jaw > 0.05 && !look.beard && <g stroke={mix(skin, p.shadow, 0.45)} strokeWidth={lip * 0.6} fill="none" strokeLinecap="round" opacity={face.jaw}>
          <path d={`M${mouthX + hw + 2} ${mouthY - rx * 0.12} q${rx * 0.07} ${rx * 0.12} 0 ${rx * 0.24}`} />
          <path d={`M${-rx * 0.02} ${ry * 0.3} L${rx * 0.12} ${ry * 0.78} L${rx * 0.5} ${ry * 0.94}`} />
        </g>}
      </g>
    );
  }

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
    const faceState = {open: eyeOpen, raise: face.raise, brow: face.brow, curve: face.curve, talk: open};
    const lift = look.head === "elephant" ? -ry * 0.25 : -ry * 0.05;
    return (
      <g transform={`translate(${at.x} ${at.y}) rotate(${tilt})`}>
        {look.head === "elephant"
          ? <ElephantHead rx={rx} ry={ry} skin={skin} p={p} t={t} face={faceState} />
          : look.head === "monkey" ? <MonkeyHead rx={rx} ry={ry} p={p} face={faceState} />
          : <AnimalHead kind={look.head} rx={rx} ry={ry} p={p} face={faceState} />}
        {look.headwear !== "hood" && look.headwear !== "snakes" && <g transform={`translate(0 ${lift})`}>{hat}</g>}
      </g>
    );
  }

  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${tilt})`}>
      {!covered && back[look.hair]}
      {look.headwear === "hood" && headwear.hood}
      <ellipse cx={0} cy={0} rx={rx} ry={ry} fill={skin} />
      <path fill={skin} d={`M${rx * (0.9 - 0.3 * u)} ${-ry * 0.08} L${rx * (1 - 0.3 * u) + 9 * (1 - u)} ${ry * 0.3} L${rx * (0.88 - 0.3 * u)} ${ry * 0.42} Z`} />
      {u > 0.3 && <path d={`M${rx * (0.62 - 0.3 * u)} ${ry * 0.05} q4 ${ry * 0.22} -2 ${ry * 0.3}`} stroke={mix(skin, p.shadow, 0.35)}
        strokeWidth={2} fill="none" strokeLinecap="round" />}
      <ellipse cx={-rx * (0.12 + 0.4 * u)} cy={ry * 0.04} rx={rx * 0.17 * (1 - 0.5 * u)} ry={ry * 0.2} fill={mix(skin, p.shadow, 0.18)} />
      {look.beard && <path fill={hair} d={`M${rx * 0.96} ${ry * 0.3} C${rx * 0.9} ${ry * 1.35} ${-rx * 0.2} ${ry * 1.15} ${-rx * 0.3} ${ry * 0.3}
        L${-rx * 0.05} ${ry * 0.25} C${rx * 0.2} ${ry * 0.6} ${rx * 0.6} ${ry * 0.6} ${rx * 0.96} ${ry * 0.3} Z`} />}
      {/* Eyes and mouth: the emotion's shape, the voice's opening. Brows are drawn over the hair, below. */}
      {eyeAt(eye.x, eye.y, rx * 0.15, 1)}
      {u > 0.15 && eyeAt(far.x, far.y, rx * 0.13, Math.min(1, (u - 0.15) * 4))}
      {look.attachments.includes("eye-patch") && <g>
        <path d={`M${rx * 0.95} ${-ry * 0.5} L${-rx * 0.9} ${-ry * 0.2}`} stroke={ink} strokeWidth={rx * 0.09} />
        <ellipse cx={eye.x} cy={eye.y} rx={rx * 0.27} ry={rx * 0.23} fill={ink} />
      </g>}
      {mouthEl}
      {look.glasses && <g fill="none" stroke={ink} strokeWidth={rx * 0.08}>
        <circle cx={eye.x + 1} cy={eye.y} r={rx * 0.3} />
        <path d={`M${eye.x - rx * 0.28} ${eye.y - 1} L${-rx * 0.15} ${eye.y - 3}`} />
      </g>}
      {!covered && front[look.hair]}
      {brow(eye.x, rx * 0.3, 1)}
      {u > 0.15 && brow(far.x, rx * 0.26, Math.min(1, (u - 0.15) * 4))}
      {look.headwear !== "hood" && hat}
      {look.attachments.includes("third-eye") && <g>
        <ellipse cx={rx * 0.5} cy={-ry * 0.36 - face.raise * k} rx={rx * 0.1} ry={rx * 0.22} fill={cloth(p, "red")} />
        <ellipse cx={rx * 0.5} cy={-ry * 0.36 - face.raise * k} rx={rx * 0.045} ry={rx * 0.11 * Math.max(0.2, eyeOpen)} fill={ink} />
      </g>}
    </g>
  );
}
