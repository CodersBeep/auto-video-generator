import {Hoofed, isHoofed} from "./Hoofed";
import {Tortoise} from "./Tortoise";
import React from "react";
import {CostumeHem, PatternContext, patternFill} from "../style/patterns";
import {EMOTIONS, type LookSpec} from "../spec/schema";
import {blinkAt, breathAt, glintAt, swayAt} from "../engine/life";
import {facesFront, hoverBody, standingFrame, type ActorState} from "../engine/timeline";
import {type Palette, cloth, mix} from "../world/palette";
import {type Body, type Joints, type Point, armShoulder, blend, extraArm, joints} from "./body";
import {FLYER_SCALE, Flyer, FoldedWing} from "./Flyer";
import {propShape} from "../world/props";
import {Raven} from "./Raven";
import {AnimalHead, ProfileElephantHead, ProfileFace, ProfileMonkeyHead, furOf, type ProfileExpression} from "./AnimalHeads";
import {Creatures} from "./Creatures";
import {Monster} from "./Monsters";
import {Flame} from "../world/library";
import {Serpent, Tail, monkeyFur, mythHeadwear} from "./Myth";

import {light, outline, shade} from "./finish";
import {Braid, Mantle, hairColourOf, wardrobe} from "./DressDetails";
import {lerpPoint as lerpP, polyline as line, segment as seg} from "./geometry";

import {Insignia} from "./Insignia";
import {FrontPerson} from "./FrontPerson";
import {isFrontAnimal} from "./FrontAnimal";

