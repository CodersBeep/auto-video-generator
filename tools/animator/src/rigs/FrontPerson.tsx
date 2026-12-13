import React from "react";
import type {ActorState} from "../engine/timeline";
import type {LookSpec} from "../spec/schema";
import {PatternContext, patternFill} from "../style/patterns";
import {cloth, mix, type Palette} from "../world/palette";
import type {ProfileExpression} from "./AnimalHeads";
import {frontArmShoulder, frontExtraArm, type Point, viewJoints} from "./body";
import {lerp} from "../engine/ease";
import {lerpPoint, segment} from "./geometry";
import type {Garment} from "./Person";
import {light, outline, shade} from "./finish";
import {mythHeadwear} from "./Myth";
import {Braid, hairColourOf} from "./DressDetails";
import {Insignia} from "./Insignia";
import {Aegis, FrontCorinthian, FrontCrescent, FrontIronCrown, FrontPetasos, FrontStephane, FrontWheatCrown, FrontWreath,
  Himation, LionHide, LionHood, PeacockFan, QuiverStrap, QuiverTop, Sunburst, WingedAnkle} from "./FrontGreek";
import {BrimHat, FalconCloak, FeatherCollar, FrostMantle, FrostMarks, Gauntlet, Circlet, GoldWreath, Goatee, IceCrown, KeyRing, LeatherCap, MailShirt,
  NorseBeard, NorseHelm, Raven, SmithApron, SplitBody, SplitFace} from "./FrontNorse";
import {FrontAnimalHead, FrontHeadFan, FrontTail, WindSash, frontFurOf, isFrontAnimal} from "./FrontAnimal";
import {FeatherFan, FoldedLap, FlameHalo, PetalHalo, SerpentHood, SunDiscHalo, Umbrella} from "./Iconography";
import {AshLines, Fangs, FrontJata, FrontKirita, FrontSerpent, Prabha, SheshaCoils} from "./FrontDeity";

const sides = [-1, 1] as const;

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

