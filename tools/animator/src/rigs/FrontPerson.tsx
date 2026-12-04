import React from "react";
import type {ActorState} from "../engine/timeline";
import type {LookSpec} from "../spec/schema";
import {PatternContext, patternFill} from "../style/patterns";
import {cloth, mix, type Palette} from "../world/palette";
import type {ProfileExpression} from "./AnimalHeads";
import {projectedArmShoulder, projectedJoints, type Point} from "./body";
import {light, outline, shade} from "./finish";
import {mythHeadwear} from "./Myth";
import {Braid} from "./DressDetails";
import {Insignia} from "./Insignia";

const sides = [-1, 1] as const;
const mixNumber = (a: number, b: number, t: number) => a + (b - a) * t;
const point = (a: Point, b: Point, t: number): Point => ({
  x: mixNumber(a.x, b.x, t), y: mixNumber(a.y, b.y, t),
});
const segment = (a: Point, b: Point) => `M${a.x} ${a.y} L${b.x} ${b.y}`;

function FrontCrown({kind, p, gold}: {kind: "mukut" | "crown"; p: Palette; gold: string}) {
  const dark = mix(gold, p.shadow, 0.36);
  return <g data-detail={kind}>
    <path d={kind === "mukut"
      ? "M-26 -20 L-24 -38 Q-20 -44 -16 -46 Q-15 -55 -7 -56 L0 -64 7 -56 Q15 -55 16 -46 Q20 -44 24 -38 L26 -20Z"
      : "M-26 -20 L-29 -44 -16 -34 -11 -49 0 -37 11 -49 16 -34 29 -44 26 -20Z"}
      fill={gold} {...outline(gold)} />
    <path d="M-26 -21 L-25 -31 H25 L26 -21 Q0 -16 -26 -21Z" fill={dark} />
    {kind === "mukut" && <path d="M-19 -40 Q0 -45 19 -40 M-12 -49 Q0 -53 12 -49"
      fill="none" stroke={light(gold)} strokeWidth={2.5} strokeLinecap="round" />}
    {[-17, -9, 9, 17].map(x => <circle key={x} cx={x} cy={-25} r={1.7} fill={p.bone} />)}
    <path d="M0 -34 L5 -26 0 -19 -5 -26Z" fill={p.cloth.red} stroke={light(gold)} strokeWidth={1.4} />
  </g>;
}

function FrontHat({kind, p, accent}: {kind: LookSpec["headwear"]; p: Palette; accent: string}) {
  if (kind === "turban") return <g data-detail="turban">
    <path d="M-29 -14 Q-35 -43 0 -51 Q35 -43 29 -14 Q0 -21 -29 -14Z"
      fill={accent} {...outline(accent)} />
    <path d="M-24 -34 Q-13 -25 19 -23 M-13 -43 Q-3 -32 27 -26 M12 -39 Q7 -30 -2 -26"
      stroke={light(accent)} strokeWidth={2.4} strokeLinecap="round" fill="none" />
    <path d="M0 -31 L4 -25 0 -19 -4 -25Z" fill={cloth(p, "gold")} />
  </g>;
  if (kind === "helmet") return <g data-detail="helmet">
    <path d="M-31 10 V-14 Q-31 -44 0 -44 Q31 -44 31 -14 V10 L20 6 18 -15 H-18 L-20 6Z"
      fill={accent} {...outline(accent)} />
    <path d="M-23 -21 Q0 -40 23 -21" fill="none" stroke={light(accent)} strokeWidth={2.6} />
  </g>;
  if (kind === "hat" || kind === "cap") return <g data-detail={kind}>
    <path d="M-25 -18 Q-27 -39 -13 -43 H13 Q27 -39 25 -18Z" fill={accent} {...outline(accent)} />
    <ellipse cy={-18} rx={kind === "hat" ? 36 : 26} ry={3.8} fill={shade(accent)} />
  </g>;
  if (kind === "laurel") return <g data-detail="laurel">
    {[-24, -16, -8, 0, 8, 16, 24].map(x => <ellipse key={x} cx={x} cy={-28 + Math.abs(x) * 0.15}
      rx={5.6} ry={2.9} transform={`rotate(${x * 2} ${x} ${-28 + Math.abs(x) * 0.15})`}
      fill={cloth(p, "green")} {...outline(cloth(p, "green"), 1.1)} />)}
  </g>;
  if (kind === "headscarf" || kind === "hood") return <path
    d="M-28 4 Q-33 -30 0 -33 Q33 -30 28 4 Q25 -22 0 -24 Q-25 -22 -28 4Z"
    fill={accent} {...outline(accent)} />;
  return null;
}