export type Garment = {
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

/** The garment cut for a look, shared by the profile and front rigs so both views wear the same sleeves. */
function garmentFor(style: ReturnType<typeof wardrobe>, look: LookSpec, state: ActorState): Garment {
  const garment = GARMENTS[look.outfit];
  return style === "greek" && look.outfit === "robe" && !state.costume?.includes("robe")
    ? {...garment, sleeve: "short"} : garment;
}

const GREEK_PROFILE_HEADWEAR: Record<string, string> = {
  corinthian: "helmet", "gold-laurel": "laurel", stephane: "diadem", petasos: "winged-helmet",
  "ivy-wreath": "laurel", "flower-wreath": "laurel", "wheat-crown": "laurel", "iron-crown": "crown",
};

type Face = Omit<ProfileExpression, "blink" | "open" | "mouthOpacity">;

const neutral: Face = {eye: 1, arc: 0, ring: 0, brow: 0, raise: 0, browOpacity: 0.48, curve: 0};
const FACES = {
  neutral,
  happy: {...neutral, arc: 0.72, curve: 0.85},
  sad: {...neutral, eye: 0.85, brow: -0.18, browOpacity: 0.9, curve: -0.85},
  angry: {...neutral, eye: 0.8, brow: 0.24, raise: -0.05, browOpacity: 1},
  shock: {...neutral, eye: 1.28, ring: 1, raise: 0.12, browOpacity: 0.9},
  fear: {...neutral, eye: 1.14, ring: 0.8, brow: -0.12, raise: 0.06, browOpacity: 0.8, curve: -0.15},
  curious: {...neutral, eye: 1.09, brow: -0.05, raise: 0.055, browOpacity: 0.42},
  determined: {...neutral, eye: 0.84, brow: 0.08, raise: -0.02, browOpacity: 0.55},
  smug: {...neutral, eye: 0.62, curve: 0.48},
  laughing: {...neutral, arc: 0.72, curve: 1},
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

function expressionAt(state: ActorState, t: number, blink: number): ProfileExpression {
  const progress = Math.min(1, Math.max(0, (t - state.emotionAt) / 0.25));
  const face = mixFace(faceAt(state.emotionFrom), faceAt(state.emotion), progress * progress * (3 - 2 * progress));
  const open = state.mouth < 0.16 ? 0 : state.mouth < 0.52 ? 0.42 : 0.85;
  return {...face, blink, open, mouthOpacity: open > 0 ? 1 : 0};
}


function armBand(a: Point, b: Point, position: number, width: number) {
  const {x, y} = lerpP(a, b, position);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const dx = Math.sin(angle) * width / 2, dy = -Math.cos(angle) * width / 2;
  return `M${x - dx} ${y - dy} Q${x + Math.cos(angle) * 2} ${y + Math.sin(angle) * 2} ${x + dx} ${y + dy}`;
}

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

function Limb({path, colour, width, arm, paint = colour}: {path: string; colour: string; width: number; paint?: string; arm?: "front" | "back"}) {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} stroke={shade(colour)} strokeWidth={width + 2} />
    <path data-arm={arm} d={path} stroke={paint} strokeWidth={width} />
    <path d={path} stroke={light(colour)} strokeWidth={width * 0.24} transform="translate(1 -1)" />
  </g>;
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
export function Person({look: given, state, p: palette, t, weather = "calm"}: {look: LookSpec; state: ActorState; p: Palette; t: number; weather?: string}) {
  const patch = state.eyePatch ?? given.eye_patch;
  const attachments = patch === undefined ? given.attachments : [
    ...given.attachments.filter(item => item !== "eye-patch"), ...(patch ? ["eye-patch" as const] : []),
  ];
  const costume = state.costume ?? given.costume ?? [];
  const outfit = costume.includes("dress") ? "dress" : costume.includes("robe") ? "robe"
    : costume.includes("armour") ? "armour" : given.outfit;
  const style = wardrobe(given);
  const {look, p} = materialised({...given, attachments, outfit,
    colour: costume.includes("dress") ? "white" : given.colour,
    headwear: costume.includes("veil") ? "none" : given.headwear}, palette);
  state = {...state, costume};
  const animal = state.form ?? given.rig;
  const blink = blinkAt(state.id, t) * (1 - state.eyesClosed);
  const breath = breathAt(state.id, t);
  const sway = swayAt(state.id, t, (state.looseLag ?? 0) * state.facing / state.scale, weather);
  if (isHoofed(animal)) {
    return <g transform={`translate(${state.x} ${state.y}) rotate(${state.tilt}) scale(${state.facing * state.scale} ${state.scale})`}>
      <Hoofed kind={animal} stride={Math.sin(state.gaitPhase) * state.gaitAmount} blink={blink} breath={breath} />
    </g>;
  }
  if (state.form === "wolf") return <Creatures kind="wolf" state={state} p={p} t={t} />;
  if (state.form === "falcon" || state.form === "eagle" || state.form === "bird" || state.form === "swan") {
    return <Raven state={state} p={p} t={t} />;
  }
  if (state.form) {
    const shape = propShape(state.form === "horse" ? "horse-form" : state.form);
    return <g transform={`translate(${state.x} ${state.y}) scale(${state.facing * state.scale} ${state.scale * (1 + 0.008 * breath)})`}>
      <shape.Draw p={p} t={t} open={() => 0} era="ancient" />
    </g>;
  }
  if (look.rig === "tortoise") return <Tortoise look={look} state={state} p={p} t={t} />;
  if (look.rig === "raven") return <Raven state={state} p={p} t={t} />;
  if (look.rig === "cyclops" || look.rig === "stone-golem" || look.rig === "giant-spider" || look.rig === "griffin") {
    return <Monster rig={look.rig} state={state} p={p} t={t} />;
  }
  if (look.rig === "wolf" || look.rig === "wyvern" || look.rig === "dog") {
    return <Creatures kind={look.rig} state={state} p={p} t={t} fenrir={look.insignia.includes("fenrir")} />;
  }
  const shake = state.shake * 9;
  const dx = shake * Math.sin(t * 61), dy = shake * Math.sin(t * 47 + 1);
  if (state.mode === "fly" && state.flight === "fast") {
    const size = FLYER_SCALE * state.scale * (look.rig === "child" ? 0.75 : 1);
    return (
      <g transform={`translate(${state.x + dx} ${state.y + dy}) rotate(${state.tilt}) scale(${state.facing * size} ${size})`}>
        {state.blur > 0.05 && <SpeedLines state={state} p={p} height={0} fly />}
        <Flyer look={look} state={state} p={p} t={t} blink={blink} sway={sway} />
      </g>
    );
  }
  const hovering = state.mode === "fly";
  state = hoverBody(state);
  const lie = state.pose.lie;
  const frame = standingFrame(state, t);
  const frontal = facesFront(state) && (look.head === "human" || isFrontAnimal(look.head));
  const height = state.body.thigh + state.body.shin + state.body.torso;
  return (
    <g transform={`translate(${frame.x} ${frame.y}) rotate(${frame.tilt}) scale(${frame.sx} ${frame.sy})`}>
      {state.blur > 0.05 && <SpeedLines state={state} p={p} height={height} fly={false} />}
      {!hovering && <ellipse cx={0} cy={2} rx={46 + 60 * lie} ry={8} fill={p.shadow} opacity={0.25} />}
      <g transform={`translate(${frame.fallX} ${frame.fallY}) rotate(${frame.fall})`} style={FIGURE_GLOW}>
        {frontal
          ? <FrontPerson look={look} state={state} p={p} t={t} style={style} trail={sway}
              face={expressionAt(state, t, blink)} breath={breath} garment={garmentFor(style, look, state)} />
          : <Standing style={style} look={look} state={state} p={p} t={t} blink={blink}
              breath={breath} trail={sway} />}
      </g>
    </g>
  );
}

/** A thin warm edge and a faint halo of light around every person, profile or front, as in the reference channel. */
const FIGURE_GLOW = {filter: "drop-shadow(0 0 1.2px rgba(255,226,160,0.85)) drop-shadow(0 0 7px rgba(255,196,120,0.28))"};

/**
 * The side-on torso, hips at the origin: a chest that swells forward, a waist that draws in and shoulders that round
 * over, instead of a box. A side view is shallower than the front is wide, as on a real body.
 */
function profileTorso(T: number, C: number, H: number, B: number): string {
  return `M${-H} 0 L${H + B * 0.3} 0 C${H * 0.92 + B} ${-T * 0.16} ${H * 0.72 + B * 0.6} ${-T * 0.3} ${H * 0.8 + B * 0.5} ${-T * 0.42}
    C${C * 0.86 + B * 0.3} ${-T * 0.56} ${C * 0.92} ${-T * 0.74} ${C * 0.78} ${-T * 0.88}
    Q${C * 0.62} ${-T * 1.0} ${C * 0.3} ${-T}
    L${-C * 0.55} ${-T} Q${-C * 0.85} ${-T * 0.97} ${-C * 0.8} ${-T * 0.78}
    Q${-H * 0.72} ${-T * 0.42} ${-H * 0.82} ${-T * 0.3} L${-H} 0 Z`;
}

function Standing({style, look, state, p, t, blink, breath, trail}: {
  style: ReturnType<typeof wardrobe>; look: LookSpec; state: ActorState; p: Palette; t: number;
  blink: number; breath: number; trail: number;
}) {
  const body = state.body;
  const j: Joints = joints(body, state.pose);
  const cut = garmentFor(style, look, state);
  // A bare chest has no sleeves or belt in profile either, the same as the front rig.
  const garment: Garment = look.attachments.includes("bare-chest") ? {...cut, sleeve: "none", belt: false} : cut;
  const skin = look.head === "monkey" ? monkeyFur(p) : look.head !== "human" && look.head !== "elephant" ? furOf(look.head, p) : p.skin[look.skin];
  const skinShade = mix(skin, p.shadow, 0.28);
  const top = cloth(p, look.colour);
  const {tradition, scope} = React.useContext(PatternContext);
  // Figures wear plain, rich cloth like the reference: printed motifs read as flowers (2026-12-08).
  const fabric = undefined as typeof tradition;
  const fabricFill = (part: "body" | "skirt" | "band", colour: string) => patternFill(fabric, look.role, part, colour, scope);
  const topShade = mix(top, p.shadow, 0.3);
  const accent = cloth(p, look.accent);
  const metal = look.material === "flesh" ? cloth(p, "gold") : accent;
  const regalia = style === "indian" || look.aura || look.headwear === "crown";
  const bridal = state.costume?.includes("dress");
  const dhoti = style === "indian" && !bridal && look.outfit === "tunic";
  const bareChest = look.attachments.includes("bare-chest");
  const trousers = cloth(p, garment.trousers ?? look.colour);
  const legColour = garment.legs === "trousers" ? trousers : skin;
  const legShade = mix(legColour, p.shadow, 0.3);
  // Indian figures go barefoot, as in the reference; armour and trousers keep their shoes.
  const barefoot = style === "indian" && garment.legs !== "trousers" && look.outfit !== "armour";
  const shoe = barefoot ? skin : look.outfit === "spacesuit" ? mix(top, p.ink, 0.2) : p.ink;
  const hairColour = hairColourOf(look, p);

  const breathe = breath * (1.55 - 0.8 * state.gaitAmount);
  const glint = regalia || garment.belt || state.costume?.includes("necklace") ? glintAt(state.id, t) : 0;
  const head = {...j.head, y: j.head.y + breathe};
  const neck = {...j.neck, y: j.neck.y + breathe};
  const heads = Array.from({length: look.heads - 1}, (_, index) => {
    const side = index % 2 === 0 ? -1 : 1;
    const rank = Math.floor(index / 2);
    const many = look.heads > 3;
    const size = many ? 0.68 - rank * 0.065 : 0.73;
    const offset = many ? 1.38 + rank * 1.20 - rank * rank * 0.06 : 1.3;
    const at = {x: head.x + side * offset * body.headRx,
      y: head.y + body.headRy * (many ? 0.10 + rank * 0.13 + rank * rank * 0.037 : -0.57)};
    return {index, side, size, at};
  }).reverse();
  const breathingShoulder = (shoulder: Point) => ({...shoulder, y: shoulder.y + breathe});
  const arm = (front: boolean, index?: number) => {
    const extra = index === undefined ? undefined : extraArm(j, index);
    const s = breathingShoulder(extra?.shoulder ?? armShoulder(j, front));
    const e = extra?.elbow ?? (front ? j.elbowF : j.elbowB);
    const h = extra?.hand ?? (front ? j.handF : j.handB);
    const bare = front && !extra ? skin : skinShade;
    const sleeveColour = front || extra ? top : topShade;
    const w = body.arm * (extra ? 0.83 : 1);
    const opening = state.gesture?.arm === (front ? "armF" : "armB") ? state.gesture.amount : 0;
    if (!extra && !front && look.insignia.includes("one-hand")) {
      const stump = lerpP(e, h, 0.72);
      return <g data-detail="missing-hand">
        <Limb arm="back" path={line(s, e, stump)} colour={bare} width={w} />
        <Limb path={seg(lerpP(e, stump, 0.68), stump)} colour={accent} width={w + 2} />
      </g>;
    }
    const sleeveEnd = lerpP(s, e, 0.6);
    const cuffStart = lerpP(e, h, 0.35), cuffEnd = lerpP(e, h, 0.85);
    return (
      <g data-extra-arm={index}>
        {/* A rounded shoulder, then an upper arm that narrows into the forearm, like the front view. */}
        {!extra && <circle data-detail="shoulder" cx={s.x} cy={s.y + w * 0.15} r={w * 0.78}
          fill={garment.sleeve === "none" ? bare : sleeveColour} {...outline(garment.sleeve === "none" ? bare : sleeveColour)} />}
        <Limb arm={extra ? undefined : front ? "front" : "back"} path={seg(s, e)}
          colour={garment.sleeve === "long" ? sleeveColour : bare}
          paint={garment.sleeve === "long" ? fabricFill("body", sleeveColour) : undefined} width={w * 1.12} />
        <Limb path={seg(e, h)} colour={garment.sleeve === "long" ? sleeveColour : bare}
          paint={garment.sleeve === "long" ? fabricFill("body", sleeveColour) : undefined} width={w * 0.84} />
        {garment.sleeve === "short" && <Limb path={seg(s, sleeveEnd)} colour={sleeveColour} paint={fabricFill("body", sleeveColour)} width={w + 3} />}
        {garment.sleeve !== "none" && <path d={garment.sleeve === "short"
          ? armBand(s, e, 0.62, w + 2) : armBand(e, h, 0.88, w - 1)}
          fill="none" stroke={fabricFill("band", accent)} strokeWidth={2.8} strokeLinecap="round" />}
        {extra && <path d={armBand(e, h, 0.83, w)} stroke={metal} strokeWidth={3} />}
        {look.outfit === "armour" && <Limb path={seg(cuffStart, cuffEnd)}
          colour={front ? accent : shade(accent)} width={w + 2} />}
        {(front || extra) && regalia && garment.sleeve !== "long" && <path data-detail="armlet"
          d={armBand(s, e, 0.81, w + 1)} fill="none" stroke={metal} strokeWidth={3.7} strokeLinecap="round" />}
        {front && look.rig === "large" && garment.sleeve !== "long" && look.outfit !== "armour" &&
          <path data-detail="skin-bands" d={`${armBand(e, h, 0.24, w * 0.7)} ${armBand(e, h, 0.34, w * 0.55)}`}
            stroke={shade(bare)} strokeWidth={1.7} strokeLinecap="round" fill="none" />}
        {!extra && front && look.insignia.includes("shackles") &&
          <circle data-detail="shackles" cx={h.x} cy={h.y} r={w * 0.85} fill="none" stroke={p.cloth.steel} strokeWidth={3} />}
        <g data-detail="hand" transform={`translate(${h.x} ${h.y}) rotate(${Math.atan2(h.y - e.y, h.x - e.x) * 180 / Math.PI - 90})
          scale(${w / 11 * (1 + opening * 0.3)})`}>
          <path d="M-4.4 -3 Q-5.2 4 -3.8 9 Q-1.6 12.4 1.6 11.8 Q4.4 10.8 4.6 6.8 L4.8 -3 Q0 -5 -4.4 -3Z"
            fill={bare} {...outline(bare, 0.9)} />
          <path d="M4.2 -0.6 Q7.8 1.8 7 5.6 Q6.2 7 4.8 5.8" fill={bare} {...outline(bare, 0.8)} />
        </g>
      </g>
    );
  };
  const leg = (front: boolean) => {
    const knee = front ? j.kneeF : j.kneeB, ankle = front ? j.ankleF : j.ankleB;
    const colour = front ? legColour : legShade;
    return (
      <g>
        <Limb path={seg(j.hip, knee)} colour={colour} width={body.limb * 1.2} />
        <Limb path={seg(knee, ankle)} colour={colour} width={body.limb * 0.9} />
        {dhoti && <Limb path={line(j.hip, knee, lerpP(knee, ankle, 0.62))} colour={front ? top : topShade} width={body.limb * 2} />}
        {look.outfit === "armour" && <Limb path={seg(lerpP(knee, ankle, 0.15), lerpP(knee, ankle, 0.85))}
          colour={mix(accent, p.shadow, front ? 0 : 0.3)} width={body.limb + 2} />}
        {barefoot
          ? <path data-detail="bare-foot" d={`M${ankle.x - body.limb * 0.45} ${ankle.y - 3} Q${ankle.x - body.limb * 0.55} ${ankle.y + 4}
              ${ankle.x} ${ankle.y + 4} L${ankle.x + body.limb * 1.25} ${ankle.y + 4} Q${ankle.x + body.limb * 1.35} ${ankle.y + 0.5}
              ${ankle.x + body.limb * 0.5} ${ankle.y - 1.5} Z`} fill={front ? shoe : shade(shoe)} {...outline(shoe)} />
          : <ellipse cx={ankle.x + 7} cy={ankle.y + 2} rx={body.limb * 0.95} ry={body.limb * 0.45}
              fill={front ? shoe : shade(shoe)} {...outline(shoe)} />}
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
      <g data-detail={dhoti ? "dhoti" : "hem"}>
        <path fill={fabricFill("skirt", colour)} {...outline(colour)} d={`M${waistB.x} ${waistB.y} L${waistF.x} ${waistF.y}
          Q${front.x + flare * 0.7} ${(waistF.y + front.y) / 2} ${hemFront.x} ${hemFront.y}
          L${hemBack.x} ${hemBack.y} Q${back.x - flare * 0.6} ${(waistB.y + back.y) / 2} ${waistB.x} ${waistB.y} Z`} />
        {look.outfit === "armour"
          ? [0.2, 0.4, 0.6, 0.8].map((f) => {
              const a = lerpP(waistB, waistF, f), b = lerpP(hemBack, hemFront, f);
              return <path key={f} d={seg(a, b)} stroke={mix(accent, p.shadow, 0.35)} strokeWidth={2.5} />;
            })
          : <>
            <path fill={shade(colour)} d={`M${waistB.x} ${waistB.y}
              Q${back.x - flare * 0.6} ${(waistB.y + back.y) / 2} ${hemBack.x} ${hemBack.y}
              L${lerpP(hemBack, hemFront, 0.36).x} ${lerpP(hemBack, hemFront, 0.36).y} Z`} />
            <path d={seg(lerpP(waistB, waistF, 0.60), lerpP(hemBack, hemFront, 0.69))}
              stroke={light(colour)} strokeWidth={3.5} />
          </>}
        {fabric ? <CostumeHem from={hemBack} to={hemFront} fill={fabricFill("band", accent)} />
          : <path d={seg(hemBack, hemFront)} stroke={shade(accent)} strokeWidth={3} strokeLinecap="round" />}
      </g>
    );
  }

  // Torso drawn in its own frame: hips at the origin, shoulders up the -y axis.
  const T = body.torso, C = body.chest, H = body.hips, B = body.belly;
  const torsoColour = bareChest ? skin : look.outfit === "armour" ? cloth(p, look.colour === "clay" ? "bronze" : look.colour) : top;
  const torso = (
    <g transform={`translate(${j.hip.x} ${j.hip.y + breathe * 0.3}) rotate(${j.lean}) scale(${1 - breathe * 0.004} ${1 - breathe / T})`}>
      <path data-detail={style === "greek" && look.outfit === "robe" ? "chiton" : undefined} fill={fabricFill("body", torsoColour)} {...outline(torsoColour)} d={profileTorso(T, C, H, B)} />
      <path fill={mix(torsoColour, p.shadow, 0.3)} opacity={0.45} d={`M${-H} 0 L${-H * 0.2} 0 L${-C * 0.3} ${-T}
        L${-C * 0.55} ${-T} Q${-C * 0.85} ${-T * 0.97} ${-C * 0.8} ${-T * 0.78} Q${-H * 0.72} ${-T * 0.42} ${-H * 0.82} ${-T * 0.3} L${-H} 0 Z`} />
      <path fill={light(torsoColour)} d={`M${C * 0.33} ${-T + 2} H${C * 0.75}
        Q${C * 0.93} ${-T * 0.78} ${C + B * 0.36} ${-T * 0.48}
        Q${C * 0.56} ${-T * 0.69} ${C * 0.33} ${-T + 2}Z`} />
      {(!bridal && (look.outfit === "sari" || style === "indian" || look.outfit === "robe")) && <g
        data-detail={look.outfit === "sari" ? "saree-drape" : style === "indian" ? "angavastram" : "himation"}>
        <path d={`M${-C * 0.91} ${-T} Q${-C * 0.48} ${-T - 6} ${-C * 0.14} ${-T}
          Q${C * 0.12} ${-T * 0.48} ${H + B * 0.29 + trail * 0.26} ${-T * 0.28}
          L${H * 0.8 + trail * 0.32} ${-T * 0.11} Q${-C * 0.46} ${-T * 0.46} ${-C * 0.91} ${-T}Z`}
          fill={fabricFill("skirt", accent)} {...outline(accent)} />
        <path d={`M${-C * 0.64} ${-T + 4} Q${-C * 0.32} ${-T * 0.6} ${H * 0.8} ${-T * 0.24}`}
          stroke={light(accent)} strokeWidth={2.5} fill="none" />
        {style === "greek" && <path d={`M${C * 0.42} ${-T * 0.55} Q${C * 0.22} ${-T * 0.37} ${H * 0.3} ${-T * 0.25}`}
          stroke={shade(torsoColour)} strokeWidth={2.5} fill="none" />}
        <circle cx={-C * 0.42} cy={-T + 7} r={4.3} fill={metal} {...outline(metal)} />
      </g>}
      {garment.belt && <g data-detail="buckle">
        <path d={`M${-H - 1} -6 L${H + B * 0.35 + 1} -6`} stroke={shade(accent)} strokeWidth={8} />
        <path d={`M${-H - 1} -6 L${H + B * 0.35 + 1} -6`} stroke={look.outfit === "spacesuit" ? p.ink : fabricFill("band", accent)}
          strokeWidth={5} />
        <rect x={H * 0.42} y={-10.5} width={9} height={9} rx={1.8} fill={metal} {...outline(metal)} />
        <path d={`M${H * 0.42 + 2} -6 h5`} stroke={shade(metal)} strokeWidth={2} />
      </g>}
      {regalia && !state.costume?.includes("necklace") && <g data-detail="necklace">
        <path d={`M${-C * 0.26} ${-T + 2} Q${C * 0.3} ${-T + 25} ${C * 0.76} ${-T + 2}`}
          fill="none" stroke={metal} strokeWidth={3.8} />
        <circle cx={C * 0.29} cy={-T + 15} r={4.3} fill={light(metal)} {...outline(metal)} />
      </g>}
      {(look.outfit === "suit" || look.outfit === "jacket" || look.outfit === "coat") && (
        <g>
          <path fill={p.bone} d={`M${C * 0.3} ${-T} L${C * 0.85} ${-T} L${C * 0.7} ${-T * 0.7} Z`} />
          {look.outfit === "suit" && <path fill={accent} d={`M${C * 0.62} ${-T * 0.95} L${C * 0.74} ${-T * 0.95}
            L${C * 0.78} ${-T * 0.45} L${C * 0.64} ${-T * 0.5} Z`} />}
        </g>
      )}
      {look.outfit === "uniform" && [0.3, 0.5, 0.7].map((f) => <circle key={f} cx={C * 0.72} cy={-T * f} r={2.6} fill={accent} />)}
      {look.outfit === "spacesuit" && <rect x={-C * 0.2} y={-T * 0.7} width={C * 0.8} height={T * 0.3} rx={4} fill={accent} />}
      {state.costume?.includes("necklace") && <g data-costume="necklace" transform={`translate(${C * 0.2} ${-T}) scale(${C / 22})`}>
        <path d="M-17 4 Q1 36 17 4" fill="none" stroke="#dda63d" strokeWidth={4} />
        <path d="M0 18 6 24 0 33 -6 24 Z" fill="#ffce64" stroke="#b87823" strokeWidth={2} />
      </g>}
      {glint > 0 && <circle data-detail="jewellery-glint"
        cx={state.costume?.includes("necklace") ? C * 0.2 : regalia ? C * 0.29 : H * 0.42 + 3}
        cy={state.costume?.includes("necklace") ? -T + C : regalia ? -T + 14 : -7}
        r={1.2 + 1.7 * glint} fill="#fff8dc" opacity={glint * 0.9} />}
      {look.outfit === "armour" && <path d={`M${-C * 0.6} ${-T * 0.62} Q${C * 0.3} ${-T * 0.52} ${C + B * 0.3} ${-T * 0.66}`}
        stroke={mix(torsoColour, p.shadow, 0.35)} strokeWidth={3} fill="none" />}
    </g>
  );

  return (
    <g>
      {style === "norse" && !bridal && !state.costume?.includes("cloak") &&
        <g transform={`translate(${j.shoulder.x} ${j.shoulder.y}) rotate(${j.lean})`}>
          <Mantle kind="norse-cloak" colour={topShade} paint={fabricFill("body", topShade)} trim={accent} length={T * 1.38} trail={trail} />
        </g>}
      {state.costume?.includes("cloak") && <g transform={`translate(${j.shoulder.x} ${j.shoulder.y}) rotate(${j.lean})`}>
        <path d={`M7 -6 Q-24 -14 -35 9 L${-55 + trail} 123 ${-43 + trail} 111 ${-40 + trail} 131 ${-30 + trail} 115 ${-24 + trail} 129 ${-17 + trail} 110 ${-7 + trail} 118 7 12 Z`} fill={fabricFill("body", p.deep)} />
        <path d={`M-12 3 ${-40 + trail} 111 M-4 9 ${-30 + trail} 116 M3 13 ${-17 + trail} 110`} stroke={p.stone} opacity={0.7} strokeWidth={3} />
        {look.insignia.includes("brisingamen") && <g data-detail="falcon-cloak" transform={`skewX(${Math.atan(trail / 123) * 180 / Math.PI})`} fill="none" stroke={p.cloth.steel} strokeWidth={2}>
          <path d="M-32 32 l7 8 8 -5 m-18 18 l7 8 8 -5 m-19 18 l7 8 8 -5 m-23 18 l7 8 8 -5 M-15 30 l7 8 8 -5 m-18 20 l7 8 8 -5 m-20 20 l7 8 8 -5 m-20 20 l7 8 8 -5" />
        </g>}
      </g>}
      {look.attachments.includes("wings") && (
        <g transform={`translate(${j.shoulder.x + 4} ${j.shoulder.y + 182})`}><FoldedWing p={p} loss={state.wingLoss} /></g>
      )}
      {look.attachments.includes("tail") && (
        <Tail from={{x: j.hip.x - body.hips * 0.8, y: j.hip.y - 10}} size={body.thigh + body.shin}
          colour={look.head === "monkey" ? monkeyFur(p) : hairColour} t={t} />
      )}
      <g transform={`translate(${j.shoulder.x} ${j.shoulder.y}) rotate(${j.lean})`}>
        <Insignia marks={look.insignia} p={p} back />
      </g>
      {Array.from({length: look.extra_arms || (look.attachments.includes("extra-arms") ? 2 : 0)}, (_, index) =>
        <React.Fragment key={index}>{arm(index % 2 === 0, index)}</React.Fragment>)}
      {arm(false)}
      {leg(false)}
      {leg(true)}
      {skirt}
      {heads.map(({index, side, at, size}) => (
        <Limb key={index} path={`M${j.shoulder.x + side * body.chest * 0.8} ${j.shoulder.y + breathe + 6}
          Q${at.x} ${at.y + body.headRy * (size + 0.25)} ${at.x} ${at.y + body.headRy * size * 0.68}`}
          colour={skinShade} width={body.headRx * size * 0.59} />
      ))}
      {torso}
      <g transform={`translate(${j.shoulder.x} ${j.shoulder.y}) rotate(${j.lean}) scale(${body.torso / 74})`}>
        <Insignia marks={look.insignia} p={p} />
      </g>
      {look.insignia.includes("winged-sandals") && <g transform={`translate(${j.ankleF.x} ${j.ankleF.y})`}>
        <path data-detail="winged-sandal" d="M-2 -1 Q-17 -1 -20 -21 Q-9 -15 -7 -12 L-8 -21 Q2 -14 3 -4Z"
          fill={p.bone} {...outline(p.bone)} />
      </g>}
      {look.insignia.includes("sun-disc") && <g data-detail="sun-disc" transform={`translate(${head.x - 6} ${head.y - 5})`}>
        <circle r={body.headRy * 1.45} fill={p.cloth.gold} opacity={0.35} />
        <circle r={body.headRy * 1.57} fill="none" stroke={p.cloth.gold} strokeWidth={2} />
      </g>}
      {heads.map(({index, side, at, size}) => <g key={index} data-extra-head={index}
        transform={`translate(${at.x} ${at.y}) scale(${side * size} ${size})`}>
        <Head style={style} look={look} state={{...state, talking: 0, mouth: 0}} p={p} t={t}
          at={{x: 0, y: 0}} tilt={j.headTilt * side} skin={skinShade} hair={hairColour} blink={blink} sway={trail * side * 1.7} />
      </g>)}
      <Limb path={seg({x: j.shoulder.x + 2, y: j.shoulder.y + 6 + breathe}, neck)} colour={skin} width={body.headRx * 0.68} />
      <Head style={style} look={look} state={state} p={p} t={t} at={{x: head.x, y: head.y + body.neck * 0.35}} tilt={j.headTilt} blink={blink} sway={trail * 1.7} skin={skin} hair={hairColour} />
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

function Head({style, look, state, p, t, at, tilt, skin, hair, blink, sway}: {style: ReturnType<typeof wardrobe>; look: LookSpec; state: ActorState; p: Palette; t: number;
  at: Point; tilt: number; skin: string; hair: string; blink: number; sway: number}) {
  const rx = state.body.headRx, ry = state.body.headRy;
  const ink = p.night;
  const accent = cloth(p, look.accent);
  const profile = expressionAt(state, t, blink);
  const eye = {x: rx * 0.61, y: -ry * 0.12};
  const mouth = {x: rx * 0.72, y: ry * (look.beard ? 0.34 : 0.48)};

  const gold = look.material === "flesh" ? cloth(p, "gold") : accent;
  const hairLight = light(hair);
  const curls = look.hair === "curly" || (look.hair === "short" && style === "greek");
  const braid = (style === "indian" || style === "norse") && look.hair === "long";
  const braidedBeard = look.beard && (style === "norse" || (look.rig === "large" && style === "plain"));
  const cap = `M${rx * 0.73} ${-ry * 0.55} C${rx * 0.58} ${-ry * 1.36} ${-rx * 1.27} ${-ry * 1.26} ${-rx * 1.07} ${ry * 0.25}
    Q${-rx * 0.86} ${ry * 0.63} ${-rx * 0.55} ${ry * 0.43}
    C${-rx * 0.48} ${-ry * 0.08} ${-rx * 0.02} ${-ry * 0.56} ${rx * 0.73} ${-ry * 0.55} Z`;
  const back: Record<string, React.ReactElement> = {
    long: <path fill={hair} {...outline(hair)} d={`M${-rx * 0.5} ${-ry * 0.7} C${-rx * 1.5} ${-ry * 0.2} ${-rx * 1.3 + sway * 0.3} ${ry * 1.4}
      ${-rx * 1.15 + sway * 0.4} ${ry * 2.05} L${-rx * 0.15} ${ry * 1.8} C${-rx * 0.3} ${ry * 1.0} ${-rx * 0.2} ${ry * 0.5}
      ${-rx * 0.1} ${ry * 0.2} Z`} />,
    ponytail: <path fill={hair} {...outline(hair)} d={`M${-rx * 0.85} ${-ry * 0.35} C${-rx * 1.7} ${-ry * 0.2} ${-rx * 1.9 + sway} ${ry * 0.9}
      ${-rx * 1.5 + sway} ${ry * 1.35} C${-rx * 1.45} ${ry * 0.7} ${-rx * 1.2} ${ry * 0.1} ${-rx * 0.85} ${ry * 0.05} Z`} />,
  };
  const front = look.hair === "bald" ? look.rig === "elder" &&
    <path fill={hair} {...outline(hair)} d={`M${-rx * 0.95} ${-ry * 0.25} Q${-rx * 1.07} ${ry * 0.4} ${-rx * 0.55} ${ry * 0.4} L${-rx * 0.7} ${-ry * 0.1}Z`} />
    : <g>
      {look.hair === "bun" && look.headwear !== "jata" && <g data-detail="topknot"
        transform={`translate(${-rx * 0.62} ${-ry * (style === "indian" ? 1.11 : 0.78)})`}>
        <circle r={rx * 0.43} fill={hair} {...outline(hair)} />
        <path d={`M${-rx * 0.25} 0 Q0 ${-rx * 0.56} ${rx * 0.27} ${-rx * 0.07}`}
          fill="none" stroke={hairLight} strokeWidth={2} />
      </g>}
      <path fill={hair} {...outline(hair)} d={cap} />
      {curls ? <g data-detail="curls">
        {[[0.37, -0.8], [-0.05, -0.98], [-0.5, -0.88], [-0.85, -0.6], [-0.94, -0.2]].map(([x, y], i) =>
          <g key={i} transform={`translate(${x * rx} ${y * ry}) scale(${rx / 25})`}>
            <circle r={6.8} fill={hair} {...outline(hair)} />
            <path d="M-4 0 C-4 -6 5 -6 4 -1 Q3 2 0 0" stroke={hairLight} strokeWidth={1.6} fill="none" />
          </g>)}
      </g> : <path fill={hairLight} d={`M${-rx * 0.99} ${-ry * 0.16} Q${-rx * 1.03} ${-ry * 1.07} ${rx * 0.39} ${-ry * 0.8}
        Q${-rx * 0.65} ${-ry * 0.8} ${-rx * 0.99} ${-ry * 0.16}Z`} />}
    </g>;
  const faceShape = `M${rx * 0.85} ${-ry * 0.5} C${rx * 0.99} ${-ry * 0.33} ${rx * 0.92} ${-ry * 0.16} ${rx} ${-ry * 0.05}
    L${rx * 1.22} ${ry * 0.17} Q${rx * 1.28} ${ry * 0.22} ${rx * 0.95} ${ry * 0.31}
    Q${rx * 1.02} ${ry * 0.68} ${rx * 0.52} ${ry * 0.89}
    C${-rx * 0.35} ${ry * 1.34} ${-rx * 1.08} ${ry * 0.62} ${-rx} ${-ry * 0.18}
    C${-rx * 0.9} ${-ry * 1.22} ${rx * 0.52} ${-ry * 1.23} ${rx * 0.85} ${-ry * 0.5} Z`;
  const headwear: Record<string, React.ReactElement | null> = {
    none: null,
    crown: <g data-detail="crown"><path fill={gold} {...outline(gold)} d={`M${-rx * 0.75} ${-ry * 0.62} L${rx * 0.6} ${-ry * 0.68} L${rx * 0.62} ${-ry * 1.25}
      L${rx * 0.3} ${-ry * 0.95} L0 ${-ry * 1.38} L${-rx * 0.32} ${-ry * 0.98} L${-rx * 0.7} ${-ry * 1.3} Z`} />
      <path d={`M${-rx * 0.7} ${-ry * 0.75} L${rx * 0.58} ${-ry * 0.81}`} stroke={light(gold)} strokeWidth={3} />
      <path d={`M0 ${-ry * 1.08} l${rx * 0.15} ${ry * 0.14} -${rx * 0.15} ${ry * 0.13} -${rx * 0.15} ${-ry * 0.13}Z`}
        fill={accent} {...outline(accent)} /></g>,
    helmet: <g>
      <path fill={accent} d={`M${rx * 0.82} ${-ry * 0.2} C${rx * 0.9} ${-ry * 1.35} ${-rx * 1.3} ${-ry * 1.35} ${-rx * 1.1} ${ry * 0.4}
        L${-rx * 0.55} ${ry * 0.4} L${-rx * 0.5} ${-ry * 0.15} L${rx * 0.4} ${-ry * 0.25} L${rx * 0.5} ${ry * 0.25} L${rx * 0.82} ${ry * 0.2} Z`} />
      <path fill={cloth(p, "red")} d={`M${rx * 0.3} ${-ry * 1.0} C0 ${-ry * 1.75} ${-rx * 1.3} ${-ry * 1.6} ${-rx * 1.4} ${-ry * 0.6}
        C${-rx * 1.0} ${-ry * 1.1} ${-rx * 0.3} ${-ry * 1.25} ${rx * 0.3} ${-ry * 1.0} Z`} />
    </g>,
    laurel: <g data-detail="laurel"><path d={`M${-rx * 0.97} ${-ry * 0.64} Q0 ${-ry * 0.93} ${rx * 0.61} ${-ry * 0.65}`} stroke={gold} strokeWidth={2} fill="none" />{Array.from({length: 7}, (_, i) => {
      const x = rx * (0.55 - i * 0.24), y = -ry * (0.62 + 0.1 * Math.sin((i / 6) * Math.PI));
      return <ellipse key={i} cx={x} cy={y} rx={6} ry={3} transform={`rotate(${-30 + i * 10} ${x} ${y})`} fill={i % 2 ? light(cloth(p, "green")) : cloth(p, "green")} {...outline(cloth(p, "green"), 1.4)} />;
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
  // Greek front-view headwear stands in as its nearest profile cousin.
  const worn = GREEK_PROFILE_HEADWEAR[look.headwear] ?? look.headwear;
  const myth = mythHeadwear(worn, rx, ry, p, t, look.attachments.includes("blue-throat") || look.attachments.includes("serpent"));
  const hat = myth ?? headwear[worn] ?? null;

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
      {!covered && (braid
        ? <Braid hair={hair} tie={gold} links={10} transform={`translate(${-rx * 0.84} ${ry * 0.07}) rotate(${14 + sway * 0.5}) scale(${rx / 25})`} />
        : back[look.hair])}
      {look.headwear === "hood" && headwear.hood}
      <path data-detail="profile" d={faceShape} fill={skin} {...outline(skin)} />
      <path fill={look.attachments.includes("split-face") ? p.skin.dark : shade(skin)}
        d={`M${-rx * 0.93} ${-ry * 0.35} Q${-rx * 0.86} ${ry * 0.98} ${rx * 0.55} ${ry * 0.84}
          C${-rx * 0.42} ${ry * 1.29} ${-rx * 1.1} ${ry * 0.52} ${-rx * 0.93} ${-ry * 0.35} Z`} />
      {look.attachments.includes("split-face") && <path fill={p.skin.dark}
        d={`M0 ${-ry * 0.94} C${-rx * 1.31} ${-ry * 1.04} ${-rx * 1.34} ${ry * 0.98} 0 ${ry * 0.99} Z`} />}
      <path fill={light(skin)} d={`M${rx * 0.2} ${-ry * 0.48}
        Q${rx * 0.8} ${-ry * 0.67} ${rx * 0.86} ${-ry * 0.31}
        Q${rx * 0.89} ${-ry * 0.09} ${rx * 1.12} ${ry * 0.16}
        Q${rx * 0.86} ${ry * 0.13} ${rx * 0.72} ${-ry * 0.31} Z`} />
      {look.rig === "large" && <path data-detail="skin-bands" fill="none" stroke={shade(skin)}
        strokeWidth={rx * 0.055} strokeLinecap="round" opacity={0.66}
        d={`M${rx * 0.04} ${ry * 0.42} q${rx * 0.16} ${ry * 0.12} ${rx * 0.3} ${ry * 0.08}
             M${rx * 0.01} ${ry * 0.55} q${rx * 0.17} ${ry * 0.13} ${rx * 0.32} ${ry * 0.09}`} />}
      {braidedBeard && <Braid hair={hair} tie={gold} links={4}
        transform={`translate(${rx * 0.29} ${ry * 0.9}) rotate(${9 + sway * 0.28}) scale(${rx / 25})`} />}
      {look.beard && <g>
        <path fill={hair} {...outline(hair)} d={`M${rx * 0.96} ${ry * 0.3} C${rx * 0.9 + sway * 0.10} ${ry * 1.35} ${-rx * 0.2 + sway * 0.13} ${ry * 1.15} ${-rx * 0.3} ${ry * 0.3}
          L${-rx * 0.05} ${ry * 0.25} C${rx * 0.2} ${ry * 0.6} ${rx * 0.6} ${ry * 0.6} ${rx * 0.96} ${ry * 0.3} Z`} />
        <path d={`M${-rx * 0.15} ${ry * 0.49} Q${rx * 0.1} ${ry * 1.14} ${rx * 0.68} ${ry * 0.69}`}
          stroke={hairLight} strokeWidth={2} fill="none" />
      </g>}
      {look.beard && profile.mouthOpacity > 0 && <ellipse cx={mouth.x} cy={mouth.y} rx={rx * 0.18}
        ry={rx * (0.08 + 0.10 * profile.open)} fill={skin} opacity={profile.mouthOpacity} />}
      <ProfileFace rx={rx} eye={eye} mouth={mouth} face={profile} ink={ink} />
      {look.attachments.includes("eye-patch") && <g data-detail="eye-patch">
        <path d={`M${rx * 0.95} ${-ry * 0.5} L${-rx * 0.9} ${-ry * 0.2}`} stroke={ink} strokeWidth={rx * 0.09} />
        <ellipse cx={eye.x} cy={eye.y} rx={rx * 0.27} ry={rx * 0.23} fill={ink} />
      </g>}
      {look.glasses && <g fill="none" stroke={ink} strokeWidth={rx * 0.08}>
        <circle cx={eye.x + 1} cy={eye.y} r={rx * 0.3} />
        <path d={`M${eye.x - rx * 0.28} ${eye.y - 1} L${-rx * 0.15} ${eye.y - 3}`} />
      </g>}
      {!covered && front}
      {(!covered || look.headwear === "hood") && <g data-detail="ear">
        <ellipse cx={-rx * 0.35} cy={ry * 0.12} rx={rx * 0.2} ry={ry * 0.22} fill={skin} {...outline(skin)} />
        <path d={`M${-rx * 0.44} ${ry * 0.1} q${rx * 0.13} ${-ry * 0.18} ${rx * 0.15} ${ry * 0.05}`}
          fill="none" stroke={shade(skin)} strokeWidth={rx * 0.062} strokeLinecap="round" />
        {(style === "indian" || look.aura || look.headwear === "crown" || look.insignia.includes("earrings")) &&
          <circle cx={-rx * 0.36} cy={ry * 0.36} r={rx * 0.12} fill="none" stroke={gold} strokeWidth={rx * 0.083} />}
      </g>}
      {style === "indian" && !look.attachments.includes("third-eye") &&
        (look.aura || ["mukut", "kirita", "peacock-crown", "jata"].includes(look.headwear)) &&
        <path data-detail="tilak" d={`M${rx * 0.73} ${-ry * 0.45} q${rx * 0.18} ${ry * 0.11} 0 ${ry * 0.22}Z`}
          fill={look.material === "flesh" ? cloth(p, "red") : accent} />}
      {(state.costume?.includes("veil") || state.veilToss !== undefined) &&
        <g data-costume="veil" opacity={state.veilToss === undefined ? 1 : 1 - state.veilToss ** 3}
          transform={state.veilToss === undefined
            ? `translate(0 ${-(state.veilLift ?? 0) * ry * 1.4}) scale(1 ${1 - (state.veilLift ?? 0) * 0.48})`
            : `translate(${-rx * 7 * state.veilToss} ${-ry * 5 * Math.sin(state.veilToss * 2.2)}) rotate(${-120 * state.veilToss})`}>
        <path d={`M${-rx * 1.08} ${-ry * 0.55} Q0 ${-ry * 1.85} ${rx * 0.86} ${-ry * 0.72}
          Q${rx * 1.25} ${-ry * 0.1} ${rx * 1.04} ${ry * 0.55}
          Q${rx * 0.2} ${ry * 0.87} ${-rx * 0.38} ${ry * 0.64}
          Q${-rx * 0.74 + sway * 0.15} ${ry * 1.12} ${-rx * 1.65 + sway * 0.36} ${ry * 1.53} Z`}
          fill="#fffdf8" fillOpacity={0.88} stroke="#fffaf1" strokeWidth={2.4} strokeLinejoin="round" />
        <path d={`M${rx * 0.75} ${-ry * 0.7} Q0 ${-ry * 1.2} ${-rx * 0.9} ${-ry * 0.58}`}
          fill="none" stroke="#d89887" strokeWidth={4} />
      </g>}
      {look.insignia.includes("flame-crown") && <g data-detail="flame-crown">
        {[-0.64, -0.32, 0, 0.32, 0.64].map((offset, i) =>
          <Flame key={offset} x={offset * rx + sway * 0.07} y={-ry * (1.1 + (2 - Math.abs(i - 2)) * 0.26)}
            size={ry / 55 * (1 - Math.abs(offset) * 0.5)} p={p} t={t} glow={false} />)}
      </g>}
      {look.headwear !== "hood" && hat}
      {look.attachments.includes("third-eye") && <g>
        <ellipse cx={rx * 0.5} cy={-ry * 0.36 - profile.raise * rx} rx={rx * 0.1} ry={rx * 0.22} fill={cloth(p, "red")} />
        <ellipse cx={rx * 0.5} cy={-ry * 0.36 - profile.raise * rx} rx={rx * 0.045} ry={rx * 0.11 * Math.max(0.2, blink)} fill={ink} />
      </g>}
    </g>
  );
}