function FrontHead({look, p, skin, hair, face, gaze, t, indian, trail}: {
  look: LookSpec; p: Palette; skin: string; hair: string; face: ProfileExpression;
  gaze: number; t: number; indian: boolean; trail: number;
}) {
  const ink = p.ink;
  const gold = look.attachments.includes("split-face") ? mix(cloth(p, "steel"), p.ink, 0.55) : cloth(p, look.material === "flesh" ? "gold" : look.accent);
  const cover = (["headscarf", "hood", "turban"].includes(look.headwear) && !(look.tradition === "norse" && look.headwear === "headscarf"))
    || look.costume?.includes("veil");
  const accent = cloth(p, look.headwear === "hood" ? look.colour : look.accent);
  const veil = look.costume?.includes("veil");
  const long = !cover && (look.hair === "long" || look.hair === "ponytail");
  const norse = look.tradition === "norse";
  const sly = look.attachments.includes("sly"), frost = look.attachments.includes("frost");
  const split = look.attachments.includes("split-face");
  const eyeOpen = Math.max(0.06, face.blink * face.eye * (1 - face.arc * 0.5)) * (sly ? 0.62 : 1);
  const mouth = face.open;
  const trim = ["gold", "honey", "bronze", "yellow", "white"].includes(look.accent) ? cloth(p, look.accent) : cloth(p, "bronze");
  const beardLength = look.rig === "elder" ? 76 : look.attachments.includes("apron") ? 86 : frost ? 66 : 54;
  const decorated = !norse && (indian || look.aura || look.headwear === "mukut" || look.insignia.includes("earrings"));
  const animal = isFrontAnimal(look.head);
  return <g data-detail="frontal-head">
    {!animal && look.heads > 1 && <FrontHeadFan count={look.heads} skin={skin} hair={hair} gold={gold} p={p} />}
    {animal && <FrontAnimalHead kind={look.head} p={p} face={face} gaze={gaze} t={t} aged={look.beard || look.rig === "elder"} />}
    {!animal && <>
    {look.headwear === "jata" && <FrontJata p={p} behind />}
    {look.insignia.includes("lion-skin") && <LionHood p={p} behind />}
    {(look.headwear === "hood" || look.headwear === "headscarf" || veil) && <path
      d="M-24 -24 Q0 -51 24 -24 C37 -6 28 30 39 49 Q17 64 6 40 H-6
        Q-18 62 -38 52 C-26 25 -36 -8 -24 -24Z"
      fill={veil ? p.bone : accent} {...outline(veil ? p.bone : accent)} />}
    {long && (look.hair === "long" && (indian || norse && look.rig === "woman")
      ? <Braid hair={hair} tie={gold} links={8} transform={`translate(-24 16) rotate(${18 + trail * 0.35}) scale(.82)`} />
      : look.tradition === "greek"
      // Two long locks fall to the shoulders either side of the neck, so a beard or neck still shows.
      ? <g data-detail="long-locks">{sides.map(side => <path key={side}
        d={`M${side * 20} -22 Q${side * 36} -4 ${side * 32} 28 L${side * (37 + trail * 0.2)} 62 Q${side * 27} 72 ${side * 19} 60
          L${side * 17} 28 Q${side * 15} 6 ${side * 12} -14Z`} fill={hair} {...outline(hair)} />)}</g>
      : look.hair === "ponytail"
      // Tied back: from the front only the tail shows, behind one side of the neck.
      ? <path data-detail="ponytail" d={`M17 -12 Q37 0 ${33 + trail * 0.35} 34 Q30 52 21 47 Q27 24 13 2Z`}
        fill={hair} {...outline(hair)} />
      // Loose hair falls behind the shoulders and parts below the chin, so the neck still shows.
      : <path data-detail="long-hair" d={`M-21 -20 Q-35 0 -30 29 L${-34 + trail * 0.35} 56 Q-20 66 -12 50
        L-13 28 Q-9 10 0 10 Q9 10 13 28 L12 50 Q25 63 ${33 + trail * 0.35} 56 L30 26 Q35 2 21 -20Z`}
        fill={hair} {...outline(hair)} />)}
    {!cover && look.hair === "bun" && look.headwear !== "jata" && <g>
      <ellipse cy={-31} rx={17} ry={12} fill={hair} {...outline(hair)} />
      <path d="M-11 -32 Q0 -39 11 -32" stroke={light(hair)} fill="none" strokeWidth={1.5} />
    </g>}
    {sides.map(side => <g key={side} transform={`scale(${side} 1)`}>
      <path d="M23 -5 C34 -11 33 11 24 13Z" fill={skin} {...outline(skin)} />
      <path d="M26 0 Q30 -2 27 6" stroke={shade(skin)} strokeWidth={1.5} fill="none" />
      {decorated && <g>
        <circle cx={27} cy={11} r={2.5} fill={gold} />
        <path d="M27 13 Q19 20 27 24 Q35 20 27 13Z" fill={gold} {...outline(gold, 0.9)} />
        <circle cx={27} cy={20} r={1.7} fill={p.cloth.red} />
      </g>}
    </g>)}
    <path d="M0 -31 C16 -31 24 -21 25 -7 C26 9 19 23 9 31 Q0 36 -9 31
      C-19 23 -26 9 -25 -7 C-24 -21 -16 -31 0 -31Z" fill={skin} {...outline(skin, 1.4)} />
    <path d="M22 -12 Q26 10 13 25 Q2 35 -9 31 Q8 27 16 12 Q20 4 22 -12Z"
      fill={mix(skin, p.shadow, 0.2)} />
    <path d="M-17 -20 Q-21 -6 -16 6" fill="none" stroke={light(skin)} strokeWidth={2.2} opacity={0.5} strokeLinecap="round" />
    {split && <SplitFace p={p} />}
    {frost && <FrostMarks />}
    {!cover && look.hair !== "bald" && <g>
      <path d="M-27 -4 Q-33 -28 -13 -32 Q4 -38 19 -29 Q30 -23 27 -4 Q21 -10 20 -18
        Q6 -18 0 -24 Q-8 -18 -20 -17 Q-22 -7 -27 -4Z" fill={hair} {...outline(hair, 1.1)} />
      {look.hair === "curly" ? [-20, -10, 0, 10, 20].map((x, i) =>
        <circle key={x} cx={x} cy={-24 - (2 - Math.abs(i - 2)) * 3} r={7} fill={hair} stroke={light(hair)} strokeWidth={1} />)
        : <path d="M-20 -24 Q-7 -30 0 -27 Q8 -30 18 -25" stroke={light(hair)} fill="none" strokeWidth={1.6} />}
    </g>}
    {look.beard && norse && <NorseBeard hair={hair} length={beardLength} p={p} frost={frost}
      braids={look.rig !== "elder" && !frost} />}
    {look.beard && !norse && <g>
      <path d={look.rig === "elder"
        ? "M-24 2 Q-22 17 -10 22 Q0 20 10 22 Q22 17 24 2 Q27 34 12 54 L0 62 -12 54 Q-27 34 -24 2Z"
        : "M-24 2 Q-22 17 -10 22 Q0 20 10 22 Q22 17 24 2 Q23 24 10 33 L0 36 -10 33 Q-23 24 -24 2Z"} fill={hair} {...outline(hair, 1.2)} />
      <path d={look.rig === "elder" ? "M-17 26 Q0 38 17 26 M-14 38 Q0 48 14 38 M-8 50 Q0 56 8 50" : "M-16 22 Q0 32 16 22 M-12 28 Q0 35 12 28"} stroke={light(hair)} opacity={0.65} fill="none" strokeWidth={1.2} />
      <path d="M-12 12 Q-6 7.5 0 10.5 Q6 7.5 12 12 Q9 13.6 5 12.8 Q2 12.4 0 13 Q-2 12.4 -5 12.8 Q-9 13.6 -12 12Z" fill={hair} />
    </g>}
    {sides.map(side => {
      const y = -3.6;
      const fierce = look.attachments.includes("fangs") || frost ? 1 : 0;
      const slyLift = sly ? (side === 1 ? 4.5 : -2) : 0;
      const lift = 10 + face.raise * 22;
      return <g key={side} transform={`translate(${side * 11.5} 0)`}>
        <path d={`M${-side * 6} ${-lift - slyLift + 1 + (face.brow + 0.3 * fierce) * 10 + fierce * 1.5 + (sly ? 3 : 0)} Q${side * 1} ${-lift - slyLift - 3.5}
          ${side * 9} ${-lift - slyLift + 1.5 - (face.brow + 0.3 * fierce) * 7}`} fill="none" stroke={hair}
          strokeWidth={2.1 + fierce * 1.4} strokeLinecap="round" opacity={0.78 + face.browOpacity * 0.2} />
        <g data-detail="front-eye" transform={`translate(0 ${y}) scale(${side} ${eyeOpen})`}>
          <path d="M-7.5 0.6 Q-2 -5.2 7.8 -0.6 Q1.5 4.2 -7.5 0.6Z" fill={p.cloth.cream} />
          <circle cx={gaze * 2 * side + 0.4} cy={-0.2} r={3.1} fill={mix(hair, "#5a3418", 0.5)} />
          <circle cx={gaze * 2 * side + 0.4} cy={-0.2} r={1.7} fill={ink} />
          <circle cx={gaze * 2 * side - 0.5} cy={-1.4} r={0.7} fill={p.cloth.white} />
          <path d="M-8.2 0.8 Q-2 -6 8.6 -0.9 L10 -2.2" fill="none" stroke={ink} strokeWidth={1.9} strokeLinecap="round" />
          <path d="M-6 1.6 Q1 4 7 0" fill="none" stroke={mix(skin, p.shadow, 0.5)} strokeWidth={0.9} />
        </g>
        {look.glasses && <circle cy={y} r={9.1} fill="none" stroke={ink} strokeWidth={1.45} />}
      </g>;
    })}
    {look.glasses && <path d="M-2.4 -4 Q0 -6 2.4 -4" fill="none" stroke={ink} strokeWidth={1.45} />}
    {look.attachments.includes("eye-patch") && <g data-detail="eye-patch">
      <path d="M-26 -12 L26 2" fill="none" stroke={ink} strokeWidth={2.5} />
      <ellipse cx={-11.5} cy={-3.6} rx={8.4} ry={6.4} fill={ink} />
    </g>}
    <path d="M-2.5 -8 Q-3 1 -4.2 5.5 Q-1 8 2.5 6.6 M4.2 5.4 Q5.2 6.6 3.4 7.4"
      fill="none" stroke={mix(skin, p.shadow, 0.44)} strokeWidth={1.3} strokeLinecap="round" />
    <g data-detail="front-mouth" transform={`translate(0 ${look.beard && norse ? 18 : look.beard ? 16.5 : 15.5})`}>
      {mouth > 0.16
        ? <g>
          <path d={`M-7 0 Q0 -2 7 0 Q6 ${3 + mouth * 10} 0 ${3 + mouth * 10}
            Q-6 ${3 + mouth * 10} -7 0Z`} fill={ink} />
          {mouth > 0.4 && <path d="M-4.5 0 L4.5 0 L3.4 1.9 H-3.4Z" fill={p.cloth.cream} />}
        </g>
        : <path d={sly ? `M-6 1.4 Q1 ${1.5 + 2 * face.curve} 7 -2.2` : `M-6 0 Q0 ${3 * face.curve} 6 0`} fill="none"
            stroke={mix(skin, "#6e2a2a", 0.55)} strokeWidth={look.beard ? 2.2 : 1.8} strokeLinecap="round" />}
    </g>
    {sly && look.beard === false && <Goatee hair={hair} />}
    {look.attachments.includes("fangs") && <Fangs p={p} y={look.beard ? 15 : 15.5} />}
    {look.attachments.includes("tilak") && <AshLines p={p} y={look.hair === "bald" ? -22 : -17.5} />}
    {decorated && !look.attachments.includes("third-eye") && !look.attachments.includes("tilak") &&
      <path d="M0 -17 L2.1 -13 0 -10 -2.1 -13Z" fill={p.cloth.red} />}
    {look.attachments.includes("third-eye") && <g>
      <path d="M0 -20 Q-4 -15 0 -11 Q4 -15 0 -20Z" fill={p.bone} stroke={ink} />
      <circle cy={-15.5} r={1.4} fill={ink} />
    </g>}
    {look.insignia.includes("lion-skin") && <LionHood p={p} />}
    {frost && <IceCrown />}
    </>}
    {look.headwear === "kirita" ? <FrontKirita p={p} gold={gold} />
      : look.headwear === "corinthian" ? <FrontCorinthian p={p} metal={cloth(p, look.accent)} plume={look.outfit === "armour" && look.preset !== "hero" ? cloth(p, look.colour) : p.cloth.red} />
      : look.headwear === "gold-laurel" || look.headwear === "ivy-wreath" || look.headwear === "flower-wreath"
      ? <FrontWreath kind={look.headwear} p={p} />
      : look.headwear === "wheat-crown" ? <FrontWheatCrown p={p} />
      : look.headwear === "stephane" ? <FrontStephane p={p} gold={gold} peacock={look.attachments.includes("peacock-fan")} />
      : look.headwear === "petasos" ? <FrontPetasos p={p} accent={accent} />
      : look.headwear === "iron-crown" ? <FrontIronCrown p={p} />
      : look.headwear === "crescent" ? <FrontCrescent p={p} />
      : look.headwear === "jata" ? <FrontJata p={p} />
      : norse && look.headwear === "helmet" ? <NorseHelm p={p} trim={trim} tint={look.colour === "white" ? mix(cloth(p, "white"), cloth(p, "gold"), 0.28) : undefined} />
      : norse && look.headwear === "winged-helmet" ? <NorseHelm p={p} trim={trim} winged />
      : norse && look.headwear === "hat" ? <BrimHat p={p} colour={cloth(p, look.accent)} />
      : norse && look.headwear === "cap" ? <LeatherCap p={p} colour={cloth(p, "brown")} />
      : norse && look.headwear === "headscarf" ? <Circlet p={p} gem={cloth(p, "blue")} />
      : norse && look.headwear === "diadem" ? <Circlet p={p} gem={cloth(p, "green")} />
      : norse && look.headwear === "laurel" ? <GoldWreath p={p} />
      : look.headwear === "mukut" || look.headwear === "crown"
      ? <FrontCrown kind={look.headwear} p={p} gold={gold} />
      : mythHeadwear(look.headwear, 27, 30, p, t) ?? <FrontHat kind={look.headwear} p={p} accent={accent} />}
  </g>;
}