function FrontHead({look, p, skin, hair, face, gaze, t, indian, view, trail}: {
  look: LookSpec; p: Palette; skin: string; hair: string; face: ProfileExpression;
  gaze: number; t: number; indian: boolean; view: number; trail: number;
}) {
  const ink = p.ink;
  const gold = cloth(p, look.material === "flesh" ? "gold" : look.accent);
  const cover = ["headscarf", "hood", "turban"].includes(look.headwear) || look.costume?.includes("veil");
  const accent = cloth(p, look.headwear === "hood" ? look.colour : look.accent);
  const veil = look.costume?.includes("veil");
  const long = !cover && (look.hair === "long" || look.hair === "ponytail");
  const eyeOpen = Math.max(0.06, face.blink * face.eye * (1 - face.arc * 0.5));
  const mouth = face.open;
  const decorated = indian || look.aura || look.headwear === "mukut" || look.insignia.includes("earrings");
  const yaw = 1 - view;
  const axis = yaw * 20;
  const far = Math.max(0, Math.min(1, (view - 0.22) / 0.49));
  const farEar = Math.max(0, (view - 0.52) / 0.48);
  const nearEye = mixNumber(16, -11.5, view);
  const farEye = mixNumber(28, 11.5, view);
  const nose = yaw * yaw * 8;
  const faceShape = `M0 -30 C17 -30 26 -20 27 -6 C27 -3 27 0 ${27 + nose} ${5 * yaw}
    Q${28 + nose} ${7 * yaw} 26 ${9 * yaw} C26 13 17 23 ${7 + 7 * yaw} 28
    Q${7 * yaw} 31 ${-7 + 7 * yaw} 28 C-17 23 -27 11 -27 -6 C-26 -20 -17 -30 0 -30Z`;
  return <g data-detail="frontal-head">
    {(look.headwear === "hood" || look.headwear === "headscarf" || veil) && <path
      d="M-24 -24 Q0 -51 24 -24 C37 -6 28 30 39 49 Q17 64 6 40 H-6
        Q-18 62 -38 52 C-26 25 -36 -8 -24 -24Z"
      fill={veil ? p.bone : accent} {...outline(veil ? p.bone : accent)} />}
    {long && (look.hair === "long" && indian
      ? <Braid hair={hair} tie={gold} links={8} transform={`translate(${-24 + yaw * 8} 16) rotate(${18 + trail * 0.35}) scale(.82)`} />
      : <path d={`M-21 -20 Q-35 0 -30 29 L${-34 + trail * 0.35} 56 Q-20 66 -12 50
        L12 50 Q25 63 ${33 + trail * 0.35} 56 L30 26 Q35 2 21 -20Z`} fill={hair} {...outline(hair)} />)}
    {!cover && look.hair === "bun" && look.headwear !== "jata" && <g transform={`translate(${-12 * yaw} 0)`}>
      <ellipse cy={-31} rx={17} ry={12} fill={hair} {...outline(hair)} />
      <path d="M-11 -32 Q0 -39 11 -32" stroke={light(hair)} fill="none" strokeWidth={1.5} />
    </g>}
    {sides.map(side => <g key={side} opacity={side === -1 ? 1 : farEar}
      transform={side === -1 ? `translate(${15 * yaw} 0) scale(-1 1)` : "scale(1 1)"}>
      <path d="M23 -5 C34 -11 33 11 24 13Z" fill={skin} {...outline(skin)} />
      <path d="M26 0 Q30 -2 27 6" stroke={shade(skin)} strokeWidth={1.5} fill="none" />
      {decorated && <g>
        <circle cx={27} cy={11} r={2.5} fill={gold} />
        <path d="M27 13 Q19 20 27 24 Q35 20 27 13Z" fill={gold} {...outline(gold, 0.9)} />
        <circle cx={27} cy={20} r={1.7} fill={p.cloth.red} />
      </g>}
    </g>)}
    <path d={faceShape} fill={skin} {...outline(skin)} />
    <path d="M24 -12 Q28 11 12 24 Q1 32 -10 27 Q7 24 17 11 Q21 4 24 -12Z"
      fill={mix(skin, p.shadow, 0.24)} />
    {!cover && look.hair !== "bald" && <g>
      <path d={`M-27 -4 Q-33 -28 -13 -32 Q4 -38 19 -29 Q30 -23 27 -4 Q21 -10 20 -18
        Q${6 + 8 * yaw} -18 ${axis * 0.75} -24 Q${-8 + 10 * yaw} -18 ${-20 + 11 * yaw} -17
        Q-22 ${-7 + 14 * yaw} -27 ${-4 + 15 * yaw}Z`} fill={hair} {...outline(hair, 1.1)} />
      {look.hair === "curly" ? [-20, -10, 0, 10, 20].map((x, i) =>
        <circle key={x} cx={x} cy={-24 - (2 - Math.abs(i - 2)) * 3} r={7} fill={hair} stroke={light(hair)} strokeWidth={1} />)
        : <path d="M-20 -24 Q-7 -30 0 -27 Q8 -30 18 -25" stroke={light(hair)} fill="none" strokeWidth={1.6} />}
    </g>}
    {look.beard && <g transform={`translate(${axis * 0.64} 0) scale(${1 - 0.31 * yaw} 1)`}>
      <path d="M-24 8 Q-19 15 -10 14 Q0 10 10 14 Q19 15 24 8
        Q22 25 9 33 L0 36 -9 33 Q-22 25 -24 8Z" fill={hair} {...outline(hair)} />
      <path d="M-16 22 Q0 32 16 22 M-12 28 Q0 35 12 28" stroke={light(hair)} opacity={0.65} fill="none" strokeWidth={1.2} />
      <path d="M-11 10 Q-5 5 0 10 Q5 5 11 10 L8 14 Q3 13 0 12 Q-3 13 -8 14Z" fill={hair} />
    </g>}
    {sides.map(side => {
      const isFar = side === 1;
      const x = isFar ? farEye : nearEye;
      const y = -3.6;
      const lift = 10 + face.raise * 22;
      return <g key={side} opacity={isFar ? far : 1}
        transform={`translate(${x} 0) scale(${isFar ? 1 - 0.62 * yaw : 1 - 0.08 * yaw} 1)`}>
        <path d={`M${-side * 5} ${-lift + face.brow * 10} Q0 ${-lift - 3}
          ${side * 6} ${-lift - face.brow * 7}`} fill="none" stroke={hair}
          strokeWidth={2.6} strokeLinecap="round" opacity={0.68 + face.browOpacity * 0.3} />
        <g data-detail="front-eye" transform={`translate(0 ${y}) scale(1 ${eyeOpen})`}>
          <path d="M-7 0 Q0 -6 7 0 Q0 5 -7 0Z" fill={p.cloth.cream} stroke={ink} strokeWidth={1.2} />
          <circle cx={gaze * 2} cy={-0.3} r={2.7} fill={ink} />
          <circle cx={gaze * 2 - 0.75} cy={-1.35} r={0.65} fill={p.cloth.white} />
        </g>
        {look.glasses && <circle cy={y} r={9.1} fill="none" stroke={ink} strokeWidth={1.45} />}
      </g>;
    })}
    {look.glasses && <path d={`M${nearEye + 7} -4 Q${axis} -6 ${farEye - 7 + 5 * yaw} -4`}
      opacity={far} fill="none" stroke={ink} strokeWidth={1.45} />}
    {look.attachments.includes("eye-patch") && <g data-detail="eye-patch">
      <path d="M-26 -12 L26 2" fill="none" stroke={ink} strokeWidth={2.5} />
      <ellipse cx={nearEye} cy={-3.6} rx={8.4} ry={6.4} fill={ink} />
    </g>}
    <path d={`M${axis + 1} -4 L${axis - 2 + 9 * yaw} 5 Q${axis + 3 * yaw} 8 ${axis + 4 - 2 * yaw} 5`}
      fill="none" stroke={mix(skin, p.shadow, 0.44)} strokeWidth={1.5} strokeLinecap="round" />
    <g data-detail="front-mouth" transform={`translate(${axis * 0.88} ${look.beard ? 15 : 15.5}) scale(${1 - 0.48 * yaw} 1)`}>
      {mouth > 0.16
        ? <g>
          <path d={`M-7 0 Q0 -2 7 0 Q6 ${3 + mouth * 10} 0 ${3 + mouth * 10}
            Q-6 ${3 + mouth * 10} -7 0Z`} fill={ink} />
          {mouth > 0.4 && <path d="M-4.5 0 L4.5 0 L3.4 1.9 H-3.4Z" fill={p.cloth.cream} />}
        </g>
        : <path d={`M-6 0 Q0 ${3 * face.curve} 6 0`} fill="none"
            stroke={look.beard ? light(hair) : mix(skin, p.shadow, 0.74)} strokeWidth={1.55} strokeLinecap="round" />}
    </g>
    {decorated && !look.attachments.includes("third-eye") &&
      <path d="M0 -17 L2.1 -13 0 -10 -2.1 -13Z" transform={`translate(${axis} 0)`} fill={p.cloth.red} />}
    {look.attachments.includes("third-eye") && <g transform={`translate(${axis} 0)`}>
      <path d="M0 -20 Q-4 -15 0 -11 Q4 -15 0 -20Z" fill={p.bone} stroke={ink} />
      <circle cy={-15.5} r={1.4} fill={ink} />
    </g>}
    <g transform={`translate(${4 * yaw} 0) scale(${1 - 0.13 * yaw} 1)`}>
      {look.headwear === "mukut" || look.headwear === "crown"
        ? <FrontCrown kind={look.headwear} p={p} gold={gold} />
        : mythHeadwear(look.headwear, 27, 30, p, t) ?? <FrontHat kind={look.headwear} p={p} accent={accent} />}
    </g>
  </g>;
}

type Garment = {
  sleeve: "none" | "short" | "long"; legs: "skin" | "trousers";
  trousers?: string; skirt: number; flare: number; belt: boolean;
};

/** Frontal projection of the same animated skeleton used by the side rig and held props. */
export function FrontPerson({look, state, p, t, face, breath, style, view, trail, garment}: {
  look: LookSpec; state: ActorState; p: Palette; t: number; face: ProfileExpression; breath: number;
  style: "plain" | "indian" | "greek" | "norse"; view: number; trail: number; garment: Garment;
}) {
  const b = state.body;
  const j = projectedJoints(b, state.pose, view);
  const base = cloth(p, look.colour);
  const trim = cloth(p, look.accent);
  const clothShadow = mix(base, p.shadow, 0.32);
  const gold = cloth(p, look.material === "flesh" ? "gold" : look.accent);
  const {tradition, scope} = React.useContext(PatternContext);
  const fabric = look.material === "flesh" && look.outfit !== "armour" && look.outfit !== "spacesuit" ? tradition : undefined;
  const paint = (part: "body" | "skirt" | "band", colour: string) =>
    patternFill(fabric, look.role, part, colour, scope);
  const skin = p.skin[look.skin];
  const skinShadow = mix(skin, p.shadow, 0.26);
  const hair = cloth(p, look.rig === "elder" && look.hair_colour === "night" ? "grey" : look.hair_colour);
  const breathe = breath * (1.55 - 0.8 * state.gaitAmount);
  const shoulder = {...j.shoulder, y: j.shoulder.y + breathe};
  const hip = j.hip;
  const chest = b.chest * mixNumber(0.91, 1.23, view);
  const waist = b.hips * mixNumber(0.91, 1.1, view) + b.belly * 0.19;
  const indian = style === "indian";
  const sari = look.outfit === "sari";
  const dhoti = indian && look.outfit === "tunic";
  const gaze = state.lookAt
    ? Math.max(-1, Math.min(1, (state.lookAt.x - state.x) * state.facing / 220))
    : (1 - view) * 0.5;
  const torso = `M${shoulder.x - chest} ${shoulder.y + 7}
    Q${shoulder.x - chest * 0.65} ${shoulder.y - 5} ${shoulder.x} ${shoulder.y - 4}
    Q${shoulder.x + chest * 0.65} ${shoulder.y - 5} ${shoulder.x + chest} ${shoulder.y + 7}
    Q${hip.x + waist * 0.9} ${mixNumber(shoulder.y, hip.y, 0.62)} ${hip.x + waist} ${hip.y + 3}
    Q${hip.x} ${hip.y + 10} ${hip.x - waist} ${hip.y + 3}
    Q${hip.x - waist * 0.9} ${mixNumber(shoulder.y, hip.y, 0.62)} ${shoulder.x - chest} ${shoulder.y + 7}Z`;

  const arm = (near: boolean) => {
    const origin = projectedArmShoulder(j, b, view, near);
    const s = {...origin, y: origin.y + breathe};
    const elbow = near ? j.elbowF : j.elbowB;
    const e = {...elbow, y: elbow.y + 0.45 * breathe};
    const h = near ? j.handF : j.handB;
    const bare = near ? skin : mix(skin, skinShadow, 1 - view * 0.6);
    const sleeve = near ? base : mix(base, clothShadow, 1 - view * 0.65);
    const width = b.arm * (near ? 1.03 : 0.93 + 0.1 * view);
    const bend = `M${s.x} ${s.y} L${e.x} ${e.y} L${h.x} ${h.y}`;
    const shortHem = point(s, e, 0.57);
    const wrist = point(e, h, 0.86);
    const cuff = garment.sleeve === "long" ? wrist : shortHem;
    const cuffAxis = garment.sleeve === "long" ? e : s;
    const angle = Math.atan2(cuff.y - cuffAxis.y, cuff.x - cuffAxis.x) * 180 / Math.PI;
    const opening = state.gesture?.arm === (near ? "armF" : "armB") ? state.gesture.amount : 0;
    const handAngle = Math.atan2(h.y - e.y, h.x - e.x) * 180 / Math.PI - 90;
    const armColour = garment.sleeve === "long" ? sleeve : bare;
    if (!near && look.insignia.includes("one-hand")) {
      const stump = point(e, h, 0.58);
      return <path d={`M${s.x} ${s.y} L${e.x} ${e.y} L${stump.x} ${stump.y}`} data-detail="missing-hand"
        fill="none" stroke={bare} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
    }
    return <g data-arm={near ? "near" : "far"} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={bend} stroke={shade(armColour)} strokeWidth={width + 2.4} />
      <path d={bend} stroke={garment.sleeve === "long" ? paint("body", sleeve) : bare} strokeWidth={width} />
      {garment.sleeve === "short" && <path d={segment(s, shortHem)} stroke={paint("body", sleeve)} strokeWidth={width + 3} />}
      {garment.sleeve !== "none" && <path d={`M-1 ${-width / 2} Q2 0 -1 ${width / 2}`}
        transform={`translate(${cuff.x} ${cuff.y}) rotate(${angle})`} stroke={trim} strokeWidth={2.1} />}
      {garment.sleeve !== "long" && (indian || look.outfit === "armour") &&
        <path d={`M-1 ${-width / 2} Q2 0 -1 ${width / 2}`}
          transform={`translate(${wrist.x} ${wrist.y}) rotate(${handAngle + 90})`} stroke={gold} strokeWidth={2.35} />}
      <g transform={`translate(${h.x} ${h.y}) rotate(${handAngle})`}>
        <ellipse rx={width * (0.57 + opening * 0.22)} ry={width * 0.69} fill={bare} {...outline(bare, 1.1)} />
        <path d={`M${-width * 0.31} ${width * 0.1} q${width * 0.4} ${-width * 0.26} ${width * 0.65} 0`}
          stroke={light(bare)} strokeWidth={1.25} />
      </g>
    </g>;
  };

  const leg = (near: boolean) => {
    const root = {x: hip.x + (near ? 1 : -1) * waist * 0.43 * view, y: hip.y};
    const knee = near ? j.kneeF : j.kneeB;
    const ankle = near ? j.ankleF : j.ankleB;
    const bare = garment.legs === "trousers" ? cloth(p, garment.trousers ?? look.colour) : skin;
    const legColour = dhoti ? base : bare;
    const ink = near ? p.ink : shade(p.ink);
    return <g data-leg={near ? "near" : "far"}>
      <path d={`M${root.x} ${root.y} L${knee.x} ${knee.y} L${ankle.x} ${ankle.y}`}
        fill="none" stroke={near ? legColour : mix(legColour, shade(legColour), 1 - view * 0.5)}
        strokeWidth={b.limb * (dhoti ? 1.37 : 1.04)} strokeLinecap="round" strokeLinejoin="round" />
      {dhoti && <path d={segment(point(root, knee, 0.2), point(knee, ankle, 0.74))}
        fill="none" stroke={light(base)} strokeWidth={2.7} strokeLinecap="round" />}
      <ellipse cx={ankle.x + 6 * (1 - view)} cy={ankle.y + 2} rx={b.limb * 0.84} ry={b.limb * 0.37}
        fill={ink} {...outline(ink, 1)} />
    </g>;
  };

  const hem = (knee: Point, ankle: Point) => {
    const length = (b.thigh + b.shin) * garment.skirt;
    return length < b.thigh ? point(hip, knee, length / b.thigh)
      : point(knee, ankle, (length - b.thigh) / b.shin);
  };
  const hemF = hem(j.kneeF, j.ankleF), hemB = hem(j.kneeB, j.ankleB);
  const flounced = (b.hips * 0.55 + 12 * garment.skirt) * garment.flare;
  const lowerLeft = {...(hemF.x < hemB.x ? hemF : hemB)};
  const lowerRight = {...(hemF.x < hemB.x ? hemB : hemF)};
  lowerLeft.x += trail * 0.32 - flounced;
  lowerRight.x += trail * 0.32 + flounced;
  const waistLeft = {x: hip.x - waist, y: hip.y - 5};
  const waistRight = {x: hip.x + waist, y: hip.y - 5};
  const hemMiddle = point(lowerLeft, lowerRight, 0.5);
  const kneeHeight = Math.max(j.kneeF.y, j.kneeB.y);
  const sittingSpread = Math.max(0, Math.min(1, 1 - (kneeHeight - hip.y) / (b.thigh * 0.82)));
  const clothBottom = garment.skirt > 0.65 && sittingSpread > 0.4
    ? Math.max(hemMiddle.y, kneeHeight + b.limb * 0.43) : hemMiddle.y;
  const hemPath = `M${lowerLeft.x} ${lowerLeft.y} Q${hemMiddle.x} ${clothBottom + 6}
    ${lowerRight.x} ${lowerRight.y}`;
  const head = {...j.head, y: j.head.y + breathe};
  const cape = state.costume?.includes("cloak") || style === "norse";
  return <g data-view={view >= 0.99 ? "front" : "three-quarter"}>
    {cape && <path data-costume="cloak"
      d={`M${shoulder.x - chest} ${shoulder.y} H${shoulder.x + chest}
        L${hip.x + waist * 1.8 + trail} ${hip.y + b.thigh * 0.75}
        Q${hip.x} ${hip.y + b.thigh * 0.66} ${hip.x - waist * 1.8 + trail} ${hip.y + b.thigh * 0.75}Z`}
      fill={paint("body", p.deep)} stroke={trim} strokeWidth={2.2} />}
    {leg(false)}
    {leg(true)}
    {arm(false)}
    {garment.skirt > 0 && <g data-detail={dhoti ? "dhoti" : "hem"}>
      <path d={`M${waistLeft.x} ${waistLeft.y} L${waistRight.x} ${waistRight.y}
        L${lowerRight.x} ${lowerRight.y} Q${hemMiddle.x} ${clothBottom + 6} ${lowerLeft.x} ${lowerLeft.y}Z`}
        fill={paint("skirt", base)} {...outline(base, 1.5)} />
      {[0.28, 0.43, 0.57, 0.72].map((v, i) =>
        <path key={v} d={segment(point(waistLeft, waistRight, v), point(lowerLeft, lowerRight, v))}
          stroke={i % 2 ? light(base) : clothShadow} strokeWidth={1.9} opacity={0.58} />)}
      <path d={hemPath} fill="none" stroke={paint("band", trim)} strokeWidth={2.8} />
    </g>}
    <path d={torso} fill={paint("body", base)} {...outline(base, 1.55)} />
    <path d={`M${shoulder.x + chest * 0.75} ${shoulder.y + 8}
      L${shoulder.x + chest} ${shoulder.y + 7} Q${hip.x + waist * 0.9} ${hip.y - 20}
      ${hip.x + waist} ${hip.y + 3} L${hip.x + waist * 0.6} ${hip.y + 5}Z`}
      fill={clothShadow} opacity={0.7} />
    <path d={`M${j.neck.x - 8} ${j.neck.y - 10 + breathe} h16 L${shoulder.x + 11} ${shoulder.y + 7}
      Q${shoulder.x} ${shoulder.y + 16} ${shoulder.x - 11} ${shoulder.y + 7}Z`}
      fill={skin} {...outline(skin, 1.1)} />
    {(sari || indian && look.outfit === "robe") && <path data-detail={sari ? "saree-drape" : "angavastram"}
      d={`M${shoulder.x + chest - 12} ${shoulder.y - 1} L${shoulder.x + chest} ${shoulder.y + 9}
        Q${hip.x + 16} ${hip.y - 26} ${hip.x - waist - 2} ${hip.y + 6} L${hip.x - waist + 1} ${hip.y - 17}
        Q${hip.x + 5} ${hip.y - 40} ${shoulder.x + chest - 12} ${shoulder.y - 1}Z`}
      fill={paint("skirt", sari ? clothShadow : trim)} stroke={sari ? trim : shade(trim)} strokeWidth={2.8} />}
    {garment.belt && <g data-detail="buckle" transform={`translate(${hip.x} ${hip.y - 3})`}>
      <path d={`M${-waist} 0 Q0 4 ${waist} 0`} stroke={paint("band", trim)} strokeWidth={5.1} fill="none" />
      <rect x={-4.5} y={-3} width={9} height={8} rx={1.3} fill={gold} {...outline(gold, 1)} />
    </g>}
    {["suit", "coat", "jacket", "armour", "spacesuit", "uniform"].includes(look.outfit) &&
      <FrontUniform look={look} p={p} shoulder={shoulder} hip={hip} chest={chest} trim={trim} />}
    {(indian || look.aura || state.costume?.includes("necklace")) && <g data-detail="necklace"
      transform={`translate(${shoulder.x} ${shoulder.y})`}>
      <path d="M-15 4 Q0 23 15 4 M-13 8 Q0 31 13 8" fill="none" stroke={gold} strokeWidth={2} />
      <path d="M0 18 L4 24 0 30 -4 24Z" fill={gold} stroke={light(gold)} strokeWidth={1} />
      <circle cy={24} r={1.7} fill={p.cloth.red} />
    </g>}
    <g transform={`translate(${shoulder.x} ${shoulder.y}) scale(${b.torso / 74})`}>
      <Insignia marks={look.insignia} p={p} />
    </g>
    {look.insignia.includes("sun-disc") && <g transform={`translate(${head.x} ${head.y})`}>
      <circle r={b.headRy * 1.5} fill={gold} opacity={0.35} />
      <circle r={b.headRy * 1.62} fill="none" stroke={gold} strokeWidth={2} />
    </g>}
    <g transform={`translate(${head.x} ${head.y}) rotate(${j.headTilt}) scale(${b.headRx / 27} ${b.headRy / 30})`}>
      <FrontHead look={{...look, costume: state.costume}} p={p} skin={skin} hair={hair}
        face={face} gaze={gaze} t={t} indian={indian} view={view} trail={trail} />
    </g>
    {arm(true)}
  </g>;
}