/** Frontal projection of the same animated skeleton used by the side rig and held props. */
export function FrontPerson({look, state, p, t, face, breath, style, trail, garment: cut}: {
  look: LookSpec; state: ActorState; p: Palette; t: number; face: ProfileExpression; breath: number;
  style: "plain" | "indian" | "greek" | "norse"; trail: number; garment: Garment;
}) {
  const b = state.body;
  const j = viewJoints(b, state.pose, true);
  const bareChest = look.attachments.includes("bare-chest");
  const royalArmour = look.outfit === "armour" && style === "indian";
  const garment: Garment = bareChest ? {...cut, sleeve: "none", belt: false}
    : royalArmour ? {...cut, skirt: 0.8, flare: 1.05} : cut;
  const extraCount = look.extra_arms || (look.attachments.includes("extra-arms") ? 2 : 0);
  const base = cloth(p, look.colour);
  const trim = cloth(p, look.accent);
  const clothShadow = mix(base, p.shadow, 0.32);
  const gold = cloth(p, look.material === "flesh" ? "gold" : look.accent);
  const {tradition, scope} = React.useContext(PatternContext);
  // Figures wear plain, rich cloth like the reference: printed motifs read as flowers (2026-12-08).
  const fabric = undefined as typeof tradition;
  const paint = (part: "body" | "skirt" | "band", colour: string) =>
    patternFill(fabric, look.role, part, colour, scope);
  const skin = isFrontAnimal(look.head) ? frontFurOf(look.head, p) : p.skin[look.skin];
  const skinShadow = mix(skin, p.shadow, 0.26);
  const hair = hairColourOf(look, p);
  const breathe = breath * (1.55 - 0.8 * state.gaitAmount);
  const shoulder = {...j.shoulder, y: j.shoulder.y + breathe};
  const hip = j.hip;
  const chest = b.chest * 1.23;
  const waist = b.hips * 1.1 + b.belly * 0.19;
  const indian = style === "indian";
  const sari = look.outfit === "sari";
  const dhoti = indian && look.outfit === "tunic";
  const gaze = state.lookAt
    ? Math.max(-1, Math.min(1, (state.lookAt.x - state.x) * state.facing / 220))
    : 0;
  const torso = `M${shoulder.x - chest} ${shoulder.y + 7}
    Q${shoulder.x - chest * 0.65} ${shoulder.y - 5} ${shoulder.x} ${shoulder.y - 4}
    Q${shoulder.x + chest * 0.65} ${shoulder.y - 5} ${shoulder.x + chest} ${shoulder.y + 7}
    Q${hip.x + waist * 0.9} ${lerp(shoulder.y, hip.y, 0.62)} ${hip.x + waist} ${hip.y + 3}
    Q${hip.x} ${hip.y + 10} ${hip.x - waist} ${hip.y + 3}
    Q${hip.x - waist * 0.9} ${lerp(shoulder.y, hip.y, 0.62)} ${shoulder.x - chest} ${shoulder.y + 7}Z`;

  const arm = (near: boolean, extra?: number) => {
    const raised = extra === undefined ? undefined : frontExtraArm(j, b, extra, extraCount);
    const origin = raised?.shoulder ?? frontArmShoulder(j, b, near);
    const s = {...origin, y: origin.y + breathe};
    const elbow = raised?.elbow ?? (near ? j.elbowF : j.elbowB);
    const e = {...elbow, y: elbow.y + 0.45 * breathe};
    const h = raised?.hand ?? (near ? j.handF : j.handB);
    const bare = near ? skin : mix(skin, skinShadow, 0.4);
    const sleeve = near ? base : mix(base, clothShadow, 0.35);
    const width = b.arm * 1.03; // extra arms are as thick as the main ones
    const bend = `M${s.x} ${s.y} L${e.x} ${e.y} L${h.x} ${h.y}`;
    const shortHem = lerpPoint(s, e, 0.57);
    const wrist = lerpPoint(e, h, 0.86);
    const cuff = garment.sleeve === "long" ? wrist : shortHem;
    const cuffAxis = garment.sleeve === "long" ? e : s;
    const angle = Math.atan2(cuff.y - cuffAxis.y, cuff.x - cuffAxis.x) * 180 / Math.PI;
    const opening = state.gesture?.arm === (near ? "armF" : "armB") ? state.gesture.amount : 0;
    const handAngle = Math.atan2(h.y - e.y, h.x - e.x) * 180 / Math.PI - 90;
    // Extra arms are always bare skin, the same as the body's, whatever the sleeves of the main pair.
    const armColour = garment.sleeve === "long" && !raised ? sleeve : bare;
    if (!raised && !near && look.insignia.includes("one-hand")) {
      const stump = lerpPoint(e, h, 0.58);
      return <path d={`M${s.x} ${s.y} L${e.x} ${e.y} L${stump.x} ${stump.y}`} data-detail="missing-hand"
        fill="none" stroke={bare} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
    }
    return <g data-arm={near ? "near" : "far"} data-extra-arm={extra} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={segment(s, e)} stroke={shade(armColour)} strokeWidth={width * 1.16 + 2} />
      <path d={segment(e, h)} stroke={shade(armColour)} strokeWidth={width * 0.86 + 2} />
      <path d={segment(s, e)} stroke={garment.sleeve === "long" && !raised ? paint("body", sleeve) : bare} strokeWidth={width * 1.16} />
      <path d={segment(e, h)} stroke={garment.sleeve === "long" && !raised ? paint("body", sleeve) : bare} strokeWidth={width * 0.86} />
      <path d={(() => { const a = lerpPoint(s, e, 0.15), c = lerpPoint(e, h, 0.8); return `M${a.x} ${a.y} L${e.x} ${e.y} L${c.x} ${c.y}`; })()} stroke={light(armColour)} strokeWidth={1.3} opacity={0.45}
        transform={`translate(${-width * 0.28} 0)`} />
      {garment.sleeve === "short" && <path d={segment(s, shortHem)} stroke={paint("body", sleeve)} strokeWidth={width + 3} />}
      {garment.sleeve !== "none" && <path d={`M-1 ${-width / 2} Q2 0 -1 ${width / 2}`}
        transform={`translate(${cuff.x} ${cuff.y}) rotate(${angle})`} stroke={trim} strokeWidth={2.1} />}
      {bareChest && <path data-detail="armlet" d={`M-1 ${-width / 2 - 1} Q3 0 -1 ${width / 2 + 1}`}
        transform={`translate(${lerpPoint(s, e, 0.52).x} ${lerpPoint(s, e, 0.52).y}) rotate(${Math.atan2(e.y - s.y, e.x - s.x) * 180 / Math.PI})`}
        stroke={gold} strokeWidth={4.4} />}
      {garment.sleeve !== "long" && (indian || look.outfit === "armour") &&
        <path d={`M-1 ${-width / 2} Q2 0 -1 ${width / 2}`}
          transform={`translate(${wrist.x} ${wrist.y}) rotate(${handAngle + 90})`} stroke={gold} strokeWidth={2.35} />}
      {look.attachments.includes("gauntlets") && <Gauntlet from={e} to={h} width={width} p={p} />}
      <g transform={`translate(${h.x} ${h.y}) rotate(${handAngle})`}>
        <g data-detail="hand" transform={`scale(${width / 10 * (1 + opening * 0.25)})`}>
          <path d="M-4.6 -3 Q-5.6 4 -4.2 9.5 Q-2 13.2 1.6 12.6 Q4.6 11.6 4.8 7.4 L5 -3 Q0 -5.2 -4.6 -3Z"
            fill={bare} {...outline(bare, 0.9)} />
          <path d="M4.6 -1 Q8.6 1.6 7.6 6 Q6.6 7.6 5 6.2" fill={bare} {...outline(bare, 0.8)} />
          <path d="M-2.2 7.5 V11.4 M0.6 7.8 V12 M3 7.4 V10.8" stroke={mix(bare, p.shadow, 0.35)} strokeWidth={0.7} />
        </g>
      </g>
    </g>;
  };

  const leg = (near: boolean) => {
    const root = {x: hip.x + (near ? 1 : -1) * waist * 0.43, y: hip.y};
    const knee = near ? j.kneeF : j.kneeB;
    const ankle = near ? j.ankleF : j.ankleB;
    const bare = garment.legs === "trousers" ? cloth(p, garment.trousers ?? look.colour) : skin;
    const legColour = bare;
    const barefoot = indian && garment.legs !== "trousers" && look.outfit !== "armour";
    const ink = barefoot ? (near ? skin : skinShadow) : near ? p.ink : shade(p.ink);
    return <g data-leg={near ? "near" : "far"}>
      <path d={segment(root, knee)} fill="none" stroke={near ? legColour : mix(legColour, shade(legColour), 0.5)}
        strokeWidth={b.limb * 1.2} strokeLinecap="round" />
      <path d={segment(knee, ankle)} fill="none" stroke={near ? legColour : mix(legColour, shade(legColour), 0.5)}
        strokeWidth={b.limb * 0.9} strokeLinecap="round" />
      {dhoti && <path data-detail="dhoti-leg" d={`M${root.x} ${root.y} L${knee.x} ${knee.y} L${lerpPoint(knee, ankle, 0.62).x} ${lerpPoint(knee, ankle, 0.62).y}`}
        fill="none" stroke={near ? base : clothShadow} strokeWidth={b.limb * 2.05} strokeLinecap="round" strokeLinejoin="round" />}
      {dhoti && <path d={segment(lerpPoint(root, knee, 0.25), lerpPoint(knee, ankle, 0.55))}
        fill="none" stroke={light(base)} strokeWidth={1.6} opacity={0.6} strokeLinecap="round" />}
      <ellipse cx={ankle.x} cy={ankle.y + 2} rx={b.limb * 0.84} ry={b.limb * 0.37}
        fill={ink} {...outline(ink, 1)} />
      {look.insignia.includes("winged-sandals") && <g transform={`translate(${ankle.x} ${ankle.y - 3})`}>
        <WingedAnkle p={p} side={near ? 1 : -1} /><WingedAnkle p={p} side={near ? -1 : 1} />
      </g>}
    </g>;
  };

  const hem = (knee: Point, ankle: Point) => {
    const length = (b.thigh + b.shin) * garment.skirt;
    return length < b.thigh ? lerpPoint(hip, knee, length / b.thigh)
      : lerpPoint(knee, ankle, (length - b.thigh) / b.shin);
  };
  const hemF = hem(j.kneeF, j.ankleF), hemB = hem(j.kneeB, j.ankleB);
  const flounced = (b.hips * 0.55 + 12 * garment.skirt) * garment.flare;
  const lowerLeft = {...(hemF.x < hemB.x ? hemF : hemB)};
  const lowerRight = {...(hemF.x < hemB.x ? hemB : hemF)};
  lowerLeft.x += trail * 0.32 - flounced;
  lowerRight.x += trail * 0.32 + flounced;
  const waistLeft = {x: hip.x - waist, y: hip.y - 5};
  const waistRight = {x: hip.x + waist, y: hip.y - 5};
  const hemMiddle = lerpPoint(lowerLeft, lowerRight, 0.5);
  const kneeHeight = Math.max(j.kneeF.y, j.kneeB.y);
  const sittingSpread = Math.max(0, Math.min(1, 1 - (kneeHeight - hip.y) / (b.thigh * 0.82)));
  const clothBottom = garment.skirt > 0.65 && sittingSpread > 0.4
    ? Math.max(hemMiddle.y, kneeHeight + b.limb * 0.43) : hemMiddle.y;
  const hemPath = `M${lowerLeft.x} ${lowerLeft.y} Q${hemMiddle.x} ${clothBottom + 6}
    ${lowerRight.x} ${lowerRight.y}`;
  const head = {...j.head, y: j.head.y + breathe};
  const cape = state.costume?.includes("cloak") || style === "norse";
  const falcon = look.attachments.includes("falcon-cloak");
  const cloakColour = style === "norse" ? mix(cloth(p, look.accent === "steel" || look.accent === "gold" ? look.colour : look.accent), p.shadow, 0.18) : p.deep;
  const clip = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const tiger = look.insignia.includes("tiger-skin");
  const marks = look.insignia.filter(mark => mark !== "tiger-skin" && mark !== "rudraksha");
  const hoodAt = {x: head.x, y: head.y};
  const folded = (state.pose.fold ?? 0) > 0.5;
  const ring = {x: 0, y: (head.y + hip.y) / 2 - 6};
  const soft = `url(#${clip}soft)`;
  return <g data-view="front">
    <defs>
      <linearGradient id={`${clip}soft`} x1="0" y1="0" x2="1" y2="0.35">
        <stop offset="0" stopColor="#fff3d6" stopOpacity={0.32} />
        <stop offset="0.42" stopColor="#fff3d6" stopOpacity={0} />
        <stop offset="0.7" stopColor="#2a1626" stopOpacity={0.06} />
        <stop offset="1" stopColor="#2a1626" stopOpacity={0.34} />
      </linearGradient>
    </defs>
    {look.attachments.includes("shesha") && <SheshaCoils p={p} />}
    {look.attachments.includes("shesha") && <SerpentHood head={hoodAt} count={7} p={p} />}
    {look.attachments.includes("prabha") && <Prabha centre={ring} radius={Math.max(76, (hip.y - head.y) * 0.62)} gold={gold} p={p} />}
    {look.attachments.includes("serpent-hood") && <SerpentHood head={hoodAt} count={5} p={p} />}
    {look.attachments.includes("umbrella") && <Umbrella head={hoodAt} p={p} />}
    {look.attachments.includes("flame-halo") && <FlameHalo centre={ring} radius={Math.max(88, (hip.y - head.y) * 0.7)} p={p} t={t} />}
    {look.attachments.includes("feather-fan") && <FeatherFan centre={{x: 0, y: shoulder.y + 6}} radius={Math.max(70, (hip.y - head.y) * 0.5)} p={p} t={t} />}
    {look.attachments.includes("sun-halo") && <SunDiscHalo centre={{x: head.x, y: head.y - 2}} radius={b.headRy * 2.5} gold={gold} p={p} t={t} />}
    {look.attachments.includes("petal-halo") && <PetalHalo centre={{x: head.x, y: head.y - 2}} radius={b.headRy * (look.attachments.includes("shesha") || look.attachments.includes("serpent-hood") ? 2.2 : 2.75)} gold={gold} p={p} t={t} />}
    {look.attachments.includes("peacock-fan") && <PeacockFan centre={{x: 0, y: shoulder.y + 10}} p={p} t={t} />}
    {falcon && <FalconCloak shoulder={shoulder} hip={hip} chest={chest} waist={waist} p={p} />}
    {cape && !falcon && <path data-costume="cloak"
      d={`M${shoulder.x - chest} ${shoulder.y} H${shoulder.x + chest}
        L${hip.x + waist * 1.8 + trail} ${hip.y + b.thigh * 0.75}
        Q${hip.x} ${hip.y + b.thigh * 0.66} ${hip.x - waist * 1.8 + trail} ${hip.y + b.thigh * 0.75}Z`}
      fill={paint("body", cloakColour)} stroke={style === "norse" ? shade(cloakColour) : trim} strokeWidth={2.2} />}
    {look.attachments.includes("tail") && <FrontTail hip={hip} waist={waist} colour={skin} t={t} />}
    {!folded && leg(false)}
    {!folded && leg(true)}
    {look.attachments.includes("shesha") && <SheshaCoils p={p} front />}
    {style === "greek" && look.insignia.includes("quiver") && <QuiverTop p={p} shoulder={shoulder} chest={chest} />}
    {Array.from({length: extraCount}, (_, index) => <React.Fragment key={index}>{arm(index % 2 === 0, index)}</React.Fragment>)}
    {arm(false)}
    {folded && <FoldedLap hip={hip} waist={waist} thigh={b.thigh} limb={b.limb}
      cloth={garment.skirt > 0 ? paint("skirt", base) : cloth(p, garment.trousers ?? look.colour)}
      trim={paint("band", trim)} skin={skin} p={p} />}
    {garment.skirt > 0 && !folded && <g data-detail={dhoti ? "dhoti" : "hem"}>
      <path d={`M${waistLeft.x} ${waistLeft.y} L${waistRight.x} ${waistRight.y}
        L${lowerRight.x} ${lowerRight.y} Q${hemMiddle.x} ${clothBottom + 6} ${lowerLeft.x} ${lowerLeft.y}Z`}
        fill={paint("skirt", base)} {...outline(base, 1.5)} />
      <path data-detail="soft-shade" d={`M${waistLeft.x} ${waistLeft.y} L${waistRight.x} ${waistRight.y}
        L${lowerRight.x} ${lowerRight.y} Q${hemMiddle.x} ${clothBottom + 6} ${lowerLeft.x} ${lowerLeft.y}Z`} fill={soft} />
      {[0.28, 0.43, 0.57, 0.72].map((v, i) =>
        <path key={v} d={segment(lerpPoint(waistLeft, waistRight, v), lerpPoint(lowerLeft, lowerRight, v))}
          stroke={i % 2 ? light(base) : clothShadow} strokeWidth={1.9} opacity={0.58} />)}
      <path d={hemPath} fill="none" stroke={paint("band", trim)} strokeWidth={2.8} />
      {tiger && <g data-detail="tiger-skin" fill={p.night}>
        {[0.2, 0.4, 0.6, 0.8].flatMap((u, i) => [0.28, 0.62, 0.92].map((v, k) => {
          const top = lerpPoint(waistLeft, waistRight, u + (k % 2) * 0.06);
          const bottom = lerpPoint(lowerLeft, lowerRight, u + (k % 2) * 0.06);
          const at = lerpPoint(top, bottom, v - (i % 2) * 0.1);
          return <path key={`${i}-${k}`} d={`M${at.x - 6} ${at.y - 2.5} L${at.x + 5} ${at.y} L${at.x - 5} ${at.y + 2.6}Z`} />;
        }))}
      </g>}
    </g>}
    <path d={torso} fill={bareChest ? skin : paint("body", base)} {...outline(bareChest ? skin : base, 1.55)} />
    <path data-detail="soft-shade" d={torso} fill={soft} />
    <path d={`M${shoulder.x + chest * 0.75} ${shoulder.y + 8}
      L${shoulder.x + chest} ${shoulder.y + 7} Q${hip.x + waist * 0.9} ${hip.y - 20}
      ${hip.x + waist} ${hip.y + 3} L${hip.x + waist * 0.6} ${hip.y + 5}Z`}
      fill={bareChest ? skinShadow : clothShadow} opacity={0.7} />
    <path data-detail="cloth-light" d={`M${shoulder.x - chest * 0.82} ${shoulder.y + 9}
      Q${hip.x - waist * 0.9} ${hip.y - 24} ${hip.x - waist * 0.82} ${hip.y}
      L${hip.x - waist * 0.45} ${hip.y + 2} Q${shoulder.x - chest * 0.45} ${lerp(shoulder.y, hip.y, 0.5)} ${shoulder.x - chest * 0.5} ${shoulder.y + 6}Z`}
      fill={light(bareChest ? skin : base)} opacity={0.42} />
    {bareChest && <g data-detail="bare-chest" fill="none" stroke={shade(skin)} strokeWidth={1.6} strokeLinecap="round" opacity={0.65}>
      <path d={`M${shoulder.x - 3} ${shoulder.y + 13} Q${shoulder.x - chest * 0.55} ${shoulder.y + 28} ${shoulder.x - chest * 0.15} ${shoulder.y + 27}
        M${shoulder.x + 3} ${shoulder.y + 13} Q${shoulder.x + chest * 0.55} ${shoulder.y + 28} ${shoulder.x + chest * 0.15} ${shoulder.y + 27}`} />
      <path d={`M${hip.x} ${shoulder.y + 34} V${hip.y - 10}`} />
    </g>}
    {bareChest && look.outfit !== "robe" && <path data-detail="sash"
      d={`M${shoulder.x - chest * 0.78} ${shoulder.y + 3} L${shoulder.x - chest * 0.5} ${shoulder.y - 2}
        L${hip.x + waist * 0.98} ${hip.y - 4} L${hip.x + waist * 0.6} ${hip.y - 1}Z`}
      fill={mix(trim, p.cloth.white, trim === gold ? 0.1 : 0.4)} {...outline(trim, 1.4)} />}
    <path d={`M${j.neck.x - 8} ${j.neck.y - 10 + breathe} h16 L${shoulder.x + 11} ${shoulder.y + 7}
      Q${shoulder.x} ${shoulder.y + 16} ${shoulder.x - 11} ${shoulder.y + 7}Z`}
      fill={skin} {...outline(skin, 1.1)} />
    {look.attachments.includes("blue-throat") && <path data-detail="blue-throat"
      d={`M${j.neck.x - 8} ${j.neck.y - 1 + breathe} h16 L${shoulder.x + 11} ${shoulder.y + 7}
        Q${shoulder.x} ${shoulder.y + 16} ${shoulder.x - 11} ${shoulder.y + 7}Z`} fill={p.skin["deep-blue"]} />}
    {(sari || indian && look.outfit === "robe") && <path data-detail={sari ? "saree-drape" : "angavastram"}
      d={`M${shoulder.x + chest - 12} ${shoulder.y - 1} L${shoulder.x + chest} ${shoulder.y + 9}
        Q${hip.x + 16} ${hip.y - 26} ${hip.x - waist - 2} ${hip.y + 6} L${hip.x - waist + 1} ${hip.y - 17}
        Q${hip.x + 5} ${hip.y - 40} ${shoulder.x + chest - 12} ${shoulder.y - 1}Z`}
      fill={paint("skirt", sari ? clothShadow : trim)} stroke={sari ? trim : shade(trim)} strokeWidth={2.8} />}
    {look.attachments.includes("himation") && <Himation shoulder={shoulder} hip={hip} chest={chest} waist={waist}
      fill={paint("skirt", trim)} trim={shade(trim)} gold={gold} p={p} />}
    {style === "greek" && look.insignia.includes("quiver") &&
      <QuiverStrap p={p} shoulder={shoulder} hip={hip} chest={chest} waist={waist} />}
    {garment.belt && <g data-detail="buckle" transform={`translate(${hip.x} ${hip.y - 3})`}>
      <path d={`M${-waist} 0 Q0 4 ${waist} 0`} stroke={paint("band", trim)} strokeWidth={5.1} fill="none" />
      <rect x={-4.5} y={-3} width={9} height={8} rx={1.3} fill={gold} {...outline(gold, 1)} />
    </g>}
    {style === "norse" && look.outfit === "armour" && <MailShirt id={`${clip}m`} torso={torso} shoulder={shoulder} hip={hip}
      chest={chest} waist={waist} p={p} trim={trim} />}
    {look.attachments.includes("apron") && <SmithApron shoulder={shoulder} hip={hip} chest={chest} waist={waist} p={p} />}
    {look.attachments.includes("split-face") && <SplitBody id={`${clip}s`} torso={torso} centre={hip.x}
      skirt={`M${waistLeft.x} ${waistLeft.y} L${waistRight.x} ${waistRight.y} L${lowerRight.x} ${lowerRight.y} Q${hemMiddle.x} ${clothBottom + 6} ${lowerLeft.x} ${lowerLeft.y}Z`}
      top={shoulder.y - 8} bottom={clothBottom + 10} p={p} />}
    {look.attachments.includes("keys") && <KeyRing hip={hip} waist={waist} p={p} />}
    {falcon && <FeatherCollar shoulder={shoulder} chest={chest} p={p} />}
    {look.attachments.includes("frost") && <FrostMantle shoulder={shoulder} chest={chest} />}
    {["suit", "coat", "jacket", "armour", "spacesuit", "uniform"].includes(look.outfit) && !(style === "norse" && look.outfit === "armour") &&
      <FrontUniform look={look} p={p} shoulder={shoulder} hip={hip} chest={chest} trim={trim} royal={royalArmour} />}
    {look.attachments.includes("wind-sash") && <WindSash shoulder={shoulder} hip={hip} chest={chest}
      colour={mix(cloth(p, look.accent), "#d8ecf6", 0.5)} t={t} />}
    {look.attachments.includes("serpent") && <FrontSerpent shoulder={shoulder} p={p} t={t} />}
    {tiger && <g data-detail="rudraksha" transform={`translate(${shoulder.x} ${shoulder.y})`}>
      {Array.from({length: 11}, (_, i) => <circle key={i} cx={-18 + i * 3.6} cy={9 + Math.sin(i * Math.PI / 10) * 27}
        r={3.1} fill={p.cloth.brown} stroke={p.cloth.bronze} strokeWidth={1} />)}
    </g>}
    {look.attachments.includes("aegis") && <Aegis shoulder={shoulder} chest={chest} p={p} t={t} />}
    {look.insignia.includes("lion-skin") && <LionHide shoulder={shoulder} chest={chest} p={p} />}
    {(indian || look.aura || state.costume?.includes("necklace")) && !look.attachments.includes("serpent")
      && !look.attachments.includes("aegis") && !look.insignia.includes("lion-skin") && <g data-detail="necklace"
      transform={`translate(${shoulder.x} ${shoulder.y})`}>
      <path d="M-15 4 Q0 23 15 4 M-13 8 Q0 31 13 8" fill="none" stroke={gold} strokeWidth={2} />
      <path d="M0 18 L4 24 0 30 -4 24Z" fill={gold} stroke={light(gold)} strokeWidth={1} />
      <circle cy={24} r={1.7} fill={p.cloth.red} />
    </g>}
    <g transform={`translate(${shoulder.x} ${shoulder.y}) scale(${b.torso / 74})`}>
      <Insignia marks={marks} p={p} />
    </g>
    {look.insignia.includes("sun-disc") && <g transform={`translate(${head.x} ${head.y})`}>
      <circle r={b.headRy * 1.5} fill={gold} opacity={0.35} />
      <circle r={b.headRy * 1.62} fill="none" stroke={gold} strokeWidth={2} />
    </g>}
    {look.attachments.includes("sunburst") && <g transform={`translate(${head.x} ${head.y})`}>
      <Sunburst gold={gold} p={p} t={t} />
    </g>}
    <g transform={`translate(${head.x} ${head.y}) rotate(${j.headTilt}) scale(${b.headRx / 27} ${b.headRy / 30})`}>
      <FrontHead look={{...look, costume: state.costume}} p={p} skin={skin} hair={hair}
        face={face} gaze={gaze} t={t} indian={indian} trail={trail} />
    </g>
    {look.attachments.includes("ravens") && ([-1, 1] as const).map(side => <g key={side}
      transform={`translate(${shoulder.x + side * (chest * 0.82 + 12)} ${shoulder.y + 9})`}><Raven side={-side as -1 | 1} p={p} t={t} /></g>)}
    {arm(true)}
  </g>;
}