function FrontUniform({look, p, shoulder, hip, chest, trim}: {
  look: LookSpec; p: Palette; shoulder: Point; hip: Point; chest: number; trim: string;
}) {
  if (look.outfit === "armour") return <g data-detail="armour">
    <path d={`M${shoulder.x - chest * 0.64} ${shoulder.y + 17}
      Q${shoulder.x} ${shoulder.y + 36} ${shoulder.x + chest * 0.64} ${shoulder.y + 17}
      M${hip.x - chest * 0.56} ${hip.y - 21} Q${hip.x} ${hip.y - 10} ${hip.x + chest * 0.56} ${hip.y - 21}`}
      fill="none" stroke={trim} strokeWidth={3.5} />
  </g>;
  if (look.outfit === "spacesuit") return <g transform={`translate(${shoulder.x} ${shoulder.y + 20})`}>
    <rect x={-13} width={26} height={18} rx={3} fill={trim} {...outline(trim, 1)} />
    <circle cx={-5} cy={7} r={2.2} fill={p.cloth.red} />
    <circle cx={5} cy={7} r={2.2} fill={p.cloth.green} />
  </g>;
  if (look.outfit === "uniform") return <g transform={`translate(${shoulder.x} ${shoulder.y})`}>
    {[20, 35, 50].map(y => <circle key={y} cy={y} r={2.3} fill={trim} />)}
  </g>;
  return <g data-detail="lapels" transform={`translate(${shoulder.x} ${shoulder.y})`}>
    <path d="M-15 0 H15 L0 33Z" fill={p.bone} />
    <path d="M-22 2 L-11 0 0 36 -15 18 -12 13Z M22 2 L11 0 0 36 15 18 12 13Z"
      fill={trim} {...outline(trim, 1.2)} />
    {look.outfit === "suit" && <path d="M-3 5 H3 L2 10 5 26 0 33 -5 26 -2 10Z" fill={p.cloth.red} />}
  </g>;
}