function FrontUniform({look, p, shoulder, hip, chest, trim, royal}: {
  look: LookSpec; p: Palette; shoulder: Point; hip: Point; chest: number; trim: string; royal?: boolean;
}) {
  if (royal) {
    // A god's armour: a gold-edged breastplate with a jewel, round pauldrons and a broad gold belt.
    const gold = cloth(p, "gold"), dark = mix(gold, p.shadow, 0.4);
    return <g data-detail="royal-armour">
      <path d={`M${shoulder.x - chest * 0.9} ${shoulder.y + 8} Q${shoulder.x} ${shoulder.y - 2} ${shoulder.x + chest * 0.9} ${shoulder.y + 8}
        L${hip.x + chest * 0.7} ${hip.y - 12} Q${hip.x} ${hip.y - 2} ${hip.x - chest * 0.7} ${hip.y - 12}Z`}
        fill="none" stroke={gold} strokeWidth={4} strokeLinejoin="round" />
      <path d={`M${shoulder.x - chest * 0.6} ${shoulder.y + 12} Q${shoulder.x} ${shoulder.y + 38} ${shoulder.x + chest * 0.6} ${shoulder.y + 12}`}
        fill="none" stroke={gold} strokeWidth={3.2} />
      <path d={`M${shoulder.x} ${shoulder.y + 22} l5 7 -5 7 -5 -7Z`} fill={p.cloth.red} stroke={dark} strokeWidth={1.2} />
      {[-1, 1].map(side => <g key={side}>
        <ellipse cx={shoulder.x + side * chest * 1.02} cy={shoulder.y + 6} rx={13} ry={11} fill={gold} {...outline(gold, 1.8)} />
        <path d={`M${shoulder.x + side * (chest * 1.02 - 8)} ${shoulder.y + 6} Q${shoulder.x + side * chest * 1.02} ${shoulder.y + 12} ${shoulder.x + side * (chest * 1.02 + 8)} ${shoulder.y + 6}`}
          stroke={dark} strokeWidth={1.3} fill="none" />
      </g>)}
      <path d={`M${hip.x - chest * 0.8} ${hip.y - 6} Q${hip.x} ${hip.y + 3} ${hip.x + chest * 0.8} ${hip.y - 6}`}
        fill="none" stroke={gold} strokeWidth={8} />
      <circle cx={hip.x} cy={hip.y - 1} r={4.6} fill={p.cloth.red} stroke={dark} strokeWidth={1.2} />
    </g>;
  }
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
